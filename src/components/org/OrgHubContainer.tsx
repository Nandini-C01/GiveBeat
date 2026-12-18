import React, { useEffect, useState } from 'react';
import { Building2, Globe, LayoutDashboard, ShieldCheck, Lock } from 'lucide-react';
import { AuthSession } from '../../services/orgApi';
import { PublicOrgDirectoryView } from './PublicOrgDirectoryView';
import { OrgRegistrationWizard } from './OrgRegistrationWizard';
import { OrganizationCommunityDashboardView } from './OrganizationCommunityDashboardView';
import { AdminVerificationDashboard } from './AdminVerificationDashboard';

export type OrgHubTab = 'directory' | 'register' | 'workspace' | 'admin';

interface OrgHubContainerProps {
  session: AuthSession;
  initialTab?: OrgHubTab;
  onAdminSessionActivated: (adminSession: AuthSession) => void;
  onLogout?: () => void;
  onNavigateOrgApply?: () => void;
}

export const OrgHubContainer: React.FC<OrgHubContainerProps> = ({
  session,
  initialTab = 'directory',
  onAdminSessionActivated,
  onLogout,
  onNavigateOrgApply,
}) => {
  const [activeTab, setActiveTab] = useState<OrgHubTab>(initialTab);

  const isDonor = session.role === 'DONOR';
  const isHospital = session.role === 'HOSPITAL';
  const isOrgRole = session.role === 'ORGANIZATION';
  const isTrustReviewer = session.role === 'TRUST_REVIEWER';
  const canManageCommunityOrg = isOrgRole;

  useEffect(() => {
    if (isDonor || isHospital) {
      setActiveTab('directory');
    } else if (initialTab === 'admin' && !isTrustReviewer) {
      setActiveTab(isOrgRole ? 'workspace' : 'directory');
    } else if ((initialTab === 'register' || initialTab === 'workspace') && !canManageCommunityOrg) {
      setActiveTab(isTrustReviewer ? 'admin' : 'directory');
    } else {
      setActiveTab(initialTab);
    }
  }, [initialTab, session.role, isDonor, isHospital, isOrgRole, isTrustReviewer, canManageCommunityOrg]);

  return (
    <div className="gb-workspace-hub space-y-6">
      {/* Sub-Hub Navigation */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'directory'
                ? 'bg-red-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Community Orgs &amp; Approved Camps</span>
          </button>

          {canManageCommunityOrg && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('workspace')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === 'workspace'
                    ? 'bg-red-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Community Workspace</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('register')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === 'register'
                    ? 'bg-red-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Register Community Organization</span>
              </button>
            </>
          )}
        </div>

        {/* Dedicated Trust Reviewer Console Switch (Visible ONLY to verified TRUST_REVIEWER) */}
        {isTrustReviewer && (
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'admin'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Trust Oversight Console</span>
          </button>
        )}
      </div>

      {/* Active Sub-View */}
      {activeTab === 'directory' && (
        <PublicOrgDirectoryView
          hideRegistrationCta={!canManageCommunityOrg}
          onStartOrgRegistration={() => {
            if (canManageCommunityOrg) {
              setActiveTab('register');
            } else if (onNavigateOrgApply) {
              onNavigateOrgApply();
            }
          }}
        />
      )}

      {activeTab === 'register' && canManageCommunityOrg && (
        <OrgRegistrationWizard
          token={session.token}
          initialEmail={session.identifier}
          initialName={session.displayName}
          onCompleted={async () => {
            setActiveTab('workspace');
          }}
          onCancel={() => setActiveTab('workspace')}
        />
      )}

      {activeTab === 'workspace' && canManageCommunityOrg && (
        <OrganizationCommunityDashboardView
          session={session}
          onLogout={onLogout || (() => undefined)}
          onNavigateApply={onNavigateOrgApply}
        />
      )}

      {activeTab === 'admin' && isTrustReviewer && (
        <AdminVerificationDashboard
          session={session}
          onAdminSessionActivated={(adminSession) => {
            onAdminSessionActivated(adminSession);
          }}
        />
      )}

      {activeTab === 'admin' && !isTrustReviewer && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Access Restricted</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            The Trust Engine &amp; Oversight Console is strictly restricted to verified Trust Reviewers. Your account role does not have oversight permissions.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Return to Public Directory
          </button>
        </div>
      )}
    </div>
  );
};

