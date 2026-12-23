import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  Coins,
  Footprints,
  Gift,
  Map as MapIcon,
  ShieldCheck,
  Store,
  Target,
  Trophy,
  User as UserIcon,
  Users,
  Wrench,
} from 'lucide-react';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AuthModal, rememberAccount } from './components/AuthModal';
import { BoxClaimModal } from './components/BoxClaimModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LeaderboardView } from './components/LeaderboardView';
import { MerchantVerifierModal } from './components/MerchantVerifierModal';
import { MissionsView } from './components/MissionsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileWalletView } from './components/ProfileWalletView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RewardAdModal } from './components/RewardAdModal';
import { StoreView } from './components/StoreView';
import { TreasureMapView } from './components/TreasureMapView';
import {
  ADMIN_EMAIL,
  ASSETS,
  buildCityStarterBoxes,
  CITY_PRESETS,
  STAGES,
} from './constants';
import { evaluateMovementSecurity, haversineMeters } from './lib/antiCheat';
import { setSoundMuted, sfx } from './lib/audioFx';
import { auth, db, testConnection } from './lib/firebase';
import {
  claimDailyStreakBonus,
  claimTreasureBoxAtomic,
  ensurePlayerProfile,
  fetchActiveTreasureBoxes,
  fetchClaimedBoxIds,
  fetchDailyStreak,
  fetchLeaderboard,
  fetchMerchantRecord,
  fetchMyPayouts,
  fetchMySecurityAlerts,
  fetchMyVouchers,
  fetchPlayerLedger,
  recordSecurityAlert,
  redeemStoreVoucher,
  submitPayoutRequest,
  syncWalkProgress,
  updatePlayerProfileMeta,
} from './lib/firestoreService';
import {
  isBossAlertsEnabled,
  isMegaBossWindowNow,
  sendLocalBossNotification,
} from './lib/notifications';
import type {
  CityPreset,
  DailyStreakRecord,
  GeoCoord,
  Language,
  LeaderboardEntry,
  LedgerEntry,
  NavTab,
  PayoutNetwork,
  PayoutRequest,
  PlayerProfile,
  RoundType,
  SecurityAlert,
  StoreItem,
  TreasureBox,
  Voucher,
} from './types';

