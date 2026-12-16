/**
 * Centralized Global Background Music Manager (BgmManager)
 * - Single persistent HTMLAudioElement with seamless looping (`loop = true`).
 * - Configurable BGM asset path (`DEFAULT_BGM_PATH`).
 * - Preserves playback position across menu navigation and mute toggles.
 * - Handles browser autoplay restrictions by resuming on first valid user interaction.
 * - Persists enable/disable and volume (0–100%) in localStorage.
 */

export const DEFAULT_BGM_PATH = './assets/sounds/bgm.m4a';
export const BGM_STORAGE_KEY = 't34_bgm_settings_v1';

export class BgmManager {
  constructor({
    src = DEFAULT_BGM_PATH,
    storage = typeof localStorage !== 'undefined' ? localStorage : null,
    audioFactory = null,
  } = {}) {
    this.src = src;
    this.storage = storage;
    this.enabled = true;
    this.volume = 0.6;
    this._shouldBePlaying = false;
    this._awaitingInteraction = false;
    this._fadeTimer = null;
    this._isFadingOut = false;
    this._unlockBound = false;
    this._hasAssetError = false;

    this._loadSettings();

    if (typeof audioFactory === 'function') {
      this._audio = audioFactory(this.src);
    } else if (typeof Audio !== 'undefined') {
      this._audio = new Audio();
      this._audio.preload = 'auto';
      this._audio.loop = true;
      this._audio.src = this.src;
    } else {
      this._audio = null;
    }

    if (this._audio) {
      this._audio.loop = true;
      this._audio.volume = this.volume;
      this._audio.muted = !this.enabled;
      this._audio.addEventListener?.('error', () => {
        this._hasAssetError = true;
      });
    }
  }

