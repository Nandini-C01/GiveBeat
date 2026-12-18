import React from 'react';
import {
  CheckCircle2,
  Clock,
  FileWarning,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  Ban,
  CalendarClock,
  FileText,
} from 'lucide-react';
import { CampStatus, HospitalPartnershipRequest, OrganizationStatus } from '../../types/organization';
import { HospitalStatus } from '../../types/hospital';

export const OrgStatusBadge: React.FC<{
  status:
    | OrganizationStatus
    | CampStatus
    | HospitalStatus
    | HospitalPartnershipRequest['status']
    | string;
}> = ({ status }) => {
  switch (status) {
    case 'Approved':
    case 'Confirmed Partner':
    case 'Fulfilled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Submitted':
    case 'Under Review':
    case 'Awaiting Medical Partner':
    case 'Awaiting Authorization':
    case 'Pending Application':
    case 'Pending Hospital Confirmation':
    case 'Scheduled':
    case 'Ongoing':
    case 'Matching':
    case 'Coordination':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
          <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Additional Documents Required':
    case 'Needs Correction':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <FileWarning className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Rejected':
    case 'Declined':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Suspended':
    case 'Cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
          <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Expired':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <CalendarClock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Expired</span>
        </span>
      );
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
          <span>Completed</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>{status}</span>
        </span>
      );
  }
};

export const DemoVerifiedTag: React.FC<{ verified: boolean }> = ({ verified }) => {
  if (!verified) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
        <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span>Unverified / Pending</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
      <span>Verified</span>
    </span>
  );
};

export const ComplianceFrameworkPanel: React.FC = () => (
  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-bold text-slate-900">
        Regulatory & Safety Framework (Prototype Guidance)
      </h4>
      <span className="text-[11px] font-medium text-slate-500">
        Demo Verification Only · Not Government Certification
      </span>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
      <div className="bg-white border border-slate-200/80 rounded-lg p-2.5">
        <span className="font-bold text-slate-800 block">1. Legal Entity Registration</span>
        <span className="text-slate-500 mt-0.5 block">
          Trust, Society, Company, or Healthcare registration establishes legal existence only.
        </span>
      </div>
      <div className="bg-white border border-slate-200/80 rounded-lg p-2.5">
        <span className="font-bold text-slate-800 block">2. Camp Organizing Eligibility</span>
        <span className="text-slate-500 mt-0.5 block">
          NGOs & institutions may mobilize donors only after manual verification & MoU review.
        </span>
      </div>
      <div className="bg-white border border-slate-200/80 rounded-lg p-2.5">
        <span className="font-bold text-slate-800 block">3. Blood Collection License</span>
        <span className="text-slate-500 mt-0.5 block">
          Only CDSCO / State FDA licensed blood banks (Form 28-C/26-G) may draw & store blood.
        </span>
      </div>
      <div className="bg-white border border-slate-200/80 rounded-lg p-2.5">
        <span className="font-bold text-slate-800 block">4. Event-Specific Camp NOC</span>
        <span className="text-slate-500 mt-0.5 block">
          Each blood camp requires venue NOC, medical team plan & separate event approval.
        </span>
      </div>
    </div>
  </div>
);
