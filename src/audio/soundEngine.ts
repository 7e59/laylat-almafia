/**
 * Lightweight offline audio & haptics synthesizer using Web Audio API + Vibration API.
 * Zero external audio files, zero network calls, instant playback on Android WebView.
 */

const MUTE_KEY = 'laylat_almafia_muted_v1';

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
  if (muted) {
    stopNightAmbience();
  }
}

export function vibrate(pattern: number | number[] = 14): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported environments
  }
}

function playTone(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delayMs = 0
): void {
  if (isSoundMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime + delayMs / 1000;
    const end = start + durationMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end + 0.02);
  } catch {
    // ignore audio playback restrictions
  }
}

export function playCardPeek(): void {
  vibrate(12);
  playTone(320, 90, 'triangle', 0.06, 0);
  playTone(460, 110, 'sine', 0.05, 45);
}

export function playConfirm(): void {
  vibrate(10);
  playTone(420, 70, 'sine', 0.05, 0);
}

export function playMorning(): void {
  vibrate([18, 40, 18]);
  playTone(392, 220, 'triangle', 0.07, 0);
  playTone(493.88, 240, 'triangle', 0.07, 130);
  playTone(587.33, 320, 'sine', 0.07, 260);
}

export function playAlert(): void {
  vibrate([25, 45, 25]);
  playTone(260, 180, 'sawtooth', 0.045, 0);
  playTone(210, 240, 'triangle', 0.06, 140);
}

export function playVictory(): void {
  vibrate([20, 35, 20, 35, 40]);
  playTone(392, 160, 'triangle', 0.07, 0);
  playTone(493.88, 160, 'triangle', 0.07, 120);
  playTone(587.33, 180, 'triangle', 0.07, 240);
  playTone(783.99, 360, 'sine', 0.08, 370);
}

/* Subtle offline ambient night drone (low-pass filtered dark fifth, 0 KB assets) */
let ambientNodes: { osc1: OscillatorNode; osc2: OscillatorNode; gain: GainNode } | null =
  null;

export function startNightAmbience(): void {
  if (isSoundMuted() || ambientNodes) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(73.42, ctx.currentTime); // D2
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(110.0, ctx.currentTime); // A2

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, ctx.currentTime);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.022, ctx.currentTime + 1.4);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    ambientNodes = { osc1, osc2, gain };
  } catch {
    // ignore
  }
}

export function stopNightAmbience(): void {
  if (!ambientNodes) return;
  const { osc1, osc2, gain } = ambientNodes;
  ambientNodes = null;
  try {
    const ctx = getContext();
    if (ctx) {
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      window.setTimeout(() => {
        try {
          osc1.stop();
          osc2.stop();
        } catch {
          // ignore
        }
      }, 400);
    } else {
      osc1.stop();
      osc2.stop();
    }
  } catch {
    // ignore
  }
}
