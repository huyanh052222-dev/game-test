/**
 * CHRISTMAS ZOMBIE SURVIVAL Mode
 * - 10 progressive waves: [10, 40, 70, 100, 130, 160, 190, 220, 320, 620] zombies
 * - Unified EconomyManager (+2g/kill, -4g Regular, -16g PPSh-41, -5g Foxhole, -10g/m Trench, -20g/10m Wire, -120g Ammo)
 * - 30m central defense zone (defenders cannot leave 30m radius; can engage zombies outside)
 * - Object-pooled 620-zombie engine with spatial hash grid, staggered batching, and dual-LOD rendering
 * - Wave 2+ fortifications, Wave 5+ 50m artillery support, 3-wave survivor grenade skill & snow-helmet marks
 * - Progressive Christmas weather (overcast -> heavy snow -> blizzard)
 */
import { CONFIG, isChristmasSeason } from './config.js';
import { GermanSoldier, SOLDIER_STATE } from './infantry.js?v=70';
import { RIFLE_WEAPONS } from './combat/projectileData.js?v=64';

export const ZS_PX_PER_METER = 14;
export const BASE_RADIUS_M = 30;
export const BASE_RADIUS_PX = BASE_RADIUS_M * ZS_PX_PER_METER; // 420px
export const DEPLOY_RADIUS_M = 15;
export const DEPLOY_RADIUS_PX = DEPLOY_RADIUS_M * ZS_PX_PER_METER; // 210px
export const ARTILLERY_RADIUS_M = 10;
export const ARTILLERY_RADIUS_PX = ARTILLERY_RADIUS_M * ZS_PX_PER_METER; // 140px
export const GRENADE_BLAST_RADIUS_PX = 95;
export const SOLDIER_GRENADE_CHANCE = 0.20;
export const SOLDIER_GRENADE_COOLDOWN = 12.0;
export const SOLDIER_GRENADE_CHECK_INTERVAL = 2.0;
export const BARBED_WIRE_UNLOCK_WAVE = 5;
export const BARBED_WIRE_LEN_M = 10;
export const BARBED_WIRE_LEN_PX = BARBED_WIRE_LEN_M * ZS_PX_PER_METER; // 140px
export const BARBED_WIRE_DPS = 4;
export const WATCHTOWER_UNLOCK_WAVE = 3;
export const MINE_UNLOCK_WAVE = 5;
export const MINE_COST = 120;
export const MINE_SPACING_M = 7;
export const MINE_SPACING_PX = MINE_SPACING_M * ZS_PX_PER_METER; // 98px (7m)
export const MINE_BLAST_RADIUS_M = 5;
export const MINE_BLAST_RADIUS_PX = MINE_BLAST_RADIUS_M * ZS_PX_PER_METER; // 70px (5m)
export const MINE_TRIGGER_RADIUS_PX = 18;
export const MINE_DAMAGE_MULT = 0.60;

export function computeArtilleryHEDamage(distPx, blastRadiusPx = ARTILLERY_RADIUS_PX) {
  return Math.max(45, 165 * (1 - distPx / (blastRadiusPx * 1.45)));
}
export const MAX_REGULAR_SOLDIERS = 40;
export const MAX_PPSH_SOLDIERS = 20;
export const MAX_WATCHTOWERS = 4;
export const WATCHTOWER_CAPACITY = 3;
export const WATCHTOWER_MAX_GARRISON = MAX_WATCHTOWERS * WATCHTOWER_CAPACITY; // 12
export const WATCHTOWER_COST = 150;
export const WATCHTOWER_MAX_HP = 300;
export const WATCHTOWER_ZOMBIE_DPS = {
  REGULAR: 5,
  HELMET: 4,
  ELITE: 10,
};
export const SOLDIER_INITIAL_GRENADES = 2;
export const SOLDIER_MAX_GRENADES = 3;
export const GRENADE_CRATE_REFILL_AMOUNT = 2;
export const ELITE_ARMORED_SPAWN_CHANCE = 0.05;
export const ELITE_ARMORED_POOL_MAX = 30; // Rifle = 2 dmg/hit (15 hits), PPSh-41 = 1 dmg/hit (30 hits), Sniper = 6 dmg/hit (5 hits)
export const ENHANCED_HEAVY_POOL_MAX = 90; // 3x Elite Armored: Rifle = 45 hits, PPSh-41 = 90 hits, Sniper = 15 hits
export const EXPLOSIVE_WIRE_DESTROY_RADIUS_PX = 5 * ZS_PX_PER_METER; // 70px (5m)
export const EXPLOSIVE_SOLDIER_CONTACT_PX = 28;
export const WAVE7_SUBWAVES = [
  { subwave: 1, count: 20, label: 'ĐỢT 1/4: 20 ENHANCED HEAVY' },
  { subwave: 2, count: 30, label: 'ĐỢT 2/4: 30 ENHANCED HEAVY' },
  { subwave: 3, count: 40, label: 'ĐỢT 3/4: 40 ENHANCED HEAVY' },
  { subwave: 4, count: 60, label: 'ĐỢT 4/4: 60 ENHANCED HEAVY' },
];
export const WAVE10_SUBWAVES = [
  { subwave: 1, count: 500, type: 'REGULAR', label: 'SUBWAVE 1/5: 500 NORMAL ZOMBIES' },
  { subwave: 2, count: 100, type: 'EXPLOSIVE', label: 'SUBWAVE 2/5: 100 EXPLOSIVE ZOMBIES' },
  { subwave: 3, count: 200, type: 'ELITE', label: 'SUBWAVE 3/5: 200 FULL ARMORED ZOMBIES' },
  { subwave: 4, count: 200, type: 'HELMET', label: 'SUBWAVE 4/5: 200 HELMETED ZOMBIES' },
  { subwave: 5, count: 1000, type: 'FINAL_MIXED', label: 'SUBWAVE 5/5: 1,000 FINAL MIXED HORDE' },
];
export const SNIPER_PROMOTION_CHANCE = 0.35;
export const DP27_PROMOTION_CHANCE = 0.35;
export const CHRISTMAS_CANDY_UNLOCK_WAVE = 2;
export const CHRISTMAS_CANDY_CHANCE = 0.05;
export const CHRISTMAS_CANDY_HP = WATCHTOWER_MAX_HP * 2; // 600 HP (2x Watchtower)
export const CHRISTMAS_CANDY_RANGE_M = 500;
export const CHRISTMAS_CANDY_RANGE_PX = CHRISTMAS_CANDY_RANGE_M * 4; // 2000px (matches ZS_COMBAT_PX_PER_M = 4)
export const CHRISTMAS_CANDY_FIRE_INTERVAL = 4.0;
export const CHRISTMAS_CANDY_BLAST_RADIUS_PX = ARTILLERY_RADIUS_PX; // 140px (10m)
export const CHRISTMAS_VOLLEY_CHANCE = 0.25;
export const CHRISTMAS_VOLLEY_COUNT = 5;
export const CHRISTMAS_VOLLEY_DAMAGE_MULT = 2.0;
export const CHRISTMAS_REINDEER_CHANCE = 0.05;
export const CHRISTMAS_REINDEER_COUNT = 5;
export const CHRISTMAS_REINDEER_CONE_HALF_ANG = 0.55;
export const CHRISTMAS_GIFT_DAMAGE_MULT = 3.0;
export const CHRISTMAS_GIFT_BLAST_RADIUS_PX = ARTILLERY_RADIUS_PX; // 140px (10m)
export const PROMOTED_RESERVE_AMMO_MULT = 1.35;

export function isPromotedSoldier(s) {
  return Boolean(s && (s.zsRank === 'VETERAN' || s.zsRank === 'SNIPER' || s.zsRank === 'DP27' || s.zsUnitType === 'DP27'));
}

export function getEffectiveReserveCapacity(s) {
  const baseReserve = s?.weaponCfg?.reserveDefault || 30;
  return isPromotedSoldier(s) ? Math.round(baseReserve * PROMOTED_RESERVE_AMMO_MULT) : baseReserve;
}
export const ZOMBIE_DISCOVERY_DURATION = 20.0;
export const AIRDROP_MIN_CARRIERS = 3;
export const AIRDROP_CARRY_SPEED_MULT = 0.60; // 40% speed reduction while carrying crate
export const FORWARD_DROP_OFFSET_M = 50; // ~50m beyond 15m deploy boundary (~65m from base center)
export const FORWARD_DROP_MIN_PX = DEPLOY_RADIUS_PX + 45 * ZS_PX_PER_METER;
export const FORWARD_DROP_MAX_PX = DEPLOY_RADIUS_PX + 55 * ZS_PX_PER_METER;
export const AIR_SUPPORT_UNLOCK_WAVE = 5;
export const AIR_SUPPORT_COOLDOWN_SEC = 22.0;
export const AIR_SUPPORT_TWIN_OFFSET_M = 5;
export const AIR_SUPPORT_TWIN_OFFSET_PX = AIR_SUPPORT_TWIN_OFFSET_M * ZS_PX_PER_METER; // 70px (±35px)
export const AIR_SUPPORT_TOTAL_ROUNDS = 50;
export const AIR_SUPPORT_MIN_DRAG_PX = 22;
export const ARTILLERY_UPGRADE_COST = 1000;
export const ARTILLERY_UPGRADE_UNLOCK_WAVE = 5;
export const KATYUSHA_UNLOCK_WAVE = 5;
export const KATYUSHA_COOLDOWN_SEC = 20.0;
export const KATYUSHA_TOTAL_ROCKETS = 20;
export const KATYUSHA_MIN_DRAG_PX = 22;
export const KATYUSHA_ROCKET_POOL_SIZE = 40;
export const FLAMETHROWER_UNLOCK_WAVE = 5;
export const FLAMETHROWER_COST = 150;
export const MAX_FLAMETHROWERS = 5;
export const FLAMETHROWER_RANGE_M = 30;
export const FLAMETHROWER_RANGE_PX = FLAMETHROWER_RANGE_M * ZS_PX_PER_METER; // 420px (30m)
export const FLAMETHROWER_DIRECT_DPS = 6;
export const FLAMETHROWER_GROUND_DPS = 3;
export const FLAMETHROWER_BURN_DURATION = 5.0;
export const MORTAR_UNLOCK_WAVE = 5;
export const MORTAR_TEAM_COST = 1100;
export const MAX_MORTAR_TEAMS = 3;
export const MORTAR_INITIAL_SHELLS = 15;
export const MORTAR_FIRE_INTERVAL = 6.0;
export const MORTAR_MIN_RANGE_M = 20;
export const MORTAR_MIN_RANGE_PX = MORTAR_MIN_RANGE_M * ZS_PX_PER_METER; // 280px (20m dead zone)
export const MORTAR_MAX_RANGE_M = 600;
export const MORTAR_MAX_RANGE_PX = MORTAR_MAX_RANGE_M * ZS_PX_PER_METER; // 8400px
export const MORTAR_BLAST_RADIUS_M = 5;
export const MORTAR_BLAST_RADIUS_PX = MORTAR_BLAST_RADIUS_M * ZS_PX_PER_METER; // 70px (5m)
export const MORTAR_REPLACEMENT_ACCURACY_MULT = 0.75; // 25% accuracy reduction for replacement crew
export const LOGISTICS_STATE = {
  COMBAT: 'Combat',
  MOVING_TO_SUPPLY: 'MovingToSupply',
  CARRYING_SUPPLY: 'CarryingSupply',
  RETURNING_TO_BASE: 'ReturningToBase',
  DELIVERING: 'Delivering',
};
export const AIRDROP_STATE = {
  IDLE: 'IDLE',
  REQUESTED: 'REQUESTED',
  AIRCRAFT_INCOMING: 'AIRCRAFT_INCOMING',
  DROPPING: 'DROPPING',
  LANDED: 'LANDED',
  TRANSPORTING: 'TRANSPORTING',
  DELIVERED: 'DELIVERED',
};

export function getZombieVariantCatalog() {
  return {
    REGULAR: {
      id: 'REGULAR',
      name: 'INFECTED INFANTRYMAN',
      threat: 'LOW',
      accentColor: '#8ba878',
      iconType: 'regular',
      appearance: 'Tattered WWII Feldgrau tunic, bare head, unarmed grasping gait.',
      stats: [
        'Headshot: 10% | Heavy Wound: 20%',
        'Resistance: 3 Rifle hits / 1 PPSh-41 hit',
        'Movement speed: 100% standard',
        `Reward: ${ZS_COSTS.ZOMBIE_KILL} Gold`,
      ],
    },
    STEEL_HELMET: {
      id: 'STEEL_HELMET',
      name: 'STEEL-HELMET ZOMBIE',
      threat: 'MEDIUM',
      accentColor: '#6ea8c9',
      iconType: 'helmet',
      appearance: 'Worn German WWII Stahlhelm over weathered Feldgrau uniform.',
      stats: [
        'Spawn rate: 30% of standard zombies',
        'Headshot reduced: 5% | Heavy Wound: 20%',
        'Resistance: 3 Rifle hits / 1 PPSh-41 hit',
        `Reward: ${ZS_COSTS.ZOMBIE_HELMET_KILL} Gold`,
      ],
    },
    ELITE_ARMORED: {
      id: 'ELITE_ARMORED',
      name: 'ELITE ARMORED ZOMBIE',
      threat: 'HIGH',
      accentColor: '#e0b34c',
      iconType: 'elite',
      appearance: 'Heavy steel helmet, riveted bulletproof chestplate & armored pauldrons.',
      stats: [
        `Spawn rate: ${Math.round(ELITE_ARMORED_SPAWN_CHANCE * 100)}% (Wave 3+)`,
        'Armor: Steel Helmet + Bulletproof Vest',
        'Rifle resistance: 15 hits | PPSh-41: 30 hits',
        'Headshot: 1% (knocks helmet) → 5% | Wound: 5%',
        'Movement speed: 50% of normal zombie',
        `Reward: ${ZS_COSTS.ZOMBIE_ELITE_KILL} Gold`,
      ],
    },
    ENHANCED_HELMET: {
      id: 'ENHANCED_HELMET',
      name: 'ENHANCED HELMETED ZOMBIE',
      threat: 'HIGH',
      accentColor: '#b57aff',
      iconType: 'helmet',
      appearance: 'Purple-tinted steel helmet with subtle violet rim glow.',
      stats: [
        'Wave 5 Special Horde (100%)',
        '2x HP of normal helmeted zombie (6 Rifle / 2 PPSh hits)',
        'Headshot reduced by 50% (2.5%)',
        'Movement speed: 100% standard',
      ],
    },
    ENHANCED_HEAVY: {
      id: 'ENHANCED_HEAVY',
      name: 'ENHANCED HEAVY ARMORED ZOMBIE',
      threat: 'EXTREME',
      accentColor: '#c77dff',
      iconType: 'elite',
      appearance: 'Larger purple-armored juggernaut with violet aura.',
      stats: [
        '3x Elite Armored HP (45 Rifle / 90 PPSh / 15 Sniper hits)',
        '0% Headshot (immune to all headshots)',
        'Speed: +20% faster than Elite Armored',
        `Reward: ${ZS_COSTS.ZOMBIE_ENHANCED_HEAVY_KILL} Gold`,
      ],
    },
    EXPLOSIVE: {
      id: 'EXPLOSIVE',
      name: 'EXPLOSIVE ACID ZOMBIE',
      threat: 'CRITICAL',
      accentColor: '#66ff44',
      iconType: 'regular',
      appearance: 'Smaller fast toxic acid-green runner.',
      stats: [
        'Speed: 5x normal zombie',
        'Detonates on barbed wire or soldier contact',
        'Destroys barbed wire within 5m & hits up to 2 soldiers',
      ],
    },
  };
}

export function getDeployItemInfo(key, wave = 1) {
  const grenadeCrateCost = getGrenadeCrateCostForWave(wave);
  const catalog = {
    WATCHTOWER: {
      key: 'WATCHTOWER',
      title: 'COMBAT WATCHTOWER',
      category: 'DEFENSIVE FORTIFICATION',
      cost: `${WATCHTOWER_COST} Gold`,
      accentColor: '#d9b56c',
      rows: [
        ['Unlock & Cap', `Wave 0${WATCHTOWER_UNLOCK_WAVE}+ • ${WATCHTOWER_MAX_HP} HP • Max ${MAX_WATCHTOWERS} towers`],
        ['Fixed Garrison', '2 Rifleman (1,200m) + 1 PPSh-41 (500m) — excluded from squad cap'],
        ['Protection', 'Zombies must destroy the tower before garrison ceases fire.'],
      ],
    },
    GRENADE_CRATE: {
      key: 'GRENADE_CRATE',
      title: 'GRENADE SUPPLY CRATE',
      category: 'LOGISTICS (AIRDROP)',
      cost: `${grenadeCrateCost} Gold (Wave ${wave})`,
      accentColor: '#e08b5c',
      rows: [
        ['Pricing', `Base ${ZS_COSTS.GRENADE_CRATE_BASE}G × 1.3^(Wave-1), rounded to integer gold.`],
        ['Delivery', `Airdropped crate requires 3 soldiers to carry to rally point (+${GRENADE_CRATE_REFILL_AMOUNT} grenades, max ${SOLDIER_MAX_GRENADES}).`],
        ['Rules', 'Grenades are finite per soldier and do NOT auto-refill on new waves.'],
      ],
    },
    REGULAR: {
      key: 'REGULAR',
      title: 'RIFLEMAN (MOSIN-NAGANT)',
      category: 'INFANTRY',
      cost: `${ZS_COSTS.REGULAR_SOLDIER} Gold`,
      accentColor: '#8fbf9a',
      rows: [
        ['Weapon', 'Mosin-Nagant M1891/30 (Bolt-Action)'],
        ['Range & Trench', '800m engagement • Trench: +20% detection & +5pp accuracy.'],
        ['Unit Limit', `Max ${MAX_REGULAR_SOLDIERS} alive • Deploy within ${DEPLOY_RADIUS_M}m`],
      ],
    },
    PPSH: {
      key: 'PPSH',
      title: 'PPSH-41 SOLDIER',
      category: 'INFANTRY',
      cost: `${ZS_COSTS.PPSH_SOLDIER} Gold`,
      accentColor: '#e6b86a',
      rows: [
        ['Weapon', 'PPSh-41 SMG (900 RPM, 71-rd drum)'],
        ['Range & Trench', '150m engagement • Trench: +20% detection & +5pp accuracy.'],
        ['Promotion', 'Surviving 3 waves gives 35% chance to promote to DP-27 Machine Gunner (500m, 1.5x dmg).'],
        ['Unit Limit', `Max ${MAX_PPSH_SOLDIERS} alive • Deploy within ${DEPLOY_RADIUS_M}m`],
      ],
    },
    FOXHOLE: {
      key: 'FOXHOLE',
      title: 'FOXHOLE',
      category: 'FORTIFICATION',
      cost: `${ZS_COSTS.FOXHOLE} Gold`,
      accentColor: '#a6947a',
      rows: [
        ['Unlock', 'Wave 02+'],
        ['Protection', 'Dug-in defensive cover position for nearby infantry.'],
        ['Usage', 'Click button, then left-click on open ground to build.'],
      ],
    },
    TRENCH: {
      key: 'TRENCH',
      title: 'DEFENSIVE TRENCH',
      category: 'FORTIFICATION',
      cost: `${ZS_COSTS.TRENCH_PER_M} Gold / meter`,
      accentColor: '#a6947a',
      rows: [
        ['Unlock', 'Wave 02+ • Max 24m per segment'],
        ['Defense', 'Allied soldiers automatically move into open trench slots for cover.'],
        ['Usage', 'Hold left-click and drag across the map, release to dig.'],
      ],
    },
    BARBED_WIRE: {
      key: 'BARBED_WIRE',
      title: 'BARBED WIRE',
      category: 'FORTIFICATION',
      cost: `${ZS_COSTS.BARBED_WIRE_10M} Gold / ${BARBED_WIRE_LEN_M}m`,
      accentColor: '#9eb8cc',
      rows: [
        ['Unlock', `Wave 0${BARBED_WIRE_UNLOCK_WAVE}+ • Indestructible (no HP)`],
        ['Effect', 'Slows zombies by 70% for 5 seconds on contact, dealing 4 DPS (allies unaffected).'],
        ['Usage', 'Drag-to-draw line; snaps to existing wire ends for seamless chains.'],
      ],
    },
    ARTILLERY: {
      key: 'ARTILLERY',
      title: 'ARTILLERY BARRAGE',
      category: 'FIRE SUPPORT',
      cost: 'W3–4: 2 Salvos • W5–10: 5 Salvos (10s CD)',
      accentColor: '#f5c842',
      rows: [
        ['Unlock & Supply', 'Unlocks at Wave 03 (2 salvos W3–4, refilled to 5 salvos/wave at W5–10).'],
        ['Impact Zone', `${ARTILLERY_RADIUS_M}m radius HE barrage (zombies only, no friendly fire).`],
        ['Activation', 'Click button, then left-click target area on the battlefield.'],
      ],
    },
    AIR_SUPPORT: {
      key: 'AIR_SUPPORT',
      title: 'AIR SUPPORT (STRAFING RUN)',
      category: 'CLOSE AIR SUPPORT',
      cost: `${AIR_SUPPORT_COOLDOWN_SEC}s Cooldown`,
      accentColor: '#ff9c66',
      rows: [
        ['Unlock', `Wave 0${AIR_SUPPORT_UNLOCK_WAVE}+`],
        ['Firepower', `${AIR_SUPPORT_TOTAL_ROUNDS} rounds across twin parallel ${AIR_SUPPORT_TWIN_OFFSET_M}m streams (instant-kill vs all zombies).`],
        ['Controls', 'Press & drag on map: short drag = tight focus, long drag = wide dispersion.'],
      ],
    },
    ARTILLERY_UPGRADE: {
      key: 'ARTILLERY_UPGRADE',
      title: 'ARTILLERY UPGRADE (TRI-BARRAGE)',
      category: 'FIRE SUPPORT UPGRADE',
      cost: `${ARTILLERY_UPGRADE_COST} Gold (One-Time)`,
      accentColor: '#f5c842',
      rows: [
        ['Unlock', `Wave 0${ARTILLERY_UPGRADE_UNLOCK_WAVE}+ • Permanent for entire campaign`],
        ['Effect', 'Expands each Artillery strike to 3 overlapping triangular 10m blast zones.'],
        ['Rule', 'Overlapping zones do not stack duplicate damage on the same zombie.'],
      ],
    },
    KATYUSHA: {
      key: 'KATYUSHA',
      title: 'KATYUSHA ROCKET BARRAGE',
      category: 'ROCKET ARTILLERY',
      cost: `${KATYUSHA_COOLDOWN_SEC}s Cooldown`,
      accentColor: '#ff6e54',
      rows: [
        ['Unlock', `Wave 0${KATYUSHA_UNLOCK_WAVE}+ • Independent cooldown`],
        ['Firepower', `${KATYUSHA_TOTAL_ROCKETS} high-explosive rockets fired from map edge into target corridor.`],
        ['Controls', 'Press & drag on map to set rocket salvo corridor; Esc / Right-Click to cancel.'],
      ],
    },
    GRENADE: {
      key: 'GRENADE',
      title: 'SOLDIER GRENADE SKILL',
      category: 'PASSIVE AI SKILL',
      cost: 'Automatic (No Gold)',
      accentColor: '#c9886b',
      rows: [
        ['Unlock', 'Wave 03+ (all living allied soldiers)'],
        ['Finite Supply', `Starts with ${SOLDIER_INITIAL_GRENADES} grenades (max ${SOLDIER_MAX_GRENADES}); resupply via Supply Drop.`],
        ['Trigger', `${Math.round(SOLDIER_GRENADE_CHANCE * 100)}% chance per check • ${SOLDIER_GRENADE_COOLDOWN}s independent cooldown.`],
      ],
    },
    RESUPPLY: {
      key: 'RESUPPLY',
      title: 'SUPPLY DROP',
      category: 'AMMO + GRENADE SUPPLIES',
      cost: `${ZS_COSTS.AMMO_RESUPPLY} Gold`,
      accentColor: '#89b8d4',
      rows: [
        ['Contents', 'AMMO + GRENADE SUPPLIES (Rifle, PPSh-41, DP-27, Pistol reset + Grenades for Wave 3+).'],
        ['Delivery', `Pe-2 drops crate ~${FORWARD_DROP_OFFSET_M}m out; 3 soldiers carry it into 15m Deploy zone.`],
        ['Rules', `No extra gold for grenades; capped at max ${SOLDIER_MAX_GRENADES} grenades per eligible soldier.`],
      ],
    },
    FLAMETHROWER: {
      key: 'FLAMETHROWER',
      title: 'FLAMETHROWER TROOPER',
      category: 'ANTI-INFANTRY / AREA DENIAL',
      cost: `${FLAMETHROWER_COST} Gold`,
      accentColor: '#ff9642',
      rows: [
        ['Unlock & Cap', `Wave 0${FLAMETHROWER_UNLOCK_WAVE}+ • Max ${MAX_FLAMETHROWERS} units on battlefield`],
        ['Firepower', `${FLAMETHROWER_RANGE_M}m cone (${FLAMETHROWER_DIRECT_DPS} HP/s direct, slows burning zombies) + ${FLAMETHROWER_BURN_DURATION}s ground burn (${FLAMETHROWER_GROUND_DPS} HP/s).`],
        ['Tactics', 'Prioritizes dense zombie groups; holds safe firing range.'],
      ],
    },
    MORTAR: {
      key: 'MORTAR',
      title: '82MM MORTAR TEAM',
      category: 'LONG-RANGE ARTILLERY',
      cost: `${MORTAR_TEAM_COST} Gold`,
      accentColor: '#e0b34c',
      rows: [
        ['Unlock & Cap', `Wave 0${MORTAR_UNLOCK_WAVE}+ • Max ${MAX_MORTAR_TEAMS} teams • 2-man crew`],
        ['Range & Shells', `${MORTAR_MIN_RANGE_M}m–${MORTAR_MAX_RANGE_M}m (0–20m Dead Zone) • ${MORTAR_INITIAL_SHELLS} HE shells (${MORTAR_FIRE_INTERVAL}s CD, ${MORTAR_BLAST_RADIUS_M}m blast).`],
        ['Crew Rule', 'Nearby allies can replace fallen crew (-25% accuracy); switches to Rifle+Pistol when out of shells.'],
      ],
    },
    MINEFIELD: {
      key: 'MINEFIELD',
      title: 'ANTI-PERSONNEL MINEFIELD',
      category: 'EXPLOSIVE TRAP',
      cost: `${MINE_COST} Gold / mine`,
      accentColor: '#e6b86a',
      rows: [
        ['Unlock', `Wave 0${MINE_UNLOCK_WAVE}+`],
        ['Placement', `Drag-to-deploy line • 1 mine every ${MINE_SPACING_M}m (${MINE_COST}G/mine)`],
        ['Detonation', `Single-use • ${MINE_BLAST_RADIUS_M}m HE blast (60% Artillery damage, zombies only, no friendly fire).`],
      ],
    },
  };
  return catalog[key] || null;
}

export const WAVE_ZOMBIE_COUNTS = [10, 40, 70, 100, 130, 160, 150, 220, 320, 2000];

export const ZS_COSTS = {
  ZOMBIE_KILL: 2,
  ZOMBIE_HELMET_KILL: 10,
  ZOMBIE_ELITE_KILL: 50,
  ZOMBIE_ENHANCED_HEAVY_KILL: 50,
  REGULAR_SOLDIER: 4,
  PPSH_SOLDIER: 16,
  FOXHOLE: 5,
  TRENCH_PER_M: 10,
  BARBED_WIRE_10M: 20,
  AMMO_RESUPPLY: 120,
  WATCHTOWER: 150,
  GRENADE_CRATE_BASE: 40,
  FLAMETHROWER: 150,
  MORTAR: 1100,
};

export function getGrenadeCrateCostForWave(wave) {
  const w = Math.max(1, Math.floor(wave || 1));
  return Math.round(ZS_COSTS.GRENADE_CRATE_BASE * Math.pow(1.3, w - 1));
}

export function getMaxSquadForWave(wave) {
  const w = Math.max(1, Math.min(10, Math.floor(wave || 1)));
  return 3 + (w - 1) * 4;
}

export class EconomyManager {
  constructor(initialGold = 20) {
    this.gold = initialGold;
    this.totalEarned = 0;
    this.totalSpent = 0;
  }

  canAfford(amount) {
    return this.gold >= Math.max(0, Number(amount) || 0);
  }

  spend(amount) {
    const cost = Math.max(0, Math.round(Number(amount) || 0));
    if (this.gold < cost) return false;
    this.gold -= cost;
    this.totalSpent += cost;
    return true;
  }

  earnKill(zombie) {
    if (!zombie || zombie.goldAwarded) return false;
    zombie.goldAwarded = true;
    if (zombie.isEnhancedHeavy) {
      const reward = ZS_COSTS.ZOMBIE_ENHANCED_HEAVY_KILL;
      this.gold += reward;
      this.totalEarned += reward;
      return reward;
    }
    const baseReward = zombie.isEliteArmored
      ? ZS_COSTS.ZOMBIE_ELITE_KILL
      : (zombie.hasHelmet ? ZS_COSTS.ZOMBIE_HELMET_KILL : ZS_COSTS.ZOMBIE_KILL);
    const reward = (zombie.spawnWave || 1) >= 5 ? Math.round(baseReward * 1.5) : baseReward;
    this.gold += reward;
    this.totalEarned += reward;
    return reward;
  }
}

const ZOMBIE_POOL_SIZE = 1050;
const ZOMBIE_GRID_CELL = 64;

export class ZombiePool {
  constructor(economy = null, onZombieSpawned = null) {
    this.economy = economy;
    this.onZombieSpawned = onZombieSpawned;
    this.pool = new Array(ZOMBIE_POOL_SIZE);
    for (let i = 0; i < ZOMBIE_POOL_SIZE; i++) {
      const z = {
        id: 10000 + i,
        poolIndex: i,
        active: false,
        alive: false,
        inVehicle: false,
        combatCapable: false,
        faction: 'zombie',
        isZombie: true,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: 0,
        hp: 0,
        maxHp: 45,
        speed: 44,
        attackDamage: 14,
        attackCooldown: 0,
        hitboxRadius: 11.5,
        animPhase: 0,
        variant: i % 3,
        goldAwarded: false,
        normalHits: 0,
        pistolHits: 0,
        heavyWounded: false,
        wireSlowTimer: 0,
        burnSlowTimer: 0,
        hasHelmet: false,
        isEliteArmored: false,
        isEnhancedHelmet: false,
        isEnhancedHeavy: false,
        isExplosive: false,
        _exploded: false,
        hasBodyArmor: false,
        helmetKnockedOff: false,
        armorPool: 0,
        displayName: null,
        combatState: 'MOVING',
        speedMultiplier: 1.0,
        lastHitOutcome: null,
        _hitProjSet: new Set(),
        _target: null,
        _wireTarget: null,
        _aiTick: i % 8,
        containsPoint(px, py) {
          if (!this.alive) return false;
          const dx = px - this.x;
          const dy = py - this.y;
          return dx * dx + dy * dy <= this.hitboxRadius * this.hitboxRadius;
        },
        takeDamage: (dmg, particles = null, hitX = null, hitY = null, angle = 0, kind = 'mg', meta = null) => {
          return this._damageZombie(z, dmg, particles, hitX, hitY, angle, kind, meta);
        },
      };
      this.pool[i] = z;
    }
    this.activeZombies = [];
    this.grid = new Map();
    this.killsTotal = 0;
    this.waveKills = 0;
    this._spriteCache = new Map();
  }

  _getWeatheredSprite(key) {
    if (this._spriteCache.has(key)) return this._spriteCache.get(key);
    if (typeof document === 'undefined') {
      this._spriteCache.set(key, null);
      return null;
    }
    const size = 48;
    const c = document.createElement('canvas');
    c.width = size * 2;
    c.height = size * 2;
    const g = c.getContext('2d');
    if (!g) {
      this._spriteCache.set(key, null);
      return null;
    }
    g.scale(2, 2);
    g.translate(size * 0.5, size * 0.5);

    const isHeavy = key.startsWith('ENHANCED_HEAVY');
    const isElite = isHeavy || key.startsWith('ELITE');
    const isEnhHelmet = key === 'ENHANCED_HELMET';
    const isExplosive = key === 'EXPLOSIVE';
    const hasHelmet = !key.endsWith('_NOHELMET') && key !== 'REGULAR' && !isExplosive;

    // 1. Soft multi-layer ambient occlusion contact shadow
    const shGrad = g.createRadialGradient(-1, 1.5, 2, -1, 1.5, isHeavy ? 15 : 12.5);
    shGrad.addColorStop(0, 'rgba(8, 12, 16, 0.45)');
    shGrad.addColorStop(0.65, 'rgba(12, 16, 22, 0.22)');
    shGrad.addColorStop(1, 'rgba(12, 16, 22, 0)');
    g.fillStyle = shGrad;
    g.beginPath();
    g.arc(-1, 1.5, isHeavy ? 15 : 12.5, 0, Math.PI * 2);
    g.fill();

    // 2. Weathered coat / armor torso with directional shading & fabric folds
    const w = isElite ? 13.6 : 10.6;
    const h = isElite ? 20.4 : 16.4;
    const torsoGrad = g.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    if (isHeavy) {
      torsoGrad.addColorStop(0, '#4c346b');
      torsoGrad.addColorStop(0.5, '#3b2854');
      torsoGrad.addColorStop(1, '#261838');
    } else if (isElite) {
      torsoGrad.addColorStop(0, '#4b555e');
      torsoGrad.addColorStop(0.5, '#384047');
      torsoGrad.addColorStop(1, '#23282e');
    } else if (isExplosive) {
      torsoGrad.addColorStop(0, '#43b82a');
      torsoGrad.addColorStop(1, '#226b14');
    } else if (isEnhHelmet) {
      torsoGrad.addColorStop(0, '#5a506e');
      torsoGrad.addColorStop(1, '#362e45');
    } else {
      torsoGrad.addColorStop(0, '#626e5c');
      torsoGrad.addColorStop(0.5, '#4e5949');
      torsoGrad.addColorStop(1, '#363f33');
    }
    g.fillStyle = torsoGrad;
    g.beginPath();
    g.roundRect?.(-w * 0.5, -h * 0.5, w, h, 2.5) ?? g.rect(-w * 0.5, -h * 0.5, w, h);
    g.fill();

    // Subtle fabric fold / armor plate seams & snow dusting on shoulders
    g.strokeStyle = isHeavy ? 'rgba(192, 132, 252, 0.55)' : 'rgba(22, 26, 22, 0.55)';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(-2.2, -h * 0.42);
    g.lineTo(-1.0, h * 0.42);
    g.moveTo(1.5, -h * 0.35);
    g.lineTo(2.4, h * 0.38);
    g.stroke();

    // Frost/snow dusting on shoulders
    g.fillStyle = isExplosive ? 'rgba(148, 255, 110, 0.28)' : 'rgba(232, 242, 252, 0.32)';
    g.beginPath();
    g.ellipse(-1.2, -h * 0.36, 3.6, 1.8, 0.2, 0, Math.PI * 2);
    g.ellipse(-1.2, h * 0.36, 3.4, 1.7, -0.2, 0, Math.PI * 2);
    g.fill();

    // 3. Head / Weathered Steel Helmet with specular rim & snow flecks
    if (hasHelmet) {
      const hGrad = g.createRadialGradient(0.8, -1.2, 0.8, 1.8, 0, isElite ? 6.4 : 5.5);
      if (isHeavy) {
        hGrad.addColorStop(0, '#6a4794');
        hGrad.addColorStop(0.65, '#35224d');
        hGrad.addColorStop(1, '#1d112b');
      } else if (isEnhHelmet) {
        hGrad.addColorStop(0, '#724c9e');
        hGrad.addColorStop(0.7, '#422a5c');
        hGrad.addColorStop(1, '#231633');
      } else {
        hGrad.addColorStop(0, '#4f574d');
        hGrad.addColorStop(0.7, '#2d322c');
        hGrad.addColorStop(1, '#181b18');
      }
      g.fillStyle = hGrad;
      g.beginPath();
      g.ellipse(1.8, 0, isElite ? 6.4 : 5.5, isElite ? 5.8 : 5.1, 0, 0, Math.PI * 2);
      g.fill();
      // Worn metal scratch + frost fleck on helmet dome
      g.strokeStyle = isHeavy || isEnhHelmet ? 'rgba(220, 185, 255, 0.65)' : 'rgba(218, 228, 236, 0.52)';
      g.lineWidth = 0.85;
      g.beginPath();
      g.arc(1.2, -0.8, 3.4, -2.3, -0.7);
      g.stroke();
    } else {
      const skinGrad = g.createRadialGradient(1.2, -1, 0.6, 2, 0, 4.9);
      skinGrad.addColorStop(0, isExplosive ? '#8cff66' : '#96a686');
      skinGrad.addColorStop(1, isExplosive ? '#2f821b' : '#57634c');
      g.fillStyle = skinGrad;
      g.beginPath();
      g.arc(2.0, 0, 4.8, 0, Math.PI * 2);
      g.fill();
    }

    this._spriteCache.set(key, c);
    return c;
  }

