import crypto from 'crypto';
import type {
  DocumentIntelligenceFinding,
  InstitutionalVerificationResult,
  TrustRiskAlert,
} from '../../src/types/trustEngine.ts';
import type { BloodCampRecord, OrganizationRecord } from '../../src/types/organization.ts';
import type { HospitalRecord } from '../../src/types/hospital.ts';
import type { EmergencyRequest } from '../../src/types/blood.ts';
import { getStore } from '../orgStore.ts';
import { getHospitalStore } from '../hospitalStore.ts';
import { loadOrgApplications, type OrgApplicationRecord } from '../donorPersonalStore.ts';
import { analyzeRequestRisk, loadStoredRequests } from '../requestStore.ts';
import { upsertTrustAlerts } from './auditLedger.ts';

function buildAlert(params: Omit<TrustRiskAlert, 'id' | 'timestamp' | 'requiresHumanReview' | 'status'>): TrustRiskAlert {
  return {
    ...params,
    id: `alt-${crypto.randomUUID().slice(0, 10)}`,
    timestamp: new Date().toISOString(),
    requiresHumanReview: true,
    status: 'open',
  };
}

export function detectHospitalFraudSignals(params: {
  hospital: HospitalRecord;
  docFindings: DocumentIntelligenceFinding[];
  institutionalChecks: InstitutionalVerificationResult[];
}): TrustRiskAlert[] {
  const { hospital, docFindings, institutionalChecks } = params;
  const hospStore = getHospitalStore();
  const alerts: TrustRiskAlert[] = [];

  const dupHosp = hospStore.hospitals.filter(
    (other) =>
      other.id !== hospital.id &&
      other.status !== 'Rejected' &&
      (other.registrationNumber.trim().toLowerCase() === hospital.registrationNumber.trim().toLowerCase() ||
        other.officialEmail.trim().toLowerCase() === hospital.officialEmail.trim().toLowerCase())
  );
  if (dupHosp.length > 0) {
    alerts.push(
      buildAlert({
        code: 'HOSP_DUPLICATE_REGISTRATION',
        indicator: 'Duplicate Hospital Registration / Email Detected',
        evidence: `Registration "${hospital.registrationNumber}" or email "${hospital.officialEmail}" overlaps with: ${dupHosp
          .map((d) => `${d.officialName} (${d.id})`)
          .join(', ')}.`,
        entityType: 'hospital',
        entityId: hospital.id,
        entityName: hospital.officialName,
        recommendedAction: 'Audit hospital establishment registration and prevent duplicate medical institution onboarding.',
        severity: 'high',
      })
    );
  }

  for (const df of docFindings) {
    if (df.duplicateMatches.length > 0) {
      alerts.push(
        buildAlert({
          code: 'HOSP_DOC_HASH_REUSE',
          indicator: 'Reused Hospital Document Cryptographic Hash',
          evidence: `File "${df.originalName}" matches document(s) submitted by ${df.duplicateMatches.map((m) => m.entityName).join(', ')}.`,
          entityType: 'hospital',
          entityId: hospital.id,
          entityName: hospital.officialName,
          recommendedAction: 'Escalate for potential medical credential impersonation.',
          severity: 'critical',
        })
      );
    }
    if (df.potentialAlterationIndicators.length > 0 || df.crossDocumentInconsistencies.length > 0) {
      alerts.push(
        buildAlert({
          code: 'HOSP_DOC_ANOMALY',
          indicator: 'Hospital License / Certificate Anomaly Detected',
          evidence: `${df.originalName}: ${[...df.potentialAlterationIndicators, ...df.crossDocumentInconsistencies].join(' | ')}`,
          entityType: 'hospital',
          entityId: hospital.id,
          entityName: hospital.officialName,
          recommendedAction: 'Verify original license against CDSCO / State Health Authority portal.',
          severity: 'high',
        })
      );
    }
  }

  for (const chk of institutionalChecks) {
    if (chk.status === 'mismatch' || chk.status === 'expired' || chk.status === 'not_found') {
      alerts.push(
        buildAlert({
          code: `HOSP_REGISTRY_${chk.status.toUpperCase()}`,
          indicator: `Medical Registry Check Returned "${chk.status}"`,
          evidence: `${chk.registryName} (${chk.registrationNumberChecked}): ${chk.notes}`,
          entityType: 'hospital',
          entityId: hospital.id,
          entityName: hospital.officialName,
          recommendedAction: 'Block hospital activation until regulatory license discrepancy is resolved.',
          severity: 'critical',
        })
      );
    }
  }

  return upsertTrustAlerts(alerts);
}

