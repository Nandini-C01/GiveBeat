import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BloodProvider, useBlood } from './context/BloodContext';
import { MainViewMode, Navbar } from './components/Navbar';
import { EmergencyBanner } from './components/EmergencyBanner';
import { EmergencyFeedView } from './components/EmergencyFeedView';
import { DonorRegistryView } from './components/DonorRegistryView';
import { MatchingDispatcherModal } from './components/MatchingDispatcherModal';
import { RadarMapView } from './components/RadarMapView';
import { CompatibilityMatrixView } from './components/CompatibilityMatrixView';
import { RegisterDonorModal } from './components/RegisterDonorModal';
import { CreateRequestModal } from './components/CreateRequestModal';
import { DonorCardModal } from './components/DonorCardModal';
import { NotificationsModal } from './components/NotificationsModal';
import { LoginPage } from './components/LoginPage';
import { Donor } from './types/blood';
import { OrgHubContainer, OrgHubTab } from './components/org/OrgHubContainer';
import { DonorDashboardTab, DonorDashboardView } from './components/dashboards/DonorDashboardView';
import { BloodBankDashboardView } from './components/bloodbank/BloodBankDashboardView';
import { BloodBankRegistrationView } from './components/bloodbank/BloodBankRegistrationView';
import { HospitalDashboardView } from './components/hospital/HospitalDashboardView';
import { HospitalRegistrationView } from './components/hospital/HospitalRegistrationView';
import { OrganizationCommunityDashboardView } from './components/org/OrganizationCommunityDashboardView';
import { OrgApplicationView } from './components/org/OrgApplicationView';
import { AuthSession, logoutApi } from './services/orgApi';
import { Smartphone, LogOut, Lock, HeartPulse } from 'lucide-react';

const DONOR_VIEW_TO_TAB: Record<string, DonorDashboardTab> = {
  donor_dashboard: 'dashboard',
  donor_notifications: 'notifications',
  donor_donations: 'donations',
  donor_orgs: 'organizations',
  donor_camps: 'camps',
  donor_discover_orgs: 'discover',
  donor_blood_banks: 'blood_banks',
  donor_compatibility: 'compatibility',
  donor_radar: 'radar',
  donor_emergency: 'emergency',
  donor_settings: 'settings',
  donor_profile: 'profile',
};

const TAB_TO_DONOR_VIEW: Record<DonorDashboardTab, MainViewMode> = {
  dashboard: 'donor_dashboard',
  notifications: 'donor_notifications',
  donations: 'donor_donations',
  organizations: 'donor_orgs',
  camps: 'donor_camps',
  discover: 'donor_discover_orgs',
  blood_banks: 'donor_blood_banks',
  compatibility: 'donor_compatibility',
  radar: 'donor_radar',
  emergency: 'donor_emergency',
  settings: 'donor_settings',
  profile: 'donor_profile',
};

function getInitialViewFromPath(): MainViewMode {
  if (typeof window === 'undefined') return 'feed';
  const p = window.location.pathname;
  if (p === '/organizations/apply') return 'org_apply';
  if (p === '/hospital/register') return 'hospital_register';
  if (p === '/hospital/activate') return 'hospital_activate';
  return 'feed';
}

function getDefaultViewForRole(role: AuthSession['role']): MainViewMode {
  if (role === 'DONOR') return 'donor_dashboard';
  if (role === 'BLOOD_BANK') return 'blood_bank_dashboard';
  if (role === 'HOSPITAL') return 'hospital_dashboard';
  if (role === 'ORGANIZATION') return 'org_community_dashboard';
  return 'orgs';
}

