import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  DuplicateRiskReport,
  EmergencyRequest,
  RequestDocCategory,
  RequestDocumentMeta,
  RequestLifecycleStatus,
  RequestReviewEntry,
  RiskIndicator,
  RiskSeverity,
  VerificationMethod,
} from '../src/types/blood.ts';
import type { OrganizationRecord } from '../src/types/organization.ts';
import type { HospitalRecord } from '../src/types/hospital.ts';
import { buildLocationId, DEFAULT_COUNTRY_NAME, resolveCityCenter } from './locationData.ts';
import { type AuthSessionClaims, deriveUserId, sanitizeText } from './orgStore.ts';
import { getHospitalStore } from './hospitalStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, '.private_data');
const PRIVATE_REQ_DOCS_DIR = path.resolve(ROOT_DIR, '.private_request_docs');
const REQUESTS_FILE = path.resolve(PRIVATE_DATA_DIR, 'requests.json');
const REQUEST_DOCS_FILE = path.resolve(PRIVATE_DATA_DIR, 'request_docs.json');

// Use AUTH_SIGNING_KEY if set; otherwise consistent ephemeral key per process lifetime
const EPHEMERAL_REQ_SIGNING_KEY = crypto.randomBytes(32).toString('hex');
function getRequestSigningSecret(): string {
  const configured = process.env.AUTH_SIGNING_KEY?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_REQ_SIGNING_KEY;
}

export interface StoredRequestDocBlobMeta extends RequestDocumentMeta {
  storedFileName: string;
  sha256: string;
  uploaderUserId: string;
}

interface RequestStoreFile {
  version: number;
  requests: EmergencyRequest[];
}

interface RequestDocStoreFile {
  version: number;
  documents: Record<string, StoredRequestDocBlobMeta>;
}

function ensureDirs(): void {
  if (!fs.existsSync(PRIVATE_DATA_DIR)) {
    fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PRIVATE_REQ_DOCS_DIR)) {
    fs.mkdirSync(PRIVATE_REQ_DOCS_DIR, { recursive: true });
  }
}

export const ALL_LIFECYCLE_STATUSES: RequestLifecycleStatus[] = [
  'Draft',
  'Submitted',
  'Under Review',
  'Needs Correction',
  'Verified',
  'Rejected',
  'Matching',
  'Responses Received',
  'Coordination',
  'Fulfilled',
  'Cancelled',
  'Expired',
];

export const ALLOWED_LIFECYCLE_TRANSITIONS: Record<RequestLifecycleStatus, RequestLifecycleStatus[]> = {
  Draft: ['Submitted', 'Under Review', 'Cancelled', 'Expired'],
  Submitted: ['Under Review', 'Needs Correction', 'Verified', 'Rejected', 'Cancelled', 'Expired'],
  'Under Review': ['Needs Correction', 'Verified', 'Rejected', 'Cancelled', 'Expired'],
  'Needs Correction': ['Submitted', 'Under Review', 'Cancelled', 'Expired'],
  Verified: ['Matching', 'Responses Received', 'Coordination', 'Under Review', 'Rejected', 'Cancelled', 'Expired'],
  Rejected: ['Under Review', 'Needs Correction', 'Cancelled'],
  Matching: ['Responses Received', 'Coordination', 'Fulfilled', 'Under Review', 'Cancelled', 'Expired', 'Rejected'],
  'Responses Received': ['Coordination', 'Fulfilled', 'Under Review', 'Cancelled', 'Expired', 'Rejected'],
  Coordination: ['Fulfilled', 'Under Review', 'Cancelled', 'Expired'],
  Fulfilled: [],
  Cancelled: [],
  Expired: [],
};

export function canTransitionLifecycle(
  fromStatus: RequestLifecycleStatus,
  toStatus: RequestLifecycleStatus
): boolean {
  if (fromStatus === toStatus) return true;
  const allowed = ALLOWED_LIFECYCLE_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) && allowed.includes(toStatus);
}

export function syncLegacyFieldsFromLifecycle(
  lifecycle: RequestLifecycleStatus,
  responsesCount: number
): Pick<EmergencyRequest, 'status' | 'verificationStatus'> {
  switch (lifecycle) {
    case 'Verified':
    case 'Matching':
      return { status: responsesCount > 0 ? 'in-progress' : 'active', verificationStatus: 'verified' };
    case 'Responses Received':
    case 'Coordination':
      return { status: 'in-progress', verificationStatus: 'verified' };
    case 'Fulfilled':
      return { status: 'fulfilled', verificationStatus: 'verified' };
    case 'Cancelled':
    case 'Expired':
    case 'Rejected':
      return { status: 'cancelled', verificationStatus: 'pending' };
    case 'Draft':
    case 'Submitted':
    case 'Under Review':
    case 'Needs Correction':
    default:
      return { status: 'active', verificationStatus: 'pending' };
  }
}

export function inferLifecycleStatus(raw: EmergencyRequest): RequestLifecycleStatus {
  if (raw.lifecycleStatus && ALL_LIFECYCLE_STATUSES.includes(raw.lifecycleStatus)) {
    return raw.lifecycleStatus;
  }
  if (raw.status === 'fulfilled') return 'Fulfilled';
  if (raw.status === 'cancelled') return 'Cancelled';
  if (raw.requiredBy && Number.isFinite(Date.parse(raw.requiredBy)) && Date.parse(raw.requiredBy) <= Date.now()) {
    return 'Expired';
  }
  if (raw.verificationStatus === 'verified') {
    if (Array.isArray(raw.responses) && raw.responses.length > 0) {
      return 'Responses Received';
    }
    return raw.notifiedCount > 0 ? 'Matching' : 'Verified';
  }
  return 'Under Review';
}

