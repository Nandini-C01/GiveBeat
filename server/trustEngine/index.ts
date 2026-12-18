import crypto from 'crypto';
import type {
  DocumentIntelligenceFinding,
  InstitutionalActivationInvitation,
  TrustAssessmentRecord,
  TrustEngineOverviewDTO,
  TrustEntityType,
  TrustRuleExecution,
} from '../../src/types/trustEngine.ts';
import {
  DOCUMENT_REQUIREMENT_RULES,
  type OrganizationRecord,
} from '../../src/types/organization.ts';
import type { HospitalRecord } from '../../src/types/hospital.ts';
import {
  appendAudit,
  getStore,
  isUserOrgAuthorizedRep,
  pushOrgNotification,
  saveStore,
} from '../orgStore.ts';
import {
  getHospitalStore,
  pushHospitalNotification,
  saveHospitalStore,
} from '../hospitalStore.ts';
import {
  findOrgApplication,
  loadOrgApplications,
  updateOrgApplicationDecision,
} from '../donorPersonalStore.ts';
import {
  getStoredRequestById,
  loadStoredRequests,
  transitionStoredRequestLifecycle,
} from '../requestStore.ts';
import { buildLocationId, DEFAULT_COUNTRY_NAME } from '../locationData.ts';
import {
  TRUST_POLICY_VERSION,
  appendAssessmentHumanAction,
  appendTrustLedgerEntry,
  createInstitutionalActivationInvitation,
  getPublicInvitations,
  loadAuditLedger,
  loadTrustAlerts,
  loadTrustAssessments,
  saveTrustAssessment,
  verifyAuditLedgerIntegrity,
} from './auditLedger.ts';
import {
  TRUST_ENGINE_AI_MODEL,
  analyzeHospitalDocuments,
  analyzeOrganizationDocuments,
  analyzeRequestDocuments,
} from './documentIntelligence.ts';
import {
  getInstitutionalSourceAvailability,
  verifyCampBloodBankLicense,
  verifyHospitalAgainstRegistries,
  verifyOrgApplicationAgainstRegistries,
  verifyOrganizationAgainstRegistries,
} from './institutionalVerifier.ts';
import {
  detectCampFraudSignals,
  detectHospitalFraudSignals,
  detectOrgApplicationFraudSignals,
  detectOrganizationFraudSignals,
  detectRequestFraudSignals,
  recordAccountActivityAlert,
} from './fraudDetector.ts';
import { evaluateRequestVerificationChecks } from './requestVerifier.ts';
import { resolveTrustDecision } from './decisionEngine.ts';

export interface TrustEvaluationOptions {
  applyStateTransitions?: boolean;
  runAi?: boolean;
  actor?: { userId: string; displayName: string; role: string };
}

export interface OrganizationTrustEvaluationResult {
  assessment: TrustAssessmentRecord;
  organization: OrganizationRecord;
  activationInvitation?: InstitutionalActivationInvitation;
  activationToken?: string;
}

export interface HospitalTrustEvaluationResult {
  assessment: TrustAssessmentRecord;
  hospital: HospitalRecord;
  activationInvitation?: InstitutionalActivationInvitation;
  activationToken?: string;
}

function buildHospitalDeterministicRules(
  hospital: HospitalRecord,
  docFindings: DocumentIntelligenceFinding[]
): TrustRuleExecution[] {
  const rules: TrustRuleExecution[] = [];
  const docs = hospital.documents || [];
  const nowMs = Date.now();

  const criticalRequired: string[] = [];
  if (hospital.facilityType === 'Licensed Blood Bank') {
    criticalRequired.push('blood_bank_license');
  } else {
    criticalRequired.push('hospital_registration');
    if (hospital.hasInHouseBloodBank) criticalRequired.push('blood_bank_license');
  }

  const missingCategories = criticalRequired.filter((cat) => !docs.some((d) => d.category === cat));
  const hasAnyDocs = docs.length > 0;
  rules.push({
    ruleId: 'HOSP_MANDATORY_LICENSES_PRESENT',
    ruleName: 'Mandatory Clinical / Blood Bank Licenses Uploaded',
    passed: hasAnyDocs && missingCategories.length === 0,
    blocking: true,
    outcomeImpact: 'needs_correction',
    detail:
      !hasAnyDocs
        ? 'No hospital or blood bank compliance documents uploaded.'
        : missingCategories.length > 0
        ? `Missing mandatory medical document category: ${missingCategories.join(', ')}.`
        : `Uploaded ${docs.length} institutional document(s) satisfying ${hospital.facilityType} requirements.`,
  });

  const isBloodBank = hospital.facilityType === 'Licensed Blood Bank';
  const hasValidBankLicense = docs.some((d) => d.category === 'blood_bank_license');
  const onlyHospitalRegForBank =
    isBloodBank && !hasValidBankLicense && docs.some((d) => d.category === 'hospital_registration');
  rules.push({
    ruleId: 'HOSP_LICENSE_SEPARATION_CHECK',
    ruleName: 'Hospital Registration Separated from CDSCO Blood Bank License',
    passed: !onlyHospitalRegForBank,
    blocking: true,
    outcomeImpact: 'reject',
    detail: onlyHospitalRegForBank
      ? 'Hospital registration certificate does NOT authorize operating a Licensed Blood Bank; a valid Form 28-C/26-G Blood Bank License is mandatory.'
      : 'Medical facility licensing scope separation satisfied.',
  });

  const expiredDocs = docs.filter((d) => {
    if (!d.expiresAt) return false;
    const ms = Date.parse(d.expiresAt);
    return Number.isFinite(ms) && ms <= nowMs;
  });
  const aiExtractedExpired = docFindings.filter((f) => {
    if (!f.extractedExpiryDate) return false;
    const ms = Date.parse(f.extractedExpiryDate);
    return Number.isFinite(ms) && ms <= nowMs;
  });
  const anyExpired = expiredDocs.length > 0 || aiExtractedExpired.length > 0;
  rules.push({
    ruleId: 'HOSP_NO_EXPIRED_LICENSES',
    ruleName: 'Clinical Establishment & Blood Bank Licenses Not Expired',
    passed: !anyExpired,
    blocking: true,
    outcomeImpact: 'reject',
    detail: anyExpired
      ? `Expired medical certificate detected (${[...expiredDocs, ...aiExtractedExpired].map((d) => d.originalName).join(', ')}).`
      : 'All dated hospital & blood bank licenses are currently valid.',
  });

  const rep = hospital.representative;
  const repValid = Boolean(
    rep?.fullName?.trim() &&
      rep?.officialEmail?.trim() &&
      rep?.contactNumber?.trim() &&
      rep?.authorizationLetterRef?.trim()
  );
  rules.push({
    ruleId: 'HOSP_MEDICAL_SIGNATORY_VERIFIABLE',
    ruleName: 'Medical Superintendent / Nodal Officer Mandate Present',
    passed: repValid,
    blocking: true,
    outcomeImpact: 'needs_correction',
    detail: repValid
      ? `Authorized medical signatory "${rep.fullName}" (${rep.designation}) with ref "${rep.authorizationLetterRef}".`
      : 'Incomplete Medical Superintendent or nodal authorization reference.',
  });

  rules.push({
    ruleId: 'HOSP_NOT_SUSPENDED',
    ruleName: 'Medical Institution Not Suspended',
    passed: hospital.status !== 'Suspended',
    blocking: true,
    outcomeImpact: 'escalate_review',
    detail:
      hospital.status !== 'Suspended'
        ? 'Medical institution eligible for verification workflow.'
        : 'Hospital is currently Suspended and requires manual regulatory review.',
  });

  return rules;
}

