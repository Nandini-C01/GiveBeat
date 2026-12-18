import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  Handshake,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  Tent,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AwarenessCampaign,
  CampStatus,
  CommunityActivity,
  DOCUMENT_REQUIREMENT_RULES,
  DocumentCategory,
  HospitalPartnershipRequest,
  OrgVolunteer,
} from '../../types/organization';
import {
  addOrgVolunteerApi,
  CommunityOrgDashboardPayload,
  createAwarenessCampaignApi,
  createCommunityActivityApi,
  createCommunityCampApi,
  fetchCommunityOrgDashboardApi,
  fetchOrgCollaborationsApi,
  createOrgCollaborationApi,
  respondOrgCollaborationApi,
  removeOrgVolunteerApi,
  requestHospitalPartnershipApi,
  updateCommunityCampStatusApi,
} from '../../services/communityOrgApi';
import {
  AuthSession,
  markOrgNotificationsReadApi,
  submitOrganizationApplicationApi,
  uploadOrganizationDocApi,
} from '../../services/orgApi';
import { OrgStatusBadge } from './OrgStatusBadge';

type OrgNavKey =
  | 'dashboard'
  | 'create_camp'
  | 'my_camps'
  | 'camp_tracking'
  | 'volunteers'
  | 'campaigns'
  | 'activities'
  | 'upcoming_events'
  | 'participants'
  | 'partnerships'
  | 'explore_orgs'
  | 'collaborations'
  | 'profile'
  | 'notifications'
  | 'settings';

interface OrganizationCommunityDashboardViewProps {
  session: AuthSession;
  onLogout: () => void;
  onNavigateApply?: () => void;
}

const CAMP_STEPS: CampStatus[] = [
  'Draft',
  'Submitted',
  'Under Review',
  'Awaiting Medical Partner',
  'Awaiting Authorization',
  'Approved',
  'Scheduled',
  'Ongoing',
  'Completed',
];

const VOLUNTEER_ROLES: OrgVolunteer['role'][] = [
  'Campus Coordinator',
  'Donor Desk',
  'Logistics Lead',
  'Awareness Ambassador',
  'Registration Volunteer',
];

const CAMPAIGN_CHANNELS: AwarenessCampaign['channel'][] = [
  'Campus Drive',
  'Social Media',
  'Poster & Print',
  'Workplace Talk',
  'Community Rally',
];

const ACTIVITY_CATEGORIES: CommunityActivity['category'][] = [
  'Awareness Session',
  'Donor Orientation',
  'Volunteer Briefing',
  'Health Literacy Booth',
];

