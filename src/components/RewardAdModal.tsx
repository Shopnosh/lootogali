import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Play, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { ASSETS } from '../constants';
import { sfx } from '../lib/audioFx';
import type { Language } from '../types';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface RewardAdModalProps {
  lang: Language;
  durationSeconds: number;
  sponsorName: string;
  coinsWon: number;
  bonusVoucherCode?: string;
  onComplete: () => void;
}

const SPONSOR_SLIDES = [
  {
    brand: 'Chai Chowk Partner Cafe',
    headlineUr: 'Garam Karak Chai — Rs. 0 Mein',
    headlineEn: 'Fresh Artisan Chai — Zero Cost',
    bodyUr: 'Apne LootoGali voucher code ko qareebi partner cafe par dikhayein aur free chai enjoy karein.',
    bodyEn: 'Present your single-use LootoGali code at participating neighborhood cafes.',
    image: ASSETS.goldenChest,
  },
  {
    brand: 'Corner Grill & Fries',
    headlineUr: 'VIP Zinger Burger Deals Har Sham',
    headlineEn: 'Daily Evening VIP Meal Drops',
    bodyUr: 'Shaam 5 se 9 baje Mega Boss chest jeetein aur VIP food vouchers unlock karein.',
    bodyEn: 'Beat the evening Mega Boss vault to unlock instant partner dining rewards.',
    image: ASSETS.vipChest,
  },
  {
    brand: 'LootoGali Telecom Rewards',
    headlineUr: 'Rozana Walk Se Free Mobile Load',
    headlineEn: 'Walk Daily for Prepaid Top-Ups',
    bodyUr: 'Coins jama karein aur Free Store se seedha Jazz, Zong, Telenor ya EasyPaisa request bhejein.',
    bodyEn: 'Convert earned treasure coins into mobile balance or digital gift cards.',
    image: ASSETS.heroCity,
  },
];

const ADSENSE_CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined)?.trim() || '';
const ADSENSE_SLOT = (import.meta.env.VITE_ADSENSE_REWARD_SLOT as string | undefined)?.trim() || '';