function buildOrgDeterministicRules(
  org: OrganizationRecord,
  docFindings: DocumentIntelligenceFinding[]
): TrustRuleExecution[] {
  const rules: TrustRuleExecution[] = [];
  const docs = org.documents || [];
  const nowMs = Date.now();

  const requiredCategories = DOCUMENT_REQUIREMENT_RULES.filter(
    (r) =>
      r.requiredFor === 'all' ||
      (Array.isArray(r.requiredFor) && r.requiredFor.includes(org.organizationType))
  ).map((r) => r.category);

  // Community Organizations require organizational/charter proof & coordinator authority — NEVER hospital licenses!
  const criticalRequired = ['org_registration_proof', 'representative_authority'];
  const missingCategories = criticalRequired.filter(
    (cat) =>
      !docs.some(
        (d) =>
          d.category === cat ||
          (cat === 'org_registration_proof' && d.category === 'incorporation_certificate')
      )
  );
  const hasAnyDocs = docs.length > 0;
  rules.push({
    ruleId: 'ORG_MANDATORY_DOCS_PRESENT',
    ruleName: 'Community Organization Registration & Coordinator Proof Uploaded',
    passed: hasAnyDocs && missingCategories.length === 0,
    blocking: true,
    outcomeImpact: 'needs_correction',
    detail:
      !hasAnyDocs
        ? 'No supporting community organization documents uploaded.'
        : missingCategories.length > 0
        ? `Missing mandatory document category: ${missingCategories.join(', ')}.`
        : `Uploaded ${docs.length} community verification document(s) (${requiredCategories.length} categories configured).`,
  });

  rules.push({
    ruleId: 'ORG_NO_CLINICAL_COLLECTION_CLAIM',
    ruleName: 'Community Organization Scoped Strictly to Awareness & Partner Camps',
    passed: true,
    blocking: false,
    outcomeImpact: 'approve_gate',
    detail: `${org.organizationType} accounts do not hold direct blood collection or patient blood request privileges.`,
  });

  const expiredDocs = docs.filter((d) => {
    if (!d.expiresAt) return false;
    const ms = Date.parse(d.expiresAt);
    return Number.isFinite(ms) && ms <= nowMs;
  });
  const aiExtractedExpiredDocs = docFindings.filter((f) => {
    if (!f.extractedExpiryDate) return false;
    const ms = Date.parse(f.extractedExpiryDate);
    return Number.isFinite(ms) && ms <= nowMs;
  });
  const anyExpired = expiredDocs.length > 0 || aiExtractedExpiredDocs.length > 0;
  rules.push({
    ruleId: 'ORG_NO_EXPIRED_CERTIFICATES',
    ruleName: 'Submitted Registration Certificates Not Expired',
    passed: !anyExpired,
    blocking: true,
    outcomeImpact: 'reject',
    detail: anyExpired
      ? `Expired document detected (${[...expiredDocs, ...aiExtractedExpiredDocs].map((d) => d.originalName).join(', ')}).`
      : 'All dated organization documents are valid.',
  });

  const rep = org.representative;
  const repValid = Boolean(
    rep?.fullName?.trim() &&
      rep?.officialEmail?.trim() &&
      rep?.contactNumber?.trim() &&
      rep?.authorizationLetterRef?.trim()
  );
  rules.push({
    ruleId: 'ORG_REPRESENTATIVE_VERIFIABLE',
    ruleName: 'Authorized Community Coordinator Mandate Present',
    passed: repValid,
    blocking: true,
    outcomeImpact: 'needs_correction',
    detail: repValid
      ? `Authorized coordinator "${rep.fullName}" (${rep.designation}) with ref "${rep.authorizationLetterRef}".`
      : 'Incomplete authorized coordinator or authorization letter reference.',
  });

  const notSuspended = org.status !== 'Suspended';
  rules.push({
    ruleId: 'ORG_NOT_SUSPENDED',
    ruleName: 'Organization Not Under Compliance Suspension',
    passed: notSuspended,
    blocking: true,
    outcomeImpact: 'escalate_review',
    detail: notSuspended
      ? 'Account is eligible for community verification workflow.'
      : 'Organization is currently Suspended and requires manual review.',
  });

  return rules;
}

