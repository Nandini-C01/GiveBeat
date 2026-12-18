import React, { useState } from 'react';
import {
  Building2,
  FileText,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Search,
  Info,
  ChevronRight,
} from 'lucide-react';
import {
  checkOrgApplicationStatusApi,
  OrgApplicationPayload,
  OrgApplicationResult,
  submitOrgApplicationApi,
} from '../../services/donorApi';
import { OrganizationType } from '../../types/organization';

interface OrgApplicationViewProps {
  onBackToDiscovery: () => void;
  onOpenHospitalRegister?: () => void;
  onOpenBloodBankRegister?: () => void;
  defaultEmail?: string;
}

const COMMUNITY_ORG_TYPES: { value: OrganizationType; label: string }[] = [
  { value: 'NGO', label: 'NGO / Voluntary Health Organization' },
  { value: 'Student Club', label: 'Student Club / Campus Chapter' },
  { value: 'College Society', label: 'College Society / NSS Unit' },
  { value: 'Youth Association', label: 'Youth Association' },
  { value: 'Community Group', label: 'Community Welfare Group' },
  { value: 'Registered Volunteer Group', label: 'Registered Volunteer Group' },
  { value: 'Charitable Organization', label: 'Charitable Organization' },
  { value: 'Blood Donation Awareness Group', label: 'Blood Donation Awareness Group' },
  { value: 'Registered Trust', label: 'Registered Trust' },
  { value: 'Registered Society', label: 'Registered Society' },
  { value: 'Other', label: 'Other Community Organization' },
];

