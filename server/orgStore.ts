import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AuditLogEntry,
  AwarenessCampaign,
  BloodCampRecord,
  CampStatus,
  CommunityActivity,
  DocumentCategory,
  HospitalPartnershipRequest,
  OrgDocumentMeta,
  OrgNotification,
  OrgVolunteer,
  OrganizationRecord,
  OrganizationStatus,
  OrganizationType,
  PublicCampSummary,
  PublicOrganizationProfile,
} from '../src/types/organization.ts';
import type { CanonicalUserRole } from '../src/types/role.ts';
import { buildLocationId, DEFAULT_COUNTRY_NAME, resolveCityCenter } from './locationData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, '.private_data');
const PRIVATE_DOCS_DIR = path.resolve(ROOT_DIR, '.private_docs');
const STORE_FILE = path.resolve(PRIVATE_DATA_DIR, 'store.json');

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_MIMES = new Set(['application/pdf', 'image/png', 'image/jpeg']);
export const ALLOWED_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg']);

// Signing secret uses process.env when set; required in production, ephemeral fallback only in local dev.
const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');
function getSigningSecret(): string {
  const configured = process.env.AUTH_SIGNING_KEY?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SIGNING_KEY environment variable (minimum 16 characters) must be configured in production.');
  }
  return EPHEMERAL_SIGNING_SECRET;
}

export type AppRole = CanonicalUserRole;

export interface AuthSessionClaims {
  sid: string;
  userId: string;
  identifier: string;
  displayName: string;
  role: AppRole;
  iat: number;
  exp: number;
}

interface StoredDocumentBlobMeta extends OrgDocumentMeta {
  storedFileName: string;
  sha256: string;
}

export interface PersistedStore {
  version: number;
  adminCredentialHash?: string; // scrypt "salt:hash"
  organizations: OrganizationRecord[];
  camps: BloodCampRecord[];
  collaborations?: import('../src/types/organization.ts').OrgCollaborationRecord[];
  volunteers: OrgVolunteer[];
  campaigns: AwarenessCampaign[];
  activities: CommunityActivity[];
  partnerships: HospitalPartnershipRequest[];
  documentFiles: Record<string, StoredDocumentBlobMeta>;
  auditLogs: AuditLogEntry[];
  notifications: OrgNotification[];
  revokedSessionIds: string[];
}

// In-memory rate limit buckets
const rateLimitBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = rateLimitBuckets.get(key) || [];
  const active = existing.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    const oldest = active[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateLimitBuckets.set(key, active);
    return { allowed: false, retryAfterSec };
  }
  active.push(now);
  rateLimitBuckets.set(key, active);
  return { allowed: true, retryAfterSec: 0 };
}

export function sanitizeText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function deriveUserId(identifier: string): string {
  const normalized = identifier.trim().toLowerCase();
  const digest = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 14);
  return `usr_${digest}`;
}