export class GiveBeatTrustEngine {
  /**
   * 1 & 2. Hospital / Licensed Blood Bank Institutional Verification
   */
  async evaluateHospital(
    hospitalId: string,
    options?: TrustEvaluationOptions
  ): Promise<HospitalTrustEvaluationResult | null> {
    const startMs = Date.now();
    const hospStore = getHospitalStore();
    const hospital = hospStore.hospitals.find((h) => h.id === hospitalId);
    if (!hospital) return null;

    const actor = options?.actor || {
      userId: 'trust-engine',
      displayName: 'Give Beat Trust Engine',
      role: 'system',
    };

    const docFindings = await analyzeHospitalDocuments(hospital, { runAi: options?.runAi !== false });
    const institutionalChecks = await verifyHospitalAgainstRegistries(hospital);
    const rulesExecuted = buildHospitalDeterministicRules(hospital, docFindings);
    const riskAlerts = detectHospitalFraudSignals({ hospital, docFindings, institutionalChecks });

    const decisionOut = resolveTrustDecision({
      entityType: 'hospital',
      entityName: hospital.officialName,
      policyAllowsAutoApproval: hospital.status !== 'Suspended',
      docFindings,
      institutionalChecks,
      rulesExecuted,
      riskAlerts,
      requireDocuments: true,
    });

    const verificationId = `VER-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const nowIso = new Date().toISOString();

    const assessment: TrustAssessmentRecord = {
      verificationId,
      entityType: 'hospital',
      entityId: hospital.id,
      entityName: hospital.officialName,
      policyVersion: decisionOut.policyVersion,
      decision: decisionOut.decision,
      decisionLabel: decisionOut.decisionLabel,
      explanation: decisionOut.explanation,
      processingTimeMs: Math.max(1, Date.now() - startMs),
      evaluatedAt: nowIso,
      evaluatedByActorId: actor.userId,
      evaluatedByRole: actor.role,
      aiFindings: docFindings,
      institutionalChecks,
      rulesExecuted,
      riskAlertsTriggered: riskAlerts,
      deterministicGatesPassed: decisionOut.deterministicGatesPassed,
      autoApproved: decisionOut.autoApproved,
      humanReviewerRequired: decisionOut.humanReviewerRequired,
      subsequentCorrections: [],
    };
    saveTrustAssessment(assessment);

    let activationInvitation: InstitutionalActivationInvitation | undefined;
    let activationToken: string | undefined;

    if (options?.applyStateTransitions !== false) {
      const prevStatus = hospital.status;
      if (decisionOut.decision === 'VERIFIED_AUTO_APPROVED') {
        hospital.status = 'Approved';
        hospital.isDemoVerified = true;
        hospital.approvedAt = nowIso;
        hospital.rejectionReason = undefined;
        hospital.reviewNote = `Automated Hospital Verification Approved (${verificationId}).`;

        const invite = createInstitutionalActivationInvitation({
          orgId: hospital.id,
          orgName: hospital.officialName,
          organizationType: hospital.facilityType,
          recipientEmail: hospital.representative.officialEmail || hospital.officialEmail,
          recipientName: hospital.representative.fullName,
        });
        activationInvitation = invite.invitation;
        activationToken = invite.activationToken;
        hospital.activationTokenId = invite.invitation.id;

        pushHospitalNotification({
          hospitalId: hospital.id,
          title: 'Hospital Approved — Complete Account Activation',
          message: `${hospital.officialName} passed regulatory & document verification (${verificationId}). Activate hospital login credentials using invitation ${invite.invitation.tokenPreview}.`,
          severity: 'success',
        });
      } else if (decisionOut.decision === 'NEEDS_CORRECTION') {
        hospital.status = 'Needs Correction';
        hospital.isDemoVerified = false;
        hospital.rejectionReason = decisionOut.explanation;
        hospital.reviewNote = decisionOut.explanation;
        pushHospitalNotification({
          hospitalId: hospital.id,
          title: 'Hospital Verification Needs Correction',
          message: decisionOut.explanation,
          severity: 'warning',
        });
      } else if (decisionOut.decision === 'REJECTED') {
        hospital.status = 'Rejected';
        hospital.isDemoVerified = false;
        hospital.rejectionReason = decisionOut.explanation;
        hospital.reviewNote = decisionOut.explanation;
        pushHospitalNotification({
          hospitalId: hospital.id,
          title: 'Hospital Application Declined',
          message: decisionOut.explanation,
          severity: 'error',
        });
      } else {
        hospital.status = 'Under Review';
        hospital.isDemoVerified = false;
        hospital.reviewNote = decisionOut.explanation;
        pushHospitalNotification({
          hospitalId: hospital.id,
          title: 'Hospital Application Under Review',
          message: decisionOut.explanation,
          severity: 'info',
        });
      }
      hospital.updatedAt = nowIso;
      appendAudit({
        entityType: 'hospital',
        entityId: hospital.id,
        entityName: hospital.officialName,
        action: `Trust Engine evaluated hospital -> ${decisionOut.decisionLabel}`,
        actorId: actor.userId,
        actorRole: actor.role === 'system' ? 'system' : (actor.role as any),
        previousStatus: prevStatus,
        newStatus: hospital.status,
        reason: decisionOut.explanation.slice(0, 320),
      });
      saveStore();
      saveHospitalStore();
    }

    appendTrustLedgerEntry({
      verificationId,
      entityType: 'hospital',
      entityId: hospital.id,
      entityName: hospital.officialName,
      documentRefs: (hospital.documents || []).map((d) => ({
        docId: d.id,
        originalName: d.originalName,
        sha256Prefix:
          hospStore.documentFiles[d.id]?.sha256?.slice(0, 12) ||
          docFindings.find((f) => f.docId === d.id)?.sha256Prefix ||
          'unavailable',
      })),
      extractedInfoSummary: docFindings.flatMap((f) => f.findingsSummary).slice(0, 12),
      externalVerificationSources: institutionalChecks.map((c) => ({
        registryName: c.registryName,
        status: c.status,
        available: c.available,
        sourceMode: c.sourceMode,
        checkedAt: c.checkedAt,
      })),
      rulesExecutedSummary: rulesExecuted.map((r) => ({
        ruleId: r.ruleId,
        passed: r.passed,
        blocking: r.blocking,
      })),
      aiModel: TRUST_ENGINE_AI_MODEL,
      policyVersion: TRUST_POLICY_VERSION,
      decision: decisionOut.decision,
      explanation: decisionOut.explanation,
      timestamp: nowIso,
    });

    return {
      assessment,
      hospital,
      activationInvitation,
      activationToken,
    };
  }

  /**
   * 3. Community Organization Registration Verification
   */
  async evaluateOrganization(
    orgId: string,
    options?: TrustEvaluationOptions
  ): Promise<OrganizationTrustEvaluationResult | null> {
    const startMs = Date.now();
    const store = getStore();
    const org = store.organizations.find((o) => o.id === orgId);
    if (!org) return null;

    const actor = options?.actor || {
      userId: 'trust-engine',
      displayName: 'Give Beat Trust Engine',
      role: 'system',
    };

    const docFindings = await analyzeOrganizationDocuments(org, { runAi: options?.runAi !== false });
    const institutionalChecks = await verifyOrganizationAgainstRegistries(org);
    const rulesExecuted = buildOrgDeterministicRules(org, docFindings);
    const riskAlerts = detectOrganizationFraudSignals({ org, docFindings, institutionalChecks });

    const decisionOut = resolveTrustDecision({
      entityType: 'organization',
      entityName: org.officialName,
      policyAllowsAutoApproval: org.status !== 'Suspended',
      docFindings,
      institutionalChecks,
      rulesExecuted,
      riskAlerts,
      requireDocuments: true,
    });

    const verificationId = `VER-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const elapsedMs = Math.max(1, Date.now() - startMs);

    const assessment: TrustAssessmentRecord = {
      verificationId,
      entityType: 'organization',
      entityId: org.id,
      entityName: org.officialName,
      policyVersion: decisionOut.policyVersion,
      decision: decisionOut.decision,
      decisionLabel: decisionOut.decisionLabel,
      explanation: decisionOut.explanation,
      processingTimeMs: elapsedMs,
      evaluatedAt: nowIso,
      evaluatedByActorId: actor.userId,
      evaluatedByRole: actor.role,
      aiFindings: docFindings,
      institutionalChecks,
      rulesExecuted,
      riskAlertsTriggered: riskAlerts,
      deterministicGatesPassed: decisionOut.deterministicGatesPassed,
      autoApproved: decisionOut.autoApproved,
      humanReviewerRequired: decisionOut.humanReviewerRequired,
      subsequentCorrections: [],
    };
    saveTrustAssessment(assessment);

    let activationInvitation: InstitutionalActivationInvitation | undefined;
    let activationToken: string | undefined;

    if (options?.applyStateTransitions !== false) {
      const prevStatus = org.status;
      if (decisionOut.decision === 'VERIFIED_AUTO_APPROVED') {
        org.status = 'Approved';
        org.isDemoVerified = true;
        org.approvedAt = nowIso;
        org.rejectionReason = undefined;
        org.reviewNote = `Automated Trust Engine Approval (${verificationId}, policy ${TRUST_POLICY_VERSION}).`;

        const invite = createInstitutionalActivationInvitation({
          orgId: org.id,
          orgName: org.officialName,
          organizationType: org.organizationType,
          recipientEmail: org.representative.officialEmail || org.officialEmail,
          recipientName: org.representative.fullName,
        });
        activationInvitation = invite.invitation;
        activationToken = invite.activationToken;

        pushOrgNotification({
          orgId: org.id,
          title: 'Verification Approved — Institutional Activation Issued',
          message: `${org.officialName} passed all documentary and independent registry checks (${verificationId}). Use your activation invitation (${invite.invitation.tokenPreview}) to activate institutional dashboard privileges.`,
          severity: 'success',
        });
      } else if (decisionOut.decision === 'NEEDS_CORRECTION') {
        org.status = 'Additional Documents Required';
        org.isDemoVerified = false;
        org.rejectionReason = decisionOut.explanation;
        org.reviewNote = decisionOut.explanation;
        pushOrgNotification({
          orgId: org.id,
          title: 'Corrections Required for Verification',
          message: decisionOut.explanation,
          severity: 'warning',
        });
      } else if (decisionOut.decision === 'REJECTED') {
        org.status = 'Rejected';
        org.isDemoVerified = false;
        org.rejectionReason = decisionOut.explanation;
        org.reviewNote = decisionOut.explanation;
        pushOrgNotification({
          orgId: org.id,
          title: 'Organization Verification Declined',
          message: decisionOut.explanation,
          severity: 'error',
        });
      } else {
        // UNDER_REVIEW — fail safely, preserve pending, never auto-approve
        org.status = 'Under Review';
        org.isDemoVerified = false;
        org.reviewNote = decisionOut.explanation;
        pushOrgNotification({
          orgId: org.id,
          title: 'Application Under Authorized Review',
          message: decisionOut.explanation,
          severity: 'info',
        });
      }
      org.updatedAt = nowIso;

      appendAudit({
        entityType: 'organization',
        entityId: org.id,
        entityName: org.officialName,
        action: `Trust Engine evaluated organization -> ${decisionOut.decisionLabel}`,
        actorId: actor.userId,
        actorRole: actor.role === 'system' ? 'system' : (actor.role as any),
        previousStatus: prevStatus,
        newStatus: org.status,
        reason: decisionOut.explanation.slice(0, 320),
      });
      saveStore();
    }

    appendTrustLedgerEntry({
      verificationId,
      entityType: 'organization',
      entityId: org.id,
      entityName: org.officialName,
      documentRefs: (org.documents || []).map((d) => ({
        docId: d.id,
        originalName: d.originalName,
        sha256Prefix:
          store.documentFiles[d.id]?.sha256?.slice(0, 12) ||
          docFindings.find((f) => f.docId === d.id)?.sha256Prefix ||
          'unavailable',
      })),
      extractedInfoSummary: docFindings.flatMap((f) => f.findingsSummary).slice(0, 12),
      externalVerificationSources: institutionalChecks.map((c) => ({
        registryName: c.registryName,
        status: c.status,
        available: c.available,
        sourceMode: c.sourceMode,
        checkedAt: c.checkedAt,
      })),
      rulesExecutedSummary: rulesExecuted.map((r) => ({
        ruleId: r.ruleId,
        passed: r.passed,
        blocking: r.blocking,
      })),
      aiModel: TRUST_ENGINE_AI_MODEL,
      policyVersion: TRUST_POLICY_VERSION,
      decision: decisionOut.decision,
      explanation: decisionOut.explanation,
      timestamp: nowIso,
    });

    return {
      assessment,
      organization: org,
      activationInvitation,
      activationToken,
    };
  }

