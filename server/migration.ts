import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  HospitalFacilityType,
  HospitalRecord,
  HospitalStatus,
} from '../src/types/hospital.ts';
import type { OrganizationRecord } from '../src/types/organization.ts';
import { DEFAULT_COUNTRY_NAME } from './locationData.ts';
import { appendAudit, deriveUserId, getStore, saveStore } from './orgStore.ts';
import { getHospitalStore, saveHospitalStore } from './hospitalStore.ts';
import { loadStoredRequests, saveStoredRequests } from './requestStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, '.private_data');
const MIGRATION_REPORT_FILE = path.resolve(PRIVATE_DATA_DIR, 'migration_report.json');

export interface MigrationReport {
  version: number;
  lastRunAt: string;
  migratedHospitalsCount: number;
  migratedHospitalIds: string[];
  communityOrgsCount: number;
  seededCommunityOrgAdded: boolean;
  migratedCampsCount: number;
  convertedHospitalRequestsCount: number;
  flaggedAmbiguousRequestsCount: number;
  flaggedAmbiguousRequestIds: string[];
  notes: string[];
}

function mapLegacyHospitalFacilityType(org: OrganizationRecord & { organizationType?: string; hospitalType?: string }): HospitalFacilityType {
  const legacyType = org.organizationType as unknown as string;
  if (legacyType === 'Licensed Blood Bank') return 'Licensed Blood Bank';
  if (legacyType === 'Medical Institution' || org.hospitalType === 'Teaching / Medical College') {
    return 'Medical College Hospital';
  }
  if (org.hospitalType === 'Government') return 'Government Hospital';
  if (org.hospitalType === 'Trust / Charitable') return 'Trust / Charitable Hospital';
  return 'Private Hospital';
}

function mapLegacyHospitalStatus(status: string): HospitalStatus {
  switch (status) {
    case 'Approved':
      return 'Approved';
    case 'Rejected':
      return 'Rejected';
    case 'Suspended':
      return 'Suspended';
    case 'Expired':
      return 'Expired';
    case 'Additional Documents Required':
      return 'Needs Correction';
    case 'Under Review':
      return 'Under Review';
    default:
      return 'Pending Application';
  }
}

