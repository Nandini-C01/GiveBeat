import React, { useState } from 'react';
import {
  Heart,
  Droplet,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Info,
  ShieldCheck,
  UserCheck,
  ArrowRight,
} from 'lucide-react';
import {
  BloodType,
  COMPATIBLE_DONORS_FOR_RECIPIENT,
  COMPATIBLE_RECIPIENTS_FOR_DONOR,
} from '../types/blood';

const ALL_BLOOD_TYPES: BloodType[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

const BLOOD_INFO: Record<
  BloodType,
  {
    name: string;
    description: string;
    populationShare: string;
    isUniversalDonor?: boolean;
    isUniversalRecipient?: boolean;
    antigens: string;
    antibodies: string;
  }
> = {
  'O-': {
    name: 'O Negative',
    description: 'The Universal Red Cell Donor. Extremely critical in emergency rooms, trauma centers, and neonatal care when blood type is unknown.',
    populationShare: '7% of population',
    isUniversalDonor: true,
    antigens: 'None (neither A, B, nor Rh)',
    antibodies: 'Anti-A and Anti-B',
  },
  'O+': {
    name: 'O Positive',
    description: 'The most common blood type in the world. Essential for transfusions in roughly 80% of hospital emergencies.',
    populationShare: '38% of population',
    antigens: 'Rh factor only',
    antibodies: 'Anti-A and Anti-B',
  },
  'A-': {
    name: 'A Negative',
    description: 'Universal platelet donor type and essential red blood cell match for A- and AB- patients.',
    populationShare: '6% of population',
    antigens: 'A antigen only',
    antibodies: 'Anti-B',
  },
  'A+': {
    name: 'A Positive',
    description: 'Second most common blood type. Can donate red blood cells to A+ and AB+ recipients.',
    populationShare: '34% of population',
    antigens: 'A and Rh antigens',
    antibodies: 'Anti-B',
  },
  'B-': {
    name: 'B Negative',
    description: 'One of the rarest blood types. Extremely valuable for B- and AB- emergency surgery patients.',
    populationShare: '2% of population',
    antigens: 'B antigen only',
    antibodies: 'Anti-A',
  },
  'B+': {
    name: 'B Positive',
    description: 'Can donate red cells to B+ and AB+ recipients and receives from B+, B-, O+, and O-.',
    populationShare: '9% of population',
    antigens: 'B and Rh antigens',
    antibodies: 'Anti-A',
  },
  'AB-': {
    name: 'AB Negative',
    description: 'The rarest blood type in existence. The universal plasma donor type, vital for burn treatment and shock.',
    populationShare: '1% of population',
    antigens: 'A and B antigens (no Rh)',
    antibodies: 'None',
  },
  'AB+': {
    name: 'AB Positive',
    description: 'The Universal Recipient. People with AB+ can safely receive red blood cells from any blood type!',
    populationShare: '3% of population',
    isUniversalRecipient: true,
    antigens: 'A, B, and Rh antigens',
    antibodies: 'None',
  },
};

interface CompatibilityMatrixViewProps {
  onOpenRegister: () => void;
  donorBloodType?: BloodType;
  hideRegisterCta?: boolean;
}

export const CompatibilityMatrixView: React.FC<CompatibilityMatrixViewProps> = ({
  onOpenRegister,
  donorBloodType,
  hideRegisterCta = false,
}) => {
  const [selectedType, setSelectedType] = useState<BloodType>(donorBloodType || 'O-');

  // Self assessment state
  const [assessment, setAssessment] = useState<{
    ageValid: boolean;
    weightValid: boolean;
    cooldownValid: boolean;
    healthyToday: boolean;
    noRecentTattoo: boolean;
  }>({
    ageValid: true,
    weightValid: true,
    cooldownValid: true,
    healthyToday: true,
    noRecentTattoo: true,
  });

  const canGiveTo = COMPATIBLE_RECIPIENTS_FOR_DONOR[selectedType] || [];
  const canReceiveFrom = COMPATIBLE_DONORS_FOR_RECIPIENT[selectedType] || [];
  const info = BLOOD_INFO[selectedType];

  const isEligibleScore =
    assessment.ageValid &&
    assessment.weightValid &&
    assessment.cooldownValid &&
    assessment.healthyToday &&
    assessment.noRecentTattoo;

  return (
    <div className="gb-feature-panel gb-compatibility-panel space-y-8">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="p-1.5 bg-red-600 text-white rounded-lg">
            <Droplet className="w-4 h-4" />
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Transfusion Compatibility & Eligibility Assessment
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          International red blood cell transfusion guidelines and instant donor pre-screening checklist
        </p>
      </div>

      {/* Part 1: Interactive Blood Type Selector & Explainer */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-3">
            Select an Antigen Group to Inspect Compatibility
          </label>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {ALL_BLOOD_TYPES.map((type) => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`py-3 px-2 rounded-xl font-mono text-center transition-all ${
                  selectedType === type
                    ? 'bg-red-600 text-white shadow-md ring-2 ring-red-400 scale-102 font-black text-lg'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 font-bold text-base'
                }`}
              >
                <div>{type}</div>
                {type === 'O-' && (
                  <span className="text-[9px] block uppercase font-sans font-semibold tracking-tighter opacity-80 mt-0.5">
                    Universal
                  </span>
                )}
                {type === 'AB+' && (
                  <span className="text-[9px] block uppercase font-sans font-semibold tracking-tighter opacity-80 mt-0.5">
                    Recipient
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Selected Type Detailed Breakdown */}
        <div className="p-5 bg-red-50/40 rounded-xl border border-red-100">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-red-100">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-xl bg-red-600 text-white flex flex-col items-center justify-center font-mono font-black shrink-0 shadow-sm">
                <span className="text-2xl leading-none">{selectedType}</span>
                <span className="text-[9px] uppercase tracking-wider mt-1 opacity-90">Type</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">{info.name}</h3>
                <p className="text-xs text-slate-600">{info.description}</p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="text-xs font-semibold text-red-700 bg-red-100 px-2.5 py-1 rounded-full">
                {info.populationShare}
              </span>
              <div className="text-[11px] text-slate-500 font-mono mt-1">
                Antigens: {info.antigens}
              </div>
            </div>
          </div>

          {/* Compatibility Two-Column View */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5">
            {/* Can Donate To */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Can Safely DONATE Blood To ({canGiveTo.length})</span>
                </h4>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALL_BLOOD_TYPES.map((bt) => {
                  const isMatch = canGiveTo.includes(bt);
                  return (
                    <span
                      key={bt}
                      className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold transition-all ${
                        isMatch
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-400 line-through opacity-50'
                      }`}
                    >
                      {bt}
                    </span>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500">
                Patients with these blood groups can safely receive red blood cells from an {selectedType} donor without hemolytic immune reaction.
              </p>
            </div>

            {/* Can Receive From */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600" />
                  <span>Can Safely RECEIVE Blood From ({canReceiveFrom.length})</span>
                </h4>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALL_BLOOD_TYPES.map((bt) => {
                  const isMatch = canReceiveFrom.includes(bt);
                  return (
                    <span
                      key={bt}
                      className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold transition-all ${
                        isMatch
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-400 line-through opacity-50'
                      }`}
                    >
                      {bt}
                    </span>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500">
                If an {selectedType} patient is admitted in an emergency, transfusion can be supplied by donors of these compatible groups.
              </p>
            </div>
          </div>
        </div>

        {/* Global Compatibility Grid Table */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Master Compatibility Cross-Reference Matrix
          </h4>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-center text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold">
                  <th className="py-2.5 px-3 text-left">Donor \ Recipient</th>
                  {ALL_BLOOD_TYPES.map((r) => (
                    <th key={r} className="py-2.5 px-2 font-mono">
                      {r}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {ALL_BLOOD_TYPES.map((donor) => {
                  const recipients = COMPATIBLE_RECIPIENTS_FOR_DONOR[donor] || [];
                  const isHighlighted = donor === selectedType;

                  return (
                    <tr
                      key={donor}
                      className={`${isHighlighted ? 'bg-red-50/70 font-semibold' : 'hover:bg-slate-50'}`}
                    >
                      <td className="py-2.5 px-3 text-left font-mono font-bold text-red-600">
                        {donor}
                      </td>
                      {ALL_BLOOD_TYPES.map((recipient) => {
                        const canDonate = recipients.includes(recipient);
                        return (
                          <td key={recipient} className="py-2.5 px-2 font-mono text-xs">
                            {canDonate ? (
                              <span className="text-emerald-600 font-bold">✓</span>
                            ) : (
                              <span className="text-slate-300 font-normal">·</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Part 2: 1-Minute Eligibility Assessment Quiz */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              1-Minute Donor Eligibility Self-Assessment
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Check if you meet the health criteria to join the active community dispatch registry
            </p>
          </div>
          <span className="p-2 bg-emerald-50 text-emerald-700 rounded-lg">
            <ShieldCheck className="w-5 h-5" />
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/70">
            <div>
              <span className="font-semibold text-slate-800 block">Age 18 to 65 years old</span>
              <span className="text-slate-500 text-[11px]">Standard legal donor bracket</span>
            </div>
            <input
              type="checkbox"
              checked={assessment.ageValid}
              onChange={(e) => setAssessment({ ...assessment, ageValid: e.target.checked })}
              className="accent-red-600 w-4 h-4 rounded"
            />
          </label>

          <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/70">
            <div>
              <span className="font-semibold text-slate-800 block">Weight at least 50 kg (110 lbs)</span>
              <span className="text-slate-500 text-[11px]">Ensures sufficient blood volume</span>
            </div>
            <input
              type="checkbox"
              checked={assessment.weightValid}
              onChange={(e) => setAssessment({ ...assessment, weightValid: e.target.checked })}
              className="accent-red-600 w-4 h-4 rounded"
            />
          </label>

          <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/70">
            <div>
              <span className="font-semibold text-slate-800 block">Last donation &gt; 90 days ago</span>
              <span className="text-slate-500 text-[11px]">Or first time voluntary donor</span>
            </div>
            <input
              type="checkbox"
              checked={assessment.cooldownValid}
              onChange={(e) => setAssessment({ ...assessment, cooldownValid: e.target.checked })}
              className="accent-red-600 w-4 h-4 rounded"
            />
          </label>

          <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/70">
            <div>
              <span className="font-semibold text-slate-800 block">Feeling healthy & well today</span>
              <span className="text-slate-500 text-[11px]">No active flu, fever, or antibiotics</span>
            </div>
            <input
              type="checkbox"
              checked={assessment.healthyToday}
              onChange={(e) => setAssessment({ ...assessment, healthyToday: e.target.checked })}
              className="accent-red-600 w-4 h-4 rounded"
            />
          </label>

          <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/70 md:col-span-2">
            <div>
              <span className="font-semibold text-slate-800 block">No recent tattoos or body piercings in the last 6 months</span>
              <span className="text-slate-500 text-[11px]">Standard blood safety deferral policy</span>
            </div>
            <input
              type="checkbox"
              checked={assessment.noRecentTattoo}
              onChange={(e) => setAssessment({ ...assessment, noRecentTattoo: e.target.checked })}
              className="accent-red-600 w-4 h-4 rounded"
            />
          </label>
        </div>

        {/* Assessment Verdict */}
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
            isEligibleScore
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-3">
            {isEligibleScore ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-6 h-6 text-amber-600 shrink-0" />
            )}
            <div>
              <h4 className="text-sm font-bold">
                {isEligibleScore
                  ? 'Great News! You are fully eligible to donate blood today.'
                  : 'Temporary Medical Deferral'}
              </h4>
              <p className="text-xs mt-0.5 opacity-90">
                {isEligibleScore
                  ? 'Your answers meet WHO and Red Cross health guidelines. Join the registry to save lives in your neighborhood.'
                  : 'One or more answers indicate you should wait before donating blood. You can still register on the cooldown list.'}
              </p>
            </div>
          </div>

          <button
            onClick={onOpenRegister}
            className={`px-4 py-2 rounded-lg text-xs font-bold shrink-0 transition-colors flex items-center gap-1.5 ${
              isEligibleScore
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                : 'bg-amber-600 hover:bg-amber-700 text-white'
            }`}
          >
            <span>Proceed to Register</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