  /**
   * 3b. Public Organization Application (/organizations/apply) Evaluation
   */
  async evaluateOrgApplication(
    appId: string,
    options?: TrustEvaluationOptions
  ): Promise<{
    assessment: TrustAssessmentRecord;
    activationInvitation?: InstitutionalActivationInvitation;
  } | null> {
    const startMs = Date.now();
    const app = findOrgApplication(appId) || loadOrgApplications().find((a) => a.id === appId);
    if (!app) return null;

    const actor = options?.actor || {
      userId: 'trust-engine',
      displayName: 'Give Beat Trust Engine',
      role: 'system',
    };

    const institutionalChecks = await verifyOrgApplicationAgainstRegistries(app);

    const rulesExecuted: TrustRuleExecution[] = [
      {
        ruleId: 'APP_DOCS_ATTACHED',
        ruleName: 'Compliance Certificates Attached to Application',
        passed: (app.documents || []).length >= 2,
        blocking: true,
        outcomeImpact: 'needs_correction',
        detail:
          (app.documents || []).length >= 2
            ? `${app.documents.length} compliance document declarations attached.`
            : 'Application is missing required compliance documents (need license/registration + authority letter).',
      },
      {
        ruleId: 'APP_REPRESENTATIVE_DECLARED',
        ruleName: 'Authorized Signatory & Letter Reference Declared',
        passed: Boolean(
          app.representative?.fullName &&
            app.representative?.officialEmail &&
            app.representative?.authorizationLetterRef &&
            app.representative.authorizationLetterRef !== 'PENDING-UPLOAD'
        ),
        blocking: true,
        outcomeImpact: 'needs_correction',
        detail: 'Authorized signatory name, email, and board resolution reference checked.',
      },
      {
        ruleId: 'APP_NO_UNVERIFIED_SAMPLE_BYPASS',
        ruleName: 'Public Form Requires Authoritative Binary Audit Before Auto-Approval',
        passed: false,
        blocking: true,
        outcomeImpact: 'escalate_review',
        detail:
          'Public applications without scanned PDF binaries must undergo document upload or human verification before approval.',
      },
    ];

    const riskAlerts = detectOrgApplicationFraudSignals({ app, institutionalChecks });

    const decisionOut = resolveTrustDecision({
      entityType: 'org_application',
      entityName: app.officialName,
      policyAllowsAutoApproval: false, // Public applications require binary inspection or authorized admin review
      docFindings: [],
      institutionalChecks,
      rulesExecuted,
      riskAlerts,
      requireDocuments: false,
    });

    const verificationId = `VER-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const assessment: TrustAssessmentRecord = {
      verificationId,
      entityType: 'org_application',
      entityId: app.id,
      entityName: app.officialName,
      applicationId: app.id,
      policyVersion: decisionOut.policyVersion,
      decision: decisionOut.decision,
      decisionLabel: decisionOut.decisionLabel,
      explanation: decisionOut.explanation,
      processingTimeMs: Math.max(1, Date.now() - startMs),
      evaluatedAt: nowIso,
      evaluatedByActorId: actor.userId,
      evaluatedByRole: actor.role,
      aiFindings: [],
      institutionalChecks,
      rulesExecuted,
      riskAlertsTriggered: riskAlerts,
      deterministicGatesPassed: decisionOut.deterministicGatesPassed,
      autoApproved: false,
      humanReviewerRequired: decisionOut.humanReviewerRequired,
      subsequentCorrections: [],
    };
    saveTrustAssessment(assessment);

    if (options?.applyStateTransitions !== false) {
      if (decisionOut.decision === 'NEEDS_CORRECTION') {
        updateOrgApplicationDecision(app.id, 'UnderClarification', decisionOut.explanation);
      } else if (decisionOut.decision === 'REJECTED') {
        updateOrgApplicationDecision(app.id, 'Rejected', decisionOut.explanation);
      } else {
        updateOrgApplicationDecision(app.id, 'PendingReview', decisionOut.explanation);
      }
    }

    appendTrustLedgerEntry({
      verificationId,
      entityType: 'org_application',
      entityId: app.id,
      entityName: app.officialName,
      applicationId: app.id,
      documentRefs: (app.documents || []).map((d) => ({
        docId: d.id,
        originalName: d.fileName,
        sha256Prefix: 'declared-app-doc',
      })),
      extractedInfoSummary: [`Public Application submitted by ${app.applicantEmail}`],
      externalVerificationSources: institutionalChecks.map((c) => ({
        registryName: c.registryName,
        status: c.status,
        available: c.available,
        sourceMode: c.sourceMode,
        checkedAt: c.checkedAt,
      })),
      rulesExecutedSummary: rulesExecuted.map((r) => ({
        ruleId: r.ruleId,
        passed: r.passed,
        blocking: r.blocking,
      })),
      aiModel: TRUST_ENGINE_AI_MODEL,
      policyVersion: TRUST_POLICY_VERSION,
      decision: decisionOut.decision,
      explanation: decisionOut.explanation,
      timestamp: nowIso,
    });

    return { assessment };
  }

  /**
   * 4. Blood Camp Authorization Verification (12-Status Lifecycle + Medical Partner Gate)
   */
  async evaluateBloodCamp(
    campId: string,
    options?: TrustEvaluationOptions
  ): Promise<TrustAssessmentRecord | null> {
    const startMs = Date.now();
    const store = getStore();
    const hospStore = getHospitalStore();
    const camp = store.camps.find((c) => c.id === campId);
    if (!camp) return null;

    const parentOrg = store.organizations.find((o) => o.id === camp.orgId);
    const partnerHospital = camp.partnerHospitalId
      ? hospStore.hospitals.find((h) => h.id === camp.partnerHospitalId)
      : hospStore.hospitals.find(
          (h) => h.officialName.trim().toLowerCase() === camp.participatingBloodBank.trim().toLowerCase()
        );
    const actor = options?.actor || {
      userId: 'trust-engine',
      displayName: 'Give Beat Trust Engine',
      role: 'system',
    };

    const institutionalChecks = await verifyCampBloodBankLicense(camp, parentOrg, partnerHospital);

    const rulesExecuted: TrustRuleExecution[] = [
      {
        ruleId: 'CAMP_PARENT_ORG_APPROVED',
        ruleName: 'Parent Community Organization Holds Active Approved Status',
        passed: Boolean(parentOrg && parentOrg.status === 'Approved'),
        blocking: true,
        outcomeImpact: 'reject',
        detail:
          parentOrg && parentOrg.status === 'Approved'
            ? `Parent community org "${parentOrg.officialName}" is Approved.`
            : 'Parent community organization is not Approved; camps cannot be authorized.',
      },
      {
        ruleId: 'CAMP_LICENSED_MEDICAL_PARTNER_CONFIRMED',
        ruleName: 'Verified Hospital / Blood Bank Partner Linked & Confirmed',
        passed: Boolean(
          partnerHospital &&
            partnerHospital.status === 'Approved' &&
            camp.partnerConfirmedAt
        ),
        blocking: true,
        outcomeImpact: partnerHospital && !camp.partnerConfirmedAt ? 'escalate_review' : 'needs_correction',
        detail: !partnerHospital
          ? 'Camp proposal must link a verified Hospital / Licensed Blood Bank medical partner.'
          : !camp.partnerConfirmedAt
          ? `Linked medical partner "${partnerHospital.officialName}" has not yet confirmed supervision (status: Awaiting Medical Partner).`
          : `Medical partner "${partnerHospital.officialName}" confirmed on ${camp.partnerConfirmedAt.slice(0, 10)}.`,
      },
      {
        ruleId: 'CAMP_SEPARATE_AUTHORIZATION_WORKFLOW',
        ruleName: 'Camp Venue NOC & Medical Compliance References Present',
        passed: Boolean(
          camp.participatingBloodBank?.trim() &&
            camp.bloodBankLicenseDetails?.trim() &&
            camp.venuePermissionRef?.trim() &&
            camp.campApprovalsRef?.trim()
        ),
        blocking: true,
        outcomeImpact: 'needs_correction',
        detail:
          'Verified supervising CDSCO-licensed blood bank details, venue NOC reference, and SBTC intimation reference.',
      },
      {
        ruleId: 'CAMP_MEDICAL_SAFETY_ARRANGED',
        ruleName: 'Medical Team & Emergency Safety Protocol Documented',
        passed: Boolean(camp.medicalTeamInfo?.trim() && camp.safetyArrangements?.trim()),
        blocking: true,
        outcomeImpact: 'needs_correction',
        detail: 'Medical staff roster and cold-chain/fainting emergency arrangements validated.',
      },
      {
        ruleId: 'CAMP_NO_VENUE_CONFLICT',
        ruleName: 'No Overlapping Date / Venue / Proximity Conflict',
        passed: !camp.suspiciousFlag?.flagged,
        blocking: true,
        outcomeImpact: 'escalate_review',
        detail: camp.suspiciousFlag?.flagged
          ? camp.suspiciousFlag.reason
          : 'No competing camp conflicts within 500m on proposed date.',
      },
    ];

    const riskAlerts = detectCampFraudSignals({ camp, institutionalChecks });

    const decisionOut = resolveTrustDecision({
      entityType: 'blood_camp',
      entityName: camp.campName,
      policyAllowsAutoApproval: true,
      docFindings: [],
      institutionalChecks,
      rulesExecuted,
      riskAlerts,
      requireDocuments: false,
    });

    const verificationId = `VER-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const assessment: TrustAssessmentRecord = {
      verificationId,
      entityType: 'blood_camp',
      entityId: camp.id,
      entityName: camp.campName,
      policyVersion: decisionOut.policyVersion,
      decision: decisionOut.decision,
      decisionLabel: decisionOut.decisionLabel,
      explanation: decisionOut.explanation,
      processingTimeMs: Math.max(1, Date.now() - startMs),
      evaluatedAt: nowIso,
      evaluatedByActorId: actor.userId,
      evaluatedByRole: actor.role,
      aiFindings: [],
      institutionalChecks,
      rulesExecuted,
      riskAlertsTriggered: riskAlerts,
      deterministicGatesPassed: decisionOut.deterministicGatesPassed,
      autoApproved: decisionOut.autoApproved,
      humanReviewerRequired: decisionOut.humanReviewerRequired,
      subsequentCorrections: [],
    };
    saveTrustAssessment(assessment);

    if (options?.applyStateTransitions !== false && camp.status !== 'Draft') {
      const prevStatus = camp.status;
      if (decisionOut.decision === 'VERIFIED_AUTO_APPROVED') {
        camp.status = 'Approved';
        camp.isDemoVerified = true;
        camp.approvedAt = nowIso;
        camp.reviewNote = `Automated Camp Trust Approval (${verificationId}).`;
        pushOrgNotification({
          orgId: camp.orgId,
          title: `Camp "${camp.campName}" Approved`,
          message: `Passed supervising blood bank license & safety checks (${verificationId}).`,
          severity: 'success',
        });
      } else if (decisionOut.decision === 'NEEDS_CORRECTION') {
        camp.status = 'Needs Correction';
        camp.isDemoVerified = false;
        camp.rejectionReason = decisionOut.explanation;
      } else if (decisionOut.decision === 'REJECTED') {
        camp.status = 'Rejected';
        camp.isDemoVerified = false;
        camp.rejectionReason = decisionOut.explanation;
      } else if (partnerHospital && !camp.partnerConfirmedAt) {
        camp.status = 'Awaiting Medical Partner';
        camp.isDemoVerified = false;
        camp.reviewNote = `Awaiting medical supervision confirmation from ${partnerHospital.officialName}.`;
      } else {
        camp.status = 'Awaiting Authorization';
        camp.isDemoVerified = false;
        camp.reviewNote = decisionOut.explanation;
      }
      camp.updatedAt = nowIso;
      appendAudit({
        entityType: 'camp',
        entityId: camp.id,
        entityName: camp.campName,
        action: `Trust Engine evaluated blood camp -> ${decisionOut.decisionLabel}`,
        actorId: actor.userId,
        actorRole: actor.role === 'system' ? 'system' : (actor.role as any),
        previousStatus: prevStatus,
        newStatus: camp.status,
        reason: decisionOut.explanation.slice(0, 320),
      });
      saveStore();
    }

    appendTrustLedgerEntry({
      verificationId,
      entityType: 'blood_camp',
      entityId: camp.id,
      entityName: camp.campName,
      documentRefs: [],
      extractedInfoSummary: [
        `Supervising Blood Bank: ${camp.participatingBloodBank} (${camp.bloodBankLicenseDetails})`,
      ],
      externalVerificationSources: institutionalChecks.map((c) => ({
        registryName: c.registryName,
        status: c.status,
        available: c.available,
        sourceMode: c.sourceMode,
        checkedAt: c.checkedAt,
      })),
      rulesExecutedSummary: rulesExecuted.map((r) => ({
        ruleId: r.ruleId,
        passed: r.passed,
        blocking: r.blocking,
      })),
      aiModel: TRUST_ENGINE_AI_MODEL,
      policyVersion: TRUST_POLICY_VERSION,
      decision: decisionOut.decision,
      explanation: decisionOut.explanation,
      timestamp: nowIso,
    });

    return assessment;
  }

