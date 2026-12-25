/**
 * German WWII Infantry Squad (8 independent soldier entities around Panzer III).
 * Articulated top-down 2D rendering with ALIVE / HIT / FALLING / DEAD state machine,
 * hit flinch, natural collapse animation, and persistent ground blood pool.
 */
import { CONFIG } from './config.js';
import { RIFLE_WEAPONS } from './combat/projectileData.js?v=64';
import { DetectionTracker, DETECTION_STATE } from './combat/detection.js';
import {
  createSoldierInventory,
  updateSoldierCQCAndThrowables,
  selectSoldierWeaponSlot,
  performSoldierMeleeThrust,
} from './combat/infantryCQC.js?v=21';
import { computeSoldierSeparation } from './combat/infantrySpacing.js?v=34';
import { getSoldier3DSprite } from './soldier3dBaker.js?v=1';

export const SOLDIER_STATE = {
  ALIVE: 'ALIVE',
  HIT: 'HIT',
  FALLING_WOUNDED: 'FALLING_WOUNDED',
  WOUNDED_IDLE: 'WOUNDED_IDLE',
  FALLING_DEAD: 'FALLING_DEAD',
  FALLING: 'FALLING',
  RAGDOLL: 'RAGDOLL',
  DEAD: 'DEAD',
};

export const DAMAGE_CATEGORY = {
  SMALL_ARMS_DAMAGE: 'SMALL_ARMS_DAMAGE',
  HEAVY_PROJECTILE_DAMAGE: 'HEAVY_PROJECTILE_DAMAGE',
  ARTILLERY_BLAST_DAMAGE: 'ARTILLERY_BLAST_DAMAGE',
  CRUSHING_DAMAGE: 'CRUSHING_DAMAGE',
  OTHER_ENVIRONMENTAL_DAMAGE: 'OTHER_ENVIRONMENTAL_DAMAGE',
};

export const CASUALTY_CONFIG = {
  WOUNDED_HP_THRESHOLD: 9,
  SEVERE_SMALL_ARMS_HIT_MIN: 7,
  OVERWHELMING_SMALL_ARMS_DMG: 22,
  BLEED_RATE_PER_SEC: 0.65,
  BLEED_POOL_INTERVAL: 1.8,
  FALLING_WOUNDED_DURATION: 0.48,
  FALLING_DEAD_DURATION: 0.56,
};

export function classifyDamageCategory(weaponType = 'mg', blastInfo = null) {
  if (
    weaponType === 'mg' ||
    weaponType === 'rifle' ||
    weaponType === 'smg' ||
    weaponType === 'kar98k' ||
    weaponType === 'mosin' ||
    weaponType === 'ppsh41' ||
    weaponType === 'dt_mg' ||
    weaponType === 'mg34'
  ) {
    return DAMAGE_CATEGORY.SMALL_ARMS_DAMAGE;
  }
  if (weaponType === 'cannon') {
    return !blastInfo || blastInfo.isDirect
      ? DAMAGE_CATEGORY.HEAVY_PROJECTILE_DAMAGE
      : DAMAGE_CATEGORY.ARTILLERY_BLAST_DAMAGE;
  }
  if (weaponType === 'artillery' || weaponType === 'explosion' || weaponType === 'he') {
    return DAMAGE_CATEGORY.ARTILLERY_BLAST_DAMAGE;
  }
  if (weaponType === 'crush') {
    return DAMAGE_CATEGORY.CRUSHING_DAMAGE;
  }
  return DAMAGE_CATEGORY.OTHER_ENVIRONMENTAL_DAMAGE;
}

export const AI_STATE = {
  IDLE: 'IDLE',
  WALKING: 'WALKING',
  RUNNING: 'RUNNING',
  DETECTING_TARGET: 'DETECTING_TARGET',
  TURNING_TO_TARGET: 'TURNING_TO_TARGET',
  AIMING: 'AIMING',
  FIRING: 'FIRING',
  CYCLING_BOLT: 'CYCLING_BOLT',
  RELOADING: 'RELOADING',
  SEEKING_COVER: 'SEEKING_COVER',
  TAKING_COVER: 'TAKING_COVER',
  CROUCHING: 'CROUCHING',
  PEEKING: 'PEEKING',
  RETREATING: 'RETREATING',
};

export const BEHAVIOR_STATE = {
  IDLE: 'IDLE',
  SOCIALIZING: 'SOCIALIZING',
  ALERT: 'ALERT',
  INVESTIGATING: 'INVESTIGATING',
  SUPPRESSED: 'SUPPRESSED',
  FRIGHTENED: 'FRIGHTENED',
  PANICKED: 'PANICKED',
  COMBAT: 'COMBAT',
  WOUNDED: 'WOUNDED',
  RETREATING: 'RETREATING',
  RECOVERING: 'RECOVERING',
  DEAD: 'DEAD',
};

export const FRIENDLY_COVER_RANGE_METERS = 200;
export const FRIENDLY_COVER_RANGE_PX = FRIENDLY_COVER_RANGE_METERS * CONFIG.TANK.PIXELS_PER_METER;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function rotateAround(pt, origin, angle) {
  if (!angle) return pt;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = pt.x - origin.x;
  const dy = pt.y - origin.y;
  return {
    x: origin.x + dx * c - dy * s,
    y: origin.y + dx * s + dy * c,
  };
}

