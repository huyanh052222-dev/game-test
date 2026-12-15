/**
 * Crew Replacement & Crew Proficiency System
 * - Computes realistic operator/crew proficiency for 12.7mm DShK and 76.2mm ZiS-3.
 * - Dynamically assigns nearby living allied infantry to replace fallen emplacement crew.
 * - Prevents duplicate occupation, frees replacement soldiers from prior orders,
 *   and supports seamless player Hold-[G] takeover & release.
 */
import { AI_STATE } from '../infantry.js';

export const HMG_HIT_PROB = {
  ORIGINAL: 0.70,
  REPLACEMENT: 0.30,
  PLAYER: 0.80,
};

export const ARTILLERY_PROFICIENCY = {
  ORIGINAL: 1.0,
  REPLACEMENT: 0.40,
  PLAYER: 0.80,
  UNDERVOLUME_BASE: 0.30,
  FULL_CREW_HIT_PROB: 0.90,
};

const ARTILLERY_ROLE_WEIGHTS = {
  COMMANDER: 0.35,
  GUNNER: 0.35,
  LOADER: 0.30,
};

const ARTILLERY_ROLES = ['COMMANDER', 'GUNNER', 'LOADER'];

function isSoldierCapable(s) {
  return Boolean(s && s.alive && s.combatCapable !== false);
}

/**
 * Returns DShK 12.7mm operator controller kind, hit probability, and proficiency percentage.
 */
export function getHmgProficiency(hmg) {
  if (!hmg || hmg.destroyed) {
    return { controllerType: 'NONE', hitProb: 0, proficiencyPct: 0, operatorAlive: false };
  }
  if (hmg.isPlayerPossessed) {
    return {
      controllerType: 'PLAYER',
      hitProb: HMG_HIT_PROB.PLAYER,
      proficiencyPct: 80,
      operatorAlive: true,
    };
  }
  const op = hmg.operator;
  if (!isSoldierCapable(op)) {
    return { controllerType: 'UNMANNED', hitProb: 0, proficiencyPct: 0, operatorAlive: false };
  }
  if (op.isReplacementCrew) {
    return {
      controllerType: 'REPLACEMENT',
      hitProb: HMG_HIT_PROB.REPLACEMENT,
      proficiencyPct: 30,
      operatorAlive: true,
    };
  }
  return {
    controllerType: 'ORIGINAL',
    hitProb: HMG_HIT_PROB.ORIGINAL,
    proficiencyPct: 70,
    operatorAlive: true,
  };
}

/**
 * Computes ZiS-3 76.2mm 3-person crew proficiency & operational multipliers.
 * - Full 3 original crew: efficiency 1.00 (100%), hitProb 0.90 (90%), reload 1.00x, traverse 1.00x.
 * - Any crew member dead/missing: base efficiency drops to 0.30 (30%), reducing accuracy, reload & traverse.
 * - Replacement soldiers contribute 0.40 (40%) proficiency in their assigned role.
 * - Player taking a position contributes 0.80 (80%) proficiency in their assigned role.
 * - Never exceeds 1.00 (100%).
 */
