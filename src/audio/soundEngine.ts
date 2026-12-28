import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/**
 * Lightweight offline audio & haptics synthesizer using Web Audio API + @capacitor/haptics.
 * Zero external audio files, zero network calls, instant playback on Android/iOS/Web.
 */

const MUTE_KEY = 'laylat_almafia_muted_v1';
const HAPTICS_KEY = 'laylat_almafia_haptics_v1';
const AMBIENCE_KEY = 'laylat_almafia_ambience_v1';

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
}

export function isHapticsEnabled(): boolean {
  try {
    return localStorage.getItem(HAPTICS_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(HAPTICS_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function isAmbienceEnabled(): boolean {
  try {
    return localStorage.getItem(AMBIENCE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setAmbienceEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AMBIENCE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
  if (!enabled) {
    stopNightAmbience();
  }
}

export function triggerHaptic(
  level: 'light' | 'medium' | 'success' | 'warning' = 'light'
): void {
  if (!isHapticsEnabled()) return;
  try {
    if (level === 'light') {
      Haptics.impact({ style: ImpactStyle.Light }).catch(() => fallbackVibrate(12));
    } else if (level === 'medium') {
      Haptics.impact({ style: ImpactStyle.Medium }).catch(() => fallbackVibrate(22));
    } else if (level === 'success') {
      Haptics.notification({ type: NotificationType.Success }).catch(() =>
        fallbackVibrate([16, 32, 24])
      );
    } else {
      Haptics.notification({ type: NotificationType.Warning }).catch(() =>
        fallbackVibrate([24, 40, 24])
      );
    }
  } catch {
    fallbackVibrate(level === 'light' ? 12 : 22);
  }
}

function fallbackVibrate(pattern: number | number[]): void {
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
    // ignore
  }
}

export function playCardPeek(): void {
  triggerHaptic('light');
  playTone(320, 90, 'triangle', 0.06, 0);
  playTone(460, 110, 'sine', 0.05, 45);
}

export function playConfirm(): void {
  triggerHaptic('light');
  playTone(420, 70, 'sine', 0.05, 0);
}

export function playCountdownTick(): void {
  triggerHaptic('light');
  playTone(540, 55, 'sine', 0.045, 0);
}

function playNoirSwell(
  freqs: number[],
  durationMs: number,
  gainPeak = 0.065,
  cutoffHz = 420
): void {
  if (isSoundMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime;
    const end = start + durationMs / 1000;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, start);
    filter.frequency.exponentialRampToValueAtTime(160, end);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, start);
    masterGain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.09);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, end);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.connect(filter);
      osc.start(start);
      osc.stop(end + 0.03);
    }
  } catch {
    // ignore
  }
}

export function playMorning(): void {
  triggerHaptic('medium');
  // Deep, muted cinematic noir bell chord (D2 + A2 + F#3 filtered low)
  playNoirSwell([73.42, 110.0, 185.0], 720, 0.06, 380);
}

export function playAlert(): void {
  triggerHaptic('warning');
  // Low cinematic noir sub-thud (D2 + Eb2 tension)
  playNoirSwell([65.41, 98.0, 138.59], 540, 0.075, 290);
}

export function playVictory(): void {
  triggerHaptic('success');
  // Warm, resonant low noir finale chord (D2 + A2 + D3)
  playNoirSwell([73.42, 110.0, 146.83, 220.0], 980, 0.065, 440);
}

/* Subtle offline ambient night audio (soft dark fifth + gentle wind noise, independent of narrator) */
let ambientNodes: {
  osc1: OscillatorNode;
  osc2: OscillatorNode;
  noise?: AudioBufferSourceNode;
  gain: GainNode;
} | null = null;

export function startNightAmbience(): void {
  if (!isAmbienceEnabled() || ambientNodes) return;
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
    filter.frequency.setValueAtTime(210, ctx.currentTime);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.018, ctx.currentTime + 1.5);

    osc1.connect(filter);
    osc2.connect(filter);

    // Subtle low-pass filtered wind texture
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(320, ctx.currentTime);
    noiseFilter.Q.setValueAtTime(1.8, ctx.currentTime);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.18, ctx.currentTime);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(filter);

    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    noise.start();
    ambientNodes = { osc1, osc2, noise, gain };
  } catch {
    // ignore
  }
}

export function duckNightAmbience(ducked: boolean): void {
  if (!ambientNodes) return;
  try {
    const ctx = getContext();
    if (!ctx) return;
    const target = ducked ? 0.0045 : 0.018;
    const rampSec = ducked ? 0.22 : 0.45;
    ambientNodes.gain.gain.cancelScheduledValues(ctx.currentTime);
    ambientNodes.gain.gain.setValueAtTime(
      Math.max(0.0001, ambientNodes.gain.gain.value),
      ctx.currentTime
    );
    ambientNodes.gain.gain.exponentialRampToValueAtTime(
      target,
      ctx.currentTime + rampSec
    );
  } catch {
    // ignore
  }
}

export function stopNightAmbience(): void {
  if (!ambientNodes) return;
  const { osc1, osc2, noise, gain } = ambientNodes;
  ambientNodes = null;
  try {
    const ctx = getContext();
    if (ctx) {
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      window.setTimeout(() => {
        try {
          osc1.stop();
          osc2.stop();
          noise?.stop();
        } catch {
          // ignore
        }
      }, 400);
    } else {
      osc1.stop();
      osc2.stop();
      noise?.stop();
    }
  } catch {
    // ignore
  }
}
