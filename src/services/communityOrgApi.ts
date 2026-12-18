import type {
  AuditLogEntry,
  AwarenessCampaign,
  BloodCampRecord,
  CampStatus,
  CommunityActivity,
  HospitalPartnershipRequest,
  OrgNotification,
  OrgVolunteer,
  OrganizationRecord,
} from '../types/organization';

export interface ApprovedMedicalPartnerOption {
  id: string;
  officialName: string;
  facilityType: string;
  city: string;
  state: string;
  officialPhone: string;
  bloodBankLicenseNumber: string;
  hasInHouseBloodBank: boolean;
}

export interface CampParticipantSummary {
  campId: string;
  campName: string;
  proposedDate: string;
  status: CampStatus;
  expectedCapacity: number;
  rsvpCount: number;
  checkedInCount: number;
}

export interface CommunityOrgDashboardPayload {
  organizations: OrganizationRecord[];
  activeOrganization: OrganizationRecord | null;
  camps: BloodCampRecord[];
  volunteers: OrgVolunteer[];
  campaigns: AwarenessCampaign[];
  activities: CommunityActivity[];
  partnerships: HospitalPartnershipRequest[];
  notifications: OrgNotification[];
  auditLogs: AuditLogEntry[];
  approvedMedicalPartners: ApprovedMedicalPartnerOption[];
  participantSummaries: CampParticipantSummary[];
}

export interface CreateCommunityCampInput {
  orgId?: string;
  campName: string;
  description: string;
  proposedDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  city?: string;
  state?: string;
  pinCode?: string;
  expectedCapacity: number;
  contactPerson?: string;
  contactInfo?: string;
  partnerHospitalId?: string;
  participatingBloodBank: string;
  bloodBankLicenseDetails: string;
  medicalTeamInfo: string;
  safetyArrangements: string;
  venuePermissionRef: string;
  campApprovalsRef: string;
  submitForApproval?: boolean;
}

async function commFetch<T>(url: string, options: RequestInit = {}, token?: string): Promise<T> {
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

export async function fetchCommunityOrgDashboardApi(token: string): Promise<CommunityOrgDashboardPayload> {
  return commFetch('/api/organization/dashboard', {}, token);
}

export async function createCommunityCampApi(
  token: string,
  payload: CreateCommunityCampInput
): Promise<{ camp: BloodCampRecord; trustAssessment?: unknown }> {
  return commFetch(
    '/api/organization/camps',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function updateCommunityCampStatusApi(
  token: string,
  campId: string,
  status: 'Submitted' | 'Scheduled' | 'Ongoing' | 'Completed' | 'Cancelled',
  checkedInCount?: number
): Promise<{ camp: BloodCampRecord }> {
  return commFetch(
    `/api/organization/camps/${encodeURIComponent(campId)}/status`,
    { method: 'PUT', body: JSON.stringify({ status, checkedInCount }) },
    token
  );
}

export async function addOrgVolunteerApi(
  token: string,
  payload: {
    fullName: string;
    email: string;
    phone?: string;
    role: OrgVolunteer['role'];
    assignedCampId?: string;
  }
): Promise<{ volunteer: OrgVolunteer }> {
  return commFetch(
    '/api/organization/volunteers',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function removeOrgVolunteerApi(token: string, volunteerId: string): Promise<void> {
  await commFetch(`/api/organization/volunteers/${encodeURIComponent(volunteerId)}`, { method: 'DELETE' }, token);
}

export async function createAwarenessCampaignApi(
  token: string,
  payload: {
    title: string;
    channel: AwarenessCampaign['channel'];
    targetAudience: string;
    startDate: string;
    endDate: string;
    goalPledges: number;
  }
): Promise<{ campaign: AwarenessCampaign }> {
  return commFetch(
    '/api/organization/campaigns',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function createCommunityActivityApi(
  token: string,
  payload: {
    title: string;
    category: CommunityActivity['category'];
    date: string;
    location: string;
    volunteersCount: number;
    notes: string;
  }
): Promise<{ activity: CommunityActivity }> {
  return commFetch(
    '/api/organization/activities',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function requestHospitalPartnershipApi(
  token: string,
  payload: {
    hospitalId: string;
    purpose: HospitalPartnershipRequest['purpose'];
    proposedDate?: string;
    notes?: string;
  }
): Promise<{ partnership: HospitalPartnershipRequest }> {
  return commFetch(
    '/api/organization/partnerships',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function fetchOrgCollaborationsApi(
  token: string
): Promise<{ collaborations: import('../types/organization').OrgCollaborationRecord[]; activeOrgId?: string }> {
  return commFetch('/api/organization/collaborations', {}, token);
}

export async function createOrgCollaborationApi(
  token: string,
  payload: {
    targetOrgId: string;
    title: string;
    collaborationType: 'Joint Blood Camp' | 'Awareness Campaign' | 'Volunteer Coordination' | 'Community Activity';
    description: string;
    proposedDate?: string;
    location?: string;
    medicalPartnerName?: string;
  }
): Promise<{ ok: boolean; collaboration: import('../types/organization').OrgCollaborationRecord }> {
  return commFetch(
    '/api/organization/collaborations',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function respondOrgCollaborationApi(
  token: string,
  collaborationId: string,
  status: 'Accepted' | 'Rejected' | 'Active' | 'Completed' | 'Cancelled'
): Promise<{ ok: boolean; collaboration: import('../types/organization').OrgCollaborationRecord }> {
  return commFetch(
    `/api/organization/collaborations/${encodeURIComponent(collaborationId)}/respond`,
    { method: 'POST', body: JSON.stringify({ status }) },
    token
  );
}
