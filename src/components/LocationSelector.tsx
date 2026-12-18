import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Globe, MapPin, RefreshCw, Sparkles } from 'lucide-react';
import { SearchableOption, SearchableSelect } from './SearchableSelect';
import { validateIndianPinCode } from '../utils/indiaFormat';

export interface LocationSelectionValue {
  country: string;
  state: string;
  district: string;
  city: string;
  locality: string;
  pinCode: string;
  manualLocationEntry?: boolean;
  latitude?: number;
  longitude?: number;
}

interface CountryMeta {
  name: string;
  code: string;
  phonePlaceholder?: string;
  postalLabel?: string;
  postalPlaceholder?: string;
  postalHint?: string;
  postalPattern?: string;
}

interface CityMeta {
  name: string;
  district?: string;
  latitude: number;
  longitude: number;
  localityCount: number;
}

interface LocationSelectorProps {
  value: LocationSelectionValue;
  onChange: (next: LocationSelectionValue) => void;
  required?: boolean;
  showPinCode?: boolean;
  showDistrict?: boolean;
  showCountry?: boolean;
  compact?: boolean;
  disabled?: boolean;
  idPrefix?: string;
  className?: string;
}

const DEFAULT_COUNTRY = 'India';

export const LocationSelector: React.FC<LocationSelectorProps> = ({
  value,
  onChange,
  required = true,
  showPinCode = true,
  showDistrict = true,
  showCountry = true,
  compact = false,
  disabled = false,
  idPrefix = 'loc',
  className = '',
}) => {
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const [countries, setCountries] = useState<CountryMeta[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(false);

  const [states, setStates] = useState<Array<{ name: string; type?: string }>>([]);
  const [statesLoading, setStatesLoading] = useState(false);

  const [districts, setDistricts] = useState<Array<{ name: string; cityCount?: number }>>([]);
  const [districtsLoading, setDistrictsLoading] = useState(false);

  const [cities, setCities] = useState<CityMeta[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(false);

  const [localities, setLocalities] = useState<Array<{ name: string; pinCode?: string }>>([]);
  const [localitiesLoading, setLocalitiesLoading] = useState(false);

  const [apiError, setApiError] = useState<string | null>(null);
  const [pinLookupHint, setPinLookupHint] = useState<string | null>(null);
  const [pinLookupLoading, setPinLookupLoading] = useState(false);
  const [manualMode, setManualMode] = useState<boolean>(Boolean(value.manualLocationEntry));
  const [reloadNonce, setReloadNonce] = useState(0);

  const activeCountry = value.country || DEFAULT_COUNTRY;
  const isIndia = activeCountry.trim().toLowerCase() === 'india';

  const currentCountryMeta = useMemo(
    () =>
      countries.find((c) => c.name.toLowerCase() === activeCountry.toLowerCase()) || {
        name: DEFAULT_COUNTRY,
        code: 'IN',
        postalLabel: 'PIN Code',
        postalPlaceholder: 'e.g., 560038',
        postalHint: '6-digit Indian PIN code',
        postalPattern: '^[1-9][0-9]{5}$',
      },
    [countries, activeCountry]
  );

  // Sync manualMode prop if parent toggles
  useEffect(() => {
    if (typeof value.manualLocationEntry === 'boolean') {
      setManualMode(value.manualLocationEntry);
    }
  }, [value.manualLocationEntry]);

  // 1. Load countries
  useEffect(() => {
    let cancelled = false;
    setCountriesLoading(true);
    fetch('/api/locations/countries')
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load countries dataset.');
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setCountries(Array.isArray(data.countries) ? data.countries : []);
        setApiError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setCountries([]);
        setApiError(err instanceof Error ? err.message : 'Unable to load location dataset.');
      })
      .finally(() => {
        if (!cancelled) setCountriesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  // 2. Load states for selected country
  useEffect(() => {
    if (!activeCountry) {
      setStates([]);
      return;
    }
    let cancelled = false;
    setStatesLoading(true);
    fetch(`/api/locations/states?country=${encodeURIComponent(activeCountry)}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Unable to load states for ${activeCountry}.`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setStates(Array.isArray(data.states) ? data.states : []);
        setApiError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setStates([]);
        setApiError(err instanceof Error ? err.message : 'Failed to load states.');
      })
      .finally(() => {
        if (!cancelled) setStatesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCountry, reloadNonce]);

  // 3. Load districts for selected country + state
  useEffect(() => {
    if (!activeCountry || !value.state) {
      setDistricts([]);
      return;
    }
    let cancelled = false;
    setDistrictsLoading(true);
    fetch(
      `/api/locations/districts?country=${encodeURIComponent(activeCountry)}&state=${encodeURIComponent(
        value.state
      )}`
    )
      .then((res) => {
        if (!res.ok) throw new Error(`Unable to load districts for ${value.state}.`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data.districts) ? data.districts : [];
        setDistricts(list);
        setApiError(null);

        // Auto-select district if state has only 1 verified district and none selected
        if (list.length === 1 && !latestValueRef.current.district && !manualMode) {
          onChange({
            ...latestValueRef.current,
            district: list[0].name,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setDistricts([]);
        setApiError(err instanceof Error ? err.message : 'Failed to load districts.');
      })
      .finally(() => {
        if (!cancelled) setDistrictsLoading(false);
      });
  }, [activeCountry, value.state, reloadNonce]);

  // 4. Load cities for selected country + state (+ optional district)
  useEffect(() => {
    if (!activeCountry || !value.state || (showDistrict && !value.district && !manualMode)) {
      setCities([]);
      return;
    }
    let cancelled = false;
    setCitiesLoading(true);
    const params = new URLSearchParams({
      country: activeCountry,
      state: value.state,
    });
    if (value.district) {
      params.set('district', value.district);
    }
    fetch(`/api/locations/cities?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Unable to load cities for ${value.district || value.state}.`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const list: CityMeta[] = Array.isArray(data.cities) ? data.cities : [];
        setCities(list);
        setApiError(null);

        // If district uniquely maps to a single city and no city is chosen yet, auto-select it cleanly
        if (list.length === 1 && !latestValueRef.current.city && !manualMode) {
          onChange({
            ...latestValueRef.current,
            city: list[0].name,
            district: list[0].district || latestValueRef.current.district,
            latitude: list[0].latitude,
            longitude: list[0].longitude,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setCities([]);
        setApiError(err instanceof Error ? err.message : 'Failed to load cities.');
      })
      .finally(() => {
        if (!cancelled) setCitiesLoading(false);
      });
  }, [activeCountry, value.state, value.district, showDistrict, manualMode, reloadNonce]);

  // 5. Load verified localities for selected city
  useEffect(() => {
    if (!activeCountry || !value.state || !value.city || manualMode) {
      setLocalities([]);
      return;
    }
    let cancelled = false;
    setLocalitiesLoading(true);
    const params = new URLSearchParams({
      country: activeCountry,
      state: value.state,
      city: value.city,
    });
    if (value.district) {
      params.set('district', value.district);
    }
    fetch(`/api/locations/localities?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Unable to load localities for ${value.city}.`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data.localities) ? data.localities : [];
        setLocalities(list);
        setApiError(null);

        // Update city center coordinates & canonical district from verified dataset
        if (data.cityCenter && typeof data.cityCenter.latitude === 'number') {
          const cur = latestValueRef.current;
          if (
            cur.latitude !== data.cityCenter.latitude ||
            cur.longitude !== data.cityCenter.longitude ||
            (data.district && !cur.district)
          ) {
            onChange({
              ...cur,
              district: cur.district || data.district || '',
              latitude: data.cityCenter.latitude,
              longitude: data.cityCenter.longitude,
            });
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLocalities([]);
        setApiError(err instanceof Error ? err.message : 'Failed to load localities.');
      })
      .finally(() => {
        if (!cancelled) setLocalitiesLoading(false);
      });
  }, [activeCountry, value.state, value.district, value.city, manualMode, reloadNonce]);

  // 6. Optional Indian PIN lookup when user types 6 valid digits
  const handlePinCodeChange = (rawPin: string) => {
    const cleaned = isIndia ? rawPin.replace(/[^\d]/g, '').slice(0, 6) : rawPin.slice(0, 12);
    setPinLookupHint(null);
    onChange({
      ...value,
      pinCode: cleaned,
    });

    if (isIndia && /^[1-9][0-9]{5}$/.test(cleaned)) {
      setPinLookupLoading(true);
      fetch(`/api/locations/pincode/${encodeURIComponent(cleaned)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data || !data.found || !data.match) {
            setPinLookupHint(
              data?.regionHint
                ? `Valid PIN format (${data.regionHint}). Complete locality selection above.`
                : null
            );
            return;
          }
          const m = data.match;
          setPinLookupHint(`Matched ${m.locality}, ${m.city}, ${m.state}`);
          const cur = latestValueRef.current;
          // Auto-fill if lower fields are empty, otherwise keep user selection and show hint
          if (!cur.state || !cur.city || !cur.locality) {
            onChange({
              ...cur,
              country: m.country || DEFAULT_COUNTRY,
              state: cur.state || m.state,
              district: cur.district || m.district,
              city: cur.city || m.city,
              locality: cur.locality || m.locality,
              pinCode: cleaned,
              latitude: m.latitude ?? cur.latitude,
              longitude: m.longitude ?? cur.longitude,
              manualLocationEntry: false,
            });
          }
        })
        .catch(() => undefined)
        .finally(() => setPinLookupLoading(false));
    }
  };

  const countryOptions: SearchableOption[] = useMemo(
    () =>
      countries.map((c) => ({
        value: c.name,
        label: c.name,
        sublabel: c.code,
      })),
    [countries]
  );

  const stateOptions: SearchableOption[] = useMemo(
    () =>
      states.map((s) => ({
        value: s.name,
        label: s.name,
        sublabel: s.type === 'union_territory' ? 'UT' : undefined,
      })),
    [states]
  );

  const districtOptions: SearchableOption[] = useMemo(
    () =>
      districts.map((d) => ({
        value: d.name,
        label: d.name,
        sublabel: d.cityCount ? `${d.cityCount} city` : undefined,
      })),
    [districts]
  );

  const cityOptions: SearchableOption[] = useMemo(
    () =>
      cities.map((c) => ({
        value: c.name,
        label: c.name,
        sublabel: c.district || `${c.localityCount} areas`,
      })),
    [cities]
  );

  const localityOptions: SearchableOption[] = useMemo(
    () =>
      localities.map((l) => ({
        value: l.name,
        label: l.name,
        sublabel: l.pinCode,
      })),
    [localities]
  );

  const pinValidation = useMemo(() => {
    if (!value.pinCode.trim()) return { valid: false, message: '' };
    if (isIndia) {
      const check = validateIndianPinCode(value.pinCode);
      return { valid: check.valid, message: check.error || 'Valid 6-digit Indian PIN code' };
    }
    if (currentCountryMeta.postalPattern) {
      const rx = new RegExp(currentCountryMeta.postalPattern, 'i');
      const ok = rx.test(value.pinCode.trim());
      return {
        valid: ok,
        message: ok ? 'Valid postal format' : currentCountryMeta.postalHint || 'Check postal code format',
      };
    }
    return { valid: value.pinCode.trim().length >= 3, message: '' };
  }, [value.pinCode, isIndia, currentCountryMeta]);

  return (
    <div className={`space-y-3 ${className}`}>
      {apiError && (
        <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-start justify-between gap-2 text-xs text-red-700">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <div>
              <p className="font-bold">Location dataset temporarily unavailable</p>
              <p className="text-[11px] text-red-600">
                {apiError} You can retry or switch to verified manual entry below. Foreign fallback locations are never substituted.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-red-200 rounded-lg text-[11px] font-bold text-red-700 hover:bg-red-100 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}

      <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2'} gap-3 text-xs`}>
        {showCountry && (
          <div>
            <SearchableSelect
              id={`${idPrefix}-country`}
              label="Country"
              required={required}
              value={activeCountry}
              options={countryOptions}
              loading={countriesLoading}
              disabled={disabled}
              placeholder="Select Country"
              searchPlaceholder="Search country..."
              onChange={(nextCountry) => {
                setManualMode(false);
                setPinLookupHint(null);
                onChange({
                  country: nextCountry,
                  state: '',
                  district: '',
                  city: '',
                  locality: '',
                  pinCode: '',
                  manualLocationEntry: false,
                  latitude: undefined,
                  longitude: undefined,
                });
              }}
            />
          </div>
        )}

        <div>
          <SearchableSelect
            id={`${idPrefix}-state`}
            label={isIndia ? 'State / Union Territory' : 'State / Region'}
            required={required}
            value={value.state}
            options={stateOptions}
            loading={statesLoading}
            disabled={disabled || !activeCountry}
            placeholder={isIndia ? 'Select State / UT' : 'Select State / Region'}
            searchPlaceholder={isIndia ? 'Search 28 States & 8 UTs...' : 'Search state...'}
            emptyMessage="No matching state found"
            manualFallbackLabel="Enter state & locality manually"
            onManualFallback={() => {
              setManualMode(true);
              onChange({ ...value, manualLocationEntry: true });
            }}
            onChange={(nextState) => {
              setManualMode(false);
              setPinLookupHint(null);
              onChange({
                ...value,
                country: activeCountry,
                state: nextState,
                district: '',
                city: '',
                locality: '',
                pinCode: '',
                manualLocationEntry: false,
                latitude: undefined,
                longitude: undefined,
              });
            }}
          />
        </div>

        {showDistrict && (
          <div>
            {manualMode && districts.length === 0 ? (
              <div>
                <label htmlFor={`${idPrefix}-district-manual`} className="block font-bold text-slate-700 mb-1">
                  District {required && '*'}
                </label>
                <input
                  id={`${idPrefix}-district-manual`}
                  type="text"
                  disabled={disabled}
                  value={value.district}
                  onChange={(e) => onChange({ ...value, district: e.target.value, manualLocationEntry: true })}
                  placeholder="Enter District"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                />
              </div>
            ) : (
              <SearchableSelect
                id={`${idPrefix}-district`}
                label="District"
                required={required}
                value={value.district}
                options={districtOptions}
                loading={districtsLoading}
                disabled={disabled || !value.state}
                placeholder={value.state ? 'Select District' : 'Select State first'}
                searchPlaceholder="Search district..."
                emptyMessage="No matching district in this state"
                manualFallbackLabel="District not listed? Enter manually"
                onManualFallback={() => {
                  setManualMode(true);
                  onChange({ ...value, manualLocationEntry: true });
                }}
                onChange={(nextDistrict) => {
                  setManualMode(false);
                  setPinLookupHint(null);
                  onChange({
                    ...value,
                    district: nextDistrict,
                    city: '',
                    locality: '',
                    pinCode: '',
                    manualLocationEntry: false,
                    latitude: undefined,
                    longitude: undefined,
                  });
                }}
              />
            )}
          </div>
        )}

        <div>
          {manualMode && cities.length === 0 ? (
            <div>
              <label htmlFor={`${idPrefix}-city-manual`} className="block font-bold text-slate-700 mb-1">
                City / Town {required && '*'}
              </label>
              <input
                id={`${idPrefix}-city-manual`}
                type="text"
                disabled={disabled}
                value={value.city}
                onChange={(e) => onChange({ ...value, city: e.target.value, manualLocationEntry: true })}
                placeholder="Enter City or Town"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>
          ) : (
            <SearchableSelect
              id={`${idPrefix}-city`}
              label="City / Town"
              required={required}
              value={value.city}
              options={cityOptions}
              loading={citiesLoading}
              disabled={disabled || !value.state || (showDistrict && !value.district && !manualMode)}
              placeholder={
                showDistrict && !value.district
                  ? 'Select District first'
                  : value.state
                  ? 'Select City / Town'
                  : 'Select State first'
              }
              searchPlaceholder="Search city or town..."
              emptyMessage="No matching city in selected district"
              manualFallbackLabel="City not listed? Enter manually"
              onManualFallback={() => {
                setManualMode(true);
                onChange({ ...value, manualLocationEntry: true });
              }}
              onChange={(nextCity) => {
                setManualMode(false);
                setPinLookupHint(null);
                const cityMeta = cities.find((c) => c.name.toLowerCase() === nextCity.toLowerCase());
                onChange({
                  ...value,
                  city: nextCity,
                  district: value.district || cityMeta?.district || '',
                  locality: '',
                  pinCode: '',
                  manualLocationEntry: false,
                  latitude: cityMeta?.latitude,
                  longitude: cityMeta?.longitude,
                });
              }}
            />
          )}
        </div>

        <div className={showPinCode ? '' : 'sm:col-span-2'}>
          {manualMode ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor={`${idPrefix}-locality-manual`} className="block font-bold text-slate-700">
                  Area / Locality {required && '*'}
                </label>
                {localities.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setManualMode(false);
                      onChange({ ...value, manualLocationEntry: false, locality: '' });
                    }}
                    className="text-[11px] font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    Back to verified list
                  </button>
                )}
              </div>
              <input
                id={`${idPrefix}-locality-manual`}
                type="text"
                disabled={disabled}
                value={value.locality}
                onChange={(e) => onChange({ ...value, locality: e.target.value, manualLocationEntry: true })}
                placeholder="Enter verified Area / Locality (e.g., Indiranagar)"
                className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-amber-50/40 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
              <p className="mt-1 text-[10px] text-amber-700">
                Manual entry active. Never enter another city&apos;s locality.
              </p>
            </div>
          ) : (
            <SearchableSelect
              id={`${idPrefix}-locality`}
              label="Area / Locality"
              required={required}
              value={value.locality}
              options={localityOptions}
              loading={localitiesLoading}
              disabled={disabled || !value.city}
              placeholder={value.city ? 'Select Area / Locality' : 'Select City first'}
              searchPlaceholder={`Search localities in ${value.city || 'city'}...`}
              emptyMessage={`No matching verified locality in ${value.city || 'selected city'}`}
              manualFallbackLabel="Locality not listed? Enter manually"
              onManualFallback={() => {
                setManualMode(true);
                onChange({ ...value, locality: '', manualLocationEntry: true });
              }}
              onChange={(nextLocality) => {
                const locMeta = localities.find((l) => l.name.toLowerCase() === nextLocality.toLowerCase());
                onChange({
                  ...value,
                  locality: nextLocality,
                  pinCode: locMeta?.pinCode || value.pinCode,
                  manualLocationEntry: false,
                });
              }}
            />
          )}
        </div>

        {showPinCode && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor={`${idPrefix}-pincode`} className="block font-bold text-slate-700">
                {currentCountryMeta.postalLabel || 'PIN Code'} {required && '*'}
              </label>
              {pinLookupLoading && (
                <span className="text-[10px] text-slate-500 font-medium">Checking PIN...</span>
              )}
            </div>
            <input
              id={`${idPrefix}-pincode`}
              type="text"
              inputMode={isIndia ? 'numeric' : 'text'}
              disabled={disabled}
              value={value.pinCode}
              onChange={(e) => handlePinCodeChange(e.target.value)}
              placeholder={currentCountryMeta.postalPlaceholder || 'e.g., 560038'}
              maxLength={isIndia ? 6 : 12}
              className={`w-full px-3 py-2 rounded-lg border text-xs font-mono focus:outline-none focus:ring-2 focus:bg-white ${
                value.pinCode && !pinValidation.valid
                  ? 'border-red-300 bg-red-50/40 text-red-900 focus:ring-red-500'
                  : 'border-slate-200 bg-slate-50 text-slate-900 focus:ring-red-500'
              }`}
            />
            {value.pinCode ? (
              <p
                className={`mt-1 text-[10px] flex items-center gap-1 ${
                  pinValidation.valid ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {pinValidation.valid ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                ) : (
                  <AlertCircle className="w-3 h-3 shrink-0" />
                )}
                <span>{pinLookupHint || pinValidation.message}</span>
              </p>
            ) : (
              <p className="mt-1 text-[10px] text-slate-500 flex items-center gap-1">
                {isIndia ? <MapPin className="w-3 h-3 shrink-0 text-red-500" /> : <Globe className="w-3 h-3 shrink-0" />}
                <span>{currentCountryMeta.postalHint || '6-digit Indian PIN code (auto-resolves where indexed)'}</span>
              </p>
            )}
          </div>
        )}
      </div>

      {value.state && value.city && value.locality && (
        <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-center justify-between gap-2">
          <span className="truncate flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-red-500 shrink-0" />
            <span>
              Verified hierarchy:{' '}
              <strong className="text-slate-800">
                {[value.locality, value.city, value.district, value.state, activeCountry]
                  .filter(Boolean)
                  .join(' → ')}
              </strong>
              {value.pinCode ? ` (${value.pinCode})` : ''}
            </span>
          </span>
        </div>
      )}
    </div>
  );
};
