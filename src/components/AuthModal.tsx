import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  ShieldAlert,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ASSETS, CITY_PRESETS } from '../constants';
import { auth, googleProvider } from '../lib/firebase';
import type { CityPreset, Language } from '../types';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'switch';

interface RecentAccount {
  email: string;
  displayName: string;
  provider: 'google' | 'password';
  lastUsedAt: number;
}

const RECENT_KEY = 'lootogali_recent_accounts_v1';

function loadRecentAccounts(): RecentAccount[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentAccount[];
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function rememberAccount(user: User, fallbackName?: string) {
  if (!user.email) return;
  try {
    const current = loadRecentAccounts().filter((a) => a.email !== user.email);
    const isGoogle = user.providerData.some((p) => p.providerId === 'google.com');
    const next: RecentAccount[] = [
      {
        email: user.email,
        displayName: user.displayName || fallbackName || user.email.split('@')[0],
        provider: (isGoogle ? 'google' : 'password') as 'google' | 'password',
        lastUsedAt: Date.now(),
      },
      ...current,
    ].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function mapAuthError(err: unknown, lang: Language): { message: string; code: string } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : 'auth/unknown';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          lang === 'ur'
            ? 'Yeh login method Firebase Console mein OFF hai. Firebase Console → Authentication → Sign-in method → Email/Password aur Google dono ON karein.'
            : 'This sign-in method is turned OFF in Firebase Console. Enable both Email/Password and Google under Authentication → Sign-in method.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        message:
          lang === 'ur'
            ? 'Mobile/browser ne popup block kiya. "Google Redirect Login" button dabayein ya popups allow karein.'
            : 'Popup was blocked by your browser. Tap the Redirect Sign-In button below or allow popups.',
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          lang === 'ur'
            ? 'Login window band ho gayi. Dobara try karein.'
            : 'Sign-in window was closed before completing.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message:
          lang === 'ur'
            ? `Domain "${host}" Firebase Authorized Domains mein add nahi hai. Neeche se copy kar ke Firebase Console → Authentication → Settings → Authorized domains mein paste karein.`
            : `Domain "${host}" is not authorized in Firebase yet. Copy it below and add it under Authentication → Settings → Authorized domains.`,
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message:
          lang === 'ur'
            ? 'Yeh email pehle se registered hai. Sign In tab se login karein.'
            : 'This email is already registered. Switch to Sign In instead.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message:
          lang === 'ur'
            ? 'Email ya password ghalat hai. Check karein ya Forgot Password use karein.'
            : 'Incorrect email or password. Double-check your details or reset password.',
      };
    case 'auth/weak-password':
      return {
        code,
        message:
          lang === 'ur'
            ? 'Password kam az kam 6 characters ka hona chahiye.'
            : 'Password must be at least 6 characters long.',
      };
    case 'auth/invalid-email':
      return {
        code,
        message: lang === 'ur' ? 'Durust email address likhein.' : 'Enter a valid email address.',
      };
    case 'auth/too-many-requests':
      return {
        code,
        message:
          lang === 'ur'
            ? 'Bohat zyada koshishein ho chuki hain. Thori dair baad try karein.'
            : 'Too many attempts. Please wait a moment and try again.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          lang === 'ur'
            ? 'Internet connection check karein aur dobara try karein.'
            : 'Network error. Check your internet connection and retry.',
      };
    default:
      return {
        code,
        message: err instanceof Error ? err.message : 'Authentication failed. Please retry.',
      };
  }
}

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;
  if (score <= 1) return { score: 25, label: 'Weak', color: 'bg-red-400' };
  if (score === 2) return { score: 50, label: 'Fair', color: 'bg-amber-400' };
  if (score === 3) return { score: 75, label: 'Strong', color: 'bg-emerald-400' };
  return { score: 100, label: 'Fortress', color: 'bg-emerald-300' };
}

interface AuthModalProps {
  lang: Language;
  initialMode?: AuthMode;
  currentUser: User | null;
  defaultCity: CityPreset;
  onClose: () => void;
  onPrepareSignupMeta: (meta: { displayName: string; city: string }) => void;
  onCitySelected: (city: CityPreset) => void;
  onSuccessToast: (msg: string) => void;
}

