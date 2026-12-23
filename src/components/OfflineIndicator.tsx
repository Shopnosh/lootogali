import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type { Language } from '../types';

export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="mx-4 lg:mx-6 mt-2 px-3.5 py-2 rounded-xl bg-amber-500/18 border border-amber-400/40 text-amber-200 text-xs font-medium flex items-center gap-2"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        {lang === 'ur'
          ? 'Aap offline hain — internet wapas aate hi data sync ho jaye ga.'
          : 'You are offline — progress and map cache remain available.'}
      </span>
    </div>
  );
}
