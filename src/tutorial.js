/**
 * Interactive T-34-85 Tutorial Manager (13 Sequential Steps).
 * - Gates all player vehicle/camera/weapon inputs per step via getGatedInput().
 * - Tracks real vehicle state: turret angle, engine state, transmission gear,
 *   world coordinates, cannon loading & firing, X-ray damage inspection, and MG fire.
 * - Renders yellow dashed directional/objective overlays & off-screen target arrows.
 */
import { CONFIG } from './config.js';
import { PanzerIIITarget } from './target.js?v=20';
import { GermanSoldier } from './infantry.js?v=21';
import { GEAR_ORDER } from './drivetrain.js';

function normalizeAngle(a) {
  let res = (a + Math.PI) % (Math.PI * 2);
  if (res < 0) res += Math.PI * 2;
  return res - Math.PI;
}

export const TUTORIAL_STEPS = [
  {
    id: 'STEP_01_TURRET',
    number: 1,
    title: 'STEP 01: TURRET ROTATION',
    keys: ['Q', 'R'],
    instruction:
      'Dùng phím [Q] để xoay tháp pháo sang trái tối thiểu 10°, sau đó nhấn [R] để xoay phải 10° trở về hướng ban đầu (quay tay khi động cơ tắt).',
    allowedRawKeys: ['KeyQ', 'KeyR', 'KeyE'],
    mapTurretRightFromR: true,
  },
  {
    id: 'STEP_02_ENGINE',
    number: 2,
    title: 'STEP 02: ENGINE START',
    keys: ['I'],
    instruction:
      'Nhấn [I] để khởi động động cơ diesel V-2-34. Chờ hệ thống đánh lửa hoàn tất và chuyển sang trạng thái RUNNING.',
    allowedRawKeys: ['KeyI'],
  },
  {
    id: 'STEP_03_POWERED_TURRET',
    number: 3,
    title: 'STEP 03: POWERED TURRET',
    keys: ['Q', 'R'],
    instruction:
      'Động cơ đang chạy cung cấp điện cho mô-tơ tháp pháo (nhanh hơn ~6 lần so với quay tay). Thử xoay trái [Q] và phải [R] để cảm nhận tốc độ mới.',
    allowedRawKeys: ['KeyQ', 'KeyR', 'KeyE'],
    mapTurretRightFromR: true,
  },
  {
    id: 'STEP_04_FORWARD_GEARS',
    number: 4,
    title: 'STEP 04: FORWARD GEARS',
    keys: ['SHIFT+W', 'W'],
    instruction:
      'Nhấn [Shift + W] để lên số tiến (1 → 5) và giữ [W] để di chuyển về phía trước. Lên tới số tiến cao nhất (Số 5).',
    allowedRawKeys: ['ShiftLeft', 'ShiftRight', 'KeyW'],
  },
  {
    id: 'STEP_05_REVERSE',
    number: 5,
    title: 'STEP 05: REVERSE GEAR',
    keys: ['SHIFT+S', 'S'],
    instruction:
      'Nhấn [Shift + S] nhiều lần để về số lùi [R] trên hộp số, sau đó giữ [S] (hoặc W khi đang ở số R) để lùi xe.',
    allowedRawKeys: ['ShiftLeft', 'ShiftRight', 'KeyS'],
  },
  {
    id: 'STEP_06_NAVIGATION',
    number: 6,
    title: 'STEP 06: NAVIGATION',
    keys: ['W', 'A', 'S', 'D', 'SHIFT'],
    instruction:
      'Điều khiển xe tăng tới vùng mục tiêu màu vàng (~200m phía Đông Bắc). Theo mũi tên chỉ hướng ở mép màn hình nếu mục tiêu nằm ngoài tầm nhìn.',
    allowedRawKeys: ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'ShiftRight'],
  },
  {
    id: 'STEP_07_TARGET_ACQ',
    number: 7,
    title: 'STEP 07: TARGET ACQUISITION',
    keys: ['Q', 'R', '1-4'],
    instruction:
      'Một xe Panzer III địch đã xuất hiện! Xoay tháp pháo [Q]/[R] ngắm về phía mục tiêu và nhấn [1]–[4] để chọn & nạp đạn pháo 85mm.',
    allowedRawKeys: ['KeyQ', 'KeyR', 'KeyE', 'Digit1', 'Digit2', 'Digit3', 'Digit4'],
    mapTurretRightFromR: true,
  },
  {
    id: 'STEP_08_MAIN_CANNON',
    number: 8,
    title: 'STEP 08: MAIN CANNON',
    keys: ['SPACE'],
    instruction:
      'Pháo 85mm đã nạp đạn xong! Nhấn [SPACE] để khai hỏa vào xe Panzer III đang đứng yên.',
    allowedRawKeys: ['Space', 'KeyQ', 'KeyR', 'KeyE', 'Digit1', 'Digit2', 'Digit3', 'Digit4'],
    mapTurretRightFromR: true,
  },
  {
    id: 'STEP_09_DAMAGE_INSPECT',
    number: 9,
    title: 'STEP 09: DAMAGE INSPECTION',
    keys: ['Y'],
    instruction:
      'Giữ phím [Y] để mở giao diện X-Ray kiểm tra tình trạng module bên trong, kíp lái T-34-85 và hư hại trên xe Panzer III.',
    allowedRawKeys: ['KeyY'],
  },
  {
    id: 'STEP_10_INFANTRY_ACQ',
    number: 10,
    title: 'STEP 10: INFANTRY ACQUISITION',
    keys: ['Q', 'R'],
    instruction:
      '5 bộ binh Đức đã xuất hiện ở hướng khác! Dùng [Q]/[R] xoay tháp pháo hướng về phía nhóm bộ binh.',
    allowedRawKeys: ['KeyQ', 'KeyR', 'KeyE'],
    mapTurretRightFromR: true,
  },
  {
    id: 'STEP_11_COAX_MG',
    number: 11,
    title: 'STEP 11: COAXIAL MACHINE GUN',
    keys: ['Z'],
    instruction:
      'Nhấn giữ [Z] để bắn súng máy đồng trục 7.62mm DT về phía bộ binh địch.',
    allowedRawKeys: ['KeyZ', 'KeyQ', 'KeyR', 'KeyE'],
    mapTurretRightFromR: true,
  },
  {
    id: 'STEP_12_HULL_MG',
    number: 12,
    title: 'STEP 12: HULL MACHINE GUN',
    keys: ['X'],
    instruction:
      'Nhấn giữ [X] để khai hỏa súng máy thân xe 7.62mm DT (gắn cố định ở mũi giáp trước).',
    allowedRawKeys: ['KeyX'],
  },
  {
    id: 'STEP_13_COMPLETION',
    number: 13,
    title: 'STEP 13: TRAINING COMPLETE',
    keys: [],
    instruction: 'Hoàn thành toàn bộ khóa huấn luyện lái xe tăng T-34-85!',
    allowedRawKeys: [],
  },
];

