const PREF_KEY = 'lootogali_boss_alerts_enabled';

export function isBossAlertsEnabled(): boolean {
  try {
    return window.localStorage.getItem(PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function setBossAlertsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
}

export function isMegaBossWindowNow(): boolean {
  const hour = new Date().getHours();
  return hour >= 17 && hour < 21;
}

export async function requestBossNotificationPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    setBossAlertsEnabled(true);
    return 'granted';
  }
  try {
    const res = await Notification.requestPermission();
    if (res === 'granted') {
      setBossAlertsEnabled(true);
      return 'granted';
    }
    setBossAlertsEnabled(false);
    return 'denied';
  } catch {
    return 'denied';
  }
}

export function sendLocalBossNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'lootogali-mega-boss',
    });
    return true;
  } catch {
    return false;
  }
}
