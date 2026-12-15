/**
 * Infantry Spacing, Collision Resolution, Separation Steering & Safe Spawning.
 * - Prevents soldiers of both factions from overlapping or passing through each other.
 * - Uses a lightweight spatial grid for O(N) pairwise collision resolution.
 * - Provides smooth tangential + radial separation steering without jitter.
 * - Distributes spawn coordinates cleanly around obstacles, tanks, and emplacements.
 */
import { CONFIG } from '../config.js';

export const SOLDIER_COLLISION_RADIUS = 11.5;
export const SEPARATION_RADIUS = 38;
const GRID_CELL_SIZE = 48;

function isCollidableSoldier(s) {
  return Boolean(
    s &&
    s.state !== 'DEAD' &&
    s.hp > 0 &&
    !s.inVehicle &&
    !s.isBoardingVehicle
  );
}

/**
 * Computes a smooth separation + tangential avoidance vector for an AI soldier
 * moving along (desiredUx, desiredUy).
 */
export function computeSoldierSeparation(
  soldier,
  desiredUx,
  desiredUy,
  { infantry = [], heavyMGs = [], artilleryGuns = [] } = {}
) {
  let sx = 0;
  let sy = 0;
  const rSelf = soldier.hitboxRadius || SOLDIER_COLLISION_RADIUS;

  for (let i = 0; i < infantry.length; i++) {
    const other = infantry[i];
    if (other === soldier || !isCollidableSoldier(other)) continue;
    const dx = soldier.x - other.x;
    const dy = soldier.y - other.y;
    const distSq = dx * dx + dy * dy;
    if (distSq > SEPARATION_RADIUS * SEPARATION_RADIUS) continue;

    let dist = Math.sqrt(distSq);
    let nx = 1;
    let ny = 0;
    if (dist > 0.001) {
      nx = dx / dist;
      ny = dy / dist;
    } else {
      const fallbackAng = ((soldier.id || 1) * 1.618) % (Math.PI * 2);
      nx = Math.cos(fallbackAng);
      ny = Math.sin(fallbackAng);
      dist = 0.001;
    }

    const t = Math.max(0, (SEPARATION_RADIUS - dist) / SEPARATION_RADIUS);
    const weight = t * t * 1.45;
    sx += nx * weight;
    sy += ny * weight;

    // Add gentle tangential slide when approaching head-on so units pass cleanly without deadlock
    const approachDot = -(desiredUx * nx + desiredUy * ny);
    if (approachDot > 0.35 && dist < rSelf * 3.0) {
      const side = (soldier.id || 0) < (other.id || 0) ? 1 : -1;
      sx += -ny * side * weight * 0.72;
      sy += nx * side * weight * 0.72;
    }
  }

  // Steer around DShK & ZiS-3 emplacements unless soldier is assigned to that emplacement
  for (let i = 0; i < heavyMGs.length; i++) {
    const hmg = heavyMGs[i];
    if (!hmg || hmg.destroyed || soldier.hmgEmplacement === hmg) continue;
    if (soldier._crewAssign?.target === hmg) continue;
    const dx = soldier.x - hmg.x;
    const dy = soldier.y - hmg.y;
    const rad = 32;
    const distSq = dx * dx + dy * dy;
    if (distSq > 0.001 && distSq < rad * rad) {
      const dist = Math.sqrt(distSq);
      const t = (rad - dist) / rad;
      sx += (dx / dist) * t * 1.6;
      sy += (dy / dist) * t * 1.6;
    }
  }

  for (let i = 0; i < artilleryGuns.length; i++) {
    const gun = artilleryGuns[i];
    if (!gun || gun.destroyed || soldier.artilleryGun === gun) continue;
    if (soldier._crewAssign?.target === gun) continue;
    const dx = soldier.x - gun.x;
    const dy = soldier.y - gun.y;
    const rad = 40;
    const distSq = dx * dx + dy * dy;
    if (distSq > 0.001 && distSq < rad * rad) {
      const dist = Math.sqrt(distSq);
      const t = (rad - dist) / rad;
      sx += (dx / dist) * t * 1.6;
      sy += (dy / dist) * t * 1.6;
    }
  }

  const sLen = Math.hypot(sx, sy);
  if (sLen < 0.001) {
    return { ux: desiredUx, uy: desiredUy, hasSeparation: false };
  }

  // Blend desired path with separation, capping separation so soldiers still advance toward combat/objectives
  const bx = desiredUx + sx * 1.35;
  const by = desiredUy + sy * 1.35;
  const bLen = Math.hypot(bx, by);
  if (bLen < 0.001) {
    return { ux: sx / sLen, uy: sy / sLen, hasSeparation: true };
  }
  return { ux: bx / bLen, uy: by / bLen, hasSeparation: true };
}