  _loadSettings() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(BGM_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.enabled === 'boolean') {
        this.enabled = parsed.enabled;
      }
      if (typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)) {
        this.volume = Math.max(0, Math.min(1, parsed.volume));
      }
    } catch {
      // Ignore malformed storage entries
    }
  }

  _saveSettings() {
    if (!this.storage) return;
    try {
      this.storage.setItem(
        BGM_STORAGE_KEY,
        JSON.stringify({
          enabled: this.enabled,
          volume: this.volume,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  bindAutoplayUnlock(target = typeof window !== 'undefined' ? window : null) {
    if (this._unlockBound || !target?.addEventListener) return;
    this._unlockBound = true;
    const onInteract = () => {
      if (this._shouldBePlaying && this.enabled && this._audio && this._audio.paused) {
        this._safePlay();
      }
    };
    target.addEventListener('pointerdown', onInteract, { capture: true, passive: true });
    target.addEventListener('keydown', onInteract, { capture: true, passive: true });
    target.addEventListener('touchstart', onInteract, { capture: true, passive: true });
  }

  _cancelFade() {
    if (this._fadeTimer !== null) {
      clearInterval(this._fadeTimer);
      this._fadeTimer = null;
    }
    this._isFadingOut = false;
  }

  _safePlay() {
    if (!this._audio || !this.enabled || !this._shouldBePlaying || this._hasAssetError) {
      return Promise.resolve(false);
    }
    this._audio.muted = false;
    this._audio.volume = this.volume;
    try {
      const res = this._audio.play();
      if (res && typeof res.then === 'function') {
        return res
          .then(() => {
            this._awaitingInteraction = false;
            return true;
          })
          .catch(() => {
            this._awaitingInteraction = true;
            return false;
          });
      }
      this._awaitingInteraction = false;
      return Promise.resolve(true);
    } catch {
      this._awaitingInteraction = true;
      return Promise.resolve(false);
    }
  }

  /**
   * Starts BGM if paused or resumes it without resetting currentTime.
   * Safe to call repeatedly across menu transitions.
   */
  startOrResume() {
    this._cancelFade();
    this._shouldBePlaying = true;
    if (!this._audio) return;
    this._audio.muted = !this.enabled;
    this._audio.volume = this.volume;
    if (this.enabled && this._audio.paused) {
      this._safePlay();
    }
  }

  /**
   * Smoothly fades out BGM and pauses it when entering gameplay.
   * Preserves playback position so returning to menu resumes cleanly.
   */
  fadeOutAndStop(durationMs = 700) {
    this._shouldBePlaying = false;
    this._cancelFade();
    if (!this._audio || this._audio.paused) {
      if (this._audio) this._audio.volume = this.volume;
      return;
    }
    const dur = Math.max(0, Number(durationMs) || 0);
    if (dur <= 30 || !this.enabled) {
      this._audio.pause();
      this._audio.volume = this.volume;
      return;
    }

    this._isFadingOut = true;
    const startVol = this._audio.volume;
    const stepMs = 30;
    const totalSteps = Math.max(1, Math.round(dur / stepMs));
    let step = 0;

    this._fadeTimer = setInterval(() => {
      step += 1;
      const t = Math.min(1, step / totalSteps);
      if (this._audio) {
        this._audio.volume = Math.max(0, startVol * (1 - t));
      }
      if (t >= 1) {
        this._cancelFade();
        if (this._audio) {
          this._audio.pause();
          this._audio.volume = this.volume;
        }
      }
    }, stepMs);
  }

  stopImmediate() {
    this._shouldBePlaying = false;
    this._cancelFade();
    if (this._audio) {
      if (!this._audio.paused) {
        this._audio.pause();
      }
      this._audio.volume = this.volume;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this._saveSettings();
    if (!this._audio) return this.enabled;
    this._audio.muted = !this.enabled;
    if (!this.enabled) {
      this._cancelFade();
      if (!this._audio.paused) {
        this._audio.pause();
      }
    } else if (this._shouldBePlaying && this._audio.paused) {
      this._safePlay();
    }
    return this.enabled;
  }

  toggleEnabled() {
    return this.setEnabled(!this.enabled);
  }

  setVolume(vol01) {
    const clamped = Math.max(0, Math.min(1, Number(vol01) || 0));
    this.volume = clamped;
    this._saveSettings();
    if (this._audio && !this._isFadingOut) {
      this._audio.volume = clamped;
    }
    return this.volume;
  }

  getSnapshot() {
    return {
      enabled: this.enabled,
      volume: Math.round(this.volume * 100),
      isPlaying: Boolean(this._audio && !this._audio.paused),
      shouldBePlaying: this._shouldBePlaying,
      awaitingInteraction: this._awaitingInteraction,
      currentTime: this._audio?.currentTime ?? 0,
      src: this.src,
    };
  }
}

export const ZOMBIE_BGM_TRACKS = [
  './assets/sounds/zombie_bgm_1.m4a',
  './assets/sounds/zombie_bgm_2.m4a',
];

/**
 * Looping playlist BGM dedicated exclusively to CHRISTMAS ZOMBIE SURVIVAL.
 * Plays track 1 -> track 2 -> track 1 continuously while active, syncing mute/volume
 * with the global BgmManager settings.
 */
export class ZombiePlaylistBgm {
  constructor({
    tracks = ZOMBIE_BGM_TRACKS,
    bgmManager = null,
    audioFactory = null,
  } = {}) {
    this.tracks = Array.isArray(tracks) && tracks.length > 0 ? [...tracks] : [...ZOMBIE_BGM_TRACKS];
    this.bgmManager = bgmManager;
    this.trackIndex = 0;
    this.active = false;
    this._unlockBound = false;

    if (typeof audioFactory === 'function') {
      this._audio = audioFactory(this.tracks[0]);
    } else if (typeof Audio !== 'undefined') {
      this._audio = new Audio();
      this._audio.preload = 'auto';
      this._audio.src = this.tracks[0];
    } else {
      this._audio = null;
    }

    if (this._audio) {
      this._audio.loop = false;
      this._syncFromSettings();
      this._audio.addEventListener?.('ended', () => {
        if (!this.active) return;
        this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
        this._audio.src = this.tracks[this.trackIndex];
        this._audio.currentTime = 0;
        this._safePlay();
      });
    }
  }

  _isEnabled() {
    return this.bgmManager ? Boolean(this.bgmManager.enabled) : true;
  }

  _getVolume() {
    return this.bgmManager ? this.bgmManager.volume : 0.6;
  }

  _syncFromSettings() {
    if (!this._audio) return;
    this._audio.muted = !this._isEnabled();
    this._audio.volume = this._getVolume();
  }

  bindAutoplayUnlock(target = typeof window !== 'undefined' ? window : null) {
    if (this._unlockBound || !target?.addEventListener) return;
    this._unlockBound = true;
    const onInteract = () => {
      if (this.active && this._isEnabled() && this._audio && this._audio.paused) {
        this._safePlay();
      }
    };
    target.addEventListener('pointerdown', onInteract, { capture: true, passive: true });
    target.addEventListener('keydown', onInteract, { capture: true, passive: true });
    target.addEventListener('touchstart', onInteract, { capture: true, passive: true });
  }

  _safePlay() {
    if (!this._audio || !this.active || !this._isEnabled()) return Promise.resolve(false);
    this._syncFromSettings();
    try {
      const res = this._audio.play();
      if (res && typeof res.then === 'function') {
        return res.then(() => true).catch(() => false);
      }
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }

  startLoop() {
    this.active = true;
    if (!this._audio) return;
    this.trackIndex = 0;
    this._audio.src = this.tracks[0];
    this._audio.currentTime = 0;
    this._syncFromSettings();
    if (this._isEnabled()) {
      this._safePlay();
    }
  }

  syncSettings() {
    this._syncFromSettings();
    if (!this._audio || !this.active) return;
    if (!this._isEnabled() && !this._audio.paused) {
      this._audio.pause();
    } else if (this._isEnabled() && this._audio.paused) {
      this._safePlay();
    }
  }

  stop() {
    this.active = false;
    if (this._audio) {
      if (!this._audio.paused) this._audio.pause();
      this._audio.currentTime = 0;
    }
  }

  getSnapshot() {
    return {
      active: this.active,
      trackIndex: this.trackIndex,
      currentTrack: this.tracks[this.trackIndex],
      tracks: this.tracks,
      isPlaying: Boolean(this._audio && !this._audio.paused),
      enabled: this._isEnabled(),
      volume: Math.round(this._getVolume() * 100),
    };
  }
}