export const AMMO_DESCRIPTIONS = [
  { key: '1', id: 'BR365K', name: 'BR-365K (APHEBC)', desc: 'Đạn xuyên giáp có chóp gió & thuốc nổ — tối ưu xuyên giáp Panzer III.' },
  { key: '2', id: 'BR365A', name: 'BR-365A (APHE)', desc: 'Đạn xuyên giáp đầu tù — ổn định trước giáp nghiêng.' },
  { key: '3', id: 'BR365P', name: 'BR-365P (APCR)', desc: 'Đạn lõi vonfram sơ tốc cao — xuyên giáp cực mạnh cự ly gần.' },
  { key: '4', id: 'O365K', name: 'O-365K (HE)', desc: 'Đạn nổ phá mảnh — sát thương bộ binh & thiết bị ngoài xe.' },
];

export class TutorialManager {
  constructor() {
    this.active = false;
    this.stepIndex = 0;
    this.stepCompleted = false;
    this.progress = {};
    this.spawnedPanzer = null;
    this.spawnedInfantry = [];
    this.navTarget = null;
    this._stepAdvanceTimer = 0;
    this._inspectHoldTimer = 0;
    this._initialRelAngle = 0;
    this._minRelDelta = 0;
    this._maxRelDelta = 0;
    this._reversedMovedDist = 0;
    this._lastTankX = 0;
    this._lastTankY = 0;
  }

  get currentStep() {
    return TUTORIAL_STEPS[this.stepIndex] || TUTORIAL_STEPS[0];
  }

  get totalSteps() {
    return TUTORIAL_STEPS.length;
  }

