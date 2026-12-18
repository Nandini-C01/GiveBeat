import React, { useEffect, useState } from 'react';
import {
  Heart,
  Calendar,
  CheckCircle2,
  ShieldCheck,
  Bell,
  Settings,
  Flame,
  Activity,
  FileText,
  UserCheck,
  Building2,
  Globe,
  Lock,
  AlertTriangle,
  RefreshCw,
  Edit3,
  Save,
} from 'lucide-react';
import {
  cancelCampRsvpApi,
  cancelBloodBankAppointmentApi,
  fetchMyCampsApi,
  fetchMyDonorProfile,
  fetchMyJoinedOrganizationsApi,
  fetchPublicBloodBanksApi,
  joinOrganizationApi,
  leaveOrganizationApi,
  markAllDonorNotificationsReadApi,
  markDonorNotificationReadApi,
  PersonalDonorProfile,
  PublicBloodBankSummary,
  requestBloodBankAppointmentApi,
  respondToEmergencyRequestApi,
  rsvpCampApi,
  toggleMyAvailabilityApi,
  updateMyDonorProfile,
} from '../../services/donorApi';
import { CompatibilityMatrixView } from '../CompatibilityMatrixView';
import { RadarMapView } from '../RadarMapView';
import { BloodType, Donor, getDonorBadge } from '../../types/blood';
import { PublicCampSummary, PublicOrganizationProfile } from '../../types/organization';
import { formatDateIN } from '../../utils/indiaFormat';

export type DonorDashboardTab =
  | 'dashboard'
  | 'notifications'
  | 'donations'
  | 'organizations'
  | 'camps'
  | 'discover'
  | 'blood_banks'
  | 'compatibility'
  | 'radar'
  | 'emergency'
  | 'settings'
  | 'profile';

interface DonorDashboardViewProps {
  token: string;
  initialTab?: DonorDashboardTab;
  onSelectDonorForCard: (donor: Donor) => void;
  onActiveTabChange?: (tab: DonorDashboardTab) => void;
  onUnreadCountChange?: (count: number) => void;
  openPassTick?: number;
}

