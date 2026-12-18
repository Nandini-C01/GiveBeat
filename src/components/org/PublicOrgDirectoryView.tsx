import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Droplet,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { PublicCampSummary, PublicOrganizationProfile } from '../../types/organization';
import { fetchPublicCamps, fetchPublicOrganizations } from '../../services/orgApi';
import { ComplianceFrameworkPanel, DemoVerifiedTag, OrgStatusBadge } from './OrgStatusBadge';
import { formatDateIN } from '../../utils/indiaFormat';

interface PublicOrgDirectoryViewProps {
  onStartOrgRegistration: () => void;
  hideRegistrationCta?: boolean;
}

export const PublicOrgDirectoryView: React.FC<PublicOrgDirectoryViewProps> = ({
  onStartOrgRegistration,
  hideRegistrationCta = false,
}) => {
  const [orgs, setOrgs] = useState<PublicOrganizationProfile[]>([]);
  const [camps, setCamps] = useState<PublicCampSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterVerifiedOnly, setFilterVerifiedOnly] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<PublicOrganizationProfile | null>(null);

  const loadPublic = async () => {
    setLoading(true);
    setError(null);
    try {
      const [orgList, campList] = await Promise.all([
        fetchPublicOrganizations(),
        fetchPublicCamps(),
      ]);
      setOrgs(orgList);
      setCamps(campList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load public directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPublic();
  }, []);

  const filteredOrgs = orgs.filter((o) => {
    if (filterVerifiedOnly && !o.isDemoVerified) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      o.officialName.toLowerCase().includes(q) ||
      o.organizationType.toLowerCase().includes(q) ||
      (o.district || '').toLowerCase().includes(q) ||
      (o.area || '').toLowerCase().includes(q) ||
      o.city.toLowerCase().includes(q) ||
      o.state.toLowerCase().includes(q)
    );
  });

  const filteredCamps = camps.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.campName.toLowerCase().includes(q) ||
      c.orgName.toLowerCase().includes(q) ||
      (c.district || '').toLowerCase().includes(q) ||
      (c.area || '').toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      c.venueName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-slate-900">
            Verified Organizations & Approved Blood Camps
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl">
            Public profiles display verified organization eligibility, participating licensed blood banks, and approved blood camps. Representative personal details and registration scans are never exposed publicly.
          </p>
        </div>

        {!hideRegistrationCta && (
          <button
            type="button"
            onClick={onStartOrgRegistration}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Building2 className="w-4 h-4" />
            <span>Register as an Organization</span>
          </button>
        )}
      </div>

      <ComplianceFrameworkPanel />

      {/* Search & Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search verified organizations, cities, or camp venues..."
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filterVerifiedOnly}
            onChange={(e) => setFilterVerifiedOnly(e.target.checked)}
            className="rounded border-slate-300 text-red-600 focus:ring-red-500"
          />
          <span>Show Verified organizations only</span>
        </label>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg text-xs">
          {error}
        </div>
      )}

      {/* Public Approved Camps Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Approved Upcoming Blood Donation Camps ({filteredCamps.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Only camps approved by platform administrators appear publicly
          </span>
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            Loading approved camps...
          </div>
        ) : filteredCamps.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            No approved public blood camps match your search.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCamps.map((camp) => (
              <div
                key={camp.id}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{camp.campName}</h4>
                      <p className="text-xs text-slate-600 font-medium mt-0.5">
                        Organized by {camp.orgName}
                      </p>
                    </div>
                    <DemoVerifiedTag verified={camp.isDemoVerified} />
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{camp.description}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span className="font-mono tabular-nums">{formatDateIN(camp.proposedDate)}</span>
                      <span className="text-slate-300">·</span>
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono tabular-nums">
                        {camp.startTime}–{camp.endTime} IST
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span className="tabular-nums">Capacity: {camp.expectedCapacity} donors</span>
                    </div>
                    <div className="flex items-start gap-1.5 sm:col-span-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        {[camp.venueName, camp.venueAddress, camp.area, camp.district, camp.city].filter(Boolean).join(', ')} — {camp.pinCode}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Droplet className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>
                      Blood Bank: <strong className="text-slate-800">{camp.participatingBloodBank}</strong>
                    </span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Public Organizations Directory */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Organization Registry Directory ({filteredOrgs.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Click any organization to inspect its Public Organization Profile
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOrgs.map((org) => (
            <button
              key={org.id}
              type="button"
              onClick={() => setSelectedProfile(org)}
              className="text-left bg-white rounded-xl border border-slate-200 hover:border-red-300 p-4 shadow-xs transition-all space-y-3 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  {org.organizationType}
                </span>
                <OrgStatusBadge status={org.status} />
              </div>

              <div>
                <h4 className="text-sm font-bold text-slate-900">{org.officialName}</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {[org.area, org.district, org.city, org.state].filter(Boolean).join(', ')}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <DemoVerifiedTag verified={org.isDemoVerified} />
                <span className="text-slate-500 tabular-nums">
                  {org.approvedCamps.length} Approved {org.approvedCamps.length === 1 ? 'Camp' : 'Camps'}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Public Organization Profile Detail Modal (View 8) */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-org-profile-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">
                    {selectedProfile.organizationType}
                  </span>
                  <span>·</span>
                  <span>
                    {[selectedProfile.area, selectedProfile.district, selectedProfile.city, selectedProfile.state].filter(Boolean).join(', ')}
                  </span>
                </div>
                <h3 id="public-org-profile-title" className="text-xl font-extrabold text-slate-900">
                  {selectedProfile.officialName}
                </h3>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <DemoVerifiedTag verified={selectedProfile.isDemoVerified} />
                  <span className="text-slate-300">·</span>
                  <OrgStatusBadge status={selectedProfile.status} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                aria-label="Close public profile"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Public Compliance Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Legal Entity Docs</span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {selectedProfile.complianceSummary.legallyRegistered ? 'Submitted (Private)' : 'Pending'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Camp Organizing Status</span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {selectedProfile.complianceSummary.eligibleCampOrganizer
                    ? 'Verified Camp Organizer'
                    : 'Not Approved'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Direct Blood Collection</span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {selectedProfile.complianceSummary.directBloodCollectionLicensed
                    ? 'Licensed Blood Bank'
                    : 'Via Partner Blood Bank Only'}
                </span>
              </div>
            </div>

            {selectedProfile.participatingLicensedBloodBank && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs flex items-center gap-2.5 text-emerald-900">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-semibold">Participating Licensed Blood Bank: </span>
                  <span className="font-bold">{selectedProfile.participatingLicensedBloodBank}</span>
                </div>
              </div>
            )}

            {/* Approved Camps on Public Profile */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Approved Blood Camps ({selectedProfile.approvedCamps.length})
              </h4>
              {selectedProfile.approvedCamps.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  No currently approved upcoming blood camps listed for this organization.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedProfile.approvedCamps.map((c) => (
                    <div key={c.id} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{c.campName}</span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                        </span>
                      </div>
                      <div className="text-slate-600">
                        {formatDateIN(c.proposedDate)} · {c.startTime}–{c.endTime} IST · {[c.venueName, c.area, c.city].filter(Boolean).join(', ')}
                      </div>
                      <div className="text-slate-500">
                        Blood Bank: {c.participatingBloodBank}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Privacy Protection Notice */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500 leading-relaxed">
              Privacy & Security Notice: Registration certificates, blood bank license scans, authorized representative contact numbers, and internal review notes are stored privately and redacted from public profiles. Verification badges indicate "Demo Verified" prototype review and do not represent government certification.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
