import type { AlertType, GeoCoord } from '../types';

/**
 * Calculates great-circle distance in meters using Haversine formula.
 */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export interface MovementCheck {
  ok: boolean;
  speedKmh: number;
  alertType?: AlertType;
  reason?: string;
}

/**
 * Anti-cheat movement velocity & GPS spoofing analyzer.
 */
export function evaluateMovementSecurity(prev: GeoCoord | null, next: GeoCoord): MovementCheck {
  if (next.isSimulated) {
    return { ok: true, speedKmh: 4.5 };
  }

  if (typeof next.accuracy === 'number' && next.accuracy > 180) {
    return {
      ok: false,
      speedKmh: 0,
      alertType: 'LOW_ACCURACY_SPOOF',
      reason: `GPS signal accuracy too weak (${Math.round(next.accuracy)}m) — possible spoofing or indoor interference.`,
    };
  }

  if (!prev || prev.isSimulated) {
    return { ok: true, speedKmh: 0 };
  }

  const dtSec = Math.max(0.5, (next.timestamp - prev.timestamp) / 1000);
  const distM = haversineMeters(prev.lat, prev.lng, next.lat, next.lng);
  const speedKmh = (distM / dtSec) * 3.6;

  // Reject impossible teleportation jumps (> 65 km/h over short intervals)
  if (distM > 120 && speedKmh > 65) {
    return {
      ok: false,
      speedKmh: Math.round(speedKmh),
      alertType: 'GPS_TELEPORT',
      reason: `Blocked impossible jump of ${distM}m at ${Math.round(speedKmh)} km/h.`,
    };
  }

  return { ok: true, speedKmh: Math.round(speedKmh * 10) / 10 };
}

/**
 * Detects automated rapid-fire tap scripts inside the Mega Boss lock-breaker mini-game.
 */
export function detectBotTapPattern(intervalsMs: number[]): boolean {
  if (intervalsMs.length < 6) return false;
  const recent = intervalsMs.slice(-6);
  const avg = recent.reduce((sum, v) => sum + v, 0) / recent.length;
  // Sub-45ms sustained average indicates synthetic auto-clicker macro
  return avg < 45;
}
