import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { BloodComponent, BloodType, Donor, MedicalChecklist } from '../src/types/blood.ts';
import type { OrganizationType } from '../src/types/organization.ts';
import { DEFAULT_COUNTRY_NAME, resolveCityCenter } from './locationData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, '.private_data');
const PERSONAL_DONORS_FILE = path.resolve(PRIVATE_DATA_DIR, 'personal_donors.json');
const ORG_APPLICATIONS_FILE = path.resolve(PRIVATE_DATA_DIR, 'org_applications.json');

export interface DonorPrivacySettings {
  locationSharing: 'approximate' | 'city-only';
  contactSharing: 'relay-only' | 'verified-emergency';
  notificationRadiusKm: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // e.g. "22:00"
  quietHoursEnd: string; // e.g. "07:00"
  notifyBloodRequests: boolean;
  notifyCamps: boolean;
  notifyReminders: boolean;
  notificationFrequency?: 'instant' | 'daily_digest';
}

export interface VerifiedDonationEvent {
  id: string;
  date: string;
  hospitalName: string;
  city: string;
  component: BloodComponent;
  units: number;
  verifiedBy: string;
  certificateRef?: string;
  notes?: string;
}

export interface DonorNotificationItem {
  id: string;
  type: 'request_match' | 'camp_invite' | 'eligibility_reminder' | 'response_ack' | 'org_update';
  title: string;
  message: string;
  requestId?: string;
  orgId?: string;
  campId?: string;
  urgency?: 'Critical' | 'Urgent' | 'Standard';
  bloodTypeNeeded?: BloodType;
  hospitalName?: string;
  city?: string;
  distanceKm?: number;
  timestamp: string;
  read: boolean;
  responseStatus?: 'interested' | 'en-route' | 'declined';
}

export interface CampRsvpRecord {
  campId: string;
  campTitle: string;
  orgName: string;
  campDate: string;
  venue: string;
  city: string;
  rsvpAt: string;
  status: 'confirmed' | 'attended' | 'cancelled';
}

export interface BloodBankAppointmentRecord {
  id: string;
  bloodBankId: string;
  bloodBankName: string;
  city: string;
  state: string;
  preferredDate: string;
  preferredSlot: string;
  donationType: 'Whole Blood' | 'Platelets' | 'Plasma' | 'Voluntary Walk-in';
  notes?: string;
  status: 'Requested' | 'Confirmed' | 'Cancelled' | 'Completed';
  createdAt: string;
  updatedAt: string;
}

export interface PersonalDonorProfile {
  id: string;
  userId: string;
  identifier: string;
  name: string;
  bloodType: BloodType;
  phone: string;
  email: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  weightKg: number;
  country: string;
  state: string;
  district: string;
  city: string;
  locality: string;
  area: string;
  pinCode: string;
  address: string;
  latitude: number;
  longitude: number;
  lastDonationDate: string;
  isAvailable: boolean;
  eligibleForPlatelets: boolean;
  totalDonations: number;
  streakCount: number;
  badgeLevel: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Champion';
  registeredAt: string;
  medicalChecklist: MedicalChecklist;
  privacySettings: DonorPrivacySettings;
  donationHistory: VerifiedDonationEvent[];
  notifications: DonorNotificationItem[];
  joinedOrganizationIds: string[];
  campRsvps: CampRsvpRecord[];
  bloodBankAppointments?: BloodBankAppointmentRecord[];
}

export interface OrgApplicationRecord {
  id: string;
  applicantUserId?: string;
  applicantEmail: string;
  applicantName: string;
  officialName: string;
  organizationType: OrganizationType;
  registrationNumber: string;
  yearOfEstablishment: number;
  officialEmail: string;
  officialPhone: string;
  registeredAddress: string;
  country: string;
  state: string;
  district: string;
  city: string;
  area: string;
  pinCode: string;
  representative: {
    fullName: string;
    designation: string;
    officialEmail: string;
    contactNumber: string;
    authorizationLetterRef: string;
    authorityProofSummary?: string;
  };
  documents: {
    id: string;
    category: string;
    title: string;
    fileName: string;
    uploadedAt: string;
  }[];
  status: 'PendingReview' | 'UnderClarification' | 'Approved' | 'Rejected';
  submittedAt: string;
  reviewNotes?: string;
  reviewedAt?: string;
}