export function AuthModal({
  lang,
  initialMode = 'signin',
  currentUser,
  defaultCity,
  onClose,
  onPrepareSignupMeta,
  onCitySelected,
  onSuccessToast,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(currentUser ? 'switch' : initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [selectedCityId, setSelectedCityId] = useState(defaultCity.id);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [recents, setRecents] = useState<RecentAccount[]>([]);

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  const showError = (err: unknown) => {
    const mapped = mapAuthError(err, lang);
    setErrorMsg(mapped.message);
    setErrorCode(mapped.code);
  };

  useEffect(() => {
    setRecents(loadRecentAccounts());
  }, []);

  const strength = getPasswordStrength(password);

  const handleGoogleLogin = async (forcePicker = true, useRedirect = false) => {
    setErrorMsg(null);
    setErrorCode(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      if (forcePicker) {
        googleProvider.setCustomParameters({ prompt: 'select_account' });
      }
      if (useRedirect) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      const cred = await signInWithPopup(auth, googleProvider);
      rememberAccount(cred.user);
      onSuccessToast(
        lang === 'ur'
          ? `Khush aamdeed, ${cred.user.displayName || 'Player'}!`
          : `Welcome back, ${cred.user.displayName || 'Player'}!`,
      );
      onClose();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      rememberAccount(cred.user);
      onSuccessToast(
        lang === 'ur'
          ? `Login kamyab! Welcome ${cred.user.displayName || 'Explorer'}.`
          : `Signed in as ${cred.user.displayName || cred.user.email}.`,
      );
      onClose();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      setErrorMsg(lang === 'ur' ? 'Apna player name likhein.' : 'Please enter your player name.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg(lang === 'ur' ? 'Password kam az kam 6 characters ka ho.' : 'Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPw) {
      setErrorMsg(lang === 'ur' ? 'Dono passwords match nahi kar rahe.' : 'Passwords do not match.');
      return;
    }

    const chosenCity = CITY_PRESETS.find((c) => c.id === selectedCityId) || defaultCity;
    setBusy(true);
    try {
      onPrepareSignupMeta({ displayName: cleanName, city: chosenCity.name });
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: cleanName });
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // non-blocking verification email
      }
      rememberAccount(cred.user, cleanName);
      onCitySelected(chosenCity);
      onSuccessToast(
        lang === 'ur'
          ? `Account ban gaya! Welcome ${cleanName}. Inbox mein email verify zaroor karein.`
          : `Account created! Welcome ${cleanName}. Check your inbox to verify email.`,
      );
      onClose();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfoMsg(
        lang === 'ur'
          ? 'Password reset link aap ke email par bhej diya gaya hai.'
          : 'Password reset link sent. Check your inbox and spam folder.',
      );
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchSignOut = async (target: AuthMode) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await signOut(auth);
      setMode(target);
      setPassword('');
      setInfoMsg(
        lang === 'ur'
          ? 'Pichla account sign out ho gaya. Ab naya account login ya create karein.'
          : 'Signed out. Sign in or create a different player account below.',
      );
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1100] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md max-h-[94vh] overflow-y-auto bg-[#0F1E22] border border-white/12 rounded-t-3xl sm:rounded-3xl shadow-2xl">
        {/* Top Banner Header */}
        <div className="relative h-28 overflow-hidden rounded-t-3xl border-b border-white/8">
          <img
            src={ASSETS.heroCity}
            alt="LootoGali account access"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-65"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1E22] via-[#0F1E22]/55 to-transparent" />
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-[#0B1518]/80 hover:bg-[#0B1518] border border-white/10 flex items-center justify-center text-[#F4F1EA]"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3 left-5 right-14">
            <div className="font-display text-2xl font-bold tracking-tight text-[#F4F1EA]">
              Looto<span className="text-[#F0B429]">Gali</span>
            </div>
            <div className="text-xs text-[#D6E0E3]">
              {mode === 'signup'
                ? lang === 'ur'
                  ? 'Naya Player Account Banayein'
                  : 'Create Your Player Account'
                : mode === 'forgot'
                  ? lang === 'ur'
                    ? 'Password Reset'
                    : 'Reset Password'
                  : mode === 'switch'
                    ? lang === 'ur'
                      ? 'Account Manager & Switcher'
                      : 'Manage or Switch Account'
                    : lang === 'ur'
                      ? 'Player Login'
                      : 'Sign In to Play'}
            </div>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Segmented Mode Tabs */}
          {mode !== 'forgot' && (
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B1518] border border-white/8">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'signin' ? 'bg-[#F0B429] text-[#0B1518]' : 'text-[#94A8AD] hover:text-[#F4F1EA]'
                }`}
              >
                {lang === 'ur' ? 'Sign In' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'signup' ? 'bg-[#F0B429] text-[#0B1518]' : 'text-[#94A8AD] hover:text-[#F4F1EA]'
                }`}
              >
                {lang === 'ur' ? 'Create' : 'Create'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('switch');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'switch' ? 'bg-[#F0B429] text-[#0B1518]' : 'text-[#94A8AD] hover:text-[#F4F1EA]'
                }`}
              >
                {lang === 'ur' ? 'Switch' : 'Switch'}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-500/12 border border-red-400/30 text-xs text-red-200 space-y-2 leading-relaxed">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div>{errorMsg}</div>
                  {errorCode && (
                    <div className="font-mono text-[10px] text-red-300/80">
                      Error code: {errorCode}
                    </div>
                  )}
                </div>
              </div>
              {errorCode === 'auth/unauthorized-domain' && currentHost && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(currentHost);
                    setCopiedHost(true);
                    window.setTimeout(() => setCopiedHost(false), 1800);
                  }}
                  className="h-8 px-3 rounded-lg bg-[#0B1518] border border-white/15 text-[11px] font-mono text-[#F0B429] inline-flex items-center gap-1.5"
                >
                  {copiedHost ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedHost ? 'Copied!' : `Copy domain: ${currentHost}`}
                </button>
              )}
              {errorCode === 'auth/popup-blocked' && (
                <button
                  type="button"
                  onClick={() => void handleGoogleLogin(true, true)}
                  className="h-8 px-3 rounded-lg bg-[#F0B429] text-[#0B1518] text-[11px] font-bold"
                >
                  {lang === 'ur' ? 'Google Redirect Login Try Karein' : 'Use Redirect Sign-In'}
                </button>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-xs text-emerald-200 flex items-start gap-2 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* SIGN IN */}
          {mode === 'signin' && (
            <div className="space-y-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleLogin(true)}
                className="w-full h-11 px-4 rounded-xl bg-[#F4F1EA] hover:bg-white text-[#0B1518] font-bold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                {lang === 'ur' ? 'Google Se Continue Karein' : 'Continue with Google'}
              </button>

              <div className="flex items-center gap-3 text-[11px] text-[#94A8AD]">
                <div className="flex-1 h-px bg-white/10" />
                <span>{lang === 'ur' ? 'YA EMAIL SE' : 'OR WITH EMAIL'}</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              <form onSubmit={handleEmailSignIn} className="space-y-3">
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#94A8AD] absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@email.com"
                    className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#F0B429]"
                  />
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A8AD] absolute left-3.5 top-3.5" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#F0B429]"
                  />
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute right-3 top-3 text-[#94A8AD] hover:text-[#F4F1EA]"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setErrorMsg(null);
                    }}
                    className="text-[#F0B429] hover:underline font-medium"
                  >
                    {lang === 'ur' ? 'Naya account banayein' : 'Create new account'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setErrorMsg(null);
                    }}
                    className="text-[#94A8AD] hover:text-[#F4F1EA]"
                  >
                    {lang === 'ur' ? 'Password bhool gaye?' : 'Forgot password?'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] font-bold text-sm disabled:opacity-60"
                >
                  {busy ? 'Signing in...' : lang === 'ur' ? 'Login Karein' : 'Sign In'}
                </button>
              </form>
            </div>
          )}

          {/* CREATE ACCOUNT */}
          {mode === 'signup' && (
            <form onSubmit={handleEmailSignUp} className="space-y-3">
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#94A8AD] absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={lang === 'ur' ? 'Aap ka Player Name' : 'Player Display Name'}
                  className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#F0B429]"
                />
              </div>

              <select
                aria-label="Home city"
                value={selectedCityId}
                onChange={(e) => setSelectedCityId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#F0B429]"
              >
                {CITY_PRESETS.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#0B1518]">
                    {c.name}, {c.country}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Mail className="w-4 h-4 text-[#94A8AD] absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@email.com"
                  className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#F0B429]"
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-[#94A8AD] absolute left-3.5 top-3.5" />
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={lang === 'ur' ? 'Password (min 6 chars)' : 'Create Password (min 6)'}
                  className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#F0B429]"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-3 top-3 text-[#94A8AD] hover:text-[#F4F1EA]"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {password.length > 0 && (
                <div className="space-y-1">
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${strength.color}`}
                      style={{ width: `${strength.score}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#94A8AD]">
                    Password Strength: <span className="text-[#F4F1EA] font-medium">{strength.label}</span>
                  </div>
                </div>
              )}

              <div className="relative">
                <Lock className="w-4 h-4 text-[#94A8AD] absolute left-3.5 top-3.5" />
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder={lang === 'ur' ? 'Password Dobara Likhein' : 'Confirm Password'}
                  className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#F0B429]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                {busy ? 'Creating...' : lang === 'ur' ? 'Naya Account Banayein' : 'Create Account'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleLogin(true)}
                className="w-full h-10 rounded-xl bg-white/6 hover:bg-white/10 text-xs font-semibold text-[#F4F1EA]"
              >
                {lang === 'ur' ? 'Ya Google Account Se Sign Up Karein' : 'Or sign up instantly with Google'}
              </button>
            </form>
          )}

          {/* FORGOT PASSWORD */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="text-xs text-[#94A8AD] hover:text-[#F4F1EA] inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
              <p className="text-xs text-[#94A8AD]">
                {lang === 'ur'
                  ? 'Apna registered email likhein — hum aap ko password reset link bhej dein ge.'
                  : 'Enter your registered email address to receive a password reset link.'}
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="player@email.com"
                className="w-full h-11 px-3 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA]"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] font-bold text-sm"
              >
                {busy ? 'Sending...' : 'Send Reset Link'}
              </button>
            </form>
          )}

          {/* SWITCH / ANOTHER ACCOUNT */}
          {mode === 'switch' && (
            <div className="space-y-4">
              {currentUser && (
                <div className="p-3.5 rounded-xl bg-[#0B1518] border border-emerald-400/25 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-emerald-400 font-semibold">
                      {lang === 'ur' ? 'Abhi Login Hai' : 'Active Session'}
                    </div>
                    <div className="font-semibold text-sm text-[#F4F1EA] truncate">
                      {currentUser.displayName || 'Player'}
                    </div>
                    <div className="text-xs text-[#94A8AD] truncate">{currentUser.email}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSwitchSignOut('signin')}
                    className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-[#F4F1EA] inline-flex items-center gap-1.5 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleLogin(true)}
                  className="w-full h-11 rounded-xl bg-[#F4F1EA] hover:bg-white text-[#0B1518] font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  <Users className="w-4 h-4" />
                  {lang === 'ur' ? 'Doosra Google Account Chunein' : 'Use Another Google Account'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (currentUser) {
                      void handleSwitchSignOut('signup');
                    } else {
                      setMode('signup');
                    }
                  }}
                  className="w-full h-11 rounded-xl bg-[#1A333B] hover:bg-[#23434E] text-[#F4F1EA] font-semibold text-sm inline-flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4 text-[#F0B429]" />
                  {lang === 'ur' ? 'Naya Account Create Karein' : 'Create Another Account'}
                </button>
              </div>

              {recents.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/8">
                  <div className="text-xs text-[#94A8AD]">
                    {lang === 'ur' ? 'Is Device Ke Recent Accounts' : 'Recent Accounts on This Device'}
                  </div>
                  <div className="space-y-1.5">
                    {recents.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => {
                          if (acc.provider === 'google') {
                            void handleGoogleLogin(true);
                          } else {
                            setEmail(acc.email);
                            setMode('signin');
                          }
                        }}
                        className="w-full p-2.5 rounded-xl bg-[#0B1518] border border-white/8 hover:border-[#F0B429]/50 text-left flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F4F1EA] truncate">{acc.displayName}</div>
                          <div className="text-[11px] text-[#94A8AD] truncate">{acc.email}</div>
                        </div>
                        <span className="text-[11px] text-[#F0B429] font-medium capitalize shrink-0">
                          {acc.provider}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