/**
 * Resolves physical overlaps across all active infantry soldiers (both factions),
 * plus non-crew overlaps with DShK / ZiS-3 emplacements and tanks/walls.
 */
export function resolveAllInfantryCollisions(
  infantry = [],
  { tanks = [], heavyMGs = [], artilleryGuns = [], environment = null, iterations = 2 } = {}
) {
  if (!infantry || infantry.length === 0) return;

  const active = [];
  for (let i = 0; i < infantry.length; i++) {
    const s = infantry[i];
    if (isCollidableSoldier(s)) active.push(s);
  }
  if (active.length === 0) return;

  const grid = new Map();

  for (let iter = 0; iter < iterations; iter++) {
    grid.clear();
    for (let i = 0; i < active.length; i++) {
      const s = active[i];
      const cx = Math.floor(s.x / GRID_CELL_SIZE);
      const cy = Math.floor(s.y / GRID_CELL_SIZE);
      const key = (cx << 16) ^ cy;
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(s);
    }

    // 1. Soldier-vs-soldier physical separation (both same-faction and opposing-faction)
    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      const rA = a.hitboxRadius || SOLDIER_COLLISION_RADIUS;
      const cx = Math.floor(a.x / GRID_CELL_SIZE);
      const cy = Math.floor(a.y / GRID_CELL_SIZE);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const bucket = grid.get(((cx + ox) << 16) ^ (cy + oy));
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j++) {
            const b = bucket[j];
            if (b === a || (a.id && b.id && a.id > b.id)) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const rB = b.hitboxRadius || SOLDIER_COLLISION_RADIUS;
            const minDist = rA + rB;
            const distSq = dx * dx + dy * dy;
            if (distSq >= minDist * minDist) continue;

            let dist = Math.sqrt(distSq);
            let nx = 1;
            let ny = 0;
            if (dist > 0.001) {
              nx = dx / dist;
              ny = dy / dist;
            } else {
              const ang = ((a.id || 1) * 2.39996) % (Math.PI * 2);
              nx = Math.cos(ang);
              ny = Math.sin(ang);
              dist = 0;
            }

            const overlap = (minDist - dist) * 0.82;
            const aPinned = Boolean(a.isHmgOperator || a.isArtilleryCrew);
            const bPinned = Boolean(b.isHmgOperator || b.isArtilleryCrew);
            let wA = 0.5;
            let wB = 0.5;
            if (aPinned && !bPinned) {
              wA = 0.05;
              wB = 0.95;
            } else if (bPinned && !aPinned) {
              wA = 0.95;
              wB = 0.05;
            }

            a.x -= nx * overlap * wA;
            a.y -= ny * overlap * wA;
            b.x += nx * overlap * wB;
            b.y += ny * overlap * wB;
          }
        }
      }
    }

    // 2. Keep non-crew soldiers clear of fixed emplacements & clamp within world/walls
    const pad = CONFIG.WORLD?.BORDER_PADDING ?? 40;
    const maxW = (CONFIG.WORLD?.WIDTH ?? 3600) - pad;
    const maxH = (CONFIG.WORLD?.HEIGHT ?? 3600) - pad;

    for (let i = 0; i < active.length; i++) {
      const s = active[i];
      const r = s.hitboxRadius || SOLDIER_COLLISION_RADIUS;

      if (!s.isHmgOperator) {
        for (let k = 0; k < heavyMGs.length; k++) {
          const hmg = heavyMGs[k];
          if (!hmg || hmg.destroyed || s._crewAssign?.target === hmg) continue;
          const dx = s.x - hmg.x;
          const dy = s.y - hmg.y;
          const minD = r + 14;
          const dSq = dx * dx + dy * dy;
          if (dSq > 0.0001 && dSq < minD * minD) {
            const d = Math.sqrt(dSq);
            s.x = hmg.x + (dx / d) * minD;
            s.y = hmg.y + (dy / d) * minD;
          }
        }
      }

      if (!s.isArtilleryCrew) {
        for (let k = 0; k < artilleryGuns.length; k++) {
          const gun = artilleryGuns[k];
          if (!gun || gun.destroyed || s._crewAssign?.target === gun) continue;
          const dx = s.x - gun.x;
          const dy = s.y - gun.y;
          const minD = r + 20;
          const dSq = dx * dx + dy * dy;
          if (dSq > 0.0001 && dSq < minD * minD) {
            const d = Math.sqrt(dSq);
            s.x = gun.x + (dx / d) * minD;
            s.y = gun.y + (dy / d) * minD;
          }
        }
      }

      if (typeof s._keepClearOfTargets === 'function' && tanks.length > 0) {
        const cleared = s._keepClearOfTargets(s.x, s.y, r + 2, tanks);
        s.x = cleared.x;
        s.y = cleared.y;
      }

      if (environment && typeof environment.resolveInfantryMovement === 'function') {
        const res = environment.resolveInfantryMovement(s.x, s.y, s.x, s.y, r);
        s.x = res.x;
        s.y = res.y;
      }

      s.x = Math.max(pad, Math.min(maxW, s.x));
      s.y = Math.max(pad, Math.min(maxH, s.y));
    }
  }
}

