import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  BloodBankPartnerSummary,
  HospitalDocCategory,
  HospitalDocumentMeta,
  HospitalFacilityType,
  HospitalNotification,
  HospitalRecord,
  HospitalRepresentative,
  HospitalStaffMember,
  HospitalStaffRole,
  HospitalStatus,
} from '../src/types/hospital.ts';
import { buildLocationId, DEFAULT_COUNTRY_NAME, resolveCityCenter } from './locationData.ts';
import {
  deriveUserId,
  generateValidSamplePdfBuffer,
  resolvePrivateDocPath,
  sanitizeText,
} from './orgStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, '.private_data');
const PRIVATE_DOCS_DIR = path.resolve(ROOT_DIR, '.private_docs');
const HOSPITAL_STORE_FILE = path.resolve(PRIVATE_DATA_DIR, 'hospitals.json');

interface StoredHospitalDocBlobMeta extends HospitalDocumentMeta {
  storedFileName: string;
  sha256: string;
}

interface HospitalCredentialRecord {
  hospitalId: string;
  email: string;
  passwordHash: string; // scrypt "salt:hash"
  updatedAt: string;
}

export interface PersistedHospitalStore {
  version: number;
  hospitals: HospitalRecord[];
  documentFiles: Record<string, StoredHospitalDocBlobMeta>;
  notifications: HospitalNotification[];
  credentials: HospitalCredentialRecord[];
}

function ensureDirs(): void {
  fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
  fs.mkdirSync(PRIVATE_DOCS_DIR, { recursive: true });
}

function writePrivateHospitalDocFile(storedFileName: string, buffer: Buffer): string {
  ensureDirs();
  const safeBase = path.basename(storedFileName);
  const resolved = path.resolve(PRIVATE_DOCS_DIR, safeBase);
  if (!resolved.startsWith(PRIVATE_DOCS_DIR + path.sep)) {
    throw new Error('Invalid private storage path.');
  }
  fs.writeFileSync(resolved, buffer);
  return resolved;
}

export function isValidHospitalFacilityType(val: unknown): val is HospitalFacilityType {
  return (
    val === 'Government Hospital' ||
    val === 'Private Hospital' ||
    val === 'Trust / Charitable Hospital' ||
    val === 'Medical College Hospital' ||
    val === 'Licensed Blood Bank'
  );
}

export const HOSPITAL_ADMIN_DECISION_STATUSES: HospitalStatus[] = [
  'Under Review',
  'Needs Correction',
  'Approved',
  'Rejected',
  'Suspended',
  'Expired',
];