  _damageZombie(z, dmg, particles, hitX, hitY, angle, kind = 'mg', meta = null) {
    if (!z.active || !z.alive) return false;

    // Prevent counting the same projectile twice
    const projId = meta?.projectileId;
    if (projId != null) {
      if (z._hitProjSet.has(projId)) return false;
      z._hitProjSet.add(projId);
    }

    const hx = hitX ?? z.x;
    const hy = hitY ?? z.y;
    const isGunshot = (kind === 'mg' || kind === 'rifle') && dmg < 900;
    const isPpsh = meta?.ammoId === 'SMG_762_25';
    const isPistol = Boolean(meta?.isPistol || meta?.ammoId === 'PISTOL_762');
    const isDp27 = meta?.weaponId === 'DP_27';
    const isSniper = Boolean(meta?.isSniper) && !isPpsh && !isPistol && !isDp27;

    if (meta?.isAirSupport) {
      // Air Support 50-round strafe: instant-kill vs normal/elite; 45 armorPool vs Enhanced Heavy (2 hits to kill)
      z.lastHitOutcome = 'AIR_SUPPORT';
      if (z.isEnhancedHeavy) {
        z.armorPool = Math.max(0, z.armorPool - 45);
        z.hp = z.armorPool <= 0 ? 0 : Math.min(z.hp, Math.ceil((z.armorPool / ENHANCED_HEAVY_POOL_MAX) * z.maxHp));
        particles?.spawnSpark?.(hx, hy, angle, 3);
      } else {
        z.armorPool = 0;
        z.hp = 0;
        particles?.spawnBloodSplatter?.(hx, hy, angle, 5);
      }
    } else if (isGunshot && z.isEliteArmored) {
      // ELITE ARMORED ZOMBIE / ENHANCED HEAVY ARMORED ZOMBIE:
      // - Enhanced Heavy: 0% headshot (immune to all headshots), 90 armorPool (45 Rifle / 90 PPSh / 15 Sniper hits)
      // - Standard Elite: Sniper 10% | Pistol/Standard 1% helmet -> 5% no helmet, 30 armorPool
      const hsRoll = meta?.headshotRoll !== undefined ? meta.headshotRoll : Math.random();
      const woundRoll = meta?.woundRoll !== undefined ? meta.woundRoll : Math.random();
      const hsChance = z.isEnhancedHeavy ? 0 : (isSniper ? 0.10 : (z.hasHelmet ? 0.01 : 0.05));
      const armorMax = z.isEnhancedHeavy ? ENHANCED_HEAVY_POOL_MAX : ELITE_ARMORED_POOL_MAX;

      let outcome = 'NORMAL';
      if (hsChance > 0 && hsRoll < hsChance) {
        if (z.hasHelmet) {
          z.hasHelmet = false;
          z.helmetKnockedOff = true;
          outcome = 'HELMET_KNOCKED_OFF';
          particles?.spawnSpark?.(hx, hy, angle, 7);
        } else {
          outcome = 'CRITICAL';
          z.armorPool = 0;
          z.hp = 0;
          particles?.spawnSpark?.(hx, hy, angle, 5);
          particles?.spawnBloodSplatter?.(hx, hy, angle, 4);
        }
      }

      if (z.hp > 0 && woundRoll < 0.05) {
        if (!z.heavyWounded) {
          z.heavyWounded = true;
          z.speedMultiplier = 0.70;
        }
        if (outcome === 'NORMAL') outcome = 'HEAVY_WOUND';
      }

      if (z.hp > 0) {
        const bulletCost = (isPpsh || isPistol) ? 1 : (isSniper ? 6 : 2);
        z.armorPool = Math.max(0, z.armorPool - bulletCost);
        z.hp = z.armorPool <= 0 ? 0 : Math.min(z.hp, Math.ceil((z.armorPool / armorMax) * z.maxHp));
        particles?.spawnSpark?.(hx, hy, angle, 2);
      }
      z.lastHitOutcome = outcome;
    } else if (isGunshot && isPistol) {
      // Backup Pistol: 10 hits regular, 15 hits steel-helmet, 30 hits enhanced helmeted (2x normal helmeted)
      z.lastHitOutcome = 'PISTOL_HIT';
      z.pistolHits += 1;
      particles?.spawnBloodSplatter?.(hx, hy, angle, 2);
      const reqHits = z.isEnhancedHelmet ? 30 : (z.hasHelmet ? 15 : 10);
      if (z.pistolHits >= reqHits) {
        z.hp = 0;
      }
    } else if (isGunshot && isPpsh) {
      const longRangePpsh = meta?.distanceMeters !== undefined && meta.distanceMeters > 95;
      if (z.isEnhancedHelmet || longRangePpsh) {
        // Enhanced Helmeted Zombie or long-range PPSh (>95m): 2 PPSh-41 hits
        z.lastHitOutcome = 'NORMAL';
        z.normalHits += 1;
        particles?.spawnBloodSplatter?.(hx, hy, angle, 2);
        if (z.normalHits >= 2) {
          z.hp = 0;
        }
      } else {
        // PPSh-41 close/mid-range (<95m): 1 bullet kills regular/helmeted/explosive zombie
        z.lastHitOutcome = 'PPSH_KILL';
        z.hp = 0;
        particles?.spawnBloodSplatter?.(hx, hy, angle, 4);
      }
    } else if (isGunshot) {
      // Exact mutually exclusive hit variation:
      // Enhanced Helmeted Zombie: 50% lower headshot rate (2.5% normal / 5% sniper) & 2x hit threshold (6 Rifle / 3 Sniper)
      const r = meta?.roll !== undefined ? meta.roll : Math.random();
      const critThreshold = z.isEnhancedHelmet
        ? (isSniper ? 0.05 : 0.025)
        : (isSniper ? 0.10 : (z.hasHelmet ? 0.05 : 0.10));
      const heavyThreshold = critThreshold + 0.20;
      if (r < critThreshold) {
        // Critical Hit (Headshot): instant kill
        z.lastHitOutcome = 'CRITICAL';
        z.hp = 0;
        particles?.spawnSpark?.(hx, hy, angle, 5);
        particles?.spawnBloodSplatter?.(hx, hy, angle, 4);
      } else if (r < heavyThreshold) {
        // 20% Heavy Wound: 30% movement speed reduction (non-stacking)
        z.lastHitOutcome = 'HEAVY_WOUND';
        if (!z.heavyWounded) {
          z.heavyWounded = true;
          z.speedMultiplier = 0.70;
        }
        particles?.spawnBloodSplatter?.(hx, hy, angle, 3);
      } else {
        // Normal Hit: Sniper & DP-27 deal 2x hits worth of damage; Enhanced Helmeted requires 6 normal hits (vs 3)
        z.lastHitOutcome = 'NORMAL';
        z.normalHits += (isSniper || isDp27) ? 2 : 1;
        particles?.spawnBloodSplatter?.(hx, hy, angle, 2);
        const reqNormalHits = z.isEnhancedHelmet ? 6 : 3;
        if (z.normalHits >= reqNormalHits) {
          z.hp = 0;
        }
      }
    } else {
      // HE / Artillery / Grenade / Flame area damage
      z.hp -= dmg;
      if (kind === 'flame') {
        z.burnSlowTimer = 0.6;
      }
      if (z.isEliteArmored && z.maxHp > 0) {
        const armorMax = z.isEnhancedHeavy ? ENHANCED_HEAVY_POOL_MAX : ELITE_ARMORED_POOL_MAX;
        z.armorPool = z.hp <= 0 ? 0 : Math.max(1, Math.round((z.hp / z.maxHp) * armorMax));
      }
      if (particles && kind !== 'flame' && kind !== 'wire') {
        particles.spawnBloodSplatter?.(hx, hy, angle, z.hp <= 0 ? 5 : 2);
      }
    }

    if (z.hp <= 0) {
      z.hp = 0;
      z.alive = false;
      z.combatCapable = false;
      z.active = false;
      z._target = null;
      z._wireTarget = null;
      this.killsTotal += 1;
      this.waveKills += 1;
      this.economy?.earnKill(z);
      const idx = this.activeZombies.indexOf(z);
      if (idx !== -1) this.activeZombies.splice(idx, 1);
      if (particles) {
        particles.spawnBloodPool?.(z.x, z.y, angle, 6.5);
      }
      return true;
    }
    return false;
  }

  reset() {
    for (let i = 0; i < ZOMBIE_POOL_SIZE; i++) {
      const z = this.pool[i];
      z.active = false;
      z.alive = false;
      z.combatCapable = false;
      z.goldAwarded = false;
      z.normalHits = 0;
      z.pistolHits = 0;
      z.heavyWounded = false;
      z.wireSlowTimer = 0;
      z.burnSlowTimer = 0;
      z.hasHelmet = false;
      z.isEliteArmored = false;
      z.isEnhancedHelmet = false;
      z.isEnhancedHeavy = false;
      z.isExplosive = false;
      z._exploded = false;
      z.hasBodyArmor = false;
      z.helmetKnockedOff = false;
      z.armorPool = 0;
      z.displayName = null;
      z.speedMultiplier = 1.0;
      z.lastHitOutcome = null;
      z._hitProjSet.clear();
      z._target = null;
      z._wireTarget = null;
    }
    this.activeZombies.length = 0;
    this.grid.clear();
    this.waveKills = 0;
  }

  spawnZombie(x, y, angle, wave = 1, options = null) {
    for (let i = 0; i < ZOMBIE_POOL_SIZE; i++) {
      const z = this.pool[i];
      if (!z.active) {
        z.active = true;
        z.alive = true;
        z.combatCapable = true;
        z.goldAwarded = false;
        z.normalHits = 0;
        z.pistolHits = 0;
        z.heavyWounded = false;
        z.wireSlowTimer = 0;
        z.burnSlowTimer = 0;
        z._exploded = false;
        let forcedType = options?.forcedType || null;
        if (!forcedType) {
          if (wave === 5) forcedType = 'ENHANCED_HELMET';
          else if (wave === 7) forcedType = 'ENHANCED_HEAVY';
        }
        const eliteRoll = options?.eliteRoll !== undefined ? options.eliteRoll : Math.random();
        const isDefaultElite = !forcedType && wave >= 3 && eliteRoll < ELITE_ARMORED_SPAWN_CHANCE;

        if (forcedType === 'ENHANCED_HEAVY') {
          z.isEliteArmored = true;
          z.isEnhancedHeavy = true;
          z.isEnhancedHelmet = false;
          z.isExplosive = false;
          z.hasHelmet = true;
          z.hasBodyArmor = true;
          z.helmetKnockedOff = false;
          z.armorPool = ENHANCED_HEAVY_POOL_MAX;
          z.hitboxRadius = 16.5;
          z.displayName = 'ENHANCED HEAVY ARMORED ZOMBIE';
        } else if (forcedType === 'ELITE' || isDefaultElite) {
          z.isEliteArmored = true;
          z.isEnhancedHeavy = false;
          z.isEnhancedHelmet = false;
          z.isExplosive = false;
          z.hasHelmet = true;
          z.hasBodyArmor = true;
          z.helmetKnockedOff = false;
          z.armorPool = ELITE_ARMORED_POOL_MAX;
          z.hitboxRadius = 13.5;
          z.displayName = 'ELITE ARMORED ZOMBIE';
        } else if (forcedType === 'ENHANCED_HELMET') {
          z.isEliteArmored = false;
          z.isEnhancedHeavy = false;
          z.isEnhancedHelmet = true;
          z.isExplosive = false;
          z.hasHelmet = true;
          z.hasBodyArmor = false;
          z.helmetKnockedOff = false;
          z.armorPool = 0;
          z.hitboxRadius = 11.5;
          z.displayName = 'ENHANCED HELMETED ZOMBIE';
        } else if (forcedType === 'EXPLOSIVE') {
          z.isEliteArmored = false;
          z.isEnhancedHeavy = false;
          z.isEnhancedHelmet = false;
          z.isExplosive = true;
          z.hasHelmet = false;
          z.hasBodyArmor = false;
          z.helmetKnockedOff = false;
          z.armorPool = 0;
          z.hitboxRadius = 8.5;
          z.displayName = 'EXPLOSIVE ACID ZOMBIE';
        } else {
          z.isEliteArmored = false;
          z.isEnhancedHeavy = false;
          z.isEnhancedHelmet = false;
          z.isExplosive = false;
          if (forcedType === 'HELMET') {
            z.hasHelmet = true;
          } else if (forcedType === 'REGULAR') {
            z.hasHelmet = false;
          } else {
            z.hasHelmet = (options?.helmetRoll !== undefined ? options.helmetRoll : Math.random()) < 0.30;
          }
          z.hasBodyArmor = false;
          z.helmetKnockedOff = false;
          z.armorPool = 0;
          z.hitboxRadius = 11.5;
          z.displayName = null;
        }
        z.combatState = 'MOVING';
        z.speedMultiplier = 1.0;
        z.lastHitOutcome = null;
        z._hitProjSet.clear();
        z.x = x;
        z.y = y;
        z.vx = 0;
        z.vy = 0;
        z.angle = angle;
        const hpScale = 1 + (wave - 1) * 0.08;
        if (z.isEnhancedHeavy) {
          z.maxHp = Math.round(135 * hpScale) * 3;
        } else if (z.isEliteArmored) {
          z.maxHp = Math.round(135 * hpScale);
        } else if (z.isEnhancedHelmet) {
          z.maxHp = Math.round((z.variant === 2 ? 62 : 40) * hpScale) * 2;
        } else if (z.isExplosive) {
          z.maxHp = Math.round(30 * hpScale);
        } else {
          z.maxHp = Math.round((z.variant === 2 ? 62 : 40) * hpScale);
        }
        z.hp = z.maxHp;
        z.spawnWave = wave;
        const baseSpeed = (z.variant === 1 ? 52 : (z.variant === 2 ? 36 : 44)) + Math.min(12, (wave - 1) * 1.1);
        const waveSpeedMult = wave >= 5 ? 1.30 : 1.0;
        if (z.isEnhancedHeavy) {
          z.speed = (baseSpeed * 0.50) * 1.20 * waveSpeedMult;
        } else if (z.isEliteArmored) {
          z.speed = (baseSpeed * 0.50) * waveSpeedMult;
        } else if (z.isExplosive) {
          z.speed = baseSpeed * 5.0 * waveSpeedMult;
        } else {
          z.speed = baseSpeed * waveSpeedMult;
        }
        z.attackDamage = 13 + Math.floor((wave - 1) * 0.8);
        z.attackCooldown = 0;
        z.animPhase = Math.random() * Math.PI * 2;
        z._target = null;
        z._wireTarget = null;
        this.activeZombies.push(z);
        this.onZombieSpawned?.(z);
        return z;
      }
    }
    return null;
  }

  _rebuildGrid() {
    this.grid.clear();
    this.activeZombies.length = 0;
    for (let i = 0; i < ZOMBIE_POOL_SIZE; i++) {
      const z = this.pool[i];
      if (!z.active || !z.alive) continue;
      this.activeZombies.push(z);
      const cx = Math.floor(z.x / ZOMBIE_GRID_CELL);
      const cy = Math.floor(z.y / ZOMBIE_GRID_CELL);
      const key = (cx << 16) ^ cy;
      let bucket = this.grid.get(key);
      if (!bucket) {
        bucket = [];
        this.grid.set(key, bucket);
      }
      bucket.push(z);
    }
  }