export function runSafeStartupMigration(): MigrationReport {
  fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
  const orgStore = getStore();
  const hospStore = getHospitalStore();
  const notes: string[] = [];
  const migratedHospitalIds: string[] = [];
  let orgStoreDirty = false;
  let hospStoreDirty = false;

  // 1. Separate any Hospital / Licensed Blood Bank / Medical Institution records out of community orgs -> hospitals.json
  const remainingCommunityOrgs: OrganizationRecord[] = [];
  for (const rawOrg of orgStore.organizations) {
    const legacyType = (rawOrg as unknown as { organizationType: string }).organizationType as string;
    if (
      legacyType === 'Hospital' ||
      legacyType === 'Licensed Blood Bank' ||
      legacyType === 'Medical Institution'
    ) {
      const existingHosp = hospStore.hospitals.find((h) => h.id === rawOrg.id);
      if (!existingHosp) {
        const legacyExtras = rawOrg as unknown as {
          hospitalType?: string;
          hasInHouseBloodBank?: boolean;
        };
        const converted: HospitalRecord = {
          id: rawOrg.id,
          ownerUserId: rawOrg.ownerId,
          officialName: rawOrg.officialName,
          facilityType: mapLegacyHospitalFacilityType(rawOrg as OrganizationRecord & { organizationType: string; hospitalType?: string }),
          registrationNumber: rawOrg.registrationNumber,
          clinicalEstablishmentNo: rawOrg.registrationNumber,
          bloodBankLicenseNumber: rawOrg.participatingBloodBankLicense,
          hasInHouseBloodBank:
            legacyType === 'Licensed Blood Bank' ? true : Boolean(legacyExtras.hasInHouseBloodBank),
          yearOfEstablishment: rawOrg.yearOfEstablishment || 2000,
          website: rawOrg.website,
          officialEmail: rawOrg.officialEmail,
          officialPhone: rawOrg.officialPhone,
          emergencyDeskPhone: rawOrg.officialPhone,
          registeredAddress: rawOrg.registeredAddress,
          country: rawOrg.country || DEFAULT_COUNTRY_NAME,
          state: rawOrg.state,
          district: rawOrg.district || rawOrg.city,
          city: rawOrg.city,
          area: rawOrg.area,
          pinCode: rawOrg.pinCode,
          locationId: rawOrg.locationId,
          representative: rawOrg.representative,
          staffMembers: [
            {
              id: `hstaff-mig-${crypto.randomUUID().slice(0, 8)}`,
              hospitalId: rawOrg.id,
              fullName: rawOrg.representative.fullName,
              email: rawOrg.representative.officialEmail || rawOrg.officialEmail,
              designation: rawOrg.representative.designation,
              staffRole: 'Medical Director',
              phone: rawOrg.representative.contactNumber || rawOrg.officialPhone,
              status: 'Active',
              addedAt: rawOrg.createdAt || new Date().toISOString(),
            },
          ],
          linkedBloodBankIds: [],
          status: mapLegacyHospitalStatus(rawOrg.status),
          accountActivated: rawOrg.status === 'Approved',
          activatedAt: rawOrg.approvedAt,
          isDemoVerified: rawOrg.isDemoVerified,
          reviewNote: rawOrg.reviewNote,
          rejectionReason: rawOrg.rejectionReason,
          documents: (rawOrg.documents || []).map((d) => ({
            id: d.id,
            hospitalId: rawOrg.id,
            category:
              d.category === ('blood_bank_license' as string)
                ? 'blood_bank_license'
                : d.category === ('hospital_registration' as string)
                ? 'hospital_registration'
                : 'authorized_signatory',
            label: d.label,
            originalName: d.originalName,
            mimeType: d.mimeType,
            sizeBytes: d.sizeBytes,
            uploadedAt: d.uploadedAt,
            expiresAt: d.expiresAt,
            retentionExpiresAt: d.retentionExpiresAt,
            scanStatus: d.scanStatus,
            isSamplePrototypeDoc: d.isSamplePrototypeDoc,
          })),
          migratedFrom: 'organizations_store',
          migrationVerified: true,
          createdAt: rawOrg.createdAt,
          updatedAt: new Date().toISOString(),
          submittedAt: rawOrg.submittedAt,
          approvedAt: rawOrg.approvedAt,
        };
        hospStore.hospitals.push(converted);
        hospStoreDirty = true;
      }

      // Preserve document blobs in hospitalStore if stored in orgStore
      for (const docMeta of rawOrg.documents || []) {
        const blob = orgStore.documentFiles[docMeta.id];
        if (blob && !hospStore.documentFiles[docMeta.id]) {
          hospStore.documentFiles[docMeta.id] = {
            ...blob,
            hospitalId: rawOrg.id,
            category:
              (blob.category as string) === 'blood_bank_license'
                ? 'blood_bank_license'
                : (blob.category as string) === 'hospital_registration'
                ? 'hospital_registration'
                : 'authorized_signatory',
          };
          hospStoreDirty = true;
        }
      }

      migratedHospitalIds.push(rawOrg.id);
      orgStoreDirty = true;
      notes.push(`Separated medical institution "${rawOrg.officialName}" (${legacyType}) from community orgs into Hospital store.`);
    } else {
      remainingCommunityOrgs.push(rawOrg);
    }
  }
  if (orgStoreDirty) {
    orgStore.organizations = remainingCommunityOrgs;
  }

  // 2. Ensure dedicated Community NGO account (`organization@givebeat.org` -> Red Pulse Youth Foundation) exists
  let seededCommunityOrgAdded = false;
  if (!orgStore.organizations.some((o) => o.officialEmail.toLowerCase() === 'organization@givebeat.org' || o.id === 'org-seed-redpulse-ngo')) {
    const nowIso = new Date().toISOString();
    const orgDemoOwnerId = deriveUserId('organization@givebeat.org');
    orgStore.organizations.unshift({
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
      country: DEFAULT_COUNTRY_NAME,
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      city: 'Bengaluru',
      area: 'Ashok Nagar',
      pinCode: '560025',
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
      documents: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      submittedAt: nowIso,
      approvedAt: nowIso,
    });
    seededCommunityOrgAdded = true;
    orgStoreDirty = true;
    notes.push('Provisioned Red Pulse Youth Foundation (organization@givebeat.org) for Community Organization portal.');
  }

  // 3. Re-link any legacy camps that were attached to a migrated blood bank so they belong to Community Organization + partnerHospitalId
  let migratedCampsCount = 0;
  const hospIdSet = new Set(hospStore.hospitals.map((h) => h.id));
  for (const camp of orgStore.camps) {
    if (hospIdSet.has(camp.orgId)) {
      const partnerName = camp.participatingBloodBank || 'Bengaluru Regional Voluntary Blood Center';
      camp.partnerHospitalId = camp.orgId;
      camp.orgId = 'org-seed-redpulse-ngo';
      camp.orgName = 'Red Pulse Youth Foundation';
      camp.ownerId = deriveUserId('organization@givebeat.org');
      camp.participatingBloodBank = partnerName;
      migratedCampsCount++;
      orgStoreDirty = true;
      notes.push(`Re-assigned camp "${camp.campName}" to Community Organization while preserving medical partner "${partnerName}".`);
    }
  }

  // 4. Non-destructively migrate / flag requests.json
  const requests = loadStoredRequests();
  let requestsDirty = false;
  let convertedHospitalRequestsCount = 0;
  const flaggedAmbiguousRequestIds: string[] = [];

  const updatedRequests = requests.map((req) => {
    const next = { ...req };
    const hospRef = next.hospitalId || next.hospitalOrgId;
    const isHospCreator =
      next.createdByRole === 'HOSPITAL' ||
      (next.createdByRole === 'organization' && (hospRef ? hospIdSet.has(hospRef) : true));

    if (isHospCreator && next.createdByRole !== 'HOSPITAL') {
      next.createdByRole = 'HOSPITAL';
      if (!next.hospitalId && hospRef && hospIdSet.has(hospRef)) {
        next.hospitalId = hospRef;
      }
      convertedHospitalRequestsCount++;
      requestsDirty = true;
    } else if (next.createdByRole === 'recipient' && !next.migrationResolvedAt) {
      // Ambiguous legacy `'recipient'` role: preserve record & flag for Trust Engine oversight review!
      if (!next.migrationNeedsReview) {
        next.migrationNeedsReview = true;
        next.migrationNote =
          'Legacy "recipient" request preserved during Hospital/Organization role separation. Requires Trust Engine verification or hospital assignment before donor alerts.';
        requestsDirty = true;
      }
      flaggedAmbiguousRequestIds.push(next.id);
    } else if (next.migrationNeedsReview && !next.migrationResolvedAt) {
      flaggedAmbiguousRequestIds.push(next.id);
    }
    return next;
  });

  if (requestsDirty) {
    saveStoredRequests(updatedRequests);
  }

  if (migratedHospitalIds.length > 0 || convertedHospitalRequestsCount > 0 || flaggedAmbiguousRequestIds.length > 0) {
    appendAudit({
      entityType: 'migration',
      entityId: 'role-separation-v1',
      entityName: 'GiveBeat Role & Domain Separation Migration',
      action: `Migrated ${migratedHospitalIds.length} hospital entity(s), ${convertedHospitalRequestsCount} hospital request(s), flagged ${flaggedAmbiguousRequestIds.length} ambiguous legacy record(s).`,
      actorId: 'system-migration',
      actorRole: 'TRUST_REVIEWER',
    });
    orgStoreDirty = true;
  }

  if (orgStoreDirty) saveStore();
  if (hospStoreDirty) saveHospitalStore();

  const report: MigrationReport = {
    version: 1,
    lastRunAt: new Date().toISOString(),
    migratedHospitalsCount: migratedHospitalIds.length,
    migratedHospitalIds,
    communityOrgsCount: orgStore.organizations.length,
    seededCommunityOrgAdded,
    migratedCampsCount,
    convertedHospitalRequestsCount,
    flaggedAmbiguousRequestsCount: flaggedAmbiguousRequestIds.length,
    flaggedAmbiguousRequestIds,
    notes,
  };

  const tmp = `${MIGRATION_REPORT_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(report, null, 2), 'utf8');
  fs.renameSync(tmp, MIGRATION_REPORT_FILE);
  return report;
}

export function getMigrationReport(): MigrationReport | null {
  try {
    if (!fs.existsSync(MIGRATION_REPORT_FILE)) return null;
    return JSON.parse(fs.readFileSync(MIGRATION_REPORT_FILE, 'utf8')) as MigrationReport;
  } catch {
    return null;
  }
}
