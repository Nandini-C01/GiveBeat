import type {
  DocumentIntelligenceFinding,
  InstitutionalVerificationResult,
  TrustDecisionOutcome,
  TrustEntityType,
  TrustRiskAlert,
  TrustRuleExecution,
} from '../../src/types/trustEngine.ts';
import { TRUST_POLICY_VERSION } from './auditLedger.ts';

export interface DecisionEngineInput {
  entityType: TrustEntityType;
  entityName: string;
  policyAllowsAutoApproval: boolean;
  docFindings: DocumentIntelligenceFinding[];
  institutionalChecks: InstitutionalVerificationResult[];
  rulesExecuted: TrustRuleExecution[];
  riskAlerts: TrustRiskAlert[];
  requireDocuments?: boolean;
}

export interface DecisionEngineOutput {
  decision: TrustDecisionOutcome;
  decisionLabel: string;
  explanation: string;
  deterministicGatesPassed: boolean;
  autoApproved: boolean;
  humanReviewerRequired: boolean;
  policyVersion: string;
}

const DECISION_LABELS: Record<TrustDecisionOutcome, string> = {
  VERIFIED_AUTO_APPROVED: 'VERIFIED — AUTOMATED APPROVAL',
  NEEDS_CORRECTION: 'NEEDS CORRECTION / MORE INFO REQUIRED',
  UNDER_REVIEW: 'UNDER REVIEW / ESCALATED TO HUMAN',
  REJECTED: 'REJECTED / DENIED',
};

/**
 * Deterministic Give Beat Trust Policy Decision Engine.
 * NEVER uses AI confidence percentages to authorize approvals.
 */
