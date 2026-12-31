/**
 * Tactical Minimap System
 * - Offscreen-cached terrain & obstacle layer (zero per-frame full-scene re-render)
 * - World-coordinate accurate entity markers (hull + turret orientation)
 * - Player-side Fog-of-War / Line-of-Sight enemy visibility + fading last-known markers
 * - Supports full-map (1x) and player-centered zoom (1.6x, 2.4x) without rotating the map
 */
import { CONFIG, isChristmasSeason } from './config.js';
import { GAME_MODE, SURFACE_TYPE, TREE_STATE } from './environment.js';
import { SOLDIER_STATE } from './infantry.js';

const ZOOM_LEVELS = [1.0, 1.6, 2.4];

export class TacticalMinimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.visible = true;
    this.zoomIndex = 0;
    this.isHovered = false;
    this.isDragging = false;

    // Offscreen terrain cache
    this._cacheCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    this._cacheCtx = this._cacheCanvas ? this._cacheCanvas.getContext('2d') : null;
    this._cacheSize = 360;
    if (this._cacheCanvas) {
      this._cacheCanvas.width = this._cacheSize;
      this._cacheCanvas.height = this._cacheSize;
    }
    this._cachedMode = null;
    this._cachedEnvRef = null;
    this._cachedStandingCount = -1;

    // Enemy Fog-of-War tracking (keyed by object reference)
    this._enemyMemory = new Map(); // entity -> { x, y, angle, turretAngle, isTank, lastSeenTimer, everSeen, currentlyVisible }
    this._tankSightRangePx = 780;
    this._infSightRangePx = 520;
    this._lastKnownPersistSec = 4.0;
  }

  get zoom() {
    return ZOOM_LEVELS[this.zoomIndex] || 1.0;
  }

  cycleZoom(delta = 1) {
    const next = this.zoomIndex + delta;
    this.zoomIndex = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, next));
    return this.zoom;
  }

  setVisible(vis) {
    this.visible = Boolean(vis);
  }

  resetVisibility() {
    this._enemyMemory.clear();
    this._cachedMode = null;
    this._cachedEnvRef = null;
    this._cachedStandingCount = -1;
  }

  _countStandingObstacles(environment) {
    if (!environment || !environment.obstacles) return 0;
    let count = 0;
    for (const o of environment.obstacles) {
      if (o.state !== TREE_STATE.FALLEN && o.state !== TREE_STATE.DESTROYED) {
        count++;
      }
    }
    return count;
  }

  _rebuildTerrainCache(environment) {
    if (!this._cacheCtx || !environment) return;
    const ctx = this._cacheCtx;
    const size = this._cacheSize;
    const worldW = CONFIG.WORLD.WIDTH;
    const worldH = CONFIG.WORLD.HEIGHT;
    const sx = size / worldW;
    const sy = size / worldH;

    ctx.clearRect(0, 0, size, size);

    if (environment.mode === GAME_MODE.ZOMBIE_SURVIVAL) {
      if (isChristmasSeason()) {
        ctx.fillStyle = '#c8d3dc';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = 'rgba(240, 247, 253, 0.45)';
        ctx.fillRect(size * 0.12, size * 0.15, size * 0.35, size * 0.25);
        ctx.fillRect(size * 0.52, size * 0.58, size * 0.32, size * 0.28);
      } else {
        ctx.fillStyle = '#464835';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = 'rgba(62, 58, 42, 0.45)';
        ctx.fillRect(size * 0.12, size * 0.15, size * 0.35, size * 0.25);
        ctx.fillRect(size * 0.52, size * 0.58, size * 0.32, size * 0.28);
      }
    } else if (environment.mode === GAME_MODE.FIRING_RANGE) {
      // Base green terrain
      ctx.fillStyle = '#2d3f22';
      ctx.fillRect(0, 0, size, size);

      // Surface zones (DIRT, SAND, MUD)
      for (const z of environment.surfaceZones || []) {
        ctx.save();
        ctx.translate(z.x * sx, z.y * sy);
        ctx.rotate(z.rot || 0);
        if (z.type === SURFACE_TYPE.DIRT) {
          ctx.fillStyle = 'rgba(116, 88, 56, 0.72)';
        } else if (z.type === SURFACE_TYPE.SAND) {
          ctx.fillStyle = 'rgba(168, 146, 98, 0.65)';
        } else if (z.type === SURFACE_TYPE.MUD) {
          ctx.fillStyle = 'rgba(68, 54, 38, 0.78)';
        } else {
          ctx.fillStyle = 'rgba(90, 110, 72, 0.45)';
        }
        ctx.beginPath();
        ctx.ellipse(0, 0, z.rx * sx, z.ry * sy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Subtle sector grid overlay
      ctx.strokeStyle = 'rgba(210, 225, 195, 0.08)';
      ctx.lineWidth = 1;
      for (let c = 1; c < CONFIG.WORLD.GRID_COLS; c++) {
        const gx = c * CONFIG.WORLD.CELL_SIZE * sx;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, size);
        ctx.stroke();
      }
      for (let r = 1; r < CONFIG.WORLD.GRID_ROWS; r++) {
        const gy = r * CONFIG.WORLD.CELL_SIZE * sy;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(size, gy);
        ctx.stroke();
      }

      // Trees & vegetation obstacles
      for (const o of environment.obstacles || []) {
        if (o.state === TREE_STATE.FALLEN || o.state === TREE_STATE.DESTROYED) continue;
        const ox = o.x * sx;
        const oy = o.y * sy;
        const r = Math.max(1.5, (o.canopyRadius || 20) * sx);
        if (o.kind === 'large_tree') {
          ctx.fillStyle = 'rgba(22, 42, 18, 0.92)';
        } else if (o.kind === 'small_tree') {
          ctx.fillStyle = 'rgba(34, 62, 26, 0.85)';
        } else {
          ctx.fillStyle = 'rgba(48, 78, 34, 0.72)';
        }
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Trench network lines
      if (environment.trenchSystem) {
        ctx.lineCap = 'round';
        for (const s of environment.trenchSystem.segments) {
          ctx.strokeStyle = 'rgba(72, 54, 34, 0.88)';
          ctx.lineWidth = Math.max(2.2, s.halfWidth * 1.6 * sx);
          ctx.beginPath();
          ctx.moveTo(s.x1 * sx, s.y1 * sy);
          ctx.lineTo(s.x2 * sx, s.y2 * sy);
          ctx.stroke();

          ctx.strokeStyle = s.depth === 'deep' ? 'rgba(32, 24, 16, 0.95)' : 'rgba(46, 36, 24, 0.88)';
          ctx.lineWidth = Math.max(1.2, s.halfWidth * 0.9 * sx);
          ctx.beginPath();
          ctx.moveTo(s.x1 * sx, s.y1 * sy);
          ctx.lineTo(s.x2 * sx, s.y2 * sy);
          ctx.stroke();
        }
      }

      // Concealed T-34-85 spawn staging marker
      if (environment.spawn) {
        ctx.strokeStyle = 'rgba(94, 194, 255, 0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.arc(environment.spawn.x * sx, environment.spawn.y * sy, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else {
      // Simulation Mode: flat technical grid
      ctx.fillStyle = '#121813';
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = 'rgba(130, 165, 110, 0.12)';
      ctx.lineWidth = 0.75;
      for (let x = CONFIG.WORLD.SUBGRID_STEP; x < worldW; x += CONFIG.WORLD.SUBGRID_STEP) {
        const px = x * sx;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, size);
        ctx.stroke();
      }
      for (let y = CONFIG.WORLD.SUBGRID_STEP; y < worldH; y += CONFIG.WORLD.SUBGRID_STEP) {
        const py = y * sy;
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(size, py);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(160, 200, 135, 0.28)';
      ctx.lineWidth = 1.1;
      for (let c = 1; c < CONFIG.WORLD.GRID_COLS; c++) {
        const gx = c * CONFIG.WORLD.CELL_SIZE * sx;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, size);
        ctx.stroke();
      }
      for (let r = 1; r < CONFIG.WORLD.GRID_ROWS; r++) {
        const gy = r * CONFIG.WORLD.CELL_SIZE * sy;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(size, gy);
        ctx.stroke();
      }
    }

    // Playable boundary frame
    const padX = CONFIG.WORLD.BORDER_PADDING * sx;
    const padY = CONFIG.WORLD.BORDER_PADDING * sy;
    ctx.strokeStyle = 'rgba(200, 215, 185, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padX, padY, size - padX * 2, size - padY * 2);

    this._cachedMode = environment.mode;
    this._cachedEnvRef = environment;
    this._cachedStandingCount = this._countStandingObstacles(environment);
  }

  _isEnemyObservedByPlayer(enemy, isTank, observers, environment) {
    if (!environment || environment.mode !== GAME_MODE.FIRING_RANGE) {
      return true; // Simulation Mode shows actual positions directly
    }

    for (const obs of observers) {
      const dist = Math.hypot(enemy.x - obs.x, enemy.y - obs.y);
      if (dist > obs.rangePx) continue;
      if (isTank && typeof enemy.getOBB === 'function' && typeof environment.hasTargetFootprintLOS === 'function') {
        if (environment.hasTargetFootprintLOS(obs.x, obs.y, enemy.getOBB())) {
          return true;
        }
      } else if (typeof environment.hasLineOfSight === 'function') {
        if (environment.hasLineOfSight(obs.x, obs.y, enemy.x, enemy.y)) {
          return true;
        }
      } else {
        return true;
      }
    }
    return false;
  }

  updateVisibility(dt, { environment, playerTank, friendlyTanks = [], targets = [], infantry = [] }) {
    if (!environment) return;

    const observers = [];
    if (playerTank && !playerTank.damageSystem?.vehicleDestroyed && !playerTank.damageSystem?.vehicleAbandoned) {
      observers.push({ x: playerTank.x, y: playerTank.y, rangePx: this._tankSightRangePx });
    }
    for (const ft of friendlyTanks) {
      if (ft && !ft.damageSystem?.vehicleDestroyed && !ft.damageSystem?.vehicleAbandoned) {
        observers.push({ x: ft.x, y: ft.y, rangePx: this._tankSightRangePx });
      }
    }
    for (const s of infantry) {
      if (s.alive && s.faction === 'soviet') {
        observers.push({ x: s.x, y: s.y, rangePx: this._infSightRangePx });
      }
    }

    const activeEnemies = new Set();

    for (const t of targets) {
      if (!t || t.faction === 'soviet') continue;
      activeEnemies.add(t);
      const visible = this._isEnemyObservedByPlayer(t, true, observers, environment);
      let rec = this._enemyMemory.get(t);
      if (!rec) {
        rec = {
          x: t.x,
          y: t.y,
          angle: t.angle,
          turretAngle: t.turretAngle ?? t.angle,
          isTank: true,
          lastSeenTimer: Infinity,
          everSeen: false,
          currentlyVisible: false,
        };
        this._enemyMemory.set(t, rec);
      }
      if (visible) {
        rec.x = t.x;
        rec.y = t.y;
        rec.angle = t.angle;
        rec.turretAngle = t.turretAngle ?? t.angle;
        rec.lastSeenTimer = 0;
        rec.everSeen = true;
        rec.currentlyVisible = true;
      } else {
        rec.currentlyVisible = false;
        if (rec.everSeen) {
          rec.lastSeenTimer += dt;
        }
      }
    }

    for (const s of infantry) {
      if (!s || s.faction === 'soviet') continue;
      if (s.state === SOLDIER_STATE.DEAD || s.state === SOLDIER_STATE.FALLING || s.state === SOLDIER_STATE.RAGDOLL) {
        this._enemyMemory.delete(s);
        continue;
      }
      activeEnemies.add(s);
      const visible = this._isEnemyObservedByPlayer(s, false, observers, environment);
      let rec = this._enemyMemory.get(s);
      if (!rec) {
        rec = {
          x: s.x,
          y: s.y,
          angle: s.angle,
          turretAngle: s.angle,
          isTank: false,
          lastSeenTimer: Infinity,
          everSeen: false,
          currentlyVisible: false,
        };
        this._enemyMemory.set(s, rec);
      }
      if (visible) {
        rec.x = s.x;
        rec.y = s.y;
        rec.angle = s.angle;
        rec.lastSeenTimer = 0;
        rec.everSeen = true;
        rec.currentlyVisible = true;
      } else {
        rec.currentlyVisible = false;
        if (rec.everSeen) {
          rec.lastSeenTimer += dt;
        }
      }
    }

    for (const key of this._enemyMemory.keys()) {
      if (!activeEnemies.has(key)) {
        this._enemyMemory.delete(key);
      }
    }
  }

  _worldToMini(wx, wy, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch) {
    const nx = (wx - (viewCenterX - halfViewW)) / (halfViewW * 2);
    const ny = (wy - (viewCenterY - halfViewH)) / (halfViewH * 2);
    return { x: nx * cw, y: ny * ch };
  }

  getViewMapping({ playerTank = null, controlledSoldier = null, camera = null, zombieSurvival = null } = {}) {
    const cw = this.canvas ? this.canvas.width : 220;
    const ch = this.canvas ? this.canvas.height : 220;
    const worldW = CONFIG.WORLD.WIDTH;
    const worldH = CONFIG.WORLD.HEIGHT;
    const zoom = this.zoom;
    const halfViewW = (worldW * 0.5) / zoom;
    const halfViewH = (worldH * 0.5) / zoom;

    const focusEntity =
      zombieSurvival && zombieSurvival.active && camera
        ? camera
        : (controlledSoldier && controlledSoldier.alive ? controlledSoldier : playerTank);

    let viewCenterX = worldW * 0.5;
    let viewCenterY = worldH * 0.5;
    if (zoom > 1.01 && focusEntity) {
      viewCenterX = Math.max(halfViewW, Math.min(worldW - halfViewW, focusEntity.x));
      viewCenterY = Math.max(halfViewH, Math.min(worldH - halfViewH, focusEntity.y));
    }
    return { cw, ch, worldW, worldH, zoom, halfViewW, halfViewH, viewCenterX, viewCenterY };
  }

  screenToWorld(clientX, clientY, context = {}) {
    if (!this.canvas) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const mapping = this.getViewMapping(context);
    const mx = ((clientX - rect.left) / rect.width) * mapping.cw;
    const my = ((clientY - rect.top) / rect.height) * mapping.ch;
    const nx = Math.max(0, Math.min(1, mx / mapping.cw));
    const ny = Math.max(0, Math.min(1, my / mapping.ch));
    return {
      x: (mapping.viewCenterX - mapping.halfViewW) + nx * (mapping.halfViewW * 2),
      y: (mapping.viewCenterY - mapping.halfViewH) + ny * (mapping.halfViewH * 2),
    };
  }

  _drawTankMarker(ctx, mx, my, hullAngle, turretAngle, fill, stroke, destroyed = false, immobilized = false) {
    ctx.save();
    ctx.translate(mx, my);

    // Hull rectangle
    ctx.save();
    ctx.rotate(hullAngle);
    ctx.fillStyle = destroyed ? '#5c5854' : fill;
    ctx.strokeStyle = destroyed ? '#2b2826' : (immobilized ? '#f0b443' : stroke);
    ctx.lineWidth = immobilized ? 1.6 : 1.1;
    ctx.fillRect(-6.5, -3.6, 13, 7.2);
    ctx.strokeRect(-6.5, -3.6, 13, 7.2);
    // Front heading chevron
    if (!destroyed) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.lineTo(3.5, -2.2);
      ctx.lineTo(3.5, 2.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Turret gun barrel indicator
    if (!destroyed) {
      ctx.save();
      ctx.rotate(turretAngle);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(9.5, 0);
      ctx.stroke();
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Wreck X
      ctx.strokeStyle = '#d46a62';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-4, -4);
      ctx.lineTo(4, 4);
      ctx.moveTo(4, -4);
      ctx.lineTo(-4, 4);
      ctx.stroke();
    }

    ctx.restore();
  }

  render({
    environment,
    playerTank,
    friendlyTanks = [],
    controlledSoldier = null,
    targets = [],
    infantry = [],
    zombieSurvival = null,
    camera = null,
    viewportWidth = 1280,
    viewportHeight = 720,
  }) {
    if (!this.visible || !this.ctx || !this.canvas || !environment) return;

    const standingCount = this._countStandingObstacles(environment);
    if (
      this._cachedEnvRef !== environment ||
      this._cachedMode !== environment.mode ||
      this._cachedStandingCount !== standingCount
    ) {
      this._rebuildTerrainCache(environment);
    }

    const ctx = this.ctx;
    const mapping = this.getViewMapping({ playerTank, controlledSoldier, camera, zombieSurvival });
    const { cw, ch, worldW, worldH, halfViewW, halfViewH, viewCenterX, viewCenterY } = mapping;

    ctx.clearRect(0, 0, cw, ch);

    // 1. Blit cached terrain/grid layer
    if (this._cacheCanvas) {
      const srcX = ((viewCenterX - halfViewW) / worldW) * this._cacheSize;
      const srcY = ((viewCenterY - halfViewH) / worldH) * this._cacheSize;
      const srcW = ((halfViewW * 2) / worldW) * this._cacheSize;
      const srcH = ((halfViewH * 2) / worldH) * this._cacheSize;
      ctx.drawImage(this._cacheCanvas, srcX, srcY, srcW, srcH, 0, 0, cw, ch);
    }

    // 1b. Zombie Survival 30m base perimeter, fortifications, and active zombies
    if (zombieSurvival && zombieSurvival.active) {
      const center = this._worldToMini(zombieSurvival.centerX, zombieSurvival.centerY, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
      const scaleX = cw / (halfViewW * 2);
      ctx.save();
      // Single 15m Soldier Deploy Zone perimeter on minimap (respects showDeployZone toggle)
      if (zombieSurvival.showDeployZone) {
        ctx.strokeStyle = 'rgba(62, 184, 114, 0.85)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(center.x, center.y, 210 * scaleX, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Airdrop Crate, Rally Point & Transport Aircraft markers on minimap
      const ad = zombieSurvival.airdrop;
      if (ad && ad.state !== 'IDLE' && ad.state !== 'DELIVERED') {
        // Rally point cross at center
        ctx.strokeStyle = '#f5c842';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(center.x - 3.5, center.y);
        ctx.lineTo(center.x + 3.5, center.y);
        ctx.moveTo(center.x, center.y - 3.5);
        ctx.lineTo(center.x, center.y + 3.5);
        ctx.stroke();

        // Planned forward supply route + active crate marker
        if (ad.crate && ad.crate.active) {
          const cp = this._worldToMini(ad.crate.x, ad.crate.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
          ctx.strokeStyle = 'rgba(245, 200, 66, 0.72)';
          ctx.lineWidth = 1.1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(cp.x, cp.y);
          ctx.lineTo(center.x, center.y);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#f5c842';
          ctx.strokeStyle = '#241b0c';
          ctx.lineWidth = 1.0;
          ctx.fillRect(cp.x - 3, cp.y - 3, 6, 6);
          ctx.strokeRect(cp.x - 3, cp.y - 3, 6, 6);
        }

        // Incoming aircraft marker
        if (ad.aircraft && ad.aircraft.active) {
          const ap = this._worldToMini(ad.aircraft.x, ad.aircraft.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
          ctx.fillStyle = '#d4f0ff';
          ctx.beginPath();
          ctx.arc(ap.x, ap.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = '#5c4c3c';
      for (const fh of zombieSurvival.foxholes || []) {
        const p = this._worldToMini(fh.x, fh.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#3d3328';
      ctx.lineWidth = 2.0;
      for (const tr of zombieSurvival.trenches || []) {
        const p1 = this._worldToMini(tr.x1, tr.y1, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
        const p2 = this._worldToMini(tr.x2, tr.y2, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#9aa8b4';
      ctx.lineWidth = 1.4;
      for (const bw of zombieSurvival.barbedWires || []) {
        if (bw.destroyed) continue;
        const dx = Math.cos(bw.angle) * (bw.lengthPx * 0.5);
        const dy = Math.sin(bw.angle) * (bw.lengthPx * 0.5);
        const p1 = this._worldToMini(bw.x - dx, bw.y - dy, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
        const p2 = this._worldToMini(bw.x + dx, bw.y + dy, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      // Combat Watchtower squares on minimap
      ctx.fillStyle = '#d9b56c';
      ctx.strokeStyle = '#241b0c';
      ctx.lineWidth = 0.9;
      for (const wt of zombieSurvival.watchtowers || []) {
        if (!wt || wt.destroyed) continue;
        const wp = this._worldToMini(wt.x, wt.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
        ctx.fillRect(wp.x - 2.6, wp.y - 2.6, 5.2, 5.2);
        ctx.strokeRect(wp.x - 2.6, wp.y - 2.6, 5.2, 5.2);
      }
      const eliteList = [];
      ctx.fillStyle = '#e0483e';
      for (const z of zombieSurvival.zombies?.activeZombies || []) {
        if (!z.alive) continue;
        if (z.isEliteArmored) {
          eliteList.push(z);
          continue;
        }
        const zp = this._worldToMini(z.x, z.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
        ctx.fillRect(zp.x - 1, zp.y - 1, 2.2, 2.2);
      }
      // Distinct gold-bordered crimson diamond icon for Elite Armored Zombies
      for (const ez of eliteList) {
        const zp = this._worldToMini(ez.x, ez.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
        ctx.fillStyle = '#ff2e2e';
        ctx.strokeStyle = '#ffd257';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(zp.x, zp.y - 3.8);
        ctx.lineTo(zp.x + 3.8, zp.y);
        ctx.lineTo(zp.x, zp.y + 3.8);
        ctx.lineTo(zp.x - 3.8, zp.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Enemy markers (Fog-of-War filtered in Firing Range Mode)
    for (const [entity, rec] of this._enemyMemory.entries()) {
      const isFiringRange = environment.mode === GAME_MODE.FIRING_RANGE;
      if (isFiringRange && !rec.currentlyVisible) {
        if (!rec.everSeen || rec.lastSeenTimer > this._lastKnownPersistSec) {
          continue;
        }
      }

      const pos = this._worldToMini(rec.x, rec.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
      const alpha = !isFiringRange || rec.currentlyVisible
        ? 1.0
        : Math.max(0.25, 1.0 - rec.lastSeenTimer / this._lastKnownPersistSec);

      ctx.save();
      ctx.globalAlpha = alpha;
      if (rec.isTank) {
        const isDestroyed = Boolean(entity.destroyed || entity.damageSystem?.vehicleDestroyed);
        const isImmobilized =
          !isDestroyed &&
          (entity.damageSystem?.getState('ENGINE') === 'DESTROYED' ||
            entity.damageSystem?.getState('TRANSMISSION') === 'DESTROYED' ||
            entity.damageSystem?.getState('LEFT_TRACK') === 'DESTROYED' ||
            entity.damageSystem?.getState('RIGHT_TRACK') === 'DESTROYED');
        this._drawTankMarker(
          ctx,
          pos.x,
          pos.y,
          rec.angle,
          rec.turretAngle,
          '#d8483e',
          '#ff9b92',
          isDestroyed,
          isImmobilized
        );
      } else {
        ctx.fillStyle = '#ff5a4f';
        ctx.strokeStyle = '#3a0e0c';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Friendly Soviet dismounted crew
    for (const s of infantry) {
      if (!s.alive || s.faction !== 'soviet') continue;
      const isActivePlayer = controlledSoldier === s;
      const pos = this._worldToMini(s.x, s.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
      if (isActivePlayer) {
        ctx.strokeStyle = 'rgba(130, 220, 255, 0.75)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 5.2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(pos.x + Math.cos(s.angle) * 6.5, pos.y + Math.sin(s.angle) * 6.5);
        ctx.stroke();
      }
      ctx.fillStyle = isActivePlayer ? '#7ad8ff' : '#4fa8e8';
      ctx.strokeStyle = '#0c273b';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, isActivePlayer ? 3.1 : 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Friendly reinforcement T-34-85 markers
    for (const ft of friendlyTanks) {
      if (!ft) continue;
      const pos = this._worldToMini(ft.x, ft.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
      const destroyed = Boolean(ft.damageSystem?.vehicleDestroyed);
      const immobilized =
        !destroyed &&
        (ft.damageSystem?.getState('ENGINE') === 'DESTROYED' ||
          ft.damageSystem?.getState('TRANSMISSION') === 'DESTROYED' ||
          ft.damageSystem?.getState('LEFT_TRACK') === 'DESTROYED' ||
          ft.damageSystem?.getState('RIGHT_TRACK') === 'DESTROYED');
      this._drawTankMarker(
        ctx,
        pos.x,
        pos.y,
        ft.angle,
        ft.turret?.worldAngle ?? ft.angle,
        '#46b978',
        '#d1fae5',
        destroyed,
        immobilized
      );
    }

    // 5. Player T-34-85 marker
    if (playerTank) {
      const pos = this._worldToMini(playerTank.x, playerTank.y, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
      const destroyed = Boolean(playerTank.damageSystem?.vehicleDestroyed);
      const immobilized =
        !destroyed &&
        (playerTank.damageSystem?.getState('ENGINE') === 'DESTROYED' ||
          playerTank.damageSystem?.getState('TRANSMISSION') === 'DESTROYED' ||
          playerTank.damageSystem?.getState('LEFT_TRACK') === 'DESTROYED' ||
          playerTank.damageSystem?.getState('RIGHT_TRACK') === 'DESTROYED');
      this._drawTankMarker(
        ctx,
        pos.x,
        pos.y,
        playerTank.angle,
        playerTank.turret?.worldAngle ?? playerTank.angle,
        '#3f9be8',
        '#bfe7ff',
        destroyed,
        immobilized
      );
    }

    // 6. Camera Viewport Rectangle (real-time synchronized with World camera & zoom)
    if (camera && viewportWidth > 0 && viewportHeight > 0) {
      const camZoom = Math.max(0.45, camera.zoom || 1.0);
      const viewWorldW = viewportWidth / camZoom;
      const viewWorldH = viewportHeight / camZoom;
      const leftW = Math.max(0, Math.min(worldW, camera.x - viewWorldW * 0.5));
      const topW = Math.max(0, Math.min(worldH, camera.y - viewWorldH * 0.5));
      const rightW = Math.max(0, Math.min(worldW, camera.x + viewWorldW * 0.5));
      const bottomW = Math.max(0, Math.min(worldH, camera.y + viewWorldH * 0.5));

      const lt = this._worldToMini(leftW, topW, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
      const rb = this._worldToMini(rightW, bottomW, viewCenterX, viewCenterY, halfViewW, halfViewH, cw, ch);
      const rx = Math.max(0.75, Math.min(cw - 1.5, lt.x));
      const ry = Math.max(0.75, Math.min(ch - 1.5, lt.y));
      const rw = Math.max(4, Math.min(cw - rx - 0.75, rb.x - rx));
      const rh = Math.max(4, Math.min(ch - ry - 0.75, rb.y - ry));

      const activeHighlight = this.isDragging || this.isHovered;
      ctx.save();
      ctx.fillStyle = activeHighlight ? 'rgba(205, 238, 255, 0.14)' : 'rgba(185, 228, 255, 0.06)';
      ctx.fillRect(rx, ry, rw, rh);

      ctx.strokeStyle = 'rgba(8, 14, 20, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.strokeStyle = activeHighlight ? 'rgba(240, 250, 255, 0.96)' : 'rgba(190, 232, 255, 0.86)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }
}
