/**
 * Graphics quality presets + Adaptive Performance for the Canvas2D renderer.
 *
 * Only RENDER-side knobs are controlled here (canvas pixel ratio, effect spawn density,
 * view-distance culling margin, smoke gradient detail). Simulation (physics, ballistics,
 * armor, AI, damage) is never touched and always uses the real delta time.
 */

export const QUALITY_STORAGE_KEY = 't34_graphics_quality_v1';
export const QUALITY_LEVELS = ['low', 'medium', 'high'];

export const QUALITY_PRESETS = {
  low: {
    label: 'LOW',
    dprCap: 1.0, // canvas backing-store scale cap (HUD is DOM => stays sharp)
    effectsScale: 0.45, // multiplier on spawn probability of ambient / low-priority particles
    viewMargin: 0.52, // culling window as fraction of viewport around camera
    smokeGradient: false, // flat radial-less smoke fill
    maxTrackMarksDrawn: 90,
  },
  medium: {
    label: 'MEDIUM',
    dprCap: 1.5,
    effectsScale: 0.75,
    viewMargin: 0.56,
    smokeGradient: true,
    maxTrackMarksDrawn: 160,
  },
  high: {
    label: 'HIGH',
    dprCap: 2.0,
    effectsScale: 1.0,
    viewMargin: 0.6,
    smokeGradient: true,
    maxTrackMarksDrawn: 240,
  },
};

export class PerformanceManager {
  constructor({
    storage = typeof localStorage !== 'undefined' ? localStorage : null,
    deviceDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4,
    now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  } = {}) {
    this.storage = storage;
    this.deviceDpr = deviceDpr;
    this.now = now;

    this.mode = 'auto'; // 'auto' | 'low' | 'medium' | 'high'
    this.level = this._defaultLevel(cores, deviceDpr); // currently active level
    this.baseLevel = this.level; // level adaptive manager restores towards
    this.adaptiveEnabled = true;

    // Frame statistics
    this.frameMsEma = 16.7;
    this.renderMsEma = 4;
    this.frames = 0;
    this._slowTime = 0;
    this._fastTime = 0;
    this._cooldown = 0;
    this.downgrades = 0;
    this.upgrades = 0;
    this.onChange = null;

    this._load();
    this.preset = QUALITY_PRESETS[this.level];
  }

  _defaultLevel(cores, dpr) {
    if (cores <= 4) return 'low';
    if (cores <= 8 || dpr > 2) return 'medium';
    return 'high';
  }

  _load() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(QUALITY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.mode === 'auto' || QUALITY_LEVELS.includes(parsed.mode)) {
        this.mode = parsed.mode;
      }
    } catch {
      /* ignore */
    }
    this._applyMode();
  }

  _save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(QUALITY_STORAGE_KEY, JSON.stringify({ mode: this.mode }));
    } catch {
      /* ignore */
    }
  }

  _applyMode() {
    if (this.mode !== 'auto') {
      this.level = this.mode;
      this.baseLevel = this.mode;
    }
    this.preset = QUALITY_PRESETS[this.level];
  }

  /** Explicit user choice: 'auto' | 'low' | 'medium' | 'high'. */
  setMode(mode) {
    if (mode !== 'auto' && !QUALITY_LEVELS.includes(mode)) return this.mode;
    this.mode = mode;
    if (mode === 'auto') {
      this.level = this.baseLevel;
    }
    this._slowTime = 0;
    this._fastTime = 0;
    this._applyMode();
    this._save();
    this.onChange?.(this.level, 'user');
    return this.mode;
  }

  cycleMode() {
    const order = ['auto', 'low', 'medium', 'high'];
    return this.setMode(order[(order.indexOf(this.mode) + 1) % order.length]);
  }

  get dpr() {
    return Math.max(1, Math.min(this.deviceDpr, this.preset.dprCap));
  }

  get effectsScale() {
    return this.preset.effectsScale;
  }

  /** Probabilistic gate for low-priority particles (exhaust, dust). Important effects bypass it. */
  allowLowPriorityEffect() {
    const s = this.preset.effectsScale;
    return s >= 1 || Math.random() < s;
  }

  /**
   * Feed one frame. frameMs = wall time between frames; renderMs = CPU time spent in _render.
   * Level is only changed in AUTO mode, after a sustained period, with a cooldown (hysteresis)
   * so quality never flickers.
   */
  recordFrame(frameMs, renderMs = 0) {
    this.frames += 1;
    const f = Math.min(250, Math.max(0, frameMs));
    this.frameMsEma += (f - this.frameMsEma) * 0.08;
    this.renderMsEma += (renderMs - this.renderMsEma) * 0.08;

    if (this.mode !== 'auto' || !this.adaptiveEnabled) return;
    const dtSec = f / 1000;
    this._cooldown = Math.max(0, this._cooldown - dtSec);

    // Slow: sustained < ~42 FPS. Fast: sustained > ~56 FPS with render headroom.
    if (this.frameMsEma > 24) {
      this._slowTime += dtSec;
      this._fastTime = 0;
    } else if (this.frameMsEma < 18 && this.renderMsEma < 9) {
      this._fastTime += dtSec;
      this._slowTime = 0;
    } else {
      this._slowTime = 0;
      this._fastTime = 0;
    }

    if (this._cooldown > 0) return;
    const idx = QUALITY_LEVELS.indexOf(this.level);
    if (this._slowTime >= 3.0 && idx > 0) {
      this.level = QUALITY_LEVELS[idx - 1];
      this._afterAutoChange('down');
    } else if (this._fastTime >= 12.0 && idx < QUALITY_LEVELS.indexOf(this.baseLevel)) {
      this.level = QUALITY_LEVELS[idx + 1];
      this._afterAutoChange('up');
    }
  }

  _afterAutoChange(dir) {
    this.preset = QUALITY_PRESETS[this.level];
    this._slowTime = 0;
    this._fastTime = 0;
    this._cooldown = dir === 'down' ? 8 : 20;
    if (dir === 'down') this.downgrades += 1;
    else this.upgrades += 1;
    this.onChange?.(this.level, dir);
  }

  getStats() {
    return {
      mode: this.mode,
      level: this.level,
      baseLevel: this.baseLevel,
      dpr: this.dpr,
      fps: Math.round(1000 / Math.max(1, this.frameMsEma)),
      frameMs: +this.frameMsEma.toFixed(2),
      renderMs: +this.renderMsEma.toFixed(2),
      downgrades: this.downgrades,
      upgrades: this.upgrades,
    };
  }
}