export function resolveTrustDecision(input: DecisionEngineInput): DecisionEngineOutput {
  const {
    entityName,
    policyAllowsAutoApproval,
    docFindings,
    institutionalChecks,
    rulesExecuted,
    riskAlerts,
    requireDocuments = true,
  } = input;

  const failedBlockingRules = rulesExecuted.filter((r) => !r.passed && r.blocking);
  const rejectRules = failedBlockingRules.filter((r) => r.outcomeImpact === 'reject');
  const correctionRules = failedBlockingRules.filter((r) => r.outcomeImpact === 'needs_correction');
  const escalateRules = failedBlockingRules.filter((r) => r.outcomeImpact === 'escalate_review');

  const expiredOrDeniedRegistries = institutionalChecks.filter(
    (c) => c.status === 'expired' || c.status === 'not_found'
  );
  const mismatchRegistries = institutionalChecks.filter((c) => c.status === 'mismatch');
  const unavailableOrPendingRegistries = institutionalChecks.filter(
    (c) => !c.available || c.status === 'unavailable' || c.status === 'pending'
  );
  const verifiedRegistries = institutionalChecks.filter(
    (c) => c.available && c.status === 'verified'
  );

  const unreadableDocs = docFindings.filter((d) => d.readabilityStatus === 'unreadable');
  const missingInfoDocs = docFindings.filter((d) => d.missingInformation.length > 0);
  const alterationOrInconsistentDocs = docFindings.filter(
    (d) =>
      d.potentialAlterationIndicators.length > 0 ||
      d.crossDocumentInconsistencies.length > 0 ||
      d.duplicateMatches.length > 0
  );
  const aiUnavailableDocs = docFindings.filter((d) => !d.aiAvailable);

  const openRiskAlerts = riskAlerts.filter((a) => a.status === 'open');
  const severeAlerts = openRiskAlerts.filter(
    (a) => a.severity === 'medium' || a.severity === 'high' || a.severity === 'critical'
  );

  // 1. Hard Reject conditions (expired credentials, invalid entity, legal rule violations)
  if (rejectRules.length > 0 || expiredOrDeniedRegistries.length > 0) {
    const reasons = [
      ...rejectRules.map((r) => r.detail),
      ...expiredOrDeniedRegistries.map((c) => `${c.registryName}: ${c.notes}`),
    ];
    return {
      decision: 'REJECTED',
      decisionLabel: DECISION_LABELS.REJECTED,
      explanation: `Deterministic verification denied "${entityName}": ${reasons.join(' ')} Applicant may submit updated documents or appeal for human review.`,
      deterministicGatesPassed: false,
      autoApproved: false,
      humanReviewerRequired: false,
      policyVersion: TRUST_POLICY_VERSION,
    };
  }

  // 2. Needs Correction (incomplete mandatory documents, unreadable scans, missing mandatory fields)
  if (correctionRules.length > 0 || unreadableDocs.length > 0) {
    const reasons = [
      ...correctionRules.map((r) => r.detail),
      ...unreadableDocs.map((d) => `Document "${d.originalName}" is unreadable and requires a clear rescan.`),
      ...missingInfoDocs.map(
        (d) => `Document "${d.originalName}" missing fields: ${d.missingInformation.join(', ')}.`
      ),
    ];
    return {
      decision: 'NEEDS_CORRECTION',
      decisionLabel: DECISION_LABELS.NEEDS_CORRECTION,
      explanation: `Submission for "${entityName}" requires corrections before verification: ${reasons.join(' ')}`,
      deterministicGatesPassed: false,
      autoApproved: false,
      humanReviewerRequired: false,
      policyVersion: TRUST_POLICY_VERSION,
    };
  }

  // 3. Escalate / Under Review (risk signals, alterations, registry mismatch/unavailable, AI OCR failure)
  if (
    escalateRules.length > 0 ||
    alterationOrInconsistentDocs.length > 0 ||
    mismatchRegistries.length > 0 ||
    severeAlerts.length > 0 ||
    unavailableOrPendingRegistries.length > 0 ||
    aiUnavailableDocs.length > 0
  ) {
    const escalateReasons: string[] = [];
    if (alterationOrInconsistentDocs.length > 0) {
      escalateReasons.push(
        `Document alteration, duplicate SHA-256, or cross-document inconsistencies detected across ${alterationOrInconsistentDocs.length} file(s).`
      );
    }
    if (mismatchRegistries.length > 0) {
      escalateReasons.push(
        `Registry discrepancy in ${mismatchRegistries.map((m) => m.registryName).join(', ')}.`
      );
    }
    if (severeAlerts.length > 0) {
      escalateReasons.push(
        `Fraud/Anomaly module raised ${severeAlerts.length} alert(s): ${severeAlerts.map((a) => a.code).join(', ')}.`
      );
    }
    if (unavailableOrPendingRegistries.length > 0) {
      escalateReasons.push(
        `Authoritative institutional verification pending/unavailable (${unavailableOrPendingRegistries
          .map((u) => u.registryName)
          .join(', ')}).`
      );
    }
    if (aiUnavailableDocs.length > 0) {
      escalateReasons.push(
        `AI Document Intelligence unavailable for ${aiUnavailableDocs.length} document(s); safe fail-closed review queued.`
      );
    }
    if (escalateRules.length > 0) {
      escalateReasons.push(escalateRules.map((r) => r.detail).join(' '));
    }

    return {
      decision: 'UNDER_REVIEW',
      decisionLabel: DECISION_LABELS.UNDER_REVIEW,
      explanation: `Escalated "${entityName}" for authorized human verification: ${escalateReasons.join(' ')}`,
      deterministicGatesPassed: failedBlockingRules.length === 0,
      autoApproved: false,
      humanReviewerRequired: true,
      policyVersion: TRUST_POLICY_VERSION,
    };
  }

  // 4. MissingInfoDocs check when rules passed but AI flagged missing fields
  if (missingInfoDocs.length > 0) {
    return {
      decision: 'NEEDS_CORRECTION',
      decisionLabel: DECISION_LABELS.NEEDS_CORRECTION,
      explanation: `Supporting documents are missing required details: ${missingInfoDocs
        .map((d) => `${d.originalName} (${d.missingInformation.join(', ')})`)
        .join('; ')}.`,
      deterministicGatesPassed: false,
      autoApproved: false,
      humanReviewerRequired: false,
      policyVersion: TRUST_POLICY_VERSION,
    };
  }

  // 5. Verify whether automated approval satisfies ALL evidence & policy conditions
  const hasDocsIfRequired = !requireDocuments || docFindings.length > 0;
  const hasVerifiedRegistryEvidence =
    institutionalChecks.length > 0 && verifiedRegistries.length === institutionalChecks.length;
  const allRulesPassed = rulesExecuted.every((r) => r.passed);

  if (
    policyAllowsAutoApproval &&
    allRulesPassed &&
    hasDocsIfRequired &&
    hasVerifiedRegistryEvidence &&
    severeAlerts.length === 0
  ) {
    return {
      decision: 'VERIFIED_AUTO_APPROVED',
      decisionLabel: DECISION_LABELS.VERIFIED_AUTO_APPROVED,
      explanation: `All deterministic policy rules (${rulesExecuted.length}/${rulesExecuted.length}), supporting document checks (${docFindings.length} file(s)), and independent institutional registry checks (${verifiedRegistries.length} verified) passed for "${entityName}" with zero unresolved anomalies.`,
      deterministicGatesPassed: true,
      autoApproved: true,
      humanReviewerRequired: false,
      policyVersion: TRUST_POLICY_VERSION,
    };
  }

  // Safe default fallback: NEVER auto-approve if policy or independent evidence is incomplete
  return {
    decision: 'UNDER_REVIEW',
    decisionLabel: DECISION_LABELS.UNDER_REVIEW,
    explanation: `Policy requires human confirmation for "${entityName}" before granting verified privileges.`,
    deterministicGatesPassed: allRulesPassed,
    autoApproved: false,
    humanReviewerRequired: true,
    policyVersion: TRUST_POLICY_VERSION,
  };
}