  /**
   * 5. Hospital & Recipient Blood Request Authenticity Evaluation
   */
  async evaluateBloodRequest(
    requestId: string,
    options?: TrustEvaluationOptions
  ): Promise<TrustAssessmentRecord | null> {
    const startMs = Date.now();
    const request = getStoredRequestById(requestId);
    if (!request) return null;

    const actor = options?.actor || {
      userId: 'trust-engine',
      displayName: 'Give Beat Trust Engine',
      role: 'system',
    };

    const docFindings = await analyzeRequestDocuments(request, { runAi: options?.runAi !== false });
    const reqEval = await evaluateRequestVerificationChecks(request, docFindings);
    const riskAlerts = detectRequestFraudSignals({ request, docFindings });

    // Policy: ONLY Approved & activated HOSPITAL institutional accounts with clean checks + requisition ref auto-verify.
    const policyAllowsAuto =
      String(request.createdByRole || '').toUpperCase() === 'HOSPITAL' &&
      !request.migrationNeedsReview &&
      request.hospitalVerificationStatus === 'Verified Institution' &&
      Boolean(request.requisitionRef && request.requisitionRef.trim().length >= 3);

    const decisionOut = resolveTrustDecision({
      entityType: 'blood_request',
      entityName: `${request.requestCode} · ${request.hospitalName}`,
      policyAllowsAutoApproval: policyAllowsAuto,
      docFindings,
      institutionalChecks: reqEval.institutionalChecks,
      rulesExecuted: reqEval.rulesExecuted,
      riskAlerts,
      requireDocuments: false,
    });

    const verificationId = `VER-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const assessment: TrustAssessmentRecord = {
      verificationId,
      entityType: 'blood_request',
      entityId: request.id,
      entityName: `${request.requestCode} · ${request.hospitalName}`,
      policyVersion: decisionOut.policyVersion,
      decision: decisionOut.decision,
      decisionLabel: decisionOut.decisionLabel,
      explanation: decisionOut.explanation,
      processingTimeMs: Math.max(1, Date.now() - startMs),
      evaluatedAt: nowIso,
      evaluatedByActorId: actor.userId,
      evaluatedByRole: actor.role,
      aiFindings: docFindings,
      institutionalChecks: reqEval.institutionalChecks,
      rulesExecuted: reqEval.rulesExecuted,
      riskAlertsTriggered: riskAlerts,
      deterministicGatesPassed: decisionOut.deterministicGatesPassed,
      autoApproved: decisionOut.autoApproved,
      humanReviewerRequired: decisionOut.humanReviewerRequired,
      subsequentCorrections: [],
    };
    saveTrustAssessment(assessment);

    if (
      options?.applyStateTransitions !== false &&
      request.lifecycleStatus !== 'Draft' &&
      request.lifecycleStatus !== 'Fulfilled' &&
      request.lifecycleStatus !== 'Cancelled' &&
      request.lifecycleStatus !== 'Expired'
    ) {
      if (decisionOut.decision === 'REJECTED') {
        transitionStoredRequestLifecycle({
          requestId: request.id,
          targetLifecycle: 'Rejected',
          actor,
          actionLabel: `Trust Engine rejected request (${verificationId})`,
          rejectionReason: decisionOut.explanation,
          notes: decisionOut.explanation,
        });
      } else if (decisionOut.decision === 'NEEDS_CORRECTION') {
        transitionStoredRequestLifecycle({
          requestId: request.id,
          targetLifecycle: 'Needs Correction',
          actor,
          actionLabel: `Trust Engine requested corrections (${verificationId})`,
          correctionReason: decisionOut.explanation,
          notes: decisionOut.explanation,
        });
      } else if (decisionOut.decision === 'UNDER_REVIEW' && riskAlerts.some((a) => a.severity === 'high' || a.severity === 'critical')) {
        transitionStoredRequestLifecycle({
          requestId: request.id,
          targetLifecycle: 'Under Review',
          actor,
          actionLabel: `Trust Engine escalated request due to risk alerts (${verificationId})`,
          flaggedSuspicious: true,
          flagReason: riskAlerts.map((a) => a.indicator).join('; '),
          escalated: true,
          escalatedReason: decisionOut.explanation,
          notes: decisionOut.explanation,
        });
      }
    }

    appendTrustLedgerEntry({
      verificationId,
      entityType: 'blood_request',
      entityId: request.id,
      entityName: `${request.requestCode} · ${request.hospitalName}`,
      documentRefs: (request.documents || []).map((d) => ({
        docId: d.id,
        originalName: d.originalName,
        sha256Prefix: d.sha256Prefix || 'req-doc',
      })),
      extractedInfoSummary: docFindings.flatMap((f) => f.findingsSummary).slice(0, 12),
      externalVerificationSources: reqEval.institutionalChecks.map((c) => ({
        registryName: c.registryName,
        status: c.status,
        available: c.available,
        sourceMode: c.sourceMode,
        checkedAt: c.checkedAt,
      })),
      rulesExecutedSummary: reqEval.rulesExecuted.map((r) => ({
        ruleId: r.ruleId,
        passed: r.passed,
        blocking: r.blocking,
      })),
      aiModel: TRUST_ENGINE_AI_MODEL,
      policyVersion: TRUST_POLICY_VERSION,
      decision: decisionOut.decision,
      explanation: decisionOut.explanation,
      timestamp: nowIso,
    });

    return assessment;
  }

  /**
   * Provision institutional activation invitation when an admin manually approves an Org / Application
   */
  issueActivationInvitationForApprovedOrg(org: OrganizationRecord, reviewerIdentity: string): {
    invitation: InstitutionalActivationInvitation;
    activationToken: string;
  } {
    const invite = createInstitutionalActivationInvitation({
      orgId: org.id,
      orgName: org.officialName,
      organizationType: org.organizationType,
      recipientEmail: org.representative.officialEmail || org.officialEmail,
      recipientName: org.representative.fullName,
    });

    pushOrgNotification({
      orgId: org.id,
      title: 'Community Organization Activation Invitation Ready',
      message: `Approved by ${reviewerIdentity}. Representative ${org.representative.fullName} can activate community coordinator privileges using invitation ${invite.invitation.tokenPreview}.`,
      severity: 'success',
    });

    appendTrustLedgerEntry({
      verificationId: `VER-HUMAN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      entityType: 'organization',
      entityId: org.id,
      entityName: org.officialName,
      documentRefs: [],
      extractedInfoSummary: [`Issued activation invitation ${invite.invitation.id} to ${invite.invitation.recipientEmail}`],
      externalVerificationSources: [],
      rulesExecutedSummary: [],
      aiModel: 'none-human-review',
      policyVersion: TRUST_POLICY_VERSION,
      decision: 'HUMAN_OVERRIDE',
      explanation: `Authorized Trust Reviewer approved community org "${org.officialName}" and issued activation invitation.`,
      reviewerIdentity,
    });

    appendAssessmentHumanAction({
      entityType: 'organization',
      entityId: org.id,
      reviewerIdentity,
      humanDecisionOverride: 'Approved',
      correctionSummary: `Issued activation invitation ${invite.invitation.id}`,
    });

    return invite;
  }

  issueActivationInvitationForApprovedHospital(hospital: HospitalRecord, reviewerIdentity: string): {
    invitation: InstitutionalActivationInvitation;
    activationToken: string;
  } {
    const invite = createInstitutionalActivationInvitation({
      orgId: hospital.id,
      orgName: hospital.officialName,
      organizationType: hospital.facilityType,
      recipientEmail: hospital.representative.officialEmail || hospital.officialEmail,
      recipientName: hospital.representative.fullName,
    });

    hospital.activationTokenId = invite.invitation.id;
    pushHospitalNotification({
      hospitalId: hospital.id,
      title: 'Hospital Portal Activation Ready',
      message: `Approved by ${reviewerIdentity}. Complete institutional account activation (${invite.invitation.tokenPreview}) to enable Hospital Portal login and patient blood requests.`,
      severity: 'success',
    });

    appendTrustLedgerEntry({
      verificationId: `VER-HUMAN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      entityType: 'hospital',
      entityId: hospital.id,
      entityName: hospital.officialName,
      documentRefs: [],
      extractedInfoSummary: [`Issued hospital activation invitation ${invite.invitation.id} to ${invite.invitation.recipientEmail}`],
      externalVerificationSources: [],
      rulesExecutedSummary: [],
      aiModel: 'none-human-review',
      policyVersion: TRUST_POLICY_VERSION,
      decision: 'HUMAN_OVERRIDE',
      explanation: `Authorized Trust Reviewer approved hospital "${hospital.officialName}" and issued activation invitation.`,
      reviewerIdentity,
    });

    appendAssessmentHumanAction({
      entityType: 'hospital',
      entityId: hospital.id,
      reviewerIdentity,
      humanDecisionOverride: 'Approved',
      correctionSummary: `Issued hospital activation invitation ${invite.invitation.id}`,
    });

    return invite;
  }

  /**
   * Suspicious Account Activity & Post-Verification Modification Handling
   */
  handleSuspiciousActivity(params: {
    actorId: string;
    actorName: string;
    code: string;
    indicator: string;
    evidence: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    recommendedAction: string;
  }) {
    const alert = recordAccountActivityAlert(params);
    appendTrustLedgerEntry({
      verificationId: `VER-ACT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      entityType: 'account_activity',
      entityId: params.actorId,
      entityName: params.actorName,
      documentRefs: [],
      extractedInfoSummary: [params.evidence],
      externalVerificationSources: [],
      rulesExecutedSummary: [],
      aiModel: 'deterministic-anomaly-detector',
      policyVersion: TRUST_POLICY_VERSION,
      decision: 'ACTIVITY_ALERT',
      explanation: `${params.indicator}: ${params.evidence}`,
    });
    return alert;
  }

  recordHumanReviewDecision(params: {
    entityType: TrustEntityType;
    entityId: string;
    entityName: string;
    reviewerIdentity: string;
    decisionLabel: string;
    reason?: string;
    docRefs?: Array<{ docId: string; originalName: string; sha256Prefix: string }>;
  }) {
    appendAssessmentHumanAction({
      entityType: params.entityType,
      entityId: params.entityId,
      reviewerIdentity: params.reviewerIdentity,
      humanDecisionOverride: params.decisionLabel,
      correctionSummary: params.reason,
    });
    return appendTrustLedgerEntry({
      verificationId: `VER-HUMAN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      entityType: params.entityType,
      entityId: params.entityId,
      entityName: params.entityName,
      documentRefs: params.docRefs || [],
      extractedInfoSummary: [],
      externalVerificationSources: [],
      rulesExecutedSummary: [],
      aiModel: 'human-review',
      policyVersion: TRUST_POLICY_VERSION,
      decision: 'HUMAN_OVERRIDE',
      explanation: params.reason || `Human administrator set status to ${params.decisionLabel}.`,
      reviewerIdentity: params.reviewerIdentity,
      correctionNote: params.reason,
    });
  }

  createProvisionedOrgFromApprovedApplication(appId: string, reviewerIdentity: string): {
    organization?: OrganizationRecord;
    invitation?: InstitutionalActivationInvitation;
    activationToken?: string;
  } {
    const app = findOrgApplication(appId);
    if (!app) return {};
    const store = getStore();
    let org = store.organizations.find(
      (o) =>
        o.registrationNumber.toLowerCase() === app.registrationNumber.toLowerCase() ||
        o.officialEmail.toLowerCase() === app.officialEmail.toLowerCase()
    );

    if (!org) {
      const nowIso = new Date().toISOString();
      const ownerId = crypto
        .createHash('sha256')
        .update(app.applicantEmail.trim().toLowerCase())
        .digest('hex')
        .slice(0, 14);
      org = {
        id: `org-${crypto.randomUUID().slice(0, 12)}`,
        ownerId: `usr_${ownerId}`,
        officialName: app.officialName,
        organizationType: app.organizationType,
        registrationNumber: app.registrationNumber,
        yearOfEstablishment: app.yearOfEstablishment,
        officialEmail: app.officialEmail,
        officialPhone: app.officialPhone,
        registeredAddress: app.registeredAddress,
        country: app.country || DEFAULT_COUNTRY_NAME,
        state: app.state,
        district: app.district || app.city,
        city: app.city,
        area: app.area,
        pinCode: app.pinCode,
        locationId: buildLocationId(
          app.country || DEFAULT_COUNTRY_NAME,
          app.state,
          app.district || app.city,
          app.city,
          app.area || '',
          app.pinCode
        ),
        representative: {
          fullName: app.representative.fullName,
          designation: app.representative.designation,
          officialEmail: app.representative.officialEmail,
          contactNumber: app.representative.contactNumber,
          authorizationLetterRef: app.representative.authorizationLetterRef,
          authorityProofSummary: app.representative.authorityProofSummary || 'Verified via /organizations/apply',
        },
        status: 'Approved',
        isDemoVerified: true,
        reviewNote: `Approved by ${reviewerIdentity} via Give Beat verification workflow.`,
        documents: [],
        createdAt: app.submittedAt,
        updatedAt: nowIso,
        submittedAt: app.submittedAt,
        approvedAt: nowIso,
      };
      store.organizations.unshift(org);
    }

    const invite = this.issueActivationInvitationForApprovedOrg(org, reviewerIdentity);
    saveStore();
    return { organization: org, ...invite };
  }

  /**
   * 11. Trust Engine Monitoring Overview (Restricted to Authorized Admins)
   */
  getOverview(): TrustEngineOverviewDTO {
    const assessments = loadTrustAssessments();
    const alerts = loadTrustAlerts();
    const ledger = loadAuditLedger();
    const ledgerIntegrity = verifyAuditLedgerIntegrity(ledger);
    const invitations = getPublicInvitations();

    const store = getStore();
    const hospStore = getHospitalStore();
    const requests = loadStoredRequests();

    const automatedApprovals = assessments.filter((a) => a.decision === 'VERIFIED_AUTO_APPROVED').length;
    const needsCorrection = assessments.filter((a) => a.decision === 'NEEDS_CORRECTION').length;
    const escalatedUnderReview = assessments.filter((a) => a.decision === 'UNDER_REVIEW').length;
    const rejected = assessments.filter((a) => a.decision === 'REJECTED').length;

    const pendingHospitals = hospStore.hospitals.filter(
      (h) => h.status === 'Pending Application' || h.status === 'Under Review'
    ).length;
    const pendingOrgs = store.organizations.filter(
      (o) => o.status === 'Submitted' || o.status === 'Under Review'
    ).length;
    const pendingReqs = requests.filter(
      (r) => !r.isSynthetic && (r.lifecycleStatus === 'Submitted' || r.lifecycleStatus === 'Under Review')
    ).length;

    const failedChecksCount = assessments.reduce(
      (acc, a) => acc + a.rulesExecuted.filter((r) => !r.passed).length,
      0
    );
    const duplicateAlertsCount = alerts.filter(
      (a) => a.code.includes('DUPLICATE') || a.code.includes('HASH_REUSE')
    ).length;
    const openAlertsCount = alerts.filter((a) => a.status === 'open').length;

    const totalMs = assessments.reduce((sum, a) => sum + (a.processingTimeMs || 0), 0);
    const averageVerificationTimeMs =
      assessments.length > 0 ? Math.round(totalMs / assessments.length) : 0;

    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY'
    );

    const sourceAvailability: TrustEngineOverviewDTO['sourceAvailability'] = [
      {
        id: 'ai-doc-intel',
        name: `Gemini Document Intelligence (${TRUST_ENGINE_AI_MODEL})`,
        category: 'ai_ocr',
        available: geminiConfigured,
        mode: geminiConfigured ? 'live_api' : 'unavailable',
        detail: geminiConfigured
          ? 'Connected via @google/genai Interactions API (advisory OCR & cross-document checks).'
          : 'GEMINI_API_KEY missing: falls back safely to deterministic structural rules & human review.',
      },
      ...getInstitutionalSourceAvailability().map((s) => ({
        ...s,
        category: 'institutional_registry' as const,
      })),
      {
        id: 'fraud-anomaly-engine',
        name: 'Deterministic Policy & Fraud/Anomaly Engine',
        category: 'fraud_telemetry',
        available: true,
        mode: 'configured',
        detail: `Policy ${TRUST_POLICY_VERSION} active with SHA-256 duplicate & hash-chained ledger verification.`,
      },
    ];

    return {
      policyVersion: TRUST_POLICY_VERSION,
      metrics: {
        totalProcessed: assessments.length,
        automatedApprovals,
        pending: pendingHospitals + pendingOrgs + pendingReqs,
        needsCorrection,
        escalatedUnderReview,
        rejected,
        failedChecksCount,
        duplicateAlertsCount,
        openAlertsCount,
        averageVerificationTimeMs,
      },
      sourceAvailability,
      assessments: assessments.slice(0, 120),
      alerts: alerts.slice(0, 150),
      invitations: invitations.slice(0, 100),
      ledgerSummary: {
        totalEntries: ledgerIntegrity.totalEntries,
        chainValid: ledgerIntegrity.chainValid,
        brokenAtSeq: ledgerIntegrity.brokenAtSeq,
        latestHashPrefix: ledgerIntegrity.latestHashPrefix,
      },
    };
  }
}

export const giveBeatTrustEngine = new GiveBeatTrustEngine();

/**
 * Helper to enforce post-verification material modification safeguards on Organizations
 */
export function handleOrgPostVerificationEdit(org: OrganizationRecord, actor: { userId: string; role: string }, fieldSummary: string): boolean {
  if (org.status !== 'Approved') return false;
  org.status = 'Under Review';
  org.isDemoVerified = false;
  org.reviewNote = `Post-verification material modification detected (${fieldSummary}); reverted to Under Review pending re-verification.`;
  pushOrgNotification({
    orgId: org.id,
    title: 'Re-Verification Required After Profile Change',
    message: org.reviewNote,
    severity: 'warning',
  });
  giveBeatTrustEngine.handleSuspiciousActivity({
    actorId: org.id,
    actorName: org.officialName,
    code: 'ORG_POST_VERIFICATION_MODIFICATION',
    indicator: 'Post-Verification Material Modification Attempted',
    evidence: `${actor.role} (${actor.userId}) modified ${fieldSummary} on verified organization "${org.officialName}".`,
    severity: 'high',
    recommendedAction: 'Re-verify registration details & documents before restoring Approved status.',
  });
  return true;
}

export function isAuthorizedInstitutionalMember(
  org: OrganizationRecord,
  userId: string,
  identifier?: string
): boolean {
  return isUserOrgAuthorizedRep(org, userId, identifier);
}
