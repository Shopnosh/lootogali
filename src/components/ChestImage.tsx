import { useState } from 'react';
import { Gem, Package } from 'lucide-react';
import { ASSETS } from '../constants';
import type { BoxTier } from '../types';

interface ChestImageProps {
  tier: BoxTier;
  className?: string;
  alt?: string;
}

export function ChestImage({ tier, className = 'w-14 h-14', alt }: ChestImageProps) {
  const [failed, setFailed] = useState(false);

  const src =
    tier === 'vip'
      ? ASSETS.vipChest
      : tier === 'golden'
        ? ASSETS.goldenChest
        : ASSETS.bronzeChest;

  const fallbackColors =
    tier === 'vip'
      ? 'from-cyan-500/20 to-emerald-500/20 text-cyan-300'
      : tier === 'golden'
        ? 'from-amber-400/25 to-yellow-600/20 text-amber-300'
        : 'from-orange-500/20 to-amber-800/25 text-orange-300';

  if (failed) {
    return (
      <div
        className={`${className} rounded-xl bg-gradient-to-br ${fallbackColors} flex items-center justify-center border border-white/10 shrink-0`}
      >
        {tier === 'vip' ? <Gem className="w-1/2 h-1/2" /> : <Package className="w-1/2 h-1/2" />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || `${tier} treasure chest`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-xl object-cover bg-[#0F1E22] shrink-0`}
    />
  );
}
