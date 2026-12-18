import React, { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Hospital,
  Radio,
  CheckCircle2,
  Phone,
  Search,
  Filter,
  Users,
  Droplet,
  ShieldCheck,
  PlusCircle,
  ShieldAlert,
  Languages,
  Wifi,
  RefreshCw,
  Globe,
  Building2,
  Calendar,
  Lock,
  AlertCircle,
  Flag,
} from 'lucide-react';
import { useBlood } from '../context/BloodContext';
import {
  COMPATIBLE_DONORS_FOR_RECIPIENT,
  BloodComponent,
  BloodType,
  checkDonorEligibility,
} from '../types/blood';
import { formatDistance, calculateDistanceKm } from '../utils/geo';
import { TRANSLATIONS, LANGUAGE_LABELS, AppLanguage } from '../utils/i18n';
import { formatDateTimeIST, formatTimeIST } from '../utils/indiaFormat';

const DEMO_CITIES = [
  'All Cities',
  'Bengaluru',
  'Mumbai',
  'Hyderabad',
  'Chennai',
  'Delhi',
  'Kolkata',
  'Pune',
  'Ahmedabad',
  'Jaipur',
  'Lucknow',
  'Kochi',
  'Coimbatore',
] as const;
const BLOOD_GROUPS: ('all' | BloodType)[] = ['all', 'O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

interface EmergencyFeedViewProps {
  onOpenDispatcher: (requestId: string) => void;
  onOpenNewRequest: () => void;
  onSelectDonor?: (donorId: string) => void;
  onOpenOrgRegistration?: () => void;
  onOpenOrgDirectory?: () => void;
}

export const EmergencyFeedView: React.FC<EmergencyFeedViewProps> = ({
  onOpenDispatcher,
  onOpenNewRequest,
  onOpenOrgRegistration,
  onOpenOrgDirectory,
}) => {
  const {
    requests,
    donors,
    fulfillRequest,
    recordDonorResponse,
    verifyEmergencyRequest,
    flagEmergencyRequest,
    authRole,
    language,
    setLanguage,
    lowBandwidth,
    setLowBandwidth,
    hubCenter,
    isSyncingData,
    syncError,
    lastSyncedCity,
    clearSyncError,
    syncLiveRegionalData,
    dataMode,
    setDataMode,
    liveApiAvailable,
    liveUnavailableReason,
    demoCityFilter,
    demoBloodGroupFilter,
    loadDemoRegionalData,
    statsSummary,
  } = useBlood();

  const canVerifyRequests = authRole === 'TRUST_REVIEWER' || authRole === 'HOSPITAL';
  const [verifyActionError, setVerifyActionError] = useState<string | null>(null);

  const t = TRANSLATIONS[language];

  const [cityInput, setCityInput] = useState(lastSyncedCity || 'Bengaluru');
  const [dynamicCityQuery, setDynamicCityQuery] = useState('');
  const [dynamicCityMatches, setDynamicCityMatches] = useState<Array<{ city: string; district: string; state: string }>>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'critical' | 'active' | 'pending' | 'fulfilled'>('all');
  const [bloodTypeFilter, setBloodTypeFilter] = useState<string>('all');
  const [componentFilter, setComponentFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedResponseReqId, setSelectedResponseReqId] = useState<string | null>(null);
  const [verifyingReqId, setVerifyingReqId] = useState<string | null>(null);
  const [requisitionInput, setRequisitionInput] = useState('');
  const [verifierInput, setVerifierInput] = useState('Hospital Blood Bank Duty Officer');
  const [flaggingReqId, setFlaggingReqId] = useState<string | null>(null);
  const [flagReasonInput, setFlagReasonInput] = useState('');

  // Scope records cleanly by active source mode
  const modeScopedRequests = requests.filter((req) =>
    dataMode === 'live' ? req.dataSource === 'live' : req.dataSource !== 'live'
  );
  const modeScopedDonors = donors.filter((donor) =>
    dataMode === 'live' ? donor.dataSource === 'live' : donor.dataSource !== 'live'
  );

  const activeCount = modeScopedRequests.filter((r) => r.status === 'active' || r.status === 'in-progress').length;
  const criticalCount = modeScopedRequests.filter((r) => r.status === 'active' && r.urgency === 'Critical').length;
  const pendingVerificationCount = modeScopedRequests.filter(
    (r) => r.verificationStatus === 'pending' && r.status !== 'fulfilled'
  ).length;
  const totalUnitsNeeded = modeScopedRequests
    .filter((r) => r.status !== 'cancelled')
    .reduce((acc, r) => acc + r.unitsNeeded, 0);
  const totalUnitsFulfilled = modeScopedRequests
    .filter((r) => r.status !== 'cancelled')
    .reduce((acc, r) => acc + r.unitsFulfilled, 0);

  const readySampleDonorsCount = modeScopedDonors.filter(
    (d) => checkDonorEligibility(d).isEligible && d.isAvailable
  ).length;

  const compatibleDonorGroupsForFilter =
    demoBloodGroupFilter !== 'all'
      ? COMPATIBLE_DONORS_FOR_RECIPIENT[demoBloodGroupFilter as BloodType] || []
      : null;

  const filteredRequests = modeScopedRequests.filter((req) => {
    if (statusFilter === 'critical' && req.urgency !== 'Critical') return false;
    if (statusFilter === 'active' && req.status !== 'active' && req.status !== 'in-progress') return false;
    if (statusFilter === 'pending' && req.verificationStatus !== 'pending') return false;
    if (statusFilter === 'fulfilled' && req.status !== 'fulfilled') return false;

    if (bloodTypeFilter !== 'all' && req.bloodTypeNeeded !== bloodTypeFilter) return false;
    if (componentFilter !== 'all' && req.componentNeeded !== componentFilter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = req.patientName.toLowerCase().includes(q);
      const matchCode = req.requestCode.toLowerCase().includes(q);
      const matchHosp = req.hospitalName.toLowerCase().includes(q);
      const matchCity = (req.city || '').toLowerCase().includes(q);
      const matchDistrict = (req.district || '').toLowerCase().includes(q);
      const matchPin = (req.pinCode || '').toLowerCase().includes(q);
      const matchBlood = req.bloodTypeNeeded.toLowerCase().includes(q);
      const matchComp = req.componentNeeded.toLowerCase().includes(q);
      return matchName || matchCode || matchHosp || matchCity || matchDistrict || matchPin || matchBlood || matchComp;
    }

    return true;
  });

  const handleDynamicCitySearch = (q: string) => {
    setDynamicCityQuery(q);
    if (q.trim().length < 2) {
      setDynamicCityMatches([]);
      return;
    }
    fetch(`/api/locations/search?q=${encodeURIComponent(q.trim())}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.locations)) return;
        const unique = new Map<string, { city: string; district: string; state: string }>();
        for (const loc of data.locations) {
          if (loc.city && !unique.has(loc.city.toLowerCase())) {
            unique.set(loc.city.toLowerCase(), {
              city: loc.city,
              district: loc.district || '',
              state: loc.state || '',
            });
          }
        }
        setDynamicCityMatches(Array.from(unique.values()).slice(0, 6));
      })
      .catch(() => undefined);
  };

  const components: ('all' | BloodComponent)[] = [
    'all',
    'Whole Blood',
    'Platelets (Fresh Donor)',
    'Red Blood Cells (PRBC)',
    'Fresh Frozen Plasma',
  ];

  return (
    <div className="gb-portal gb-sos-portal space-y-6">
      {/* Accessibility & Low-Bandwidth Workspace Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-2.5 rounded-xl border border-slate-200 text-xs">
        <div className="flex items-center gap-2 text-slate-600">
          <span className="font-semibold text-slate-800">Direct Donor Dispatch</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span>Verified hospital requests notify compatible local donors in real time</span>
        </div>

        <div className="flex items-center gap-3">
          {/* Language Switcher */}
          <div className="flex items-center gap-1.5">
            <Languages className="w-3.5 h-3.5 text-slate-500" />
            <select
              aria-label="Select interface language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as AppLanguage)}
              className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              {(Object.keys(LANGUAGE_LABELS) as AppLanguage[]).map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>
          </div>

          {/* Low-Bandwidth Toggle */}
          <button
            onClick={() => setLowBandwidth(!lowBandwidth)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium border transition-colors whitespace-nowrap shrink-0 ${
              lowBandwidth
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
            title="Reduce animations and graphics for slow mobile networks"
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{lowBandwidth ? t.lowBandwidthOn : t.lowBandwidthOff}</span>
          </button>
        </div>
      </div>

      {/* Regional Registry & Emergency Dispatch Bar */}
      <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <span className="p-2 rounded-lg shrink-0 bg-red-50 text-red-600">
              <Globe className="w-4 h-4" />
            </span>
            <div>
              <div className="font-bold text-slate-900 flex flex-wrap items-center gap-2">
                <span>Regional Blood Network &amp; Emergency Dispatch</span>
                {lastSyncedCity && (
                  <span className="font-normal text-slate-600">
                    · Region: <strong className="text-slate-900">{lastSyncedCity}</strong>
                  </span>
                )}
              </div>
              <p className="text-slate-500 mt-0.5">
                Filter hospital emergencies and compatible volunteer availability across Indian medical hubs. Personal contacts are protected behind callback relay.
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Registry view scope"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 self-start lg:self-auto shrink-0"
          >
            <button
              type="button"
              aria-pressed={dataMode === 'demo'}
              onClick={() => setDataMode('demo')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                dataMode === 'demo'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Regional Network</span>
            </button>
            <button
              type="button"
              aria-pressed={dataMode === 'live'}
              onClick={() => setDataMode('live')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                dataMode === 'live'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Live AI Sync</span>
            </button>
          </div>
        </div>

        {dataMode === 'demo' ? (
          <div className="space-y-3 pt-3 border-t border-slate-100">
            {/* Regional Privacy & Network Summary */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
              <div className="flex items-start sm:items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Donor contact details and patient home addresses remain confidential until verified hospital callback relay.
                </span>
              </div>
              <span className="font-mono text-[11px] font-semibold text-slate-600 whitespace-nowrap tabular-nums">
                {statsSummary
                  ? `${(statsSummary.realRegisteredDonors + statsSummary.syntheticDonorsCount).toLocaleString('en-IN')} Network Donors · ${(statsSummary.realRequestsCount + statsSummary.syntheticRequestsCount).toLocaleString('en-IN')} Requests`
                  : `${modeScopedDonors.length} Local Donors · ${modeScopedRequests.length} Requests`}
              </span>
            </div>

            {/* City & Compatible Blood Group Filter Controls */}
            <div className="space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 font-semibold mr-1">Indian Cities (12 Hubs + Any City):</span>
                {DEMO_CITIES.map((cityOption) => {
                  const apiCityVal = cityOption === 'All Cities' ? 'all' : cityOption;
                  const isActive =
                    demoCityFilter.toLowerCase() === apiCityVal.toLowerCase() ||
                    (cityOption === 'All Cities' && demoCityFilter.toLowerCase().startsWith('all'));
                  return (
                    <button
                      key={cityOption}
                      type="button"
                      disabled={isSyncingData}
                      onClick={() => {
                        setCityInput(cityOption);
                        setDynamicCityQuery('');
                        setDynamicCityMatches([]);
                        loadDemoRegionalData(apiCityVal, demoBloodGroupFilter);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {cityOption}
                    </button>
                  );
                })}

                <div className="relative flex items-center gap-1 ml-1">
                  <input
                    type="text"
                    value={dynamicCityQuery}
                    onChange={(e) => handleDynamicCitySearch(e.target.value)}
                    placeholder="Other Indian city (e.g. Mysuru, Surat)..."
                    aria-label="Search any Indian city"
                    className="w-52 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                  {dynamicCityMatches.length > 0 && (
                    <div className="absolute left-0 top-8 z-40 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1">
                      {dynamicCityMatches.map((m) => (
                        <button
                          key={`${m.city}-${m.state}`}
                          type="button"
                          onClick={() => {
                            setCityInput(m.city);
                            setDynamicCityQuery(m.city);
                            setDynamicCityMatches([]);
                            loadDemoRegionalData(m.city, demoBloodGroupFilter);
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between text-xs cursor-pointer"
                        >
                          <span className="font-semibold text-slate-900">{m.city}</span>
                          <span className="text-[10px] text-slate-500">{m.state}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 font-semibold mr-1">Compatible Group:</span>
                {BLOOD_GROUPS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    disabled={isSyncingData}
                    onClick={() => {
                      setBloodTypeFilter(bg);
                      loadDemoRegionalData(demoCityFilter, bg);
                    }}
                    className={`px-2 py-1 rounded font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      demoBloodGroupFilter === bg
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {bg === 'all' ? 'All' : bg}
                  </button>
                ))}
              </div>
            </div>

            {compatibleDonorGroupsForFilter && (
              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/70">
                <span>
                  Compatible donor blood groups for recipient <strong className="font-mono text-red-700">{demoBloodGroupFilter}</strong>:
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {compatibleDonorGroupsForFilter.join(' · ')}
                </span>
              </div>
            )}

            {/* Regional Donor Availability Strip */}
            <div className="bg-slate-50 rounded-lg border border-slate-200/80 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-slate-600" />
                  <span className="font-bold text-slate-900">Regional Donor Availability</span>
                </div>
                <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                  {readySampleDonorsCount} Ready · {Math.max(0, modeScopedDonors.length - readySampleDonorsCount)} Cooldown · Callback Protected
                </span>
              </div>

              {modeScopedDonors.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No local donors match the selected city and compatible blood group filter.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {modeScopedDonors.slice(0, 4).map((donor) => {
                    const eligibility = checkDonorEligibility(donor);
                    const isReady = eligibility.isEligible && donor.isAvailable;
                    return (
                      <div
                        key={donor.id}
                        className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-900 truncate">{donor.name}</span>
                          <span className="font-mono font-bold text-red-600 shrink-0">{donor.bloodType}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{donor.area}</div>
                        <div className="flex items-center justify-between text-[10px] pt-0.5">
                          <span className={isReady ? 'font-semibold text-emerald-700' : 'text-slate-500'}>
                            {isReady ? 'Ready' : `Cooldown (${eligibility.daysRemaining}d)`}
                          </span>
                          <span className="font-mono text-slate-400">Callback Relay</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3 pt-3 border-t border-slate-100">
            {!liveApiAvailable && (
              <div
                role="status"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Live AI Feed Unavailable</div>
                    <p className="text-amber-800 mt-0.5">
                      {liveUnavailableReason ||
                        'Live API credentials are not configured on the server.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDataMode('demo')}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Return to Regional Network
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {['Bengaluru', 'Mumbai', 'Hyderabad', 'Chennai', 'Delhi', 'Pune'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={!liveApiAvailable}
                    onClick={() => setCityInput(preset)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                      cityInput.toLowerCase() === preset.toLowerCase()
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}

                <input
                  type="text"
                  value={cityInput}
                  disabled={!liveApiAvailable}
                  onChange={(e) => setCityInput(e.target.value)}
                  placeholder="City name..."
                  aria-label="Target city for live data sync"
                  className="w-36 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white disabled:opacity-50"
                />
              </div>

              <button
                type="button"
                disabled={!liveApiAvailable || isSyncingData}
                onClick={() => syncLiveRegionalData(cityInput)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingData ? 'animate-spin' : ''}`} />
                <span>
                  {!liveApiAvailable
                    ? 'Live API Disabled'
                    : isSyncingData
                    ? 'Loading Live Data...'
                    : 'Load Live Data'}
                </span>
              </button>
            </div>
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
          >
            <span>{syncError}</span>
            <button
              type="button"
              onClick={clearSyncError}
              className="font-semibold text-red-700 hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Organization Verification & Blood Camp Management Entry Banner */}
      {(onOpenOrgRegistration || onOpenOrgDirectory) && (
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 text-xs">
            <span className="p-2.5 bg-red-50 text-red-600 rounded-lg shrink-0">
              <Building2 className="w-4 h-4" />
            </span>
            <div>
              <div className="font-bold text-slate-900">
                Hospitals, Licensed Blood Banks, NGOs & Medical Institutions
              </div>
              <p className="text-slate-500 mt-0.5">
                Register your organization for manual verification and request permission to host approved blood donation camps.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenOrgDirectory && (
              <button
                type="button"
                onClick={onOpenOrgDirectory}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Verified Orgs & Camps</span>
              </button>
            )}
            {onOpenOrgRegistration && (
              <button
                type="button"
                onClick={onOpenOrgRegistration}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Register as an Organization</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top Hero / KPI Section */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold tracking-wide text-slate-500">{t.feedActiveRequests}</span>
            <AlertTriangle className="w-4 h-4 text-red-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
              {activeCount}
            </span>
            {criticalCount > 0 && (
              <span className="text-xs font-semibold text-red-600">
                {criticalCount} Critical
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {pendingVerificationCount > 0
              ? `${pendingVerificationCount} awaiting hospital verification`
              : 'All active requests verified'}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold tracking-wide text-slate-500">{t.feedRegisteredDonors}</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
              {statsSummary
                ? (statsSummary.realRegisteredDonors + statsSummary.syntheticDonorsCount).toLocaleString('en-IN')
                : modeScopedDonors.length}
            </span>
            <span className="text-xs font-medium text-emerald-700 tabular-nums">
              {statsSummary
                ? `${statsSummary.realRegisteredDonors} Verified Real`
                : `${modeScopedDonors.filter((d) => d.isAvailable).length} Ready`}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {statsSummary
              ? `${statsSummary.syntheticReadyDonorsCount.toLocaleString('en-IN')} network ready across India`
              : 'Regional donor availability'}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold tracking-wide text-slate-500">{t.feedUnitsSupplied}</span>
            <Droplet className="w-4 h-4 text-red-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
              {totalUnitsFulfilled}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">/ {totalUnitsNeeded} required</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Whole blood & fresh components</p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold tracking-wide text-slate-500">{t.feedFastDispatch}</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
              &lt; 15m
            </span>
            <span className="text-xs font-medium text-slate-600">Avg. ETA</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Verified geo & blood group matching</p>
        </div>
      </div>

      {/* Control Bar: Filters & Search */}
      <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient, hospital, component, request code..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white transition-all placeholder:text-slate-400"
            />
          </div>

          {/* Segmented Filter Buttons */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 ${
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({modeScopedRequests.length})
            </button>
            <button
              onClick={() => setStatusFilter('critical')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 ${
                statusFilter === 'critical'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Critical ({criticalCount})
            </button>
            <button
              onClick={() => setStatusFilter('pending')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 ${
                statusFilter === 'pending'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Needs Verification ({pendingVerificationCount})
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 ${
                statusFilter === 'active'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active ({activeCount})
            </button>
            <button
              onClick={() => setStatusFilter('fulfilled')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 ${
                statusFilter === 'fulfilled'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Fulfilled
            </button>
          </div>
        </div>

        {/* Blood Group & Component Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <span className="text-slate-400 font-medium whitespace-nowrap mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Group:
            </span>
            {['all', 'O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'].map((bg) => (
              <button
                key={bg}
                onClick={() => setBloodTypeFilter(bg)}
                className={`px-2.5 py-1 rounded text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                  bloodTypeFilter === bg
                    ? 'bg-red-600 text-white font-bold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {bg === 'all' ? 'Any' : bg}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            <span className="text-slate-400 font-medium whitespace-nowrap mr-1">Component:</span>
            {components.map((comp) => (
              <button
                key={comp}
                onClick={() => setComponentFilter(comp)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  componentFilter === comp
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {comp === 'all' ? 'All Components' : comp}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Emergency Request List */}
      <div className="space-y-4">
        {filteredRequests.length === 0 ? (
          <div className="bg-white rounded-xl p-12 text-center border border-slate-200">
            <Droplet className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">
              {dataMode === 'live'
                ? 'No live hospital emergency records loaded'
                : 'No emergency requests found'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {dataMode === 'live'
                ? !liveApiAvailable
                  ? 'Live AI sync requires server credentials. Return to the Regional Network to view local requests.'
                  : 'Select a city and click "Load Live Data" above.'
                : 'No blood requests match your city, blood group, or status filters.'}
            </p>
            {dataMode === 'live' && !liveApiAvailable ? (
              <button
                type="button"
                onClick={() => setDataMode('demo')}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Users className="w-4 h-4" /> Return to Regional Network
              </button>
            ) : (
              <button
                onClick={onOpenNewRequest}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700"
              >
                <PlusCircle className="w-4 h-4" /> Create Emergency Request
              </button>
            )}
          </div>
        ) : (
          filteredRequests.map((req) => {
            const compatibleList = COMPATIBLE_DONORS_FOR_RECIPIENT[req.bloodTypeNeeded] || [];
            const distance = calculateDistanceKm(
              hubCenter.latitude,
              hubCenter.longitude,
              req.latitude,
              req.longitude
            );
            const isFulfilled = req.status === 'fulfilled';
            const isVerified = req.verificationStatus === 'verified';
            const percentFulfilled = Math.min(100, Math.round((req.unitsFulfilled / req.unitsNeeded) * 100));

            return (
              <div
                key={req.id}
                data-priority={req.urgency.toLowerCase()}
                className={`gb-sos-incident bg-white rounded-xl border transition-all overflow-hidden ${
                  req.urgency === 'Critical' && !isFulfilled
                    ? 'border-red-300 ring-1 ring-red-100 shadow-sm'
                    : !isVerified
                    ? 'border-amber-300 shadow-xs'
                    : 'border-slate-200 shadow-xs'
                }`}
              >
                <div className="p-4 sm:p-5">
                  {/* Unboxed Metadata Header Strip */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-mono font-bold px-2 py-0.5 rounded text-white text-[11px] ${
                          req.urgency === 'Critical'
                            ? 'bg-red-600'
                            : req.urgency === 'Urgent'
                            ? 'bg-amber-600'
                            : 'bg-blue-600'
                        }`}
                      >
                        {req.urgency}
                      </span>
                      <span className="font-mono font-bold text-slate-800">{req.requestCode}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700">{req.componentNeeded}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-500">{req.caseType}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-400 flex items-center gap-1 font-mono text-[11px]">
                        <Clock className="w-3 h-3" />
                        {formatTimeIST(req.createdAt)}
                      </span>
                      {req.flaggedSuspicious && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800 font-bold text-[10px]">
                          <Flag className="w-3 h-3" /> Flagged for Review
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{t.verifiedLabel}</span>
                          {req.requisitionRef && (
                            <span className="font-mono text-[11px] text-slate-500">({req.requisitionRef})</span>
                          )}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                          <span>{t.pendingVerifyLabel}</span>
                        </span>
                      )}

                      {isFulfilled && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Fulfilled</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Main Request Body */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4">
                    {/* Left: Blood Group Visual & Patient Details */}
                    <div className="lg:col-span-8 flex items-start gap-4">
                      <div className="flex flex-col items-center justify-center w-16 sm:w-20 h-20 rounded-xl bg-red-50 border border-red-200 shrink-0">
                        <span className="text-2xl sm:text-3xl font-extrabold text-red-600 font-mono leading-none">
                          {req.bloodTypeNeeded}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-red-700 tracking-wider mt-1">
                          {req.componentNeeded.includes('Platelets') ? 'Fresh SDP' : 'Blood'}
                        </span>
                      </div>

                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                            {req.patientName}
                          </h3>
                          {req.verifiedBy && (
                            <span className="text-xs text-slate-500">
                              · Confirmed by {req.verifiedBy}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
                          <span className="flex items-center gap-1 text-slate-700 font-semibold">
                            <Hospital className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            {req.hospitalName}
                          </span>
                          {(req.city || req.district || req.pinCode) && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span className="text-slate-500">
                                {[req.city, req.district, req.pinCode].filter(Boolean).join(', ')}
                              </span>
                            </>
                          )}
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-slate-500 font-mono">{formatDistance(distance)} from hub</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-slate-500 font-mono">
                            Needed by {formatDateTimeIST(req.requiredBy)}
                          </span>
                        </div>

                        {req.notes && (
                          <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                            {req.notes}
                          </p>
                        )}

                        <div className="flex items-center gap-2 flex-wrap pt-1 text-xs text-slate-600">
                          <span className="text-slate-500 font-medium">Compatible Donors:</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {compatibleList.join(' · ')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Progress Meter & Action Buttons */}
                    <div className="lg:col-span-4 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-5 space-y-3">
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-slate-700">Units Transfusion Progress</span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {req.unitsFulfilled} / {req.unitsNeeded} Units
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${
                              isFulfilled ? 'bg-emerald-500' : 'bg-red-600'
                            }`}
                            style={{ width: `${percentFulfilled}%` }}
                          />
                        </div>
                      </div>

                      <div className="text-xs text-slate-500 flex items-center justify-between bg-slate-50 p-2 rounded-lg">
                        <span className="truncate">{req.contactPerson}</span>
                        {req.dataSource === 'live' ? (
                          <a
                            href={`tel:${req.contactPhone}`}
                            className="font-mono text-red-600 hover:text-red-700 font-medium flex items-center gap-1 shrink-0 ml-2"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{req.contactPhone}</span>
                          </a>
                        ) : (
                          <span className="font-mono text-slate-500 font-medium flex items-center gap-1 shrink-0 ml-2">
                            <Lock className="w-3 h-3" />
                            <span>Protected (Callback Relay)</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        {!isFulfilled ? (
                          !isVerified ? (
                            canVerifyRequests ? (
                              <button
                                onClick={() => {
                                  setVerifyActionError(null);
                                  setVerifyingReqId(verifyingReqId === req.id ? null : req.id);
                                  setRequisitionInput(`HOSP-REQ-${req.requestCode.replace('SOS-', '')}`);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{t.verifyAction}</span>
                              </button>
                            ) : (
                              <div className="flex-1 text-center py-2 px-3 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg">
                                Pending Hospital / Reviewer Verification
                              </div>
                            )
                          ) : (
                            <>
                              <button
                                onClick={() => onOpenDispatcher(req.id)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-semibold text-xs rounded-lg shadow-xs transition-colors whitespace-nowrap"
                              >
                                <Radio className="w-3.5 h-3.5" />
                                <span>{t.matchDispatchAction}</span>
                              </button>
                              <button
                                onClick={() => setSelectedResponseReqId(selectedResponseReqId === req.id ? null : req.id)}
                                className="px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs rounded-lg transition-colors whitespace-nowrap shrink-0"
                              >
                                Respond
                              </button>
                            </>
                          )
                        ) : (
                          <div className="w-full text-center py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-lg">
                            Request Successfully Completed
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setFlaggingReqId(flaggingReqId === req.id ? null : req.id);
                            setFlagReasonInput(req.flagReason || '');
                          }}
                          title="Flag suspicious or duplicate emergency request"
                          className={`p-2 border rounded-lg transition-colors shrink-0 cursor-pointer ${
                            req.flaggedSuspicious
                              ? 'border-red-300 bg-red-50 text-red-700'
                              : 'border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-red-600'
                          }`}
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Suspicious Request Flag Box */}
                  {flaggingReqId === req.id && (
                    <div className="mt-4 p-3.5 bg-red-50/70 border border-red-200 rounded-xl space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-red-900 flex items-center gap-1.5">
                          <Flag className="w-3.5 h-3.5 text-red-600" />
                          <span>Report Suspicious or Unverified Blood Request</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setFlaggingReqId(null)}
                          className="text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={flagReasonInput}
                          onChange={(e) => setFlagReasonInput(e.target.value)}
                          placeholder="Reason (e.g., mismatching hospital ward, unverified phone, duplicate solicitation)"
                          className="flex-1 px-3 py-2 bg-white border border-red-200 rounded-lg text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await flagEmergencyRequest(
                              req.id,
                              flagReasonInput || 'Flagged for coordinator requisition verification.',
                              true
                            );
                            setFlaggingReqId(null);
                          }}
                          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          Submit Flag
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Verification Gate Form (Restricted to Admin / Approved Hospital Reps) */}
                  {verifyingReqId === req.id && !isVerified && canVerifyRequests && (
                    <div className="mt-4 p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-amber-600" />
                          <span>Verify Hospital Blood Requisition</span>
                        </h4>
                        <button
                          onClick={() => setVerifyingReqId(null)}
                          className="text-xs text-slate-500 hover:text-slate-800"
                        >
                          Cancel
                        </button>
                      </div>
                      {verifyActionError && (
                        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
                          {verifyActionError}
                        </div>
                      )}
                      <p className="text-xs text-amber-800">
                        Donors are only alerted after confirming an authentic hospital blood bank requisition slip or institutional review.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Hospital Requisition / Slip ID
                          </label>
                          <input
                            type="text"
                            value={requisitionInput}
                            onChange={(e) => setRequisitionInput(e.target.value)}
                            placeholder="e.g. NBM-REQ-9104"
                            className="w-full px-3 py-2 bg-white border border-amber-200 rounded-lg font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Verified By (Hospital / Duty Officer)
                          </label>
                          <input
                            type="text"
                            value={verifierInput}
                            onChange={(e) => setVerifierInput(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-amber-200 rounded-lg text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={async () => {
                            setVerifyActionError(null);
                            const result = await verifyEmergencyRequest(
                              req.id,
                              requisitionInput,
                              verifierInput
                            );
                            if (result.ok) {
                              setVerifyingReqId(null);
                            } else {
                              setVerifyActionError(result.error || 'Verification not permitted.');
                            }
                          }}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer"
                        >
                          Approve &amp; Unlock SOS Broadcast
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Responding Donors Active Stream */}
                  {req.responses.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-blue-600" />
                          Active Donor Responses ({req.responses.length})
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {req.notifiedCount} donors alerted via broadcast
                        </span>
                      </div>
                      <div className="space-y-2">
                        {req.responses.map((resp, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-3 text-xs p-2.5 bg-slate-50 rounded-lg border border-slate-200/60"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded text-[10px]">
                                {resp.donorBloodType}
                              </span>
                              <span className="font-semibold text-slate-800 truncate">{resp.donorName}</span>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span className="text-slate-500 truncate">{resp.note || 'Confirmed ready'}</span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {resp.status === 'en-route' && (
                                <span className="font-mono text-amber-700 font-medium text-[11px]">
                                  En Route · ETA {resp.etaMinutes || 15}m
                                </span>
                              )}
                              {resp.status === 'accepted' && (
                                <span className="text-blue-700 font-medium text-[11px]">
                                  Accepted
                                </span>
                              )}
                              {resp.status === 'donated' && (
                                <span className="text-emerald-700 font-bold text-[11px] flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Donated 1 Unit
                                </span>
                              )}

                              {resp.status !== 'donated' && !isFulfilled && (
                                <button
                                  onClick={() => recordDonorResponse(req.id, resp.donorId, 'donated')}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold transition-colors whitespace-nowrap"
                                  title="Confirm donation completed at hospital & send impact feedback"
                                >
                                  Confirm Donation
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Inline Response Form */}
                  {selectedResponseReqId === req.id && (
                    <div className="mt-4 p-4 bg-red-50/50 border border-red-100 rounded-xl space-y-3">
                      <h4 className="text-xs font-bold text-slate-900">
                        Quick Response Simulator (Assign Donor to Verified Request)
                      </h4>
                      <p className="text-xs text-slate-600">
                        Select a compatible registered donor heading to {req.hospitalName}:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {modeScopedDonors
                          .filter((d) => compatibleList.includes(d.bloodType) && d.isAvailable)
                          .slice(0, 6)
                          .map((d) => (
                            <button
                              key={d.id}
                              onClick={() => {
                                recordDonorResponse(
                                  req.id,
                                  d.id,
                                  'en-route',
                                  15,
                                  `${d.name} confirmed arrival at ${req.hospitalName}`
                                );
                                setSelectedResponseReqId(null);
                              }}
                              className="p-2.5 bg-white border border-slate-200 hover:border-red-400 hover:bg-red-50 text-left rounded-lg transition-all text-xs flex items-center justify-between"
                            >
                              <div>
                                <span className="font-bold text-slate-800 block">{d.name}</span>
                                <span className="text-slate-500 font-mono text-[11px]">{d.area}</span>
                              </div>
                              <span className="font-mono font-bold text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                                {d.bloodType}
                              </span>
                            </button>
                          ))}
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <button
                          onClick={() => fulfillRequest(req.id)}
                          className="text-xs text-emerald-700 hover:underline font-semibold"
                        >
                          Directly Mark Entire Request as Fulfilled
                        </button>
                        <button
                          onClick={() => setSelectedResponseReqId(null)}
                          className="px-3 py-1 bg-white border border-slate-200 rounded text-xs text-slate-600 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
