import { APP_CONFIG } from '../config/app';
import { NARRATOR_MANIFEST, type NarratorClipId } from './narratorManifest';
import { duckNightAmbience, isSoundMuted } from './soundEngine';

/**
 * NarratorAudioEngine
 * - Offline-first MP3 playback from `public/audio/narrator/` with seamless fallback to `public/audio/gulf/`
 * - Automatic iOS Safari audio unlock on first pointer/touch gesture
 * - Smooth Audio Ducking of night ambient sound while narrator speaks
 * - Web Speech API disabled by default (never speaks player names mechanically)
 */
export class NarratorAudioEngine {
  private audio: HTMLAudioElement | null = null;
  private currentCleanup: (() => void) | null = null;
  private playSeq = 0;
  private unlocked = false;
  private allowSpeechFallback = false;
  private gestureBound = false;

  constructor() {
    this.bindFirstGestureUnlock();
  }

  private bindFirstGestureUnlock(): void {
    if (typeof window === 'undefined' || this.gestureBound) return;
    this.gestureBound = true;
    const onFirstTouch = () => {
      this.unlock();
      window.removeEventListener('pointerdown', onFirstTouch);
      window.removeEventListener('touchstart', onFirstTouch);
    };
    window.addEventListener('pointerdown', onFirstTouch, { passive: true, once: true });
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
  }

  private getAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = 'auto';
      this.audio.setAttribute('playsinline', 'true');
    }
    return this.audio;
  }

  private resolveUrl(relativePath: string): string {
    const withVersion = `${relativePath}?v=${APP_CONFIG.version}`;
    try {
      return new URL(withVersion, window.location.href).href;
    } catch {
      return `./${withVersion}`;
    }
  }

  public setSpeechFallbackEnabled(enabled: boolean): void {
    this.allowSpeechFallback = enabled;
  }

  public unlock(): void {
    if (this.unlocked) return;
    const audio = this.getAudio();
    if (!audio) return;
    try {
      const entry = NARRATOR_MANIFEST.night_start;
      audio.muted = true;
      audio.src = this.resolveUrl(entry.legacyFile ?? entry.file);
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
          this.unlocked = true;
        }).catch(() => {
          audio.muted = false;
        });
      } else {
        audio.pause();
        audio.muted = false;
        this.unlocked = true;
      }
    } catch {
      audio.muted = false;
    }
  }

  public stop(): void {
    this.playSeq += 1;
    if (this.currentCleanup) {
      this.currentCleanup();
      this.currentCleanup = null;
    }
    if (this.audio) {
      this.audio.pause();
      try {
        this.audio.currentTime = 0;
        this.audio.removeAttribute('src');
        this.audio.load();
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    duckNightAmbience(false);
  }

  private playUrl(url: string): Promise<boolean> {
    const audio = this.getAudio();
    if (!audio) return Promise.resolve(false);

    return new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('error', onError);
        if (this.currentCleanup === cancel) {
          this.currentCleanup = null;
        }
        resolve(ok);
      };

      const cancel = () => done(true);
      const onEnded = () => done(true);
      const onError = () => done(false);

      this.currentCleanup = cancel;
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('error', onError);

      audio.muted = false;
      audio.volume = 1;
      audio.src = url;
      audio.load();

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => onError());
      }
    });
  }

  public async play(clipId: NarratorClipId): Promise<void> {
    this.stop();
    if (isSoundMuted()) return;

    const entry = NARRATOR_MANIFEST[clipId];
    if (!entry) return;

    const mySeq = this.playSeq;
    duckNightAmbience(true);
    try {
      // 1. Try studio clip in public/audio/narrator/<id>.mp3
      const primaryOk = await this.playUrl(this.resolveUrl(entry.file));
      if (primaryOk || this.playSeq !== mySeq) return;

      // 2. Seamless fallback to existing offline MP3 in public/audio/gulf/<id>.mp3
      if (entry.legacyFile) {
        const legacyOk = await this.playUrl(this.resolveUrl(entry.legacyFile));
        if (legacyOk || this.playSeq !== mySeq) return;
      }

      // 3. Optional speechSynthesis fallback (disabled by default)
      if (
        this.allowSpeechFallback &&
        this.playSeq === mySeq &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window
      ) {
        await new Promise<void>((resolve) => {
          const u = new SpeechSynthesisUtterance(entry.scriptTashkeel);
          u.lang = 'ar-SA';
          u.rate = 0.92;
          u.onend = () => resolve();
          u.onerror = () => resolve();
          window.speechSynthesis.speak(u);
        });
      }
    } finally {
      if (this.playSeq === mySeq) {
        duckNightAmbience(false);
      }
    }
  }
}

export const narratorAudioEngine = new NarratorAudioEngine();
