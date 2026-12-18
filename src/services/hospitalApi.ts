import type { BloodComponent, BloodType, EmergencyRequest, UrgencyLevel } from '../types/blood';
import type {
  BloodBankPartnerSummary,
  HospitalDocCategory,
  HospitalDocumentMeta,
  HospitalFacilityType,
  HospitalNotification,
  HospitalRecord,
  HospitalStaffMember,
  HospitalStaffRole,
} from '../types/hospital';
import type { AuditLogEntry, BloodCampRecord, HospitalPartnershipRequest } from '../types/organization';
import type { AuthSession } from './orgApi';

export interface HospitalRegisterInput {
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
  representative: {
    fullName: string;
    designation: string;
    officialEmail: string;
    contactNumber: string;
    authorizationLetterRef?: string;
    authorityProofSummary?: string;
  };
  sampleDocCategories?: HospitalDocCategory[];
}

export interface HospitalApplicationStatusResult {
  id: string;
  officialName: string;
  facilityType: HospitalFacilityType;
  status: HospitalRecord['status'];
  accountActivated: boolean;
  reviewNote?: string;
  rejectionReason?: string;
  submittedAt?: string;
  approvedAt?: string;
}

export interface HospitalDashboardPayload {
  hospital: HospitalRecord;
  requests: EmergencyRequest[];
  linkedBloodBanks: BloodBankPartnerSummary[];
  availableBloodBanks: BloodBankPartnerSummary[];
  staffMembers: HospitalStaffMember[];
  notifications: HospitalNotification[];
  campPartnerQueue: BloodCampRecord[];
  partnershipRequests: HospitalPartnershipRequest[];
  auditLogs: AuditLogEntry[];
}

export interface CreateHospitalRequestInput {
  patientName: string;
  bloodTypeNeeded: BloodType;
  componentNeeded: BloodComponent;
  unitsNeeded: number;
  department: string;
  urgency: UrgencyLevel;
  caseType: EmergencyRequest['caseType'];
  requiredInHours?: number;
  requiredBy?: string;
  contactPerson?: string;
  contactPhone?: string;
  requisitionRef: string;
  notes?: string;
}

async function hospFetch<T>(url: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function registerHospitalApi(
  payload: HospitalRegisterInput
): Promise<{ hospital: HospitalRecord; message: string; trustAssessment?: unknown }> {
  return hospFetch('/api/hospital/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function lookupHospitalApplicationApi(ref: string): Promise<HospitalApplicationStatusResult> {
  return hospFetch(`/api/hospital/application/${encodeURIComponent(ref.trim())}`);
}

export async function uploadHospitalDocApi(
  hospitalId: string,
  payload: {
    category: HospitalDocCategory;
    registrationEmail?: string;
    isSamplePrototypeDoc?: boolean;
    originalName?: string;
    mimeType?: string;
    base64Data?: string;
    expiresAt?: string;
  },
  token?: string
): Promise<{ document: HospitalDocumentMeta; hospital: HospitalRecord }> {
  return hospFetch(
    `/api/hospital/${encodeURIComponent(hospitalId)}/documents`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function activateHospitalAccountApi(payload: {
  activationToken: string;
  email: string;
  password: string;
}): Promise<{ token: string; session: Omit<AuthSession, 'token'>; hospital: HospitalRecord }> {
  return hospFetch('/api/hospital/activate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchHospitalDashboardApi(token: string, hospitalId?: string): Promise<HospitalDashboardPayload> {
  const qs = hospitalId ? `?hospitalId=${encodeURIComponent(hospitalId)}` : '';
  return hospFetch(`/api/hospital/dashboard${qs}`, {}, token);
}

export async function updateHospitalProfileApi(
  token: string,
  updates: Partial<{
    officialName: string;
    registrationNumber: string;
    bloodBankLicenseNumber: string;
    officialPhone: string;
    emergencyDeskPhone: string;
    registeredAddress: string;
    website: string;
  }>
): Promise<{ hospital: HospitalRecord; revertedForReview: boolean }> {
  return hospFetch(
    '/api/hospital/profile',
    { method: 'PUT', body: JSON.stringify(updates) },
    token
  );
}

export async function createHospitalBloodRequestApi(
  token: string,
  payload: CreateHospitalRequestInput
): Promise<{ request: EmergencyRequest; notifiedDonors: number }> {
  return hospFetch(
    '/api/hospital/requests',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function updateHospitalRequestStatusApi(
  token: string,
  requestId: string,
  status: 'Matching' | 'Coordination' | 'Fulfilled' | 'Cancelled',
  notes?: string
): Promise<{ request: EmergencyRequest }> {
  return hospFetch(
    `/api/hospital/requests/${encodeURIComponent(requestId)}/status`,
    { method: 'POST', body: JSON.stringify({ status, notes }) },
    token
  );
}

export async function confirmHospitalRequestApi(
  token: string,
  requestId: string,
  payload: { action: 'confirm' | 'decline'; institutionalReference?: string; notes?: string }
): Promise<{ request: EmergencyRequest; notifiedDonors?: number }> {
  return hospFetch(
    `/api/hospital/requests/${encodeURIComponent(requestId)}/confirm`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function toggleHospitalBloodBankLinkApi(
  token: string,
  bloodBankId: string,
  unlink = false
): Promise<{ linkedBloodBankIds: string[]; hospital: HospitalRecord }> {
  return hospFetch(
    '/api/hospital/blood-banks/link',
    { method: 'POST', body: JSON.stringify({ bloodBankId, unlink }) },
    token
  );
}

export async function addHospitalStaffApi(
  token: string,
  payload: {
    fullName: string;
    email: string;
    designation: string;
    staffRole: HospitalStaffRole;
    phone?: string;
  }
): Promise<{ member: HospitalStaffMember; staffMembers: HospitalStaffMember[] }> {
  return hospFetch(
    '/api/hospital/staff',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function removeHospitalStaffApi(
  token: string,
  staffId: string
): Promise<{ staffMembers: HospitalStaffMember[] }> {
  return hospFetch(
    `/api/hospital/staff/${encodeURIComponent(staffId)}`,
    { method: 'DELETE' },
    token
  );
}

export async function markHospitalNotificationsReadApi(token: string): Promise<void> {
  await hospFetch('/api/hospital/notifications/read-all', { method: 'POST' }, token);
}

export async function confirmCampMedicalPartnerApi(
  token: string,
  campId: string,
  action: 'confirm' | 'decline',
  note?: string
): Promise<{ camp: BloodCampRecord }> {
  return hospFetch(
    `/api/hospital/camps/${encodeURIComponent(campId)}/confirm-partner`,
    { method: 'POST', body: JSON.stringify({ action, note }) },
    token
  );
}

export async function respondToOrgPartnershipApi(
  token: string,
  partnershipId: string,
  decision: 'Confirmed' | 'Declined',
  notes?: string
): Promise<{ partnership: HospitalPartnershipRequest }> {
  return hospFetch(
    `/api/hospital/partnerships/${encodeURIComponent(partnershipId)}/respond`,
    { method: 'POST', body: JSON.stringify({ decision, notes }) },
    token
  );
}
