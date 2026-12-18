import React from 'react';
import { X, Heart, QrCode, Award, CheckCircle2, Clock, Printer, Flame, Lock } from 'lucide-react';
import { Donor, checkDonorEligibility } from '../types/blood';
import { formatDateIN } from '../utils/indiaFormat';

interface DonorCardModalProps {
  donor: Donor | null;
  onClose: () => void;
}

export const DonorCardModal: React.FC<DonorCardModalProps> = ({ donor, onClose }) => {
  if (!donor) return null;

  const eligibility = checkDonorEligibility(donor);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Top Card Banner */}
        <div className="bg-gradient-to-r from-red-600 via-red-700 to-rose-700 p-6 text-white relative overflow-hidden">
          <Heart className="absolute -right-6 -bottom-6 w-32 h-32 text-white/10" />

          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center text-white font-bold text-sm">
                GB
              </span>
              <div>
                <span className="font-bold tracking-tight text-sm block">GiveBeat Official</span>
                <span className="text-[10px] text-red-100 uppercase tracking-wider block">
                  Digital Blood Donor Pass
                </span>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-white/80 hover:text-white hover:bg-white/20 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-6 flex items-center justify-between relative z-10">
            <div>
              <span className="text-xl font-black text-white">{donor.name}</span>
              <p className="text-xs text-red-100 font-mono mt-0.5">
                ID: GB-{(donor.id.replace(/\D/g, '') || '8924').slice(-6)} · {donor.gender}, {donor.age} yrs
              </p>
              <div className="mt-2 flex items-center gap-3 text-[11px] font-semibold text-white">
                <span className="inline-flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-amber-300" />
                  <span>{donor.badgeLevel} Tier</span>
                </span>
                <span className="text-red-200" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-300" />
                  <span>{donor.streakCount}-Donation Streak</span>
                </span>
              </div>
            </div>

            <div className="w-16 h-16 rounded-2xl bg-white shadow-lg flex flex-col items-center justify-center text-red-600 font-mono font-black shrink-0">
              <span className="text-2xl leading-none">{donor.bloodType}</span>
              <span className="text-[9px] uppercase tracking-wider text-slate-500 font-sans mt-0.5">
                Antigen
              </span>
            </div>
          </div>
        </div>

        {/* Card Details Body */}
        <div className="p-6 space-y-4 text-xs max-h-[65vh] overflow-y-auto">
          {/* Status & Lives Impacted */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
                Current Eligibility Status
              </span>
              <span className="text-xs font-bold text-slate-900 mt-0.5 flex items-center gap-1.5">
                {eligibility.isEligible && donor.isAvailable ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">Ready to Donate Now</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span className="text-amber-800">In Cooldown ({eligibility.daysRemaining} days left)</span>
                  </>
                )}
              </span>
            </div>

            <div className="text-right">
              <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
                Lives Impacted
              </span>
              <span className="text-base font-extrabold text-red-600 font-mono tabular-nums">
                {donor.totalDonations * 3} lives
              </span>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-3 text-slate-600">
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 block">Contact Phone</span>
              <span className="font-mono font-bold text-slate-900 inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-slate-400" />
                <span>Protected (Callback Relay)</span>
              </span>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 block">Area / Locality</span>
              <span className="font-semibold text-slate-900 truncate block">
                {donor.locality || donor.area}
              </span>
              {(donor.district || donor.city || donor.state) && (
                <span className="text-[11px] text-slate-500 truncate block">
                  {[donor.district, donor.city, donor.state, donor.country].filter(Boolean).join(', ')}
                  {donor.pinCode ? ` · ${donor.pinCode}` : ''}
                </span>
              )}
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 block">Last Donation Date</span>
              <span className="font-mono text-slate-800">
                {donor.lastDonationDate ? formatDateIN(donor.lastDonationDate) : 'None on record'}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 block">Total Units</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">{donor.totalDonations} pints</span>
            </div>
          </div>

          {/* Impact Feedback Timeline */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <span className="font-bold text-slate-900 block text-xs">
              Patient Impact Feedback
            </span>
            {donor.impactLogs && donor.impactLogs.length > 0 ? (
              <div className="space-y-2">
                {donor.impactLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 bg-emerald-50/70 border border-emerald-200/80 rounded-lg text-[11px] text-emerald-950"
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-emerald-700 mb-0.5">
                      <span>{formatDateIN(log.date)}</span>
                      <span>{log.component}</span>
                    </div>
                    <p className="font-medium leading-snug">{log.message}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg">
                Impact confirmations appear here after each verified hospital donation.
              </p>
            )}
          </div>

          {/* Simulated QR Code */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="font-bold text-slate-900 block text-xs">Hospital Fast-Track QR</span>
              <span className="text-slate-500 text-[11px] block max-w-[200px]">
                Scan at hospital emergency desk for rapid donor check-in
              </span>
            </div>

            <div className="p-2 bg-slate-900 text-white rounded-lg shadow-sm">
              <QrCode className="w-10 h-10" />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled
              className="flex-1 py-2 px-3 bg-slate-100 text-slate-500 font-semibold rounded-lg text-center flex items-center justify-center gap-1.5 cursor-not-allowed"
              title="Use the Donor Registry Callback Relay to protect private donor contact numbers"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Callback Relay Only</span>
            </button>
            <button
              onClick={() => window.print()}
              className="py-2 px-3 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Pass</span>
            </button>
            <button
              onClick={onClose}
              className="py-2 px-4 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
