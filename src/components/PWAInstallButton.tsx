import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types';

interface PWAInstallButtonProps {
  lang: Language;
  compact?: boolean;
}

export function PWAInstallButton({ lang, compact = false }: PWAInstallButtonProps) {
  const { isInstalled, isInstallable, isIOS, installApp } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await installApp();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          compact
            ? 'h-8 px-2.5 rounded-lg bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/30 text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0'
            : 'h-10 px-4 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/35 text-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        {compact
          ? lang === 'ur'
            ? 'App'
            : 'Install'
          : lang === 'ur'
            ? 'Phone Home Screen Par Install Karein'
            : 'Install LootoGali App'}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[1250] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#122126] border border-white/12 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#F4F1EA] font-display font-bold text-lg">
                <Smartphone className="w-5 h-5 text-[#F0B429]" />
                {lang === 'ur' ? 'Mobile App Install Guide' : 'Install on Home Screen'}
              </div>
              <button
                type="button"
                aria-label="Close guide"
                onClick={() => setShowGuide(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-[#94A8AD]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs text-[#D6E0E3] space-y-2.5 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[#F0B429]">1.</span>
                  <span>
                    {lang === 'ur'
                      ? 'Safari mein neeche Share button (arrow box) dabayein.'
                      : 'Tap the Share button at the bottom of Safari.'}
                    <Share className="w-3.5 h-3.5 inline ml-1 text-[#F0B429]" />
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[#F0B429]">2.</span>
                  <span>
                    {lang === 'ur'
                      ? '"Add to Home Screen" par tap karein aur "Add" dabayein.'
                      : 'Choose "Add to Home Screen", then tap "Add".'}
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="text-xs text-[#D6E0E3] space-y-2.5 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[#F0B429]">1.</span>
                  <span>
                    {lang === 'ur'
                      ? 'Chrome menu (⋮) oopar right corner mein kholein.'
                      : 'Open your browser menu (⋮) in the top right.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[#F0B429]">2.</span>
                  <span>
                    {lang === 'ur'
                      ? '"Install App" ya "Add to Home Screen" select karein.'
                      : 'Tap "Install App" or "Add to Home Screen".'}
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-10 rounded-xl bg-[#F0B429] text-[#0B1518] font-bold text-xs"
            >
              {lang === 'ur' ? 'Samajh Aa Gaya' : 'Got It'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