function migrateRequestRecord(raw: EmergencyRequest): { record: EmergencyRequest; changed: boolean } {
  let changed = false;
  const country = raw.country || DEFAULT_COUNTRY_NAME;
  if (!raw.country) changed = true;

  let state = raw.state || '';
  let district = raw.district || '';
  const city = raw.city || 'Bengaluru';
  if (country.toLowerCase() === 'india' && (!state || !district)) {
    const resolved = resolveCityCenter(city);
    if (!state) {
      state = resolved.state;
      changed = true;
    }
    if (!district) {
      district = resolved.district;
      changed = true;
    }
  }
  const locationId =
    raw.locationId || buildLocationId(country, state, district, city, raw.area || '', raw.pinCode || '');
  if (!raw.locationId) changed = true;

  const lifecycleStatus = inferLifecycleStatus(raw);
  if (raw.lifecycleStatus !== lifecycleStatus) changed = true;

  const legacySynced = syncLegacyFieldsFromLifecycle(
    lifecycleStatus,
    Array.isArray(raw.responses) ? raw.responses.length : 0
  );
  if (raw.status !== legacySynced.status || raw.verificationStatus !== legacySynced.verificationStatus) {
    changed = true;
  }

  const documents = Array.isArray(raw.documents) ? raw.documents : [];
  if (!Array.isArray(raw.documents)) changed = true;

  const reviewHistory = Array.isArray(raw.reviewHistory) ? raw.reviewHistory : [];
  if (!Array.isArray(raw.reviewHistory)) changed = true;

  const verificationRecord = raw.verificationRecord || { materialVersion: 1 };
  if (!raw.verificationRecord) changed = true;

  const isSynthetic =
    Boolean(raw.isSynthetic) ||
    raw.recordSource === 'synthetic' ||
    raw.id.startsWith('SYN-REQ-') ||
    raw.id.startsWith('demo-');

  return {
    changed,
    record: {
      ...raw,
      country,
      state,
      district,
      city,
      locationId,
      lifecycleStatus,
      status: legacySynced.status,
      verificationStatus: legacySynced.verificationStatus,
      documents,
      reviewHistory,
      verificationRecord,
      isSynthetic,
      hospitalVerificationStatus:
        raw.hospitalVerificationStatus ||
        (lifecycleStatus === 'Verified' ||
        lifecycleStatus === 'Matching' ||
        lifecycleStatus === 'Responses Received' ||
        lifecycleStatus === 'Coordination' ||
        lifecycleStatus === 'Fulfilled'
          ? 'Verified Institution'
          : 'Pending Hospital Confirmation'),
      verificationMethod:
        raw.verificationMethod ||
        (raw.verificationStatus === 'verified' ? 'reference_verification' : 'pending'),
    },
  };
}