export function RewardAdModal({
  lang,
  durationSeconds,
  sponsorName,
  coinsWon,
  bonusVoucherCode,
  onComplete,
}: RewardAdModalProps) {
  const safeDuration = Math.max(10, Math.min(30, Math.round(durationSeconds)));
  const [remaining, setRemaining] = useState(safeDuration);
  const [adMuted, setAdMuted] = useState(false);
  const hasRealAdUnit = Boolean(ADSENSE_CLIENT && ADSENSE_SLOT);
  const adPushedRef = useRef(false);

  const slideIdx = Math.floor((safeDuration - remaining) / 6) % SPONSOR_SLIDES.length;
  const slide = SPONSOR_SLIDES[slideIdx];
  const progressPct = Math.round(((safeDuration - remaining) / safeDuration) * 100);
  const done = remaining <= 0;

  // Dynamically inject Google AdSense script only when real IDs are provided via env
  useEffect(() => {
    if (!hasRealAdUnit || adPushedRef.current) return;
    const scriptId = 'lootogali-adsense-script';
    const pushSlot = () => {
      try {
        if (!adPushedRef.current) {
          (window.adsbygoogle = window.adsbygoogle || []).push({});
          adPushedRef.current = true;
        }
      } catch {
        // gracefully keep sponsor fallback visible
      }
    };

    const existing = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!existing) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CLIENT)}`;
      script.onload = pushSlot;
      document.head.appendChild(script);
    } else {
      pushSlot();
    }
  }, [hasRealAdUnit]);

  useEffect(() => {
    if (remaining <= 0) {
      sfx.verify();
      return;
    }
    const timer = window.setTimeout(() => {
      setRemaining((r) => r - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  return (
    <div
      className="fixed inset-0 z-[1200] bg-[#070E10]/95 backdrop-blur-md flex items-center justify-center p-4"
      data-ad-slot={ADSENSE_SLOT || 'lootogali-post-win-interstitial'}
      data-ad-client={ADSENSE_CLIENT || 'sponsor-preview'}
      data-ad-duration={safeDuration}
    >
      <div className="w-full max-w-lg rounded-3xl bg-[#122126] border border-white/12 overflow-hidden shadow-2xl">
        {/* Ad Top Bar */}
        <div className="px-5 py-3.5 bg-[#0B1518] border-b border-white/8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#F0B429] inline-flex items-center gap-1">
              <Play className="w-3.5 h-3.5" />
              {hasRealAdUnit ? 'Google Ad' : lang === 'ur' ? 'Sponsor Ad' : 'Sponsored Reward Break'}
            </span>
            <span aria-hidden="true" className="text-[#94A8AD]">·</span>
            <span className="text-[#94A8AD] truncate max-w-[160px]">{sponsorName || slide.brand}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Toggle ad sound"
              onClick={() => setAdMuted((m) => !m)}
              className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/10 flex items-center justify-center text-[#D6E0E3]"
            >
              {adMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <div className="h-8 px-2.5 rounded-lg bg-[#172C33] font-mono text-xs font-bold text-[#F0B429] flex items-center tabular-nums">
              {done ? 'DONE' : `${remaining}s`}
            </div>
          </div>
        </div>

        {/* Live Progress Bar */}
        <div className="h-1.5 bg-white/8 overflow-hidden">
          <div
            className="h-full bg-[#F0B429] transition-all duration-700 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Live AdSense Unit OR Built-in Sponsor Showcase */}
        {hasRealAdUnit ? (
          <div className="min-h-[240px] bg-[#0B1518] flex items-center justify-center p-4">
            <ins
              className="adsbygoogle block w-full min-h-[220px]"
              data-ad-client={ADSENSE_CLIENT}
              data-ad-slot={ADSENSE_SLOT}
              data-ad-format="auto"
              data-full-width-responsive="true"
            />
          </div>
        ) : (
          <div className="relative h-56 sm:h-64 overflow-hidden bg-[#0B1518]">
            <img
              src={slide.image}
              alt={slide.brand}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#122126] via-[#122126]/35 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 space-y-1">
              <div className="text-xs font-semibold text-[#F0B429]">{slide.brand}</div>
              <h3 className="font-display text-2xl font-bold text-[#F4F1EA] leading-tight">
                {lang === 'ur' ? slide.headlineUr : slide.headlineEn}
              </h3>
              <p className="text-xs text-[#D6E0E3] max-w-md">
                {lang === 'ur' ? slide.bodyUr : slide.bodyEn}
              </p>
            </div>
          </div>
        )}

        {/* Level Win Summary + Continue Action */}
        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-2xl bg-[#0B1518] border border-white/8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-[#94A8AD]">
                  {lang === 'ur' ? 'Level Jeet Gaye!' : 'Level Reward Secured'}
                </div>
                <div className="font-mono text-lg font-bold text-[#F0B429] tabular-nums">
                  +{coinsWon} Coins
                </div>
              </div>
            </div>
            {bonusVoucherCode && (
              <div className="text-right">
                <div className="text-[11px] text-emerald-300">Bonus Voucher</div>
                <div className="font-mono text-xs font-bold text-[#F4F1EA]">{bonusVoucherCode}</div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!done}
            onClick={onComplete}
            className={`w-full h-12 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors ${
              done
                ? 'bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518]'
                : 'bg-white/8 text-[#94A8AD] cursor-not-allowed'
            }`}
          >
            {done ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                {lang === 'ur' ? 'Agla Level Khelein (Map)' : 'Continue to Map'}
              </>
            ) : (
              lang === 'ur'
                ? `Ad khatam hone mein ${remaining}s baqi (${safeDuration}s)...`
                : `Continue unlocks in ${remaining}s (${safeDuration}s ad)...`
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