const PARTNERSHIP_PURPOSES: HospitalPartnershipRequest['purpose'][] = [
  'Blood Camp Medical Support',
  'Ongoing Awareness Tie-Up',
  'Donor Drive Coordination',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const OrganizationCommunityDashboardView: React.FC<OrganizationCommunityDashboardViewProps> = ({
  session,
  onLogout,
  onNavigateApply,
}) => {
  const [nav, setNav] = useState<OrgNavKey>('dashboard');
  const [data, setData] = useState<CommunityOrgDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Camp state
  const [campName, setCampName] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [proposedDate, setProposedDate] = useState(() => {
    const d = new Date(Date.now() + 14 * 86400000);
    return d.toISOString().split('T')[0];
  });
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('15:00');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [campCity, setCampCity] = useState('Bengaluru');
  const [campState, setCampState] = useState('Karnataka');
  const [campPin, setCampPin] = useState('560001');
  const [expectedCapacity, setExpectedCapacity] = useState(80);
  const [partnerHospitalId, setPartnerHospitalId] = useState('');
  const [participatingBloodBank, setParticipatingBloodBank] = useState('');
  const [bloodBankLicenseDetails, setBloodBankLicenseDetails] = useState('');
  const [medicalTeamInfo, setMedicalTeamInfo] = useState(
    'Supervised by 1 MBBS Medical Officer and 3 licensed blood bank phlebotomy technicians.'
  );
  const [safetyArrangements, setSafetyArrangements] = useState(
    'Screening area, sterile single-use bags, refreshment recovery zone, and emergency ambulance tie-up.'
  );
  const [venuePermissionRef, setVenuePermissionRef] = useState('CAMPUS-NOC-2026-01');
  const [campApprovalsRef, setCampApprovalsRef] = useState('SBTC-VOL-CAMP-2026');
  const [submitImmediately, setSubmitImmediately] = useState(true);
  const [creatingCamp, setCreatingCamp] = useState(false);

  // Volunteers state
  const [volName, setVolName] = useState('');
  const [volEmail, setVolEmail] = useState('');
  const [volPhone, setVolPhone] = useState('');
  const [volRole, setVolRole] = useState<OrgVolunteer['role']>('Campus Coordinator');
  const [volCampId, setVolCampId] = useState('');
  const [addingVol, setAddingVol] = useState(false);

  // Campaigns state
  const [campaignTitle, setCampaignTitle] = useState('');
  const [campaignChannel, setCampaignChannel] = useState<AwarenessCampaign['channel']>('Campus Drive');
  const [campaignAudience, setCampaignAudience] = useState('University Students & Faculty');
  const [campaignStart, setCampaignStart] = useState(() => new Date().toISOString().split('T')[0]);
  const [campaignEnd, setCampaignEnd] = useState(() => new Date(Date.now() + 21 * 86400000).toISOString().split('T')[0]);
  const [goalPledges, setGoalPledges] = useState(120);
  const [creatingCampaign, setCreatingCampaign] = useState(false);

  // Activities state
  const [actTitle, setActTitle] = useState('');
  const [actCategory, setActCategory] = useState<CommunityActivity['category']>('Awareness Session');
  const [actDate, setActDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [actLocation, setActLocation] = useState('');
  const [actVolunteersCount, setActVolunteersCount] = useState(10);
  const [actNotes, setActNotes] = useState('');
  const [creatingAct, setCreatingAct] = useState(false);

  // Partnerships state
  const [partnerSelectId, setPartnerSelectId] = useState('');
  const [partnerPurpose, setPartnerPurpose] =
    useState<HospitalPartnershipRequest['purpose']>('Blood Camp Medical Support');
  const [partnerDate, setPartnerDate] = useState('');
  const [partnerNotes, setPartnerNotes] = useState('');
  const [requestingPartner, setRequestingPartner] = useState(false);

  // Explore Organizations & Collaboration state
  const [publicOrgs, setPublicOrgs] = useState<import('../../types/organization').PublicOrganizationProfile[]>([]);
  const [collaborations, setCollaborations] = useState<import('../../types/organization').OrgCollaborationRecord[]>([]);
  const [exploreSearch, setExploreSearch] = useState('');
  const [colabTargetOrg, setColabTargetOrg] = useState<import('../../types/organization').PublicOrganizationProfile | null>(null);
  const [colabTitle, setColabTitle] = useState('');
  const [colabType, setColabType] = useState<'Joint Blood Camp' | 'Awareness Campaign' | 'Volunteer Coordination' | 'Community Activity'>('Joint Blood Camp');
  const [colabDesc, setColabDesc] = useState('');
  const [colabDate, setColabDate] = useState('');
  const [colabLocation, setColabLocation] = useState('');
  const [colabMedicalPartner, setColabMedicalPartner] = useState('');
  const [submittingColab, setSubmittingColab] = useState(false);

  useEffect(() => {
    if (!session.token) return;
    fetch('/api/public/organizations?includeSynthetic=false')
      .then((r) => r.json())
      .then((d) => setPublicOrgs(d.organizations || []))
      .catch(() => {});
    fetchOrgCollaborationsApi(session.token)
      .then((d) => setCollaborations(d.collaborations || []))
      .catch(() => {});
  }, [session.token]);

  // Document upload
  const [uploadingDoc, setUploadingDoc] = useState<DocumentCategory | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchCommunityOrgDashboardApi(session.token);
      setData(payload);
      if (payload.approvedMedicalPartners.length > 0 && !partnerHospitalId) {
        const first = payload.approvedMedicalPartners[0];
        setPartnerHospitalId(first.id);
        setParticipatingBloodBank(first.officialName);
        setBloodBankLicenseDetails(first.bloodBankLicenseNumber || 'Licensed Partner');
        setPartnerSelectId(first.id);
      }
      if (payload.activeOrganization) {
        setCampCity(payload.activeOrganization.city || 'Bengaluru');
        setCampState(payload.activeOrganization.state || 'Karnataka');
        setCampPin(payload.activeOrganization.pinCode || '560001');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load community workspace.');
    } finally {
      setLoading(false);
    }
  }, [session.token, partnerHospitalId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleMedicalPartnerSelect = (hospId: string) => {
    setPartnerHospitalId(hospId);
    const partner = data?.approvedMedicalPartners.find((p) => p.id === hospId);
    if (partner) {
      setParticipatingBloodBank(partner.officialName);
      setBloodBankLicenseDetails(partner.bloodBankLicenseNumber || 'Approved Institutional Partner');
    }
  };

  const approvedCampsCount = useMemo(
    () =>
      (data?.camps || []).filter((c) =>
        ['Approved', 'Scheduled', 'Ongoing', 'Completed'].includes(c.status)
      ).length,
    [data]
  );

  const upcomingCamps = useMemo(
    () =>
      (data?.camps || []).filter((c) =>
        ['Approved', 'Scheduled', 'Ongoing'].includes(c.status)
      ),
    [data]
  );

  const confirmedPartnersCount = useMemo(
    () => (data?.partnerships || []).filter((p) => p.status === 'Confirmed Partner').length,
    [data]
  );

  const unreadNotifs = useMemo(
    () => (data?.notifications || []).filter((n) => !n.read).length,
    [data]
  );

  const handleCreateCamp = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCamp(true);
    setError(null);
    setNotice(null);
    try {
      const res = await createCommunityCampApi(session.token, {
        orgId: data?.activeOrganization?.id,
        campName: campName.trim(),
        description: campDesc.trim(),
        proposedDate,
        startTime,
        endTime,
        venueName: venueName.trim(),
        venueAddress: venueAddress.trim(),
        city: campCity.trim(),
        state: campState.trim(),
        pinCode: campPin.trim(),
        expectedCapacity,
        partnerHospitalId: partnerHospitalId || undefined,
        participatingBloodBank: participatingBloodBank.trim(),
        bloodBankLicenseDetails: bloodBankLicenseDetails.trim(),
        medicalTeamInfo: medicalTeamInfo.trim(),
        safetyArrangements: safetyArrangements.trim(),
        venuePermissionRef: venuePermissionRef.trim(),
        campApprovalsRef: campApprovalsRef.trim(),
        submitForApproval: submitImmediately,
      });
      setNotice(
        `Camp "${res.camp.campName}" saved with status: ${res.camp.status}.`
      );
      setCampName('');
      setCampDesc('');
      setVenueName('');
      setVenueAddress('');
      await loadDashboard();
      setNav('my_camps');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to propose blood donation camp.');
    } finally {
      setCreatingCamp(false);
    }
  };

  const handleCampStatusTransition = async (
    campId: string,
    status: 'Submitted' | 'Scheduled' | 'Ongoing' | 'Completed' | 'Cancelled'
  ) => {
    setError(null);
    setNotice(null);
    try {
      const res = await updateCommunityCampStatusApi(session.token, campId, status);
      setNotice(`Camp "${res.camp.campName}" updated to ${res.camp.status}.`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to transition camp status.');
    }
  };

  const handleAddVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingVol(true);
    setError(null);
    setNotice(null);
    try {
      await addOrgVolunteerApi(session.token, {
        fullName: volName.trim(),
        email: volEmail.trim(),
        phone: volPhone.trim() || undefined,
        role: volRole,
        assignedCampId: volCampId || undefined,
      });
      setVolName('');
      setVolEmail('');
      setVolPhone('');
      setNotice('Volunteer added to community roster.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add volunteer.');
    } finally {
      setAddingVol(false);
    }
  };

  const handleRemoveVolunteer = async (id: string) => {
    setError(null);
    try {
      await removeOrgVolunteerApi(session.token, id);
      setNotice('Volunteer removed.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove volunteer.');
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCampaign(true);
    setError(null);
    setNotice(null);
    try {
      await createAwarenessCampaignApi(session.token, {
        title: campaignTitle.trim(),
        channel: campaignChannel,
        targetAudience: campaignAudience.trim(),
        startDate: campaignStart,
        endDate: campaignEnd,
        goalPledges,
      });
      setCampaignTitle('');
      setNotice('Awareness campaign launched.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create awareness campaign.');
    } finally {
      setCreatingCampaign(false);
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAct(true);
    setError(null);
    setNotice(null);
    try {
      await createCommunityActivityApi(session.token, {
        title: actTitle.trim(),
        category: actCategory,
        date: actDate,
        location: actLocation.trim(),
        volunteersCount: actVolunteersCount,
        notes: actNotes.trim(),
      });
      setActTitle('');
      setActLocation('');
      setActNotes('');
      setNotice('Community activity logged.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log activity.');
    } finally {
      setCreatingAct(false);
    }
  };

  const handleRequestPartnership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerSelectId) return;
    setRequestingPartner(true);
    setError(null);
    setNotice(null);
    try {
      await requestHospitalPartnershipApi(session.token, {
        hospitalId: partnerSelectId,
        purpose: partnerPurpose,
        proposedDate: partnerDate || undefined,
        notes: partnerNotes.trim() || undefined,
      });
      setPartnerNotes('');
      setNotice('Partnership request sent to the hospital for medical confirmation.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send partnership request.');
    } finally {
      setRequestingPartner(false);
    }
  };

  const handleUploadOrgDoc = async (category: DocumentCategory, file?: File) => {
    if (!data?.activeOrganization) return;
    setUploadingDoc(category);
    setError(null);
    setNotice(null);
    try {
      let payload: Parameters<typeof uploadOrganizationDocApi>[2] = {
        category,
        isSamplePrototypeDoc: !file,
      };
      if (file) {
        const base64Data = await fileToBase64(file);
        payload = {
          category,
          isSamplePrototypeDoc: false,
          originalName: file.name,
          mimeType: file.type || 'application/pdf',
          base64Data,
        };
      }
      await uploadOrganizationDocApi(session.token, data.activeOrganization.id, payload);
      setNotice('Organization document attached.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload organization document.');
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleSubmitOrgForReview = async () => {
    if (!data?.activeOrganization) return;
    setError(null);
    setNotice(null);
    try {
      await submitOrganizationApplicationApi(session.token, data.activeOrganization.id);
      setNotice('Organization verification dossier submitted to Trust Oversight.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit dossier.');
    }
  };

  const handleMarkNotificationsRead = async () => {
    if (!data?.activeOrganization) return;
    await markOrgNotificationsReadApi(session.token, data.activeOrganization.id).catch(() => undefined);
    await loadDashboard();
  };

  const navItems: Array<{ key: OrgNavKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'dashboard', label: 'Community Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'create_camp', label: 'Create Blood Donation Camp', icon: <Plus className="w-4 h-4" /> },
    { key: 'my_camps', label: 'My Camps', icon: <Tent className="w-4 h-4" />, badge: data?.camps.length },
    { key: 'camp_tracking', label: 'Camp Tracking', icon: <Activity className="w-4 h-4" /> },
    { key: 'volunteers', label: 'Volunteer Management', icon: <Users className="w-4 h-4" />, badge: data?.volunteers.length },
    { key: 'campaigns', label: 'Awareness Campaigns', icon: <Megaphone className="w-4 h-4" /> },
    { key: 'activities', label: 'Community Activities', icon: <Calendar className="w-4 h-4" /> },
    { key: 'upcoming_events', label: 'Upcoming Events', icon: <CheckCircle2 className="w-4 h-4" />, badge: upcomingCamps.length },
    { key: 'participants', label: 'Participating Donors', icon: <UserCheck className="w-4 h-4" /> },
    { key: 'partnerships', label: 'Hospital / Blood Bank Partnerships', icon: <Handshake className="w-4 h-4" /> },
    { key: 'explore_orgs', label: 'Explore Organizations', icon: <Building2 className="w-4 h-4" /> },
    { key: 'collaborations', label: 'Collaborations', icon: <Users className="w-4 h-4" />, badge: collaborations.filter((c) => c.status === 'Pending' && c.targetOrgId === org?.id).length || undefined },
    { key: 'profile', label: 'Organization Profile', icon: <Building2 className="w-4 h-4" /> },
    { key: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, badge: unreadNotifs },
    { key: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-center text-sm text-slate-600">
        Loading Community Organization portal...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-white border border-red-200 rounded-2xl p-6 space-y-3">
          <div className="text-sm font-bold text-red-700">Community Portal Unavailable</div>
          <p className="text-xs text-slate-600">{error || 'Unable to load organization workspace.'}</p>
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

  const org = data.activeOrganization;

  if (!org) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-red-700">
            Community Organization Onboarding
          </div>
          <h1 className="text-xl font-bold text-slate-900">No Community Organization Registered Yet</h1>
          <p className="text-sm text-slate-600">
            Submit an application for your NGO, Student Club, College Society, or Volunteer Group to coordinate awareness campaigns and blood donation camps.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {onNavigateApply && (
              <button
                type="button"
                onClick={onNavigateApply}
                className="px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
              >
                Apply as Community Organization
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="gb-portal gb-community-portal max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      {/* Header Banner */}
      <div className="gb-portal-identity bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-red-700">
              Organization / Community Portal &middot; {org.organizationType}
            </span>
            <OrgStatusBadge status={org.status} />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {org.officialName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Organize blood donation camps, coordinate volunteers and build awareness in your community.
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
          <button
            type="button"
            onClick={() => setNav('create_camp')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Propose Blood Camp
          </button>
        </div>
      </div>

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
        {/* Sidebar */}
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

        {/* Main Panel */}
        <main className="min-w-0 space-y-6">
          {nav === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500">Approved / Active Camps</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {approvedCampsCount}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    {data.camps.length} total camp proposals
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500">Registered Volunteers</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {data.volunteers.length}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">Community drive coordinators</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500">Awareness Campaigns</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {data.campaigns.length}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">Outreach &amp; donor pledges</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="text-xs font-medium text-slate-500">Confirmed Medical Partners</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {confirmedPartnersCount}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">Licensed Hospital / Blood Bank tie-ups</div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start gap-3 text-xs text-slate-700">
                <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">Community Role Compliance Boundary</div>
                  <p className="mt-0.5 text-slate-600">
                    Community organizations coordinate awareness drives, volunteer mobilization, and voluntary camps with an approved Hospital / Blood Bank medical partner. Patient blood requests and clinical transfusions are restricted exclusively to verified Hospitals &amp; Blood Banks.
                  </p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Recent Notifications &amp; Activity</h2>
                  <button
                    type="button"
                    onClick={() => setNav('notifications')}
                    className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                <div className="divide-y divide-slate-200">
                  {data.notifications.slice(0, 4).map((n) => (
                    <div key={n.id} className="p-4 text-xs">
                      <div className="font-semibold text-slate-900">{n.title}</div>
                      <div className="text-slate-600 mt-0.5">{n.message}</div>
                    </div>
                  ))}
                  {data.notifications.length === 0 && (
                    <div className="p-5 text-xs text-slate-500">No recent notifications.</div>
                  )}
                </div>
              </div>
            </>
          )}

          {nav === 'create_camp' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Propose a Voluntary Blood Donation Camp</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Every camp requires medical supervision from an Approved Hospital / Licensed Blood Bank before Trust Oversight authorization.
                </p>
              </div>
              {org.status !== 'Approved' ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Your organization status is <strong>{org.status}</strong>. Camp proposals unlock once Trust Oversight approves your community organization dossier.
                </div>
              ) : (
                <form onSubmit={handleCreateCamp} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Camp Name *</label>
                    <input
                      type="text"
                      required
                      value={campName}
                      onChange={(e) => setCampName(e.target.value)}
                      placeholder="e.g., RVCE Annual Youth Voluntary Blood Drive"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Description *</label>
                    <textarea
                      rows={2}
                      required
                      value={campDesc}
                      onChange={(e) => setCampDesc(e.target.value)}
                      placeholder="Public voluntary donor drive coordinated with hospital phlebotomy team"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Proposed Date *</label>
                    <input
                      type="date"
                      required
                      value={proposedDate}
                      onChange={(e) => setProposedDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono tabular-nums text-sm text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Start Time *</label>
                      <input
                        type="time"
                        required
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">End Time *</label>
                      <input
                        type="time"
                        required
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Venue Name *</label>
                    <input
                      type="text"
                      required
                      value={venueName}
                      onChange={(e) => setVenueName(e.target.value)}
                      placeholder="Main Auditorium / Community Hall"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Expected Donor Capacity *</label>
                    <input
                      type="number"
                      required
                      min={10}
                      max={2000}
                      value={expectedCapacity}
                      onChange={(e) => setExpectedCapacity(Number(e.target.value) || 50)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono tabular-nums text-sm text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Venue Street Address *</label>
                    <input
                      type="text"
                      required
                      value={venueAddress}
                      onChange={(e) => setVenueAddress(e.target.value)}
                      placeholder="Campus Road, Block A, Landmark"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      required
                      value={campCity}
                      onChange={(e) => setCampCity(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">PIN Code</label>
                    <input
                      type="text"
                      required
                      value={campPin}
                      onChange={(e) => setCampPin(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900"
                    />
                  </div>

                  {/* Licensed Medical Partner Selector */}
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Approved Medical Supervision Partner (Hospital / Blood Bank) *
                    </label>
                    <select
                      value={partnerHospitalId}
                      onChange={(e) => handleMedicalPartnerSelect(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    >
                      <option value="">-- Select an Approved Hospital / Blood Bank --</option>
                      {data.approvedMedicalPartners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.officialName} ({p.facilityType} — {p.city}, License: {p.bloodBankLicenseNumber || 'Approved'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Participating Blood Bank Name *</label>
                    <input
                      type="text"
                      required
                      value={participatingBloodBank}
                      onChange={(e) => setParticipatingBloodBank(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Blood Bank License Reference *</label>
                    <input
                      type="text"
                      required
                      value={bloodBankLicenseDetails}
                      onChange={(e) => setBloodBankLicenseDetails(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Venue Permission / NOC Reference *</label>
                    <input
                      type="text"
                      required
                      value={venuePermissionRef}
                      onChange={(e) => setVenuePermissionRef(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Camp Approval / SBTC Ref *</label>
                    <input
                      type="text"
                      required
                      value={campApprovalsRef}
                      onChange={(e) => setCampApprovalsRef(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Medical Team Staffing Plan *</label>
                    <input
                      type="text"
                      required
                      value={medicalTeamInfo}
                      onChange={(e) => setMedicalTeamInfo(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Safety &amp; Donor Recovery Plan *</label>
                    <input
                      type="text"
                      required
                      value={safetyArrangements}
                      onChange={(e) => setSafetyArrangements(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={submitImmediately}
                        onChange={(e) => setSubmitImmediately(e.target.checked)}
                        className="rounded border-slate-300 text-red-700 focus:ring-red-600"
                      />
                      Submit immediately for Hospital Medical Partner &amp; Trust Oversight verification
                    </label>
                    <button
                      type="submit"
                      disabled={creatingCamp}
                      className="px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {creatingCamp ? 'Saving Camp...' : submitImmediately ? 'Submit Camp Proposal' : 'Save as Draft'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {nav === 'my_camps' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Community Blood Donation Camps ({data.camps.length})</h2>
              </div>
              {data.camps.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No camps created yet. Propose a camp to coordinate with a verified medical partner.</div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {data.camps.map((c) => (
                    <div key={c.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{c.campName}</span>
                          <OrgStatusBadge status={c.status} />
                        </div>
                        <div className="text-xs text-slate-600 tabular-nums">
                          Date: {c.proposedDate} ({c.startTime}–{c.endTime}) &middot; Venue: {c.venueName}, {c.city} &middot; Capacity: {c.expectedCapacity}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Medical Partner: {c.participatingBloodBank} ({c.bloodBankLicenseDetails})
                          {c.partnerConfirmedAt ? ` · Confirmed by Hospital (${new Date(c.partnerConfirmedAt).toLocaleDateString()})` : ' · Awaiting hospital partner confirmation'}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {(c.status === 'Draft' || c.status === 'Needs Correction') && (
                          <button
                            type="button"
                            onClick={() => handleCampStatusTransition(c.id, 'Submitted')}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Submit for Review
                          </button>
                        )}
                        {c.status === 'Approved' && (
                          <button
                            type="button"
                            onClick={() => handleCampStatusTransition(c.id, 'Scheduled')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Scheduled
                          </button>
                        )}
                        {c.status === 'Scheduled' && (
                          <button
                            type="button"
                            onClick={() => handleCampStatusTransition(c.id, 'Ongoing')}
                            className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Ongoing
                          </button>
                        )}
                        {c.status === 'Ongoing' && (
                          <button
                            type="button"
                            onClick={() => handleCampStatusTransition(c.id, 'Completed')}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                        {!['Completed', 'Cancelled', 'Rejected'].includes(c.status) && (
                          <button
                            type="button"
                            onClick={() => handleCampStatusTransition(c.id, 'Cancelled')}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {nav === 'camp_tracking' && (
            <div className="space-y-4">
              {data.camps.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-xs text-slate-500">
                  No camps to track.
                </div>
              ) : (
                data.camps.map((c) => {
                  const idx = CAMP_STEPS.indexOf(c.status);
                  return (
                    <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900">{c.campName}</div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {c.proposedDate} &middot; {c.participatingBloodBank}
                          </div>
                        </div>
                        <OrgStatusBadge status={c.status} />
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5 text-[10px]">
                        {CAMP_STEPS.map((step, i) => {
                          const reached = idx >= 0 && i <= idx;
                          const isCurrent = step === c.status;
                          return (
                            <div
                              key={step}
                              className={`px-2 py-1.5 rounded-lg border text-center font-medium ${
                                isCurrent
                                  ? 'border-red-600 bg-red-50 text-red-800 font-bold'
                                  : reached
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-slate-50 text-slate-400'
                              }`}
                            >
                              {step}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {nav === 'volunteers' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Add Community Volunteer</h2>
                <form onSubmit={handleAddVolunteer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <input
                    type="text"
                    required
                    value={volName}
                    onChange={(e) => setVolName(e.target.value)}
                    placeholder="Volunteer Full Name *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                  />
                  <input
                    type="email"
                    required
                    value={volEmail}
                    onChange={(e) => setVolEmail(e.target.value)}
                    placeholder="Email *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                  />
                  <input
                    type="tel"
                    value={volPhone}
                    onChange={(e) => setVolPhone(e.target.value)}
                    placeholder="Phone (masked in listings)"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                  />
                  <select
                    value={volRole}
                    onChange={(e) => setVolRole(e.target.value as OrgVolunteer['role'])}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                  >
                    {VOLUNTEER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <select
                    value={volCampId}
                    onChange={(e) => setVolCampId(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                  >
                    <option value="">General Organization Roster</option>
                    {data.camps.map((c) => (
                      <option key={c.id} value={c.id}>
                        Assign: {c.campName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={addingVol}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                  >
                    {addingVol ? 'Adding...' : 'Add Volunteer'}
                  </button>
                </form>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Active Volunteer Roster ({data.volunteers.length})</h2>
                </div>
                <div className="divide-y divide-slate-200">
                  {data.volunteers.map((v) => (
                    <div key={v.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {v.fullName} &middot; <span className="text-red-700">{v.role}</span>
                        </div>
                        <div className="text-slate-500 mt-0.5 tabular-nums">
                          {v.email} &middot; Contact: {v.contactMasked} &middot; Status: {v.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveVolunteer(v.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-red-700 hover:bg-red-50 font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  ))}
                  {data.volunteers.length === 0 && (
                    <div className="p-5 text-xs text-slate-500">No volunteers registered yet.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {nav === 'campaigns' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Create Blood Donation Awareness Campaign</h2>
                <form onSubmit={handleCreateCampaign} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <input
                    type="text"
                    required
                    value={campaignTitle}
                    onChange={(e) => setCampaignTitle(e.target.value)}
                    placeholder="Campaign Title *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                  />
                  <select
                    value={campaignChannel}
                    onChange={(e) => setCampaignChannel(e.target.value as AwarenessCampaign['channel'])}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                  >
                    {CAMPAIGN_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={campaignAudience}
                    onChange={(e) => setCampaignAudience(e.target.value)}
                    placeholder="Target Audience *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                  />
                  <input
                    type="date"
                    required
                    value={campaignStart}
                    onChange={(e) => setCampaignStart(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                  />
                  <input
                    type="date"
                    required
                    value={campaignEnd}
                    onChange={(e) => setCampaignEnd(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                  />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={10}
                      value={goalPledges}
                      onChange={(e) => setGoalPledges(Number(e.target.value) || 50)}
                      className="w-28 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono tabular-nums"
                      title="Goal Pledges"
                    />
                    <button
                      type="submit"
                      disabled={creatingCampaign}
                      className="flex-1 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                    >
                      {creatingCampaign ? 'Creating...' : 'Launch Campaign'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200">
                {data.campaigns.map((cp) => (
                  <div key={cp.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {cp.title} &middot; <span className="text-slate-500">{cp.channel}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5 tabular-nums">
                        Audience: {cp.targetAudience} &middot; {cp.startDate} to {cp.endDate}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-mono font-semibold text-slate-900">
                        {cp.currentPledges} / {cp.goalPledges} pledges
                      </div>
                      <div className="text-[11px] text-emerald-700">{cp.status}</div>
                    </div>
                  </div>
                ))}
                {data.campaigns.length === 0 && (
                  <div className="p-5 text-xs text-slate-500">No awareness campaigns created yet.</div>
                )}
              </div>
            </div>
          )}

          {nav === 'activities' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Log Community Activity</h2>
                <form onSubmit={handleCreateActivity} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <input
                    type="text"
                    required
                    value={actTitle}
                    onChange={(e) => setActTitle(e.target.value)}
                    placeholder="Activity Title *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                  <select
                    value={actCategory}
                    onChange={(e) => setActCategory(e.target.value as CommunityActivity['category'])}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    {ACTIVITY_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    required
                    value={actDate}
                    onChange={(e) => setActDate(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={actLocation}
                    onChange={(e) => setActLocation(e.target.value)}
                    placeholder="Location / Campus *"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                  <input
                    type="number"
                    min={1}
                    value={actVolunteersCount}
                    onChange={(e) => setActVolunteersCount(Number(e.target.value) || 1)}
                    placeholder="Volunteers count"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono tabular-nums"
                  />
                  <input
                    type="text"
                    value={actNotes}
                    onChange={(e) => setActNotes(e.target.value)}
                    placeholder="Summary notes"
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                  <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingAct}
                      className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                    >
                      {creatingAct ? 'Saving...' : 'Log Activity'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200">
                {data.activities.map((a) => (
                  <div key={a.id} className="p-4 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {a.title} &middot; <span className="text-red-700">{a.category}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5 tabular-nums">
                        {a.date} &middot; {a.location} &middot; {a.volunteersCount} volunteers
                      </div>
                      {a.notes && <div className="text-slate-500 mt-0.5">{a.notes}</div>}
                    </div>
                  </div>
                ))}
                {data.activities.length === 0 && (
                  <div className="p-5 text-xs text-slate-500">No community activities logged yet.</div>
                )}
              </div>
            </div>
          )}

          {nav === 'upcoming_events' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">
                  Upcoming Approved &amp; Scheduled Events ({upcomingCamps.length})
                </h2>
              </div>
              {upcomingCamps.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No Approved, Scheduled, or Ongoing camps right now.</div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {upcomingCamps.map((c) => (
                    <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{c.campName}</div>
                        <div className="text-slate-600 mt-0.5 tabular-nums">
                          {c.proposedDate} ({c.startTime}–{c.endTime}) &middot; {c.venueName}, {c.city}
                        </div>
                        <div className="text-slate-500 mt-0.5">Medical Partner: {c.participatingBloodBank}</div>
                      </div>
                      <OrgStatusBadge status={c.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {nav === 'participants' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Participating Donors (Aggregate Privacy View)</h2>
                <p className="text-xs text-slate-500">
                  Only aggregate RSVP and check-in counters per camp are exposed. Individual donor identities and medical histories remain private.
                </p>
              </div>
              {data.participantSummaries.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No camp participation counts yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Camp</th>
                        <th className="px-4 py-3 font-semibold">Date</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Capacity</th>
                        <th className="px-4 py-3 font-semibold">RSVPs</th>
                        <th className="px-4 py-3 font-semibold">Checked In</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 tabular-nums">
                      {data.participantSummaries.map((p) => (
                        <tr key={p.campId}>
                          <td className="px-5 py-3 font-semibold text-slate-900">{p.campName}</td>
                          <td className="px-4 py-3 font-mono">{p.proposedDate}</td>
                          <td className="px-4 py-3">
                            <OrgStatusBadge status={p.status} />
                          </td>
                          <td className="px-4 py-3 font-mono">{p.expectedCapacity}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-red-700">{p.rsvpCount}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-emerald-700">{p.checkedInCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {nav === 'partnerships' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  Request Hospital / Blood Bank Medical Partnership
                </h2>
                <form onSubmit={handleRequestPartnership} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Approved Hospital / Blood Bank *</label>
                    <select
                      required
                      value={partnerSelectId}
                      onChange={(e) => setPartnerSelectId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50"
                    >
                      <option value="">-- Choose Approved Institution --</option>
                      {data.approvedMedicalPartners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.officialName} ({p.city})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Partnership Purpose *</label>
                    <select
                      value={partnerPurpose}
                      onChange={(e) => setPartnerPurpose(e.target.value as HospitalPartnershipRequest['purpose'])}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50"
                    >
                      {PARTNERSHIP_PURPOSES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Proposed Target Date</label>
                    <input
                      type="date"
                      value={partnerDate}
                      onChange={(e) => setPartnerDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Coordination Notes</label>
                    <input
                      type="text"
                      value={partnerNotes}
                      onChange={(e) => setPartnerNotes(e.target.value)}
                      placeholder="Expected turnout or campus tie-up overview"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={requestingPartner || !partnerSelectId}
                      className="px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {requestingPartner ? 'Sending Request...' : 'Send Partnership Request'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200">
                {data.partnerships.map((p) => (
                  <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {p.hospitalName} &mdash; <span className="text-slate-600">{p.purpose}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {p.notes || 'Standard coordination tie-up'} {p.proposedDate ? `· ${p.proposedDate}` : ''}
                      </div>
                    </div>
                    <OrgStatusBadge status={p.status} />
                  </div>
                ))}
                {data.partnerships.length === 0 && (
                  <div className="p-5 text-xs text-slate-500">No hospital partnership requests initiated yet.</div>
                )}
              </div>
            </div>
          )}

          {nav === 'profile' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-slate-900">Organization Profile &amp; Verification Dossier</h2>
                  {(org.status === 'Draft' || org.status === 'Additional Documents Required') && (
                    <button
                      type="button"
                      onClick={handleSubmitOrgForReview}
                      className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold cursor-pointer"
                    >
                      Submit Application for Oversight Review
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Official Name</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{org.officialName}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Community Category</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{org.organizationType}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Registration / Charter Number</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">{org.registrationNumber}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Authorized Coordinator</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {org.representative.fullName} ({org.representative.designation})
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">Verification Document Checklist</h3>
                </div>
                <div className="divide-y divide-slate-200">
                  {DOCUMENT_REQUIREMENT_RULES.map((rule) => {
                    const docs = org.documents.filter((d) => d.category === rule.category);
                    return (
                      <div key={rule.category} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900">{rule.label}</div>
                          <div className="text-[11px] text-slate-500">{rule.description}</div>
                          {docs.length > 0 && (
                            <div className="mt-1 text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5" />
                              {docs.map((d) => d.originalName).join(', ')}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-medium text-slate-700 cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            {uploadingDoc === rule.category ? 'Uploading...' : 'Upload'}
                            <input
                              type="file"
                              className="hidden"
                              accept=".pdf,.png,.jpg,.jpeg"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadOrgDoc(rule.category, f);
                              }}
                            />
                          </label>
                          {docs.length === 0 && (
                            <button
                              type="button"
                              onClick={() => handleUploadOrgDoc(rule.category)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-medium text-slate-700 cursor-pointer"
                            >
                              Sample
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {nav === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Organization Notifications</h2>
                {unreadNotifs > 0 && (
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
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{n.title}</span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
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

          {nav === 'explore_orgs' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Explore Registered Organizations</h2>
                  <p className="text-xs text-slate-500">
                    Discover verified NGOs, student clubs, and community groups to coordinate joint blood camps and awareness campaigns.
                  </p>
                </div>
                <input
                  type="text"
                  value={exploreSearch}
                  onChange={(e) => setExploreSearch(e.target.value)}
                  placeholder="Search organizations..."
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs w-full sm:w-64"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {publicOrgs
                  .filter((o) => o.id !== org.id)
                  .filter((o) => {
                    const q = exploreSearch.trim().toLowerCase();
                    if (!q) return true;
                    return `${o.officialName} ${o.organizationType} ${o.city} ${o.state}`.toLowerCase().includes(q);
                  })
                  .map((other) => (
                    <div key={other.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">{other.officialName}</h3>
                          <p className="text-xs text-slate-500">{other.organizationType} • {other.city}, {other.state}</p>
                        </div>
                        <OrgStatusBadge status={other.status} />
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        Community blood donation &amp; awareness organization in {other.city}, {other.state}.
                      </p>
                      <button
                        type="button"
                        onClick={() => setColabTargetOrg(other)}
                        className="w-full py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Send Collaboration Request
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {nav === 'collaborations' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Organization Collaborations</h2>
                <p className="text-xs text-slate-500">
                  Manage incoming collaboration invitations, outgoing requests, and joint community initiatives. Blood collection at joint camps must be supervised by a licensed hospital or blood bank.
                </p>
              </div>
              {collaborations.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
                  No collaborations yet. Visit &ldquo;Explore Organizations&rdquo; to invite another organization.
                </div>
              ) : (
                <div className="space-y-3">
                  {collaborations.map((c) => {
                    const isIncoming = c.targetOrgId === org.id;
                    return (
                      <div key={c.id} className="p-4 rounded-xl border border-slate-200 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900">{c.title}</div>
                            <div className="text-xs text-slate-500">
                              {c.collaborationType} • {isIncoming ? `From: ${c.requesterOrgName}` : `To: ${c.targetOrgName}`}
                              {c.proposedDate && ` • ${c.proposedDate}`}
                            </div>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800">
                            {c.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{c.description}</p>
                        {c.medicalPartnerName && (
                          <div className="text-[11px] text-emerald-700 font-semibold">
                            Medical Partner: {c.medicalPartnerName}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          {isIncoming && c.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await respondOrgCollaborationApi(session.token, c.id, 'Accepted');
                                  setCollaborations((prev) => prev.map((x) => (x.id === c.id ? res.collaboration : x)));
                                }}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await respondOrgCollaborationApi(session.token, c.id, 'Rejected');
                                  setCollaborations((prev) => prev.map((x) => (x.id === c.id ? res.collaboration : x)));
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {!isIncoming && c.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await respondOrgCollaborationApi(session.token, c.id, 'Cancelled');
                                setCollaborations((prev) => prev.map((x) => (x.id === c.id ? res.collaboration : x)));
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Cancel Request
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {colabTargetOrg && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900">Collaborate with {colabTargetOrg.officialName}</h3>
                  <button type="button" onClick={() => setColabTargetOrg(null)} className="text-xs font-bold text-slate-500 cursor-pointer">
                    Close
                  </button>
                </div>
                <input
                  type="text"
                  value={colabTitle}
                  onChange={(e) => setColabTitle(e.target.value)}
                  placeholder="Collaboration title (e.g., Joint Campus Blood Drive)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <select
                  value={colabType}
                  onChange={(e) => setColabType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                >
                  <option value="Joint Blood Camp">Joint Blood Camp</option>
                  <option value="Awareness Campaign">Awareness Campaign</option>
                  <option value="Volunteer Coordination">Volunteer Coordination</option>
                  <option value="Community Activity">Community Activity</option>
                </select>
                <textarea
                  value={colabDesc}
                  onChange={(e) => setColabDesc(e.target.value)}
                  rows={3}
                  placeholder="Describe roles, responsibilities, and goals..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={colabDate}
                    onChange={(e) => setColabDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                  <input
                    type="text"
                    value={colabLocation}
                    onChange={(e) => setColabLocation(e.target.value)}
                    placeholder="Location / City"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={colabMedicalPartner}
                  onChange={(e) => setColabMedicalPartner(e.target.value)}
                  placeholder="Authorized Medical Partner (if blood camp)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  disabled={submittingColab || !colabTitle.trim() || !colabDesc.trim()}
                  onClick={async () => {
                    setSubmittingColab(true);
                    try {
                      const res = await createOrgCollaborationApi(session.token, {
                        targetOrgId: colabTargetOrg.id,
                        title: colabTitle,
                        collaborationType: colabType,
                        description: colabDesc,
                        proposedDate: colabDate || undefined,
                        location: colabLocation || undefined,
                        medicalPartnerName: colabMedicalPartner || undefined,
                      });
                      setCollaborations((prev) => [res.collaboration, ...prev]);
                      setColabTargetOrg(null);
                      setColabTitle('');
                      setColabDesc('');
                    } finally {
                      setSubmittingColab(false);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {submittingColab ? 'Sending...' : 'Send Collaboration Request'}
                </button>
              </div>
            </div>
          )}

          {nav === 'settings' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-xs">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <AlertCircle className="w-4 h-4 text-red-700" />
                Community Role Scope &amp; Medical Safeguards
              </div>
              <p className="text-slate-600 leading-relaxed">
                This workspace is scoped strictly to community organization activities: voluntary blood donation camps (with mandatory Licensed Hospital / Blood Bank medical supervision), volunteer rosters, and donor awareness drives. Clinical blood collection licenses and urgent hospital patient blood requisitions belong exclusively to the Hospital / Blood Bank role.
              </p>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700">
                Organization ID: {org.id} &middot; Owner ID: {org.ownerId} &middot; Role: {session.role}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
