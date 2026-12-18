import React from 'react';
import { AlertTriangle, ArrowRight, Radio } from 'lucide-react';
import { useBlood } from '../context/BloodContext';
import { COMPATIBLE_DONORS_FOR_RECIPIENT } from '../types/blood';
import { TRANSLATIONS } from '../utils/i18n';

interface EmergencyBannerProps {
  onOpenDispatcher: (requestId: string) => void;
}

export const EmergencyBanner: React.FC<EmergencyBannerProps> = ({ onOpenDispatcher }) => {
  const { requests, donors, language, lowBandwidth, dataMode } = useBlood();
  const t = TRANSLATIONS[language];

  // Find the highest priority active verified emergency request within active dataMode
  const criticalRequest = requests.find(
    (r) =>
      (dataMode === 'live' ? r.dataSource === 'live' : r.dataSource !== 'live') &&
      r.status === 'active' &&
      r.urgency === 'Critical' &&
      r.verificationStatus === 'verified'
  );

  if (!criticalRequest) return null;

  const compatible = COMPATIBLE_DONORS_FOR_RECIPIENT[criticalRequest.bloodTypeNeeded] || [];
  const matchedDonors = donors.filter(
    (d) =>
      (dataMode === 'live' ? d.dataSource === 'live' : d.dataSource !== 'live') &&
      compatible.includes(d.bloodType) &&
      d.isAvailable
  );

  return (
    <div className="bg-red-600 text-white border-b border-red-700 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2.5">
            <span className="p-1 bg-red-700 rounded-md shrink-0">
              <AlertTriangle className="w-4 h-4 text-white" />
            </span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-bold tracking-wide uppercase text-red-100 text-[11px]">
                {t.bannerCritical}
              </span>
              <span className="text-red-200" aria-hidden="true">·</span>
              <span className="font-semibold">{criticalRequest.patientName}</span>
              <span className="text-red-200" aria-hidden="true">·</span>
              <span className="bg-red-700/80 px-1.5 py-0.5 rounded font-mono font-bold text-white text-xs">
                {criticalRequest.bloodTypeNeeded} · {criticalRequest.componentNeeded}
              </span>
              <span className="text-red-100">
                ({criticalRequest.unitsNeeded - criticalRequest.unitsFulfilled} units needed at {criticalRequest.hospitalName})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <div className="flex items-center gap-1.5 text-xs text-red-100 font-medium">
              <Radio className={`w-3.5 h-3.5 text-white ${lowBandwidth ? '' : 'animate-pulse'}`} />
              <span>{matchedDonors.length} compatible donors nearby</span>
            </div>
            <button
              onClick={() => onOpenDispatcher(criticalRequest.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-white text-red-700 hover:bg-red-50 active:bg-red-100 font-semibold text-xs rounded-md shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <span>{t.bannerMatchCta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
