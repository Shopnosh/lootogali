import { useState } from 'react';
import { Bell, BellRing, CheckCircle2, Compass, Crown, HelpCircle, Lock, Zap } from 'lucide-react';
import { STAGES } from '../constants';
import {
  isBossAlertsEnabled,
  isMegaBossWindowNow,
  requestBossNotificationPermission,
  sendLocalBossNotification,
  setBossAlertsEnabled,
} from '../lib/notifications';
import type { DailyStreakRecord, Language, PlayerProfile, RoundType } from '../types';
import { DailyStreakCard } from './DailyStreakCard';

interface MissionsViewProps {
  lang: Language;
  profile: PlayerProfile | null;
  streak: DailyStreakRecord | null;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onClaimStreak: () => Promise<number>;
  onJumpToRound: (round: RoundType) => void;
  onShowToast: (msg: string) => void;
}

export function MissionsView({
  lang,
  profile,
  streak,
  isSignedIn,
  onRequireSignIn,
  onClaimStreak,
  onJumpToRound,
  onShowToast,
}: MissionsViewProps) {
  const [alertsOn, setAlertsOn] = useState(isBossAlertsEnabled());
  const bossLive = isMegaBossWindowNow();

  const handleToggleAlerts = async () => {
    if (alertsOn) {
      setBossAlertsEnabled(false);
      setAlertsOn(false);
      onShowToast(lang === 'ur' ? 'Mega Boss alerts band kar diye gaye.' : 'Mega Boss reminders turned off.');
      return;
    }
    const perm = await requestBossNotificationPermission();
    if (perm === 'granted') {
      setAlertsOn(true);
      sendLocalBossNotification(
        'LootoGali Mega Boss',
        lang === 'ur'
          ? 'Rozana sham 5 se 9 baje Mega Boss chest open hota hai!'
          : 'Daily 5 PM - 9 PM Mega Boss reminders are now active!',
      );
      onShowToast(lang === 'ur' ? 'Push Notifications chalu ho gaye!' : 'Push notifications enabled!');
    } else if (perm === 'unsupported') {
      onShowToast(
        lang === 'ur'
          ? 'Is browser mein push notifications support nahi — app home screen par install karein.'
          : 'Browser notifications unavailable here. Install PWA on your phone.',
      );
    } else {
      onShowToast(
        lang === 'ur'
          ? 'Notification permission deny hui. Browser settings mein allow karein.'
          : 'Notification permission denied. Enable it in browser settings.',
      );
    }
  };
  const boxes = profile?.boxesOpened ?? 0;
  const invites = profile?.invitesCount ?? 0;
  const distKm = profile?.distanceKm ?? 0;
  const bossWins = profile?.bossWins ?? 0;
  const riddlesSolved = profile?.riddlesSolved ?? 0;
  const currentStage = profile?.stage ?? 1;

  const dailyRounds: Array<{
    round: RoundType;
    label: string;
    title: string;
    desc: string;
    progress: string;
    done: boolean;
    icon: typeof Compass;
    reward: string;
  }> = [
    {
      round: 'warmup',
      label: lang === 'ur' ? 'Round 1' : 'Round 1',
      title: lang === 'ur' ? 'Subah Ki Walk' : 'Morning Warmup',
      desc:
        lang === 'ur'
          ? 'Ghar ke 200m ke andar 2 aasan bronze boxes bina kisi puzzle ke kholein.'
          : 'Open 2 nearby bronze street chests with instant zero-puzzle unlock.',
      progress: `${Math.min(boxes, 2)} / 2`,
      done: boxes >= 2,
      icon: Compass,
      reward: '20–30 Coins / box',
    },
    {
      round: 'riddle',
      label: lang === 'ur' ? 'Round 2' : 'Round 2',
      title: lang === 'ur' ? 'Paheli Challenge' : 'Riddle Challenge',
      desc:
        lang === 'ur'
          ? 'Park ya market ke qareeb 10 second ki Urdu/English paheli hal karein.'
          : 'Solve a quick bilingual riddle near a landmark to claim bonus gold.',
      progress: `${Math.min(riddlesSolved, 1)} / 1`,
      done: riddlesSolved >= 1,
      icon: HelpCircle,
      reward: '90–200 Coins + Bonus',
    },
    {
      round: 'boss',
      label: lang === 'ur' ? 'Round 3' : 'Round 3',
      title: lang === 'ur' ? 'Mega Boss Treasure' : 'Evening Mega Boss',
      desc:
        lang === 'ur'
          ? 'Sham 5 se 9 baje (ya live raid) lock-break tap game khel kar sab se bara inaam jeetein.'
          : 'Break the vault lock in the rapid-tap raid protected by anti-bot cadence checks.',
      progress: `${Math.min(bossWins, 1)} / 1`,
      done: bossWins >= 1,
      icon: Zap,
      reward: '250 Coins + VIP Ticket',
    },
  ];

  return (
    <div className="space-y-8 pb-8">
      {/* 7-Day Daily Check-In Streak Bonus */}
      <DailyStreakCard
        lang={lang}
        streak={streak}
        isSignedIn={isSignedIn}
        onRequireSignIn={onRequireSignIn}
        onClaimStreak={onClaimStreak}
      />

      {/* Push Notifications Bar (5PM–9PM Mega Boss Window) */}
      <div className="rounded-2xl bg-[#122126] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${alertsOn ? 'bg-emerald-500/15 text-emerald-300' : 'bg-[#F0B429]/12 text-[#F0B429]'}`}>
            {alertsOn ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#F4F1EA] flex items-center gap-2">
              {lang === 'ur' ? 'Mega Boss Alerts (5 PM – 9 PM)' : 'Mega Boss Push Alerts (5 PM – 9 PM)'}
              {bossLive && <span className="text-[10px] font-mono text-emerald-300">LIVE</span>}
            </div>
            <p className="text-xs text-[#94A8AD] truncate">
              {lang === 'ur'
                ? 'Sham ke baray khazane khulte hi notification payein.'
                : 'Get alerted the moment the evening boss vault unlocks.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleToggleAlerts()}
          className={`h-10 px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
            alertsOn
              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
              : 'bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518]'
          }`}
        >
          {alertsOn
            ? lang === 'ur'
              ? 'Alerts ON'
              : 'Alerts Enabled'
            : lang === 'ur'
              ? 'Alert Chalu Karein'
              : 'Enable Alerts'}
        </button>
      </div>

      {/* Daily 3 Rounds */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F4F1EA]">
              {lang === 'ur' ? 'Rozana Ke 3 Rounds' : 'Daily Three Rounds'}
            </h2>
            <p className="text-sm text-[#94A8AD]">
              {lang === 'ur'
                ? 'Har roz morning walk, paheli aur evening mega boss se extra coins kamayein.'
                : 'Complete the daily warmup, riddle round, and boss raid to level up faster.'}
            </p>
          </div>
          <span className="text-xs font-mono text-[#94A8AD] tabular-nums">
            {dailyRounds.filter((r) => r.done).length} / 3 {lang === 'ur' ? 'mukammal' : 'completed'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {dailyRounds.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.round}
                className="rounded-2xl bg-[#122126] border border-white/10 p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F0B429]/12 text-[#F0B429] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono text-[#94A8AD] tabular-nums">{item.progress}</span>
                </div>
                <div className="space-y-1 flex-1">
                  <div className="text-xs text-[#F0B429] font-medium">{item.label} · {item.reward}</div>
                  <h3 className="font-display text-lg font-bold text-[#F4F1EA]">{item.title}</h3>
                  <p className="text-xs text-[#94A8AD] leading-relaxed">{item.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToRound(item.round)}
                  className={`h-10 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                    item.done
                      ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-[#F0B429] text-[#0B1518] hover:bg-[#F5C54E]'
                  }`}
                >
                  {item.done
                    ? lang === 'ur'
                      ? 'Dobara Khelein'
                      : 'Play Again'
                    : lang === 'ur'
                      ? 'Map Par Jayein'
                      : 'Locate on Map'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5 Big Stages Ladder */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F4F1EA]">
              {lang === 'ur' ? '5 Baray Stages (Rank Progression)' : 'Five Rank Stages'}
            </h2>
            <p className="text-sm text-[#94A8AD]">
              {lang === 'ur'
                ? 'Zyada boxes, walks aur invites se radar range aur double coins unlock karein.'
                : 'Unlock wider radar scans, VIP cafe deals, and a 2x sovereign coin multiplier.'}
            </p>
          </div>
          <span className="text-xs font-mono text-[#F0B429] tabular-nums">
            Stage {currentStage} / 5
          </span>
        </div>

        <div className="rounded-2xl bg-[#122126] border border-white/10 divide-y divide-white/8 overflow-hidden">
          {STAGES.map((s) => {
            const unlocked = currentStage >= s.stage;
            const pctBoxes = s.reqBoxes > 0 ? Math.min(100, Math.round((boxes / s.reqBoxes) * 100)) : 100;
            const pctDist = s.reqDistanceKm > 0 ? Math.min(100, Math.round((distKm / s.reqDistanceKm) * 100)) : 100;
            const pctInv = s.reqInvites > 0 ? Math.min(100, Math.round((invites / s.reqInvites) * 100)) : 100;
            const overallPct = unlocked ? 100 : Math.round((pctBoxes + pctDist + pctInv) / 3);

            return (
              <div
                key={s.stage}
                className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 ${
                  currentStage === s.stage ? 'bg-[#172C33]' : ''
                }`}
              >
                <div className="flex items-center gap-3.5 sm:w-64 shrink-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      unlocked
                        ? 'bg-[#F0B429]/15 text-[#F0B429]'
                        : 'bg-white/6 text-[#94A8AD]'
                    }`}
                  >
                    {s.stage === 5 ? (
                      <Crown className="w-5 h-5" />
                    ) : unlocked ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-[#94A8AD]">
                      Stage {s.stage} · {s.radarMeters >= 1000 ? `${s.radarMeters / 1000} km` : `${s.radarMeters} m`} Radar
                    </div>
                    <div className="font-display font-bold text-[#F4F1EA] truncate">
                      {lang === 'ur' ? s.nameUr : s.nameEn}
                    </div>
                  </div>
                </div>

                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="text-xs text-[#D6E0E3]">
                    {lang === 'ur' ? s.perkUr : s.perkEn}
                  </div>
                  <div className="text-xs text-[#94A8AD]">
                    {lang === 'ur' ? s.requirementUr : s.requirementEn}
                    {s.coinMultiplier > 1 && ` · ${s.coinMultiplier}x Coins`}
                  </div>
                  <div className="h-1.5 rounded-full bg-white/8 overflow-hidden max-w-md">
                    <div
                      className={`h-full transition-all duration-300 ${unlocked ? 'bg-emerald-400' : 'bg-[#F0B429]'}`}
                      style={{ width: `${overallPct}%` }}
                    />
                  </div>
                </div>

                <div className="text-xs font-mono text-[#94A8AD] sm:text-right shrink-0 tabular-nums">
                  {unlocked
                    ? lang === 'ur'
                      ? 'Unlocked'
                      : 'Unlocked'
                    : `${overallPct}%`}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