export function detectOrganizationFraudSignals(params: {
  org: OrganizationRecord;
  docFindings: DocumentIntelligenceFinding[];
  institutionalChecks: InstitutionalVerificationResult[];
}): TrustRiskAlert[] {
  const { org, docFindings, institutionalChecks } = params;
  const store = getStore();
  const apps = loadOrgApplications();
  const alerts: TrustRiskAlert[] = [];

  // 1. Duplicate organization registration number or email across separate orgs
  const dupOrgs = store.organizations.filter(
    (other) =>
      other.id !== org.id &&
      other.status !== 'Rejected' &&
      (other.registrationNumber.trim().toLowerCase() === org.registrationNumber.trim().toLowerCase() ||
        other.officialEmail.trim().toLowerCase() === org.officialEmail.trim().toLowerCase())
  );
  if (dupOrgs.length > 0) {
    alerts.push(
      buildAlert({
        code: 'ORG_DUPLICATE_REGISTRATION',
        indicator: 'Duplicate Organization Registration / Email Detected',
        evidence: `Registration "${org.registrationNumber}" or email "${org.officialEmail}" overlaps with existing record(s): ${dupOrgs
          .map((d) => `${d.officialName} (${d.id})`)
          .join(', ')}.`,
        entityType: 'organization',
        entityId: org.id,
        entityName: org.officialName,
        recommendedAction: 'Compare founding certificates & reject or merge duplicate application via human review.',
        severity: 'high',
      })
    );
  }

  // Duplicate pending/approved public applications referencing same registration #
  const dupApps = apps.filter(
    (a) =>
      a.officialName.trim().toLowerCase() !== org.officialName.trim().toLowerCase() &&
      a.registrationNumber.trim().toLowerCase() === org.registrationNumber.trim().toLowerCase()
  );
  if (dupApps.length > 0) {
    alerts.push(
      buildAlert({
        code: 'APP_REG_COLLISION',
        indicator: 'Registration Number Used by Different Entity Name',
        evidence: `Public application(s) ${dupApps.map((a) => a.id).join(', ')} submitted registration "${org.registrationNumber}" under a different official name.`,
        entityType: 'organization',
        entityId: org.id,
        entityName: org.officialName,
        recommendedAction: 'Escalate for registry mismatch and entity ownership audit.',
        severity: 'high',
      })
    );
  }

  // 2. Document hash reuse across unrelated organizations/requests
  for (const df of docFindings) {
    if (df.duplicateMatches.length > 0) {
      alerts.push(
        buildAlert({
          code: 'DOC_HASH_REUSE_CROSS_ENTITY',
          indicator: 'Reused Document Cryptographic Hash Across Entities',
          evidence: `File "${df.originalName}" (SHA-256 ${df.sha256Prefix}) matches document(s) already filed by ${df.duplicateMatches
            .map((m) => `${m.entityName} (${m.entityType}:${m.entityId})`)
            .join(', ')}.`,
          entityType: 'organization',
          entityId: org.id,
          entityName: org.officialName,
          recommendedAction: 'Escalate for suspected document sharing or impersonation check.',
          severity: 'critical',
        })
      );
    }

    if (df.potentialAlterationIndicators.length > 0) {
      alerts.push(
        buildAlert({
          code: 'DOC_ALTERATION_OR_EXPIRY_SIGNAL',
          indicator: 'Potential Document Alteration or Expired Certificate Indicator',
          evidence: `${df.originalName}: ${df.potentialAlterationIndicators.join(' | ')}`,
          entityType: 'organization',
          entityId: org.id,
          entityName: org.officialName,
          recommendedAction: 'Inspect original document binary via signed admin preview and request certified copy.',
          severity: 'high',
        })
      );
    }

    if (df.crossDocumentInconsistencies.length > 0) {
      alerts.push(
        buildAlert({
          code: 'DOC_CROSS_INCONSISTENCY',
          indicator: 'Inconsistent Institutional Details Across Documents',
          evidence: `${df.originalName}: ${df.crossDocumentInconsistencies.join(' | ')}`,
          entityType: 'organization',
          entityId: org.id,
          entityName: org.officialName,
          recommendedAction: 'Verify registration number & legal entity name against authoritative registry.',
          severity: 'high',
        })
      );
    }
  }

  // 3. Institutional registry mismatch or expired license
  for (const chk of institutionalChecks) {
    if (chk.status === 'mismatch' || chk.status === 'expired' || chk.status === 'not_found') {
      alerts.push(
        buildAlert({
          code: `REGISTRY_${chk.status.toUpperCase()}`,
          indicator: `Authoritative Registry Check Returned "${chk.status}"`,
          evidence: `${chk.registryName} (${chk.registrationNumberChecked}): ${chk.notes}`,
          entityType: 'organization',
          entityId: org.id,
          entityName: org.officialName,
          recommendedAction: 'Do not approve. Escalate for manual verification or reject with regulatory reason.',
          severity: chk.status === 'expired' || chk.status === 'mismatch' ? 'critical' : 'high',
        })
      );
    }
  }

  // 4. Repeated malware/rejected uploads or unauthorized changes in audit trail
  const recentAuditErrors = store.auditLogs.filter(
    (l) =>
      l.entityId === org.id &&
      (l.action.includes('Rejected document upload') || l.action.includes('post-verification'))
  );
  if (recentAuditErrors.length >= 2) {
    alerts.push(
      buildAlert({
        code: 'ORG_REPEATED_UPLOAD_FAILURES',
        indicator: 'Repeated Rejected Document Uploads or Post-Verification Edits',
        evidence: `${recentAuditErrors.length} security/modification alerts logged for "${org.officialName}".`,
        entityType: 'organization',
        entityId: org.id,
        entityName: org.officialName,
        recommendedAction: 'Review audit trail and verify account integrity before any approval.',
        severity: 'medium',
      })
    );
  }

  return upsertTrustAlerts(alerts);
}