/**
 * Finds a clear spawn position near (x, y) that does not overlap existing soldiers,
 * vehicles, emplacements, trees, or walls.
 */
export function findClearSoldierSpawn(
  x,
  y,
  { infantry = [], tanks = [], heavyMGs = [], artilleryGuns = [], environment = null, radius = 14 } = {}
) {
  const pad = CONFIG.WORLD?.BORDER_PADDING ?? 40;
  const maxW = (CONFIG.WORLD?.WIDTH ?? 3600) - pad;
  const maxH = (CONFIG.WORLD?.HEIGHT ?? 3600) - pad;
  const clampX = (v) => Math.max(pad, Math.min(maxW, v));
  const clampY = (v) => Math.max(pad, Math.min(maxH, v));

  const isFree = (px, py) => {
    if (environment) {
      if (typeof environment.isPointBlockedByWall === 'function' && environment.isPointBlockedByWall(px, py)) {
        return false;
      }
      if (environment.obstacles) {
        for (const o of environment.obstacles) {
          if (o.kind === 'large_tree' && o.state !== 'FALLEN') {
            if (Math.hypot(px - o.x, py - o.y) < (o.trunkRadius || 12) + radius) return false;
          }
        }
      }
    }
    for (const t of tanks) {
      if (!t || t.destroyed) continue;
      if (Math.hypot(px - t.x, py - t.y) < (t.halfLength || 68) + radius) return false;
    }
    for (const hmg of heavyMGs) {
      if (!hmg || hmg.destroyed) continue;
      if (Math.hypot(px - hmg.x, py - hmg.y) < 28 + radius) return false;
    }
    for (const gun of artilleryGuns) {
      if (!gun || gun.destroyed) continue;
      if (Math.hypot(px - gun.x, py - gun.y) < 34 + radius) return false;
    }
    for (const s of infantry) {
      if (!s || s.state === 'DEAD' || s.inVehicle) continue;
      if (Math.hypot(px - s.x, py - s.y) < (s.hitboxRadius || SOLDIER_COLLISION_RADIUS) + radius) return false;
    }
    return true;
  };

  const baseX = clampX(x);
  const baseY = clampY(y);
  if (isFree(baseX, baseY)) return { x: baseX, y: baseY };

  const rings = [26, 48, 72, 98, 128, 160];
  for (const r of rings) {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const cx = clampX(baseX + Math.cos(ang) * r);
      const cy = clampY(baseY + Math.sin(ang) * r);
      if (isFree(cx, cy)) return { x: cx, y: cy };
    }
  }
  return { x: baseX, y: baseY };
}
