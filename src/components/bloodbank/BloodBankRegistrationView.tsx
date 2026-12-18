import React, { useState } from 'react';
import { ArrowLeft, Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { registerBloodBankApi } from '../../services/bloodBankApi';
import type { BloodBankRecord } from '../../types/bloodBank';

interface BloodBankRegistrationViewProps {
  onBack: () => void;
}

export const BloodBankRegistrationView: React.FC<BloodBankRegistrationViewProps> = ({ onBack }) => {
  const [officialName, setOfficialName] = useState('');
  const [institutionType, setInstitutionType] =
    useState<BloodBankRecord['institutionType']>('Standalone Licensed Blood Bank');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [officialPhone, setOfficialPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [representativeName, setRepresentativeName] = useState('');
  const [representativeRole, setRepresentativeRole] = useState('Chief Blood Bank Officer');
  const [representativePhone, setRepresentativePhone] = useState('');
  const [representativeEmail, setRepresentativeEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<BloodBankRecord | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await registerBloodBankApi({
        officialName,
        institutionType,
        licenseNumber,
        registrationNumber: registrationNumber || licenseNumber,
        officialEmail,
        officialPhone,
        website: website || undefined,
        address,
        city,
        state,
        pinCode,
        representativeName,
        representativeRole,
        representativePhone: representativePhone || officialPhone,
        representativeEmail: representativeEmail || officialEmail,
      });
      setSubmittedRecord(res.bloodBank);
    } catch (err: any) {
      setError(err.message || 'Failed to submit Blood Bank registration.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRecord) {
    return (
      <div className="max-w-2xl mx-auto py-10 px-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Blood Bank Registration Submitted</h2>
          <p className="text-xs text-slate-600">
            Reference ID: <span className="font-mono font-bold text-slate-900">{submittedRecord.id}</span> • Status:{' '}
            <span className="font-bold text-amber-700">{submittedRecord.status}</span>
          </p>
          <p className="text-xs text-slate-500">
            Your Blood Bank application has been queued for GiveBeat Trust Engine verification. Once verified, you can sign in to the independent Blood Bank Portal.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
          >
            Return to Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto py-8 px-4 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Sign In
      </button>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-red-600" />
              Blood Bank &amp; Authorised Centre Registration
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Register an independent licensed Blood Bank to manage blood inventory, component processing, donor appointments, and hospital supply.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-red-600" />
            BLOOD_BANK
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="gb-form-surface space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Blood Bank Name *</label>
              <input
                required
                value={officialName}
                onChange={(e) => setOfficialName(e.target.value)}
                placeholder="e.g., Central Regional Blood Bank"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Institution Type *</label>
              <select
                value={institutionType}
                onChange={(e) => setInstitutionType(e.target.value as any)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              >
                <option value="Standalone Licensed Blood Bank">Standalone Licensed Blood Bank</option>
                <option value="Regional Blood Transfusion Centre">Regional Blood Transfusion Centre</option>
                <option value="Red Cross Blood Centre">Red Cross Blood Centre</option>
                <option value="Charitable Blood Centre">Charitable Blood Centre</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Blood Bank Licence Number *</label>
              <input
                required
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="e.g., BB-KA-2026-001"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Official Email *</label>
              <input
                type="email"
                required
                value={officialEmail}
                onChange={(e) => setOfficialEmail(e.target.value)}
                placeholder="bloodbank@institution.org"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Official Contact Number *</label>
              <input
                required
                value={officialPhone}
                onChange={(e) => setOfficialPhone(e.target.value)}
                placeholder="+91 80 4123 9900"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Full Address *</label>
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, Medical District"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">City *</label>
              <input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">State *</label>
              <input
                required
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">PIN Code *</label>
              <input
                required
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Website (Optional)</label>
              <input
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-4">
            <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Authorized Representative</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Representative Name *</label>
                <input
                  required
                  value={representativeName}
                  onChange={(e) => setRepresentativeName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Designation / Role *</label>
                <input
                  required
                  value={representativeRole}
                  onChange={(e) => setRepresentativeRole(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Representative Phone</label>
                <input
                  value={representativePhone}
                  onChange={(e) => setRepresentativePhone(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Representative Email</label>
                <input
                  type="email"
                  value={representativeEmail}
                  onChange={(e) => setRepresentativeEmail(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {submitting ? 'Submitting Registration...' : 'Submit Blood Bank Registration'}
          </button>
        </form>
      </div>
    </div>
  );
};
