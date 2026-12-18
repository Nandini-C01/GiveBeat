import {
  AdvisoryAiReviewResult,
  BloodComponent,
  BloodType,
  EmergencyRequest,
  RequestDocCategory,
  RequestDocumentMeta,
  UrgencyLevel,
  VerificationMethod,
} from '../types/blood';
import {
  AuthorizedRepresentative,
  OrganizationRecord,
} from '../types/organization';

export interface ApprovedHospitalSummary {
  id: string;
  officialName: string;
  organizationType: string;
  facilityType?: string;
  hasInHouseBloodBank?: boolean;
  city: string;
  district?: string;
  state: string;
  area?: string;
  pinCode: string;
  officialPhone: string;
  emergencyDeskPhone?: string;
  registeredAddress: string;
  bloodBankLicenseNumber?: string;
  participatingBloodBankName?: string;
  participatingBloodBankLicense?: string;
}

export interface CreateStructuredRequestInput {
  patientName: string;
  requesterName?: string;
  requesterRelation?: EmergencyRequest['requesterRelation'];
  department?: string;
  bloodTypeNeeded: BloodType;
  componentNeeded: BloodComponent;
  unitsNeeded: number;
  hospitalId?: string;
  hospitalOrgId?: string;
  hospitalName: string;
  hospitalAddress: string;
  hospitalContact: string;
  country?: string;
  state?: string;
  district?: string;
  city: string;
  area?: string;
  pinCode?: string;
  latitude: number;
  longitude: number;
  urgency: UrgencyLevel;
  caseType: EmergencyRequest['caseType'];
  contactPerson: string;
  contactPhone: string;
  requisitionRef?: string;
  notes?: string;
  requiredBy: string;
  saveAsDraft?: boolean;
  confirmInstitutionally?: boolean;
  dataSource?: 'demo' | 'live';
}