  queryRadius(x, y, r) {
    const out = [];
    const rSq = r * r;
    // Fast direct scan of activeZombies (<=620) for long-range 600m/800m/watchtower queries (avoids 20k+ grid lookups)
    if (r > 640) {
      for (let i = 0; i < this.activeZombies.length; i++) {
        const z = this.activeZombies[i];
        if (!z.alive) continue;
        const dx = z.x - x;
        const dy = z.y - y;
        if (dx * dx + dy * dy <= rSq) out.push(z);
      }
      return out;
    }
    const cr = Math.ceil(r / ZOMBIE_GRID_CELL);
    const cx0 = Math.floor(x / ZOMBIE_GRID_CELL);
    const cy0 = Math.floor(y / ZOMBIE_GRID_CELL);
    for (let ox = -cr; ox <= cr; ox++) {
      for (let oy = -cr; oy <= cr; oy++) {
        const bucket = this.grid.get(((cx0 + ox) << 16) ^ (cy0 + oy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const z = bucket[i];
          const dx = z.x - x;
          const dy = z.y - y;
          if (dx * dx + dy * dy <= rSq) out.push(z);
        }
      }
    }
    return out;
  }

  update(dt, { defenders = [], watchtowers = [], barbedWires = [], centerX = 1800, centerY = 1800, particles = null, onExplosiveDetonate = null } = {}) {
    this._rebuildGrid();
    const list = this.activeZombies;
    if (list.length === 0) return;

    for (let i = list.length - 1; i >= 0; i--) {
      const z = list[i];
      if (!z.alive) continue;

      if (z.attackCooldown > 0) z.attackCooldown = Math.max(0, z.attackCooldown - dt);
      z._aiTick = (z._aiTick + 1) % 8;

      const targetDeadOrDestroyed =
        !z._target ||
        (z._target._isWatchtower
          ? (z._target.destroyed || z._target.hp <= 0)
          : !z._target.alive);

      // Staggered target acquisition (every 8th tick or if target invalid)
      if (z._aiTick === 0 || targetDeadOrDestroyed) {
        let bestTarget = null;
        let bestDistSq = Infinity;
        for (let d = 0; d < defenders.length; d++) {
          const sol = defenders[d];
          if (!sol || !sol.alive || sol.isZombie || sol._zsTowerGarrison || sol._zsWatchtowerId) continue;
          const dSq = (sol.x - z.x) ** 2 + (sol.y - z.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestTarget = sol;
          }
        }
        for (let w = 0; w < watchtowers.length; w++) {
          const wt = watchtowers[w];
          if (!wt || wt.destroyed || wt.hp <= 0) continue;
          const dSq = (wt.x - z.x) ** 2 + (wt.y - z.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestTarget = wt;
          }
        }
        z._target = bestTarget;
      }

      const tx = z._target ? z._target.x : centerX;
      const ty = z._target ? z._target.y : centerY;
      const dx = tx - z.x;
      const dy = ty - z.y;
      const dist = Math.hypot(dx, dy);
      const isTowerTarget = Boolean(z._target && z._target._isWatchtower);

      // Explosive Acid Zombie: detonate once on soldier contact (<= 28px)
      if (z.isExplosive && !z._exploded && z._target && !isTowerTarget && dist <= EXPLOSIVE_SOLDIER_CONTACT_PX) {
        onExplosiveDetonate?.(z, { reason: 'SOLDIER', target: z._target });
        continue;
      }

      const engageDist = isTowerTarget ? (z._target.radius || 24) + 14 : 24;
      const disengageDist = isTowerTarget ? (z._target.radius || 24) + 20 : 30;

      // Combat state hysteresis (prevents MOVING <-> ATTACKING flicker)
      if (z._target && dist <= engageDist) {
        z.combatState = 'ATTACKING';
      } else if (!z._target || dist > disengageDist) {
        z.combatState = 'MOVING';
      }

      // Melee attack if in ATTACKING state
      if (z.combatState === 'ATTACKING' && z._target) {
        z.angle = Math.atan2(dy, dx);
        if (isTowerTarget) {
          if (!z._target.destroyed && z._target.hp > 0) {
            const dps = z.isEliteArmored
              ? WATCHTOWER_ZOMBIE_DPS.ELITE
              : (z.hasHelmet ? WATCHTOWER_ZOMBIE_DPS.HELMET : WATCHTOWER_ZOMBIE_DPS.REGULAR);
            z._target.hp = Math.max(0, z._target.hp - dps * dt);
            z._target.lastAttackedTimer = 2.5;
          }
        } else if (z.attackCooldown <= 0) {
          z.attackCooldown = 0.95;
          z._target.takeDamage?.(z.attackDamage, particles, z._target.x, z._target.y, z.angle, 'rifle', null);
        }
        continue;
      }

      if (z.wireSlowTimer > 0) {
        z.wireSlowTimer = Math.max(0, z.wireSlowTimer - dt);
      }
      if (z.burnSlowTimer > 0) {
        z.burnSlowTimer = Math.max(0, z.burnSlowTimer - dt);
      }

      // Check contact with indestructible barbed wire -> 70% slow (0.30x speed) for 5.0s, refreshed on re-contact, non-stacking
      // Explosive Zombie: detonates on barbed wire contact and destroys wires within 5m
      let detonatedOnWire = false;
      for (let w = 0; w < barbedWires.length; w++) {
        const bw = barbedWires[w];
        if (!bw || bw.destroyed) continue;
        const cos = Math.cos(bw.angle);
        const sin = Math.sin(bw.angle);
        const rx = z.x - bw.x;
        const ry = z.y - bw.y;
        const along = rx * cos + ry * sin;
        const perp = Math.abs(-rx * sin + ry * cos);
        if (Math.abs(along) <= bw.lengthPx * 0.5 + 10 && perp <= 16) {
          if (z.isExplosive && !z._exploded) {
            onExplosiveDetonate?.(z, { reason: 'WIRE', wire: bw });
            detonatedOnWire = true;
          } else {
            z.wireSlowTimer = 5.0;
            z.takeDamage(BARBED_WIRE_DPS * dt, null, z.x, z.y, z.angle, 'wire', null);
          }
          break;
        }
      }
      if (detonatedOnWire) continue;

      // Light local separation within same spatial grid cell (capped at 3 neighbors for O(N) performance)
      let sepX = 0;
      let sepY = 0;
      const cx = Math.floor(z.x / ZOMBIE_GRID_CELL);
      const cy = Math.floor(z.y / ZOMBIE_GRID_CELL);
      const bucket = this.grid.get((cx << 16) ^ cy);
      if (bucket) {
        let checked = 0;
        for (let b = 0; b < bucket.length && checked < 4; b++) {
          const other = bucket[b];
          if (other === z || !other.alive) continue;
          checked++;
          const sx = z.x - other.x;
          const sy = z.y - other.y;
          const sdSq = sx * sx + sy * sy;
          if (sdSq > 0.01 && sdSq < 400) {
            const sd = Math.sqrt(sdSq);
            const w = (20 - sd) / 20;
            sepX += (sx / sd) * w * 1.1;
            sepY += (sy / sd) * w * 1.1;
          }
        }
      }

      if (dist > 1) {
        let ux = dx / dist + sepX;
        let uy = dy / dist + sepY;
        const uLen = Math.hypot(ux, uy) || 1;
        ux /= uLen;
        uy /= uLen;
        const wireMult = z.wireSlowTimer > 0 ? 0.30 : 1.0;
        const woundMult = z.heavyWounded ? 0.70 : 1.0;
        const burnMult = z.burnSlowTimer > 0 ? 0.50 : 1.0;
        const effectiveMult = Math.min(wireMult, woundMult, burnMult);
        const step = z.speed * effectiveMult * dt;
        z.x += ux * step;
        z.y += uy * step;
        z.angle = Math.atan2(dy, dx);
        const animRate = z.isEnhancedHeavy
          ? 3.8 * 0.85 * effectiveMult
          : (z.isEliteArmored
              ? 3.8 * effectiveMult
              : (z.isExplosive ? 11.5 * effectiveMult : (effectiveMult > 0.5 ? 7.5 * effectiveMult : 2.6)));
        z.animPhase += dt * animRate;
      }
    }
  }

  render(ctx, viewBounds = null, mouseWorld = null) {
    const list = this.activeZombies;
    if (list.length === 0) return;

    const useLowLod = list.length > 180;
    let hoveredElite = null;
    let hoveredDistSq = 28 * 28;
    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      if (!z.alive) continue;
      if (
        viewBounds &&
        (z.x + 22 < viewBounds.minX ||
          z.x - 22 > viewBounds.maxX ||
          z.y + 22 < viewBounds.minY ||
          z.y - 22 > viewBounds.maxY)
      ) {
        continue;
      }

      if (z.isEliteArmored && mouseWorld) {
        const mdSq = (z.x - mouseWorld.x) ** 2 + (z.y - mouseWorld.y) ** 2;
        if (mdSq < hoveredDistSq) {
          hoveredDistSq = mdSq;
          hoveredElite = z;
        }
      }

      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.rotate(z.angle);

      if (useLowLod) {
        const spriteKey = z.isEnhancedHeavy
          ? 'ENHANCED_HEAVY'
          : (z.isEliteArmored
              ? (z.hasHelmet ? 'ELITE' : 'ELITE_NOHELMET')
              : (z.isExplosive
                  ? 'EXPLOSIVE'
                  : (z.isEnhancedHelmet ? 'ENHANCED_HELMET' : (z.hasHelmet ? 'HELMET' : 'REGULAR'))));
        const spr = this._getWeatheredSprite(spriteKey);
        if (spr && typeof ctx.drawImage === 'function') {
          const sScale = z.isEnhancedHeavy ? 1.38 : (z.isExplosive ? 0.74 : 1.0);
          if (sScale !== 1.0) ctx.scale(sScale, sScale);
          ctx.drawImage(spr, -24, -24, 48, 48);
        } else if (z.isEnhancedHeavy) {
          ctx.scale(1.38, 1.38);
          ctx.fillStyle = '#3b2854';
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 1.4;
          ctx.fillRect(-6.5, -10, 13, 20);
          ctx.strokeRect(-6.5, -10, 13, 20);
          ctx.fillStyle = '#2d1c42';
          ctx.beginPath();
          ctx.arc(2.2, 0, 6.0, 0, Math.PI * 2);
          ctx.fill();
        } else if (z.isEliteArmored) {
          // Distinct medium-distance armored silhouette (dark steel body armor + gold-rim badge)
          ctx.fillStyle = '#363d44';
          ctx.strokeStyle = '#d4a64a';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-6.5, -10, 13, 20);
          ctx.strokeRect(-6.5, -10, 13, 20);
          ctx.fillStyle = z.hasHelmet ? '#22272b' : '#7b8a6c';
          ctx.beginPath();
          ctx.arc(2.2, 0, z.hasHelmet ? 6.0 : 5.0, 0, Math.PI * 2);
          ctx.fill();
        } else if (z.isExplosive) {
          ctx.scale(0.74, 0.74);
          ctx.fillStyle = '#35a822';
          ctx.strokeStyle = '#8cff66';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-5, -8, 10, 16);
          ctx.strokeRect(-5, -8, 10, 16);
          ctx.fillStyle = '#68f244';
          ctx.beginPath();
          ctx.arc(2, 0, 4.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Fast 2-primitive LOD for huge hordes: Feldgrau tunic + Stahlhelm/bare head
          ctx.fillStyle = z.isEnhancedHelmet ? '#4b465e' : (z.variant === 2 ? '#475044' : '#535e50');
          ctx.fillRect(-5, -8, 10, 16);
          ctx.fillStyle = z.isEnhancedHelmet ? '#4a2e6b' : (z.hasHelmet ? '#2c312c' : '#7b8a6c');
          ctx.beginPath();
          ctx.arc(2, 0, z.hasHelmet ? 5.3 : 4.6, 0, Math.PI * 2);
          ctx.fill();
          if (z.isEnhancedHelmet) {
            ctx.strokeStyle = '#b57aff';
            ctx.lineWidth = 1.0;
            ctx.stroke();
          }
        }
      } else if (z.isEliteArmored) {
        // ELITE ARMORED / ENHANCED HEAVY ARMORED ZOMBIE
        const isHeavy = z.isEnhancedHeavy;
        if (isHeavy) {
          ctx.scale(1.38, 1.38);
          // Subtle lightweight purple aura ring
          ctx.strokeStyle = 'rgba(178, 102, 255, 0.34)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, 14.2, 0, Math.PI * 2);
          ctx.stroke();
        }
        const limp = Math.sin(z.animPhase) * 1.9;
        const reach = z.combatState === 'ATTACKING' ? 2.6 : 0;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.beginPath();
        ctx.ellipse(-1, 1.8, 12.2, 12.8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Heavy armored arms
        ctx.strokeStyle = isHeavy ? '#4b3466' : '#434b52';
        ctx.lineWidth = 4.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(1, -8.2);
        ctx.lineTo(12.2 + reach, -5.8 + limp * 0.4);
        ctx.moveTo(1, 8.2);
        ctx.lineTo(12.2 + reach, 5.8 - limp * 0.35);
        ctx.stroke();

        // Gloved / pale hands
        ctx.fillStyle = isHeavy ? '#867899' : '#737f66';
        ctx.beginPath();
        ctx.arc(12.8 + reach, -5.8 + limp * 0.4, 2.0, 0, Math.PI * 2);
        ctx.arc(12.8 + reach, 5.8 - limp * 0.35, 2.0, 0, Math.PI * 2);
        ctx.fill();

        // Reinforced steel chestplate / body armor vest
        ctx.fillStyle = isHeavy ? '#3b2854' : '#384047';
        ctx.strokeStyle = isHeavy ? '#1c1129' : '#171b1f';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-6.8, -10.2, 13.6, 20.4);
        ctx.strokeRect(-6.8, -10.2, 13.6, 20.4);

        // Armor plate segments
        ctx.fillStyle = isHeavy ? '#523675' : '#4a545d';
        ctx.fillRect(-5.0, -7.8, 10.0, 15.6);
        ctx.strokeStyle = isHeavy ? '#2b1b40' : '#242a30';
        ctx.lineWidth = 1.0;
        ctx.strokeRect(-5.0, -7.8, 10.0, 15.6);
        // Shoulder pauldrons
        ctx.fillStyle = isHeavy ? '#2e1d45' : '#2d343b';
        ctx.fillRect(-4.5, -11.2, 8.5, 3.2);
        ctx.fillRect(-4.5, 8.0, 8.5, 3.2);
        // Collar trim line
        ctx.strokeStyle = isHeavy ? 'rgba(192, 132, 252, 0.85)' : 'rgba(218, 174, 78, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(4.2, -7.5);
        ctx.lineTo(4.2, 7.5);
        ctx.stroke();

        // Head: heavy steel helmet vs exposed zombie head
        if (z.hasHelmet) {
          ctx.fillStyle = isHeavy ? '#311f47' : '#23282d';
          ctx.strokeStyle = isHeavy ? '#b975ff' : '#101316';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(2.0, 0, 6.4, 5.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = isHeavy ? 'rgba(216, 175, 255, 0.65)' : 'rgba(195, 208, 218, 0.55)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(0.2, -3.0);
          ctx.lineTo(4.2, -1.2);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#7b8a6c';
          ctx.strokeStyle = '#2a3026';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(2.2, 0, 5.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (z.isExplosive) {
        // EXPLOSIVE ACID ZOMBIE: smaller fast glowing toxic acid-green runner
        ctx.scale(0.74, 0.74);
        const limp = Math.sin(z.animPhase) * 2.6;
        ctx.strokeStyle = 'rgba(102, 255, 68, 0.42)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#38a621';
        ctx.lineWidth = 3.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(1, -6.2);
        ctx.lineTo(11.5, -4.5 + limp * 0.45);
        ctx.moveTo(1, 6.2);
        ctx.lineTo(11.5, 4.5 - limp * 0.45);
        ctx.stroke();

        ctx.fillStyle = '#7aff59';
        ctx.beginPath();
        ctx.arc(12, -4.5 + limp * 0.45, 1.8, 0, Math.PI * 2);
        ctx.arc(12, 4.5 - limp * 0.45, 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#2e871b';
        ctx.strokeStyle = '#8cff66';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-5.2, -8, 10.4, 16);
        ctx.strokeRect(-5.2, -8, 10.4, 16);

        ctx.fillStyle = '#64f244';
        ctx.beginPath();
        ctx.arc(2, 0, 4.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Limping asymmetric gait (distinct from German rifleman march)
        const limp = Math.sin(z.animPhase) * 2.4 + Math.sin(z.animPhase * 2) * 0.7;
        const reach = z.combatState === 'ATTACKING' ? 2.5 : 0;

        if (z.isEnhancedHelmet) {
          ctx.strokeStyle = 'rgba(176, 92, 245, 0.42)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, 11.4, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.beginPath();
        ctx.ellipse(-1, 1.5, 9.5, 10.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Outstretched unarmed grasping arms (no rifle or weapon)
        ctx.strokeStyle = z.isEnhancedHelmet ? '#564d68' : '#535e50';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(1, -6.5);
        ctx.lineTo(11 + reach, -4.8 + limp * 0.45);
        ctx.moveTo(1, 6.5);
        ctx.lineTo(11 + reach, 4.8 - limp * 0.35);
        ctx.stroke();

        // Pale hands
        ctx.fillStyle = '#7e8c70';
        ctx.beginPath();
        ctx.arc(11.5 + reach, -4.8 + limp * 0.45, 1.7, 0, Math.PI * 2);
        ctx.arc(11.5 + reach, 4.8 - limp * 0.35, 1.7, 0, Math.PI * 2);
        ctx.fill();

        // Tattered, dirty German WWII Feldgrau tunic + leather belt/Y-strap
        ctx.fillStyle = z.isEnhancedHelmet ? '#4c445c' : (z.variant === 2 ? '#444d42' : '#556051');
        ctx.strokeStyle = z.isEnhancedHelmet ? '#7f4db8' : '#20241e';
        ctx.lineWidth = 1.1;
        ctx.fillRect(-5.2, -8, 10.4, 16);
        ctx.strokeRect(-5.2, -8, 10.4, 16);

        // Dark German collar & worn Y-strap + muted dirt/dry blood stain
        ctx.fillStyle = '#2d332c';
        ctx.fillRect(-4.8, -1.6, 9.2, 3.2);
        ctx.fillStyle = 'rgba(82, 24, 20, 0.55)';
        ctx.fillRect(-2.5, 2.2, 4.5, 3.6);

        // Head: Steel Helmet vs bare zombie head
        if (z.hasHelmet) {
          ctx.fillStyle = z.isEnhancedHelmet ? '#422a5c' : '#2c312b';
          ctx.strokeStyle = z.isEnhancedHelmet ? '#b57aff' : '#141714';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(1.6, 0, 5.5, 5.1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Metallic wear/scratch highlight on helmet dome
          ctx.strokeStyle = z.isEnhancedHelmet ? 'rgba(205, 155, 255, 0.65)' : 'rgba(175, 182, 174, 0.45)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(0.2, -2.2);
          ctx.lineTo(3.2, -0.8);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#7b8a6c';
          ctx.strokeStyle = '#2a3026';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(2, 0, 4.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Sparse dark matted hair
          ctx.fillStyle = '#2d2b26';
          ctx.beginPath();
          ctx.arc(0.4, 0, 3.2, Math.PI * 0.55, Math.PI * 1.45);
          ctx.fill();
        }
      }
      ctx.restore();

      // Status indicator bar above slowed zombie (wire slow = icy blue, burn slow = flame orange, heavy wound = amber)
      if (z.wireSlowTimer > 0) {
        ctx.fillStyle = '#7ec8f2';
        ctx.fillRect(z.x - 5, z.y - 14, 10, 2.5);
      } else if (z.burnSlowTimer > 0) {
        ctx.fillStyle = '#ff6a2b';
        ctx.fillRect(z.x - 5, z.y - 14, 10, 2.5);
      } else if (z.heavyWounded) {
        ctx.fillStyle = '#f0a838';
        ctx.fillRect(z.x - 5, z.y - 14, 10, 2.5);
      }

      // Subtle armor integrity bar above Elite Armored / Enhanced Heavy Armored Zombie
      if (z.isEliteArmored) {
        const maxPool = z.isEnhancedHeavy ? ENHANCED_HEAVY_POOL_MAX : ELITE_ARMORED_POOL_MAX;
        const pct = Math.max(0, Math.min(1, z.armorPool / maxPool));
        const yOff = z.isEnhancedHeavy ? -24 : -19;
        ctx.fillStyle = 'rgba(14, 18, 22, 0.78)';
        ctx.fillRect(z.x - 9, z.y + yOff, 18, 3.2);
        ctx.fillStyle = z.isEnhancedHeavy ? '#b975ff' : (z.hasHelmet ? '#e0b34c' : '#e0604c');
        ctx.fillRect(z.x - 8.5, z.y + yOff + 0.5, 17 * pct, 2.2);
      }
    }

    // Hover/inspect label for Elite Armored / Enhanced Heavy Armored Zombie
    if (hoveredElite) {
      const label = hoveredElite.isEnhancedHeavy
        ? 'ENHANCED HEAVY ARMORED ZOMBIE'
        : (hoveredElite.hasHelmet ? 'ELITE ARMORED ZOMBIE [HELMET]' : 'ELITE ARMORED ZOMBIE [NO HELMET]');
      ctx.save();
      ctx.font = '700 10px monospace';
      const w = ctx.measureText(label).width + 10;
      const bx = hoveredElite.x - w * 0.5;
      const by = hoveredElite.y - 36;
      ctx.fillStyle = 'rgba(14, 18, 24, 0.88)';
      ctx.strokeStyle = hoveredElite.isEnhancedHeavy ? 'rgba(185, 117, 255, 0.9)' : 'rgba(224, 179, 76, 0.9)';
      ctx.lineWidth = 1.1;
      ctx.fillRect(bx, by, w, 15);
      ctx.strokeRect(bx, by, w, 15);
      ctx.fillStyle = hoveredElite.isEnhancedHeavy ? '#e0b8ff' : '#f5d27a';
      ctx.fillText(label, bx + 5, by + 11);
      ctx.restore();
    }
  }
}

export class ZombieSurvivalManager {
  constructor() {
    this.active = false;
    this.economy = new EconomyManager(20);
    this.discoveredVariants = new Set();
    this.discoveryQueue = [];
    this.activeDiscoveryPopup = null;
    this.zombies = new ZombiePool(this.economy, (z) => this.registerZombieDiscovery(z));
    this.centerX = CONFIG.WORLD.WIDTH * 0.5;
    this.centerY = CONFIG.WORLD.HEIGHT * 0.5;

    this.wave = 1;
    this.maxWaves = 10;
    this.completedWaves = 0;
    this.waveState = 'PREPARING'; // 'PREPARING' | 'ACTIVE' | 'WAVE_CLEARED' | 'CAMPAIGN_WON' | 'GAME_OVER'
    this.waveTargetZombies = WAVE_ZOMBIE_COUNTS[0];
    this.waveSpawned = 0;
    this._spawnBatchTimer = 0;
    this.acidPools = [];
    this.specialWaveBanner = null;
    this._shownSpecialWaves = new Set();
    this.wave7Subwave = 0;
    this.wave7BreakTimer = 0;
    this.wave7SubwaveTarget = 0;
    this.wave7SubwaveSpawned = 0;
    this.wave10Subwave = 0;
    this.wave10BreakTimer = 0;
    this.wave10SubwaveTarget = 0;
    this.wave10SubwaveSpawned = 0;
    this.wave10Subwave5HeavyRemaining = 0;
    this.wave10Subwave5MixedRemaining = 0;

    this.foxholes = [];
    this.trenches = [];
    this.barbedWires = [];
    this.mines = [];
    this.watchtowers = [];
    this.craters = [];
    this.deadTrees = [];
    this.shrubs = [];
    this.mapProps = [];
    this._groundCanvas = null;
    this._microTile = null;
    this._microPattern = null;

    // Build / Skill placement mode: null | 'REGULAR' | 'PPSH' | 'FOXHOLE' | 'TRENCH' | 'BARBED_WIRE' | 'WATCHTOWER' | 'ARTILLERY'
    this.buildTool = null;
    this.trenchDragStart = null;
    this.wireDragStart = null;
    this.mineDragStart = null;
    this.airSupportDragStart = null;
    this.airSupportDragEnd = null;
    this.katyushaDragStart = null;
    this.katyushaDragEnd = null;
    this.showDeployZone = true;
    this.airdrop = null;
    this.lastDeliveredRounds = 0;
    this.lastDeliveredGrenades = 0;
    this.soldiersLost = 0;
    this.selectedSoldierId = null;
    this.selectedWatchtowerId = null;
    this._sniperPromoAnnounced = false;
    this._dp27PromoAnnounced = false;
    this.previewAngle = 0;
    this.artilleryCooldown = 0;
    this.artilleryUsesLeft = 0;
    this.artilleryUpgraded = false;
    this.airSupportCooldown = 0;
    this.katyushaCooldown = 0;
    this.grenadeCooldown = 0;
    this._pendingBarrages = [];
    this.activeAirSupports = [];
    this.activeKatyushas = [];
    this._katyushaRocketPool = Array.from({ length: KATYUSHA_ROCKET_POOL_SIZE }, (_, idx) => ({
      poolIdx: idx,
      active: false,
      projId: 0,
      delay: 0,
      launched: false,
      startX: 0,
      startY: 0,
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      elapsed: 0,
      flightDuration: 0.72,
      angle: 0,
      blastRadius: 78,
    }));
    this.activeGrenades = [];
    this.groundMarks = [];
    this.acidPools = [];
    this.burnZones = [];
    this.scorchMarks = [];
    this.mortarTeams = [];
    this.activeMortarShells = [];
    this.activeCandyCanes = [];
    this.activeReindeer = [];
    this.activeGiftBombs = [];
    this._shownChristmasPopup = false;
    this._christmasRolledWave = 0;
    this.activeFlashGlows = [];
    this._flashGlowCanvas = null;
    this.specialWaveBanner = null;
    this._shownSpecialWaves = new Set();
    this.wave7Subwave = 0;
    this.wave7BreakTimer = 0;
    this.wave7SubwaveTarget = 0;
    this.wave7SubwaveSpawned = 0;
    this.wave10Subwave = 0;
    this.wave10BreakTimer = 0;
    this.wave10SubwaveTarget = 0;
    this.wave10SubwaveSpawned = 0;
    this.wave10Subwave5HeavyRemaining = 0;
    this.wave10Subwave5MixedRemaining = 0;

    // Christmas Weather Snow Pool (capped at 180 screen-space flakes) + ground wind-blown snow streaks
    this.snowFlakes = Array.from({ length: 180 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.0 + Math.random() * 2.0,
      speed: 0.14 + Math.random() * 0.22,
      drift: (Math.random() - 0.5) * 0.08,
    }));
    this.windStreaks = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 0.04 + Math.random() * 0.08,
      speed: 0.18 + Math.random() * 0.28,
      alpha: 0.08 + Math.random() * 0.14,
    }));

    this._nextSoldierId = 2000;
    this._nextStructId = 1;
    this._trenchAssignDirty = false;
    this._trenchSyncTimer = 0;
    this.noticeText = '';
    this.noticeTimer = 0;
  }

  restoreWorldDimensions() {
    CONFIG.WORLD.GRID_COLS = 3;
    CONFIG.WORLD.GRID_ROWS = 3;
  }

  initBattlefield(infantry, particles, sound) {
    // 2x Map Expansion (7200x7200) exclusive to Christmas Zombie Survival
    CONFIG.WORLD.GRID_COLS = 6;
    CONFIG.WORLD.GRID_ROWS = 6;
    this.centerX = CONFIG.WORLD.WIDTH * 0.5;
    this.centerY = CONFIG.WORLD.HEIGHT * 0.5;

    this.active = true;
    this.economy = new EconomyManager(20);
    this.discoveredVariants = new Set();
    this.discoveryQueue = [];
    this.activeDiscoveryPopup = null;
    this.zombies = new ZombiePool(this.economy, (z) => this.registerZombieDiscovery(z));
    this.wave = 1;
    this.completedWaves = 0;
    this.waveState = 'PREPARING';
    this.waveTargetZombies = WAVE_ZOMBIE_COUNTS[0];
    this.waveSpawned = 0;
    this._spawnBatchTimer = 0;
    this.acidPools = [];
    this.specialWaveBanner = null;
    this._shownSpecialWaves = new Set();
    this.wave7Subwave = 0;
    this.wave7BreakTimer = 0;
    this.wave7SubwaveTarget = 0;
    this.wave7SubwaveSpawned = 0;
    this.wave10Subwave = 0;
    this.wave10BreakTimer = 0;
    this.wave10SubwaveTarget = 0;
    this.wave10SubwaveSpawned = 0;
    this.wave10Subwave5HeavyRemaining = 0;
    this.wave10Subwave5MixedRemaining = 0;
    this.foxholes = [];
    this.trenches = [];
    this.barbedWires = [];
    this.mines = [];
    this.watchtowers = [];
    this.buildTool = null;
    this.trenchDragStart = null;
    this.wireDragStart = null;
    this.mineDragStart = null;
    this.showDeployZone = true;
    this.airdrop = null;
    this.lastDeliveredRounds = 0;
    this.lastDeliveredGrenades = 0;
    this.soldiersLost = 0;
    this.selectedSoldierId = null;
    this.selectedWatchtowerId = null;
    this._sniperPromoAnnounced = false;
    this._dp27PromoAnnounced = false;
    this.artilleryCooldown = 0;
    this.artilleryUsesLeft = 0;
    this.artilleryUpgraded = false;
    this.airSupportCooldown = 0;
    this.katyushaCooldown = 0;
    this.katyushaDragStart = null;
    this.katyushaDragEnd = null;
    this.grenadeCooldown = 0;
    this._pendingBarrages = [];
    this.activeAirSupports = [];
    this.activeKatyushas = [];
    if (this._katyushaRocketPool) {
      for (const r of this._katyushaRocketPool) r.active = false;
    }
    this.activeGrenades = [];
    this.groundMarks = [];
    this.acidPools = [];
    this.burnZones = [];
    this.scorchMarks = [];
    this.mortarTeams = [];
    this.activeMortarShells = [];
    this.activeCandyCanes = [];
    this.activeReindeer = [];
    this.activeGiftBombs = [];
    this._shownChristmasPopup = false;
    this._christmasRolledWave = 0;
    this.activeFlashGlows = [];
    this.specialWaveBanner = null;
    this._shownSpecialWaves = new Set();
    this.wave7Subwave = 0;
    this.wave7BreakTimer = 0;
    this.wave7SubwaveTarget = 0;
    this.wave7SubwaveSpawned = 0;
    this.wave10Subwave = 0;
    this.wave10BreakTimer = 0;
    this.wave10SubwaveTarget = 0;
    this.wave10SubwaveSpawned = 0;
    this.wave10Subwave5HeavyRemaining = 0;
    this.wave10Subwave5MixedRemaining = 0;
    this.noticeText = 'WAVE 01 READY — PREPARE DEFENSES & START WAVE';
    this.noticeTimer = 4.0;

    this._generateMapFeatures();

    // Spawn 1 initial Regular Soviet Rifleman inside the 30m central base
    infantry.length = 0;
    const starter = new GermanSoldier(this._nextSoldierId++, this.centerX, this.centerY, -Math.PI / 2, {
      faction: 'soviet',
      uniformStyle: 'infantry',
      weaponId: 'MOSIN_1891_30',
      combatEnabled: true,
    });
    starter.wavesSurvived = 0;
    starter.hasSurvivorGrenade = false;
    starter.snowLevel = 0;
    starter.zsUnitType = 'REGULAR';
    starter.zsRank = 'RIFLEMAN';
    starter._zsPromoChecked = false;
    starter.grenadesLeft = SOLDIER_INITIAL_GRENADES;
    starter._zsMode = true;
    infantry.push(starter);
  }

  _generateMapFeatures() {
    const W = CONFIG.WORLD.WIDTH;
    const H = CONFIG.WORLD.HEIGHT;
    this.craters = [];
    this.deadTrees = [];
    this.shrubs = [];
    this.mapProps = [];

    // Deterministic seeded PRNG for reproducible Eastern Front winter battlefield
    let seed = 194112;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // 1. Shell craters (radius 24-38px -> fits 2-3 soldiers; strictly outside 15m deploy zone; scaled for 2x map)
    for (let attempt = 0; attempt < 950 && this.craters.length < 260; attempt++) {
      const r = 24 + rand() * 14;
      const x = 140 + rand() * (W - 280);
      const y = 140 + rand() * (H - 280);
      if (Math.hypot(x - this.centerX, y - this.centerY) < DEPLOY_RADIUS_PX + 42) continue;
      let overlaps = false;
      for (const c of this.craters) {
        if (Math.hypot(x - c.x, y - c.y) < r + c.radius + 16) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        this.craters.push({
          x,
          y,
          radius: r,
          depth: 0.58 + rand() * 0.42,
          rot: rand() * Math.PI * 2,
          ecc: 0.8 + rand() * 0.2,
          snowSide: rand() * Math.PI * 2,
        });
      }
    }

    // 2. Sparse winter trees: mix of snow-dusted Eastern Front pines & withered bare trees (outside 30m perimeter; scaled for 2x map)
    for (let attempt = 0; attempt < 520 && this.deadTrees.length < 110; attempt++) {
      const x = 160 + rand() * (W - 320);
      const y = 160 + rand() * (H - 320);
      if (Math.hypot(x - this.centerX, y - this.centerY) < BASE_RADIUS_PX + 65) continue;
      let blocked = false;
      for (const c of this.craters) {
        if (Math.hypot(x - c.x, y - c.y) < c.radius + 28) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        for (const t of this.deadTrees) {
          if (Math.hypot(x - t.x, y - t.y) < 58) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) {
        const isPine = rand() < 0.46;
        this.deadTrees.push({
          x,
          y,
          kind: isPine ? 'pine' : 'dead',
          trunkRadius: isPine ? 10 + rand() * 5 : 8 + rand() * 4.5,
          canopyRadius: isPine ? 24 + rand() * 11 : 18 + rand() * 7,
          branchSeed: rand() * 100,
        });
      }
    }

    // 3. Low frosted winter shrubs & fallen logs (decorative, outside 15m deploy zone)
    for (let attempt = 0; attempt < 400 && this.shrubs.length < 140; attempt++) {
      const x = 150 + rand() * (W - 300);
      const y = 150 + rand() * (H - 300);
      if (Math.hypot(x - this.centerX, y - this.centerY) < DEPLOY_RADIUS_PX + 36) continue;
      this.shrubs.push({
        x,
        y,
        kind: rand() < 0.65 ? 'bush' : 'log',
        r: 7 + rand() * 6,
        rot: rand() * Math.PI * 2,
      });
    }

    // 4. WWII war-torn environmental props (outside 15m deploy zone, distinct from player-built fortifications)
    const propTypes = ['wood_fence', 'abandoned_sandbags', 'crates', 'wreck', 'signpost', 'decor_wire'];
    for (let attempt = 0; attempt < 540 && this.mapProps.length < 105; attempt++) {
      const x = 200 + rand() * (W - 400);
      const y = 200 + rand() * (H - 400);
      const distCenter = Math.hypot(x - this.centerX, y - this.centerY);
      if (distCenter < DEPLOY_RADIUS_PX + 55) continue;
      let tooClose = false;
      for (const p of this.mapProps) {
        if (Math.hypot(x - p.x, y - p.y) < 110) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        const type = propTypes[Math.floor(rand() * propTypes.length)];
        this.mapProps.push({
          x,
          y,
          type,
          rot: rand() * Math.PI * 2,
          scale: 0.85 + rand() * 0.35,
        });
      }
    }

    // 5. Central base perimeter visual landmarks (placed at 226px — just OUTSIDE 210px 15m deploy zone so 15m stays 100% clear)
    const baseAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (let i = 0; i < baseAngles.length; i++) {
      const a = baseAngles[i];
      const bx = this.centerX + Math.cos(a) * (DEPLOY_RADIUS_PX + 18);
      const by = this.centerY + Math.sin(a) * (DEPLOY_RADIUS_PX + 18);
      this.mapProps.push({
        x: bx,
        y: by,
        type: i % 2 === 0 ? 'base_depot' : 'base_sandbags',
        rot: a + Math.PI * 0.5,
        scale: 1.0,
      });
    }

    this._bakeGroundCanvas();
  }

  _buildMicroDetailTile() {
    if (typeof document === 'undefined') return null;
    if (this._microTile) return this._microTile;
    const tileSize = 512;
    const tc = document.createElement('canvas');
    tc.width = tileSize;
    tc.height = tileSize;
    const tctx = tc.getContext('2d');
    if (!tctx) return null;

    let s = 918273;
    const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

    // Seamless 512x512 crisp winter snow surface: fine wind-swept ripples & frost crystals (zero blocky squares)
    for (let i = 0; i < 2400; i++) {
      const x = rand() * tileSize;
      const y = rand() * tileSize;
      const pick = rand();
      if (pick < 0.55) {
        tctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        tctx.beginPath();
        tctx.arc(x, y, 0.5 + rand() * 0.65, 0, Math.PI * 2);
        tctx.fill();
      } else if (pick < 0.88) {
        tctx.fillStyle = 'rgba(138, 156, 174, 0.14)';
        tctx.beginPath();
        tctx.ellipse(x, y, 2.5 + rand() * 4.0, 0.8 + rand() * 0.7, 0.15, 0, Math.PI * 2);
        tctx.fill();
      } else {
        tctx.fillStyle = 'rgba(84, 72, 60, 0.12)';
        tctx.beginPath();
        tctx.arc(x, y, 0.6 + rand() * 0.7, 0, Math.PI * 2);
        tctx.fill();
      }
    }
    // Smooth wind-blown snowdrift micro-striations (wrapped seamlessly)
    tctx.strokeStyle = 'rgba(246, 251, 255, 0.24)';
    tctx.lineWidth = 1.0;
    tctx.lineCap = 'round';
    tctx.beginPath();
    for (let i = 0; i < 140; i++) {
      const x = rand() * tileSize;
      const y = rand() * tileSize;
      const len = 14 + rand() * 28;
      tctx.moveTo(x, y);
      tctx.quadraticCurveTo(x + len * 0.5, y - 1.5, x + len, y + len * 0.12);
      if (x + len > tileSize) {
        tctx.moveTo(x - tileSize, y);
        tctx.quadraticCurveTo(x - tileSize + len * 0.5, y - 1.5, x - tileSize + len, y + len * 0.12);
      }
    }
    tctx.stroke();
    this._microTile = tc;
    this._microPattern = null;
    return tc;
  }

  _bakeGroundCanvas() {
    if (typeof document === 'undefined') return;
    const size = 2048;
    this._buildMicroDetailTile();
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const scale = size / CONFIG.WORLD.WIDTH;

    // 1. Base cold Eastern European winter steppe snow (Dec only) OR normal war-torn earthy ground (Jan–Nov)
    const isXmas = isChristmasSeason();
    const skyBase = ctx.createLinearGradient(0, 0, size, size);
    if (isXmas) {
      skyBase.addColorStop(0, '#c6d2dc');
      skyBase.addColorStop(0.5, '#bcc8d2');
      skyBase.addColorStop(1, '#b4c1cc');
    } else {
      skyBase.addColorStop(0, '#4f4e3a');
      skyBase.addColorStop(0.5, '#464533');
      skyBase.addColorStop(1, '#3d3c2c');
    }
    ctx.fillStyle = skyBase;
    ctx.fillRect(0, 0, size, size);

    let s = 42429;
    const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

    // 2. Terrain elevation mounds & low depressions (directional NW sun highlight + SE ambient occlusion)
    for (let i = 0; i < 58; i++) {
      const mx = rand() * size;
      const my = rand() * size;
      const mr = 65 + rand() * 145;
      const isDepression = rand() < 0.45;
      const grad = ctx.createRadialGradient(
        mx - mr * 0.24,
        my - mr * 0.24,
        mr * 0.08,
        mx,
        my,
        mr
      );
      if (isXmas) {
        if (isDepression) {
          grad.addColorStop(0, 'rgba(122, 138, 152, 0.38)');
          grad.addColorStop(0.62, 'rgba(154, 168, 182, 0.18)');
          grad.addColorStop(1, 'rgba(194, 205, 214, 0)');
        } else {
          grad.addColorStop(0, 'rgba(246, 251, 255, 0.54)');
          grad.addColorStop(0.55, 'rgba(222, 232, 240, 0.26)');
          grad.addColorStop(1, 'rgba(194, 205, 214, 0)');
        }
      } else {
        if (isDepression) {
          grad.addColorStop(0, 'rgba(38, 34, 26, 0.42)');
          grad.addColorStop(0.62, 'rgba(54, 49, 38, 0.20)');
          grad.addColorStop(1, 'rgba(70, 69, 51, 0)');
        } else {
          grad.addColorStop(0, 'rgba(104, 102, 74, 0.42)');
          grad.addColorStop(0.55, 'rgba(86, 84, 62, 0.22)');
          grad.addColorStop(1, 'rgba(70, 69, 51, 0)');
        }
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Layered thick snowdrifts, wind-swept ice-gray snow, exposed frozen earth & frozen mud
    for (let i = 0; i < 1250; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const gr = 10 + rand() * 52;
      const pick = rand();
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(rand() * Math.PI);
      ctx.scale(1, 0.48 + rand() * 0.45);
      const pg = ctx.createRadialGradient(0, 0, gr * 0.15, 0, 0, gr);
      if (pick < 0.40) {
        pg.addColorStop(0, 'rgba(244, 249, 255, 0.44)');
        pg.addColorStop(1, 'rgba(244, 249, 255, 0)');
      } else if (pick < 0.72) {
        pg.addColorStop(0, 'rgba(162, 177, 192, 0.30)');
        pg.addColorStop(1, 'rgba(162, 177, 192, 0)');
      } else if (pick < 0.90) {
        pg.addColorStop(0, 'rgba(104, 92, 78, 0.32)');
        pg.addColorStop(1, 'rgba(104, 92, 78, 0)');
      } else {
        pg.addColorStop(0, 'rgba(66, 56, 46, 0.38)');
        pg.addColorStop(1, 'rgba(66, 56, 46, 0)');
      }
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Smooth wind-sculpted snowdrift waves across the steppe (replaces blurry stretched fillRect specks)
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 240; i++) {
      const rx = rand() * size;
      const ry = rand() * size;
      const rLen = 30 + rand() * 75;
      const ang = 0.18 + (rand() - 0.5) * 0.22;
      ctx.strokeStyle = rand() < 0.62 ? 'rgba(244, 250, 255, 0.24)' : 'rgba(138, 156, 174, 0.18)';
      ctx.lineWidth = 2.0 + rand() * 3.5;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo(rx + Math.cos(ang) * rLen * 0.5, ry + Math.sin(ang) * rLen * 0.5 - 3, rx + Math.cos(ang) * rLen, ry + Math.sin(ang) * rLen);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Old tank track ruts & displaced snow ridges across the winter plain
    ctx.save();
    for (let t = 0; t < 9; t++) {
      let tx = rand() * size;
      let ty = rand() < 0.5 ? 0 : rand() * size;
      let ang = rand() * Math.PI * 2;
      const trackSep = 10.5;
      const steps = 42 + Math.floor(rand() * 40);
      for (const side of [-1, 1]) {
        let px = tx;
        let py = ty;
        let a = ang;
        // Displaced snow ridge beside rut
        ctx.strokeStyle = 'rgba(240, 247, 253, 0.38)';
        ctx.lineWidth = 4.6;
        ctx.setLineDash([]);
        ctx.beginPath();
        for (let st = 0; st < steps; st++) {
          const ox = px + Math.cos(a + Math.PI * 0.5) * (trackSep * side + 1.8 * side);
          const oy = py + Math.sin(a + Math.PI * 0.5) * (trackSep * side + 1.8 * side);
          if (st === 0) ctx.moveTo(ox, oy);
          else ctx.lineTo(ox, oy);
          px += Math.cos(a) * 18;
          py += Math.sin(a) * 18;
          a += Math.sin(st * 0.25 + t) * 0.04;
        }
        ctx.stroke();

        // Dark cleat impression inside track rut
        px = tx;
        py = ty;
        a = ang;
        ctx.strokeStyle = 'rgba(78, 70, 60, 0.36)';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([4.2, 2.8]);
        ctx.beginPath();
        for (let st = 0; st < steps; st++) {
          const ox = px + Math.cos(a + Math.PI * 0.5) * trackSep * side;
          const oy = py + Math.sin(a + Math.PI * 0.5) * trackSep * side;
          if (st === 0) ctx.moveTo(ox, oy);
          else ctx.lineTo(ox, oy);
          px += Math.cos(a) * 18;
          py += Math.sin(a) * 18;
          a += Math.sin(st * 0.25 + t) * 0.04;
        }
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 5. Central base trampled snow staging area + boot/wheel tracks leading into camp
    const bcx = this.centerX * scale;
    const bcy = this.centerY * scale;
    const baseGrad = ctx.createRadialGradient(bcx, bcy, 12, bcx, bcy, DEPLOY_RADIUS_PX * scale * 1.15);
    baseGrad.addColorStop(0, 'rgba(130, 122, 112, 0.24)');
    baseGrad.addColorStop(0.55, 'rgba(155, 160, 162, 0.16)');
    baseGrad.addColorStop(1, 'rgba(194, 205, 214, 0)');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(bcx, bcy, DEPLOY_RADIUS_PX * scale * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Footprints & drag marks radiating around the central staging ground
    ctx.fillStyle = 'rgba(98, 94, 88, 0.34)';
    for (let f = 0; f < 160; f++) {
      const a = rand() * Math.PI * 2;
      const d = 14 + rand() * (DEPLOY_RADIUS_PX * scale * 1.15);
      const fx = bcx + Math.cos(a) * d;
      const fy = bcy + Math.sin(a) * d;
      ctx.fillRect(fx, fy, 2.2, 1.4);
    }

    // 6. Dried winter grass tufts poking through snow
    ctx.strokeStyle = 'rgba(116, 106, 78, 0.48)';
    ctx.lineWidth = 1.0;
    for (let g = 0; g < 260; g++) {
      const gx = rand() * size;
      const gy = rand() * size;
      if (Math.hypot(gx - bcx, gy - bcy) < 42) continue;
      ctx.beginPath();
      for (let b = 0; b < 3; b++) {
        const ba = -Math.PI * 0.5 + (b - 1) * 0.45 + (rand() - 0.5) * 0.25;
        const bl = 3.2 + rand() * 3.2;
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + Math.cos(ba) * bl, gy + Math.sin(ba) * bl);
      }
      ctx.stroke();
    }

    this._groundCanvas = c;
  }

  _renderCratersAndProps(ctx, viewBounds) {
    // 1. Jagged 2.5D shell craters rendered at native screen resolution (culled to camera viewBounds)
    for (let i = 0; i < this.craters.length; i++) {
      const cr = this.craters[i];
      const pad = cr.radius * 1.65;
      if (
        viewBounds &&
        (cr.x + pad < viewBounds.minX ||
          cr.x - pad > viewBounds.maxX ||
          cr.y + pad < viewBounds.minY ||
          cr.y - pad > viewBounds.maxY)
      ) {
        continue;
      }
      const r = cr.radius;
      ctx.save();
      ctx.translate(cr.x, cr.y);
      ctx.rotate(cr.rot);
      ctx.scale(1, cr.ecc);

      // 1. Soft feathered soot & mud ejecta halo (no harsh polygon edges)
      const outerGrad = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.55);
      outerGrad.addColorStop(0, 'rgba(32, 25, 20, 0.78)');
      outerGrad.addColorStop(0.55, 'rgba(64, 53, 43, 0.52)');
      outerGrad.addColorStop(0.82, 'rgba(92, 80, 68, 0.18)');
      outerGrad.addColorStop(1, 'rgba(92, 80, 68, 0)');
      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
      ctx.fill();

      // 2. Radial blast dirt & soot splatter rays (tapered, organic)
      ctx.strokeStyle = 'rgba(42, 34, 27, 0.45)';
      ctx.lineCap = 'round';
      for (let k = 0; k < 14; k++) {
        const ka = cr.rot + k * 0.448 + Math.sin(k * 3.1) * 0.15;
        const len = r * (1.25 + (k % 3) * 0.24);
        ctx.lineWidth = 2.6 - (k % 3) * 0.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ka) * r * 0.62, Math.sin(ka) * r * 0.62);
        ctx.lineTo(Math.cos(ka) * len, Math.sin(ka) * len);
        ctx.stroke();
      }

      // 3. Deep shaded crater bowl core with directional 2.5D depth
      const bowlGrad = ctx.createRadialGradient(-r * 0.18, -r * 0.18, r * 0.08, 0, 0, r * 0.92);
      bowlGrad.addColorStop(0, `rgba(14, 11, 9, ${(0.82 + cr.depth * 0.14).toFixed(2)})`);
      bowlGrad.addColorStop(0.58, 'rgba(34, 27, 21, 0.85)');
      bowlGrad.addColorStop(0.88, 'rgba(66, 56, 46, 0.45)');
      bowlGrad.addColorStop(1, 'rgba(66, 56, 46, 0)');
      ctx.fillStyle = bowlGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fill();

      // 4. Scattered frozen soil clods & frost rim highlight
      ctx.fillStyle = 'rgba(54, 44, 36, 0.78)';
      for (let k = 0; k < 7; k++) {
        const ka = cr.rot + k * 0.9 + 0.3;
        const crDist = r * (1.02 + (k % 2) * 0.22);
        ctx.beginPath();
        ctx.arc(Math.cos(ka) * crDist, Math.sin(ka) * crDist, 1.4 + (k % 3) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(232, 241, 249, 0.44)';
      ctx.beginPath();
      ctx.ellipse(r * 0.24, r * 0.16, r * 0.42, r * 0.24, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 248, 253, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, -0.35, 1.35);
      ctx.stroke();

      ctx.restore();
    }

    // 2. Crisp native-resolution WWII environmental props (sandbags, crates, fences, wrecks)
    for (let i = 0; i < this.mapProps.length; i++) {
      const p = this.mapProps[i];
      if (
        viewBounds &&
        (p.x + 42 < viewBounds.minX ||
          p.x - 42 > viewBounds.maxX ||
          p.y + 42 < viewBounds.minY ||
          p.y - 42 > viewBounds.maxY)
      ) {
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(p.scale * 1.65, p.scale * 1.65);

      // Soft overcast ground shadow
      ctx.fillStyle = 'rgba(24, 30, 36, 0.24)';
      ctx.beginPath();
      ctx.ellipse(2.2, 2.8, 13.5, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();

      if (p.type === 'wood_fence') {
        ctx.strokeStyle = '#5c4b3a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(18, 0);
        ctx.stroke();
        ctx.fillStyle = '#3d3023';
        for (let fx = -16; fx <= 16; fx += 8) {
          ctx.fillRect(fx - 1.3, -2.6, 2.6, 5.2);
        }
        ctx.strokeStyle = 'rgba(238, 246, 252, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-15, -1.1);
        ctx.lineTo(13, -1.1);
        ctx.stroke();
      } else if (p.type === 'abandoned_sandbags' || p.type === 'base_sandbags') {
        const count = p.type === 'base_sandbags' ? 5 : 4;
        for (let b = 0; b < count; b++) {
          const bx = (b - (count - 1) * 0.5) * 6.4;
          const by = Math.abs(b - (count - 1) * 0.5) * 1.8;
          // Soft AO shadow per bag
          ctx.fillStyle = 'rgba(18, 22, 28, 0.32)';
          ctx.beginPath();
          ctx.ellipse(bx + 0.8, by + 1.1, 4.5, 2.7, 0, 0, Math.PI * 2);
          ctx.fill();
          // 3D directional burlap gradient
          const bagGrad = ctx.createLinearGradient(bx, by - 2.6, bx, by + 2.6);
          bagGrad.addColorStop(0, p.type === 'base_sandbags' ? '#aba088' : '#968b76');
          bagGrad.addColorStop(0.6, p.type === 'base_sandbags' ? '#857862' : '#736857');
          bagGrad.addColorStop(1, '#4c4336');
          ctx.fillStyle = bagGrad;
          ctx.strokeStyle = 'rgba(38, 32, 26, 0.72)';
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          ctx.ellipse(bx, by, 4.3, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Burlap seam & snow dusting
          ctx.strokeStyle = 'rgba(54, 46, 38, 0.42)';
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          ctx.moveTo(bx - 2.5, by);
          ctx.lineTo(bx + 2.5, by);
          ctx.stroke();
          ctx.fillStyle = 'rgba(240, 247, 254, 0.58)';
          ctx.beginPath();
          ctx.ellipse(bx - 0.5, by - 0.8, 2.7, 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.type === 'crates' || p.type === 'base_depot') {
        // Wooden Soviet supply crates with plank seams & metal corner straps
        ctx.fillStyle = '#6b583d';
        ctx.strokeStyle = '#282015';
        ctx.lineWidth = 1.0;
        ctx.fillRect(-9, -6, 10, 7);
        ctx.strokeRect(-9, -6, 10, 7);
        // Crate 1 plank lines & batten
        ctx.strokeStyle = '#473927';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-9, -2.5); ctx.lineTo(1, -2.5);
        ctx.moveTo(-9, -6); ctx.lineTo(1, 1);
        ctx.stroke();

        ctx.fillStyle = '#5c4b34';
        ctx.strokeStyle = '#282015';
        ctx.lineWidth = 1.0;
        ctx.fillRect(1, -4, 8, 9);
        ctx.strokeRect(1, -4, 8, 9);
        ctx.strokeStyle = '#423524';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(1, 0.5); ctx.lineTo(9, 0.5);
        ctx.stroke();

        if (p.type === 'base_depot') {
          ctx.fillStyle = '#4f5c44';
          ctx.strokeStyle = '#242b1e';
          ctx.lineWidth = 0.9;
          ctx.fillRect(-8, 2, 9, 5);
          ctx.strokeRect(-8, 2, 9, 5);
          ctx.fillStyle = '#b9994a';
          ctx.fillRect(-5.5, 2, 1.4, 5);
          ctx.fillRect(-2.5, 2, 1.4, 5);
        }
        ctx.fillStyle = 'rgba(238, 245, 252, 0.46)';
        ctx.fillRect(-8, -5.2, 6, 2.8);
      } else if (p.type === 'wreck') {
        ctx.fillStyle = '#3b3632';
        ctx.strokeStyle = '#1e1b19';
        ctx.lineWidth = 1.1;
        ctx.fillRect(-13, -7, 26, 14);
        ctx.strokeRect(-13, -7, 26, 14);
        ctx.fillStyle = '#5a3f2d';
        ctx.fillRect(-8, -4, 11, 8);
        ctx.fillStyle = 'rgba(235, 242, 250, 0.54)';
        ctx.beginPath();
        ctx.ellipse(4, -2, 7, 4, 0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'signpost') {
        ctx.fillStyle = '#473a2d';
        ctx.beginPath();
        ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7c6d56';
        ctx.strokeStyle = '#2c251d';
        ctx.lineWidth = 0.8;
        ctx.fillRect(-1, -1.5, 11, 3.2);
        ctx.strokeRect(-1, -1.5, 11, 3.2);
      } else if (p.type === 'decor_wire') {
        ctx.strokeStyle = 'rgba(98, 106, 112, 0.68)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(-12, -2);
        ctx.lineTo(12, 2);
        ctx.moveTo(-8, 3);
        ctx.lineTo(9, -3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  getLivingDefenders(infantry) {
    return infantry.filter((s) => s && s.alive && !s.isZombie && s.faction === 'soviet' && !s._zsTowerGarrison);
  }

  getDefenderTypeCounts(infantry) {
    let regular = 0;
    let ppsh = 0;
    let dp27 = 0;
    let flamethrower = 0;
    for (const s of infantry) {
      if (!s || !s.alive || s.isZombie || s.faction !== 'soviet' || s._zsTowerGarrison || s._zsMortarInherentCrew) continue;
      if (s.zsUnitType === 'FLAMETHROWER') {
        flamethrower += 1;
      } else if (s.zsUnitType === 'DP27' || s.weaponCfg?.id === 'DP_27' || s.weaponId === 'DP_27') {
        dp27 += 1;
      } else if (s.zsUnitType === 'PPSH' || s.weaponId === 'PPSH_41') {
        ppsh += 1;
      } else {
        regular += 1;
      }
    }
    return { regular, ppsh, dp27, flamethrower, total: regular + ppsh + dp27 + flamethrower };
  }

  getMaxSquad() {
    const effectiveWave = Math.max(this.wave, Math.min(this.maxWaves, this.completedWaves + 1));
    return getMaxSquadForWave(effectiveWave);
  }

  registerZombieDiscovery(zombie) {
    if (!zombie) return false;
    const variantId = zombie.isEnhancedHeavy
      ? 'ENHANCED_HEAVY'
      : (zombie.isEliteArmored
          ? 'ELITE_ARMORED'
          : (zombie.isEnhancedHelmet
              ? 'ENHANCED_HELMET'
              : (zombie.isExplosive
                  ? 'EXPLOSIVE'
                  : (zombie.hasHelmet ? 'STEEL_HELMET' : 'REGULAR'))));
    if (this.discoveredVariants.has(variantId)) return false;
    this.discoveredVariants.add(variantId);

    const catalog = getZombieVariantCatalog();
    const data = catalog[variantId];
    if (!data) return false;

    const entry = {
      variantId,
      data,
      timer: ZOMBIE_DISCOVERY_DURATION,
      duration: ZOMBIE_DISCOVERY_DURATION,
    };
    if (!this.activeDiscoveryPopup) {
      this.activeDiscoveryPopup = entry;
    } else {
      this.discoveryQueue.push(entry);
    }
    return true;
  }

  _spawnFlashGlow(x, y, radius = 120, life = 0.34) {
    if (this.activeFlashGlows.length >= 24) this.activeFlashGlows.shift();
    this.activeFlashGlows.push({ x, y, radius, life, maxLife: life });
  }

  _getFlashGlowCanvas() {
    if (this._flashGlowCanvas) return this._flashGlowCanvas;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255, 224, 150, 0.92)');
      grad.addColorStop(0.35, 'rgba(255, 138, 48, 0.52)');
      grad.addColorStop(1, 'rgba(255, 92, 24, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    }
    this._flashGlowCanvas = c;
    return c;
  }

  _updateFlamethrowers(dt, infantry = [], particles = null) {
    for (let i = 0; i < infantry.length; i++) {
      const s = infantry[i];
      if (!s || !s.alive || s.isZombie || s.faction !== 'soviet' || s.zsUnitType !== 'FLAMETHROWER') continue;
      if (s._zsCarryingCrate || s._zsMortarMoving) {
        s._isFlaming = false;
        continue;
      }
      s._flamePhase = (s._flamePhase || 0) + dt;
      if ((s._flameZoneCooldown || 0) > 0) s._flameZoneCooldown = Math.max(0, s._flameZoneCooldown - dt);

      // Query zombies within 30m (420px) attack range
      const inRange = this.zombies.queryRadius(s.x, s.y, FLAMETHROWER_RANGE_PX);
      if (inRange.length === 0) {
        s._isFlaming = false;
        s.aiState = 'IDLE';
        continue;
      }

      // Prioritize densest zombie cluster inside 30m cone without advancing into danger
      let bestTarget = inRange[0];
      let bestScore = -1;
      for (let a = 0; a < inRange.length; a++) {
        const cand = inRange[a];
        if (!cand.alive) continue;
        const cAng = Math.atan2(cand.y - s.y, cand.x - s.x);
        let clusterCount = 0;
        for (let b = 0; b < inRange.length; b++) {
          const other = inRange[b];
          if (!other.alive) continue;
          const oAng = Math.atan2(other.y - s.y, other.x - s.x);
          let diff = oAng - cAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) <= 0.48) clusterCount += 1;
        }
        if (clusterCount > bestScore) {
          bestScore = clusterCount;
          bestTarget = cand;
        }
      }

      const desiredAngle = Math.atan2(bestTarget.y - s.y, bestTarget.x - s.x);
      let da = desiredAngle - s.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      s.angle += da * Math.min(1, dt * 10);
      s._isFlaming = true;
      s.aiState = 'FIRING';

      // Direct 6 HP/sec flame damage to all zombies in 30m cone
      const directDmg = FLAMETHROWER_DIRECT_DPS * dt;
      for (let k = 0; k < inRange.length; k++) {
        const z = inRange[k];
        if (!z.alive) continue;
        const zAng = Math.atan2(z.y - s.y, z.x - s.x);
        let diff = zAng - s.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= 0.50) {
          z.takeDamage(directDmg, null, z.x, z.y, s.angle, 'flame', null);
        }
      }

      // Create/refresh 5-second ground burn zone (3 HP/sec)
      if ((s._flameZoneCooldown || 0) <= 0) {
        s._flameZoneCooldown = 0.85;
        const gx = s.x + Math.cos(s.angle) * Math.min(FLAMETHROWER_RANGE_PX * 0.72, Math.hypot(bestTarget.x - s.x, bestTarget.y - s.y));
        const gy = s.y + Math.sin(s.angle) * Math.min(FLAMETHROWER_RANGE_PX * 0.72, Math.hypot(bestTarget.x - s.x, bestTarget.y - s.y));
        if (this.burnZones.length >= 30) this.burnZones.shift();
        this.burnZones.push({
          x: gx,
          y: gy,
          radius: 34,
          timer: FLAMETHROWER_BURN_DURATION,
          maxTimer: FLAMETHROWER_BURN_DURATION,
          phase: Math.random() * 6,
        });
        particles?.spawnSmokeCloud?.(gx, gy, 3, 12, 1.5, 0.35, 95);
      }
    }
  }

  _updateBurnZones(dt) {
    for (let i = this.burnZones.length - 1; i >= 0; i--) {
      const bz = this.burnZones[i];
      bz.timer -= dt;
      bz.phase += dt * 11;
      if (bz.timer > 0) {
        const hits = this.zombies.queryRadius(bz.x, bz.y, bz.radius);
        const dmg = FLAMETHROWER_GROUND_DPS * dt;
        for (let k = 0; k < hits.length; k++) {
          const z = hits[k];
          if (z.alive) z.takeDamage(dmg, null, z.x, z.y, 0, 'flame', null);
        }
      } else {
        this.burnZones.splice(i, 1);
        // Purely visual scorch mark (deals zero damage)
        if (this.scorchMarks.length >= 60) this.scorchMarks.shift();
        this.scorchMarks.push({ x: bz.x, y: bz.y, radius: bz.radius * 0.92, rot: Math.random() * Math.PI * 2 });
      }
    }
  }

  _updateMortarTeams(dt, infantry = [], particles = null, sound = null, camera = null) {
    if (!this.mortarTeams || this.mortarTeams.length === 0) return;

    for (let i = 0; i < this.mortarTeams.length; i++) {
      const mt = this.mortarTeams[i];
      if (!mt || mt.destroyed) continue;
      if (mt.fireCooldown > 0) mt.fireCooldown = Math.max(0, mt.fireCooldown - dt);
      if (mt.fireAnimTimer > 0) mt.fireAnimTimer = Math.max(0, mt.fireAnimTimer - dt);

      // Resolve living crew assigned to this mortar
      const crew = [];
      for (let k = 0; k < mt.crewIds.length; k++) {
        const cid = mt.crewIds[k];
        const sol = infantry.find((s) => s && s.id === cid && s.alive && !s.isZombie);
        if (sol) crew.push(sol);
      }

      // If BOTH crew members are dead, recruit up to 2 nearby living allied soldiers to replace them
      if (crew.length === 0) {
        mt.state = 'UNMANNED';
        mt.statusText = 'UNMANNED';
        const candidates = infantry
          .filter(
            (s) =>
              s &&
              s.alive &&
              !s.isZombie &&
              s.faction === 'soviet' &&
              !s._zsTowerGarrison &&
              !s._zsMortarId &&
              !s._zsCarryingCrate &&
              s.zsUnitType !== 'FLAMETHROWER'
          )
          .sort((a, b) => Math.hypot(a.x - mt.x, a.y - mt.y) - Math.hypot(b.x - mt.x, b.y - mt.y));

        const needed = Math.min(2, candidates.length);
        mt.crewIds = [];
        for (let r = 0; r < needed; r++) {
          const rep = candidates[r];
          rep._zsMortarId = mt.id;
          rep._zsMortarRole = r === 0 ? 'GUNNER' : 'LOADER';
          rep._zsMortarSlotOffset = r === 0 ? { dx: -14, dy: 4 } : { dx: 14, dy: 4 };
          rep._zsMortarMoving = true;
          rep._zsMortarStay = true;
          rep._zsOperatingMortar = mt.shellsLeft > 0;
          rep._zsMortarAnimPhase = 0;
          rep._zsMortarRecoil = 0;
          if (r === 1 && mt.shellsLeft <= 0) rep.usingBackupPistol = true;
          mt.crewIds.push(rep.id);
          crew.push(rep);
        }
        if (needed > 0) {
          mt.isReplacementCrew = true;
          mt.accuracyMultiplier = MORTAR_REPLACEMENT_ACCURACY_MULT; // 25% accuracy reduction
        } else {
          continue;
        }
      }

      // Move replacement crew into position & lock operating crew to mortar station
      let readyCrewCount = 0;
      for (let c = 0; c < crew.length; c++) {
        const s = crew[c];
        const off = s._zsMortarSlotOffset || (c === 0 ? { dx: -14, dy: 4 } : { dx: 14, dy: 4 });
        const gx = mt.x + off.dx;
        const gy = mt.y + off.dy;
        const distSlot = Math.hypot(gx - s.x, gy - s.y);
        if (distSlot > 6) {
          s._zsMortarMoving = true;
          const step = Math.min(distSlot, 78 * dt);
          const ang = Math.atan2(gy - s.y, gx - s.x);
          s.x += Math.cos(ang) * step;
          s.y += Math.sin(ang) * step;
          s.angle = ang;
          s._movePhase = (s._movePhase || 0) + dt * 9;
          s.aiState = 'WALKING';
        } else {
          s._zsMortarMoving = false;
          s.x = gx;
          s.y = gy;
          readyCrewCount += 1;
          s._zsMortarRecoil = mt.fireAnimTimer > 0 ? Math.min(1, mt.fireAnimTimer / 0.35) : 0;
          s._zsMortarAnimPhase = (s._zsMortarAnimPhase || 0) + dt * 4.5;
          if (mt.shellsLeft > 0) {
            s._zsOperatingMortar = true;
            s.angle = mt.angle;
          } else {
            // Out of mortar shells: switch to personal weapons (1 Rifle, 1 Pistol) while staying at mortar
            s._zsOperatingMortar = false;
            if (c === 1) s.usingBackupPistol = true;
            else s.usingBackupPistol = false;
          }
        }
      }

      if (mt.shellsLeft <= 0) {
        mt.state = 'OUT_OF_AMMO';
        mt.statusText = 'OUT OF AMMO (DEFENSE)';
        continue;
      }

      if (readyCrewCount === 0) {
        mt.state = 'DEPLOYING';
        mt.statusText = 'CREW MOVING';
        continue;
      }

      // Scan zombies in 20m-600m range (0-20m is strict Dead Zone)
      const allZombies = this.zombies.activeZombies;
      let bestTarget = null;
      let bestDist = Infinity;
      let hasTooClose = false;
      for (let zIdx = 0; zIdx < allZombies.length; zIdx++) {
        const z = allZombies[zIdx];
        if (!z || !z.alive) continue;
        const d = Math.hypot(z.x - mt.x, z.y - mt.y);
        if (d < MORTAR_MIN_RANGE_PX) {
          hasTooClose = true;
          continue;
        }
        if (d <= MORTAR_MAX_RANGE_PX && d < bestDist) {
          bestDist = d;
          bestTarget = z;
        }
      }

      if (!bestTarget) {
        if (hasTooClose) {
          mt.state = 'TARGET_TOO_CLOSE';
          mt.statusText = 'TARGET TOO CLOSE';
        } else {
          mt.state = mt.fireCooldown > 0 ? 'RELOADING' : 'READY';
          mt.statusText = mt.fireCooldown > 0 ? `RELOAD ${Math.ceil(mt.fireCooldown)}S` : 'READY';
        }
        continue;
      }

      mt.angle = Math.atan2(bestTarget.y - mt.y, bestTarget.x - mt.x);
      if (mt.fireCooldown > 0) {
        mt.state = 'RELOADING';
        mt.statusText = `RELOAD ${Math.ceil(mt.fireCooldown)}S`;
        continue;
      }

      // Fire 1 mortar shell (8s cooldown, 5m blast radius, 25% accuracy penalty if replacement crew)
      mt.shellsLeft -= 1;
      mt.fireCooldown = MORTAR_FIRE_INTERVAL;
      mt.fireAnimTimer = 0.65;
      mt.state = 'FIRING';
      mt.statusText = 'FIRING';

      const scatterPx = 18 / (mt.accuracyMultiplier || 1.0);
      const sAng = Math.random() * Math.PI * 2;
      const sRad = Math.random() * scatterPx;
      const tx = bestTarget.x + Math.cos(sAng) * sRad;
      const ty = bestTarget.y + Math.sin(sAng) * sRad;
      this.activeMortarShells.push({
        startX: mt.x,
        startY: mt.y,
        targetX: tx,
        targetY: ty,
        x: mt.x,
        y: mt.y,
        z: 0,
        elapsed: 0,
        flightDuration: 1.1,
      });
      particles?.spawnSmokeCloud?.(mt.x, mt.y, 4, 14, 1.4, 0.4, 140);
      sound?.playCannon?.();
    }
  }

  _updateMortarShells(dt, particles = null, sound = null, camera = null) {
    for (let i = this.activeMortarShells.length - 1; i >= 0; i--) {
      const sh = this.activeMortarShells[i];
      sh.elapsed += dt;
      const t = Math.min(1, sh.elapsed / sh.flightDuration);
      sh.x = sh.startX + (sh.targetX - sh.startX) * t;
      sh.y = sh.startY + (sh.targetY - sh.startY) * t;
      sh.z = Math.sin(t * Math.PI) * 165;
      if (t >= 1) {
        this.activeMortarShells.splice(i, 1);
        const hits = this.zombies.queryRadius(sh.targetX, sh.targetY, MORTAR_BLAST_RADIUS_PX);
        for (let k = 0; k < hits.length; k++) {
          const z = hits[k];
          if (!z.alive) continue;
          const dImpact = Math.hypot(z.x - sh.targetX, z.y - sh.targetY);
          if (dImpact > MORTAR_BLAST_RADIUS_PX) continue;
          const dmg = Math.max(50, 165 * (1 - dImpact / (MORTAR_BLAST_RADIUS_PX * 1.45)));
          z.takeDamage(dmg, particles, z.x, z.y, Math.atan2(z.y - sh.targetY, z.x - sh.targetX), 'he');
        }
        this._stampGroundMark('ARTILLERY', sh.targetX, sh.targetY, 0);
        this._spawnFlashGlow(sh.targetX, sh.targetY, 105, 0.34);
        particles?.spawnSoilExplosion?.(sh.targetX, sh.targetY, 1.0);
        particles?.spawnSmokeCloud?.(sh.targetX, sh.targetY, 12, 34, 3.2, 0.65, 95);
        camera?.addShake?.(4.2);
        sound?.playExplosion?.();
      }
    }
  }

  _notify(msg, dur = 2.6) {
    this.noticeText = msg;
    this.noticeTimer = dur;
  }

  _pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  _segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) => (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
    return (
      ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
      ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
    );
  }

  snapWireStart(x, y, snapRadius = 24) {
    let best = { x, y, snapped: false };
    let bestDist = snapRadius;
    for (const bw of this.barbedWires) {
      if (!bw || bw.destroyed) continue;
      const pts = [
        [bw.x1 ?? (bw.x - Math.cos(bw.angle) * bw.lengthPx * 0.5), bw.y1 ?? (bw.y - Math.sin(bw.angle) * bw.lengthPx * 0.5)],
        [bw.x2 ?? (bw.x + Math.cos(bw.angle) * bw.lengthPx * 0.5), bw.y2 ?? (bw.y + Math.sin(bw.angle) * bw.lengthPx * 0.5)],
      ];
      for (const [ex, ey] of pts) {
        const d = Math.hypot(ex - x, ey - y);
        if (d < bestDist) {
          bestDist = d;
          best = { x: ex, y: ey, snapped: true };
        }
      }
    }
    return best;
  }

  calculateBarbedWireCost(x1, y1, x2, y2) {
    const lenPx = Math.hypot(x2 - x1, y2 - y1);
    const lengthM = Math.max(1, Math.round(lenPx / ZS_PX_PER_METER));
    const cost = Math.max(2, Math.round((lengthM / BARBED_WIRE_LEN_M) * ZS_COSTS.BARBED_WIRE_10M));
    return { lenPx, lengthM, cost };
  }

  _isPointBlockedByObstacle(x, y, pad = 16, infantry = []) {
    for (const t of this.deadTrees) {
      if (Math.hypot(x - t.x, y - t.y) < t.trunkRadius + pad) return true;
    }
    for (const s of infantry) {
      if (s && s.alive && !s.isZombie && Math.hypot(x - s.x, y - s.y) < (s.hitboxRadius || 11.5) + pad) {
        return true;
      }
    }
    return false;
  }

  validatePlacement(tool, x, y, infantry = [], x2 = x, y2 = y) {
    if (tool === 'REGULAR' || tool === 'PPSH' || tool === 'FLAMETHROWER') {
      const isPpsh = tool === 'PPSH';
      const isFlame = tool === 'FLAMETHROWER';
      const cost = isFlame ? FLAMETHROWER_COST : (isPpsh ? ZS_COSTS.PPSH_SOLDIER : ZS_COSTS.REGULAR_SOLDIER);
      const counts = this.getDefenderTypeCounts(infantry);
      if (isFlame && this.wave < FLAMETHROWER_UNLOCK_WAVE) {
        return { ok: false, reason: `UNLOCKS AT WAVE 0${FLAMETHROWER_UNLOCK_WAVE}`, cost };
      }
      if (isFlame && counts.flamethrower >= MAX_FLAMETHROWERS) {
        return { ok: false, reason: `FLAMETHROWER LIMIT (${counts.flamethrower}/${MAX_FLAMETHROWERS})`, cost };
      }
      if (isPpsh && counts.ppsh >= MAX_PPSH_SOLDIERS) {
        return { ok: false, reason: `PPSH-41 LIMIT (${counts.ppsh}/${MAX_PPSH_SOLDIERS})`, cost };
      }
      if (!isPpsh && !isFlame && counts.regular >= MAX_REGULAR_SOLDIERS) {
        return { ok: false, reason: `RIFLEMAN LIMIT (${counts.regular}/${MAX_REGULAR_SOLDIERS})`, cost };
      }
      if (counts.total >= this.getMaxSquad()) {
        return { ok: false, reason: `SQUAD LIMIT (${counts.total}/${this.getMaxSquad()})`, cost };
      }
      if (Math.hypot(x - this.centerX, y - this.centerY) > DEPLOY_RADIUS_PX - 6) return { ok: false, reason: 'OUTSIDE 15M DEPLOY ZONE', cost };
      if (this._isPointBlockedByObstacle(x, y, 10, infantry)) return { ok: false, reason: 'POSITION OCCUPIED', cost };
      if (!this.economy.canAfford(cost)) return { ok: false, reason: `NEED ${cost}G`, cost };
      return { ok: true, reason: '', cost };
    }
    if (tool === 'MORTAR') {
      const mortarCount = this.mortarTeams.filter((m) => !m.destroyed).length;
      if (this.wave < MORTAR_UNLOCK_WAVE) {
        return { ok: false, reason: `UNLOCKS AT WAVE 0${MORTAR_UNLOCK_WAVE}`, cost: MORTAR_TEAM_COST };
      }
      if (mortarCount >= MAX_MORTAR_TEAMS) {
        return { ok: false, reason: `MORTAR LIMIT (${mortarCount}/${MAX_MORTAR_TEAMS})`, cost: MORTAR_TEAM_COST };
      }
      if (Math.hypot(x - this.centerX, y - this.centerY) > DEPLOY_RADIUS_PX - 8) {
        return { ok: false, reason: 'OUTSIDE 15M DEPLOY ZONE', cost: MORTAR_TEAM_COST };
      }
      if (this._isPointBlockedByObstacle(x, y, 16, [])) {
        return { ok: false, reason: 'POSITION BLOCKED', cost: MORTAR_TEAM_COST };
      }
      for (const m of this.mortarTeams) {
        if (!m.destroyed && Math.hypot(m.x - x, m.y - y) < 46) {
          return { ok: false, reason: 'TOO CLOSE TO MORTAR', cost: MORTAR_TEAM_COST };
        }
      }
      if (!this.economy.canAfford(MORTAR_TEAM_COST)) {
        return { ok: false, reason: `NEED ${MORTAR_TEAM_COST}G`, cost: MORTAR_TEAM_COST };
      }
      return { ok: true, reason: '', cost: MORTAR_TEAM_COST };
    }
    if (tool === 'FOXHOLE') {
      if (this.wave < 2) return { ok: false, reason: 'UNLOCKS AT WAVE 02', cost: ZS_COSTS.FOXHOLE };
      if (this._isPointBlockedByObstacle(x, y, 14, [])) return { ok: false, reason: 'BLOCKED BY TREE', cost: ZS_COSTS.FOXHOLE };
      if (!this.economy.canAfford(ZS_COSTS.FOXHOLE)) return { ok: false, reason: `NEED ${ZS_COSTS.FOXHOLE}G`, cost: ZS_COSTS.FOXHOLE };
      return { ok: true, reason: '', cost: ZS_COSTS.FOXHOLE };
    }
    if (tool === 'TRENCH') {
      const lenPx = Math.hypot(x2 - x, y2 - y);
      const lengthM = Math.max(1, Math.round(lenPx / ZS_PX_PER_METER));
      const cost = lengthM * ZS_COSTS.TRENCH_PER_M;
      if (this.wave < 2) return { ok: false, reason: 'UNLOCKS AT WAVE 02', cost, lengthM };
      if (lengthM > 24) return { ok: false, reason: 'MAX 24M', cost, lengthM };
      if (!this.economy.canAfford(cost)) return { ok: false, reason: `NEED ${cost}G`, cost, lengthM };
      return { ok: true, reason: '', cost, lengthM };
    }
    if (tool === 'BARBED_WIRE') {
      const { lenPx, lengthM, cost } = this.calculateBarbedWireCost(x, y, x2, y2);
      if (this.wave < BARBED_WIRE_UNLOCK_WAVE) return { ok: false, reason: `UNLOCKS AT WAVE 0${BARBED_WIRE_UNLOCK_WAVE}`, cost, lengthM };
      if (lenPx < 10) return { ok: false, reason: 'DRAG TO DRAW WIRE', cost: ZS_COSTS.BARBED_WIRE_10M, lengthM: 0 };
      if (lengthM > 40) return { ok: false, reason: 'MAX 40M PER SEGMENT', cost, lengthM };

      // Check dead tree collision along the wire segment
      for (const t of this.deadTrees) {
        if (this._pointToSegmentDist(t.x, t.y, x, y, x2, y2) < t.trunkRadius + 5) {
          return { ok: false, reason: 'BLOCKED BY TREE', cost, lengthM };
        }
      }
      // Check foxhole overlap
      for (const fh of this.foxholes) {
        if (this._pointToSegmentDist(fh.x, fh.y, x, y, x2, y2) < fh.radius + 4) {
          return { ok: false, reason: 'BLOCKED BY FOXHOLE', cost, lengthM };
        }
      }
      // Check trench intersection
      for (const tr of this.trenches) {
        if (tr.destroyed) continue;
        if (
          this._segmentsIntersect(x, y, x2, y2, tr.x1, tr.y1, tr.x2, tr.y2) ||
          this._pointToSegmentDist((x + x2) * 0.5, (y + y2) * 0.5, tr.x1, tr.y1, tr.x2, tr.y2) < 16
        ) {
          return { ok: false, reason: 'BLOCKED BY TRENCH', cost, lengthM };
        }
      }
      // Allow seamless endpoint chaining with existing wire, only block heavy overlap on the same path
      const mx = (x + x2) * 0.5;
      const my = (y + y2) * 0.5;
      for (const bw of this.barbedWires) {
        if (!bw || bw.destroyed) continue;
        const bx1 = bw.x1 ?? (bw.x - Math.cos(bw.angle) * bw.lengthPx * 0.5);
        const by1 = bw.y1 ?? (bw.y - Math.sin(bw.angle) * bw.lengthPx * 0.5);
        const bx2 = bw.x2 ?? (bw.x + Math.cos(bw.angle) * bw.lengthPx * 0.5);
        const by2 = bw.y2 ?? (bw.y + Math.sin(bw.angle) * bw.lengthPx * 0.5);
        if (this._pointToSegmentDist(mx, my, bx1, by1, bx2, by2) < 10) {
          return { ok: false, reason: 'OVERLAPS EXISTING WIRE', cost, lengthM };
        }
      }
      if (!this.economy.canAfford(cost)) return { ok: false, reason: `NEED ${cost}G`, cost, lengthM };
      return { ok: true, reason: '', cost, lengthM };
    }
    if (tool === 'MINEFIELD') {
      const { lenPx, lengthM, points, count, cost } = this.computeMinefieldPoints(x, y, x2, y2);
      if (this.wave < MINE_UNLOCK_WAVE) {
        return { ok: false, reason: `UNLOCKS AT WAVE 0${MINE_UNLOCK_WAVE}`, cost: 0, count: 0, lengthM: 0, points: [] };
      }
      if (lenPx < 10 || count <= 0) {
        return { ok: false, reason: 'DRAG TO LAY MINES', cost: 0, count: 0, lengthM: 0, points: [] };
      }
      if (count > 30) {
        return { ok: false, reason: 'MAX 30 MINES PER LINE', cost, count, lengthM, points };
      }
      const W = CONFIG.WORLD.WIDTH;
      const H = CONFIG.WORLD.HEIGHT;
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        if (pt.x < 30 || pt.x > W - 30 || pt.y < 30 || pt.y > H - 30) {
          return { ok: false, reason: 'OUT OF BOUNDS', cost, count, lengthM, points };
        }
        if (this._isPointBlockedByObstacle(pt.x, pt.y, 10, [])) {
          return { ok: false, reason: 'BLOCKED BY OBSTACLE', cost, count, lengthM, points };
        }
        for (const m of this.mines) {
          if (!m.triggered && Math.hypot(m.x - pt.x, m.y - pt.y) < 20) {
            return { ok: false, reason: 'OVERLAPS EXISTING MINE', cost, count, lengthM, points };
          }
        }
      }
      if (!this.economy.canAfford(cost)) {
        const short = Math.max(1, cost - this.economy.gold);
        return { ok: false, reason: `NEED ${cost}G (SHORT ${short}G)`, cost, count, lengthM, points };
      }
      return { ok: true, reason: '', cost, count, lengthM, points };
    }
    if (tool === 'WATCHTOWER') {
      if (this.wave < WATCHTOWER_UNLOCK_WAVE) {
        return { ok: false, reason: `UNLOCKS AT WAVE 0${WATCHTOWER_UNLOCK_WAVE}`, cost: WATCHTOWER_COST };
      }
      if (this.watchtowers.filter((w) => !w.destroyed).length >= MAX_WATCHTOWERS) {
        return { ok: false, reason: `WATCHTOWER LIMIT (${MAX_WATCHTOWERS}/${MAX_WATCHTOWERS})`, cost: WATCHTOWER_COST };
      }
      if (this._isPointBlockedByObstacle(x, y, 24, [])) {
        return { ok: false, reason: 'BLOCKED BY TREE', cost: WATCHTOWER_COST };
      }
      for (const wt of this.watchtowers) {
        if (!wt.destroyed && Math.hypot(wt.x - x, wt.y - y) < 62) {
          return { ok: false, reason: 'TOO CLOSE TO TOWER', cost: WATCHTOWER_COST };
        }
      }
      if (!this.economy.canAfford(WATCHTOWER_COST)) {
        return { ok: false, reason: `NEED ${WATCHTOWER_COST}G`, cost: WATCHTOWER_COST };
      }
      return { ok: true, reason: '', cost: WATCHTOWER_COST };
    }
    return { ok: true, reason: '', cost: 0 };
  }

  hireSoldier(type, x, y, infantry) {
    const check = this.validatePlacement(type, x, y, infantry);
    if (!check.ok) {
      this._notify(check.reason);
      return null;
    }
    const isPpsh = type === 'PPSH';
    const isFlame = type === 'FLAMETHROWER';
    if (!this.economy.spend(check.cost)) {
      this._notify(`NEED ${check.cost} GOLD`);
      return null;
    }
    const sol = new GermanSoldier(this._nextSoldierId++, x, y, -Math.PI / 2, {
      faction: 'soviet',
      uniformStyle: 'infantry',
      weaponId: isPpsh ? 'PPSH_41' : 'MOSIN_1891_30',
      combatEnabled: true,
    });
    sol.wavesSurvived = 0;
    sol.hasSurvivorGrenade = false;
    sol.snowLevel = 0;
    sol.zsUnitType = isFlame ? 'FLAMETHROWER' : (isPpsh ? 'PPSH' : 'REGULAR');
    sol.zsRank = isFlame ? 'FLAMETHROWER' : (isPpsh ? 'PPSH' : 'RIFLEMAN');
    if (isFlame) sol.moveSpeed = 76;
    sol._zsPromoChecked = false;
    sol.grenadesLeft = SOLDIER_INITIAL_GRENADES;
    sol._zsMode = true;
    sol._zsTrenchSlot = null;
    sol._isFlaming = false;
    sol._flamePhase = 0;
    sol._flameZoneCooldown = 0;
    infantry.push(sol);
    this._trenchAssignDirty = true;
    const afterCounts = this.getDefenderTypeCounts(infantry);
    if (isFlame && afterCounts.flamethrower >= MAX_FLAMETHROWERS) {
      if (this.buildTool === 'FLAMETHROWER') this.buildTool = null;
      this._notify(`FLAMETHROWER LIMIT REACHED (${afterCounts.flamethrower}/${MAX_FLAMETHROWERS})`);
    } else if (isPpsh && afterCounts.ppsh >= MAX_PPSH_SOLDIERS) {
      if (this.buildTool === 'PPSH') this.buildTool = null;
      this._notify(`PPSH-41 LIMIT REACHED (${afterCounts.ppsh}/${MAX_PPSH_SOLDIERS})`);
    } else if (!isPpsh && !isFlame && afterCounts.regular >= MAX_REGULAR_SOLDIERS) {
      if (this.buildTool === 'REGULAR') this.buildTool = null;
      this._notify(`RIFLEMAN LIMIT REACHED (${afterCounts.regular}/${MAX_REGULAR_SOLDIERS})`);
    } else {
      const label = isFlame ? 'FLAMETHROWER' : (isPpsh ? 'PPSH-41' : 'REGULAR');
      this._notify(`${label} DEPLOYED (-${check.cost}G)`);
    }
    sol._zsChristmasChecked = false;
    if (isChristmasSeason() && this.wave >= CHRISTMAS_CANDY_UNLOCK_WAVE && !isFlame) {
      sol._zsChristmasChecked = true;
      const roll = sol._zsChristmasRollOverride !== undefined ? sol._zsChristmasRollOverride : Math.random();
      if (roll < CHRISTMAS_CANDY_CHANCE) {
        this._promoteToChristmasCandySoldier(sol);
      }
    }
    return sol;
  }

  _triggerChristmasCandyBanner() {
    if (this._shownChristmasPopup) return false;
    this._shownChristmasPopup = true;
    this.specialWaveBanner = {
      wave: this.wave,
      kicker: 'CHRISTMAS SPECIAL • WAVE 02+',
      title: 'Ho Ho Ho Mery Christmas!',
      subtitle: 'Soldier with candy cannon!',
      timer: 4.5,
      duration: 4.5,
    };
    return true;
  }

  _promoteToChristmasCandySoldier(s) {
    if (!s || !s.alive || s.isZombie || s.zsUnitType === 'CHRISTMAS_CANDY') return false;
    s.zsUnitType = 'CHRISTMAS_CANDY';
    s.zsRank = 'SANTA ELITE';
    s._zsChristmasChecked = true;
    s._zsPromoChecked = true;
    s.scale = (s.scale || CONFIG.TANK.SCALE || 1.0) * 2.0;
    s.hitboxRadius = 11.5 * s.scale;
    s.maxHp = CHRISTMAS_CANDY_HP;
    s.hp = CHRISTMAS_CANDY_HP;
    s.usingBackupPistol = false;
    s._zsCandyCooldown = 0;
    // Free any trench slot: Christmas Candy soldier does not need trenches
    if (s._zsTrenchSlot) {
      s._zsTrenchSlot.occupantId = null;
      s._zsTrenchSlot = null;
    }
    s.inTrench = false;
    this._trenchAssignDirty = true;
    this._triggerChristmasCandyBanner();
    this._notify('HO HO HO! CHRISTMAS CANDY-CANNON SOLDIER!', 4.0);
    return true;
  }

  _rollChristmasCandySoldiers(infantry = []) {
    if (!isChristmasSeason() || this.wave < CHRISTMAS_CANDY_UNLOCK_WAVE) return 0;
    this._christmasRolledWave = this.wave;
    if (!Array.isArray(infantry) || infantry.length === 0) return 0;
    let promoted = 0;
    for (let i = 0; i < infantry.length; i++) {
      const s = infantry[i];
      if (!s || !s.alive || s.isZombie || s.faction !== 'soviet') continue;
      if (s._zsTowerGarrison || s._zsMortarInherentCrew || s.zsUnitType === 'CHRISTMAS_CANDY') continue;
      if (s._zsChristmasChecked) continue;
      s._zsChristmasChecked = true;
      const roll = s._zsChristmasRollOverride !== undefined ? s._zsChristmasRollOverride : Math.random();
      if (roll < CHRISTMAS_CANDY_CHANCE) {
        if (this._promoteToChristmasCandySoldier(s)) promoted += 1;
      }
    }
    return promoted;
  }

  _updateChristmasCandySoldiers(dt, infantry = [], particles = null, sound = null) {
    for (let i = 0; i < infantry.length; i++) {
      const s = infantry[i];
      if (!s || !s.alive || s.isZombie || s.faction !== 'soviet' || s.zsUnitType !== 'CHRISTMAS_CANDY') continue;
      if ((s._zsRadioTimer || 0) > 0) {
        s._zsRadioTimer = Math.max(0, s._zsRadioTimer - dt);
      }
      if ((s._zsCandyCooldown || 0) > 0) {
        s._zsCandyCooldown = Math.max(0, s._zsCandyCooldown - dt);
      }
      if (s._zsCarryingCrate || s._zsMortarMoving) continue;

      const inRange = this.zombies.queryRadius(s.x, s.y, CHRISTMAS_CANDY_RANGE_PX);
      let bestTarget = null;
      let bestDistSq = Infinity;
      for (let k = 0; k < inRange.length; k++) {
        const z = inRange[k];
        if (!z || !z.alive) continue;
        const dSq = (z.x - s.x) ** 2 + (z.y - s.y) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestTarget = z;
        }
      }
      if (!bestTarget) {
        s.aiState = 'IDLE';
        continue;
      }

      const desiredAngle = Math.atan2(bestTarget.y - s.y, bestTarget.x - s.x);
      let da = desiredAngle - s.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      s.angle += da * Math.min(1, dt * 10);
      s.aiState = 'FIRING';

      if ((s._zsCandyCooldown || 0) <= 0) {
        s._zsCandyCooldown = CHRISTMAS_CANDY_FIRE_INTERVAL;
        const muzzleX = s.x + Math.cos(s.angle) * 20;
        const muzzleY = s.y + Math.sin(s.angle) * 20;

        const volleyRoll = s._zsVolleyRollOverride !== undefined ? s._zsVolleyRollOverride : Math.random();
        if (volleyRoll < CHRISTMAS_VOLLEY_CHANCE) {
          // 25% chance: fire 5-round Candy Beam Volley (2x normal damage, seeks 5 random targets in firing direction)
          const forwardPool = [];
          const fallbackPool = [];
          for (let k = 0; k < inRange.length; k++) {
            const z = inRange[k];
            if (!z || !z.alive) continue;
            fallbackPool.push(z);
            let zDiff = Math.atan2(z.y - s.y, z.x - s.x) - s.angle;
            while (zDiff > Math.PI) zDiff -= Math.PI * 2;
            while (zDiff < -Math.PI) zDiff += Math.PI * 2;
            if (Math.abs(zDiff) <= Math.PI * 0.55) {
              forwardPool.push(z);
            }
          }
          const pool = forwardPool.length > 0 ? forwardPool : fallbackPool;
          // Shuffle copy to pick up to 5 random targets in direction
          const shuffled = pool.slice();
          for (let k = shuffled.length - 1; k > 0; k--) {
            const j = Math.floor(Math.random() * (k + 1));
            const tmp = shuffled[k];
            shuffled[k] = shuffled[j];
            shuffled[j] = tmp;
          }
          for (let b = 0; b < CHRISTMAS_VOLLEY_COUNT; b++) {
            const tgt = shuffled[b % shuffled.length] || bestTarget;
            this.activeCandyCanes.push({
              x: muzzleX,
              y: muzzleY,
              targetRef: tgt,
              targetX: tgt.x,
              targetY: tgt.y,
              speed: 860,
              spin: b * 0.8,
              damageMult: CHRISTMAS_VOLLEY_DAMAGE_MULT,
              isVolley: true,
              trail: [{ x: muzzleX, y: muzzleY, age: 0, maxAge: 0.50 }],
              smokeTimer: 0,
            });
          }
          particles?.spawnSmokeCloud?.(muzzleX, muzzleY, 12, 32, 2.8, 0.55, 85);
          this._notify('HO HO HO! 5-BEAM CANDY VOLLEY (2X DMG)!', 2.8);
        } else {
          this.activeCandyCanes.push({
            x: muzzleX,
            y: muzzleY,
            targetRef: bestTarget,
            targetX: bestTarget.x,
            targetY: bestTarget.y,
            speed: 780,
            spin: 0,
            damageMult: 1.0,
            isVolley: false,
            trail: [{ x: muzzleX, y: muzzleY, age: 0, maxAge: 0.45 }],
            smokeTimer: 0,
          });
          particles?.spawnSmokeCloud?.(muzzleX, muzzleY, 5, 16, 1.8, 0.35, 85);
        }
        sound?.playCannon?.();

        const reindeerRoll = s._zsReindeerRollOverride !== undefined ? s._zsReindeerRollOverride : Math.random();
        if (reindeerRoll < CHRISTMAS_REINDEER_CHANCE) {
          this._spawnReindeerSquad(s);
        }
      }
    }
  }

  _spawnReindeerSquad(soldier) {
    if (!soldier) return false;
    soldier._zsRadioTimer = 2.4;
    this._notify('HO HO HO! REINDEER GIFT STRIKE INBOUND!', 3.5);

    const W = CONFIG.WORLD.WIDTH;
    const H = CONFIG.WORLD.HEIGHT;
    const coneAngle = soldier.angle;
    const fx = Math.cos(coneAngle);
    const fy = Math.sin(coneAngle);
    const px = -fy;
    const py = fx;

    const GIFT_PALETTES = [
      { box: '#dc2626', ribbon: '#fde047' },
      { box: '#16a34a', ribbon: '#f8fafc' },
      { box: '#2563eb', ribbon: '#f5c842' },
      { box: '#db2777', ribbon: '#fef08a' },
      { box: '#eab308', ribbon: '#dc2626' },
    ];

    for (let i = 0; i < CHRISTMAS_REINDEER_COUNT; i++) {
      // Disordered curved arc entering from map edge, sweeping across the soldier's front cone
      const laneOffset = (i - 2) * 145 + (Math.random() - 0.5) * 110;
      const crossDir = i % 2 === 0 ? 1 : -1;
      const forwardDist = 260 + Math.random() * 680;
      const passX = soldier.x + fx * forwardDist + px * laneOffset * 0.45;
      const passY = soldier.y + fy * forwardDist + py * laneOffset * 0.45;

      const flyAngle = coneAngle + crossDir * (0.65 + Math.random() * 0.55);
      const ux = Math.cos(flyAngle);
      const uy = Math.sin(flyAngle);
      const edgeDist = Math.max(W, H) * 0.72 + Math.random() * 240;

      this.activeReindeer.push({
        x: passX - ux * edgeDist,
        y: passY - uy * edgeDist,
        baseVx: ux * (380 + Math.random() * 75),
        baseVy: uy * (380 + Math.random() * 75),
        perpX: -uy,
        perpY: ux,
        arcAmp: (110 + Math.random() * 90) * (i % 2 === 0 ? 1 : -1),
        arcFreq: 2.1 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        gallopPhase: Math.random() * Math.PI * 2,
        delay: i * 0.18 + Math.random() * 0.12,
        dropCooldown: 0.12,
        coneOriginX: soldier.x,
        coneOriginY: soldier.y,
        coneAngle,
        coneRange: CHRISTMAS_CANDY_RANGE_PX,
        coneHalfAng: CHRISTMAS_REINDEER_CONE_HALF_ANG,
        palette: GIFT_PALETTES[i % GIFT_PALETTES.length],
        hasRudolphNose: i === 0,
      });
    }
    return true;
  }

  _updateReindeerAndGifts(dt, particles = null, sound = null, camera = null) {
    const W = CONFIG.WORLD.WIDTH;
    const H = CONFIG.WORLD.HEIGHT;

    for (let i = this.activeReindeer.length - 1; i >= 0; i--) {
      const rd = this.activeReindeer[i];
      if (rd.delay > 0) {
        rd.delay -= dt;
        continue;
      }
      rd.phase += dt * rd.arcFreq;
      rd.gallopPhase += dt * 16;
      const curveVel = Math.cos(rd.phase) * rd.arcAmp;
      const vx = rd.baseVx + rd.perpX * curveVel;
      const vy = rd.baseVy + rd.perpY * curveVel;
      rd.x += vx * dt;
      rd.y += vy * dt;
      rd.angle = Math.atan2(vy, vx);

      // Check if reindeer is inside the soldier's conical sky zone
      const dx = rd.x - rd.coneOriginX;
      const dy = rd.y - rd.coneOriginY;
      const dist = Math.hypot(dx, dy);
      let angDiff = Math.atan2(dy, dx) - rd.coneAngle;
      while (angDiff > Math.PI) angDiff -= Math.PI * 2;
      while (angDiff < -Math.PI) angDiff += Math.PI * 2;
      const inCone = dist <= rd.coneRange && Math.abs(angDiff) <= rd.coneHalfAng;

      if (inCone) {
        rd.dropCooldown -= dt;
        if (rd.dropCooldown <= 0) {
          rd.dropCooldown = 0.42;
          this.activeGiftBombs.push({
            x: rd.x,
            y: rd.y,
            z: 125,
            vz: -165,
            vx: vx * 0.14,
            vy: vy * 0.14,
            spin: Math.random() * Math.PI * 2,
            palette: rd.palette,
          });
        }
      }

      if (rd.x < -220 || rd.x > W + 220 || rd.y < -220 || rd.y > H + 220) {
        this.activeReindeer.splice(i, 1);
      }
    }

    for (let i = this.activeGiftBombs.length - 1; i >= 0; i--) {
      const gb = this.activeGiftBombs[i];
      gb.vz -= 220 * dt;
      gb.x += gb.vx * dt;
      gb.y += gb.vy * dt;
      gb.z += gb.vz * dt;
      gb.spin += dt * 7.5;

      if (gb.z <= 0) {
        this.activeGiftBombs.splice(i, 1);
        const hits = this.zombies.queryRadius(gb.x, gb.y, CHRISTMAS_GIFT_BLAST_RADIUS_PX);
        for (let k = 0; k < hits.length; k++) {
          const z = hits[k];
          if (!z || !z.alive) continue;
          const dImpact = Math.hypot(z.x - gb.x, z.y - gb.y);
          if (dImpact > CHRISTMAS_GIFT_BLAST_RADIUS_PX) continue;
          const dmg = computeArtilleryHEDamage(dImpact, CHRISTMAS_GIFT_BLAST_RADIUS_PX) * CHRISTMAS_GIFT_DAMAGE_MULT;
          z.takeDamage(dmg, particles, z.x, z.y, Math.atan2(z.y - gb.y, z.x - gb.x), 'he');
        }
        this._stampGroundMark('ARTILLERY', gb.x, gb.y, 0, 3.0);
        this._spawnFlashGlow(gb.x, gb.y, 190, 0.50);
        particles?.spawnSoilExplosion?.(gb.x, gb.y, 1.85);
        particles?.spawnSmokeCloud?.(gb.x, gb.y, 26, 75, 4.6, 0.85, 58);
        camera?.addShake?.(5.8);
        sound?.playExplosion?.();
      }
    }
  }

  _updateCandyCanes(dt, particles = null, sound = null, camera = null) {
    for (let i = this.activeCandyCanes.length - 1; i >= 0; i--) {
      const cc = this.activeCandyCanes[i];
      if (cc.targetRef && cc.targetRef.alive) {
        cc.targetX = cc.targetRef.x;
        cc.targetY = cc.targetRef.y;
      }
      const dx = cc.targetX - cc.x;
      const dy = cc.targetY - cc.y;
      const dist = Math.hypot(dx, dy);
      const step = cc.speed * dt;
      cc.spin += dt * 14;
      if (cc.trail) {
        for (let t = cc.trail.length - 1; t >= 0; t--) {
          cc.trail[t].age += dt;
          if (cc.trail[t].age >= cc.trail[t].maxAge) cc.trail.splice(t, 1);
        }
        cc.trail.push({ x: cc.x, y: cc.y, age: 0, maxAge: 0.45 });
        if (cc.trail.length > 26) cc.trail.shift();
      }
      cc.smokeTimer = (cc.smokeTimer || 0) - dt;
      if (cc.smokeTimer <= 0) {
        cc.smokeTimer = 0.025;
        particles?.spawnSmokeCloud?.(cc.x, cc.y, 3, 12, 1.6, 0.42, 95);
      }
      if (dist <= step + 8) {
        this.activeCandyCanes.splice(i, 1);
        const ix = cc.targetX;
        const iy = cc.targetY;
        const hits = this.zombies.queryRadius(ix, iy, CHRISTMAS_CANDY_BLAST_RADIUS_PX);
        for (let k = 0; k < hits.length; k++) {
          const z = hits[k];
          if (!z || !z.alive) continue;
          const dImpact = Math.hypot(z.x - ix, z.y - iy);
          if (dImpact > CHRISTMAS_CANDY_BLAST_RADIUS_PX) continue;
          const dmg = computeArtilleryHEDamage(dImpact, CHRISTMAS_CANDY_BLAST_RADIUS_PX) * (cc.damageMult || 1.0);
          z.takeDamage(dmg, particles, z.x, z.y, Math.atan2(z.y - iy, z.x - ix), 'he');
        }
        this._stampGroundMark('GRENADE', ix, iy, 0, 2.0);
        this._spawnFlashGlow(ix, iy, 155, 0.45);
        particles?.spawnSoilExplosion?.(ix, iy, 1.35);
        particles?.spawnSmokeCloud?.(ix, iy, 18, 52, 3.8, 0.78, 58);
        camera?.addShake?.(4.5);
        sound?.playExplosion?.();
      } else {
        cc.x += (dx / dist) * step;
        cc.y += (dy / dist) * step;
      }
    }
  }

  placeMortarTeam(x, y, infantry = []) {
    const chk = this.validatePlacement('MORTAR', x, y, infantry);
    if (!chk.ok) {
      this._notify(chk.reason);
      return null;
    }
    if (!this.economy.spend(MORTAR_TEAM_COST)) {
      this._notify(`NEED ${MORTAR_TEAM_COST} GOLD`);
      return null;
    }
    const mtId = `mt_${this._nextStructId++}`;
    const solA = new GermanSoldier(this._nextSoldierId++, x - 14, y + 4, -Math.PI / 2, {
      faction: 'soviet',
      uniformStyle: 'infantry',
      weaponId: 'MOSIN_1891_30',
      combatEnabled: true,
    });
    const solB = new GermanSoldier(this._nextSoldierId++, x + 14, y + 4, -Math.PI / 2, {
      faction: 'soviet',
      uniformStyle: 'infantry',
      weaponId: 'MOSIN_1891_30',
      combatEnabled: true,
    });
    for (const [idx, s] of [[0, solA], [1, solB]]) {
      s.wavesSurvived = 0;
      s.hasSurvivorGrenade = false;
      s.snowLevel = 0;
      s.zsUnitType = 'REGULAR';
      s.zsRank = idx === 0 ? 'MORTAR GUNNER' : 'MORTAR LOADER';
      s._zsPromoChecked = true;
      s.grenadesLeft = 0;
      s._zsMode = true;
      s._zsMortarId = mtId;
      s._zsMortarRole = idx === 0 ? 'GUNNER' : 'LOADER';
      s._zsMortarInherentCrew = true;
      s._zsOperatingMortar = true;
      s._zsMortarStay = true;
      s._zsMortarSlotOffset = idx === 0 ? { dx: -14, dy: 4 } : { dx: 14, dy: 4 };
      s._zsMortarAnimPhase = 0;
      s._zsMortarRecoil = 0;
      if (idx === 1) {
        s.usingBackupPistol = true;
      }
      infantry.push(s);
    }
    const mt = {
      id: mtId,
      x,
      y,
      angle: -Math.PI / 2,
      shellsLeft: MORTAR_INITIAL_SHELLS,
      maxShells: MORTAR_INITIAL_SHELLS,
      fireCooldown: 0,
      fireAnimTimer: 0,
      state: 'READY',
      statusText: 'READY',
      isReplacementCrew: false,
      accuracyMultiplier: 1.0,
      crewIds: [solA.id, solB.id],
      destroyed: false,
    };
    this.mortarTeams.push(mt);
    const activeCount = this.mortarTeams.filter((m) => !m.destroyed).length;
    if (activeCount >= MAX_MORTAR_TEAMS && this.buildTool === 'MORTAR') {
      this.buildTool = null;
    }
    this._notify(`MORTAR TEAM DEPLOYED (${activeCount}/${MAX_MORTAR_TEAMS}) (-${MORTAR_TEAM_COST}G)`);
    return mt;
  }

  placeFoxhole(x, y) {
    if (this.wave < 2) {
      this._notify('FORTIFICATIONS UNLOCK AT WAVE 02');
      return null;
    }
    if (!this.economy.spend(ZS_COSTS.FOXHOLE)) {
      this._notify(`NEED ${ZS_COSTS.FOXHOLE} GOLD`);
      return null;
    }
    const fh = { id: `fh_${this._nextStructId++}`, x, y, radius: 18 };
    this.foxholes.push(fh);
    this._notify(`FOXHOLE BUILT (-${ZS_COSTS.FOXHOLE}G)`);
    return fh;
  }

  placeWatchtower(x, y, infantry = null) {
    const chk = this.validatePlacement('WATCHTOWER', x, y, []);
    if (!chk.ok) {
      this._notify(chk.reason);
      return null;
    }
    if (!this.economy.spend(WATCHTOWER_COST)) {
      this._notify(`NEED ${WATCHTOWER_COST} GOLD`);
      return null;
    }
    const wtId = `wt_${this._nextStructId++}`;
    const slotOffsets = [
      { dx: -10, dy: -8, unitType: 'REGULAR' },
      { dx: 10, dy: -8, unitType: 'REGULAR' },
      { dx: 0, dy: 9, unitType: 'PPSH' },
    ];
    const wt = {
      id: wtId,
      x,
      y,
      radius: 24,
      hp: WATCHTOWER_MAX_HP,
      maxHp: WATCHTOWER_MAX_HP,
      _isWatchtower: true,
      lastAttackedTimer: 0,
      destroyed: false,
      garrisonIds: [],
      slots: slotOffsets.map((o, idx) => ({
        id: `${wtId}_s${idx}`,
        towerId: wtId,
        dx: o.dx,
        dy: o.dy,
        unitType: o.unitType,
        occupantId: null,
      })),
    };

    // Automatically garrison 2 Rifleman + 1 PPSh-41 (fixed structure garrison, excluded from player deploy limits)
    if (Array.isArray(infantry)) {
      for (const sl of wt.slots) {
        const isPpsh = sl.unitType === 'PPSH';
        const sol = new GermanSoldier(this._nextSoldierId++, wt.x + sl.dx, wt.y + sl.dy, -Math.PI / 2, {
          faction: 'soviet',
          uniformStyle: 'infantry',
          weaponId: isPpsh ? 'PPSH_41' : 'MOSIN_1891_30',
          combatEnabled: true,
        });
        sol.zsUnitType = sl.unitType;
        sol.zsRank = isPpsh ? 'PPSH-41' : 'RIFLEMAN';
        sol.wavesSurvived = 0;
        sol.grenadesLeft = 0;
        sol._zsMode = true;
        sol._zsTowerGarrison = true;
        sol._zsWatchtowerId = wt.id;
        sol._zsWatchtowerSlot = sl;
        sol._zsClimbing = false;
        sol._zsClimbPhase = 'STATIONED';
        sol._zsTowerZ = 24;
        sl.occupantId = sol.id;
        wt.garrisonIds.push(sol.id);
        infantry.push(sol);
      }
    }

    this.watchtowers.push(wt);
    const activeCount = this.watchtowers.filter((w) => !w.destroyed).length;
    this._notify(`COMBAT WATCHTOWER BUILT (${activeCount}/${MAX_WATCHTOWERS}) — 2 RIFLE + 1 PPSH GARRISONED`);
    return wt;
  }

  findWatchtowerAt(x, y, radiusPad = 28, includeDestroyed = false) {
    for (const wt of this.watchtowers) {
      if (!wt) continue;
      if (!includeDestroyed && wt.destroyed) continue;
      if (Math.hypot(wt.x - x, wt.y - y) <= radiusPad) return wt;
    }
    return null;
  }

  // Legacy manual board/unboard disabled: Watchtowers use fixed 3-soldier garrison
  assignSoldierToWatchtower() {
    return false;
  }

  unboardWatchtowerSoldier() {
    return false;
  }

  destroyWatchtower(tower, infantry = []) {
    if (!tower || tower.destroyed) return false;
    tower.hp = 0;
    tower.destroyed = true;
    for (const sl of tower.slots) {
      if (sl.occupantId !== null) {
        const idx = infantry.findIndex((sol) => sol && sol.id === sl.occupantId);
        if (idx !== -1) {
          const s = infantry[idx];
          s.state = 'DEAD';
          s.hp = 0;
          s._combatTarget = null;
          s._zsWatchtowerId = null;
          s._zsWatchtowerSlot = null;
          s._zsClimbing = false;
          s._zsClimbPhase = null;
          s._zsTowerZ = 0;
          infantry.splice(idx, 1);
        }
        sl.occupantId = null;
      }
    }
    this._notify('WATCHTOWER DESTROYED — GARRISON LOST!', 3.6);
    return true;
  }

  _updateWatchtowers(dt, infantry) {
    const aliveById = new Map();
    for (const s of infantry) {
      if (s && s.alive && !s.isZombie && s.faction === 'soviet') aliveById.set(s.id, s);
    }
    for (const wt of this.watchtowers) {
      if (!wt || wt.destroyed) continue;
      if (wt.lastAttackedTimer > 0) {
        wt.lastAttackedTimer = Math.max(0, wt.lastAttackedTimer - dt);
      }
      if (wt.hp <= 0) {
        this.destroyWatchtower(wt, infantry);
        continue;
      }
      for (const sl of wt.slots) {
        if (sl.occupantId === null) continue;
        const s = aliveById.get(sl.occupantId);
        if (!s || s._zsWatchtowerId !== wt.id) {
          sl.occupantId = null;
          continue;
        }
        s.x = wt.x + sl.dx;
        s.y = wt.y + sl.dy;
        s._zsTowerZ = 24;
        s._zsClimbing = false;
        s._zsClimbPhase = 'STATIONED';
      }
    }
  }

  placeTrench(x1, y1, x2, y2) {
    if (this.wave < 2) {
      this._notify('FORTIFICATIONS UNLOCK AT WAVE 02');
      return null;
    }
    const lenPx = Math.hypot(x2 - x1, y2 - y1);
    const lengthM = Math.max(1, Math.round(lenPx / ZS_PX_PER_METER));
    if (lengthM > 24) {
      this._notify('MAX TRENCH LENGTH IS 24M');
      return null;
    }
    const cost = lengthM * ZS_COSTS.TRENCH_PER_M;
    if (!this.economy.spend(cost)) {
      this._notify(`NEED ${cost} GOLD FOR ${lengthM}M TRENCH`);
      return null;
    }
    const trId = `tr_${this._nextStructId++}`;
    const slotSpacing = 28;
    const numSlots = Math.max(1, Math.floor(lenPx / slotSpacing));
    const slots = [];
    for (let i = 0; i < numSlots; i++) {
      const t = numSlots === 1 ? 0.5 : (i + 0.5) / numSlots;
      const sx = x1 + (x2 - x1) * t;
      const sy = y1 + (y2 - y1) * t;
      if (Math.hypot(sx - this.centerX, sy - this.centerY) <= BASE_RADIUS_PX - 12) {
        slots.push({
          id: `${trId}_s${i}`,
          trenchId: trId,
          x: sx,
          y: sy,
          occupantId: null,
        });
      }
    }
    const tr = { id: trId, x1, y1, x2, y2, lengthM, width: 22, destroyed: false, slots };
    this.trenches.push(tr);
    this._trenchAssignDirty = true;
    this._notify(`TRENCH DUG: ${lengthM}M (-${cost}G)`);
    return tr;
  }

  destroyTrench(trench, infantry = []) {
    if (!trench || trench.destroyed) return false;
    trench.destroyed = true;
    for (const slot of trench.slots || []) {
      slot.occupantId = null;
    }
    for (const s of infantry) {
      if (s && s._zsTrenchSlot && s._zsTrenchSlot.trenchId === trench.id) {
        s._zsTrenchSlot = null;
        s.inTrench = false;
      }
    }
    this._trenchAssignDirty = true;
    return true;
  }

  _syncTrenchOccupation(infantry) {
    const defenders = this.getLivingDefenders(infantry);
    const aliveById = new Map();
    for (const s of defenders) aliveById.set(s.id, s);

    // 1. Release slots from dead soldiers or destroyed trenches
    const freeSlots = [];
    for (const tr of this.trenches) {
      if (!tr || tr.destroyed) {
        for (const slot of tr?.slots || []) slot.occupantId = null;
        continue;
      }
      for (const slot of tr.slots || []) {
        if (slot.occupantId !== null) {
          const occ = aliveById.get(slot.occupantId);
          if (!occ || occ._zsTrenchSlot !== slot) {
            slot.occupantId = null;
          }
        }
        if (slot.occupantId === null) {
          freeSlots.push(slot);
        }
      }
    }

    // Clear stale slot refs on defenders whose trench was destroyed
    for (const s of defenders) {
      if (s._zsTrenchSlot) {
        const tr = this.trenches.find((t) => t.id === s._zsTrenchSlot.trenchId);
        if (!tr || tr.destroyed) {
          s._zsTrenchSlot = null;
          s.inTrench = false;
        }
      }
    }

    if (freeSlots.length === 0) return;

    // 2. Assign nearest free trench slot to each unassigned defender (Christmas Candy soldiers skip trenches)
    for (const s of defenders) {
      if (s._zsTrenchSlot || s.zsUnitType === 'CHRISTMAS_CANDY') continue;
      let bestIdx = -1;
      let bestDistSq = Infinity;
      for (let i = 0; i < freeSlots.length; i++) {
        const slot = freeSlots[i];
        const dSq = (slot.x - s.x) ** 2 + (slot.y - s.y) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1) {
        const chosen = freeSlots.splice(bestIdx, 1)[0];
        chosen.occupantId = s.id;
        s._zsTrenchSlot = chosen;
      }
    }
  }

  placeBarbedWireLine(x1, y1, x2, y2) {
    const chk = this.validatePlacement('BARBED_WIRE', x1, y1, [], x2, y2);
    if (!chk.ok) {
      this._notify(chk.reason);
      return null;
    }
    if (!this.economy.spend(chk.cost)) {
      this._notify(`NEED ${chk.cost} GOLD FOR ${chk.lengthM}M WIRE`);
      return null;
    }
    const lenPx = Math.hypot(x2 - x1, y2 - y1);
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const bw = {
      id: `bw_${this._nextStructId++}`,
      x1,
      y1,
      x2,
      y2,
      x: (x1 + x2) * 0.5,
      y: (y1 + y2) * 0.5,
      angle,
      lengthPx: lenPx,
      lengthM: chk.lengthM,
    };
    this.barbedWires.push(bw);
    this._notify(`BARBED WIRE BUILT: ${chk.lengthM}M (-${chk.cost}G)`);
    return bw;
  }

  placeBarbedWire(x, y, angle = 0) {
    const half = BARBED_WIRE_LEN_PX * 0.5;
    const x1 = x - Math.cos(angle) * half;
    const y1 = y - Math.sin(angle) * half;
    const x2 = x + Math.cos(angle) * half;
    const y2 = y + Math.sin(angle) * half;
    return this.placeBarbedWireLine(x1, y1, x2, y2);
  }

  computeMinefieldPoints(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenPx = Math.hypot(dx, dy);
    const lengthM = Math.round(lenPx / ZS_PX_PER_METER);
    if (lenPx < 10) {
      return { lenPx, lengthM: 0, points: [], count: 0, cost: 0 };
    }
    const ux = dx / lenPx;
    const uy = dy / lenPx;
    const steps = Math.floor(lenPx / MINE_SPACING_PX);
    const points = [];
    for (let i = 0; i <= steps; i++) {
      points.push({
        x: x1 + ux * i * MINE_SPACING_PX,
        y: y1 + uy * i * MINE_SPACING_PX,
      });
    }
    const count = points.length;
    return { lenPx, lengthM, points, count, cost: count * MINE_COST };
  }

  placeMinefieldLine(x1, y1, x2, y2) {
    const chk = this.validatePlacement('MINEFIELD', x1, y1, [], x2, y2);
    if (!chk.ok) {
      if (chk.reason) this._notify(chk.reason);
      return null;
    }
    if (!this.economy.spend(chk.cost)) {
      const short = Math.max(1, chk.cost - this.economy.gold);
      this._notify(`NEED ${chk.cost}G (SHORT ${short}G)`);
      return null;
    }
    const created = [];
    for (const pt of chk.points) {
      const mine = {
        id: `mine_${this._nextStructId++}`,
        x: pt.x,
        y: pt.y,
        radius: MINE_TRIGGER_RADIUS_PX,
        blastRadius: MINE_BLAST_RADIUS_PX,
        triggered: false,
      };
      this.mines.push(mine);
      created.push(mine);
    }
    this._notify(`MINEFIELD LAID: ${created.length} MINES (-${chk.cost}G)`);
    return created;
  }

  _updateMines(particles = null, sound = null, camera = null) {
    if (!this.mines || this.mines.length === 0) return;
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (!m || m.triggered) {
        this.mines.splice(i, 1);
        continue;
      }
      const triggerHits = this.zombies.queryRadius(m.x, m.y, m.radius);
      let hasAliveTrigger = false;
      for (let t = 0; t < triggerHits.length; t++) {
        if (triggerHits[t] && triggerHits[t].alive) {
          hasAliveTrigger = true;
          break;
        }
      }
      if (!hasAliveTrigger) continue;

      // Single-use detonation: mark & remove before applying splash damage
      m.triggered = true;
      this.mines.splice(i, 1);

      const blastHits = this.zombies.queryRadius(m.x, m.y, m.blastRadius);
      for (let k = 0; k < blastHits.length; k++) {
        const z = blastHits[k];
        if (!z || !z.alive) continue;
        const dImpact = Math.hypot(z.x - m.x, z.y - m.y);
        if (dImpact > m.blastRadius) continue;
        const dmg = computeArtilleryHEDamage(dImpact, m.blastRadius) * MINE_DAMAGE_MULT;
        z.takeDamage(dmg, particles, z.x, z.y, Math.atan2(z.y - m.y, z.x - m.x), 'he');
      }

      this._stampGroundMark('GRENADE', m.x, m.y, 0);
      this._spawnFlashGlow(m.x, m.y, 95, 0.30);
      particles?.spawnSoilExplosion?.(m.x, m.y, 0.95);
      particles?.spawnSmokeCloud?.(m.x, m.y, 12, 34, 2.8, 0.65, 72);
      camera?.addShake?.(3.5);
      sound?.playExplosion?.();
    }
  }

  computeAirSupportParams(startX, startY, endX, endY) {
    const W = CONFIG.WORLD.WIDTH;
    const H = CONFIG.WORLD.HEIGHT;
    const sx = Math.max(0, Math.min(W, startX));
    const sy = Math.max(0, Math.min(H, startY));
    const ex = Math.max(0, Math.min(W, endX));
    const ey = Math.max(0, Math.min(H, endY));
    const dx = ex - sx;
    const dy = ey - sy;
    const dragLen = Math.hypot(dx, dy);
    const angle = dragLen > 1e-4 ? Math.atan2(dy, dx) : 0;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const px = -uy;
    const py = ux;
    // No 100m cap: strafe length & lateral dispersion scale directly with drag length
    const strafeLen = Math.max(85, dragLen);
    const dispersionPx = Math.max(7, Math.min(110, 7 + dragLen * 0.13));
    return {
      valid: dragLen >= AIR_SUPPORT_MIN_DRAG_PX,
      startX: sx,
      startY: sy,
      endX: ex,
      endY: ey,
      dragLen,
      angle,
      ux,
      uy,
      px,
      py,
      strafeLen,
      dispersionPx,
      halfStreamSep: AIR_SUPPORT_TWIN_OFFSET_PX * 0.5, // exact 5m base separation (70px total)
    };
  }

  triggerAirSupport(startX, startY, endX, endY) {
    if (this.wave < AIR_SUPPORT_UNLOCK_WAVE) {
      this._notify(`AIR SUPPORT UNLOCKS AT WAVE 0${AIR_SUPPORT_UNLOCK_WAVE}`);
      return false;
    }
    if (this.airSupportCooldown > 0) {
      this._notify(`AIR SUPPORT COOLDOWN: ${this.airSupportCooldown.toFixed(1)}S`);
      return false;
    }
    const params = this.computeAirSupportParams(startX, startY, endX, endY);
    if (!params.valid) {
      this._notify('DRAG LONGER TO SET AIR SUPPORT VECTOR');
      return false;
    }

    this.airSupportCooldown = AIR_SUPPORT_COOLDOWN_SEC;

    // Schedule exact 50 rounds distributed equally (25 + 25) along the two parallel 5m streams, fired FORWARD ahead of aircraft nose
    const leadAheadPx = 210;
    const rounds = [];
    for (let i = 0; i < AIR_SUPPORT_TOTAL_ROUNDS; i++) {
      const streamSide = i % 2 === 0 ? -1 : 1;
      const t = i / (AIR_SUPPORT_TOTAL_ROUNDS - 1);
      const alongBase = t * params.strafeLen;
      const jitterAlong = (Math.random() - 0.5) * 2 * (params.dispersionPx * 0.45);
      const jitterLat = (Math.random() - 0.5) * 2 * params.dispersionPx;
      const along = alongBase + jitterAlong;
      const lat = streamSide * params.halfStreamSep + jitterLat;
      rounds.push({
        t,
        streamSide,
        alongTrigger: alongBase - leadAheadPx,
        hitX: params.startX + params.ux * along + params.px * lat,
        hitY: params.startY + params.uy * along + params.py * lat,
        fired: false,
      });
    }

    // Spawn outside map bounds, fly straight along (ux, uy) through target corridor, and exit outside map bounds
    const offMapSpan = Math.max(1850, Math.hypot(CONFIG.WORLD.WIDTH, CONFIG.WORLD.HEIGHT) * 0.56);
    const acStartX = params.startX - params.ux * offMapSpan;
    const acStartY = params.startY - params.uy * offMapSpan;
    const acEndX = params.startX + params.ux * (params.strafeLen + offMapSpan);
    const acEndY = params.startY + params.uy * (params.strafeLen + offMapSpan);

    this.activeAirSupports.push({
      id: `airsup_${this._nextStructId++}`,
      params,
      rounds,
      tracers: [],
      aircraft: {
        active: true,
        x: acStartX,
        y: acStartY,
        endX: acEndX,
        endY: acEndY,
        angle: params.angle,
        speed: 780,
        propPhase: 0,
      },
      impactRadius: Math.max(18, 16 + params.dispersionPx * 0.14),
      audioTick: 0,
    });

    this._notify('CLOSE AIR SUPPORT INBOUND — 50-ROUND TWIN STRAFE!', 3.8);
    return true;
  }

  _updateAirSupports(dt, particles, sound, camera) {
    if (!this.activeAirSupports || this.activeAirSupports.length === 0) return;
    for (let idx = this.activeAirSupports.length - 1; idx >= 0; idx--) {
      const run = this.activeAirSupports[idx];
      const ac = run.aircraft;
      const p = run.params;

      if (ac.active) {
        ac.propPhase += dt * 42;
        const dx = ac.endX - ac.x;
        const dy = ac.endY - ac.y;
        const rem = Math.hypot(dx, dy);
        const step = ac.speed * dt;
        if (rem <= step) {
          ac.x = ac.endX;
          ac.y = ac.endY;
          ac.active = false;
        } else {
          ac.x += (dx / rem) * step;
          ac.y += (dy / rem) * step;
        }

        const alongNow = (ac.x - p.startX) * p.ux + (ac.y - p.startY) * p.uy;
        let firedThisTick = false;
        for (const r of run.rounds) {
          if (r.fired) continue;
          if (alongNow >= r.alongTrigger) {
            r.fired = true;
            firedThisTick = true;
            // Forward tracer visual from aircraft nose/wing-root guns to impact point ahead
            const gunX = ac.x + p.ux * 22 + p.px * (r.streamSide * 16);
            const gunY = ac.y + p.uy * 22 + p.py * (r.streamSide * 16);
            run.tracers.push({ x1: gunX, y1: gunY, x2: r.hitX, y2: r.hitY, life: 0.14 });
            this._stampGroundMark('AIR_SUPPORT', r.hitX, r.hitY, p.angle);
            particles?.spawnSmokeCloud?.(r.hitX, r.hitY, 2, 10, 1.2, 0.35, 175);
            particles?.spawnSpark?.(r.hitX, r.hitY, p.angle, 2);

            // Instant-kill damage to zombies only (never allied soldiers)
            const hits = this.zombies.queryRadius(r.hitX, r.hitY, run.impactRadius);
            for (const z of hits) {
              if (!z.alive) continue;
              z.takeDamage(9999, particles, r.hitX, r.hitY, p.angle, 'air_support', { isAirSupport: true });
            }
          }
        }
        if (firedThisTick && run.audioTick <= 0) {
          run.audioTick = 0.09;
          sound?.playMG?.('coax');
        }
        if (run.audioTick > 0) run.audioTick = Math.max(0, run.audioTick - dt);
      }

      for (let t = run.tracers.length - 1; t >= 0; t--) {
        run.tracers[t].life -= dt;
        if (run.tracers[t].life <= 0) run.tracers.splice(t, 1);
      }

      if (!ac.active && run.tracers.length === 0 && run.rounds.every((r) => r.fired)) {
        this.activeAirSupports.splice(idx, 1);
      }
    }
  }

  _stampGroundMark(kind, x, y, angle = 0, markScale = 1.0) {
    this.groundMarks.push({ kind, x, y, angle, markScale });
    if (this.groundMarks.length > 800) {
      this.groundMarks.shift();
    }
    const canvas = this._groundCanvas;
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const gctx = canvas.getContext('2d');
    if (!gctx) return;

    const scale = canvas.width / CONFIG.WORLD.WIDTH;
    const gx = x * scale;
    const gy = y * scale;

    gctx.save();
    gctx.translate(gx, gy);
    if (kind === 'ARTILLERY') {
      const r = 22 * scale * markScale;
      gctx.rotate((x * 0.13 + y * 0.07) % (Math.PI * 2));
      const grad = gctx.createRadialGradient(0, 0, r * 0.18, 0, 0, r * 1.4);
      grad.addColorStop(0, 'rgba(22, 18, 15, 0.92)');
      grad.addColorStop(0.45, 'rgba(58, 46, 36, 0.85)');
      grad.addColorStop(0.78, 'rgba(84, 70, 56, 0.55)');
      grad.addColorStop(1, 'rgba(84, 70, 56, 0)');
      gctx.fillStyle = grad;
      gctx.beginPath();
      gctx.ellipse(0, 0, r * 1.4, r * 1.18, 0, 0, Math.PI * 2);
      gctx.fill();
      gctx.fillStyle = 'rgba(26, 22, 18, 0.88)';
      gctx.beginPath();
      gctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      gctx.fill();
    } else if (kind === 'GRENADE') {
      const r = 12.5 * scale * markScale;
      const grad = gctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.25);
      grad.addColorStop(0, 'rgba(24, 20, 18, 0.88)');
      grad.addColorStop(0.55, 'rgba(56, 46, 38, 0.65)');
      grad.addColorStop(1, 'rgba(56, 46, 38, 0)');
      gctx.fillStyle = grad;
      gctx.beginPath();
      gctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
      gctx.fill();
      // Radial scorch streaks from grenade fragments
      gctx.strokeStyle = 'rgba(34, 28, 24, 0.62)';
      gctx.lineWidth = Math.max(0.8, 1.2 * scale);
      gctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + (x % 0.7);
        gctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
        gctx.lineTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1);
      }
      gctx.stroke();
    } else if (kind === 'AIR_SUPPORT') {
      gctx.rotate(angle);
      const len = 11 * scale;
      const wid = Math.max(1.2, 2.4 * scale);
      gctx.fillStyle = 'rgba(30, 25, 21, 0.84)';
      gctx.beginPath();
      gctx.ellipse(0, 0, len * 0.55, wid * 0.65, 0, 0, Math.PI * 2);
      gctx.fill();
      gctx.fillStyle = 'rgba(72, 58, 45, 0.65)';
      gctx.beginPath();
      gctx.arc(len * 0.35, 0, wid * 0.75, 0, Math.PI * 2);
      gctx.fill();
    }
    gctx.restore();
  }

  buyArtilleryUpgrade() {
    if (this.wave < ARTILLERY_UPGRADE_UNLOCK_WAVE) {
      this._notify(`ARTILLERY UPGRADE UNLOCKS AT WAVE 0${ARTILLERY_UPGRADE_UNLOCK_WAVE}`);
      return false;
    }
    if (this.artilleryUpgraded) {
      this._notify('ARTILLERY ALREADY UPGRADED');
      return false;
    }
    if (!this.economy.spend(ARTILLERY_UPGRADE_COST)) {
      this._notify(`NEED ${ARTILLERY_UPGRADE_COST} GOLD TO UPGRADE ARTILLERY`);
      return false;
    }
    this.artilleryUpgraded = true;
    this._notify('ARTILLERY UPGRADED: 3-ZONE TRIANGULAR BARRAGE!', 4.2);
    return true;
  }

  getArtilleryStrikeCircles(x, y) {
    if (!this.artilleryUpgraded) {
      return [{ x, y, radius: ARTILLERY_RADIUS_PX, zoneIndex: 0 }];
    }
    const offset = ARTILLERY_RADIUS_PX * 0.72;
    const angles = [-Math.PI / 2, -Math.PI / 2 + (2 * Math.PI) / 3, -Math.PI / 2 + (4 * Math.PI) / 3];
    return angles.map((ang, zoneIndex) => ({
      x: x + Math.cos(ang) * offset,
      y: y + Math.sin(ang) * offset,
      radius: ARTILLERY_RADIUS_PX,
      zoneIndex,
    }));
  }

  computeKatyushaParams(startX, startY, endX, endY) {
    const sx = Number(startX) || 0;
    const sy = Number(startY) || 0;
    const ex = Number(endX) || 0;
    const ey = Number(endY) || 0;
    const dx = ex - sx;
    const dy = ey - sy;
    const dragLen = Math.hypot(dx, dy);
    const angle = dragLen > 1e-4 ? Math.atan2(dy, dx) : 0;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const px = -uy;
    const py = ux;
    const corridorLen = Math.max(95, dragLen);
    const widthPx = Math.max(85, Math.min(190, 85 + dragLen * 0.16));
    return {
      valid: dragLen >= KATYUSHA_MIN_DRAG_PX,
      startX: sx,
      startY: sy,
      endX: ex,
      endY: ey,
      dragLen,
      angle,
      ux,
      uy,
      px,
      py,
      corridorLen,
      widthPx,
    };
  }

  _acquireKatyushaRocket() {
    for (let i = 0; i < this._katyushaRocketPool.length; i++) {
      const r = this._katyushaRocketPool[i];
      if (!r.active) {
        r.active = true;
        return r;
      }
    }
    return null;
  }

  triggerKatyusha(startX, startY, endX, endY) {
    if (this.wave < KATYUSHA_UNLOCK_WAVE) {
      this._notify(`KATYUSHA UNLOCKS AT WAVE 0${KATYUSHA_UNLOCK_WAVE}`);
      return false;
    }
    if (this.katyushaCooldown > 0) {
      this._notify(`KATYUSHA COOLDOWN: ${this.katyushaCooldown.toFixed(1)}S`);
      return false;
    }
    const params = this.computeKatyushaParams(startX, startY, endX, endY);
    if (!params.valid) {
      this._notify('DRAG LONGER TO SET KATYUSHA BARRAGE');
      return false;
    }

    this.katyushaCooldown = KATYUSHA_COOLDOWN_SEC;
    const offMapSpan = Math.max(1650, Math.hypot(CONFIG.WORLD.WIDTH, CONFIG.WORLD.HEIGHT) * 0.42);
    const rockets = [];
    for (let i = 0; i < KATYUSHA_TOTAL_ROCKETS; i++) {
      const along = (i / (KATYUSHA_TOTAL_ROCKETS - 1)) * params.corridorLen + (Math.random() - 0.5) * 32;
      const lat = (Math.random() - 0.5) * params.widthPx;
      const tx = params.startX + params.ux * along + params.px * lat;
      const ty = params.startY + params.uy * along + params.py * lat;
      const sx = tx - params.ux * offMapSpan + params.px * ((Math.random() - 0.5) * 140);
      const sy = ty - params.uy * offMapSpan + params.py * ((Math.random() - 0.5) * 140);
      const r = this._acquireKatyushaRocket();
      if (r) {
        r.projId = `kat_${this._nextStructId++}_${i}`;
        r.delay = i * 0.055;
        r.launched = false;
        r.startX = sx;
        r.startY = sy;
        r.x = sx;
        r.y = sy;
        r.targetX = tx;
        r.targetY = ty;
        r.elapsed = 0;
        r.flightDuration = 0.68 + Math.random() * 0.14;
        r.angle = Math.atan2(ty - sy, tx - sx);
        r.blastRadius = 78;
        rockets.push(r);
      }
    }

    this.activeKatyushas.push({
      id: `katyusha_${this._nextStructId++}`,
      params,
      rockets,
      soundTick: 0,
    });
    this._notify('KATYUSHA ROCKET BARRAGE INBOUND — 20 ROCKETS!', 3.8);
    return true;
  }

  _updateKatyushas(dt, particles, sound, camera) {
    if (!this.activeKatyushas || this.activeKatyushas.length === 0) return;
    for (let idx = this.activeKatyushas.length - 1; idx >= 0; idx--) {
      const salvo = this.activeKatyushas[idx];
      if (salvo.soundTick > 0) salvo.soundTick = Math.max(0, salvo.soundTick - dt);
      let anyActive = false;
      for (let i = 0; i < salvo.rockets.length; i++) {
        const r = salvo.rockets[i];
        if (!r.active) continue;
        anyActive = true;
        if (!r.launched) {
          r.delay -= dt;
          if (r.delay <= 0) {
            r.launched = true;
            if (salvo.soundTick <= 0) {
              salvo.soundTick = 0.18;
              sound?.playCannon?.();
            }
          }
          continue;
        }
        r.elapsed += dt;
        const t = Math.min(1, r.elapsed / r.flightDuration);
        r.x = r.startX + (r.targetX - r.startX) * t;
        r.y = r.startY + (r.targetY - r.startY) * t;
        if (t >= 1) {
          r.active = false;
          // Detonate: high HE damage equivalent to artillery on zombies only, no allied damage, no gore
          const hits = this.zombies.queryRadius(r.targetX, r.targetY, r.blastRadius);
          for (const z of hits) {
            if (!z.alive) continue;
            const dImpact = Math.hypot(z.x - r.targetX, z.y - r.targetY);
            if (dImpact > r.blastRadius) continue;
            const dmg = Math.max(55, 165 * (1 - dImpact / (r.blastRadius * 1.45)));
            z.takeDamage(dmg, null, z.x, z.y, r.angle, 'he', { projectileId: r.projId });
          }
          this._stampGroundMark('ARTILLERY', r.targetX, r.targetY, r.angle);
          this._spawnFlashGlow(r.targetX, r.targetY, 115, 0.32);
          particles?.spawnSoilExplosion?.(r.targetX, r.targetY, 0.9);
          particles?.spawnSmokeCloud?.(r.targetX, r.targetY, 10, 30, 2.8, 0.55, 185);
          if (salvo.soundTick <= 0) {
            salvo.soundTick = 0.14;
            camera?.addShake?.(3.2);
            sound?.playExplosion?.();
          }
        }
      }
      if (!anyActive) {
        this.activeKatyushas.splice(idx, 1);
      }
    }
  }

  triggerArtilleryStrike(x, y, particles, sound, camera) {
    if (this.wave < 3) {
      this._notify('ARTILLERY UNLOCKS AT WAVE 03');
      return false;
    }
    if (this.artilleryUsesLeft <= 0 || this.artilleryCooldown > 0) {
      this._notify(this.artilleryCooldown > 0 ? `ARTILLERY COOLDOWN: ${this.artilleryCooldown.toFixed(1)}S` : 'NO SUPPORT AVAILABLE');
      return false;
    }
    this.artilleryUsesLeft -= 1;
    this.artilleryCooldown = 10.0;

    const circles = this.getArtilleryStrikeCircles(x, y);
    const barrageHitZones = this.artilleryUpgraded ? new Map() : null;
    for (let cIdx = 0; cIdx < circles.length; cIdx++) {
      const c = circles[cIdx];
      // Schedule 5 staggered HE shells inside exact 10m radius of each strike circle
      for (let i = 0; i < 5; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = i === 0 ? 0 : Math.sqrt(Math.random()) * (ARTILLERY_RADIUS_PX * 0.65);
        this._pendingBarrages.push({
          delay: 0.3 + i * 0.22 + cIdx * 0.08,
          x: c.x + Math.cos(ang) * rad,
          y: c.y + Math.sin(ang) * rad,
          centerX: c.x,
          centerY: c.y,
          zoneIndex: cIdx,
          barrageHitZones,
        });
      }
    }
    this._notify(
      this.artilleryUpgraded
        ? 'UPGRADED TRI-ZONE ARTILLERY BARRAGE INBOUND!'
        : 'ARTILLERY BARRAGE INBOUND (10M RADIUS)'
    );
    return true;
  }

  /**
   * Autonomous per-soldier grenade skill (unlocks at Wave 3).
   * Each allied living soldier independently rolls a 20% chance when off cooldown and a valid zombie is in range.
   */
  trySoldierGrenadeThrow(soldier, rollOverride = null) {
    if (this.wave < 3) return null;
    if (!soldier || !soldier.alive || soldier.isZombie || soldier.faction !== 'soviet') return null;
    if (soldier._zsCarryingCrate) return null;
    if ((soldier.grenadesLeft ?? 0) <= 0) return null;
    if ((soldier._zsGrenadeCooldown || 0) > 0) return null;

    // Find a valid zombie target within throwing range (55..260px)
    const candidates = this.zombies.queryRadius(soldier.x, soldier.y, 260);
    let target = null;
    let bestDist = Infinity;
    for (const z of candidates) {
      if (!z.alive) continue;
      const d = Math.hypot(z.x - soldier.x, z.y - soldier.y);
      if (d >= 55 && d <= 260 && d < bestDist) {
        bestDist = d;
        target = z;
      }
    }
    if (!target) return null;

    // Exactly 20% probability per skill activation check
    const roll = rollOverride !== null ? rollOverride : Math.random();
    if (roll >= SOLDIER_GRENADE_CHANCE) return null;

    // Lead target slightly and launch parabolic grenade
    const flightDuration = Math.max(0.45, Math.min(0.95, bestDist / 260));
    const tx = target.x + (target.vx || 0) * flightDuration * 0.45;
    const ty = target.y + (target.vy || 0) * flightDuration * 0.45;

    soldier.grenadesLeft = Math.max(0, (soldier.grenadesLeft ?? 0) - 1);
    soldier._zsGrenadeCooldown = SOLDIER_GRENADE_COOLDOWN;
    soldier._zsThrowAnimTimer = 0.42;
    soldier.angle = Math.atan2(ty - soldier.y, tx - soldier.x);

    const g = {
      id: `zg_${this._nextStructId++}`,
      ownerId: soldier.id,
      startX: soldier.x,
      startY: soldier.y,
      targetX: tx,
      targetY: ty,
      x: soldier.x,
      y: soldier.y,
      z: 6,
      elapsed: 0,
      flightDuration,
      fuseTimer: 0.45,
      landed: false,
      blastRadius: GRENADE_BLAST_RADIUS_PX,
    };
    this.activeGrenades.push(g);
    return g;
  }

  triggerSurvivorGrenade(x, y, infantry, particles, sound) {
    const eligible = this.getLivingDefenders(infantry).find((s) => s.hasSurvivorGrenade);
    if (!eligible) {
      this._notify('REQUIRES A SOLDIER SURVIVING 3+ WAVES');
      return false;
    }
    if (this.grenadeCooldown > 0) {
      this._notify(`GRENADE COOLDOWN: ${this.grenadeCooldown.toFixed(1)}S`);
      return false;
    }
    this.grenadeCooldown = 8.0;
    const hitZombies = this.zombies.queryRadius(x, y, 130);
    for (const z of hitZombies) {
      const d = Math.hypot(z.x - x, z.y - y);
      const dmg = Math.max(25, 115 * (1 - d / 145));
      z.takeDamage(dmg, particles, z.x, z.y, Math.atan2(z.y - y, z.x - x), 'he');
    }
    particles?.spawnSoilExplosion?.(x, y, 1.1);
    particles?.spawnSmokeCloud?.(x, y, 16, 46, 3.5, 0.72, 65);
    sound?.playCannon?.();
    this._notify('SURVIVOR GRENADE DETONATED');
    return true;
  }

  toggleDeployZone() {
    this.showDeployZone = !this.showDeployZone;
    this._notify(`DEPLOY ZONE: ${this.showDeployZone ? 'VISIBLE (15M)' : 'HIDDEN (15M ACTIVE)'}`, 2.0);
    return this.showDeployZone;
  }

  getGrenadeCrateCost() {
    return getGrenadeCrateCostForWave(this.wave);
  }

  // Separate Grenade Crate retired: grenades are bundled into Supply Drop (120G)
  resupplyGrenades() {
    return false;
  }

  resupplyAmmo(infantry) {
    return this._requestSupplyAirdrop(infantry, 'AMMO');
  }

  _isForwardDropPointValid(x, y) {
    const W = CONFIG.WORLD.WIDTH;
    const H = CONFIG.WORLD.HEIGHT;
    if (x < 180 || x > W - 180 || y < 180 || y > H - 180) return false;
    if (Math.hypot(x - this.centerX, y - this.centerY) <= DEPLOY_RADIUS_PX + 24) return false;
    for (const c of this.craters) {
      if (Math.hypot(x - c.x, y - c.y) < c.radius + 16) return false;
    }
    for (const t of this.deadTrees) {
      if (Math.hypot(x - t.x, y - t.y) < t.trunkRadius + 24) return false;
    }
    for (const wt of this.watchtowers) {
      if (!wt.destroyed && Math.hypot(x - wt.x, y - wt.y) < wt.radius + 26) return false;
    }
    for (const fh of this.foxholes) {
      if (Math.hypot(x - fh.x, y - fh.y) < fh.radius + 16) return false;
    }
    for (const tr of this.trenches) {
      if (!tr.destroyed && this._pointToSegmentDist(x, y, tr.x1, tr.y1, tr.x2, tr.y2) < 26) return false;
    }
    for (const bw of this.barbedWires) {
      if (bw.destroyed) continue;
      const bx1 = bw.x1 ?? (bw.x - Math.cos(bw.angle) * bw.lengthPx * 0.5);
      const by1 = bw.y1 ?? (bw.y - Math.sin(bw.angle) * bw.lengthPx * 0.5);
      const bx2 = bw.x2 ?? (bw.x + Math.cos(bw.angle) * bw.lengthPx * 0.5);
      const by2 = bw.y2 ?? (bw.y + Math.sin(bw.angle) * bw.lengthPx * 0.5);
      if (this._pointToSegmentDist(x, y, bx1, by1, bx2, by2) < 24) return false;
    }
    for (const p of this.mapProps) {
      if (Math.hypot(x - p.x, y - p.y) < 26) return false;
    }
    return true;
  }

  _findValidForwardDropPoint() {
    for (let attempt = 0; attempt < 80; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = FORWARD_DROP_MIN_PX + Math.random() * (FORWARD_DROP_MAX_PX - FORWARD_DROP_MIN_PX);
      const x = this.centerX + Math.cos(ang) * dist;
      const y = this.centerY + Math.sin(ang) * dist;
      if (this._isForwardDropPointValid(x, y)) {
        return { x, y };
      }
    }
    const fallbackDist = DEPLOY_RADIUS_PX + FORWARD_DROP_OFFSET_M * ZS_PX_PER_METER;
    return { x: this.centerX + fallbackDist, y: this.centerY };
  }

  _requestSupplyAirdrop(infantry, crateType = 'AMMO') {
    const living = this.getLivingDefenders(infantry);
    if (living.length === 0) {
      this._notify('NO LIVING SOLDIERS TO RESUPPLY');
      return false;
    }
    if (
      this.airdrop &&
      this.airdrop.state !== AIRDROP_STATE.IDLE &&
      this.airdrop.state !== AIRDROP_STATE.DELIVERED
    ) {
      this._notify('SUPPLY AIRDROP ALREADY IN PROGRESS');
      return false;
    }
    const cost = ZS_COSTS.AMMO_RESUPPLY;
    if (!this.economy.spend(cost)) {
      this._notify(`INSUFFICIENT GOLD (NEED ${cost}G)`);
      return false;
    }

    // Forward supply drop ~100m outside the 15m deploy zone on valid, accessible terrain
    const { x: dropX, y: dropY } = this._findValidForwardDropPoint();

    // Petlyakov Pe-2 flight corridor crossing the full map from outside bounds directly over (dropX, dropY)
    const flightAng = (Math.random() - 0.5) * 0.7 - 0.35;
    const halfSpan = Math.max(1850, Math.hypot(CONFIG.WORLD.WIDTH, CONFIG.WORLD.HEIGHT) * 0.56);
    const startX = dropX - Math.cos(flightAng) * halfSpan;
    const startY = dropY - Math.sin(flightAng) * halfSpan;
    const endX = dropX + Math.cos(flightAng) * halfSpan;
    const endY = dropY + Math.sin(flightAng) * halfSpan;

    this.airdrop = {
      id: `airdrop_${this._nextStructId++}`,
      crateType,
      state: AIRDROP_STATE.AIRCRAFT_INCOMING,
      dropX,
      dropY,
      rallyX: this.centerX,
      rallyY: this.centerY,
      aircraft: {
        model: 'PE-2',
        active: true,
        x: startX,
        y: startY,
        endX,
        endY,
        angle: flightAng,
        speed: 420,
        dropped: false,
        propPhase: 0,
      },
      crate: {
        active: false,
        x: dropX,
        y: dropY,
        z: 165,
        fallSpeed: 48,
        swayPhase: 0,
        chuteOpen: false,
        chuteLanded: false,
      },
      carrierIds: [],
      initialDistancePx: Math.max(1, Math.hypot(dropX - this.centerX, dropY - this.centerY) - DEPLOY_RADIUS_PX),
      insufficientNotified: false,
      transportNotified: false,
      escortCount: 0,
      roundsDelivered: 0,
      grenadesDelivered: 0,
    };

    this._notify(`PE-2 SUPPLY AIRCRAFT INBOUND — AMMO + GRENADE SUPPLIES (-${cost}G)`, 4.2);
    return true;
  }

  _clearLogisticsSoldierState(defenders, keepDelivering = false) {
    for (const s of defenders) {
      s._zsCarryingCrate = false;
      s._zsLogisticsGoal = null;
      s._zsEscortPriorityPos = null;
      if (!keepDelivering || s._zsLogisticsState !== LOGISTICS_STATE.DELIVERING) {
        s._zsLogisticsState = LOGISTICS_STATE.COMBAT;
      }
    }
  }

  _completeAirdropDelivery(ad, cr, carriers, defenders, allInfantry = defenders) {
    if (!ad || !cr || !cr.active || ad.state === AIRDROP_STATE.DELIVERED) return;

    // Trigger brief crate-put-down Delivering transition before restoring gun & normal combat
    for (const c of carriers) {
      c._zsLogisticsState = LOGISTICS_STATE.DELIVERING;
      c._zsDeliverAnimTimer = 0.45;
    }

    let roundsAdded = 0;
    const resupplyTargets = Array.isArray(allInfantry)
      ? allInfantry.filter((s) => s && s.alive && !s.isZombie && s.faction === 'soviet')
      : defenders;
    for (const s of resupplyTargets) {
      const magAdd = Math.max(0, (s.weaponCfg?.magCapacity || 5) - (s.magAmmo || 0));
      const targetReserve = getEffectiveReserveCapacity(s);
      const resAdd = Math.max(0, targetReserve - (s.reserveAmmo || 0));
      roundsAdded += magAdd + resAdd;
      if (s.weaponCfg) {
        s.magAmmo = s.weaponCfg.magCapacity;
        s.reserveAmmo = targetReserve;
        s.usingBackupPistol = false;
      }
    }

    // Distribute grenades ONLY to eligible defenders (Wave 3+ unlocked), never exceeding SOLDIER_MAX_GRENADES
    let grenadesAdded = 0;
    const grenadeEligible = this.wave >= 3;
    if (grenadeEligible) {
      for (const s of defenders) {
        const cur = s.grenadesLeft ?? 0;
        if (cur >= SOLDIER_MAX_GRENADES) continue;
        const next = Math.min(SOLDIER_MAX_GRENADES, cur + GRENADE_CRATE_REFILL_AMOUNT);
        grenadesAdded += Math.max(0, next - cur);
        s.grenadesLeft = next;
      }
    }

    ad.state = AIRDROP_STATE.DELIVERED;
    ad.roundsDelivered = roundsAdded;
    ad.grenadesDelivered = grenadesAdded;
    this.lastDeliveredRounds = roundsAdded;
    this.lastDeliveredGrenades = grenadesAdded;
    cr.active = false;
    ad.carrierIds = [];
    this._clearLogisticsSoldierState(defenders, true);
    this._notify(
      grenadesAdded > 0
        ? `SUPPLY DELIVERED! +${roundsAdded} ROUNDS & +${grenadesAdded} GRENADES DISTRIBUTED`
        : `SUPPLY DELIVERED! +${roundsAdded} ROUNDS DISTRIBUTED TO SQUAD`,
      4.8
    );
  }

  _updateAirdropLogistics(dt, defenders, particles, sound, camera = null, allInfantry = defenders) {
    const ad = this.airdrop;
    if (!ad || ad.state === AIRDROP_STATE.IDLE || ad.state === AIRDROP_STATE.DELIVERED) {
      sound?.stopAircraftAudio?.();
      this._clearLogisticsSoldierState(defenders);
      return;
    }

    // 1. Update Petlyakov Pe-2 flight (continues flying off-map even after dropping crate)
    const ac = ad.aircraft;
    if (ac && ac.active) {
      ac.propPhase += dt * 32;
      const dx = ac.endX - ac.x;
      const dy = ac.endY - ac.y;
      const rem = Math.hypot(dx, dy);
      const step = ac.speed * dt;
      if (rem <= step) {
        ac.active = false;
        sound?.stopAircraftAudio?.();
      } else {
        ac.x += (dx / rem) * step;
        ac.y += (dy / rem) * step;
        sound?.updateAircraftAudio?.({
          active: true,
          x: ac.x,
          y: ac.y,
          listenerX: camera?.x ?? this.centerX,
          listenerY: camera?.y ?? this.centerY,
        });
      }

      if (!ac.dropped && Math.hypot(ac.x - ad.dropX, ac.y - ad.dropY) <= 32) {
        ac.dropped = true;
        ad.state = AIRDROP_STATE.DROPPING;
        ad.crate.active = true;
        ad.crate.x = ad.dropX;
        ad.crate.y = ad.dropY;
        ad.crate.z = 165;
        ad.crate.chuteOpen = true;
        ad.crate.chuteLanded = false;
        this._notify('AMMO CRATE DROPPED — PARACHUTE DEPLOYED', 3.6);
      }
    }

    // 2. Parachute Descent -> Landing
    const cr = ad.crate;
    if (ad.state === AIRDROP_STATE.DROPPING && cr.active) {
      cr.swayPhase += dt * 2.8;
      cr.z = Math.max(0, cr.z - cr.fallSpeed * dt);
      if (cr.z <= 0) {
        cr.z = 0;
        cr.chuteLanded = true;
        ad.state = AIRDROP_STATE.LANDED;
        particles?.spawnSmokeCloud?.(cr.x, cr.y, 8, 22, 1.8, 0.35, 195);
        this._notify('AMMO CRATE LANDED — ASSIGNING 3 SOLDIERS TO TRANSPORT', 4.0);
      }
      this._clearLogisticsSoldierState(defenders);
      return;
    }

    // 3. Ground Logistics: Require >= 3 living non-mortar soldiers to carry crate back to central rally point
    if (ad.state === AIRDROP_STATE.LANDED || ad.state === AIRDROP_STATE.TRANSPORTING) {
      const isCarrierEligible = (s) =>
        Boolean(s && s.alive && !s._zsOperatingMortar && !s._zsMortarId && !s._zsMortarInherentCrew && !s._zsMortarMoving);
      const aliveById = new Map();
      for (const s of defenders) {
        if (isCarrierEligible(s)) aliveById.set(s.id, s);
      }

      // Keep still-living eligible assigned carriers
      ad.carrierIds = ad.carrierIds.filter((id) => aliveById.has(id));

      // Recruit nearest available non-mortar defenders up to 3
      if (ad.carrierIds.length < AIRDROP_MIN_CARRIERS) {
        const available = defenders
          .filter((s) => isCarrierEligible(s) && !ad.carrierIds.includes(s.id))
          .sort((a, b) => Math.hypot(a.x - cr.x, a.y - cr.y) - Math.hypot(b.x - cr.x, b.y - cr.y));
        while (ad.carrierIds.length < AIRDROP_MIN_CARRIERS && available.length > 0) {
          ad.carrierIds.push(available.shift().id);
        }
      }

      // If fewer than 3 living defenders exist -> pause transport, crate stays on ground, free remaining soldiers to fight
      if (ad.carrierIds.length < AIRDROP_MIN_CARRIERS) {
        ad.state = AIRDROP_STATE.LANDED;
        ad.transportNotified = false;
        ad.escortCount = defenders.length;
        this._clearLogisticsSoldierState(defenders);
        if (!ad.insufficientNotified) {
          ad.insufficientNotified = true;
          this._notify(`NEED ${AIRDROP_MIN_CARRIERS} SOLDIERS TO TRANSPORT CRATE (${ad.carrierIds.length}/${AIRDROP_MIN_CARRIERS})`, 4.5);
        }
        return;
      }

      ad.insufficientNotified = false;
      const carriers = ad.carrierIds.map((id) => aliveById.get(id)).filter(Boolean);
      const carrierSet = new Set(ad.carrierIds);

      // Formation slots around crate (120-degree triangle aligned with rally direction at radius 18px)
      const slotRadius = 18;
      const moveAngle = Math.atan2(ad.rallyY - cr.y, ad.rallyX - cr.x);
      const allInFormation = carriers.every((s, idx) => {
        const a = moveAngle + (idx * Math.PI * 2) / 3;
        const sx = cr.x + Math.cos(a) * slotRadius;
        const sy = cr.y + Math.sin(a) * slotRadius;
        return Math.hypot(s.x - sx, s.y - sy) <= 24;
      });

      if (allInFormation) {
        ad.state = AIRDROP_STATE.TRANSPORTING;
        if (!ad.transportNotified) {
          ad.transportNotified = true;
          this._notify('TRANSPORT TEAM MOVING AMMO CRATE TO RALLY POINT (3/3)', 3.6);
        }
      } else {
        ad.state = AIRDROP_STATE.LANDED;
      }

      // Move crate steadily toward the 15m Deploy zone when all 3 carriers are carrying it
      if (ad.state === AIRDROP_STATE.TRANSPORTING) {
        const dx = ad.rallyX - cr.x;
        const dy = ad.rallyY - cr.y;
        const distToCenter = Math.hypot(dx, dy);
        const carrySpeed = 54 * AIRDROP_CARRY_SPEED_MULT; // exact 40% slower than 54 px/s base speed
        if (distToCenter > DEPLOY_RADIUS_PX) {
          const step = Math.min(distToCenter, carrySpeed * dt);
          cr.x += (dx / distToCenter) * step;
          cr.y += (dy / distToCenter) * step;
        }
        const postDistToCenter = Math.hypot(ad.rallyX - cr.x, ad.rallyY - cr.y);
        if (postDistToCenter <= DEPLOY_RADIUS_PX) {
          this._completeAirdropDelivery(ad, cr, carriers, defenders, allInfantry);
          return;
        }
      }

      // Update carrier movement goals & explicit state machine (MovingToSupply vs ReturningToBase/CarryingSupply)
      carriers.forEach((s, idx) => {
        const a = moveAngle + (idx * Math.PI * 2) / 3;
        const gx = cr.x + Math.cos(a) * slotRadius;
        const gy = cr.y + Math.sin(a) * slotRadius;
        s._zsLogisticsGoal = { x: gx, y: gy };
        s._zsCarryingCrate = ad.state === AIRDROP_STATE.TRANSPORTING;
        s._zsLogisticsState = s._zsCarryingCrate
          ? LOGISTICS_STATE.RETURNING_TO_BASE
          : LOGISTICS_STATE.MOVING_TO_SUPPLY;
        s._zsEscortPriorityPos = null;
      });

      // All other combat-capable defenders stay in Combat state & prioritize protecting the convoy
      let escorts = 0;
      for (const s of defenders) {
        if (carrierSet.has(s.id)) continue;
        s._zsCarryingCrate = false;
        s._zsLogisticsGoal = null;
        s._zsLogisticsState = LOGISTICS_STATE.COMBAT;
        s._zsEscortPriorityPos = { x: cr.x, y: cr.y };
        escorts += 1;
      }
      ad.escortCount = escorts;
    }
  }

  hasLowAmmo(infantry) {
    const living = this.getLivingDefenders(infantry);
    if (living.length === 0) return false;
    let total = 0;
    let cap = 0;
    for (const s of living) {
      total += (s.magAmmo || 0) + (s.reserveAmmo || 0);
      cap += (s.weaponCfg?.magCapacity || 5) + getEffectiveReserveCapacity(s);
    }
    return cap > 0 && total / cap < 0.3;
  }

  _triggerSpecialWaveBanner(wave) {
    if (this._shownSpecialWaves.has(wave)) return false;
    const defs = {
      5: {
        wave: 5,
        title: 'Do you ready for a real attack?',
        subtitle: 'An entire armored horde is approaching.',
      },
      7: {
        wave: 7,
        title: 'Wave 7: Armored Attack',
        subtitle: '150 enhanced armored zombies are approaching.',
      },
      10: {
        wave: 10,
        title: 'This is the end?',
        subtitle: 'Prepare for the final assault.',
      },
    };
    const def = defs[wave];
    if (!def) return false;
    this._shownSpecialWaves.add(wave);
    this.specialWaveBanner = {
      wave: def.wave,
      title: def.title,
      subtitle: def.subtitle,
      timer: 4.0,
      duration: 4.0,
    };
    return true;
  }

  _startWave7Subwave(subIndex) {
    const def = WAVE7_SUBWAVES[subIndex - 1];
    if (!def) return false;
    this.wave7Subwave = def.subwave;
    this.wave7BreakTimer = 0;
    this.wave7SubwaveTarget = def.count;
    this.wave7SubwaveSpawned = 0;
    this._spawnBatchTimer = 0.1;
    if (def.subwave > 1) {
      this._notify(`WAVE 07 — ${def.label}`, 4.0);
    }
    return true;
  }

  _startWave10Subwave(subIndex) {
    const def = WAVE10_SUBWAVES[subIndex - 1];
    if (!def) return false;
    this.wave10Subwave = def.subwave;
    this.wave10BreakTimer = 0;
    this.wave10SubwaveTarget = def.count;
    this.wave10SubwaveSpawned = 0;
    this._spawnBatchTimer = 0.1;
    if (def.subwave === 5) {
      this.wave10Subwave5HeavyRemaining = 400;
      this.wave10Subwave5MixedRemaining = 600;
    } else {
      this.wave10Subwave5HeavyRemaining = 0;
      this.wave10Subwave5MixedRemaining = 0;
    }
    if (def.subwave > 1) {
      this._notify(`WAVE 10 — ${def.label}`, 4.5);
    }
    return true;
  }

  _pickWave10ZombieOptions() {
    const def = WAVE10_SUBWAVES[this.wave10Subwave - 1];
    if (!def) return null;
    if (def.type !== 'FINAL_MIXED') {
      return { forcedType: def.type };
    }
    const heavyLeft = this.wave10Subwave5HeavyRemaining;
    const mixedLeft = this.wave10Subwave5MixedRemaining;
    const totalLeft = heavyLeft + mixedLeft;
    if (totalLeft <= 0) return { forcedType: 'REGULAR' };
    if (heavyLeft > 0 && (mixedLeft <= 0 || Math.random() < heavyLeft / totalLeft)) {
      this.wave10Subwave5HeavyRemaining -= 1;
      return { forcedType: 'ENHANCED_HEAVY' };
    }
    this.wave10Subwave5MixedRemaining -= 1;
    const mixedPool = ['REGULAR', 'HELMET', 'ELITE', 'ENHANCED_HELMET', 'EXPLOSIVE'];
    const pick = mixedPool[Math.floor(Math.random() * mixedPool.length)];
    return { forcedType: pick };
  }

  _detonateExplosiveZombie(z, defenders = [], particles = null, sound = null) {
    if (!z || !z.alive || z._exploded) return false;
    z._exploded = true;
    z.goldAwarded = true;
    z.hp = 0;
    z.alive = false;
    z.combatCapable = false;
    z.active = false;
    z._target = null;
    z._wireTarget = null;
    this.zombies.killsTotal += 1;
    this.zombies.waveKills += 1;
    const idx = this.zombies.activeZombies.indexOf(z);
    if (idx !== -1) this.zombies.activeZombies.splice(idx, 1);

    // 1. Destroy all barbed wire segments within 5m (70px)
    let wireRemoved = false;
    for (let i = 0; i < this.barbedWires.length; i++) {
      const bw = this.barbedWires[i];
      if (!bw || bw.destroyed) continue;
      const cos = Math.cos(bw.angle);
      const sin = Math.sin(bw.angle);
      const half = bw.lengthPx * 0.5;
      const x1 = bw.x - cos * half;
      const y1 = bw.y - sin * half;
      const x2 = bw.x + cos * half;
      const y2 = bw.y + sin * half;
      if (this._pointToSegmentDist(z.x, z.y, x1, y1, x2, y2) <= EXPLOSIVE_WIRE_DESTROY_RADIUS_PX) {
        bw.destroyed = true;
        wireRemoved = true;
      }
    }
    if (wireRemoved) {
      this.barbedWires = this.barbedWires.filter((bw) => bw && !bw.destroyed);
    }

    // 2. Injure/kill at most 2 nearby ground soldiers within 5m
    const nearby = [];
    for (let i = 0; i < defenders.length; i++) {
      const s = defenders[i];
      if (!s || !s.alive || s.isZombie || s._zsWatchtowerId || s._zsTowerGarrison) continue;
      const d = Math.hypot(s.x - z.x, s.y - z.y);
      if (d <= EXPLOSIVE_WIRE_DESTROY_RADIUS_PX) {
        nearby.push({ s, d });
      }
    }
    nearby.sort((a, b) => a.d - b.d);
    const maxSoldiers = Math.min(2, nearby.length);
    for (let i = 0; i < maxSoldiers; i++) {
      const target = nearby[i].s;
      target.takeDamage?.(150, null, target.x, target.y, Math.atan2(target.y - z.y, target.x - z.x), 'he', null);
    }

    // 3. Finite green acid burn puddle (auto-fades out, no blood/gore graphic)
    if (this.acidPools.length >= 40) {
      this.acidPools.shift();
    }
    this.acidPools.push({
      x: z.x,
      y: z.y,
      radius: 32,
      timer: 8.0,
      maxTimer: 8.0,
    });
    particles?.spawnSmokeCloud?.(z.x, z.y, 8, 22, 2.2, 0.55, 28);
    sound?.playGrenade?.();
    return true;
  }

  startWave(infantry = null) {
    if (this.waveState === 'ACTIVE' || this.waveState === 'CAMPAIGN_WON' || this.waveState === 'GAME_OVER') {
      return false;
    }
    if (this.waveState === 'WAVE_CLEARED') {
      if (this.wave >= this.maxWaves) {
        this.waveState = 'CAMPAIGN_WON';
        return false;
      }
      this.wave += 1;
    }
    this.waveTargetZombies = WAVE_ZOMBIE_COUNTS[this.wave - 1];
    this.waveSpawned = 0;
    this.zombies.waveKills = 0;
    this._spawnBatchTimer = 0.1;
    this.waveState = 'ACTIVE';
    this.artilleryUsesLeft = this.wave >= 5 ? 5 : (this.wave >= 3 ? 2 : 0);
    if (this.wave === 7) {
      this._startWave7Subwave(1);
    } else {
      this.wave7Subwave = 0;
      this.wave7BreakTimer = 0;
      this.wave7SubwaveTarget = 0;
      this.wave7SubwaveSpawned = 0;
    }
    if (this.wave === 10) {
      this._startWave10Subwave(1);
    } else {
      this.wave10Subwave = 0;
      this.wave10BreakTimer = 0;
      this.wave10SubwaveTarget = 0;
      this.wave10SubwaveSpawned = 0;
    }
    this._triggerSpecialWaveBanner(this.wave);
    if (this.wave >= CHRISTMAS_CANDY_UNLOCK_WAVE && Array.isArray(infantry)) {
      this._rollChristmasCandySoldiers(infantry);
    }
    this._notify(`WAVE ${String(this.wave).padStart(2, '0')} STARTED (${this.waveTargetZombies} ZOMBIES)`);
    return true;
  }

  update(dt, { infantry = [], particles = null, sound = null, camera = null } = {}) {
    if (!this.active) return;

    if (this.noticeTimer > 0) {
      this.noticeTimer = Math.max(0, this.noticeTimer - dt);
      if (this.noticeTimer === 0) this.noticeText = '';
    }
    if (this.specialWaveBanner) {
      this.specialWaveBanner.timer = Math.max(0, this.specialWaveBanner.timer - dt);
      if (this.specialWaveBanner.timer <= 0) {
        this.specialWaveBanner = null;
      }
    }
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const ap = this.acidPools[i];
      ap.timer -= dt;
      if (ap.timer <= 0) {
        this.acidPools.splice(i, 1);
      }
    }
    for (let i = this.activeFlashGlows.length - 1; i >= 0; i--) {
      const fg = this.activeFlashGlows[i];
      fg.life -= dt;
      if (fg.life <= 0) {
        this.activeFlashGlows.splice(i, 1);
      }
    }
    if (this.activeDiscoveryPopup) {
      this.activeDiscoveryPopup.timer = Math.max(0, this.activeDiscoveryPopup.timer - dt);
      if (this.activeDiscoveryPopup.timer <= 0) {
        this.activeDiscoveryPopup = this.discoveryQueue.length > 0 ? this.discoveryQueue.shift() : null;
      }
    }
    if (this.artilleryCooldown > 0) this.artilleryCooldown = Math.max(0, this.artilleryCooldown - dt);
    if (this.airSupportCooldown > 0) this.airSupportCooldown = Math.max(0, this.airSupportCooldown - dt);
    if (this.katyushaCooldown > 0) this.katyushaCooldown = Math.max(0, this.katyushaCooldown - dt);
    if (this.grenadeCooldown > 0) this.grenadeCooldown = Math.max(0, this.grenadeCooldown - dt);
    this._updateAirSupports(dt, particles, sound, camera);
    this._updateKatyushas(dt, particles, sound, camera);
    this._updateFlamethrowers(dt, infantry, particles);
    this._updateBurnZones(dt);
    this._updateMortarTeams(dt, infantry, particles, sound, camera);
    this._updateMortarShells(dt, particles, sound, camera);
    if (this.wave >= CHRISTMAS_CANDY_UNLOCK_WAVE && this._christmasRolledWave !== this.wave) {
      this._rollChristmasCandySoldiers(infantry);
    }
    this._updateChristmasCandySoldiers(dt, infantry, particles, sound);
    this._updateCandyCanes(dt, particles, sound, camera);
    this._updateReindeerAndGifts(dt, particles, sound, camera);

    // Update snow weather particles & ground-level wind-blown snow streaks
    const weatherTier = this.wave <= 2 ? 0 : (this.wave <= 4 ? 1 : 2);
    const activeFlakes = weatherTier === 0 ? 40 : (weatherTier === 1 ? 105 : 180);
    const windX = weatherTier === 2 ? 0.16 : (weatherTier === 1 ? 0.05 : 0.015);
    if (isChristmasSeason()) {
      for (let i = 0; i < activeFlakes; i++) {
        const f = this.snowFlakes[i];
        f.y += f.speed * (weatherTier === 2 ? 1.5 : 1.0) * dt;
        f.x += (f.drift + windX) * dt;
        if (f.y > 1) f.y -= 1;
        if (f.x > 1) f.x -= 1;
        if (f.x < 0) f.x += 1;
      }
    }
    const streakCount = weatherTier === 0 ? 8 : (weatherTier === 1 ? 16 : this.windStreaks.length);
    const streakSpeedMult = weatherTier === 2 ? 1.8 : (weatherTier === 1 ? 1.15 : 0.55);
    for (let i = 0; i < streakCount; i++) {
      const ws = this.windStreaks[i];
      ws.x += ws.speed * streakSpeedMult * dt;
      ws.y += ws.speed * 0.18 * streakSpeedMult * dt;
      if (ws.x > 1.15) ws.x -= 1.3;
      if (ws.y > 1.05) ws.y -= 1.1;
    }

    // Resolve scheduled artillery HE shells (strictly bounded to 10m preview circle, damages zombies only!)
    for (let i = this._pendingBarrages.length - 1; i >= 0; i--) {
      const b = this._pendingBarrages[i];
      b.delay -= dt;
      if (b.delay <= 0) {
        this._pendingBarrages.splice(i, 1);
        const cx = b.centerX ?? b.x;
        const cy = b.centerY ?? b.y;
        const hits = this.zombies.queryRadius(cx, cy, ARTILLERY_RADIUS_PX);
        for (const z of hits) {
          const dCenter = Math.hypot(z.x - cx, z.y - cy);
          if (dCenter > ARTILLERY_RADIUS_PX) continue;
          if (b.barrageHitZones) {
            const prevZone = b.barrageHitZones.get(z.id);
            if (prevZone !== undefined && prevZone !== b.zoneIndex) continue;
            b.barrageHitZones.set(z.id, b.zoneIndex);
          }
          const dImpact = Math.hypot(z.x - b.x, z.y - b.y);
          const dmg = computeArtilleryHEDamage(dImpact, ARTILLERY_RADIUS_PX);
          z.takeDamage(dmg, particles, z.x, z.y, Math.atan2(z.y - b.y, z.x - b.x), 'he');
        }
        this._stampGroundMark('ARTILLERY', b.x, b.y, 0);
        this._spawnFlashGlow(b.x, b.y, 130, 0.38);
        particles?.spawnSoilExplosion?.(b.x, b.y, 1.15);
        particles?.spawnSmokeCloud?.(b.x, b.y, 16, 44, 3.8, 0.72, 54);
        camera?.addShake?.(5.5);
        sound?.playCannon?.();
      }
    }

    // Update active soldier-thrown grenades (parabolic flight -> fuse -> HE detonation on zombies only)
    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const g = this.activeGrenades[i];
      if (!g.landed) {
        g.elapsed += dt;
        const t = Math.min(1, g.elapsed / g.flightDuration);
        g.x = g.startX + (g.targetX - g.startX) * t;
        g.y = g.startY + (g.targetY - g.startY) * t;
        g.z = Math.sin(t * Math.PI) * 34;
        if (t >= 1) {
          g.landed = true;
          g.z = 0;
        }
      } else {
        g.fuseTimer -= dt;
        if (g.fuseTimer <= 0) {
          this.activeGrenades.splice(i, 1);
          const hits = this.zombies.queryRadius(g.x, g.y, g.blastRadius);
          for (const z of hits) {
            const d = Math.hypot(z.x - g.x, z.y - g.y);
            if (d > g.blastRadius) continue;
            const dmg = Math.max(30, 120 * (1 - d / (g.blastRadius + 15)));
            z.takeDamage(dmg, particles, z.x, z.y, Math.atan2(z.y - g.y, z.x - g.x), 'he');
          }
          this._stampGroundMark('GRENADE', g.x, g.y, 0);
          particles?.spawnSoilExplosion?.(g.x, g.y, 0.85);
          particles?.spawnSmokeCloud?.(g.x, g.y, 12, 34, 2.8, 0.65, 62);
          sound?.playCannon?.();
        }
      }
    }

    // Update single-use landmines (detonate on zombie contact, 5m HE = 60% Artillery)
    this._updateMines(particles, sound, camera);

    // Throttled trench slot assignment (event-driven + 0.8s fallback; zero per-frame full trench scan)
    this._trenchSyncTimer -= dt;
    if (this._trenchAssignDirty || this._trenchSyncTimer <= 0) {
      this._trenchAssignDirty = false;
      this._trenchSyncTimer = 0.8;
      this._syncTrenchOccupation(infantry);
    }

    // Count allied soldier casualties (once per soldier, never on wave reset, never while living/climbing/carrying)
    for (const s of infantry) {
      if (s && !s.isZombie && s.faction === 'soviet' && !s._zsTowerGarrison && !s.alive && !s._zsLossCounted) {
        s._zsLossCounted = true;
        this.soldiersLost += 1;
      }
    }

    // Enforce 30m base perimeter on defenders EXCEPT assigned forward-supply logistics carriers
    const defenders = this.getLivingDefenders(infantry);
    const activeCarrierSet = new Set(
      this.airdrop &&
      this.airdrop.state !== AIRDROP_STATE.IDLE &&
      this.airdrop.state !== AIRDROP_STATE.DELIVERED
        ? this.airdrop.carrierIds || []
        : []
    );
    for (const s of defenders) {
      if (s._zsLogisticsGoal || activeCarrierSet.has(s.id)) continue;
      const dx = s.x - this.centerX;
      const dy = s.y - this.centerY;
      const d = Math.hypot(dx, dy);
      if (d > BASE_RADIUS_PX - 6) {
        const k = (BASE_RADIUS_PX - 6) / d;
        s.x = this.centerX + dx * k;
        s.y = this.centerY + dy * k;
      }
    }

    // Update Watchtower boarding/climbing/garrison slots
    this._updateWatchtowers(dt, infantry);

    // Update Airdrop Petlyakov Pe-2 Aircraft, Parachute Crate & 3-Soldier Logistics (works both during wave & inter-wave break)
    this._updateAirdropLogistics(dt, defenders, particles, sound, camera, infantry);

    if (this.waveState !== 'ACTIVE') return;

    // Check Game Over (all defenders dead)
    if (defenders.length === 0) {
      this.waveState = 'GAME_OVER';
      this._notify('ALL DEFENDERS LOST — GAME OVER', 5.0);
      return;
    }

    // Wave 7 intermission break between sequential subwaves (5s countdown, player can still build/deploy/use skills)
    if (this.wave === 7 && this.wave7BreakTimer > 0) {
      this.wave7BreakTimer = Math.max(0, this.wave7BreakTimer - dt);
      if (this.wave7BreakTimer <= 0) {
        this._startWave7Subwave(this.wave7Subwave + 1);
      }
    } else if (this.wave === 7) {
      if (this.wave7SubwaveSpawned < this.wave7SubwaveTarget) {
        this._spawnBatchTimer -= dt;
        if (this._spawnBatchTimer <= 0) {
          this._spawnBatchTimer = 0.45;
          const batchCap = Math.min(20, Math.max(5, Math.ceil(this.wave7SubwaveTarget / 4)));
          const toSpawn = Math.min(batchCap, this.wave7SubwaveTarget - this.wave7SubwaveSpawned);
          for (let k = 0; k < toSpawn; k++) {
            const ang = Math.random() * Math.PI * 2;
            const r = BASE_RADIUS_PX + 1100 + Math.random() * 1450;
            const zx = Math.max(80, Math.min(CONFIG.WORLD.WIDTH - 80, this.centerX + Math.cos(ang) * r));
            const zy = Math.max(80, Math.min(CONFIG.WORLD.HEIGHT - 80, this.centerY + Math.sin(ang) * r));
            const spawned = this.zombies.spawnZombie(zx, zy, ang + Math.PI, this.wave);
            if (!spawned) break;
            this.wave7SubwaveSpawned += 1;
            this.waveSpawned += 1;
          }
        }
      }
    } else if (this.wave === 10 && this.wave10BreakTimer > 0) {
      this.wave10BreakTimer = Math.max(0, this.wave10BreakTimer - dt);
      if (this.wave10BreakTimer <= 0) {
        this._startWave10Subwave(this.wave10Subwave + 1);
      }
    } else if (this.wave === 10) {
      if (this.wave10SubwaveSpawned < this.wave10SubwaveTarget) {
        this._spawnBatchTimer -= dt;
        if (this._spawnBatchTimer <= 0) {
          this._spawnBatchTimer = 0.45;
          const batchCap = this.wave10Subwave === 5 ? 36 : Math.min(28, Math.max(6, Math.ceil(this.wave10SubwaveTarget / 16)));
          const toSpawn = Math.min(batchCap, this.wave10SubwaveTarget - this.wave10SubwaveSpawned);
          for (let k = 0; k < toSpawn; k++) {
            const ang = Math.random() * Math.PI * 2;
            const r = BASE_RADIUS_PX + 1100 + Math.random() * 1450;
            const zx = Math.max(80, Math.min(CONFIG.WORLD.WIDTH - 80, this.centerX + Math.cos(ang) * r));
            const zy = Math.max(80, Math.min(CONFIG.WORLD.HEIGHT - 80, this.centerY + Math.sin(ang) * r));
            const opts = this._pickWave10ZombieOptions();
            const spawned = this.zombies.spawnZombie(zx, zy, ang + Math.PI, this.wave, opts);
            if (!spawned) break;
            this.wave10SubwaveSpawned += 1;
            this.waveSpawned += 1;
          }
        }
      }
    } else if (this.waveSpawned < this.waveTargetZombies) {
      // Staggered batch zombie spawning around perimeter (Waves 1-9)
      this._spawnBatchTimer -= dt;
      if (this._spawnBatchTimer <= 0) {
        this._spawnBatchTimer = 0.55;
        const batchCap = Math.min(28, Math.max(6, Math.ceil(this.waveTargetZombies / 20)));
        const toSpawn = Math.min(batchCap, this.waveTargetZombies - this.waveSpawned);
        for (let k = 0; k < toSpawn; k++) {
          const ang = Math.random() * Math.PI * 2;
          const r = BASE_RADIUS_PX + 1100 + Math.random() * 1450;
          const zx = Math.max(80, Math.min(CONFIG.WORLD.WIDTH - 80, this.centerX + Math.cos(ang) * r));
          const zy = Math.max(80, Math.min(CONFIG.WORLD.HEIGHT - 80, this.centerY + Math.sin(ang) * r));
          const spawned = this.zombies.spawnZombie(zx, zy, ang + Math.PI, this.wave);
          if (!spawned) break;
          this.waveSpawned += 1;
        }
      }
    }

    // Per-soldier autonomous grenade skill timers & checks (Wave 3+, 20% chance per check, independent cooldown)
    for (const s of defenders) {
      if ((s._zsThrowAnimTimer || 0) > 0) {
        s._zsThrowAnimTimer = Math.max(0, s._zsThrowAnimTimer - dt);
      }
      if ((s._zsGrenadeCooldown || 0) > 0) {
        s._zsGrenadeCooldown = Math.max(0, s._zsGrenadeCooldown - dt);
      }
      if (this.wave >= 3 && (s._zsGrenadeCooldown || 0) <= 0) {
        if (s._zsGrenadeCheckTimer === undefined) {
          s._zsGrenadeCheckTimer = (s.id % 7) * 0.25;
        }
        s._zsGrenadeCheckTimer -= dt;
        if (s._zsGrenadeCheckTimer <= 0) {
          s._zsGrenadeCheckTimer = SOLDIER_GRENADE_CHECK_INTERVAL;
          this.trySoldierGrenadeThrow(s);
        }
      }
    }

    this.zombies.update(dt, {
      defenders,
      watchtowers: this.watchtowers,
      barbedWires: this.barbedWires,
      centerX: this.centerX,
      centerY: this.centerY,
      particles,
      onExplosiveDetonate: (z) => this._detonateExplosiveZombie(z, defenders, particles, sound),
    });

    // Immediately destroy any Watchtower whose HP reached 0 during this update tick
    for (const wt of this.watchtowers) {
      if (wt && !wt.destroyed && wt.hp <= 0) {
        this.destroyWatchtower(wt, infantry);
      }
    }

    // Wave 7 sequential subwave completion -> 5s dark countdown before next subwave
    if (
      this.wave === 7 &&
      this.wave7BreakTimer <= 0 &&
      this.wave7Subwave < WAVE7_SUBWAVES.length &&
      this.wave7SubwaveSpawned >= this.wave7SubwaveTarget &&
      this.zombies.activeZombies.length === 0
    ) {
      this.wave7BreakTimer = 5.0;
      return;
    }

    // Wave 10 sequential subwave completion -> 5s break before next subwave (or Wave 10 final victory)
    if (
      this.wave === 10 &&
      this.wave10BreakTimer <= 0 &&
      this.wave10Subwave < 5 &&
      this.wave10SubwaveSpawned >= this.wave10SubwaveTarget &&
      this.zombies.activeZombies.length === 0
    ) {
      this.wave10BreakTimer = 5.0;
      this._notify(`SUBWAVE ${this.wave10Subwave}/5 CLEARED — NEXT WAVE IN 5S`, 5.0);
      return;
    }

    // Check Wave Victory
    const waveReadyToComplete = this.wave === 7
      ? (this.wave7Subwave === WAVE7_SUBWAVES.length &&
         this.wave7BreakTimer <= 0 &&
         this.wave7SubwaveSpawned >= this.wave7SubwaveTarget &&
         this.zombies.activeZombies.length === 0)
      : (this.wave === 10
          ? (this.wave10Subwave === 5 &&
             this.wave10BreakTimer <= 0 &&
             this.wave10SubwaveSpawned >= this.wave10SubwaveTarget &&
             this.zombies.activeZombies.length === 0)
          : (this.waveSpawned >= this.waveTargetZombies && this.zombies.activeZombies.length === 0));
    if (waveReadyToComplete) {
      // Increment survival counter for living defenders & promote eligible Riflemen (3+ waves -> Veteran -> 15% Sniper) and PPSh-41 (15% DP-27)
      let sniperPromotedThisWave = 0;
      let dp27PromotedThisWave = 0;
      for (const s of defenders) {
        s.wavesSurvived = (s.wavesSurvived || 0) + 1;
        if (s.wavesSurvived >= 3) {
          s.hasSurvivorGrenade = true;
          s.snowLevel = Math.min(1, (s.wavesSurvived - 2) * 0.35);
          // Veteran & 15% Sniper promotion applies ONLY to Riflemen, checked once per soldier
          if (s.zsUnitType === 'REGULAR' && !s._zsPromoChecked) {
            s._zsPromoChecked = true;
            s.zsRank = 'VETERAN';
            const promoRoll = s._zsPromoRollOverride !== undefined ? s._zsPromoRollOverride : Math.random();
            if (promoRoll < SNIPER_PROMOTION_CHANCE) {
              s.zsRank = 'SNIPER';
              sniperPromotedThisWave += 1;
            }
            const baseReserve = s.weaponCfg?.reserveDefault || 30;
            const bonusRounds = Math.round(baseReserve * (PROMOTED_RESERVE_AMMO_MULT - 1));
            s.reserveAmmo = Math.min(getEffectiveReserveCapacity(s), (s.reserveAmmo || 0) + bonusRounds);
            if ((s.magAmmo || 0) > 0 || (s.reserveAmmo || 0) > 0) s.usingBackupPistol = false;
          } else if (s.zsUnitType === 'PPSH' && !s._zsPromoChecked) {
            // 35% DP-27 Machine Gunner promotion applies ONLY to PPSh-41 gunners, checked once per soldier
            s._zsPromoChecked = true;
            const dpRoll = s._zsPromoRollOverride !== undefined ? s._zsPromoRollOverride : Math.random();
            if (dpRoll < DP27_PROMOTION_CHANCE) {
              s.zsUnitType = 'DP27';
              s.zsRank = 'DP27';
              s.weaponCfg = RIFLE_WEAPONS.DP_27;
              s.magAmmo = RIFLE_WEAPONS.DP_27.magCapacity;
              s.reserveAmmo = getEffectiveReserveCapacity(s);
              s.usingBackupPistol = false;
              s._combatTarget = null;
              s._combatTimer = 0;
              s._burstRemaining = 0;
              s._autoFireTimer = 0;
              s._drumReloadProgress = 0;
              s.aiState = 'IDLE';
              dp27PromotedThisWave += 1;
            }
          }
        }
      }
      const prevCap = this.getMaxSquad();
      if (this.completedWaves < this.wave) {
        this.completedWaves = this.wave;
      }
      const nextCap = this.getMaxSquad();

      if (this.wave >= this.maxWaves) {
        this.waveState = 'CAMPAIGN_WON';
        this._notify('CHRISTMAS ZOMBIE SURVIVAL COMPLETED!', 8.0);
      } else {
        this.waveState = 'WAVE_CLEARED';
        const capMsg = nextCap > prevCap ? ` • SQUAD CAP INCREASED: ${prevCap} → ${nextCap}` : '';
        if (sniperPromotedThisWave > 0 && !this._sniperPromoAnnounced) {
          this._sniperPromoAnnounced = true;
          this._notify(`SNIPER RIFLEMAN PROMOTED! (+30% ACC, 2X DMG, 10% HS)${capMsg}`, 6.5);
        } else if (dp27PromotedThisWave > 0 && !this._dp27PromoAnnounced) {
          this._dp27PromoAnnounced = true;
          this._notify(`DP-27 MACHINE GUNNER PROMOTED! (500M, 1.5X DMG, 47-RD PAN)${capMsg}`, 6.5);
        } else {
          this._notify(`WAVE ${String(this.wave).padStart(2, '0')} CLEARED!${capMsg}`, 5.5);
        }
      }
    }
  }

  renderWorld(ctx, viewBounds, mouseWorld = null, infantry = []) {
    if (!this.active) return;

    // 1. Baked snow-covered winter battlefield + shell craters + camera-distance LOD micro-detail overlay
    if (this._groundCanvas) {
      ctx.drawImage(this._groundCanvas, 0, 0, CONFIG.WORLD.WIDTH, CONFIG.WORLD.HEIGHT);
      if (this._microTile && viewBounds) {
        const viewW = viewBounds.maxX - viewBounds.minX;
        if (viewW < 3400) {
          if (!this._microPattern) {
            this._microPattern = ctx.createPattern(this._microTile, 'repeat');
          }
          if (this._microPattern) {
            const lodAlpha = Math.max(0.12, Math.min(0.48, 1 - (viewW - 850) / 2550));
            ctx.save();
            ctx.globalAlpha = lodAlpha;
            ctx.fillStyle = this._microPattern;
            ctx.fillRect(viewBounds.minX, viewBounds.minY, viewW, viewBounds.maxY - viewBounds.minY);
            ctx.restore();
          }
        }
      }
    }
    this._renderCratersAndProps(ctx, viewBounds);

    // 1b. Green acid burn puddles from Explosive Zombies (auto-fade, no blood/gore)
    for (let i = 0; i < this.acidPools.length; i++) {
      const ap = this.acidPools[i];
      const alpha = Math.max(0, Math.min(1, ap.timer / ap.maxTimer)) * 0.52;
      ctx.save();
      ctx.fillStyle = `rgba(92, 232, 56, ${alpha.toFixed(3)})`;
      ctx.strokeStyle = `rgba(148, 255, 110, ${(alpha * 1.1).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ap.x, ap.y, ap.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. Single 15m Soldier Deployment Zone ring (controlled by showDeployZone toggle; old 30m ring removed)
    const placingSoldier = this.buildTool === 'REGULAR' || this.buildTool === 'PPSH';
    if (this.showDeployZone) {
      ctx.save();
      ctx.strokeStyle = placingSoldier ? 'rgba(62, 198, 122, 0.94)' : 'rgba(62, 178, 114, 0.52)';
      ctx.lineWidth = placingSoldier ? 2.5 : 1.7;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(this.centerX, this.centerY, DEPLOY_RADIUS_PX, 0, Math.PI * 2);
      ctx.stroke();
      if (placingSoldier) {
        ctx.fillStyle = 'rgba(62, 198, 122, 0.08)';
        ctx.fill();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = placingSoldier ? 'rgba(18, 62, 38, 0.92)' : 'rgba(30, 74, 50, 0.72)';
      ctx.font = '700 11px monospace';
      ctx.fillText('DEPLOY ZONE (15M)', this.centerX - 58, this.centerY - DEPLOY_RADIUS_PX - 8);
      ctx.restore();
    }

    // 3. Foxholes (weathered sandbag rim + snow dusting + deep AO pit)
    for (const fh of this.foxholes) {
      ctx.save();
      ctx.translate(fh.x, fh.y);
      ctx.fillStyle = 'rgba(12, 16, 22, 0.32)';
      ctx.beginPath();
      ctx.arc(2, 2.5, fh.radius + 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4c4134';
      ctx.beginPath();
      ctx.arc(0, 0, fh.radius + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7c705d';
      ctx.lineWidth = 3.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 242, 252, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, fh.radius + 1.8, -Math.PI * 0.85, Math.PI * 0.15);
      ctx.stroke();
      ctx.fillStyle = '#181410';
      ctx.beginPath();
      ctx.arc(1.2, 1.2, fh.radius * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Dug Trenches (snow-dusted earth embankment + timber revetment + wooden duckboards)
    for (const tr of this.trenches) {
      if (tr.destroyed) continue;
      const tdx = tr.x2 - tr.x1;
      const tdy = tr.y2 - tr.y1;
      const tLen = Math.hypot(tdx, tdy) || 1;
      const tAng = Math.atan2(tdy, tdx);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(16, 22, 28, 0.28)';
      ctx.lineWidth = tr.width + 15;
      ctx.beginPath();
      ctx.moveTo(tr.x1 + 2, tr.y1 + 3);
      ctx.lineTo(tr.x2 + 2, tr.y2 + 3);
      ctx.stroke();

      ctx.strokeStyle = '#5c5143';
      ctx.lineWidth = tr.width + 9;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();

      ctx.strokeStyle = '#382c20';
      ctx.lineWidth = tr.width + 2.5;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();

      ctx.strokeStyle = '#1d1814';
      ctx.lineWidth = tr.width - 2;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();

      ctx.translate(tr.x1, tr.y1);
      ctx.rotate(tAng);
      ctx.fillStyle = '#5e4b38';
      const plankHalfW = (tr.width - 6) * 0.5;
      for (let px = 6; px < tLen - 4; px += 9) {
        ctx.fillRect(px - 2.2, -plankHalfW, 4.4, plankHalfW * 2);
      }
      ctx.restore();
    }

    // 5. Barbed Wire (ground shadow + dual steel wires + frost highlights + timber stakes)
    for (const bw of this.barbedWires) {
      if (bw.destroyed) continue;
      ctx.save();
      ctx.translate(bw.x, bw.y);
      ctx.rotate(bw.angle);
      const half = bw.lengthPx * 0.5;
      ctx.strokeStyle = 'rgba(16, 22, 28, 0.25)';
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.moveTo(-half + 2, 2.5);
      ctx.lineTo(half + 2, 2.5);
      ctx.stroke();

      ctx.strokeStyle = '#5b656c';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-half, -4);
      ctx.lineTo(half, -4);
      ctx.moveTo(-half, 4);
      ctx.lineTo(half, 4);
      for (let x = -half; x < half - 2; x += 12) {
        const xEnd = Math.min(half, x + 6);
        ctx.moveTo(x, -5);
        ctx.lineTo(xEnd, 5);
        ctx.moveTo(xEnd, -5);
        ctx.lineTo(x, 5);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(218, 232, 244, 0.55)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-half, -4.4);
      ctx.lineTo(half, -4.4);
      ctx.stroke();
      // Wooden/steel anchor posts at segment endpoints and every ~70px
      ctx.fillStyle = '#4a3d31';
      for (let px = -half; px <= half + 0.5; px += Math.min(70, Math.max(24, bw.lengthPx))) {
        const clamped = Math.min(half, px);
        ctx.beginPath();
        ctx.arc(clamped, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        if (clamped >= half) break;
      }
      ctx.restore();
    }

    // 5a-2. Active Anti-Personnel Landmines (single-use HE traps)
    for (let i = 0; i < this.mines.length; i++) {
      const m = this.mines[i];
      if (!m || m.triggered) continue;
      if (viewBounds && (m.x + 16 < viewBounds.minX || m.x - 16 > viewBounds.maxX || m.y + 16 < viewBounds.minY || m.y - 16 > viewBounds.maxY)) continue;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.fillStyle = 'rgba(12, 16, 20, 0.38)';
      ctx.beginPath();
      ctx.arc(1.5, 1.5, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f4a36';
      ctx.strokeStyle = '#1b2017';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d99b38';
      ctx.beginPath();
      ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5b. Combat Watchtowers (300 HP WWII winter wooden towers with fixed 2 Rifle + 1 PPSh garrison)
    for (const wt of this.watchtowers) {
      if (!wt) continue;
      if (viewBounds && (wt.x + 48 < viewBounds.minX || wt.x - 48 > viewBounds.maxX || wt.y + 48 < viewBounds.minY || wt.y - 48 > viewBounds.maxY)) continue;
      const isSelected = this.selectedWatchtowerId === wt.id;
      ctx.save();
      ctx.translate(wt.x, wt.y);

      if (isSelected) {
        ctx.strokeStyle = wt.destroyed ? 'rgba(255, 110, 92, 0.85)' : 'rgba(245, 200, 66, 0.9)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, (wt.radius || 24) + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (wt.destroyed) {
        // Collapsed winter timber wreckage
        ctx.fillStyle = 'rgba(16, 20, 24, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 2, 24, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#33281d';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(-18, -8); ctx.lineTo(14, 10);
        ctx.moveTo(-14, 12); ctx.lineTo(18, -6);
        ctx.moveTo(-8, -14); ctx.lineTo(6, 14);
        ctx.stroke();
        if (isSelected) {
          ctx.fillStyle = 'rgba(14, 18, 22, 0.9)';
          ctx.fillRect(-26, -34, 52, 18);
          ctx.fillStyle = '#ff8c7a';
          ctx.font = '700 8.5px monospace';
          ctx.fillText('DESTROYED', -22, -22);
        }
        ctx.restore();
        continue;
      }

      // Soft ground shadow
      ctx.fillStyle = 'rgba(16, 22, 28, 0.28)';
      ctx.fillRect(-16, -12, 42, 34);

      // 4 Ground support posts + cross-bracing
      ctx.strokeStyle = '#3b2e21';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-18, 16); ctx.lineTo(-15, -24);
      ctx.moveTo(18, 16); ctx.lineTo(15, -24);
      ctx.moveTo(-18, -8); ctx.lineTo(-15, -36);
      ctx.moveTo(18, -8); ctx.lineTo(15, -36);
      ctx.stroke();

      // Wooden ladder on south face
      ctx.strokeStyle = '#5c4732';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-5, 24); ctx.lineTo(-5, -14);
      ctx.moveTo(5, 24); ctx.lineTo(5, -14);
      for (let ry = 20; ry >= -10; ry -= 6) {
        ctx.moveTo(-5, ry); ctx.lineTo(5, ry);
      }
      ctx.stroke();

      // Elevated timber deck (offset upward by -22px for 2.5D height)
      ctx.fillStyle = '#594531';
      ctx.strokeStyle = '#251c13';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-20, -40, 40, 28);
      ctx.strokeRect(-20, -40, 40, 28);
      // Plank lines + winter snow dusting on railing
      ctx.strokeStyle = '#403122';
      ctx.lineWidth = 1.0;
      for (let py = -34; py <= -16; py += 6) {
        ctx.beginPath(); ctx.moveTo(-19, py); ctx.lineTo(19, py); ctx.stroke();
      }
      // Protective wooden railings
      ctx.strokeStyle = '#755c42';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-21, -41, 42, 30);
      ctx.strokeStyle = 'rgba(232, 242, 250, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-20, -41); ctx.lineTo(20, -41);
      ctx.stroke();

      // HP Bar above watchtower when damaged, recently attacked, or selected
      const showHpBar = wt.hp < wt.maxHp || wt.lastAttackedTimer > 0 || isSelected;
      if (showHpBar) {
        const hpRatio = Math.max(0, Math.min(1, (wt.hp || 0) / (wt.maxHp || WATCHTOWER_MAX_HP)));
        const barW = 44;
        const barH = 5;
        const bx = -barW * 0.5;
        const by = -56;
        ctx.fillStyle = 'rgba(10, 14, 18, 0.9)';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        ctx.fillStyle = hpRatio > 0.5 ? '#66c47a' : (hpRatio > 0.25 ? '#e8b84b' : '#e0584a');
        ctx.fillRect(bx, by, barW * hpRatio, barH);
        if (isSelected) {
          ctx.fillStyle = '#e6eef5';
          ctx.font = '700 8.5px monospace';
          ctx.fillText(`${Math.ceil(wt.hp)}/${wt.maxHp}`, -18, by - 3);
        }
      }

      ctx.restore();
    }

    // 6. Low frosted winter shrubs, fallen logs & sparse winter pine / dead trees
    const snowAccum = Math.min(1, (this.wave - 1) * 0.18);
    for (const sh of this.shrubs) {
      if (viewBounds && (sh.x + 20 < viewBounds.minX || sh.x - 20 > viewBounds.maxX || sh.y + 20 < viewBounds.minY || sh.y - 20 > viewBounds.maxY)) continue;
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      if (sh.kind === 'log') {
        ctx.fillStyle = 'rgba(24, 30, 36, 0.22)';
        ctx.fillRect(-sh.r * 1.4 + 2, -2, sh.r * 2.8, 5);
        ctx.fillStyle = '#4a3d31';
        ctx.fillRect(-sh.r * 1.4, -2.6, sh.r * 2.8, 4.4);
        ctx.fillStyle = `rgba(232, 242, 250, ${(0.45 + snowAccum * 0.35).toFixed(2)})`;
        ctx.fillRect(-sh.r * 1.1, -2.4, sh.r * 2.0, 1.8);
      } else {
        ctx.fillStyle = 'rgba(26, 32, 38, 0.2)';
        ctx.beginPath();
        ctx.arc(2, 2.5, sh.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3d473e';
        ctx.beginPath();
        ctx.arc(0, 0, sh.r * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(230, 240, 248, ${(0.4 + snowAccum * 0.35).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(-sh.r * 0.2, -sh.r * 0.2, sh.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const t of this.deadTrees) {
      const pad = (t.canopyRadius || 26) + 12;
      if (viewBounds && (t.x + pad < viewBounds.minX || t.x - pad > viewBounds.maxX || t.y + pad < viewBounds.minY || t.y - pad > viewBounds.maxY)) continue;
      ctx.save();
      ctx.translate(t.x, t.y);

      // Soft overcast tree shadow
      ctx.fillStyle = 'rgba(24, 32, 40, 0.22)';
      ctx.beginPath();
      ctx.ellipse(6, 7, (t.canopyRadius || 20) * 0.92, (t.canopyRadius || 20) * 0.72, 0.3, 0, Math.PI * 2);
      ctx.fill();

      if (t.kind === 'pine') {
        const cr = t.canopyRadius || 26;
        // Outer dark spruce needles
        ctx.fillStyle = '#2c3d32';
        ctx.beginPath();
        for (let b = 0; b < 8; b++) {
          const a = t.branchSeed + (b * Math.PI) / 4;
          const bx = Math.cos(a) * cr;
          const by = Math.sin(a) * cr;
          const a2 = a + Math.PI / 8;
          if (b === 0) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
          ctx.lineTo(Math.cos(a2) * cr * 0.58, Math.sin(a2) * cr * 0.58);
        }
        ctx.closePath();
        ctx.fill();

        // Inner spruce crown
        ctx.fillStyle = '#384c3e';
        ctx.beginPath();
        ctx.arc(0, 0, cr * 0.58, 0, Math.PI * 2);
        ctx.fill();

        // Heavy winter snow resting on pine boughs (grows thicker with wave progression)
        ctx.fillStyle = `rgba(232, 242, 250, ${(0.52 + snowAccum * 0.32).toFixed(2)})`;
        for (let b = 0; b < 5; b++) {
          const a = t.branchSeed + b * 1.25;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * cr * 0.42, Math.sin(a) * cr * 0.42, cr * 0.28, cr * 0.16, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(-cr * 0.1, -cr * 0.1, cr * 0.24, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Withered winter tree with frost-dusted bare branches
        ctx.fillStyle = '#332c25';
        ctx.beginPath();
        ctx.arc(0, 0, t.trunkRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#473e34';
        ctx.lineWidth = 2.4;
        for (let b = 0; b < 5; b++) {
          const a = t.branchSeed + b * 1.256;
          const len = 18 + (b % 2) * 7;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          ctx.stroke();
          // Frost line along upper branch edge
          ctx.strokeStyle = `rgba(226, 238, 248, ${(0.42 + snowAccum * 0.35).toFixed(2)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4 - 1);
          ctx.lineTo(Math.cos(a) * (len * 0.85), Math.sin(a) * (len * 0.85) - 1);
          ctx.stroke();
          ctx.strokeStyle = '#473e34';
          ctx.lineWidth = 2.4;
        }
      }
      ctx.restore();
    }

    // 7. Pooled Zombies
    this.zombies.render(ctx, viewBounds, mouseWorld);

    // 7b. Active Soldier-Thrown Grenades (parabolic arc + landed fuse indicator)
    if (this.activeGrenades.length > 0) {
      ctx.save();
      for (const g of this.activeGrenades) {
        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.ellipse(g.x, g.y, 4.2, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
        // Grenade body lifted by parabolic height z
        ctx.fillStyle = '#3b4a2b';
        ctx.strokeStyle = '#181f12';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(g.x, g.y - g.z, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Blinking fuse warning ring once landed
        if (g.landed) {
          ctx.strokeStyle = 'rgba(235, 92, 52, 0.78)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(g.x, g.y, 8 + (0.45 - g.fuseTimer) * 26, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 7c. Airdrop Supply Crate, Parachute, Rally Point & High-Altitude WWII Transport Aircraft
    if (this.airdrop) {
      const ad = this.airdrop;
      const cr = ad.crate;
      // Central Rally Point & Planned Forward Supply Route while supply mission is active
      if (ad.state !== AIRDROP_STATE.IDLE && ad.state !== AIRDROP_STATE.DELIVERED) {
        ctx.save();
        if (cr) {
          ctx.strokeStyle = 'rgba(245, 200, 66, 0.55)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(cr.x, cr.y);
          ctx.lineTo(ad.rallyX, ad.rallyY);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(245, 200, 66, 0.75)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(ad.rallyX, ad.rallyY, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(245, 200, 66, 0.9)';
        ctx.font = '700 9.5px monospace';
        ctx.fillText('RALLY POINT', ad.rallyX - 31, ad.rallyY + 27);
        ctx.restore();
      }

      // Parachute & 3D-shaded Ammo Crate
      if (cr && cr.active) {
        ctx.save();
        const swayX = cr.z > 0 ? Math.sin(cr.swayPhase) * 9 : 0;
        const drawX = cr.x + swayX;
        const drawY = cr.y - cr.z;
        const shadowScale = Math.max(0.42, 1 - cr.z / 260);

        // Ground shadow beneath crate
        ctx.fillStyle = `rgba(12, 16, 20, ${(0.34 * shadowScale).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(cr.x + 3, cr.y + 3, 13 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // Collapsed white canvas parachute draped beside crate after landing
        if (cr.chuteLanded) {
          ctx.fillStyle = 'rgba(232, 238, 244, 0.78)';
          ctx.strokeStyle = 'rgba(130, 144, 156, 0.7)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.ellipse(cr.x - 14, cr.y - 4, 13, 8, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // 3D-shaded Soviet wooden ammo crate
        ctx.fillStyle = '#5c492d';
        ctx.strokeStyle = '#241b10';
        ctx.lineWidth = 1.4;
        ctx.fillRect(drawX - 11, drawY - 8, 22, 16);
        ctx.strokeRect(drawX - 11, drawY - 8, 22, 16);
        // Lighter top lid bevel for 3D depth
        ctx.fillStyle = '#7c6440';
        ctx.fillRect(drawX - 10, drawY - 7, 20, 6);
        // Steel straps & red star stencil
        ctx.fillStyle = '#2f353b';
        ctx.fillRect(drawX - 8, drawY - 8, 2.5, 16);
        ctx.fillRect(drawX + 5.5, drawY - 8, 2.5, 16);
        ctx.fillStyle = '#d14338';
        ctx.beginPath();
        ctx.arc(drawX, drawY + 1, 2.6, 0, Math.PI * 2);
        ctx.fill();

        // Open parachute canopy + suspension cords while descending
        if (cr.z > 0 && cr.chuteOpen) {
          const canopyY = drawY - 34;
          ctx.strokeStyle = 'rgba(220, 228, 236, 0.75)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(drawX - 8, drawY - 7);
          ctx.lineTo(drawX - 20, canopyY + 4);
          ctx.moveTo(drawX + 8, drawY - 7);
          ctx.lineTo(drawX + 20, canopyY + 4);
          ctx.moveTo(drawX, drawY - 7);
          ctx.lineTo(drawX, canopyY + 2);
          ctx.stroke();

          ctx.fillStyle = '#e8eff5';
          ctx.strokeStyle = '#687684';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(drawX, canopyY + 4, 22, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // Crate ground status badge
          const badge = ad.state === AIRDROP_STATE.TRANSPORTING
            ? `TRANSPORTING (${ad.carrierIds.length}/3)`
            : (ad.carrierIds.length < AIRDROP_MIN_CARRIERS ? `NEED 3 SOLDIERS (${ad.carrierIds.length}/3)` : `LOADING (${ad.carrierIds.length}/3)`);
          ctx.font = '700 9.5px monospace';
          const tw = ctx.measureText(badge).width + 8;
          ctx.fillStyle = 'rgba(14, 18, 24, 0.85)';
          ctx.fillRect(drawX - tw * 0.5, drawY - 24, tw, 13);
          ctx.fillStyle = ad.carrierIds.length < AIRDROP_MIN_CARRIERS ? '#ff9885' : '#f5d27a';
          ctx.fillText(badge, drawX - tw * 0.5 + 4, drawY - 14);
        }
        ctx.restore();
      }

      // Petlyakov Pe-2 Soviet Twin-Engine Aircraft (tapered wings, glazed nose/canopy, twin inline nacelles, twin tail fins)
      const ac = ad.aircraft;
      if (ac && ac.active) {
        this._renderPetlyakovPe2(ctx, ac);
      }
    }

    // 7d. Active Close Air Support Strafing Runs (twin parallel 5m tracer streams + Pe-2 aircraft)
    if (this.activeAirSupports && this.activeAirSupports.length > 0) {
      for (const run of this.activeAirSupports) {
        if (run.tracers.length > 0) {
          ctx.save();
          ctx.lineCap = 'round';
          for (const tr of run.tracers) {
            const alpha = Math.max(0, Math.min(1, tr.life / 0.14));
            ctx.strokeStyle = `rgba(255, 224, 120, ${(0.9 * alpha).toFixed(2)})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(tr.x1, tr.y1);
            ctx.lineTo(tr.x2, tr.y2);
            ctx.stroke();
          }
          ctx.restore();
        }
        if (run.aircraft && run.aircraft.active) {
          this._renderPetlyakovPe2(ctx, run.aircraft);
        }
      }
    }

    // 7e. Active Katyusha Rocket Salvos (pooled rockets + smoke trails)
    if (this.activeKatyushas && this.activeKatyushas.length > 0) {
      ctx.save();
      for (const salvo of this.activeKatyushas) {
        for (const r of salvo.rockets) {
          if (!r.active || !r.launched) continue;
          const ux = Math.cos(r.angle);
          const uy = Math.sin(r.angle);
          // Smoke trail behind rocket
          ctx.strokeStyle = 'rgba(215, 222, 232, 0.55)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(r.x - ux * 58, r.y - uy * 58);
          ctx.lineTo(r.x - ux * 8, r.y - uy * 8);
          ctx.stroke();
          // Flame exhaust + rocket warhead
          ctx.strokeStyle = 'rgba(255, 154, 58, 0.92)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(r.x - ux * 16, r.y - uy * 16);
          ctx.lineTo(r.x, r.y);
          ctx.stroke();
          ctx.fillStyle = '#5c6652';
          ctx.beginPath();
          ctx.arc(r.x, r.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 7f. Additive warm explosion/muzzle light bleed onto surrounding snow
    if (this.activeFlashGlows.length > 0) {
      const glowSpr = this._getFlashGlowCanvas();
      if (glowSpr && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < this.activeFlashGlows.length; i++) {
          const fg = this.activeFlashGlows[i];
          ctx.globalAlpha = Math.max(0, Math.min(1, fg.life / fg.maxLife)) * 0.72;
          const d = fg.radius * 2;
          ctx.drawImage(glowSpr, fg.x - fg.radius, fg.y - fg.radius, d, d);
        }
        ctx.restore();
      }
    }

    // 7g. Flamethrower scorch marks (visual only) & active 5s Ground Burn Zones
    for (let i = 0; i < this.scorchMarks.length; i++) {
      const sm = this.scorchMarks[i];
      ctx.save();
      ctx.translate(sm.x, sm.y);
      ctx.rotate(sm.rot);
      ctx.fillStyle = 'rgba(22, 18, 15, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0, sm.radius, sm.radius * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < this.burnZones.length; i++) {
      const bz = this.burnZones[i];
      const lifeRatio = Math.max(0, Math.min(1, bz.timer / bz.maxTimer));
      ctx.save();
      ctx.fillStyle = `rgba(34, 22, 14, ${(0.48 * lifeRatio).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bz.x, bz.y, bz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (let t = 0; t < 4; t++) {
        const a = bz.phase * 0.6 + t * 1.57;
        const fx = bz.x + Math.cos(a) * (bz.radius * 0.35);
        const fy = bz.y + Math.sin(a) * (bz.radius * 0.35);
        const fr = (11 + Math.sin(bz.phase + t) * 4) * lifeRatio;
        ctx.fillStyle = t % 2 === 0 ? `rgba(255, 148, 36, ${(0.55 * lifeRatio).toFixed(2)})` : `rgba(255, 218, 92, ${(0.45 * lifeRatio).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, fr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7h. 82mm Mortar Team Emplacements & Parabolic Mortar Shells
    for (let i = 0; i < this.mortarTeams.length; i++) {
      const mt = this.mortarTeams[i];
      if (!mt || mt.destroyed) continue;
      ctx.save();
      ctx.translate(mt.x, mt.y);
      // Baseplate & bipod
      ctx.fillStyle = 'rgba(14, 18, 24, 0.32)';
      ctx.beginPath();
      ctx.ellipse(2, 3, 14, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#384038';
      ctx.strokeStyle = '#181c18';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Mortar tube angled toward target
      ctx.save();
      ctx.rotate(mt.angle);
      ctx.strokeStyle = '#4f584d';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, 0);
      ctx.lineTo(14 - (mt.fireAnimTimer > 0 ? 3 : 0), 0);
      ctx.stroke();
      ctx.restore();
      // Status badge (TARGET TOO CLOSE / shells left)
      const label = mt.statusText === 'TARGET TOO CLOSE' ? 'TARGET TOO CLOSE' : `MORTAR ${mt.shellsLeft}/${mt.maxShells}`;
      ctx.font = '700 9px monospace';
      const lw = ctx.measureText(label).width + 8;
      ctx.fillStyle = mt.statusText === 'TARGET TOO CLOSE' ? 'rgba(155, 32, 26, 0.92)' : 'rgba(14, 20, 26, 0.86)';
      ctx.fillRect(-lw * 0.5, -24, lw, 13);
      ctx.fillStyle = mt.statusText === 'TARGET TOO CLOSE' ? '#ffd2cc' : '#f5c842';
      ctx.fillText(label, -lw * 0.5 + 4, -14);
      ctx.restore();
    }
    for (let i = 0; i < this.activeMortarShells.length; i++) {
      const sh = this.activeMortarShells[i];
      ctx.save();
      ctx.fillStyle = 'rgba(12, 16, 20, 0.35)';
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d4a64a';
      ctx.beginPath();
      ctx.arc(sh.x, sh.y - sh.z, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7j. Christmas Candy-Cannon Projectiles (glowing candy canes with golden aura, long gold trail & grey smoke)
    for (let i = 0; i < this.activeCandyCanes.length; i++) {
      const cc = this.activeCandyCanes[i];
      if (cc.trail && cc.trail.length > 1) {
        ctx.save();
        for (let t = 0; t < cc.trail.length; t++) {
          const pt = cc.trail[t];
          const life = Math.max(0, 1 - pt.age / pt.maxAge);
          // Thick billowing grey RPG-7 smoke trail
          ctx.fillStyle = `rgba(148, 158, 168, ${(life * 0.42).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4 + (1 - life) * 12, 0, Math.PI * 2);
          ctx.fill();
        }
        // Long radiant golden exhaust trail
        ctx.lineCap = 'round';
        for (let t = 1; t < cc.trail.length; t++) {
          const p0 = cc.trail[t - 1];
          const p1 = cc.trail[t];
          const life = Math.max(0, 1 - p1.age / p1.maxAge);
          ctx.strokeStyle = cc.isVolley ? `rgba(255, 236, 110, ${(life * 0.95).toFixed(2)})` : `rgba(255, 224, 92, ${(life * 0.85).toFixed(2)})`;
          ctx.lineWidth = Math.max(1.2, life * (cc.isVolley ? 8.5 : 6.5));
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.save();
      ctx.translate(cc.x, cc.y);
      // Radiant golden aura
      const auraR = cc.isVolley ? 28 : 22;
      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, auraR);
      aura.addColorStop(0, 'rgba(255, 238, 128, 0.92)');
      aura.addColorStop(0.45, 'rgba(245, 200, 66, 0.52)');
      aura.addColorStop(1, 'rgba(245, 200, 66, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
      // Spinning red & white striped Candy Cane
      ctx.rotate(cc.spin);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-7, 5);
      ctx.lineTo(4, -4);
      ctx.arc(6.5, -1.5, 3.5, -Math.PI * 0.85, Math.PI * 0.35);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 4.5;
      ctx.setLineDash([3.5, 3.5]);
      ctx.beginPath();
      ctx.moveTo(-7, 5);
      ctx.lineTo(4, -4);
      ctx.arc(6.5, -1.5, 3.5, -Math.PI * 0.85, Math.PI * 0.35);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 7k. Falling Christmas Gift-Box Bombs (3x Artillery HE in 10m)
    for (let i = 0; i < this.activeGiftBombs.length; i++) {
      const gb = this.activeGiftBombs[i];
      const shadowScale = Math.max(0.35, 1 - gb.z / 200);
      ctx.save();
      ctx.fillStyle = `rgba(10, 14, 20, ${(0.34 * shadowScale).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(gb.x + 2, gb.y + 2, 10 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(gb.x, gb.y - gb.z);
      ctx.rotate(gb.spin);
      ctx.fillStyle = gb.palette.box;
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.fillStyle = gb.palette.ribbon;
      ctx.fillRect(-2, -7, 4, 14);
      ctx.fillRect(-7, -2, 14, 4);
      ctx.restore();
    }

    // 7l. Flying Santa Reindeer Squadron (chaotic curved arcs across cone)
    for (let i = 0; i < this.activeReindeer.length; i++) {
      const rd = this.activeReindeer[i];
      if (rd.delay > 0) continue;
      const alt = 128 + Math.sin(rd.gallopPhase * 0.5) * 6;
      ctx.save();
      // Ground shadow
      ctx.fillStyle = 'rgba(10, 14, 20, 0.24)';
      ctx.beginPath();
      ctx.ellipse(rd.x, rd.y, 16, 8, rd.angle || 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(rd.x, rd.y - alt);
      ctx.rotate(rd.angle || 0);
      // Golden stardust aura
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      glow.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
      glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      // Animated galloping legs
      const stride = Math.sin(rd.gallopPhase) * 5;
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-8, 3); ctx.lineTo(-12 - stride, 8);
      ctx.moveTo(-6, -3); ctx.lineTo(-10 + stride, -8);
      ctx.moveTo(7, 3); ctx.lineTo(12 + stride, 7);
      ctx.moveTo(7, -3); ctx.lineTo(12 - stride, -7);
      ctx.stroke();

      // Reindeer torso & neck/head
      ctx.fillStyle = '#7c4d2b';
      ctx.strokeStyle = '#3b2110';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 11, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(11, 0, 5.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Antlers
      ctx.strokeStyle = '#d6b384';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(10, -2); ctx.lineTo(15, -8); ctx.lineTo(18, -6);
      ctx.moveTo(10, 2); ctx.lineTo(15, 8); ctx.lineTo(18, 6);
      ctx.stroke();

      // Festive red/gold harness + Rudolph nose
      ctx.fillStyle = rd.hasRudolphNose ? '#ef4444' : '#f5c842';
      ctx.beginPath();
      ctx.arc(16.2, 0, rd.hasRudolphNose ? 2.4 : 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Live Ghost Placement / Artillery / Air Support / Katyusha Preview
    if (this.buildTool && mouseWorld) {
      ctx.save();
      if (this.buildTool === 'KATYUSHA') {
        if (this.katyushaDragStart) {
          const endPt = this.katyushaDragEnd || mouseWorld;
          const p = this.computeKatyushaParams(this.katyushaDragStart.x, this.katyushaDragStart.y, endPt.x, endPt.y);
          const colStroke = p.valid ? 'rgba(255, 110, 84, 0.96)' : 'rgba(235, 86, 74, 0.85)';
          const colFill = p.valid ? 'rgba(255, 110, 84, 0.16)' : 'rgba(235, 86, 74, 0.12)';
          const halfW = p.widthPx * 0.5;
          const x2 = p.startX + p.ux * p.corridorLen;
          const y2 = p.startY + p.uy * p.corridorLen;
          ctx.fillStyle = colFill;
          ctx.beginPath();
          ctx.moveTo(p.startX + p.px * halfW, p.startY + p.py * halfW);
          ctx.lineTo(x2 + p.px * halfW, y2 + p.py * halfW);
          ctx.lineTo(x2 - p.px * halfW, y2 - p.py * halfW);
          ctx.lineTo(p.startX - p.px * halfW, p.startY - p.py * halfW);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = colStroke;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([8, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = colStroke;
          ctx.font = '700 10px monospace';
          ctx.fillText(
            p.valid ? `KATYUSHA SALVO (${KATYUSHA_TOTAL_ROCKETS} ROCKETS)` : 'DRAG LONGER TO SET KATYUSHA',
            p.endX + 12,
            p.endY - 10
          );
        } else {
          ctx.strokeStyle = 'rgba(255, 110, 84, 0.88)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(mouseWorld.x, mouseWorld.y, 18, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#ff9682';
          ctx.font = '700 9.5px monospace';
          ctx.fillText('PRESS & DRAG FOR KATYUSHA (20 ROCKETS)', mouseWorld.x + 14, mouseWorld.y - 10);
        }
      } else if (this.buildTool === 'AIR_SUPPORT') {
        if (this.airSupportDragStart) {
          const endPt = this.airSupportDragEnd || mouseWorld;
          const p = this.computeAirSupportParams(this.airSupportDragStart.x, this.airSupportDragStart.y, endPt.x, endPt.y);
          const colStroke = p.valid ? 'rgba(255, 168, 84, 0.95)' : 'rgba(235, 86, 74, 0.9)';
          const colFill = p.valid ? 'rgba(255, 168, 84, 0.16)' : 'rgba(235, 86, 74, 0.12)';
          const bandHalfW = p.dispersionPx;
          // Draw two strictly parallel 5m-spaced dispersion corridors
          for (const side of [-1, 1]) {
            const cx1 = p.startX + p.px * (side * p.halfStreamSep);
            const cy1 = p.startY + p.py * (side * p.halfStreamSep);
            const cx2 = cx1 + p.ux * p.strafeLen;
            const cy2 = cy1 + p.uy * p.strafeLen;

            ctx.fillStyle = colFill;
            ctx.beginPath();
            ctx.moveTo(cx1 + p.px * bandHalfW, cy1 + p.py * bandHalfW);
            ctx.lineTo(cx2 + p.px * bandHalfW, cy2 + p.py * bandHalfW);
            ctx.lineTo(cx2 - p.px * bandHalfW, cy2 - p.py * bandHalfW);
            ctx.lineTo(cx1 - p.px * bandHalfW, cy1 - p.py * bandHalfW);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = colStroke;
            ctx.lineWidth = 2.0;
            ctx.setLineDash([8, 5]);
            ctx.beginPath();
            ctx.moveTo(cx1, cy1);
            ctx.lineTo(cx2, cy2);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.fillStyle = colStroke;
          ctx.font = '700 10px monospace';
          const lenM = Math.round(p.strafeLen / ZS_PX_PER_METER);
          const dispM = Math.round((p.dispersionPx * 2) / ZS_PX_PER_METER);
          ctx.fillText(
            p.valid ? `AIR SUPPORT ${lenM}M • SPREAD ${dispM}M (50 RDS)` : 'DRAG TO SET STRAFE VECTOR',
            p.endX + 12,
            p.endY - 10
          );
        } else {
          ctx.strokeStyle = 'rgba(255, 168, 84, 0.85)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(mouseWorld.x, mouseWorld.y, 18, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#ffc07a';
          ctx.font = '700 9.5px monospace';
          ctx.fillText('PRESS & DRAG FOR AIR SUPPORT', mouseWorld.x + 14, mouseWorld.y - 10);
        }
      } else if (this.buildTool === 'ARTILLERY') {
        const ax = mouseWorld.x;
        const ay = mouseWorld.y;
        const circles = this.getArtilleryStrikeCircles(ax, ay);
        // Outer 10m blast radius zone(s): 1 circle normally, 3 overlapping triangular circles after upgrade
        ctx.strokeStyle = 'rgba(245, 200, 66, 0.94)';
        ctx.fillStyle = 'rgba(245, 200, 66, 0.13)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([8, 6]);
        for (const c of circles) {
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Inner center target indicator ring + bullseye + crosshair locked to cursor
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 76, 58, 0.96)';
        ctx.fillStyle = 'rgba(255, 76, 58, 0.16)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(ax, ay, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crosshair ticks centered on (ax, ay)
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ax - 28, ay);
        ctx.lineTo(ax - 7, ay);
        ctx.moveTo(ax + 7, ay);
        ctx.lineTo(ax + 28, ay);
        ctx.moveTo(ax, ay - 28);
        ctx.lineTo(ax, ay - 7);
        ctx.moveTo(ax, ay + 7);
        ctx.lineTo(ax, ay + 28);
        ctx.stroke();

        // Exact impact center dot
        ctx.fillStyle = '#ff3b2f';
        ctx.beginPath();
        ctx.arc(ax, ay, 3.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#3a1a08';
        ctx.font = '700 11px monospace';
        ctx.fillText('ARTILLERY TARGET (10M)', ax + 22, ay - 18);
      } else if (this.buildTool === 'MORTAR') {
        const chk = this.validatePlacement('MORTAR', mouseWorld.x, mouseWorld.y, infantry);
        ctx.strokeStyle = chk.ok ? 'rgba(64, 185, 110, 0.9)' : 'rgba(224, 88, 78, 0.9)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(mouseWorld.x, mouseWorld.y, 16, 0, Math.PI * 2);
        ctx.stroke();
        // 20m Dead Zone indicator ring
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(240, 110, 98, 0.55)';
        ctx.beginPath();
        ctx.arc(mouseWorld.x, mouseWorld.y, MORTAR_MIN_RANGE_PX, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = chk.ok ? '#13261a' : '#2a1212';
        ctx.font = '700 11px monospace';
        ctx.fillText(chk.ok ? `MORTAR TEAM (${chk.cost}G)` : chk.reason, mouseWorld.x + 18, mouseWorld.y - 10);
      } else if (this.buildTool === 'TRENCH' && this.trenchDragStart) {
        const chk = this.validatePlacement('TRENCH', this.trenchDragStart.x, this.trenchDragStart.y, infantry, mouseWorld.x, mouseWorld.y);
        ctx.strokeStyle = chk.ok ? 'rgba(64, 185, 110, 0.88)' : 'rgba(224, 88, 78, 0.88)';
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(this.trenchDragStart.x, this.trenchDragStart.y);
        ctx.lineTo(mouseWorld.x, mouseWorld.y);
        ctx.stroke();
        ctx.fillStyle = chk.ok ? '#13261a' : '#2a1212';
        ctx.font = '700 12px monospace';
        ctx.fillText(`${chk.lengthM}M • ${chk.cost}G${chk.ok ? '' : ' (' + chk.reason + ')'}`, mouseWorld.x + 14, mouseWorld.y - 10);
      } else if (this.buildTool === 'BARBED_WIRE') {
        if (this.wireDragStart) {
          const sx = this.wireDragStart.x;
          const sy = this.wireDragStart.y;
          const chk = this.validatePlacement('BARBED_WIRE', sx, sy, infantry, mouseWorld.x, mouseWorld.y);
          const lenPx = Math.hypot(mouseWorld.x - sx, mouseWorld.y - sy);
          const ang = Math.atan2(mouseWorld.y - sy, mouseWorld.x - sx);
          const mx = (sx + mouseWorld.x) * 0.5;
          const my = (sy + mouseWorld.y) * 0.5;
          const half = lenPx * 0.5;

          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(ang);
          ctx.strokeStyle = chk.ok ? 'rgba(64, 185, 110, 0.94)' : 'rgba(224, 88, 78, 0.94)';
          ctx.fillStyle = chk.ok ? 'rgba(64, 185, 110, 0.18)' : 'rgba(224, 88, 78, 0.18)';
          ctx.lineWidth = 2.0;
          ctx.fillRect(-half, -5, lenPx, 10);
          ctx.beginPath();
          ctx.moveTo(-half, -4);
          ctx.lineTo(half, -4);
          ctx.moveTo(-half, 4);
          ctx.lineTo(half, 4);
          for (let wx = -half; wx < half - 2; wx += 12) {
            const wEnd = Math.min(half, wx + 6);
            ctx.moveTo(wx, -5);
            ctx.lineTo(wEnd, 5);
            ctx.moveTo(wEnd, -5);
            ctx.lineTo(wx, 5);
          }
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = chk.ok ? '#13261a' : '#7a1919';
          ctx.font = '700 12px monospace';
          ctx.fillText(
            `${chk.lengthM}M • ${chk.cost}G${chk.ok ? '' : ' (' + chk.reason + ')'}`,
            mouseWorld.x + 14,
            mouseWorld.y - 12
          );
        } else {
          const snapPt = this.snapWireStart(mouseWorld.x, mouseWorld.y);
          ctx.strokeStyle = snapPt.snapped ? 'rgba(64, 215, 130, 0.95)' : 'rgba(130, 175, 205, 0.9)';
          ctx.fillStyle = snapPt.snapped ? 'rgba(64, 215, 130, 0.25)' : 'rgba(130, 175, 205, 0.18)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(snapPt.x, snapPt.y, snapPt.snapped ? 8 : 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#13261a';
          ctx.font = '700 11px monospace';
          ctx.fillText(
            snapPt.snapped ? 'SNAP TO WIRE • DRAG TO EXTEND' : 'DRAG TO DRAW WIRE (20G/10M)',
            mouseWorld.x + 14,
            mouseWorld.y - 12
          );
        }
      } else if (this.buildTool === 'MINEFIELD') {
        if (this.mineDragStart) {
          const sx = this.mineDragStart.x;
          const sy = this.mineDragStart.y;
          const chk = this.validatePlacement('MINEFIELD', sx, sy, infantry, mouseWorld.x, mouseWorld.y);
          ctx.save();
          ctx.strokeStyle = chk.ok ? 'rgba(230, 184, 106, 0.85)' : 'rgba(224, 88, 78, 0.90)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(mouseWorld.x, mouseWorld.y);
          ctx.stroke();
          ctx.setLineDash([]);
          for (const pt of chk.points) {
            ctx.fillStyle = chk.ok ? 'rgba(230, 184, 106, 0.14)' : 'rgba(224, 88, 78, 0.14)';
            ctx.strokeStyle = chk.ok ? 'rgba(230, 184, 106, 0.45)' : 'rgba(224, 88, 78, 0.45)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, MINE_BLAST_RADIUS_PX, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = chk.ok ? '#f5c842' : '#ff6b6b';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          ctx.fillStyle = chk.ok ? '#13261a' : '#7a1919';
          ctx.font = '700 12px monospace';
          ctx.fillText(
            `${chk.count} MINES • ${chk.cost}G${chk.ok ? '' : ' (' + chk.reason + ')'}`,
            mouseWorld.x + 14,
            mouseWorld.y - 12
          );
        } else {
          ctx.strokeStyle = 'rgba(230, 184, 106, 0.92)';
          ctx.fillStyle = 'rgba(230, 184, 106, 0.22)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(mouseWorld.x, mouseWorld.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#13261a';
          ctx.font = '700 11px monospace';
          ctx.fillText('DRAG TO LAY MINES (120G / 7M)', mouseWorld.x + 14, mouseWorld.y - 10);
        }
      } else if (this.buildTool === 'WATCHTOWER') {
        const chk = this.validatePlacement('WATCHTOWER', mouseWorld.x, mouseWorld.y, infantry);
        ctx.strokeStyle = chk.ok ? 'rgba(64, 185, 110, 0.94)' : 'rgba(224, 88, 78, 0.94)';
        ctx.fillStyle = chk.ok ? 'rgba(64, 185, 110, 0.2)' : 'rgba(224, 88, 78, 0.2)';
        ctx.lineWidth = 2.2;
        ctx.fillRect(mouseWorld.x - 21, mouseWorld.y - 21, 42, 42);
        ctx.strokeRect(mouseWorld.x - 21, mouseWorld.y - 21, 42, 42);
        ctx.fillStyle = chk.ok ? '#13261a' : '#7a1919';
        ctx.font = '700 11px monospace';
        ctx.fillText(chk.ok ? `WATCHTOWER (-${chk.cost}G)` : chk.reason, mouseWorld.x + 26, mouseWorld.y - 12);
      } else {
        const chk = this.validatePlacement(this.buildTool, mouseWorld.x, mouseWorld.y, infantry);
        const col = chk.ok ? 'rgba(54, 175, 98, 0.92)' : 'rgba(218, 68, 58, 0.92)';
        const fill = chk.ok ? 'rgba(54, 175, 98, 0.22)' : 'rgba(218, 68, 58, 0.22)';
        ctx.strokeStyle = col;
        ctx.fillStyle = fill;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(mouseWorld.x, mouseWorld.y, this.buildTool === 'FOXHOLE' ? 18 : 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = chk.ok ? '#12291c' : '#7a1919';
        ctx.font = '700 11px monospace';
        const label = chk.ok ? `${this.buildTool} (-${chk.cost}G)` : chk.reason;
        ctx.fillText(label, mouseWorld.x + 16, mouseWorld.y - 12);
      }
      ctx.restore();
    }
  }

  renderScreenWeather(ctx, dpr, vw, vh) {
    if (!this.active || !isChristmasSeason()) return;
    const weatherTier = this.wave <= 2 ? 0 : (this.wave <= 4 ? 1 : 2);
    const activeFlakes = weatherTier === 0 ? 40 : (weatherTier === 1 ? 105 : 180);

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Peripheral winter distance fog / cold overcast vignette (keeps center combat area crisp, reduces edge visibility in blizzard)
    const cx = vw * 0.5;
    const cy = vh * 0.5;
    const outerR = Math.hypot(cx, cy);
    const fogGrad = ctx.createRadialGradient(cx, cy, outerR * (weatherTier === 2 ? 0.28 : 0.48), cx, cy, outerR);
    fogGrad.addColorStop(0, 'rgba(175, 198, 218, 0)');
    fogGrad.addColorStop(
      0.72,
      weatherTier === 2 ? 'rgba(176, 198, 216, 0.22)' : (weatherTier === 1 ? 'rgba(170, 192, 210, 0.11)' : 'rgba(162, 184, 204, 0.05)')
    );
    fogGrad.addColorStop(
      1,
      weatherTier === 2 ? 'rgba(164, 188, 208, 0.42)' : (weatherTier === 1 ? 'rgba(154, 178, 198, 0.22)' : 'rgba(140, 162, 182, 0.14)')
    );
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, vw, vh);

    // 2. Ground-skimming wind-blown snow gusts
    const streakCount = weatherTier === 0 ? 8 : (weatherTier === 1 ? 16 : this.windStreaks.length);
    ctx.lineCap = 'round';
    for (let i = 0; i < streakCount; i++) {
      const ws = this.windStreaks[i];
      const sx = ws.x * vw;
      const sy = ws.y * vh;
      const dx = ws.len * vw * (weatherTier === 2 ? 1.45 : 1.0);
      const dy = dx * 0.18;
      ctx.strokeStyle = `rgba(236, 246, 255, ${(ws.alpha * (weatherTier === 2 ? 1.55 : 0.9)).toFixed(3)})`;
      ctx.lineWidth = weatherTier === 2 ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + dx, sy + dy);
      ctx.stroke();
    }

    // 3. Falling snowflakes
    ctx.fillStyle = weatherTier === 2 ? 'rgba(244, 250, 255, 0.85)' : 'rgba(235, 244, 255, 0.62)';
    for (let i = 0; i < activeFlakes; i++) {
      const f = this.snowFlakes[i];
      ctx.beginPath();
      ctx.arc(f.x * vw, f.y * vh, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawSovietStar(ctx, cx, cy, outerR) {
    const innerR = outerR * 0.42;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#cc342b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 236, 224, 0.85)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.restore();
  }

  _renderPetlyakovPe2(ctx, ac) {
    // 1. Ground shadow matching Pe-2 tapered wings, twin nacelles, slender fuselage & twin tail
    ctx.save();
    ctx.translate(ac.x + 52, ac.y + 62);
    ctx.rotate(ac.angle);
    ctx.fillStyle = 'rgba(14, 20, 28, 0.22)';
    ctx.beginPath();
    // Tapered wing shadow
    ctx.moveTo(12, -7);
    ctx.lineTo(0, -64);
    ctx.lineTo(-12, -62);
    ctx.lineTo(-14, -7);
    ctx.lineTo(-14, 7);
    ctx.lineTo(-12, 62);
    ctx.lineTo(0, 64);
    ctx.lineTo(12, 7);
    ctx.closePath();
    // Slender fuselage shadow
    ctx.ellipse(-2, 0, 46, 6.5, 0, 0, Math.PI * 2);
    // Horizontal tailplane shadow
    ctx.rect(-50, -23, 12, 46);
    ctx.fill();
    ctx.restore();

    // 2. Petlyakov Pe-2 Airframe (WWII VVS olive-green camouflage)
    ctx.save();
    ctx.translate(ac.x, ac.y);
    ctx.rotate(ac.angle);

    // Main tapered wings (swept leading edge, narrower tip chord)
    ctx.fillStyle = '#4e5e44';
    ctx.strokeStyle = '#1b2218';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(13, -6);
    ctx.lineTo(1, -64);
    ctx.lineTo(-11, -61);
    ctx.lineTo(-14, -7);
    ctx.lineTo(-14, 7);
    ctx.lineTo(-11, 61);
    ctx.lineTo(1, 64);
    ctx.lineTo(13, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle VVS two-tone camo patches & control surface panel lines on wings
    ctx.fillStyle = 'rgba(56, 68, 49, 0.72)';
    ctx.beginPath();
    ctx.moveTo(6, -26);
    ctx.lineTo(-1, -54);
    ctx.lineTo(-10, -50);
    ctx.lineTo(-9, -24);
    ctx.closePath();
    ctx.moveTo(4, 24);
    ctx.lineTo(-2, 52);
    ctx.lineTo(-10, 48);
    ctx.lineTo(-10, 26);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(26, 33, 22, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-9, -18);
    ctx.lineTo(-8, -58);
    ctx.moveTo(-9, 18);
    ctx.lineTo(-8, 58);
    ctx.stroke();

    // Characteristic Pe-2 Twin Tail (horizontal stabilizer + dual vertical endplate rudders)
    ctx.fillStyle = '#48573f';
    ctx.strokeStyle = '#1b2218';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-36, -5);
    ctx.lineTo(-42, -23);
    ctx.lineTo(-50, -22);
    ctx.lineTo(-48, 0);
    ctx.lineTo(-50, 22);
    ctx.lineTo(-42, 23);
    ctx.lineTo(-36, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin vertical tail fins / rudders at tips of horizontal stabilizer
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#3d4a35';
      ctx.strokeStyle = '#171d14';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-52, side * 22 - 2.3, 14, 4.6, 1.5);
      ctx.fill();
      ctx.stroke();
      // Red tail flash accent
      ctx.fillStyle = '#c4362d';
      ctx.fillRect(-50, side * 22 - 1.1, 4, 2.2);
    }

    // Slender streamlined Pe-2 fuselage
    ctx.fillStyle = '#5a6b4f';
    ctx.strokeStyle = '#1b2218';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(43, 0);
    ctx.quadraticCurveTo(36, -6.8, 12, -7.2);
    ctx.lineTo(-16, -6.2);
    ctx.lineTo(-49, -2.5);
    ctx.lineTo(-49, 2.5);
    ctx.lineTo(-16, 6.2);
    ctx.lineTo(12, 7.2);
    ctx.quadraticCurveTo(36, 6.8, 43, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dorsal fuselage highlight
    ctx.fillStyle = 'rgba(130, 148, 114, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 0, 26, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Characteristic Pe-2 glazed navigator nose & stepped greenhouse cockpit + rear gunner blister
    ctx.fillStyle = '#20303b';
    ctx.strokeStyle = '#6f7e64';
    ctx.lineWidth = 0.9;
    // Glazed nose cone
    ctx.beginPath();
    ctx.moveTo(42.5, 0);
    ctx.quadraticCurveTo(39, -3.8, 33, -4.1);
    ctx.lineTo(33, 4.1);
    ctx.quadraticCurveTo(39, 3.8, 42.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Main pilot stepped canopy
    ctx.beginPath();
    ctx.roundRect(10, -4.4, 18, 8.8, 3);
    ctx.fill();
    ctx.stroke();
    // Canopy frame rib & specular glint
    ctx.strokeStyle = '#899a7e';
    ctx.beginPath();
    ctx.moveTo(19, -4.2);
    ctx.lineTo(19, 4.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(175, 215, 238, 0.35)';
    ctx.fillRect(14, -2.5, 9, 1.4);
    // Dorsal rear gunner turret glazing
    ctx.fillStyle = '#20303b';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 5.2, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twin Klimov M-105 inline engine nacelles + spinning 3-blade propellers + wing Red Stars
    const propBlur = 8.5 + Math.sin(ac.propPhase) * 2.2;
    for (const side of [-1, 1]) {
      const ny = side * 19.5;
      // Elongated inline engine nacelle extending forward of wing leading edge
      ctx.fillStyle = '#3f4b37';
      ctx.strokeStyle = '#181e15';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-5, ny - 4.2, 29, 8.4, 3.5);
      ctx.fill();
      ctx.stroke();
      // Nose radiator cowl & spinner
      ctx.fillStyle = '#262d24';
      ctx.fillRect(21, ny - 3.2, 3.5, 6.4);
      ctx.fillStyle = '#737d75';
      ctx.beginPath();
      ctx.arc(25.5, ny, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Spinning propeller blur disc
      ctx.strokeStyle = 'rgba(224, 236, 245, 0.72)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(26.2, ny - propBlur);
      ctx.lineTo(26.2, ny + propBlur);
      ctx.stroke();

      // Soviet Red Star wing insignia
      this._drawSovietStar(ctx, -3, side * 43, 5.2);
    }

    // Fuselage Soviet Red Star behind dorsal gunner
    this._drawSovietStar(ctx, -25, 0, 4.2);

    ctx.restore();
  }

  getHudSnapshot(infantry) {
    const counts = this.getDefenderTypeCounts(infantry);
    const living = this.getLivingDefenders(infantry);
    let grenadesTotal = 0;
    let posTower = 0;
    let posTrench = 0;
    let posCarry = 0;
    let posGround = 0;
    let veteranCount = 0;
    let sniperCount = 0;
    let selectedSoldier = null;
    for (const s of living) {
      grenadesTotal += s.grenadesLeft ?? 0;
      if (s.zsRank === 'VETERAN') veteranCount += 1;
      else if (s.zsRank === 'SNIPER') sniperCount += 1;
      if (s.id === this.selectedSoldierId) {
        const prof = s.getZSCombatProfile ? s.getZSCombatProfile() : null;
        selectedSoldier = {
          id: s.id,
          rank: s.zsRank || (s.zsUnitType === 'PPSH' ? 'PPSH-41' : 'RIFLEMAN'),
          wavesSurvived: s.wavesSurvived || 0,
          grenadesLeft: s.grenadesLeft ?? 0,
          hitPct: prof ? Math.round(prof.hitProbability * 100) : 75,
          dmgMult: prof?.damageMultiplier || 1,
          headshotPct: prof?.headshotChance ? Math.round(prof.headshotChance * 100) : null,
          location: s._zsWatchtowerId ? 'WATCHTOWER' : (s._zsCarryingCrate ? 'CARRYING' : (s.inTrench ? 'TRENCH' : 'GROUND')),
        };
      }
      if (s._zsWatchtowerId) posTower += 1;
      else if (s._zsCarryingCrate) posCarry += 1;
      else if (s.inTrench) posTrench += 1;
      else posGround += 1;
    }
    const activeTowers = this.watchtowers.filter((w) => !w.destroyed);
    const garrisonCount = activeTowers.reduce(
      (sum, w) => sum + w.slots.filter((sl) => sl.occupantId !== null).length,
      0
    );
    const selectedTowerObj = this.selectedWatchtowerId
      ? this.watchtowers.find((w) => w && w.id === this.selectedWatchtowerId) || null
      : null;
    return {
      wave: this.wave,
      maxWaves: this.maxWaves,
      waveState: this.waveState,
      zombiesRemaining: (this.waveTargetZombies - this.waveSpawned) + this.zombies.activeZombies.length,
      zombiesKilled: this.zombies.killsTotal,
      soldiersLost: this.soldiersLost,
      gold: this.economy.gold,
      squadAlive: counts.total,
      squadMax: this.getMaxSquad(),
      regularAlive: counts.regular,
      regularMax: MAX_REGULAR_SOLDIERS,
      ppshAlive: counts.ppsh,
      ppshMax: MAX_PPSH_SOLDIERS,
      dp27Alive: counts.dp27,
      flamethrowerAlive: counts.flamethrower,
      flamethrowerMax: MAX_FLAMETHROWERS,
      flamethrowerUnlocked: this.wave >= FLAMETHROWER_UNLOCK_WAVE,
      minefieldUnlocked: this.wave >= MINE_UNLOCK_WAVE,
      barbedWireUnlocked: this.wave >= BARBED_WIRE_UNLOCK_WAVE,
      watchtowerUnlocked: this.wave >= WATCHTOWER_UNLOCK_WAVE,
      mortarCount: this.mortarTeams.filter((m) => !m.destroyed).length,
      mortarMax: MAX_MORTAR_TEAMS,
      mortarUnlocked: this.wave >= MORTAR_UNLOCK_WAVE,
      mortarTooCloseCount: this.mortarTeams.filter((m) => !m.destroyed && m.statusText === 'TARGET TOO CLOSE').length,
      watchtowersCount: activeTowers.length,
      watchtowersMax: MAX_WATCHTOWERS,
      selectedWatchtower: selectedTowerObj
        ? {
            id: selectedTowerObj.id,
            hp: Math.ceil(selectedTowerObj.hp || 0),
            maxHp: selectedTowerObj.maxHp || WATCHTOWER_MAX_HP,
            destroyed: Boolean(selectedTowerObj.destroyed),
            statusLabel: selectedTowerObj.destroyed ? 'DESTROYED' : 'ACTIVE',
          }
        : null,
      grenadesTotal,
      grenadesMax: living.length * SOLDIER_MAX_GRENADES,
      grenadeCrateCost: this.getGrenadeCrateCost(),
      lastDeliveredGrenades: this.lastDeliveredGrenades,
      veteranCount,
      sniperCount,
      selectedSoldier,
      soldierPositions: { tower: posTower, trench: posTrench, carry: posCarry, ground: posGround },
      buildTool: this.buildTool,
      fortificationsUnlocked: this.wave >= 2,
      artilleryUnlocked: this.wave >= 3,
      artilleryUsesLeft: this.artilleryUsesLeft,
      artilleryMaxUses: this.wave >= 5 ? 5 : (this.wave >= 3 ? 2 : 0),
      artilleryCooldown: this.artilleryCooldown,
      artilleryUpgraded: this.artilleryUpgraded,
      artilleryUpgradeUnlocked: this.wave >= ARTILLERY_UPGRADE_UNLOCK_WAVE,
      artilleryUpgradeCost: ARTILLERY_UPGRADE_COST,
      airSupportUnlocked: this.wave >= AIR_SUPPORT_UNLOCK_WAVE,
      airSupportCooldown: this.airSupportCooldown,
      katyushaUnlocked: this.wave >= KATYUSHA_UNLOCK_WAVE,
      katyushaCooldown: this.katyushaCooldown,
      grenadeUnlocked: this.wave >= 3,
      grenadeCooldown: this.grenadeCooldown,
      lowAmmo: this.hasLowAmmo(infantry),
      noticeText: this.noticeText,
      specialWaveBanner: this.specialWaveBanner ? { ...this.specialWaveBanner } : null,
      subwaveBreak: (this.wave === 7 && this.wave7BreakTimer > 0)
        ? {
            wave: 7,
            nextSubwave: this.wave7Subwave + 1,
            totalSubwaves: WAVE7_SUBWAVES.length,
            nextCount: WAVE7_SUBWAVES[this.wave7Subwave]?.count || 0,
            timer: this.wave7BreakTimer,
          }
        : null,
      wave10Subwave: this.wave === 10 ? this.wave10Subwave : 0,
      wave10BreakTimer: this.wave10BreakTimer,
      showDeployZone: this.showDeployZone,
      discoveryPopup: this.activeDiscoveryPopup,
      airdrop: this.airdrop
        ? (() => {
            const ad = this.airdrop;
            const cr = ad.crate;
            const rawDist = cr ? Math.hypot(cr.x - ad.rallyX, cr.y - ad.rallyY) : 0;
            const curDist = Math.max(0, rawDist - DEPLOY_RADIUS_PX);
            const distM = ad.state === AIRDROP_STATE.DELIVERED ? 0 : Math.round(curDist / ZS_PX_PER_METER);
            let progressPct = 0;
            if (ad.state === AIRDROP_STATE.DELIVERED) progressPct = 100;
            else if (ad.state === AIRDROP_STATE.TRANSPORTING) {
              const initD = Math.max(1, ad.initialDistancePx || curDist);
              progressPct = Math.max(5, Math.min(99, Math.round((1 - curDist / initD) * 100)));
            }
            let statusLabel = 'IDLE';
            if (ad.state === AIRDROP_STATE.AIRCRAFT_INCOMING) statusLabel = 'AIRCRAFT INCOMING';
            else if (ad.state === AIRDROP_STATE.DROPPING) statusLabel = 'SUPPLY DROPPED';
            else if (ad.state === AIRDROP_STATE.LANDED) {
              statusLabel = ad.carrierIds.length < AIRDROP_MIN_CARRIERS ? 'AWAITING TRANSPORT CREW' : 'TRANSPORT IN PROGRESS';
            } else if (ad.state === AIRDROP_STATE.TRANSPORTING) statusLabel = 'RETURNING TO BASE';
            else if (ad.state === AIRDROP_STATE.DELIVERED) statusLabel = 'SUPPLY DELIVERED';
            return {
              state: ad.state,
              statusLabel,
              crateType: ad.crateType || 'AMMO',
              dropX: Math.round(cr?.x ?? ad.dropX),
              dropY: Math.round(cr?.y ?? ad.dropY),
              distanceM: distM,
              progressPct,
              carriersAssigned: ad.carrierIds.length,
              carriersRequired: AIRDROP_MIN_CARRIERS,
              escortCount: ad.escortCount || 0,
              lastDeliveredRounds: this.lastDeliveredRounds,
              inProgress:
                ad.state !== AIRDROP_STATE.IDLE &&
                ad.state !== AIRDROP_STATE.DELIVERED,
            };
          })()
        : {
            state: AIRDROP_STATE.IDLE,
            statusLabel: 'IDLE',
            crateType: 'AMMO',
            dropX: 0,
            dropY: 0,
            distanceM: 0,
            progressPct: 0,
            carriersAssigned: 0,
            carriersRequired: AIRDROP_MIN_CARRIERS,
            escortCount: 0,
            lastDeliveredRounds: this.lastDeliveredRounds,
            inProgress: false,
          },
    };
  }
}
