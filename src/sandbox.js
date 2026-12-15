/**
 * Simulation Sandbox Manager:
 * Allows spawning, multi-spawning, placing, deleting, and resetting existing
 * vehicles, infantry, artillery, and heavy MG emplacements for physics,
 * ballistics, collision, and combat testing.
 */
import { CONFIG } from './config.js';
import { GermanSoldier } from './infantry.js?v=34';
import { PanzerIIITarget } from './target.js?v=20';
import { HeavyMGPosition } from './combat/heavyMG.js?v=33';
import { ZiS3FieldGun } from './combat/zis3.js?v=33';
import { findClearSoldierSpawn } from './combat/infantrySpacing.js?v=34';

export const SANDBOX_ENTITY_DEFS = [
  { id: 'panzer_iii', label: 'Panzer III Ausf. L (Đức)', category: 'TANK' },
  { id: 't34_85', label: 'T-34-85 Model 1944 (Liên Xô)', category: 'TANK' },
  { id: 'ger_kar98k', label: 'Bộ binh Đức (Kar98k)', category: 'INFANTRY' },
  { id: 'sov_mosin', label: 'Bộ binh Liên Xô (Mosin-Nagant)', category: 'INFANTRY' },
  { id: 'sov_ppsh', label: 'Bộ binh Liên Xô (PPSh-41)', category: 'INFANTRY' },
  { id: 'zis3', label: 'Pháo ZiS-3 76.2mm + Kíp pháo', category: 'ARTILLERY' },
  { id: 'dshk', label: 'Súng máy nặng DShK 12.7mm', category: 'HEAVY_MG' },
];

function clampWorld(v, max) {
  const pad = (CONFIG.WORLD.BORDER_PADDING || 70) + 55;
  return Math.max(pad, Math.min(max - pad, v));
}

export class SimulationSandbox {
  constructor() {
    this.active = false;
    this.selectedType = 'panzer_iii';
    this.quantity = 1;
    this.toolMode = 'SPAWN'; // 'SPAWN' | 'DELETE'
    this.placeMode = 'CLICK'; // 'CLICK' | 'FRONT'
    this.combatEnabled = true;
    this.mapPreset = 'simulation'; // 'simulation' | 'trench' | 'natural'
    this._nextId = 2000;
  }

  resetDefaults() {
    this.selectedType = 'panzer_iii';
    this.quantity = 1;
    this.toolMode = 'SPAWN';
    this.placeMode = 'CLICK';
  }

  spawnAt(worldX, worldY, {
    type = this.selectedType,
    quantity = this.quantity,
    facingAngle = Math.PI,
    reinforcements,
    targets,
    infantry,
    heavyMGs,
    artilleryGuns,
  }) {
    const w = CONFIG.WORLD.WIDTH;
    const h = CONFIG.WORLD.HEIGHT;
    const count = Math.max(1, Math.min(10, Number(quantity) || 1));
    const isVehicle = type === 'panzer_iii' || type === 't34_85' || type === 'zis3';
    const spacing = isVehicle ? 145 : 38;
    const perpX = -Math.sin(facingAngle);
    const perpY = Math.cos(facingAngle);
    let spawned = 0;

    for (let i = 0; i < count; i++) {
      const col = (i % 5) - Math.min(4, count - 1) * 0.5;
      const row = Math.floor(i / 5);
      const sx = clampWorld(worldX + perpX * col * spacing - Math.cos(facingAngle) * row * spacing, w);
      const sy = clampWorld(worldY + perpY * col * spacing - Math.sin(facingAngle) * row * spacing, h);

      if (type === 'panzer_iii') {
        const pz = new PanzerIIITarget(sx, sy, facingAngle, {
          combatEnabled: this.combatEnabled,
        });
        pz.sandboxSpawned = true;
        targets.push(pz);
        spawned++;
      } else if (type === 't34_85' && reinforcements) {
        const t34 = reinforcements.spawnDefenseTank(sx, sy, facingAngle, { x: sx, y: sy });
        t34.sandboxSpawned = true;
        spawned++;
      } else if (type === 'sov_mosin' || type === 'sov_ppsh' || type === 'ger_kar98k') {
        const isGer = type === 'ger_kar98k';
        const weaponId = type === 'sov_ppsh' ? 'PPSH_41' : (isGer ? 'KAR98K' : 'MOSIN_1891_30');
        const clearPos = findClearSoldierSpawn(sx, sy, {
          infantry,
          tanks: targets,
          heavyMGs,
          artilleryGuns,
          environment,
        });
        const soldier = new GermanSoldier(this._nextId++, clearPos.x, clearPos.y, facingAngle, {
          faction: isGer ? 'german' : 'soviet',
          uniformStyle: 'infantry',
          weaponId,
          combatEnabled: this.combatEnabled,
          customBattleMode: true,
        });
        soldier.sandboxSpawned = true;
        infantry.push(soldier);
        spawned++;
      } else if (type === 'zis3') {
        const cmd = new GermanSoldier(this._nextId++, sx - 19, sy + 12, facingAngle, {
          faction: 'soviet',
          weaponId: 'MOSIN_1891_30',
          isArtilleryCrew: true,
          artilleryRole: 'COMMANDER',
          combatEnabled: this.combatEnabled,
        });
        const ldr = new GermanSoldier(this._nextId++, sx + 19, sy + 20, facingAngle, {
          faction: 'soviet',
          weaponId: 'MOSIN_1891_30',
          isArtilleryCrew: true,
          artilleryRole: 'LOADER',
          combatEnabled: this.combatEnabled,
        });
        const gnr = new GermanSoldier(this._nextId++, sx - 10, sy + 32, facingAngle, {
          faction: 'soviet',
          weaponId: 'MOSIN_1891_30',
          isArtilleryCrew: true,
          artilleryRole: 'GUNNER',
          combatEnabled: this.combatEnabled,
        });
        const gun = new ZiS3FieldGun(sx, sy, facingAngle, {
          id: `sandbox_zis3_${this._nextId++}`,
          commander: cmd,
          loader: ldr,
          gunner: gnr,
        });
        gun.sandboxSpawned = true;
        cmd.artilleryGun = gun;
        ldr.artilleryGun = gun;
        gnr.artilleryGun = gun;
        artilleryGuns.push(gun);
        infantry.push(cmd, ldr, gnr);
        spawned++;
      } else if (type === 'dshk') {
        const op = new GermanSoldier(
          this._nextId++,
          sx - Math.cos(facingAngle) * 18,
          sy - Math.sin(facingAngle) * 18,
          facingAngle,
          {
            faction: 'soviet',
            weaponId: 'MOSIN_1891_30',
            isHmgOperator: true,
            combatEnabled: this.combatEnabled,
          }
        );
        const hmg = new HeavyMGPosition(`sandbox_dshk_${this._nextId++}`, sx, sy, facingAngle, {
          faction: 'soviet',
          operator: op,
        });
        hmg.sandboxSpawned = true;
        op.hmgEmplacement = hmg;
        heavyMGs.push(hmg);
        infantry.push(op);
        spawned++;
      }
    }
    return spawned;
  }

