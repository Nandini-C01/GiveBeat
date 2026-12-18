import type {
  InstitutionalActivationInvitation,
  TrustAssessmentRecord,
  TrustAuditLedgerEntry,
  TrustEngineOverviewDTO,
  TrustEntityType,
  TrustRiskAlert,
} from '../types/trustEngine';

async function trustFetchJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchTrustEngineOverviewApi(token: string): Promise<TrustEngineOverviewDTO> {
  return trustFetchJson<TrustEngineOverviewDTO>('/api/admin/trust-engine/overview', token);
}

export async function runTrustEngineEvaluationApi(
  token: string,
  entityType: Exclude<TrustEntityType, 'account_activity'>,
  entityId: string,
  options?: { runAi?: boolean; applyStateTransitions?: boolean }
): Promise<{
  assessment: TrustAssessmentRecord;
  activationInvitation?: InstitutionalActivationInvitation;
  overview: TrustEngineOverviewDTO;
}> {
  return trustFetchJson(
    `/api/admin/trust-engine/evaluate/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        runAi: options?.runAi !== false,
        applyStateTransitions: options?.applyStateTransitions !== false,
      }),
    }
  );
}

export async function resolveTrustAlertApi(
  token: string,
  alertId: string,
  status: 'acknowledged' | 'resolved' | 'dismissed',
  resolutionNote?: string
): Promise<{ alert: TrustRiskAlert; overview: TrustEngineOverviewDTO }> {
  return trustFetchJson(`/api/admin/trust-engine/alerts/${encodeURIComponent(alertId)}/resolve`, token, {
    method: 'POST',
    body: JSON.stringify({ status, resolutionNote }),
  });
}

export async function fetchTrustAuditLedgerApi(token: string): Promise<{
  policyVersion: string;
  integrity: {
    chainValid: boolean;
    totalEntries: number;
    brokenAtSeq?: number;
    reason?: string;
    latestHashPrefix: string;
  };
  entries: TrustAuditLedgerEntry[];
}> {
  return trustFetchJson('/api/admin/trust-engine/ledger', token);
}

export async function verifyTrustLedgerIntegrityApi(token: string): Promise<{
  chainValid: boolean;
  totalEntries: number;
  brokenAtSeq?: number;
  reason?: string;
  latestHashPrefix: string;
}> {
  return trustFetchJson('/api/admin/trust-engine/ledger/verify', token);
}

export async function fetchMyOrgInvitationsApi(token: string): Promise<{
  invitations: InstitutionalActivationInvitation[];
}> {
  return trustFetchJson('/api/orgs/invitations/mine', token);
}

export async function acceptOrgInvitationApi(
  token: string,
  invitationToken: string
): Promise<{ invitation: InstitutionalActivationInvitation; organization?: unknown }> {
  return trustFetchJson('/api/orgs/invitations/accept', token, {
    method: 'POST',
    body: JSON.stringify({ activationToken: invitationToken }),
  });
}