  init(tank) {
    this.active = true;
    this.stepIndex = 0;
    this.stepCompleted = false;
    this.spawnedPanzer = null;
    this.spawnedInfantry = [];
    this.navTarget = null;
    this._stepAdvanceTimer = 0;
    this._inspectHoldTimer = 0;

    if (tank?.turret?.mainGun) {
      // Breech starts unloaded so Step 07 performs real ammunition loading
      tank.turret.mainGun.loadedAmmoId = null;
      tank.turret.mainGun.isReloading = false;
      tank.turret.mainGun.reloadTimer = 0;
    }

    this._initStepState(tank);
  }

  reset(tank) {
    this.cleanup();
    this.init(tank);
  }

  cleanup() {
    this.active = false;
    this.stepIndex = 0;
    this.stepCompleted = false;
    this.progress = {};
    this.spawnedPanzer = null;
    this.spawnedInfantry = [];
    this.navTarget = null;
    this._stepAdvanceTimer = 0;
    this._inspectHoldTimer = 0;
  }

  _initStepState(tank, ctx = {}) {
    const step = this.currentStep;
    this.stepCompleted = false;
    this._stepAdvanceTimer = 0;
    this._inspectHoldTimer = 0;
    this._initialRelAngle = tank?.turret ? tank.turret.relativeAngle : 0;
    this._minRelDelta = 0;
    this._maxRelDelta = 0;
    this._reversedMovedDist = 0;
    this._lastTankX = tank ? tank.x : 1800;
    this._lastTankY = tank ? tank.y : 1800;

    if (step.id === 'STEP_01_TURRET') {
      this.progress = { leftDone: false, rightReturned: false };
    } else if (step.id === 'STEP_02_ENGINE') {
      this.progress = { engineReady: false };
    } else if (step.id === 'STEP_03_POWERED_TURRET') {
      this.progress = { leftTested: false, rightTested: false };
    } else if (step.id === 'STEP_04_FORWARD_GEARS') {
      const gears = tank?.drivetrain ? Object.keys(tank.drivetrain.preset.gears).filter((g) => Number(g) > 0) : ['1', '2', '3', '4', '5'];
      const highestGear = gears[gears.length - 1] || '5';
      this.progress = { highestGear, reachedHighest: false };
    } else if (step.id === 'STEP_05_REVERSE') {
      this.progress = { engagedR: false, reversedDone: false };
    } else if (step.id === 'STEP_06_NAVIGATION') {
      const baseX = tank ? tank.x : 1800;
      const baseY = tank ? tank.y : 1800;
      this.navTarget = {
        x: Math.min(CONFIG.WORLD.WIDTH - 220, baseX + 640),
        y: Math.max(220, baseY - 640),
        radius: 110,
      };
      this.progress = { arrived: false, distanceMeters: 200 };
    } else if (step.id === 'STEP_07_TARGET_ACQ') {
      if (!this.spawnedPanzer && ctx.targets && tank) {
        const tx = Math.min(CONFIG.WORLD.WIDTH - 240, tank.x + 420);
        const ty = Math.max(240, tank.y - 110);
        const pz = new PanzerIIITarget(tx, ty, Math.PI, { combatEnabled: false });
        pz.tutorialEntity = true;
        this.spawnedPanzer = pz;
        ctx.targets.push(pz);
      }
      if (tank?.turret?.mainGun) {
        tank.turret.mainGun.loadedAmmoId = null;
        tank.turret.mainGun.isReloading = false;
        tank.turret.mainGun.reloadTimer = 0;
      }
      this.progress = { aimedAtTarget: false, loadingStarted: false, gunLoaded: false };
    } else if (step.id === 'STEP_08_MAIN_CANNON') {
      this._preAmmoCount = tank?.turret?.mainGun ? tank.turret.mainGun.ammo : 56;
      this.progress = { fired: false };
    } else if (step.id === 'STEP_09_DAMAGE_INSPECT') {
      this.progress = { inspected: false };
    } else if (step.id === 'STEP_10_INFANTRY_ACQ') {
      if (this.spawnedInfantry.length === 0 && ctx.infantry && tank) {
        const centerAngle = this.spawnedPanzer
          ? Math.atan2(this.spawnedPanzer.y - tank.y, this.spawnedPanzer.x - tank.x) + Math.PI * 0.65
          : Math.PI * 0.75;
        const dist = 340;
        const cx = Math.max(220, Math.min(CONFIG.WORLD.WIDTH - 220, tank.x + Math.cos(centerAngle) * dist));
        const cy = Math.max(220, Math.min(CONFIG.WORLD.HEIGHT - 220, tank.y + Math.sin(centerAngle) * dist));
        for (let i = 0; i < 5; i++) {
          const ang = (i - 2) * 0.35;
          const sx = cx + Math.cos(centerAngle + Math.PI / 2) * (i - 2) * 32;
          const sy = cy + Math.sin(centerAngle + Math.PI / 2) * (i - 2) * 32;
          const s = new GermanSoldier(9500 + i, sx, sy, centerAngle + Math.PI, {
            faction: 'german',
            weaponId: 'KAR98K',
            combatEnabled: false,
          });
          s.tutorialEntity = true;
          this.spawnedInfantry.push(s);
          ctx.infantry.push(s);
        }
      }
      this.progress = { aimedAtInfantry: false };
    } else if (step.id === 'STEP_11_COAX_MG') {
      this._preCoaxAmmo = tank?.mgAmmoPool ? tank.mgAmmoPool.totalAmmo : 1890;
      this.progress = { firedCoax: false };
    } else if (step.id === 'STEP_12_HULL_MG') {
      const supported = Boolean(tank && tank.hullMG);
      this._preHullAmmo = tank?.mgAmmoPool ? tank.mgAmmoPool.totalAmmo : 1890;
      this.progress = { supported, firedHull: !supported };
      if (!supported) {
        this._completeStep();
      }
    } else if (step.id === 'STEP_13_COMPLETION') {
      this.progress = { completed: true };
    }
  }