export const OrgApplicationView: React.FC<OrgApplicationViewProps> = ({
  onBackToDiscovery,
  onOpenHospitalRegister,
  defaultEmail = '',
}) => {
  const [activeTab, setActiveTab] = useState<'apply' | 'status'>('apply');
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form fields
  const [officialName, setOfficialName] = useState('');
  const [organizationType, setOrganizationType] = useState<OrganizationType>('NGO');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [yearOfEstablishment, setYearOfEstablishment] = useState(2020);
  const [officialEmail, setOfficialEmail] = useState(defaultEmail);
  const [officialPhone, setOfficialPhone] = useState('+91 98450 11223');
  const [registeredAddress, setRegisteredAddress] = useState('');
  const [state, setState] = useState('Karnataka');
  const [district, setDistrict] = useState('Bengaluru Urban');
  const [city, setCity] = useState('Bengaluru');
  const [area, setArea] = useState('Indiranagar');
  const [pinCode, setPinCode] = useState('560038');

  // Representative
  const [repFullName, setRepFullName] = useState('');
  const [repDesignation, setRepDesignation] = useState('Secretary / Director');
  const [repOfficialEmail, setRepOfficialEmail] = useState(defaultEmail);
  const [repContactNumber, setRepContactNumber] = useState('+91 98450 11223');
  const [repAuthLetterRef, setRepAuthLetterRef] = useState('AUTH-GB-2026-01');

  // Attached sample documents
  const [hasLicenseDoc, setHasLicenseDoc] = useState(true);
  const [hasRegistrationDoc, setHasRegistrationDoc] = useState(true);
  const [hasAuthLetterDoc, setHasAuthLetterDoc] = useState(true);

  // Submission State
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<OrgApplicationResult | null>(null);

  // Status Check State
  const [statusQuery, setStatusQuery] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusResult, setStatusResult] = useState<OrgApplicationResult | null>(null);

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!officialName.trim() || !registrationNumber.trim() || !city.trim() || !repFullName.trim()) {
      setSubmitError('Please complete all required organization and representative fields.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload: OrgApplicationPayload = {
        applicantEmail: repOfficialEmail.trim() || officialEmail.trim(),
        applicantName: repFullName.trim(),
        officialName: officialName.trim(),
        organizationType,
        registrationNumber: registrationNumber.trim(),
        yearOfEstablishment: Number(yearOfEstablishment) || 2020,
        officialEmail: officialEmail.trim(),
        officialPhone: officialPhone.trim(),
        registeredAddress: registeredAddress.trim() || `${area}, ${city}, ${state}`,
        country: 'India',
        state: state.trim(),
        district: district.trim(),
        city: city.trim(),
        area: area.trim(),
        pinCode: pinCode.trim(),
        representative: {
          fullName: repFullName.trim(),
          designation: repDesignation.trim(),
          officialEmail: repOfficialEmail.trim() || officialEmail.trim(),
          contactNumber: repContactNumber.trim(),
          authorizationLetterRef: repAuthLetterRef.trim() || 'AUTH-SUBMITTED-2026',
        },
        documents: [
          hasLicenseDoc && {
            id: 'doc-app-1',
            category: 'org_registration_proof',
            title: 'Community Organization / Campus Charter / NGO Darpan Proof',
            fileName: `${officialName.replace(/\s+/g, '_')}_Org_Proof.pdf`,
            uploadedAt: new Date().toISOString(),
          },
          hasRegistrationDoc && {
            id: 'doc-app-2',
            category: 'incorporation_certificate',
            title: 'Society / Trust / NGO Registration Certificate',
            fileName: `${officialName.replace(/\s+/g, '_')}_Registration.pdf`,
            uploadedAt: new Date().toISOString(),
          },
          hasAuthLetterDoc && {
            id: 'doc-app-3',
            category: 'representative_authority',
            title: 'Coordinator Authority Mandate Letter',
            fileName: `${officialName.replace(/\s+/g, '_')}_Authority_Letter.pdf`,
            uploadedAt: new Date().toISOString(),
          },
        ].filter(Boolean) as any[],
      };

      const result = await submitOrgApplicationApi(payload);
      setSubmitResult(result);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusQuery.trim()) return;
    setStatusLoading(true);
    setStatusError(null);
    setStatusResult(null);
    try {
      const res = await checkOrgApplicationStatusApi(statusQuery.trim());
      setStatusResult(res);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Application not found.');
    } finally {
      setStatusLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Top Breadcrumb & Return Link */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToDiscovery}
          className="text-xs font-semibold text-slate-500 hover:text-red-600 flex items-center gap-1 cursor-pointer"
        >
          <span>← Back to Public Directory</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('apply');
              setSubmitResult(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'apply' ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Apply as Organization
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'status' ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Check Application Status
          </button>
        </div>
      </div>

      {/* Header Explainer Card */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-6 sm:p-8 shadow-sm space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-semibold text-amber-300">
          <Building2 className="w-3.5 h-3.5" />
          <span>NGO, Student Club &amp; Community Partner Verification</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
          Community Organization Application
        </h1>
        <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
          For NGOs, Student Clubs, College Societies, Youth Associations, and Volunteer Groups organizing donor awareness and voluntary blood camps with an approved Hospital / Blood Bank medical partner.
        </p>

        {onOpenHospitalRegister && (
          <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-200">
              Representing a <strong>Hospital or Licensed Blood Bank</strong>? Use institutional onboarding instead.
            </span>
            <button
              type="button"
              onClick={onOpenHospitalRegister}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
            >
              Go to Hospital Registration
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 text-xs text-slate-300">
          <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1">
            <span className="font-bold text-white block">1. Community Charter / NGO ID</span>
            <p className="text-slate-400 text-[11px]">Darpan ID, university club letter, or civic group registration.</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1">
            <span className="font-bold text-white block">2. Society / Trust Deed</span>
            <p className="text-slate-400 text-[11px]">Optional for student clubs; required for trusts and NGOs.</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1">
            <span className="font-bold text-white block">3. Coordinator Mandate</span>
            <p className="text-slate-400 text-[11px]">Letter empowering your designated community coordinator.</p>
          </div>
        </div>
      </div>

      {/* TAB 1: APPLICATION WORKFLOW */}
      {activeTab === 'apply' && (
        <>
          {submitResult ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-xs text-center space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <span className="text-xs uppercase tracking-wider font-bold text-emerald-700">
                  Application Successfully Submitted
                </span>
                <h2 className="text-2xl font-black text-slate-900">{submitResult.officialName}</h2>
                <p className="text-slate-600 text-xs sm:text-sm max-w-lg mx-auto">
                  Your verification application has been securely recorded. An authorized platform administrator will inspect the submitted credentials and statutory documents.
                </p>
              </div>

              <div className="max-w-md mx-auto p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs space-y-2 font-mono">
                <div className="flex justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-slate-500 font-sans">Application Reference:</span>
                  <strong className="text-slate-900">{submitResult.id}</strong>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-slate-500 font-sans">Current Status:</span>
                  <span className="font-bold text-amber-600">Pending Administrative Review</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-slate-500 font-sans">Registered Applicant Email:</span>
                  <span className="text-slate-800">{submitResult.applicantEmail}</span>
                </div>
                {submitResult.trustVerificationId && (
                  <div className="flex justify-between border-b border-slate-200 pb-1.5">
                    <span className="text-slate-500 font-sans">Trust Engine Ref:</span>
                    <span className="text-slate-900 font-bold">
                      {submitResult.trustVerificationId} ({submitResult.trustDecision || 'UNDER_REVIEW'})
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500 font-sans">Submitted On:</span>
                  <span className="text-slate-800">{new Date(submitResult.submittedAt).toLocaleDateString()}</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs max-w-lg mx-auto text-left flex items-start gap-3">
                <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <p>
                  <strong>Important Notice:</strong> Submitting an application does not automatically create a verified organization account or grant platform administrator privileges. You can check review progress anytime using your Reference ID.
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStatusQuery(submitResult.id);
                    setActiveTab('status');
                  }}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Track This Application
                </button>
                <button
                  type="button"
                  onClick={onBackToDiscovery}
                  className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Return to Discovery
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
              {/* Stepper indicator */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                      step >= 1 ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    1
                  </span>
                  <span className={`text-xs font-bold ${step === 1 ? 'text-slate-900' : 'text-slate-500'}`}>
                    Organization Details
                  </span>
                </div>
                <div className="w-8 h-px bg-slate-200" />
                <div className="flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                      step >= 2 ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    2
                  </span>
                  <span className={`text-xs font-bold ${step === 2 ? 'text-slate-900' : 'text-slate-500'}`}>
                    Authorized Signatory
                  </span>
                </div>
                <div className="w-8 h-px bg-slate-200" />
                <div className="flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                      step >= 3 ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    3
                  </span>
                  <span className={`text-xs font-bold ${step === 3 ? 'text-slate-900' : 'text-slate-500'}`}>
                    Compliance Documents
                  </span>
                </div>
              </div>

              {submitError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmitApplication} className="gb-form-surface space-y-6 text-xs">
                {/* STEP 1: ORGANIZATION DETAILS */}
                {step === 1 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2 space-y-1">
                        <label className="font-bold text-slate-900 block">
                          Official Organization Name <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={officialName}
                          onChange={(e) => setOfficialName(e.target.value)}
                          placeholder="e.g. Apollo Voluntary Blood Bank, Indiranagar"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">Organization Entity Type</label>
                        <select
                          value={organizationType}
                          onChange={(e) => setOrganizationType(e.target.value as OrganizationType)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600 bg-white"
                        >
                          {COMMUNITY_ORG_TYPES.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">
                          Government Registration / License Number <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value)}
                          placeholder="e.g. CDSCO-KA/28C/2024-091 or NGO DARPAN"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">Official Contact Email</label>
                        <input
                          type="email"
                          required
                          value={officialEmail}
                          onChange={(e) => setOfficialEmail(e.target.value)}
                          placeholder="admin@organization.org"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">Official Phone</label>
                        <input
                          type="text"
                          required
                          value={officialPhone}
                          onChange={(e) => setOfficialPhone(e.target.value)}
                          placeholder="+91 80 2663 4410"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">City</label>
                        <input
                          type="text"
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Bengaluru"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">PIN Code</label>
                        <input
                          type="text"
                          required
                          value={pinCode}
                          onChange={(e) => setPinCode(e.target.value)}
                          placeholder="560038"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600 font-mono"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="font-bold text-slate-900 block">Registered Physical Address</label>
                        <input
                          type="text"
                          value={registeredAddress}
                          onChange={(e) => setRegisteredAddress(e.target.value)}
                          placeholder="Plot 18, 4th Block, Indiranagar, Bengaluru, Karnataka"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-4">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <span>Continue to Step 2</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: AUTHORIZED REPRESENTATIVE */}
                {step === 2 && (
                  <div className="space-y-4">
                    <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl text-xs flex items-start gap-2">
                      <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <span>
                        The authorized representative is the primary designated officer accountable for all camp requests and coordination under the Indian Drugs and Cosmetics Rules.
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">
                          Representative Full Name <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={repFullName}
                          onChange={(e) => setRepFullName(e.target.value)}
                          placeholder="Dr. Kavitha Rao / Raghavendra Kulkarni"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">Designation / Title</label>
                        <input
                          type="text"
                          required
                          value={repDesignation}
                          onChange={(e) => setRepDesignation(e.target.value)}
                          placeholder="Medical Director / Managing Trustee"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">Official Signatory Email</label>
                        <input
                          type="email"
                          required
                          value={repOfficialEmail}
                          onChange={(e) => setRepOfficialEmail(e.target.value)}
                          placeholder="signatory@organization.org"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-900 block">Direct Contact Phone</label>
                        <input
                          type="text"
                          required
                          value={repContactNumber}
                          onChange={(e) => setRepContactNumber(e.target.value)}
                          placeholder="+91 98450 11223"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600 font-mono"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="font-bold text-slate-900 block">
                          Board Resolution / Authority Letter Reference
                        </label>
                        <input
                          type="text"
                          value={repAuthLetterRef}
                          onChange={(e) => setRepAuthLetterRef(e.target.value)}
                          placeholder="e.g. AUTH-BRVBC-2026-01 / Board Resolution #14"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600 font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex justify-between pt-4">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <span>Continue to Step 3</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3: COMPLIANCE DOCUMENTS */}
                {step === 3 && (
                  <div className="space-y-4">
                    <p className="text-slate-600">
                      Select or attach verified regulatory compliance certificates. For prototype testing, pre-formatted digital sample PDF certificates will be submitted to the administration queue.
                    </p>

                    <div className="space-y-3">
                      <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <FileText className="w-5 h-5 text-red-600 shrink-0" />
                          <div>
                            <span className="font-bold text-slate-900 block">
                              Community / Campus Verification Proof
                            </span>
                            <span className="text-slate-500 text-[11px]">
                              University club charter, NGO Darpan ID, or civic group confirmation.
                            </span>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={hasLicenseDoc}
                          onChange={(e) => setHasLicenseDoc(e.target.checked)}
                          className="w-4 h-4 accent-red-600 cursor-pointer"
                        />
                      </label>

                      <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                          <div>
                            <span className="font-bold text-slate-900 block">
                              Certificate of Incorporation / Society / Trust Deed
                            </span>
                            <span className="text-slate-500 text-[11px]">
                              Official legal registration certificate under Indian Societies Registration Act.
                            </span>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={hasRegistrationDoc}
                          onChange={(e) => setHasRegistrationDoc(e.target.checked)}
                          className="w-4 h-4 accent-red-600 cursor-pointer"
                        />
                      </label>

                      <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <FileText className="w-5 h-5 text-emerald-600 shrink-0" />
                          <div>
                            <span className="font-bold text-slate-900 block">
                              Representative Authority Mandate Letter
                            </span>
                            <span className="text-slate-500 text-[11px]">
                              Signed authorization letter designating portal representative.
                            </span>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={hasAuthLetterDoc}
                          onChange={(e) => setHasAuthLetterDoc(e.target.checked)}
                          className="w-4 h-4 accent-red-600 cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-[11px] leading-relaxed">
                      By submitting this application, you declare that all information and statutory registrations provided are authentic and comply with the Drugs and Cosmetics Act. Submitting an application queues it for administrator audit and does not automatically confer verified organization or administrator status.
                    </div>

                    <div className="flex justify-between pt-4">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-6 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-2"
                      >
                        {submitting ? (
                          <>
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Submitting Application...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4" />
                            <span>Submit for Administrator Review</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>
          )}
        </>
      )}

      {/* TAB 2: CHECK APPLICATION STATUS */}
      {activeTab === 'status' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">Track Verification Review Status</h2>
            <p className="text-slate-500 text-xs">
              Enter your Application Reference (e.g., <code className="font-mono text-red-600">APP-GB-2026-xxxx</code>) or official applicant email address to view current review notes and status.
            </p>
          </div>

          <form onSubmit={handleCheckStatus} className="gb-form-surface flex gap-2 max-w-lg">
            <input
              type="text"
              required
              value={statusQuery}
              onChange={(e) => setStatusQuery(e.target.value)}
              placeholder="e.g. APP-GB-2026-7842 or email"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-red-600 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={statusLoading}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
            >
              {statusLoading ? (
                <span>Checking...</span>
              ) : (
                <>
                  <Search className="w-3.5 h-3.5" />
                  <span>Check Status</span>
                </>
              )}
            </button>
          </form>

          {statusError && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-semibold">
              {statusError}
            </div>
          )}

          {statusResult && (
            <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <span className="font-mono text-[11px] text-slate-400 block">{statusResult.id}</span>
                  <h3 className="text-sm font-bold text-slate-900">{statusResult.officialName}</h3>
                </div>

                <span
                  className={`font-mono text-xs font-bold px-3 py-1 rounded-full inline-block ${
                    statusResult.status === 'Approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : statusResult.status === 'Rejected'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  ● {statusResult.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block">Applicant Email</span>
                  <span className="font-mono text-slate-800">{statusResult.applicantEmail}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Submission Date</span>
                  <span className="text-slate-800">{new Date(statusResult.submittedAt).toLocaleString()}</span>
                </div>
              </div>

              {statusResult.reviewNotes && (
                <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1">
                  <span className="font-bold text-slate-800 block">Administrator Review Notes:</span>
                  <p className="text-slate-600">{statusResult.reviewNotes}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