export function loadStoredRequestDocs(): Record<string, StoredRequestDocBlobMeta> {
  ensureDirs();
  if (!fs.existsSync(REQUEST_DOCS_FILE)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(REQUEST_DOCS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<RequestDocStoreFile>;
    if (parsed.documents && typeof parsed.documents === 'object') {
      return parsed.documents;
    }
  } catch {
    // fallback empty
  }
  return {};
}

export function saveStoredRequestDocs(documents: Record<string, StoredRequestDocBlobMeta>): void {
  ensureDirs();
  const payload: RequestDocStoreFile = {
    version: 1,
    documents,
  };
  const tmpFile = `${REQUEST_DOCS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpFile, REQUEST_DOCS_FILE);
}

export function resolvePrivateRequestDocPath(storedFileName: string): string {
  const safeBase = path.basename(storedFileName);
  const resolved = path.resolve(PRIVATE_REQ_DOCS_DIR, safeBase);
  if (!resolved.startsWith(PRIVATE_REQ_DOCS_DIR + path.sep)) {
    throw new Error('Access path violation.');
  }
  return resolved;
}

export function storePrivateRequestDocument(params: {
  requestId: string;
  uploaderUserId: string;
  category: RequestDocCategory;
  label: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  isSamplePrototypeDoc: boolean;
}): { meta: RequestDocumentMeta; sha256: string; duplicateDocMatchIds: string[] } {
  ensureDirs();
  const docId = `reqdoc-${crypto.randomUUID().slice(0, 12)}`;
  const ext = params.mimeType === 'application/pdf' ? '.pdf' : params.mimeType === 'image/png' ? '.png' : '.jpg';
  const storedFileName = `${docId}${ext}`;
  const resolved = resolvePrivateRequestDocPath(storedFileName);
  fs.writeFileSync(resolved, params.buffer);

  const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const docs = loadStoredRequestDocs();
  const duplicateDocMatchIds = Object.values(docs)
    .filter((d) => d.sha256 === sha256 && d.requestId !== params.requestId)
    .map((d) => d.requestId);

  const now = new Date();
  const retentionDate = new Date(now.getTime() + 180 * 86400000).toISOString();

  const fullMeta: StoredRequestDocBlobMeta = {
    id: docId,
    requestId: params.requestId,
    uploaderUserId: params.uploaderUserId,
    category: params.category,
    label: sanitizeText(params.label, 120),
    originalName: sanitizeText(path.basename(params.originalName), 120) || `document${ext}`,
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    uploadedAt: now.toISOString(),
    retentionExpiresAt: retentionDate,
    scanStatus: 'clean',
    sha256Prefix: sha256.slice(0, 12),
    isSamplePrototypeDoc: params.isSamplePrototypeDoc,
    storedFileName,
    sha256,
  };

  docs[docId] = fullMeta;
  saveStoredRequestDocs(docs);

  const { storedFileName: _s, sha256: _h, uploaderUserId: _u, ...publicMeta } = fullMeta;
  return { meta: publicMeta, sha256, duplicateDocMatchIds };
}

export function removePrivateRequestDocument(docId: string): boolean {
  const docs = loadStoredRequestDocs();
  const entry = docs[docId];
  if (!entry) return false;
  try {
    const filePath = resolvePrivateRequestDocPath(entry.storedFileName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore unlink issues
  }
  delete docs[docId];
  saveStoredRequestDocs(docs);
  return true;
}

export function createSignedRequestDocUrl(docId: string, actorId: string): { url: string; expiresAt: string } {
  const expSec = Math.floor(Date.now() / 1000) + 60; // 60s short-lived link
  const payload = `reqdoc:${docId}.${actorId}.${expSec}`;
  const sig = crypto.createHmac('sha256', getRequestSigningSecret()).update(payload).digest('base64url');
  return {
    url: `/api/requests/documents/download?docId=${encodeURIComponent(docId)}&actor=${encodeURIComponent(
      actorId
    )}&exp=${expSec}&sig=${encodeURIComponent(sig)}`,
    expiresAt: new Date(expSec * 1000).toISOString(),
  };
}

export function verifySignedRequestDocParams(
  docId: string,
  actorId: string,
  expStr: string,
  sigStr: string
): boolean {
  const expSec = Number(expStr);
  if (!docId || !actorId || !Number.isFinite(expSec)) return false;
  if (expSec < Math.floor(Date.now() / 1000)) return false;
  const payload = `reqdoc:${docId}.${actorId}.${expSec}`;
  const expected = crypto.createHmac('sha256', getRequestSigningSecret()).update(payload).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(sigStr, 'base64url');
  } catch {
    return false;
  }
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Ensures any past-due unfulfilled request automatically enters Expired state
 * before API reads or notification gating occur.
 */
export function sweepExpiredRequests(requests: EmergencyRequest[]): { list: EmergencyRequest[]; changed: boolean } {
  const nowMs = Date.now();
  let changed = false;
  const terminal = new Set<RequestLifecycleStatus>(['Fulfilled', 'Cancelled', 'Expired', 'Rejected']);
  const next = requests.map((req) => {
    const lifecycle = inferLifecycleStatus(req);
    if (terminal.has(lifecycle)) return req;
    const reqByMs = Date.parse(req.requiredBy || '');
    if (Number.isFinite(reqByMs) && reqByMs <= nowMs) {
      changed = true;
      const prev = lifecycle;
      const reviewHistory: RequestReviewEntry[] = [
        {
          id: `rev-${crypto.randomUUID().slice(0, 10)}`,
          action: 'Request automatically transitioned to Expired after passing required-by timestamp',
          actorId: 'system-expiry-gate',
          actorName: 'Automated Expiry Gate',
          actorRole: 'system',
          previousLifecycleStatus: prev,
          newLifecycleStatus: 'Expired',
          timestamp: new Date().toISOString(),
        },
        ...(req.reviewHistory || []),
      ];
      return {
        ...req,
        lifecycleStatus: 'Expired' as const,
        status: 'cancelled' as const,
        verificationStatus: 'pending' as const,
        reviewHistory,
        updatedAt: new Date().toISOString(),
      };
    }
    return req;
  });
  return { list: next, changed };
}

function createInitialSeedRequests(): EmergencyRequest[] {
  const now = Date.now();
  const isoFuture = (hours: number) => new Date(now + hours * 3600000).toISOString();
  const isoAgo = (hours: number) => new Date(now - hours * 3600000).toISOString();
  const recipientUserId = deriveUserId('recipient@givebeat.org');

  return [
    {
      id: 'req-seed-verified-victoria',
      requestCode: 'SOS-7410',
      patientName: 'Trauma Ward Case #VTC-19',
      bloodTypeNeeded: 'O+',
      componentNeeded: 'Whole Blood',
      unitsNeeded: 2,
      unitsFulfilled: 0,
      hospitalName: 'Victoria Hospital & Trauma Center',
      hospitalAddress: 'Fort Road, K.R. Market, Kalasipalya, Bengaluru',
      hospitalContact: '+91 80 2670 1150',
      country: DEFAULT_COUNTRY_NAME,
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Kalasipalya',
      pinCode: '560002',
      locationId: buildLocationId(DEFAULT_COUNTRY_NAME, 'Karnataka', 'Bengaluru Urban', 'Bengaluru', 'Kalasipalya', '560002'),
      latitude: 12.9634,
      longitude: 77.5736,
      urgency: 'Urgent',
      caseType: 'Trauma / Emergency',
      contactPerson: 'Dr. Ramesh Nair (Blood Bank Nodal Officer)',
      contactPhone: '+91 80 2670 1150',
      verificationStatus: 'verified',
      requisitionRef: 'VHTC-BB-2026-7410',
      verifiedBy: 'Victoria Hospital & Trauma Center',
      notes: 'Verified cross-match requisition from Victoria Hospital Blood Bank. Report to Ground Floor Transfusion Desk.',
      createdAt: isoAgo(3),
      requiredBy: isoFuture(12),
      status: 'active',
      lifecycleStatus: 'Matching',
      createdByUserId: deriveUserId('hospital@givebeat.org'),
      createdByRole: 'HOSPITAL',
      requesterName: 'Dr. Ramesh Nair',
      requesterRelation: 'Hospital Blood Bank Nodal Officer',
      department: 'Emergency & Trauma Transfusion Unit',
      hospitalId: 'org-seed-victoria-hosp',
      hospitalOrgId: 'org-seed-victoria-hosp',
      hospitalVerificationStatus: 'Verified Institution',
      verificationMethod: 'institutional_confirmation',
      verificationRecord: {
        verifiedAt: isoAgo(3),
        verifiedByUserId: deriveUserId('hospital@givebeat.org'),
        verifiedByRole: 'HOSPITAL',
        institutionalReference: 'VHTC-BB-2026-7410',
        reviewerNotes: 'Confirmed directly by verified Victoria Hospital institutional account.',
        materialVersion: 1,
      },
      documents: [],
      reviewHistory: [
        {
          id: 'rev-seed-1',
          action: 'Institutionally confirmed by Victoria Hospital & Trauma Center',
          actorId: deriveUserId('hospital@givebeat.org'),
          actorName: 'Dr. Ramesh Nair',
          actorRole: 'HOSPITAL',
          previousLifecycleStatus: 'Submitted',
          newLifecycleStatus: 'Matching',
          method: 'institutional_confirmation',
          notes: 'Cross-match requisition VHTC-BB-2026-7410 verified.',
          timestamp: isoAgo(3),
        },
      ],
      notifiedCount: 4,
      responses: [],
      broadcastHistory: [],
      dataSource: 'demo',
      isSynthetic: false,
    },
    {
      id: 'req-seed-hospital-pending',
      requestCode: 'SOS-8824',
      patientName: 'Surgical Ward Case #SMM-44',
      bloodTypeNeeded: 'B+',
      componentNeeded: 'Platelets (Fresh Donor)',
      unitsNeeded: 2,
      unitsFulfilled: 0,
      hospitalName: 'St. Marthas Teaching Medical Institute',
      hospitalAddress: 'Nrupathunga Road, Sampangi Rama Nagar, Bengaluru',
      hospitalContact: '+91 80 2227 5081',
      country: DEFAULT_COUNTRY_NAME,
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Sampangi Rama Nagar',
      pinCode: '560001',
      locationId: buildLocationId(DEFAULT_COUNTRY_NAME, 'Karnataka', 'Bengaluru Urban', 'Bengaluru', 'Sampangi Rama Nagar', '560001'),
      latitude: 12.9716,
      longitude: 77.5906,
      urgency: 'Urgent',
      caseType: 'Surgical Case',
      contactPerson: 'Dr. Thomas Kurian (Transfusion Desk)',
      contactPhone: '+91 80 2227 5081',
      verificationStatus: 'pending',
      requisitionRef: '',
      notes: 'Scheduled orthopedic surgical support. Awaiting institutional verification completion.',
      createdAt: isoAgo(1),
      requiredBy: isoFuture(18),
      status: 'active',
      lifecycleStatus: 'Under Review',
      createdByUserId: deriveUserId('dean@stmarthasmedical.demo'),
      createdByRole: 'HOSPITAL',
      requesterName: 'Dr. Thomas Kurian',
      requesterRelation: 'Hospital Dean of Transfusion Medicine',
      department: 'Orthopedic Surgery Ward 3B',
      hospitalId: 'org-seed-stmarthas',
      hospitalOrgId: 'org-seed-stmarthas',
      hospitalVerificationStatus: 'Pending Hospital Confirmation',
      verificationMethod: 'pending',
      verificationRecord: {
        materialVersion: 1,
      },
      documents: [],
      reviewHistory: [
        {
          id: 'rev-seed-2',
          action: 'Request submitted by pending hospital institutional account for Trust Engine verification',
          actorId: deriveUserId('dean@stmarthasmedical.demo'),
          actorName: 'Dr. Thomas Kurian',
          actorRole: 'HOSPITAL',
          newLifecycleStatus: 'Under Review',
          timestamp: isoAgo(1),
        },
      ],
      notifiedCount: 0,
      responses: [],
      broadcastHistory: [],
      dataSource: 'demo',
      isSynthetic: false,
    },
  ];
}

export function loadStoredRequests(): EmergencyRequest[] {
  ensureDirs();
  if (!fs.existsSync(REQUESTS_FILE)) {
    const seeded = createInitialSeedRequests();
    saveStoredRequests(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(REQUESTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<RequestStoreFile>;
    if (Array.isArray(parsed.requests)) {
      let anyChanged = false;
      const migrated = parsed.requests.map((r) => {
        const res = migrateRequestRecord(r);
        if (res.changed) anyChanged = true;
        return res.record;
      });
      const swept = sweepExpiredRequests(migrated);
      if (anyChanged || swept.changed) {
        saveStoredRequests(swept.list);
      }
      return swept.list;
    }
  } catch (err) {
    console.warn('Failed to parse requests store; returning empty list.', err);
  }
  return [];
}

export function saveStoredRequests(requests: EmergencyRequest[]): void {
  ensureDirs();
  const payload: RequestStoreFile = {
    version: 2,
    requests: requests.slice(0, 500),
  };
  const tmpFile = `${REQUESTS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpFile, REQUESTS_FILE);
}

/**
 * Advisory Duplicate, Velocity, & Consistency Risk Analyzer.
 * NEVER auto-bans or auto-rejects; flags suspicious signals for human reviewers.
 */
export function analyzeRequestRisk(
  candidate: EmergencyRequest,
  allRequests?: EmergencyRequest[],
  hospitalsOverride?: Array<HospitalRecord | OrganizationRecord>
): DuplicateRiskReport {
  const existing = allRequests || loadStoredRequests();
  const hospitals: Array<HospitalRecord | OrganizationRecord> =
    hospitalsOverride || getHospitalStore().hospitals;
  const docStore = loadStoredRequestDocs();
  const flags: RiskIndicator[] = [];
  const duplicateRequestIds: string[] = [];
  const duplicateDocMatchIds: string[] = [];
  let riskScore = 0;

  const normPatient = (candidate.patientName || '').trim().toLowerCase();
  const normHospital = (candidate.hospitalName || '').trim().toLowerCase();
  const normCity = (candidate.city || '').trim().toLowerCase();
  const nowMs = Date.now();
  const window48h = 48 * 3600000;
  const window24h = 24 * 3600000;

  let velocityCount24h = 0;
  let priorRejectedCount = 0;

  for (const other of existing) {
    if (other.id === candidate.id) continue;
    const otherCreatedMs = Date.parse(other.createdAt || '');

    if (candidate.createdByUserId && other.createdByUserId === candidate.createdByUserId) {
      if (Number.isFinite(otherCreatedMs) && nowMs - otherCreatedMs <= window24h) {
        velocityCount24h++;
      }
      if (other.lifecycleStatus === 'Rejected' || other.verificationRecord?.isSuspended) {
        priorRejectedCount++;
      }
    }

    const otherLife = inferLifecycleStatus(other);
    if (otherLife === 'Cancelled' || otherLife === 'Expired' || otherLife === 'Rejected') {
      continue;
    }

    const sameHospitalOrCity =
      (normHospital && (other.hospitalName || '').trim().toLowerCase() === normHospital) ||
      (normCity && (other.city || '').trim().toLowerCase() === normCity);

    if (
      Number.isFinite(otherCreatedMs) &&
      nowMs - otherCreatedMs <= window48h &&
      normPatient &&
      (other.patientName || '').trim().toLowerCase() === normPatient &&
      other.bloodTypeNeeded === candidate.bloodTypeNeeded &&
      sameHospitalOrCity
    ) {
      duplicateRequestIds.push(other.id);
    }
  }

  if (duplicateRequestIds.length > 0) {
    riskScore += 38;
    flags.push({
      code: 'DUPLICATE_CASE',
      label: 'Potential Duplicate Blood Request',
      detail: `Matches ${duplicateRequestIds.length} active request(s) with identical patient alias, blood group (${candidate.bloodTypeNeeded}), and hospital/city within 48 hours.`,
      severity: 'high',
    });
  }

  if (velocityCount24h >= 3) {
    riskScore += 24;
    flags.push({
      code: 'HIGH_VELOCITY',
      label: 'High Submission Frequency',
      detail: `Account submitted ${velocityCount24h + 1} requests within the last 24 hours.`,
      severity: 'medium',
    });
  }

  if (priorRejectedCount >= 2) {
    riskScore += 22;
    flags.push({
      code: 'PRIOR_REJECTIONS',
      label: 'Previous Rejected Submissions',
      detail: `Submitter account has ${priorRejectedCount} prior rejected or suspended requests requiring closer check.`,
      severity: 'medium',
    });
  }

  // Check duplicate uploaded document SHA-256 across unrelated requests
  const candidateDocIds = new Set((candidate.documents || []).map((d) => d.id));
  const candidateHashes = Object.values(docStore)
    .filter((d) => candidateDocIds.has(d.id) || d.requestId === candidate.id)
    .map((d) => d.sha256);

  if (candidateHashes.length > 0) {
    const hashSet = new Set(candidateHashes);
    for (const d of Object.values(docStore)) {
      if (d.requestId !== candidate.id && hashSet.has(d.sha256)) {
        if (!duplicateDocMatchIds.includes(d.requestId)) {
          duplicateDocMatchIds.push(d.requestId);
        }
      }
    }
  }
  if (duplicateDocMatchIds.length > 0) {
    riskScore += 42;
    flags.push({
      code: 'DUPLICATE_DOCUMENT_HASH',
      label: 'Reused Supporting Document Detected',
      detail: `Uploaded document cryptographic hash matches file(s) attached to ${duplicateDocMatchIds.length} other request(s).`,
      severity: 'high',
    });
  }

  // Clinical / institutional consistency checks
  if (candidate.unitsNeeded >= 8 && candidate.urgency === 'Standard') {
    riskScore += 18;
    flags.push({
      code: 'VOLUME_URGENCY_MISMATCH',
      label: 'High Unit Count on Standard Priority',
      detail: `${candidate.unitsNeeded} units requested under Standard priority — verify blood bank cross-match capacity.`,
      severity: 'medium',
    });
  }

  const refHospitalId = candidate.hospitalId || candidate.hospitalOrgId;
  if (refHospitalId) {
    const matchedHosp = hospitals.find((o) => o.id === refHospitalId);
    if (!matchedHosp || matchedHosp.status !== 'Approved') {
      riskScore += 30;
      flags.push({
        code: 'UNVERIFIED_INSTITUTION_REF',
        label: 'Target Institution Not Approved',
        detail: 'Referenced hospital/blood bank does not currently hold Approved institutional status.',
        severity: 'high',
      });
    } else if (
      matchedHosp.city &&
      candidate.city &&
      matchedHosp.city.toLowerCase() !== candidate.city.toLowerCase()
    ) {
      riskScore += 22;
      flags.push({
        code: 'HOSPITAL_CITY_MISMATCH',
        label: 'Hospital Geography Mismatch',
        detail: `Selected hospital "${matchedHosp.officialName}" is registered in ${matchedHosp.city}, but request specifies ${candidate.city}.`,
        severity: 'medium',
      });
    }
  } else {
    riskScore += 12;
    flags.push({
      code: 'UNLINKED_HOSPITAL',
      label: 'Unlinked / Custom Hospital Entry',
      detail: 'Hospital is not linked to a verified institutional account; authorized callback or document check recommended.',
      severity: 'low',
    });
  }

  if ((candidate.verificationRecord?.materialVersion || 1) >= 2) {
    riskScore += 20;
    flags.push({
      code: 'POST_VERIFICATION_EDITS',
      label: 'Post-Verification Material Modification',
      detail: `Request was materially edited (version ${candidate.verificationRecord?.materialVersion}) after prior submission/verification.`,
      severity: 'medium',
    });
  }

  const clampedScore = Math.min(100, riskScore);
  const riskLevel: RiskSeverity = clampedScore >= 50 ? 'high' : clampedScore >= 22 ? 'medium' : 'low';

  return {
    riskScore: clampedScore,
    riskLevel,
    flags,
    duplicateRequestIds,
    duplicateDocMatchIds,
    velocityCount24h,
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * Hard Donor Notification Gate:
 * Returns true ONLY if the request is Verified/Matching, active, non-expired,
 * non-cancelled, non-suspended, non-flagged, and NOT synthetic/demo-simulated.
 */
export function isRequestEligibleForDonorNotifications(record: EmergencyRequest): {
  eligible: boolean;
  reason?: string;
} {
  if (
    record.isSynthetic ||
    record.recordSource === 'synthetic' ||
    record.id.startsWith('SYN-REQ-') ||
    record.id.startsWith('demo-')
  ) {
    return { eligible: false, reason: 'Synthetic/demo requests cannot dispatch real donor alerts.' };
  }
  if (record.migrationNeedsReview) {
    return { eligible: false, reason: 'Legacy ambiguous request pending Trust Engine migration resolution.' };
  }
  if (record.createdByRole && record.createdByRole !== 'HOSPITAL') {
    return { eligible: false, reason: 'Only verified Hospital / Blood Bank requests may notify blood donors.' };
  }
  if (record.flaggedSuspicious || record.verificationRecord?.isSuspended) {
    return { eligible: false, reason: 'Request is flagged or suspended pending authenticity review.' };
  }
  const lifecycle = inferLifecycleStatus(record);
  if (
    lifecycle !== 'Verified' &&
    lifecycle !== 'Matching' &&
    lifecycle !== 'Responses Received'
  ) {
    return { eligible: false, reason: `Request lifecycle "${lifecycle}" is not open for donor matching.` };
  }
  if (record.verificationStatus !== 'verified') {
    return { eligible: false, reason: 'Request authenticity verification is still pending.' };
  }
  if (record.status === 'cancelled' || record.status === 'fulfilled') {
    return { eligible: false, reason: `Request status "${record.status}" cannot trigger alerts.` };
  }
  const reqByMs = Date.parse(record.requiredBy || '');
  if (Number.isFinite(reqByMs) && reqByMs <= Date.now()) {
    return { eligible: false, reason: 'Request has passed its required-by expiry timestamp.' };
  }
  return { eligible: true };
}

export function appendStoredRequest(request: EmergencyRequest): EmergencyRequest {
  const existing = loadStoredRequests();
  const analyzed = {
    ...request,
    riskAnalysis: analyzeRequestRisk(request, existing),
  };
  const next = [analyzed, ...existing];
  saveStoredRequests(next);
  return analyzed;
}

export function getStoredRequestById(requestId: string): EmergencyRequest | null {
  const existing = loadStoredRequests();
  return existing.find((r) => r.id === requestId) || null;
}

const MATERIAL_FIELDS: (keyof EmergencyRequest)[] = [
  'bloodTypeNeeded',
  'componentNeeded',
  'unitsNeeded',
  'hospitalName',
  'hospitalOrgId',
  'city',
  'state',
  'requiredBy',
  'urgency',
  'department',
];

export function updateRequestWithMaterialCheck(
  requestId: string,
  updates: Partial<EmergencyRequest>,
  actor: { userId: string; displayName: string; role: string }
): { ok: true; request: EmergencyRequest; triggeredReEvaluation: boolean } | { ok: false; error: string; code: string } {
  const existing = loadStoredRequests();
  const idx = existing.findIndex((r) => r.id === requestId);
  if (idx < 0) return { ok: false, error: 'Blood request not found.', code: 'NOT_FOUND' };

  const current = existing[idx];
  const currentLife = inferLifecycleStatus(current);
  if (currentLife === 'Fulfilled' || currentLife === 'Cancelled' || currentLife === 'Expired') {
    return {
      ok: false,
      error: `Cannot edit a request in "${currentLife}" state.`,
      code: 'INVALID_LIFECYCLE_EDIT',
    };
  }

  let materialChanged = false;
  for (const field of MATERIAL_FIELDS) {
    if (updates[field] !== undefined && updates[field] !== current[field]) {
      materialChanged = true;
      break;
    }
  }

  const wasVerifiedOrActive =
    currentLife === 'Verified' ||
    currentLife === 'Matching' ||
    currentLife === 'Responses Received' ||
    currentLife === 'Coordination' ||
    current.verificationStatus === 'verified';

  const triggeredReEvaluation = materialChanged && wasVerifiedOrActive;
  const nowIso = new Date().toISOString();

  let nextLifecycle: RequestLifecycleStatus = currentLife;
  if (triggeredReEvaluation) {
    nextLifecycle = 'Under Review';
  } else if (currentLife === 'Needs Correction') {
    nextLifecycle = 'Under Review';
  }

  const prevVersion = current.verificationRecord?.materialVersion || 1;
  const nextVerificationRecord = {
    ...(current.verificationRecord || {}),
    materialVersion: materialChanged ? prevVersion + 1 : prevVersion,
    ...(triggeredReEvaluation
      ? {
          verifiedAt: undefined,
          verifiedByUserId: undefined,
          verifiedByRole: undefined,
          reviewerNotes: 'Material request details modified after verification; fresh review required.',
        }
      : {}),
  };

  const legacySynced = syncLegacyFieldsFromLifecycle(
    nextLifecycle,
    Array.isArray(current.responses) ? current.responses.length : 0
  );

  const reviewEntry: RequestReviewEntry = {
    id: `rev-${crypto.randomUUID().slice(0, 10)}`,
    action: triggeredReEvaluation
      ? 'Material edit after verification — reverted to Under Review'
      : 'Request details updated by requester',
    actorId: actor.userId,
    actorName: actor.displayName,
    actorRole: actor.role,
    previousLifecycleStatus: currentLife,
    newLifecycleStatus: nextLifecycle,
    notes: triggeredReEvaluation
      ? 'Changes to blood group, component, units, hospital, location, urgency, or expiry invalidated prior verification.'
      : undefined,
    timestamp: nowIso,
  };

  const merged: EmergencyRequest = {
    ...current,
    ...updates,
    id: current.id,
    requestCode: current.requestCode,
    createdByUserId: current.createdByUserId,
    lifecycleStatus: nextLifecycle,
    status: legacySynced.status,
    verificationStatus: triggeredReEvaluation ? 'pending' : legacySynced.verificationStatus,
    hospitalVerificationStatus: triggeredReEvaluation
      ? 'Pending Hospital Confirmation'
      : current.hospitalVerificationStatus,
    verificationMethod: triggeredReEvaluation ? 'pending' : current.verificationMethod,
    verifiedBy: triggeredReEvaluation ? undefined : current.verifiedBy,
    verificationRecord: nextVerificationRecord,
    reviewHistory: [reviewEntry, ...(current.reviewHistory || [])],
    updatedAt: nowIso,
  };

  merged.riskAnalysis = analyzeRequestRisk(merged, existing);
  existing[idx] = merged;
  saveStoredRequests(existing);
  return { ok: true, request: merged, triggeredReEvaluation };
}

export function transitionStoredRequestLifecycle(params: {
  requestId: string;
  targetLifecycle: RequestLifecycleStatus;
  actor: { userId: string; displayName: string; role: string };
  actionLabel: string;
  verificationMethod?: VerificationMethod;
  requisitionRef?: string;
  callbackVerifiedNumber?: string;
  verifiedByLabel?: string;
  notes?: string;
  rejectionReason?: string;
  correctionReason?: string;
  hospitalVerificationStatus?: EmergencyRequest['hospitalVerificationStatus'];
  flaggedSuspicious?: boolean;
  flagReason?: string;
  isSuspended?: boolean;
  suspensionReason?: string;
  escalated?: boolean;
  escalatedReason?: string;
  unitsFulfilled?: number;
}): { ok: true; request: EmergencyRequest } | { ok: false; error: string; code: string } {
  const existing = loadStoredRequests();
  const idx = existing.findIndex((r) => r.id === params.requestId);
  if (idx < 0) return { ok: false, error: 'Blood request not found.', code: 'NOT_FOUND' };

  const current = existing[idx];
  const fromStatus = inferLifecycleStatus(current);
  if (!canTransitionLifecycle(fromStatus, params.targetLifecycle)) {
    return {
      ok: false,
      error: `Invalid lifecycle transition from "${fromStatus}" to "${params.targetLifecycle}".`,
      code: 'INVALID_TRANSITION',
    };
  }

  const reqByMs = Date.parse(current.requiredBy || '');
  if (
    (params.targetLifecycle === 'Verified' || params.targetLifecycle === 'Matching') &&
    Number.isFinite(reqByMs) &&
    reqByMs <= Date.now()
  ) {
    return {
      ok: false,
      error: 'Cannot verify or activate an expired blood request. Update the required-by date first.',
      code: 'REQUEST_EXPIRED',
    };
  }

  const nowIso = new Date().toISOString();
  const legacySynced = syncLegacyFieldsFromLifecycle(
    params.targetLifecycle,
    Array.isArray(current.responses) ? current.responses.length : 0
  );

  const isVerifyingTransition =
    params.targetLifecycle === 'Verified' || params.targetLifecycle === 'Matching';

  const nextVerificationRecord = {
    ...(current.verificationRecord || {}),
    ...(isVerifyingTransition
      ? {
          verifiedAt: nowIso,
          verifiedByUserId: params.actor.userId,
          verifiedByRole: params.actor.role,
          institutionalReference:
            params.requisitionRef || current.verificationRecord?.institutionalReference || current.requisitionRef,
          callbackVerifiedNumber:
            params.callbackVerifiedNumber || current.verificationRecord?.callbackVerifiedNumber,
          isSuspended: false,
          suspensionReason: undefined,
          rejectionReason: undefined,
          correctionRequestedReason: undefined,
        }
      : {}),
    ...(params.notes !== undefined ? { reviewerNotes: params.notes } : {}),
    ...(params.rejectionReason !== undefined ? { rejectionReason: params.rejectionReason } : {}),
    ...(params.correctionReason !== undefined ? { correctionRequestedReason: params.correctionReason } : {}),
    ...(params.isSuspended !== undefined ? { isSuspended: params.isSuspended } : {}),
    ...(params.suspensionReason !== undefined ? { suspensionReason: params.suspensionReason } : {}),
    ...(params.escalated !== undefined ? { escalated: params.escalated } : {}),
    ...(params.escalatedReason !== undefined ? { escalatedReason: params.escalatedReason } : {}),
  };

  const reviewEntry: RequestReviewEntry = {
    id: `rev-${crypto.randomUUID().slice(0, 10)}`,
    action: params.actionLabel,
    actorId: params.actor.userId,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    previousLifecycleStatus: fromStatus,
    newLifecycleStatus: params.targetLifecycle,
    method: params.verificationMethod,
    notes: params.notes || params.rejectionReason || params.correctionReason || params.suspensionReason,
    timestamp: nowIso,
  };

  const next: EmergencyRequest = {
    ...current,
    lifecycleStatus: params.targetLifecycle,
    status: legacySynced.status,
    verificationStatus:
      params.isSuspended || params.flaggedSuspicious === true
        ? 'pending'
        : legacySynced.verificationStatus,
    verificationMethod: params.verificationMethod ?? current.verificationMethod,
    requisitionRef: params.requisitionRef ?? current.requisitionRef,
    verifiedBy: params.verifiedByLabel ?? (isVerifyingTransition ? params.actor.displayName : current.verifiedBy),
    hospitalVerificationStatus: params.hospitalVerificationStatus ?? current.hospitalVerificationStatus,
    flaggedSuspicious:
      params.flaggedSuspicious !== undefined ? params.flaggedSuspicious : current.flaggedSuspicious,
    flagReason:
      params.flaggedSuspicious === false
        ? undefined
        : params.flagReason !== undefined
        ? params.flagReason
        : current.flagReason,
    flaggedAt:
      params.flaggedSuspicious === true
        ? nowIso
        : params.flaggedSuspicious === false
        ? undefined
        : current.flaggedAt,
    unitsFulfilled:
      params.unitsFulfilled !== undefined
        ? params.unitsFulfilled
        : params.targetLifecycle === 'Fulfilled'
        ? current.unitsNeeded
        : current.unitsFulfilled,
    verificationRecord: nextVerificationRecord,
    reviewHistory: [reviewEntry, ...(current.reviewHistory || [])],
    updatedAt: nowIso,
  };

  next.riskAnalysis = analyzeRequestRisk(next, existing);
  existing[idx] = next;
  saveStoredRequests(existing);
  return { ok: true, request: next };
}

export function verifyStoredRequest(
  requestId: string,
  requisitionRef: string,
  verifiedBy: string,
  actor?: { userId: string; displayName: string; role: string }
): EmergencyRequest | null {
  const res = transitionStoredRequestLifecycle({
    requestId,
    targetLifecycle: 'Verified',
    actor: actor || { userId: 'verifier', displayName: verifiedBy, role: 'HOSPITAL' },
    actionLabel: `Request verified (${verifiedBy})`,
    verificationMethod: 'reference_verification',
    requisitionRef,
    verifiedByLabel: verifiedBy,
    hospitalVerificationStatus: 'Verified Institution',
  });
  return res.ok ? res.request : null;
}

export function flagStoredRequest(
  requestId: string,
  flagged: boolean,
  reason: string,
  actor?: { userId: string; displayName: string; role: string }
): EmergencyRequest | null {
  const existing = loadStoredRequests();
  const idx = existing.findIndex((r) => r.id === requestId);
  if (idx < 0) return null;
  const current = existing[idx];
  const nowIso = new Date().toISOString();
  const reviewEntry: RequestReviewEntry = {
    id: `rev-${crypto.randomUUID().slice(0, 10)}`,
    action: flagged ? 'Request flagged for verification review' : 'Verification flag cleared',
    actorId: actor?.userId || 'system',
    actorName: actor?.displayName || 'Coordinator',
    actorRole: actor?.role || 'user',
    notes: flagged ? reason : undefined,
    timestamp: nowIso,
  };
  existing[idx] = {
    ...current,
    flaggedSuspicious: flagged,
    flagReason: flagged ? reason : undefined,
    flaggedAt: flagged ? nowIso : undefined,
    verificationStatus: flagged ? 'pending' : current.verificationStatus,
    reviewHistory: [reviewEntry, ...(current.reviewHistory || [])],
    updatedAt: nowIso,
  };
  saveStoredRequests(existing);
  return existing[idx];
}

export function attachDocumentMetaToRequest(
  requestId: string,
  docMeta: RequestDocumentMeta,
  actor: { userId: string; displayName: string; role: string }
): EmergencyRequest | null {
  const existing = loadStoredRequests();
  const idx = existing.findIndex((r) => r.id === requestId);
  if (idx < 0) return null;
  const current = existing[idx];
  const nowIso = new Date().toISOString();
  const reviewEntry: RequestReviewEntry = {
    id: `rev-${crypto.randomUUID().slice(0, 10)}`,
    action: `Uploaded confidential supporting document (${docMeta.originalName})`,
    actorId: actor.userId,
    actorName: actor.displayName,
    actorRole: actor.role,
    timestamp: nowIso,
  };
  const updated: EmergencyRequest = {
    ...current,
    documents: [...(current.documents || []), docMeta],
    reviewHistory: [reviewEntry, ...(current.reviewHistory || [])],
    updatedAt: nowIso,
  };
  updated.riskAnalysis = analyzeRequestRisk(updated, existing);
  existing[idx] = updated;
  saveStoredRequests(existing);
  return updated;
}

export function detachDocumentMetaFromRequest(
  requestId: string,
  docId: string,
  actor: { userId: string; displayName: string; role: string }
): EmergencyRequest | null {
  const existing = loadStoredRequests();
  const idx = existing.findIndex((r) => r.id === requestId);
  if (idx < 0) return null;
  const current = existing[idx];
  const docs = current.documents || [];
  const doc = docs.find((d) => d.id === docId);
  if (!doc) return null;
  removePrivateRequestDocument(docId);
  const nowIso = new Date().toISOString();
  const reviewEntry: RequestReviewEntry = {
    id: `rev-${crypto.randomUUID().slice(0, 10)}`,
    action: `Removed supporting document (${doc.originalName})`,
    actorId: actor.userId,
    actorName: actor.displayName,
    actorRole: actor.role,
    timestamp: nowIso,
  };
  const updated: EmergencyRequest = {
    ...current,
    documents: docs.filter((d) => d.id !== docId),
    reviewHistory: [reviewEntry, ...(current.reviewHistory || [])],
    updatedAt: nowIso,
  };
  updated.riskAnalysis = analyzeRequestRisk(updated, existing);
  existing[idx] = updated;
  saveStoredRequests(existing);
  return updated;
}

export function submitRequestAppeal(
  requestId: string,
  actor: { userId: string; displayName: string; role: string },
  reason: string,
  additionalContext: string
): { ok: true; request: EmergencyRequest } | { ok: false; error: string } {
  const existing = loadStoredRequests();
  const idx = existing.findIndex((r) => r.id === requestId);
  if (idx < 0) return { ok: false, error: 'Request not found.' };
  const current = existing[idx];
  const nowIso = new Date().toISOString();
  const appeal = {
    id: `apl-${crypto.randomUUID().slice(0, 10)}`,
    submittedByUserId: actor.userId,
    reason,
    additionalContext,
    submittedAt: nowIso,
    status: 'Pending' as const,
  };
  const reviewEntry: RequestReviewEntry = {
    id: `rev-${crypto.randomUUID().slice(0, 10)}`,
    action: 'Requester submitted verification appeal for manual review',
    actorId: actor.userId,
    actorName: actor.displayName,
    actorRole: actor.role,
    notes: reason,
    timestamp: nowIso,
  };
  existing[idx] = {
    ...current,
    appeal,
    reviewHistory: [reviewEntry, ...(current.reviewHistory || [])],
    updatedAt: nowIso,
  };
  saveStoredRequests(existing);
  return { ok: true, request: existing[idx] };
}

export function updateStoredRequestNotifiedCount(requestId: string, notifiedCount: number): EmergencyRequest | null {
  const existing = loadStoredRequests();
  const idx = existing.findIndex((r) => r.id === requestId);
  if (idx < 0) return null;
  const current = existing[idx];
  const life = inferLifecycleStatus(current);
  const nextLife: RequestLifecycleStatus = life === 'Verified' && notifiedCount > 0 ? 'Matching' : life;
  existing[idx] = {
    ...current,
    notifiedCount,
    lifecycleStatus: nextLife,
    updatedAt: new Date().toISOString(),
  };
  saveStoredRequests(existing);
  return existing[idx];
}

export function appendStoredRequestDonorResponse(
  requestId: string,
  donorAliasId: string,
  bloodType: string,
  responseStatus: 'interested' | 'en-route' | 'declined',
  note?: string
): void {
  const existing = loadStoredRequests();
  const idx = existing.findIndex((r) => r.id === requestId);
  if (idx < 0) return;
  const current = existing[idx];
  const responses = Array.isArray(current.responses)
    ? current.responses.filter((r) => r.donorId !== donorAliasId)
    : [];

  if (responseStatus !== 'declined') {
    responses.unshift({
      donorId: donorAliasId,
      donorName: `Verified ${bloodType} Donor (${donorAliasId.slice(-4).toUpperCase()})`,
      donorPhone: 'Coordinator Relay Only',
      donorBloodType: bloodType as EmergencyRequest['bloodTypeNeeded'],
      timestamp: new Date().toISOString(),
      etaMinutes: responseStatus === 'en-route' ? 30 : 60,
      status: responseStatus === 'en-route' ? 'en-route' : 'accepted',
      note: note || undefined,
    });
  }

  const currentLife = inferLifecycleStatus(current);
  const nextLife: RequestLifecycleStatus =
    responses.length > 0 && (currentLife === 'Verified' || currentLife === 'Matching')
      ? 'Responses Received'
      : currentLife;
  const synced = syncLegacyFieldsFromLifecycle(nextLife, responses.length);

  existing[idx] = {
    ...current,
    responses,
    lifecycleStatus: nextLife,
    status: synced.status,
    updatedAt: new Date().toISOString(),
  };
  saveStoredRequests(existing);
}

/**
 * Strict role-scoped & privacy-preserving serializer for blood requests.
 * Prevents leaking patient identifiers, internal fraud scores, reviewer notes,
 * or medical documents to unauthorized viewers.
 */
export function sanitizeRequestForViewer(
  req: EmergencyRequest,
  claims: AuthSessionClaims | null,
  approvedRepHospitalOrgIds: Set<string> = new Set()
): EmergencyRequest {
  const lifecycle = inferLifecycleStatus(req);
  const isOwner = Boolean(claims && req.createdByUserId && req.createdByUserId === claims.userId);
  const isTrustReviewer = claims?.role === 'TRUST_REVIEWER';
  const hospRef = req.hospitalId || req.hospitalOrgId;
  const isTargetApprovedHospital = Boolean(
    hospRef && approvedRepHospitalOrgIds.has(hospRef)
  );

  // Trust Reviewer gets full inspection dossier
  if (isTrustReviewer) {
    return req;
  }

  // Target Approved Hospital / Blood Bank representative sees clinical confirmation view
  if (isTargetApprovedHospital || (isOwner && claims?.role === 'HOSPITAL')) {
    return {
      ...req,
      riskAnalysis: undefined, // Keep anti-fraud threshold internals strictly oversight-only
      responses: (req.responses || []).map((r) => ({
        ...r,
        donorPhone: 'Coordinator Relay Only',
      })),
      anonymizedResponseCount: (req.responses || []).length,
    };
  }

  // Legacy owner fallback (without exposing internal risk scoring)
  if (isOwner) {
    return {
      ...req,
      riskAnalysis: undefined,
      aiAdvisoryReview: undefined,
      anonymizedResponseCount: (req.responses || []).length,
      responses: (req.responses || []).map((r) => ({
        donorId: r.donorId,
        donorName: `Compatible ${r.donorBloodType} Donor`,
        donorPhone: 'Protected · Coordinator Relay Only',
        donorBloodType: r.donorBloodType,
        status: r.status,
        etaMinutes: r.etaMinutes,
        timestamp: r.timestamp,
      })),
    };
  }

  // Donor or public/other non-owner viewer: strictly strip PII, documents, review notes, risk analysis
  return {
    ...req,
    patientName: 'Protected Patient Case',
    contactPerson: 'Hospital Blood Bank Desk',
    contactPhone: 'Coordinator Relay Only',
    hospitalContact: req.hospitalContact ? 'Verified Hospital Desk' : 'Coordinator Relay Only',
    createdByUserId: undefined,
    createdByRole: undefined,
    requesterName: undefined,
    requesterRelation: undefined,
    documents: [],
    riskAnalysis: undefined,
    reviewHistory: [],
    appeal: undefined,
    aiAdvisoryReview: undefined,
    verificationRecord: req.verificationRecord
      ? {
          verifiedAt: req.verificationRecord.verifiedAt,
          institutionalReference: req.requisitionRef || undefined,
          materialVersion: req.verificationRecord.materialVersion,
        }
      : undefined,
    anonymizedResponseCount: (req.responses || []).length,
    responses:
      claims?.role === 'DONOR' || claims?.role === 'ORGANIZATION'
        ? []
        : (req.responses || []).map((r) => ({
            ...r,
            donorPhone: 'Coordinator Relay Only',
          })),
  };
}