  deleteEntityAt(worldX, worldY, {
    playerEntity = null,
    reinforcements,
    targets,
    infantry,
    heavyMGs,
    artilleryGuns,
  }) {
    // 1. Enemy Panzer IIIs (never delete player's own controlled vehicle)
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      if (!t || t === playerEntity) continue;
      if (Math.hypot(worldX - t.x, worldY - t.y) <= 68) {
        targets.splice(i, 1);
        return true;
      }
    }
    // 2. Friendly T-34-85s
    if (reinforcements?.friendlyTanks) {
      for (let i = reinforcements.friendlyTanks.length - 1; i >= 0; i--) {
        const ft = reinforcements.friendlyTanks[i];
        if (!ft || ft === playerEntity) continue;
        if (Math.hypot(worldX - ft.x, worldY - ft.y) <= 68) {
          reinforcements.friendlyTanks.splice(i, 1);
          if (reinforcements.requests) {
            reinforcements.requests = reinforcements.requests.filter((r) => r.tank !== ft);
          }
          return true;
        }
      }
    }
    // 3. ZiS-3 artillery (+ its crew)
    for (let i = artilleryGuns.length - 1; i >= 0; i--) {
      const gun = artilleryGuns[i];
      if (!gun) continue;
      if (Math.hypot(worldX - gun.x, worldY - gun.y) <= 36) {
        const crewSet = new Set([gun.crew?.COMMANDER, gun.crew?.LOADER, gun.crew?.GUNNER].filter(Boolean));
        for (let j = infantry.length - 1; j >= 0; j--) {
          if (crewSet.has(infantry[j])) infantry.splice(j, 1);
        }
        artilleryGuns.splice(i, 1);
        return true;
      }
    }
    // 4. DShK HMGs (+ operator)
    for (let i = heavyMGs.length - 1; i >= 0; i--) {
      const hmg = heavyMGs[i];
      if (!hmg) continue;
      if (Math.hypot(worldX - hmg.x, worldY - hmg.y) <= 30) {
        if (hmg.operator) {
          const idx = infantry.indexOf(hmg.operator);
          if (idx >= 0) infantry.splice(idx, 1);
        }
        heavyMGs.splice(i, 1);
        return true;
      }
    }
    // 5. Infantry
    for (let i = infantry.length - 1; i >= 0; i--) {
      const s = infantry[i];
      if (!s) continue;
      if (Math.hypot(worldX - s.x, worldY - s.y) <= 24) {
        infantry.splice(i, 1);
        return true;
      }
    }
    return false;
  }
}
