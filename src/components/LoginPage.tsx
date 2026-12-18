import React, { useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  User,
  Check,
  AlertCircle,
  Heart,
  Building2,
  ShieldCheck,
  Droplet,
  HeartHandshake,
  Hospital,
  UsersRound,
  BadgeCheck,
  ArrowDown,
} from 'lucide-react';
import {
  AdminConfigStatus,
  AuthSession,
  claimAdminPasscodeApi,
  getAdminStatusApi,
  loginAdminApi,
  loginUserApi,
} from '../services/orgApi';
import { CanonicalUserRole } from '../types/role';
import { OrgHubTab } from './org/OrgHubContainer';

export type MockUserSession = AuthSession;

interface LoginPageProps {
  onLoginSuccess: (session: AuthSession, targetOrgTab?: OrgHubTab) => void;
  onOpenOrgApplication?: () => void;
  onOpenHospitalRegister?: () => void;
  onOpenBloodBankRegister?: () => void;
  onOpenHospitalActivate?: () => void;
  initialMode?: 'login' | 'admin';
}

const LAST_IDENTIFIER_KEY = 'givebeat_last_identifier_ui';

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onOpenOrgApplication,
  onOpenHospitalRegister,
  onOpenBloodBankRegister,
  onOpenHospitalActivate,
  initialMode = 'login',
}) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'org_quick' | 'admin'>(initialMode);
  const [selectedAccountType, setSelectedAccountType] = useState<CanonicalUserRole | undefined>(undefined);
  const [fullName, setFullName] = useState('');
  const [emailText, setEmailText] = useState(() => {
    try {
      return localStorage.getItem(LAST_IDENTIFIER_KEY) || '';
    } catch {
      return '';
    }
  });
  const [passwordText, setPasswordText] = useState('');
  const [confirmAdminPasscode, setConfirmAdminPasscode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [forgotInfoVisible, setForgotInfoVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [adminStatus, setAdminStatus] = useState<AdminConfigStatus | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const pointerTiltX = useMotionValue(0);
  const pointerTiltY = useMotionValue(0);
  const smoothTiltX = useSpring(pointerTiltX, { stiffness: 90, damping: 18 });
  const smoothTiltY = useSpring(pointerTiltY, { stiffness: 90, damping: 18 });

  const handleHeroPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const normalizedX = (event.clientX - bounds.left) / bounds.width - 0.5;
    const normalizedY = (event.clientY - bounds.top) / bounds.height - 0.5;
    pointerTiltX.set(-normalizedY * 12);
    pointerTiltY.set(normalizedX * 14);
  };

  const resetHeroPointer = () => {
    pointerTiltX.set(0);
    pointerTiltY.set(0);
  };

  const startDonorSignup = () => {
    setMode('signup');
    setSelectedAccountType('DONOR');
    setValidationError(null);
    setForgotInfoVisible(false);
    document.getElementById('givebeat-auth-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const switchToAdminMode = async () => {
    setMode('admin');
    setSelectedAccountType('TRUST_REVIEWER');
    setValidationError(null);
    setForgotInfoVisible(false);
    setPasswordText('');
    setConfirmAdminPasscode('');
    try {
      const st = await getAdminStatusApi();
      setAdminStatus(st);
    } catch {
      setAdminStatus(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotInfoVisible(false);

    if (mode === 'admin') {
      if (!passwordText.trim()) {
        setValidationError('Please enter the administrator passcode.');
        return;
      }
      if (adminStatus?.mode === 'unclaimed') {
        if (passwordText.trim().length < 8) {
          setValidationError('Admin passcode must be at least 8 characters.');
          return;
        }
        if (passwordText !== confirmAdminPasscode) {
          setValidationError('Passcodes do not match.');
          return;
        }
      }
      setSubmitting(true);
      setValidationError(null);
      try {
        const session =
          adminStatus?.mode === 'unclaimed'
            ? await claimAdminPasscodeApi(passwordText, fullName.trim() || 'Verification Administrator')
            : await loginAdminApi(passwordText, fullName.trim() || 'Verification Administrator');
        onLoginSuccess(session, 'admin');
      } catch (err) {
        setValidationError(err instanceof Error ? err.message : 'Admin authentication failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!emailText.trim() || !passwordText.trim()) {
      setValidationError('Please enter both an email (or username) and a password to continue.');
      return;
    }

    if (mode === 'signup' && !fullName.trim()) {
      setValidationError('Please enter a name to continue with your prototype account.');
      return;
    }

    setSubmitting(true);
    setValidationError(null);
    try {
      const session = await loginUserApi({
        identifier: emailText.trim(),
        password: passwordText.trim(),
        displayName: fullName.trim() || undefined,
        accountType: mode === 'org_quick' ? 'ORGANIZATION' : mode === 'signup' ? 'DONOR' : selectedAccountType,
      });

      try {
        if (rememberMe) {
          localStorage.setItem(LAST_IDENTIFIER_KEY, emailText.trim());
        } else {
          localStorage.removeItem(LAST_IDENTIFIER_KEY);
        }
      } catch {
        // ignore UI preference errors
      }

      onLoginSuccess(session, mode === 'org_quick' ? 'workspace' : undefined);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="gb-auth-screen gb-landing-page w-full bg-[#FFFFFF] text-[#202124] overflow-x-hidden">
      {/* LEFT SIDE (55%): Emotional Branding & Visual Storytelling */}
      <section className="gb-auth-hero gb-landing-hero relative w-full min-h-[380px] flex flex-col justify-between px-6 py-8 sm:px-12 sm:py-12 lg:px-16 lg:py-14 overflow-hidden">
        {/* Subtle Moving Ambient Gradient Blobs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-[440px] h-[440px] rounded-full bg-[#E63946]/10 blur-3xl animate-ambient-drift"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -right-20 w-[500px] h-[500px] rounded-full bg-[#B71C32]/10 blur-3xl animate-ambient-drift"
          style={{ animationDelay: '-6s' }}
        />

        {/* Glowing Red Heartbeat Line Running Across the Background */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 w-full h-44 sm:h-56 opacity-75"
        >
          <defs>
            <linearGradient id="ecgLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#E63946" stopOpacity="0.08" />
              <stop offset="30%" stopColor="#E63946" stopOpacity="0.55" />
              <stop offset="65%" stopColor="#B71C32" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#E63946" stopOpacity="0.12" />
            </linearGradient>
            <filter id="ecgGlow" x="-10%" y="-40%" width="120%" height="180%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Static soft trace underneath */}
          <path
            d="M 0 120 L 210 120 L 235 120 L 250 100 L 265 135 L 285 45 L 308 182 L 328 96 L 344 120 L 470 120 L 495 120 L 510 105 L 525 130 L 545 55 L 566 175 L 585 98 L 602 120 L 760 120 L 785 120 L 800 98 L 818 138 L 838 38 L 860 188 L 882 95 L 898 120 L 1200 120"
            fill="none"
            stroke="#E63946"
            strokeOpacity="0.14"
            strokeWidth="2"
          />

          {/* Animated glowing pulse trace */}
          <path
            d="M 0 120 L 210 120 L 235 120 L 250 100 L 265 135 L 285 45 L 308 182 L 328 96 L 344 120 L 470 120 L 495 120 L 510 105 L 525 130 L 545 55 L 566 175 L 585 98 L 602 120 L 760 120 L 785 120 L 800 98 L 818 138 L 838 38 L 860 188 L 882 95 L 898 120 L 1200 120"
            fill="none"
            stroke="url(#ecgLineGrad)"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#ecgGlow)"
            className="animate-ecg-flow"
          />
        </svg>

        {/* Subtle Floating Particles */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <span
            className="absolute top-[18%] left-[14%] w-2.5 h-2.5 rounded-full bg-[#E63946]/25 animate-float-gentle"
            style={{ animationDelay: '0s' }}
          />
          <span
            className="absolute top-[28%] right-[22%] w-3.5 h-3.5 rounded-full bg-[#E63946]/15 animate-float-gentle"
            style={{ animationDelay: '1.5s', animationDuration: '7s' }}
          />
          <span
            className="absolute bottom-[28%] left-[22%] w-2 h-2 rounded-full bg-[#B71C32]/25 animate-float-gentle"
            style={{ animationDelay: '2.2s', animationDuration: '5.5s' }}
          />
          <span
            className="absolute top-[62%] right-[14%] w-3 h-3 rounded-full bg-[#E63946]/20 animate-float-gentle"
            style={{ animationDelay: '0.8s', animationDuration: '8s' }}
          />
          <span
            className="absolute bottom-[16%] right-[36%] w-2 h-2 rounded-full bg-[#E63946]/30 animate-float-gentle"
            style={{ animationDelay: '3s', animationDuration: '6.5s' }}
          />
        </div>

        {/* Top Bar: Give Beat Logo */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            {/* Minimal Heart + Heartbeat Logo Mark */}
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#E63946] to-[#B71C32] flex items-center justify-center shadow-[0_10px_25px_-6px_rgba(230,57,70,0.45)]">
              <svg
                viewBox="0 0 32 32"
                className="w-6 h-6 text-white"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M16 27.2C16 27.2 4.5 19.8 4.5 11.4C4.5 7.7 7.4 4.8 11 4.8C13.2 4.8 15.1 5.9 16 7.6C16.9 5.9 18.8 4.8 21 4.8C24.6 4.8 27.5 7.7 27.5 11.4C27.5 19.8 16 27.2 16 27.2Z"
                  fill="currentColor"
                  fillOpacity="0.22"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <path
                  d="M8.5 15.2H12.2L14 11.4L16.5 19.2L18.8 13.5L20.3 15.2H23.5"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <span className="gb-landing-brand text-xl font-extrabold tracking-tight text-[#202124]">
              Give <span className="text-[#E63946]">Beat</span>
            </span>
          </div>

          <span className="gb-landing-demo lg:hidden text-[11px] font-medium text-[#777777] tracking-wide">
            Demo Prototype
          </span>
        </motion.div>

        {/* Center Visual Storytelling & 3D Blood Drop */}
        <div className="gb-landing-story relative z-10 my-auto py-7 lg:py-0 max-w-2xl">
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            className="gb-drop-stage relative mx-auto mb-2"
            onPointerMove={handleHeroPointerMove}
            onPointerLeave={resetHeroPointer}
          >
            <div className="gb-drop-atmosphere" aria-hidden="true" />
            <div className="gb-drop-orbit gb-drop-orbit-one" aria-hidden="true" />
            <div className="gb-drop-orbit gb-drop-orbit-two" aria-hidden="true" />
            <motion.div
              className="gb-drop-assembly"
              style={{ rotateX: smoothTiltX, rotateY: smoothTiltY }}
              aria-hidden="true"
            >
              <div className="gb-drop-shadow" />
              <div className="gb-drop-backplate" />
              <svg className="gb-drop-art" viewBox="0 0 300 330" fill="none">
                <defs>
                  <linearGradient id="gb-drop-fill" x1="74" y1="44" x2="238" y2="268" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#FF8793" />
                    <stop offset=".32" stopColor="#E7455C" />
                    <stop offset=".72" stopColor="#C41F3E" />
                    <stop offset="1" stopColor="#7E142D" />
                  </linearGradient>
                  <linearGradient id="gb-drop-gloss" x1="89" y1="79" x2="159" y2="232" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#FFF8F5" stopOpacity=".78" />
                    <stop offset="1" stopColor="#FFD5D8" stopOpacity=".04" />
                  </linearGradient>
                  <linearGradient id="gb-drop-edge" x1="79" y1="87" x2="228" y2="234" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#FFE7E6" stopOpacity=".95" />
                    <stop offset=".45" stopColor="#F87E8A" stopOpacity=".12" />
                    <stop offset="1" stopColor="#64132B" stopOpacity=".72" />
                  </linearGradient>
                  <filter id="gb-drop-shadow" x="16" y="12" width="268" height="318" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse">
                    <feGaussianBlur stdDeviation="13" />
                  </filter>
                </defs>
                <path
                  d="M150 31C132 62 70 123 70 187C70 244 105 283 150 283C195 283 230 244 230 187C230 123 168 62 150 31Z"
                  fill="url(#gb-drop-fill)"
                  stroke="url(#gb-drop-edge)"
                  strokeWidth="2"
                />
                <path
                  d="M150 31C132 62 70 123 70 187C70 244 105 283 150 283C195 283 230 244 230 187C230 123 168 62 150 31Z"
                  fill="url(#gb-drop-fill)"
                  filter="url(#gb-drop-shadow)"
                  opacity=".3"
                />
                <path
                  d="M130 91C111 118 92 147 91 179C90 204 101 223 118 232"
                  stroke="url(#gb-drop-gloss)"
                  strokeWidth="13"
                  strokeLinecap="round"
                />
                <path
                  d="M92 181H126L139 160L154 204L171 174L181 184H209"
                  stroke="#FFF8F5"
                  strokeOpacity=".94"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M150 31C132 62 70 123 70 187C70 244 105 283 150 283C195 283 230 244 230 187C230 123 168 62 150 31Z"
                  stroke="white"
                  strokeOpacity=".2"
                  strokeWidth="1"
                />
              </svg>
              <span className="gb-drop-core-light" />
            </motion.div>
            <div className="gb-glass-card gb-glass-card-left">
              <span className="gb-glass-icon"><HeartHandshake className="h-4 w-4" /></span>
              <span><strong>People, connected</strong><small>Care moves through community</small></span>
            </div>
            <div className="gb-glass-card gb-glass-card-right">
              <span className="gb-glass-icon gb-glass-icon-green"><BadgeCheck className="h-4 w-4" /></span>
              <span><strong>Built on trust</strong><small>Verified care partners</small></span>
            </div>
            <span className="gb-drop-caption">ONE GIFT. A WORLD OF HOPE.</span>
          </motion.div>

          {/* Emotional Display Headline */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            <h1 className="text-3xl sm:text-4xl lg:text-[3.4rem] font-extrabold tracking-tight text-[#202124] leading-[1.06] [text-wrap:balance]">
              A little help can{' '}
              <span className="gb-headline-highlight">
                change a life.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-[#5F6368] leading-relaxed max-w-xl font-medium">
              GiveBeat brings donors, hospitals, blood banks and community partners together around real blood needs—so the right people can respond when it matters.
            </p>
          </motion.div>
          <div className="gb-hero-actions relative z-10 mt-6 flex flex-wrap items-center gap-3">
            <button type="button" onClick={startDonorSignup} className="gb-landing-button gb-landing-button-primary">
              <Heart className="h-4 w-4" />
              Become a Donor
              <ArrowRight className="h-4 w-4" />
            </button>
            <a href="#givebeat-how-it-works" className="gb-landing-button gb-landing-button-secondary">
              Find Blood
              <ArrowDown className="h-4 w-4" />
            </a>
          </div>
        </div>

        {/* Bottom: Floating Community Reflections */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="gb-landing-reflections relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4"
        >
          <div className="bg-white/75 backdrop-blur-md border border-white/90 rounded-2xl px-4 py-3.5 shadow-[0_8px_24px_-12px_rgba(183,28,50,0.16)] animate-float-gentle">
            <span className="block text-sm font-bold text-[#202124]">
              Every Donation Matters
            </span>
            <span className="block text-xs text-[#777777] mt-0.5">
              Direct local emergency matching
            </span>
          </div>

          <div
            className="bg-white/75 backdrop-blur-md border border-white/90 rounded-2xl px-4 py-3.5 shadow-[0_8px_24px_-12px_rgba(183,28,50,0.16)] animate-float-gentle"
            style={{ animationDelay: '1.2s' }}
          >
            <span className="block text-sm font-bold text-[#202124]">
              One Community
            </span>
            <span className="block text-xs text-[#777777] mt-0.5">
              Neighbors helping neighbors
            </span>
          </div>

          <div
            className="bg-white/75 backdrop-blur-md border border-white/90 rounded-2xl px-4 py-3.5 shadow-[0_8px_24px_-12px_rgba(183,28,50,0.16)] animate-float-gentle"
            style={{ animationDelay: '2.4s' }}
          >
            <span className="block text-sm font-bold text-[#202124]">
              Countless Possibilities
            </span>
            <span className="block text-xs text-[#777777] mt-0.5">
              Faster response when seconds count
            </span>
          </div>
        </motion.div>
      </section>

      {/* RIGHT SIDE (45%): Minimal, Glassmorphism-Inspired Login Card */}
      <section className="gb-auth-panel gb-landing-form relative w-full flex flex-col justify-center items-center px-5 py-10 sm:px-10 lg:px-14">
        {/* Soft ambient glow behind the card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] rounded-full bg-[#E63946]/8 blur-3xl"
        />

        {/* Discreet Top Right Label on Desktop */}
        <div className="hidden lg:flex w-full max-w-md justify-end mb-3 relative z-10">
          <span className="gb-landing-demo text-[11px] font-semibold tracking-wider uppercase text-[#777777]">
            Demo Prototype
          </span>
        </div>

        {/* Glassmorphism Login Card */}
        <motion.div
          id="givebeat-auth-card"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="gb-auth-card relative z-10 w-full max-w-md bg-white/85 backdrop-blur-xl rounded-3xl border border-white shadow-[0_24px_60px_-15px_rgba(183,28,50,0.14),0_0_0_1px_rgba(230,57,70,0.08)] p-7 sm:p-9"
        >
          {/* Card Header */}
          <div className="space-y-1.5 mb-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl sm:text-[1.7rem] font-extrabold tracking-tight text-[#202124]">
                {mode === 'login'
                  ? 'Welcome Back'
                  : mode === 'signup'
                  ? 'Donor Sign Up'
                  : mode === 'org_quick'
                  ? 'Organization / Community'
                  : 'Trust Oversight'}
              </h2>
              {mode === 'admin' ? (
                <ShieldCheck className="w-5 h-5 text-slate-800" />
              ) : mode === 'org_quick' ? (
                <Building2 className="w-5 h-5 text-[#E63946]" />
              ) : (
                <Heart className="w-5 h-5 text-[#E63946]" />
              )}
            </div>
            <p className="text-sm text-[#777777]">
              {mode === 'org_quick'
                ? 'Sign in for NGOs, student clubs, college societies, and awareness groups.'
                : mode === 'admin'
                ? 'Restricted institutional verification and Trust Engine console.'
                : 'Select your role portal or sign in with your verified credentials.'}
            </p>
          </div>

          {/* 4-Role Portal Quick-Fill Strip */}
          {mode === 'login' && (
            <div className="mb-4 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Demo Portals (4 Strict Roles)
                </span>
                <span className="text-[10px] font-mono text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
                  Demo Mode Active
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAccountType('DONOR');
                    setEmailText('donor@givebeat.org');
                    setPasswordText('demo1234');
                    setFullName('Aarav Sharma');
                    setValidationError(null);
                  }}
                  className="p-2 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-xl text-left transition-colors cursor-pointer"
                >
                  <span className="font-bold text-slate-900 block truncate">Donor</span>
                  <span className="text-[10px] text-slate-500 block truncate">donor@givebeat.org</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAccountType('HOSPITAL');
                    setEmailText('hospital@givebeat.org');
                    setPasswordText('demo1234');
                    setFullName('Victoria Hospital');
                    setValidationError(null);
                  }}
                  className="p-2 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-xl text-left transition-colors cursor-pointer"
                >
                  <span className="font-bold text-slate-900 block truncate">Hospital / Blood Bank</span>
                  <span className="text-[10px] text-slate-500 block truncate">hospital@givebeat.org</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAccountType('ORGANIZATION');
                    setEmailText('organization@givebeat.org');
                    setPasswordText('demo1234');
                    setFullName('Red Pulse Youth Foundation');
                    setValidationError(null);
                  }}
                  className="p-2 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-xl text-left transition-colors cursor-pointer"
                >
                  <span className="font-bold text-slate-900 block truncate">Organization / Community</span>
                  <span className="text-[10px] text-slate-500 block truncate">organization@givebeat.org</span>
                </button>
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {(mode === 'signup' || mode === 'admin') && (
              <div className="space-y-1.5">
                <label
                  htmlFor="givebeat-fullname"
                  className="block text-xs font-semibold text-[#202124]"
                >
                  {mode === 'admin' ? 'Reviewer Name (Optional)' : 'Full Name'}
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#777777]" />
                  <input
                    id="givebeat-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder={mode === 'admin' ? 'Verification Administrator' : 'Enter your name'}
                    autoComplete="name"
                    className="w-full pl-10 pr-4 py-3 text-sm text-[#202124] bg-white/90 border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-[#E63946] focus:ring-4 focus:ring-[#E63946]/10 transition-all"
                  />
                </div>
              </div>
            )}

            {/* Email Input (for non-admin prototype user modes) */}
            {mode !== 'admin' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="givebeat-email"
                  className="block text-xs font-semibold text-[#202124]"
                >
                  Email Address or Username
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#777777]" />
                  <input
                    id="givebeat-email"
                    type="text"
                    inputMode="email"
                    value={emailText}
                    onChange={(e) => {
                      setEmailText(e.target.value);
                      setSelectedAccountType(undefined);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder="Enter institutional or community email"
                    autoComplete="username"
                    className="w-full pl-10 pr-4 py-3 text-sm text-[#202124] bg-white/90 border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-[#E63946] focus:ring-4 focus:ring-[#E63946]/10 transition-all"
                  />
                </div>
              </div>
            )}

            {/* Password Input with Show/Hide toggle */}
            <div className="space-y-1.5">
              <label
                htmlFor="givebeat-password"
                className="block text-xs font-semibold text-[#202124]"
              >
                {mode === 'admin'
                  ? adminStatus?.mode === 'unclaimed'
                    ? 'Set Trust Reviewer Passcode (min 8 chars)'
                    : 'Trust Reviewer Passcode'
                  : 'Password'}
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#777777]" />
                <input
                  id="givebeat-password"
                  type={showPassword ? 'text' : 'password'}
                  value={passwordText}
                  onChange={(e) => {
                    setPasswordText(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder={mode === 'admin' ? 'Enter Trust Reviewer passcode' : 'Enter password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full pl-10 pr-11 py-3 text-sm text-[#202124] bg-white/90 border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-[#E63946] focus:ring-4 focus:ring-[#E63946]/10 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#777777] hover:text-[#202124] rounded-lg transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'admin' && adminStatus?.mode === 'unclaimed' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="givebeat-admin-confirm"
                  className="block text-xs font-semibold text-[#202124]"
                >
                  Confirm Trust Reviewer Passcode
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#777777]" />
                  <input
                    id="givebeat-admin-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmAdminPasscode}
                    onChange={(e) => setConfirmAdminPasscode(e.target.value)}
                    placeholder="Confirm passcode"
                    className="w-full pl-10 pr-4 py-3 text-sm text-[#202124] bg-white/90 border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-[#E63946] focus:ring-4 focus:ring-[#E63946]/10 transition-all"
                  />
                </div>
              </div>
            )}

            {/* Remember Me & Forgot Password */}
            {mode !== 'admin' && (
              <div className="flex items-center justify-between pt-1 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[#5F6368] hover:text-[#202124] transition-colors">
                  <span className="relative flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="peer sr-only"
                    />
                    <span className="w-4 h-4 rounded border border-slate-300 bg-white peer-checked:bg-[#E63946] peer-checked:border-[#E63946] peer-focus-visible:ring-2 peer-focus-visible:ring-[#E63946]/40 flex items-center justify-center transition-colors">
                      {rememberMe && <Check className="w-3 h-3 text-white stroke-[3]" />}
                    </span>
                  </span>
                  <span className="font-medium">Remember Email</span>
                </label>

                <button
                  type="button"
                  onClick={() => setForgotInfoVisible(!forgotInfoVisible)}
                  className="font-semibold text-[#E63946] hover:text-[#B71C32] transition-colors"
                >
                  Forgot Password?
                </button>
              </div>
            )}

            {/* Subtle Forgot Password Prototype Helper */}
            {forgotInfoVisible && (
              <div className="p-3 rounded-xl bg-[#FFF0F2] border border-[#E63946]/20 text-xs text-[#B71C32] leading-relaxed">
                Hospitals must first be approved by Trust Oversight and activated via /hospital/activate before login.
              </div>
            )}

            {/* Validation Message */}
            {validationError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-xl bg-[#FFF0F2] border border-[#E63946]/30 text-xs text-[#B71C32] font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#E63946]" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Large Gradient Red Login Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#E63946] to-[#B71C32] shadow-[0_10px_25px_-6px_rgba(230,57,70,0.45)] hover:shadow-[0_14px_30px_-6px_rgba(230,57,70,0.6)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer mt-2 disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Signing In...'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Donor Account'
                  : mode === 'org_quick'
                  ? 'Open Community Org Portal'
                  : adminStatus?.mode === 'unclaimed'
                  ? 'Claim & Open Trust Oversight'
                  : 'Sign In to Trust Oversight'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Distinct Institutional Hospital vs Community Organization Onboarding */}
          <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {onOpenHospitalRegister && (
                <button
                  type="button"
                  onClick={onOpenHospitalRegister}
                  className="py-2.5 px-3 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-50 text-red-800 font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>Register Hospital</span>
                </button>
              )}

              {onOpenHospitalActivate && (
                <button
                  type="button"
                  onClick={onOpenHospitalActivate}
                  className="py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Activate Hospital Token</span>
                </button>
              )}
            </div>

            {onOpenOrgApplication && (
              <button
                type="button"
                onClick={onOpenOrgApplication}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Building2 className="w-4 h-4 text-[#E63946]" />
                <span>Apply as Community Organization (/organizations/apply)</span>
              </button>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'signup' : 'login');
                  setSelectedAccountType(undefined);
                  setValidationError(null);
                  setForgotInfoVisible(false);
                }}
                className="font-bold text-[#E63946] hover:text-[#B71C32] transition-colors cursor-pointer"
              >
                {mode === 'login' ? 'New Donor? Register' : 'Back to Portal Login'}
              </button>

            </div>
          </div>
        </motion.div>

        {/* Discreet Footer Note */}
        <p className="relative z-10 mt-6 text-[11px] text-[#777777] text-center">
          Demo Prototype · Simulated local authentication for presentation
        </p>
      </section>

      <section id="givebeat-how-it-works" className="gb-landing-section gb-landing-how gb-landing-full">
        <div className="gb-landing-container">
          <motion.div
            className="gb-section-intro"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.55 }}
          >
            <span className="gb-section-eyebrow">HOW GIVEBEAT WORKS</span>
            <h2>When care connects, hope moves.</h2>
            <p>A clear path brings urgent needs and willing people closer together.</p>
          </motion.div>

          <div className="gb-steps-grid">
            {[
              {
                icon: <Hospital className="h-5 w-5" />,
                number: '01',
                title: 'A need is shared',
                description: 'Hospitals and authorized care teams create verified blood requests.',
              },
              {
                icon: <Droplet className="h-5 w-5" />,
                number: '02',
                title: 'The right people are reached',
                description: 'Eligible donors can discover requests that match their blood group and availability.',
              },
              {
                icon: <HeartHandshake className="h-5 w-5" />,
                number: '03',
                title: 'Community responds',
                description: 'Donors, hospitals and blood banks coordinate through one connected experience.',
              },
            ].map((step) => (
              <motion.article
                key={step.number}
                className="gb-step-card"
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.5, delay: Number(step.number) * 0.06 }}
              >
                <div className="gb-step-topline"><span>{step.number}</span><i /></div>
                <div className="gb-step-icon">{step.icon}</div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      <section className="gb-landing-section gb-landing-ecosystem gb-landing-full">
        <div className="gb-landing-container gb-ecosystem-layout">
          <motion.div
            className="gb-ecosystem-heading"
            initial={{ opacity: 0, x: -18 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.55 }}
          >
            <span className="gb-section-eyebrow">ONE SHARED PURPOSE</span>
            <h2>Every part of the community has a role.</h2>
            <p>Purpose-built spaces help people focus on what they do best, while staying connected to the same lifesaving effort.</p>
            <a href="#givebeat-auth-card" className="gb-text-link">
              Explore the GiveBeat portals <ArrowRight className="h-4 w-4" />
            </a>
          </motion.div>

          <div className="gb-ecosystem-cards">
            <motion.article
              className="gb-ecosystem-card gb-ecosystem-donor"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.5 }}
            >
              <span className="gb-ecosystem-icon"><Heart className="h-5 w-5" /></span>
              <div><h3>Donors</h3><p>Manage availability, explore donation opportunities and respond to eligible emergency requests.</p></div>
              <button type="button" onClick={startDonorSignup} aria-label="Become a donor"><ArrowRight className="h-4 w-4" /></button>
            </motion.article>
            <motion.article
              className="gb-ecosystem-card gb-ecosystem-care"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.5, delay: 0.08 }}
            >
              <span className="gb-ecosystem-icon"><Hospital className="h-5 w-5" /></span>
              <div><h3>Hospitals &amp; blood banks</h3><p>Coordinate patient requests, donor responses, inventory and supply workflows.</p></div>
              <a href="#givebeat-auth-card" aria-label="Sign in to a care portal"><ArrowRight className="h-4 w-4" /></a>
            </motion.article>
            <motion.article
              className="gb-ecosystem-card gb-ecosystem-community"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.5, delay: 0.16 }}
            >
              <span className="gb-ecosystem-icon"><UsersRound className="h-5 w-5" /></span>
              <div><h3>Community partners</h3><p>Bring volunteers, blood camps and local awareness together around a common cause.</p></div>
              {onOpenOrgApplication && (
                <button type="button" onClick={onOpenOrgApplication} aria-label="Apply as a community organization"><ArrowRight className="h-4 w-4" /></button>
              )}
            </motion.article>
          </div>
        </div>
      </section>

      <section className="gb-landing-trust gb-landing-full">
        <div className="gb-landing-container gb-trust-layout">
          <motion.div
            className="gb-trust-copy"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.55 }}
          >
            <span className="gb-section-eyebrow">TRUST, BUILT INTO THE JOURNEY</span>
            <h2>Care moves best when confidence comes with it.</h2>
            <p>GiveBeat brings verification, clear roles and dedicated oversight into the same experience—so every participant knows where they fit.</p>
          </motion.div>
          <div className="gb-trust-points">
            <div><BadgeCheck className="h-5 w-5" /><span><strong>Verified care partners</strong><small>Institutional and community workflows include review.</small></span></div>
            <div><ShieldCheck className="h-5 w-5" /><span><strong>Purpose-built oversight</strong><small>Trust reviewers have a dedicated verification workspace.</small></span></div>
            <div><HeartHandshake className="h-5 w-5" /><span><strong>People-first coordination</strong><small>Clear participation from request through donor response.</small></span></div>
          </div>
        </div>
      </section>

      <section className="gb-landing-final gb-landing-full">
        <div className="gb-landing-container gb-final-inner">
          <div>
            <span className="gb-section-eyebrow">BE PART OF THE BEAT</span>
            <h2>One small act can mean everything.</h2>
            <p>Join a community turning compassion into connection.</p>
          </div>
          <div className="gb-final-actions">
            <button type="button" onClick={startDonorSignup} className="gb-landing-button gb-landing-button-primary">
              <Heart className="h-4 w-4" /> Become a Donor <ArrowRight className="h-4 w-4" />
            </button>
            <a href="#givebeat-how-it-works" className="gb-landing-button gb-landing-button-secondary">Find Blood <ArrowDown className="h-4 w-4" /></a>
          </div>
        </div>
      </section>
    </div>
  );
};