export function detectOrgApplicationFraudSignals(params: {
  app: OrgApplicationRecord;
  institutionalChecks: InstitutionalVerificationResult[];
}): TrustRiskAlert[] {
  const { app, institutionalChecks } = params;
  const store = getStore();
  const apps = loadOrgApplications();
  const alerts: TrustRiskAlert[] = [];

  const duplicateExisting = store.organizations.find(
    (o) =>
      o.status !== 'Rejected' &&
      o.registrationNumber.trim().toLowerCase() === app.registrationNumber.trim().toLowerCase()
  );
  const duplicateApps = apps.filter(
    (other) =>
      other.id !== app.id &&
      other.status !== 'Rejected' &&
      other.registrationNumber.trim().toLowerCase() === app.registrationNumber.trim().toLowerCase()
  );

  if (duplicateExisting || duplicateApps.length > 0) {
    alerts.push(
      buildAlert({
        code: 'ORG_APP_DUPLICATE_REG',
        indicator: 'Duplicate Registration Number in Public Application',
        evidence: `Registration "${app.registrationNumber}" matches ${
          duplicateExisting ? `existing org "${duplicateExisting.officialName}"` : `${duplicateApps.length} other application(s)`
        }.`,
        entityType: 'org_application',
        entityId: app.id,
        entityName: app.officialName,
        recommendedAction: 'Escalate for manual ownership verification before creating any organization record.',
        severity: 'high',
      })
    );
  }

  // Repeated applications from same email within 24h
  const nowMs = Date.now();
  const recentSameEmail = apps.filter(
    (other) =>
      other.id !== app.id &&
      other.applicantEmail.toLowerCase() === app.applicantEmail.toLowerCase() &&
      nowMs - Date.parse(other.submittedAt) < 24 * 3600000
  );
  if (recentSameEmail.length >= 2) {
    alerts.push(
      buildAlert({
        code: 'ORG_APP_HIGH_VELOCITY',
        indicator: 'Multiple Rapid Organization Applications From Same Account',
        evidence: `${recentSameEmail.length + 1} applications submitted by ${app.applicantEmail} within 24 hours.`,
        entityType: 'org_application',
        entityId: app.id,
        entityName: app.officialName,
        recommendedAction: 'Review applicant identity and consolidate duplicate submissions.',
        severity: 'medium',
      })
    );
  }

  for (const chk of institutionalChecks) {
    if (chk.status === 'mismatch' || chk.status === 'expired' || chk.status === 'not_found') {
      alerts.push(
        buildAlert({
          code: `APP_REGISTRY_${chk.status.toUpperCase()}`,
          indicator: `External Registry Flag: ${chk.status}`,
          evidence: `${chk.registryName}: ${chk.notes}`,
          entityType: 'org_application',
          entityId: app.id,
          entityName: app.officialName,
          recommendedAction: 'Require corrected license/registration certificate or reject.',
          severity: 'high',
        })
      );
    }
  }

  return upsertTrustAlerts(alerts);
}

