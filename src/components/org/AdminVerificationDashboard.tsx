import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  ExternalLink,
  FileWarning,
  Flag,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AuditLogEntry,
  BloodCampRecord,
  CampStatus,
  OrganizationRecord,
  OrganizationStatus,
} from '../../types/organization';
import type { HospitalRecord, HospitalStatus } from '../../types/hospital';
import type { BloodType, PlatformStatsSummary } from '../../types/blood';
import { useBlood } from '../../context/BloodContext';
import {
  AdminConfigStatus,
  AuthSession,
  MigrationReportSummary,
  PublicOrgApplicationItem,
  adminCampDecisionApi,
  adminFlagCampApi,
  adminHospitalDecisionApi,
  adminOrgApplicationDecisionApi,
  adminOrgDecisionApi,
  claimAdminPasscodeApi,
  clearAdminSyntheticApi,
  fetchAdminOrgApplicationsApi,
  fetchAdminOverviewApi,
  fetchAdminSyntheticStatusApi,
  fetchMigrationReviewApi,
  getAdminStatusApi,
  getSignedDocumentUrlApi,
  loginAdminApi,
  regenerateAdminSyntheticApi,
  resolveMigrationRequestApi,
  seedAdminSyntheticApi,
  setDemoEnvironmentApi,
} from '../../services/orgApi';
import { DemoVerifiedTag, OrgStatusBadge } from './OrgStatusBadge';
import { formatDateIN, formatDateTimeIST } from '../../utils/indiaFormat';
import { fetchAdminRequestsApi } from '../../services/requestVerificationApi';
import { AdminRequestVerificationPanel } from './AdminRequestVerificationPanel';
import { TrustEngineDashboardPanel } from './TrustEngineDashboardPanel';
import type { EmergencyRequest } from '../../types/blood';

interface AdminVerificationDashboardProps {
  session: AuthSession;
  onAdminSessionActivated: (adminSession: AuthSession) => void;
}