function MainApp() {
  const { syncAuthSession } = useBlood();
  // Security: Keep server-verified Bearer token strictly in React memory (never persisted in Web Storage)
  const [session, setSession] = useState<AuthSession | null>(null);
  const [currentView, setCurrentView] = useState<MainViewMode>(() => getInitialViewFromPath());
  const [orgHubInitialTab, setOrgHubInitialTab] = useState<OrgHubTab>('directory');
  const [dispatcherRequestId, setDispatcherRequestId] = useState<string | null>(null);
  const [donorUnreadCount, setDonorUnreadCount] = useState<number>(0);
  const [openDonorPassTick, setOpenDonorPassTick] = useState<number>(0);
  const [hospitalRefreshTick, setHospitalRefreshTick] = useState<number>(0);

  // Modals state
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [isNewRequestOpen, setIsNewRequestOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [activeDonorForCard, setActiveDonorForCard] = useState<Donor | null>(null);

  // Mobile Frame preview toggle
  const [isMobileFrame, setIsMobileFrame] = useState(false);

  useEffect(() => {
    syncAuthSession(session?.token || null, session?.role || null);
  }, [session?.token, session?.role, syncAuthSession]);

  useEffect(() => {
    const handlePopState = () => {
      const p = window.location.pathname;
      if (p === '/organizations/apply') {
        setCurrentView('org_apply');
      } else if (p === '/hospital/register') {
        setCurrentView('hospital_register');
      } else if (p === '/hospital/activate') {
        setCurrentView('hospital_activate');
      } else if (p === '/hospital/dashboard' || p === '/hospital/requests') {
        setCurrentView('hospital_dashboard');
      } else if (p === '/organization/dashboard') {
        setCurrentView('org_community_dashboard');
      } else if (p === '/trust-oversight') {
        setOrgHubInitialTab('admin');
        setCurrentView('orgs');
      } else if (p === '/donor/dashboard') {
        setCurrentView('donor_dashboard');
      } else if (session) {
        setCurrentView(getDefaultViewForRole(session.role));
      } else {
        setCurrentView('feed');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [session]);

  const navigatePublicRoute = (route: 'login' | 'org_apply' | 'hospital_register' | 'hospital_activate' | 'blood_bank_register') => {
    if (route === 'org_apply') {
      if (window.location.pathname !== '/organizations/apply') {
        window.history.pushState({}, '', '/organizations/apply');
      }
      setCurrentView('org_apply');
    } else if (route === 'hospital_register') {
      if (window.location.pathname !== '/hospital/register') {
        window.history.pushState({}, '', '/hospital/register');
      }
      setCurrentView('hospital_register');
    } else if (route === 'hospital_activate') {
      if (window.location.pathname !== '/hospital/activate') {
        window.history.pushState({}, '', '/hospital/activate');
      }
      setCurrentView('hospital_activate');
    } else {
      if (window.location.pathname !== '/') {
        window.history.pushState({}, '', '/');
      }
      if (session) {
        setCurrentView(getDefaultViewForRole(session.role));
      } else {
        setCurrentView('feed');
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginSuccess = (newSession: AuthSession, targetOrgTab?: OrgHubTab) => {
    setSession(newSession);
    if (newSession.role === 'DONOR') {
      window.history.replaceState({}, '', '/donor/dashboard');
      setCurrentView('donor_dashboard');
    } else if (newSession.role === 'HOSPITAL') {
      window.history.replaceState({}, '', '/hospital/dashboard');
      setCurrentView('hospital_dashboard');
    } else if (newSession.role === 'ORGANIZATION') {
      window.history.replaceState({}, '', '/organization/dashboard');
      if (targetOrgTab === 'register' || targetOrgTab === 'directory') {
        setOrgHubInitialTab(targetOrgTab);
        setCurrentView('orgs');
      } else {
        setCurrentView('org_community_dashboard');
      }
    } else if (newSession.role === 'TRUST_REVIEWER') {
      window.history.replaceState({}, '', '/trust-oversight');
      setOrgHubInitialTab(targetOrgTab || 'admin');
      setCurrentView('orgs');
    } else {
      window.history.replaceState({}, '', '/');
      setCurrentView('feed');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    if (session?.token) {
      logoutApi(session.token);
    }
    setIsMobileFrame(false);
    setDonorUnreadCount(0);
    setActiveDonorForCard(null);
    setSession(null);
    if (window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
    setCurrentView('feed');
  };

  const handleOpenDispatcher = (requestId: string) => {
    if (!session || session.role === 'DONOR' || session.role === 'ORGANIZATION') return;
    setDispatcherRequestId(requestId);
    setCurrentView('dispatcher');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOrgsView = (tab: OrgHubTab) => {
    if (session?.role === 'DONOR') {
      setCurrentView('donor_discover_orgs');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab === 'admin' && session?.role !== 'TRUST_REVIEWER') {
      setOrgHubInitialTab('directory');
    } else if ((tab === 'register' || tab === 'workspace') && session?.role !== 'ORGANIZATION') {
      setOrgHubInitialTab('directory');
    } else {
      setOrgHubInitialTab(tab);
    }
    setCurrentView('orgs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Public standalone routes accessible before sign-in (/organizations/apply, /hospital/register, /hospital/activate)
  if (
    !session &&
    (currentView === 'org_apply' || currentView === 'hospital_register' || currentView === 'hospital_activate')
  ) {
    return (
      <div className="gb-app-shell min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <header className="gb-topbar sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="gb-brand-mark w-9 h-9 rounded-lg bg-red-600 flex items-center justify-center text-white shadow-xs">
                <HeartPulse className="w-5 h-5 text-white" />
              </div>
              <span className="text-lg font-black tracking-tight text-slate-900">
                Give<span className="text-red-600">Beat</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigatePublicRoute('login')}
              className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Sign In to Portal
            </button>
          </div>
        </header>
        <main className="gb-main-content flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {currentView === 'org_apply' ? (
            <OrgApplicationView
              onBackToDiscovery={() => navigatePublicRoute('login')}
              onOpenHospitalRegister={() => navigatePublicRoute('hospital_register')}
          onOpenBloodBankRegister={() => navigatePublicRoute('blood_bank_register')}
            />
          ) : (currentView as string) === 'blood_bank_register' ? (
            <BloodBankRegistrationView onBack={() => navigatePublicRoute('login')} />
          ) : (
            <HospitalRegistrationView
              initialTab={currentView === 'hospital_activate' ? 'activate' : 'register'}
              onActivated={(activatedSession) => handleLoginSuccess(activatedSession)}
              onNavigateLogin={() => navigatePublicRoute('login')}
              onNavigateOrgApply={() => navigatePublicRoute('org_apply')}
            />
          )}
        </main>
      </div>
    );
  }

  if (!session) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key="login-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
        >
          <LoginPage
            initialMode={typeof window !== 'undefined' && window.location.pathname === '/admin' ? 'admin' : 'login'}
            onLoginSuccess={handleLoginSuccess}
            onOpenOrgApplication={() => navigatePublicRoute('org_apply')}
            onOpenHospitalRegister={() => navigatePublicRoute('hospital_register')}
          onOpenBloodBankRegister={() => navigatePublicRoute('blood_bank_register')}
            onOpenHospitalActivate={() => navigatePublicRoute('hospital_activate')}
          />
        </motion.div>
      </AnimatePresence>
    );
  }

  const isDonor = session.role === 'DONOR';
  const isHospital = session.role === 'HOSPITAL';
  const isOrganization = session.role === 'ORGANIZATION';
  const isTrustReviewer = session.role === 'TRUST_REVIEWER';

  const effectiveView: MainViewMode =
    currentView === 'org_apply' || currentView === 'hospital_register' || currentView === 'hospital_activate'
      ? currentView
      : isDonor
      ? DONOR_VIEW_TO_TAB[currentView]
        ? currentView
        : 'donor_dashboard'
      : currentView;

  const renderAccessRestricted = (message: string) => (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 max-w-lg mx-auto">
      <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
        <Lock className="w-6 h-6" />
      </div>
      <h3 className="text-base font-bold text-slate-900">Access Restricted</h3>
      <p className="text-xs text-slate-500">{message}</p>
      <button
        type="button"
        onClick={() => setCurrentView(getDefaultViewForRole(session.role))}
        className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
      >
        Return to My Portal
      </button>
    </div>
  );

  const renderActiveView = () => {
    if (effectiveView === 'org_apply') {
      return (
        <OrgApplicationView
          defaultEmail={session.identifier}
          onBackToDiscovery={() => navigatePublicRoute('login')}
          onOpenHospitalRegister={() => navigatePublicRoute('hospital_register')}
          onOpenBloodBankRegister={() => navigatePublicRoute('blood_bank_register')}
        />
      );
    }

    if (effectiveView === 'hospital_register' || effectiveView === 'hospital_activate') {
      return (
        <HospitalRegistrationView
          initialTab={effectiveView === 'hospital_activate' ? 'activate' : 'register'}
          onActivated={(activatedSession) => handleLoginSuccess(activatedSession)}
          onNavigateLogin={() => navigatePublicRoute('login')}
          onNavigateOrgApply={() => navigatePublicRoute('org_apply')}
        />
      );
    }

    if (session.role === 'BLOOD_BANK') {
      return <BloodBankDashboardView session={session} onLogout={handleLogout} />;
    }
    if (isDonor) {
      const activeDonorTab = DONOR_VIEW_TO_TAB[effectiveView] || 'dashboard';
      return (
        <DonorDashboardView
          token={session.token}
          initialTab={activeDonorTab}
          openPassTick={openDonorPassTick}
          onActiveTabChange={(tab) => setCurrentView(TAB_TO_DONOR_VIEW[tab])}
          onUnreadCountChange={setDonorUnreadCount}
          onSelectDonorForCard={(donor) => setActiveDonorForCard(donor)}
        />
      );
    }

    if (effectiveView.startsWith('donor_')) {
      return renderAccessRestricted('Personal donor dashboard controls are exclusively for Donor accounts.');
    }

    switch (effectiveView) {
      case 'hospital_dashboard':
        if (!isHospital && !isTrustReviewer) {
          return renderAccessRestricted(
            'The Hospital / Blood Bank Portal is restricted to verified Hospitals and Licensed Blood Banks.'
          );
        }
        return (
          <HospitalDashboardView
            key={`${session.hospitalId || session.identifier}:${hospitalRefreshTick}`}
            session={session}
            onLogout={handleLogout}
            onRequestsChanged={() => setHospitalRefreshTick((n) => n + 1)}
          />
        );
      case 'org_community_dashboard':
        if (!isOrganization && !isTrustReviewer) {
          return renderAccessRestricted(
            'The Community Organization Portal is restricted to NGOs, Student Clubs, College Societies, and Awareness Groups.'
          );
        }
        return (
          <OrganizationCommunityDashboardView
            session={session}
            onLogout={handleLogout}
            onNavigateApply={() => navigatePublicRoute('org_apply')}
          />
        );
      case 'feed':
        if (isOrganization) {
          return renderAccessRestricted(
            'Patient emergency blood requests are handled exclusively by Hospitals / Blood Banks and verified Donors.'
          );
        }
        return (
          <EmergencyFeedView
            onOpenDispatcher={handleOpenDispatcher}
            onOpenNewRequest={() => {
              if (isHospital || isTrustReviewer) setIsNewRequestOpen(true);
            }}
            onSelectDonor={() => {
              // privacy-protected
            }}
            onOpenOrgRegistration={() => navigatePublicRoute('org_apply')}
            onOpenOrgDirectory={() => handleOpenOrgsView('directory')}
          />
        );
      case 'registry':
        if (!isTrustReviewer) {
          return renderAccessRestricted(
            'The full Donor Registry is strictly restricted to verified Trust Reviewers.'
          );
        }
        return (
          <DonorRegistryView
            onOpenRegisterModal={() => setIsRegisterOpen(true)}
            onSelectDonorForCard={(donor) => setActiveDonorForCard(donor)}
          />
        );
      case 'dispatcher':
        if (isOrganization) {
          return renderAccessRestricted(
            'Blood request matching and dispatch tools are restricted to Hospitals / Blood Banks and Trust Reviewers.'
          );
        }
        return (
          <MatchingDispatcherModal
            initialRequestId={dispatcherRequestId}
            onSelectDonorForCard={(donor) => setActiveDonorForCard(donor)}
          />
        );
      case 'radar':
        return (
          <RadarMapView
            onOpenDispatcher={handleOpenDispatcher}
            onSelectDonorForCard={(donor) => setActiveDonorForCard(donor)}
          />
        );
      case 'compatibility':
        return (
          <CompatibilityMatrixView
            onOpenRegister={() => setIsRegisterOpen(true)}
          />
        );
      case 'orgs':
        return (
          <OrgHubContainer
            session={session}
            initialTab={orgHubInitialTab}
            onAdminSessionActivated={(adminSession) => {
              setSession(adminSession);
            }}
            onLogout={handleLogout}
            onNavigateOrgApply={() => navigatePublicRoute('org_apply')}
          />
        );
      default:
        return null;
    }
  };

  const roleLabel =
    session.role === 'TRUST_REVIEWER'
      ? 'Trust Oversight'
      : session.role === 'DONOR'
      ? 'Donor'
      : session.role === 'HOSPITAL'
      ? 'Hospital / Blood Bank'
      : 'Organization / Community';

  const appContent = (
    <motion.div
      key="dashboard-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="gb-app-shell min-h-screen flex flex-col bg-slate-50 text-slate-900"
    >
      {/* Top Emergency Ticker Banner (Hospital only) */}
      {isHospital && <EmergencyBanner onOpenDispatcher={handleOpenDispatcher} />}

      {/* 3-Zone Strictly Role-Separated Top Navigation Bar */}
      <Navbar
        currentView={effectiveView}
        userRole={session.role}
        donorUnreadCount={donorUnreadCount}
        setCurrentView={(view) => {
          if (view === 'orgs') {
            setOrgHubInitialTab(isTrustReviewer ? 'admin' : 'directory');
          }
          if (
            (window.location.pathname === '/organizations/apply' ||
              window.location.pathname === '/hospital/register' ||
              window.location.pathname === '/hospital/activate') &&
            view !== 'org_apply' &&
            view !== 'hospital_register' &&
            view !== 'hospital_activate'
          ) {
            window.history.pushState({}, '', '/');
          }
          setCurrentView(view);
        }}
        onOpenNewRequest={() => {
          if (isHospital || isTrustReviewer) setIsNewRequestOpen(true);
        }}
        onOpenRegisterDonor={() => {
          if (isTrustReviewer) setIsRegisterOpen(true);
        }}
        onOpenNotifications={() => {
          if (session.role === 'BLOOD_BANK') {
      return <BloodBankDashboardView session={session} onLogout={handleLogout} />;
    }
    if (isDonor) {
            setCurrentView('donor_notifications');
          } else {
            setIsNotificationsOpen(true);
          }
        }}
        onOpenDonorPass={() => {
          if (session.role === 'BLOOD_BANK') {
      return <BloodBankDashboardView session={session} onLogout={handleLogout} />;
    }
    if (isDonor) {
            setOpenDonorPassTick((n) => n + 1);
          }
        }}
        isMobileFrame={isMobileFrame}
        setIsMobileFrame={setIsMobileFrame}
        onLogout={handleLogout}
      />

      {/* Main Viewport Container */}
      <main className="gb-main-content flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {renderActiveView()}
      </main>

      {/* Clean quiet footer */}
      <footer className="gb-footer border-t border-slate-200 bg-white mt-12 py-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">GiveBeat</span>
            <span aria-hidden="true">·</span>
            <span>
              Signed in as {session.displayName} ({roleLabel})
            </span>
          </div>

          <div className="flex items-center gap-4 text-slate-400">
            <button
              onClick={handleLogout}
              className="text-slate-500 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Role-Restricted Modals */}
      {isTrustReviewer && (
        <RegisterDonorModal
          isOpen={isRegisterOpen}
          onClose={() => setIsRegisterOpen(false)}
          onSuccess={(donor) => {
            setActiveDonorForCard(donor);
          }}
        />
      )}

      {(isHospital || isTrustReviewer) && (
        <CreateRequestModal
          isOpen={isNewRequestOpen}
          onClose={() => setIsNewRequestOpen(false)}
          sessionToken={session.token}
          userRole={session.role}
          displayName={session.displayName}
          onSuccess={(req) => {
            setHospitalRefreshTick((n) => n + 1);
            if (isHospital) {
              setCurrentView('hospital_dashboard');
            } else {
              handleOpenDispatcher(req.id);
            }
          }}
        />
      )}

      {!isDonor && (
        <NotificationsModal
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
          onSelectRequest={(id) => handleOpenDispatcher(id)}
        />
      )}

      <DonorCardModal
        donor={activeDonorForCard}
        onClose={() => setActiveDonorForCard(null)}
      />
    </motion.div>
  );

  if (isMobileFrame) {
    return (
      <div className="min-h-screen bg-slate-900 py-8 px-4 flex flex-col items-center justify-center">
        <div className="mb-4 bg-slate-800 text-slate-200 px-4 py-2 rounded-xl text-xs flex items-center gap-3 border border-slate-700 shadow-lg">
          <Smartphone className="w-4 h-4 text-red-400" />
          <span className="font-semibold">Mobile Application Frame Mode</span>
          <button
            onClick={() => setIsMobileFrame(false)}
            className="ml-2 px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded font-bold transition-colors"
          >
            Switch to Desktop
          </button>
        </div>

        <div className="w-full max-w-[414px] h-[860px] bg-black rounded-[48px] p-3 shadow-2xl ring-1 ring-slate-700 relative overflow-hidden flex flex-col">
          <div className="w-32 h-5 bg-black rounded-b-xl mx-auto absolute top-3 left-1/2 -translate-x-1/2 z-50 flex items-center justify-center">
            <div className="w-12 h-1 bg-slate-800 rounded-full" />
          </div>

          <div className="w-full h-full bg-slate-50 rounded-[38px] overflow-y-auto overflow-x-hidden relative">
            {appContent}
          </div>
        </div>
      </div>
    );
  }

  return appContent;
}

export default function App() {
  return (
    <BloodProvider>
      <MainApp />
    </BloodProvider>
  );
}

