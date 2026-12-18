import {
  AuditLogEntry,
  BloodCampRecord,
  CampStatus,
  DocumentCategory,
  OrgDocumentMeta,
  OrgNotification,
  OrganizationRecord,
  OrganizationStatus,
  OrganizationType,
  PublicCampSummary,
  PublicOrganizationProfile,
} from '../types/organization';
import type { HospitalRecord, HospitalStatus } from '../types/hospital';
import type { CanonicalUserRole } from '../types/role';
import type { EmergencyRequest } from '../types/blood';

export type AppRole = CanonicalUserRole;

export interface AuthSession {
  token: string;
  userId: string;
  identifier: string;
  displayName: string;
  role: AppRole;
  hospitalId?: string;
  hospitalName?: string;
  loggedInAt: string;
}

export interface AdminConfigStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  defaultDemoPasscode?: string;
}

export interface MigrationReportSummary {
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

export interface CreateOrgInput {
  officialName: string;
  organizationType: OrganizationType;
  registrationNumber: string;
  yearOfEstablishment: number;
  website?: string;
  officialEmail: string;
  officialPhone: string;
  registeredAddress: string;
  country?: string;
  state: string;
  district?: string;
  city: string;
  area?: string;
  pinCode: string;
  partnerHospitalId?: string;
  participatingBloodBankName?: string;
  participatingBloodBankLicense?: string;
  representative: {
    fullName: string;
    designation: string;
    officialEmail: string;
    contactNumber: string;
    authorizationLetterRef: string;
    authorityProofSummary: string;
  };
}

export interface CreateCampInput {
  campName: string;
  description: string;
  proposedDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  country?: string;
  state?: string;
  district?: string;
  city: string;
  area?: string;
  pinCode: string;
  latitude: number;
  longitude: number;
  expectedCapacity: number;
  contactPerson: string;
  contactInfo: string;
  partnerHospitalId?: string;
  participatingBloodBank: string;
  bloodBankLicenseDetails: string;
  medicalTeamInfo: string;
  safetyArrangements: string;
  venuePermissionRef: string;
  campApprovalsRef: string;
  submitForApproval: boolean;
}

async function apiFetch<T>(url: string, options: RequestInit = {}, token?: string): Promise<T> {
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

// Auth
export async function loginUserApi(params: {
  identifier: string;
  password: string;
  displayName?: string;
  accountType?: CanonicalUserRole;
}): Promise<AuthSession> {
  const data = await apiFetch<{
    token: string;
    session: Omit<AuthSession, 'token'>;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return { ...data.session, token: data.token };
}

export async function getAdminStatusApi(): Promise<AdminConfigStatus> {
  return apiFetch<AdminConfigStatus>('/api/auth/admin/status');
}

export async function claimAdminPasscodeApi(passcode: string, displayName?: string): Promise<AuthSession> {
  const data = await apiFetch<{
    token: string;
    session: Omit<AuthSession, 'token'>;
  }>('/api/auth/admin/claim', {
    method: 'POST',
    body: JSON.stringify({ passcode, displayName }),
  });
  return { ...data.session, token: data.token };
}

export async function loginAdminApi(passcode: string, displayName?: string): Promise<AuthSession> {
  const data = await apiFetch<{
    token: string;
    session: Omit<AuthSession, 'token'>;
  }>('/api/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify({ passcode, displayName }),
  });
  return { ...data.session, token: data.token };
}

export async function logoutApi(token: string): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' }, token).catch(() => undefined);
}

// Public privacy-filtered endpoints
export async function fetchPublicOrganizations(): Promise<PublicOrganizationProfile[]> {
  const data = await apiFetch<{ organizations: PublicOrganizationProfile[] }>('/api/public/organizations');
  return data.organizations;
}

export async function fetchPublicCamps(): Promise<PublicCampSummary[]> {
  const data = await apiFetch<{ camps: PublicCampSummary[] }>('/api/public/camps');
  return data.camps;
}

// Organization owner workspace
export async function fetchMyOrgWorkspace(token: string): Promise<{
  organizations: OrganizationRecord[];
  camps: BloodCampRecord[];
  notifications: OrgNotification[];
  auditLogs: AuditLogEntry[];
}> {
  return apiFetch('/api/orgs/mine', {}, token);
}

export async function createOrganizationApi(token: string, payload: CreateOrgInput): Promise<OrganizationRecord> {
  const data = await apiFetch<{ organization: OrganizationRecord }>(
    '/api/orgs',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return data.organization;
}

export async function uploadOrganizationDocApi(
  token: string,
  orgId: string,
  payload: {
    category: DocumentCategory;
    isSamplePrototypeDoc?: boolean;
    originalName?: string;
    mimeType?: string;
    base64Data?: string;
    expiresAt?: string;
  }
): Promise<{ document: OrgDocumentMeta; organization: OrganizationRecord }> {
  return apiFetch(`/api/orgs/${encodeURIComponent(orgId)}/documents`, { method: 'POST', body: JSON.stringify(payload) }, token);
}

export async function deleteOrganizationDocApi(
  token: string,
  orgId: string,
  docId: string
): Promise<OrganizationRecord> {
  const data = await apiFetch<{ organization: OrganizationRecord }>(
    `/api/orgs/${encodeURIComponent(orgId)}/documents/${encodeURIComponent(docId)}`,
    { method: 'DELETE' },
    token
  );
  return data.organization;
}

export async function submitOrganizationApplicationApi(token: string, orgId: string): Promise<OrganizationRecord> {
  const data = await apiFetch<{ organization: OrganizationRecord }>(
    `/api/orgs/${encodeURIComponent(orgId)}/submit`,
    { method: 'POST' },
    token
  );
  return data.organization;
}

export async function markOrgNotificationsReadApi(token: string, orgId: string): Promise<void> {
  await apiFetch(`/api/orgs/${encodeURIComponent(orgId)}/notifications/read`, { method: 'POST' }, token);
}

export async function createBloodCampApi(
  token: string,
  orgId: string,
  payload: CreateCampInput
): Promise<BloodCampRecord> {
  const data = await apiFetch<{ camp: BloodCampRecord }>(
    `/api/orgs/${encodeURIComponent(orgId)}/camps`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return data.camp;
}

export async function submitBloodCampApi(token: string, campId: string): Promise<BloodCampRecord> {
  const data = await apiFetch<{ camp: BloodCampRecord }>(
    `/api/camps/${encodeURIComponent(campId)}/submit`,
    { method: 'POST' },
    token
  );
  return data.camp;
}

export async function cancelBloodCampApi(token: string, campId: string): Promise<BloodCampRecord> {
  const data = await apiFetch<{ camp: BloodCampRecord }>(
    `/api/camps/${encodeURIComponent(campId)}/cancel`,
    { method: 'POST' },
    token
  );
  return data.camp;
}

export async function getSignedDocumentUrlApi(
  token: string,
  docId: string
): Promise<{ url: string; expiresAt: string }> {
  return apiFetch(`/api/documents/signed/${encodeURIComponent(docId)}`, {}, token);
}

// Trust Reviewer Oversight endpoints (strictly server-enforced role === 'TRUST_REVIEWER')
export async function fetchAdminOverviewApi(token: string): Promise<{
  hospitals: HospitalRecord[];
  organizations: OrganizationRecord[];
  camps: BloodCampRecord[];
  auditLogs: AuditLogEntry[];
  migrationReport: MigrationReportSummary | null;
}> {
  return apiFetch('/api/admin/overview', {}, token);
}

export async function adminHospitalDecisionApi(
  token: string,
  hospitalId: string,
  payload: { status: HospitalStatus; reason?: string; reviewNote?: string }
): Promise<{
  hospital: HospitalRecord;
  activationToken?: string;
  activationInvitation?: { id: string; tokenPreview: string; recipientEmail: string };
}> {
  return apiFetch(
    `/api/admin/hospitals/${encodeURIComponent(hospitalId)}/decision`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function fetchMigrationReviewApi(token: string): Promise<{
  flaggedRequests: EmergencyRequest[];
  migrationReport: MigrationReportSummary | null;
}> {
  return apiFetch('/api/admin/migration-review', {}, token);
}

export async function resolveMigrationRequestApi(
  token: string,
  requestId: string,
  payload: { resolution: 'assign_hospital' | 'reject_legacy'; hospitalId?: string; note?: string }
): Promise<{ request: EmergencyRequest }> {
  return apiFetch(
    `/api/admin/migration-review/${encodeURIComponent(requestId)}/resolve`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function adminOrgDecisionApi(
  token: string,
  orgId: string,
  payload: { status: OrganizationStatus; reason?: string; reviewNote?: string }
): Promise<OrganizationRecord> {
  const data = await apiFetch<{ organization: OrganizationRecord }>(
    `/api/admin/orgs/${encodeURIComponent(orgId)}/decision`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return data.organization;
}

export async function adminCampDecisionApi(
  token: string,
  campId: string,
  payload: { status: CampStatus; reason?: string; reviewNote?: string }
): Promise<BloodCampRecord> {
  const data = await apiFetch<{ camp: BloodCampRecord }>(
    `/api/admin/camps/${encodeURIComponent(campId)}/decision`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return data.camp;
}

export async function adminFlagCampApi(
  token: string,
  campId: string,
  flagged: boolean,
  reason?: string
): Promise<BloodCampRecord> {
  const data = await apiFetch<{ camp: BloodCampRecord }>(
    `/api/admin/camps/${encodeURIComponent(campId)}/flag`,
    { method: 'POST', body: JSON.stringify({ flagged, reason }) },
    token
  );
  return data.camp;
}

// Trust Reviewer Synthetic Dataset & Environment Control APIs
export interface SeedDatasetConfigInput {
  donorsCount?: number;
  requestsCount?: number;
  orgsCount?: number;
  campsCount?: number;
  seed?: number;
  force?: boolean;
  bloodGroupWeights?: Partial<Record<'O-' | 'O+' | 'A-' | 'A+' | 'B-' | 'B+' | 'AB-' | 'AB+', number>>;
}

export async function fetchAdminSyntheticStatusApi(token: string) {
  return apiFetch<import('../types/blood').PlatformStatsSummary>('/api/admin/synthetic/status', {}, token);
}

export async function seedAdminSyntheticApi(token: string, config: SeedDatasetConfigInput = {}) {
  return apiFetch<{
    seeded: boolean;
    skippedExisting: boolean;
    counts: { donors: number; requests: number; organizations: number; camps: number };
    summary: import('../types/blood').PlatformStatsSummary;
  }>('/api/admin/synthetic/seed', { method: 'POST', body: JSON.stringify(config) }, token);
}

export async function regenerateAdminSyntheticApi(token: string, config: SeedDatasetConfigInput = {}) {
  return apiFetch<{
    seeded: boolean;
    skippedExisting: boolean;
    counts: { donors: number; requests: number; organizations: number; camps: number };
    summary: import('../types/blood').PlatformStatsSummary;
  }>('/api/admin/synthetic/regenerate', { method: 'POST', body: JSON.stringify(config) }, token);
}

export async function clearAdminSyntheticApi(token: string) {
  return apiFetch<{
    cleared: boolean;
    preservedRealDonors: number;
    summary: import('../types/blood').PlatformStatsSummary;
  }>('/api/admin/synthetic/clear', { method: 'POST' }, token);
}

export async function setDemoEnvironmentApi(token: string, demoEnvironmentEnabled: boolean) {
  return apiFetch<{
    demoEnvironmentEnabled: boolean;
    summary: import('../types/blood').PlatformStatsSummary;
  }>(
    '/api/admin/synthetic/environment',
    { method: 'PATCH', body: JSON.stringify({ demoEnvironmentEnabled }) },
    token
  );
}

export interface PublicOrgApplicationItem {
  id: string;
  applicantEmail: string;
  applicantName: string;
  officialName: string;
  organizationType: OrganizationType;
  registrationNumber: string;
  yearOfEstablishment: number;
  officialEmail: string;
  officialPhone: string;
  registeredAddress: string;
  city: string;
  state: string;
  pinCode: string;
  representative: {
    fullName: string;
    designation: string;
    officialEmail: string;
    contactNumber: string;
    authorizationLetterRef: string;
  };
  documents: { id: string; category: string; title: string; fileName: string; uploadedAt: string }[];
  status: 'PendingReview' | 'UnderClarification' | 'Approved' | 'Rejected';
  submittedAt: string;
  reviewNotes?: string;
  reviewedAt?: string;
}

export async function fetchAdminOrgApplicationsApi(token: string): Promise<PublicOrgApplicationItem[]> {
  const data = await apiFetch<{ applications: PublicOrgApplicationItem[] }>('/api/admin/org-applications', {}, token);
  return data.applications;
}

export async function adminOrgApplicationDecisionApi(
  token: string,
  appId: string,
  payload: { status: 'Approved' | 'Rejected' | 'UnderClarification'; reviewNotes?: string }
): Promise<{ application: PublicOrgApplicationItem; organization?: OrganizationRecord }> {
  return apiFetch(`/api/admin/org-applications/${encodeURIComponent(appId)}/decision`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }, token);
}
