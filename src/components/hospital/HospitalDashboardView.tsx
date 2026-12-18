import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Droplets,
  FilePlus2,
  History,
  LayoutDashboard,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  BloodComponent,
  BloodType,
  EmergencyRequest,
  UrgencyLevel,
} from '../../types/blood';
import { HospitalStaffRole } from '../../types/hospital';
import {
  addHospitalStaffApi,
  confirmCampMedicalPartnerApi,
  confirmHospitalRequestApi,
  createHospitalBloodRequestApi,
  fetchHospitalDashboardApi,
  HospitalDashboardPayload,
  markHospitalNotificationsReadApi,
  removeHospitalStaffApi,
  respondToOrgPartnershipApi,
  toggleHospitalBloodBankLinkApi,
  updateHospitalProfileApi,
  updateHospitalRequestStatusApi,
} from '../../services/hospitalApi';
import { AuthSession } from '../../services/orgApi';
import { OrgStatusBadge } from '../org/OrgStatusBadge';

type HospitalNavKey =
  | 'overview'
  | 'create_request'
  | 'my_requests'
  | 'request_tracking'
  | 'request_history'
  | 'blood_banks'
  | 'staff'
  | 'notifications'
  | 'profile'
  | 'settings';

interface HospitalDashboardViewProps {
  session: AuthSession;
  onLogout: () => void;
  onRequestsChanged?: () => void;
}

const BLOOD_TYPES: BloodType[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];
const BLOOD_COMPONENTS: BloodComponent[] = [
  'Whole Blood',
  'Red Blood Cells (PRBC)',
  'Platelets (Fresh Donor)',
  'Fresh Frozen Plasma',
];
const URGENCY_LEVELS: UrgencyLevel[] = ['Critical', 'Urgent', 'Standard'];
const CASE_TYPES: EmergencyRequest['caseType'][] = [
  'Trauma / Emergency',
  'Surgical Case',
  'Maternal / Delivery',
  'Hematology / Oncology',
  'Pediatric Care',
  'ICU Critical',
];
const STAFF_ROLES: HospitalStaffRole[] = [
  'Medical Director',
  'Blood Bank Officer',
  'Request Coordinator',
  'Viewer',
];

const ACTIVE_REQUEST_STATUSES = new Set([
  'Submitted',
  'Under Review',
  'Needs Correction',
  'Approved',
  'Matching',
  'Coordination',
  'Verified',
]);