export function getArtilleryProficiency(gun) {
  if (!gun || gun.destroyed) {
    return {
      efficiency: 0,
      efficiencyPct: 0,
      hitProb: 0,
      reloadSpeedMult: 0,
      traverseSpeedMult: 0,
      crewAlive: 0,
      vacantCount: 3,
      roles: { COMMANDER: 0, GUNNER: 0, LOADER: 0 },
    };
  }

  const playerRole = gun.isPlayerPossessed ? (gun.playerRole || 'GUNNER') : null;
  const roles = {};
  let crewAlive = 0;
  let vacantCount = 0;
  let weightedSum = 0;

  for (const role of ARTILLERY_ROLES) {
    const c = gun.crew?.[role];
    let prof = 0;
    if (playerRole === role) {
      prof = ARTILLERY_PROFICIENCY.PLAYER; // 0.80
      crewAlive += 1;
    } else if (isSoldierCapable(c)) {
      prof = c.isReplacementCrew ? ARTILLERY_PROFICIENCY.REPLACEMENT : ARTILLERY_PROFICIENCY.ORIGINAL;
      if (c.wounded) prof *= 0.78;
      crewAlive += 1;
    } else {
      vacantCount += 1;
    }
    roles[role] = prof;
    weightedSum += ARTILLERY_ROLE_WEIGHTS[role] * prof;
  }

  let efficiency = 0;
  if (crewAlive === 0) {
    efficiency = 0;
  } else if (vacantCount === 0) {
    // All 3 positions manned: weighted sum of actual slot proficiencies (1.00 for 3 originals, 0.40 for 3 replacements)
    efficiency = Math.min(1.0, weightedSum);
  } else {
    // Missing at least 1 crew member: base operating efficiency drops to 30% standard
    // (if player is operating, use player-weighted proficiency bounded below 100%)
    if (playerRole) {
      efficiency = Math.min(0.80, Math.max(ARTILLERY_PROFICIENCY.UNDERVOLUME_BASE, weightedSum));
    } else {
      efficiency = Math.min(ARTILLERY_PROFICIENCY.UNDERVOLUME_BASE, weightedSum);
    }
  }

  const hitProb = Math.min(ARTILLERY_PROFICIENCY.FULL_CREW_HIT_PROB, ARTILLERY_PROFICIENCY.FULL_CREW_HIT_PROB * efficiency);
  const reloadSpeedMult = crewAlive === 0
    ? 0
    : Math.max(0.25, Math.min(1.0, efficiency * (0.5 + 0.5 * (roles.LOADER || 0))));
  const traverseSpeedMult = crewAlive === 0
    ? 0
    : Math.max(0.25, Math.min(1.0, efficiency * (0.5 + 0.5 * Math.max(roles.COMMANDER || 0, roles.GUNNER || 0))));

  return {
    efficiency,
    efficiencyPct: Math.round(efficiency * 100),
    hitProb,
    reloadSpeedMult,
    traverseSpeedMult,
    crewAlive,
    vacantCount,
    roles,
  };
}

/**
 * Computes exact coordinates for a crew slot on a DShK or ZiS-3 emplacement.
 */
export function getEmplacementSlotWorldPos(type, emp, role = 'OPERATOR') {
  if (type === 'DSHK') {
    const a = emp.gunAngle ?? emp.baseAngle ?? 0;
    return {
      x: emp.x - Math.cos(a) * 18,
      y: emp.y - Math.sin(a) * 18,
    };
  }
  const a = emp.gunAngle ?? emp.baseAngle ?? 0;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const perpX = -sin;
  const perpY = cos;
  const offsets = {
    COMMANDER: { back: 12, side: -19 },
    GUNNER: { back: 32, side: -10 },
    LOADER: { back: 20, side: 19 },
  };
  const off = offsets[role] || offsets.GUNNER;
  return {
    x: emp.x - cos * off.back + perpX * off.side,
    y: emp.y - sin * off.back + perpY * off.side,
  };
}

/**
 * Finds the nearest vacant takeable emplacement within reach of the player soldier.
 */
export function findNearbyTakeableEmplacement(soldier, heavyMGs = [], artilleryGuns = [], maxDist = 72) {
  if (!isSoldierCapable(soldier) || soldier.inVehicle) return null;
  let best = null;
  let bestDist = maxDist;

  for (const hmg of heavyMGs) {
    if (!hmg || hmg.destroyed || hmg.isPlayerPossessed) continue;
    if (hmg.faction !== soldier.faction) continue;
    if (isSoldierCapable(hmg.operator)) continue; // Already manned
    const d = Math.hypot(hmg.x - soldier.x, hmg.y - soldier.y);
    if (d <= bestDist) {
      bestDist = d;
      best = { kind: 'DSHK', entity: hmg, role: 'OPERATOR', label: '12.7MM DSHK HEAVY MG', dist: d };
    }
  }

  for (const gun of artilleryGuns) {
    if (!gun || gun.destroyed || gun.isPlayerPossessed) continue;
    if (gun.faction !== soldier.faction) continue;
    const vacantRole = ['GUNNER', 'COMMANDER', 'LOADER'].find((r) => !isSoldierCapable(gun.crew?.[r]));
    if (!vacantRole) continue; // All 3 positions already occupied
    const d = Math.hypot(gun.x - soldier.x, gun.y - soldier.y);
    if (d <= bestDist) {
      bestDist = d;
      best = { kind: 'ZIS3', entity: gun, role: vacantRole, label: `76MM ZIS-3 (${vacantRole})`, dist: d };
    }
  }

  return best;
}

