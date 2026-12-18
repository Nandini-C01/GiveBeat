import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  UserPlus,
  Phone,
  MapPin,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Heart,
  ExternalLink,
  Flame,
  Lock,
  Navigation,
  X,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { useBlood } from '../context/BloodContext';
import {
  BloodType,
  COMPATIBLE_DONORS_FOR_RECIPIENT,
  Donor,
  DonorSearchResponse,
  checkDonorEligibility,
} from '../types/blood';
import { formatDistance } from '../utils/geo';
import { formatDateIN, validatePhoneForCountry } from '../utils/indiaFormat';
import { searchDonorsApi } from '../services/directoryApi';

const QUICK_INDIA_CITIES = [
  'All India',
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Kolkata',
  'Pune',
  'Ahmedabad',
  'Jaipur',
  'Kochi',
  'Mysuru',
  'Chandigarh',
  'Lucknow',
] as const;

const BLOOD_GROUPS: BloodType[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

interface DonorRegistryViewProps {
  onOpenRegisterModal: () => void;
  onSelectDonorForCard: (donor: Donor) => void;
}

export const DonorRegistryView: React.FC<DonorRegistryViewProps> = ({
  onOpenRegisterModal,
  onSelectDonorForCard,
}) => {
  const {
    statsSummary,
    toggleDonorAvailability,
    requestDonorContact,
    refreshStatsSummary,
  } = useBlood();

  // Search & Filter states (server-backed pagination; never loads 10k items at once)
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedBloodType, setSelectedBloodType] = useState<string>('all');
  const [compatibilityMode, setCompatibilityMode] = useState<'compatible' | 'exact'>('compatible');
  const [eligibilityFilter, setEligibilityFilter] = useState<'all' | 'ready' | 'cooldown'>('all');
  const [plateletOnly, setPlateletOnly] = useState<boolean>(false);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'real'>('all');

  const [stateFilter, setStateFilter] = useState<string>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [localityFilter, setLocalityFilter] = useState<string>('all');
  const [pinFilter, setPinFilter] = useState<string>('');
  const [debouncedPin, setDebouncedPin] = useState<string>('');

  const [radiusEnabled, setRadiusEnabled] = useState<boolean>(false);
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [gpsOrigin, setGpsOrigin] = useState<{ latitude: number; longitude: number; label: string } | null>(null);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'eligible' | 'nearest' | 'donations'>('nearest');

  const [page, setPage] = useState<number>(1);
  const pageSize = 24;
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const [result, setResult] = useState<DonorSearchResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [contactToast, setContactToast] = useState<string | null>(null);

  // Controlled callback relay modal
  const [callbackDonor, setCallbackDonor] = useState<Donor | null>(null);
  const [cbRequesterName, setCbRequesterName] = useState('');
  const [cbHospitalName, setCbHospitalName] = useState('');
  const [cbRequesterPhone, setCbRequesterPhone] = useState('');
  const [cbMessage, setCbMessage] = useState('');
  const [cbBusy, setCbBusy] = useState(false);
  const [cbError, setCbError] = useState<string | null>(null);

  // Debounce text & PIN filters cleanly
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPin(pinFilter.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [pinFilter]);

  const loadDirectoryPage = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const data = await searchDonorsApi({
        q: debouncedQuery || undefined,
        state: stateFilter !== 'all' ? stateFilter : undefined,
        district: districtFilter !== 'all' ? districtFilter : undefined,
        city: cityFilter !== 'all' ? cityFilter : undefined,
        locality: localityFilter !== 'all' ? localityFilter : undefined,
        pinCode: debouncedPin || undefined,
        bloodGroup: selectedBloodType !== 'all' ? selectedBloodType : undefined,
        compatibility: compatibilityMode,
        eligibility: eligibilityFilter,
        plateletOnly: plateletOnly || undefined,
        source: sourceFilter,
        lat: radiusEnabled && gpsOrigin ? gpsOrigin.latitude : undefined,
        lon: radiusEnabled && gpsOrigin ? gpsOrigin.longitude : undefined,
        radiusKm: radiusEnabled && gpsOrigin ? radiusKm : undefined,
        sort: sortBy,
        page,
        pageSize,
      });
      setResult(data);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Unable to load donor directory.');
    } finally {
      setLoading(false);
    }
  }, [
    debouncedQuery,
    stateFilter,
    districtFilter,
    cityFilter,
    localityFilter,
    debouncedPin,
    selectedBloodType,
    compatibilityMode,
    eligibilityFilter,
    plateletOnly,
    sourceFilter,
    radiusEnabled,
    gpsOrigin,
    radiusKm,
    sortBy,
    page,
  ]);

  useEffect(() => {
    loadDirectoryPage();
  }, [loadDirectoryPage]);

  const handleUseMyGpsForRadius = () => {
    if (!navigator.geolocation) {
      setGpsStatusMsg('Browser geolocation is unavailable.');
      return;
    }
    setGpsStatusMsg('Requesting consent-based approximate zone...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(2));
        const lon = Number(pos.coords.longitude.toFixed(2));
        setGpsOrigin({
          latitude: lat,
          longitude: lon,
          label: `Approx Zone (${lat}, ${lon})`,
        });
        setRadiusEnabled(true);
        setSortBy('nearest');
        setPage(1);
        setGpsStatusMsg('Sorting and filtering within your approximate area (~1.1 km zone privacy).');
      },
      () => {
        setGpsStatusMsg('Location permission declined. Use city, state, or PIN filters.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleResetAllFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedBloodType('all');
    setCompatibilityMode('compatible');
    setEligibilityFilter('all');
    setPlateletOnly(false);
    setSourceFilter('all');
    setStateFilter('all');
    setDistrictFilter('all');
    setCityFilter('all');
    setLocalityFilter('all');
    setPinFilter('');
    setDebouncedPin('');
    setRadiusEnabled(false);
    setSortBy('eligible');
    setPage(1);
  };

  const handleOpenCallbackModal = (donor: Donor) => {
    setCallbackDonor(donor);
    setCbHospitalName('');
    setCbRequesterName('');
    setCbRequesterPhone('');
    setCbMessage('');
    setCbError(null);
  };

  const handleSubmitCallbackRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callbackDonor) return;
    setCbError(null);

    if (!cbRequesterName.trim() || !cbHospitalName.trim()) {
      setCbError('Enter hospital / coordinator name and facility.');
      return;
    }
    const phoneCheck = validatePhoneForCountry(cbRequesterPhone, 'India');
    if (!phoneCheck.valid) {
      setCbError(phoneCheck.error || 'Enter a valid +91 callback phone number.');
      return;
    }

    setCbBusy(true);
    const res = await requestDonorContact(callbackDonor.id, {
      requesterName: cbRequesterName.trim(),
      requesterPhone: phoneCheck.normalized,
      hospitalName: cbHospitalName.trim(),
      bloodTypeNeeded: callbackDonor.bloodType,
      city: callbackDonor.city || 'Bengaluru',
      message: cbMessage.trim() || undefined,
    });
    setCbBusy(false);

    if (!res.ok) {
      setCbError(res.error || 'Unable to log callback request.');
      return;
    }

    setContactToast(res.notice || 'Callback request logged via GiveBeat relay.');
    setCallbackDonor(null);
    setTimeout(() => setContactToast(null), 5000);
  };

  const handleToggleRealDonorAvailability = (donorId: string) => {
    toggleDonorAvailability(donorId);
    setResult((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((d) => (d.id === donorId ? { ...d, isAvailable: !d.isAvailable } : d)),
          }
        : prev
    );
    refreshStatsSummary();
  };

  const effectiveStats = result?.stats || statsSummary;
  const items = result?.items || [];
  const total = result?.total ?? 0;
  const totalPages = result?.totalPages ?? 1;
  const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(total, page * pageSize);

  const compatibleGroups =
    selectedBloodType !== 'all' && compatibilityMode === 'compatible'
      ? COMPATIBLE_DONORS_FOR_RECIPIENT[selectedBloodType as BloodType] || [selectedBloodType as BloodType]
      : null;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Indian Blood Donor Directory
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Fast regional donor search across all Indian states, districts, cities, and 6-digit PIN zones
          </p>
        </div>

        <button
          onClick={onOpenRegisterModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Register as Donor</span>
        </button>
      </div>

      {/* KPI Strip — Strict Real vs. Network Directory Accounting */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Verified Real Donors</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
              {effectiveStats ? effectiveStats.realRegisteredDonors.toLocaleString('en-IN') : '—'}
            </span>
            {effectiveStats && (
              <span className="text-xs font-semibold text-emerald-700 font-mono tabular-nums">
                {effectiveStats.verifiedActiveDonors} active
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Confirmed direct registrations</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Regional Network Directory</span>
            <Heart className="w-4 h-4 text-red-600" />
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
              {effectiveStats ? effectiveStats.syntheticDonorsCount.toLocaleString('en-IN') : '—'}
            </span>
            {effectiveStats && effectiveStats.syntheticReadyDonorsCount > 0 && (
              <span className="text-xs font-medium text-slate-500 font-mono tabular-nums">
                {effectiveStats.syntheticReadyDonorsCount.toLocaleString('en-IN')} ready
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {effectiveStats?.demoEnvironmentEnabled === false
              ? 'Isolated to verified real records'
              : 'Pan-India indexed donor network'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Matching Filters</span>
            <Search className="w-4 h-4 text-slate-500" />
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
              {result ? result.total.toLocaleString('en-IN') : '—'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {cityFilter !== 'all'
              ? `${cityFilter}${stateFilter !== 'all' ? `, ${stateFilter}` : ''}`
              : stateFilter !== 'all'
              ? stateFilter
              : 'All India'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Eligible &amp; Ready Now</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
              {result ? result.availableMatchingCount.toLocaleString('en-IN') : '—'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Cleared 90-day donation interval</p>
        </div>
      </div>

      {/* Callback Relay Confirmation Toast */}
      {contactToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between">
          <span className="font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {contactToast}
          </span>
          <button
            type="button"
            onClick={() => setContactToast(null)}
            className="font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search, Quick Hubs & Cascading Filters Panel */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3.5">
        {/* Quick Indian City Selector */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500 font-semibold mr-1">Cities:</span>
          {QUICK_INDIA_CITIES.map((cityOption) => {
            const val = cityOption === 'All India' ? 'all' : cityOption;
            const active =
              (val === 'all' && cityFilter === 'all' && stateFilter === 'all') ||
              cityFilter.toLowerCase() === val.toLowerCase();
            return (
              <button
                key={cityOption}
                type="button"
                onClick={() => {
                  setStateFilter('all');
                  setDistrictFilter('all');
                  setCityFilter(val);
                  setLocalityFilter('all');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cityOption}
              </button>
            );
          })}
        </div>

        {/* Search Input + Blood Group Compatibility Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search donor name, ID, locality, city, or PIN..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedBloodType('all');
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded text-xs font-mono font-semibold cursor-pointer ${
                selectedBloodType === 'all'
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Groups
            </button>
            {BLOOD_GROUPS.map((bg) => (
              <button
                key={bg}
                type="button"
                onClick={() => {
                  setSelectedBloodType(bg);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded text-xs font-mono font-semibold cursor-pointer ${
                  selectedBloodType === bg
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {bg}
              </button>
            ))}

            {selectedBloodType !== 'all' && (
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-md ml-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setCompatibilityMode('compatible');
                    setPage(1);
                  }}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                    compatibilityMode === 'compatible' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Compatible
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCompatibilityMode('exact');
                    setPage(1);
                  }}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                    compatibilityMode === 'exact' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Exact Only
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Cascading Geographic & Attribute Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              State / UT
            </label>
            <select
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setDistrictFilter('all');
                setCityFilter('all');
                setLocalityFilter('all');
                setPage(1);
              }}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            >
              <option value="all">All States &amp; UTs</option>
              {(result?.facets.states || []).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              District
            </label>
            <select
              value={districtFilter}
              onChange={(e) => {
                setDistrictFilter(e.target.value);
                setCityFilter('all');
                setLocalityFilter('all');
                setPage(1);
              }}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            >
              <option value="all">All Districts</option>
              {(result?.facets.districts || []).map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              City / Town
            </label>
            <select
              value={cityFilter}
              onChange={(e) => {
                setCityFilter(e.target.value);
                setLocalityFilter('all');
                setPage(1);
              }}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            >
              <option value="all">All Cities</option>
              {(result?.facets.cities || []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Area / Locality
            </label>
            <select
              value={localityFilter}
              onChange={(e) => {
                setLocalityFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            >
              <option value="all">All Localities</option>
              {(result?.facets.localities || []).map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              PIN Code
            </label>
            <input
              type="text"
              maxLength={6}
              value={pinFilter}
              onChange={(e) => setPinFilter(e.target.value.replace(/\D/g, ''))}
              placeholder="e.g. 560038"
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Sort Order
            </label>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as typeof sortBy);
                setPage(1);
              }}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium"
            >
              <option value="eligible">Eligible First</option>
              <option value="donations">Most Donations</option>
              <option value="nearest" disabled={!gpsOrigin}>
                {gpsOrigin ? 'Nearest First' : 'Nearest (Enable GPS)'}
              </option>
            </select>
          </div>
        </div>

        {/* Bottom Filter Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Eligibility filter */}
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              {(['all', 'ready', 'cooldown'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    setEligibilityFilter(status);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    eligibilityFilter === status ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {status === 'all' ? 'All Availability' : status === 'ready' ? 'Ready Now' : 'Cooldown'}
                </button>
              ))}
            </div>

            {/* Real vs All Records filter */}
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setSourceFilter('all');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  sourceFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Full Directory
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceFilter('real');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  sourceFilter === 'real' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                Verified Real Only
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={plateletOnly}
                onChange={(e) => {
                  setPlateletOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-red-600 rounded"
              />
              <span>Platelet SDP Eligible</span>
            </label>

            {/* Consent-Gated GPS Proximity */}
            <button
              type="button"
              onClick={handleUseMyGpsForRadius}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                radiusEnabled && gpsOrigin
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Navigation className="w-3 h-3" />
              <span>{gpsOrigin ? 'GPS Active' : 'Use My Location'}</span>
            </button>

            {radiusEnabled && gpsOrigin && (
              <select
                value={radiusKm}
                onChange={(e) => {
                  setRadiusKm(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 bg-white border border-slate-200 rounded-lg font-mono text-xs"
              >
                <option value={10}>Within 10 km</option>
                <option value={25}>Within 25 km</option>
                <option value={50}>Within 50 km</option>
                <option value={100}>Within 100 km</option>
              </select>
            )}

            <button
              type="button"
              onClick={handleResetAllFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Cards vs Table */}
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Table
            </button>
          </div>
        </div>

        {gpsStatusMsg && <p className="text-[11px] text-slate-500">{gpsStatusMsg}</p>}

        {compatibleGroups && (
          <div className="flex flex-wrap items-center gap-2 bg-red-50/60 border border-red-100 px-3 py-2 rounded-lg text-xs text-slate-700">
            <span>
              Compatible donor groups for recipient <strong className="font-mono text-red-700">{selectedBloodType}</strong>:
            </span>
            <span className="font-mono font-bold text-slate-900">{compatibleGroups.join(' · ')}</span>
          </div>
        )}
      </div>

      {/* Results Header & Pagination Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
        <span className="font-mono tabular-nums">
          {loading
            ? 'Searching donor registry...'
            : total === 0
            ? '0 matching donor profiles'
            : `Showing ${startItem.toLocaleString('en-IN')}–${endItem.toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')} donors`}
        </span>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Lock className="w-3.5 h-3.5 text-slate-400" />
          <span>Phone numbers and street addresses are protected behind coordinator callback relay</span>
        </div>
      </div>

      {fetchError && (
        <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
          {fetchError}
        </div>
      )}

      {/* Donor Results View */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="bg-white rounded-xl border border-slate-200 p-4 h-48 animate-pulse space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-slate-100 rounded w-1/2" />
                  <div className="h-2.5 bg-slate-100 rounded w-2/3" />
                </div>
              </div>
              <div className="h-12 bg-slate-50 rounded-lg" />
              <div className="h-8 bg-slate-100 rounded-lg" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <Heart className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No donor profiles match these filters</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Try switching to Compatible mode, broadening the selected city or state, or resetting active filters.
          </p>
          <button
            type="button"
            onClick={handleResetAllFilters}
            className="mt-4 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Show All India Donors
          </button>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((donor) => {
            const eligibility = checkDonorEligibility(donor);
            const isReady = eligibility.isEligible && donor.isAvailable;
            const isReal = donor.recordSource === 'real' || (!donor.isSynthetic && !donor.id.startsWith('SYN-DON-'));

            return (
              <div
                key={donor.id}
                className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 p-4 flex flex-col justify-between transition-all"
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 flex flex-col items-center justify-center shrink-0">
                        <span className="font-mono font-extrabold text-red-600 text-lg leading-none">
                          {donor.bloodType}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-bold text-slate-900 text-sm truncate">{donor.name}</h3>
                          {isReal && (
                            <span
                              title="Verified direct donor registration"
                              className="inline-flex items-center text-emerald-600 shrink-0"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {donor.donorCode || donor.id} · {donor.gender}, {donor.age}y
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        isReady ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isReady ? 'Ready' : `${eligibility.daysRemaining}d cooldown`}
                    </span>
                  </div>

                  {/* Location & Donation History */}
                  <div className="py-3 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">
                        {[donor.locality || donor.area, donor.city, donor.district, donor.state]
                          .filter(Boolean)
                          .join(', ')}
                        {donor.pinCode ? ` · ${donor.pinCode}` : ''}
                      </span>
                    </div>

                    {typeof donor.distanceKm === 'number' && (
                      <div className="flex items-center gap-2 font-mono text-[11px] text-slate-700">
                        <Navigation className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        <span>{formatDistance(donor.distanceKm)} approximate distance</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        Last: {donor.lastDonationDate ? formatDateIN(donor.lastDonationDate) : 'First-time'}
                      </span>
                      <span className="font-mono font-semibold text-slate-700 tabular-nums inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-amber-500" />
                        {donor.totalDonations} units
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenCallbackModal(donor)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Request Callback</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectDonorForCard(donor)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                    title="View Digital Donor Pass"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Pass</span>
                  </button>

                  {isReal && (
                    <button
                      type="button"
                      onClick={() => handleToggleRealDonorAvailability(donor.id)}
                      className="px-2.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-semibold rounded-lg cursor-pointer"
                      title="Toggle availability"
                    >
                      {donor.isAvailable ? 'Pause' : 'Activate'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
              <tr>
                <th className="py-3 px-4">Donor</th>
                <th className="py-3 px-3">Group</th>
                <th className="py-3 px-3">Location (India)</th>
                <th className="py-3 px-3">PIN</th>
                <th className="py-3 px-3">Eligibility</th>
                <th className="py-3 px-3 text-right">Units</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((donor) => {
                const eligibility = checkDonorEligibility(donor);
                const isReady = eligibility.isEligible && donor.isAvailable;
                const isReal = donor.recordSource === 'real' || (!donor.isSynthetic && !donor.id.startsWith('SYN-DON-'));

                return (
                  <tr key={donor.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{donor.name}</span>
                        {isReal && <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {donor.donorCode || donor.id}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono font-bold text-red-600">{donor.bloodType}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {[donor.locality || donor.area, donor.city, donor.state].filter(Boolean).join(', ')}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{donor.pinCode || '—'}</td>
                    <td className="py-2.5 px-3">
                      {isReady ? (
                        <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                        </span>
                      ) : (
                        <span className="text-amber-700 inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {eligibility.daysRemaining}d wait
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-800 tabular-nums">
                      {donor.totalDonations}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenCallbackModal(donor)}
                        className="text-red-600 hover:underline font-semibold cursor-pointer"
                      >
                        Callback
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectDonorForCard(donor)}
                        className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                      >
                        Pass
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Server-Backed Pagination Bar */}
      {totalPages > 1 && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <span className="font-mono text-slate-500 tabular-nums">
            Page {page} of {totalPages.toLocaleString('en-IN')} ({total.toLocaleString('en-IN')} matching records)
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <div className="hidden sm:flex items-center gap-1">
              {Array.from({ length: Math.min(5, totalPages) }).map((_, idx) => {
                const startPage = Math.max(1, Math.min(page - 2, totalPages - 4));
                const pageNum = startPage + idx;
                if (pageNum > totalPages) return null;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    disabled={loading}
                    onClick={() => setPage(pageNum)}
                    className={`w-8 h-8 rounded-lg font-mono font-bold tabular-nums cursor-pointer ${
                      pageNum === page
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Controlled Callback Relay Modal */}
      {callbackDonor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Request Confidential Donor Callback
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Donor: <strong>{callbackDonor.name}</strong> ({callbackDonor.bloodType}) ·{' '}
                  {callbackDonor.city || callbackDonor.area}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCallbackDonor(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
              <span>
                Personal contact numbers remain protected. Your verified hospital callback desk number is relayed securely.
              </span>
            </div>

            {cbError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                {cbError}
              </div>
            )}

            <form onSubmit={handleSubmitCallbackRequest} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Coordinator / Doctor Name *
                </label>
                <input
                  type="text"
                  required
                  value={cbRequesterName}
                  onChange={(e) => setCbRequesterName(e.target.value)}
                  placeholder="e.g., Dr. Kavitha Rao"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Admitting Hospital / Blood Bank *
                </label>
                <input
                  type="text"
                  required
                  value={cbHospitalName}
                  onChange={(e) => setCbHospitalName(e.target.value)}
                  placeholder="e.g., St. John's Medical College Hospital, Bengaluru"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Hospital Callback Phone (+91) *
                </label>
                <input
                  type="tel"
                  required
                  value={cbRequesterPhone}
                  onChange={(e) => setCbRequesterPhone(e.target.value)}
                  placeholder="+91 98450 22110"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Clinical Note (Optional)
                </label>
                <input
                  type="text"
                  value={cbMessage}
                  onChange={(e) => setCbMessage(e.target.value)}
                  placeholder="e.g., Urgent cross-match needed before 18:00 IST"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCallbackDonor(null)}
                  className="px-3.5 py-2 border border-slate-200 rounded-lg font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={cbBusy}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-bold rounded-lg cursor-pointer"
                >
                  {cbBusy ? 'Relaying...' : 'Send Callback Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
