import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  InstitutionalActivationInvitation,
  TrustAssessmentRecord,
  TrustAuditLedgerEntry,
  TrustRiskAlert,
} from '../../src/types/trustEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, '.private_data');

const LEDGER_FILE = path.resolve(PRIVATE_DATA_DIR, 'trust_audit_ledger.json');
const ASSESSMENTS_FILE = path.resolve(PRIVATE_DATA_DIR, 'trust_assessments.json');
const ALERTS_FILE = path.resolve(PRIVATE_DATA_DIR, 'trust_alerts.json');
const INVITATIONS_FILE = path.resolve(PRIVATE_DATA_DIR, 'trust_invitations.json');

export const TRUST_POLICY_VERSION = 'GB-TRUST-2026.1';
const GENESIS_HASH = '0'.repeat(64);

export interface StoredInvitationRecord extends InstitutionalActivationInvitation {
  tokenHash: string;
}

function ensurePrivateDataDir(): void {
  fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
}

function atomicWriteJson(targetPath: string, data: unknown): void {
  ensurePrivateDataDir();
  const tmpPath = `${targetPath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function readJsonSafe<T>(targetPath: string, fallback: T): T {
  ensurePrivateDataDir();
  if (!fs.existsSync(targetPath)) {
    return fallback;
  }
  try {
    const raw = fs.readFileSync(targetPath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function computeLedgerEntryHash(entryWithoutHash: Omit<TrustAuditLedgerEntry, 'entryHash'>): string {
  const canonicalPayload = JSON.stringify({
    seq: entryWithoutHash.seq,
    verificationId: entryWithoutHash.verificationId,
    entityType: entryWithoutHash.entityType,
    entityId: entryWithoutHash.entityId,
    entityName: entryWithoutHash.entityName,
    applicationId: entryWithoutHash.applicationId || null,
    documentRefs: entryWithoutHash.documentRefs,
    extractedInfoSummary: entryWithoutHash.extractedInfoSummary,
    externalVerificationSources: entryWithoutHash.externalVerificationSources,
    rulesExecutedSummary: entryWithoutHash.rulesExecutedSummary,
    aiModel: entryWithoutHash.aiModel,
    policyVersion: entryWithoutHash.policyVersion,
    decision: entryWithoutHash.decision,
    explanation: entryWithoutHash.explanation,
    reviewerIdentity: entryWithoutHash.reviewerIdentity || null,
    correctionNote: entryWithoutHash.correctionNote || null,
    timestamp: entryWithoutHash.timestamp,
    prevHash: entryWithoutHash.prevHash,
  });
  return crypto.createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
}

export function loadAuditLedger(): TrustAuditLedgerEntry[] {
  const parsed = readJsonSafe<{ version: number; entries: TrustAuditLedgerEntry[] }>(LEDGER_FILE, {
    version: 1,
    entries: [],
  });
  return Array.isArray(parsed.entries) ? parsed.entries : [];
}

export function saveAuditLedger(entries: TrustAuditLedgerEntry[]): void {
  atomicWriteJson(LEDGER_FILE, { version: 1, entries });
}

export function appendTrustLedgerEntry(
  input: Omit<TrustAuditLedgerEntry, 'seq' | 'timestamp' | 'prevHash' | 'entryHash'> & {
    timestamp?: string;
  }
): TrustAuditLedgerEntry {
  const entries = loadAuditLedger();
  const last = entries.length > 0 ? entries[entries.length - 1] : null;
  const seq = last ? last.seq + 1 : 1;
  const prevHash = last ? last.entryHash : GENESIS_HASH;
  const timestamp = input.timestamp || new Date().toISOString();

  const unsigned: Omit<TrustAuditLedgerEntry, 'entryHash'> = {
    seq,
    verificationId: input.verificationId,
    entityType: input.entityType,
    entityId: input.entityId,
    entityName: input.entityName,
    ...(input.applicationId ? { applicationId: input.applicationId } : {}),
    documentRefs: input.documentRefs,
    extractedInfoSummary: input.extractedInfoSummary,
    externalVerificationSources: input.externalVerificationSources,
    rulesExecutedSummary: input.rulesExecutedSummary,
    aiModel: input.aiModel,
    policyVersion: input.policyVersion,
    decision: input.decision,
    explanation: input.explanation,
    ...(input.reviewerIdentity ? { reviewerIdentity: input.reviewerIdentity } : {}),
    ...(input.correctionNote ? { correctionNote: input.correctionNote } : {}),
    timestamp,
    prevHash,
  };

  const entryHash = computeLedgerEntryHash(unsigned);
  const fullEntry: TrustAuditLedgerEntry = { ...unsigned, entryHash };
  entries.push(fullEntry);
  // Keep latest 1000 entries while preserving contiguous chain integrity when rotated cleanly
  saveAuditLedger(entries.slice(-1000));
  return fullEntry;
}

export function verifyAuditLedgerIntegrity(entriesOverride?: TrustAuditLedgerEntry[]): {
  chainValid: boolean;
  totalEntries: number;
  brokenAtSeq?: number;
  reason?: string;
  latestHashPrefix: string;
} {
  const entries = entriesOverride || loadAuditLedger();
  if (entries.length === 0) {
    return { chainValid: true, totalEntries: 0, latestHashPrefix: GENESIS_HASH.slice(0, 12) };
  }

  for (let i = 0; i < entries.length; i++) {
    const item = entries[i];
    if (i === 0) {
      if (item.seq === 1 && item.prevHash !== GENESIS_HASH) {
        return {
          chainValid: false,
          totalEntries: entries.length,
          brokenAtSeq: item.seq,
          reason: 'Genesis prevHash mismatch.',
          latestHashPrefix: entries[entries.length - 1].entryHash.slice(0, 12),
        };
      }
    } else {
      const prev = entries[i - 1];
      if (item.prevHash !== prev.entryHash || item.seq !== prev.seq + 1) {
        return {
          chainValid: false,
          totalEntries: entries.length,
          brokenAtSeq: item.seq,
          reason: `Chain break between seq ${prev.seq} and seq ${item.seq}.`,
          latestHashPrefix: entries[entries.length - 1].entryHash.slice(0, 12),
        };
      }
    }

    const { entryHash, ...unsigned } = item;
    const expected = computeLedgerEntryHash(unsigned);
    if (entryHash !== expected) {
      return {
        chainValid: false,
        totalEntries: entries.length,
        brokenAtSeq: item.seq,
        reason: `Tampered payload detected at seq ${item.seq}: stored hash does not match canonical digest.`,
        latestHashPrefix: entries[entries.length - 1].entryHash.slice(0, 12),
      };
    }
  }

  return {
    chainValid: true,
    totalEntries: entries.length,
    latestHashPrefix: entries[entries.length - 1].entryHash.slice(0, 12),
  };
}

// ==========================================
// Assessments Persistence
// ==========================================

export function loadTrustAssessments(): TrustAssessmentRecord[] {
  const parsed = readJsonSafe<{ version: number; assessments: TrustAssessmentRecord[] }>(
    ASSESSMENTS_FILE,
    { version: 1, assessments: [] }
  );
  return Array.isArray(parsed.assessments) ? parsed.assessments : [];
}

export function saveTrustAssessment(record: TrustAssessmentRecord): void {
  const list = loadTrustAssessments();
  const idx = list.findIndex(
    (a) => a.entityType === record.entityType && a.entityId === record.entityId
  );
  if (idx >= 0) {
    // Preserve subsequent corrections history across re-evaluations
    const prior = list[idx];
    const mergedCorrections = [
      ...(record.subsequentCorrections || []),
      ...(prior.subsequentCorrections || []),
    ].slice(0, 30);
    list[idx] = { ...record, subsequentCorrections: mergedCorrections };
  } else {
    list.unshift(record);
  }
  atomicWriteJson(ASSESSMENTS_FILE, { version: 1, assessments: list.slice(0, 500) });
}

export function appendAssessmentHumanAction(params: {
  entityType: TrustAssessmentRecord['entityType'];
  entityId: string;
  reviewerIdentity: string;
  humanDecisionOverride: string;
  correctionSummary?: string;
}): TrustAssessmentRecord | null {
  const list = loadTrustAssessments();
  const idx = list.findIndex(
    (a) => a.entityType === params.entityType && a.entityId === params.entityId
  );
  if (idx < 0) return null;
  const nowIso = new Date().toISOString();
  const current = list[idx];
  const next: TrustAssessmentRecord = {
    ...current,
    humanReviewerIdentity: params.reviewerIdentity,
    humanReviewedAt: nowIso,
    humanDecisionOverride: params.humanDecisionOverride,
    subsequentCorrections: params.correctionSummary
      ? [
          {
            timestamp: nowIso,
            actorId: params.reviewerIdentity,
            summary: params.correctionSummary,
          },
          ...(current.subsequentCorrections || []),
        ].slice(0, 30)
      : current.subsequentCorrections || [],
  };
  list[idx] = next;
  atomicWriteJson(ASSESSMENTS_FILE, { version: 1, assessments: list });
  return next;
}

// ==========================================
// Risk Alerts Persistence
// ==========================================

export function loadTrustAlerts(): TrustRiskAlert[] {
  const parsed = readJsonSafe<{ version: number; alerts: TrustRiskAlert[] }>(ALERTS_FILE, {
    version: 1,
    alerts: [],
  });
  return Array.isArray(parsed.alerts) ? parsed.alerts : [];
}

export function saveTrustAlerts(alerts: TrustRiskAlert[]): void {
  atomicWriteJson(ALERTS_FILE, { version: 1, alerts: alerts.slice(0, 500) });
}

export function upsertTrustAlerts(newAlerts: TrustRiskAlert[]): TrustRiskAlert[] {
  if (newAlerts.length === 0) return [];
  const existing = loadTrustAlerts();
  const storedOrUpdated: TrustRiskAlert[] = [];

  for (const candidate of newAlerts) {
    const idx = existing.findIndex(
      (a) =>
        a.status === 'open' &&
        a.entityType === candidate.entityType &&
        a.entityId === candidate.entityId &&
        a.code === candidate.code
    );
    if (idx >= 0) {
      existing[idx] = {
        ...existing[idx],
        evidence: candidate.evidence,
        severity: candidate.severity,
        recommendedAction: candidate.recommendedAction,
        timestamp: candidate.timestamp,
      };
      storedOrUpdated.push(existing[idx]);
    } else {
      existing.unshift(candidate);
      storedOrUpdated.push(candidate);
    }
  }
  saveTrustAlerts(existing);
  return storedOrUpdated;
}

export function resolveTrustAlert(params: {
  alertId: string;
  status: 'acknowledged' | 'resolved' | 'dismissed';
  resolvedBy: string;
  resolutionNote?: string;
}): TrustRiskAlert | null {
  const existing = loadTrustAlerts();
  const idx = existing.findIndex((a) => a.id === params.alertId);
  if (idx < 0) return null;
  const nowIso = new Date().toISOString();
  existing[idx] = {
    ...existing[idx],
    status: params.status,
    resolvedBy: params.resolvedBy,
    resolvedAt: nowIso,
    resolutionNote: params.resolutionNote,
  };
  saveTrustAlerts(existing);
  return existing[idx];
}

// ==========================================
// Post-Approval Institutional Activation Invitations
// ==========================================

export function loadInstitutionalInvitations(): StoredInvitationRecord[] {
  const parsed = readJsonSafe<{ version: number; invitations: StoredInvitationRecord[] }>(
    INVITATIONS_FILE,
    { version: 1, invitations: [] }
  );
  return Array.isArray(parsed.invitations) ? parsed.invitations : [];
}

export function saveInstitutionalInvitations(invitations: StoredInvitationRecord[]): void {
  atomicWriteJson(INVITATIONS_FILE, { version: 1, invitations: invitations.slice(0, 300) });
}

export function createInstitutionalActivationInvitation(params: {
  orgId: string;
  orgName: string;
  organizationType: string;
  recipientEmail: string;
  recipientName: string;
}): { invitation: InstitutionalActivationInvitation; activationToken: string } {
  const list = loadInstitutionalInvitations();
  // Keep only one active pending invitation per org + email
  const existingPending = list.find(
    (inv) =>
      inv.orgId === params.orgId &&
      inv.recipientEmail.toLowerCase() === params.recipientEmail.toLowerCase() &&
      inv.status === 'pending' &&
      Date.parse(inv.expiresAt) > Date.now()
  );

  const rawToken = `GBACT-${crypto.randomBytes(18).toString('hex')}`;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(now + 14 * 86400000).toISOString();

  if (existingPending) {
    existingPending.tokenHash = tokenHash;
    existingPending.tokenPreview = `${rawToken.slice(0, 10)}...${rawToken.slice(-4)}`;
    existingPending.expiresAt = expiresAt;
    saveInstitutionalInvitations(list);
    const { tokenHash: _th, ...publicInv } = existingPending;
    return { invitation: publicInv, activationToken: rawToken };
  }

  const record: StoredInvitationRecord = {
    id: `inv-${crypto.randomUUID().slice(0, 10)}`,
    orgId: params.orgId,
    orgName: params.orgName,
    organizationType: params.organizationType,
    recipientEmail: params.recipientEmail.toLowerCase(),
    recipientName: params.recipientName,
    tokenPreview: `${rawToken.slice(0, 10)}...${rawToken.slice(-4)}`,
    tokenHash,
    status: 'pending',
    createdAt,
    expiresAt,
  };
  list.unshift(record);
  saveInstitutionalInvitations(list);
  const { tokenHash: _th, ...publicInv } = record;
  return { invitation: publicInv, activationToken: rawToken };
}

export function acceptInstitutionalActivationInvitation(params: {
  activationToken: string;
  actorUserId: string;
  actorEmail: string;
}): { ok: true; invitation: InstitutionalActivationInvitation } | { ok: false; error: string; code: string } {
  const tokenHash = crypto.createHash('sha256').update(params.activationToken.trim()).digest('hex');
  const list = loadInstitutionalInvitations();
  const idx = list.findIndex((i) => i.tokenHash === tokenHash);
  if (idx < 0) {
    return { ok: false, error: 'Invalid institutional activation token.', code: 'INVALID_INVITE_TOKEN' };
  }
  const inv = list[idx];
  if (inv.status !== 'pending') {
    return { ok: false, error: `Activation invitation is already "${inv.status}".`, code: 'INVITE_NOT_PENDING' };
  }
  if (Date.parse(inv.expiresAt) <= Date.now()) {
    return { ok: false, error: 'Activation invitation has expired.', code: 'INVITE_EXPIRED' };
  }
  if (
    params.actorEmail &&
    inv.recipientEmail.toLowerCase() !== params.actorEmail.trim().toLowerCase()
  ) {
    return {
      ok: false,
      error: 'This activation invitation is bound to another designated institutional email.',
      code: 'FORBIDDEN_INVITE_EMAIL_MISMATCH',
    };
  }

  inv.status = 'accepted';
  inv.acceptedAt = new Date().toISOString();
  inv.acceptedByUserId = params.actorUserId;
  list[idx] = inv;
  saveInstitutionalInvitations(list);

  const { tokenHash: _th, ...publicInv } = inv;
  return { ok: true, invitation: publicInv };
}

export function getPublicInvitations(): InstitutionalActivationInvitation[] {
  return loadInstitutionalInvitations().map(({ tokenHash: _th, ...pub }) => pub);
}
