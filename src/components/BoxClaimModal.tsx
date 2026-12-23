import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, HelpCircle, Play, ShieldAlert, ShieldCheck, X, Zap } from 'lucide-react';
import { RIDDLES } from '../constants';
import { detectBotTapPattern } from '../lib/antiCheat';
import { sfx } from '../lib/audioFx';
import type { Language, TreasureBox } from '../types';
import { ChestImage } from './ChestImage';

interface BoxClaimModalProps {
  lang: Language;
  box: TreasureBox;
  distanceMeters: number;
  coinMultiplier: number;
  onClose: () => void;
  onConfirmClaim: (opts: {
    riddleBonus: number;
    isBossWin: boolean;
  }) => Promise<{ coinsEarned: number; entryHash: string; bonusVoucherCode?: string }>;
  onWinComplete: (info: { coinsEarned: number; bonusVoucherCode?: string; sponsorName: string }) => void;
  onBotDetected: () => void;
}

export function BoxClaimModal({
  lang,
  box,
  distanceMeters,
  coinMultiplier,
  onClose,
  onConfirmClaim,
  onWinComplete,
  onBotDetected,
}: BoxClaimModalProps) {
  const [stage, setStage] = useState<'challenge' | 'claiming' | 'success'>('challenge');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{ coinsEarned: number; entryHash: string; bonusVoucherCode?: string } | null>(null);

  // Round 2: Riddle or 5s sponsor spotlight
  const [riddleIdx] = useState(() => Math.floor(Math.random() * RIDDLES.length));
  const riddle = RIDDLES[riddleIdx];
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [riddleTimeLeft, setRiddleTimeLeft] = useState(12);
  const [sponsorTimer, setSponsorTimer] = useState<number | null>(null);

  // Round 3: Mega Boss rapid tap lock-breaker
  const TARGET_TAPS = 12;
  const [taps, setTaps] = useState(0);
  const [bossTimeLeft, setBossTimeLeft] = useState(10);
  const [botWarn, setBotWarn] = useState(false);
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    if (stage !== 'challenge') return;
    if (box.roundType === 'riddle' && sponsorTimer === null) {
      const id = window.setInterval(() => {
        setRiddleTimeLeft((t) => (t > 0 ? t - 1 : 0));
      }, 1000);
      return () => window.clearInterval(id);
    }
    if (sponsorTimer !== null && sponsorTimer > 0) {
      const id = window.setTimeout(() => setSponsorTimer(sponsorTimer - 1), 1000);
      return () => window.clearTimeout(id);
    }
    if (box.roundType === 'boss' && taps > 0 && taps < TARGET_TAPS && bossTimeLeft > 0) {
      const id = window.setTimeout(() => setBossTimeLeft((t) => t - 1), 1000);
      return () => window.clearTimeout(id);
    }
  }, [box.roundType, stage, sponsorTimer, taps, bossTimeLeft]);

  const executeClaim = async (riddleBonus: number, isBossWin: boolean) => {
    setErrorMsg(null);
    setStage('claiming');
    try {
      const res = await onConfirmClaim({ riddleBonus, isBossWin });
      sfx.coinClaim();
      setResult(res);
      setStage('success');
    } catch (err) {
      setStage('challenge');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify claim.');
    }
  };

  const handleRiddleAnswer = (optIdx: number) => {
    setSelectedOpt(optIdx);
    sfx.tap();
    if (optIdx === riddle.answerIndex) {
      void executeClaim(riddle.bonusCoins, false);
    } else {
      setErrorMsg(
        lang === 'ur'
          ? 'Ghalat jawab! Dobara koshish karein ya sponsor preview se kholein.'
          : 'Not quite — try another answer or watch the short sponsor preview.',
      );
    }
  };

  const handleBossTap = () => {
    const now = performance.now();
    const times = tapTimesRef.current;
    if (times.length > 0) {
      const intervals = times.slice(1).map((t, i) => t - times[i]);
      intervals.push(now - times[times.length - 1]);
      if (detectBotTapPattern(intervals)) {
        sfx.alert();
        setBotWarn(true);
        onBotDetected();
        return;
      }
    }
    times.push(now);
    sfx.tap();
    const next = taps + 1;
    setTaps(next);
    if (next >= TARGET_TAPS) {
      void executeClaim(0, true);
    }
  };

  const projectedCoins = Math.round(
    (box.coinReward + (box.roundType === 'riddle' ? riddle.bonusCoins : 0)) * coinMultiplier,
  );

  return (
    <div className="fixed inset-0 z-[1000] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-[#122126] border border-white/12 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
          <div className="flex items-center gap-3 min-w-0">
            <ChestImage tier={box.tier} className="w-11 h-11" />
            <div className="min-w-0">
              <div className="text-xs text-[#F0B429] font-medium">
                {box.roundType === 'warmup'
                  ? lang === 'ur'
                    ? 'Round 1 · Subah Ki Walk'
                    : 'Round 1 · Morning Warmup'
                  : box.roundType === 'riddle'
                    ? lang === 'ur'
                      ? 'Round 2 · Paheli Challenge'
                      : 'Round 2 · Riddle Challenge'
                    : lang === 'ur'
                      ? 'Round 3 · Mega Boss Vault'
                      : 'Round 3 · Mega Boss Vault'}
              </div>
              <h3 className="font-display font-bold text-base truncate text-[#F4F1EA]">{box.title}</h3>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-white/8 flex items-center justify-center text-[#94A8AD]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {stage === 'claiming' && (
            <div className="py-10 text-center space-y-3">
              <div className="w-10 h-10 rounded-full border-2 border-[#F0B429] border-t-transparent animate-spin mx-auto" />
              <p className="text-sm text-[#94A8AD]">
                {lang === 'ur'
                  ? 'SHA-512 hash chain seal banaya ja raha hai...'
                  : 'Sealing reward onto your SHA-512 hash-chained ledger...'}
              </p>
            </div>
          )}

          {stage === 'success' && result && (
            <div className="py-4 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h4 className="font-display text-2xl font-bold text-[#F0B429] tabular-nums">
                  +{result.coinsEarned} Coins
                </h4>
                <p className="text-xs text-[#94A8AD] mt-1">
                  {lang === 'ur'
                    ? 'Aap ka khazana mehfooz tareeqe se wallet mein save ho gaya.'
                    : 'Verified distance and cryptographically chained to your wallet.'}
                </p>
              </div>
              {result.bonusVoucherCode && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-center">
                  <div className="text-[11px] text-emerald-300 font-medium">
                    {lang === 'ur' ? 'Bonus VIP Voucher Unlocked' : 'Bonus Sponsor Voucher Unlocked'}
                  </div>
                  <div className="font-mono text-lg font-bold text-[#F4F1EA] mt-0.5 tracking-wider">
                    {result.bonusVoucherCode}
                  </div>
                </div>
              )}
              <div className="p-3 rounded-xl bg-[#0B1518] border border-white/8 text-left">
                <div className="text-[11px] text-[#94A8AD] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  SHA-512 Integrity Seal
                </div>
                <div className="font-mono text-[11px] text-emerald-300/90 break-all mt-1">
                  {result.entryHash.slice(0, 48)}...
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onWinComplete({
                    coinsEarned: result.coinsEarned,
                    bonusVoucherCode: result.bonusVoucherCode,
                    sponsorName: box.sponsorName,
                  })
                }
                className="w-full h-11 rounded-xl bg-[#F0B429] text-[#0B1518] font-bold text-sm hover:bg-[#F5C54E]"
              >
                {lang === 'ur' ? 'Sponsor Ad Dekhein & Continue Karein' : 'Continue (Sponsor Ad)'}
              </button>
            </div>
          )}

          {stage === 'challenge' && (
            <>
              <div className="flex items-center justify-between text-xs text-[#94A8AD]">
                <span>GPS Distance: {Math.round(distanceMeters)}m</span>
                <span className="font-mono text-[#F0B429]">
                  {lang === 'ur' ? 'Mumkina Inaam:' : 'Est. Reward:'} {projectedCoins} Coins
                </span>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/30 text-xs text-amber-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {box.roundType === 'warmup' && (
                <div className="space-y-4">
                  <p className="text-sm text-[#D6E0E3]">
                    {lang === 'ur'
                      ? 'Aap 35 meter range mein pohanch gaye hain. Bina kisi puzzle ke seedha apna bronze box kholein!'
                      : 'You are inside the verified 35m GPS zone. Pop this warmup chest instantly with no puzzle required.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void executeClaim(0, false)}
                    className="w-full h-12 rounded-xl bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] font-bold text-sm"
                  >
                    {lang === 'ur' ? `Box Kholein (+${Math.round(box.coinReward * coinMultiplier)} Coins)` : `Claim Chest (+${Math.round(box.coinReward * coinMultiplier)} Coins)`}
                  </button>
                </div>
              )}

              {box.roundType === 'riddle' && (
                <div className="space-y-4">
                  {sponsorTimer === null ? (
                    <>
                      <div className="p-4 rounded-xl bg-[#0B1518] border border-white/8 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#F0B429] font-semibold inline-flex items-center gap-1.5">
                            <HelpCircle className="w-3.5 h-3.5" />
                            {lang === 'ur' ? `Paheli (+${riddle.bonusCoins} Bonus)` : `Riddle (+${riddle.bonusCoins} Bonus)`}
                          </span>
                          <span className="font-mono text-[#94A8AD] tabular-nums">{riddleTimeLeft}s</span>
                        </div>
                        <p className="text-sm text-[#F4F1EA] leading-relaxed">
                          {lang === 'ur' ? riddle.questionUr : riddle.questionEn}
                        </p>
                      </div>

                      <div className="space-y-2">
                        {(lang === 'ur' ? riddle.optionsUr : riddle.optionsEn).map((opt, idx) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleRiddleAnswer(idx)}
                            className={`w-full h-11 px-4 rounded-xl border text-left text-sm font-medium transition-colors ${
                              selectedOpt === idx && idx !== riddle.answerIndex
                                ? 'bg-red-500/15 border-red-400/40 text-red-200'
                                : 'bg-[#172B31] border-white/8 hover:border-[#F0B429]/60 text-[#F4F1EA]'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSponsorTimer(5)}
                        className="w-full h-10 rounded-xl border border-white/12 text-xs font-semibold text-[#94A8AD] hover:text-[#F4F1EA] hover:bg-white/5 inline-flex items-center justify-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {lang === 'ur' ? 'Ya 5s Sponsor Preview dekhein' : 'Or watch 5s sponsor preview'}
                      </button>
                    </>
                  ) : (
                    <div className="p-6 rounded-xl bg-[#0B1518] border border-white/10 text-center space-y-4">
                      <div className="text-xs text-[#F0B429] font-semibold">
                        {box.sponsorName || 'LootoGali Partner Spotlight'}
                      </div>
                      <p className="text-sm text-[#D6E0E3]">
                        {sponsorTimer > 0
                          ? lang === 'ur'
                            ? `Reward unlock ho raha hai... ${sponsorTimer}s baqi`
                            : `Unlocking reward after sponsor preview... ${sponsorTimer}s`
                          : lang === 'ur'
                            ? 'Tayyar! Ab apna box kholein.'
                            : 'Preview complete. Ready to claim.'}
                      </p>
                      <button
                        type="button"
                        disabled={sponsorTimer > 0}
                        onClick={() => void executeClaim(0, false)}
                        className="w-full h-11 rounded-xl bg-[#F0B429] disabled:opacity-40 text-[#0B1518] font-bold text-sm"
                      >
                        {sponsorTimer > 0
                          ? `${sponsorTimer}s...`
                          : lang === 'ur'
                            ? 'Claim Box Coins'
                            : 'Claim Box Coins'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {box.roundType === 'boss' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#0B1518] border border-white/8 text-center space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#94A8AD]">
                      <span className="inline-flex items-center gap-1 text-[#F0B429] font-semibold">
                        <Zap className="w-3.5 h-3.5" />
                        {lang === 'ur' ? 'Lock Todne Ke Liye Tap Karein' : 'Tap to Break Vault Lock'}
                      </span>
                      <span className="font-mono tabular-nums">{bossTimeLeft}s</span>
                    </div>
                    <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#F0B429] transition-all duration-100"
                        style={{ width: `${Math.min(100, (taps / TARGET_TAPS) * 100)}%` }}
                      />
                    </div>
                    <div className="font-mono text-2xl font-bold text-[#F4F1EA] tabular-nums">
                      {taps} / {TARGET_TAPS}
                    </div>
                    {botWarn && (
                      <div className="text-xs text-red-300 bg-red-500/15 border border-red-400/30 rounded-lg p-2">
                        {lang === 'ur'
                          ? 'Anti-bot alert: auto-clicker speed detect hui. Security log update ho gaya.'
                          : 'Bot macro cadence detected. Claim paused and flagged in security alerts.'}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={botWarn}
                    onClick={handleBossTap}
                    className="w-full h-14 rounded-2xl bg-[#F0B429] hover:bg-[#F5C54E] active:scale-[0.96] disabled:opacity-40 text-[#0B1518] font-display font-bold text-lg transition-transform select-none"
                  >
                    {lang === 'ur' ? 'TAP! LOCK TODEIN' : 'TAP TO UNLOCK'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
