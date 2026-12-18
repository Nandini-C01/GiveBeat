import React from 'react';
import {
  HeartPulse,
  PlusCircle,
  Bell,
  Smartphone,
  Monitor,
  LogOut,
} from 'lucide-react';
import { useBlood } from '../context/BloodContext';
import { TRANSLATIONS } from '../utils/i18n';
import { AppRole } from '../services/orgApi';

export type MainViewMode =
  | 'donor_dashboard'
  | 'donor_notifications'
  | 'donor_donations'
  | 'donor_orgs'
  | 'donor_camps'
  | 'donor_discover_orgs'
  | 'donor_blood_banks'
  | 'donor_compatibility'
  | 'donor_radar'
  | 'donor_emergency'
  | 'donor_settings'
  | 'donor_profile'
  | 'blood_bank_dashboard'
  | 'blood_bank_register'
  | 'hospital_dashboard'
  | 'hospital_register'
  | 'hospital_activate'
  | 'org_community_dashboard'
  | 'org_apply'
  | 'feed'
  | 'registry'
  | 'dispatcher'
  | 'radar'
  | 'compatibility'
  | 'orgs';

interface NavbarProps {
  currentView: MainViewMode;
  setCurrentView: (view: MainViewMode) => void;
  userRole?: AppRole;
  donorUnreadCount?: number;
  onOpenNewRequest: () => void;
  onOpenRegisterDonor: () => void;
  onOpenNotifications: () => void;
  onOpenDonorPass?: () => void;
  isMobileFrame: boolean;
  setIsMobileFrame: (val: boolean) => void;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  setCurrentView,
  userRole = 'DONOR',
  donorUnreadCount,
  onOpenNewRequest,
  onOpenRegisterDonor,
  onOpenNotifications,
  onOpenDonorPass,
  isMobileFrame,
  setIsMobileFrame,
  onLogout,
}) => {
  const { notifications, activeRequestCount, language, dataMode } = useBlood();
  const isDonor = userRole === 'DONOR';
  const isHospital = userRole === 'HOSPITAL';
  const isOrganization = userRole === 'ORGANIZATION';
  const isTrustReviewer = userRole === 'TRUST_REVIEWER';

  const contextUnreadCount = notifications.filter(
    (n) => !n.read && (dataMode === 'live' ? n.dataSource === 'live' : n.dataSource !== 'live')
  ).length;
  const unreadCount = isDonor ? (donorUnreadCount ?? 0) : contextUnreadCount;
  const t = TRANSLATIONS[language];

  const homeView: MainViewMode = isDonor
    ? 'donor_dashboard'
    : isHospital
    ? 'hospital_dashboard'
    : isOrganization
    ? 'org_community_dashboard'
    : 'orgs';

  const roleBadgeLabel = isDonor
    ? 'Donor Portal'
    : isHospital
    ? 'Hospital / Blood Bank'
    : isOrganization
    ? 'Organization / Community'
    : 'Trust Oversight';

  return (
    <header className="gb-topbar sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="gb-topbar-inner flex items-center justify-between gap-4 sm:gap-8 h-16">
          {/* Zone 1: Wordmark */}
          <button
            onClick={() => setCurrentView(homeView)}
            className="flex items-center gap-2.5 text-left group focus:outline-none shrink-0 cursor-pointer"
          >
            <div className="gb-brand-mark w-9 h-9 rounded-lg bg-red-600 flex items-center justify-center text-white shadow-xs transition-transform group-hover:scale-105">
              <HeartPulse className="w-5 h-5 text-white" />
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-black tracking-tight text-slate-900 whitespace-nowrap leading-tight">
                Give<span className="text-red-600">Beat</span>
              </span>
              <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase leading-none">
                {roleBadgeLabel}
              </span>
            </div>
          </button>

          {/* Zone 2: Strictly Role-Separated Desktop Navigation */}
          <nav className="gb-primary-nav hidden md:flex items-center gap-2 lg:gap-3 text-xs font-semibold text-slate-600">
            {isDonor && (
              <>
                <button
                  onClick={() => setCurrentView('donor_dashboard')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'donor_dashboard' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  My Dashboard
                </button>
                <button
                  onClick={() => setCurrentView('donor_notifications')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer flex items-center gap-1.5 ${
                    currentView === 'donor_notifications' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  <span>My Notifications</span>
                  {unreadCount > 0 && (
                    <span className="inline-flex items-center justify-center px-1.5 py-0.2 text-[10px] font-bold text-white bg-red-600 rounded-full font-mono">
                      {unreadCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setCurrentView('donor_donations')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'donor_donations' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  My Donations
                </button>
                <button
                  onClick={() => setCurrentView('donor_orgs')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'donor_orgs' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  My Organizations
                </button>
                <button
                  onClick={() => setCurrentView('donor_camps')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'donor_camps' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  Nearby Camps
                </button>
                <button
                  onClick={() => setCurrentView('donor_discover_orgs')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'donor_discover_orgs' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  Discover Orgs
                </button>
                <button
                  onClick={() => setCurrentView('donor_profile')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'donor_profile' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  My Profile
                </button>
              </>
            )}

            {isHospital && (
              <>
                <button
                  onClick={() => setCurrentView('hospital_dashboard')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'hospital_dashboard' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  Hospital Portal
                </button>
                <button
                  onClick={() => setCurrentView('feed')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'feed' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  {t.navFeed}
                  {activeRequestCount > 0 && (
                    <span className="ml-1.5 inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] font-bold text-white bg-red-600 rounded-full font-mono tabular-nums">
                      {activeRequestCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setCurrentView('dispatcher')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'dispatcher' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  {t.navDispatcher}
                </button>
                <button
                  onClick={() => setCurrentView('radar')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'radar' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  {t.navRadar}
                </button>
                <button
                  onClick={() => setCurrentView('compatibility')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'compatibility' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  {t.navMatrix}
                </button>
              </>
            )}

            {isOrganization && (
              <>
                <button
                  onClick={() => setCurrentView('org_community_dashboard')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'org_community_dashboard' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  Community Portal
                </button>
                <button
                  onClick={() => setCurrentView('orgs')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'orgs' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  Public Directory
                </button>
                <button
                  onClick={() => setCurrentView('radar')}
                  className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                    currentView === 'radar' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                  }`}
                >
                  {t.navRadar}
                </button>
              </>
            )}

            {isTrustReviewer && (
              <button
                onClick={() => setCurrentView('orgs')}
                className={`hover:text-red-600 transition-colors whitespace-nowrap py-1 cursor-pointer ${
                  currentView === 'orgs' ? 'text-red-600 font-bold border-b-2 border-red-600' : ''
                }`}
              >
                Trust Oversight
              </button>
            )}
          </nav>

          {/* Zone 3: Utility Triggers */}
          <div className="gb-topbar-actions flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsMobileFrame(!isMobileFrame)}
              title={isMobileFrame ? 'Switch to Full Desktop View' : 'Preview Mobile Frame View'}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors hidden sm:flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isMobileFrame ? (
                <>
                  <Monitor className="w-4 h-4 text-slate-700" />
                  <span className="hidden lg:inline">Desktop</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-4 h-4 text-slate-700" />
                  <span className="hidden lg:inline">Mobile</span>
                </>
              )}
            </button>

            <button
              onClick={onOpenNotifications}
              className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
              title="Notifications"
              aria-label="View notifications"
            >
              <Bell className="w-4.5 h-4.5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-600 rounded-full ring-2 ring-white" />
              )}
            </button>

            {isDonor && onOpenDonorPass && (
              <button
                onClick={onOpenDonorPass}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer border border-red-200"
              >
                <span>My Donor Pass</span>
              </button>
            )}

            {isHospital && (
              <button
                onClick={onOpenNewRequest}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>New Blood Request</span>
              </button>
            )}

            {onLogout && (
              <button
                onClick={onLogout}
                title="Sign out"
                aria-label="Sign out"
                className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Sub-Navigation Bar */}
      <div className="gb-mobile-nav flex md:hidden border-t border-slate-200 overflow-x-auto px-4 py-2 gap-2 bg-slate-50/90 text-xs">
        {isDonor && (
          <>
            {[
              { view: 'donor_dashboard' as MainViewMode, label: 'Dashboard' },
              { view: 'donor_notifications' as MainViewMode, label: `Notifications ${unreadCount > 0 ? `(${unreadCount})` : ''}` },
              { view: 'donor_donations' as MainViewMode, label: 'Donations' },
              { view: 'donor_orgs' as MainViewMode, label: 'Organizations' },
              { view: 'donor_camps' as MainViewMode, label: 'Camps' },
              { view: 'donor_discover_orgs' as MainViewMode, label: 'Discover' },
              { view: 'donor_profile' as MainViewMode, label: 'Profile' },
            ].map((item) => (
              <button
                key={item.view}
                onClick={() => setCurrentView(item.view)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 font-bold transition-colors cursor-pointer ${
                  currentView === item.view ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </>
        )}

        {isHospital && (
          <>
            {[
              { view: 'hospital_dashboard' as MainViewMode, label: 'Hospital Portal' },
              { view: 'feed' as MainViewMode, label: t.navFeed },
              { view: 'dispatcher' as MainViewMode, label: t.navDispatcher },
              { view: 'radar' as MainViewMode, label: t.navRadar },
              { view: 'compatibility' as MainViewMode, label: t.navMatrix },
            ].map((item) => (
              <button
                key={item.view}
                onClick={() => setCurrentView(item.view)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 font-bold transition-colors cursor-pointer ${
                  currentView === item.view ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </>
        )}

        {isOrganization && (
          <>
            {[
              { view: 'org_community_dashboard' as MainViewMode, label: 'Community Portal' },
              { view: 'orgs' as MainViewMode, label: 'Directory' },
              { view: 'radar' as MainViewMode, label: t.navRadar },
            ].map((item) => (
              <button
                key={item.view}
                onClick={() => setCurrentView(item.view)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 font-bold transition-colors cursor-pointer ${
                  currentView === item.view ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </>
        )}

        {isTrustReviewer && (
          <>
            {[
              { view: 'orgs' as MainViewMode, label: 'Trust Oversight' },
              { view: 'feed' as MainViewMode, label: t.navFeed },
              { view: 'registry' as MainViewMode, label: t.navRegistry },
              { view: 'dispatcher' as MainViewMode, label: t.navDispatcher },
              { view: 'radar' as MainViewMode, label: t.navRadar },
              { view: 'compatibility' as MainViewMode, label: t.navMatrix },
            ].map((item) => (
              <button
                key={item.view}
                onClick={() => setCurrentView(item.view)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 font-bold transition-colors cursor-pointer ${
                  currentView === item.view ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </>
        )}
      </div>
    </header>
  );
};