interface PersonalDonorStoreFile {
  version: number;
  profiles: PersonalDonorProfile[];
}

interface OrgApplicationStoreFile {
  version: number;
  applications: OrgApplicationRecord[];
}

function ensureDir(): void {
  if (!fs.existsSync(PRIVATE_DATA_DIR)) {
    fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
  }
}

function computeBadge(total: number): 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Champion' {
  if (total >= 20) return 'Champion';
  if (total >= 10) return 'Platinum';
  if (total >= 5) return 'Gold';
  if (total >= 2) return 'Silver';
  return 'Bronze';
}

function getDefaultPrivacySettings(): DonorPrivacySettings {
  return {
    locationSharing: 'approximate',
    contactSharing: 'relay-only',
    notificationRadiusKm: 25,
    quietHoursEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    notifyBloodRequests: true,
    notifyCamps: true,
    notifyReminders: true,
    notificationFrequency: 'instant',
  };
}

/**
 * Creates seed profile for the demo donor account (donor@givebeat.org)
 */
function createDemoDonorProfile(userId: string, identifier: string): PersonalDonorProfile {
  return {
    id: `dn_${userId.slice(0, 12)}`,
    userId,
    identifier: identifier.toLowerCase(),
    name: 'Aarav Sharma',
    bloodType: 'O+',
    phone: '+91 98450 78219',
    email: identifier.toLowerCase(),
    age: 28,
    gender: 'Male',
    weightKg: 70,
    country: DEFAULT_COUNTRY_NAME,
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    locality: 'Indiranagar',
    area: 'Indiranagar, Bengaluru',
    pinCode: '560038',
    address: '14th Main, HAL 2nd Stage, Indiranagar',
    latitude: 12.9784,
    longitude: 77.6408,
    lastDonationDate: '2026-09-22', // ~80 days ago (10 days left in 90-day cooldown)
    isAvailable: true,
    eligibleForPlatelets: true,
    totalDonations: 4,
    streakCount: 3,
    badgeLevel: 'Silver',
    registeredAt: '2025-01-15T09:30:00.000Z',
    medicalChecklist: {
      weightValid: true,
      ageValid: true,
      noRecentTattoo: true,
      noRecentSurgery: true,
      healthyToday: true,
    },
    privacySettings: getDefaultPrivacySettings(),
    donationHistory: [
      {
        id: 'don-ev-1',
        date: '2026-09-22',
        hospitalName: 'Victoria Hospital Trauma Center, Bengaluru',
        city: 'Bengaluru',
        component: 'Whole Blood',
        units: 1,
        verifiedBy: 'Dr. Kavitha Rao, BRVBC',
        certificateRef: 'GB-CERT-2026-0914',
        notes: 'Emergency whole blood donation for post-operative surgical patient.',
      },
      {
        id: 'don-ev-2',
        date: '2026-05-18',
        hospitalName: 'Bowring and Lady Curzon Hospital',
        city: 'Bengaluru',
        component: 'Platelets (Fresh Donor)',
        units: 1,
        verifiedBy: 'State Blood Transfusion Council Staff',
        certificateRef: 'GB-CERT-2026-0520',
        notes: 'Single donor apheresis donation for oncology ward.',
      },
      {
        id: 'don-ev-3',
        date: '2026-01-10',
        hospitalName: 'Bengaluru Regional Voluntary Blood Center',
        city: 'Bengaluru',
        component: 'Whole Blood',
        units: 1,
        verifiedBy: 'Camp Incharge Officer',
        certificateRef: 'GB-CERT-2026-0112',
        notes: 'Republic Day voluntary blood donation drive.',
      },
      {
        id: 'don-ev-4',
        date: '2025-08-14',
        hospitalName: 'Manipal Hospital, Old Airport Road',
        city: 'Bengaluru',
        component: 'Whole Blood',
        units: 1,
        verifiedBy: 'Duty Medical Officer',
        certificateRef: 'GB-CERT-2025-8821',
        notes: 'Voluntary drive participation.',
      },
    ],
    notifications: [
      {
        id: 'notif-priv-1',
        type: 'request_match',
        title: 'Urgent O+ Request Nearby',
        message: 'Civic Victoria Trauma Center has an urgent requirement for O+ Whole Blood (2 units). Proximity ~5.4 km.',
        requestId: 'req-1',
        urgency: 'Critical',
        bloodTypeNeeded: 'O+',
        hospitalName: 'Civic Victoria Trauma Center, Bengaluru',
        city: 'Bengaluru',
        distanceKm: 5.4,
        timestamp: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
        read: false,
      },
      {
        id: 'notif-priv-2',
        type: 'camp_invite',
        title: 'Camp Invitation: Bengaluru Regional Voluntary Blood Center',
        message: 'Your joined organization is organizing the "Indiranagar Community Mega Blood Drive" on 2026-12-20 at Indiranagar Club.',
        orgId: 'org-seed-blr-bb',
        campId: 'camp-seed-blr-01',
        city: 'Bengaluru',
        timestamp: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
        read: false,
      },
      {
        id: 'notif-priv-3',
        type: 'eligibility_reminder',
        title: 'Cooldown Period Status',
        message: 'You completed your last verified whole blood donation on 2026-09-22. Your safe 90-day cooldown will complete in 10 days.',
        timestamp: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
        read: true,
      },
    ],
    joinedOrganizationIds: ['org-seed-blr-bb'],
    campRsvps: [
      {
        campId: 'camp-seed-blr-01',
        campTitle: 'Indiranagar Community Mega Blood Drive',
        orgName: 'Bengaluru Regional Voluntary Blood Center',
        campDate: '2026-12-20',
        venue: 'Indiranagar Club Auditorium, 100ft Road',
        city: 'Bengaluru',
        rsvpAt: '2026-12-05T10:00:00.000Z',
        status: 'confirmed',
      },
    ],
  };
}

