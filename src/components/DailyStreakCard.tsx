import { useState } from 'react';
import { CalendarCheck, Check, Flame, Gift } from 'lucide-react';
import { STREAK_REWARDS } from '../constants';
import { sfx } from '../lib/audioFx';
import type { DailyStreakRecord, Language } from '../types';

interface DailyStreakCardProps {
  lang: Language;
  streak: DailyStreakRecord | null;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onClaimStreak: () => Promise<number>;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function DailyStreakCard({
  lang,
  streak,
  isSignedIn,
  onRequireSignIn,
  onClaimStreak,
}: DailyStreakCardProps) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const today = getTodayIso();
  const claimedToday = Boolean(streak && streak.lastCheckInDay === today);
  const activeDay = streak?.streakDays ?? 0;

  const handleClaim = async () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const bonus = await onClaimStreak();
      sfx.coinClaim();
      setMsg({
        ok: true,
        text:
          lang === 'ur'
            ? `Mubarak! +${bonus} Coins aap ke wallet mein shamil ho gaye.`
            : `Daily streak claimed! +${bonus} Coins added to your wallet.`,
      });
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to claim today.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl bg-[#122126] border border-white/10 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-[#F0B429] flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#F4F1EA]">
              {lang === 'ur' ? '7-Day Check-In Streak Bonus' : '7-Day Daily Check-In Streak'}
            </h3>
            <p className="text-xs text-[#94A8AD]">
              {lang === 'ur'
                ? 'Rozana check-in karein — Day 7 par 200 Coins jackpot!'
                : 'Log in every day to grow your streak up to the 200-coin jackpot.'}
            </p>
          </div>
        </div>
        <div className="text-right font-mono text-xs text-[#F0B429] tabular-nums">
          {activeDay} / 7 {lang === 'ur' ? 'din' : 'days'}
        </div>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
        {STREAK_REWARDS.map((r) => {
          const isDone = claimedToday ? r.day <= activeDay : r.day <= activeDay && streak?.lastCheckInDay !== today && activeDay < 7;
          const isNext = !claimedToday && r.day === (activeDay >= 7 ? 1 : activeDay + 1);
          return (
            <div
              key={r.day}
              className={`rounded-xl p-2.5 text-center border transition-colors ${
                isDone
                  ? 'bg-emerald-500/15 border-emerald-400/35'
                  : isNext
                    ? 'bg-[#F0B429]/15 border-[#F0B429]/60'
                    : 'bg-[#0B1518] border-white/8'
              }`}
            >
              <div className="text-[10px] font-semibold text-[#94A8AD]">
                {r.day === 7 ? 'D7 ★' : `D${r.day}`}
              </div>
              <div className="mt-1 flex items-center justify-center">
                {isDone ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : r.day === 7 ? (
                  <Gift className="w-4 h-4 text-[#F0B429]" />
                ) : (
                  <CalendarCheck className={`w-4 h-4 ${isNext ? 'text-[#F0B429]' : 'text-[#94A8AD]'}`} />
                )}
              </div>
              <div className={`mt-1 font-mono text-xs font-bold tabular-nums ${isDone ? 'text-emerald-300' : 'text-[#F0B429]'}`}>
                +{r.coins}
              </div>
            </div>
          );
        })}
      </div>

      {msg && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
            msg.ok
              ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200'
              : 'bg-red-500/12 border-red-400/30 text-red-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      <button
        type="button"
        disabled={busy || (isSignedIn && claimedToday)}
        onClick={() => void handleClaim()}
        className={`w-full sm:w-auto h-11 px-5 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors ${
          claimedToday && isSignedIn
            ? 'bg-white/8 text-[#94A8AD] cursor-not-allowed'
            : 'bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518]'
        }`}
      >
        {busy
          ? lang === 'ur'
            ? 'Claim ho raha hai...'
            : 'Claiming...'
          : !isSignedIn
            ? lang === 'ur'
              ? 'Streak Bonus ke liye Sign In'
              : 'Sign In to Claim Streak'
            : claimedToday
              ? lang === 'ur'
                ? 'Aaj ka Bonus Le Liya — Kal Wapas Aayein!'
                : 'Claimed Today — Come Back Tomorrow'
              : lang === 'ur'
                ? 'Aaj Ka Check-In Bonus Lein'
                : 'Claim Daily Check-In Bonus'}
      </button>
    </section>
  );
}
