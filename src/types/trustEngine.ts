export type TrustEntityType = 'hospital' | 'organization' | 'org_application' | 'blood_camp' | 'blood_request' | 'account_activity';

export type TrustDecisionOutcome =
  | 'VERIFIED_AUTO_APPROVED'
  | 'NEEDS_CORRECTION'
  | 'UNDER_REVIEW'
  | 'REJECTED';

export type DocumentClassificationType =
  | 'hospital_registration_certificate'
  | 'blood_bank_license'
  | 'organization_registration_certificate'
  | 'ngo_registration_document'
  | 'society_registration_document'
  | 'institutional_authorization_letter'
  | 'authorized_representative_document'
  | 'camp_permission_document'
  | 'blood_bank_affiliation_mou'
  | 'blood_requisition_slip'
  | 'other_document';

export interface DocumentIntelligenceFinding {
  docId: string;
  originalName: string;
  declaredCategory: string;
  sha256Prefix: string;
  analyzedAt: string;
  aiAvailable: boolean;
  aiModel: string;
  aiError?: string;
  classifiedType: DocumentClassificationType;
  extractedInstitutionName?: string;
  extractedRegistrationNumber?: string;
  extractedAddress?: string;
  extractedIssueDate?: string;
  extractedExpiryDate?: string;
  ocrExcerpt?: string;
  readabilityStatus: 'clear' | 'partial' | 'unreadable' | 'unavailable';
  missingInformation: string[];
  crossDocumentInconsistencies: string[];
  potentialAlterationIndicators: string[];
  duplicateMatches: Array<{
    entityType: string;
    entityId: string;
    entityName: string;
    docId: string;
  }>;
  findingsSummary: string[];
  advisoryNotice: string;
}

export type ExternalVerificationStatus =
  | 'verified'
  | 'mismatch'
  | 'expired'
  | 'not_found'
  | 'pending'
  | 'unavailable';

export interface InstitutionalVerificationResult {
  registryId: string;
  registryName: string;
  authorityType:
    | 'clinical_establishments'
    | 'cdsco_blood_bank'
    | 'ngo_darpan'
    | 'society_registrar'
    | 'mca_corporate'
    | 'hospital_affiliation_check';
  sourceMode: 'live_api' | 'configured_registry' | 'unavailable';
  available: boolean;
  status: ExternalVerificationStatus;
  checkedAt: string;
  registrationNumberChecked: string;
  entityNameMatched?: boolean;
  addressMatched?: boolean;
  licenseValid?: boolean;
  licenseTypeVerified?: string;
  evidenceRef?: string;
  notes: string;
}

export type TrustRiskSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface TrustRiskAlert {
  id: string;
  code: string;
  indicator: string;
  evidence: string;
  entityType: TrustEntityType;
  entityId: string;
  entityName: string;
  recommendedAction: string;
  severity: TrustRiskSeverity;
  timestamp: string;
  requiresHumanReview: true;
  status: 'open' | 'acknowledged' | 'resolved' | 'dismissed';
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface TrustRuleExecution {
  ruleId: string;
  ruleName: string;
  passed: boolean;
  blocking: boolean;
  outcomeImpact: 'approve_gate' | 'needs_correction' | 'escalate_review' | 'reject';
  detail: string;
}

export interface InstitutionalActivationInvitation {
  id: string;
  orgId: string;
  orgName: string;
  organizationType: string;
  recipientEmail: string;
  recipientName: string;
  tokenPreview: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: string;
  expiresAt: string;
  acceptedAt?: string;
  acceptedByUserId?: string;
}

export interface TrustAssessmentRecord {
  verificationId: string;
  entityType: TrustEntityType;
  entityId: string;
  entityName: string;
  applicationId?: string;
  policyVersion: string;
  decision: TrustDecisionOutcome;
  decisionLabel: string;
  explanation: string;
  processingTimeMs: number;
  evaluatedAt: string;
  evaluatedByActorId: string;
  evaluatedByRole: string;
  aiFindings: DocumentIntelligenceFinding[];
  institutionalChecks: InstitutionalVerificationResult[];
  rulesExecuted: TrustRuleExecution[];
  riskAlertsTriggered: TrustRiskAlert[];
  deterministicGatesPassed: boolean;
  autoApproved: boolean;
  humanReviewerRequired: boolean;
  humanReviewerIdentity?: string;
  humanReviewedAt?: string;
  humanDecisionOverride?: string;
  subsequentCorrections: Array<{
    timestamp: string;
    actorId: string;
    summary: string;
  }>;
}

export interface TrustAuditLedgerEntry {
  seq: number;
  verificationId: string;
  entityType: TrustEntityType;
  entityId: string;
  entityName: string;
  applicationId?: string;
  documentRefs: Array<{
    docId: string;
    originalName: string;
    sha256Prefix: string;
  }>;
  extractedInfoSummary: string[];
  externalVerificationSources: Array<{
    registryName: string;
    status: ExternalVerificationStatus;
    available: boolean;
    sourceMode: string;
    checkedAt: string;
  }>;
  rulesExecutedSummary: Array<{
    ruleId: string;
    passed: boolean;
    blocking: boolean;
  }>;
  aiModel: string;
  policyVersion: string;
  decision: TrustDecisionOutcome | 'HUMAN_OVERRIDE' | 'CORRECTION_RECORDED' | 'ACTIVITY_ALERT';
  explanation: string;
  reviewerIdentity?: string;
  correctionNote?: string;
  timestamp: string;
  prevHash: string;
  entryHash: string;
}

export interface TrustEngineOverviewDTO {
  policyVersion: string;
  metrics: {
    totalProcessed: number;
    automatedApprovals: number;
    pending: number;
    needsCorrection: number;
    escalatedUnderReview: number;
    rejected: number;
    failedChecksCount: number;
    duplicateAlertsCount: number;
    openAlertsCount: number;
    averageVerificationTimeMs: number;
  };
  sourceAvailability: Array<{
    id: string;
    name: string;
    category: 'ai_ocr' | 'institutional_registry' | 'fraud_telemetry';
    available: boolean;
    mode: 'live_api' | 'configured' | 'unavailable';
    detail: string;
  }>;
  assessments: TrustAssessmentRecord[];
  alerts: TrustRiskAlert[];
  invitations: InstitutionalActivationInvitation[];
  ledgerSummary: {
    totalEntries: number;
    chainValid: boolean;
    brokenAtSeq?: number;
    latestHashPrefix: string;
  };
}
