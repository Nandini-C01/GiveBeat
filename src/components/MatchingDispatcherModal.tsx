import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Radio,
  Send,
  Hospital,
  CheckCircle2,
  MessageSquare,
  Compass,
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  Activity,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useBlood } from '../context/BloodContext';
import { COMPATIBLE_DONORS_FOR_RECIPIENT, checkDonorEligibility, Donor } from '../types/blood';
import { calculateDistanceKm, formatDistance } from '../utils/geo';
import { formatTimeIST } from '../utils/indiaFormat';
import { searchDonorsApi } from '../services/directoryApi';

interface MatchedDonorResult {
  donor: Donor;
  distanceKm: number;
  isExactMatch: boolean;
  isEligible: boolean;
  eligibilityReason: string;
  daysRemaining: number;
  travelTimeMinutes: number;
}

interface MatchingDispatcherModalProps {
  initialRequestId?: string | null;
  onSelectDonorForCard?: (donor: any) => void;
}

export const MatchingDispatcherModal: React.FC<MatchingDispatcherModalProps> = ({
  initialRequestId,
  onSelectDonorForCard,
}) => {
  const {
    requests,
    getMatchedDonorsForRequest,
    dispatchEmergencyBroadcast,
    recordDonorResponse,
    verifyEmergencyRequest,
    authRole,
    lowBandwidth,
    dataMode,
    setDataMode,
    liveApiAvailable,
  } = useBlood();

  const canVerifyRequests = authRole === 'admin' || authRole === 'organization';
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const modeScopedRequests = useMemo(
    () => requests.filter((r) => (dataMode === 'live' ? r.dataSource === 'live' : r.dataSource !== 'live')),
    [requests, dataMode]
  );

  const [selectedReqId, setSelectedReqId] = useState<string>(() => {
    if (initialRequestId) return initialRequestId;
    const active = modeScopedRequests.find((r) => r.status === 'active');
    return active ? active.id : modeScopedRequests[0]?.id || '';
  });

  const [radiusKm, setRadiusKm] = useState<number>(15);

  const [channels, setChannels] = useState<{
    sms: boolean;
    push: boolean;
    voice: boolean;
  }>({
    sms: true,
    push: true,
    voice: false,
  });

  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcastSuccessInfo, setBroadcastSuccessInfo] = useState<{
    count: number;
    timestamp: string;
  } | null>(null);
  const [reqRefInput, setReqRefInput] = useState('');
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<{
    priorityAssessment: string;
    compatibilityNote: string;
    recommendedRadiusKm: number;
    outreachMessage: string;
  } | null>(null);

  const activeRequest = useMemo(() => {
    return modeScopedRequests.find((r) => r.id === selectedReqId) || modeScopedRequests[0];
  }, [modeScopedRequests, selectedReqId]);

  const matchingRequest = useMemo(
    () => activeRequest,
    [
      activeRequest?.id,
      activeRequest?.latitude,
      activeRequest?.longitude,
      activeRequest?.bloodTypeNeeded,
      activeRequest?.componentNeeded,
      activeRequest?.dataSource,
    ]
  );
  const [matchedResults, setMatchedResults] = useState<MatchedDonorResult[]>([]);
  const [matchingLoading, setMatchingLoading] = useState<boolean>(false);
  const [matchingError, setMatchingError] = useState<string | null>(null);
  const matchingSearchGeneration = useRef(0);

  useEffect(() => {
    const generation = ++matchingSearchGeneration.current;
    let cancelled = false;
    if (!matchingRequest) {
      setMatchedResults([]);
      setMatchingError(null);
      setMatchingLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    setMatchingLoading(true);
    setMatchingError(null);
    searchDonorsApi({
      lat: matchingRequest.latitude,
      lon: matchingRequest.longitude,
      radiusKm: radiusKm,
      bloodGroup: matchingRequest.bloodTypeNeeded,
      compatibility: 'compatible',
      plateletOnly: matchingRequest.componentNeeded === 'Platelets (Fresh Donor)' ? true : undefined,
      source: matchingRequest.dataSource === 'live' ? 'real' : 'all',
      pageSize: 120,
      sort: 'nearest',
    }, controller.signal)
      .then((res) => {
        if (cancelled) return;
        const compatibleGroups = COMPATIBLE_DONORS_FOR_RECIPIENT[matchingRequest.bloodTypeNeeded] || [];
        const results: MatchedDonorResult[] = (res.items || [])
          .map((donor) => {
            const distanceKm =
              typeof donor.distanceKm === 'number'
                ? donor.distanceKm
                : calculateDistanceKm(
                    matchingRequest.latitude,
                    matchingRequest.longitude,
                    donor.latitude,
                    donor.longitude
                  );
            const isExactMatch = donor.bloodType === matchingRequest.bloodTypeNeeded;
            const eligibility = checkDonorEligibility(donor);
            const plateletOk =
              matchingRequest.componentNeeded !== 'Platelets (Fresh Donor)' ||
              donor.eligibleForPlatelets !== false;
            const travelTimeMinutes = Math.round((distanceKm / 30) * 60) + 5;

            return {
              donor,
              distanceKm,
              isExactMatch,
              isEligible:
                eligibility.isEligible &&
                donor.isAvailable &&
                compatibleGroups.includes(donor.bloodType) &&
                plateletOk,
              eligibilityReason: !plateletOk
                ? 'Not opted in for platelet apheresis donation.'
                : eligibility.reason,
              daysRemaining: eligibility.daysRemaining,
              travelTimeMinutes: Math.max(5, travelTimeMinutes),
            };
          })
          .filter((m) => m.distanceKm <= radiusKm)
          .sort((a, b) => {
            const distDiff = a.distanceKm - b.distanceKm;
            if (Math.abs(distDiff) > 0.05) return distDiff;
            if (a.isEligible && !b.isEligible) return -1;
            if (!a.isEligible && b.isEligible) return 1;
            if (a.isExactMatch && !b.isExactMatch) return -1;
            if (!a.isExactMatch && b.isExactMatch) return 1;
            return distDiff;
          });

        setMatchedResults(results);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setMatchingError(
          controller.signal.aborted
            ? 'Donor search timed out. Showing locally matched donors instead.'
            : `Donor search failed: ${err instanceof Error ? err.message : 'Unknown error'}. Showing locally matched donors instead.`
        );
        setMatchedResults(getMatchedDonorsForRequest(matchingRequest, radiusKm));
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (!cancelled && generation === matchingSearchGeneration.current) {
          setMatchingLoading(false);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      controller.abort();
      if (generation === matchingSearchGeneration.current) {
        matchingSearchGeneration.current += 1;
      }
    };
  }, [matchingRequest, radiusKm, getMatchedDonorsForRequest]);

  const eligibleMatched = matchedResults.filter((m) => m.isEligible);
  const cooldownMatched = matchedResults.filter((m) => !m.isEligible);

  const compatibleBloodTypes = activeRequest
    ? COMPATIBLE_DONORS_FOR_RECIPIENT[activeRequest.bloodTypeNeeded] || []
    : [];

  const isVerified = activeRequest?.verificationStatus === 'verified';

  const handleTriggerBroadcast = () => {
    if (!activeRequest || !isVerified) return;
    setIsBroadcasting(true);

    const activeChannels: ('SMS' | 'Push Notification' | 'Automated Call')[] = [];
    if (channels.sms) activeChannels.push('SMS');
    if (channels.push) activeChannels.push('Push Notification');
    if (channels.voice) activeChannels.push('Automated Call');

    setTimeout(() => {
      const res = dispatchEmergencyBroadcast(activeRequest.id, radiusKm, activeChannels);
      setIsBroadcasting(false);
      setBroadcastSuccessInfo({
        count: res.matchedCount,
        timestamp: formatTimeIST(new Date()),
      });
    }, lowBandwidth ? 150 : 800);
  };

  const handleAnalyzeTriage = async () => {
    if (!activeRequest) return;
    setTriageLoading(true);
    setTriageError(null);

    try {
      const res = await fetch('/api/triage/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request: {
            bloodTypeNeeded: activeRequest.bloodTypeNeeded,
            componentNeeded: activeRequest.componentNeeded,
            urgency: activeRequest.urgency,
            unitsNeeded: activeRequest.unitsNeeded,
            unitsFulfilled: activeRequest.unitsFulfilled,
            hospitalName: activeRequest.hospitalName,
            caseType: activeRequest.caseType,
            notes: activeRequest.notes,
          },
          matchedEligibleCount: eligibleMatched.length,
          nearestDistanceKm: eligibleMatched[0]?.distanceKm ?? 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTriageError(data?.error || `Triage request failed (${res.status})`);
        return;
      }
      setTriageResult(data);
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Network error calling triage service.');
    } finally {
      setTriageLoading(false);
    }
  };

  return (
    <div className="gb-portal gb-sos-portal gb-dispatch-console space-y-6">
      {/* Title & Introduction */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-red-600 text-white rounded-lg">
              <Radio className={`w-4 h-4 ${lowBandwidth ? '' : 'animate-pulse'}`} />
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              SOS Emergency Match & Notification Engine
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Real-time proximity matching, hospital requisition verification, and multi-channel alert dispatch
          </p>
        </div>
      </div>

      {/* Selector: Choose Target Emergency Request */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            Select Emergency Incident to Dispatch
          </label>
          <span className="font-mono text-[10px] font-semibold text-slate-500">
            {dataMode === 'live' ? 'Live AI Dispatch Scope' : 'India Regional Dispatch Scope'}
          </span>
        </div>

        {modeScopedRequests.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-2">
            <p className="font-semibold text-slate-800">
              No live hospital emergency records loaded.
            </p>
            <button
              type="button"
              onClick={() => setDataMode('demo')}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg cursor-pointer"
            >
              Return to Regional Network
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {modeScopedRequests
              .filter((r) => r.status !== 'cancelled')
              .map((req) => (
                <button
                  key={req.id}
                  onClick={() => {
                    setSelectedReqId(req.id);
                    setBroadcastSuccessInfo(null);
                    setReqRefInput(`HOSP-REQ-${req.requestCode.replace('SOS-', '')}`);
                  }}
                  className={`p-3 text-left rounded-xl border transition-all ${
                    selectedReqId === req.id
                      ? 'border-red-600 bg-red-50/50 ring-2 ring-red-100 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-mono font-bold text-slate-800">{req.requestCode}</span>
                    <span
                      className={`font-mono font-bold px-1.5 py-0.5 rounded text-[10px] text-white ${
                        req.urgency === 'Critical'
                          ? 'bg-red-600'
                          : req.urgency === 'Urgent'
                          ? 'bg-amber-600'
                          : 'bg-blue-600'
                      }`}
                    >
                      {req.bloodTypeNeeded} · {req.urgency}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 truncate">{req.patientName}</p>
                  <p className="text-[11px] font-medium text-slate-600 truncate mt-0.5">
                    {req.componentNeeded}
                  </p>
                  <p className="text-xs text-slate-500 truncate flex items-center gap-1 mt-0.5">
                    <Hospital className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{req.hospitalName}</span>
                  </p>
                  <div className="mt-2 text-[11px] font-mono flex items-center justify-between">
                    <span className={req.verificationStatus === 'verified' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                      {req.verificationStatus === 'verified' ? 'Verified' : 'Unverified'}
                    </span>
                    <span className="text-red-600 font-semibold">{req.notifiedCount} alerted</span>
                  </div>
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Main Two-Column Dispatch Control Deck */}
      {activeRequest && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Radius, Criteria & Broadcast Button */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Target Incident Parameters
                </span>
                <span className="font-mono text-xs text-slate-500">
                  {activeRequest.requestCode} · {activeRequest.componentNeeded}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-xl bg-red-600 text-white flex flex-col items-center justify-center font-mono font-black shrink-0 shadow-sm">
                  <span className="text-xl leading-none">{activeRequest.bloodTypeNeeded}</span>
                  <span className="text-[9px] uppercase tracking-wider font-sans mt-0.5 opacity-90">Needed</span>
                </div>
                <div className="min-w-0">
                  <h4 className="text-base font-bold text-slate-900">{activeRequest.patientName}</h4>
                  <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5">
                    <Hospital className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{activeRequest.hospitalName}</span>
                  </p>
                  <p className="text-[11px] font-mono mt-0.5">
                    {isVerified ? (
                      <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified ({activeRequest.requisitionRef})
                      </span>
                    ) : (
                      <span className="text-amber-700 font-semibold inline-flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Awaiting Hospital Verification
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {/* Compatible Blood Types Logic Box */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/60 text-xs space-y-2">
                <span className="font-semibold text-slate-700 block">
                  Transfusion Compatibility ({activeRequest.bloodTypeNeeded} · {activeRequest.componentNeeded}):
                </span>
                <div className="flex items-center gap-1.5 flex-wrap font-mono">
                  {compatibleBloodTypes.map((bg) => (
                    <span
                      key={bg}
                      className={`px-2 py-0.5 rounded font-bold text-xs ${
                        bg === activeRequest.bloodTypeNeeded
                          ? 'bg-red-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      {bg} {bg === activeRequest.bloodTypeNeeded ? '(Exact)' : '(Compatible)'}
                    </span>
                  ))}
                </div>
              </div>

              {/* Geographic Radius Slider */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-slate-500" />
                    Proximity Notification Radius
                  </span>
                  <span className="font-mono font-bold text-red-600 text-sm tabular-nums">{radiusKm} km</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="40"
                  step="1"
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="w-full accent-red-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>2 km (Walking)</span>
                  <span>15 km (City Metro)</span>
                  <span>40 km (Greater Metro)</span>
                </div>
              </div>

              {/* Notification Dispatch Channels */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-700 block">
                  Broadcast Channels
                </span>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg cursor-pointer border border-slate-200">
                    <input
                      type="checkbox"
                      checked={channels.sms}
                      onChange={(e) => setChannels({ ...channels, sms: e.target.checked })}
                      className="accent-red-600"
                    />
                    <span className="font-medium text-slate-800">SMS Gateway</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg cursor-pointer border border-slate-200">
                    <input
                      type="checkbox"
                      checked={channels.push}
                      onChange={(e) => setChannels({ ...channels, push: e.target.checked })}
                      className="accent-red-600"
                    />
                    <span className="font-medium text-slate-800">Push Alert</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg cursor-pointer border border-slate-200">
                    <input
                      type="checkbox"
                      checked={channels.voice}
                      onChange={(e) => setChannels({ ...channels, voice: e.target.checked })}
                      className="accent-red-600"
                    />
                    <span className="font-medium text-slate-800">Voice Call</span>
                  </label>
                </div>
              </div>

              {/* Verification Gate or Broadcast CTA */}
              {!isVerified ? (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2.5 text-xs">
                  <div className="font-bold text-amber-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Verification Required Before Donor Alert</span>
                  </div>
                  <p className="text-amber-800 text-[11px]">
                    Donor alerts stay blocked until an authorized hospital blood bank or verification reviewer confirms this request.
                  </p>
                  {verifyError && (
                    <div className="p-2 rounded bg-red-50 border border-red-200 text-red-800 text-[11px]">
                      {verifyError}
                    </div>
                  )}
                  {canVerifyRequests && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={reqRefInput}
                        onChange={(e) => setReqRefInput(e.target.value)}
                        placeholder={`HOSP-REQ-${activeRequest.requestCode.replace('SOS-', '')}`}
                        className="flex-1 px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setVerifyError(null);
                          const res = await verifyEmergencyRequest(
                            activeRequest.id,
                            reqRefInput || `HOSP-REQ-${activeRequest.requestCode.replace('SOS-', '')}`,
                            `${activeRequest.hospitalName.split(' ')[0]} Blood Bank Duty Officer`
                          );
                          if (!res.ok) {
                            setVerifyError(res.error || 'Verification rejected.');
                          }
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Verify Now
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={handleTriggerBroadcast}
                  disabled={isBroadcasting || eligibleMatched.length === 0}
                  className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all ${
                    eligibleMatched.length === 0
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white ring-2 ring-red-500/20'
                  }`}
                >
                  {isBroadcasting ? (
                    <>
                      <Radio className="w-4 h-4 animate-spin text-white" />
                      <span>Transmitting Emergency Broadcast...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>
                        Broadcast SOS to {eligibleMatched.length} Eligible Donors
                      </span>
                    </>
                  )}
                </button>
              )}

              {broadcastSuccessInfo && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">
                      Emergency Alert Dispatched Successfully ({broadcastSuccessInfo.timestamp})
                    </span>
                    <p className="text-[11px] text-emerald-700 mt-0.5">
                      Pushed verified alerts to {broadcastSuccessInfo.count} donors within {radiusKm}km radius.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Clinical Dispatch Triage Briefing (Live API Only) */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-red-600" />
                  <span>Clinical Dispatch Triage</span>
                </span>
                <button
                  type="button"
                  disabled={triageLoading || !liveApiAvailable}
                  onClick={handleAnalyzeTriage}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold rounded-lg text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {!liveApiAvailable ? 'Live API Disabled' : triageLoading ? 'Analyzing...' : 'Analyze Case'}
                </button>
              </div>
              {!liveApiAvailable && (
                <p className="text-[11px] text-slate-500">
                  AI triage briefing requires a configured server key. Core proximity and antigen matching operates directly on regional blood bank records.
                </p>
              )}

              {triageError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{triageError}</span>
                </div>
              )}

              {triageResult && (
                <div className="space-y-2.5 pt-1 border-t border-slate-100">
                  <div>
                    <span className="font-semibold text-slate-700 block">Priority Assessment</span>
                    <p className="text-slate-600 mt-0.5 leading-relaxed">{triageResult.priorityAssessment}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700 block">Component & Antigen Strategy</span>
                    <p className="text-slate-600 mt-0.5 leading-relaxed">{triageResult.compatibilityNote}</p>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-500">
                      Recommended Radius:{' '}
                      <strong className="font-mono text-slate-900">{triageResult.recommendedRadiusKm} km</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setRadiusKm(triageResult.recommendedRadiusKm)}
                      className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 font-semibold rounded-md transition-colors"
                    >
                      Apply Radius
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Live SMS Alert Template Preview */}
            <div className="bg-slate-900 text-slate-100 p-4 rounded-xl text-xs space-y-2 border border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-2">
                <span className="flex items-center gap-1.5 font-semibold text-slate-300">
                  <MessageSquare className="w-3.5 h-3.5 text-red-400" />
                  Dispatched SMS Template Preview
                </span>
                <span className="font-mono text-[10px]">GiveBeat Gateway</span>
              </div>
              <p className="font-mono text-[11px] leading-relaxed text-slate-300 bg-slate-950/80 p-3 rounded-lg border border-slate-800">
                {triageResult?.outreachMessage ||
                  `[GIVEBEAT SOS · VERIFIED ${activeRequest.requisitionRef || 'PENDING'}] Urgent ${activeRequest.bloodTypeNeeded} (${activeRequest.componentNeeded}) required for ${activeRequest.patientName} at ${activeRequest.hospitalName}. Reply 1 to ACCEPT & confirm ETA.`}
              </p>
            </div>
          </div>

          {/* Right Column: Matched Donors List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Real-Time Donors Within {radiusKm} km Radius
                </h3>
                <p className="text-xs text-slate-500">
                  Matched for {activeRequest.bloodTypeNeeded} · {activeRequest.componentNeeded}
                </p>
              </div>

              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="font-semibold text-emerald-700 tabular-nums">
                  {eligibleMatched.length} Ready Now
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-semibold text-slate-500 tabular-nums">
                  {cooldownMatched.length} Deferred
                </span>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
              {matchingError && !matchingLoading && (
                <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  {matchingError}
                </div>
              )}
              {matchingLoading ? (
                <div className="bg-white p-12 text-center rounded-xl border border-slate-200 space-y-3">
                  <Loader2 className="w-8 h-8 text-red-600 animate-spin mx-auto" />
                  <p className="text-sm font-bold text-slate-800">Updating matched donor network...</p>
                </div>
              ) : matchedResults.length === 0 ? (
                <div className="bg-white p-12 text-center rounded-xl border border-slate-200">
                  <Compass className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-800">
                    No compatible donors found within {radiusKm} km
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Try expanding the notification radius slider to 25 km or 40 km.
                  </p>
                </div>
              ) : (
                matchedResults.map(({ donor, distanceKm, isExactMatch, isEligible, travelTimeMinutes, eligibilityReason }) => {
                  const existingResponse = activeRequest.responses.find((r) => r.donorId === donor.id);

                  return (
                    <div
                      key={donor.id}
                      className={`p-4 rounded-xl border transition-all ${
                        existingResponse
                          ? 'bg-blue-50/50 border-blue-200 ring-1 ring-blue-100'
                          : isEligible
                          ? 'bg-white border-slate-200 hover:border-slate-300'
                          : 'bg-slate-50/70 border-slate-200/80 opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="flex flex-col items-center justify-center w-12 h-12 rounded-lg bg-red-50 border border-red-200 shrink-0">
                            <span className="font-mono font-bold text-red-600 text-base leading-none">
                              {donor.bloodType}
                            </span>
                            <span className="text-[9px] uppercase font-bold text-red-700 tracking-wider">
                              {isExactMatch ? 'Exact' : 'Match'}
                            </span>
                          </div>

                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-900">{donor.name}</h4>
                              {existingResponse && (
                                <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                                  {existingResponse.status.toUpperCase()}
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-500 mt-0.5">
                              {[donor.locality || donor.area, donor.district, donor.city].filter(Boolean).join(', ')}
                              {donor.pinCode ? ` (${donor.pinCode})` : ''} · <span className="font-mono font-semibold text-slate-700">{formatDistance(distanceKm)}</span> away
                              · <span className="font-mono text-slate-700 font-semibold">~{travelTimeMinutes} min ETA</span>
                            </p>

                            <p className="text-[11px] text-slate-400 mt-1">
                              {isEligible ? (
                                <span className="text-emerald-700 font-medium flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  Eligible · {donor.streakCount}-donation streak · {donor.totalDonations} units
                                </span>
                              ) : (
                                <span className="text-slate-500">
                                  {eligibilityReason}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          {isEligible && isVerified && !existingResponse && (
                            <button
                              onClick={() => {
                                recordDonorResponse(
                                  activeRequest.id,
                                  donor.id,
                                  'en-route',
                                  travelTimeMinutes,
                                  `${donor.name} confirmed GiveBeat SOS, en route to hospital.`,
                                  donor
                                );
                              }}
                              className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold transition-colors flex items-center gap-1 whitespace-nowrap"
                            >
                              <span>Simulate Accept</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}

                          {existingResponse && existingResponse.status !== 'donated' && (
                            <button
                              onClick={() => {
                                recordDonorResponse(
                                  activeRequest.id,
                                  donor.id,
                                  'donated',
                                  0,
                                  `Donation unit confirmed received at ${activeRequest.hospitalName}`
                                );
                              }}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold transition-colors flex items-center gap-1 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Confirm Donated</span>
                            </button>
                          )}

                          {existingResponse && existingResponse.status === 'donated' && (
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                              Unit Transfused
                            </span>
                          )}

                          {onSelectDonorForCard && (
                            <button
                              onClick={() => onSelectDonorForCard(donor)}
                              className="text-[11px] text-slate-500 hover:text-slate-800 underline"
                            >
                              View Digital Pass
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