async function reqApiFetch<T>(url: string, options: RequestInit = {}, token?: string | null): Promise<T> {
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

export async function fetchApprovedHospitalsApi(token?: string | null): Promise<ApprovedHospitalSummary[]> {
  if (!token) return [];
  const data = await reqApiFetch<{ institutions: ApprovedHospitalSummary[] }>(
    '/api/orgs/hospitals/approved',
    {},
    token
  );
  return data.institutions || [];
}

export async function fetchMyRequestsApi(token: string): Promise<EmergencyRequest[]> {
  const data = await reqApiFetch<{ requests: EmergencyRequest[] }>('/api/requests/my', {}, token);
  return data.requests || [];
}

export async function fetchRequestDossierApi(token: string, requestId: string): Promise<EmergencyRequest> {
  const data = await reqApiFetch<{ request: EmergencyRequest }>(
    `/api/requests/${encodeURIComponent(requestId)}`,
    {},
    token
  );
  return data.request;
}

export async function createAuthenticatedRequestApi(
  token: string,
  payload: CreateStructuredRequestInput
): Promise<{
  request: EmergencyRequest;
}> {
  return reqApiFetch('/api/requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, token);
}

export async function updateMyRequestApi(
  token: string,
  requestId: string,
  updates: Partial<CreateStructuredRequestInput>
): Promise<{
  request: EmergencyRequest;
  triggeredReEvaluation: boolean;
}> {
  return reqApiFetch(`/api/requests/${encodeURIComponent(requestId)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  }, token);
}

export async function submitMyRequestApi(
  token: string,
  requestId: string,
  notes?: string
): Promise<EmergencyRequest> {
  const data = await reqApiFetch<{ request: EmergencyRequest }>(
    `/api/requests/${encodeURIComponent(requestId)}/submit`,
    { method: 'POST', body: JSON.stringify({ notes }) },
    token
  );
  return data.request;
}

export async function cancelMyRequestApi(
  token: string,
  requestId: string,
  reason?: string
): Promise<EmergencyRequest> {
  const data = await reqApiFetch<{ request: EmergencyRequest }>(
    `/api/requests/${encodeURIComponent(requestId)}/cancel`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    token
  );
  return data.request;
}

export async function appealRequestApi(
  token: string,
  requestId: string,
  payload: { reason: string; additionalContext?: string }
): Promise<EmergencyRequest> {
  const data = await reqApiFetch<{ request: EmergencyRequest }>(
    `/api/requests/${encodeURIComponent(requestId)}/appeal`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return data.request;
}

export async function uploadRequestDocApi(
  token: string,
  requestId: string,
  payload: {
    category: RequestDocCategory;
    isSamplePrototypeDoc?: boolean;
    originalName?: string;
    mimeType?: string;
    base64Data?: string;
  }
): Promise<{ document: RequestDocumentMeta; request: EmergencyRequest }> {
  return reqApiFetch(
    `/api/requests/${encodeURIComponent(requestId)}/documents`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function deleteRequestDocApi(
  token: string,
  requestId: string,
  docId: string
): Promise<EmergencyRequest> {
  const data = await reqApiFetch<{ request: EmergencyRequest }>(
    `/api/requests/${encodeURIComponent(requestId)}/documents/${encodeURIComponent(docId)}`,
    { method: 'DELETE' },
    token
  );
  return data.request;
}

export async function getSignedRequestDocUrlApi(
  token: string,
  requestId: string,
  docId: string
): Promise<{ url: string; expiresAt: string }> {
  return reqApiFetch(
    `/api/requests/${encodeURIComponent(requestId)}/documents/${encodeURIComponent(docId)}/signed`,
    {},
    token
  );
}

// Hospital / Licensed Blood Bank Institutional Endpoints
export async function fetchHospitalIncomingRequestsApi(
  token: string
): Promise<{ requests: EmergencyRequest[] }> {
  return reqApiFetch('/api/hospital/requests', {}, token);
}

export async function hospitalRequestActionApi(
  token: string,
  requestId: string,
  payload: {
    action: 'confirm' | 'decline';
    institutionalReference?: string;
    notes?: string;
  }
): Promise<{ request: EmergencyRequest; notifiedDonors?: number }> {
  return reqApiFetch(
    `/api/hospital/requests/${encodeURIComponent(requestId)}/confirm`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function addOrgRepresentativeApi(
  token: string,
  orgId: string,
  payload: AuthorizedRepresentative
): Promise<OrganizationRecord> {
  const data = await reqApiFetch<{ organization: OrganizationRecord }>(
    `/api/orgs/${encodeURIComponent(orgId)}/representatives`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return data.organization;
}

export async function removeOrgRepresentativeApi(
  token: string,
  orgId: string,
  email: string
): Promise<OrganizationRecord> {
  const data = await reqApiFetch<{ organization: OrganizationRecord }>(
    `/api/orgs/${encodeURIComponent(orgId)}/representatives/${encodeURIComponent(email)}`,
    { method: 'DELETE' },
    token
  );
  return data.organization;
}

// Trust Reviewer Verification Endpoints
export async function fetchAdminRequestsApi(token: string): Promise<{
  requests: EmergencyRequest[];
  pendingCount: number;
  highRiskCount: number;
  appealsOpenCount: number;
}> {
  const data = await reqApiFetch<{ requests: EmergencyRequest[] }>('/api/admin/requests', {}, token);
  const requests = (data.requests || []).filter((r) => !r.isSynthetic);
  const pendingCount = requests.filter((r) =>
    ['Submitted', 'Under Review', 'Needs Correction'].includes(r.lifecycleStatus || '')
  ).length;
  const highRiskCount = requests.filter(
    (r) =>
      r.flaggedSuspicious ||
      r.riskAnalysis?.riskLevel === 'high' ||
      r.riskAnalysis?.riskLevel === 'medium'
  ).length;
  const appealsOpenCount = requests.filter((r) => r.appeal?.status === 'Pending').length;
  return { requests, pendingCount, highRiskCount, appealsOpenCount };
}

export async function adminRequestDecisionApi(
  token: string,
  requestId: string,
  payload: {
    action:
      | 'approve'
      | 'under_review'
      | 'needs_correction'
      | 'reject'
      | 'suspend'
      | 'escalate'
      | 'clear_flag'
      | 'resolve_appeal';
    verificationMethod?: VerificationMethod;
    institutionalReference?: string;
    callbackVerifiedNumber?: string;
    notes?: string;
    acceptAppeal?: boolean;
  }
): Promise<{ request: EmergencyRequest; notifiedDonors?: number }> {
  return reqApiFetch(
    `/api/admin/requests/${encodeURIComponent(requestId)}/decision`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function adminRequestAiReviewApi(
  token: string,
  requestId: string
): Promise<{ aiAdvisoryReview: AdvisoryAiReviewResult }> {
  return reqApiFetch(
    `/api/admin/requests/${encodeURIComponent(requestId)}/ai-review`,
    { method: 'POST' },
    token
  );
}