function createInitialHospitalStore(): PersistedHospitalStore {
  ensureDirs();
  const now = Date.now();
  const isoAgo = (days: number) => new Date(now - days * 86400000).toISOString();
  const isoFuture = (days: number) => new Date(now + days * 86400000).toISOString();

  const documentFiles: Record<string, StoredHospitalDocBlobMeta> = {};

  const makeSeedDoc = (
    docId: string,
    hospitalId: string,
    category: HospitalDocCategory,
    label: string,
    originalName: string,
    title: string,
    daysUntilExpiry: number
  ): HospitalDocumentMeta => {
    const storedFileName = `${docId}.pdf`;
    const buf = generateValidSamplePdfBuffer(title, `Category: ${label}`);
    writePrivateHospitalDocFile(storedFileName, buf);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const meta: StoredHospitalDocBlobMeta = {
      id: docId,
      hospitalId,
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
    const { storedFileName: _s, sha256: _h, ...pub } = meta;
    return pub;
  };

  const hospOwnerId = deriveUserId('hospital@givebeat.org');
  const blrOwnerId = deriveUserId('coordinator@bengalurubloodbank.demo');
  const instOwnerId = deriveUserId('dean@stmarthasmedical.demo');

  const hospitals: HospitalRecord[] = [
    {
      id: 'org-seed-victoria-hosp',
      ownerUserId: hospOwnerId,
      officialName: 'Victoria Hospital & Trauma Center',
      facilityType: 'Government Hospital',
      registrationNumber: 'KA-CLIN-BLR-1900-001',
      clinicalEstablishmentNo: 'KPME-BLR-0001-GOV',
      bloodBankLicenseNumber: 'CDSCO-KA/28C/GOV-001',
      hasInHouseBloodBank: true,
      yearOfEstablishment: 1900,
      website: 'https://victoriahospital.demo',
      officialEmail: 'hospital@givebeat.org',
      officialPhone: '+91 80 2670 1150',
      emergencyDeskPhone: '+91 80 2670 1199',
      registeredAddress: 'Fort Road, K.R. Market, Kalasipalya',
      country: DEFAULT_COUNTRY_NAME,
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Kalasipalya',
      pinCode: '560002',
      locationId: buildLocationId(DEFAULT_COUNTRY_NAME, 'Karnataka', 'Bengaluru Urban', 'Bengaluru', 'Kalasipalya', '560002'),
      representative: {
        fullName: 'Dr. Ramesh Nair',
        designation: 'Chief Medical Superintendent & Blood Bank Nodal Officer',
        officialEmail: 'hospital@givebeat.org',
        contactNumber: '+91 80 2670 1150',
        authorizationLetterRef: 'VHTC-NODAL-2026-01',
        authorityProofSummary: 'State Health Department Clinical Establishment Authorization.',
      },
      staffMembers: [
        {
          id: 'hstaff-seed-1',
          hospitalId: 'org-seed-victoria-hosp',
          fullName: 'Dr. Ramesh Nair',
          email: 'hospital@givebeat.org',
          designation: 'Chief Medical Superintendent',
          staffRole: 'Medical Director',
          phone: '+91 80 2670 1150',
          status: 'Active',
          addedAt: isoAgo(30),
        },
        {
          id: 'hstaff-seed-2',
          hospitalId: 'org-seed-victoria-hosp',
          fullName: 'Dr. Sunita Verma',
          email: 'transfusion@victoriahospital.demo',
          designation: 'Duty Transfusion Officer',
          staffRole: 'Blood Bank Officer',
          phone: '+91 98450 22110',
          status: 'Active',
          addedAt: isoAgo(22),
        },
        {
          id: 'hstaff-seed-3',
          hospitalId: 'org-seed-victoria-hosp',
          fullName: 'Kiran Deshmukh',
          email: 'coordinator@victoriahospital.demo',
          designation: 'Emergency Blood Desk Coordinator',
          staffRole: 'Request Coordinator',
          phone: '+91 98450 22114',
          status: 'Active',
          addedAt: isoAgo(15),
        },
      ],
      linkedBloodBankIds: ['org-seed-blr-bb'],
      status: 'Approved',
      accountActivated: true,
      activatedAt: isoAgo(10),
      isDemoVerified: true,
      reviewNote: 'Verified Government Teaching Hospital with in-house licensed blood center.',
      documents: [
        makeSeedDoc(
          'hdoc-seed-vic-1',
          'org-seed-victoria-hosp',
          'hospital_registration',
          'Clinical Establishment Registration',
          'victoria_kpme_cert.pdf',
          'Victoria Hospital KPME Registration',
          720
        ),
        makeSeedDoc(
          'hdoc-seed-vic-2',
          'org-seed-victoria-hosp',
          'blood_bank_license',
          'CDSCO Form 28-C Blood Bank License',
          'victoria_form28c_license.pdf',
          'Victoria Hospital Blood Bank License',
          540
        ),
      ],
      createdAt: isoAgo(30),
      updatedAt: isoAgo(5),
      submittedAt: isoAgo(29),
      approvedAt: isoAgo(25),
    },
    {
      id: 'org-seed-blr-bb',
      ownerUserId: blrOwnerId,
      officialName: 'Bengaluru Regional Voluntary Blood Center',
      facilityType: 'Licensed Blood Bank',
      registrationNumber: 'CDSCO-KA/28C/2024-091',
      clinicalEstablishmentNo: 'KPME-BLR-BB-0091',
      bloodBankLicenseNumber: 'CDSCO-KA/28C/2024-091',
      hasInHouseBloodBank: true,
      yearOfEstablishment: 2011,
      website: 'https://bengalurubloodbank.demo',
      officialEmail: 'coordinator@bengalurubloodbank.demo',
      officialPhone: '+91 80 4112 8890',
      emergencyDeskPhone: '+91 80 4112 8899',
      registeredAddress: '14th Cross, Indiranagar 2nd Stage',
      country: DEFAULT_COUNTRY_NAME,
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Indiranagar',
      pinCode: '560038',
      locationId: buildLocationId(DEFAULT_COUNTRY_NAME, 'Karnataka', 'Bengaluru Urban', 'Bengaluru', 'Indiranagar', '560038'),
      representative: {
        fullName: 'Dr. Kavitha Rao',
        designation: 'Medical Director & Chief Blood Transfusion Officer',
        officialEmail: 'coordinator@bengalurubloodbank.demo',
        contactNumber: '+91 80 4112 8890',
        authorizationLetterRef: 'BRVBC-AUTH-2026-01',
        authorityProofSummary: 'Board resolution empowering Dr. Kavitha Rao as nodal officer.',
      },
      staffMembers: [
        {
          id: 'hstaff-seed-bb-1',
          hospitalId: 'org-seed-blr-bb',
          fullName: 'Dr. Kavitha Rao',
          email: 'coordinator@bengalurubloodbank.demo',
          designation: 'Medical Director',
          staffRole: 'Medical Director',
          phone: '+91 80 4112 8890',
          status: 'Active',
          addedAt: isoAgo(14),
        },
      ],
      linkedBloodBankIds: [],
      status: 'Approved',
      accountActivated: true,
      activatedAt: isoAgo(10),
      isDemoVerified: true,
      reviewNote: 'CDSCO Form 28-C license and Medical Director authorization verified.',
      documents: [
        makeSeedDoc(
          'hdoc-seed-blr-1',
          'org-seed-blr-bb',
          'blood_bank_license',
          'Valid CDSCO Form 28-C Blood Bank License',
          'brvbc_form28c.pdf',
          'Bengaluru Regional Voluntary Blood Center License',
          400
        ),
        makeSeedDoc(
          'hdoc-seed-blr-2',
          'org-seed-blr-bb',
          'authorized_signatory',
          'Medical Director Authorization Letter',
          'brvbc_director_auth.pdf',
          'BRVBC Nodal Officer Authorization',
          400
        ),
      ],
      createdAt: isoAgo(14),
      updatedAt: isoAgo(4),
      submittedAt: isoAgo(13),
      approvedAt: isoAgo(10),
    },
    {
      id: 'org-seed-stmarthas',
      ownerUserId: instOwnerId,
      officialName: 'St. Marthas Teaching Medical Institute',
      facilityType: 'Medical College Hospital',
      registrationNumber: 'KA-CLIN-BLR-2019-442',
      clinicalEstablishmentNo: 'KPME-BLR-2019-442',
      bloodBankLicenseNumber: 'CDSCO-KA/26G/2023-214',
      hasInHouseBloodBank: true,
      yearOfEstablishment: 1998,
      website: 'https://stmarthasmedical.demo',
      officialEmail: 'dean@stmarthasmedical.demo',
      officialPhone: '+91 80 2227 5081',
      emergencyDeskPhone: '+91 80 2227 5099',
      registeredAddress: 'Nrupathunga Road, Sampangi Rama Nagar',
      country: DEFAULT_COUNTRY_NAME,
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Sampangi Rama Nagar',
      pinCode: '560001',
      locationId: buildLocationId(DEFAULT_COUNTRY_NAME, 'Karnataka', 'Bengaluru Urban', 'Bengaluru', 'Sampangi Rama Nagar', '560001'),
      representative: {
        fullName: 'Dr. Thomas Kurian',
        designation: 'Dean of Transfusion Medicine',
        officialEmail: 'dean@stmarthasmedical.demo',
        contactNumber: '+91 80 2227 5081',
        authorizationLetterRef: 'SMMI-DEAN-2026',
        authorityProofSummary: 'Hospital Trust Board resolution and KPME registration.',
      },
      staffMembers: [
        {
          id: 'hstaff-seed-st-1',
          hospitalId: 'org-seed-stmarthas',
          fullName: 'Dr. Thomas Kurian',
          email: 'dean@stmarthasmedical.demo',
          designation: 'Dean of Transfusion Medicine',
          staffRole: 'Medical Director',
          phone: '+91 80 2227 5081',
          status: 'Active',
          addedAt: isoAgo(5),
        },
      ],
      linkedBloodBankIds: ['org-seed-blr-bb'],
      status: 'Under Review',
      accountActivated: false,
      isDemoVerified: false,
      reviewNote: 'Pending Trust Engine confirmation of updated Form 26-G renewal receipt.',
      documents: [
        makeSeedDoc(
          'hdoc-seed-st-1',
          'org-seed-stmarthas',
          'hospital_registration',
          'Hospital Clinical Establishment Certificate',
          'stmarthas_kpme.pdf',
          'St. Marthas Hospital Registration',
          365
        ),
      ],
      createdAt: isoAgo(5),
      updatedAt: isoAgo(2),
      submittedAt: isoAgo(4),
    },
  ];

  const notifications: HospitalNotification[] = [
    {
      id: 'hnotif-seed-1',
      hospitalId: 'org-seed-victoria-hosp',
      title: 'Hospital Verification Active',
      message: 'Victoria Hospital & Trauma Center is verified to submit patient blood requests and verify regional blood bank dispatches.',
      severity: 'success',
      read: false,
      createdAt: isoAgo(5),
    },
    {
      id: 'hnotif-seed-2',
      hospitalId: 'org-seed-stmarthas',
      title: 'Verification Under Review',
      message: 'Your hospital registration application is under review. Blood request creation unlocks after approval and account activation.',
      severity: 'info',
      read: false,
      createdAt: isoAgo(2),
    },
  ];

  const initial: PersistedHospitalStore = {
    version: 1,
    hospitals,
    documentFiles,
    notifications,
    credentials: [],
  };

  fs.writeFileSync(HOSPITAL_STORE_FILE, JSON.stringify(initial, null, 2), 'utf8');
  return initial;
}

let cachedHospitalStore: PersistedHospitalStore | null = null;

export function getHospitalStore(): PersistedHospitalStore {
  if (cachedHospitalStore) return cachedHospitalStore;
  ensureDirs();
  if (fs.existsSync(HOSPITAL_STORE_FILE)) {
    try {
      const raw = fs.readFileSync(HOSPITAL_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedHospitalStore;
      if (Array.isArray(parsed.hospitals)) {
        if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
        if (!Array.isArray(parsed.credentials)) parsed.credentials = [];
        if (!parsed.documentFiles || typeof parsed.documentFiles !== 'object') parsed.documentFiles = {};
        cachedHospitalStore = parsed;
        return cachedHospitalStore;
      }
    } catch {
      // fall through to initial store
    }
  }
  cachedHospitalStore = createInitialHospitalStore();
  return cachedHospitalStore;
}

export function saveHospitalStore(): void {
  if (!cachedHospitalStore) return;
  ensureDirs();
  const tmpFile = `${HOSPITAL_STORE_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(cachedHospitalStore, null, 2), 'utf8');
  fs.renameSync(tmpFile, HOSPITAL_STORE_FILE);
}

export function findHospitalById(hospitalId: string): HospitalRecord | undefined {
  return getHospitalStore().hospitals.find((h) => h.id === hospitalId);
}

export function isUserHospitalAuthorizedRep(
  hospital: HospitalRecord,
  userId: string,
  identifier?: string
): boolean {
  if (hospital.ownerUserId === userId) return true;
  const email = (identifier || '').trim().toLowerCase();
  if (!email) return false;
  if (hospital.officialEmail.toLowerCase() === email) return true;
  if (hospital.representative.officialEmail.toLowerCase() === email) return true;
  if (
    Array.isArray(hospital.staffMembers) &&
    hospital.staffMembers.some((s) => s.status === 'Active' && s.email.toLowerCase() === email)
  ) {
    return true;
  }
  return false;
}

export function findHospitalsForUser(userId: string, identifier?: string): HospitalRecord[] {
  return getHospitalStore().hospitals.filter((h) => isUserHospitalAuthorizedRep(h, userId, identifier));
}

export function getApprovedHospitalsList(): HospitalRecord[] {
  return getHospitalStore().hospitals.filter((h) => h.status === 'Approved');
}

export function getApprovedBloodBankPartners(): BloodBankPartnerSummary[] {
  return getHospitalStore()
    .hospitals.filter(
      (h) =>
        h.status === 'Approved' &&
        (h.facilityType === 'Licensed Blood Bank' || h.hasInHouseBloodBank)
    )
    .map((h) => ({
      id: h.id,
      officialName: h.officialName,
      facilityType: h.facilityType,
      city: h.city,
      state: h.state,
      pinCode: h.pinCode,
      officialPhone: h.officialPhone,
      emergencyDeskPhone: h.emergencyDeskPhone,
      bloodBankLicenseNumber: h.bloodBankLicenseNumber || h.registrationNumber,
      registrationNumber: h.registrationNumber,
      hasInHouseBloodBank: h.hasInHouseBloodBank,
      status: h.status,
      isDemoVerified: h.isDemoVerified,
    }));
}

export function registerHospitalApplication(params: {
  officialName: string;
  facilityType: HospitalFacilityType;
  registrationNumber: string;
  clinicalEstablishmentNo?: string;
  bloodBankLicenseNumber?: string;
  hasInHouseBloodBank: boolean;
  yearOfEstablishment: number;
  website?: string;
  officialEmail: string;
  officialPhone: string;
  emergencyDeskPhone?: string;
  registeredAddress: string;
  country?: string;
  state: string;
  district?: string;
  city: string;
  area?: string;
  pinCode: string;
  representative: HospitalRepresentative;
}): HospitalRecord {
  const store = getHospitalStore();
  const resolved = resolveCityCenter(params.city);
  const country = sanitizeText(params.country, 60) || DEFAULT_COUNTRY_NAME;
  const state = sanitizeText(params.state, 60) || resolved.state;
  const district = sanitizeText(params.district, 60) || resolved.district;
  const city = sanitizeText(params.city, 60) || resolved.city;
  const area = sanitizeText(params.area, 80);
  const pinCode = sanitizeText(params.pinCode, 12) || resolved.pinCode;
  const officialEmail = sanitizeText(params.officialEmail, 120).toLowerCase();
  const nowIso = new Date().toISOString();
  const hospId = `hosp-${crypto.randomUUID().slice(0, 10)}`;
  const ownerUserId = deriveUserId(officialEmail);

  const record: HospitalRecord = {
    id: hospId,
    ownerUserId,
    officialName: sanitizeText(params.officialName, 140),
    facilityType: params.facilityType,
    registrationNumber: sanitizeText(params.registrationNumber, 80),
    clinicalEstablishmentNo: sanitizeText(params.clinicalEstablishmentNo || params.registrationNumber, 80) || undefined,
    bloodBankLicenseNumber: sanitizeText(params.bloodBankLicenseNumber, 80) || undefined,
    hasInHouseBloodBank: params.facilityType === 'Licensed Blood Bank' ? true : Boolean(params.hasInHouseBloodBank),
    yearOfEstablishment: Math.max(1850, Math.min(2026, Math.floor(Number(params.yearOfEstablishment) || 2010))),
    website: sanitizeText(params.website, 160) || undefined,
    officialEmail,
    officialPhone: sanitizeText(params.officialPhone, 40),
    emergencyDeskPhone: sanitizeText(params.emergencyDeskPhone || params.officialPhone, 40),
    registeredAddress: sanitizeText(params.registeredAddress, 240),
    country,
    state,
    district,
    city,
    area: area || undefined,
    pinCode,
    locationId: buildLocationId(country, state, district, city, area, pinCode),
    representative: {
      fullName: sanitizeText(params.representative.fullName, 100),
      designation: sanitizeText(params.representative.designation, 100),
      officialEmail: sanitizeText(params.representative.officialEmail || officialEmail, 120).toLowerCase(),
      contactNumber: sanitizeText(params.representative.contactNumber || params.officialPhone, 40),
      authorizationLetterRef: sanitizeText(params.representative.authorizationLetterRef, 80),
      authorityProofSummary: sanitizeText(params.representative.authorityProofSummary, 240),
    },
    staffMembers: [
      {
        id: `hstaff-${crypto.randomUUID().slice(0, 8)}`,
        hospitalId: hospId,
        fullName: sanitizeText(params.representative.fullName, 100),
        email: sanitizeText(params.representative.officialEmail || officialEmail, 120).toLowerCase(),
        designation: sanitizeText(params.representative.designation, 100),
        staffRole: 'Medical Director',
        phone: sanitizeText(params.representative.contactNumber || params.officialPhone, 40),
        status: 'Active',
        addedAt: nowIso,
      },
    ],
    linkedBloodBankIds: [],
    status: 'Under Review',
    accountActivated: false,
    isDemoVerified: false,
    reviewNote: 'Hospital / Blood Bank registration submitted for Trust Engine & institutional verification.',
    documents: [],
    createdAt: nowIso,
    updatedAt: nowIso,
    submittedAt: nowIso,
  };

  store.hospitals.unshift(record);
  pushHospitalNotification({
    hospitalId: record.id,
    title: 'Hospital Application Received',
    message: 'Your Hospital / Blood Bank application is Under Review. Institutional login activates once approved.',
    severity: 'info',
  });
  saveHospitalStore();
  return record;
}

export function setHospitalPasswordCredential(params: {
  hospitalId: string;
  email: string;
  password: string;
}): { ok: true } | { ok: false; error: string } {
  const password = params.password.trim();
  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: 'Institutional password must be between 8 and 128 characters.' };
  }
  const store = getHospitalStore();
  const hosp = store.hospitals.find((h) => h.id === params.hospitalId);
  if (!hosp) {
    return { ok: false, error: 'Hospital record not found.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  const cleanEmail = params.email.trim().toLowerCase();

  const existingIdx = store.credentials.findIndex(
    (c) => c.hospitalId === params.hospitalId && c.email === cleanEmail
  );
  const cred: HospitalCredentialRecord = {
    hospitalId: params.hospitalId,
    email: cleanEmail,
    passwordHash: `${salt}:${hash}`,
    updatedAt: new Date().toISOString(),
  };
  if (existingIdx >= 0) store.credentials[existingIdx] = cred;
  else store.credentials.push(cred);

  hosp.accountActivated = true;
  hosp.activatedAt = new Date().toISOString();
  hosp.updatedAt = hosp.activatedAt;
  saveHospitalStore();
  return { ok: true };
}

export function verifyHospitalPassword(email: string, password: string): HospitalRecord | null {
  const store = getHospitalStore();
  const cleanEmail = email.trim().toLowerCase();
  const cred = store.credentials.find((c) => c.email === cleanEmail);
  if (!cred) return null;
  const parts = cred.passwordHash.split(':');
  if (parts.length !== 2) return null;
  const [salt, storedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHex, 'hex');
  if (derived.length !== storedBuf.length) return null;
  if (!crypto.timingSafeEqual(derived, storedBuf)) return null;
  return store.hospitals.find((h) => h.id === cred.hospitalId) || null;
}

export function addHospitalStaffMember(params: {
  hospitalId: string;
  fullName: string;
  email: string;
  designation: string;
  staffRole: HospitalStaffRole;
  phone: string;
}): HospitalStaffMember | null {
  const store = getHospitalStore();
  const hosp = store.hospitals.find((h) => h.id === params.hospitalId);
  if (!hosp) return null;
  const member: HospitalStaffMember = {
    id: `hstaff-${crypto.randomUUID().slice(0, 8)}`,
    hospitalId: hosp.id,
    fullName: sanitizeText(params.fullName, 100),
    email: sanitizeText(params.email, 120).toLowerCase(),
    designation: sanitizeText(params.designation, 80),
    staffRole: params.staffRole,
    phone: sanitizeText(params.phone, 40),
    status: 'Active',
    addedAt: new Date().toISOString(),
  };
  hosp.staffMembers.push(member);
  hosp.updatedAt = new Date().toISOString();
  saveHospitalStore();
  return member;
}

export function pushHospitalNotification(params: {
  hospitalId: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
}): HospitalNotification {
  const store = getHospitalStore();
  const item: HospitalNotification = {
    id: `hnotif-${crypto.randomUUID().slice(0, 10)}`,
    hospitalId: params.hospitalId,
    title: sanitizeText(params.title, 100),
    message: sanitizeText(params.message, 320),
    severity: params.severity,
    read: false,
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(item);
  if (store.notifications.length > 500) {
    store.notifications = store.notifications.slice(0, 500);
  }
  return item;
}

export function storePrivateHospitalDocument(params: {
  hospitalId: string;
  category: HospitalDocCategory;
  label: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  isSamplePrototypeDoc: boolean;
  expiresAt?: string;
}): HospitalDocumentMeta {
  const store = getHospitalStore();
  const docId = `hdoc-${crypto.randomUUID().slice(0, 12)}`;
  const ext = params.mimeType === 'application/pdf' ? '.pdf' : params.mimeType === 'image/png' ? '.png' : '.jpg';
  const storedFileName = `${docId}${ext}`;
  writePrivateHospitalDocFile(storedFileName, params.buffer);

  const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const now = new Date();
  const retentionDate = new Date(now.getTime() + 365 * 86400000).toISOString();

  const meta: StoredHospitalDocBlobMeta = {
    id: docId,
    hospitalId: params.hospitalId,
    category: params.category,
    label: sanitizeText(params.label, 120),
    originalName: sanitizeText(path.basename(params.originalName), 120) || `document${ext}`,
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    uploadedAt: now.toISOString(),
    expiresAt: params.expiresAt ? sanitizeText(params.expiresAt, 40) : undefined,
    retentionExpiresAt: retentionDate,
    scanStatus: 'clean',
    sha256Prefix: sha256.slice(0, 12),
    isSamplePrototypeDoc: params.isSamplePrototypeDoc,
    storedFileName,
    sha256,
  };

  store.documentFiles[docId] = meta;
  const { storedFileName: _s, sha256: _h, ...pub } = meta;
  return pub;
}

export function getHospitalDocumentBinary(docId: string): { buffer: Buffer | null; meta: StoredHospitalDocBlobMeta | null } {
  const store = getHospitalStore();
  const meta = store.documentFiles[docId] || null;
  if (!meta) return { buffer: null, meta: null };
  try {
    const filePath = resolvePrivateDocPath(meta.storedFileName);
    if (fs.existsSync(filePath)) {
      return { buffer: fs.readFileSync(filePath), meta };
    }
  } catch {
    // ignore
  }
  return { buffer: null, meta };
}