export function detectCampFraudSignals(params: {
  camp: BloodCampRecord;
  institutionalChecks: InstitutionalVerificationResult[];
}): TrustRiskAlert[] {
  const { camp, institutionalChecks } = params;
  const store = getStore();
  const alerts: TrustRiskAlert[] = [];

  if (camp.suspiciousFlag?.flagged) {
    alerts.push(
      buildAlert({
        code: 'CAMP_CONFLICT_OR_OVERLAP',
        indicator: 'Overlapping Blood Camp Schedule or Venue Proximity Conflict',
        evidence: camp.suspiciousFlag.reason,
        entityType: 'blood_camp',
        entityId: camp.id,
        entityName: camp.campName,
        recommendedAction: 'Confirm distinct blood bank medical team & non-overlapping venue NOC before approval.',
        severity: 'medium',
      })
    );
  }

  const recentCampsSameOrg = store.camps.filter(
    (c) => c.orgId === camp.orgId && c.id !== camp.id && Date.now() - Date.parse(c.createdAt) < 24 * 3600000
  );
  if (recentCampsSameOrg.length >= 4) {
    alerts.push(
      buildAlert({
        code: 'CAMP_VELOCITY_ANOMALY',
        indicator: 'Unusual Blood Camp Creation Frequency',
        evidence: `${recentCampsSameOrg.length + 1} camp proposals created within 24 hours by "${camp.orgName}".`,
        entityType: 'blood_camp',
        entityId: camp.id,
        entityName: camp.campName,
        recommendedAction: 'Verify supervising blood bank staffing capacity for concurrent camps.',
        severity: 'medium',
      })
    );
  }

  for (const chk of institutionalChecks) {
    if (chk.status === 'mismatch' || chk.status === 'expired' || chk.status === 'not_found') {
      alerts.push(
        buildAlert({
          code: `CAMP_LICENSE_${chk.status.toUpperCase()}`,
          indicator: `Supervising Blood Bank License Check: ${chk.status}`,
          evidence: `${chk.registryName} (${chk.registrationNumberChecked}): ${chk.notes}`,
          entityType: 'blood_camp',
          entityId: camp.id,
          entityName: camp.campName,
          recommendedAction: 'Block camp approval until valid CDSCO-licensed blood bank affiliation is verified.',
          severity: 'critical',
        })
      );
    }
  }

  return upsertTrustAlerts(alerts);
}

export function detectRequestFraudSignals(params: {
  request: EmergencyRequest;
  docFindings: DocumentIntelligenceFinding[];
}): TrustRiskAlert[] {
  const { request, docFindings } = params;
  const risk = analyzeRequestRisk(request, loadStoredRequests(), getHospitalStore().hospitals);
  const alerts: TrustRiskAlert[] = [];

  for (const flag of risk.flags) {
    if (flag.severity === 'high' || flag.severity === 'medium') {
      alerts.push(
        buildAlert({
          code: flag.code,
          indicator: flag.label,
          evidence: flag.detail,
          entityType: 'blood_request',
          entityId: request.id,
          entityName: `${request.requestCode} · ${request.hospitalName}`,
          recommendedAction:
            flag.code === 'DUPLICATE_DOCUMENT_HASH'
              ? 'Escalate and confirm genuine hospital requisition via authorized callback before donor alert.'
              : 'Conduct hospital blood bank verification before approving donor dispatch.',
          severity: flag.severity,
        })
      );
    }
  }

  for (const df of docFindings) {
    if (df.potentialAlterationIndicators.length > 0 || df.crossDocumentInconsistencies.length > 0) {
      alerts.push(
        buildAlert({
          code: 'REQ_DOC_INCONSISTENCY',
          indicator: 'Requisition Document Alteration or Inconsistency Indicator',
          evidence: `${df.originalName}: ${[
            ...df.potentialAlterationIndicators,
            ...df.crossDocumentInconsistencies,
          ].join(' | ')}`,
          entityType: 'blood_request',
          entityId: request.id,
          entityName: `${request.requestCode} · ${request.hospitalName}`,
          recommendedAction: 'Suspend automated donor dispatch and confirm directly with hospital transfusion officer.',
          severity: 'high',
        })
      );
    }
  }

  return upsertTrustAlerts(alerts);
}

export function recordAccountActivityAlert(params: {
  actorId: string;
  actorName: string;
  code: string;
  indicator: string;
  evidence: string;
  severity: TrustRiskAlert['severity'];
  recommendedAction: string;
}): TrustRiskAlert {
  const [saved] = upsertTrustAlerts([
    buildAlert({
      code: params.code,
      indicator: params.indicator,
      evidence: params.evidence,
      entityType: 'account_activity',
      entityId: params.actorId,
      entityName: params.actorName,
      recommendedAction: params.recommendedAction,
      severity: params.severity,
    }),
  ]);
  return saved;
}
