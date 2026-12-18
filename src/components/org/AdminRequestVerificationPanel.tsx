import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileWarning,
  Flag,
  History,
  Lock,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  AdvisoryAiReviewResult,
  EmergencyRequest,
  VerificationMethod,
} from '../../types/blood';
import {
  adminRequestAiReviewApi,
  adminRequestDecisionApi,
  getSignedRequestDocUrlApi,
} from '../../services/requestVerificationApi';
import { formatDateTimeIST } from '../../utils/indiaFormat';

interface AdminRequestVerificationPanelProps {
  token: string;
  requests: EmergencyRequest[];
  pendingCount: number;
  highRiskCount: number;
  appealsOpenCount: number;
  onReload: () => Promise<void>;
}

export const AdminRequestVerificationPanel: React.FC<AdminRequestVerificationPanelProps> = ({
  token,
  requests,
  pendingCount,
  highRiskCount,
  appealsOpenCount,
  onReload,
}) => {
  const [filter, setFilter] = useState<'all' | 'pending' | 'high_risk' | 'appeals' | 'verified'>('all');
  const [selectedId, setSelectedId] = useState<string>(requests[0]?.id || '');
  const [method, setMethod] = useState<VerificationMethod>('document_verification');
  const [requisitionRef, setRequisitionRef] = useState('');
  const [verifiedCallbackNumber, setVerifiedCallbackNumber] = useState('');
  const [reasonNote, setReasonNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiAdvisory, setAiAdvisory] = useState<Record<string, AdvisoryAiReviewResult>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (filter === 'pending') {
        return ['Submitted', 'Under Review', 'Needs Correction'].includes(r.lifecycleStatus || '');
      }
      if (filter === 'high_risk') {
        return (
          r.flaggedSuspicious ||
          r.riskAnalysis?.riskLevel === 'high' ||
          r.riskAnalysis?.riskLevel === 'medium'
        );
      }
      if (filter === 'appeals') {
        return r.appeal?.status === 'Pending';
      }
      if (filter === 'verified') {
        return r.verificationStatus === 'verified';
      }
      return true;
    });
  }, [requests, filter]);

  const activeReq =
    filteredRequests.find((r) => r.id === selectedId) ||
    filteredRequests[0] ||
    requests.find((r) => r.id === selectedId) ||
    requests[0] ||
    null;

  const runDecision = async (
    action: Parameters<typeof adminRequestDecisionApi>[2]['action'],
    extra: Partial<Parameters<typeof adminRequestDecisionApi>[2]> = {}
  ) => {
    if (!activeReq) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await adminRequestDecisionApi(token, activeReq.id, {
        action,
        verificationMethod: method,
        institutionalReference: requisitionRef.trim() || activeReq.requisitionRef || undefined,
        callbackVerifiedNumber: verifiedCallbackNumber.trim() || undefined,
        notes: reasonNote.trim() || undefined,
        ...extra,
      });
      setReasonNote('');
      await onReload();
      setNotice(
        action === 'approve'
          ? `Approved ${res.request.requestCode}. Triggered ${res.notifiedDonors ?? 0} compatible donor notification(s).`
          : `Updated ${res.request.requestCode} (${res.request.lifecycleStatus || action}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply verification decision.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunAdvisoryAi = async () => {
    if (!activeReq) return;
    setAiBusy(true);
    setError(null);
    try {
      const { aiAdvisoryReview } = await adminRequestAiReviewApi(token, activeReq.id);
      setAiAdvisory((prev) => ({ ...prev, [activeReq.id]: aiAdvisoryReview }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Advisory AI check unavailable.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleOpenSignedDoc = async (docId: string) => {
    if (!activeReq) return;
    setError(null);
    try {
      const { url } = await getSignedRequestDocUrlApi(token, activeReq.id, docId);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open signed document.');
    }
  };

  return (
    <div className="gb-trust-panel space-y-4 text-xs">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-slate-500 font-semibold block">Pending Verification</span>
          <span className="text-2xl font-extrabold font-mono text-amber-700 tabular-nums mt-1 block">
            {pendingCount}
          </span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-slate-500 font-semibold block">Risk / Duplicate Flags</span>
          <span className="text-2xl font-extrabold font-mono text-red-700 tabular-nums mt-1 block">
            {highRiskCount}
          </span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-slate-500 font-semibold block">Open Manual Appeals</span>
          <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums mt-1 block">
            {appealsOpenCount}
          </span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-slate-500 font-semibold block">Total Real Requests</span>
          <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums mt-1 block">
            {requests.length}
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-xl border border-slate-200">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All (${requests.length})` },
            { id: 'pending', label: `Pending Review (${pendingCount})` },
            { id: 'high_risk', label: `Risk / Flagged (${highRiskCount})` },
            { id: 'appeals', label: `Appeals (${appealsOpenCount})` },
            { id: 'verified', label: 'Verified' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id as typeof filter)}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                filter === item.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onReload}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Queue</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl font-medium">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl font-semibold">
          {notice}
        </div>
      )}

      {filteredRequests.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
          No blood requests match the selected verification filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Rail */}
          <div className="lg:col-span-5 space-y-2.5">
            {filteredRequests.map((req) => {
              const isSelected = activeReq?.id === req.id;
              const riskLevel = req.riskAnalysis?.riskLevel || 'low';
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(req.id);
                    setRequisitionRef(req.requisitionRef || '');
                    setVerifiedCallbackNumber(
                      req.verificationRecord?.callbackVerifiedNumber || req.hospitalContact || ''
                    );
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'bg-red-50/40 border-red-400'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">{req.requestCode}</span>
                    <div className="flex items-center gap-1.5">
                      {(riskLevel === 'high' || riskLevel === 'medium') && (
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold text-[10px] uppercase ${
                            riskLevel === 'high'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {riskLevel} Risk
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-bold text-[10px] text-slate-800">
                        {req.lifecycleStatus || 'Under Review'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 truncate">{req.patientName}</span>
                    <span className="font-mono font-extrabold text-red-600 text-sm shrink-0">
                      {req.bloodTypeNeeded}
                    </span>
                  </div>
                  <div className="text-slate-600 truncate">
                    {req.hospitalName} · {req.city} · {req.unitsNeeded}u {req.componentNeeded}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono flex items-center justify-between">
                    <span>Account: {req.createdByRole || 'HOSPITAL'}</span>
                    <span>{formatDateTimeIST(req.createdAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Inspector */}
          {activeReq && (
            <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-slate-500">
                    <span className="font-mono font-bold text-slate-900">{activeReq.requestCode}</span>
                    <span>·</span>
                    <span>Submitted {formatDateTimeIST(activeReq.createdAt)}</span>
                    <span>·</span>
                    <span>
                      By {activeReq.requesterName || 'Requester'} ({activeReq.createdByRole || 'HOSPITAL'})
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 mt-1">
                    {activeReq.patientName} · {activeReq.bloodTypeNeeded} ({activeReq.unitsNeeded} units{' '}
                    {activeReq.componentNeeded})
                  </h3>
                  <div className="text-slate-600 mt-0.5">
                    {activeReq.hospitalName}
                    {activeReq.department ? ` · ${activeReq.department}` : ''} · {activeReq.city},{' '}
                    {activeReq.state}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[11px] shrink-0">
                  {activeReq.lifecycleStatus || 'Under Review'}
                </span>
              </div>

              {/* Status Breakdown Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900">Hospital &amp; Contact Verification</div>
                  <div>
                    Hospital Status:{' '}
                    <span className="font-semibold">
                      {activeReq.hospitalVerificationStatus || 'Pending Verification'}
                    </span>
                  </div>
                  <div>
                    Relation: <span className="font-semibold">{activeReq.requesterRelation || 'Unspecified'}</span>
                  </div>
                  <div className="font-mono">
                    Contact: {activeReq.contactPerson} ({activeReq.contactPhone})
                  </div>
                  <div className="font-mono">
                    Expires: {formatDateTimeIST(activeReq.requiredBy)}
                  </div>
                </div>

                {/* Duplicate & Fraud Risk Indicators (Advisory Only) */}
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">Duplicate &amp; Risk Indicators</span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] uppercase ${
                        activeReq.riskAnalysis?.riskLevel === 'high'
                          ? 'bg-red-100 text-red-800'
                          : activeReq.riskAnalysis?.riskLevel === 'medium'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {activeReq.riskAnalysis?.riskLevel || 'low'} ({activeReq.riskAnalysis?.riskScore ?? 0}/100)
                    </span>
                  </div>
                  {(activeReq.riskAnalysis?.flags || []).length === 0 ? (
                    <div className="text-slate-600">No duplicate or anomaly signals detected.</div>
                  ) : (
                    <ul className="space-y-1 text-[11px]">
                      {(activeReq.riskAnalysis?.flags || []).map((flag) => (
                        <li
                          key={flag.code}
                          className={`p-1.5 rounded border ${
                            flag.severity === 'high'
                              ? 'bg-red-50 border-red-200 text-red-900'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <strong>{flag.label}:</strong> {flag.detail}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Confidential Documents */}
              <div className="space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-600" />
                  <span>Confidential Supporting Documents ({activeReq.documents?.length || 0})</span>
                </div>
                {(activeReq.documents || []).length === 0 ? (
                  <p className="text-slate-500">
                    No supporting documents attached by requester yet. Use Authorized Callback or Hospital Confirmation.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(activeReq.documents || []).map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => handleOpenSignedDoc(doc.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg font-semibold text-slate-800 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                        <span>
                          {doc.originalName} ({doc.label})
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Advisory AI Document Review (Strictly Human-Decision Support) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-red-600" />
                      <span>AI-Assisted Authenticity Check (Advisory Only)</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Never diagnoses patients or auto-approves requests. Summarizes consistency cues for human review.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={handleRunAdvisoryAi}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold rounded-lg cursor-pointer shrink-0"
                  >
                    {aiBusy ? 'Analyzing...' : 'Run Advisory Check'}
                  </button>
                </div>

                {(aiAdvisory[activeReq.id] || activeReq.aiAdvisoryReview) && (() => {
                  const adv = aiAdvisory[activeReq.id] || activeReq.aiAdvisoryReview!;
                  return (
                    <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1.5 text-[11px]">
                      <div className="font-bold text-slate-900">{adv.summary}</div>
                      {adv.missingFields.length > 0 && (
                        <div className="text-amber-900">
                          <strong>Missing Fields:</strong> {adv.missingFields.join('; ')}
                        </div>
                      )}
                      {adv.inconsistencies.length > 0 && (
                        <div className="text-red-800">
                          <strong>Inconsistencies:</strong> {adv.inconsistencies.join('; ')}
                        </div>
                      )}
                      {adv.recommendedHumanChecks.length > 0 && (
                        <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                          {adv.recommendedHumanChecks.map((c, idx) => (
                            <li key={idx}>{c}</li>
                          ))}
                        </ul>
                      )}
                      <div className="text-slate-400 italic">
                        Advisory Only ({adv.model}) · Human reviewer verification required.
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Appeal Resolution Box */}
              {activeReq.appeal && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-950">
                      Manual Verification Appeal ({activeReq.appeal.status})
                    </span>
                    <span className="font-mono text-[11px] text-amber-800">
                      {formatDateTimeIST(activeReq.appeal.submittedAt)}
                    </span>
                  </div>
                  <p className="text-amber-900">
                    <strong>Reason:</strong> {activeReq.appeal.reason}
                    {activeReq.appeal.additionalContext ? ` · ${activeReq.appeal.additionalContext}` : ''}
                  </p>
                  {activeReq.appeal.status === 'Pending' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runDecision('resolve_appeal', { acceptAppeal: true })}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                      >
                        Accept Appeal &amp; Reopen Under Review
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runDecision('resolve_appeal', { acceptAppeal: false })}
                        className="px-3 py-1.5 border border-red-300 bg-white hover:bg-red-50 text-red-700 font-bold rounded-lg cursor-pointer"
                      >
                        Dismiss Appeal
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Verification Method & Reviewer Actions */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="font-bold text-slate-900">Reviewer Verification Controls</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Verification Method</label>
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value as VerificationMethod)}
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="document_verification">Document Verification</option>
                      <option value="reference_verification">Secure Reference Verification</option>
                      <option value="authorized_callback">Authorized Callback</option>
                      <option value="institutional_confirmation">Institutional Confirmation</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Institutional Ref / Slip #
                    </label>
                    <input
                      type="text"
                      value={requisitionRef}
                      onChange={(e) => setRequisitionRef(e.target.value)}
                      placeholder="e.g., HOSP-2026-884"
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Verified Callback Phone
                    </label>
                    <input
                      type="text"
                      value={verifiedCallbackNumber}
                      onChange={(e) => setVerifiedCallbackNumber(e.target.value)}
                      placeholder="+91 hospital landline"
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Reviewer Notes / Correction Request / Rejection Reason
                  </label>
                  <input
                    type="text"
                    value={reasonNote}
                    onChange={(e) => setReasonNote(e.target.value)}
                    placeholder="Document verification notes, callback confirmation summary, or required corrections..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runDecision('approve')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Authenticity</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runDecision('under_review')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Under Review</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runDecision('needs_correction')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg cursor-pointer"
                  >
                    <FileWarning className="w-3.5 h-3.5" />
                    <span>Request Info</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runDecision('escalate')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold rounded-lg cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Escalate</span>
                  </button>
                  {activeReq.flaggedSuspicious ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runDecision('clear_flag')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold rounded-lg cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Clear Flag</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runDecision('suspend')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 font-semibold rounded-lg cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Suspend</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runDecision('reject')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>

              {/* Review History */}
              {(activeReq.reviewHistory || []).length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-slate-500" />
                    <span>Verification Review History</span>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {(activeReq.reviewHistory || []).map((entry) => (
                      <div
                        key={entry.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                      >
                        <div>
                          <span className="font-bold text-slate-900">{entry.action}</span>
                          <span className="text-slate-500"> · {entry.actorRole}</span>
                          {entry.notes && <span className="text-slate-600"> · {entry.notes}</span>}
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0">
                          {formatDateTimeIST(entry.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