/**
 * Manages AI crew death sync, replacement search, movement assignment, and arrival takeover.
 */
export class CrewReplacementManager {
  constructor() {
    this.maxSearchRadiusPx = 950;
    this.takeoverArriveDistPx = 30;
  }

  _clearAssignment(soldier) {
    if (!soldier) return;
    soldier._crewAssign = null;
    if (soldier.moveTarget && soldier._crewMoveOwned) {
      soldier.moveTarget = null;
    }
    soldier._crewMoveOwned = false;
  }

  _releaseDeadCrew(heavyMGs, artilleryGuns, infantry) {
    for (const hmg of heavyMGs) {
      if (!hmg) continue;
      if (hmg.operator && (!isSoldierCapable(hmg.operator) || hmg.destroyed)) {
        if (!hmg.isPlayerPossessed) {
          hmg.operator.isHmgOperator = false;
          hmg.operator.hmgEmplacement = null;
          hmg.operator = null;
        }
      }
    }

    for (const gun of artilleryGuns) {
      if (!gun) continue;
      for (const role of ARTILLERY_ROLES) {
        const c = gun.crew?.[role];
        if (c && (!isSoldierCapable(c) || gun.destroyed)) {
          if (!(gun.isPlayerPossessed && gun.playerRole === role)) {
            c.isArtilleryCrew = false;
            c.artilleryGun = null;
            c.artilleryRole = null;
            gun.crew[role] = null;
          }
        }
      }
    }

    // Cancel any in-transit assignments whose soldier died or whose target is no longer vacant
    for (const s of infantry) {
      if (!s || !s._crewAssign) continue;
      const a = s._crewAssign;
      const deadOrBusy = !isSoldierCapable(s) || s.inVehicle || s.isPlayerControlled || s.isHmgOperator || s.isArtilleryCrew;
      if (deadOrBusy || !a.target || a.target.destroyed) {
        this._clearAssignment(s);
        continue;
      }
      if (a.type === 'DSHK') {
        if (a.target.isPlayerPossessed || isSoldierCapable(a.target.operator)) {
          this._clearAssignment(s);
        }
      } else if (a.type === 'ZIS3') {
        if ((a.target.isPlayerPossessed && a.target.playerRole === a.role) || isSoldierCapable(a.target.crew?.[a.role])) {
          this._clearAssignment(s);
        }
      }
    }
  }

  update(dt, { infantry = [], heavyMGs = [], artilleryGuns = [], environment = null, voiceSystem = null } = {}) {
    if (heavyMGs.length === 0 && artilleryGuns.length === 0) return;

    this._releaseDeadCrew(heavyMGs, artilleryGuns, infantry);

    // Track already-reserved slot keys so two soldiers never pursue the same slot
    const reservedKeys = new Set();
    for (const s of infantry) {
      if (s && s._crewAssign && isSoldierCapable(s)) {
        const a = s._crewAssign;
        reservedKeys.add(`${a.type}:${a.target.id}:${a.role}`);

        // Drive soldier toward target slot & handle arrival takeover
        const slotPos = getEmplacementSlotWorldPos(a.type, a.target, a.role);
        const dx = slotPos.x - s.x;
        const dy = slotPos.y - s.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= this.takeoverArriveDistPx) {
          this._clearAssignment(s);
          s.x = slotPos.x;
          s.y = slotPos.y;
          s.vx = 0;
          s.vy = 0;
          s.commandOrder = null;
          s.reinforcementOrder = null;
          s.isReplacementCrew = true;
          s.aiState = AI_STATE.CROUCHING;
          s._hitTimer = 0.25;

          if (a.type === 'DSHK') {
            a.target.operator = s;
            s.isHmgOperator = true;
            s.hmgEmplacement = a.target;
            voiceSystem?.emitCustomLine?.(s, 'Manning the DShK!', 2.5);
          } else if (a.type === 'ZIS3') {
            a.target.crew[a.role] = s;
            s.isArtilleryCrew = true;
            s.artilleryRole = a.role;
            s.artilleryGun = a.target;
            voiceSystem?.emitCustomLine?.(s, `Taking ${a.role.toLowerCase()} post!`, 2.5);
          }
        } else {
          // Keep moveTarget updated to slot position
          s.commandOrder = null;
          s.reinforcementOrder = null;
          s.moveTarget = { x: slotPos.x, y: slotPos.y };
          s._crewMoveOwned = true;
          const step = Math.min(dist, (s.moveSpeed || 52) * 1.15 * dt);
          s.x += (dx / dist) * step;
          s.y += (dy / dist) * step;
          s.angle = Math.atan2(dy, dx);
          s.baseAngle = s.angle;
          s.aiState = AI_STATE.ADVANCING;
          s._movePhase = (s._movePhase || 0) + dt * 10;
        }
      }
    }