export function generateValidSamplePdfBuffer(title: string, subtitle: string): Buffer {
  const cleanTitle = title.replace(/[()\\]/g, '').slice(0, 80);
  const cleanSub = subtitle.replace(/[()\\]/g, '').slice(0, 90);
  const contentStream = [
    'BT',
    '/F1 16 Tf',
    '54 740 Td',
    `(Give Beat Prototype Verification Document) Tj`,
    '0 -26 Td',
    '/F1 12 Tf',
    `(${cleanTitle}) Tj`,
    '0 -20 Td',
    '/F1 10 Tf',
    `(${cleanSub}) Tj`,
    '0 -24 Td',
    `(Status: Demo Prototype Sample Artifact - Not Government Certification) Tj`,
    'ET',
  ].join('\n');

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n'
  );
  objects.push(
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, 'utf8')} >>\nstream\n${contentStream}\nendstream\nendobj\n`
  );
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function ensurePrivateDirs() {
  fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
  fs.mkdirSync(PRIVATE_DOCS_DIR, { recursive: true });
}

function writePrivateDocFile(storedFileName: string, buffer: Buffer): string {
  ensurePrivateDirs();
  const safeBase = path.basename(storedFileName);
  const resolved = path.resolve(PRIVATE_DOCS_DIR, safeBase);
  if (!resolved.startsWith(PRIVATE_DOCS_DIR + path.sep)) {
    throw new Error('Invalid private storage path.');
  }
  fs.writeFileSync(resolved, buffer);
  return resolved;
}

export function resolvePrivateDocPath(storedFileName: string): string {
  const safeBase = path.basename(storedFileName);
  const resolved = path.resolve(PRIVATE_DOCS_DIR, safeBase);
  if (!resolved.startsWith(PRIVATE_DOCS_DIR + path.sep)) {
    throw new Error('Access path violation.');
  }
  return resolved;
}

function createInitialSeedStore(): PersistedStore {
  ensurePrivateDirs();
  const now = Date.now();
  const isoAgo = (days: number) => new Date(now - days * 86400000).toISOString();
  const isoFuture = (days: number) => new Date(now + days * 86400000).toISOString();
  const dateFuture = (days: number) => new Date(now + days * 86400000).toISOString().split('T')[0];

  const documentFiles: Record<string, StoredDocumentBlobMeta> = {};

  const makeSeedDoc = (
    docId: string,
    orgId: string,
    category: DocumentCategory,
    label: string,
    originalName: string,
    title: string,
    daysUntilExpiry: number
  ): OrgDocumentMeta => {
    const storedFileName = `${docId}.pdf`;
    const buf = generateValidSamplePdfBuffer(title, `Category: ${label}`);
    writePrivateDocFile(storedFileName, buf);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const meta: StoredDocumentBlobMeta = {
      id: docId,
      orgId,
      category,
      label,
      originalName,
      mimeType: 'application/pdf',
      sizeBytes: buf.length,
      uploadedAt: isoAgo(12),
      expiresAt: isoFuture(daysUntilExpiry),
      retentionExpiresAt: isoFuture(365),
      scanStatus: 'clean',
      isSamplePrototypeDoc: true,
      storedFileName,
      sha256,
    };
    documentFiles[docId] = meta;
    const { storedFileName: _s, sha256: _h, ...publicMeta } = meta;
    return publicMeta;
  };

  const orgDemoOwnerId = deriveUserId('organization@givebeat.org');
  const ngoOwnerId = deriveUserId('outreach@sahyadriseva.demo');
  const socOwnerId = deriveUserId('secretary@mysurucivic.demo');
  const rejOwnerId = deriveUserId('info@deccanrelief.demo');

  const orgs: OrganizationRecord[] = [
    {
      id: 'org-seed-redpulse-ngo',
      ownerId: orgDemoOwnerId,
      officialName: 'Red Pulse Youth Foundation',
      organizationType: 'NGO',
      registrationNumber: 'KA-NGO-DARPAN-2020-3318',
      yearOfEstablishment: 2020,
      website: 'https://redpulsefoundation.demo',
      officialEmail: 'organization@givebeat.org',
      officialPhone: '+91 80 4219 7700',
      registeredAddress: '24 Residency Road, Ashok Nagar',
      country: 'India',
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Ashok Nagar',
      pinCode: '560025',
      locationId: buildLocationId('India', 'Karnataka', 'Bengaluru Urban', 'Bengaluru', 'Ashok Nagar', '560025'),
      representative: {
        fullName: 'Meera Deshpande',
        designation: 'Community Outreach Director',
        officialEmail: 'organization@givebeat.org',
        contactNumber: '+91 98451 66021',
        authorizationLetterRef: 'RPYF-AUTH-2026-01',
        authorityProofSummary: 'Governing Trust Resolution empowering community blood camp mobilization.',
      },
      status: 'Approved',
      isDemoVerified: true,
      reviewNote: 'Verified NGO approved for community awareness & partner-backed blood donation camps.',
      participatingBloodBankName: 'Victoria Hospital & Trauma Center',
      participatingBloodBankLicense: 'CDSCO-KA/28C/GOV-001',
      partnerHospitalId: 'org-seed-victoria-hosp',
      documents: [
        makeSeedDoc(
          'doc-seed-rp-1',
          'org-seed-redpulse-ngo',
          'org_registration_proof',
          'Community / Organizational Verification Proof',
          'RedPulse_NGO_Darpan.pdf',
          'Red Pulse Youth Foundation - NGO Registration',
          520
        ),
        makeSeedDoc(
          'doc-seed-rp-2',
          'org-seed-redpulse-ngo',
          'blood_bank_affiliation',
          'Partnership MoU with Victoria Hospital & Trauma Center',
          'RedPulse_Victoria_MoU.pdf',
          'Medical Partner Camp Support MoU',
          365
        ),
      ],
      createdAt: isoAgo(28),
      updatedAt: isoAgo(6),
      submittedAt: isoAgo(26),
      approvedAt: isoAgo(12),
    },
    {
      id: 'org-seed-sahyadri-ngo',
      ownerId: ngoOwnerId,
      officialName: 'Sahyadri Seva Charitable Trust',
      organizationType: 'Charitable Organization',
      registrationNumber: 'KA-NGO-DARPAN-2019-7741',
      yearOfEstablishment: 2019,
      website: 'https://sahyadriseva.demo',
      officialEmail: 'outreach@sahyadriseva.demo',
      officialPhone: '+91 80 2663 4410',
      registeredAddress: '18 4th Block, Jayanagar',
      country: 'India',
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Jayanagar',
      pinCode: '560011',
      locationId: buildLocationId('India', 'Karnataka', 'Bengaluru Urban', 'Bengaluru', 'Jayanagar', '560011'),
      representative: {
        fullName: 'Raghavendra Kulkarni',
        designation: 'Managing Trustee',
        officialEmail: 'raghav@sahyadriseva.demo',
        contactNumber: '+91 99001 44556',
        authorizationLetterRef: 'SSCT-TRUST-RES-08',
        authorityProofSummary: 'Trust Board minutes authorizing voluntary camp coordination.',
      },
      status: 'Approved',
      isDemoVerified: true,
      reviewNote: 'Approved for camp mobilization in collaboration with Bengaluru Regional Voluntary Blood Center.',
      participatingBloodBankName: 'Bengaluru Regional Voluntary Blood Center',
      participatingBloodBankLicense: 'CDSCO-KA/28C/2024-091',
      partnerHospitalId: 'org-seed-blr-bb',
      documents: [
        makeSeedDoc(
          'doc-seed-4',
          'org-seed-sahyadri-ngo',
          'incorporation_certificate',
          'Trust Registration Certificate',
          'Sahyadri_Trust_Certificate.pdf',
          'Sahyadri Seva Charitable Trust - Deed',
          700
        ),
        makeSeedDoc(
          'doc-seed-5',
          'org-seed-sahyadri-ngo',
          'blood_bank_affiliation',
          'Collaboration / Affiliation MoU with a Licensed Blood Bank',
          'Sahyadri_BRVBC_MoU.pdf',
          'MoU with Bengaluru Regional Voluntary Blood Center',
          180
        ),
      ],
      createdAt: isoAgo(25),
      updatedAt: isoAgo(7),
      submittedAt: isoAgo(22),
      approvedAt: isoAgo(7),
    },
    {
      id: 'org-seed-mysuru-soc',
      ownerId: socOwnerId,
      officialName: 'Mysuru Civic Blood Donors Society',
      organizationType: 'Registered Society',
      registrationNumber: 'KA-MYS-SOC-2021-905',
      yearOfEstablishment: 2021,
      officialEmail: 'secretary@mysurucivic.demo',
      officialPhone: '+91 821 241 9088',
      registeredAddress: '102 Saraswathipuram Main Road',
      country: 'India',
      state: 'Karnataka',
      district: 'Mysuru',
      city: 'Mysuru',
      area: 'Saraswathipuram',
      pinCode: '570009',
      locationId: buildLocationId('India', 'Karnataka', 'Mysuru', 'Mysuru', 'Saraswathipuram', '570009'),
      representative: {
        fullName: 'Meenakshi Deshpande',
        designation: 'General Secretary',
        officialEmail: 'secretary@mysurucivic.demo',
        contactNumber: '+91 94480 65120',
        authorizationLetterRef: 'MCBDS-SEC-2026',
        authorityProofSummary: 'Executive committee resolution.',
      },
      status: 'Additional Documents Required',
      isDemoVerified: false,
      reviewNote: 'Please upload a current signed representative authority proof and updated utility bill for address verification.',
      rejectionReason: 'Missing updated address verification document.',
      documents: [
        makeSeedDoc(
          'doc-seed-8',
          'org-seed-mysuru-soc',
          'org_registration_proof',
          'Society Registration Renewal',
          'MysuruCivic_Society_Reg.pdf',
          'Mysuru Civic Society Certificate',
          10
        ),
      ],
      createdAt: isoAgo(15),
      updatedAt: isoAgo(3),
      submittedAt: isoAgo(14),
    },
    {
      id: 'org-seed-deccan-rej',
      ownerId: rejOwnerId,
      officialName: 'Deccan Rapid Relief Group',
      organizationType: 'Community Group',
      registrationNumber: 'KA-NGO-UNVER-0092',
      yearOfEstablishment: 2025,
      officialEmail: 'info@deccanrelief.demo',
      officialPhone: '+91 80 4000 1199',
      registeredAddress: 'Unverified Virtual Suite 4B, Koramangala',
      country: 'India',
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Koramangala',
      pinCode: '560034',
      locationId: buildLocationId('India', 'Karnataka', 'Bengaluru Urban', 'Bengaluru', 'Koramangala', '560034'),
      representative: {
        fullName: 'Vikram Menon',
        designation: 'Coordinator',
        officialEmail: 'vikram@deccanrelief.demo',
        contactNumber: '+91 97400 88211',
        authorizationLetterRef: 'DRRT-SELF-01',
        authorityProofSummary: 'Self-signed declaration.',
      },
      status: 'Rejected',
      isDemoVerified: false,
      rejectionReason:
        'Application lacked verifiable physical office/campus address proof and independent governing committee authorization.',
      reviewNote: 'Rejected during safety audit.',
      documents: [
        makeSeedDoc(
          'doc-seed-9',
          'org-seed-deccan-rej',
          'incorporation_certificate',
          'Community Charter Extract',
          'Deccan_Trust_Extract.pdf',
          'Deccan Charter Extract (Incomplete)',
          90
        ),
      ],
      createdAt: isoAgo(18),
      updatedAt: isoAgo(9),
      submittedAt: isoAgo(17),
    },
  ];

  const camps: BloodCampRecord[] = [
    {
      id: 'camp-seed-indiranagar',
      orgId: 'org-seed-redpulse-ngo',
      orgName: 'Red Pulse Youth Foundation',
      ownerId: orgDemoOwnerId,
      campName: 'Indiranagar Community Metro Blood Drive',
      description: 'Voluntary whole blood awareness & collection camp supported medically by Bengaluru Regional Voluntary Blood Center.',
      proposedDate: dateFuture(5),
      startTime: '09:00',
      endTime: '16:30',
      venueName: 'Indiranagar Metro Concourse Hall',
      venueAddress: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      pinCode: '560038',
      latitude: 12.9784,
      longitude: 77.6408,
      expectedCapacity: 120,
      contactPerson: 'Meera Deshpande',
      contactInfo: '+91 80 4219 7700',
      partnerHospitalId: 'org-seed-blr-bb',
      participatingBloodBank: 'Bengaluru Regional Voluntary Blood Center',
      bloodBankLicenseDetails: 'CDSCO-KA/28C/2024-091 (Valid till 2027)',
      partnerConfirmedAt: isoAgo(4),
      partnerConfirmedBy: 'Dr. Kavitha Rao',
      medicalTeamInfo: '1 Medical Officer, 4 Registered Staff Nurses, 2 Phlebotomists, 1 Donor Counselor',
      safetyArrangements: 'Sterile single-use bags, cold-chain blood transport boxes, emergency recovery beds, ambulance standby',
      venuePermissionRef: 'BMRCL-NOC-2026-441',
      campApprovalsRef: 'SBTC-KA-CAMP-8821',
      status: 'Scheduled',
      isDemoVerified: true,
      rsvpCount: 38,
      checkedInCount: 0,
      reviewNote: 'Verified licensed blood bank staffing, partner confirmation, cold chain, and BMRCL venue NOC.',
      createdAt: isoAgo(9),
      updatedAt: isoAgo(4),
      submittedAt: isoAgo(8),
      approvedAt: isoAgo(4),
    },
    {
      id: 'camp-seed-jayanagar-ngo',
      orgId: 'org-seed-sahyadri-ngo',
      orgName: 'Sahyadri Seva Charitable Trust',
      ownerId: ngoOwnerId,
      campName: 'Jayanagar Youth Voluntary Blood Camp',
      description: 'Neighborhood blood donation camp organized with licensed collection support from Bengaluru Regional Voluntary Blood Center.',
      proposedDate: dateFuture(9),
      startTime: '08:30',
      endTime: '14:30',
      venueName: 'Jayanagar Civic Auditorium',
      venueAddress: '4th Block, 11th Main Road, Jayanagar',
      city: 'Bengaluru',
      pinCode: '560011',
      latitude: 12.9279,
      longitude: 77.5831,
      expectedCapacity: 85,
      contactPerson: 'Raghavendra Kulkarni',
      contactInfo: '+91 80 2663 4410',
      partnerHospitalId: 'org-seed-blr-bb',
      participatingBloodBank: 'Bengaluru Regional Voluntary Blood Center',
      bloodBankLicenseDetails: 'CDSCO-KA/28C/2024-091',
      partnerConfirmedAt: isoAgo(2),
      partnerConfirmedBy: 'Dr. Kavitha Rao',
      medicalTeamInfo: 'Mobile blood collection van + 1 Physician + 3 Phlebotomists from BRVBC',
      safetyArrangements: 'Pre-donation hemoglobin screening, sterile disposal bins, oral rehydration counter, medical kit',
      venuePermissionRef: 'BBMP-AUD-NOC-209',
      campApprovalsRef: 'SBTC-KA-CAMP-8894',
      status: 'Approved',
      isDemoVerified: true,
      rsvpCount: 24,
      checkedInCount: 0,
      reviewNote: 'Confirmed licensed partner blood bank supervision and BBMP hall NOC.',
      createdAt: isoAgo(6),
      updatedAt: isoAgo(2),
      submittedAt: isoAgo(5),
      approvedAt: isoAgo(2),
    },
    {
      id: 'camp-seed-pending-whitefield',
      orgId: 'org-seed-redpulse-ngo',
      orgName: 'Red Pulse Youth Foundation',
      ownerId: orgDemoOwnerId,
      campName: 'MG Road Tech & Campus Donor Drive',
      description: 'Campus and workplace voluntary donation camp awaiting medical partner confirmation.',
      proposedDate: dateFuture(14),
      startTime: '10:00',
      endTime: '17:00',
      venueName: 'St. Joseph Civic Hall, Ashok Nagar',
      venueAddress: 'Residency Road, Ashok Nagar',
      city: 'Bengaluru',
      pinCode: '560025',
      latitude: 12.9716,
      longitude: 77.6012,
      expectedCapacity: 150,
      contactPerson: 'Meera Deshpande',
      contactInfo: '+91 80 4219 7700',
      partnerHospitalId: 'org-seed-victoria-hosp',
      participatingBloodBank: 'Victoria Hospital & Trauma Center',
      bloodBankLicenseDetails: 'CDSCO-KA/28C/GOV-001',
      medicalTeamInfo: '2 Physicians, 5 Nurses, 3 Phlebotomists (Victoria Blood Bank Team)',
      safetyArrangements: 'On-site clinic bay, 8 donor couches, refrigerated carrier unit',
      venuePermissionRef: 'SJCH-FACILITY-NOC-19',
      campApprovalsRef: 'SBTC-PENDING-REF-33',
      status: 'Awaiting Medical Partner',
      isDemoVerified: false,
      rsvpCount: 0,
      checkedInCount: 0,
      reviewNote: 'Awaiting Victoria Hospital Blood Bank medical supervisor roster confirmation.',
      createdAt: isoAgo(3),
      updatedAt: isoAgo(1),
      submittedAt: isoAgo(3),
    },
    {
      id: 'camp-seed-dup-flag',
      orgId: 'org-seed-sahyadri-ngo',
      orgName: 'Sahyadri Seva Charitable Trust',
      ownerId: ngoOwnerId,
      campName: 'Indiranagar Evening Express Camp',
      description: 'Unscheduled duplicate-venue submission testing overlapping location conflict checks.',
      proposedDate: dateFuture(5),
      startTime: '11:00',
      endTime: '18:00',
      venueName: 'Indiranagar Metro Concourse Hall',
      venueAddress: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      pinCode: '560038',
      latitude: 12.9785,
      longitude: 77.6409,
      expectedCapacity: 90,
      contactPerson: 'Suresh Hegde',
      contactInfo: '+91 80 2663 4410',
      partnerHospitalId: 'org-seed-blr-bb',
      participatingBloodBank: 'Bengaluru Regional Voluntary Blood Center',
      bloodBankLicenseDetails: 'CDSCO-KA/28C/2024-091',
      medicalTeamInfo: 'Partner blood bank team requested',
      safetyArrangements: 'Standard recovery chairs and hydration kits',
      venuePermissionRef: 'PENDING-NOC',
      campApprovalsRef: 'PENDING-SBTC',
      status: 'Under Review',
      isDemoVerified: false,
      rsvpCount: 0,
      checkedInCount: 0,
      suspiciousFlag: {
        flagged: true,
        reason: 'Overlapping date, PIN 560038, and venue coordinates (< 50m) with scheduled camp "Indiranagar Community Metro Blood Drive".',
      },
      createdAt: isoAgo(1),
      updatedAt: isoAgo(1),
      submittedAt: isoAgo(1),
    },
  ];

  const volunteers: OrgVolunteer[] = [
    {
      id: 'vol-seed-1',
      orgId: 'org-seed-redpulse-ngo',
      fullName: 'Ananya Rao',
      role: 'Campus Coordinator',
      email: 'ananya.rao@redpulse.demo',
      contactMasked: '+91 98XXX XX410',
      status: 'Active',
      assignedCampId: 'camp-seed-indiranagar',
      joinedAt: isoAgo(24),
    },
    {
      id: 'vol-seed-2',
      orgId: 'org-seed-redpulse-ngo',
      fullName: 'Karthik Gowda',
      role: 'Donor Desk',
      email: 'karthik.g@redpulse.demo',
      contactMasked: '+91 97XXX XX218',
      status: 'Active',
      assignedCampId: 'camp-seed-indiranagar',
      joinedAt: isoAgo(19),
    },
    {
      id: 'vol-seed-3',
      orgId: 'org-seed-redpulse-ngo',
      fullName: 'Divya Menon',
      role: 'Awareness Ambassador',
      email: 'divya.m@redpulse.demo',
      contactMasked: '+91 99XXX XX882',
      status: 'On Standby',
      joinedAt: isoAgo(11),
    },
  ];

  const campaigns: AwarenessCampaign[] = [
    {
      id: 'cmpg-seed-1',
      orgId: 'org-seed-redpulse-ngo',
      title: '100 First-Time Campus Donors Drive',
      channel: 'Campus Drive',
      targetAudience: 'Engineering & Medical College Students (18–25 yrs)',
      startDate: isoAgo(7).split('T')[0],
      endDate: dateFuture(14),
      goalPledges: 100,
      currentPledges: 64,
      status: 'Active',
      createdAt: isoAgo(7),
    },
    {
      id: 'cmpg-seed-2',
      orgId: 'org-seed-redpulse-ngo',
      title: 'Platelet Donor Myth-Busting Week',
      channel: 'Social Media',
      targetAudience: 'Bengaluru Tech Park Volunteers',
      startDate: dateFuture(4),
      endDate: dateFuture(18),
      goalPledges: 75,
      currentPledges: 12,
      status: 'Planned',
      createdAt: isoAgo(2),
    },
  ];

  const activities: CommunityActivity[] = [
    {
      id: 'act-seed-1',
      orgId: 'org-seed-redpulse-ngo',
      title: 'Volunteer Pre-Camp Orientation & Cold-Chain Etiquette Briefing',
      category: 'Volunteer Briefing',
      date: isoAgo(3).split('T')[0],
      location: 'Ashok Nagar Community Hall, Bengaluru',
      volunteersCount: 18,
      notes: 'Trained registration desk volunteers on privacy safeguards and donor hydration protocol.',
      createdAt: isoAgo(3),
    },
  ];

  const partnerships: HospitalPartnershipRequest[] = [
    {
      id: 'part-seed-1',
      orgId: 'org-seed-redpulse-ngo',
      orgName: 'Red Pulse Youth Foundation',
      hospitalId: 'org-seed-blr-bb',
      hospitalName: 'Bengaluru Regional Voluntary Blood Center',
      purpose: 'Blood Camp Medical Support',
      proposedDate: dateFuture(5),
      status: 'Confirmed Partner',
      notes: 'Standing MoU active for Indiranagar Metro voluntary blood drive medical collection team.',
      createdAt: isoAgo(12),
      updatedAt: isoAgo(4),
    },
    {
      id: 'part-seed-2',
      orgId: 'org-seed-redpulse-ngo',
      orgName: 'Red Pulse Youth Foundation',
      hospitalId: 'org-seed-victoria-hosp',
      hospitalName: 'Victoria Hospital & Trauma Center',
      purpose: 'Blood Camp Medical Support',
      proposedDate: dateFuture(14),
      status: 'Pending Hospital Confirmation',
      notes: 'Requested mobile phlebotomy team & refrigerated carrier unit for MG Road Tech & Campus Donor Drive.',
      createdAt: isoAgo(3),
      updatedAt: isoAgo(1),
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud-seed-1',
      entityType: 'organization',
      entityId: 'org-seed-redpulse-ngo',
      entityName: 'Red Pulse Youth Foundation',
      action: 'Community organization approved for awareness & partner-backed camps',
      actorId: 'admin-system',
      actorRole: 'TRUST_REVIEWER',
      previousStatus: 'Under Review',
      newStatus: 'Approved',
      reason: 'NGO registration, representative authorization, and hospital blood bank MoU verified.',
      timestamp: isoAgo(12),
    },
    {
      id: 'aud-seed-2',
      entityType: 'organization',
      entityId: 'org-seed-deccan-rej',
      entityName: 'Deccan Rapid Relief Group',
      action: 'Organization status updated to Rejected',
      actorId: 'admin-system',
      actorRole: 'TRUST_REVIEWER',
      previousStatus: 'Under Review',
      newStatus: 'Rejected',
      reason: 'Missing verifiable physical office proof and governing committee authorization.',
      timestamp: isoAgo(9),
    },
    {
      id: 'aud-seed-3',
      entityType: 'camp',
      entityId: 'camp-seed-indiranagar',
      entityName: 'Indiranagar Community Metro Blood Drive',
      action: 'Camp authorized and scheduled for donor registration',
      actorId: 'admin-system',
      actorRole: 'TRUST_REVIEWER',
      previousStatus: 'Awaiting Authorization',
      newStatus: 'Scheduled',
      reason: 'Licensed blood bank team, partner hospital confirmation, and venue NOC verified.',
      timestamp: isoAgo(4),
    },
  ];

  const notifications: OrgNotification[] = [
    {
      id: 'notif-seed-1',
      orgId: 'org-seed-redpulse-ngo',
      title: 'Community Organization Approved',
      message: 'Red Pulse Youth Foundation is verified. Coordinate volunteers, run awareness drives, and propose blood camps with an approved Hospital / Blood Bank partner.',
      severity: 'success',
      read: false,
      createdAt: isoAgo(12),
    },
    {
      id: 'notif-seed-2',
      orgId: 'org-seed-mysuru-soc',
      title: 'Additional Documents Required',
      message: 'Please attach current official address verification and committee authority proof.',
      severity: 'warning',
      read: false,
      createdAt: isoAgo(3),
    },
    {
      id: 'notif-seed-3',
      orgId: 'org-seed-deccan-rej',
      title: 'Application Rejected',
      message: 'Application lacked verifiable physical office proof and independent committee authorization.',
      severity: 'error',
      read: false,
      createdAt: isoAgo(9),
    },
  ];

  const initial: PersistedStore = {
    version: 3,
    organizations: orgs,
    camps,
    volunteers,
    campaigns,
    activities,
    partnerships,
    documentFiles,
    auditLogs,
    notifications,
    revokedSessionIds: [],
  };

  fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), 'utf8');
  return initial;
}

let cachedStore: PersistedStore | null = null;

function migratePersistedStore(store: PersistedStore): boolean {
  let changed = false;
  if (!store.version || store.version < 3) {
    store.version = 3;
    changed = true;
  }
  if (!Array.isArray(store.volunteers)) {
    store.volunteers = [];
    changed = true;
  }
  if (!Array.isArray(store.campaigns)) {
    store.campaigns = [];
    changed = true;
  }
  if (!Array.isArray(store.activities)) {
    store.activities = [];
    changed = true;
  }
  if (!Array.isArray(store.partnerships)) {
    store.partnerships = [];
    changed = true;
  }

  for (const org of store.organizations) {
    if (!org.country) {
      org.country = DEFAULT_COUNTRY_NAME;
      changed = true;
    }
    if (!org.district && org.city) {
      const resolved = resolveCityCenter(org.city);
      org.district = resolved.district;
      changed = true;
    }
    if (!org.locationId && org.state && org.city) {
      org.locationId = buildLocationId(
        org.country,
        org.state,
        org.district || org.city,
        org.city,
        org.area || '',
        org.pinCode || ''
      );
      changed = true;
    }
  }

  const orgById = new Map(store.organizations.map((o) => [o.id, o]));
  for (const camp of store.camps) {
    const parentOrg = orgById.get(camp.orgId);
    if (!camp.country) {
      camp.country = parentOrg?.country || DEFAULT_COUNTRY_NAME;
      changed = true;
    }
    if (!camp.state) {
      const resolved = resolveCityCenter(camp.city);
      camp.state = parentOrg?.state || resolved.state;
      changed = true;
    }
    if (!camp.district) {
      const resolved = resolveCityCenter(camp.city);
      camp.district = resolved.district;
      changed = true;
    }
    if (!camp.locationId) {
      camp.locationId = buildLocationId(
        camp.country,
        camp.state,
        camp.district,
        camp.city,
        camp.area || '',
        camp.pinCode || ''
      );
      changed = true;
    }
    // Map legacy 8-state camp names into 12-status workflow non-destructively
    if ((camp.status as string) === 'Submitted for Approval') {
      camp.status = 'Submitted';
      changed = true;
    } else if ((camp.status as string) === 'Additional Information Required') {
      camp.status = 'Needs Correction';
      changed = true;
    }
  }

  return changed;
}

export function getStore(): PersistedStore {
  if (cachedStore) return cachedStore;
  ensurePrivateDirs();
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedStore;
      if (Array.isArray(parsed.organizations) && Array.isArray(parsed.camps)) {
        const migrated = migratePersistedStore(parsed);
        cachedStore = parsed;
        if (migrated) {
          saveStore();
        }
        return cachedStore;
      }
    } catch {
      // fall through to reseed
    }
  }
  cachedStore = createInitialSeedStore();
  return cachedStore;
}

export function saveStore(): void {
  if (!cachedStore) return;
  ensurePrivateDirs();
  const tmpFile = `${STORE_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(cachedStore, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
}

// ==========================================
// Admin Credential & Session Token Security
// ==========================================

export function getAdminConfigStatus(): {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  defaultDemoPasscode?: string;
} {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { configured: true, mode: 'env', defaultDemoPasscode: envPass };
  }
  const store = getStore();
  if (store.adminCredentialHash) {
    return { configured: true, mode: 'claimed', defaultDemoPasscode: '1234' };
  }
  return { configured: true, mode: 'claimed', defaultDemoPasscode: '1234' };
}

