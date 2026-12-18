import type {
  DocumentIntelligenceFinding,
  InstitutionalVerificationResult,
  TrustRuleExecution,
} from '../../src/types/trustEngine.ts';
import type { EmergencyRequest } from '../../src/types/blood.ts';
import { getHospitalStore } from '../hospitalStore.ts';
import { analyzeRequestRisk, inferLifecycleStatus } from '../requestStore.ts';
import { verifyHospitalAgainstRegistries } from './institutionalVerifier.ts';

export interface RequestVerificationEvaluation {
  institutionalChecks: InstitutionalVerificationResult[];
  rulesExecuted: TrustRuleExecution[];
  riskReport: ReturnType<typeof analyzeRequestRisk>;
}

export async function evaluateRequestVerificationChecks(
  request: EmergencyRequest,
  docFindings: DocumentIntelligenceFinding[]
): Promise<RequestVerificationEvaluation> {
  const hospStore = getHospitalStore();
  const riskReport = analyzeRequestRisk(request, undefined, hospStore.hospitals);
  const rulesExecuted: TrustRuleExecution[] = [];
  const institutionalChecks: InstitutionalVerificationResult[] = [];
  const nowIso = new Date().toISOString();

  // Rule 1: Valid Hospital / Blood Bank Institutional Association & Role Check
  const refHospId = request.hospitalId || request.hospitalOrgId;
  const linkedHospital = refHospId
    ? hospStore.hospitals.find((h) => h.id === refHospId)
    : hospStore.hospitals.find(
        (h) => h.officialName.trim().toLowerCase() === request.hospitalName.trim().toLowerCase()
      );
  const linkedIsApprovedHospital = Boolean(
    linkedHospital &&
      linkedHospital.status === 'Approved' &&
      linkedHospital.accountActivated
  );

  const linkedDenied = Boolean(
    linkedHospital &&
      (linkedHospital.status === 'Rejected' ||
        linkedHospital.status === 'Suspended' ||
        linkedHospital.status === 'Expired')
  );

  const createdByHospitalRole = String(request.createdByRole || '').toUpperCase() === 'HOSPITAL';

  institutionalChecks.push({
    registryId: 'givebeat-hospital-directory',
    registryName: 'Give Beat Verified Hospital / Blood Bank Directory',
    authorityType: 'hospital_affiliation_check',
    sourceMode: 'configured_registry',
    available: true,
    status: linkedIsApprovedHospital ? 'verified' : linkedDenied ? 'not_found' : 'pending',
    checkedAt: nowIso,
    registrationNumberChecked: linkedHospital?.registrationNumber || 'UNLINKED',
    entityNameMatched: Boolean(
      linkedHospital &&
        linkedHospital.officialName.trim().toLowerCase() === request.hospitalName.trim().toLowerCase()
    ),
    licenseValid: linkedIsApprovedHospital,
    notes: linkedIsApprovedHospital
      ? `Linked to Approved & activated ${linkedHospital!.facilityType} "${linkedHospital!.officialName}".`
      : linkedHospital
      ? `Hospital "${linkedHospital.officialName}" status="${linkedHospital.status}", activated=${linkedHospital.accountActivated}.`
      : `Hospital "${request.hospitalName}" is not registered in the verified Hospital / Blood Bank directory.`,
  });

  if (linkedHospital) {
    const extChecks = await verifyHospitalAgainstRegistries(linkedHospital);
    institutionalChecks.push(...extChecks);
  }

  rulesExecuted.push({
    ruleId: 'REQ_HOSPITAL_ROLE_AND_APPROVAL',
    ruleName: 'Submitted by Approved & Activated Hospital / Blood Bank Account',
    passed: createdByHospitalRole && linkedIsApprovedHospital && !request.migrationNeedsReview,
    blocking: true,
    outcomeImpact:
      request.migrationNeedsReview
        ? 'escalate_review'
        : !createdByHospitalRole
        ? 'reject'
        : linkedIsApprovedHospital
        ? 'approve_gate'
        : 'escalate_review',
    detail: !createdByHospitalRole
      ? `Submitter role "${request.createdByRole || 'unknown'}" is not an authorized HOSPITAL institutional role.`
      : request.migrationNeedsReview
      ? 'Legacy request flagged during migration requires Trust Engine review before donor notifications.'
      : linkedIsApprovedHospital
      ? `Associated with Approved ${linkedHospital!.facilityType}: ${linkedHospital!.officialName}.`
      : 'Hospital account is pending approval or activation.',
  });

  // Rule 2: Non-Expired Request & Active Lifecycle
  const lifecycle = inferLifecycleStatus(request);
  const reqByMs = Date.parse(request.requiredBy || '');
  const notExpired =
    Number.isFinite(reqByMs) && reqByMs > Date.now() && lifecycle !== 'Expired' && lifecycle !== 'Cancelled';
  rulesExecuted.push({
    ruleId: 'REQ_VALID_EXPIRY_WINDOW',
    ruleName: 'Required-By Window Valid & Not Cancelled/Expired',
    passed: notExpired,
    blocking: true,
    outcomeImpact: notExpired ? 'approve_gate' : 'reject',
    detail: notExpired
      ? `Required-by timestamp (${request.requiredBy}) is active in the future.`
      : `Request is expired or cancelled (lifecycle=${lifecycle}).`,
  });

  // Rule 3: Patient Privacy & Clinical Plausibility Check (No AI diagnosis)
  const unitsPlausible = request.unitsNeeded >= 1 && request.unitsNeeded <= 15;
  const suspiciousVolume = request.unitsNeeded >= 8 && request.urgency === 'Standard';
  rulesExecuted.push({
    ruleId: 'REQ_QUANTITY_PLAUSIBILITY',
    ruleName: 'Requested Units & Urgency Plausibility',
    passed: unitsPlausible && !suspiciousVolume,
    blocking: suspiciousVolume,
    outcomeImpact: suspiciousVolume ? 'escalate_review' : 'approve_gate',
    detail: suspiciousVolume
      ? `Unusual request volume (${request.unitsNeeded} units on Standard urgency) requires hospital blood bank confirmation.`
      : `${request.unitsNeeded} unit(s) of ${request.componentNeeded} within expected range.`,
  });

  // Rule 4: Duplicate / Velocity / Material Modification Check
  const hasHighRisk =
    riskReport.riskLevel === 'high' ||
    riskReport.duplicateRequestIds.length > 0 ||
    riskReport.duplicateDocMatchIds.length > 0 ||
    Boolean(request.flaggedSuspicious);
  rulesExecuted.push({
    ruleId: 'REQ_NO_DUPLICATE_OR_HIGH_RISK',
    ruleName: 'No Duplicate Case, Reused Document, or Suspicious Flag',
    passed: !hasHighRisk,
    blocking: true,
    outcomeImpact: hasHighRisk ? 'escalate_review' : 'approve_gate',
    detail: hasHighRisk
      ? `Detected risk score ${riskReport.riskScore}/100 with flags: ${riskReport.flags.map((f) => f.code).join(', ')}.`
      : 'No duplicate request, velocity spike, or document reuse signals.',
  });

  // Rule 5: Institutional Representative Confirmation OR Document Evidence
  const institutionConfirmed =
    request.hospitalVerificationStatus === 'Verified Institution' &&
    request.verificationStatus === 'verified' &&
    Boolean(request.requisitionRef && request.requisitionRef.trim().length >= 3);

  const hasDocs = (request.documents || []).length > 0;
  const docAiFailures = docFindings.some((d) => !d.aiAvailable);
  const docAlterations = docFindings.some(
    (d) =>
      d.potentialAlterationIndicators.length > 0 ||
      d.crossDocumentInconsistencies.length > 0 ||
      d.readabilityStatus === 'unreadable'
  );

  rulesExecuted.push({
    ruleId: 'REQ_REPRESENTATIVE_OR_DOC_CONFIRMATION',
    ruleName: 'Institutional Confirmation or Verified Requisition Reference',
    passed: institutionConfirmed || (hasDocs && !docAlterations && !docAiFailures && Boolean(request.requisitionRef)),
    blocking: true,
    outcomeImpact:
      hasHighRisk || docAlterations
        ? 'escalate_review'
        : !hasDocs && !institutionConfirmed
        ? 'needs_correction'
        : 'escalate_review',
    detail: institutionConfirmed
      ? `Confirmed by authorized hospital workflow with requisition ref "${request.requisitionRef}".`
      : 'Awaiting authorized hospital confirmation or supporting requisition document.',
  });

  // Rule 6: Synthetic / Demo Isolation Gate
  const notSynthetic = !request.isSynthetic && request.recordSource !== 'synthetic';
  rulesExecuted.push({
    ruleId: 'REQ_REAL_WORKFLOW_ONLY',
    ruleName: 'Non-Synthetic Real Request Workflow',
    passed: notSynthetic,
    blocking: true,
    outcomeImpact: notSynthetic ? 'approve_gate' : 'reject',
    detail: notSynthetic
      ? 'Real submission verified outside synthetic dataset.'
      : 'Synthetic dataset records are excluded from real verification approvals and donor alerts.',
  });

  return {
    institutionalChecks,
    rulesExecuted,
    riskReport,
  };
}