    // Build prioritized list of unreserved vacant slots
    const vacancies = [];
    for (const gun of artilleryGuns) {
      if (!gun || gun.destroyed) continue;
      const aliveCount = gun.getCrewAliveCount();
      // Prioritize aiming/firing roles first, especially when gun is below 2 crew
      for (const role of ['GUNNER', 'COMMANDER', 'LOADER']) {
        if (gun.isPlayerPossessed && gun.playerRole === role) continue;
        if (isSoldierCapable(gun.crew?.[role])) continue;
        const key = `ZIS3:${gun.id}:${role}`;
        if (reservedKeys.has(key)) continue;
        const priority = (aliveCount < 2 ? 100 : 50) + (role === 'GUNNER' ? 20 : role === 'COMMANDER' ? 15 : 10);
        vacancies.push({ type: 'ZIS3', target: gun, role, key, priority, faction: gun.faction });
      }
    }
    for (const hmg of heavyMGs) {
      if (!hmg || hmg.destroyed || hmg.isPlayerPossessed) continue;
      if (isSoldierCapable(hmg.operator)) continue;
      const key = `DSHK:${hmg.id}:OPERATOR`;
      if (reservedKeys.has(key)) continue;
      vacancies.push({ type: 'DSHK', target: hmg, role: 'OPERATOR', key, priority: 75, faction: hmg.faction });
    }

    if (vacancies.length === 0) return;
    vacancies.sort((a, b) => b.priority - a.priority);

    // Assign nearest eligible allied infantry soldier to each vacant slot
    for (const v of vacancies) {
      const slotPos = getEmplacementSlotWorldPos(v.type, v.target, v.role);
      let bestSoldier = null;
      let bestDist = this.maxSearchRadiusPx;

      for (const s of infantry) {
        if (!isSoldierCapable(s)) continue;
        if (s.faction !== v.faction) continue;
        if (s.inVehicle || s.isPlayerControlled || s.isBoardingVehicle) continue;
        if (s.isHmgOperator || s.isArtilleryCrew || s._crewAssign) continue;
        // Prefer regular infantry over officers when equally close, though officers can still step in if needed
        const d = Math.hypot(s.x - slotPos.x, s.y - slotPos.y);
        if (d > this.maxSearchRadiusPx) continue;
        const scoreDist = s.isOfficer ? d + 60 : d;
        if (scoreDist < bestDist) {
          // Basic path reachability check if environment provides wall check
          if (environment && typeof environment.isPointBlockedByWall === 'function' && environment.isPointBlockedByWall(slotPos.x, slotPos.y)) {
            continue;
          }
          bestDist = scoreDist;
          bestSoldier = s;
        }
      }

      if (bestSoldier) {
        bestSoldier._crewAssign = { type: v.type, target: v.target, role: v.role };
        bestSoldier.commandOrder = null;
        bestSoldier.reinforcementOrder = null;
        bestSoldier.moveTarget = { x: slotPos.x, y: slotPos.y };
        bestSoldier._crewMoveOwned = true;
        reservedKeys.add(v.key);
      }
    }
  }
}
