let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function setSoundMuted(value: boolean) {
  muted = value;
}

export function isSoundMuted(): boolean {
  return muted;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  radarPing() {
    playTone(540, 0.28, 'sine', 0.06, 0);
    playTone(810, 0.32, 'sine', 0.04, 0.14);
  },
  tap() {
    playTone(420, 0.06, 'triangle', 0.07, 0);
  },
  coinClaim() {
    playTone(587.33, 0.14, 'triangle', 0.09, 0);
    playTone(783.99, 0.14, 'triangle', 0.09, 0.08);
    playTone(1046.5, 0.26, 'sine', 0.1, 0.16);
  },
  alert() {
    playTone(220, 0.18, 'sawtooth', 0.05, 0);
    playTone(185, 0.24, 'sawtooth', 0.05, 0.16);
  },
  verify() {
    playTone(523.25, 0.12, 'sine', 0.08, 0);
    playTone(659.25, 0.16, 'sine', 0.08, 0.09);
    playTone(783.99, 0.24, 'sine', 0.08, 0.18);
  },
};