export const HospitalDashboardView: React.FC<HospitalDashboardViewProps> = ({
  session,
  onLogout,
  onRequestsChanged,
}) => {
  const [nav, setNav] = useState<HospitalNavKey>('overview');
  const [data, setData] = useState<HospitalDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const dashboardFetchGeneration = useRef(0);

  // Create blood request form state
  const [patientName, setPatientName] = useState('');
  const [bloodTypeNeeded, setBloodTypeNeeded] = useState<BloodType>('O-');
  const [componentNeeded, setComponentNeeded] = useState<BloodComponent>('Red Blood Cells (PRBC)');
  const [unitsNeeded, setUnitsNeeded] = useState(2);
  const [department, setDepartment] = useState('Emergency & Trauma ICU');
  const [urgency, setUrgency] = useState<UrgencyLevel>('Critical');
  const [caseType, setCaseType] = useState<EmergencyRequest['caseType']>('Trauma / Emergency');
  const [requiredInHours, setRequiredInHours] = useState(6);
  const [requisitionRef, setRequisitionRef] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [creatingReq, setCreatingReq] = useState(false);

  // Staff form state
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffDesignation, setStaffDesignation] = useState('Transfusion Officer');
  const [staffRole, setStaffRole] = useState<HospitalStaffRole>('Request Coordinator');
  const [staffPhone, setStaffPhone] = useState('');
  const [addingStaff, setAddingStaff] = useState(false);

  // Profile edit state
  const [profileOfficialName, setProfileOfficialName] = useState('');
  const [profileRegNo, setProfileRegNo] = useState('');
  const [profileBBNo, setProfileBBNo] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileEmergencyPhone, setProfileEmergencyPhone] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [profileWebsite, setProfileWebsite] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadDashboard = useCallback(async () => {
    const generation = ++dashboardFetchGeneration.current;
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchHospitalDashboardApi(session.token, session.hospitalId);
      if (generation !== dashboardFetchGeneration.current) return;
      setData(payload);
      setProfileOfficialName(payload.hospital.officialName);
      setProfileRegNo(payload.hospital.registrationNumber);
      setProfileBBNo(payload.hospital.bloodBankLicenseNumber || '');
      setProfilePhone(payload.hospital.officialPhone);
      setProfileEmergencyPhone(payload.hospital.emergencyDeskPhone || '');
      setProfileAddress(payload.hospital.registeredAddress);
      setProfileWebsite(payload.hospital.website || '');
    } catch (err) {
      if (generation === dashboardFetchGeneration.current) {
        setError(err instanceof Error ? err.message : 'Unable to load hospital workspace.');
      }
    } finally {
      if (generation === dashboardFetchGeneration.current) setLoading(false);
    }
  }, [session.token, session.hospitalId]);

  useEffect(() => {
    setData(null);
    void loadDashboard();
    return () => {
      dashboardFetchGeneration.current += 1;
    };
  }, [loadDashboard]);

  const canSubmitBloodRequests = Boolean(
    data?.hospital && data.hospital.accountActivated && data.hospital.status === 'Approved'
  );

  const activeRequests = useMemo(() => {
    if (!data) return [];
    return data.requests.filter(
      (r) =>
        ACTIVE_REQUEST_STATUSES.has(r.lifecycleStatus || 'Submitted') ||
        r.status === 'active' ||
        r.status === 'in-progress'
    );
  }, [data]);

  const historyRequests = useMemo(() => {
    if (!data) return [];
    return data.requests.filter(
      (r) =>
        ['Fulfilled', 'Cancelled', 'Rejected', 'Expired'].includes(r.lifecycleStatus || '') ||
        r.status === 'fulfilled'
    );
  }, [data]);

  const totalUnitsRequested = useMemo(
    () => activeRequests.reduce((sum, r) => sum + (Number(r.unitsNeeded) || 0), 0),
    [activeRequests]
  );

  const unreadNotifCount = useMemo(
    () => (data?.notifications || []).filter((n) => !n.read).length,
    [data]
  );

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCreatingReq(true);
    try {
      const res = await createHospitalBloodRequestApi(session.token, {
        patientName: patientName.trim(),
        bloodTypeNeeded,
        componentNeeded,
        unitsNeeded,
        department: department.trim(),
        urgency,
        caseType,
        requiredInHours,
        requisitionRef: requisitionRef.trim(),
        contactPerson: contactPerson.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setNotice(
        `Blood requirement ${res.request.requestCode} submitted (${res.request.lifecycleStatus || 'Submitted'}). Eligible nearby donors notified: ${res.notifiedDonors}.`
      );
      setPatientName('');
      setRequisitionRef('');
      setNotes('');
      await loadDashboard();
      onRequestsChanged?.();
      setNav('my_requests');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create blood request.');
    } finally {
      setCreatingReq(false);
    }
  };

  const handleLifecycleChange = async (
    requestId: string,
    status: 'Matching' | 'Coordination' | 'Fulfilled' | 'Cancelled'
  ) => {
    setError(null);
    setNotice(null);
    try {
      await updateHospitalRequestStatusApi(session.token, requestId, status);
      setNotice(`Request updated to ${status}.`);
      await loadDashboard();
      onRequestsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update request lifecycle.');
    }
  };

  const handleInstitutionalConfirm = async (
    requestId: string,
    action: 'confirm' | 'decline'
  ) => {
    setError(null);
    setNotice(null);
    try {
      const res = await confirmHospitalRequestApi(session.token, requestId, {
        action,
        institutionalReference: `HOSP-CONF-${Date.now().toString().slice(-4)}`,
      });
      setNotice(
        action === 'confirm'
          ? `Confirmed request ${res.request.requestCode}. Dispatched alerts to ${res.notifiedDonors ?? 0} matching donors.`
          : `Declined request ${res.request.requestCode}.`
      );
      await loadDashboard();
      onRequestsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirmation failed.');
    }
  };

  const handleToggleBloodBank = async (bloodBankId: string, unlink: boolean) => {
    setError(null);
    setNotice(null);
    try {
      await toggleHospitalBloodBankLinkApi(session.token, bloodBankId, unlink);
      setNotice(unlink ? 'Blood bank link removed.' : 'Blood bank linked for active stock coordination.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update blood bank link.');
    }
  };

  const handleConfirmCampPartner = async (campId: string, action: 'confirm' | 'decline') => {
    setError(null);
    setNotice(null);
    try {
      const res = await confirmCampMedicalPartnerApi(session.token, campId, action);
      setNotice(
        action === 'confirm'
          ? `Confirmed medical supervision for community camp "${res.camp.campName}".`
          : `Declined medical supervision for camp "${res.camp.campName}".`
      );
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm community camp partner.');
    }
  };

  const [selectedPartnership, setSelectedPartnership] = useState<any | null>(null);
  const [partnershipOrgDetail, setPartnershipOrgDetail] = useState<any | null>(null);
  const [loadingOrgDetail, setLoadingOrgDetail] = useState(false);

  const [bbCityFilter, setBbCityFilter] = useState('');
  const [bbRequests, setBbRequests] = useState<any[]>([]);
  const [bbReqForm, setBbReqForm] = useState({
    bloodBankId: '',
    bloodGroup: 'O+',
    component: 'Whole Blood',
    quantity: 1,
    patientReference: '',
    notes: '',
  });
  const [bbReqSubmitting, setBbReqSubmitting] = useState(false);

  const loadBbRequests = async () => {
    try {
      const res = await fetch('/api/hospital/blood-bank-requests', {
        headers: { Authorization: `Bearer ${session.token}` },
        credentials: 'include',
      });
      if (res.ok) {
        const json = await res.json();
        setBbRequests(json.requests || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (nav === 'blood_banks') {
      loadBbRequests();
    }
  }, [nav]);

  const handleSubmitBloodBankRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bbReqForm.bloodBankId || !bbReqForm.patientReference.trim()) {
      setError('Please select a blood bank and enter a patient/request reference.');
      return;
    }
    setBbReqSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/hospital/blood-bank-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        credentials: 'include',
        body: JSON.stringify(bbReqForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'Failed to submit blood bank request.');
        return;
      }
      setNotice('Blood bank unit request submitted.');
      setBbReqForm({ ...bbReqForm, patientReference: '', notes: '' });
      await loadBbRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error submitting blood bank request.');
    } finally {
      setBbReqSubmitting(false);
    }
  };

  const handleOpenPartnershipDetail = async (partnership: any) => {
    setSelectedPartnership(partnership);
    setPartnershipOrgDetail(null);
    if (partnership.orgId) {
      setLoadingOrgDetail(true);
      try {
        const res = await fetch(`/api/public/organizations/${encodeURIComponent(partnership.orgId)}`);
        if (res.ok) {
          const json = await res.json();
          setPartnershipOrgDetail(json.organization || null);
        }
      } catch {
        // Fallback to partnership fields
      } finally {
        setLoadingOrgDetail(false);
      }
    }
  };

  const handleRespondPartnership = async (
    partnershipId: string,
    decision: 'Confirmed' | 'Declined'
  ) => {
    setError(null);
    setNotice(null);
    try {
      await respondToOrgPartnershipApi(session.token, partnershipId, decision);
      setNotice(`Partnership request marked ${decision}.`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to respond to partnership request.');
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingStaff(true);
    setError(null);
    setNotice(null);
    try {
      await addHospitalStaffApi(session.token, {
        fullName: staffName.trim(),
        email: staffEmail.trim(),
        designation: staffDesignation.trim(),
        staffRole,
        phone: staffPhone.trim() || undefined,
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPhone('');
      setNotice('Hospital staff member added.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add staff member.');
    } finally {
      setAddingStaff(false);
    }
  };

  const handleRemoveStaff = async (staffId: string) => {
    setError(null);
    setNotice(null);
    try {
      await removeHospitalStaffApi(session.token, staffId);
      setNotice('Staff member removed.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove staff member.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      const res = await updateHospitalProfileApi(session.token, {
        officialName: profileOfficialName.trim(),
        registrationNumber: profileRegNo.trim(),
        bloodBankLicenseNumber: profileBBNo.trim() || undefined,
        officialPhone: profilePhone.trim(),
        emergencyDeskPhone: profileEmergencyPhone.trim(),
        registeredAddress: profileAddress.trim(),
        website: profileWebsite.trim() || undefined,
      });
      setNotice(
        res.revertedForReview
          ? 'Profile saved. Sensitive registration fields changed — institutional status reverted to Under Review for Trust Engine re-verification.'
          : 'Institutional contact details updated.'
      );
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update hospital profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await markHospitalNotificationsReadApi(session.token);
      await loadDashboard();
    } catch {
      // ignore
    }
  };

  const navItems: Array<{ key: HospitalNavKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'create_request', label: 'Create Blood Request', icon: <FilePlus2 className="w-4 h-4" /> },
    { key: 'my_requests', label: 'My Blood Requests', icon: <Droplets className="w-4 h-4" />, badge: activeRequests.length },
    { key: 'request_tracking', label: 'Request Tracking', icon: <Activity className="w-4 h-4" /> },
    { key: 'request_history', label: 'Request History', icon: <History className="w-4 h-4" /> },
    {
      key: 'blood_banks',
      label: 'Blood Bank Coordination',
      icon: <Link2 className="w-4 h-4" />,
      badge: (data?.campPartnerQueue.length || 0) + (data?.partnershipRequests.filter((p) => p.status === 'Pending Hospital Confirmation').length || 0),
    },
    { key: 'staff', label: 'Staff Management', icon: <Users className="w-4 h-4" /> },
    { key: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, badge: unreadNotifCount },
    { key: 'profile', label: 'Hospital Profile', icon: <Building2 className="w-4 h-4" /> },
    { key: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-center text-sm text-slate-600">
        Loading Hospital &amp; Blood Bank workspace...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-white border border-red-200 rounded-2xl p-6 space-y-3">
          <div className="text-sm font-bold text-red-700">Hospital Workspace Unavailable</div>
          <p className="text-xs text-slate-600">{error || 'Unable to load hospital record.'}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const hospital = data.hospital;

  return (
    <div className="gb-portal gb-hospital-portal max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      {/* Header Banner */}
      <div className="gb-portal-identity bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-red-700">
              Hospital / Blood Bank Portal
            </span>
            <OrgStatusBadge status={hospital.status} />
            {hospital.hasInHouseBloodBank && (
              <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                In-House Blood Bank Licensed
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {hospital.officialName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Manage hospital blood requirements and coordinate with authorized blood banks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {canSubmitBloodRequests && (
            <button
              type="button"
              onClick={() => setNav('create_request')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Patient Blood Request
            </button>
          )}
        </div>
      </div>

      {!canSubmitBloodRequests && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Verification Required Before Request Creation</p>
            <p>
              Institutional status is <strong>{hospital.status}</strong> (Activated: {hospital.accountActivated ? 'Yes' : 'No'}). Only Approved &amp; Activated medical institutions can dispatch blood requests to donors.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {notice && (
        <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="gb-workspace-layout grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
        {/* Left Navigation Sidebar */}
        <aside className="gb-workspace-nav bg-white border border-slate-200 rounded-2xl p-2.5 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const active = nav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setNav(item.key)}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-red-50 text-red-800 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono tabular-nums text-[10px] font-semibold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <div className="hidden lg:block my-1.5 border-t border-slate-200" />
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </aside>

        {/* Workspace Content */}
        <main className="min-w-0 space-y-6">
          {nav === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500">Active Blood Requests</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {activeRequests.length}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    <span className="tabular-nums">{totalUnitsRequested}</span> units currently requested
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500">Linked Blood Banks</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {data.linkedBloodBanks.length}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Authorized supply partners
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500">Camp Supervision Queue</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {data.campPartnerQueue.length}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Awaiting hospital confirmation
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500">Authorized Staff</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {data.staffMembers.length}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Facility RBAC coordinators
                  </div>
                </div>
              </div>

              {/* Active Requests Snapshot Table */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Active Institutional Blood Requests</h2>
                    <p className="text-xs text-slate-500">Recent patient requirements and verification readiness</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNav('my_requests')}
                    className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                {activeRequests.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">
                    No active blood requirements. Create a new blood request when clinically needed.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3 font-semibold">Code</th>
                          <th className="px-4 py-3 font-semibold">Case Ref</th>
                          <th className="px-4 py-3 font-semibold">Group / Component</th>
                          <th className="px-4 py-3 font-semibold">Units</th>
                          <th className="px-4 py-3 font-semibold">Lifecycle</th>
                          <th className="px-4 py-3 font-semibold">Donor Responses</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {activeRequests.slice(0, 6).map((req) => (
                          <tr key={req.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                              {req.requestCode}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              <div className="font-medium">{req.patientName}</div>
                              <div className="text-[11px] text-slate-500">{req.department || req.caseType}</div>
                            </td>
                            <td className="px-4 py-3 text-slate-800">
                              <span className="font-bold text-red-700">{req.bloodTypeNeeded}</span>{' '}
                              &middot; {req.componentNeeded}
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums text-slate-800">
                              {req.unitsFulfilled}/{req.unitsNeeded}
                            </td>
                            <td className="px-4 py-3">
                              <OrgStatusBadge status={req.lifecycleStatus || req.status} />
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                              {req.responses?.length || 0} pledged
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {nav === 'create_request' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Create Patient Blood Request</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Use a privacy-safe case alias (no full medical records or sensitive patient phone numbers in public donor alerts).
                </p>
              </div>
              {!canSubmitBloodRequests ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Request submission is disabled until your Hospital / Blood Bank status is Approved and activated.
                </div>
              ) : (
                <form onSubmit={handleCreateRequest} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Patient Case Alias / Ward Ref *
                    </label>
                    <input
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="e.g., Trauma ICU Case #402"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Hospital Requisition Reference *
                    </label>
                    <input
                      type="text"
                      required
                      value={requisitionRef}
                      onChange={(e) => setRequisitionRef(e.target.value)}
                      placeholder="e.g., REQ-VH-2026-884"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Blood Group Required *</label>
                    <select
                      value={bloodTypeNeeded}
                      onChange={(e) => setBloodTypeNeeded(e.target.value as BloodType)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    >
                      {BLOOD_TYPES.map((bt) => (
                        <option key={bt} value={bt}>
                          {bt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Blood Component *</label>
                    <select
                      value={componentNeeded}
                      onChange={(e) => setComponentNeeded(e.target.value as BloodComponent)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    >
                      {BLOOD_COMPONENTS.map((comp) => (
                        <option key={comp} value={comp}>
                          {comp}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Units Requested (1-20) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={20}
                      value={unitsNeeded}
                      onChange={(e) => setUnitsNeeded(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Required Within (Hours) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={168}
                      value={requiredInHours}
                      onChange={(e) => setRequiredInHours(Math.max(1, Number(e.target.value) || 4))}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hospital Department *</label>
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Urgency *</label>
                    <select
                      value={urgency}
                      onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    >
                      {URGENCY_LEVELS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Clinical Case Category *</label>
                    <select
                      value={caseType}
                      onChange={(e) => setCaseType(e.target.value as EmergencyRequest['caseType'])}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    >
                      {CASE_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Coordinating Duty Officer</label>
                    <input
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      placeholder={hospital.representative.fullName}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Blood Bank Desk Contact</label>
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder={hospital.emergencyDeskPhone || hospital.officialPhone}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Clinical &amp; Crossmatch Notes</label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Crossmatch counter window, donor reporting instructions, or special irradiation notes (avoid full patient PII)"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={creatingReq}
                      className="px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {creatingReq ? 'Submitting Requirement...' : 'Submit Patient Blood Request'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {(nav === 'my_requests' || nav === 'request_tracking') && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {nav === 'my_requests' ? 'My Active Blood Requests' : 'Live Request Tracking & Coordination'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Confirm pending requests, advance matching/coordination stages, or mark fulfilled.
                  </p>
                </div>
              </div>
              {activeRequests.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No active requests found for this institution.</div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {activeRequests.map((req) => (
                    <div key={req.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                            {req.requestCode}
                          </span>
                          <span className="text-xs font-bold text-red-700">{req.bloodTypeNeeded}</span>
                          <span className="text-xs text-slate-600">{req.componentNeeded}</span>
                          <OrgStatusBadge status={req.lifecycleStatus || req.status} />
                        </div>
                        <div className="text-sm font-semibold text-slate-900">
                          {req.patientName} &middot;{' '}
                          <span className="font-normal text-slate-600">
                            {req.unitsFulfilled}/{req.unitsNeeded} units ({req.urgency})
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex flex-wrap gap-3 tabular-nums">
                          <span>Dept: {req.department || req.caseType}</span>
                          <span>Ref: {req.requisitionRef || 'Pending'}</span>
                          <span>Pledged donors: {req.responses?.length || 0}</span>
                          <span>Created: {new Date(req.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!req.hospitalConfirmation?.confirmed && req.lifecycleStatus !== 'Rejected' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleInstitutionalConfirm(req.id, 'confirm')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirm Request
                            </button>
                            <button
                              type="button"
                              onClick={() => handleInstitutionalConfirm(req.id, 'decline')}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                            >
                              Decline
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleLifecycleChange(req.id, 'Matching')}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          Matching
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLifecycleChange(req.id, 'Coordination')}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          Coordination
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLifecycleChange(req.id, 'Fulfilled')}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark Fulfilled
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLifecycleChange(req.id, 'Cancelled')}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {nav === 'request_history' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Completed &amp; Closed Blood Request History</h2>
              </div>
              {historyRequests.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No historical completed or cancelled requests yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Code</th>
                        <th className="px-4 py-3 font-semibold">Case Alias</th>
                        <th className="px-4 py-3 font-semibold">Group</th>
                        <th className="px-4 py-3 font-semibold">Units</th>
                        <th className="px-4 py-3 font-semibold">Final Status</th>
                        <th className="px-4 py-3 font-semibold">Updated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {historyRequests.map((req) => (
                        <tr key={req.id}>
                          <td className="px-5 py-3 font-mono tabular-nums font-semibold">{req.requestCode}</td>
                          <td className="px-4 py-3 text-slate-800">{req.patientName}</td>
                          <td className="px-4 py-3 font-bold text-red-700">{req.bloodTypeNeeded}</td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            {req.unitsFulfilled}/{req.unitsNeeded}
                          </td>
                          <td className="px-4 py-3">
                            <OrgStatusBadge status={req.lifecycleStatus || req.status} />
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                            {new Date(req.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {nav === 'blood_banks' && (
            <div className="space-y-6">
              {/* Blood Bank Links */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Linked &amp; Available Approved Blood Banks</h2>
                  <p className="text-xs text-slate-500">
                    Link verified blood banks for unit crossmatch and stock coordination.
                  </p>
                </div>
                <div className="divide-y divide-slate-200">
                  {data.linkedBloodBanks.map((bb) => (
                    <div key={bb.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs">
                        <div className="font-semibold text-slate-900 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          {bb.officialName}
                        </div>
                        <div className="text-slate-600 mt-0.5 font-mono tabular-nums">
                          {bb.city}, {bb.state} &middot; License: {bb.bloodBankLicenseNumber || bb.registrationNumber}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleBloodBank(bb.id, true)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        Unlink
                      </button>
                    </div>
                  ))}
                  {data.availableBloodBanks.map((bb) => (
                    <div key={bb.id} className="p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/40">
                      <div className="text-xs">
                        <div className="font-semibold text-slate-900">{bb.officialName}</div>
                        <div className="text-slate-600 mt-0.5 font-mono tabular-nums">
                          {bb.city}, {bb.state} &middot; License: {bb.bloodBankLicenseNumber || bb.registrationNumber}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleBloodBank(bb.id, false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Link Blood Bank
                      </button>
                    </div>
                  ))}
                  {data.linkedBloodBanks.length === 0 && data.availableBloodBanks.length === 0 && (
                    <div className="p-5 text-xs text-slate-500">No external approved blood banks listed yet.</div>
                  )}
                </div>
              </div>

              {/* Request Blood Units from Blood Bank (Separate from Donor SOS) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Request Units from Registered Blood Bank</h2>
                  <p className="text-xs text-slate-500">
                    Submit a formal blood bank stock request (separate from Donor SOS matching). Blood banks only receive the request reference, not full patient records.
                  </p>
                </div>
                <form onSubmit={handleSubmitBloodBankRequest} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Select Blood Bank</label>
                    <select
                      value={bbReqForm.bloodBankId}
                      onChange={(e) => setBbReqForm({ ...bbReqForm, bloodBankId: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                      required
                    >
                      <option value="">-- Choose Blood Bank --</option>
                      {[...data.linkedBloodBanks, ...data.availableBloodBanks].map((bb) => (
                        <option key={bb.id} value={bb.id}>
                          {bb.officialName} ({bb.city})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
                    <select
                      value={bbReqForm.bloodGroup}
                      onChange={(e) => setBbReqForm({ ...bbReqForm, bloodGroup: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    >
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Component</label>
                    <select
                      value={bbReqForm.component}
                      onChange={(e) => setBbReqForm({ ...bbReqForm, component: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    >
                      {['Whole Blood', 'Packed Red Cells (PRBC)', 'Platelets', 'Fresh Frozen Plasma (FFP)', 'Cryoprecipitate'].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Quantity (Units)</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={bbReqForm.quantity}
                      onChange={(e) => setBbReqForm({ ...bbReqForm, quantity: Math.max(1, Number(e.target.value) || 1) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Patient / Requisition Reference</label>
                    <input
                      type="text"
                      value={bbReqForm.patientReference}
                      onChange={(e) => setBbReqForm({ ...bbReqForm, patientReference: e.target.value })}
                      placeholder="e.g. REQ-2026-0412"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                      required
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={bbReqSubmitting}
                      className="w-full px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-lg cursor-pointer"
                    >
                      {bbReqSubmitting ? 'Submitting...' : 'Submit Blood Bank Request'}
                    </button>
                  </div>
                </form>

                {bbRequests.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <h3 className="text-xs font-bold text-slate-700 uppercase">Recent Blood Bank Requests ({bbRequests.length})</h3>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {bbRequests.map((r) => (
                        <div key={r.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-bold text-slate-900">{r.bloodBankName}</span>
                            <span className="text-slate-500"> · {r.quantity}x {r.bloodGroup} ({r.component}) · Ref: {r.patientReference}</span>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            {r.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Community Camp Medical Supervision Queue */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">
                    Community Blood Camp Medical Supervision Requests
                  </h2>
                  <p className="text-xs text-slate-500">
                    Community organizations proposing voluntary blood camps must receive medical supervision confirmation from your licensed institution before Trust Oversight approval.
                  </p>
                </div>
                {data.campPartnerQueue.length === 0 ? (
                  <div className="p-5 text-xs text-slate-500">No community camps awaiting your medical confirmation.</div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {data.campPartnerQueue.map((camp) => (
                      <div key={camp.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs space-y-1">
                          <div className="font-semibold text-slate-900">
                            {camp.campName} <span className="font-normal text-slate-500">by {camp.orgName}</span>
                          </div>
                          <div className="text-slate-600 tabular-nums">
                            Date: {camp.proposedDate} ({camp.startTime}–{camp.endTime}) &middot; Venue: {camp.venueName}, {camp.city} &middot; Capacity: {camp.expectedCapacity}
                          </div>
                          <div className="text-slate-500">Medical team note: {camp.medicalTeamInfo}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleConfirmCampPartner(camp.id, 'confirm')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm Medical Partner
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmCampPartner(camp.id, 'decline')}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-red-700 cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Org Partnership Requests */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Organization Partnership Requests</h2>
                </div>
                {data.partnershipRequests.length === 0 ? (
                  <div className="p-5 text-xs text-slate-500">No community partnership requests received yet.</div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {data.partnershipRequests.map((p) => (
                      <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {p.orgName} &mdash; <span className="font-normal text-slate-600">{p.purpose}</span>
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {p.notes || 'No extra notes'} {p.proposedDate ? `· Proposed: ${p.proposedDate}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <OrgStatusBadge status={p.status} />
                          <button
                            type="button"
                            onClick={() => handleOpenPartnershipDetail(p)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                          >
                            View Full Profile
                          </button>
                          {p.status === 'Pending Hospital Confirmation' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRespondPartnership(p.id, 'Confirmed')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                              >
                                Accept Partnership
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRespondPartnership(p.id, 'Declined')}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-red-700 font-medium cursor-pointer"
                              >
                                Reject Partnership
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {nav === 'staff' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <UserPlus className="w-4 h-4 text-red-700" />
                  Add Authorized Hospital Staff Member
                </div>
                <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <input
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Full Name *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                  />
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="Official Email *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                  />
                  <input
                    type="text"
                    required
                    value={staffDesignation}
                    onChange={(e) => setStaffDesignation(e.target.value)}
                    placeholder="Designation *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                  />
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as HospitalStaffRole)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                  >
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={addingStaff}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {addingStaff ? 'Adding...' : 'Add Staff'}
                  </button>
                </form>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Hospital Staff Directory</h2>
                </div>
                <div className="divide-y divide-slate-200">
                  {data.staffMembers.map((m) => (
                    <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {m.fullName} &middot; <span className="text-red-700">{m.staffRole}</span>
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          {m.designation} &middot; {m.email} {m.phone ? `· ${m.phone}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStaff(m.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-red-700 hover:bg-red-50 font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  ))}
                  {data.staffMembers.length === 0 && (
                    <div className="p-5 text-xs text-slate-500">No additional staff coordinators added yet.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {nav === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Institutional Notifications</h2>
                {unreadNotifCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkNotificationsRead}
                    className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-200">
                {data.notifications.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">No notifications yet.</div>
                ) : (
                  data.notifications.map((n) => (
                    <div key={n.id} className={`p-4 text-xs ${n.read ? 'bg-white' : 'bg-red-50/30'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{n.title}</span>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-1">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {nav === 'profile' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Institutional Profile &amp; Licensing</h2>
                <p className="text-xs text-amber-800 mt-1">
                  Note: Updating official name, registration number, blood bank license, or registered address triggers Trust Engine re-verification and sets status back to Under Review.
                </p>
              </div>
              <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Institution Name</label>
                  <input
                    type="text"
                    required
                    value={profileOfficialName}
                    onChange={(e) => setProfileOfficialName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Registration Number</label>
                  <input
                    type="text"
                    required
                    value={profileRegNo}
                    onChange={(e) => setProfileRegNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Blood Bank License Number</label>
                  <input
                    type="text"
                    value={profileBBNo}
                    onChange={(e) => setProfileBBNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Phone</label>
                  <input
                    type="tel"
                    required
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">24x7 Emergency Desk Phone</label>
                  <input
                    type="tel"
                    value={profileEmergencyPhone}
                    onChange={(e) => setProfileEmergencyPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Website</label>
                  <input
                    type="url"
                    value={profileWebsite}
                    onChange={(e) => setProfileWebsite(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Registered Address</label>
                  <input
                    type="text"
                    required
                    value={profileAddress}
                    onChange={(e) => setProfileAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingProfile ? 'Saving...' : 'Save Institutional Profile'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {nav === 'settings' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-xs">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-red-700" />
                Institutional Verification &amp; Access Summary
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-slate-500">Hospital Entity ID</div>
                  <div className="font-mono font-semibold text-slate-900">{hospital.id}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-slate-500">Facility Type</div>
                  <div className="font-semibold text-slate-900">{hospital.facilityType}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-slate-500">Account Activated</div>
                  <div className="font-semibold text-slate-900 tabular-nums">
                    {hospital.accountActivated ? 'Yes' : 'No'}
                    {hospital.activatedAt ? ` (${new Date(hospital.activatedAt).toLocaleDateString()})` : ''}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-slate-500">Signed-in Institutional User</div>
                  <div className="font-semibold text-slate-900">{session.displayName} ({session.identifier})</div>
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-slate-700">
                <ClipboardCheck className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  Role boundary enforced: Hospital / Blood Bank accounts handle clinical patient blood requests and blood bank stock coordination, separate from NGO/community awareness drives.
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-500">
                <Clock className="w-3.5 h-3.5" />
                Last audit update: <span className="font-mono tabular-nums">{new Date(hospital.updatedAt).toLocaleString()}</span>
              </div>
            </div>
          )}
        </main>
      </div>

      {selectedPartnership && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">
                    {partnershipOrgDetail?.organizationType || 'Community Organization'}
                  </span>
                  <span>·</span>
                  <span>
                    {partnershipOrgDetail
                      ? [partnershipOrgDetail.area, partnershipOrgDetail.city, partnershipOrgDetail.state].filter(Boolean).join(', ')
                      : 'Location on file'}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 mt-1">
                  {selectedPartnership.orgName}
                </h3>
                <div className="flex items-center gap-2 mt-1.5">
                  <OrgStatusBadge status={partnershipOrgDetail?.status || 'Pending Review'} />
                  {partnershipOrgDetail?.status !== 'Approved' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                      Not Yet Fully Verified
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPartnership(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>

            {loadingOrgDetail ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading full organization profile...</div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Partnership Purpose</div>
                    <div className="text-slate-900 font-semibold mt-0.5">{selectedPartnership.purpose}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Date of Application</div>
                    <div className="text-slate-900 mt-0.5">
                      {selectedPartnership.createdAt ? new Date(selectedPartnership.createdAt).toLocaleDateString() : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Registration / Blood Bank Partner</div>
                    <div className="text-slate-900 mt-0.5">
                      {partnershipOrgDetail?.participatingLicensedBloodBank || 'Not specified'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Approved Blood Camps</div>
                    <div className="text-slate-900 mt-0.5">
                      {partnershipOrgDetail?.approvedCamps?.length ?? 0} camp(s)
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Proposal & Notes</div>
                  <p className="text-slate-700 mt-1">{selectedPartnership.notes || 'No additional notes provided.'}</p>
                </div>

                {partnershipOrgDetail?.approvedCamps?.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase mb-1.5">Previous / Approved Camps</div>
                    <div className="space-y-1.5">
                      {partnershipOrgDetail.approvedCamps.slice(0, 4).map((c: any) => (
                        <div key={c.id} className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between">
                          <span className="font-semibold text-slate-800">{c.campName}</span>
                          <span className="text-slate-500">{c.city} · {c.date}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  {selectedPartnership.status === 'Pending Hospital Confirmation' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          handleRespondPartnership(selectedPartnership.id, 'Declined');
                          setSelectedPartnership(null);
                        }}
                        className="px-3.5 py-2 rounded-lg border border-red-200 text-red-700 font-semibold hover:bg-red-50 cursor-pointer"
                      >
                        Reject Partnership
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleRespondPartnership(selectedPartnership.id, 'Confirmed');
                          setSelectedPartnership(null);
                        }}
                        className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                      >
                        Accept Partnership
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
