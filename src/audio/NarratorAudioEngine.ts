import { APP_CONFIG } from '../config/app';
import { NARRATOR_MANIFEST, type NarratorClipId } from './narratorManifest';
import { duckNightAmbience, isSoundMuted, playNoirRoleCue } from './soundEngine';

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
    // Never hijack an actively playing clip (prevents cutting off night_start on Night 1)
    if (this.unlocked || this.currentCleanup !== null) return;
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
      this.unlocked = true;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => onError());
      }
    });
  }

  private async playSingleClipUnchecked(
    clipId: NarratorClipId,
    mySeq: number
  ): Promise<boolean> {
    if (this.playSeq !== mySeq) return false;
    const entry = NARRATOR_MANIFEST[clipId];
    if (!entry) return false;

    // 1. Try studio clip in public/audio/narrator/<id>.mp3
    const primaryOk = await this.playUrl(this.resolveUrl(entry.file));
    if (this.playSeq !== mySeq) return false;
    if (primaryOk) return true;

    // 2. Seamless fallback to existing offline MP3 in public/audio/gulf/<id>.mp3
    if (entry.legacyFile) {
      const legacyOk = await this.playUrl(this.resolveUrl(entry.legacyFile));
      if (this.playSeq !== mySeq) return false;
      if (legacyOk) return true;
    }

    // 3. Automatic speechSynthesis fallback ONLY if both studio & legacy MP3 failed to load
    // Ensures no night role is ever completely silent if an audio file is missing or blocked.
    if (
      this.allowSpeechFallback &&
      this.playSeq === mySeq &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        const spoken = await new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
          };
          const safetyTimer = window.setTimeout(() => finish(false), 6500);
          const u = new SpeechSynthesisUtterance(entry.scriptTashkeel);
          u.lang = 'ar-SA';
          u.rate = 0.9;
          u.pitch = 0.85;
          u.onend = () => {
            window.clearTimeout(safetyTimer);
            finish(true);
          };
          u.onerror = () => {
            window.clearTimeout(safetyTimer);
            finish(false);
          };
          window.speechSynthesis.speak(u);
        });
        if (spoken && this.playSeq === mySeq) return true;
      } catch {
        // fall through to noir chime
      }
    }
    // 4. Graceful noir chime fallback (never stalls or breaks queue)
    if (this.playSeq === mySeq) {
      playNoirRoleCue();
      await new Promise<void>((r) => setTimeout(r, 650));
      return this.playSeq === mySeq;
    }
    return false;
  }

  public async play(clipId: NarratorClipId): Promise<void> {
    await this.playSequence([clipId], 0);
  }

  /**
   * Plays a sequential queue of narrator clips in strict order with a configurable
   * silent gap between clips. Aborts cleanly if `stop()` or another `play()` is called.
   */
  public async playSequence(
    clips: NarratorClipId[],
    gapMs = 500
  ): Promise<void> {
    this.stop();
    if (isSoundMuted() || clips.length === 0) return;

    const mySeq = this.playSeq;
    duckNightAmbience(true);
    try {
      for (let i = 0; i < clips.length; i++) {
        if (this.playSeq !== mySeq) return;
        await this.playSingleClipUnchecked(clips[i], mySeq);
        if (this.playSeq !== mySeq) return;
        if (i < clips.length - 1 && gapMs > 0) {
          await new Promise<void>((r) => setTimeout(r, gapMs));
        }
      }
    } finally {
      if (this.playSeq === mySeq) {
        duckNightAmbience(false);
      }
    }
  }
}

export const narratorAudioEngine = new NarratorAudioEngine();
