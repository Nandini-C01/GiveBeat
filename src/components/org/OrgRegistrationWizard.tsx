import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  Lock,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  DOCUMENT_REQUIREMENT_RULES,
  DocumentCategory,
  OrganizationRecord,
  OrganizationType,
} from '../../types/organization';
import {
  createOrganizationApi,
  deleteOrganizationDocApi,
  getSignedDocumentUrlApi,
  submitOrganizationApplicationApi,
  uploadOrganizationDocApi,
} from '../../services/orgApi';
import { LocationSelectionValue, LocationSelector } from '../LocationSelector';
import { validateIndianPinCode, validatePhoneForCountry } from '../../utils/indiaFormat';

interface OrgRegistrationWizardProps {
  token: string;
  initialEmail?: string;
  initialName?: string;
  onCompleted: (org: OrganizationRecord) => void;
  onCancel: () => void;
}

const ORG_TYPES: OrganizationType[] = [
  'NGO',
  'Student Club',
  'College Society',
  'Youth Association',
  'Community Group',
  'Registered Volunteer Group',
  'Charitable Organization',
  'Blood Donation Awareness Group',
  'Registered Trust',
  'Registered Society',
  'Other',
];

export const OrgRegistrationWizard: React.FC<OrgRegistrationWizardProps> = ({
  token,
  initialEmail = '',
  initialName = '',
  onCompleted,
  onCancel,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingCat, setUploadingCat] = useState<DocumentCategory | null>(null);

  // Step 1 fields
  const [officialName, setOfficialName] = useState('');
  const [organizationType, setOrganizationType] = useState<OrganizationType>('NGO');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [yearOfEstablishment, setYearOfEstablishment] = useState('2018');
  const [website, setWebsite] = useState('');
  const [officialEmail, setOfficialEmail] = useState(initialEmail.includes('@') ? initialEmail : '');
  const [officialPhone, setOfficialPhone] = useState('');
  const [registeredAddress, setRegisteredAddress] = useState('');
  const [orgLocation, setOrgLocation] = useState<LocationSelectionValue>({
    country: 'India',
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    locality: '',
    pinCode: '',
    manualLocationEntry: false,
  });
  const [participatingBloodBankName, setParticipatingBloodBankName] = useState('');
  const [participatingBloodBankLicense, setParticipatingBloodBankLicense] = useState('');

  // Step 2 fields
  const [repFullName, setRepFullName] = useState(initialName);
  const [repDesignation, setRepDesignation] = useState('');
  const [repOfficialEmail, setRepOfficialEmail] = useState(initialEmail.includes('@') ? initialEmail : '');
  const [repContactNumber, setRepContactNumber] = useState('');
  const [authorizationLetterRef, setAuthorizationLetterRef] = useState('');
  const [authorityProofSummary, setAuthorityProofSummary] = useState('');

  // Created organization record for Step 3
  const [draftOrg, setDraftOrg] = useState<OrganizationRecord | null>(null);
  const [expiryDates, setExpiryDates] = useState<Record<string, string>>({});

  const validateStep1 = (): boolean => {
    const yearNum = Number(yearOfEstablishment);
    const isIndia = orgLocation.country.trim().toLowerCase() === 'india';
    const phoneCheck = validatePhoneForCountry(officialPhone, orgLocation.country);
    const pinCheck = isIndia
      ? validateIndianPinCode(orgLocation.pinCode)
      : { valid: orgLocation.pinCode.trim().length >= 3, error: 'Postal code required' };

    if (
      !officialName.trim() ||
      !registrationNumber.trim() ||
      !Number.isFinite(yearNum) ||
      yearNum < 1850 ||
      yearNum > new Date().getFullYear() ||
      !officialEmail.trim() ||
      !registeredAddress.trim() ||
      !orgLocation.state.trim() ||
      !orgLocation.district.trim() ||
      !orgLocation.city.trim() ||
      !orgLocation.locality.trim()
    ) {
      setError(
        'Please complete all required organization details including State / UT, District, City, Area / Locality, and registered address.'
      );
      return false;
    }
    if (!phoneCheck.valid) {
      setError(phoneCheck.error || 'Enter a valid official contact number.');
      return false;
    }
    if (!pinCheck.valid) {
      setError(pinCheck.error || 'Enter a valid 6-digit Indian PIN code.');
      return false;
    }
    setError(null);
    return true;
  };

  const handleProceedToStep3 = async () => {
    const repPhoneCheck = validatePhoneForCountry(repContactNumber, orgLocation.country);
    if (
      !repFullName.trim() ||
      !repDesignation.trim() ||
      !repOfficialEmail.trim() ||
      !repContactNumber.trim() ||
      !authorizationLetterRef.trim() ||
      !authorityProofSummary.trim()
    ) {
      setError('Complete all Authorized Representative details before continuing to document upload.');
      return;
    }
    if (!repPhoneCheck.valid) {
      setError(`Representative Contact: ${repPhoneCheck.error}`);
      return;
    }

    if (draftOrg) {
      setError(null);
      setStep(3);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const created = await createOrganizationApi(token, {
        officialName: officialName.trim(),
        organizationType,
        registrationNumber: registrationNumber.trim(),
        yearOfEstablishment: Number(yearOfEstablishment),
        website: website.trim() || undefined,
        officialEmail: officialEmail.trim(),
        officialPhone: officialPhone.trim(),
        registeredAddress: registeredAddress.trim(),
        country: orgLocation.country.trim(),
        state: orgLocation.state.trim(),
        district: orgLocation.district.trim(),
        city: orgLocation.city.trim(),
        area: orgLocation.locality.trim(),
        pinCode: orgLocation.pinCode.trim(),
        participatingBloodBankName: participatingBloodBankName.trim() || undefined,
        participatingBloodBankLicense: participatingBloodBankLicense.trim() || undefined,
        representative: {
          fullName: repFullName.trim(),
          designation: repDesignation.trim(),
          officialEmail: repOfficialEmail.trim(),
          contactNumber: repContactNumber.trim(),
          authorizationLetterRef: authorizationLetterRef.trim(),
          authorityProofSummary: authorityProofSummary.trim(),
        },
      });
      setDraftOrg(created);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save organization draft.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadRealFile = async (category: DocumentCategory, file: File) => {
    if (!draftOrg) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Maximum allowed document size is 5 MB.');
      return;
    }
    setUploadingCat(category);
    setError(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadOrganizationDocApi(token, draftOrg.id, {
        category,
        originalName: file.name,
        mimeType: file.type || 'application/pdf',
        base64Data,
        expiresAt: expiryDates[category] || undefined,
      });
      setDraftOrg(res.organization);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload rejected.');
    } finally {
      setUploadingCat(null);
    }
  };

  const handleAttachSamplePdf = async (category: DocumentCategory) => {
    if (!draftOrg) return;
    setUploadingCat(category);
    setError(null);
    try {
      const res = await uploadOrganizationDocApi(token, draftOrg.id, {
        category,
        isSamplePrototypeDoc: true,
        expiresAt: expiryDates[category] || undefined,
      });
      setDraftOrg(res.organization);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate prototype PDF.');
    } finally {
      setUploadingCat(null);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!draftOrg) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await deleteOrganizationDocApi(token, draftOrg.id, docId);
      setDraftOrg(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove document.');
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewDoc = async (docId: string) => {
    try {
      const { url } = await getSignedDocumentUrlApi(token, docId);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate signed preview link.');
    }
  };

  const handleSubmitApplication = async () => {
    if (!draftOrg) return;
    setBusy(true);
    setError(null);
    try {
      const submitted = await submitOrganizationApplicationApi(token, draftOrg.id);
      onCompleted(submitted);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit organization application.');
    } finally {
      setBusy(false);
    }
  };

  const getRuleRequirementLabel = (orgType: OrganizationType, reqFor: OrganizationType[] | 'all', recFor?: OrganizationType[]) => {
    if (reqFor === 'all' || reqFor.includes(orgType)) return 'Required';
    if (recFor && recFor.includes(orgType)) return 'Recommended';
    return 'Optional / If Applicable';
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Wizard Top Header & Stepper */}
      <div className="border-b border-slate-200 p-5 sm:p-6 bg-slate-50/70">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-red-600" />
              <span>Register as an Organization</span>
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Organizations remain unverified until reviewed manually by an administrator.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 self-start sm:self-center"
          >
            Back to Workspace
          </button>
        </div>

        {/* 3-Step Indicator */}
        <div className="grid grid-cols-3 gap-2 mt-5">
          {[
            { num: 1, title: '1. Organization Details' },
            { num: 2, title: '2. Authorized Representative' },
            { num: 3, title: '3. Document Submission' },
          ].map((s) => (
            <div
              key={s.num}
              className={`px-3 py-2.5 rounded-lg border text-xs font-bold flex items-center gap-2 ${
                step === s.num
                  ? 'bg-red-600 text-white border-red-600'
                  : step > s.num
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-white text-slate-500 border-slate-200'
              }`}
            >
              {step > s.num ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : null}
              <span className="truncate">{s.title}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: Organization Details */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Regulatory Clarity:</strong> Give Beat platform verification checks submitted registration papers and MoUs for prototype coordination only. It does <strong>not</strong> grant or substitute statutory CDSCO, SBTC, or Clinical Establishments Act licensing.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="md:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Organization Name *
                </label>
                <input
                  type="text"
                  value={officialName}
                  onChange={(e) => setOfficialName(e.target.value)}
                  placeholder="e.g. Karavali Community Blood Trust"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Organization Type *
                </label>
                <select
                  value={organizationType}
                  onChange={(e) => setOrganizationType(e.target.value as OrganizationType)}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  {ORG_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Community Charter / Trust / NGO Registration # *
                </label>
                <input
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  placeholder="e.g. KA-NGO-2021-4490 / CAMPUS-CLUB-14"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Year of Establishment *
                </label>
                <input
                  type="number"
                  min={1850}
                  max={new Date().getFullYear()}
                  value={yearOfEstablishment}
                  onChange={(e) => setYearOfEstablishment(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Website (Optional)
                </label>
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://organization.org.in"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Organization Official Email *
                </label>
                <input
                  type="email"
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                  placeholder="contact@organization.org.in"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Contact Number (+91) *
                </label>
                <input
                  type="tel"
                  value={officialPhone}
                  onChange={(e) => setOfficialPhone(e.target.value)}
                  placeholder="+91 80 4123 9900 / +91 98450 12345"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Registered Street Address &amp; Building *
                </label>
                <input
                  type="text"
                  value={registeredAddress}
                  onChange={(e) => setRegisteredAddress(e.target.value)}
                  placeholder="Door No., Building, Road / Cross"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="md:col-span-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                <div className="font-bold text-slate-800">
                  Registered Jurisdiction (Country → State / UT → District → City → Area / Locality → PIN)
                </div>
                <LocationSelector
                  idPrefix="org-reg"
                  value={orgLocation}
                  onChange={setOrgLocation}
                  compact
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Partner / In-House Licensed Blood Bank Name
                </label>
                <input
                  type="text"
                  value={participatingBloodBankName}
                  onChange={(e) => setParticipatingBloodBankName(e.target.value)}
                  placeholder="Required for NGOs, Trusts, Companies & non-blood-bank Hospitals"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Blood Bank License Reference (CDSCO Form 28-C / 26-G)
                </label>
                <input
                  type="text"
                  value={participatingBloodBankLicense}
                  onChange={(e) => setParticipatingBloodBankLicense(e.target.value)}
                  placeholder="e.g. CDSCO-KA/28C/2024-091"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                <span>Continue to Authorized Representative</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Authorized Representative */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
              <span>
                <strong>Privacy Protection:</strong> Representative personal phone numbers, direct emails, and authorization letters are accessible only to you and verified platform administrators during compliance review. They are strictly redacted from Public Organization Profiles.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Representative Full Name *
                </label>
                <input
                  type="text"
                  value={repFullName}
                  onChange={(e) => setRepFullName(e.target.value)}
                  placeholder="Full legal name"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Designation / Official Role *
                </label>
                <input
                  type="text"
                  value={repDesignation}
                  onChange={(e) => setRepDesignation(e.target.value)}
                  placeholder="e.g. Medical Director / Managing Trustee"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Representative Official Email *
                </label>
                <input
                  type="email"
                  value={repOfficialEmail}
                  onChange={(e) => setRepOfficialEmail(e.target.value)}
                  placeholder="representative@organization.org"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Direct Contact Number (Private) *
                </label>
                <input
                  type="tel"
                  value={repContactNumber}
                  onChange={(e) => setRepContactNumber(e.target.value)}
                  placeholder="+91 98XXX XXXXX"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Authorization Letter Reference Number *
                </label>
                <input
                  type="text"
                  value={authorizationLetterRef}
                  onChange={(e) => setAuthorizationLetterRef(e.target.value)}
                  placeholder="e.g. BOARD-RES-2026-04"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Proof of Authorization Summary *
                </label>
                <input
                  type="text"
                  value={authorityProofSummary}
                  onChange={(e) => setAuthorityProofSummary(e.target.value)}
                  placeholder="Board resolution / signed letterhead mandate"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Previous Step</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleProceedToStep3}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                <span>{busy ? 'Saving Draft...' : 'Save Draft & Proceed to Documents'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Secure Document Submission (View 2) */}
        {step === 3 && draftOrg && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
              <div className="font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Document Requirements for {draftOrg.organizationType}
                </span>
              </div>
              <p className="leading-relaxed">
                Required documents vary by organization category and jurisdiction. <strong>NGO or Society registration alone does not authorize blood collection</strong> — non-licensed organizers must upload a collaboration MoU with a licensed blood bank. Allowed uploads: PDF, PNG, JPEG (max 5 MB), stored privately outside public hosting folders.
              </p>
            </div>

            <div className="space-y-3">
              {DOCUMENT_REQUIREMENT_RULES.map((rule) => {
                const reqLabel = getRuleRequirementLabel(
                  draftOrg.organizationType,
                  rule.requiredFor,
                  rule.recommendedFor
                );
                const uploadedDocs = draftOrg.documents.filter((d) => d.category === rule.category);
                const isUploadingThis = uploadingCat === rule.category;

                return (
                  <div
                    key={rule.category}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-xs font-bold text-slate-900">{rule.label}</h4>
                          <span
                            className={`text-[11px] font-bold ${
                              reqLabel === 'Required'
                                ? 'text-red-700'
                                : reqLabel === 'Recommended'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }`}
                          >
                            · {reqLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">{rule.description}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <input
                          type="date"
                          title="Optional license/document expiry date"
                          aria-label={`Expiry date for ${rule.label}`}
                          value={expiryDates[rule.category] || ''}
                          onChange={(e) =>
                            setExpiryDates((prev) => ({ ...prev, [rule.category]: e.target.value }))
                          }
                          className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md text-slate-700"
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isUploadingThis ? 'Scanning...' : 'Upload PDF/Img'}</span>
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                            className="sr-only"
                            disabled={isUploadingThis}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadRealFile(rule.category, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          disabled={isUploadingThis}
                          onClick={() => handleAttachSamplePdf(rule.category)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>Attach Sample PDF</span>
                        </button>
                      </div>
                    </div>

                    {uploadedDocs.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {uploadedDocs.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 bg-white rounded-lg border border-emerald-200 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span className="font-semibold text-slate-800 truncate">
                                {doc.originalName}
                              </span>
                              <span className="text-slate-400 font-mono text-[11px] shrink-0">
                                {(doc.sizeBytes / 1024).toFixed(1)} KB · {doc.scanStatus}
                              </span>
                              {doc.isSamplePrototypeDoc && (
                                <span className="text-[11px] font-medium text-blue-700 shrink-0">
                                  (Prototype Sample)
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handlePreviewDoc(doc.id)}
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-semibold"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDoc(doc.id)}
                                className="p-1 text-slate-400 hover:text-red-600"
                                aria-label={`Delete ${doc.originalName}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200">
              <p className="text-[11px] text-slate-500">
                Submitting sets status to <strong>Submitted</strong>. Camp creation unlocks only after manual administrator approval.
              </p>

              <button
                type="button"
                disabled={busy || draftOrg.documents.length === 0}
                onClick={handleSubmitApplication}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{busy ? 'Submitting...' : 'Submit Application for Review'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
