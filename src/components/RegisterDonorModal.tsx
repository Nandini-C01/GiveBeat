import React, { useState } from 'react';
import {
  X,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Lock,
  Loader2,
  Navigation,
} from 'lucide-react';
import { useBlood } from '../context/BloodContext';
import { BloodType, Donor } from '../types/blood';
import { LocationSelectionValue, LocationSelector } from './LocationSelector';
import { validateIndianPinCode, validatePhoneForCountry } from '../utils/indiaFormat';

interface RegisterDonorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (donor: Donor) => void;
}

const INITIAL_LOCATION: LocationSelectionValue = {
  country: 'India',
  state: '',
  district: '',
  city: '',
  locality: '',
  pinCode: '',
  manualLocationEntry: false,
};

export const RegisterDonorModal: React.FC<RegisterDonorModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { submitDonorRegistration } = useBlood();

  const [name, setName] = useState('');
  const [bloodType, setBloodType] = useState<BloodType>('O+');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState(28);
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [weightKg, setWeightKg] = useState(68);

  const [location, setLocation] = useState<LocationSelectionValue>(INITIAL_LOCATION);
  const [privateAddress, setPrivateAddress] = useState<string>('');

  // Optional consent-gated approximate GPS for matching (~1.1 km rounded)
  const [gpsConsentChecked, setGpsConsentChecked] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  const [neverDonated, setNeverDonated] = useState(false);
  const [lastDonationDate, setLastDonationDate] = useState('2026-06-01');
  const [isAvailable] = useState(true);
  const [totalDonations, setTotalDonations] = useState(3);
  const [notes, setNotes] = useState('');

  // Medical checklist
  const [healthyToday, setHealthyToday] = useState(true);
  const [noRecentTattoo, setNoRecentTattoo] = useState(true);
  const [noRecentSurgery, setNoRecentSurgery] = useState(true);
  const [eligibleForPlatelets, setEligibleForPlatelets] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isIndia = location.country.trim().toLowerCase() === 'india';
  const phoneCheck = validatePhoneForCountry(phone, location.country);
  const pinCheck = isIndia
    ? validateIndianPinCode(location.pinCode)
    : { valid: location.pinCode.trim().length >= 3 };

  const isWeightValid = weightKg >= 50;
  const isAgeValid = age >= 18 && age <= 65;
  const isHealthValid = healthyToday && noRecentTattoo && noRecentSurgery;
  const isLocationValid =
    Boolean(location.country.trim()) &&
    Boolean(location.state.trim()) &&
    Boolean(location.district.trim()) &&
    location.city.trim().length >= 2 &&
    location.locality.trim().length >= 2 &&
    pinCheck.valid;

  const isFormValid = name.trim().length >= 2 && phoneCheck.valid && isLocationValid;

  const handleCaptureApproximateGps = () => {
    if (!gpsConsentChecked) {
      setGpsMessage('Please tick the location consent checkbox first.');
      return;
    }
    if (!navigator.geolocation) {
      setGpsMessage('Geolocation is not supported by this browser. City center coordinates will be used.');
      return;
    }
    setGpsBusy(true);
    setGpsMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Privacy protection: round coordinates to 2 decimals (~1.1 km neighborhood grid)
        const approxLat = Number(pos.coords.latitude.toFixed(2));
        const approxLon = Number(pos.coords.longitude.toFixed(2));
        setGpsCoords({ latitude: approxLat, longitude: approxLon });
        setGpsMessage(`Approximate zone captured (${approxLat}, ${approxLon} — rounded to ~1.1 km).`);
        setGpsBusy(false);
      },
      () => {
        setGpsMessage('Permission declined or unavailable. Using verified city center coordinates.');
        setGpsBusy(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    const lat = gpsCoords?.latitude ?? location.latitude ?? 12.97;
    const lon = gpsCoords?.longitude ?? location.longitude ?? 77.59;

    const result = await submitDonorRegistration({
      name: name.trim(),
      bloodType,
      phone: phone.trim(),
      email: email.trim() || `${name.toLowerCase().replace(/\s+/g, '.')}@example.org`,
      age: Number(age),
      gender,
      weightKg: Number(weightKg),
      country: location.country.trim(),
      state: location.state.trim(),
      district: location.district.trim(),
      city: location.city.trim(),
      locality: location.locality.trim(),
      pinCode: location.pinCode.trim().toUpperCase(),
      manualLocationEntry: Boolean(location.manualLocationEntry),
      area: `${location.locality.trim()}, ${location.city.trim()}`,
      address: privateAddress.trim(),
      latitude: lat,
      longitude: lon,
      lastDonationDate: neverDonated ? '' : lastDonationDate,
      isAvailable,
      totalDonations: neverDonated ? 0 : Number(totalDonations),
      eligibleForPlatelets,
      medicalChecklist: {
        weightValid: isWeightValid,
        ageValid: isAgeValid,
        noRecentTattoo,
        noRecentSurgery,
        healthyToday,
      },
      notes: notes.trim(),
    });

    setIsSubmitting(false);

    if (result.error || !result.donor) {
      setSubmitError(result.error || 'Could not complete registration. Please verify your location and phone.');
      return;
    }

    if (onSuccess) onSuccess(result.donor);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-red-100 text-red-600 rounded-lg">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Register as Voluntary Blood Donor
              </h3>
              <p className="text-xs text-slate-500">
                India-first privacy-safe emergency donor network (IST / +91)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {submitError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Registration Error</div>
                <p className="mt-0.5">{submitError}</p>
              </div>
            </div>
          )}

          {/* Identity & Blood Type */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-8">
              <label className="block font-bold text-slate-700 mb-1">Full Legal Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Aarav Sharma"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block font-bold text-slate-700 mb-1">Blood Group *</label>
              <select
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value as BloodType)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono font-bold text-xs focus:ring-2 focus:ring-red-500 focus:bg-white"
              >
                <option value="O-">O- (Universal Red Cells)</option>
                <option value="O+">O+ (Common Donor)</option>
                <option value="A-">A-</option>
                <option value="A+">A+</option>
                <option value="B-">B-</option>
                <option value="B+">B+</option>
                <option value="AB-">AB- (Universal Plasma)</option>
                <option value="AB+">AB+ (Universal Recipient)</option>
              </select>
            </div>
          </div>

          {/* Contact Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Mobile Number {isIndia ? '(+91 Private Relay)' : '(Private Relay)'} *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={isIndia ? '+91 98450 12345' : 'Enter international phone number'}
                className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-slate-900 font-mono text-xs focus:ring-2 focus:ring-red-500 focus:bg-white ${
                  phone && !phoneCheck.valid ? 'border-red-300 bg-red-50/40' : 'border-slate-200'
                }`}
              />
              {phone && !phoneCheck.valid ? (
                <span className="text-[10px] text-red-600 block mt-1">{phoneCheck.error}</span>
              ) : (
                <span className="text-[10px] text-slate-500 block mt-1">
                  Hidden publicly. Hospitals send controlled callback requests via Give Beat.
                </span>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Email Address (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="donor@example.org"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>
          </div>

          {/* Demographics & Physical Clearance */}
          <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Age</label>
              <input
                type="number"
                min="16"
                max="80"
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-xs"
              />
              {!isAgeValid && (
                <span className="text-[10px] text-amber-600 block mt-0.5">Must be 18–65</span>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Weight (kg)</label>
              <input
                type="number"
                min="40"
                max="200"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-xs"
              />
              {!isWeightValid && (
                <span className="text-[10px] text-amber-600 block mt-0.5">&gt;= 50kg needed</span>
              )}
            </div>
          </div>

          {/* Six-Tier Cascading Location Section */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
              <div className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-red-600 shrink-0" />
                <span className="font-bold text-slate-900">Donor Location</span>
              </div>
              <span className="text-[11px] text-slate-500">
                Country → State / UT → District → City → Area / Locality → PIN Code
              </span>
            </div>

            <LocationSelector
              idPrefix="donor-reg"
              value={location}
              onChange={setLocation}
              required
            />

            {/* Private Street Address & Consent-Gated Approximate Coordinates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label
                  htmlFor="donor-private-address"
                  className="flex items-center gap-1 font-bold text-slate-700 mb-1"
                >
                  <span>Street Address / Landmark</span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                    <Lock className="w-2.5 h-2.5" /> Private
                  </span>
                </label>
                <input
                  id="donor-private-address"
                  type="text"
                  value={privateAddress}
                  onChange={(e) => setPrivateAddress(e.target.value)}
                  placeholder="Optional private landmark (never shown publicly)"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 text-xs focus:ring-2 focus:ring-red-500"
                />
                <span className="text-[10px] text-slate-400 block mt-1">
                  Only Area / Locality, City, District, and PIN prefix appear publicly.
                </span>
              </div>

              <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-2">
                <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gpsConsentChecked}
                    onChange={(e) => setGpsConsentChecked(e.target.checked)}
                    className="mt-0.5 accent-red-600"
                  />
                  <span>
                    I consent to share an <strong>approximate (~1.1 km)</strong> neighborhood point for hospital distance matching (exact GPS is never stored).
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!gpsConsentChecked || gpsBusy}
                  onClick={handleCaptureApproximateGps}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 font-semibold rounded-md text-[11px] transition-colors cursor-pointer"
                >
                  {gpsBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Navigation className="w-3.5 h-3.5 text-red-600" />
                  )}
                  <span>{gpsCoords ? 'Update Approximate Zone' : 'Capture Approximate Zone'}</span>
                </button>
                {gpsMessage && (
                  <p className="text-[10px] text-slate-600 leading-snug">{gpsMessage}</p>
                )}
              </div>
            </div>
          </div>

          {/* Donation History */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700">Donation History &amp; Cooldown</span>
              <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={neverDonated}
                  onChange={(e) => setNeverDonated(e.target.checked)}
                  className="accent-red-600"
                />
                <span>First time donor</span>
              </label>
            </div>

            {!neverDonated && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">Date of Last Donation</label>
                  <input
                    type="date"
                    value={lastDonationDate}
                    onChange={(e) => setLastDonationDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Lifetime Total Donations</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={totalDonations}
                    onChange={(e) => setTotalDonations(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-xs"
                  />
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={eligibleForPlatelets}
                onChange={(e) => setEligibleForPlatelets(e.target.checked)}
                className="accent-red-600 rounded"
              />
              <span>Available for urgent Fresh Platelet (SDP Apheresis) calls</span>
            </label>
          </div>

          {/* Medical Checklist */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="font-bold text-slate-700 block">Health Clearance Pre-Check</span>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={healthyToday}
                  onChange={(e) => setHealthyToday(e.target.checked)}
                  className="accent-red-600 rounded"
                />
                <span>I feel completely well today with no cold, flu, fever, or active antibiotic intake</span>
              </label>
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noRecentTattoo}
                  onChange={(e) => setNoRecentTattoo(e.target.checked)}
                  className="accent-red-600 rounded"
                />
                <span>No tattoos, piercings, or cosmetic needles received within the last 6 months</span>
              </label>
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noRecentSurgery}
                  onChange={(e) => setNoRecentSurgery(e.target.checked)}
                  className="accent-red-600 rounded"
                />
                <span>No major surgical operations or dental procedures in the last 6 months</span>
              </label>
            </div>
          </div>

          {/* Optional Notes */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Availability Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Available evenings & weekends near Namma Metro corridor"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs focus:ring-2 focus:ring-red-500 focus:bg-white"
            />
          </div>

          {/* Live Eligibility Status preview bar */}
          <div
            className={`p-3 rounded-xl border flex items-center gap-2.5 ${
              isAgeValid && isWeightValid && isHealthValid
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {isAgeValid && isWeightValid && isHealthValid ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>Eligible for Immediate Dispatch:</strong> Meets criteria to receive urgent blood bank alerts.
                </span>
              </>
            ) : (
              <>
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Deferred Status:</strong> Donor will be registered in cooldown pool until cleared.
                </span>
              </>
            )}
          </div>

          {/* Footer Submit Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isFormValid || isSubmitting}
              className="px-5 py-2 bg-red-600 hover:bg-red-700 active:bg-red-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Registering...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Complete Registration</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