const BLOOD_GROUPS: BloodType[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

function toDonorPassObject(profile: PersonalDonorProfile): Donor {
  return {
    id: profile.id,
    name: profile.name,
    bloodType: profile.bloodType,
    phone: profile.phone || 'Protected (Private Callback Relay)',
    email: profile.email,
    age: profile.age,
    gender: profile.gender,
    weightKg: profile.weightKg,
    country: profile.country,
    state: profile.state,
    district: profile.district,
    city: profile.city,
    locality: profile.locality,
    pinCode: profile.pinCode,
    area: profile.area,
    address: 'Locality only (Exact street address kept private)',
    latitude: profile.latitude,
    longitude: profile.longitude,
    lastDonationDate: profile.lastDonationDate,
    isAvailable: profile.isAvailable,
    totalDonations: profile.totalDonations,
    streakCount: profile.streakCount,
    eligibleForPlatelets: profile.eligibleForPlatelets,
    registeredAt: profile.registeredAt,
    badgeLevel: profile.badgeLevel,
    medicalChecklist: profile.medicalChecklist,
    impactLogs: profile.donationHistory.map((d) => ({
      id: d.id,
      date: d.date,
      patientAlias: 'Verified Clinical Transfusion',
      hospitalName: d.hospitalName,
      component: d.component,
      message: d.notes || `Verified donation of ${d.units} unit(s).`,
    })),
  };
}

export const DonorDashboardView: React.FC<DonorDashboardViewProps> = ({
  token,
  initialTab = 'dashboard',
  onSelectDonorForCard,
  onActiveTabChange,
  onUnreadCountChange,
  openPassTick = 0,
}) => {
  const [activeTab, setActiveTab] = useState<DonorDashboardTab>(initialTab);
  const [profile, setProfile] = useState<PersonalDonorProfile | null>(null);
  const [joinedOrgs, setJoinedOrgs] = useState<PublicOrganizationProfile[]>([]);
  const [campsData, setCampsData] = useState<PublicCampSummary[]>([]);
  const [publicOrgs, setPublicOrgs] = useState<PublicOrganizationProfile[]>([]);
  const [bloodBanks, setBloodBanks] = useState<PublicBloodBankSummary[]>([]);
  const [bloodBankSearch, setBloodBankSearch] = useState('');
  const [selectedBloodBank, setSelectedBloodBank] = useState<PublicBloodBankSummary | null>(null);
  const [appointmentDate, setAppointmentDate] = useState('');
  const [appointmentSlot, setAppointmentSlot] = useState('10:00 AM - 12:00 PM');
  const [appointmentType, setAppointmentType] = useState<'Whole Blood' | 'Platelets' | 'Plasma' | 'Voluntary Walk-in'>('Whole Blood');
  const [appointmentNotes, setAppointmentNotes] = useState('');
  const [bookingAppointment, setBookingAppointment] = useState(false);
  const [selectedOrgDetail, setSelectedOrgDetail] = useState<PublicOrganizationProfile | null>(null);
  const [orgSearch, setOrgSearch] = useState('');
  const [orgCategoryFilter, setOrgCategoryFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Response modal or note input
  const [respondingRequestId, setRespondingRequestId] = useState<string | null>(null);
  const [responseNote, setResponseNote] = useState('');

  // Profile edit state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBloodType, setEditBloodType] = useState<BloodType>('O+');
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editLocality, setEditLocality] = useState('');
  const [editPinCode, setEditPinCode] = useState('');
  const [editAge, setEditAge] = useState(28);
  const [editWeightKg, setEditWeightKg] = useState(65);
  const [editLastDonationDate, setEditLastDonationDate] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const syncProfileState = (p: PersonalDonorProfile) => {
    setProfile(p);
    setEditName(p.name);
    setEditBloodType(p.bloodType);
    setEditPhone(p.phone);
    setEditCity(p.city);
    setEditLocality(p.locality);
    setEditPinCode(p.pinCode);
    setEditAge(p.age);
    setEditWeightKg(p.weightKg);
    setEditLastDonationDate(p.lastDonationDate || '');
    if (onUnreadCountChange) {
      onUnreadCountChange(p.notifications.filter((n) => !n.read).length);
    }
  };

  const loadData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setActionError(null);
    try {
      const p = await fetchMyDonorProfile(token);
      syncProfileState(p);

      const [orgsRes, campsRes, publicRes, banksRes] = await Promise.all([
        fetchMyJoinedOrganizationsApi(token).catch(() => ({ organizations: [] })),
        fetchMyCampsApi(token).catch(() => ({ camps: [], rsvps: [] })),
        fetch('/api/public/organizations?includeSynthetic=false')
          .then((r) => r.json())
          .then((d) => d.organizations || [])
          .catch(() => []),
        fetchPublicBloodBanksApi().catch(() => ({ bloodBanks: [], total: 0 })),
      ]);

      setJoinedOrgs(orgsRes.organizations);
      setCampsData(campsRes.camps);
      setPublicOrgs(publicRes);
      setBloodBanks(banksRes.bloodBanks || []);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load donor profile.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (openPassTick > 0 && profile) {
      onSelectDonorForCard(toDonorPassObject(profile));
    }
  }, [openPassTick]);

  const handleTabSwitch = (tab: DonorDashboardTab) => {
    setActiveTab(tab);
    if (onActiveTabChange) onActiveTabChange(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleAvailability = async () => {
    try {
      const updated = await toggleMyAvailabilityApi(token);
      syncProfileState(updated);
      showToast(updated.isAvailable ? 'Status set to: Available & Ready for SOS Alerts' : 'Status set to: Paused (Standby)');
    } catch {
      setActionError('Failed to toggle availability.');
    }
  };

  const handleVoluntaryResponse = async (requestId: string, status: 'interested' | 'en-route' | 'declined') => {
    try {
      const updated = await respondToEmergencyRequestApi(token, requestId, status, responseNote);
      syncProfileState(updated);
      setRespondingRequestId(null);
      setResponseNote('');
      showToast(
        status === 'declined'
          ? 'Response recorded: Unavailable.'
          : 'Thank you! Your willingness to donate has been communicated to the hospital coordinator.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record response.');
    }
  };

  const handleJoinOrg = async (orgId: string) => {
    try {
      const updated = await joinOrganizationApi(token, orgId);
      syncProfileState(updated);
      await loadData(true);
      showToast('Successfully joined organization! You will receive invitations for their approved camps.');
    } catch {
      setActionError('Failed to join organization.');
    }
  };

  const handleLeaveOrg = async (orgId: string) => {
    try {
      const updated = await leaveOrganizationApi(token, orgId);
      syncProfileState(updated);
      await loadData(true);
      showToast('You have left the organization.');
    } catch {
      setActionError('Failed to leave organization.');
    }
  };

  const handleRsvpCamp = async (camp: PublicCampSummary) => {
    try {
      const updated = await rsvpCampApi(token, camp.id, {
        title: camp.campName,
        orgName: camp.orgName,
        date: camp.proposedDate,
        venue: camp.venueName ? `${camp.venueName}, ${camp.venueAddress}` : camp.venueAddress,
        city: camp.city,
      });
      syncProfileState(updated);
      showToast(`Confirmed! Your participation is recorded for ${camp.campName}.`);
    } catch {
      setActionError('Failed to RSVP for camp.');
    }
  };

  const handleCancelCampRsvp = async (campId: string) => {
    try {
      const updated = await cancelCampRsvpApi(token, campId);
      syncProfileState(updated);
      showToast('Your RSVP has been cancelled.');
    } catch {
      setActionError('Failed to cancel RSVP.');
    }
  };

  const handleUpdatePrivacySettings = async (updates: Partial<PersonalDonorProfile['privacySettings']>) => {
    if (!profile) return;
    try {
      const updated = await updateMyDonorProfile(token, {
        privacySettings: {
          ...profile.privacySettings,
          ...updates,
        },
      });
      syncProfileState(updated);
      showToast('Privacy preferences updated successfully.');
    } catch {
      setActionError('Failed to update privacy settings.');
    }
  };

  const handleSaveProfileEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setActionError(null);
    try {
      const updated = await updateMyDonorProfile(token, {
        name: editName.trim(),
        bloodType: editBloodType,
        phone: editPhone.trim(),
        city: editCity.trim(),
        locality: editLocality.trim(),
        area: `${editLocality.trim()}${editLocality.trim() && editCity.trim() ? ', ' : ''}${editCity.trim()}`,
        pinCode: editPinCode.trim(),
        age: Number(editAge),
        weightKg: Number(editWeightKg),
        lastDonationDate: editLastDonationDate.trim(),
      });
      syncProfileState(updated);
      setIsEditingProfile(false);
      showToast('Personal donor profile updated.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save profile edits.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-3 border-red-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-semibold text-slate-500">Loading your private donor workspace...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4 max-w-lg mx-auto">
        <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Donor Profile Not Found</h2>
        <p className="text-xs text-slate-500">Please sign in with a verified donor account.</p>
      </div>
    );
  }

  // Calculate cooldown countdown
  const now = new Date();
  let cooldownDaysRemaining = 0;
  if (profile.lastDonationDate) {
    const lastDate = new Date(profile.lastDonationDate);
    const diffDays = Math.floor((now.getTime() - lastDate.getTime()) / (1000 * 3600 * 24));
    cooldownDaysRemaining = Math.max(0, 90 - diffDays);
  }

  const isEligibleNow = cooldownDaysRemaining === 0 && profile.isAvailable;
  const badge = getDonorBadge(profile.totalDonations);

  // Profile completion score
  const completionFields = [
    Boolean(profile.name),
    Boolean(profile.bloodType),
    Boolean(profile.phone),
    Boolean(profile.city),
    Boolean(profile.pinCode),
    Boolean(profile.age),
    Boolean(profile.weightKg),
  ];
  const completionPercentage = Math.round(
    (completionFields.filter(Boolean).length / completionFields.length) * 100
  );

  const unreadNotifsCount = profile.notifications.filter((n) => !n.read).length;
  const joinedSet = new Set(profile.joinedOrganizationIds || []);
  const rsvpMap = new Map(profile.campRsvps.map((r) => [r.campId, r]));

  const donorForModal: Donor = toDonorPassObject(profile);

  return (
    <div className="gb-portal gb-donor-portal space-y-6">
      {/* Donor Banner: Calm, Dignified, Personal */}
      <div className="gb-hero gb-hero-donor bg-gradient-to-r from-red-700 via-red-800 to-rose-900 text-white rounded-2xl p-6 sm:p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/70 border border-red-500/40 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
            <span>Verified Personal Donor Account · {badge} Level</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Welcome back, {profile.name}!
          </h1>
          <p className="text-red-100 text-xs sm:text-sm max-w-xl leading-relaxed">
            Your registered blood group is{' '}
            <strong className="font-mono text-white underline decoration-red-300 underline-offset-2">
              {profile.bloodType}
            </strong>
            . Your contact details and exact location are kept strictly private behind coordinator relay.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onSelectDonorForCard(donorForModal)}
            className="px-4 py-2.5 bg-white text-red-700 hover:bg-red-50 font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>View Digital Donor Pass</span>
          </button>

          <button
            type="button"
            onClick={handleToggleAvailability}
            className={`px-4 py-2.5 font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
              profile.isAvailable
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-amber-600 hover:bg-amber-700 text-white'
            }`}
          >
            <span>{profile.isAvailable ? '● Status: Available' : '⏸ Status: Paused'}</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Primary Donor Tabs */}
      <div className="gb-scroll-tabs bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'dashboard', label: 'Dashboard Overview' },
            { id: 'profile', label: 'My Profile' },
            { id: 'discover', label: 'Explore Organizations' },
            { id: 'organizations', label: `My Organizations (${profile.joinedOrganizationIds?.length || 0})` },
            { id: 'blood_banks', label: `Explore Blood Banks (${bloodBanks.length})` },
            { id: 'camps', label: `Donation Opportunities (${campsData.length})` },
            { id: 'donations', label: `My Donations (${profile.totalDonations})` },
            { id: 'compatibility', label: 'Blood Compatibility' },
            { id: 'radar', label: 'Proximity Radar' },
            {
              id: 'emergency',
              label: 'Emergency Requests',
              badge: profile.notifications.filter((n) => n.type === 'request_match' && !n.responseStatus).length || undefined,
            },
            {
              id: 'notifications',
              label: 'Notifications',
              badge: unreadNotifsCount > 0 ? unreadNotifsCount : undefined,
            },
            { id: 'settings', label: 'Settings' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabSwitch(tab.id as DonorDashboardTab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white text-red-600 font-bold">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={refreshing}
          title="Refresh Data"
          className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-red-600' : ''}`} />
        </button>
      </div>

      {/* 1. MY DASHBOARD OVERVIEW */}
      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Eligibility & Safety Status Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-red-600" />
                  <span>Personal Donation Eligibility</span>
                </h2>
                <span
                  className={`font-mono text-xs font-bold px-2.5 py-1 rounded-full ${
                    isEligibleNow
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {isEligibleNow ? '● Eligible & Ready Today' : `● Cooldown: ${cooldownDaysRemaining} days remaining`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <span className="text-slate-500 text-xs block">Blood Group</span>
                  <span className="text-2xl font-black font-mono text-red-600">{profile.bloodType}</span>
                  <span className="text-[11px] text-slate-400 block">Personal donor record</span>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <span className="text-slate-500 text-xs block">Total Donations</span>
                  <span className="text-2xl font-black font-mono text-slate-900">{profile.totalDonations}</span>
                  <span className="text-[11px] text-slate-400 block flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-amber-500" /> {profile.streakCount}-donation streak
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <span className="text-slate-500 text-xs block">Last Donation</span>
                  <span className="text-sm font-bold font-mono text-slate-800">
                    {profile.lastDonationDate ? formatDateIN(profile.lastDonationDate) : 'First-Time Donor'}
                  </span>
                  <span className="text-[11px] text-slate-400 block">
                    {cooldownDaysRemaining > 0
                      ? `${cooldownDaysRemaining} days left in 90d cooldown`
                      : 'Interval safe for donation'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-900 block">Health &amp; Clinical Safety Standards</span>
                  <p className="text-slate-600 mt-0.5 text-[11px] leading-relaxed">
                    Under Indian NBTC guidelines, whole blood donations require a minimum 90-day cooldown period. Minimum body weight: 50 kg (55 kg for apheresis platelets); hemoglobin level &gt;= 12.5 g/dL.
                  </p>
                </div>
              </div>
            </div>

            {/* Personalized Emergency Alerts (Filtered strictly to this donor) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-red-600" />
                  <h2 className="text-sm font-bold text-slate-900">Personal Emergency Notifications</h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabSwitch('notifications')}
                  className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  View All ({profile.notifications.length})
                </button>
              </div>

              {profile.notifications.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No active emergency notifications matching your group ({profile.bloodType}) in your area right now.
                </div>
              ) : (
                <div className="space-y-3">
                  {profile.notifications.slice(0, 3).map((notif) => (
                    <div
                      key={notif.id}
                      className={`p-4 rounded-xl border transition-colors ${
                        !notif.read
                          ? 'border-red-200 bg-red-50/40'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{notif.title}</span>
                            {notif.urgency && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 font-mono">
                                {notif.urgency}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 text-xs leading-relaxed">{notif.message}</p>
                          <span className="text-[10px] text-slate-400 font-mono block">
                            {new Date(notif.timestamp).toLocaleString()}
                          </span>
                        </div>

                        {notif.type === 'request_match' && notif.requestId && (
                          <div className="flex items-center gap-2 shrink-0">
                            {notif.responseStatus ? (
                              <span className="px-3 py-1.5 rounded-lg text-xs font-bold font-mono bg-emerald-100 text-emerald-800">
                                {notif.responseStatus === 'interested'
                                  ? '✓ Responded: Willing'
                                  : notif.responseStatus === 'en-route'
                                  ? '✓ Responded: En Route'
                                  : 'Responded: Unavailable'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setRespondingRequestId(notif.requestId || null)}
                                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg shadow-xs cursor-pointer"
                              >
                                Voluntary Response
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Profile Completion & Location Protection */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  <span>Profile Completion</span>
                </h3>
                <span className="font-mono font-bold text-sm text-emerald-700">{completionPercentage}%</span>
              </div>

              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-600 h-full transition-all duration-500"
                  style={{ width: `${completionPercentage}%` }}
                />
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                {completionPercentage === 100
                  ? 'Your personal donor account details are complete.'
                  : 'Complete missing health attributes to ensure accurate matching.'}
              </p>

              <button
                type="button"
                onClick={() => handleTabSwitch('profile')}
                className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition-colors cursor-pointer"
              >
                Manage Profile &amp; Privacy
              </button>
            </div>

            {/* Privacy Safeguard Summary Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 shadow-xs text-xs">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
                <Lock className="w-4 h-4 text-red-600" />
                <span>Donor Privacy Protection</span>
              </h3>
              <div className="space-y-2 text-slate-600">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-0.5">
                  <strong className="text-slate-900 block">General Registered Area:</strong>
                  <p>
                    {profile.privacySettings?.locationSharing === 'city-only'
                      ? [profile.city, profile.state].filter(Boolean).join(', ')
                      : [profile.locality, profile.city, profile.state].filter(Boolean).join(', ')}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-0.5">
                  <strong className="text-slate-900 block">Sharing Mode:</strong>
                  <p className="capitalize">{profile.privacySettings?.locationSharing || 'approximate'} zone only</p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-0.5">
                  <strong className="text-slate-900 block">Contact Protection:</strong>
                  <p>Encrypted callback relay (Raw phone is never shared publicly)</p>
                </div>
              </div>
            </div>

            {/* Upcoming Scheduled Camp RSVPs */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 shadow-xs text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-red-600" />
                  <span>My Upcoming Camps ({profile.campRsvps.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={() => handleTabSwitch('camps')}
                  className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  Browse
                </button>
              </div>
              {profile.campRsvps.length === 0 ? (
                <p className="text-slate-500">You have not RSVP&apos;d to any upcoming approved camps yet.</p>
              ) : (
                <div className="space-y-2">
                  {profile.campRsvps.slice(0, 2).map((rsvp) => (
                    <div key={rsvp.campId} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-0.5">
                      <span className="font-bold text-slate-900 block">{rsvp.campTitle}</span>
                      <span className="text-slate-500 font-mono text-[11px] block">
                        {formatDateIN(rsvp.campDate)} · {rsvp.city}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. MY NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-red-600" />
                <span>My Personalized Notifications</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Private alerts matching your blood group ({profile.bloodType}), vicinity, and joined organizations.
              </p>
            </div>

            <button
              type="button"
              onClick={async () => {
                await markAllDonorNotificationsReadApi(token);
                await loadData(true);
                showToast('Marked all notifications as read.');
              }}
              className="text-xs font-semibold text-slate-600 hover:text-red-600 cursor-pointer"
            >
              Mark all as read
            </button>
          </div>

          {profile.notifications.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto" />
              <p>You have no notifications at the moment.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {profile.notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    !notif.read ? 'border-red-200 bg-red-50/40' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">{notif.title}</span>
                        {notif.urgency && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 font-mono">
                            {notif.urgency}
                          </span>
                        )}
                        {!notif.read && (
                          <span className="w-2 h-2 rounded-full bg-red-600" title="Unread" />
                        )}
                      </div>
                      <p className="text-slate-600 leading-relaxed">{notif.message}</p>
                      <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono pt-1">
                        <span>{new Date(notif.timestamp).toLocaleString()}</span>
                        {notif.distanceKm && <span>· Approx {notif.distanceKm} km away</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {notif.type === 'request_match' && notif.requestId && (
                        <>
                          {notif.responseStatus ? (
                            <span className="px-3 py-1.5 rounded-lg text-xs font-bold font-mono bg-emerald-100 text-emerald-800">
                              {notif.responseStatus === 'interested'
                                ? '✓ Responded: Willing'
                                : notif.responseStatus === 'en-route'
                                ? '✓ Responded: En Route'
                                : 'Responded: Unavailable'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setRespondingRequestId(notif.requestId || null)}
                              className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg shadow-xs cursor-pointer"
                            >
                              Voluntary Response
                            </button>
                          )}
                        </>
                      )}

                      {!notif.read && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markDonorNotificationReadApi(token, notif.id);
                            await loadData(true);
                          }}
                          className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs rounded-lg cursor-pointer"
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Voluntary Response Modal */}
      {respondingRequestId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Voluntary Emergency Response</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your response will be communicated to the verified hospital blood bank coordinator. Your exact street address and contact details remain protected behind coordinator relay.
            </p>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-slate-700 block">Optional Message for Coordinator:</label>
              <input
                type="text"
                value={responseNote}
                onChange={(e) => setResponseNote(e.target.value)}
                placeholder="e.g. Can reach blood bank within 45 minutes"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-red-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleVoluntaryResponse(respondingRequestId, 'interested')}
                className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              >
                I Can Donate
              </button>
              <button
                type="button"
                onClick={() => handleVoluntaryResponse(respondingRequestId, 'en-route')}
                className="py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              >
                I am En Route
              </button>
            </div>

            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => handleVoluntaryResponse(respondingRequestId, 'declined')}
                className="text-xs font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
              >
                I am Unavailable
              </button>
              <button
                type="button"
                onClick={() => setRespondingRequestId(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. MY DONATIONS & VERIFIED HISTORY */}
      {activeTab === 'donations' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-red-600" />
                <span>Verified Donation History &amp; Impact Log</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every verified whole blood or platelet donation confirmed by hospital blood banks.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectDonorForCard(donorForModal)}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              Digital Donor Pass
            </button>
          </div>

          {profile.donationHistory.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500 space-y-2">
              <Heart className="w-8 h-8 text-slate-300 mx-auto" />
              <p>No verified past donations recorded yet on this profile.</p>
              <p className="text-[11px] text-slate-400">
                When you participate in an approved blood camp or emergency hospital donation, verified records appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {profile.donationHistory.map((don) => (
                <div
                  key={don.id}
                  className="p-5 rounded-2xl border border-slate-200 bg-slate-50/60 text-xs space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-red-600">{don.component}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-slate-600">{formatDateIN(don.date)}</span>
                    </div>

                    {don.certificateRef && (
                      <span className="font-mono text-[11px] text-emerald-700 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        Cert: {don.certificateRef}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h4 className="font-bold text-slate-900 text-sm">{don.hospitalName}</h4>
                    <p className="text-slate-600 leading-relaxed">{don.notes || 'Voluntary donation'}</p>
                    <p className="text-[11px] text-slate-400 pt-1">
                      Verified by: <strong className="text-slate-700">{don.verifiedBy}</strong>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. MY ORGANIZATIONS */}
      {activeTab === 'organizations' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-red-600" />
                <span>Organizations Joined</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Verified blood banks and charitable organizations you have voluntarily joined as a donor.
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleTabSwitch('discover')}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              Discover Verified Organizations
            </button>
          </div>

          {joinedOrgs.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500 space-y-3">
              <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
              <p>You have not joined any organizations yet.</p>
              <button
                type="button"
                onClick={() => handleTabSwitch('discover')}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Browse Public Directory
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {joinedOrgs.map((org) => (
                <div
                  key={org.id}
                  className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 font-mono">
                          {org.organizationType}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Active Member
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm">{org.officialName}</h4>
                      <p className="text-slate-500 font-mono text-[11px]">{org.city}, {org.state}</p>
                    </div>
                  </div>

                  {org.approvedCamps && org.approvedCamps.length > 0 && (
                    <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                      <span className="text-[11px] font-bold text-slate-800 block">
                        Upcoming Approved Camps ({org.approvedCamps.length})
                      </span>
                      {org.approvedCamps.slice(0, 2).map((c) => {
                        const isRsvpd = rsvpMap.has(c.id);
                        return (
                          <div key={c.id} className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100">
                            <div>
                              <span className="font-semibold text-slate-800 block">{c.campName}</span>
                              <span className="text-slate-500 font-mono">{formatDateIN(c.proposedDate)} · {c.city}</span>
                            </div>
                            {isRsvpd ? (
                              <span className="text-emerald-700 font-bold font-mono">✓ RSVP&apos;d</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRsvpCamp(c)}
                                className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                              >
                                RSVP
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-slate-400 text-[11px]">
                      {org.participatingLicensedBloodBank || org.verifiedLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleLeaveOrg(org.id)}
                      className="text-xs font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      Leave Organization
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. NEARBY APPROVED CAMPS */}
      {activeTab === 'camps' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-red-600" />
                <span>Nearby Approved Blood Donation Camps</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Legally approved voluntary blood donation camps hosted by verified partners in your region.
              </p>
            </div>
          </div>

          {campsData.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500">
              No approved blood camps scheduled in your area currently.
            </div>
          ) : (
            <div className="space-y-4">
              {campsData.map((camp) => {
                const isRsvpd = rsvpMap.has(camp.id);
                const fromJoinedOrg = joinedSet.has(camp.orgId);
                return (
                  <div
                    key={camp.id}
                    className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-colors space-y-3 text-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">{camp.campName}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Approved by State SBTC
                          </span>
                          {fromJoinedOrg && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                              Joined Organization
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 font-semibold">{camp.orgName}</p>
                        <p className="text-slate-500 text-xs">
                          Venue: <strong className="text-slate-700">{camp.venueName}, {camp.venueAddress}</strong> · {camp.city}
                        </p>
                        <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono pt-1">
                          <span>Date: {formatDateIN(camp.proposedDate)} ({camp.startTime}–{camp.endTime})</span>
                          <span>·</span>
                          <span>Capacity: {camp.expectedCapacity} donors</span>
                        </div>
                      </div>

                      <div className="shrink-0 pt-2 sm:pt-0">
                        {isRsvpd ? (
                          <div className="flex items-center gap-2">
                            <span className="px-3 py-1.5 rounded-lg text-xs font-bold font-mono bg-emerald-100 text-emerald-800">
                              ✓ Confirmed RSVP
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCancelCampRsvp(camp.id)}
                              className="px-2 py-1 text-slate-400 hover:text-red-600 text-[11px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRsvpCamp(camp)}
                            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                          >
                            RSVP Participation
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 6. DISCOVER ORGANIZATIONS */}
      {activeTab === 'discover' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-red-600" />
                <span>Discover Verified Organizations</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Join verified voluntary blood banks and community trusts to receive advance camp notifications. Donor membership does not grant organization administration rights.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {publicOrgs.map((org) => {
              const isJoined = joinedSet.has(org.id);
              return (
                <div
                  key={org.id}
                  className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-colors space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 font-mono">
                          {org.organizationType}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          {org.verifiedLabel}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm">{org.officialName}</h4>
                      <p className="text-slate-500 text-xs">{[org.area, org.city, org.state].filter(Boolean).join(', ')}</p>
                    </div>

                    <div className="shrink-0">
                      {isJoined ? (
                        <span className="px-3 py-1.5 rounded-lg text-xs font-bold font-mono bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Joined Member
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleJoinOrg(org.id)}
                          className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg shadow-xs cursor-pointer"
                        >
                          Join Organization
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-slate-600 text-xs flex items-center justify-between pt-1 border-t border-slate-100">
                    <span>
                      Blood Bank: <strong className="text-slate-800">{org.participatingLicensedBloodBank || 'SBTC Verified Partner'}</strong>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {org.approvedCamps?.length || 0} Approved Camps
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 7. MY PROFILE & PRIVACY */}
      {activeTab === 'profile' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6 max-w-3xl">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Settings className="w-4 h-4 text-slate-700" />
                <span>Personal Profile &amp; Privacy Preferences</span>
              </h2>
              <p className="text-xs text-slate-500">
                Manage your personal donor attributes and configure how emergency matching contacts you.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingProfile(!isEditingProfile)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditingProfile ? 'Cancel Edit' : 'Edit Profile'}</span>
            </button>
          </div>

          <div className="space-y-6 text-xs">
            {/* Personal Attributes View or Form */}
            {isEditingProfile ? (
              <form onSubmit={handleSaveProfileEdits} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                <h3 className="font-bold text-slate-900 text-sm">Update Personal Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Blood Group</label>
                    <select
                      value={editBloodType}
                      onChange={(e) => setEditBloodType(e.target.value as BloodType)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono font-bold"
                    >
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Relay Contact Phone</label>
                    <input
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Last Donation Date</label>
                    <input
                      type="date"
                      value={editLastDonationDate}
                      onChange={(e) => setEditLastDonationDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">City</label>
                    <input
                      type="text"
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Locality / Area</label>
                    <input
                      type="text"
                      value={editLocality}
                      onChange={(e) => setEditLocality(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">PIN Code</label>
                    <input
                      type="text"
                      value={editPinCode}
                      onChange={(e) => setEditPinCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Age (yrs)</label>
                      <input
                        type="number"
                        min={18}
                        max={65}
                        value={editAge}
                        onChange={(e) => setEditAge(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Weight (kg)</label>
                      <input
                        type="number"
                        min={45}
                        max={200}
                        value={editWeightKg}
                        onChange={(e) => setEditWeightKg(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <h3 className="font-bold text-slate-900 text-sm">Personal Characteristics</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-0.5">
                    <span className="text-slate-500 text-[11px] block">Blood Group</span>
                    <span className="font-mono font-bold text-red-600 text-sm">{profile.bloodType}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-0.5">
                    <span className="text-slate-500 text-[11px] block">Age &amp; Gender</span>
                    <span className="font-bold text-slate-800 text-sm">{profile.age} yrs · {profile.gender}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-0.5">
                    <span className="text-slate-500 text-[11px] block">Body Weight &amp; Area</span>
                    <span className="font-bold text-slate-800 text-sm">{profile.weightKg} kg · {profile.city}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Privacy Controls */}
            <div className="space-y-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-red-600" />
                <span>Privacy &amp; Notification Controls</span>
              </h3>

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                    <label className="font-bold text-slate-900 block">Location Sharing Visibility</label>
                    <select
                      value={profile.privacySettings?.locationSharing || 'approximate'}
                      onChange={(e) =>
                        handleUpdatePrivacySettings({
                          locationSharing: e.target.value as 'approximate' | 'city-only',
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="approximate">Approximate Zone (~5 km radius)</option>
                      <option value="city-only">City-Only Broad Matching</option>
                    </select>
                  </div>

                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                    <label className="font-bold text-slate-900 block">Contact Sharing Mode</label>
                    <select
                      value={profile.privacySettings?.contactSharing || 'relay-only'}
                      onChange={(e) =>
                        handleUpdatePrivacySettings({
                          contactSharing: e.target.value as 'relay-only' | 'verified-emergency',
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="relay-only">Protected Callback Relay Only</option>
                      <option value="verified-emergency">Reveal to Verified Blood Bank on My Pledge</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                  <div>
                    <span className="font-bold text-slate-900 block">Emergency Blood Request Alerts</span>
                    <span className="text-slate-500 text-[11px]">
                      Receive private notifications when verified emergency requests match your blood group.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile.privacySettings?.notifyBloodRequests !== false}
                    onChange={(e) => handleUpdatePrivacySettings({ notifyBloodRequests: e.target.checked })}
                    className="w-4 h-4 accent-red-600 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                  <div>
                    <span className="font-bold text-slate-900 block">Approved Blood Camp Invitations</span>
                    <span className="text-slate-500 text-[11px]">
                      Receive invitations for upcoming donation camps organized by your joined partners.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile.privacySettings?.notifyCamps !== false}
                    onChange={(e) => handleUpdatePrivacySettings({ notifyCamps: e.target.checked })}
                    className="w-4 h-4 accent-red-600 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                  <div>
                    <span className="font-bold text-slate-900 block">Eligibility &amp; Cooldown Reminders</span>
                    <span className="text-slate-500 text-[11px]">
                      Notify when your 90-day whole blood cooldown period completes.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile.privacySettings?.notifyReminders !== false}
                    onChange={(e) => handleUpdatePrivacySettings({ notifyReminders: e.target.checked })}
                    className="w-4 h-4 accent-red-600 cursor-pointer"
                  />
                </label>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 block">Quiet Hours (Non-Critical Alerts)</span>
                      <span className="text-slate-500 text-[11px]">
                        Pause non-critical notifications during sleep or rest hours.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(profile.privacySettings?.quietHoursEnabled)}
                      onChange={(e) => handleUpdatePrivacySettings({ quietHoursEnabled: e.target.checked })}
                      className="w-4 h-4 accent-red-600 cursor-pointer"
                    />
                  </div>
                  {profile.privacySettings?.quietHoursEnabled && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 block mb-1">Start</label>
                        <input
                          type="time"
                          value={profile.privacySettings?.quietHoursStart || '22:00'}
                          onChange={(e) => handleUpdatePrivacySettings({ quietHoursStart: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 block mb-1">End</label>
                        <input
                          type="time"
                          value={profile.privacySettings?.quietHoursEnd || '07:00'}
                          onChange={(e) => handleUpdatePrivacySettings({ quietHoursEnd: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                  <div>
                    <span className="font-bold text-slate-900 block">Platelet Apheresis (SDP) Eligible</span>
                    <span className="text-slate-500 text-[11px]">
                      Opt in to receive urgent platelet apheresis appeals (requires weight ≥ 55 kg).
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(profile.eligibleForPlatelets)}
                    onChange={(e) => {
                      updateMyDonorProfile(token, { eligibleForPlatelets: e.target.checked }).then(syncProfileState);
                    }}
                    className="w-4 h-4 accent-red-600 cursor-pointer"
                  />
                </label>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 block">Preferred Notification Radius</span>
                      <span className="text-slate-500 text-[11px]">
                        Only notify for emergencies within this travel radius.
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900">
                      {profile.privacySettings?.notificationRadiusKm || 25} km
                    </span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="60"
                    step="5"
                    value={profile.privacySettings?.notificationRadiusKm || 25}
                    onChange={(e) =>
                      handleUpdatePrivacySettings({ notificationRadiusKm: Number(e.target.value) })
                    }
                    className="w-full accent-red-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Account Data Security Reassurance */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-[11px] leading-relaxed space-y-1">
              <strong className="text-slate-900 block">Data Protection &amp; Anti-Harvesting Guarantee:</strong>
              <p>
                GiveBeat will never expose your full phone number or street address to other donors or the public internet. Contact is exclusively coordinated through verified hospital desks.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB: EXPLORE BLOOD BANKS */}
      {activeTab === 'blood_banks' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-red-600" />
                  Verified Blood Banks &amp; Authorized Donation Centres
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Donate blood safely through licensed blood centres. Pathway: Donor → Authorized Blood Centre → Testing &amp; Processing → Hospital.
                </p>
              </div>
              <input
                type="text"
                value={bloodBankSearch}
                onChange={(e) => setBloodBankSearch(e.target.value)}
                placeholder="Search by blood bank name or city..."
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs w-full sm:w-72 focus:outline-none focus:ring-2 focus:ring-red-500/20"
              />
            </div>

            {bloodBanks.filter((b) => {
              const q = bloodBankSearch.trim().toLowerCase();
              if (!q) return true;
              return `${b.officialName} ${b.city} ${b.state} ${b.facilityType}`.toLowerCase().includes(q);
            }).length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                No verified blood banks matched your search.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {bloodBanks
                  .filter((b) => {
                    const q = bloodBankSearch.trim().toLowerCase();
                    if (!q) return true;
                    return `${b.officialName} ${b.city} ${b.state} ${b.facilityType}`.toLowerCase().includes(q);
                  })
                  .map((bank) => (
                    <div
                      key={bank.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:shadow-sm transition-all flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">{bank.officialName}</h3>
                            <p className="text-xs text-slate-500">
                              {bank.facilityType} • {bank.city}, {bank.state} ({bank.pinCode})
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            <ShieldCheck className="w-3 h-3" />
                            Verified
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {bank.donationServices.map((srv) => (
                            <span
                              key={srv}
                              className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-medium text-slate-600"
                            >
                              {srv}
                            </span>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Contact: <span className="font-semibold text-slate-700">{bank.officialPhone}</span>
                          {bank.upcomingCamps.length > 0 && ` • ${bank.upcomingCamps.length} upcoming camp(s)`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBloodBank(bank);
                          setAppointmentDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        View Profile &amp; Donate at Blood Bank
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* My Blood Bank Appointment Requests */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">My Blood Bank Appointment Requests</h3>
            <p className="text-xs text-slate-500">
              Requesting an appointment does not mark a donation as completed. Donations are recorded only after clinical confirmation by the blood centre.
            </p>
            {(profile.bloodBankAppointments || []).length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                You have no blood bank appointment requests yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(profile.bloodBankAppointments || []).map((appt) => (
                  <div
                    key={appt.id}
                    className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {appt.bloodBankName} ({appt.donationType})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {appt.city}, {appt.state} • {appt.preferredDate} ({appt.preferredSlot})
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          appt.status === 'Confirmed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : appt.status === 'Cancelled'
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {appt.status}
                      </span>
                      {appt.status === 'Requested' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await cancelBloodBankAppointmentApi(token, appt.id);
                              syncProfileState(res.profile);
                              showToast('Appointment request cancelled.');
                            } catch (err: any) {
                              setActionError(err.message || 'Failed to cancel appointment.');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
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
        </div>
      )}

      {/* TAB: BLOOD COMPATIBILITY MATRIX */}
      {activeTab === 'compatibility' && (
        <CompatibilityMatrixView
          donorBloodType={profile.bloodType}
          hideRegisterCta
          onOpenRegister={() => {}}
        />
      )}

      {/* TAB: PROXIMITY RADAR */}
      {activeTab === 'radar' && (
        <RadarMapView onSelectDonorForCard={onSelectDonorForCard} onOpenDispatcher={() => {}} />
      )}

      {/* TAB: EMERGENCY BLOOD REQUESTS */}
      {activeTab === 'emergency' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              Relevant Emergency Blood Requests
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Requests matched to your blood group ({profile.bloodType}) and geographical area. Selecting &ldquo;I&apos;m Willing&rdquo; notifies the hospital desk—it does not mean blood has been donated.
            </p>
          </div>
          {profile.notifications.filter((n) => n.type === 'request_match').length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
              No active emergency blood requests matching your profile right now.
            </div>
          ) : (
            <div className="space-y-3">
              {profile.notifications
                .filter((n) => n.type === 'request_match')
                .map((notif) => (
                  <div
                    key={notif.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{notif.title}</span>
                        {notif.urgency && (
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                            {notif.urgency}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">{notif.message}</p>
                      <p className="text-[11px] text-slate-400">
                        {notif.hospitalName || 'Verified Hospital'} • {notif.city || profile.city} • {formatDateIN(notif.timestamp)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {notif.responseStatus ? (
                        <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">
                          Response: {notif.responseStatus === 'interested' ? "I'm Willing" : notif.responseStatus}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const updated = await respondToEmergencyRequestApi(token, notif.id, 'interested');
                              syncProfileState(updated);
                              showToast("Thank you! Your 'I'm Willing' response has been sent to the hospital.");
                            } catch (err: any) {
                              setActionError(err.message || 'Failed to submit response.');
                            }
                          }}
                          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          I&apos;m Willing
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Settings className="w-5 h-5 text-slate-700" />
              Donor Privacy &amp; Notification Settings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Control your location visibility on Proximity Radar and how emergency notifications reach you.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-900">Emergency Blood Request Alerts</div>
              <p className="text-[11px] text-slate-500">Receive matched hospital emergency alerts within your travel radius.</p>
              <button
                type="button"
                onClick={() =>
                  handleUpdatePrivacySettings({
                    notifyBloodRequests: !profile.privacySettings?.notifyBloodRequests,
                  })
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  profile.privacySettings?.notifyBloodRequests
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {profile.privacySettings?.notifyBloodRequests ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-900">Camp &amp; Organization Updates</div>
              <p className="text-[11px] text-slate-500">Receive updates about verified blood donation camps near you.</p>
              <button
                type="button"
                onClick={() =>
                  handleUpdatePrivacySettings({
                    notifyCamps: !profile.privacySettings?.notifyCamps,
                  })
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  profile.privacySettings?.notifyCamps
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {profile.privacySettings?.notifyCamps ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BLOOD BANK PROFILE & APPOINTMENT REQUEST */}
      {selectedBloodBank && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">{selectedBloodBank.officialName}</h3>
                <p className="text-xs text-slate-500">
                  {selectedBloodBank.facilityType} • {selectedBloodBank.city}, {selectedBloodBank.state}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBloodBank(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
              <div><strong>License / Reg:</strong> {selectedBloodBank.bloodBankLicenseNumber || selectedBloodBank.registrationNumber}</div>
              <div><strong>Contact:</strong> {selectedBloodBank.officialPhone}</div>
              <div><strong>Instructions:</strong> {selectedBloodBank.donationInstructions}</div>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold text-slate-900">Request Voluntary Donation Appointment</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Preferred Date</label>
                  <input
                    type="date"
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Preferred Time Slot</label>
                  <select
                    value={appointmentSlot}
                    onChange={(e) => setAppointmentSlot(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  >
                    <option value="09:00 AM - 11:00 AM">09:00 AM - 11:00 AM</option>
                    <option value="11:00 AM - 01:00 PM">11:00 AM - 01:00 PM</option>
                    <option value="02:00 PM - 04:00 PM">02:00 PM - 04:00 PM</option>
                    <option value="04:00 PM - 06:00 PM">04:00 PM - 06:00 PM</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Donation Type</label>
                <select
                  value={appointmentType}
                  onChange={(e) => setAppointmentType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                >
                  <option value="Whole Blood">Whole Blood</option>
                  <option value="Platelets">Platelets</option>
                  <option value="Plasma">Plasma</option>
                  <option value="Voluntary Walk-in">Voluntary Walk-in</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Notes (Optional)</label>
                <textarea
                  value={appointmentNotes}
                  onChange={(e) => setAppointmentNotes(e.target.value)}
                  rows={2}
                  placeholder="Any preferred notes for the blood centre..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <button
                type="button"
                disabled={bookingAppointment || !appointmentDate}
                onClick={async () => {
                  setBookingAppointment(true);
                  try {
                    const res = await requestBloodBankAppointmentApi(token, {
                      bloodBankId: selectedBloodBank.id,
                      preferredDate: appointmentDate,
                      preferredSlot: appointmentSlot,
                      donationType: appointmentType,
                      notes: appointmentNotes,
                    });
                    syncProfileState(res.profile);
                    showToast('Appointment request submitted to ' + selectedBloodBank.officialName);
                    setSelectedBloodBank(null);
                    setAppointmentNotes('');
                  } catch (err: any) {
                    setActionError(err.message || 'Failed to request appointment.');
                  } finally {
                    setBookingAppointment(false);
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {bookingAppointment ? 'Submitting...' : 'Submit Appointment Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