function LootoGaliApp() {
  const [lang, setLang] = useState<Language>('ur');
  const [activeTab, setActiveTab] = useState<NavTab>('map');
  const [city, setCity] = useState<CityPreset>(CITY_PRESETS[0]);
  const [muted, setMuted] = useState(false);

  // Auth & Role State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMerchant, setIsMerchant] = useState(false);

  // Game Data State
  const [dbBoxes, setDbBoxes] = useState<TreasureBox[]>([]);
  const [claimedIds, setClaimedIds] = useState<Set<string>>(new Set());
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlert[]>([]);
  const [streak, setStreak] = useState<DailyStreakRecord | null>(null);
  const [adDurationSeconds, setAdDurationSeconds] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('lootogali_ad_duration'));
      return [10, 15, 20, 30].includes(saved) ? saved : 15;
    } catch {
      return 15;
    }
  });

  // Map & GPS State
  const [playerCoord, setPlayerCoord] = useState<GeoCoord>({
    lat: CITY_PRESETS[0].lat,
    lng: CITY_PRESETS[0].lng,
    timestamp: Date.now(),
    isSimulated: true,
  });
  const lastCoordRef = useRef<GeoCoord>(playerCoord);
  const [gpsMode, setGpsMode] = useState<'sim' | 'real'>('sim');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [radarActive, setRadarActive] = useState(false);
  const [selectedBox, setSelectedBox] = useState<TreasureBox | null>(null);
  const [claimModal, setClaimModal] = useState<{ box: TreasureBox; dist: number } | null>(null);

  // Admin / Merchant / Auth / Ad Modals & Drop Mode
  const [showAdmin, setShowAdmin] = useState(false);
  const [showMerchant, setShowMerchant] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup' | 'switch' | null>(null);
  const [adModal, setAdModal] = useState<{
    durationSeconds: number;
    sponsorName: string;
    coinsWon: number;
    bonusVoucherCode?: string;
  } | null>(null);
  const [isAdminDropMode, setIsAdminDropMode] = useState(false);
  const [pendingDropCoord, setPendingDropCoord] = useState<{ lat: number; lng: number } | null>(null);
  const pendingSignupRef = useRef<{ displayName: string; city: string } | null>(null);
  const profileRef = useRef<PlayerProfile | null>(null);
  profileRef.current = profile;

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  // Boot connectivity check + optional evening Mega Boss alert
  useEffect(() => {
    void testConnection();
    if (isBossAlertsEnabled() && isMegaBossWindowNow()) {
      sendLocalBossNotification(
        'LootoGali Mega Boss Live!',
        '5 PM - 9 PM Mega Boss chest is now open on your map!',
      );
    }
  }, []);

  // Refresh boxes from Firestore
  const loadBoxes = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const list = await fetchActiveTreasureBoxes();
      setDbBoxes(list);
    } catch {
      // Fallback to starter preview boxes cleanly if none seeded yet
      setDbBoxes([]);
    }
  }, []);

  // Subscribe to Auth state and hydrate player data
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setIsMerchant(false);
        setDbBoxes([]);
        setClaimedIds(new Set());
        setVouchers([]);
        setPayouts([]);
        setLeaderboard([]);
        setLedger([]);
        setAlerts([]);
        setStreak(null);
        return;
      }

      try {
        const meta = pendingSignupRef.current;
        pendingSignupRef.current = null;
        const p = await ensurePlayerProfile(
          user.uid,
          meta?.displayName || user.displayName || user.email?.split('@')[0] || 'Explorer',
          meta?.city || city.name,
        );
        rememberAccount(user, p.displayName);
        setProfile(p);

        const adminByEmail = user.emailVerified && user.email === ADMIN_EMAIL;
        let adminDocExists = false;
        if (!adminByEmail) {
          try {
            const aSnap = await getDoc(doc(db, 'admins', user.uid));
            adminDocExists = aSnap.exists();
          } catch {
            adminDocExists = false;
          }
        }
        const computedAdmin = Boolean(adminByEmail || adminDocExists);
        setIsAdmin(computedAdmin);

        let computedMerchant = computedAdmin;
        if (!computedAdmin) {
          try {
            const m = await fetchMerchantRecord(user.uid);
            computedMerchant = Boolean(m?.active);
          } catch {
            computedMerchant = false;
          }
        }
        setIsMerchant(computedMerchant);

        const [boxesRes, claimedRes, vRes, payRes, lbRes, ldgRes, altRes, streakRes] = await Promise.all([
          fetchActiveTreasureBoxes().catch(() => []),
          fetchClaimedBoxIds(user.uid).catch(() => []),
          fetchMyVouchers(user.uid).catch(() => []),
          fetchMyPayouts(user.uid).catch(() => []),
          fetchLeaderboard().catch(() => []),
          fetchPlayerLedger(user.uid).catch(() => []),
          fetchMySecurityAlerts(user.uid).catch(() => []),
          fetchDailyStreak(user.uid).catch(() => null),
        ]);

        setDbBoxes(boxesRes);
        setClaimedIds(new Set(claimedRes));
        setVouchers(vRes);
        setPayouts(payRes);
        setLeaderboard(lbRes);
        setLedger(ldgRes);
        setAlerts(altRes);
        setStreak(streakRes);
      } catch (err) {
        console.error('Player hydration failed:', err);
        showToast('Could not finish loading profile. Check connection.');
      }
    });
    return () => unsub();
  }, []);

  // Merge live Firestore boxes with local city starter boxes so map always feels alive
  const activeBoxes = useMemo(() => {
    const cityLive = dbBoxes.filter((b) => b.city === city.name);
    if (cityLive.length > 0) return cityLive;
    return buildCityStarterBoxes(city, 'starter', true);
  }, [dbBoxes, city]);

  const currentStage = useMemo(() => {
    const s = profile?.stage ?? 1;
    return STAGES.find((x) => x.stage === s) || STAGES[0];
  }, [profile?.stage]);

  // Step counter buffer (debounced save >= 1.5s to stay gentle on Firestore writes)
  const pendingWalkRef = useRef({ steps: 0, km: 0 });
  const walkFlushTimerRef = useRef<number | null>(null);

  const flushWalkToDb = useCallback(async () => {
    const activeProfile = profileRef.current;
    if (!activeProfile || pendingWalkRef.current.steps === 0) return;
    const { steps, km } = pendingWalkRef.current;
    pendingWalkRef.current = { steps: 0, km: 0 };
    try {
      const updated = await syncWalkProgress(activeProfile, steps, km);
      setProfile((prev) => (prev ? { ...prev, ...updated } : prev));
    } catch {
      // silent retry on next walk
    }
  }, []);

  const handleStepMove = useCallback(
    (dLat: number, dLng: number) => {
      sfx.tap();
      setGpsMode('sim');
      setGpsMessage(null);
      setPlayerCoord((prev) => {
        const next: GeoCoord = {
          lat: Number((prev.lat + dLat).toFixed(6)),
          lng: Number((prev.lng + dLng).toFixed(6)),
          timestamp: Date.now(),
          isSimulated: true,
        };
        const distM = haversineMeters(prev.lat, prev.lng, next.lat, next.lng);
        const stepsAdded = Math.max(12, Math.round(distM / 0.72));
        pendingWalkRef.current.steps += stepsAdded;
        pendingWalkRef.current.km += distM / 1000;
        lastCoordRef.current = next;
        return next;
      });

      if (walkFlushTimerRef.current) window.clearTimeout(walkFlushTimerRef.current);
      walkFlushTimerRef.current = window.setTimeout(() => {
        void flushWalkToDb();
      }, 1600);
    },
    [flushWalkToDb],
  );

  const handleWalkTowardBox = useCallback(
    (box: TreasureBox) => {
      const dLat = box.lat - playerCoord.lat;
      const dLng = box.lng - playerCoord.lng;
      const dist = haversineMeters(playerCoord.lat, playerCoord.lng, box.lat, box.lng);
      if (dist <= 22) return;
      const stepFactor = Math.min(1, 28 / dist);
      handleStepMove(dLat * stepFactor, dLng * stepFactor);
    },
    [playerCoord.lat, playerCoord.lng, handleStepMove],
  );

  const handleRequestRealGps = () => {
    if (!navigator.geolocation) {
      setGpsMessage(lang === 'ur' ? 'Is browser mein GPS mojood nahi. Walk Sim use karein.' : 'Geolocation unavailable. Use Walk Sim controls.');
      return;
    }
    setGpsMessage(lang === 'ur' ? 'Live GPS location li ja rahi hai...' : 'Acquiring live GPS fix...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const next: GeoCoord = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: Date.now(),
          isSimulated: false,
        };
        const check = evaluateMovementSecurity(lastCoordRef.current, next);
        if (!check.ok && profile && check.alertType) {
          sfx.alert();
          setGpsMessage(check.reason || 'Anti-cheat GPS check blocked location jump.');
          const alt = await recordSecurityAlert({
            uid: profile.uid,
            currentFlags: profile.securityFlags,
            severity: 'warning',
            alertType: check.alertType,
            summary: check.reason || 'GPS anomaly detected.',
            incrementFlag: true,
          });
          setAlerts((prev) => [alt, ...prev]);
          setProfile((prev) => (prev ? { ...prev, securityFlags: prev.securityFlags + 1 } : prev));
          return;
        }
        lastCoordRef.current = next;
        setPlayerCoord(next);
        setGpsMode('real');
        setGpsMessage(`GPS locked (±${Math.round(pos.coords.accuracy)}m)`);
        window.setTimeout(() => setGpsMessage(null), 3000);
      },
      () => {
        setGpsMessage(
          lang === 'ur'
            ? 'GPS permission allow nahi hui. Indoor Walk Sim active hai.'
            : 'Location permission denied. Continuing in Walk Simulator mode.',
        );
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleChangeCity = (nextCity: CityPreset) => {
    setCity(nextCity);
    setSelectedBox(null);
    setGpsMode('sim');
    setGpsMessage(null);
    const nextCoord: GeoCoord = {
      lat: nextCity.lat,
      lng: nextCity.lng,
      timestamp: Date.now(),
      isSimulated: true,
    };
    lastCoordRef.current = nextCoord;
    setPlayerCoord(nextCoord);
  };

  const handleSignIn = (mode: 'signin' | 'signup' | 'switch' = 'signin') => {
    setAuthModalMode(mode);
  };

  const handleSendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      showToast(
        lang === 'ur'
          ? 'Verification link aap ke email par bhej diya gaya hai!'
          : 'Verification email sent. Check your inbox.',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send verification email.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast(lang === 'ur' ? 'Aap safely sign out ho gaye.' : 'Signed out safely.');
  };

  const handleConfirmClaim = async (opts: { riddleBonus: number; isBossWin: boolean }) => {
    if (!profile || !claimModal) throw new Error('Sign in required.');
    const res = await claimTreasureBoxAtomic({
      profile,
      box: claimModal.box,
      baseCoins: claimModal.box.coinReward,
      riddleBonus: opts.riddleBonus,
      isBossWin: opts.isBossWin,
      distanceMeters: claimModal.dist,
      gpsVerified: gpsMode === 'real' || claimModal.dist <= 35,
    });

    setClaimedIds((prev) => new Set([...prev, claimModal.box.id]));
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            coins: res.newBalance,
            boxesOpened: prev.boxesOpened + 1,
            riddlesSolved: prev.riddlesSolved + (opts.riddleBonus > 0 ? 1 : 0),
            bossWins: prev.bossWins + (opts.isBossWin ? 1 : 0),
            stage: res.newStage,
            energy: Math.max(0, prev.energy - 4),
            lastHash: res.entryHash,
          }
        : prev,
    );

    if (res.bonusVoucher) {
      setVouchers((prev) => [res.bonusVoucher!, ...prev]);
    }

    const [lbRes, ldgRes] = await Promise.all([
      fetchLeaderboard().catch(() => leaderboard),
      fetchPlayerLedger(profile.uid).catch(() => ledger),
    ]);
    setLeaderboard(lbRes);
    setLedger(ldgRes);

    return {
      coinsEarned: res.coinsEarned,
      entryHash: res.entryHash,
      bonusVoucherCode: res.bonusVoucher?.code,
    };
  };

  const handleTriggerSecurityEvent = async (
    alertType: 'GPS_TELEPORT' | 'BOT_TAP_ANOMALY' | 'SECURITY_DRILL',
    summary: string,
  ) => {
    if (!profile) return;
    sfx.alert();
    try {
      const alt = await recordSecurityAlert({
        uid: profile.uid,
        currentFlags: profile.securityFlags,
        severity: alertType === 'SECURITY_DRILL' ? 'info' : 'warning',
        alertType,
        summary,
        incrementFlag: alertType !== 'SECURITY_DRILL',
      });
      setAlerts((prev) => [alt, ...prev]);
      if (alertType !== 'SECURITY_DRILL') {
        setProfile((prev) => (prev ? { ...prev, securityFlags: prev.securityFlags + 1 } : prev));
      }
      showToast(summary);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log alert.');
    }
  };

  const handleRedeemVoucher = async (item: StoreItem): Promise<string> => {
    if (!profile) throw new Error('Sign in required.');
    const res = await redeemStoreVoucher(profile, item);
    setProfile((prev) => (prev ? { ...prev, coins: res.newBalance, lastHash: res.entryHash } : prev));
    setVouchers((prev) => [res.voucher, ...prev]);
    const [lbRes, ldgRes] = await Promise.all([
      fetchLeaderboard().catch(() => leaderboard),
      fetchPlayerLedger(profile.uid).catch(() => ledger),
    ]);
    setLeaderboard(lbRes);
    setLedger(ldgRes);
    sfx.coinClaim();
    return res.voucher.code;
  };

  const handleSubmitPayout = async (item: StoreItem, network: PayoutNetwork, recipientRef: string) => {
    if (!profile) throw new Error('Sign in required.');
    const res = await submitPayoutRequest({ profile, item, network, recipientRef });
    setProfile((prev) => (prev ? { ...prev, coins: res.newBalance, lastHash: res.entryHash } : prev));
    setPayouts((prev) => [res.request, ...prev]);
    const [lbRes, ldgRes] = await Promise.all([
      fetchLeaderboard().catch(() => leaderboard),
      fetchPlayerLedger(profile.uid).catch(() => ledger),
    ]);
    setLeaderboard(lbRes);
    setLedger(ldgRes);
    sfx.verify();
  };

  const handleJumpToRound = (round: RoundType) => {
    const match = activeBoxes.find((b) => b.roundType === round && !claimedIds.has(b.id)) || activeBoxes.find((b) => b.roundType === round);
    if (match) setSelectedBox(match);
    setActiveTab('map');
  };

  const handleClaimStreak = async (): Promise<number> => {
    if (!profile) throw new Error('Sign in required.');
    const res = await claimDailyStreakBonus(profile, streak);
    setStreak(res.record);
    setProfile((prev) =>
      prev ? { ...prev, coins: res.newBalance, lastHash: res.entryHash } : prev,
    );
    const [lbRes, ldgRes] = await Promise.all([
      fetchLeaderboard().catch(() => leaderboard),
      fetchPlayerLedger(profile.uid).catch(() => ledger),
    ]);
    setLeaderboard(lbRes);
    setLedger(ldgRes);
    return res.coinsEarned;
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const navItems: Array<{ id: NavTab; labelUr: string; labelEn: string; icon: typeof MapIcon }> = [
    { id: 'map', labelUr: 'Map', labelEn: 'Map', icon: MapIcon },
    { id: 'missions', labelUr: 'Missions', labelEn: 'Missions', icon: Target },
    { id: 'store', labelUr: 'Store', labelEn: 'Store', icon: Gift },
    { id: 'leaderboard', labelUr: 'Ranks', labelEn: 'Ranks', icon: Trophy },
    { id: 'profile', labelUr: 'Profile', labelEn: 'Profile', icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#0B1518] text-[#F4F1EA] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar Navigation */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-white/8 bg-[#0D191D] p-4 gap-6 sticky top-0 h-screen">
        <div className="px-2 pt-1">
          <div className="font-display text-2xl font-bold tracking-tight text-[#F4F1EA] whitespace-nowrap">
            Looto<span className="text-[#F0B429]">Gali</span>
          </div>
          <div className="text-xs text-[#94A8AD] mt-0.5">GPS Treasure & Rewards</div>
        </div>

        <nav className="flex flex-col gap-1 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#F0B429] text-[#0B1518]'
                    : 'text-[#94A8AD] hover:bg-white/6 hover:text-[#F4F1EA]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {lang === 'ur' ? item.labelUr : item.labelEn}
              </button>
            );
          })}

          {(isAdmin || isMerchant) && (
            <div className="pt-4 mt-4 border-t border-white/8 space-y-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAdmin(true)}
                  className="w-full h-10 px-3 rounded-xl flex items-center gap-3 text-xs font-semibold text-[#F0B429] hover:bg-[#F0B429]/10 whitespace-nowrap"
                >
                  <Wrench className="w-4 h-4 shrink-0" />
                  Admin Panel
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowMerchant(true)}
                className="w-full h-10 px-3 rounded-xl flex items-center gap-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10 whitespace-nowrap"
              >
                <Store className="w-4 h-4 shrink-0" />
                Shopkeeper Verifier
              </button>
            </div>
          )}
        </nav>

        <div className="p-3 rounded-xl bg-[#122126] border border-white/8 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            SHA-512 Vault
          </div>
          <p className="text-[11px] text-[#94A8AD] leading-snug">
            {lang === 'ur'
              ? 'Anti-cheat GPS + append-only ledger active.'
              : 'Anti-cheat GPS and append-only ledger active.'}
          </p>
        </div>
      </aside>

      {/* Main App Shell */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Bar (Avatar/Level · Coins · Energy/Steps) */}
        <header className="sticky top-0 z-40 h-14 px-4 lg:px-6 bg-[#0D191D]/92 backdrop-blur-md border-b border-white/8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="lg:hidden font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
              Looto<span className="text-[#F0B429]">Gali</span>
            </span>
            <div className="hidden sm:flex flex-col min-w-0">
              <span className="text-xs font-semibold text-[#F4F1EA] truncate">
                {profile ? profile.displayName : lang === 'ur' ? 'Mehman Khiladi' : 'Guest Explorer'}
              </span>
              <span className="text-[11px] text-[#94A8AD] truncate">
                Stage {profile?.stage ?? 1} · {lang === 'ur' ? currentStage.nameUr : currentStage.nameEn}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5 text-xs shrink-0">
            <div className="inline-flex items-center gap-1.5 font-mono font-bold text-[#F0B429] tabular-nums whitespace-nowrap">
              <Coins className="w-4 h-4 shrink-0" />
              {(profile?.coins ?? 0).toLocaleString()}
            </div>

            <div className="hidden md:inline-flex items-center gap-1.5 font-mono text-[#D6E0E3] tabular-nums whitespace-nowrap">
              <Footprints className="w-4 h-4 text-emerald-400 shrink-0" />
              {profile?.stepsToday ?? 0} · {profile?.energy ?? 100}%
            </div>

            <PWAInstallButton lang={lang} compact />

            <button
              type="button"
              onClick={() => setLang(lang === 'ur' ? 'en' : 'ur')}
              className="h-8 px-2.5 rounded-lg bg-white/6 hover:bg-white/10 text-[11px] font-semibold text-[#F4F1EA] whitespace-nowrap shrink-0"
            >
              {lang === 'ur' ? 'EN' : 'UR'}
            </button>

            {authReady && !firebaseUser ? (
              <button
                type="button"
                onClick={() => handleSignIn('signin')}
                className="h-8 px-3 rounded-lg bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] text-xs font-bold whitespace-nowrap shrink-0"
              >
                {lang === 'ur' ? 'Login' : 'Sign In'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSignIn('switch')}
                aria-label="Switch or manage account"
                className="h-8 px-2.5 rounded-lg bg-white/6 hover:bg-white/10 text-[11px] font-semibold text-[#F4F1EA] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Users className="w-3.5 h-3.5 text-[#F0B429]" />
                <span className="hidden sm:inline">{lang === 'ur' ? 'Account' : 'Account'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Clean Sign-In Hero Strip for New Visitors (technical subtitle removed) */}
        {authReady && !firebaseUser && activeTab === 'map' && (
          <div className="mx-4 lg:mx-6 mt-4 rounded-2xl overflow-hidden border border-white/10 relative min-h-[120px] flex items-center">
            <img
              src={ASSETS.heroCity}
              alt="LootoGali city treasure hunt vista"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B1518]/92 via-[#0B1518]/70 to-[#0B1518]/30" />
            <div className="relative z-10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
              <div className="max-w-xl">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F4F1EA] leading-tight">
                  {lang === 'ur'
                    ? 'Apne Shehar Ki Galiyon Mein Khazana Dhoondein'
                    : 'Hunt Hidden City Treasure & Claim Real Rewards'}
                </h1>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSignIn('signup')}
                  className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[#F4F1EA] font-semibold text-sm whitespace-nowrap shrink-0"
                >
                  {lang === 'ur' ? 'Create Account' : 'Create Account'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSignIn('signin')}
                  className="h-11 px-5 rounded-xl bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] font-bold text-sm whitespace-nowrap shrink-0"
                >
                  {lang === 'ur' ? 'Login Karein' : 'Sign In'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Offline Awareness Banner */}
        <OfflineIndicator lang={lang} />

        {/* Toast Feedback */}
        {toast && (
          <div className="mx-4 lg:mx-6 mt-3 px-4 py-2.5 rounded-xl bg-[#172C33] border border-[#F0B429]/35 text-xs font-medium text-[#F4F1EA]">
            {toast}
          </div>
        )}

        {/* Main Viewport Content */}
        <main className="flex-1 p-4 lg:p-6">
          {activeTab === 'map' && (
            <TreasureMapView
              lang={lang}
              city={city}
              onChangeCity={handleChangeCity}
              playerCoord={playerCoord}
              onStepMove={handleStepMove}
              onRequestRealGps={handleRequestRealGps}
              gpsMode={gpsMode}
              gpsMessage={gpsMessage}
              radarRadiusMeters={currentStage.radarMeters}
              boxes={activeBoxes}
              claimedIds={claimedIds}
              selectedBox={selectedBox}
              onSelectBox={setSelectedBox}
              onOpenClaim={(box, dist) => setClaimModal({ box, dist })}
              isSignedIn={Boolean(firebaseUser)}
              onRequireSignIn={() => void handleSignIn()}
              radarActive={radarActive}
              onTriggerRadar={() => {
                setRadarActive(true);
                window.setTimeout(() => setRadarActive(false), 2600);
              }}
              isAdminDropMode={isAdminDropMode}
              onAdminMapClick={(lat, lng) => {
                setPendingDropCoord({ lat, lng });
                setIsAdminDropMode(false);
                setShowAdmin(true);
              }}
              onWalkTowardBox={handleWalkTowardBox}
              onTriggerTeleportTest={() =>
                void handleTriggerSecurityEvent(
                  'GPS_TELEPORT',
                  'Anti-cheat blocked a simulated 180 km/h GPS spoof jump and recorded this alert.',
                )
              }
            />
          )}

          {activeTab === 'missions' && (
            <MissionsView
              lang={lang}
              profile={profile}
              streak={streak}
              isSignedIn={Boolean(firebaseUser)}
              onRequireSignIn={() => void handleSignIn()}
              onClaimStreak={handleClaimStreak}
              onJumpToRound={handleJumpToRound}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'store' && (
            <StoreView
              lang={lang}
              profile={profile}
              isSignedIn={Boolean(firebaseUser)}
              onRequireSignIn={() => void handleSignIn()}
              onRedeemVoucher={handleRedeemVoucher}
              onSubmitPayout={handleSubmitPayout}
            />
          )}

          {activeTab === 'leaderboard' && (
            <LeaderboardView
              lang={lang}
              entries={leaderboard}
              profile={profile}
              currentUid={profile?.uid}
              currentCity={city.name}
              isSignedIn={Boolean(firebaseUser)}
              onRequireSignIn={() => void handleSignIn()}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileWalletView
              lang={lang}
              profile={profile}
              userEmail={firebaseUser?.email ?? null}
              emailVerified={Boolean(firebaseUser?.emailVerified)}
              isAdmin={isAdmin}
              isMerchant={isMerchant}
              vouchers={vouchers}
              payouts={payouts}
              ledger={ledger}
              alerts={alerts}
              muted={muted}
              onToggleMute={handleToggleMute}
              onSignIn={() => handleSignIn('signin')}
              onSwitchAccount={() => handleSignIn('switch')}
              onSendVerificationEmail={handleSendVerification}
              onSignOut={() => void handleSignOut()}
              onOpenAdmin={() => setShowAdmin(true)}
              onOpenMerchant={() => setShowMerchant(true)}
              onRunSecurityDrill={() =>
                handleTriggerSecurityEvent(
                  'SECURITY_DRILL',
                  'Verified live SHA-512 hash chain and anti-cheat alert pipeline.',
                )
              }
              onUpdateDisplayName={async (name) => {
                if (!profile) return;
                await updatePlayerProfileMeta(profile.uid, name, profile.city);
                setProfile((prev) => (prev ? { ...prev, displayName: name } : prev));
                showToast('Display name updated.');
              }}
            />
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom 5-Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D191D]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center h-16 pb-safe">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                active ? 'text-[#F0B429]' : 'text-[#94A8AD]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold mt-0.5 leading-none">
                {lang === 'ur' ? item.labelUr : item.labelEn}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Box Claim Modal */}
      {claimModal && (
        <BoxClaimModal
          lang={lang}
          box={claimModal.box}
          distanceMeters={claimModal.dist}
          coinMultiplier={currentStage.coinMultiplier}
          onClose={() => setClaimModal(null)}
          onConfirmClaim={handleConfirmClaim}
          onWinComplete={({ coinsEarned, ...rest }) => {
            const boxTier = claimModal.box.tier;
            const durationSeconds =
              boxTier === 'vip'
                ? Math.max(20, adDurationSeconds)
                : boxTier === 'golden'
                  ? Math.max(15, adDurationSeconds)
                  : adDurationSeconds;
            setClaimModal(null);
            setAdModal({
              durationSeconds,
              coinsWon: coinsEarned,
              sponsorName: rest.sponsorName,
              bonusVoucherCode: rest.bonusVoucherCode,
            });
          }}
          onBotDetected={() =>
            void handleTriggerSecurityEvent(
              'BOT_TAP_ANOMALY',
              'Detected sub-45ms synthetic rapid-tap cadence in Mega Boss mini-game.',
            )
          }
        />
      )}

      {/* Post-Win 10-30s Sponsor Ad Player */}
      {adModal && (
        <RewardAdModal
          lang={lang}
          durationSeconds={adModal.durationSeconds}
          sponsorName={adModal.sponsorName}
          coinsWon={adModal.coinsWon}
          bonusVoucherCode={adModal.bonusVoucherCode}
          onComplete={() => setAdModal(null)}
        />
      )}

      {/* Official Auth Modal (Sign In / Create Account / Switch Account) */}
      {authModalMode && (
        <AuthModal
          lang={lang}
          initialMode={authModalMode}
          currentUser={firebaseUser}
          defaultCity={city}
          onClose={() => setAuthModalMode(null)}
          onPrepareSignupMeta={(meta) => {
            pendingSignupRef.current = meta;
          }}
          onCitySelected={handleChangeCity}
          onSuccessToast={showToast}
        />
      )}

      {/* Admin Panel Modal */}
      {showAdmin && firebaseUser && isAdmin && (
        <AdminPanelModal
          lang={lang}
          adminUid={firebaseUser.uid}
          city={city}
          pendingDropCoord={pendingDropCoord}
          adDurationSeconds={adDurationSeconds}
          onChangeAdDuration={(secs) => {
            setAdDurationSeconds(secs);
            try {
              window.localStorage.setItem('lootogali_ad_duration', String(secs));
            } catch {
              // ignore
            }
          }}
          onClearDropCoord={() => setPendingDropCoord(null)}
          onStartMapDropMode={() => {
            setShowAdmin(false);
            setActiveTab('map');
            setIsAdminDropMode(true);
            showToast('Click anywhere on the map to place your new treasure box.');
          }}
          onBoxesMutated={loadBoxes}
          onClose={() => setShowAdmin(false)}
        />
      )}

      {/* Merchant Verifier Modal */}
      {showMerchant && firebaseUser && (isMerchant || isAdmin) && (
        <MerchantVerifierModal
          lang={lang}
          verifierUid={firebaseUser.uid}
          isAdmin={isAdmin}
          onClose={() => setShowMerchant(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LootoGaliApp />
    </ErrorBoundary>
  );
}