  _completeStep() {
    if (this.stepCompleted) return;
    this.stepCompleted = true;
    this._stepAdvanceTimer = 1.05;
  }

  /**
   * Returns a strict input wrapper that blocks ALL keys except those explicitly
   * allowed for the current tutorial step.
   */
  getGatedInput(rawInput) {
    if (!this.active || !rawInput) return rawInput;
    const step = this.currentStep;
    const allowed = new Set(step.allowedRawKeys || []);
    const mapR = Boolean(step.mapTurretRightFromR);

    const checkCode = (code) => {
      if (mapR && code === 'KeyE') {
        return rawInput.isDown('KeyE') || rawInput.isDown('KeyR');
      }
      if (mapR && code === 'KeyR') {
        // Prevent KeyR from triggering Reverse gear while R is used for turret right
        return false;
      }
      return allowed.has(code) && rawInput.isDown(code);
    };

    return {
      isDown: (code) => checkCode(code),
      isAnyDown: (...codes) => codes.some((c) => checkCode(c)),
      mouseScreenX: rawInput.mouseScreenX,
      mouseScreenY: rawInput.mouseScreenY,
      mouseLeftDown: false,
      _mouseOverHud: rawInput._mouseOverHud,
    };
  }

  update(dt, tank, rawInput, ctx = {}) {
    if (!this.active || !tank) return;
    const step = this.currentStep;

    if (this.stepCompleted && step.id !== 'STEP_13_COMPLETION') {
      this._stepAdvanceTimer -= dt;
      if (this._stepAdvanceTimer <= 0) {
        if (this.stepIndex < TUTORIAL_STEPS.length - 1) {
          this.stepIndex++;
          this._initStepState(tank, ctx);
        }
      }
      return;
    }

    const deg10 = (10 * Math.PI) / 180;

    if (step.id === 'STEP_01_TURRET') {
      const relDelta = normalizeAngle(tank.turret.relativeAngle - this._initialRelAngle);
      this._minRelDelta = Math.min(this._minRelDelta, relDelta);
      this._maxRelDelta = Math.max(this._maxRelDelta, relDelta);
      if (this._minRelDelta <= -deg10) {
        this.progress.leftDone = true;
      }
      if (this.progress.leftDone && Math.abs(relDelta) <= (3.5 * Math.PI) / 180) {
        this.progress.rightReturned = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_02_ENGINE') {
      const engState = tank.sound?.engineState;
      this.progress.engineState = engState || 'OFF';
      if (engState === 'IDLE' || engState === 'RUNNING') {
        this.progress.engineReady = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_03_POWERED_TURRET') {
      const gated = this.getGatedInput(rawInput);
      const vel = tank.turret.angularVelocity;
      if (gated.isDown('KeyQ') && vel < -0.08) this.progress.leftTested = true;
      if (gated.isDown('KeyE') && vel > 0.08) this.progress.rightTested = true;
      if (this.progress.leftTested && this.progress.rightTested) {
        this._completeStep();
      }
    } else if (step.id === 'STEP_04_FORWARD_GEARS') {
      const gear = tank.drivetrain?.gear || 'N';
      this.progress.currentGear = gear;
      if (gear === this.progress.highestGear && Math.abs(tank.speed) > 15) {
        this.progress.reachedHighest = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_05_REVERSE') {
      const gear = tank.drivetrain?.gear || 'N';
      if (gear === 'R') {
        this.progress.engagedR = true;
      }
      const stepDist = Math.hypot(tank.x - this._lastTankX, tank.y - this._lastTankY);
      this._lastTankX = tank.x;
      this._lastTankY = tank.y;
      if (this.progress.engagedR && tank.speed < -6) {
        this._reversedMovedDist += stepDist;
      }
      if (this.progress.engagedR && this._reversedMovedDist >= 28) {
        this.progress.reversedDone = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_06_NAVIGATION' && this.navTarget) {
      const d = Math.hypot(this.navTarget.x - tank.x, this.navTarget.y - tank.y);
      this.progress.distanceMeters = Math.max(0, Math.round((d / 905) * 200));
      if (d <= this.navTarget.radius) {
        this.progress.arrived = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_07_TARGET_ACQ' && this.spawnedPanzer) {
      const bear = Math.atan2(this.spawnedPanzer.y - tank.y, this.spawnedPanzer.x - tank.x);
      const diff = Math.abs(normalizeAngle(tank.turret.worldAngle - bear));
      if (diff <= (14 * Math.PI) / 180) {
        this.progress.aimedAtTarget = true;
      }
      const gun = tank.turret.mainGun;
      if (gun.isReloading) {
        this.progress.loadingStarted = true;
      }
      if (this.progress.aimedAtTarget && !gun.isReloading && gun.loadedAmmoId != null) {
        this.progress.gunLoaded = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_08_MAIN_CANNON') {
      const curAmmo = tank.turret.mainGun.ammo;
      if (curAmmo < this._preAmmoCount || tank.turret.mainGun.recoilOffset > 1) {
        this.progress.fired = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_09_DAMAGE_INSPECT') {
      if (ctx.inspectionMode) {
        this._inspectHoldTimer += dt;
        if (this._inspectHoldTimer >= 0.65) {
          this.progress.inspected = true;
          this._completeStep();
        }
      }
    } else if (step.id === 'STEP_10_INFANTRY_ACQ' && this.spawnedInfantry.length > 0) {
      const center = this.spawnedInfantry[2] || this.spawnedInfantry[0];
      const bear = Math.atan2(center.y - tank.y, center.x - tank.x);
      const diff = Math.abs(normalizeAngle(tank.turret.worldAngle - bear));
      if (diff <= (16 * Math.PI) / 180) {
        this.progress.aimedAtInfantry = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_11_COAX_MG') {
      if (tank.turret.coaxMG?.isFiring || (tank.mgAmmoPool && tank.mgAmmoPool.totalAmmo < this._preCoaxAmmo)) {
        this.progress.firedCoax = true;
        this._completeStep();
      }
    } else if (step.id === 'STEP_12_HULL_MG') {
      if (tank.hullMG?.isFiring || (tank.mgAmmoPool && tank.mgAmmoPool.totalAmmo < this._preHullAmmo)) {
        this.progress.firedHull = true;
        this._completeStep();
      }
    }
  }

  renderWorld(ctx, tank) {
    if (!this.active || !tank) return;
    const step = this.currentStep;

    ctx.save();
    // Step 1 & 3: Yellow dashed directional turret arcs
    if (step.id === 'STEP_01_TURRET' || step.id === 'STEP_03_POWERED_TURRET') {
      const p = tank.getTurretPivot();
      const base = this._initialRelAngle + tank.angle;
      ctx.strokeStyle = 'rgba(245, 200, 66, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 125, base - 0.35, base + 0.35);
      ctx.stroke();

      // Target tick lines at -10 deg and 0 deg
      const leftAng = base - (10 * Math.PI) / 180;
      ctx.strokeStyle = this.progress.leftDone ? 'rgba(136, 224, 112, 0.9)' : 'rgba(245, 200, 66, 0.9)';
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(leftAng) * 95, p.y + Math.sin(leftAng) * 95);
      ctx.lineTo(p.x + Math.cos(leftAng) * 145, p.y + Math.sin(leftAng) * 145);
      ctx.stroke();
    }

    // Step 6: Yellow dashed Navigation Zone
    if (step.id === 'STEP_06_NAVIGATION' && this.navTarget) {
      const z = this.navTarget;
      ctx.strokeStyle = this.progress.arrived ? 'rgba(136, 224, 112, 0.95)' : 'rgba(245, 200, 66, 0.95)';
      ctx.fillStyle = this.progress.arrived ? 'rgba(136, 224, 112, 0.14)' : 'rgba(245, 200, 66, 0.10)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = '#f5c842';
      ctx.font = 'bold 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TARGET ZONE (~200M)', z.x, z.y - z.radius - 10);
    }

    // Step 7 & 8: Yellow dashed ring & bearing line to Panzer III
    if ((step.id === 'STEP_07_TARGET_ACQ' || step.id === 'STEP_08_MAIN_CANNON') && this.spawnedPanzer) {
      const pz = this.spawnedPanzer;
      ctx.strokeStyle = 'rgba(245, 200, 66, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(pz.x, pz.y, 76, 0, Math.PI * 2);
      ctx.stroke();

      const p = tank.getTurretPivot();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(pz.x, pz.y);
      ctx.stroke();
    }

    // Step 10 & 11: Yellow dashed box/line toward German Infantry
    if ((step.id === 'STEP_10_INFANTRY_ACQ' || step.id === 'STEP_11_COAX_MG') && this.spawnedInfantry.length > 0) {
      const c = this.spawnedInfantry[2] || this.spawnedInfantry[0];
      ctx.strokeStyle = 'rgba(245, 200, 66, 0.92)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 92, 0, Math.PI * 2);
      ctx.stroke();

      const p = tank.getTurretPivot();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderScreenOverlay(ctx, dpr, vw, vh, camera) {
    if (!this.active) return;
    let target = null;
    const step = this.currentStep;
    if (step.id === 'STEP_06_NAVIGATION' && this.navTarget) target = this.navTarget;
    else if ((step.id === 'STEP_07_TARGET_ACQ' || step.id === 'STEP_08_MAIN_CANNON') && this.spawnedPanzer) target = this.spawnedPanzer;
    else if ((step.id === 'STEP_10_INFANTRY_ACQ' || step.id === 'STEP_11_COAX_MG') && this.spawnedInfantry.length > 0) {
      target = this.spawnedInfantry[2] || this.spawnedInfantry[0];
    }
    if (!target) return;

    const z = camera.zoom || 1.0;
    const sx = (target.x - camera.x) * z + vw * 0.5;
    const sy = (target.y - camera.y) * z + vh * 0.5;
    const pad = 54;
    if (sx >= pad && sx <= vw - pad && sy >= pad && sy <= vh - pad) return;

    // Off-screen edge indicator
    const ang = Math.atan2(sy - vh * 0.5, sx - vw * 0.5);
    const ix = Math.max(pad, Math.min(vw - pad, vw * 0.5 + Math.cos(ang) * (vw * 0.42)));
    const iy = Math.max(pad, Math.min(vh - pad, vh * 0.5 + Math.sin(ang) * (vh * 0.42)));

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.translate(ix, iy);
    ctx.rotate(ang);
    ctx.fillStyle = '#f5c842';
    ctx.strokeStyle = '#121610';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  getHudSnapshot(tank) {
    if (!this.active) return null;
    const step = this.currentStep;
    let objective = '';
    let extraNote = '';
    let ammoGuide = null;
    let damageGuide = null;

    if (step.id === 'STEP_01_TURRET') {
      const deg = Math.round((normalizeAngle(tank.turret.relativeAngle - this._initialRelAngle) * 180) / Math.PI);
      objective = `Góc tháp pháo: ${deg}° • Trái ≥10°: ${this.progress.leftDone ? 'OK' : 'CHƯA'} • Về 0°: ${this.progress.rightReturned ? 'OK' : 'CHƯA'}`;
    } else if (step.id === 'STEP_02_ENGINE') {
      const st = tank.sound?.engineState || 'OFF';
      objective = `Trạng thái động cơ: ${st}`;
      if (st === 'IDLE' || st === 'RUNNING') extraNote = 'ĐỘNG CƠ ĐÃ SẴN SÀNG (IDLE / RUNNING)';
    } else if (step.id === 'STEP_03_POWERED_TURRET') {
      objective = `Thử xoay trái [Q]: ${this.progress.leftTested ? 'OK' : 'CHƯA'} • Xoay phải [R]: ${this.progress.rightTested ? 'OK' : 'CHƯA'}`;
    } else if (step.id === 'STEP_04_FORWARD_GEARS') {
      objective = `Số hiện tại: [${tank.drivetrain?.gear || 'N'}] / Mục tiêu: [${this.progress.highestGear}]`;
    } else if (step.id === 'STEP_05_REVERSE') {
      objective = `Số lùi [R]: ${this.progress.engagedR ? 'ĐÃ VÀO' : 'CHƯA'} • Lùi xe: ${this.progress.reversedDone ? 'OK' : 'GIỮ [S]'}`;
    } else if (step.id === 'STEP_06_NAVIGATION') {
      objective = `Khoảng cách tới vùng mục tiêu: ~${this.progress.distanceMeters}m`;
    } else if (step.id === 'STEP_07_TARGET_ACQ') {
      const gun = tank.turret.mainGun;
      const reloadTxt = gun.isReloading
        ? `ĐANG NẠP ĐẠN (${gun.reloadTimer.toFixed(1)}s)...`
        : (gun.loadedAmmoId ? `ĐÃ NẠP: ${gun.loadedAmmoId}` : 'CHƯA NẠP ĐẠN (NHẤN 1–4)');
      objective = `Ngắm Panzer III: ${this.progress.aimedAtTarget ? 'OK' : 'XOAY [Q]/[R]'} • ${reloadTxt}`;
      ammoGuide = AMMO_DESCRIPTIONS;
    } else if (step.id === 'STEP_08_MAIN_CANNON') {
      objective = this.progress.fired ? 'ĐÃ KHAI HỎA PHÁO 85MM!' : 'Nhấn [SPACE] để bắn Panzer III';
    } else if (step.id === 'STEP_09_DAMAGE_INSPECT') {
      objective = this.progress.inspected ? 'ĐÃ KIỂM TRA X-RAY!' : 'Giữ phím [Y] để xem module T-34-85 & Panzer III';
      if (this.spawnedPanzer) {
        const ds = this.spawnedPanzer.damageSystem;
        const crewAlive = ds ? ds.modules.filter((m) => m.category === 'crew' && m.state !== 'DESTROYED').length : 5;
        damageGuide = `Panzer III HP: ${Math.round(this.spawnedPanzer.hp)}/${this.spawnedPanzer.maxHp} • Kíp lái địch: ${crewAlive}/5`;
      }
    } else if (step.id === 'STEP_10_INFANTRY_ACQ') {
      objective = this.progress.aimedAtInfantry ? 'ĐÃ NGẮM NHÓM BỘ BINH!' : 'Xoay tháp pháo [Q]/[R] về phía 5 bộ binh Đức';
    } else if (step.id === 'STEP_11_COAX_MG') {
      objective = this.progress.firedCoax ? 'ĐÃ BẮN SÚNG MÁY ĐỒNG TRỤC!' : 'Nhấn giữ [Z] để bắn 7.62mm DT đồng trục';
    } else if (step.id === 'STEP_12_HULL_MG') {
      objective = this.progress.supported
        ? (this.progress.firedHull ? 'ĐÃ BẮN SÚNG MÁY THÂN XE!' : 'Nhấn giữ [X] để bắn 7.62mm DT thân xe')
        : 'Xe hiện tại không hỗ trợ súng máy thân xe — Tự động hoàn tất';
    }

    return {
      stepNumber: step.number,
      totalSteps: this.totalSteps,
      title: step.title,
      keys: step.keys,
      instruction: step.instruction,
      objective,
      extraNote,
      ammoGuide,
      damageGuide,
      completed: this.stepCompleted,
      isFinal: step.id === 'STEP_13_COMPLETION',
      progressPct: Math.round(((step.number - (this.stepCompleted ? 0 : 1)) / (this.totalSteps - 1)) * 100),
    };
  }
}