export function loadPersonalDonors(): PersonalDonorProfile[] {
  ensureDir();
  if (!fs.existsSync(PERSONAL_DONORS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(PERSONAL_DONORS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersonalDonorStoreFile>;
    if (Array.isArray(parsed.profiles)) {
      return parsed.profiles;
    }
  } catch (err) {
    console.warn('Failed to parse personal donors file; defaulting to empty list.', err);
  }
  return [];
}

export function savePersonalDonors(profiles: PersonalDonorProfile[]): void {
  ensureDir();
  const payload: PersonalDonorStoreFile = {
    version: 1,
    profiles,
  };
  const tmpFile = `${PERSONAL_DONORS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpFile, PERSONAL_DONORS_FILE);
}

/**
 * Retrieves the personal donor profile for the authenticated user.
 * If none exists, creates an initial profile safely without exposing it publicly.
 */
export function getOrCreateDonorProfile(
  userId: string,
  identifier: string,
  displayName?: string
): PersonalDonorProfile {
  const profiles = loadPersonalDonors();
  let existing = profiles.find((p) => p.userId === userId || p.identifier === identifier.toLowerCase());

  if (existing) {
    return existing;
  }

  // Pre-seed realistic data for demo donor account
  if (identifier.toLowerCase().includes('donor') || identifier.toLowerCase() === 'donor@givebeat.org') {
    const demoProfile = createDemoDonorProfile(userId, identifier);
    profiles.push(demoProfile);
    savePersonalDonors(profiles);
    return demoProfile;
  }

  // Otherwise, create a clean pristine personal profile
  const resolved = resolveCityCenter('Bengaluru');
  const newProfile: PersonalDonorProfile = {
    id: `dn_${userId.slice(0, 12)}`,
    userId,
    identifier: identifier.toLowerCase(),
    name: displayName || identifier.split('@')[0],
    bloodType: 'O+',
    phone: '',
    email: identifier.toLowerCase(),
    age: 26,
    gender: 'Other',
    weightKg: 65,
    country: DEFAULT_COUNTRY_NAME,
    state: resolved.state || 'Karnataka',
    district: resolved.district || 'Bengaluru Urban',
    city: 'Bengaluru',
    locality: 'Central',
    area: 'Bengaluru',
    pinCode: '560001',
    address: '',
    latitude: resolved.latitude,
    longitude: resolved.longitude,
    lastDonationDate: '',
    isAvailable: true,
    eligibleForPlatelets: true,
    totalDonations: 0,
    streakCount: 0,
    badgeLevel: 'Bronze',
    registeredAt: new Date().toISOString(),
    medicalChecklist: {
      weightValid: true,
      ageValid: true,
      noRecentTattoo: true,
      noRecentSurgery: true,
      healthyToday: true,
    },
    privacySettings: getDefaultPrivacySettings(),
    donationHistory: [],
    notifications: [
      {
        id: `notif-welcome-${crypto.randomUUID().slice(0, 8)}`,
        type: 'org_update',
        title: 'Welcome to GiveBeat Volunteer Network',
        message: 'Your personal donor account is ready. Your personal details and location are strictly protected behind privacy filters.',
        timestamp: new Date().toISOString(),
        read: false,
      },
    ],
    joinedOrganizationIds: ['org-seed-blr-bb'],
    campRsvps: [],
  };

  profiles.push(newProfile);
  savePersonalDonors(profiles);
  return newProfile;
}

export function updatePersonalDonorProfile(
  userId: string,
  updates: Partial<PersonalDonorProfile>
): PersonalDonorProfile | null {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return null;

  const current = profiles[idx];
  const badgeLevel = computeBadge(current.totalDonations);

  const safePrivacy = {
    ...current.privacySettings,
    ...(updates.privacySettings || {}),
  };
  if (typeof safePrivacy.notificationRadiusKm === 'number') {
    safePrivacy.notificationRadiusKm = Math.max(5, Math.min(100, safePrivacy.notificationRadiusKm));
  }

  const updated: PersonalDonorProfile = {
    ...current,
    name: typeof updates.name === 'string' && updates.name.trim() ? updates.name.trim() : current.name,
    bloodType: updates.bloodType || current.bloodType,
    phone: typeof updates.phone === 'string' ? updates.phone : current.phone,
    age: typeof updates.age === 'number' ? updates.age : current.age,
    gender: updates.gender || current.gender,
    weightKg: typeof updates.weightKg === 'number' ? updates.weightKg : current.weightKg,
    country: typeof updates.country === 'string' && updates.country ? updates.country : current.country,
    state: typeof updates.state === 'string' && updates.state ? updates.state : current.state,
    district: typeof updates.district === 'string' && updates.district ? updates.district : current.district,
    city: typeof updates.city === 'string' && updates.city ? updates.city : current.city,
    locality: typeof updates.locality === 'string' ? updates.locality : current.locality,
    area: typeof updates.area === 'string' ? updates.area : current.area,
    pinCode: typeof updates.pinCode === 'string' ? updates.pinCode : current.pinCode,
    address: typeof updates.address === 'string' ? updates.address : current.address,
    latitude: typeof updates.latitude === 'number' ? updates.latitude : current.latitude,
    longitude: typeof updates.longitude === 'number' ? updates.longitude : current.longitude,
    lastDonationDate:
      typeof updates.lastDonationDate === 'string' ? updates.lastDonationDate : current.lastDonationDate,
    isAvailable: typeof updates.isAvailable === 'boolean' ? updates.isAvailable : current.isAvailable,
    eligibleForPlatelets:
      typeof updates.eligibleForPlatelets === 'boolean' ? updates.eligibleForPlatelets : current.eligibleForPlatelets,
    badgeLevel,
    privacySettings: safePrivacy,
    medicalChecklist: {
      ...current.medicalChecklist,
      ...(updates.medicalChecklist || {}),
    },
  };

  profiles[idx] = updated;
  savePersonalDonors(profiles);
  return updated;
}

export function togglePersonalDonorAvailability(userId: string): PersonalDonorProfile | null {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return null;

  profiles[idx].isAvailable = !profiles[idx].isAvailable;
  savePersonalDonors(profiles);
  return profiles[idx];
}

export function recordDonorVoluntaryResponse(
  userId: string,
  requestId: string,
  responseStatus: 'interested' | 'en-route' | 'declined',
  note?: string
): { success: boolean; profile?: PersonalDonorProfile; error?: string } {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return { success: false, error: 'Donor profile not found.' };

  const profile = profiles[idx];
  const notifIdx = profile.notifications.findIndex(
    (n) => n.type === 'request_match' && n.requestId === requestId
  );
  if (notifIdx >= 0) {
    profile.notifications[notifIdx].responseStatus = responseStatus;
    profile.notifications[notifIdx].read = true;
  }

  // Add acknowledgement notification
  profile.notifications.unshift({
    id: `ack-${crypto.randomUUID().slice(0, 8)}`,
    type: 'response_ack',
    title:
      responseStatus === 'interested'
        ? 'Response Recorded: Willing to Donate'
        : responseStatus === 'en-route'
        ? 'Response Recorded: En Route to Blood Bank'
        : 'Response Recorded: Unavailable',
    message:
      responseStatus === 'declined'
        ? 'Thank you for updating your availability for this request.'
        : `Your response has been securely communicated to the verified hospital coordinator. ${
            note ? `Note: "${note}"` : ''
          }`,
    requestId,
    timestamp: new Date().toISOString(),
    read: false,
  });

  profiles[idx] = profile;
  savePersonalDonors(profiles);
  return { success: true, profile };
}

export function joinDonorOrganization(userId: string, orgId: string): PersonalDonorProfile | null {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return null;

  if (!profiles[idx].joinedOrganizationIds.includes(orgId)) {
    profiles[idx].joinedOrganizationIds.push(orgId);
    profiles[idx].notifications.unshift({
      id: `org-join-${crypto.randomUUID().slice(0, 8)}`,
      type: 'org_update',
      title: 'Joined Organization',
      message: 'You are now an active member of this verified organization. You will receive notifications for their approved blood donation camps.',
      orgId,
      timestamp: new Date().toISOString(),
      read: false,
    });
    savePersonalDonors(profiles);
  }

  return profiles[idx];
}

export function leaveDonorOrganization(userId: string, orgId: string): PersonalDonorProfile | null {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return null;

  profiles[idx].joinedOrganizationIds = profiles[idx].joinedOrganizationIds.filter((id) => id !== orgId);
  savePersonalDonors(profiles);
  return profiles[idx];
}

export function rsvpDonorCamp(
  userId: string,
  camp: { id: string; title: string; orgName: string; date: string; venue: string; city: string }
): PersonalDonorProfile | null {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return null;

  const existingIdx = profiles[idx].campRsvps.findIndex((r) => r.campId === camp.id);
  if (existingIdx >= 0) {
    profiles[idx].campRsvps[existingIdx].status = 'confirmed';
  } else {
    profiles[idx].campRsvps.push({
      campId: camp.id,
      campTitle: camp.title,
      orgName: camp.orgName,
      campDate: camp.date,
      venue: camp.venue,
      city: camp.city,
      rsvpAt: new Date().toISOString(),
      status: 'confirmed',
    });
  }

  profiles[idx].notifications.unshift({
    id: `camp-rsvp-${crypto.randomUUID().slice(0, 8)}`,
    type: 'camp_invite',
    title: 'Camp Participation Confirmed',
    message: `You have confirmed your participation for "${camp.title}" on ${camp.date} at ${camp.venue}.`,
    campId: camp.id,
    timestamp: new Date().toISOString(),
    read: false,
  });

  savePersonalDonors(profiles);
  return profiles[idx];
}

export function cancelDonorCampRsvp(userId: string, campId: string): PersonalDonorProfile | null {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return null;

  profiles[idx].campRsvps = profiles[idx].campRsvps.filter((r) => r.campId !== campId);
  savePersonalDonors(profiles);
  return profiles[idx];
}

export function markDonorNotificationAsRead(userId: string, notifId: string): PersonalDonorProfile | null {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return null;

  const notif = profiles[idx].notifications.find((n) => n.id === notifId);
  if (notif) {
    notif.read = true;
    savePersonalDonors(profiles);
  }
  return profiles[idx];
}

export function markAllDonorNotificationsAsRead(userId: string): PersonalDonorProfile | null {
  const profiles = loadPersonalDonors();
  const idx = profiles.findIndex((p) => p.userId === userId);
  if (idx < 0) return null;

  profiles[idx].notifications.forEach((n) => {
    n.read = true;
  });
  savePersonalDonors(profiles);
  return profiles[idx];
}

/**
 * Organization Application Store Operations
 */
export function loadOrgApplications(): OrgApplicationRecord[] {
  ensureDir();
  if (!fs.existsSync(ORG_APPLICATIONS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(ORG_APPLICATIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<OrgApplicationStoreFile>;
    if (Array.isArray(parsed.applications)) {
      return parsed.applications;
    }
  } catch (err) {
    console.warn('Failed to parse org applications file; defaulting to empty list.', err);
  }
  return [];
}

export function saveOrgApplications(applications: OrgApplicationRecord[]): void {
  ensureDir();
  const payload: OrgApplicationStoreFile = {
    version: 1,
    applications,
  };
  const tmpFile = `${ORG_APPLICATIONS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpFile, ORG_APPLICATIONS_FILE);
}

export function submitOrgApplication(
  appData: Omit<OrgApplicationRecord, 'id' | 'status' | 'submittedAt'>
): OrgApplicationRecord {
  const apps = loadOrgApplications();
  const id = `APP-GB-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const created: OrgApplicationRecord = {
    ...appData,
    id,
    status: 'PendingReview',
    submittedAt: new Date().toISOString(),
  };

  apps.unshift(created);
  saveOrgApplications(apps);
  return created;
}

export function findOrgApplication(refOrEmail: string): OrgApplicationRecord | null {
  const apps = loadOrgApplications();
  const clean = refOrEmail.trim().toLowerCase();
  return (
    apps.find(
      (a) => a.id.toLowerCase() === clean || a.applicantEmail.toLowerCase() === clean || a.officialEmail.toLowerCase() === clean
    ) || null
  );
}

export function updateOrgApplicationDecision(
  appId: string,
  status: OrgApplicationRecord['status'],
  reviewNotes?: string
): OrgApplicationRecord | null {
  const apps = loadOrgApplications();
  const idx = apps.findIndex((a) => a.id === appId);
  if (idx < 0) return null;
  apps[idx] = {
    ...apps[idx],
    status,
    reviewNotes: reviewNotes || apps[idx].reviewNotes,
    reviewedAt: new Date().toISOString(),
  };
  saveOrgApplications(apps);
  return apps[idx];
}

export function requestBloodBankAppointment(
  identifier: string,
  params: {
    bloodBankId: string;
    bloodBankName: string;
    city: string;
    state: string;
    preferredDate: string;
    preferredSlot: string;
    donationType: BloodBankAppointmentRecord['donationType'];
    notes?: string;
  }
): { profile: PersonalDonorProfile; appointment: BloodBankAppointmentRecord } | null {
  const list = loadPersonalDonors();
  const idx = list.findIndex((d) => d.identifier === identifier || d.userId === identifier || d.id === identifier);
  if (idx < 0) return null;

  const now = new Date().toISOString();
  const appointment: BloodBankAppointmentRecord = {
    id: `BBA-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    bloodBankId: params.bloodBankId,
    bloodBankName: params.bloodBankName,
    city: params.city,
    state: params.state,
    preferredDate: params.preferredDate,
    preferredSlot: params.preferredSlot,
    donationType: params.donationType,
    notes: params.notes,
    status: 'Requested',
    createdAt: now,
    updatedAt: now,
  };

  const existing = list[idx].bloodBankAppointments || [];
  list[idx] = {
    ...list[idx],
    bloodBankAppointments: [appointment, ...existing],
  };
  savePersonalDonors(list);
  return { profile: list[idx], appointment };
}

export function cancelBloodBankAppointment(
  identifier: string,
  appointmentId: string
): PersonalDonorProfile | null {
  const list = loadPersonalDonors();
  const idx = list.findIndex((d) => d.identifier === identifier || d.userId === identifier || d.id === identifier);
  if (idx < 0) return null;

  const existing = list[idx].bloodBankAppointments || [];
  const next = existing.map((a) =>
    a.id === appointmentId && a.status === 'Requested'
      ? { ...a, status: 'Cancelled' as const, updatedAt: new Date().toISOString() }
      : a
  );
  list[idx] = {
    ...list[idx],
    bloodBankAppointments: next,
  };
  savePersonalDonors(list);
  return list[idx];
}
