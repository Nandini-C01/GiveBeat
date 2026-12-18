import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileCheck2,
  KeyRound,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  HOSPITAL_DOC_REQUIREMENT_RULES,
  HospitalDocCategory,
  HospitalFacilityType,
  HospitalRecord,
} from '../../types/hospital';
import {
  activateHospitalAccountApi,
  HospitalApplicationStatusResult,
  lookupHospitalApplicationApi,
  registerHospitalApi,
  uploadHospitalDocApi,
} from '../../services/hospitalApi';
import { AuthSession } from '../../services/orgApi';
import { LocationSelectionValue, LocationSelector } from '../LocationSelector';
import { OrgStatusBadge } from '../org/OrgStatusBadge';

interface HospitalRegistrationViewProps {
  initialTab?: 'register' | 'activate';
  onActivated: (session: AuthSession) => void;
  onNavigateLogin: () => void;
  onNavigateOrgApply?: () => void;
}

const FACILITY_TYPES: HospitalFacilityType[] = [
  'Government Hospital',
  'Private Hospital',
  'Trust / Charitable Hospital',
  'Medical College Hospital',
  'Licensed Blood Bank',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const HospitalRegistrationView: React.FC<HospitalRegistrationViewProps> = ({
  initialTab = 'register',
  onActivated,
  onNavigateLogin,
  onNavigateOrgApply,
}) => {
  const [activeTab, setActiveTab] = useState<'register' | 'activate'>(initialTab);

  // Registration state
  const [officialName, setOfficialName] = useState('');
  const [facilityType, setFacilityType] = useState<HospitalFacilityType>('Private Hospital');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [clinicalEstablishmentNo, setClinicalEstablishmentNo] = useState('');
  const [hasInHouseBloodBank, setHasInHouseBloodBank] = useState(false);
  const [bloodBankLicenseNumber, setBloodBankLicenseNumber] = useState('');
  const [yearOfEstablishment, setYearOfEstablishment] = useState('2008');
  const [website, setWebsite] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [officialPhone, setOfficialPhone] = useState('');
  const [emergencyDeskPhone, setEmergencyDeskPhone] = useState('');
  const [registeredAddress, setRegisteredAddress] = useState('');
  const [location, setLocation] = useState<LocationSelectionValue>({
    country: 'India',
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    locality: 'Indiranagar',
    pinCode: '560038',
  });

  // Representative state
  const [repName, setRepName] = useState('');
  const [repDesignation, setRepDesignation] = useState('Medical Superintendent');
  const [repEmail, setRepEmail] = useState('');
  const [repPhone, setRepPhone] = useState('');
  const [authLetterRef, setAuthLetterRef] = useState('');
  const [authorityProofSummary, setAuthorityProofSummary] = useState(
    'Board-authorized medical officer empowered to coordinate emergency patient blood requests.'
  );

  // Sample / real documents
  const [sampleDocs, setSampleDocs] = useState<HospitalDocCategory[]>([
    'hospital_registration',
    'authorized_signatory',
    'address_verification',
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [submittedHospital, setSubmittedHospital] = useState<HospitalRecord | null>(null);
  const [docUploadMsg, setDocUploadMsg] = useState<string | null>(null);
  const [uploadingCat, setUploadingCat] = useState<HospitalDocCategory | null>(null);

  // Lookup state
  const [lookupRef, setLookupRef] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<HospitalApplicationStatusResult | null>(null);

  // Activation state
  const [activationToken, setActivationToken] = useState('');
  const [activationEmail, setActivationEmail] = useState('');
  const [activationPassword, setActivationPassword] = useState('');
  const [activating, setActivating] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);

  const effectiveRules = useMemo(() => {
    return HOSPITAL_DOC_REQUIREMENT_RULES.map((rule) => {
      const mandatory =
        rule.requiredFor === 'all' ||
        rule.requiredFor.includes(facilityType) ||
        (rule.category === 'blood_bank_license' && hasInHouseBloodBank);
      const recommended = !mandatory && rule.recommendedFor?.includes(facilityType);
      return { ...rule, mandatory, recommended };
    });
  }, [facilityType, hasInHouseBloodBank]);

  const toggleSampleDoc = (cat: HospitalDocCategory) => {
    setSampleDocs((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setSubmitting(true);
    try {
      const res = await registerHospitalApi({
        officialName: officialName.trim(),
        facilityType,
        registrationNumber: registrationNumber.trim(),
        clinicalEstablishmentNo: clinicalEstablishmentNo.trim() || undefined,
        bloodBankLicenseNumber:
          facilityType === 'Licensed Blood Bank' || hasInHouseBloodBank
            ? bloodBankLicenseNumber.trim()
            : undefined,
        hasInHouseBloodBank: facilityType === 'Licensed Blood Bank' ? true : hasInHouseBloodBank,
        yearOfEstablishment: Number(yearOfEstablishment) || 2005,
        website: website.trim() || undefined,
        officialEmail: officialEmail.trim(),
        officialPhone: officialPhone.trim(),
        emergencyDeskPhone: emergencyDeskPhone.trim() || officialPhone.trim(),
        registeredAddress: registeredAddress.trim(),
        country: location.country || 'India',
        state: location.state,
        district: location.district,
        city: location.city,
        area: location.locality,
        pinCode: location.pinCode,
        representative: {
          fullName: repName.trim(),
          designation: repDesignation.trim(),
          officialEmail: (repEmail || officialEmail).trim(),
          contactNumber: (repPhone || officialPhone).trim(),
          authorizationLetterRef: authLetterRef.trim() || 'INST-AUTH-PENDING',
          authorityProofSummary: authorityProofSummary.trim(),
        },
        sampleDocCategories: sampleDocs,
      });
      setSubmittedHospital(res.hospital);
      setLookupRef(res.hospital.id);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Unable to register medical institution.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostRegisterUpload = async (
    cat: HospitalDocCategory,
    file?: File
  ) => {
    if (!submittedHospital) return;
    setUploadingCat(cat);
    setDocUploadMsg(null);
    setRegError(null);
    try {
      let payload: Parameters<typeof uploadHospitalDocApi>[1] = {
        category: cat,
        registrationEmail: submittedHospital.officialEmail,
        isSamplePrototypeDoc: !file,
      };
      if (file) {
        const base64Data = await fileToBase64(file);
        payload = {
          ...payload,
          isSamplePrototypeDoc: false,
          originalName: file.name,
          mimeType: file.type || 'application/pdf',
          base64Data,
        };
      }
      const res = await uploadHospitalDocApi(submittedHospital.id, payload);
      setSubmittedHospital(res.hospital);
      setDocUploadMsg(`Attached ${res.document.originalName} to application ${submittedHospital.id}.`);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploadingCat(null);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupRef.trim()) return;
    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const result = await lookupHospitalApplicationApi(lookupRef);
      setLookupResult(result);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Application not found.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActivationError(null);
    setActivating(true);
    try {
      const res = await activateHospitalAccountApi({
        activationToken: activationToken.trim(),
        email: activationEmail.trim(),
        password: activationPassword,
      });
      onActivated({ ...res.session, token: res.token });
    } catch (err) {
      setActivationError(err instanceof Error ? err.message : 'Activation failed.');
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onNavigateLogin}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Sign In
        </button>

        {onNavigateOrgApply && (
          <button
            type="button"
            onClick={onNavigateOrgApply}
            className="text-xs font-medium text-slate-600 hover:text-red-700 underline underline-offset-4 cursor-pointer"
          >
            NGO, Student Club, or Community Group? Apply via Organization Portal
          </button>
        )}
      </div>

      {/* Institutional Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-700">
              <Building2 className="w-4 h-4" />
              Hospital &amp; Licensed Blood Bank Onboarding
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Institutional Registration &amp; Account Activation
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              Medical institutions register here to submit patient blood requirements and coordinate with blood banks. Accounts remain Under Review and unactivated until Trust Oversight approves your institutional credentials.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register Hospital
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('activate')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'activate'
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Activate Approved Account
            </button>
          </div>
        </div>
      </div>

      {/* Application Status Lookup Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
        <form onSubmit={handleLookup} className="gb-form-surface flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <label htmlFor="hosp-lookup" className="block text-xs font-semibold text-slate-700 mb-1">
              Check Existing Application Status
            </label>
            <input
              id="hosp-lookup"
              type="text"
              value={lookupRef}
              onChange={(e) => setLookupRef(e.target.value)}
              placeholder="Enter Hospital ID (e.g., hosp-...) or official institutional email"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={lookupLoading}
            className="sm:mt-5 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Search className="w-3.5 h-3.5" />
            {lookupLoading ? 'Checking...' : 'Check Status'}
          </button>
        </form>
        {lookupError && <p className="mt-2 text-xs text-red-600 font-medium">{lookupError}</p>}
        {lookupResult && (
          <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-slate-900">
                {lookupResult.officialName} ({lookupResult.facilityType})
              </div>
              <div className="text-slate-600 font-mono tabular-nums">ID: {lookupResult.id}</div>
              {lookupResult.reviewNote && (
                <div className="text-slate-600">Review note: {lookupResult.reviewNote}</div>
              )}
            </div>
            <div className="flex items-center gap-3">
              <OrgStatusBadge status={lookupResult.status} />
              <span className="text-slate-700 font-medium">
                {lookupResult.accountActivated
                  ? 'Account Activated'
                  : lookupResult.status === 'Approved'
                  ? 'Approved — Ready to Activate'
                  : 'Awaiting Verification'}
              </span>
            </div>
          </div>
        )}
      </div>

      {activeTab === 'activate' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-xl">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 mb-1">
            <KeyRound className="w-4 h-4 text-red-700" />
            Activate Approved Hospital / Blood Bank Portal
          </div>
          <p className="text-xs text-slate-600 mb-5">
            Enter the one-time activation token issued by GiveBeat Trust Oversight after your hospital verification was approved, along with your institutional email and new password.
          </p>

          {activationError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{activationError}</span>
            </div>
          )}

          <form onSubmit={handleActivateSubmit} className="gb-form-surface space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                One-Time Activation Token *
              </label>
              <input
                type="text"
                required
                value={activationToken}
                onChange={(e) => setActivationToken(e.target.value)}
                placeholder="GB-HOSP-..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Institutional Official Email *
              </label>
              <input
                type="email"
                required
                value={activationEmail}
                onChange={(e) => setActivationEmail(e.target.value)}
                placeholder="medical.office@hospital.org"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Set Portal Password (min 8 characters) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={activationPassword}
                onChange={(e) => setActivationPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={activating}
              className="w-full py-2.5 px-4 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {activating ? 'Activating Institutional Account...' : 'Activate & Enter Hospital Portal'}
            </button>
          </form>
        </div>
      ) : submittedHospital ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                Institutional Application Logged
              </div>
              <h2 className="text-xl font-bold text-slate-900">{submittedHospital.officialName}</h2>
              <p className="text-xs text-slate-600 font-mono tabular-nums">
                Application ID: {submittedHospital.id} &middot; Email: {submittedHospital.officialEmail}
              </p>
            </div>
            <OrgStatusBadge status={submittedHospital.status} />
          </div>

          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
            <p className="font-semibold">Portal Access Locked Until Verification</p>
            <p>
              Your hospital portal credentials remain inactive (<span className="font-mono">accountActivated: false</span>) until GiveBeat Trust Oversight reviews your hospital registration &amp; blood bank documentation and issues an activation token.
            </p>
          </div>

          {docUploadMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {docUploadMsg}
            </div>
          )}
          {regError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {regError}
            </div>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Attached &amp; Required Institutional Documents ({submittedHospital.documents.length})
            </h3>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
              {effectiveRules.map((rule) => {
                const uploaded = submittedHospital.documents.filter((d) => d.category === rule.category);
                return (
                  <div key={rule.category} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        {rule.label} {rule.mandatory ? '*' : ''}
                      </div>
                      <div className="text-[11px] text-slate-600">{rule.description}</div>
                      {uploaded.length > 0 && (
                        <div className="mt-1 text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                          <FileCheck2 className="w-3.5 h-3.5" />
                          {uploaded.map((u) => u.originalName).join(', ')}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingCat === rule.category ? 'Uploading...' : 'Upload PDF/IMG'}
                        <input
                          type="file"
                          className="hidden"
                          accept=".pdf,.png,.jpg,.jpeg"
                          disabled={uploadingCat === rule.category}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handlePostRegisterUpload(rule.category, f);
                          }}
                        />
                      </label>
                      {uploaded.length === 0 && (
                        <button
                          type="button"
                          onClick={() => handlePostRegisterUpload(rule.category)}
                          disabled={uploadingCat === rule.category}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          Attach Sample Doc
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSubmittedHospital(null)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Submit Another Hospital Application
            </button>
            <button
              type="button"
              onClick={() => {
                setActivationEmail(submittedHospital.officialEmail);
                setActiveTab('activate');
              }}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Proceed to Activation Tab
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleRegisterSubmit} className="gb-form-surface space-y-6">
          {regError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{regError}</span>
            </div>
          )}

          {/* Institutional Details */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">1. Institutional Identity &amp; Licensing</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Hospital / Blood Bank Name *
                </label>
                <input
                  type="text"
                  required
                  value={officialName}
                  onChange={(e) => setOfficialName(e.target.value)}
                  placeholder="e.g., St. Martha Medical & Trauma Center"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Facility Type *</label>
                <select
                  value={facilityType}
                  onChange={(e) => setFacilityType(e.target.value as HospitalFacilityType)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                >
                  {FACILITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Hospital / Facility Registration Number *
                </label>
                <input
                  type="text"
                  required
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  placeholder="e.g., KA-CEA-BLR-4410"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Clinical Establishment / NABH Reference
                </label>
                <input
                  type="text"
                  value={clinicalEstablishmentNo}
                  onChange={(e) => setClinicalEstablishmentNo(e.target.value)}
                  placeholder="Optional state CEA ID"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Year of Establishment *
                </label>
                <input
                  type="number"
                  required
                  min={1850}
                  max={new Date().getFullYear()}
                  value={yearOfEstablishment}
                  onChange={(e) => setYearOfEstablishment(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={facilityType === 'Licensed Blood Bank' || hasInHouseBloodBank}
                    disabled={facilityType === 'Licensed Blood Bank'}
                    onChange={(e) => setHasInHouseBloodBank(e.target.checked)}
                    className="rounded border-slate-300 text-red-700 focus:ring-red-600"
                  />
                  Operates a licensed in-house blood bank / storage unit
                </label>
              </div>

              {(facilityType === 'Licensed Blood Bank' || hasInHouseBloodBank) && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    CDSCO / State FDA Blood Bank License Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={bloodBankLicenseNumber}
                    onChange={(e) => setBloodBankLicenseNumber(e.target.value)}
                    placeholder="e.g., CDSCO-BB-KA-28C-9011"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Institutional Email *
                </label>
                <input
                  type="email"
                  required
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                  placeholder="bloodbank@hospital.org"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Hospital Reception Phone *
                </label>
                <input
                  type="tel"
                  required
                  value={officialPhone}
                  onChange={(e) => setOfficialPhone(e.target.value)}
                  placeholder="+91 80 2222 4400"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  24x7 Blood Bank / Emergency Desk Phone
                </label>
                <input
                  type="tel"
                  value={emergencyDeskPhone}
                  onChange={(e) => setEmergencyDeskPhone(e.target.value)}
                  placeholder="+91 80 2222 4499"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Website
                </label>
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://hospital.org"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Registered Institutional Address *
                </label>
                <input
                  type="text"
                  required
                  value={registeredAddress}
                  onChange={(e) => setRegisteredAddress(e.target.value)}
                  placeholder="Street, Campus / Wing, Landmark"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>
            </div>

            <div className="pt-2">
              <LocationSelector value={location} onChange={setLocation} idPrefix="hosp-reg" />
            </div>
          </div>

          {/* Authorized Medical Representative */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              2. Medical Superintendent / Authorized Representative
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={repName}
                  onChange={(e) => setRepName(e.target.value)}
                  placeholder="Dr. Kavita Rao"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
                <input
                  type="text"
                  required
                  value={repDesignation}
                  onChange={(e) => setRepDesignation(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Representative Email</label>
                <input
                  type="email"
                  value={repEmail}
                  onChange={(e) => setRepEmail(e.target.value)}
                  placeholder="Defaults to institutional email"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Authorization Letter Reference *</label>
                <input
                  type="text"
                  required
                  value={authLetterRef}
                  onChange={(e) => setAuthLetterRef(e.target.value)}
                  placeholder="e.g., MED-AUTH-2026-14"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Direct Contact Phone</label>
                <input
                  type="tel"
                  value={repPhone}
                  onChange={(e) => setRepPhone(e.target.value)}
                  placeholder="Defaults to hospital phone"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Authority Summary</label>
                <input
                  type="text"
                  value={authorityProofSummary}
                  onChange={(e) => setAuthorityProofSummary(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
                />
              </div>
            </div>
          </div>

          {/* Initial Documentation Checklist */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                3. Institutional Verification Documents
              </h2>
              <span className="text-xs text-slate-500">Additional files can be uploaded after submission</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {effectiveRules.map((rule) => (
                <label
                  key={rule.category}
                  className={`p-3 rounded-xl border text-xs cursor-pointer flex items-start gap-2.5 ${
                    sampleDocs.includes(rule.category)
                      ? 'border-red-300 bg-red-50/40'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={sampleDocs.includes(rule.category)}
                    onChange={() => toggleSampleDoc(rule.category)}
                    className="mt-0.5 rounded border-slate-300 text-red-700 focus:ring-red-600"
                  />
                  <div>
                    <div className="font-semibold text-slate-900">
                      {rule.label} {rule.mandatory ? '*' : ''}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">{rule.description}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-red-700" />
              Status starts as <strong className="text-slate-900">Under Review</strong> until Trust Oversight approval.
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting Institutional Application...' : 'Submit Hospital Registration'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