export const AdminVerificationDashboard: React.FC<AdminVerificationDashboardProps> = ({
  session,
  onAdminSessionActivated,
}) => {
  const isAdmin = session.role === 'TRUST_REVIEWER';

  // Trust Reviewer gate state when logged in under another role
  const [adminStatus, setAdminStatus] = useState<AdminConfigStatus | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [adminOfficerName, setAdminOfficerName] = useState('Trust Compliance Officer');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const { refreshStatsSummary } = useBlood();

  // Oversight workspace state
  const [tab, setTab] = useState<
    'hospitals' | 'orgs' | 'requests' | 'applications' | 'camps' | 'migration' | 'trust' | 'audit' | 'dataset'
  >('hospitals');
  const [hospitals, setHospitals] = useState<HospitalRecord[]>([]);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [hospitalReasonInput, setHospitalReasonInput] = useState('');
  const [issuedActivationToken, setIssuedActivationToken] = useState<{
    hospitalId: string;
    hospitalName: string;
    email: string;
    token: string;
  } | null>(null);

  const [orgs, setOrgs] = useState<OrganizationRecord[]>([]);
  const [adminRequests, setAdminRequests] = useState<EmergencyRequest[]>([]);
  const [reqPendingCount, setReqPendingCount] = useState(0);
  const [reqHighRiskCount, setReqHighRiskCount] = useState(0);
  const [reqAppealsCount, setReqAppealsCount] = useState(0);
  const [orgApplications, setOrgApplications] = useState<PublicOrgApplicationItem[]>([]);
  const [appNotes, setAppNotes] = useState<Record<string, string>>({});
  const [camps, setCamps] = useState<BloodCampRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [flaggedMigrationRequests, setFlaggedMigrationRequests] = useState<EmergencyRequest[]>([]);
  const [migrationReport, setMigrationReport] = useState<MigrationReportSummary | null>(null);
  const [migrationHospitalSelect, setMigrationHospitalSelect] = useState<Record<string, string>>({});
  const [migrationNoteInput, setMigrationNoteInput] = useState<Record<string, string>>({});
  const [datasetStatus, setDatasetStatus] = useState<PlatformStatsSummary | null>(null);
  const [datasetBusy, setDatasetBusy] = useState(false);
  const [seedDonorsCount, setSeedDonorsCount] = useState<number>(10000);
  const [seedRequestsCount, setSeedRequestsCount] = useState<number>(500);
  const [seedOrgsCount, setSeedOrgsCount] = useState<number>(200);
  const [seedCampsCount, setSeedCampsCount] = useState<number>(100);
  const [seedNumber, setSeedNumber] = useState<number>(20260401);
  const [bgWeightOPlus, setBgWeightOPlus] = useState<number>(33);
  const [bgWeightBPlus, setBgWeightBPlus] = useState<number>(32);
  const [bgWeightONeg, setBgWeightONeg] = useState<number>(5);

  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [orgReasonInput, setOrgReasonInput] = useState('');
  const [campReasonInputs, setCampReasonInputs] = useState<Record<string, string>>({});
  const [flagInputs, setFlagInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isAdmin) {
      getAdminStatusApi()
        .then(setAdminStatus)
        .catch(() => setAdminStatus(null));
      return;
    }

    const loadOverview = async () => {
      setLoading(true);
      setActionError(null);
      try {
        const [data, syntheticStatus, apps, reqData, migrationData] = await Promise.all([
          fetchAdminOverviewApi(session.token),
          fetchAdminSyntheticStatusApi(session.token),
          fetchAdminOrgApplicationsApi(session.token).catch(() => []),
          fetchAdminRequestsApi(session.token).catch(() => ({
            requests: [],
            pendingCount: 0,
            highRiskCount: 0,
            appealsOpenCount: 0,
          })),
          fetchMigrationReviewApi(session.token).catch(() => ({
            flaggedRequests: [],
            migrationReport: null,
          })),
        ]);
        setHospitals(data.hospitals || []);
        setOrgs(data.organizations);
        setCamps(data.camps);
        setAuditLogs(data.auditLogs);
        setDatasetStatus(syntheticStatus);
        setOrgApplications(apps);
        setAdminRequests(reqData.requests);
        setReqPendingCount(reqData.pendingCount);
        setReqHighRiskCount(reqData.highRiskCount);
        setReqAppealsCount(reqData.appealsOpenCount);
        setFlaggedMigrationRequests(migrationData.flaggedRequests || []);
        setMigrationReport(migrationData.migrationReport || data.migrationReport || null);
        if (!selectedHospitalId && (data.hospitals || []).length > 0) {
          setSelectedHospitalId(data.hospitals[0].id);
        }
        if (!selectedOrgId && data.organizations.length > 0) {
          setSelectedOrgId(data.organizations[0].id);
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to load Trust Oversight verification data.');
      } finally {
        setLoading(false);
      }
    };
    loadOverview();
  }, [isAdmin, session.token]);

  const reloadAdmin = async () => {
    const [data, syntheticStatus, apps, reqData, migrationData] = await Promise.all([
      fetchAdminOverviewApi(session.token),
      fetchAdminSyntheticStatusApi(session.token),
      fetchAdminOrgApplicationsApi(session.token).catch(() => []),
      fetchAdminRequestsApi(session.token).catch(() => ({
        requests: [],
        pendingCount: 0,
        highRiskCount: 0,
        appealsOpenCount: 0,
      })),
      fetchMigrationReviewApi(session.token).catch(() => ({
        flaggedRequests: [],
        migrationReport: null,
      })),
    ]);
    setHospitals(data.hospitals || []);
    setOrgs(data.organizations);
    setCamps(data.camps);
    setAuditLogs(data.auditLogs);
    setDatasetStatus(syntheticStatus);
    setOrgApplications(apps);
    setAdminRequests(reqData.requests);
    setReqPendingCount(reqData.pendingCount);
    setReqHighRiskCount(reqData.highRiskCount);
    setReqAppealsCount(reqData.appealsOpenCount);
    setFlaggedMigrationRequests(migrationData.flaggedRequests || []);
    setMigrationReport(migrationData.migrationReport || data.migrationReport || null);
    refreshStatsSummary();
  };

  const handleAdminGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passcode.trim()) {
      setAuthError('Enter the administrator passcode.');
      return;
    }
    if (adminStatus?.mode === 'unclaimed') {
      if (passcode.trim().length < 8) {
        setAuthError('Passcode must be at least 8 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setAuthError('Passcodes do not match.');
        return;
      }
    }

    setAuthBusy(true);
    try {
      const nextSession =
        adminStatus?.mode === 'unclaimed'
          ? await claimAdminPasscodeApi(passcode, adminOfficerName.trim())
          : await loginAdminApi(passcode, adminOfficerName.trim());
      setPasscode('');
      setConfirmPasscode('');
      onAdminSessionActivated(nextSession);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Administrator verification failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  // Never render Admin controls for non-admin sessions
  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Trust Engine Oversight Portal
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Institutional hospital verification, community organization approvals, private document inspection, and camp authorization controls are strictly restricted to verified Trust Reviewers.
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-900 text-white text-xs flex items-center justify-between gap-3 shadow-xs">
          <div>
            <span className="text-slate-400 text-[11px] block">Demo Mode Trust Reviewer Passcode</span>
            <span className="font-mono font-bold text-amber-400 text-sm">admin1234</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setPasscode('admin1234');
              setConfirmPasscode('admin1234');
            }}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs transition-colors cursor-pointer shrink-0"
          >
            Auto-Fill Demo Passcode
          </button>
        </div>

        {authError && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {authError}
          </div>
        )}

        <form onSubmit={handleAdminGateSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Reviewer Name</label>
            <input
              type="text"
              value={adminOfficerName}
              onChange={(e) => setAdminOfficerName(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {adminStatus?.mode === 'unclaimed'
                ? 'Set New Administrator Passcode (min 8 chars)'
                : 'Administrator Passcode'}
            </label>
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter passcode"
              className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {adminStatus?.mode === 'unclaimed' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Confirm Administrator Passcode
              </label>
              <input
                type="password"
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="Re-enter passcode"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={authBusy}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold rounded-lg transition-colors cursor-pointer"
          >
            {authBusy
              ? 'Verifying...'
              : adminStatus?.mode === 'unclaimed'
              ? 'Claim & Open Admin Portal'
              : 'Authenticate as Administrator'}
          </button>
        </form>
      </div>
    );
  }

  const selectedHospital = hospitals.find((h) => h.id === selectedHospitalId) || hospitals[0] || null;
  const approvedHospitals = hospitals.filter((h) => h.status === 'Approved');
  const pendingHospitalCount = hospitals.filter(
    (h) => h.status === 'Pending Application' || h.status === 'Under Review' || h.status === 'Needs Correction'
  ).length;
  const selectedOrg = orgs.find((o) => o.id === selectedOrgId) || orgs[0] || null;
  const pendingOrgCount = orgs.filter(
    (o) => o.status === 'Submitted' || o.status === 'Under Review' || o.status === 'Additional Documents Required'
  ).length;
  const pendingCampCount = camps.filter(
    (c) =>
      c.status === 'Submitted' ||
      c.status === 'Under Review' ||
      c.status === 'Needs Correction' ||
      c.status === 'Awaiting Medical Partner' ||
      c.status === 'Awaiting Authorization'
  ).length;
  const flaggedCampCount = camps.filter((c) => c.suspiciousFlag?.flagged).length;

  const handleHospitalDecision = async (hospitalId: string, status: HospitalStatus) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await adminHospitalDecisionApi(session.token, hospitalId, {
        status,
        reason: hospitalReasonInput.trim() || undefined,
        reviewNote: hospitalReasonInput.trim() || undefined,
      });
      setHospitalReasonInput('');
      if (status === 'Approved' && res.activationToken) {
        setIssuedActivationToken({
          hospitalId: res.hospital.id,
          hospitalName: res.hospital.officialName,
          email: res.hospital.representative.officialEmail || res.hospital.officialEmail,
          token: res.activationToken,
        });
      }
      await reloadAdmin();
      setActionSuccess(
        status === 'Approved' && res.activationToken
          ? `${res.hospital.officialName} approved and activation token issued.`
          : `Hospital status updated to "${status}".`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update hospital.');
    }
  };

  const handleResolveMigration = async (
    requestId: string,
    resolution: 'assign_hospital' | 'reject_legacy'
  ) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      const hospitalId = migrationHospitalSelect[requestId] || approvedHospitals[0]?.id;
      if (resolution === 'assign_hospital' && !hospitalId) {
        setActionError('Select an Approved Hospital / Blood Bank to assign this legacy request.');
        return;
      }
      await resolveMigrationRequestApi(session.token, requestId, {
        resolution,
        hospitalId: resolution === 'assign_hospital' ? hospitalId : undefined,
        note: migrationNoteInput[requestId]?.trim() || undefined,
      });
      await reloadAdmin();
      setActionSuccess(
        resolution === 'assign_hospital'
          ? 'Legacy request reassigned to approved Hospital / Blood Bank.'
          : 'Legacy request rejected and closed.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to resolve migration item.');
    }
  };

  const handleOrgDecision = async (orgId: string, status: OrganizationStatus) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await adminOrgDecisionApi(session.token, orgId, {
        status,
        reason: orgReasonInput.trim() || undefined,
        reviewNote: orgReasonInput.trim() || undefined,
      });
      setOrgReasonInput('');
      await reloadAdmin();
      setActionSuccess(`Community organization status updated to "${status}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update organization.');
    }
  };

  const handleCampDecision = async (campId: string, status: CampStatus) => {
    setActionError(null);
    setActionSuccess(null);
    const reason = (campReasonInputs[campId] || '').trim();
    try {
      await adminCampDecisionApi(session.token, campId, {
        status,
        reason: reason || undefined,
        reviewNote: reason || undefined,
      });
      setCampReasonInputs((prev) => ({ ...prev, [campId]: '' }));
      await reloadAdmin();
      setActionSuccess(`Camp status updated to "${status}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update camp.');
    }
  };

  const handleToggleCampFlag = async (campId: string, flagged: boolean) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await adminFlagCampApi(session.token, campId, flagged, flagInputs[campId]?.trim());
      await reloadAdmin();
      setActionSuccess(flagged ? 'Camp flagged for safety review.' : 'Suspicious flag cleared.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update camp flag.');
    }
  };

  const handlePreviewPrivateDoc = async (docId: string) => {
    try {
      const { url } = await getSignedDocumentUrlApi(session.token, docId);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to issue signed link.');
    }
  };

  const buildSeedPayload = (forceFlag: boolean) => {
    const customWeights: Partial<Record<BloodType, number>> = {
      'O+': bgWeightOPlus / 100,
      'B+': bgWeightBPlus / 100,
      'O-': bgWeightONeg / 100,
    };
    return {
      donorsCount: seedDonorsCount,
      requestsCount: seedRequestsCount,
      orgsCount: seedOrgsCount,
      campsCount: seedCampsCount,
      seed: seedNumber,
      force: forceFlag,
      bloodGroupWeights: customWeights,
    };
  };

  const handleAdminSeed = async () => {
    setDatasetBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await seedAdminSyntheticApi(session.token, buildSeedPayload(false));
      setDatasetStatus(res.summary);
      await reloadAdmin();
      setActionSuccess(
        res.skippedExisting
          ? `Dataset already seeded (${res.counts.donors.toLocaleString('en-IN')} synthetic donors). Use Regenerate to rebuild.`
          : `Seeded ${res.counts.donors.toLocaleString('en-IN')} donors, ${res.counts.requests} requests, ${res.counts.organizations} orgs, ${res.counts.camps} camps.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to seed synthetic dataset.');
    } finally {
      setDatasetBusy(false);
    }
  };

  const handleAdminRegenerate = async () => {
    setDatasetBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const nextSeed = seedNumber + 1;
      setSeedNumber(nextSeed);
      const res = await regenerateAdminSyntheticApi(session.token, {
        ...buildSeedPayload(true),
        seed: nextSeed,
      });
      setDatasetStatus(res.summary);
      await reloadAdmin();
      setActionSuccess(
        `Regenerated ${res.counts.donors.toLocaleString('en-IN')} synthetic donors (seed #${nextSeed}). All real registered donors preserved.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to regenerate dataset.');
    } finally {
      setDatasetBusy(false);
    }
  };

  const handleAdminClearDemoData = async () => {
    setDatasetBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await clearAdminSyntheticApi(session.token);
      setDatasetStatus(res.summary);
      await reloadAdmin();
      setActionSuccess(
        `Cleared all synthetic prototype records. Preserved ${res.preservedRealDonors} real registered donors.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to clear synthetic dataset.');
    } finally {
      setDatasetBusy(false);
    }
  };

  const handleToggleEnvironment = async (enabled: boolean) => {
    setDatasetBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await setDemoEnvironmentApi(session.token, enabled);
      setDatasetStatus(res.summary);
      await reloadAdmin();
      setActionSuccess(
        enabled
          ? 'Demo Environment Layer enabled across regional directory & India map.'
          : 'Platform isolated strictly to verified real records.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update environment mode.');
    } finally {
      setDatasetBusy(false);
    }
  };

  return (
    <div className="gb-portal gb-oversight-portal space-y-5">
      {/* Oversight Top Header */}
      <div className="gb-hero gb-hero-trust bg-slate-900 text-white rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>Authenticated Trust Oversight Session · {session.displayName}</span>
          </div>
          <h2 className="text-xl font-extrabold mt-1">
            GiveBeat Trust Oversight &amp; Institutional Verification Console
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="text-slate-400 block">Hospitals Queue</span>
            <span className="font-mono font-bold text-base tabular-nums">{pendingHospitalCount} Pending</span>
          </div>
          <div className="h-8 w-px bg-slate-700" />
          <div>
            <span className="text-slate-400 block">Request Queue</span>
            <span className="font-mono font-bold text-base tabular-nums">{reqPendingCount} Pending</span>
          </div>
          <div className="h-8 w-px bg-slate-700" />
          <div>
            <span className="text-slate-400 block">Community Orgs</span>
            <span className="font-mono font-bold text-base tabular-nums">{pendingOrgCount} Pending</span>
          </div>
          <div className="h-8 w-px bg-slate-700" />
          <div>
            <span className="text-slate-400 block">Camp Queue</span>
            <span className="font-mono font-bold text-base tabular-nums">{pendingCampCount} Pending</span>
          </div>
          <div className="h-8 w-px bg-slate-700" />
          <div>
            <span className="text-slate-400 block">Migration / Flags</span>
            <span className="font-mono font-bold text-base text-amber-400 tabular-nums">
              {flaggedMigrationRequests.length + flaggedCampCount + reqHighRiskCount} Flagged
            </span>
          </div>
        </div>
      </div>

      {/* Oversight Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'hospitals', label: `Hospitals & Blood Banks (${hospitals.length})` },
          { id: 'orgs', label: `Community Organizations (${orgs.length})` },
          { id: 'requests', label: `Blood Requests (${reqPendingCount} Pending)` },
          {
            id: 'applications',
            label: `Org Applications (${orgApplications.filter((a) => a.status === 'PendingReview' || a.status === 'UnderClarification').length} Pending)`,
          },
          { id: 'camps', label: `Blood Camps (${camps.length})` },
          {
            id: 'migration',
            label: `Migration Review (${flaggedMigrationRequests.length})`,
          },
          { id: 'trust', label: 'Trust Engine & AI' },
          { id: 'audit', label: `Global Audit Trail (${auditLogs.length})` },
          { id: 'dataset', label: 'Dataset & Environment' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-red-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {actionError && (
        <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold">
          {actionSuccess}
        </div>
      )}

      {issuedActivationToken && (
        <div className="p-4 rounded-xl bg-slate-900 text-white border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <span className="text-emerald-400 font-bold block">
              Activation Token Issued for {issuedActivationToken.hospitalName} ({issuedActivationToken.email})
            </span>
            <p className="text-slate-300">
              Share this one-time token with the authorized hospital representative to activate their portal at{' '}
              <span className="font-mono text-white">/hospital/activate</span>.
            </p>
            <code className="inline-block px-3 py-1.5 rounded bg-slate-800 text-amber-300 font-mono font-bold text-sm">
              {issuedActivationToken.token}
            </code>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(issuedActivationToken.token).catch(() => undefined);
                setActionSuccess('Activation token copied to clipboard.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Token</span>
            </button>
            <button
              type="button"
              onClick={() => setIssuedActivationToken(null)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* TAB: Hospitals & Licensed Blood Banks Verification */}
      {tab === 'hospitals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-2.5">
            {loading && hospitals.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-500">
                Loading hospitals &amp; blood banks...
              </div>
            ) : hospitals.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-500">
                No Hospital / Blood Bank registrations found.
              </div>
            ) : (
              hospitals.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setSelectedHospitalId(h.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all space-y-1.5 cursor-pointer ${
                    selectedHospital?.id === h.id
                      ? 'bg-red-50/40 border-red-400 ring-1 ring-red-200'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-500">{h.facilityType}</span>
                    <OrgStatusBadge status={h.status} />
                  </div>
                  <div className="font-bold text-sm text-slate-900">{h.officialName}</div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                    <span>{[h.district, h.city, h.state].filter(Boolean).join(', ')}</span>
                    <span>·</span>
                    <span className="font-mono">{h.documents.length} Docs</span>
                    <span>·</span>
                    <span className={h.accountActivated ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                      {h.accountActivated ? 'Activated' : 'Not Activated'}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7">
            {selectedHospital ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5 shadow-xs text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-slate-500">
                      <Building2 className="w-3.5 h-3.5 text-red-600" />
                      <span className="font-semibold">{selectedHospital.facilityType}</span>
                      <span>·</span>
                      <span className="font-mono">{selectedHospital.registrationNumber}</span>
                      {selectedHospital.bloodBankLicenseNumber && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-emerald-700 font-semibold">
                            BB License: {selectedHospital.bloodBankLicenseNumber}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">
                      {selectedHospital.officialName}
                    </h3>
                    <p className="text-slate-600 mt-0.5">
                      {[
                        selectedHospital.registeredAddress,
                        selectedHospital.area,
                        selectedHospital.district,
                        selectedHospital.city,
                        selectedHospital.state,
                      ]
                        .filter(Boolean)
                        .join(', ')}{' '}
                      — {selectedHospital.pinCode}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <OrgStatusBadge status={selectedHospital.status} />
                    <span className="font-mono text-[11px] text-slate-500">
                      Portal Account: {selectedHospital.accountActivated ? 'Activated' : 'Locked until Activation'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-900 block">Authorized Medical Officer</span>
                    <div className="text-slate-700">
                      {selectedHospital.representative.fullName} ({selectedHospital.representative.designation})
                    </div>
                    <div className="font-mono text-slate-600">
                      {selectedHospital.representative.officialEmail} · {selectedHospital.representative.contactNumber}
                    </div>
                  </div>
                  <div>
                    <span className="font-bold text-slate-900 block">Institutional Operations</span>
                    <div className="text-slate-700">
                      In-House Blood Bank: <strong>{selectedHospital.hasInHouseBloodBank ? 'Yes' : 'No (Linked Externally)'}</strong>
                    </div>
                    <div className="font-mono text-slate-600">
                      Desk: {selectedHospital.emergencyDeskPhone} · Linked Banks: {selectedHospital.linkedBloodBankIds.length}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">
                    Uploaded Institutional Documents ({selectedHospital.documents.length}) — 60s Signed Access
                  </h4>
                  {selectedHospital.documents.length === 0 ? (
                    <p className="text-slate-500">No institutional documents uploaded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedHospital.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 truncate">{doc.originalName}</div>
                            <div className="text-[11px] text-slate-500">
                              {doc.label} · Scan: {doc.scanStatus}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handlePreviewPrivateDoc(doc.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded font-semibold text-slate-700 shrink-0 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <label className="block font-bold text-slate-900">
                    Trust Reviewer Notes / Mandatory Reason for Reject, Suspend, or Needs Correction
                  </label>
                  <textarea
                    rows={2}
                    value={hospitalReasonInput}
                    onChange={(e) => setHospitalReasonInput(e.target.value)}
                    placeholder="Enter verification notes or clear reason (min 8 chars for Needs Correction, Reject, or Suspend)..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleHospitalDecision(selectedHospital.id, 'Under Review')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Mark Under Review</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleHospitalDecision(selectedHospital.id, 'Approved')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve &amp; Issue Activation Token</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleHospitalDecision(selectedHospital.id, 'Needs Correction')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <FileWarning className="w-3.5 h-3.5" />
                      <span>Needs Correction</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleHospitalDecision(selectedHospital.id, 'Rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleHospitalDecision(selectedHospital.id, 'Suspended')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Suspend</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* TAB: Legacy Role Migration Review Queue */}
      {tab === 'migration' && (
        <div className="space-y-4 text-xs">
          {migrationReport && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <span className="text-slate-500 block">Migrated Hospitals</span>
                <span className="font-mono font-bold text-lg text-slate-900 tabular-nums">
                  {migrationReport.migratedHospitalsCount}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Community Orgs</span>
                <span className="font-mono font-bold text-lg text-slate-900 tabular-nums">
                  {migrationReport.communityOrgsCount}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Migrated Camps</span>
                <span className="font-mono font-bold text-lg text-slate-900 tabular-nums">
                  {migrationReport.migratedCampsCount}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Converted Requests</span>
                <span className="font-mono font-bold text-lg text-emerald-700 tabular-nums">
                  {migrationReport.convertedHospitalRequestsCount}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Pending Ambiguous Review</span>
                <span className="font-mono font-bold text-lg text-amber-700 tabular-nums">
                  {flaggedMigrationRequests.length}
                </span>
              </div>
            </div>
          )}

          {flaggedMigrationRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
              All legacy blood requests have been migrated or resolved. Zero ambiguous legacy records remain.
            </div>
          ) : (
            <div className="space-y-3">
              {flaggedMigrationRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-white rounded-xl border border-amber-300 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 font-mono text-slate-500">
                        <ArrowRightLeft className="w-3.5 h-3.5 text-amber-600" />
                        <span className="font-bold text-slate-900">{req.requestCode}</span>
                        <span>·</span>
                        <span>Legacy Role: {req.migratedFromRole || 'recipient'}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1">
                        {req.patientName} · {req.bloodTypeNeeded} ({req.unitsNeeded}u {req.componentNeeded}) —{' '}
                        {req.hospitalName}
                      </h4>
                      <p className="text-slate-600">
                        {req.city}, {req.state} · Submitted {formatDateTimeIST(req.createdAt)}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-amber-100 text-amber-900 font-bold text-[11px]">
                      Ambiguous Institutional Link
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <select
                      value={migrationHospitalSelect[req.id] || approvedHospitals[0]?.id || ''}
                      onChange={(e) =>
                        setMigrationHospitalSelect((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      className="px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
                    >
                      {approvedHospitals.map((h) => (
                        <option key={h.id} value={h.id}>
                          Assign to: {h.officialName} ({h.city})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={migrationNoteInput[req.id] || ''}
                      onChange={(e) =>
                        setMigrationNoteInput((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional migration audit note..."
                      className="px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={approvedHospitals.length === 0}
                      onClick={() => handleResolveMigration(req.id, 'assign_hospital')}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold rounded-lg cursor-pointer"
                    >
                      Assign to Approved Hospital
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveMigration(req.id, 'reject_legacy')}
                      className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      Reject Legacy Request
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Blood Request Authenticity Review Queue */}
      {tab === 'requests' && (
        <AdminRequestVerificationPanel
          token={session.token}
          requests={adminRequests}
          pendingCount={reqPendingCount}
          highRiskCount={reqHighRiskCount}
          appealsOpenCount={reqAppealsCount}
          onReload={reloadAdmin}
        />
      )}

      {/* TAB: Give Beat Trust Engine & Tamper-Evident Audit Console */}
      {tab === 'trust' && (
        <TrustEngineDashboardPanel
          token={session.token}
          hospitals={hospitals}
          organizations={orgs}
          camps={camps}
          requests={adminRequests}
          onParentReload={reloadAdmin}
        />
      )}

      {/* TAB: Public Organization Applications Queue (/organizations/apply) */}
      {tab === 'applications' && (
        <div className="space-y-4">
          {orgApplications.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No public organization applications submitted yet via /organizations/apply.
            </div>
          ) : (
            orgApplications.map((app) => (
              <div key={app.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2 text-slate-500">
                      <span className="font-mono font-bold text-slate-800">{app.id}</span>
                      <span>·</span>
                      <span>{app.organizationType}</span>
                      <span>·</span>
                      <span className="font-mono">{app.registrationNumber}</span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 mt-1">{app.officialName}</h3>
                    <p className="text-slate-600">{app.registeredAddress} · {app.city}, {app.state} — {app.pinCode}</p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full font-mono font-bold text-[11px] ${
                      app.status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : app.status === 'Rejected'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {app.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-800 block">Authorized Signatory</span>
                    <span>{app.representative.fullName} ({app.representative.designation})</span>
                    <span className="block font-mono text-slate-500">{app.representative.officialEmail} · {app.representative.contactNumber}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-800 block">Submitted Documents ({app.documents.length})</span>
                    {app.documents.map((d) => (
                      <span key={d.id} className="block text-slate-600">• {d.title} ({d.fileName})</span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={appNotes[app.id] || ''}
                    onChange={(e) => setAppNotes((prev) => ({ ...prev, [app.id]: e.target.value }))}
                    placeholder="Admin review notes / clarification or rejection reason..."
                    className="flex-1 px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        setActionError(null);
                        setActionSuccess(null);
                        try {
                          await adminOrgApplicationDecisionApi(session.token, app.id, {
                            status: 'Approved',
                            reviewNotes: appNotes[app.id] || 'Approved after compliance verification.',
                          });
                          await reloadAdmin();
                          setActionSuccess(`Application ${app.id} approved and verified organization created.`);
                        } catch (err) {
                          setActionError(err instanceof Error ? err.message : 'Approval failed.');
                        }
                      }}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setActionError(null);
                        setActionSuccess(null);
                        try {
                          await adminOrgApplicationDecisionApi(session.token, app.id, {
                            status: 'UnderClarification',
                            reviewNotes: appNotes[app.id] || '',
                          });
                          await reloadAdmin();
                          setActionSuccess(`Clarification requested for ${app.id}.`);
                        } catch (err) {
                          setActionError(err instanceof Error ? err.message : 'Action failed.');
                        }
                      }}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      Request Info
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setActionError(null);
                        setActionSuccess(null);
                        try {
                          await adminOrgApplicationDecisionApi(session.token, app.id, {
                            status: 'Rejected',
                            reviewNotes: appNotes[app.id] || '',
                          });
                          await reloadAdmin();
                          setActionSuccess(`Application ${app.id} rejected.`);
                        } catch (err) {
                          setActionError(err instanceof Error ? err.message : 'Rejection failed.');
                        }
                      }}
                      className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 1: Organizations Verification */}
      {tab === 'orgs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left List */}
          <div className="lg:col-span-5 space-y-2.5">
            {loading && orgs.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-500">
                Loading organizations...
              </div>
            ) : (
              orgs.map((o) => {
                const expiringDocs = o.documents.filter((d) => {
                  if (!d.expiresAt) return false;
                  const days = (new Date(d.expiresAt).getTime() - Date.now()) / 86400000;
                  return days < 30;
                }).length;

                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedOrgId(o.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-all space-y-1.5 cursor-pointer ${
                      selectedOrg?.id === o.id
                        ? 'bg-red-50/40 border-red-400 ring-1 ring-red-200'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 justify-between text-xs">
                      <span className="font-semibold text-slate-500">
                        {o.organizationType}
                      </span>
                      <OrgStatusBadge status={o.status} />
                    </div>
                    <div className="font-bold text-sm text-slate-900">{o.officialName}</div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                      <span>
                        {[o.district, o.city, o.state].filter(Boolean).join(', ')}
                      </span>
                      <span>·</span>
                      <span className="font-mono">{o.documents.length} Docs</span>
                      {expiringDocs > 0 && (
                        <span className="text-amber-700 font-bold">
                          · {expiringDocs} Expiring Soon
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Inspection & Manual Review Panel */}
          <div className="lg:col-span-7">
            {selectedOrg ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5 shadow-xs text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-slate-500">
                      <span className="font-semibold">
                        {selectedOrg.organizationType}
                      </span>
                      <span>·</span>
                      <span className="font-mono">{selectedOrg.registrationNumber}</span>
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">
                      {selectedOrg.officialName}
                    </h3>
                    <p className="text-slate-600 mt-0.5">
                      {[selectedOrg.registeredAddress, selectedOrg.area, selectedOrg.district, selectedOrg.city, selectedOrg.state].filter(Boolean).join(', ')} — {selectedOrg.pinCode}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <OrgStatusBadge status={selectedOrg.status} />
                    <DemoVerifiedTag verified={selectedOrg.isDemoVerified} />
                  </div>
                </div>

                {/* Private Representative Details */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-900 block">
                    Authorized Community Representative (Private Verification Record)
                  </span>
                  <div className="text-slate-700">
                    {selectedOrg.representative.fullName} ({selectedOrg.representative.designation})
                  </div>
                  <div className="font-mono text-slate-600">
                    {selectedOrg.representative.officialEmail} · {selectedOrg.representative.contactNumber}
                  </div>
                  <div className="text-slate-600">
                    Letter Ref: <span className="font-mono">{selectedOrg.representative.authorizationLetterRef}</span> —{' '}
                    {selectedOrg.representative.authorityProofSummary}
                  </div>
                </div>

                {/* Compliance Reminder for Community Organizations */}
                {!selectedOrg.documents.some((d) => d.category === 'blood_bank_affiliation') && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Community Scope Note:</strong> {selectedOrg.organizationType} accounts organize awareness drives and community blood camps. Any blood donation camp must partner with an Approved Hospital or Licensed Blood Bank for clinical blood collection.
                    </span>
                  </div>
                )}

                {/* Uploaded Private Documents */}
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">
                    Submitted Documents ({selectedOrg.documents.length}) — 60s Signed Access
                  </h4>
                  {selectedOrg.documents.length === 0 ? (
                    <p className="text-slate-500">No documents uploaded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedOrg.documents.map((doc) => {
                        const daysLeft = doc.expiresAt
                          ? Math.ceil((new Date(doc.expiresAt).getTime() - Date.now()) / 86400000)
                          : null;
                        return (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 truncate">{doc.originalName}</div>
                              <div className="text-[11px] text-slate-500">
                                {doc.label} · Scan: {doc.scanStatus}
                                {daysLeft !== null && (
                                  <span className={daysLeft < 30 ? 'text-amber-700 font-bold ml-1.5' : 'ml-1.5'}>
                                    · Expires in {daysLeft}d
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handlePreviewPrivateDoc(doc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded font-semibold text-slate-700 shrink-0 cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Inspect</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Manual Admin Decision Box */}
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <label className="block font-bold text-slate-900">
                    Review Notes / Mandatory Rejection or Clarification Reason
                  </label>
                  <textarea
                    rows={2}
                    value={orgReasonInput}
                    onChange={(e) => setOrgReasonInput(e.target.value)}
                    placeholder="Enter verification notes or clear reason (required for Reject, Suspend, or Request Additional Documents)..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOrgDecision(selectedOrg.id, 'Under Review')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Mark Under Review</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOrgDecision(selectedOrg.id, 'Approved')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve (Demo Verified)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleOrgDecision(selectedOrg.id, 'Additional Documents Required')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <FileWarning className="w-3.5 h-3.5" />
                      <span>Request Docs</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOrgDecision(selectedOrg.id, 'Rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOrgDecision(selectedOrg.id, 'Suspended')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Suspend</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* TAB 2: Blood Camp Authorization & Duplicate / Safety Flagging */}
      {tab === 'camps' && (
        <div className="space-y-4">
          {camps.map((camp) => (
            <div
              key={camp.id}
              className={`bg-white rounded-xl border p-5 shadow-xs space-y-3 text-xs ${
                camp.suspiciousFlag?.flagged ? 'border-amber-400 ring-1 ring-amber-200' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-base font-bold text-slate-900">{camp.campName}</h4>
                    {camp.suspiciousFlag?.flagged && (
                      <span className="inline-flex items-center gap-1 text-amber-800 font-bold">
                        <Flag className="w-3.5 h-3.5 text-amber-600" />
                        <span>Flagged</span>
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 mt-0.5">
                    Organizer: <strong>{camp.orgName}</strong> · Date:{' '}
                    <span className="font-mono">{formatDateIN(camp.proposedDate)}</span> ({camp.startTime}–
                    {camp.endTime} IST) · {[camp.venueName, camp.area, camp.district, camp.city].filter(Boolean).join(', ')} ({camp.pinCode})
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <OrgStatusBadge status={camp.status} />
                  {camp.isDemoVerified && <DemoVerifiedTag verified />}
                </div>
              </div>

              {camp.suspiciousFlag?.flagged && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Suspicious / Duplicate Location Flag:</strong> {camp.suspiciousFlag.reason}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                <div>
                  <span className="font-bold text-slate-800 block">Licensed Blood Bank & License</span>
                  <span className="text-slate-700">
                    {camp.participatingBloodBank} ·{' '}
                    <span className="font-mono">{camp.bloodBankLicenseDetails}</span>
                  </span>
                </div>
                <div>
                  <span className="font-bold text-slate-800 block">Venue NOC & Event Approvals</span>
                  <span className="text-slate-700 font-mono">
                    {camp.venuePermissionRef} · {camp.campApprovalsRef}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-slate-800 block">Medical Team</span>
                  <span className="text-slate-700">{camp.medicalTeamInfo}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-800 block">Safety & Emergency Plan</span>
                  <span className="text-slate-700">{camp.safetyArrangements}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                <input
                  type="text"
                  value={campReasonInputs[camp.id] || ''}
                  onChange={(e) =>
                    setCampReasonInputs((prev) => ({ ...prev, [camp.id]: e.target.value }))
                  }
                  placeholder="Reason / review notes (required for Reject, Cancel, or Request Info)..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                <div className="flex flex-wrap items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => handleCampDecision(camp.id, 'Under Review')}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Under Review
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCampDecision(camp.id, 'Awaiting Medical Partner')}
                    className="px-3 py-1.5 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Await Partner
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCampDecision(camp.id, 'Approved')}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Approve Camp
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCampDecision(camp.id, 'Needs Correction')}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Needs Correction
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCampDecision(camp.id, 'Rejected')}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCampDecision(camp.id, 'Cancelled')}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Cancel Unsafe
                  </button>
                </div>
              </div>

              {/* Duplicate / Suspicious Flag Controls */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={flagInputs[camp.id] || ''}
                  onChange={(e) =>
                    setFlagInputs((prev) => ({ ...prev, [camp.id]: e.target.value }))
                  }
                  placeholder="Optional flag note (e.g. duplicate venue or unverified NOC)"
                  className="flex-1 min-w-[220px] px-3 py-1.5 border border-slate-200 rounded-lg text-[11px]"
                />
                {camp.suspiciousFlag?.flagged ? (
                  <button
                    type="button"
                    onClick={() => handleToggleCampFlag(camp.id, false)}
                    className="px-3 py-1.5 border border-slate-300 hover:bg-slate-50 rounded-lg font-semibold text-slate-700 cursor-pointer"
                  >
                    Clear Risk Flag
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleCampFlag(camp.id, true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-bold cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Flag Suspicious / Duplicate</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: Global Audit Log */}
      {tab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <span>Platform Verification & Security Audit Log</span>
          </h3>
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <div className="font-bold text-slate-900">
                  {log.action}
                  {log.newStatus && (
                    <span className="ml-1.5 font-mono text-[11px] text-slate-600">
                      [{log.previousStatus ? `${log.previousStatus} → ` : ''}
                      {log.newStatus}]
                    </span>
                  )}
                </div>
                <div className="text-slate-500 mt-0.5">
                  {log.entityType.toUpperCase()} · {log.entityName} · Actor: {log.actorRole} ({log.actorId})
                  {log.reason && <span> · Reason: {log.reason}</span>}
                </div>
              </div>
              <span className="font-mono text-[11px] text-slate-400 shrink-0">
                {formatDateTimeIST(log.timestamp)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: Admin-Only Dataset & Environment Controller */}
      {tab === 'dataset' && (
        <div className="space-y-5">
          {/* Real vs. Synthetic Separation Telemetry */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-white rounded-xl border border-emerald-200 p-4 space-y-1">
              <span className="font-semibold text-emerald-800 block">Verified Real Donors</span>
              <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums block">
                {datasetStatus ? datasetStatus.realRegisteredDonors.toLocaleString('en-IN') : '—'}
              </span>
              <span className="text-[11px] text-slate-500">
                {datasetStatus?.verifiedActiveDonors ?? 0} verified active · Never mixed with synthetic counts
              </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
              <span className="font-semibold text-slate-600 block">Synthetic Donors (Seeded)</span>
              <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums block">
                {datasetStatus ? datasetStatus.syntheticTotalSeededDonors.toLocaleString('en-IN') : '—'}
              </span>
              <span className="text-[11px] text-slate-500">
                {datasetStatus?.demoEnvironmentEnabled
                  ? `${datasetStatus.syntheticDonorsCount.toLocaleString('en-IN')} active in directory`
                  : 'Hidden in Real-Only mode'}
              </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
              <span className="font-semibold text-slate-600 block">Synthetic Requests / Orgs / Camps</span>
              <span className="text-xl font-extrabold font-mono text-slate-900 tabular-nums block">
                {datasetStatus
                  ? `${datasetStatus.syntheticTotalSeededRequests} / ${datasetStatus.syntheticTotalSeededOrgs} / ${datasetStatus.syntheticTotalSeededCamps}`
                  : '—'}
              </span>
              <span className="text-[11px] text-slate-500">
                Real approved orgs: {datasetStatus?.realApprovedOrgsCount ?? 0}
              </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
              <span className="font-semibold text-slate-600 block">Environment Mode</span>
              <span
                className={`text-sm font-extrabold block ${
                  datasetStatus?.demoEnvironmentEnabled ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {datasetStatus?.demoEnvironmentEnabled
                  ? 'Demo Environment Active'
                  : 'Real-Only Production Isolation'}
              </span>
              <span className="text-[11px] text-slate-500">
                {datasetStatus?.lastSeededAt
                  ? `Seeded: ${formatDateTimeIST(datasetStatus.lastSeededAt)}`
                  : 'Not seeded yet'}
              </span>
            </div>
          </div>

          {/* Environment Mode Toggle Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Database className="w-4 h-4 text-red-600" />
                <span>Demo Environment Layer Control</span>
              </h3>
              <p className="text-slate-600 max-w-2xl">
                Toggle whether the seeded pan-India synthetic dataset appears in directory search, regional statistics, and the India map. Turning this off isolates public views strictly to real user-submitted records while retaining your seeded cache.
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
              <button
                type="button"
                disabled={datasetBusy}
                onClick={() => handleToggleEnvironment(true)}
                className={`px-3 py-1.5 rounded-md font-bold cursor-pointer ${
                  datasetStatus?.demoEnvironmentEnabled
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Demo Layer ON
              </button>
              <button
                type="button"
                disabled={datasetBusy}
                onClick={() => handleToggleEnvironment(false)}
                className={`px-3 py-1.5 rounded-md font-bold cursor-pointer ${
                  datasetStatus?.demoEnvironmentEnabled === false
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Real-Only Isolation
              </button>
            </div>
          </div>

          {/* Configurable Dataset Generator & Actions */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Seed, Regenerate &amp; Clear Synthetic Prototype Dataset
              </h3>
              <p className="text-slate-500 mt-0.5">
                All synthetic IDs (`SYN-DON-*`, `SYN-REQ-*`, `SYN-ORG-*`, `SYN-CMP-*`) are stored separately in `.private_data/synthetic_demo.json` and isolated from telecom callback relays. Clearing demo data never touches real donor registrations or verified organizations.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Donors</label>
                <input
                  type="number"
                  min={100}
                  max={25000}
                  value={seedDonorsCount}
                  onChange={(e) => setSeedDonorsCount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Requests</label>
                <input
                  type="number"
                  min={10}
                  max={2000}
                  value={seedRequestsCount}
                  onChange={(e) => setSeedRequestsCount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Orgs</label>
                <input
                  type="number"
                  min={10}
                  max={1000}
                  value={seedOrgsCount}
                  onChange={(e) => setSeedOrgsCount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Camps</label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={seedCampsCount}
                  onChange={(e) => setSeedCampsCount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Seed #</label>
                <input
                  type="number"
                  value={seedNumber}
                  onChange={(e) => setSeedNumber(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">O+ Weight %</label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={bgWeightOPlus}
                  onChange={(e) => setBgWeightOPlus(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">B+ Weight %</label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={bgWeightBPlus}
                  onChange={(e) => setBgWeightBPlus(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">O- Weight %</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={bgWeightONeg}
                  onChange={(e) => setBgWeightONeg(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={datasetBusy}
                onClick={handleAdminSeed}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-bold rounded-lg cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{datasetBusy ? 'Working...' : 'Seed Demo Data'}</span>
              </button>

              <button
                type="button"
                disabled={datasetBusy}
                onClick={handleAdminRegenerate}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-bold rounded-lg cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${datasetBusy ? 'animate-spin' : ''}`} />
                <span>Regenerate Dataset</span>
              </button>

              <button
                type="button"
                disabled={datasetBusy}
                onClick={handleAdminClearDemoData}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-red-300 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-800 font-bold rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Demo Data</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