function segmentIntersectsOBB(x1, y1, x2, y2, obb, pad = 0) {
  const cos = Math.cos(-obb.angle);
  const sin = Math.sin(-obb.angle);
  const dx1 = x1 - obb.x;
  const dy1 = y1 - obb.y;
  const dx2 = x2 - obb.x;
  const dy2 = y2 - obb.y;
  const lx1 = dx1 * cos - dy1 * sin;
  const ly1 = dx1 * sin + dy1 * cos;
  const lx2 = dx2 * cos - dy2 * sin;
  const ly2 = dx2 * sin + dy2 * cos;

  const minX = -(obb.halfLength + pad);
  const maxX = obb.halfLength + pad;
  const minY = -(obb.halfWidth + pad);
  const maxY = obb.halfWidth + pad;

  let t0 = 0;
  let t1 = 1;
  const ddx = lx2 - lx1;
  const ddy = ly2 - ly1;

  const slabs = [
    [-ddx, lx1 - minX],
    [ddx, maxX - lx1],
    [-ddy, ly1 - minY],
    [ddy, maxY - ly1],
  ];
  for (const [p, q] of slabs) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpPt(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function easeOutCubic(t) {
  const u = 1 - Math.max(0, Math.min(1, t));
  return 1 - u * u * u;
}

export class GermanSoldier {
  constructor(id, x, y, angle, options = {}) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.baseAngle = angle;
    this.angle = angle;
    this.scale = CONFIG.TANK.SCALE;

    this.faction = options.faction || 'german'; // 'german' | 'soviet'
    this.uniformStyle = options.uniformStyle || 'infantry'; // 'infantry' | 'tanker'
    this.wounded = Boolean(options.wounded);
    this.isPlayerControlled = Boolean(options.isPlayerControlled);
    this.crewRole = options.crewRole || null;
    this.inVehicle = Boolean(options.inVehicle);
    this.isOfficer = Boolean(options.isOfficer);
    this.isHmgOperator = Boolean(options.isHmgOperator);
    this.hmgEmplacement = options.hmgEmplacement || null;
    this.isArtilleryCrew = Boolean(options.isArtilleryCrew);
    this.isReplacementCrew = Boolean(options.isReplacementCrew);
    this.artilleryRole = options.artilleryRole || null;
    this.artilleryGun = options.artilleryGun || null;
    this.assaultOrder = options.assaultOrder || null;
    this.tacticalBehavior = options.tacticalBehavior || (this.assaultOrder ? 'attack' : 'hold');
    this.holdPosition = options.holdPosition || null;
    this.wavesSurvived = 0;
    this.hasSurvivorGrenade = false;
    this.snowLevel = 0;
    this._playerVx = 0;
    this._playerVy = 0;
    this._mouseWasDown = false;
    this.moveTarget = options.moveTarget || null;
    this.moveSpeed = this.wounded ? 28 : 54;

    this.hitboxRadius = 11.5 * this.scale;
    this.state = SOLDIER_STATE.ALIVE;
    this.aiState = this.moveTarget ? AI_STATE.RETREATING : AI_STATE.IDLE;
    this.hp = options.hp !== undefined ? options.hp : (this.wounded ? 10 : 20);
    this.injurySeverity = 0;
    this.bleedRate = 0;
    this.woundedTime = 0;
    this._bleedPoolTimer = 0;
    this._woundedFallProgress = 0;
    this._deadFallProgress = 0;
    this._woundedBloodSpawned = false;
    this._finalBloodSpawned = false;

    // Tactical cover AI state (periodic scan to avoid scanning every frame)
    this._aiScanTimer = (id % 5) * 0.05;
    this._aiScanInterval = 0.25;
    this._coverSlotPos = null;
    this._coverTank = null;
    this._aiWaypoints = [];
    this._peekTimer = 0;
    this._movePhase = 0;
    this._movementState = 'Idle';
    this._lowAmmoShowTimer = 0;
    this._lowAmmoCooldownTimer = 0;
    this._threatAngle = angle;

    // Individual Weapon Assignment: explicit weaponId, else Soviet Tanker -> PPSh-41; Soviet Inf -> Mosin; German -> Kar98k
    if (options.weaponId && RIFLE_WEAPONS[options.weaponId]) {
      this.weaponCfg = RIFLE_WEAPONS[options.weaponId];
    } else if (this.faction === 'soviet') {
      this.weaponCfg = this.uniformStyle === 'tanker' ? RIFLE_WEAPONS.PPSH_41 : RIFLE_WEAPONS.MOSIN_1891_30;
    } else {
      this.weaponCfg = RIFLE_WEAPONS.KAR98K;
    }
    this.customBattleMode = Boolean(options.customBattleMode);
    if (this.customBattleMode && (this.weaponCfg.id === 'KAR98K' || this.weaponCfg.id === 'MOSIN_1891_30')) {
      this.weaponCfg = { ...this.weaponCfg, visualRangeMeters: 215 };
    }
    this.magAmmo = this.weaponCfg.magCapacity;
    this.reserveAmmo = this.weaponCfg.reserveDefault;
    this.inventory = createSoldierInventory(this, options.inventory || {});
    this._combatTarget = null;
    this._combatTimer = 0;
    this._reloadStepTimer = 0;
    this._boltPhase = 0;
    this._reloadPhase = 0;
    this._drumReloadProgress = 0;
    this._reloadCueStep = 0;
    this._autoFireTimer = 0;
    this._burstRemaining = 0;
    this._aimRaise = 0;
    this._recoilKick = 0;
    const detMeters = this.customBattleMode
      ? Math.max(this.weaponCfg.visualRangeMeters * 1.16, 245)
      : this.weaponCfg.visualRangeMeters;
    this.detection = new DetectionTracker({
      detectionRangePx: detMeters * CONFIG.TANK.PIXELS_PER_METER,
      peripheralRangePx: 210,
      fovHalfAngle: Math.PI * 0.46,
      acquireDelay: 0.55,
      confirmDelay: 0.35,
      loseSightDelay: 1.8,
      searchDuration: 5.0,
    });

    this._idlePhase = Math.random() * Math.PI * 2;
    this._idleSpeed = 1.2 + Math.random() * 0.7;

    // Hit reaction state
    this._hitTimer = 0;
    this._hitDuration = 0.22;
    this._hitTwist = 0;
    this._hitRecoilX = 0;

    // Contextual human behavior & morale state
    this.behaviorState = this.wounded ? BEHAVIOR_STATE.WOUNDED : BEHAVIOR_STATE.IDLE;
    this.morale = 1.0;
    this._behaviorTimer = 0;
    this._voiceCooldown = Math.random() * 1.5;
    this._socialPartner = null;
    this._pendingChatReplyTimer = 0;
    this._lastVoiceCtx = null;
    this._hitRecoilY = 0;

    // Falling & death pose state
    this._fallProgress = 0;
    this._fallDuration = 0.44;
    this._fallDir = id % 2 === 0 ? 1 : -1;
    this._deathSeed = ((id * 1.6180339) % 1);
    this._fallAngleOffset = (this._deathSeed - 0.5) * 0.55;
    this._fallSlideX = 0;
    this._fallSlideY = 0;
    this._bloodSpawned = false;

    // 2D Ragdoll & ejected rifle state (triggered by 85mm cannon blast)
    this._ragdollPose = false;
    this._ragVx = 0;
    this._ragVy = 0;
    this._ragAngVel = 0;
    this._limbs = {
      lArm: { angle: 0, angVel: 0, min: -1.1, max: 0.9 },
      rArm: { angle: 0, angVel: 0, min: -0.9, max: 1.1 },
      lLeg: { angle: 0, angVel: 0, min: -0.75, max: 0.65 },
      rLeg: { angle: 0, angVel: 0, min: -0.65, max: 0.75 },
      head: { angle: 0, angVel: 0, min: -0.45, max: 0.45 },
    };
    this._rifle = {
      active: false,
      settled: false,
      x: x,
      y: y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      angle: angle,
      angVel: 0,
    };

    // Pre-allocated separated body parts for direct 85mm cannon dismemberment (zero GC)
    this._dismembered = false;
    this._debrisParts = [
      { kind: 'torso', x, y, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, angVel: 0, settled: true },
      { kind: 'helmet', x, y, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, angVel: 0, settled: true },
      { kind: 'arm', x, y, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, angVel: 0, settled: true },
      { kind: 'arm', x, y, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, angVel: 0, settled: true },
      { kind: 'leg', x, y, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, angVel: 0, settled: true },
      { kind: 'leg', x, y, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, angVel: 0, settled: true },
    ];
  }

  get alive() {
    return (
      this.state === SOLDIER_STATE.ALIVE ||
      this.state === SOLDIER_STATE.HIT ||
      this.state === SOLDIER_STATE.FALLING_WOUNDED ||
      this.state === SOLDIER_STATE.WOUNDED_IDLE
    );
  }

  get combatCapable() {
    return this.state === SOLDIER_STATE.ALIVE || this.state === SOLDIER_STATE.HIT;
  }

  containsPoint(px, py) {
    if (!this.alive) return false;
    const dx = px - this.x;
    const dy = py - this.y;
    return dx * dx + dy * dy <= this.hitboxRadius * this.hitboxRadius;
  }

  _enterSecondCollapse(particles, dirX = 0, dirY = 0, weaponType = 'mg', blastInfo = null) {
    this._cancelReloadAudio(this._lastVoiceCtx?.sound);
    this.hp = 0;
    this.behaviorState = BEHAVIOR_STATE.DEAD;
    this._pendingChatReplyTimer = 0;
    this._socialPartner = null;
    this._combatTarget = null;
    this.moveTarget = null;
    this.commandOrder = null;

    const intensity = blastInfo && Number.isFinite(blastInfo.intensity) ? blastInfo.intensity : 1.0;
    const isDirect = Boolean(blastInfo && blastInfo.isDirect);
    if (weaponType === 'cannon' && (isDirect || intensity >= 0.42)) {
      if (isDirect) {
        this._triggerDismemberment(Math.atan2(dirY, dirX), particles);
      } else {
        this._triggerRagdoll(Math.atan2(dirY, dirX), intensity, isDirect);
      }
      return true;
    }

    if (this._lastVoiceCtx) {
      this._lastVoiceCtx.voiceSystem?.requestVoice?.(
        this,
        'PAIN_DEATH',
        1,
        this._lastVoiceCtx.lx,
        this._lastVoiceCtx.ly,
        this._lastVoiceCtx.env
      );
    }

    if (this.state === SOLDIER_STATE.FALLING_WOUNDED || this.state === SOLDIER_STATE.WOUNDED_IDLE) {
      this.state = SOLDIER_STATE.FALLING_DEAD;
      this._deadFallProgress = 0;
      this._finalBloodSpawned = false;
    } else {
      this.state = SOLDIER_STATE.FALLING;
      this._fallProgress = 0;
    }
    const slideDist = weaponType === 'cannon' ? 5.5 + intensity * 9.5 : (weaponType === 'crush' ? 3.5 : 4.5);
    this._fallSlideX = dirX * slideDist;
    this._fallSlideY = dirY * slideDist;
    return true;
  }

  takeDamage(dmg, particles, hitX = this.x, hitY = this.y, impactAngle = null, weaponType = 'mg', blastInfo = null) {
    if (
      this.state === SOLDIER_STATE.FALLING ||
      this.state === SOLDIER_STATE.FALLING_DEAD ||
      this.state === SOLDIER_STATE.RAGDOLL ||
      this.state === SOLDIER_STATE.DEAD
    ) {
      return false;
    }

    let dirX;
    let dirY;
    if (impactAngle !== null && Number.isFinite(impactAngle)) {
      dirX = Math.cos(impactAngle);
      dirY = Math.sin(impactAngle);
    } else {
      const dx = this.x - hitX;
      const dy = this.y - hitY;
      const len = Math.hypot(dx, dy);
      if (len > 0.001) {
        dirX = dx / len;
        dirY = dy / len;
      } else {
        dirX = -Math.cos(this.angle);
        dirY = -Math.sin(this.angle);
      }
    }

    const category = classifyDamageCategory(weaponType, blastInfo);
    const prevHp = this.hp;
    this.hp -= dmg;

    if (particles) {
      const splatAngle = Math.atan2(dirY, dirX);
      const bloodCount = weaponType === 'cannon' ? 7 : (weaponType === 'crush' ? 4 : 5);
      particles.spawnBloodSplatter(hitX, hitY, splatAngle, bloodCount);
      if (weaponType === 'crush') {
        particles.spawnTrackDust(this.x, this.y, 0, 0, 0.45, false);
      }
    }

    // Already WOUNDED -> any lethal hit triggers SECOND COLLAPSE -> DEAD
    if (this.state === SOLDIER_STATE.FALLING_WOUNDED || this.state === SOLDIER_STATE.WOUNDED_IDLE) {
      if (this.hp <= 0) {
        return this._enterSecondCollapse(particles, dirX, dirY, weaponType, blastInfo);
      }
      this.bleedRate = Math.min(2.5, this.bleedRate + 0.35);
      return false;
    }

    // Two-stage collapse applies ONLY to serious survivable SMALL_ARMS_DAMAGE
    if (category === DAMAGE_CATEGORY.SMALL_ARMS_DAMAGE) {
      const isSeriousSurvivable =
        dmg >= CASUALTY_CONFIG.SEVERE_SMALL_ARMS_HIT_MIN &&
        dmg < CASUALTY_CONFIG.OVERWHELMING_SMALL_ARMS_DMG &&
        this.hp <= CASUALTY_CONFIG.WOUNDED_HP_THRESHOLD &&
        this.hp > -5;

      if (isSeriousSurvivable) {
        this._cancelReloadAudio(this._lastVoiceCtx?.sound);
        this.hp = Math.max(3, Math.min(8, Math.round(prevHp - dmg * 0.65)));
        this.wounded = true;
        this.injurySeverity = clamp(dmg / 15, 0.7, 1.5);
        this.bleedRate = CASUALTY_CONFIG.BLEED_RATE_PER_SEC * this.injurySeverity;
        this.woundedTime = 0;
        this._bleedPoolTimer = 0.6;
        this._woundedFallProgress = 0;
        this._woundedBloodSpawned = false;
        this.state = SOLDIER_STATE.FALLING_WOUNDED;
        this.behaviorState = BEHAVIOR_STATE.WOUNDED;
        this._pendingChatReplyTimer = 0;
        this._socialPartner = null;
        this._combatTarget = null;
        this.moveTarget = null;
        this._fallSlideX = dirX * 3.2;
        this._fallSlideY = dirY * 3.2;
        this.morale = Math.max(0.1, this.morale - 0.45);
        if (this._lastVoiceCtx) {
          this._lastVoiceCtx.voiceSystem?.requestVoice?.(
            this,
            'WOUNDED_DISTRESS',
            1,
            this._lastVoiceCtx.lx,
            this._lastVoiceCtx.ly,
            this._lastVoiceCtx.env
          );
        }
        return false; // Still alive (WOUNDED), not dead yet
      }

      if (this.hp <= 0) {
        return this._enterSecondCollapse(particles, dirX, dirY, weaponType, blastInfo);
      }
    } else {
      // Heavy projectile / Artillery blast / Crushing -> immediate death when lethal (never WOUNDED stage)
      if (this.hp <= 0) {
        return this._enterSecondCollapse(particles, dirX, dirY, weaponType, blastInfo);
      }
    }

    // Minor / moderate non-lethal hit reaction (remains operational)
    this.state = SOLDIER_STATE.HIT;
    this._hitTimer = this._hitDuration;
    this.morale = Math.max(0.15, this.morale - (this.hp <= 8 ? 0.35 : 0.18));
    if (this.hp <= 8) {
      this.wounded = true;
      this.behaviorState = BEHAVIOR_STATE.WOUNDED;
    } else {
      this.behaviorState = BEHAVIOR_STATE.ALERT;
      this._behaviorTimer = 2.0;
    }
    this._pendingChatReplyTimer = 0;
    this._socialPartner = null;
    if (this._lastVoiceCtx) {
      this._lastVoiceCtx.voiceSystem?.requestVoice?.(
        this,
        this.hp <= 8 ? 'PAIN_SERIOUS' : 'PAIN_MINOR',
        1,
        this._lastVoiceCtx.lx,
        this._lastVoiceCtx.ly,
        this._lastVoiceCtx.env
      );
    }
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    this._hitRecoilX = Math.max(-3.6, Math.min(3.6, (dirX * cos + dirY * sin) * 3.2));
    this._hitRecoilY = Math.max(-3.0, Math.min(3.0, (-dirX * sin + dirY * cos) * 2.6));
    const cross = cos * dirY - sin * dirX;
    this._hitTwist = Math.max(-0.5, Math.min(0.5, cross * 0.65));
    return false;
  }

  _triggerDismemberment(impactAngle, particles) {
    this.state = SOLDIER_STATE.RAGDOLL;
    this._dismembered = true;
    this._ragdollPose = true;

    const spreadOffsets = [0.05, -0.35, -0.75, 0.72, -0.52, 0.48];
    const speedBases = [145, 210, 175, 180, 130, 140];
    const vzBases = [55, 115, 85, 90, 60, 65];

    for (let i = 0; i < this._debrisParts.length; i++) {
      const p = this._debrisParts[i];
      const a = impactAngle + spreadOffsets[i] + (Math.random() - 0.5) * 0.35;
      const spd = speedBases[i] * (0.85 + Math.random() * 0.3);
      p.x = this.x + (Math.random() - 0.5) * 6;
      p.y = this.y + (Math.random() - 0.5) * 6;
      p.z = 5 + Math.random() * 4;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      p.vz = vzBases[i] + Math.random() * 30;
      p.angle = this.angle + (Math.random() - 0.5) * 1.4;
      p.angVel = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 9);
      p.settled = false;
    }

    // Eject Kar98k rifle independently
    const rifleAngle = impactAngle + (Math.random() - 0.5) * 0.85;
    const rifleSpeed = 230 + Math.random() * 90;
    this._rifle.active = true;
    this._rifle.settled = false;
    this._rifle.x = this.x;
    this._rifle.y = this.y;
    this._rifle.z = 7;
    this._rifle.vx = Math.cos(rifleAngle) * rifleSpeed;
    this._rifle.vy = Math.sin(rifleAngle) * rifleSpeed;
    this._rifle.vz = 95 + Math.random() * 35;
    this._rifle.angle = this.angle;
    this._rifle.angVel = (Math.random() < 0.5 ? -1 : 1) * 11;

    if (particles && !this._bloodSpawned) {
      this._bloodSpawned = true;
      particles.spawnBloodPool(this.x, this.y, impactAngle, 10);
    }
  }

  _triggerRagdoll(blastAngle, intensity, isDirect) {
    this.state = SOLDIER_STATE.RAGDOLL;
    this._ragdollPose = true;

    const jitterAngle = blastAngle + (Math.random() - 0.5) * 0.42;
    const power = clamp(isDirect ? 1.0 : intensity, 0.35, 1.0);
    const launchSpeed = (105 + power * 185) * (0.88 + Math.random() * 0.24);

    this._ragVx = Math.cos(jitterAngle) * launchSpeed;
    this._ragVy = Math.sin(jitterAngle) * launchSpeed;
    this._ragAngVel = (Math.random() < 0.5 ? -1 : 1) * (3.2 + power * 6.0);

    // Independent joint impulses for arms, legs, and head
    for (const key of Object.keys(this._limbs)) {
      const limb = this._limbs[key];
      limb.angle = (Math.random() - 0.5) * 0.25;
      limb.angVel = (Math.random() - 0.5) * (6.0 + power * 9.0);
    }

    // Eject Kar98k rifle from hands
    const rifleAngle = blastAngle + (Math.random() - 0.5) * 0.95;
    const rifleSpeed = (135 + power * 195) * (0.85 + Math.random() * 0.3);
    this._rifle.active = true;
    this._rifle.settled = false;
    this._rifle.x = this.x + Math.cos(this.angle) * 6;
    this._rifle.y = this.y + Math.sin(this.angle) * 6;
    this._rifle.z = 6;
    this._rifle.vx = Math.cos(rifleAngle) * rifleSpeed;
    this._rifle.vy = Math.sin(rifleAngle) * rifleSpeed;
    this._rifle.vz = 55 + power * 65;
    this._rifle.angle = this.angle;
    this._rifle.angVel = (Math.random() < 0.5 ? -1 : 1) * (6.5 + power * 8.5);
  }

  _keepClearOfTargets(px, py, radius, targets) {
    let x = clamp(px, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.WIDTH - CONFIG.WORLD.BORDER_PADDING);
    let y = clamp(py, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.HEIGHT - CONFIG.WORLD.BORDER_PADDING);
    for (const t of targets) {
      if (!t || typeof t.getOBB !== 'function') continue;
      const obb = t.getOBB();
      const cos = Math.cos(obb.angle);
      const sin = Math.sin(obb.angle);
      const dx = x - obb.x;
      const dy = y - obb.y;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      const cx = clamp(lx, -obb.halfLength, obb.halfLength);
      const cy = clamp(ly, -obb.halfWidth, obb.halfWidth);
      const diffX = lx - cx;
      const diffY = ly - cy;
      const distSq = diffX * diffX + diffY * diffY;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        let lnx = 0;
        let lny = 0;
        let overlap = 0;
        if (dist > 0.001) {
          lnx = diffX / dist;
          lny = diffY / dist;
          overlap = radius - dist;
        } else {
          lnx = lx >= 0 ? 1 : -1;
          overlap = obb.halfLength - Math.abs(lx) + radius;
        }
        x += (lnx * cos - lny * sin) * overlap;
        y += (lnx * sin + lny * cos) * overlap;
      }
    }
    return { x, y };
  }

  _isSegmentClear(x1, y1, x2, y2, tanks, environment, pad) {
    for (const t of tanks) {
      if (!t || typeof t.getOBB !== 'function') continue;
      if (segmentIntersectsOBB(x1, y1, x2, y2, t.getOBB(), pad)) return false;
    }
    if (environment && environment.obstacles) {
      for (const o of environment.obstacles) {
        if (o.kind !== 'large_tree' || o.state === 'FALLEN') continue;
        // Quick segment-vs-circle check
        const dx = x2 - x1;
        const dy = y2 - y1;
        const lenSq = dx * dx + dy * dy;
        const proj = lenSq > 0 ? clamp(((o.x - x1) * dx + (o.y - y1) * dy) / lenSq, 0, 1) : 0;
        const px = x1 + proj * dx;
        const py = y1 + proj * dy;
        if (Math.hypot(o.x - px, o.y - py) < o.trunkRadius + pad) return false;
      }
    }
    return true;
  }

  _computePathAroundTanks(startX, startY, goalX, goalY, tanks, environment) {
    const pad = this.hitboxRadius + 5;
    if (this._isSegmentClear(startX, startY, goalX, goalY, tanks, environment, pad * 0.75)) {
      return [{ x: goalX, y: goalY }];
    }

    // Find the primary blocking tank and build left/right perimeter routes around its OBB
    let blockingOBB = null;
    for (const t of tanks) {
      if (!t || typeof t.getOBB !== 'function') continue;
      const obb = t.getOBB();
      if (segmentIntersectsOBB(startX, startY, goalX, goalY, obb, pad * 0.75)) {
        blockingOBB = obb;
        break;
      }
    }
    if (!blockingOBB) return [{ x: goalX, y: goalY }];

    const cPad = pad + 12;
    const hl = blockingOBB.halfLength + cPad;
    const hw = blockingOBB.halfWidth + cPad;
    const cos = Math.cos(blockingOBB.angle);
    const sin = Math.sin(blockingOBB.angle);
    const toW = (lx, ly) => ({
      x: clamp(blockingOBB.x + lx * cos - ly * sin, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.WIDTH - CONFIG.WORLD.BORDER_PADDING),
      y: clamp(blockingOBB.y + lx * sin + ly * cos, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.HEIGHT - CONFIG.WORLD.BORDER_PADDING),
    });

    const fl = toW(hl, -hw);
    const rl = toW(-hl, -hw);
    const fr = toW(hl, hw);
    const rr = toW(-hl, hw);
    const sl = toW(0, -hw);
    const sr = toW(0, hw);
    const fc = toW(hl, 0);
    const rc = toW(-hl, 0);

    const candidateRoutes = [
      [fl, rl, { x: goalX, y: goalY }],
      [rl, fl, { x: goalX, y: goalY }],
      [fr, rr, { x: goalX, y: goalY }],
      [rr, fr, { x: goalX, y: goalY }],
      [sl, { x: goalX, y: goalY }],
      [sr, { x: goalX, y: goalY }],
      [fc, { x: goalX, y: goalY }],
      [rc, { x: goalX, y: goalY }],
      [fl, { x: goalX, y: goalY }],
      [rl, { x: goalX, y: goalY }],
      [fr, { x: goalX, y: goalY }],
      [rr, { x: goalX, y: goalY }],
    ];

    let bestRoute = null;
    let bestLen = Infinity;
    for (const route of candidateRoutes) {
      let valid = true;
      let totalLen = 0;
      let px = startX;
      let py = startY;
      for (const wp of route) {
        if (!this._isSegmentClear(px, py, wp.x, wp.y, tanks, environment, pad * 0.6)) {
          valid = false;
          break;
        }
        totalLen += Math.hypot(wp.x - px, wp.y - py);
        px = wp.x;
        py = wp.y;
      }
      if (valid && totalLen < bestLen) {
        bestLen = totalLen;
        bestRoute = route;
      }
    }
    return bestRoute || null;
  }

  getZSCombatProfile() {
    const ZS_COMBAT_PX_PER_M = 4;
    const isDp27 =
      this.weaponId === 'DP_27' ||
      this.weaponCfg?.id === 'DP_27' ||
      this.zsUnitType === 'DP27';
    const isPpsh =
      !isDp27 &&
      (this.weaponId === 'PPSH_41' ||
        this.weaponCfg?.id === 'PPSH_41' ||
        this.weaponCfg?.ammoId === 'SMG_762_25');
    const usingPistol = Boolean(this.usingBackupPistol);
    const baseMeters = usingPistol ? 50 : (isDp27 ? 500 : (isPpsh ? 150 : 800));
    const baseGroundHit = usingPistol ? 0.60 : (isDp27 ? 0.70 : (isPpsh ? 0.65 : 0.75));
    const isSniper = !isPpsh && !isDp27 && this.zsRank === 'SNIPER';
    // Sniper was promoted from Veteran, so Veteran (+20%) and Sniper (+30%) stack additively
    const isVeteran = !isPpsh && !isDp27 && (this.zsRank === 'VETERAN' || this.zsRank === 'SNIPER');
    const onWatchtower = Boolean(this._zsWatchtowerId && !this._zsClimbing);
    const inTrench = Boolean(this.inTrench && !onWatchtower);

    // Additive Accuracy Formula: min(1.0, Base + Veteran(+0.20) + Sniper(+0.30) + Trench(+0.05))
    let additiveBonuses = 0;
    if (isVeteran) additiveBonuses += 0.20;
    if (isSniper) additiveBonuses += 0.30;
    if (inTrench) additiveBonuses += 0.05;
    const stackedGroundAcc = Math.min(1.0, baseGroundHit + additiveBonuses);

    // Pistol NEVER inherits Sniper 2x rifle damage or Sniper 10% headshot
    const damageMultiplier = (!usingPistol && isSniper) ? 2 : 1;
    const headshotChance = (!usingPistol && isSniper) ? 0.10 : null;

    if (onWatchtower) {
      const towerMeters = usingPistol ? 50 : (isDp27 ? 500 : (isPpsh ? 500 : 1200));
      const effRangePx = towerMeters * ZS_COMBAT_PX_PER_M;
      return {
        mode: 'WATCHTOWER',
        rank: this.zsRank || 'RIFLEMAN',
        usingPistol,
        detectionRangeMeters: towerMeters,
        engagementRangeMeters: towerMeters,
        detectionRangePx: effRangePx,
        engagementRangePx: effRangePx,
        hitProbability: stackedGroundAcc * 0.60,
        damageMultiplier,
        headshotChance,
      };
    }
    if (this._zsLogisticsState === 'MovingToSupply' && !this._zsCarryingCrate) {
      return {
        mode: 'MOVING_TO_SUPPLY',
        rank: this.zsRank || 'RIFLEMAN',
        usingPistol,
        detectionRangeMeters: baseMeters,
        engagementRangeMeters: baseMeters,
        detectionRangePx: baseMeters * ZS_COMBAT_PX_PER_M,
        engagementRangePx: baseMeters * ZS_COMBAT_PX_PER_M,
        hitProbability: stackedGroundAcc * 0.60,
        damageMultiplier,
        headshotChance,
      };
    }
    if (inTrench) {
      const trenchMeters = usingPistol ? 50 : baseMeters * 1.20;
      return {
        mode: 'TRENCH',
        rank: this.zsRank || 'RIFLEMAN',
        usingPistol,
        detectionRangeMeters: trenchMeters,
        engagementRangeMeters: trenchMeters,
        detectionRangePx: trenchMeters * ZS_COMBAT_PX_PER_M,
        engagementRangePx: trenchMeters * ZS_COMBAT_PX_PER_M,
        hitProbability: stackedGroundAcc,
        damageMultiplier,
        headshotChance,
      };
    }
    return {
      mode: 'GROUND',
      rank: this.zsRank || 'RIFLEMAN',
      usingPistol,
      detectionRangeMeters: baseMeters,
      engagementRangeMeters: baseMeters,
      detectionRangePx: baseMeters * ZS_COMBAT_PX_PER_M,
      engagementRangePx: baseMeters * ZS_COMBAT_PX_PER_M,
      hitProbability: stackedGroundAcc,
      damageMultiplier,
      headshotChance,
    };
  }

  _hasClearShot(targetX, targetY, tanks, infantry, environment, zsMgr = null) {
    // 1. Large trees & Zombie Survival trees/watchtowers block LOS
    if (environment && environment.obstacles) {
      for (const o of environment.obstacles) {
        if (o.kind !== 'large_tree' || o.state === 'FALLEN') continue;
        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const lenSq = dx * dx + dy * dy;
        const proj = lenSq > 0 ? clamp(((o.x - this.x) * dx + (o.y - this.y) * dy) / lenSq, 0, 1) : 0;
        const px = this.x + proj * dx;
        const py = this.y + proj * dy;
        if (Math.hypot(o.x - px, o.y - py) < o.trunkRadius) return false;
      }
    }
    if (zsMgr) {
      const dx = targetX - this.x;
      const dy = targetY - this.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq > 0) {
        for (const t of zsMgr.deadTrees || []) {
          const proj = clamp(((t.x - this.x) * dx + (t.y - this.y) * dy) / lenSq, 0, 1);
          const px = this.x + proj * dx;
          const py = this.y + proj * dy;
          if (Math.hypot(t.x - px, t.y - py) < (t.trunkRadius || 10)) return false;
        }
        for (const wt of zsMgr.watchtowers || []) {
          if (!wt || wt.destroyed) continue;
          if (this._zsWatchtowerId === wt.id && !this._zsClimbing) continue; // elevated soldier clears own tower railing
          const proj = clamp(((wt.x - this.x) * dx + (wt.y - this.y) * dy) / lenSq, 0, 1);
          const px = this.x + proj * dx;
          const py = this.y + proj * dy;
          if (Math.hypot(wt.x - px, wt.y - py) < (wt.radius || 22)) return false;
        }
      }
    }
    // 2. Friendly tanks block LOS (prevent shooting through friendly armor)
    for (const t of tanks) {
      if (!t || t.faction !== this.faction || typeof t.getOBB !== 'function') continue;
      if (segmentIntersectsOBB(this.x, this.y, targetX, targetY, t.getOBB(), 2)) return false;
    }
    // 3. Friendly infantry block LOS (prevent friendly fire on ground; elevated watchtower soldiers fire over ground & alongside deckmates)
    const onTower = Boolean(this._zsWatchtowerId && !this._zsClimbing);
    for (const other of infantry) {
      if (!other || other === this || !other.alive || other.isZombie || other.faction !== this.faction) continue;
      if (onTower && (!other._zsWatchtowerId || other._zsClimbing || other._zsWatchtowerId === this._zsWatchtowerId)) continue;
      const dx = targetX - this.x;
      const dy = targetY - this.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) continue;
      const proj = ((other.x - this.x) * dx + (other.y - this.y) * dy) / lenSq;
      if (proj <= 0.05 || proj >= 0.95) continue;
      const px = this.x + proj * dx;
      const py = this.y + proj * dy;
      if (Math.hypot(other.x - px, other.y - py) < other.hitboxRadius + 4) return false;
    }
    return true;
  }

  _isTargetValid(tgt, infantry, allowTank = false) {
    if (!tgt || tgt.alive === false || tgt.inVehicle === true || tgt.destroyed || tgt.damageSystem?.vehicleDestroyed) {
      return false;
    }
    if (typeof tgt.getOBB === 'function') {
      if (!allowTank) return false;
      if (tgt.damageSystem?.vehicleAbandoned || tgt.vehicleState === 'BURNING' || tgt.vehicleState === 'BURNT_OUT') {
        return false;
      }
      return true;
    }
    if (tgt.isZombie) return Boolean(tgt.active && tgt.alive);
    return !Array.isArray(infantry) || infantry.includes(tgt);
  }

  _findRepositionPointForLOS(enemyPos, tanks, infantry, environment) {
    if (!enemyPos) return null;
    const baseAng = Math.atan2(enemyPos.y - this.y, enemyPos.x - this.x);
    const stepDists = [65, 110, 155];
    const sideAngles = [Math.PI * 0.45, -Math.PI * 0.45, Math.PI * 0.25, -Math.PI * 0.25, 0];
    for (const d of stepDists) {
      for (const off of sideAngles) {
        const ang = baseAng + off;
        const cx = clamp(this.x + Math.cos(ang) * d, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.WIDTH - CONFIG.WORLD.BORDER_PADDING);
        const cy = clamp(this.y + Math.sin(ang) * d, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.HEIGHT - CONFIG.WORLD.BORDER_PADDING);
        const cleared = this._keepClearOfTargets(cx, cy, this.hitboxRadius + 4, tanks);
        let blocked = false;
        if (environment && environment.obstacles) {
          for (const o of environment.obstacles) {
            if (o.kind === 'large_tree' && o.state !== 'FALLEN' && Math.hypot(cleared.x - o.x, cleared.y - o.y) < o.trunkRadius + 12) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) continue;
        // Check if from (cleared.x, cleared.y) we have LOS to enemyPos
        const savedX = this.x;
        const savedY = this.y;
        this.x = cleared.x;
        this.y = cleared.y;
        const hasShot = this._hasClearShot(enemyPos.x, enemyPos.y, tanks, infantry, environment);
        this.x = savedX;
        this.y = savedY;
        if (hasShot) {
          const path = this._computePathAroundTanks(this.x, this.y, cleared.x, cleared.y, tanks, environment);
          if (path && path.length > 0) return { pos: cleared, path };
        }
      }
    }
    return null;
  }

  _findHostileTarget(tanks, infantry, environment, combatEnabled = false, zombiePool = null, zsMgr = null, towerReserved = null) {
    const zsProfile = zombiePool ? this.getZSCombatProfile() : null;
    const maxRange = zsProfile
      ? zsProfile.engagementRangePx
      : this.weaponCfg.visualRangeMeters * CONFIG.TANK.PIXELS_PER_METER;
    const canEngageTank = Boolean(this.weaponCfg?.antiVehicle);
    const scanList = zombiePool ? zombiePool.queryRadius(this.x, this.y, maxRange) : infantry;

    if (combatEnabled && this.detection) {
      if (this.detection.state !== DETECTION_STATE.ENGAGING || !this.detection.target) {
        return null;
      }
      const t = this.detection.target;
      if (this._isTargetValid(t, infantry, canEngageTank)) {
        const d = Math.hypot(t.x - this.x, t.y - this.y);
        const reservedElsewhere = towerReserved && towerReserved.get(t.id) && towerReserved.get(t.id) !== this.id;
        if (d <= maxRange && !reservedElsewhere && this._hasClearShot(t.x, t.y, tanks, infantry, environment, zsMgr)) {
          return t;
        }
      }
      // If detection locked onto a non-engageable tank or blocked target, check visible hostile infantry/zombies (capped for O(1) cost)
      let bestVis = null;
      let bestVisTier = Infinity;
      let bestVisDist = Infinity;
      let checked = 0;
      for (const other of scanList) {
        if (!other || !other.alive || other.inVehicle || other.faction === this.faction) continue;
        const d = Math.hypot(other.x - this.x, other.y - this.y);
        if (d > maxRange || d >= bestVisDist) continue;
        if (zombiePool && ++checked > 24) break;
        if (!this.detection._canSeeCandidate(this.x, this.y, this.angle, other, environment)) continue;
        if (!this._hasClearShot(other.x, other.y, tanks, infantry, environment, zsMgr)) continue;
        const isReserved = towerReserved && towerReserved.get(other.id) && towerReserved.get(other.id) !== this.id;
        const tier = (other.combatCapable === false ? 1 : 0) + (isReserved ? 2 : 0);
        if (tier < bestVisTier || (tier === bestVisTier && d < bestVisDist)) {
          bestVisTier = tier;
          bestVisDist = d;
          bestVis = other;
        }
      }
      return bestVis;
    }

    let bestInf = null;
    let bestInfTier = Infinity;
    let bestInfDist = Infinity;
    let checked = 0;
    for (const other of scanList) {
      if (!other || !other.alive || other.inVehicle || other.faction === this.faction) continue;
      const d = Math.hypot(other.x - this.x, other.y - this.y);
      if (d <= maxRange && d < bestInfDist) {
        if (zombiePool && ++checked > 16) break;
        if (this._hasClearShot(other.x, other.y, tanks, infantry, environment)) {
          const tier = other.combatCapable === false ? 1 : 0;
          if (tier < bestInfTier || (tier === bestInfTier && d < bestInfDist)) {
            bestInfTier = tier;
            bestInfDist = d;
            bestInf = other;
          }
        }
      }
    }
    if (bestInf) return bestInf;

    if (!canEngageTank) return null;

    let bestTank = null;
    let bestTankDist = Infinity;
    for (const t of tanks) {
      if (!this._isTargetValid(t, infantry, true)) continue;
      if (t.faction === this.faction) continue;
      const d = Math.hypot(t.x - this.x, t.y - this.y);
      if (d <= maxRange && d < bestTankDist && this._hasClearShot(t.x, t.y, tanks, infantry, environment)) {
        bestTankDist = d;
        bestTank = t;
      }
    }
    return bestTank;
  }

  _cancelReloadAudio(sound) {
    if (this._activeReloadKey) {
      sound?.stopReloadSound?.(this._activeReloadKey);
      this._activeReloadKey = null;
    }
    this._reloadCueStep = 0;
  }

  _startReload(sound, listenerX, listenerY) {
    if (
      !this.alive ||
      this.aiState === AI_STATE.RELOADING ||
      this.magAmmo >= this.weaponCfg.magCapacity ||
      this.reserveAmmo <= 0
    ) {
      return false;
    }
    this.aiState = AI_STATE.RELOADING;
    this._autoFireTimer = 0;
    this._reloadPhase = 0;
    this._drumReloadProgress = 0;
    this._reloadCueStep = 0;
    this._reloadSeqId = (this._reloadSeqId || 0) + 1;
    this._activeReloadKey = `inf_${this.id}_${this._reloadSeqId}`;

    if (this.weaponCfg.reloadMethod === 'drum_mag' || this.weaponCfg.reloadMethod === 'pan_mag') {
      this._combatTimer = this.weaponCfg.reloadTime || 2.35;
      sound?.playPPShMech?.('mag_out', this.x, this.y, listenerX, listenerY, this._activeReloadKey);
      this._reloadCueStep = 1;
    } else {
      this._reloadStepTimer = -this.weaponCfg.clipInsertTime;
      const needed = Math.min(this.weaponCfg.magCapacity - this.magAmmo, this.reserveAmmo);
      this._combatTimer = this.weaponCfg.clipInsertTime + needed * this.weaponCfg.reloadPerRoundTime + 0.05;
      sound?.playRifleReloadStage?.('bolt_open', this.weaponCfg.id, this.x, this.y, listenerX, listenerY, this._activeReloadKey);
      this._reloadCueStep = 1;
    }
    return true;
  }

  _stepReload(dt, speedMult, sound, listenerX, listenerY) {
    if (!this.alive || this.isBoardingVehicle) {
      this._cancelReloadAudio(sound);
      return true;
    }
    this._aimRaise = Math.max(0, this._aimRaise - dt * 3);
    this._reloadPhase += dt * 4.5 * speedMult;
    this._combatTimer -= dt * speedMult;
    const rk = this._activeReloadKey || `inf_${this.id}`;

    if (this.weaponCfg.reloadMethod === 'drum_mag' || this.weaponCfg.reloadMethod === 'pan_mag') {
      const total = this.weaponCfg.reloadTime || 2.35;
      this._drumReloadProgress = clamp(1 - this._combatTimer / total, 0, 1);
      if (this._reloadCueStep === 1 && this._drumReloadProgress >= 0.62) {
        sound?.playPPShMech?.('mag_in', this.x, this.y, listenerX, listenerY, rk);
        this._reloadCueStep = 2;
      }
      if (this._combatTimer <= 0) {
        const loadAmt = Math.min(this.weaponCfg.magCapacity - this.magAmmo, this.reserveAmmo);
        this.magAmmo += loadAmt;
        this.reserveAmmo -= loadAmt;
        this._drumReloadProgress = 0;
        this._reloadPhase = 0;
        this._reloadCueStep = 0;
        if (loadAmt > 0) {
          sound?.playPPShMech?.('bolt_rack', this.x, this.y, listenerX, listenerY, rk);
        }
        this._activeReloadKey = null;
        return true;
      }
      return false;
    }

    // Bolt-action stripper clip reload (rounds inserted 1 by 1 with synchronized audio)
    const prevTimer = this._reloadStepTimer;
    this._reloadStepTimer += dt * speedMult;
    if (prevTimer < 0 && this._reloadStepTimer >= 0 && this._reloadCueStep === 1) {
      this._reloadCueStep = 2;
      sound?.playRifleReloadStage?.('clip_insert', this.weaponCfg.id, this.x, this.y, listenerX, listenerY, rk);
    }
    if (
      this._reloadStepTimer >= this.weaponCfg.reloadPerRoundTime &&
      this.magAmmo < this.weaponCfg.magCapacity &&
      this.reserveAmmo > 0
    ) {
      this._reloadStepTimer -= this.weaponCfg.reloadPerRoundTime;
      this.magAmmo += 1;
      this.reserveAmmo -= 1;
      sound?.playRifleReloadStage?.('clip_round', this.weaponCfg.id, this.x, this.y, listenerX, listenerY, rk);
    }
    if (this.magAmmo >= this.weaponCfg.magCapacity || this.reserveAmmo <= 0 || this._combatTimer <= 0) {
      this._reloadPhase = 0;
      if (this._reloadCueStep === 2) {
        sound?.playRifleReloadStage?.('clip_eject', this.weaponCfg.id, this.x, this.y, listenerX, listenerY, rk);
      }
      this._reloadCueStep = 0;
      sound?.playRifleReloadStage?.('bolt_close', this.weaponCfg.id, this.x, this.y, listenerX, listenerY, rk);
      this._activeReloadKey = null;
      return true;
    }
    return false;
  }

  _stepBoltCycleAudio(sound, listenerX, listenerY) {
    const rk = `bolt_${this.id}`;
    if (this._boltCueStep === 0 && this._boltPhase >= 0.08) {
      this._boltCueStep = 1;
      sound?.playBoltActionStage?.('bolt_lift_pull', this.weaponCfg.id, this.x, this.y, listenerX, listenerY, rk);
    } else if (this._boltCueStep === 1 && this._boltPhase >= 0.40) {
      this._boltCueStep = 2;
      sound?.playBoltActionStage?.('casing_eject', this.weaponCfg.id, this.x, this.y, listenerX, listenerY, rk);
    } else if (this._boltCueStep === 2 && this._boltPhase >= 0.72) {
      this._boltCueStep = 3;
      sound?.playBoltActionStage?.('bolt_push_lock', this.weaponCfg.id, this.x, this.y, listenerX, listenerY, rk);
    }
  }

  _fireWeaponRound(fireAngle, aiContext) {
    if (this._zsCarryingCrate || this._zsClimbing) return false;
    const {
      projectiles = null,
      particles = null,
      sound = null,
      listenerX = this.x,
      listenerY = this.y,
      zombiePool = null,
    } = aiContext;
    const usingPistol = Boolean(this.usingBackupPistol);
    if (!usingPistol && this.magAmmo <= 0) return false;
    if (!projectiles) return false;

    if (!usingPistol) {
      this.magAmmo -= 1;
    }
    const isSMG = !usingPistol && this.weaponCfg.action === 'full-auto';
    const muzzleDist = (usingPistol ? 14 : (isSMG ? 15.5 : 17)) * this.scale;
    const mx = this.x + Math.cos(fireAngle) * muzzleDist;
    const my = this.y + Math.sin(fireAngle) * muzzleDist;

    let actualAngle = fireAngle;
    let extra = null;
    let shotDamage = usingPistol ? 5 : (this.weaponCfg.damage ?? 15);
    let ammoId = usingPistol ? 'PISTOL_762' : this.weaponCfg.ammoId;
    let projSpeed = usingPistol ? 680 : this.weaponCfg.projectileSpeed;
    if (zombiePool || this._zsMode) {
      const profile = this.getZSCombatProfile();
      const intendedHit = Math.random() < profile.hitProbability;
      if (!intendedHit) {
        const missSign = Math.random() < 0.5 ? -1 : 1;
        actualAngle += missSign * (0.14 + Math.random() * 0.14);
      }
      shotDamage *= profile.damageMultiplier || 1;
      extra = {
        zsIntendedHit: intendedHit,
        maxRangePx: profile.engagementRangePx,
        isSniper: !usingPistol && profile.rank === 'SNIPER',
        isPistol: usingPistol,
      };
    }

    projectiles.spawnRifleBullet(
      mx,
      my,
      actualAngle,
      ammoId,
      this.faction,
      this.id,
      projSpeed,
      shotDamage,
      extra
    );
    particles?.spawnMGMuzzleFlash?.(mx, my, fireAngle);
    const obstructed = Boolean(
      aiContext.environment &&
      typeof aiContext.environment.hasLineOfSight === 'function' &&
      !aiContext.environment.hasLineOfSight(listenerX, listenerY, mx, my)
    );
    if (isSMG) {
      sound?.playPPShShot?.(mx, my, listenerX, listenerY, obstructed);
      this._recoilKick = 0.44;
    } else {
      const inTrench = Boolean(aiContext.environment?.trenchSystem?.getTrenchStateAt?.(mx, my)?.inTrench);
      const envType = inTrench ? 'trench' : 'open';
      sound?.playRifleShot?.(this.weaponCfg.id, mx, my, listenerX, listenerY, obstructed, envType);
      this._recoilKick = 1.0;
    }
    aiContext.voiceSystem?.emitSoundEvent?.({
      x: mx,
      y: my,
      kind: isSMG ? 'mg' : 'rifle',
      faction: this.faction,
      radius: isSMG ? 360 : 320,
      soldiers: aiContext.infantry || [],
      environment: aiContext.environment || null,
      listenerX,
      listenerY,
    });
    return true;
  }

  _updateRifleCombat(dt, aiContext) {
    const {
      tanks = [],
      infantry = [],
      environment = null,
      projectiles = null,
      particles = null,
      sound = null,
      listenerX = this.x,
      listenerY = this.y,
      combatEnabled = false,
    } = aiContext;
    if (this._recoilKick > 0) {
      this._recoilKick = Math.max(0, this._recoilKick - dt * 12);
    }
    if (this._zsCarryingCrate || this._zsClimbing) {
      return;
    }

    const zombiePool = aiContext.zombiePool || null;
    const zsMgr = aiContext.zombieSurvival || null;
    let towerReserved = null;
    if (this._zsWatchtowerId && aiContext.towerReservedTargets) {
      towerReserved = aiContext.towerReservedTargets.get(this._zsWatchtowerId);
      if (!towerReserved) {
        towerReserved = new Map();
        aiContext.towerReservedTargets.set(this._zsWatchtowerId, towerReserved);
      }
    }

    if (combatEnabled && this.detection) {
      const onWatchtower = Boolean(this._zsWatchtowerId && !this._zsClimbing);
      this.detection.fovHalfAngle = onWatchtower ? Math.PI : Math.PI * 0.45;
      if (zombiePool) {
        this._zsMode = true;
        const prof = this.getZSCombatProfile();
        this.detection.detectionRangePx = prof.detectionRangePx;
      }
      const escortPos = this._zsEscortPriorityPos || null;
      const candidates = [];
      if (zombiePool) {
        // Use spatial grid query capped to nearest 12 zombies (prioritizing threats near active supply convoy or unreserved tower targets)
        const near = zombiePool.queryRadius(this.x, this.y, this.detection.detectionRangePx);
        if (near.length > 1) {
          if (escortPos) {
            near.sort((a, b) => {
              const daConvoy = Math.hypot(a.x - escortPos.x, a.y - escortPos.y);
              const dbConvoy = Math.hypot(b.x - escortPos.x, b.y - escortPos.y);
              const sa = (daConvoy <= 260 ? daConvoy * 0.40 : daConvoy) + Math.hypot(a.x - this.x, a.y - this.y) * 0.55;
              const sb = (dbConvoy <= 260 ? dbConvoy * 0.40 : dbConvoy) + Math.hypot(b.x - this.x, b.y - this.y) * 0.55;
              return sa - sb;
            });
          } else if (towerReserved) {
            near.sort((a, b) => {
              const ar = towerReserved.get(a.id) && towerReserved.get(a.id) !== this.id ? 900 : 0;
              const br = towerReserved.get(b.id) && towerReserved.get(b.id) !== this.id ? 900 : 0;
              return (Math.hypot(a.x - this.x, a.y - this.y) + ar) - (Math.hypot(b.x - this.x, b.y - this.y) + br);
            });
          } else if (near.length > 12) {
            near.sort((a, b) => ((a.x - this.x) ** 2 + (a.y - this.y) ** 2) - ((b.x - this.x) ** 2 + (b.y - this.y) ** 2));
          }
        }
        const limit = Math.min(12, near.length);
        for (let i = 0; i < limit; i++) candidates.push(near[i]);
      } else {
        for (const other of infantry) {
          if (other.alive && !other.inVehicle && other.faction !== this.faction) candidates.push(other);
        }
      }
      for (const t of tanks) {
        if (
          t &&
          t.faction !== this.faction &&
          !t.destroyed &&
          !t.damageSystem?.vehicleDestroyed &&
          !t.damageSystem?.vehicleAbandoned &&
          t.vehicleState !== 'BURNING' &&
          t.vehicleState !== 'BURNT_OUT'
        ) {
          candidates.push(t);
        }
      }
      this.detection.update(dt, {
        observerX: this.x,
        observerY: this.y,
        observerAngle: this.angle,
        candidates,
        environment,
        preferInfantry: true,
      });
    }

    if (this._combatTarget && !this._isTargetValid(this._combatTarget, infantry, Boolean(this.weaponCfg?.antiVehicle))) {
      this._combatTarget = null;
      this._aimRaise = 0;
    }

    const speedMult = this.wounded ? 0.65 : 1.0;

    // 1. Handle active RELOADING
    if (this.aiState === AI_STATE.RELOADING) {
      if (this._stepReload(dt, speedMult, sound, listenerX, listenerY)) {
        this.aiState = this._coverSlotPos ? AI_STATE.CROUCHING : AI_STATE.IDLE;
      }
      return true;
    }

    // 2. Handle active CYCLING_BOLT after firing a round
    if (this.aiState === AI_STATE.CYCLING_BOLT) {
      this._combatTimer -= dt * speedMult;
      this._boltPhase = 1 - Math.max(0, this._combatTimer / this.weaponCfg.boltCycleTime);
      this._stepBoltCycleAudio(sound, listenerX, listenerY);
      if (this._combatTimer <= 0) {
        this._boltPhase = 0;
        if (this.magAmmo <= 0 && this.reserveAmmo > 0) {
          this._startReload(sound, listenerX, listenerY);
        } else {
          this.aiState = this._coverSlotPos ? AI_STATE.CROUCHING : AI_STATE.IDLE;
        }
      }
      return true;
    }

    // Auto-switch to backup pistol when primary mag + reserve are exhausted; restore primary when resupplied
    if (zombiePool || this._zsMode) {
      this.usingBackupPistol = this.magAmmo <= 0 && this.reserveAmmo <= 0;
    }

    // Need magazine check before engaging (backup pistol has unlimited emergency rounds within 50m)
    if (!this.usingBackupPistol && this.magAmmo <= 0) {
      if (this.reserveAmmo > 0) {
        this._startReload(sound, listenerX, listenerY);
        return true;
      }
      return false; // Completely out of ammo
    }

    // Do not interrupt active retreating; allow advancing/cover-moving soldiers to halt & fire when a target enters effective range with clear LOS
    if (this.aiState === AI_STATE.RETREATING) {
      this._aimRaise = Math.max(0, this._aimRaise - dt * 4);
      return false;
    }
    if (
      this.aiState === AI_STATE.TAKING_COVER ||
      this.aiState === AI_STATE.WALKING ||
      this.aiState === AI_STATE.RUNNING
    ) {
      const moveFireTarget = this._findHostileTarget(tanks, infantry, environment, combatEnabled, aiContext.zombiePool || null, zsMgr, towerReserved);
      if (moveFireTarget) {
        this._aiWaypoints = [];
        this.moveTarget = null;
        this._coverSlotPos = null;
        this._combatTarget = moveFireTarget;
        this.aiState = AI_STATE.TURNING_TO_TARGET;
        this._aimRaise = 0;
        return true;
      }
      this._aimRaise = Math.max(0, this._aimRaise - dt * 4);
      return false;
    }

    // 3. Detect & engage hostile target if clear LOS
    if (this.aiState === AI_STATE.TURNING_TO_TARGET || this.aiState === AI_STATE.AIMING || this.aiState === AI_STATE.FIRING) {
      const tgt = this._combatTarget;
      const canEngageTank = Boolean(this.weaponCfg?.antiVehicle);
      const tgtInvalid = !this._isTargetValid(tgt, infantry, canEngageTank);
      if (tgtInvalid || !this._hasClearShot(tgt.x, tgt.y, tanks, infantry, environment, zsMgr)) {
        this._combatTarget = null;
        this._aimRaise = 0;
        this.aiState = this._coverSlotPos ? AI_STATE.CROUCHING : AI_STATE.IDLE;
        return false;
      }

      const targetAngle = Math.atan2(tgt.y - this.y, tgt.x - this.x);
      let diff = ((targetAngle - this.angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

      if (this.aiState === AI_STATE.TURNING_TO_TARGET) {
        const turnStep = 5.5 * speedMult * dt;
        if (Math.abs(diff) <= turnStep) {
          this.angle = targetAngle;
          this.baseAngle = targetAngle;
          this.aiState = AI_STATE.AIMING;
          this._combatTimer = this.weaponCfg.aimTime;
        } else {
          this.angle += Math.sign(diff) * turnStep;
          this.baseAngle = this.angle;
        }
        return true;
      }

      if (this.aiState === AI_STATE.AIMING) {
        this.angle = targetAngle;
        this.baseAngle = targetAngle;
        this._aimRaise = Math.min(1, this._aimRaise + dt * 4);
        this._combatTimer -= dt * speedMult;
        if (this._combatTimer <= 0) {
          this.aiState = AI_STATE.FIRING;
        }
        return true;
      }

      if (this.aiState === AI_STATE.FIRING) {
        if (this.usingBackupPistol) {
          if (projectiles) {
            const spread = (Math.random() - 0.5) * 0.08;
            this._fireWeaponRound(targetAngle + spread, aiContext);
          }
          this.aiState = AI_STATE.AIMING;
          this._combatTimer = 0.45;
          return true;
        }
        if (this.weaponCfg.action === 'full-auto') {
          if (this._burstRemaining <= 0) this._burstRemaining = 4 + Math.floor(Math.random() * 3);
          this._autoFireTimer -= dt;
          if (this._autoFireTimer <= 0 && this.magAmmo > 0 && projectiles) {
            this._autoFireTimer += this.weaponCfg.shotInterval;
            const isCrouched = Boolean(this._coverSlotPos);
            const stanceMod = isCrouched ? 0.72 : 1.15;
            const woundMod = this.wounded ? 1.8 : 1.0;
            const spread = (Math.random() - 0.5) * 2 * this.weaponCfg.baseSpreadRad * stanceMod * woundMod;
            this._fireWeaponRound(targetAngle + spread, aiContext);
            this._burstRemaining -= 1;
          }
          if (this.magAmmo <= 0) {
            this._burstRemaining = 0;
            if (this.reserveAmmo > 0) this._startReload(sound, listenerX, listenerY);
            else this.aiState = this._coverSlotPos ? AI_STATE.CROUCHING : AI_STATE.IDLE;
          } else if (this._burstRemaining <= 0) {
            this.aiState = AI_STATE.AIMING;
            this._combatTimer = 0.35;
          }
          return true;
        }

        if (this.magAmmo > 0 && projectiles) {
          const isCrouched = Boolean(this._coverSlotPos);
          const stanceMod = isCrouched ? 0.65 : 1.15;
          const trenchMod = this.inTrench ? 0.62 : 1.0;
          const woundMod = this.wounded ? 1.8 : 1.0;
          let distAndCondMod = 1.0;
          if (this.customBattleMode && tgt) {
            const maxR = this.weaponCfg.visualRangeMeters * CONFIG.TANK.PIXELS_PER_METER;
            const dRatio = Math.min(1.4, Math.hypot(tgt.x - this.x, tgt.y - this.y) / Math.max(1, maxR));
            const distMod = 0.72 + dRatio * 1.18;
            const tgtMoving =
              Math.hypot(tgt.vx || 0, tgt.vy || 0) > 4 ||
              tgt.aiState === AI_STATE.RUNNING ||
              tgt.aiState === AI_STATE.WALKING;
            const moveMod = tgtMoving ? 1.28 : 1.0;
            const suppMod = this.morale < 0.75 ? 1.35 : 1.0;
            distAndCondMod = distMod * moveMod * suppMod;
          }
          const spread = (Math.random() - 0.5) * 2 * this.weaponCfg.baseSpreadRad * stanceMod * trenchMod * woundMod * distAndCondMod;
          this._fireWeaponRound(targetAngle + spread, aiContext);
        }
        this.aiState = AI_STATE.CYCLING_BOLT;
        this._combatTimer = this.weaponCfg.boltCycleTime;
        this._boltPhase = 0;
        this._boltCueStep = 0;
        return true;
      }
    }

    // Periodic target acquisition when idle / crouching / peeking
    if (this._aiScanTimer <= 0.05) {
      const tgt = this._findHostileTarget(tanks, infantry, environment, combatEnabled, aiContext.zombiePool || null, zsMgr, towerReserved);
      if (tgt && towerReserved) {
        towerReserved.set(tgt.id, this.id);
      }
      if (tgt) {
        this._combatTarget = tgt;
        this.aiState = AI_STATE.TURNING_TO_TARGET;
        return true;
      }
    }
    return false;
  }

  _updatePlayerControlled(dt, aiContext) {
    const {
      tanks = [],
      environment = null,
      input = null,
      mouseWorld = null,
      projectiles = null,
      particles = null,
      sound = null,
      listenerX = this.x,
      listenerY = this.y,
    } = aiContext || {};

    if (this._recoilKick > 0) {
      this._recoilKick = Math.max(0, this._recoilKick - dt * 12);
    }

    // 1. Normalized WASD movement (independent of rifle aim direction)
    let ix = 0;
    let iy = 0;
    if (input) {
      if (input.isDown('KeyW')) iy -= 1;
      if (input.isDown('KeyS')) iy += 1;
      if (input.isDown('KeyA')) ix -= 1;
      if (input.isDown('KeyD')) ix += 1;
    }

    const maxSpd = this.wounded ? 36 : 62;
    let targetVx = 0;
    let targetVy = 0;
    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      targetVx = (ix / len) * maxSpd;
      targetVy = (iy / len) * maxSpd;
    }

    const lerpRate = 1 - Math.exp(-12 * dt);
    this._playerVx += (targetVx - this._playerVx) * lerpRate;
    this._playerVy += (targetVy - this._playerVy) * lerpRate;

    const spd = Math.hypot(this._playerVx, this._playerVy);
    const isMoving = spd > 1.5;
    if (isMoving) {
      const moveDist = spd * dt;
      const steps = Math.max(1, Math.ceil(moveDist / 6));
      const stepVx = (this._playerVx * dt) / steps;
      const stepVy = (this._playerVy * dt) / steps;
      for (let sIdx = 0; sIdx < steps; sIdx++) {
        this.x += stepVx;
        this.y += stepVy;
        const cleared = this._keepClearOfTargets(this.x, this.y, this.hitboxRadius + 3, tanks);
        this.x = cleared.x;
        this.y = cleared.y;
        if (environment && environment.obstacles) {
          for (const o of environment.obstacles) {
            if (o.kind !== 'large_tree' || o.state === 'FALLEN') continue;
            const odx = this.x - o.x;
            const ody = this.y - o.y;
            const od = Math.hypot(odx, ody);
            const minD = o.trunkRadius + this.hitboxRadius;
            if (od > 0.001 && od < minD) {
              this.x = o.x + (odx / od) * minD;
              this.y = o.y + (ody / od) * minD;
            }
          }
        }
      }
      this._movePhase += dt * (spd * 0.2);
    } else {
      this._playerVx = 0;
      this._playerVy = 0;
    }

    // 2. Independent World-Space Mouse Aiming
    if (mouseWorld) {
      this.angle = Math.atan2(mouseWorld.y - this.y, mouseWorld.x - this.x);
      this.baseAngle = this.angle;
      this._aimRaise = Math.min(1, this._aimRaise + dt * 5);
    } else if (isMoving) {
      this.angle = Math.atan2(this._playerVy, this._playerVx);
      this.baseAngle = this.angle;
    }

    // 2b. Player Infantry Weapon Switching (1, 2, 3, 4), Bayonet Toggle (Q), & Melee Thrust (F)
    if (!this.inventory) {
      this.inventory = createSoldierInventory(this);
    }
    const inv = this.inventory;
    inv.meleeCooldown = Math.max(0, inv.meleeCooldown - dt);
    inv.meleeLungePhase = Math.max(0, inv.meleeLungePhase - dt * 3.5);
    if (inv.activeMode === 'THROWING') {
      inv.throwTimer = Math.max(0, inv.throwTimer - dt);
      if (inv.throwTimer <= 0) {
        inv.activeMode = inv.bayonetEquipped ? 'BAYONET' : 'PRIMARY';
      }
    }

    this._prevSlotKeys = this._prevSlotKeys || {};
    if (input) {
      const slotMap = [
        ['Digit1', 'SLOT_1'],
        ['Digit2', 'SLOT_2'],
        ['Digit3', 'SLOT_3'],
        ['Digit4', 'SLOT_4'],
        ['KeyQ', 'TOGGLE_BAYONET'],
      ];
      for (const [code, action] of slotMap) {
        const down = Boolean(input.isDown(code));
        if (down && !this._prevSlotKeys[code]) {
          selectSoldierWeaponSlot(this, action, aiContext?.onHudNotice || null);
        }
        this._prevSlotKeys[code] = down;
      }

      const fDown = Boolean(input.isDown('KeyF'));
      if (fDown && !this._prevSlotKeys.KeyF) {
        performSoldierMeleeThrust(this, aiContext?.infantry || [], particles, environment);
      }
      this._prevSlotKeys.KeyF = fDown;

      const rDown = Boolean(input.isDown('KeyR'));
      if (rDown && !this._prevSlotKeys.KeyR) {
        if (inv.selectedSlot === 'SIDEARM') {
          const need = inv.sidearmMagCap - inv.sidearmMag;
          if (need > 0 && inv.sidearmReserve > 0) {
            const load = Math.min(need, inv.sidearmReserve);
            inv.sidearmMag += load;
            inv.sidearmReserve -= load;
          }
        } else if (inv.selectedSlot === 'PRIMARY') {
          this._startReload(sound, listenerX, listenerY);
        }
      }
      this._prevSlotKeys.KeyR = rDown;
    }

    // 3. Weapon State Machine (Full-Auto PPSh-41 vs Bolt-Action Rifle)
    const speedMult = this.wounded ? 0.65 : 1.0;
    if (this.aiState === AI_STATE.RELOADING) {
      if (this._stepReload(dt, speedMult, sound, listenerX, listenerY)) {
        this.aiState = isMoving ? AI_STATE.WALKING : AI_STATE.IDLE;
      }
      this._mouseWasDown = Boolean(input && input.mouseLeftDown);
      return;
    }

    if (this.aiState === AI_STATE.CYCLING_BOLT) {
      this._combatTimer -= dt * speedMult;
      this._boltPhase = 1 - Math.max(0, this._combatTimer / this.weaponCfg.boltCycleTime);
      this._stepBoltCycleAudio(sound, listenerX, listenerY);
      if (this._combatTimer <= 0) {
        this._boltPhase = 0;
        if (this.magAmmo <= 0 && this.reserveAmmo > 0 && inv.selectedSlot === 'PRIMARY') {
          this._startReload(sound, listenerX, listenerY);
        } else {
          this.aiState = isMoving ? AI_STATE.WALKING : AI_STATE.IDLE;
        }
      }
      this._mouseWasDown = Boolean(input && input.mouseLeftDown);
      return;
    }

    if (inv.selectedSlot === 'PRIMARY' && this.magAmmo <= 0 && this.reserveAmmo > 0) {
      this._startReload(sound, listenerX, listenerY);
      this._mouseWasDown = Boolean(input && input.mouseLeftDown);
      return;
    }

    // 4. Firing / Throwing / Melee based on selected weapon slot
    const mouseDown = Boolean(input && input.mouseLeftDown && !input._mouseOverHud);
    const freshClick = mouseDown && !this._mouseWasDown;
    this._mouseWasDown = mouseDown;

    if (inv.selectedSlot === 'FRAG') {
      if (freshClick) {
        if (inv.fragGrenades > 0 && aiContext?.throwables && mouseWorld) {
          inv.fragGrenades -= 1;
          inv.activeMode = 'THROWING';
          inv.throwTimer = 0.38;
          aiContext.throwables.spawnThrowable({
            kind: 'frag',
            weaponId: inv.fragGrenadeId,
            faction: this.faction,
            owner: this,
            startX: this.x,
            startY: this.y,
            targetX: mouseWorld.x,
            targetY: mouseWorld.y,
          });
          if (inv.fragGrenades <= 0) {
            inv.selectedSlot = 'PRIMARY';
          }
        } else {
          aiContext?.onHudNotice?.('NO FRAG GRENADES REMAINING');
        }
      }
      this.aiState = isMoving ? AI_STATE.WALKING : AI_STATE.IDLE;
      return;
    }

    if (inv.selectedSlot === 'INCENDIARY') {
      if (freshClick) {
        if (inv.incendiaries > 0 && aiContext?.throwables && mouseWorld) {
          inv.incendiaries -= 1;
          inv.activeMode = 'THROWING';
          inv.throwTimer = 0.38;
          aiContext.throwables.spawnThrowable({
            kind: 'incendiary',
            weaponId: inv.incendiaryId,
            faction: this.faction,
            owner: this,
            startX: this.x,
            startY: this.y,
            targetX: mouseWorld.x,
            targetY: mouseWorld.y,
          });
          if (inv.incendiaries <= 0) {
            inv.selectedSlot = 'PRIMARY';
          }
        } else {
          aiContext?.onHudNotice?.('NO INCENDIARY WEAPONS REMAINING');
        }
      }
      this.aiState = isMoving ? AI_STATE.WALKING : AI_STATE.IDLE;
      return;
    }

    if (inv.selectedSlot === 'SIDEARM') {
      if (freshClick) {
        if (inv.sidearmMag <= 0 && inv.sidearmReserve > 0) {
          const load = Math.min(inv.sidearmMagCap, inv.sidearmReserve);
          inv.sidearmMag += load;
          inv.sidearmReserve -= load;
        }
        if (inv.sidearmMag > 0 && projectiles) {
          inv.sidearmMag -= 1;
          this._recoilKick = 0.7;
          const mx = this.x + Math.cos(this.angle) * 14;
          const my = this.y + Math.sin(this.angle) * 14;
          const spread = (Math.random() - 0.5) * 0.055;
          projectiles.spawnRifleBullet(mx, my, this.angle + spread, 'SMG_762_25', this.faction, this.id, 620, 12);
          sound?.playRifleShot?.('PPSH_41', mx, my, listenerX, listenerY, false, 'open');
        } else {
          aiContext?.onHudNotice?.('SIDEARM OUT OF AMMO');
        }
      }
      this.aiState = isMoving ? AI_STATE.WALKING : AI_STATE.IDLE;
      return;
    }

    // If bayonet is attached and an enemy is right within bayonet reach on click, execute bayonet thrust
    if (freshClick && inv.bayonetEquipped && inv.hasBayonet && inv.meleeCooldown <= 0) {
      const res = performSoldierMeleeThrust(this, aiContext?.infantry || [], particles, environment);
      if (res.hit) {
        return;
      }
    }

    if (this.weaponCfg.action === 'full-auto') {
      if (!mouseDown) {
        this._autoFireTimer = Math.max(0, this._autoFireTimer - dt);
        this.aiState = isMoving ? AI_STATE.WALKING : AI_STATE.IDLE;
        return;
      }
      if (this.magAmmo <= 0) {
        if (freshClick) sound?.playPPShMech?.('dry_fire', this.x, this.y, listenerX, listenerY);
        this.aiState = isMoving ? AI_STATE.WALKING : AI_STATE.IDLE;
        return;
      }
      this._autoFireTimer -= dt;
      let firedThisStep = 0;
      const moveMod = isMoving ? 1.65 : 0.85;
      const woundMod = this.wounded ? 1.65 : 1.0;
      while (this._autoFireTimer <= 0 && this.magAmmo > 0 && firedThisStep < 2) {
        this._autoFireTimer += this.weaponCfg.shotInterval;
        const spread = (Math.random() - 0.5) * 2 * this.weaponCfg.baseSpreadRad * moveMod * woundMod;
        this._fireWeaponRound(this.angle + spread, aiContext);
        firedThisStep++;
      }
      if (this.magAmmo <= 0 && this.reserveAmmo > 0) {
        this._startReload(sound, listenerX, listenerY);
        return;
      }
      this.aiState = AI_STATE.FIRING;
      return;
    }

    if (freshClick && this.magAmmo > 0 && projectiles) {
      const moveMod = isMoving ? 1.85 : 0.75;
      const woundMod = this.wounded ? 1.8 : 1.0;
      const spread = (Math.random() - 0.5) * 2 * this.weaponCfg.baseSpreadRad * moveMod * woundMod;
      this._fireWeaponRound(this.angle + spread, aiContext);
      this.aiState = AI_STATE.CYCLING_BOLT;
      this._combatTimer = this.weaponCfg.boltCycleTime;
      this._boltPhase = 0;
      this._boltCueStep = 0;
      return;
    }

    this.aiState = isMoving ? AI_STATE.WALKING : AI_STATE.IDLE;
  }

  _updateTacticalAI(dt, aiContext) {
    if (this.isHmgOperator && this.hmgEmplacement && !this.hmgEmplacement.destroyed) {
      return;
    }
    if (this.isArtilleryCrew && this.artilleryGun && !this.artilleryGun.destroyed) {
      return;
    }
    if (this._crewAssign) {
      return;
    }
    if (this._zsDeliverAnimTimer > 0) {
      this._zsDeliverAnimTimer = Math.max(0, this._zsDeliverAnimTimer - dt);
      if (this._zsDeliverAnimTimer === 0) {
        this._zsLogisticsState = 'Combat';
      }
    }
    if (this._zsMode || aiContext?.zombiePool || this._zsTowerGarrison) {
      const isDp27Weapon = this.weaponId === 'DP_27' || this.weaponCfg?.id === 'DP_27' || this.zsUnitType === 'DP27';
      const isPpshWeapon =
        !isDp27Weapon &&
        (this.weaponId === 'PPSH_41' ||
          this.weaponCfg?.id === 'PPSH_41' ||
          this.weaponCfg?.ammoId === 'SMG_762_25');
      const lowThresh = isDp27Weapon ? 14 : (isPpshWeapon ? 20 : 5);
      const totalPrimary = (this.magAmmo || 0) + (this.reserveAmmo || 0);
      if (totalPrimary > lowThresh) {
        this._lowAmmoShowTimer = 0;
        this._lowAmmoCooldownTimer = 0;
      } else {
        if (this._lowAmmoShowTimer > 0) this._lowAmmoShowTimer = Math.max(0, this._lowAmmoShowTimer - dt);
        if (this._lowAmmoCooldownTimer > 0) this._lowAmmoCooldownTimer = Math.max(0, this._lowAmmoCooldownTimer - dt);
        if (this._lowAmmoShowTimer <= 0 && this._lowAmmoCooldownTimer <= 0) {
          this._lowAmmoShowTimer = 2.8;
          this._lowAmmoCooldownTimer = 5.5;
        }
      }
    }
    if (this._zsLogisticsGoal) {
      this._aiScanTimer -= dt;
      if (this._aiScanTimer <= 0) {
        this._aiScanTimer = this._aiScanInterval;
      }
      const gx = this._zsLogisticsGoal.x;
      const gy = this._zsLogisticsGoal.y;
      const dx = gx - this.x;
      const dy = gy - this.y;
      const dist = Math.hypot(dx, dy);
      const carryMult = this._zsCarryingCrate ? 0.60 : 1.0; // exact 40% speed reduction while carrying crate
      const spd = this.moveSpeed * carryMult;
      this.inTrench = false;
      this._coverSlotPos = null;
      this._aiWaypoints = [];
      if (dist > 2.5) {
        let dirX = dx / dist;
        let dirY = dy / dist;
        // Local hazard & obstacle avoidance around zombies, trees, watchtowers, and barbed wire
        if (aiContext?.zombiePool) {
          const nearZ = aiContext.zombiePool.queryRadius(this.x, this.y, 44);
          for (const z of nearZ) {
            if (!z.alive) continue;
            const zx = this.x - z.x;
            const zy = this.y - z.y;
            const zd = Math.hypot(zx, zy) || 1;
            if (zd < 38) {
              const w = ((38 - zd) / 38) * 1.45;
              dirX += (zx / zd) * w;
              dirY += (zy / zd) * w;
            }
          }
        }
        const zsMgr = aiContext?.zombieSurvival;
        if (zsMgr) {
          for (const wt of zsMgr.watchtowers || []) {
            if (wt.destroyed) continue;
            const wx = this.x - wt.x;
            const wy = this.y - wt.y;
            const wd = Math.hypot(wx, wy) || 1;
            if (wd < 36) {
              dirX += (wx / wd) * 1.6;
              dirY += (wy / wd) * 1.6;
            }
          }
          for (const t of zsMgr.deadTrees || []) {
            const tx = this.x - t.x;
            const ty = this.y - t.y;
            const td = Math.hypot(tx, ty) || 1;
            if (td < (t.trunkRadius || 10) + 16) {
              dirX += (tx / td) * 1.4;
              dirY += (ty / td) * 1.4;
            }
          }
        }
        const nLen = Math.hypot(dirX, dirY) || 1;
        dirX /= nLen;
        dirY /= nLen;
        const step = Math.min(dist, spd * dt);
        this.x += dirX * step;
        this.y += dirY * step;
        if (this._zsCarryingCrate || !this._combatTarget) {
          this.angle = Math.atan2(dirY, dirX);
          this.baseAngle = this.angle;
        }
        this._movePhase += dt * (this._zsCarryingCrate ? 6.5 : 10.5);
        this._movementState = this._zsCarryingCrate ? 'Carrying' : 'Running';
      } else {
        this._movementState = this._zsCarryingCrate ? 'Carrying' : 'Idle';
      }

      if (this._zsCarryingCrate) {
        // CarryingSupply / ReturningToBase: combat disabled while carrying crate
        this._combatTarget = null;
        this._aimRaise = 0;
        this.aiState = dist > 2.5 ? AI_STATE.WALKING : AI_STATE.IDLE;
      } else if (aiContext) {
        // MovingToSupply: run-and-gun parallel state (never overwrite combat aiState!)
        if (this.aiState === AI_STATE.WALKING || this.aiState === AI_STATE.RUNNING || this.aiState === AI_STATE.TAKING_COVER) {
          this.aiState = AI_STATE.IDLE;
        }
        this._updateRifleCombat(dt, aiContext);
      }
      return;
    }
    this._movementState = this.aiState === AI_STATE.RUNNING
      ? 'Running'
      : (this.aiState === AI_STATE.WALKING ? 'Walking' : 'Idle');
    if (this._zsWatchtowerId) {
      this._aiScanTimer -= dt;
      if (this._aiScanTimer <= 0) {
        this._aiScanTimer = this._aiScanInterval;
      }
      this.inTrench = false;
      this._coverSlotPos = null;
      this._aiWaypoints = [];
      if (!this._zsClimbing && aiContext) {
        this._updateRifleCombat(dt, aiContext);
      }
      return;
    }
    if (!aiContext) {
      this._idlePhase += dt * this._idleSpeed;
      this.angle = this.baseAngle + Math.sin(this._idlePhase) * 0.075;
      return;
    }

    if ((this.customBattleMode || aiContext.customBattleMode) && updateSoldierCQCAndThrowables(this, dt, aiContext, aiContext.throwables)) {
      return;
    }

    const { tanks = [], infantry = [], environment = null } = aiContext;
    if (this._updateRifleCombat(dt, aiContext)) {
      return;
    }
    this._aiScanTimer -= dt;
    if (tanks.length === 0 && !this.commandOrder && !this.reinforcementOrder && !aiContext?.combatEnabled) {
      if (this._aiScanTimer <= 0) this._aiScanTimer = this._aiScanInterval;
      this._idlePhase += dt * this._idleSpeed;
      this.angle = this.baseAngle + Math.sin(this._idlePhase) * 0.075;
      return;
    }

    if (this._aiScanTimer <= 0) {
      this._aiScanTimer = this._aiScanInterval;

      // 1. Detect nearest friendly tank within 200m (7560 px) that is NOT burning/destroyed
      let bestFriendly = null;
      let bestFriendlyDist = Infinity;
      let nearestEnemy = null;
      let bestEnemyDist = Infinity;
      const combatEnabled = Boolean(aiContext?.combatEnabled);

      for (const t of tanks) {
        if (!t) continue;
        const d = Math.hypot(t.x - this.x, t.y - this.y);
        if (t.faction === this.faction) {
          const isBurning = t.vehicleState === 'BURNING' || t.vehicleState === 'BURNT_OUT' || Boolean(t.damageSystem?.ammoFireActive);
          const isDead = Boolean(t.destroyed || t.damageSystem?.vehicleDestroyed);
          if (!isBurning && !isDead && d <= FRIENDLY_COVER_RANGE_PX && d < bestFriendlyDist) {
            bestFriendlyDist = d;
            bestFriendly = t;
          }
        } else if (!combatEnabled) {
          if (d < bestEnemyDist) {
            bestEnemyDist = d;
            nearestEnemy = t;
          }
        }
      }

      if (combatEnabled && this.detection) {
        // Share threat alert if friendly Panzer III within 280px has spotted a target
        if (
          this.detection.state === DETECTION_STATE.UNAWARE &&
          bestFriendly &&
          bestFriendly.detection &&
          (bestFriendly.detection.state === DETECTION_STATE.TARGET_DETECTED ||
            bestFriendly.detection.state === DETECTION_STATE.ENGAGING) &&
          bestFriendly.detection.lastKnownPos
        ) {
          this.detection.notifyThreat(
            bestFriendly.detection.lastKnownPos.x,
            bestFriendly.detection.lastKnownPos.y
          );
        }
        if (this.detection.state !== DETECTION_STATE.UNAWARE) {
          nearestEnemy = this.detection.target || this.detection.lastKnownPos;
        }
      }

      // Check if currently held cover tank started burning -> retreat away!
      if (this._coverTank) {
        const curBurning =
          this._coverTank.vehicleState === 'BURNING' ||
          this._coverTank.vehicleState === 'BURNT_OUT' ||
          Boolean(this._coverTank.damageSystem?.ammoFireActive);
        if (curBurning) {
          this.aiState = AI_STATE.RETREATING;
          const awayAngle = Math.atan2(this.y - this._coverTank.y, this.x - this._coverTank.x);
          this._coverSlotPos = {
            x: clamp(this._coverTank.x + Math.cos(awayAngle) * 145, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.WIDTH - CONFIG.WORLD.BORDER_PADDING),
            y: clamp(this._coverTank.y + Math.sin(awayAngle) * 145, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.HEIGHT - CONFIG.WORLD.BORDER_PADDING),
          };
          this._coverTank = null;
          return;
        }
      }

      if (this.commandOrder && Number.isFinite(this.commandOrder.targetX)) {
        const cx = this.commandOrder.targetX;
        const cy = this.commandOrder.targetY;
        const distToCmd = Math.hypot(cx - this.x, cy - this.y);
        this._threatAngle = Math.atan2(
          (this.commandOrder.objectiveY ?? cy) - this.y,
          (this.commandOrder.objectiveX ?? cx) - this.x
        );
        if (distToCmd > 16) {
          const path = this._computePathAroundTanks(this.x, this.y, cx, cy, tanks, environment);
          this._coverTank = null;
          this._coverSlotPos = { x: cx, y: cy };
          this._aiWaypoints = path || [{ x: cx, y: cy }];
          this.aiState = this.wounded
            ? AI_STATE.WALKING
            : (distToCmd > 140 ? AI_STATE.RUNNING : AI_STATE.TAKING_COVER);
        } else {
          this._coverTank = null;
          this._coverSlotPos = { x: cx, y: cy };
          this._aiWaypoints = [];
          this.aiState = this.commandOrder.hasCover ? AI_STATE.CROUCHING : AI_STATE.IDLE;
        }
      } else if (bestFriendly && nearestEnemy) {
        this._coverTank = bestFriendly;
        const threatAngle = Math.atan2(nearestEnemy.y - bestFriendly.y, nearestEnemy.x - bestFriendly.x);
        this._threatAngle = threatAngle;
        const coverBaseAngle = threatAngle + Math.PI;

        const halfLen = (bestFriendly.halfLength || 110 * CONFIG.TANK.SCALE);
        const halfWid = (bestFriendly.halfWidth || 54 * CONFIG.TANK.SCALE);
        const tankMoving = Math.abs(bestFriendly.speed || 0) > 8 || Math.abs(bestFriendly.angularVelocity || 0) > 0.05;
        const cosT = Math.cos(bestFriendly.angle || 0);
        const sinT = Math.sin(bestFriendly.angle || 0);

        // Candidate slots fanned behind the tank relative to threat
        const offsets = [0, 0.35, -0.35, 0.72, -0.72, 1.05, -1.05, 1.38, -1.38];
        let chosen = null;

        for (const off of offsets) {
          const a = coverBaseAngle + off;
          const dist = Math.max(halfLen, halfWid) + 28 + Math.abs(off) * 10;
          const cx = clamp(bestFriendly.x + Math.cos(a) * dist, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.WIDTH - CONFIG.WORLD.BORDER_PADDING);
          const cy = clamp(bestFriendly.y + Math.sin(a) * dist, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.HEIGHT - CONFIG.WORLD.BORDER_PADDING);

          // Avoid moving tank's forward/reverse track corridor
          if (tankMoving) {
            const dx = cx - bestFriendly.x;
            const dy = cy - bestFriendly.y;
            const ly = -dx * sinT + dy * cosT;
            if (Math.abs(ly) <= halfWid + 18) continue;
          }

          // Avoid large trees
          let blocked = false;
          if (environment && environment.obstacles) {
            for (const o of environment.obstacles) {
              if (o.kind === 'large_tree' && o.state !== 'FALLEN' && Math.hypot(cx - o.x, cy - o.y) < o.trunkRadius + 12) {
                blocked = true;
                break;
              }
            }
          }
          if (blocked) continue;

          // Anti-crowding: avoid slots claimed or occupied by other friendly soldiers
          let occupied = false;
          for (const other of infantry) {
            if (other === this || !other.alive) continue;
            const ox = other._coverSlotPos ? other._coverSlotPos.x : other.x;
            const oy = other._coverSlotPos ? other._coverSlotPos.y : other.y;
            if (Math.hypot(cx - ox, cy - oy) < 24) {
              occupied = true;
              break;
            }
          }
          if (!occupied) {
            chosen = { x: cx, y: cy };
            break;
          }
        }

        if (chosen) {
          const path = this._computePathAroundTanks(this.x, this.y, chosen.x, chosen.y, tanks, environment);
          if (path) {
            this._coverSlotPos = chosen;
            this._aiWaypoints = path;
            const distToSlot = Math.hypot(chosen.x - this.x, chosen.y - this.y);
            if (distToSlot > 12) {
              this.aiState = this.wounded ? AI_STATE.WALKING : AI_STATE.TAKING_COVER;
            } else if (this.aiState !== AI_STATE.PEEKING) {
              this.aiState = AI_STATE.CROUCHING;
            }
          } else {
            this._coverSlotPos = null;
            this._aiWaypoints = [];
            this.aiState = AI_STATE.IDLE;
          }
        } else {
          this.aiState = AI_STATE.SEEKING_COVER;
        }
      } else if (aiContext?.baseAnchor && aiContext?.baseMaxRadiusPx) {
        // Zombie Survival 30m base perimeter + automatic trench occupation
        const bx = aiContext.baseAnchor.x;
        const by = aiContext.baseAnchor.y;
        const maxR = aiContext.baseMaxRadiusPx - 16;
        const dFromBase = Math.hypot(this.x - bx, this.y - by);
        const slot = this._zsTrenchSlot;

        if (dFromBase > maxR) {
          const k = maxR / dFromBase;
          const clampX = bx + (this.x - bx) * k;
          const clampY = by + (this.y - by) * k;
          this.inTrench = false;
          this._coverSlotPos = { x: clampX, y: clampY };
          this._aiWaypoints = [{ x: clampX, y: clampY }];
          this.aiState = AI_STATE.TAKING_COVER;
        } else if (slot) {
          const dToSlot = Math.hypot(slot.x - this.x, slot.y - this.y);
          if (dToSlot > 12) {
            this.inTrench = false;
            this._coverSlotPos = { x: slot.x, y: slot.y };
            this._aiWaypoints = [{ x: slot.x, y: slot.y }];
            this._threatAngle = nearestEnemy
              ? Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x)
              : Math.atan2(slot.y - this.y, slot.x - this.x);
            this.aiState = this.wounded ? AI_STATE.WALKING : AI_STATE.TAKING_COVER;
          } else {
            this.inTrench = true;
            this.trenchDepth = 'shallow';
            this._coverSlotPos = null;
            this._aiWaypoints = [];
            if (nearestEnemy) {
              this._threatAngle = Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x);
              this.angle = this._threatAngle;
              this.baseAngle = this._threatAngle;
            }
            this.aiState = AI_STATE.CROUCHING;
          }
        } else {
          this.inTrench = false;
          this._coverSlotPos = null;
          this._aiWaypoints = [];
          if (nearestEnemy) {
            this._threatAngle = Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x);
            this.angle = this._threatAngle;
            this.baseAngle = this._threatAngle;
            this.aiState = AI_STATE.CROUCHING;
          } else {
            this.aiState = AI_STATE.IDLE;
          }
        }
      } else if (this.customBattleMode && this.tacticalBehavior === 'hold') {
        // Hold Position: keep near assigned defensive post, watch/engage enemies in range, small local LOS shift only
        const anchor = this.holdPosition || { x: this.x, y: this.y, angle: this.angle };
        if (!this.holdPosition) this.holdPosition = anchor;
        const distFromPost = Math.hypot(this.x - anchor.x, this.y - anchor.y);
        if (distFromPost > 95) {
          const path = this._computePathAroundTanks(this.x, this.y, anchor.x, anchor.y, tanks, environment);
          this._coverSlotPos = { x: anchor.x, y: anchor.y };
          this._aiWaypoints = path || [{ x: anchor.x, y: anchor.y }];
          this._threatAngle = nearestEnemy ? Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x) : anchor.angle;
          this.aiState = this.wounded ? AI_STATE.WALKING : AI_STATE.TAKING_COVER;
        } else if (combatEnabled && nearestEnemy && !this._hasClearShot(nearestEnemy.x, nearestEnemy.y, tanks, infantry, environment)) {
          const repo = this._findRepositionPointForLOS(nearestEnemy, tanks, infantry, environment);
          if (repo && Math.hypot(repo.pos.x - anchor.x, repo.pos.y - anchor.y) <= 95) {
            this._coverSlotPos = repo.pos;
            this._aiWaypoints = repo.path;
            this._threatAngle = Math.atan2(nearestEnemy.y - repo.pos.y, nearestEnemy.x - repo.pos.x);
            this.aiState = this.wounded ? AI_STATE.WALKING : AI_STATE.TAKING_COVER;
          } else {
            this._coverSlotPos = null;
            this._aiWaypoints = [];
            this._threatAngle = Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x);
            this.aiState = AI_STATE.CROUCHING;
          }
        } else {
          this._coverSlotPos = null;
          this._aiWaypoints = [];
          this._threatAngle = nearestEnemy
            ? Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x)
            : anchor.angle;
          this.angle = this._threatAngle;
          this.baseAngle = this._threatAngle;
          this.aiState = nearestEnemy ? AI_STATE.CROUCHING : AI_STATE.IDLE;
        }
      } else if (this.customBattleMode && this.tacticalBehavior === 'attack') {
        // Aggressive Attack: seek enemies, advance into effective weapon range, stop to fire when clear
        const effRangePx = this.weaponCfg.visualRangeMeters * CONFIG.TANK.PIXELS_PER_METER;
        let goalX = this.assaultOrder?.targetX ?? this.x;
        let goalY = this.assaultOrder?.targetY ?? this.y;
        const escort = this.assaultOrder?.escortTank;
        const escortAlive = Boolean(escort && !escort.destroyed && !escort.damageSystem?.vehicleDestroyed && !escort.damageSystem?.vehicleAbandoned);

        if (nearestEnemy && Number.isFinite(nearestEnemy.x)) {
          goalX = nearestEnemy.x;
          goalY = nearestEnemy.y;
        } else if (escortAlive && this.assaultOrder) {
          const dirToObj = Math.atan2(goalY - escort.y, goalX - escort.x);
          const offAng = dirToObj + Math.PI + (this.assaultOrder.lateralOffset || 0);
          const trailDist = 95 + (this.assaultOrder.depthOffset || 0);
          goalX = clamp(escort.x + Math.cos(offAng) * trailDist, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.WIDTH - CONFIG.WORLD.BORDER_PADDING);
          goalY = clamp(escort.y + Math.sin(offAng) * trailDist, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.HEIGHT - CONFIG.WORLD.BORDER_PADDING);
        }

        const distToGoal = Math.hypot(goalX - this.x, goalY - this.y);
        const inFireRangeWithLOS = Boolean(
          nearestEnemy &&
          distToGoal <= effRangePx &&
          this._hasClearShot(goalX, goalY, tanks, infantry, environment)
        );
        if (inFireRangeWithLOS || (!nearestEnemy && distToGoal <= 28)) {
          this._coverSlotPos = null;
          this._aiWaypoints = [];
          this._threatAngle = Math.atan2(goalY - this.y, goalX - this.x);
          this.aiState = AI_STATE.CROUCHING;
        } else if (distToGoal > 28) {
          const path = this._computePathAroundTanks(this.x, this.y, goalX, goalY, tanks, environment);
          this._coverTank = escortAlive ? escort : null;
          this._coverSlotPos = { x: goalX, y: goalY };
          this._aiWaypoints = path || [{ x: goalX, y: goalY }];
          this._threatAngle = Math.atan2(goalY - this.y, goalX - this.x);
          this.aiState = this.wounded ? AI_STATE.WALKING : (distToGoal > 180 ? AI_STATE.RUNNING : AI_STATE.TAKING_COVER);
        }
      } else if (environment?.trenchSystem && nearestEnemy) {
        const trenchCov = environment.trenchSystem.findNearestTrenchCover(this.x, this.y, 260);
        if (trenchCov) {
          this._coverTank = null;
          this._coverSlotPos = { x: trenchCov.x, y: trenchCov.y };
          this._threatAngle = Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x);
          this.aiState = AI_STATE.TAKING_COVER;
        } else {
          this._coverTank = null;
          this._coverSlotPos = null;
          if (this.aiState !== AI_STATE.RETREATING) {
            this.aiState = AI_STATE.IDLE;
          }
        }
      } else if (this.assaultOrder && Number.isFinite(this.assaultOrder.targetX)) {
        const escort = this.assaultOrder.escortTank;
        const escortAlive = Boolean(escort && !escort.destroyed && !escort.damageSystem?.vehicleDestroyed && !escort.damageSystem?.vehicleAbandoned);
        let ax = this.assaultOrder.targetX;
        let ay = this.assaultOrder.targetY;
        if (escortAlive) {
          // Follow behind escort Panzer III as moving cover while advancing toward perimeter
          const dirToObj = Math.atan2(ay - escort.y, ax - escort.x);
          const offAng = dirToObj + Math.PI + (this.assaultOrder.lateralOffset || 0);
          const trailDist = 95 + (this.assaultOrder.depthOffset || 0);
          ax = clamp(escort.x + Math.cos(offAng) * trailDist, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.WIDTH - CONFIG.WORLD.BORDER_PADDING);
          ay = clamp(escort.y + Math.sin(offAng) * trailDist, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.HEIGHT - CONFIG.WORLD.BORDER_PADDING);
        }
        const distToAssault = Math.hypot(ax - this.x, ay - this.y);
        if (distToAssault > 24) {
          const path = this._computePathAroundTanks(this.x, this.y, ax, ay, tanks, environment);
          this._coverTank = escortAlive ? escort : null;
          this._coverSlotPos = { x: ax, y: ay };
          this._aiWaypoints = path || [{ x: ax, y: ay }];
          this._threatAngle = Math.atan2(this.assaultOrder.targetY - this.y, this.assaultOrder.targetX - this.x);
          this.aiState = this.wounded ? AI_STATE.WALKING : (distToAssault > 180 ? AI_STATE.RUNNING : AI_STATE.TAKING_COVER);
        } else {
          this._coverTank = escortAlive ? escort : null;
          this._coverSlotPos = null;
          this._aiWaypoints = [];
          this.aiState = AI_STATE.CROUCHING;
        }
      } else if (this.reinforcementOrder && Number.isFinite(this.reinforcementOrder.targetX)) {
        const rx = this.reinforcementOrder.targetX;
        const ry = this.reinforcementOrder.targetY;
        const distToOrder = Math.hypot(rx - this.x, ry - this.y);
        if (distToOrder > 16) {
          const path = this._computePathAroundTanks(this.x, this.y, rx, ry, tanks, environment);
          this._coverTank = bestFriendly || null;
          this._coverSlotPos = { x: rx, y: ry };
          this._aiWaypoints = path || [{ x: rx, y: ry }];
          this.aiState = this.wounded ? AI_STATE.WALKING : (distToOrder > 180 ? AI_STATE.RUNNING : AI_STATE.WALKING);
        } else {
          this._coverTank = bestFriendly || null;
          this._coverSlotPos = null;
          this._aiWaypoints = [];
          this.aiState = AI_STATE.IDLE;
        }
      } else if (combatEnabled && nearestEnemy && !this._hasClearShot(nearestEnemy.x, nearestEnemy.y, tanks, infantry, environment)) {
        const repo = this._findRepositionPointForLOS(nearestEnemy, tanks, infantry, environment);
        if (repo) {
          this._coverTank = null;
          this._coverSlotPos = repo.pos;
          this._aiWaypoints = repo.path;
          this._threatAngle = Math.atan2(nearestEnemy.y - repo.pos.y, nearestEnemy.x - repo.pos.x);
          this.aiState = this.wounded ? AI_STATE.WALKING : AI_STATE.TAKING_COVER;
        } else {
          this._coverTank = null;
          this._coverSlotPos = null;
          if (this.aiState !== AI_STATE.RETREATING) {
            this.aiState = AI_STATE.IDLE;
          }
        }
      } else {
        this._coverTank = null;
        this._coverSlotPos = null;
        if (this.aiState !== AI_STATE.RETREATING) {
          this.aiState = AI_STATE.IDLE;
        }
      }
    }

    // Execute movement / crouching / peeking with waypoint pathfinding & substepped OBB collision
    const activeTarget = this.moveTarget || (this._aiWaypoints.length > 0 ? this._aiWaypoints[0] : this._coverSlotPos);
    if (activeTarget && (this.aiState === AI_STATE.TAKING_COVER || this.aiState === AI_STATE.WALKING || this.aiState === AI_STATE.RUNNING || this.aiState === AI_STATE.RETREATING)) {
      const dx = activeTarget.x - this.x;
      const dy = activeTarget.y - this.y;
      const dist = Math.hypot(dx, dy);
      const baseSpeed = this.aiState === AI_STATE.RETREATING || this.aiState === AI_STATE.RUNNING ? 56 : 42;
      const spd = baseSpeed * (this.wounded ? 0.55 : 1.0);

      if (dist <= Math.max(10, spd * dt)) {
        if (!this.moveTarget && this._aiWaypoints.length > 1) {
          this._aiWaypoints.shift();
          return;
        }
        this._aiWaypoints = [];
        this.moveTarget = null;
        if (this.aiState === AI_STATE.RETREATING) {
          this._coverSlotPos = null;
          this.aiState = AI_STATE.IDLE;
        } else {
          this.aiState = AI_STATE.CROUCHING;
          this.angle = this._threatAngle;
          this.baseAngle = this._threatAngle;
        }
      } else {
        const moveDist = spd * dt;
        const steps = Math.max(1, Math.ceil(moveDist / 6));
        const stepDist = moveDist / steps;
        const sep = computeSoldierSeparation(this, dx / dist, dy / dist, aiContext);
        const ux = sep.ux;
        const uy = sep.uy;

        for (let sIdx = 0; sIdx < steps; sIdx++) {
          const prevX = this.x;
          const prevY = this.y;
          this.x += ux * stepDist;
          this.y += uy * stepDist;
          if (environment && typeof environment.resolveInfantryMovement === 'function') {
            const envRes = environment.resolveInfantryMovement(prevX, prevY, this.x, this.y, this.hitboxRadius);
            this.x = envRes.x;
            this.y = envRes.y;
          }
          const cleared = this._keepClearOfTargets(this.x, this.y, this.hitboxRadius + 3, tanks);
          this.x = cleared.x;
          this.y = cleared.y;
          if (environment && environment.obstacles) {
            for (const o of environment.obstacles) {
              if (o.kind !== 'large_tree' || o.state === 'FALLEN') continue;
              const odx = this.x - o.x;
              const ody = this.y - o.y;
              const od = Math.hypot(odx, ody);
              const minD = o.trunkRadius + this.hitboxRadius;
              if (od > 0.001 && od < minD) {
                this.x = o.x + (odx / od) * minD;
                this.y = o.y + (ody / od) * minD;
              }
            }
          }
        }
        this.angle = Math.atan2(dy, dx);
        this.baseAngle = this.angle;
        this._movePhase += dt * (spd * 0.22);
      }
      return;
    }

    if (this.aiState === AI_STATE.CROUCHING || this.aiState === AI_STATE.PEEKING) {
      this._peekTimer += dt;
      if (this.aiState === AI_STATE.CROUCHING && this._peekTimer >= 4.2) {
        this._peekTimer = 0;
        this.aiState = AI_STATE.PEEKING;
      } else if (this.aiState === AI_STATE.PEEKING && this._peekTimer >= 1.2) {
        this._peekTimer = 0;
        this.aiState = AI_STATE.CROUCHING;
      }
      this.angle = this._threatAngle + (this.aiState === AI_STATE.PEEKING ? Math.sin(this._peekTimer * 3) * 0.15 : 0);
      return;
    }

    this._idlePhase += dt * this._idleSpeed;
    this.angle = this.baseAngle + Math.sin(this._idlePhase) * 0.075;
  }

  startSocializing(partner) {
    if (!this.alive || this.isPlayerControlled || this.isBoardingVehicle) return;
    this.behaviorState = BEHAVIOR_STATE.SOCIALIZING;
    this._socialPartner = partner;
    this._behaviorTimer = 2.8;
    const lookAngle = Math.atan2(partner.y - this.y, partner.x - this.x);
    this.baseAngle = lookAngle;
    this.angle = lookAngle;
  }

  onHearSoundEvent({ x, y, kind, faction, dist, environment, voiceSystem, listenerX, listenerY }) {
    if (!this.alive || this.isPlayerControlled || this.isBoardingVehicle) return;
    if (faction === this.faction && (kind === 'rifle' || kind === 'mg')) return; // Ignore friendly small-arms

    this._pendingChatReplyTimer = 0;
    this._socialPartner = null;
    const dirAngle = Math.atan2(y - this.y, x - this.x);

    if (kind === 'explosion' || kind === 'cannon') {
      const severity = dist < 170 ? 0.34 : 0.16;
      this.morale = Math.max(0.15, this.morale - severity);
      this.behaviorState = dist < 160 ? BEHAVIOR_STATE.FRIGHTENED : BEHAVIOR_STATE.ALERT;
      this._behaviorTimer = 2.6;
      if (!this._combatTarget) {
        this.baseAngle = dirAngle;
        this.angle = dirAngle;
      }
      if (dist < 220) {
        this.aiState = AI_STATE.CROUCHING;
        voiceSystem?.requestVoice?.(this, 'COMBAT_WARNING', 3, listenerX, listenerY, environment);
      }
    } else if (kind === 'mg') {
      this.morale = Math.max(0.2, this.morale - 0.12);
      if (dist < 260 && !this.inTrench) {
        this.behaviorState = BEHAVIOR_STATE.SUPPRESSED;
        this._behaviorTimer = 2.0;
        this.aiState = AI_STATE.CROUCHING;
      } else {
        this.behaviorState = BEHAVIOR_STATE.ALERT;
        this._behaviorTimer = 2.2;
      }
      if (!this._combatTarget) {
        this.baseAngle = dirAngle;
        this.angle = dirAngle;
      }
      this.detection?.notifyThreat?.(x, y);
    } else if (kind === 'rifle') {
      this.behaviorState = BEHAVIOR_STATE.INVESTIGATING;
      this._behaviorTimer = 2.4;
      if (!this._combatTarget) {
        this.baseAngle = dirAngle;
        this.angle = dirAngle;
      }
      this.detection?.notifyThreat?.(x, y);
      if (dist < 220) {
        voiceSystem?.requestVoice?.(this, 'COMBAT_WARNING', 3, listenerX, listenerY, environment);
      }
    }
  }

  onWitnessCasualty({ victim, blastX, blastY, isArtillery, dist, hasLOS, soldiers, environment, voiceSystem, listenerX, listenerY }) {
    if (!this.alive || this.isPlayerControlled || this.isBoardingVehicle) return;
    this._pendingChatReplyTimer = 0;
    this._socialPartner = null;

    // Leadership/tank discipline mitigates panic
    const hasLeadership = soldiers.some(
      (o) => o !== this && o.alive && o.faction === this.faction && (o.isOfficer || o.crewRole === 'COMMANDER' || o.id === 1) && Math.hypot(o.x - this.x, o.y - this.y) < 220
    );
    const leadershipFactor = hasLeadership ? 0.6 : 1.0;

    if (hasLOS) {
      const moraleDrop = (isArtillery ? 0.44 : 0.25) * leadershipFactor * (dist < 140 ? 1.2 : 0.85);
      this.morale = Math.max(0.1, this.morale - moraleDrop);
      this.baseAngle = Math.atan2(victim.y - this.y, victim.x - this.x);
      this.angle = this.baseAngle;

      if (this.morale < 0.28) {
        this.behaviorState = BEHAVIOR_STATE.PANICKED;
        this._behaviorTimer = 3.5;
        this.aiState = AI_STATE.RETREATING;
        const awayAng = Math.atan2(this.y - blastY, this.x - blastX);
        this.moveTarget = {
          x: clamp(this.x + Math.cos(awayAng) * 115, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.WIDTH - CONFIG.WORLD.BORDER_PADDING),
          y: clamp(this.y + Math.sin(awayAng) * 115, CONFIG.WORLD.BORDER_PADDING, CONFIG.WORLD.HEIGHT - CONFIG.WORLD.BORDER_PADDING),
        };
        voiceSystem?.requestVoice?.(this, 'PANIC_RETREAT', 4, listenerX, listenerY, environment);

        // Local panic propagation to nearby allies within 185px with LOS
        for (const ally of soldiers) {
          if (ally === this || !ally.alive || ally.faction !== this.faction || ally.isPlayerControlled) continue;
          if (Math.hypot(ally.x - this.x, ally.y - this.y) > 185) continue;
          if (environment && typeof environment.hasLineOfSight === 'function' && !environment.hasLineOfSight(this.x, this.y, ally.x, ally.y)) continue;
          ally.morale = Math.max(0.15, ally.morale - 0.18 * leadershipFactor);
          if (ally.behaviorState === BEHAVIOR_STATE.IDLE || ally.behaviorState === BEHAVIOR_STATE.SOCIALIZING) {
            ally.behaviorState = BEHAVIOR_STATE.FRIGHTENED;
            ally._behaviorTimer = 2.2;
          }
        }
      } else {
        this.behaviorState = BEHAVIOR_STATE.FRIGHTENED;
        this._behaviorTimer = 2.4;
        this.aiState = AI_STATE.CROUCHING;
        voiceSystem?.requestVoice?.(
          this,
          isArtillery ? 'ARTILLERY_REACTION' : 'CASUALTY_WITNESS',
          2,
          listenerX,
          listenerY,
          environment
        );
      }
    } else {
      // Obstructed behind trench wall/cover: reacts to blast sound without direct visual witness
      this.morale = Math.max(0.25, this.morale - 0.14 * leadershipFactor);
      this.behaviorState = BEHAVIOR_STATE.ALERT;
      this._behaviorTimer = 2.0;
      this.aiState = AI_STATE.CROUCHING;
    }
  }

  update(dt, particles = null, targets = [], aiContext = null) {
    if (this._rifle.active && !this._rifle.settled) {
      this._rifle.x += this._rifle.vx * dt;
      this._rifle.y += this._rifle.vy * dt;
      this._rifle.angle += this._rifle.angVel * dt;
      this._rifle.z += this._rifle.vz * dt;
      this._rifle.vz -= 280 * dt;

      if (this._rifle.z <= 0) {
        this._rifle.z = 0;
        if (Math.abs(this._rifle.vz) > 24) {
          this._rifle.vz = -this._rifle.vz * 0.32;
          this._rifle.vx *= 0.65;
          this._rifle.vy *= 0.65;
          this._rifle.angVel *= 0.6;
        } else {
          this._rifle.vz = 0;
        }
      }

      const dragLin = this._rifle.z > 0 ? Math.exp(-1.6 * dt) : Math.exp(-6.0 * dt);
      this._rifle.vx *= dragLin;
      this._rifle.vy *= dragLin;
      this._rifle.angVel *= Math.exp(-5.5 * dt);

      const cleared = this._keepClearOfTargets(this._rifle.x, this._rifle.y, 6, targets);
      this._rifle.x = cleared.x;
      this._rifle.y = cleared.y;

      if (
        this._rifle.z === 0 &&
        Math.hypot(this._rifle.vx, this._rifle.vy) < 5 &&
        Math.abs(this._rifle.angVel) < 0.15
      ) {
        this._rifle.vx = 0;
        this._rifle.vy = 0;
        this._rifle.angVel = 0;
        this._rifle.settled = true;
      }
    }

    if (this.state === SOLDIER_STATE.DEAD) {
      this.behaviorState = BEHAVIOR_STATE.DEAD;
      return;
    }

    if (aiContext?.voiceSystem) {
      this._lastVoiceCtx = {
        voiceSystem: aiContext.voiceSystem,
        sound: aiContext.sound ?? null,
        lx: aiContext.listenerX ?? this.x,
        ly: aiContext.listenerY ?? this.y,
        env: aiContext.environment ?? null,
      };
    }

    this._voiceCooldown = Math.max(0, this._voiceCooldown - dt);
    if (this._pendingChatReplyTimer > 0 && this.alive && !this.isPlayerControlled && !this.isBoardingVehicle) {
      this._pendingChatReplyTimer -= dt;
      if (this._pendingChatReplyTimer <= 0 && this.behaviorState === BEHAVIOR_STATE.SOCIALIZING) {
        aiContext?.voiceSystem?.requestVoice?.(
          this,
          'IDLE_CHAT_REPLY',
          6,
          aiContext.listenerX ?? this.x,
          aiContext.listenerY ?? this.y,
          aiContext.environment ?? null
        );
      }
    }

    if (this._behaviorTimer > 0) {
      this._behaviorTimer -= dt;
      if (this._behaviorTimer <= 0 && this.alive) {
        if (this.behaviorState === BEHAVIOR_STATE.PANICKED || this.behaviorState === BEHAVIOR_STATE.FRIGHTENED || this.behaviorState === BEHAVIOR_STATE.SUPPRESSED) {
          this.behaviorState = BEHAVIOR_STATE.RECOVERING;
          this._behaviorTimer = 1.8;
        } else {
          this.behaviorState = this.wounded ? BEHAVIOR_STATE.WOUNDED : BEHAVIOR_STATE.IDLE;
          this._socialPartner = null;
        }
      }
    } else if (this.alive && this.morale < 1.0 && !this._combatTarget) {
      // Gradual morale recovery when safe
      this.morale = Math.min(1.0, this.morale + dt * 0.075);
    }

    if (aiContext?.environment?.trenchSystem) {
      const tState = aiContext.environment.trenchSystem.getTrenchStateAt(this.x, this.y);
      this.inTrench = tState.inTrench;
      this.trenchDepth = tState.depth;
    } else if (this._zsTrenchSlot && Math.hypot(this._zsTrenchSlot.x - this.x, this._zsTrenchSlot.y - this.y) <= 14) {
      this.inTrench = true;
      this.trenchDepth = 'shallow';
    } else {
      this.inTrench = false;
      this.trenchDepth = null;
    }

    if (this.state === SOLDIER_STATE.ALIVE) {
      if (this.isBoardingVehicle) {
        return;
      }
      if (this.isPlayerControlled) {
        this._updatePlayerControlled(dt, aiContext);
        return;
      }
      if (this.moveTarget && !aiContext) {
        const dx = this.moveTarget.x - this.x;
        const dy = this.moveTarget.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= this.moveSpeed * dt) {
          this.x = this.moveTarget.x;
          this.y = this.moveTarget.y;
          this.baseAngle = Math.atan2(dy, dx);
          this.angle = this.baseAngle;
          this.moveTarget = null;
          this.aiState = AI_STATE.IDLE;
        } else {
          this.x += (dx / dist) * this.moveSpeed * dt;
          this.y += (dy / dist) * this.moveSpeed * dt;
          this.angle = Math.atan2(dy, dx);
          this.baseAngle = this.angle;
          this._movePhase += dt * 10;
        }
        return;
      }
      this._updateTacticalAI(dt, aiContext);
      return;
    }

    if (this.state === SOLDIER_STATE.HIT) {
      this._hitTimer -= dt;
      this._idlePhase += dt * this._idleSpeed * 0.5;
      if (this._hitTimer <= 0) {
        this._hitTimer = 0;
        this.state = SOLDIER_STATE.ALIVE;
      }
      return;
    }

    if (this.state === SOLDIER_STATE.FALLING_WOUNDED) {
      const prevP = this._woundedFallProgress;
      this._woundedFallProgress = Math.min(1, this._woundedFallProgress + dt / (this._woundedFallDuration || 0.42));

      const slidePrev = easeOutCubic(Math.min(1, prevP / 0.75));
      const slideNow = easeOutCubic(Math.min(1, this._woundedFallProgress / 0.75));
      const dSlide = (slideNow - slidePrev) * 0.65;
      this.x += this._fallSlideX * dSlide;
      this.y += this._fallSlideY * dSlide;

      if (this._woundedFallProgress >= 0.7 && !this._woundedBloodSpawned) {
        this._woundedBloodSpawned = true;
        if (particles) {
          particles.spawnBloodPool(this.x, this.y, this.angle + this._fallAngleOffset, 3.8 + this._deathSeed * 1.4);
        }
      }

      if (this._woundedFallProgress >= 1) {
        this.state = SOLDIER_STATE.WOUNDED_IDLE;
        this.woundedTime = 0;
        this._bleedPoolTimer = 0;
      }
      return;
    }

    if (this.state === SOLDIER_STATE.WOUNDED_IDLE) {
      this.woundedTime += dt;
      this._idlePhase += dt * 1.35;
      this.vx = 0;
      this.vy = 0;

      if (this.bleedRate > 0) {
        this.hp -= this.bleedRate * dt;
      }

      this._bleedPoolTimer += dt;
      if (this._bleedPoolTimer >= 1.15 && this.woundedTime < 14) {
        this._bleedPoolTimer = 0;
        if (particles) {
          const radius = Math.min(7.5, 3.6 + this.woundedTime * 0.25 + this._deathSeed * 1.1);
          particles.spawnBloodPool(
            this.x + Math.cos(this.angle + this._fallAngleOffset) * 1.5,
            this.y + Math.sin(this.angle + this._fallAngleOffset) * 1.5,
            this.angle + this._fallAngleOffset,
            radius
          );
        }
      }

      if (this.hp <= 0) {
        this.hp = 0;
        this._enterSecondCollapse(particles);
      }
      return;
    }

    if (this.state === SOLDIER_STATE.FALLING_DEAD) {
      const prevP = this._deadFallProgress;
      this._deadFallProgress = Math.min(1, this._deadFallProgress + dt / (this._deadFallDuration || 0.45));

      const slidePrev = easeOutCubic(Math.min(1, prevP / 0.75));
      const slideNow = easeOutCubic(Math.min(1, this._deadFallProgress / 0.75));
      const dSlide = (slideNow - slidePrev) * 0.45;
      this.x += this._fallSlideX * dSlide;
      this.y += this._fallSlideY * dSlide;

      if (this._deadFallProgress >= 0.65 && !this._finalBloodSpawned) {
        this._finalBloodSpawned = true;
        if (particles) {
          particles.spawnBloodPool(this.x, this.y, this.angle + this._fallAngleOffset, 8.0 + this._deathSeed * 2.5);
        }
      }

      if (this._deadFallProgress >= 1) {
        this.state = SOLDIER_STATE.DEAD;
      }
      return;
    }

    if (this.state === SOLDIER_STATE.FALLING) {
      const prevP = this._fallProgress;
      this._fallProgress = Math.min(1, this._fallProgress + dt / this._fallDuration);

      const slidePrev = easeOutCubic(Math.min(1, prevP / 0.75));
      const slideNow = easeOutCubic(Math.min(1, this._fallProgress / 0.75));
      const dSlide = slideNow - slidePrev;
      this.x += this._fallSlideX * dSlide;
      this.y += this._fallSlideY * dSlide;

      if (this._fallProgress >= 0.7 && !this._bloodSpawned) {
        this._bloodSpawned = true;
        if (particles) {
          particles.spawnBloodPool(this.x, this.y, this.angle + this._fallAngleOffset, 7.5 + this._deathSeed * 2.5);
        }
      }

      if (this._fallProgress >= 1) {
        this.state = SOLDIER_STATE.DEAD;
      }
      return;
    }

    if (this.state === SOLDIER_STATE.RAGDOLL) {
      if (this._dismembered) {
        let allSettled = true;
        for (const p of this._debrisParts) {
          if (p.settled) continue;
          allSettled = false;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += p.angVel * dt;
          p.z += p.vz * dt;
          p.vz -= 300 * dt;
          if (p.z <= 0) {
            p.z = 0;
            if (Math.abs(p.vz) > 22) {
              p.vz = -p.vz * 0.28;
              p.vx *= 0.6;
              p.vy *= 0.6;
              p.angVel *= 0.55;
            } else {
              p.vz = 0;
            }
          }
          const drag = p.z > 0 ? Math.exp(-1.5 * dt) : Math.exp(-5.8 * dt);
          p.vx *= drag;
          p.vy *= drag;
          p.angVel *= Math.exp(-5.5 * dt);
          const cleared = this._keepClearOfTargets(p.x, p.y, 5, targets);
          p.x = cleared.x;
          p.y = cleared.y;
          if (p.z === 0 && Math.hypot(p.vx, p.vy) < 5 && Math.abs(p.angVel) < 0.15) {
            p.vx = 0;
            p.vy = 0;
            p.angVel = 0;
            p.settled = true;
          }
        }
        if (allSettled) {
          this.state = SOLDIER_STATE.DEAD;
        }
        return;
      }

      this.x += this._ragVx * dt;
      this.y += this._ragVy * dt;
      this.angle += this._ragAngVel * dt;

      const cleared = this._keepClearOfTargets(this.x, this.y, this.hitboxRadius, targets);
      this.x = cleared.x;
      this.y = cleared.y;

      const linDrag = Math.exp(-4.8 * dt);
      this._ragVx *= linDrag;
      this._ragVy *= linDrag;
      this._ragAngVel *= Math.exp(-5.0 * dt);

      for (const key of Object.keys(this._limbs)) {
        const limb = this._limbs[key];
        limb.angle += limb.angVel * dt;
        limb.angVel *= Math.exp(-5.8 * dt);
        if (limb.angle < limb.min) {
          limb.angle = limb.min;
          limb.angVel *= -0.25;
        } else if (limb.angle > limb.max) {
          limb.angle = limb.max;
          limb.angVel *= -0.25;
        }
      }

      const speed = Math.hypot(this._ragVx, this._ragVy);
      if (speed < 55 && !this._bloodSpawned) {
        this._bloodSpawned = true;
        if (particles) {
          particles.spawnBloodPool(this.x, this.y, this.angle, 8.0 + this._deathSeed * 2.5);
        }
      }

      if (speed < 8 && Math.abs(this._ragAngVel) < 0.25) {
        this._ragVx = 0;
        this._ragVy = 0;
        this._ragAngVel = 0;
        this.state = SOLDIER_STATE.DEAD;
      }
    }
  }

  render(ctx, lighting = null) {
    if (this._dismembered) {
      this._renderDismemberedParts(ctx);
      return;
    }
    const isRagdoll = this.state === SOLDIER_STATE.RAGDOLL || (this.state === SOLDIER_STATE.DEAD && this._ragdollPose);
    let f = 0;
    if (this.state === SOLDIER_STATE.FALLING) {
      f = easeOutCubic(this._fallProgress);
    } else if (this.state === SOLDIER_STATE.FALLING_WOUNDED) {
      f = 0.58 * easeOutCubic(this._woundedFallProgress);
    } else if (this.state === SOLDIER_STATE.WOUNDED_IDLE) {
      f = 0.58;
    } else if (this.state === SOLDIER_STATE.FALLING_DEAD) {
      f = 0.58 + 0.42 * easeOutCubic(this._deadFallProgress);
    } else if (this.state === SOLDIER_STATE.DEAD || this.state === SOLDIER_STATE.RAGDOLL) {
      f = 1;
    }

    const hitPulse = this.state === SOLDIER_STATE.HIT
      ? Math.sin((this._hitTimer / this._hitDuration) * Math.PI)
      : 0;

    const breathe = this.alive ? Math.sin(this._idlePhase * 1.4) * 0.45 : 0;
    const playerSpeed = this.isPlayerControlled ? Math.hypot(this._playerVx || 0, this._playerVy || 0) : 0;
    const isMovingAI = this.combatCapable && (
      playerSpeed > 2 ||
      this._movementState === 'Running' ||
      this._movementState === 'Walking' ||
      this._movementState === 'Carrying' ||
      this.aiState === AI_STATE.WALKING ||
      this.aiState === AI_STATE.RUNNING ||
      this.aiState === AI_STATE.TAKING_COVER ||
      this.aiState === AI_STATE.RETREATING ||
      Boolean(this.moveTarget)
    );
    const isCrouched = this.combatCapable && !this._zsLogisticsGoal && (this.aiState === AI_STATE.CROUCHING || this.aiState === AI_STATE.RELOADING || (this.inTrench && this.aiState !== AI_STATE.FIRING));
    const strideAmp = (this.aiState === AI_STATE.RUNNING || this._movementState === 'Running') ? 5.0 : 4.2;
    const stride = isMovingAI ? Math.sin(this._movePhase) * strideAmp : 0;
    const crouchShift = isCrouched ? -1.4 : 0;
    const recoilShift = this.combatCapable ? -this._recoilKick * 2.2 + (this.inventory?.meleeLungePhase || 0) * 4.5 : 0;
    const boltHandShift = this.combatCapable && this.aiState === AI_STATE.CYCLING_BOLT ? Math.sin(this._boltPhase * Math.PI) * 3.5 : 0;
    const reloadHandShift = this.combatCapable && this.aiState === AI_STATE.RELOADING ? Math.sin(this._reloadPhase) * 3.2 : 0;
    const d = this._fallDir;

    // Pose interpolation: Standing/Idle (f=0) -> Sprawled Dead (f=1)
    const bodyRot = this.angle + (isRagdoll ? 0 : f * this._fallAngleOffset) + hitPulse * this._hitTwist;
    const torsoOx = lerp(hitPulse * this._hitRecoilX + crouchShift + recoilShift * 0.4, -1.5, f);
    const torsoOy = lerp(hitPulse * this._hitRecoilY, d * 0.8, f);

    // Legs (hip -> knee -> boot)
    const lHip = lerpPt({ x: -1.5, y: -4.6 }, { x: -5.5, y: -4.2 }, f);
    let lKnee = lerpPt({ x: 3.4 + stride * 0.6, y: -5.4 }, { x: -12.0, y: -6.8 * (0.9 + this._deathSeed * 0.2) }, f);
    let lBoot = lerpPt({ x: 7.4 + stride, y: -4.8 }, { x: -18.5, y: -5.4 }, f);

    const rHip = lerpPt({ x: -2.2, y: 4.6 }, { x: -5.5, y: 4.2 }, f);
    let rKnee = lerpPt({ x: -5.8 - stride * 0.6, y: 5.5 }, { x: -10.8, y: 8.2 * (0.9 + (1 - this._deathSeed) * 0.2) }, f);
    let rBoot = lerpPt({ x: -9.6 - stride, y: 4.8 }, { x: -17.8, y: 6.0 }, f);

    // Arms (shoulder -> elbow -> hand)
    const lShoulder = lerpPt(
      { x: 1.5 + torsoOx, y: -8.6 + torsoOy },
      { x: 3.5 + torsoOx, y: -6.8 + torsoOy },
      f
    );
    let lElbow = lerpPt(
      { x: 6.4 + torsoOx - hitPulse * 1.2, y: -9.8 + torsoOy - hitPulse * 1.8 },
      { x: 8.2, y: -11.4 },
      f
    );
    let lHand = lerpPt(
      { x: 11.4 + torsoOx - hitPulse * 1.5, y: -2.2 + torsoOy - hitPulse * 2.0 },
      { x: 13.4, y: -8.2 },
      f
    );

    const rShoulder = lerpPt(
      { x: 0.6 + torsoOx, y: 8.6 + torsoOy },
      { x: 3.5 + torsoOx, y: 6.8 + torsoOy },
      f
    );
    let rElbow = lerpPt(
      { x: 2.6 + torsoOx - hitPulse * 1.5, y: 11.4 + torsoOy + hitPulse * 1.2 },
      { x: 6.4, y: 11.6 },
      f
    );
    let rHand = lerpPt(
      { x: 5.8 + torsoOx - hitPulse * 1.2 - boltHandShift + reloadHandShift, y: 2.8 + torsoOy - Math.abs(reloadHandShift) * 0.4 },
      { x: 10.2, y: 9.8 },
      f
    );

    if (isRagdoll) {
      lKnee = rotateAround(lKnee, lHip, this._limbs.lLeg.angle);
      lBoot = rotateAround(lBoot, lHip, this._limbs.lLeg.angle * 1.15);
      rKnee = rotateAround(rKnee, rHip, this._limbs.rLeg.angle);
      rBoot = rotateAround(rBoot, rHip, this._limbs.rLeg.angle * 1.15);

      lElbow = rotateAround(lElbow, lShoulder, this._limbs.lArm.angle);
      lHand = rotateAround(lHand, lShoulder, this._limbs.lArm.angle * 1.1);
      rElbow = rotateAround(rElbow, rShoulder, this._limbs.rArm.angle);
      rHand = rotateAround(rHand, rShoulder, this._limbs.rArm.angle * 1.1);
    }

    // Kar98k / Mosin-Nagant rifle endpoints (aim raise + recoil kick)
    const rifleDropY = d > 0 ? 12.2 : -12.6;
    const rifleButt = lerpPt(
      { x: 2.6 + torsoOx + recoilShift, y: 3.4 + torsoOy },
      { x: 1.5, y: rifleDropY },
      f
    );
    const rifleFore = lerpPt(
      { x: 15.2 + torsoOx + breathe * 0.4 + this._aimRaise * 1.6 + recoilShift, y: -1.8 + torsoOy + hitPulse * 1.8 },
      { x: 13.5, y: rifleDropY + d * 2.2 },
      f
    );
    const rifleMuzzle = lerpPt(
      { x: 22.8 + torsoOx + breathe * 0.4 + this._aimRaise * 2.0 + recoilShift, y: -4.4 + torsoOy + hitPulse * 2.5 },
      { x: 21.0, y: rifleDropY + d * 3.4 },
      f
    );

    // Head / Stahlhelm position
    const headPos = lerpPt(
      { x: 2.6 + torsoOx - hitPulse * 1.4, y: torsoOy },
      { x: 8.8 + torsoOx, y: d * 0.7 },
      f
    );

    ctx.save();
    ctx.translate(this.x, this.y - (this._zsTowerZ || 0));
    const trenchScale = this.inTrench ? (this.trenchDepth === 'deep' ? 0.86 : 0.93) : 1.0;
    ctx.scale(this.scale * trenchScale, this.scale * trenchScale);
    if (this.state === SOLDIER_STATE.DEAD) {
      ctx.globalAlpha = 0.92;
    }
    const spr3d = getSoldier3DSprite(this, {
      f,
      bodyRot,
      isMovingAI,
      isCrouched,
    });
    if (spr3d && typeof ctx.drawImage === 'function') {
      // Soft ground contact shadow under 3D soldier
      const sun = lighting?.sunDir || { x: 0.65, y: 0.55 };
      const shAlpha = lighting ? lighting.shadowAlpha : 0.28;
      const shGrad = ctx.createRadialGradient(sun.x * 2, sun.y * 1.5, 1.5, sun.x * 2, sun.y * 1.5, lerp(11, 16, f));
      shGrad.addColorStop(0, `rgba(12, 16, 24, ${(shAlpha + 0.14).toFixed(2)})`);
      shGrad.addColorStop(1, 'rgba(12, 16, 24, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(sun.x * 2, sun.y * 1.5, lerp(9.5, 14.5, f), lerp(5.5, 8.8, f), bodyRot * f, 0, Math.PI * 2);
      ctx.fill();

      ctx.drawImage(spr3d, -26, -34, 52, 52);

      // Additive muzzle flash at barrel direction when firing
      if (this.alive && this._recoilKick > 0.32 && f < 0.25) {
        const ux = Math.cos(bodyRot);
        const uy = Math.sin(bodyRot) * 0.65;
        const mx = ux * 16;
        const my = -13 + uy * 14;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const flAlpha = Math.min(1, this._recoilKick);
        const flGrad = ctx.createRadialGradient(mx, my, 1, mx, my, 10);
        flGrad.addColorStop(0, `rgba(255, 252, 224, ${flAlpha.toFixed(2)})`);
        flGrad.addColorStop(0.5, `rgba(255, 170, 56, ${(flAlpha * 0.78).toFixed(2)})`);
        flGrad.addColorStop(1, 'rgba(255, 90, 20, 0)');
        ctx.fillStyle = flGrad;
        ctx.beginPath();
        ctx.arc(mx, my, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      this._render3DSoldier(ctx, lighting, {
        f,
        isRagdoll,
        bodyRot,
        hitPulse,
        breathe,
        isMovingAI,
        isCrouched,
        recoilShift,
        boltHandShift,
        reloadHandShift,
        d,
      });
    }
    ctx.restore();

    // Red LOW AMMO speech bubble above soldier (ground & watchtower garrison)
    if (this.alive && this._lowAmmoShowTimer > 0) {
      const bx = this.x;
      const by = this.y - (this._zsTowerZ || 0) - 27;
      ctx.save();
      ctx.font = '800 8.5px monospace';
      const tw = ctx.measureText('LOW AMMO').width + 10;
      const bh = 14;
      ctx.fillStyle = 'rgba(176, 26, 22, 0.94)';
      ctx.strokeStyle = '#ff9c94';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(bx - tw * 0.5, by - bh, tw, bh, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText('LOW AMMO', bx - tw * 0.5 + 5, by - 4);
      ctx.restore();
    }
  }

  _render3DSoldier(ctx, lighting, st) {
    const { f, bodyRot, hitPulse, breathe, isMovingAI, isCrouched, recoilShift, boltHandShift, reloadHandShift, d } = st;
    const isSoviet = this.faction === 'soviet';
    const isTanker = this.uniformStyle === 'tanker';
    const cos = Math.cos(bodyRot);
    const sin = Math.sin(bodyRot);

    // True 3/4 tactical isometric projection (matches reference: tall standing silhouette, feet anchored at lz=0)
    const proj = (lx, ly, lz) => {
      const wx = lx * cos - ly * sin;
      const wy = lx * sin + ly * cos;
      return {
        x: wx,
        y: wy * 0.56 - lz * 1.02,
        wy,
      };
    };

    const stand = 1 - f;
    const crouchDrop = isCrouched ? 3.8 : 0;
    const bobZ = isMovingAI ? Math.abs(Math.sin(this._movePhase)) * 1.3 : breathe * 0.18;
    const leanX = isMovingAI ? 1.8 : (this._aimRaise * 0.9);
    const bootTopZ = lerp(1.2, 4.8 - crouchDrop * 0.4, stand);
    const hipZ = lerp(1.6, 9.6 - crouchDrop + bobZ, stand);
    const waistZ = lerp(1.8, 12.2 - crouchDrop + bobZ, stand);
    const shZ = lerp(2.1, 17.6 - crouchDrop + bobZ, stand);
    const headZ = lerp(2.5, 21.0 - crouchDrop + bobZ, stand);

    // 1. Ground contact shadow directly beneath the planted boots
    const sun = lighting?.sunDir || { x: 0.65, y: 0.55 };
    const shLen = lighting?.shadowLen || 1.05;
    const shAlpha = lighting ? lighting.shadowAlpha : 0.28;
    const shOffX = sun.x * 4.0 * shLen * stand;
    const shOffY = sun.y * 2.5 * shLen * stand;
    const shGrad = ctx.createRadialGradient(shOffX * 0.5, shOffY * 0.5, 1.5, shOffX * 0.5, shOffY * 0.5, lerp(9.5, 15.0, f));
    shGrad.addColorStop(0, `rgba(14, 18, 24, ${(shAlpha + 0.14).toFixed(2)})`);
    shGrad.addColorStop(0.6, `rgba(16, 22, 30, ${(shAlpha * 0.40).toFixed(2)})`);
    shGrad.addColorStop(1, 'rgba(16, 22, 30, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(shOffX * 0.5, shOffY * 0.5, lerp(8.5, 14.5, f), lerp(4.8, 8.8, f), bodyRot * f, 0, Math.PI * 2);
    ctx.fill();

    // 2. Natural standing stance & running stride (no awkward sitting knees!)
    const swing = isMovingAI ? Math.sin(this._movePhase) * 5.6 : 0;
    const lLift = isMovingAI ? Math.max(0, Math.cos(this._movePhase)) * 2.4 : 0;
    const rLift = isMovingAI ? Math.max(0, -Math.cos(this._movePhase)) * 2.4 : 0;
    const lFootX = isMovingAI ? swing : 0.8;
    const rFootX = isMovingAI ? -swing : -1.2;

    const lHip3 = { x: lerp(-5.0, -0.2, stand), y: lerp(-3.0, -2.1, stand), z: hipZ };
    const lKnee3 = { x: lerp(-10.8, lFootX * 0.55, stand), y: lerp(-4.5, -2.9, stand), z: lerp(1.3, bootTopZ + lLift * 0.4, stand) };
    const lFoot3 = { x: lerp(-16.5, lFootX, stand), y: lerp(-4.2, -3.2, stand), z: lerp(1.1, lLift, stand) };

    const rHip3 = { x: lerp(-5.0, -0.2, stand), y: lerp(3.0, 2.1, stand), z: hipZ };
    const rKnee3 = { x: lerp(-10.2, rFootX * 0.55, stand), y: lerp(4.6, 2.9, stand), z: lerp(1.3, bootTopZ + rLift * 0.4, stand) };
    const rFoot3 = { x: lerp(-16.0, rFootX, stand), y: lerp(4.4, 3.2, stand), z: lerp(1.1, rLift, stand) };

    // 3. Shoulders, arms & Mosin-Nagant (stock tucked to RIGHT shoulder, never cutting through head!)
    const lSh3 = { x: lerp(1.6, 0.5 + leanX - hitPulse * 0.5, stand), y: lerp(-4.6, -4.4, stand), z: shZ };
    const rSh3 = { x: lerp(1.6, -0.1 + leanX - hitPulse * 0.5, stand), y: lerp(4.6, 4.4, stand), z: shZ };

    let lEl3 = { x: lerp(6.2, 4.8 + leanX, stand), y: lerp(-8.2, -5.0, stand), z: lerp(1.6, shZ - 1.8, stand) };
    let lHd3 = { x: lerp(11.0, 10.2 + leanX + recoilShift * 0.35, stand), y: lerp(-6.2, -1.2, stand), z: lerp(1.4, shZ - 0.6, stand) };
    let rEl3 = { x: lerp(5.0, 2.4 + leanX, stand), y: lerp(8.2, 5.2, stand), z: lerp(1.6, shZ - 2.4, stand) };
    let rHd3 = { x: lerp(8.4, 5.4 + leanX - boltHandShift + reloadHandShift + recoilShift * 0.35, stand), y: lerp(7.2, 3.0, stand), z: lerp(1.4, shZ - 1.4, stand) };

    if (this._zsCarryingCrate && f < 0.2) {
      lEl3 = { x: 5.2, y: -5.2, z: shZ - 2.8 };
      lHd3 = { x: 10.0, y: -3.8, z: shZ - 3.0 };
      rEl3 = { x: 5.2, y: 5.2, z: shZ - 2.8 };
      rHd3 = { x: 10.0, y: 3.8, z: shZ - 3.0 };
    } else if (this.usingBackupPistol && !this._zsCarryingCrate && f < 0.35) {
      rEl3 = { x: 4.5, y: 3.8, z: shZ - 1.4 };
      rHd3 = { x: 9.6, y: 1.6, z: shZ - 0.8 };
      lEl3 = { x: 3.2, y: -4.4, z: shZ - 2.2 };
      lHd3 = { x: 7.0, y: -1.2, z: shZ - 1.6 };
    }

    const rifleDropY = d > 0 ? 10.0 : -10.0;
    const butt3 = { x: lerp(1.2, 2.4 + leanX + recoilShift, stand), y: lerp(rifleDropY, 3.6, stand), z: lerp(1.3, shZ - 1.4, stand) };
    const fore3 = { x: lerp(11.0, 12.2 + leanX + this._aimRaise * 0.8 + recoilShift, stand), y: lerp(rifleDropY + d * 1.4, -0.4, stand), z: lerp(1.3, shZ - 0.4 + this._aimRaise * 0.5, stand) };
    const muzzExtra = this.zsRank === 'SNIPER' ? 4.8 : 0;
    const muzz3 = { x: lerp(18.0, 21.4 + muzzExtra + leanX + this._aimRaise * 1.0 + recoilShift, stand), y: lerp(rifleDropY + d * 2.2, -2.4, stand), z: lerp(1.3, shZ + 0.4 + this._aimRaise * 0.7, stand) };

    const head3 = { x: lerp(7.6, 0.2 + leanX - hitPulse * 0.8, stand), y: lerp(d * 0.5, 0, stand), z: headZ };

    // Project 3D joints
    const pPelvis = proj(-0.5 + leanX * 0.2, 0, hipZ - 1.8);
    const pWaistL = proj(-0.4 + leanX * 0.3, -3.4, waistZ);
    const pWaistR = proj(-0.4 + leanX * 0.3, 3.4, waistZ);
    const pHemL = proj(-0.8 + leanX * 0.2, -4.5, hipZ - 1.6);
    const pHemR = proj(-0.8 + leanX * 0.2, 4.5, hipZ - 1.6);
    const pNeck = proj(0.4 + leanX, 0, shZ + 0.8);
    const pHead = proj(head3.x, head3.y, head3.z);
    const pBag = proj(-2.8 + leanX * 0.3, 2.2, waistZ + 0.8);

    const pLHip = proj(lHip3.x, lHip3.y, lHip3.z);
    const pLKnee = proj(lKnee3.x, lKnee3.y, lKnee3.z);
    const pLFoot = proj(lFoot3.x, lFoot3.y, lFoot3.z);
    const pRHip = proj(rHip3.x, rHip3.y, rHip3.z);
    const pRKnee = proj(rKnee3.x, rKnee3.y, rKnee3.z);
    const pRFoot = proj(rFoot3.x, rFoot3.y, rFoot3.z);

    const pLSh = proj(lSh3.x, lSh3.y, lSh3.z);
    const pLEl = proj(lEl3.x, lEl3.y, lEl3.z);
    const pLHd = proj(lHd3.x, lHd3.y, lHd3.z);
    const pRSh = proj(rSh3.x, rSh3.y, rSh3.z);
    const pREl = proj(rEl3.x, rEl3.y, rEl3.z);
    const pRHd = proj(rHd3.x, rHd3.y, rHd3.z);

    const pButt = proj(butt3.x, butt3.y, butt3.z);
    const pFore = proj(fore3.x, fore3.y, fore3.z);
    const pMuzz = proj(muzz3.x, muzz3.y, muzz3.z);

    // Reference-matched Eastern Front wool khaki palette (matte, weathered, zero plastic green)
    const coatLight = this.zsRank === 'SNIPER'
      ? '#6b7056'
      : (this.zsUnitType === 'DP27' ? '#7a7555' : (isTanker ? (isSoviet ? '#4b4e40' : '#2e3036') : (isSoviet ? '#9e8f66' : '#6c7560')));
    const coatMid = this.zsRank === 'SNIPER'
      ? '#505540'
      : (this.zsUnitType === 'DP27' ? '#5e5a41' : (isTanker ? (isSoviet ? '#36392e' : '#202226') : (isSoviet ? '#7a6d4b' : '#535c49')));
    const coatDark = this.zsRank === 'SNIPER'
      ? '#35392a'
      : (this.zsUnitType === 'DP27' ? '#3f3c2b' : (isTanker ? (isSoviet ? '#23261e' : '#14161a') : (isSoviet ? '#524831' : '#394032')));
    const ink = 'rgba(28, 22, 16, 0.78)';

    // Tapered organic quad polygon (replaces round sausage capsules!)
    const drawTapered = (a, b, rA, rB, fill) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      ctx.fillStyle = fill;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.72;
      ctx.beginPath();
      ctx.moveTo(a.x + nx * rA, a.y + ny * rA);
      ctx.lineTo(b.x + nx * rB, b.y + ny * rB);
      ctx.lineTo(b.x - nx * rB, b.y - ny * rB);
      ctx.lineTo(a.x - nx * rA, a.y - ny * rA);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };

    const drawLeg3D = (hip, knee, foot) => {
      // Flared galife breeches -> dark sapogi boot -> planted boot foot
      drawTapered(hip, knee, 2.0, 1.45, coatMid);
      drawTapered(knee, foot, 1.35, 0.95, '#25201b');
      ctx.fillStyle = '#191511';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.ellipse(foot.x + cos * 1.1, foot.y + sin * 0.6, 1.85, 1.15, bodyRot * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    const drawArm3D = (sh, el, hd) => {
      drawTapered(sh, el, 1.65, 1.35, coatLight);
      drawTapered(el, hd, 1.35, 1.0, coatMid);
      ctx.fillStyle = '#c89a78';
      ctx.beginPath();
      ctx.arc(hd.x, hd.y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawTorso3D = () => {
      const tGrad = ctx.createLinearGradient(pNeck.x - 4, pNeck.y - 4, pPelvis.x + 4, pPelvis.y + 4);
      tGrad.addColorStop(0, coatLight);
      tGrad.addColorStop(0.55, coatMid);
      tGrad.addColorStop(1, coatDark);
      ctx.fillStyle = tGrad;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.78;
      ctx.beginPath();
      ctx.moveTo(pLSh.x, pLSh.y);
      ctx.lineTo(pRSh.x, pRSh.y);
      ctx.lineTo(pWaistR.x, pWaistR.y);
      ctx.lineTo(pHemR.x, pHemR.y);
      ctx.quadraticCurveTo(pPelvis.x, pPelvis.y + 1.0, pHemL.x, pHemL.y);
      ctx.lineTo(pWaistL.x, pWaistL.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Vertical coat folds
      ctx.strokeStyle = 'rgba(34, 28, 20, 0.38)';
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(lerp(pLSh.x, pRSh.x, 0.36), lerp(pLSh.y, pRSh.y, 0.36) + 0.8);
      ctx.lineTo(lerp(pHemL.x, pHemR.x, 0.36), lerp(pHemL.y, pHemR.y, 0.36));
      ctx.moveTo(lerp(pLSh.x, pRSh.x, 0.66), lerp(pLSh.y, pRSh.y, 0.66) + 0.8);
      ctx.lineTo(lerp(pHemL.x, pHemR.x, 0.66), lerp(pHemL.y, pHemR.y, 0.66));
      ctx.stroke();

      // Warm scarf/collar band + leather belt + diagonal cross-strap + canvas hip bag
      if (!isTanker && f < 0.5) {
        drawTapered(pWaistL, pWaistR, 0.75, 0.75, '#3e2c1d');
        drawTapered(pLSh, pWaistR, 0.62, 0.62, '#473322');
        ctx.fillStyle = '#5c5238';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.roundRect?.(pBag.x - 1.9, pBag.y - 1.6, 3.8, 3.2, 0.8) ?? ctx.rect(pBag.x - 1.9, pBag.y - 1.6, 3.8, 3.2);
        ctx.fill();
        ctx.stroke();
      }
    };

    const drawWeapon3D = () => {
      if (this._zsCarryingCrate && f < 0.2) return;
      if (this._rifle.active && f > 0.35) return;
      if (this.usingBackupPistol && !this._zsCarryingCrate && f <= 0.35) {
        drawTapered(pRHd, { x: pRHd.x + cos * 4.2, y: pRHd.y + sin * 3.0 }, 0.7, 0.5, '#2b3036');
        return;
      }
      // Slender Mosin-Nagant M1891/30: long mahogany wood stock + thin steel barrel
      const pBarrelStart = { x: lerp(pButt.x, pMuzz.x, 0.76), y: lerp(pButt.y, pMuzz.y, 0.76) };
      drawTapered(pButt, pBarrelStart, 0.95, 0.58, '#733822');
      drawTapered(pBarrelStart, pMuzz, 0.5, 0.38, '#282c32');

      if (this.weaponId === 'DP_27' || this.zsUnitType === 'DP27') {
        ctx.fillStyle = '#2c333a';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.ellipse(pBarrelStart.x, pBarrelStart.y - 1.0, 2.3, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (this.weaponId === 'PPSH_41' || this.zsUnitType === 'PPSH') {
        ctx.fillStyle = '#24292e';
        ctx.beginPath();
        ctx.arc(pBarrelStart.x, pBarrelStart.y + 1.0, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Warm volumetric muzzle flash cone
      if (this.alive && this._recoilKick > 0.32 && f < 0.25) {
        const flAlpha = Math.min(1, this._recoilKick);
        const dirX = pMuzz.x - pFore.x;
        const dirY = pMuzz.y - pFore.y;
        const dLen = Math.hypot(dirX, dirY) || 1;
        const ux = dirX / dLen;
        const uy = dirY / dLen;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const tipX = pMuzz.x + ux * 11.0;
        const tipY = pMuzz.y + uy * 11.0;
        const flGrad = ctx.createRadialGradient(pMuzz.x + ux * 2, pMuzz.y + uy * 2, 0.8, pMuzz.x + ux * 4.5, pMuzz.y + uy * 4.5, 10.5);
        flGrad.addColorStop(0, `rgba(255, 252, 224, ${flAlpha.toFixed(2)})`);
        flGrad.addColorStop(0.45, `rgba(255, 174, 64, ${(flAlpha * 0.82).toFixed(2)})`);
        flGrad.addColorStop(1, 'rgba(255, 90, 20, 0)');
        ctx.fillStyle = flGrad;
        ctx.beginPath();
        ctx.moveTo(pMuzz.x - uy * 2.1, pMuzz.y + ux * 2.1);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(pMuzz.x + uy * 2.1, pMuzz.y - ux * 2.1);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pMuzz.x + ux * 3.0, pMuzz.y + uy * 3.0, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const drawHead3D = () => {
      // Warm collar / scarf + neck
      ctx.fillStyle = '#a88464';
      ctx.beginPath();
      ctx.ellipse(pNeck.x, pNeck.y, 2.8, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Matte winter khaki-olive SSh-40 helmet (no shiny plastic dot!)
      const hGrad = ctx.createLinearGradient(pHead.x - 3, pHead.y - 3, pHead.x + 3, pHead.y + 3);
      if (isTanker) {
        hGrad.addColorStop(0, isSoviet ? '#43483c' : '#2c2f36');
        hGrad.addColorStop(1, '#181a16');
      } else if (isSoviet) {
        hGrad.addColorStop(0, '#8b8362');
        hGrad.addColorStop(0.6, '#696248');
        hGrad.addColorStop(1, '#3e3a2a');
      } else {
        hGrad.addColorStop(0, '#5a6357');
        hGrad.addColorStop(1, '#282d27');
      }
      ctx.fillStyle = hGrad;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.72;
      ctx.beginPath();
      ctx.ellipse(pHead.x, pHead.y, 3.6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle helmet rim band
      ctx.strokeStyle = 'rgba(32, 28, 22, 0.45)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.ellipse(pHead.x, pHead.y + 0.5, 3.4, 2.2, 0, 0.15, Math.PI - 0.15);
      ctx.stroke();

      if (this.zsRank === 'SNIPER' && f < 0.35) {
        ctx.fillStyle = 'rgba(232, 240, 248, 0.86)';
        ctx.beginPath();
        ctx.ellipse(pHead.x, pHead.y - 0.2, 3.5, 3.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3b473e';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(pHead.x - 2.6, pHead.y - 1.4);
        ctx.lineTo(pHead.x + 2.6, pHead.y + 1.2);
        ctx.moveTo(pHead.x + 2.6, pHead.y - 1.4);
        ctx.lineTo(pHead.x - 2.6, pHead.y + 1.2);
        ctx.stroke();
      } else if ((this.snowLevel > 0 || this.zsRank === 'VETERAN') && f < 0.35) {
        ctx.fillStyle = 'rgba(244, 249, 255, 0.74)';
        ctx.beginPath();
        ctx.ellipse(pHead.x - 0.2, pHead.y - 0.6, 2.7, 1.9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // Depth-sorted 3D draw list (using wy projected Y so weapon never draws on top of head when aiming up!)
    const parts = [
      { d: (pLHip.y + pLFoot.y) * 0.5, fn: () => drawLeg3D(pLHip, pLKnee, pLFoot) },
      { d: (pRHip.y + pRFoot.y) * 0.5, fn: () => drawLeg3D(pRHip, pRKnee, pRFoot) },
      { d: (pNeck.y + pPelvis.y) * 0.5, fn: drawTorso3D },
      { d: (pLSh.y + pLHd.y) * 0.5, fn: () => drawArm3D(pLSh, pLEl, pLHd) },
      { d: (pRSh.y + pRHd.y) * 0.5, fn: () => drawArm3D(pRSh, pREl, pRHd) },
      { d: pFore.y, fn: drawWeapon3D },
      { d: pHead.y + 1.8, fn: drawHead3D },
    ];
    parts.sort((a, b) => a.d - b.d);
    for (let i = 0; i < parts.length; i++) {
      parts[i].fn();
    }
  }

  renderRifle(ctx) {
    if (!this._rifle.active) return;
    const r = this._rifle;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.scale(this.scale, this.scale);

    // Ground shadow offset by airborne height z
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.save();
    ctx.translate(0, r.z * 0.25 + 1.5);
    ctx.rotate(r.angle);
    ctx.fillRect(-10, -1.2, 20, 2.4);
    ctx.restore();

    // Rifle body lifted slightly by z
    ctx.translate(0, -r.z * 0.38);
    ctx.rotate(r.angle);
    this._drawWeapon(ctx, { x: -10, y: 0 }, { x: 2, y: 0 }, { x: 10.5, y: 0 });
    ctx.restore();
  }

  _renderDismemberedParts(ctx) {
    for (const p of this._debrisParts) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(this.scale, this.scale);
      if (this.state === SOLDIER_STATE.DEAD) {
        ctx.globalAlpha = 0.9;
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, p.z * 0.25 + 1.2, 5.5, 4.0, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(0, -p.z * 0.35);
      ctx.rotate(p.angle);

      if (p.kind === 'torso') {
        this._drawTorso(ctx, 0, 0, 1, 0);
      } else if (p.kind === 'helmet') {
        this._drawStahlhelm(ctx, 0, 0, 0);
      } else if (p.kind === 'arm') {
        this._drawArm(ctx, { x: -5, y: 0 }, { x: 0, y: 1.8 }, { x: 5.5, y: 0.4 });
      } else if (p.kind === 'leg') {
        this._drawLeg(ctx, { x: -6, y: 0 }, { x: 0, y: 1.2 }, { x: 6.5, y: 0 }, 1);
      }
      ctx.restore();
    }
  }

  _drawLeg(ctx, hip, knee, boot, fallT) {
    const isTanker = this.uniformStyle === 'tanker';
    const isSoviet = this.faction === 'soviet';
    const trouserColor = isTanker
      ? (isSoviet ? '#2e332a' : '#1b1d21')
      : (isSoviet ? '#686442' : '#4b5547');
    // Thigh + shin
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#171a15';
    ctx.lineWidth = 4.7;
    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y);
    ctx.lineTo(knee.x, knee.y);
    ctx.lineTo(boot.x, boot.y);
    ctx.stroke();

    ctx.strokeStyle = trouserColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y);
    ctx.lineTo(knee.x, knee.y);
    ctx.lineTo(boot.x, boot.y);
    ctx.stroke();

    // Leather jackboot / tanker boot
    const bootAngle = Math.atan2(boot.y - knee.y, boot.x - knee.x);
    ctx.save();
    ctx.translate(boot.x, boot.y);
    ctx.rotate(fallT > 0.5 ? bootAngle : 0);
    ctx.fillStyle = isSoviet && !isTanker ? '#2a221b' : '#1d1c1a';
    ctx.strokeStyle = '#0e0e0d';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(-2.5, -1.8, 5.4, 3.6, 1.3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawTorso(ctx, ox, oy, fallT, breathe) {
    ctx.save();
    ctx.translate(ox, oy);

    const isTanker = this.uniformStyle === 'tanker';
    const isSoviet = this.faction === 'soviet';
    const lenBack = lerp(-4.5, -7.2, fallT);
    const lenFront = lerp(4.2 + breathe * 0.3, 6.2, fallT);
    const shHalf = lerp(8.8, 6.8, fallT);
    const waistHalf = lerp(6.0, 5.4, fallT);

    // Shaped shoulder-to-waist uniform with directional shading (reduces flat vector look)
    const tunicGrad = ctx.createLinearGradient(lenBack, -shHalf, lenFront, shHalf);
    if (isTanker) {
      tunicGrad.addColorStop(0, isSoviet ? '#444a3d' : '#2c2f34');
      tunicGrad.addColorStop(1, isSoviet ? '#242820' : '#14161a');
    } else {
      tunicGrad.addColorStop(0, isSoviet ? '#807b54' : '#65735f');
      tunicGrad.addColorStop(0.55, isSoviet ? '#686443' : '#505c4b');
      tunicGrad.addColorStop(1, isSoviet ? '#48452e' : '#374033');
    }
    const foldColor = isTanker
      ? (isSoviet ? '#272b23' : '#16181b')
      : (isSoviet ? '#4d4930' : '#3b4537');

    ctx.fillStyle = tunicGrad;
    ctx.strokeStyle = 'rgba(20, 24, 18, 0.72)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(lenBack, -waistHalf);
    ctx.lineTo(lerp(0.5, 2.5, fallT), -shHalf);
    ctx.quadraticCurveTo(lenFront + 1.2, -shHalf * 0.55, lenFront, 0);
    ctx.quadraticCurveTo(lenFront + 1.2, shHalf * 0.55, lerp(0.5, 2.5, fallT), shHalf);
    ctx.lineTo(lenBack, waistHalf);
    ctx.quadraticCurveTo(lenBack - 1.5, 0, lenBack, -waistHalf);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle fabric fold shading & collar
    ctx.strokeStyle = foldColor;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(lenBack + 1.2, -waistHalf * 0.5);
    ctx.lineTo(lenFront - 1.2, -shHalf * 0.3);
    ctx.moveTo(lenBack + 1.2, waistHalf * 0.5);
    ctx.lineTo(lenFront - 1.2, shHalf * 0.3);
    ctx.stroke();

    // Neck & collar
    ctx.fillStyle = '#c89b79';
    ctx.beginPath();
    ctx.arc(lerp(1.4, 3.0, fallT), 0, 2.5, 0, Math.PI * 2);
    ctx.fill();

    if (!isTanker) {
      if (isSoviet) {
        // Brown leather belt & twin Mosin pouches
        ctx.strokeStyle = '#3c2a1c';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(lenBack + 0.8, -waistHalf * 0.85);
        ctx.lineTo(lenBack + 0.8, waistHalf * 0.85);
        ctx.stroke();
        ctx.fillStyle = '#4e3724';
        ctx.fillRect(lenFront - 2.4, -5.2, 2.2, 3.2);
        ctx.fillRect(lenFront - 2.4, 2.0, 2.2, 3.2);
        // Rear canvas pack / roll
        ctx.fillStyle = '#605a42';
        ctx.strokeStyle = '#252319';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.roundRect(lenBack - 1.6, -4.0, 3.2, 8.0, 1.0);
        ctx.fill();
        ctx.stroke();
      } else {
        // German Y-strap webbing, twin triple-cell Kar98k pouches, breadbag & canteen
        ctx.strokeStyle = '#2a2822';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(lenBack + 0.5, -waistHalf * 0.68);
        ctx.lineTo(lerp(0.5, 1.5, fallT), 0);
        ctx.lineTo(lenBack + 0.5, waistHalf * 0.68);
        ctx.stroke();
        // Front Kar98k ammo pouches
        ctx.fillStyle = '#23201b';
        ctx.fillRect(lenFront - 2.2, -5.2, 2.0, 3.4);
        ctx.fillRect(lenFront - 2.2, 1.8, 2.0, 3.4);
        // Rear breadbag & canteen
        ctx.fillStyle = '#5f5844';
        ctx.strokeStyle = '#1b1d17';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.roundRect(lenBack - 1.4, -3.8, 3.2, 5.4, 0.9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#464035';
        ctx.beginPath();
        ctx.arc(lenBack - 0.2, 3.4, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Tanker belt & harness
      ctx.strokeStyle = '#181816';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(lenBack + 0.8, -waistHalf * 0.8);
      ctx.lineTo(lenBack + 0.8, waistHalf * 0.8);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawArm(ctx, shoulder, elbow, hand) {
    const isTanker = this.uniformStyle === 'tanker';
    const isSoviet = this.faction === 'soviet';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Dark outline
    ctx.strokeStyle = '#181c16';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();

    // Sleeve
    const sleeveColor = isTanker
      ? (isSoviet ? '#31362c' : '#1e2024')
      : (isSoviet ? '#686442' : '#525d4d');
    ctx.strokeStyle = sleeveColor;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();

    // Distinct hand
    ctx.fillStyle = '#cfa382';
    ctx.strokeStyle = '#3d2c20';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  _drawWeapon(ctx, butt, fore, muzzle) {
    if (this.weaponCfg?.id === 'DP_27') {
      this._drawDP27(ctx, butt, fore, muzzle);
    } else if (this.weaponCfg?.id === 'PPSH_41') {
      this._drawPPSh41(ctx, butt, fore, muzzle);
    } else {
      this._drawKar98k(ctx, butt, fore, muzzle);
    }
  }

  _drawDP27(ctx, butt, fore, muzzle) {
    const dx = muzzle.x - butt.x;
    const dy = muzzle.y - butt.y;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    const lmgLen = Math.max(len, 22.5);
    const panShift =
      this.aiState === AI_STATE.RELOADING
        ? Math.sin((this._drumReloadProgress || 0) * Math.PI) * 4.5
        : 0;

    ctx.save();
    ctx.translate(butt.x, butt.y);
    ctx.rotate(ang);

    // 1. Wooden rifle stock
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#24170c';
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(lmgLen * 0.36, 0);
    ctx.stroke();

    ctx.strokeStyle = '#734725';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0.4, 0);
    ctx.lineTo(lmgLen * 0.35, 0);
    ctx.stroke();

    // 2. Long steel receiver, perforated barrel shroud & conical flash hider
    ctx.fillStyle = '#24292e';
    ctx.strokeStyle = '#101316';
    ctx.lineWidth = 0.7;
    ctx.fillRect(lmgLen * 0.32, -1.4, lmgLen * 0.42, 2.8);
    ctx.strokeRect(lmgLen * 0.32, -1.4, lmgLen * 0.42, 2.8);
    ctx.fillStyle = '#1d2125';
    ctx.fillRect(lmgLen * 0.74, -0.8, lmgLen * 0.24, 1.6);
    // Flash hider cone at muzzle
    ctx.fillRect(lmgLen * 0.96, -1.2, 2.2, 2.4);

    // 3. Folded front bipod legs near barrel shroud end
    ctx.strokeStyle = '#2c3238';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(lmgLen * 0.72, -1.1);
    ctx.lineTo(lmgLen * 0.56, -3.2);
    ctx.moveTo(lmgLen * 0.72, 1.1);
    ctx.lineTo(lmgLen * 0.56, 3.2);
    ctx.stroke();

    // 4. Characteristic top-mounted 47-round circular pan magazine ("Record Player")
    const panX = lmgLen * 0.48;
    const panY = -panShift;
    ctx.fillStyle = '#1f2429';
    ctx.strokeStyle = '#0d1012';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(panX, panY, 4.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#4e5861';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.arc(panX, panY, 2.6, 0, Math.PI * 2);
    ctx.moveTo(panX - 3.6, panY);
    ctx.lineTo(panX + 3.6, panY);
    ctx.moveTo(panX, panY - 3.6);
    ctx.lineTo(panX, panY + 3.6);
    ctx.stroke();

    ctx.restore();
  }

  _drawPPSh41(ctx, butt, fore, muzzle) {
    const dx = muzzle.x - butt.x;
    const dy = muzzle.y - butt.y;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    // Compact SMG proportions (shorter than full-length Mosin/Kar98k)
    const smgLen = Math.min(len, 17.5);
    const drumShift =
      this.aiState === AI_STATE.RELOADING
        ? Math.sin(this._drumReloadProgress * Math.PI) * 3.8
        : 0;

    ctx.save();
    ctx.translate(butt.x, butt.y);
    ctx.rotate(ang);

    // 1. Curved wooden stock & handguard
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#24170c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(smgLen * 0.44, 0);
    ctx.stroke();

    ctx.strokeStyle = '#7b4d29';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(0.4, 0);
    ctx.lineTo(smgLen * 0.43, 0);
    ctx.stroke();

    // 2. Stamped steel receiver + charging handle knob
    ctx.fillStyle = '#2a2e32';
    ctx.strokeStyle = '#121416';
    ctx.lineWidth = 0.6;
    ctx.fillRect(smgLen * 0.36, -1.25, smgLen * 0.24, 2.5);
    ctx.strokeRect(smgLen * 0.36, -1.25, smgLen * 0.24, 2.5);
    // Charging handle
    ctx.fillStyle = '#5d656d';
    ctx.fillRect(smgLen * 0.46, 1.1, 1.3, 1.1);

    // 3. Distinctive 71-round circular drum magazine
    ctx.save();
    ctx.translate(smgLen * 0.56, 1.6 + drumShift);
    ctx.fillStyle = '#262a2e';
    ctx.strokeStyle = '#101214';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Drum hub & ribs
    ctx.strokeStyle = '#4e545c';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 4. Perforated barrel shroud + front/rear sights + muzzle
    const shroudStart = smgLen * 0.58;
    const shroudLen = smgLen * 0.38;
    ctx.fillStyle = '#31363b';
    ctx.strokeStyle = '#141618';
    ctx.lineWidth = 0.6;
    ctx.fillRect(shroudStart, -1.05, shroudLen, 2.1);
    // Cooling slots along perforated shroud
    ctx.fillStyle = '#111315';
    for (let s = 0; s < 4; s++) {
      ctx.fillRect(shroudStart + 0.8 + s * (shroudLen * 0.23), -0.5, 1.0, 1.0);
    }
    // Front & rear sight + short muzzle tip
    ctx.fillStyle = '#626a72';
    ctx.fillRect(smgLen * 0.40, -0.5, 0.9, 1.0);
    ctx.fillRect(shroudStart + shroudLen - 1.0, -0.5, 0.9, 1.0);
    ctx.fillStyle = '#1f2226';
    ctx.fillRect(shroudStart + shroudLen, -0.55, 1.2, 1.1);

    ctx.restore();
  }

  _drawKar98k(ctx, butt, fore, muzzle) {
    const isSoviet = this.faction === 'soviet';
    ctx.lineCap = 'round';
    // Rifle outline
    ctx.strokeStyle = '#24180e';
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(butt.x, butt.y);
    ctx.lineTo(fore.x, fore.y);
    ctx.stroke();

    // Wooden stock (Mosin-Nagant reddish-birch vs Kar98k dark walnut)
    ctx.strokeStyle = isSoviet ? '#7d4d29' : '#654226';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(butt.x, butt.y);
    ctx.lineTo(fore.x, fore.y);
    ctx.stroke();

    // Receiver & bolt handle detail
    const recX = lerp(butt.x, fore.x, 0.45);
    const recY = lerp(butt.y, fore.y, 0.45);
    ctx.fillStyle = '#2b3034';
    ctx.beginPath();
    ctx.arc(recX, recY, 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Steel barrel + front sight
    ctx.strokeStyle = '#23272b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(fore.x, fore.y);
    ctx.lineTo(muzzle.x, muzzle.y);
    ctx.stroke();

    ctx.strokeStyle = '#5c646c';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(fore.x, fore.y);
    ctx.lineTo(muzzle.x, muzzle.y);
    ctx.stroke();

    // Fixed bayonet attached to rifle muzzle when equipped
    if (this.inventory?.bayonetEquipped && this.inventory?.hasBayonet) {
      const bAng = Math.atan2(muzzle.y - fore.y, muzzle.x - fore.x);
      const bLen = isSoviet ? 6.4 : 5.6;
      const tipX = muzzle.x + Math.cos(bAng) * bLen;
      const tipY = muzzle.y + Math.sin(bAng) * bLen;
      ctx.strokeStyle = '#b9c4ce';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(muzzle.x, muzzle.y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
    }
  }

  _drawStahlhelm(ctx, x, y, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    const isSoviet = this.faction === 'soviet';

    if (this.uniformStyle === 'tanker') {
      if (isSoviet) {
        // Soviet TSH-4 padded tanker helmet with ribbed crown & ear cups
        ctx.fillStyle = '#282b24';
        ctx.strokeStyle = '#10120e';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2, 5.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Earphone cups
        ctx.fillStyle = '#1b1d18';
        ctx.fillRect(-1.8, -5.8, 3.6, 1.8);
        ctx.fillRect(-1.8, 4.0, 3.6, 1.8);
        // Characteristic padded ribs
        ctx.strokeStyle = '#404439';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-3.2, 0);
        ctx.lineTo(3.2, 0);
        ctx.moveTo(-2.5, -2.3);
        ctx.lineTo(2.5, -2.3);
        ctx.moveTo(-2.5, 2.3);
        ctx.lineTo(2.5, 2.3);
        ctx.stroke();
      } else {
        // German Panzer black side cap (Schiffchen) + headset
        ctx.fillStyle = '#191b1e';
        ctx.strokeStyle = '#0d0e10';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.3, 4.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#3c4046';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-3.4, 0);
        ctx.lineTo(3.4, 0);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (this.isOfficer && isSoviet) {
      // Historical WWII Soviet officer peaked visor cap (furazhka)
      ctx.fillStyle = '#181a16';
      ctx.beginPath();
      ctx.ellipse(3.6, 0, 2.5, 3.8, 0, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.fill();
      // Khaki-olive crown
      ctx.fillStyle = '#535f3b';
      ctx.strokeStyle = '#232818';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(-0.3, 0, 5.4, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Crimson/red officer cap band & star
      ctx.strokeStyle = '#8b2424';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0.3, 0, 3.8, 3.7, 0, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();
      ctx.fillStyle = '#d44438';
      ctx.beginPath();
      ctx.arc(3.0, 0, 1.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (isSoviet) {
      // Soviet SSh-40 steel helmet with radial dome shading & subtle metallic rim glint
      const sGrad = ctx.createRadialGradient(-1.2, -1.2, 0.8, 0, 0, 5.6);
      sGrad.addColorStop(0, '#66734b');
      sGrad.addColorStop(0.65, '#4b5536');
      sGrad.addColorStop(1, '#2b321e');
      ctx.fillStyle = sGrad;
      ctx.strokeStyle = 'rgba(24, 28, 18, 0.78)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 4.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#626e47';
      ctx.beginPath();
      ctx.ellipse(0.6, -0.3, 3.4, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // German M40/M42 Stahlhelm (flared neck guard silhouette + subtle metal highlight)
      ctx.fillStyle = '#464e42';
      ctx.strokeStyle = '#161b14';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#5c6657';
      ctx.strokeStyle = '#2b3128';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.ellipse(0.6, 0, 3.8, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

/**
 * Spawns exactly 8 German infantrymen in world coordinates around the Panzer III,
 * clear of the hull/turret and spaced for individual recognition.
 */
export function createPanzerIIISquad(centerX = 2060, centerY = 1480) {
  const offsets = [
    { dx: -130, dy: 115, angle: 2.35 },  // 1. Front-left scout
    { dx: -68, dy: 165, angle: 2.15 },   // 2. Front-right rifleman
    { dx: -155, dy: -25, angle: 2.95 },  // 3. Left flank forward
    { dx: -125, dy: -135, angle: -2.8 }, // 4. Left flank rear
    { dx: 105, dy: 130, angle: 1.75 },   // 5. Right flank forward
    { dx: 158, dy: 20, angle: 1.15 },    // 6. Right flank rear
    { dx: -15, dy: -165, angle: -1.45 }, // 7. Rear guard left
    { dx: 115, dy: -135, angle: -0.75 }, // 8. Rear guard right
  ];

  return offsets.map(
    (o, idx) => new GermanSoldier(idx + 1, centerX + o.dx, centerY + o.dy, o.angle)
  );
}