export function claimAdminPasscode(passcode: string): { ok: boolean; error?: string } {
  const status = getAdminConfigStatus();
  if (status.mode === 'env') {
    return { ok: false, error: 'Admin verification portal passcode is controlled by server environment.' };
  }
  const trimmed = passcode.trim();
  if (trimmed.length < 4 || trimmed.length > 128) {
    return { ok: false, error: 'Admin passcode must be between 4 and 128 characters.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(trimmed, salt, 64).toString('hex');
  const store = getStore();
  store.adminCredentialHash = `${salt}:${hash}`;
  appendAudit({
    entityType: 'auth',
    entityId: 'admin-portal',
    entityName: 'Admin Verification Portal',
    action: 'Admin passcode updated',
    actorId: 'admin-bootstrap',
    actorRole: 'admin',
  });
  saveStore();
  return { ok: true };
}

export function verifyAdminPasscode(passcode: string): boolean {
  const trimmed = passcode.trim();
  if (!trimmed) return false;
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    const a = crypto.createHash('sha256').update(trimmed).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    if (crypto.timingSafeEqual(a, b)) return true;
  }
  const store = getStore();
  if (!store.adminCredentialHash) return false;
  const parts = store.adminCredentialHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, storedHex] = parts;
  const derived = crypto.scryptSync(trimmed, salt, 64);
  const storedBuf = Buffer.from(storedHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function createSessionToken(params: {
  userId: string;
  identifier: string;
  displayName: string;
  role: AppRole;
}): { token: string; claims: AuthSessionClaims } {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttlSec = params.role === 'TRUST_REVIEWER' ? 4 * 60 * 60 : 12 * 60 * 60;
  const claims: AuthSessionClaims = {
    sid: crypto.randomUUID(),
    userId: params.userId,
    identifier: params.identifier,
    displayName: params.displayName,
    role: params.role,
    iat: nowSec,
    exp: nowSec + ttlSec,
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  return { token: `${payloadB64}.${sig}`, claims };
}

export function verifySessionToken(token: string): AuthSessionClaims | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as AuthSessionClaims;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!claims.sid || !claims.userId || !claims.exp || claims.exp < nowSec) return null;
    const store = getStore();
    if (store.revokedSessionIds.includes(claims.sid)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function revokeSessionToken(sid: string): void {
  const store = getStore();
  if (!store.revokedSessionIds.includes(sid)) {
    store.revokedSessionIds.push(sid);
    if (store.revokedSessionIds.length > 500) {
      store.revokedSessionIds = store.revokedSessionIds.slice(-300);
    }
    saveStore();
  }
}

// ==========================================
// Signed Short-Lived Document URLs & Upload Scanning
// ==========================================

export function createSignedDocumentUrl(docId: string, actorId: string): { url: string; expiresAt: string } {
  const expSec = Math.floor(Date.now() / 1000) + 60; // 60s short-lived link
  const payload = `${docId}.${actorId}.${expSec}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return {
    url: `/api/documents/download?docId=${encodeURIComponent(docId)}&actor=${encodeURIComponent(
      actorId
    )}&exp=${expSec}&sig=${encodeURIComponent(sig)}`,
    expiresAt: new Date(expSec * 1000).toISOString(),
  };
}

export function verifySignedDocumentParams(docId: string, actorId: string, expStr: string, sigStr: string): boolean {
  const expSec = Number(expStr);
  if (!docId || !actorId || !Number.isFinite(expSec)) return false;
  if (expSec < Math.floor(Date.now() / 1000)) return false;
  const payload = `${docId}.${actorId}.${expSec}`;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(sigStr, 'base64url');
  } catch {
    return false;
  }
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function validateAndScanUploadedBuffer(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
}): { ok: true; ext: string } | { ok: false; error: string } {
  const { buffer, originalName, mimeType } = params;
  if (!ALLOWED_MIMES.has(mimeType)) {
    return { ok: false, error: 'Unsupported MIME type. Allowed: PDF, PNG, JPEG.' };
  }
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    return { ok: false, error: 'Unsupported file extension. Allowed: .pdf, .png, .jpg, .jpeg.' };
  }
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'File size must be between 1 byte and 5 MB.' };
  }

  // Magic-byte signature verification
  if (mimeType === 'application/pdf') {
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return { ok: false, error: 'File contents do not match a valid PDF header.' };
    }
  } else if (mimeType === 'image/png') {
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (!buffer.subarray(0, 8).equals(pngMagic)) {
      return { ok: false, error: 'File contents do not match a valid PNG signature.' };
    }
  } else if (mimeType === 'image/jpeg') {
    if (!(buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)) {
      return { ok: false, error: 'File contents do not match a valid JPEG signature.' };
    }
  }

  // Simulated malware & active-script signature scan
  const sampleText = buffer.subarray(0, Math.min(buffer.length, 262144)).toString('latin1');
  const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
  if (
    sampleText.includes(eicar) ||
    /<script[\s>]/i.test(sampleText) ||
    /<\?php/i.test(sampleText) ||
    buffer.subarray(0, 2).toString('ascii') === 'MZ' ||
    buffer.subarray(0, 4).toString('hex') === '7f454c46'
  ) {
    return { ok: false, error: 'Security scan rejected file due to suspicious executable or active script markers.' };
  }
  if (mimeType === 'application/pdf' && (/\/JavaScript\b/i.test(sampleText) || /\/Launch\b/i.test(sampleText))) {
    return { ok: false, error: 'Security scan rejected PDF containing embedded active JavaScript or Launch actions.' };
  }

  return { ok: true, ext };
}

export function storePrivateDocument(params: {
  orgId: string;
  category: DocumentCategory;
  label: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  isSamplePrototypeDoc: boolean;
  expiresAt?: string;
}): OrgDocumentMeta {
  const store = getStore();
  const docId = `doc-${crypto.randomUUID()}`;
  const ext = params.mimeType === 'application/pdf' ? '.pdf' : params.mimeType === 'image/png' ? '.png' : '.jpg';
  const storedFileName = `${docId}${ext}`;
  writePrivateDocFile(storedFileName, params.buffer);

  const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const now = new Date();
  const retentionDate = new Date(now.getTime() + 365 * 86400000).toISOString();

  const meta: StoredDocumentBlobMeta = {
    id: docId,
    orgId: params.orgId,
    category: params.category,
    label: sanitizeText(params.label, 120),
    originalName: sanitizeText(path.basename(params.originalName), 120) || `document${ext}`,
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    uploadedAt: now.toISOString(),
    expiresAt: params.expiresAt ? sanitizeText(params.expiresAt, 40) : undefined,
    retentionExpiresAt: retentionDate,
    scanStatus: 'clean',
    isSamplePrototypeDoc: params.isSamplePrototypeDoc,
    storedFileName,
    sha256,
  };

  store.documentFiles[docId] = meta;
  const { storedFileName: _s, sha256: _h, ...publicMeta } = meta;
  return publicMeta;
}

export function removePrivateDocument(docId: string): boolean {
  const store = getStore();
  const entry = store.documentFiles[docId];
  if (!entry) return false;
  try {
    const filePath = resolvePrivateDocPath(entry.storedFileName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore unlink issues
  }
  delete store.documentFiles[docId];
  return true;
}

// ==========================================
// Audit, Notifications & Public DTO Projection
// ==========================================

export function appendAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
  const store = getStore();
  const full: AuditLogEntry = {
    ...entry,
    id: `aud-${crypto.randomUUID().slice(0, 12)}`,
    timestamp: new Date().toISOString(),
  };
  store.auditLogs.unshift(full);
  if (store.auditLogs.length > 500) {
    store.auditLogs = store.auditLogs.slice(0, 500);
  }
  return full;
}

export function pushOrgNotification(params: {
  orgId: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
}): OrgNotification {
  const store = getStore();
  const item: OrgNotification = {
    id: `notif-${crypto.randomUUID().slice(0, 10)}`,
    orgId: params.orgId,
    title: sanitizeText(params.title, 100),
    message: sanitizeText(params.message, 320),
    severity: params.severity,
    read: false,
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(item);
  return item;
}

export function toPublicCampSummary(camp: BloodCampRecord): PublicCampSummary {
  return {
    id: camp.id,
    orgId: camp.orgId,
    orgName: camp.orgName,
    campName: camp.campName,
    description: camp.description,
    proposedDate: camp.proposedDate,
    startTime: camp.startTime,
    endTime: camp.endTime,
    venueName: camp.venueName,
    venueAddress: camp.venueAddress,
    country: camp.country || DEFAULT_COUNTRY_NAME,
    state: camp.state,
    district: camp.district,
    city: camp.city,
    area: camp.area,
    pinCode: camp.pinCode,
    locationId: camp.locationId,
    latitude: camp.latitude,
    longitude: camp.longitude,
    expectedCapacity: camp.expectedCapacity,
    participatingBloodBank: camp.participatingBloodBank,
    partnerHospitalId: camp.partnerHospitalId,
    status: camp.status,
    isDemoVerified: camp.isDemoVerified,
    rsvpCount: camp.rsvpCount || 0,
  };
}

/**
 * Strictly privacy-filtered Public Organization Profile:
 * NEVER returns representative personal phone/email, registration document scans,
 * internal admin review notes, or rejected/unverified camps.
 * Community Organizations NEVER carry direct blood collection licenses.
 */
export function toPublicOrganizationProfile(org: OrganizationRecord, allCamps: BloodCampRecord[]): PublicOrganizationProfile {
  const isApproved = org.status === 'Approved';
  const publicVisibleStatuses = new Set<CampStatus>(['Approved', 'Scheduled', 'Ongoing']);
  const approvedCamps = isApproved
    ? allCamps
        .filter((c) => c.orgId === org.id && publicVisibleStatuses.has(c.status))
        .map(toPublicCampSummary)
    : [];

  return {
    id: org.id,
    officialName: org.officialName,
    organizationType: org.organizationType,
    country: org.country || DEFAULT_COUNTRY_NAME,
    state: org.state,
    district: org.district,
    city: org.city,
    area: org.area,
    pinCode: org.pinCode,
    locationId: org.locationId,
    status: org.status,
    isDemoVerified: isApproved && org.isDemoVerified,
    verifiedLabel: isApproved && org.isDemoVerified ? 'Verified Community Organization' : 'Unverified / Pending',
    participatingLicensedBloodBank: org.participatingBloodBankName || null,
    complianceSummary: {
      legallyRegistered: org.documents.some(
        (d) => d.category === 'incorporation_certificate' || d.category === 'org_registration_proof'
      ),
      eligibleCampOrganizer: isApproved,
      directBloodCollectionLicensed: false,
    },
    approvedCamps,
  };
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function detectCampConflicts(candidate: BloodCampRecord, allCamps: BloodCampRecord[]): string | null {
  const activeStatuses = new Set<CampStatus>([
    'Submitted',
    'Under Review',
    'Needs Correction',
    'Awaiting Medical Partner',
    'Awaiting Authorization',
    'Approved',
    'Scheduled',
    'Ongoing',
  ]);
  for (const other of allCamps) {
    if (other.id === candidate.id) continue;
    if (!activeStatuses.has(other.status)) continue;
    if (other.proposedDate !== candidate.proposedDate) continue;

    const sameVenue =
      other.venueName.trim().toLowerCase() === candidate.venueName.trim().toLowerCase() &&
      other.pinCode.trim() === candidate.pinCode.trim();
    const distMeters = haversineMeters(
      other.latitude,
      other.longitude,
      candidate.latitude,
      candidate.longitude
    );

    if (sameVenue || distMeters < 500) {
      return `Overlapping date (${candidate.proposedDate}), PIN ${candidate.pinCode}, or location within ${Math.round(
        distMeters
      )}m of "${other.campName}".`;
    }
  }
  return null;
}

export function isValidOrgType(value: unknown): value is OrganizationType {
  return (
    value === 'NGO' ||
    value === 'Student Club' ||
    value === 'College Society' ||
    value === 'Youth Association' ||
    value === 'Community Group' ||
    value === 'Registered Volunteer Group' ||
    value === 'Charitable Organization' ||
    value === 'Blood Donation Awareness Group' ||
    value === 'Registered Trust' ||
    value === 'Registered Society' ||
    value === 'Other'
  );
}

export const ORG_ADMIN_DECISION_STATUSES: OrganizationStatus[] = [
  'Under Review',
  'Additional Documents Required',
  'Approved',
  'Rejected',
  'Suspended',
  'Expired',
];

export const CAMP_ADMIN_DECISION_STATUSES: CampStatus[] = [
  'Submitted',
  'Under Review',
  'Needs Correction',
  'Awaiting Medical Partner',
  'Awaiting Authorization',
  'Approved',
  'Scheduled',
  'Ongoing',
  'Completed',
  'Cancelled',
  'Rejected',
];

export function isUserOrgAuthorizedRep(
  org: OrganizationRecord,
  userId: string,
  identifier?: string
): boolean {
  if (org.ownerId === userId) return true;
  const email = (identifier || '').trim().toLowerCase();
  if (!email) return false;
  if (org.officialEmail.toLowerCase() === email) return true;
  if (org.representative.officialEmail.toLowerCase() === email) return true;
  if (
    Array.isArray(org.additionalRepresentatives) &&
    org.additionalRepresentatives.some((r) => r.officialEmail.toLowerCase() === email)
  ) {
    return true;
  }
  return false;
}
