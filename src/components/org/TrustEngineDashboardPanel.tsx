import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  FileSearch,
  Lock,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { BloodCampRecord, OrganizationRecord } from '../../types/organization';
import type { HospitalRecord } from '../../types/hospital';
import type { EmergencyRequest } from '../../types/blood';
import type {
  TrustAssessmentRecord,
  TrustAuditLedgerEntry,
  TrustDecisionOutcome,
  TrustEngineOverviewDTO,
  TrustEntityType,
} from '../../types/trustEngine';
import {
  fetchTrustAuditLedgerApi,
  fetchTrustEngineOverviewApi,
  resolveTrustAlertApi,
  runTrustEngineEvaluationApi,
  verifyTrustLedgerIntegrityApi,
} from '../../services/trustEngineApi';
import { formatDateTimeIST } from '../../utils/indiaFormat';

interface TrustEngineDashboardPanelProps {
  token: string;
  hospitals?: HospitalRecord[];
  organizations: OrganizationRecord[];
  camps: BloodCampRecord[];
  requests: EmergencyRequest[];
  onParentReload?: () => Promise<void>;
}

const DECISION_STYLE: Record<TrustDecisionOutcome, { label: string; cls: string }> = {
  VERIFIED_AUTO_APPROVED: {
    label: 'Verified · Automated Approval',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  NEEDS_CORRECTION: {
    label: 'Needs Correction',
    cls: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  UNDER_REVIEW: {
    label: 'Under Review (Human Escalation)',
    cls: 'text-slate-700 bg-slate-100 border-slate-300',
  },
  REJECTED: {
    label: 'Rejected',
    cls: 'text-red-700 bg-red-50 border-red-200',
  },
};

export const TrustEngineDashboardPanel: React.FC<TrustEngineDashboardPanelProps> = ({
  token,
  hospitals = [],
  organizations,
  camps,
  requests,
  onParentReload,
}) => {
  const [overview, setOverview] = useState<TrustEngineOverviewDTO | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<TrustAuditLedgerEntry[]>([]);
  const [ledgerIntegrity, setLedgerIntegrity] = useState<{
    chainValid: boolean;
    totalEntries: number;
    brokenAtSeq?: number;
    reason?: string;
    latestHashPrefix: string;
  } | null>(null);

  const [subView, setSubView] = useState<'assessments' | 'alerts' | 'ledger' | 'invitations' | 'health'>('assessments');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>('');
  const [alertNotes, setAlertNotes] = useState<Record<string, string>>({});

  // Manual Trust Engine evaluation runner state
  const [evalEntityType, setEvalEntityType] = useState<Exclude<TrustEntityType, 'account_activity'>>('organization');
  const [evalEntityId, setEvalEntityId] = useState<string>(organizations[0]?.id || '');

  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, ledger] = await Promise.all([
        fetchTrustEngineOverviewApi(token),
        fetchTrustAuditLedgerApi(token),
      ]);
      setOverview(ov);
      setLedgerEntries(ledger.entries);
      setLedgerIntegrity(ledger.integrity);
      if (!selectedAssessmentId && ov.assessments.length > 0) {
        setSelectedAssessmentId(ov.assessments[0].verificationId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Trust Engine telemetry.');
    } finally {
      setLoading(false);
    }
  }, [token, selectedAssessmentId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Keep entity dropdown synchronized when switching target entity type
  useEffect(() => {
    if (evalEntityType === 'hospital') {
      setEvalEntityId(hospitals[0]?.id || '');
    } else if (evalEntityType === 'organization') {
      setEvalEntityId(organizations[0]?.id || '');
    } else if (evalEntityType === 'blood_camp') {
      setEvalEntityId(camps[0]?.id || '');
    } else if (evalEntityType === 'blood_request') {
      setEvalEntityId(requests.find((r) => !r.isSynthetic)?.id || requests[0]?.id || '');
    } else {
      setEvalEntityId('');
    }
  }, [evalEntityType, hospitals, organizations, camps, requests]);

  const handleRunManualEval = async () => {
    if (!evalEntityId.trim()) {
      setError('Select or enter a target entity ID to evaluate.');
      return;
    }
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runTrustEngineEvaluationApi(token, evalEntityType, evalEntityId.trim(), {
        runAi: true,
        applyStateTransitions: true,
      });
      setOverview(res.overview);
      setSelectedAssessmentId(res.assessment.verificationId);
      const ledger = await fetchTrustAuditLedgerApi(token);
      setLedgerEntries(ledger.entries);
      setLedgerIntegrity(ledger.integrity);
      if (onParentReload) await onParentReload();
      setNotice(
        `Trust Engine ${res.assessment.verificationId} completed -> ${res.assessment.decisionLabel}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleVerifyIntegrity = async () => {
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      const result = await verifyTrustLedgerIntegrityApi(token);
      setLedgerIntegrity(result);
      setNotice(
        result.chainValid
          ? `Cryptographic SHA-256 chain verified intact (${result.totalEntries} entries, head ${result.latestHashPrefix}).`
          : `Integrity mismatch detected at sequence #${result.brokenAtSeq}: ${result.reason}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Integrity verification failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleResolveAlert = async (
    alertId: string,
    status: 'acknowledged' | 'resolved' | 'dismissed'
  ) => {
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resolveTrustAlertApi(token, alertId, status, alertNotes[alertId]);
      setOverview(res.overview);
      const ledger = await fetchTrustAuditLedgerApi(token);
      setLedgerEntries(ledger.entries);
      setLedgerIntegrity(ledger.integrity);
      setNotice(`Alert ${res.alert.code} marked as ${status} and recorded in the audit ledger.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update risk alert.');
    } finally {
      setBusyAction(false);
    }
  };

  const selectedAssessment: TrustAssessmentRecord | null =
    overview?.assessments.find((a) => a.verificationId === selectedAssessmentId) ||
    overview?.assessments[0] ||
    null;

  const metrics = overview?.metrics;

  return (
    <div className="gb-trust-engine space-y-5 text-xs">
      {/* Restricted Access Governance Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-slate-500">
            <Lock className="w-3.5 h-3.5 text-slate-700" />
            <span className="font-bold uppercase tracking-wider text-slate-700">
              Give Beat Trust Engine · Restricted Compliance Console
            </span>
            <span>·</span>
            <span className="font-mono text-slate-600">
              Policy {overview?.policyVersion || 'GB-TRUST-2026.1'}
            </span>
          </div>
          <p className="text-slate-600 max-w-3xl">
            AI findings are strictly advisory. Automated approval occurs only when all deterministic compliance rules, required document evidence, authorized signatory checks, and independent registry validations pass with zero unresolved fraud alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading || busyAction}
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Telemetry</span>
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={handleVerifyIntegrity}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Verify Audit Chain</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-xl">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl font-semibold">
          {notice}
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {[
          { label: 'Processed', val: metrics?.totalProcessed ?? 0, tone: 'text-slate-900' },
          { label: 'Auto-Approved', val: metrics?.automatedApprovals ?? 0, tone: 'text-emerald-700' },
          { label: 'Pending Queue', val: metrics?.pending ?? 0, tone: 'text-amber-700' },
          { label: 'Needs Fix', val: metrics?.needsCorrection ?? 0, tone: 'text-amber-700' },
          { label: 'Escalated', val: metrics?.escalatedUnderReview ?? 0, tone: 'text-slate-800' },
          { label: 'Rejected', val: metrics?.rejected ?? 0, tone: 'text-red-700' },
          { label: 'Open Alerts', val: metrics?.openAlertsCount ?? 0, tone: 'text-red-700' },
          { label: 'Avg Time', val: `${metrics?.averageVerificationTimeMs ?? 0}ms`, tone: 'text-slate-900' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-xl border border-slate-200 p-3">
            <span className="text-[11px] text-slate-500 block">{kpi.label}</span>
            <span className={`text-lg font-extrabold font-mono tabular-nums ${kpi.tone}`}>
              {kpi.val}
            </span>
          </div>
        ))}
      </div>

      {/* External Sources & Live Runner Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="font-bold text-slate-900">External Verification &amp; AI Source Status</h3>
            <span className="font-mono text-[11px] text-slate-500">
              {overview?.sourceAvailability.filter((s) => s.available).length ?? 0}/
              {overview?.sourceAvailability.length ?? 0} Active
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {(overview?.sourceAvailability || []).map((src) => (
              <div key={src.id} className="py-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">{src.name}</div>
                  <div className="text-[11px] text-slate-500">{src.detail}</div>
                </div>
                <span
                  className={`font-mono text-[11px] font-bold shrink-0 ${
                    src.available ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {src.available ? src.mode.toUpperCase() : 'UNAVAILABLE'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Manual Re-Evaluation Runner */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="font-bold text-slate-900">Run Trust Engine Evaluation</h3>
            <p className="text-[11px] text-slate-500">
              Trigger document OCR, registry cross-check, fraud scan, and deterministic policy rules on any entity.
            </p>
          </div>
          <div className="space-y-2.5">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Entity Category</label>
              <select
                value={evalEntityType}
                onChange={(e) =>
                  setEvalEntityType(e.target.value as Exclude<TrustEntityType, 'account_activity'>)
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
              >
                <option value="hospital">Hospital / Licensed Blood Bank</option>
                <option value="organization">Community Organization (NGO / Club / Society)</option>
                <option value="blood_request">Blood Request Dossier</option>
                <option value="blood_camp">Blood Donation Camp</option>
                <option value="org_application">Public Organization Application</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Target Record</label>
              {evalEntityType === 'hospital' && (
                <select
                  value={evalEntityId}
                  onChange={(e) => setEvalEntityId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.officialName} ({h.facilityType} · {h.status})
                    </option>
                  ))}
                </select>
              )}
              {evalEntityType === 'organization' && (
                <select
                  value={evalEntityId}
                  onChange={(e) => setEvalEntityId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {organizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.officialName} ({o.organizationType} · {o.status})
                    </option>
                  ))}
                </select>
              )}
              {evalEntityType === 'blood_camp' && (
                <select
                  value={evalEntityId}
                  onChange={(e) => setEvalEntityId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {camps.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.campName} ({c.status})
                    </option>
                  ))}
                </select>
              )}
              {evalEntityType === 'blood_request' && (
                <select
                  value={evalEntityId}
                  onChange={(e) => setEvalEntityId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                >
                  {requests
                    .filter((r) => !r.isSynthetic)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.requestCode} · {r.hospitalName} ({r.lifecycleStatus})
                      </option>
                    ))}
                </select>
              )}
              {evalEntityType === 'org_application' && (
                <input
                  type="text"
                  value={evalEntityId}
                  onChange={(e) => setEvalEntityId(e.target.value)}
                  placeholder="Enter application ID (e.g. APP-GB-2026-...)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              )}
            </div>
            <button
              type="button"
              disabled={busyAction || !evalEntityId}
              onClick={handleRunManualEval}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>{busyAction ? 'Evaluating Evidence...' : 'Run Trust Verification Now'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          {
            id: 'assessments',
            label: `Trust Assessments (${overview?.assessments.length ?? 0})`,
          },
          {
            id: 'alerts',
            label: `Risk & Fraud Alerts (${metrics?.openAlertsCount ?? 0} Open)`,
          },
          {
            id: 'ledger',
            label: `Tamper-Evident Audit Ledger (${ledgerIntegrity?.totalEntries ?? 0})`,
          },
          {
            id: 'invitations',
            label: `Institutional Invitations (${overview?.invitations.length ?? 0})`,
          },
          {
            id: 'health',
            label: 'Trust Engine Health',
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubView(t.id as typeof subView)}
            className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer ${
              subView === t.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUBVIEW 1: ASSESSMENTS INSPECTOR (4-Way Evidence Separation) */}
      {subView === 'assessments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 font-bold text-slate-900">
              Assessed Entities ({overview?.assessments.length ?? 0})
            </div>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {(overview?.assessments || []).length === 0 ? (
                <div className="p-6 text-center text-slate-500">
                  No Trust Engine evaluations recorded yet. Submit an organization, camp, or blood request, or trigger an evaluation above.
                </div>
              ) : (
                (overview?.assessments || []).map((a) => {
                  const isSel = selectedAssessment?.verificationId === a.verificationId;
                  return (
                    <button
                      key={a.verificationId}
                      type="button"
                      onClick={() => setSelectedAssessmentId(a.verificationId)}
                      className={`w-full text-left p-3.5 space-y-1 cursor-pointer transition-colors ${
                        isSel ? 'bg-red-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-slate-900 truncate">
                          {a.entityName}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {a.processingTimeMs}ms
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <span className="font-mono">{a.verificationId}</span>
                        <span>·</span>
                        <span>{a.entityType}</span>
                        <span>·</span>
                        <span className="font-semibold text-slate-700">{a.decision}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5 space-y-5">
            {!selectedAssessment ? (
              <div className="py-16 text-center text-slate-500">
                Select an assessment to inspect AI findings, independent registry checks, deterministic rules, and human decisions.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono">
                      <span>{selectedAssessment.verificationId}</span>
                      <span>·</span>
                      <span>{selectedAssessment.entityType}</span>
                      <span>·</span>
                      <span>Policy {selectedAssessment.policyVersion}</span>
                      <span>·</span>
                      <span>{formatDateTimeIST(selectedAssessment.evaluatedAt)}</span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900">
                      {selectedAssessment.entityName}
                    </h3>
                    <p className="text-slate-600">{selectedAssessment.explanation}</p>
                  </div>
                  <span
                    className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] shrink-0 ${
                      DECISION_STYLE[selectedAssessment.decision].cls
                    }`}
                  >
                    {selectedAssessment.decisionLabel}
                  </span>
                </div>

                {/* Clearly Separated Section 1: AI-Extracted Findings (Advisory Only) */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <Bot className="w-4 h-4 text-slate-600" />
                    <span>1. AI Document Intelligence Findings (Advisory Only — Not Proof of Authenticity)</span>
                  </div>
                  {selectedAssessment.aiFindings.length === 0 ? (
                    <p className="text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      No binary documents evaluated by Document Intelligence for this dossier.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedAssessment.aiFindings.map((f) => (
                        <div
                          key={f.docId}
                          className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{f.originalName}</span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {f.classifiedType} · Readability: {f.readabilityStatus} · SHA-256 {f.sha256Prefix}…
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-1">
                            <div>
                              <span className="text-slate-400">Extracted Inst:</span>{' '}
                              {f.extractedInstitutionName || '—'}
                            </div>
                            <div>
                              <span className="text-slate-400">Reg / License #:</span>{' '}
                              <span className="font-mono">{f.extractedRegistrationNumber || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Issue / Expiry:</span>{' '}
                              <span className="font-mono">
                                {f.extractedIssueDate || '—'} / {f.extractedExpiryDate || '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">Model:</span>{' '}
                              <span className="font-mono">
                                {f.aiAvailable ? f.aiModel : `Unavailable (${f.aiError || 'fallback'})`}
                              </span>
                            </div>
                          </div>
                          {f.findingsSummary.length > 0 && (
                            <ul className="list-disc pl-4 text-[11px] text-slate-700 space-y-0.5">
                              {f.findingsSummary.map((line, i) => (
                                <li key={i}>{line}</li>
                              ))}
                            </ul>
                          )}
                          <div className="text-[11px] text-amber-800 font-medium">
                            {f.advisoryNotice}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Clearly Separated Section 2: Independent Registry Verification */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <Building2 className="w-4 h-4 text-slate-600" />
                    <span>2. Independent Institutional Registry Cross-Checks</span>
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedAssessment.institutionalChecks.map((chk) => (
                      <div key={chk.registryId} className="p-3 flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-800">
                            {chk.registryName}{' '}
                            <span className="font-mono text-[11px] font-normal text-slate-500">
                              ({chk.registrationNumberChecked || 'N/A'})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">{chk.notes}</div>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-bold shrink-0 ${
                            chk.status === 'verified'
                              ? 'text-emerald-700'
                              : chk.status === 'mismatch' || chk.status === 'expired'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {chk.status.toUpperCase()} ({chk.sourceMode})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Clearly Separated Section 3: Deterministic Policy Rules */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <Scale className="w-4 h-4 text-slate-600" />
                    <span>3. Deterministic Compliance Rules Executed</span>
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedAssessment.rulesExecuted.map((rule) => (
                      <div key={rule.ruleId} className="p-3 flex items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                            {rule.passed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            )}
                            <span>{rule.ruleName}</span>
                            <span className="font-mono text-[11px] text-slate-400">
                              [{rule.ruleId}]
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 pl-5 mt-0.5">{rule.detail}</div>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-bold shrink-0 ${
                            rule.passed ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {rule.passed ? 'PASS' : rule.blocking ? 'FAIL (BLOCK)' : 'WARN'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Clearly Separated Section 4: Human Review Decisions & Overrides */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <FileSearch className="w-4 h-4 text-slate-600" />
                    <span>4. Human Administrator Review &amp; Subsequent Corrections</span>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5 text-[11px]">
                    <div>
                      <span className="text-slate-500">Human Reviewer Required:</span>{' '}
                      <strong className="text-slate-800">
                        {selectedAssessment.humanReviewerRequired ? 'Yes' : 'No (Auto-Cleared)'}
                      </strong>
                    </div>
                    {selectedAssessment.humanReviewerIdentity && (
                      <div>
                        <span className="text-slate-500">Last Human Decision:</span>{' '}
                        <strong className="text-slate-900">
                          {selectedAssessment.humanDecisionOverride}
                        </strong>{' '}
                        by {selectedAssessment.humanReviewerIdentity} (
                        {selectedAssessment.humanReviewedAt
                          ? formatDateTimeIST(selectedAssessment.humanReviewedAt)
                          : '—'}
                        )
                      </div>
                    )}
                    {selectedAssessment.subsequentCorrections.length > 0 && (
                      <ul className="list-disc pl-4 text-slate-700 pt-1">
                        {selectedAssessment.subsequentCorrections.map((c, idx) => (
                          <li key={idx}>
                            <span className="font-mono text-slate-500">
                              {formatDateTimeIST(c.timestamp)}
                            </span>{' '}
                            · {c.actorId}: {c.summary}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 2: RISK & FRAUD ALERTS QUEUE */}
      {subView === 'alerts' && (
        <div className="space-y-3">
          {(overview?.alerts || []).length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
              No anomaly or fraud risk alerts recorded.
            </div>
          ) : (
            (overview?.alerts || []).map((alert) => (
              <div
                key={alert.id}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`font-mono font-bold uppercase ${
                          alert.severity === 'critical' || alert.severity === 'high'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {alert.severity} RISK
                      </span>
                      <span>·</span>
                      <span className="font-mono text-slate-600">{alert.code}</span>
                      <span>·</span>
                      <span className="font-semibold text-slate-800">{alert.entityName}</span>
                      <span>·</span>
                      <span className="font-mono text-slate-500">
                        {formatDateTimeIST(alert.timestamp)}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{alert.indicator}</span>
                    </h4>
                  </div>

                  <span
                    className={`font-mono text-[11px] font-bold uppercase ${
                      alert.status === 'open' ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {alert.status}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-[11px]">
                  <div>
                    <strong className="text-slate-800">Evidence:</strong> {alert.evidence}
                  </div>
                  <div>
                    <strong className="text-slate-800">Recommended Action:</strong>{' '}
                    {alert.recommendedAction}
                  </div>
                  {alert.resolutionNote && (
                    <div className="text-emerald-800 pt-1">
                      <strong>Resolution ({alert.resolvedBy}):</strong> {alert.resolutionNote}
                    </div>
                  )}
                </div>

                {alert.status === 'open' && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <input
                      type="text"
                      value={alertNotes[alert.id] || ''}
                      onChange={(e) =>
                        setAlertNotes((p) => ({ ...p, [alert.id]: e.target.value }))
                      }
                      placeholder="Reviewer resolution note (recorded in audit ledger)..."
                      className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleResolveAlert(alert.id, 'acknowledged')}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg cursor-pointer"
                      >
                        Acknowledge
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleResolveAlert(alert.id, 'resolved')}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleResolveAlert(alert.id, 'dismissed')}
                        className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold rounded-lg cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SUBVIEW 3: TAMPER-EVIDENT AUDIT LEDGER */}
      {subView === 'ledger' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900">
                Cryptographic SHA-256 Hash-Chained Audit Ledger
              </h3>
              <p className="text-[11px] text-slate-500">
                Every verification check, external source status, policy rule execution, document hash, and human override is linked sequentially.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              {ledgerIntegrity?.chainValid ? (
                <span className="text-emerald-700 font-bold flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" />
                  CHAIN INTACT ({ledgerIntegrity.totalEntries} entries · {ledgerIntegrity.latestHashPrefix}…)
                </span>
              ) : (
                <span className="text-red-700 font-bold flex items-center gap-1">
                  <ShieldAlert className="w-4 h-4" />
                  TAMPER ALERT AT #{ledgerIntegrity?.brokenAtSeq}
                </span>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {ledgerEntries.map((entry) => (
              <div key={`${entry.seq}-${entry.entryHash}`} className="py-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">#{entry.seq}</span>
                    <span className="font-mono text-slate-700">{entry.verificationId}</span>
                    <span>·</span>
                    <span className="font-semibold text-slate-800">{entry.entityName}</span>
                    <span>·</span>
                    <span className="font-mono text-[11px] text-slate-600">{entry.decision}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {formatDateTimeIST(entry.timestamp)}
                  </span>
                </div>
                <p className="text-slate-600 text-[11px]">{entry.explanation}</p>
                <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-slate-400">
                  <span>policy:{entry.policyVersion}</span>
                  <span>model:{entry.aiModel}</span>
                  {entry.reviewerIdentity && <span>reviewer:{entry.reviewerIdentity}</span>}
                  <span>prev:{entry.prevHash.slice(0, 12)}</span>
                  <span className="text-slate-600">hash:{entry.entryHash.slice(0, 16)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBVIEW 4: INSTITUTIONAL ACTIVATION INVITATIONS */}
      {subView === 'invitations' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="font-bold text-slate-900">
              Post-Approval Institutional Activation Invitations
            </h3>
            <p className="text-[11px] text-slate-500">
              Generated strictly after an institution reaches Approved status. Raw activation tokens are stored hashed (SHA-256) and verified upon representative acceptance.
            </p>
          </div>
          {(overview?.invitations || []).length === 0 ? (
            <div className="py-8 text-center text-slate-500">
              No institutional activation invitations issued yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {(overview?.invitations || []).map((inv) => (
                <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      {inv.orgName}{' '}
                      <span className="font-normal text-slate-500">({inv.organizationType})</span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {inv.recipientName} ({inv.recipientEmail}) · Preview: {inv.tokenPreview}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px]">
                    <span
                      className={`font-bold uppercase ${
                        inv.status === 'accepted'
                          ? 'text-emerald-700'
                          : inv.status === 'pending'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      {inv.status}
                    </span>
                    <div className="text-slate-400">
                      <Clock className="w-3 h-3 inline mr-1" />
                      Exp {formatDateTimeIST(inv.expiresAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subView === 'health' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Trust Engine Operational Health</h3>
              <p className="text-xs text-slate-500">
                Real-time status of automated verification, audit ledger integrity, and escalation queues.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
              Backend Rules Active
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
              <div className="text-xs font-bold text-slate-700">Audit Ledger Integrity</div>
              <div className={`text-sm font-extrabold ${ledgerIntegrity?.chainValid ? 'text-emerald-700' : 'text-red-700'}`}>
                {ledgerIntegrity ? (ledgerIntegrity.chainValid ? 'Verified (Chain Intact)' : 'Integrity Warning') : 'Checking...'}
              </div>
              <div className="text-[11px] text-slate-500">
                {ledgerIntegrity?.totalEntries ?? 0} immutable entries
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
              <div className="text-xs font-bold text-slate-700">Human Escalation Queue</div>
              <div className="text-sm font-extrabold text-slate-900">
                {overview?.assessments.filter((a) => a.decision === 'UNDER_REVIEW' || a.decision === 'NEEDS_CORRECTION').length ?? 0} Case(s)
              </div>
              <div className="text-[11px] text-slate-500">
                Uncertain or incomplete cases are never auto-approved
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
              <div className="text-xs font-bold text-slate-700">Open Security Alerts</div>
              <div className="text-sm font-extrabold text-slate-900">
                {overview?.alerts.filter((a) => a.status === 'open').length ?? 0} Active Alert(s)
              </div>
              <div className="text-[11px] text-slate-500">
                Monitored by GiveBeat Trust Engine
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
