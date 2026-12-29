/**
 * Core game loop, asset loader, and 3x3 high-contrast technical lab renderer.
 */
import { CONFIG } from './config.js';
import { InputManager } from './input.js';
import { SoundEngine } from './audio.js?v=64';
import { Camera } from './camera.js?v=24';
import { ParticleSystem } from './particle.js?v=31';
import { ProjectileManager } from './projectile.js?v=64';
import { Tank } from './tank.js?v=9';
import { HUD } from './hud.js?v=35';
import { PanzerIIITarget } from './target.js?v=20';
import { CombatDebugOverlay } from './combat/debugMode.js';
import { createPanzerIIISquad, SOLDIER_STATE } from './infantry.js?v=70';
import { BattlefieldEnvironment, GAME_MODE } from './environment.js?v=35';
import { MODULE_STATE } from './combat/armorData.js';
import { TacticalMinimap } from './minimap.js?v=60';
import { PersistentTrackSystem } from './trackSystem.js';
import { InfantryVoiceSystem } from './infantryVoice.js?v=38';
import { ReinforcementManager, REINFORCEMENT_TYPE } from './reinforcements.js?v=34';
import { InfantryCommandSystem } from './infantryCommand.js?v=11';
import { setupSovietTrenchDefense, getDefenseForceCounts } from './trenchDefense.js?v=19';
import { spawnCustomBattle, getCustomBattleCounts, findSelectableCustomEntityAt } from './customBattle.js?v=34';
import { ThrowableManager } from './combat/infantryCQC.js?v=34';
import { CrewReplacementManager, findNearbyTakeableEmplacement } from './combat/crewReplacement.js?v=33';
import { resolveAllInfantryCollisions } from './combat/infantrySpacing.js?v=34';
import { MenuStateManager, MENU_SCREEN, INTRO_CAROUSEL_MAPS, CAMPAIGN_MISSIONS } from './menuState.js?v=28';
import { MenuController } from './menuController.js?v=44';
import { SimulationSandbox } from './sandbox.js?v=34';
import { TutorialManager } from './tutorial.js?v=28';
import { PauseManager } from './pauseManager.js?v=28';
import { BgmManager, ZombiePlaylistBgm } from './bgmManager.js?v=36';
import { PerformanceManager } from './performance.js?v=31';
import { ZombieSurvivalManager, BASE_RADIUS_PX, ZS_COSTS, getDeployItemInfo } from './zombieSurvival.js?v=66';

export const CONTROL_MODE = {
  TANK_CONTROL: 'TANK_CONTROL',
  INFANTRY_CONTROL: 'INFANTRY_CONTROL',
  EMPLACEMENT_CONTROL: 'EMPLACEMENT_CONTROL',
};

const NULL_INPUT = {
  isDown: () => false,
  isAnyDown: () => false,
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite: ${src}`));
    img.src = src;
  });
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.perf = new PerformanceManager();
    this.dpr = this.perf.dpr;

    this.input = new InputManager();
    this.sound = new SoundEngine();
    this.camera = new Camera(CONFIG.TANK.START_X, CONFIG.TANK.START_Y);
    this.particles = new ParticleSystem();
    this.particles.perf = this.perf;
    this.debugOverlay = new CombatDebugOverlay();
    this.projectiles = new ProjectileManager(this.particles, this.sound, this.debugOverlay);
    this.tank = new Tank(this.projectiles, this.particles, this.sound, this.camera);
    this.hud = new HUD(this.sound);
    this.minimap = new TacticalMinimap(document.getElementById('minimap-canvas'));
    this.trackSystem = new PersistentTrackSystem();
    this.infantryVoice = new InfantryVoiceSystem(this.sound);
    this.projectiles.infantryVoice = this.infantryVoice;
    if (this.sound?.crew) {
      this.sound.crew.onCrewEvent = (ev) => {
        if (ev === 'RELOAD_STARTED' && this.tank && !this.tank.damageSystem?.vehicleDestroyed) {
          this.infantryVoice.requestChat(
            this.tank,
            'TANK_RELOADING',
            4,
            this.camera.x,
            this.camera.y,
            this.environment
          );
        }
      };
    }
    this.reinforcements = new ReinforcementManager(this.projectiles, this.particles, this.sound, this.camera);
    this.infantryCommand = new InfantryCommandSystem();
    this.reinforcementMenuOpen = false;
    this._tWasDown = false;
    this._cWasDown = false;
    this._escWasDown = false;
    this._mWasDown = false;
    this._bindMinimapControls();
    this._bindReinforcementControls();
    this._bindInfantryCommandControls();
    this.controlMode = CONTROL_MODE.TANK_CONTROL;
    this.controlledSoldier = null;
    this.controlledCrewRole = null;
    this._gInfWasDown = false;
    this._hudNotice = '';
    this._hudNoticeTimer = 0;
    this._bindTankControlCallbacks();
    this.gameMode = GAME_MODE.SIMULATION;
    this.zombieTimeScale = 1;
    this._zsDismissedNewCards = new Set();
    this.environment = new BattlefieldEnvironment(this.gameMode);
    this.nightMode = false;
    this._lightCanvas = document.createElement('canvas');
    this._lightCtx = this._lightCanvas.getContext('2d');
    this.hud.onToggleNightMode = () => {
      this.nightMode = !this.nightMode;
      return this.nightMode;
    };
    this.hud.onApplyGameMode = (mode, preset) => {
      this.setGameMode(mode, preset);
    };
    this.hasPlayerTank = true;
    this._customBattleTotals = null;
    this._customBattleStarting = false;
    this.hud.onStartCustomBattle = (customCfg) => {
      if (this._customBattleStarting) return;
      this._customBattleStarting = true;
      try {
        this.startCustomBattle(customCfg);
      } finally {
        this._customBattleStarting = false;
      }
    };
    this.hud.onReconfigureCustomBattle = () => {
      this.releaseCustomPossession();
      this._cleanupBattleEntities();
    };
    this.hud.onReturnToSpectator = () => {
      this.releaseCustomPossession();
      this._syncDefenseHUD();
    };
    this.hud.onCloseCustomBattleModal = () => {
      if (this.appState === 'MENU') {
        this.hud.setGameplayHudVisible(false);
        this.menuController?.showScreen(MENU_SCREEN.MAIN_MENU);
      }
    };
    this.throwables = new ThrowableManager(this.particles, this.sound);
    this.customPossession = {
      mode: 'SPECTATOR',
      entity: null,
      kind: null,
      label: 'SPECTATOR (CLICK UNIT TO POSSESS)',
    };
    this._vWasDown = false;
    this._bindCustomBattlePossessionControls();
    this.hud.onSelectAmmo = (ammoId) => {
      if (this.tutorial?.active && !this.tutorial.currentStep.allowedRawKeys?.includes('Digit1')) {
        return;
      }
      this.tank?.turret?.mainGun?.setAmmoType?.(ammoId);
    };
    this.friendlyFireEnabled = true;
    this.projectiles.friendlyFireEnabled = false; // Simulation Mode keeps default safety
    this.projectiles.onFriendlyFire = (ev) => {
      if (this.isCombatMode()) {
        this.hud.showFriendlyFireNotice(ev);
      }
    };
    this.hud.onToggleFriendlyFire = (enabled) => {
      this.friendlyFireEnabled = Boolean(enabled);
      this.projectiles.friendlyFireEnabled =
        this.isCombatMode() && this.friendlyFireEnabled;
    };
    this.targets = [];
    this.heavyMGs = [];
    this.artilleryGuns = [];
    this.zombieSurvival?.restoreWorldDimensions?.();
    this.zombieSurvival = new ZombieSurvivalManager();
    this._zsDismissedNewCards?.clear();
    document.getElementById('zs-artillery-upgrade-modal')?.classList.add('hidden');
    this.zombieTimeScale = 1;
    this.crewReplacement = new CrewReplacementManager();
    this._takenEmplacement = null;
    this._emplacementHoldTimer = 0;
    this._emplacementHoldDuration = 0.85;
    this._emplacementPrompt = null;

    this.sprites = {};
    this.running = false;
    this.lastTime = 0;
    this.inspectionMode = false;
    this._yWasDown = false;

    // Menu, Campaign, Simulation Sandbox & Intro Carousel state
    this.appState = 'MENU'; // 'MENU' | 'PLAYING' | 'GAME_OVER' | 'VICTORY_FADING' | 'VICTORY'
    this.activeCampaignId = null;
    this.activeSimConfig = null;
    this.playerPanzer = null;
    this.menuState = new MenuStateManager();
    this.sandbox = new SimulationSandbox();
    this.tutorial = new TutorialManager();
    this.pauseManager = new PauseManager();
    this.bgm = new BgmManager();
    this.bgm.bindAutoplayUnlock();
    this.bgm.startOrResume();
    this.zombieBgm = new ZombiePlaylistBgm({ bgmManager: this.bgm });
    this.zombieBgm.bindAutoplayUnlock();
    this._victoryFadeTimer = 0;
    this._victoryFadeDuration = 2.0;
    this._victoryCurtainEl = document.getElementById('victory-fade-curtain');
    this._carouselIndex = 0;
    this._carouselTimer = 0;
    this._carouselFading = false;

    this.hud.onPauseButtonClick = () => {
      if (this.appState === 'PLAYING') {
        this.togglePause();
      }
    };

    this.menuController = new MenuController(this.menuState, {
      onStartCampaign: (campaignId) => this.startCampaign(campaignId),
      onStartTutorial: () => this.startTutorial(),
      onStartSimulation: (simCfg) => this.startSimulationSandbox(simCfg),
      onStartZombieSurvival: () => this.startZombieSurvival(),
      onRetry: () => this.retryCurrentMode(),
      onPauseResume: () => this.resumeGame(),
      onPauseBackToCampaign: () => this.backToCampaignSelect(),
      onPauseOpenSettings: () => this.pauseManager.openSettings(),
      onPauseOpenConfirmMain: () => this.pauseManager.openConfirmMainMenu(),
      onPauseCancelConfirmMain: () => this.pauseManager.backToPauseMain(),
      onPauseConfirmExitMain: () => {
        this.pauseManager.reset();
        this.returnToMainMenu();
      },
      isCampaignMode: () => Boolean(this.activeCampaignId),
      getPausedModeLabel: () => {
        if (this.activeCampaignId) return 'CAMPAIGN MODE';
        if (this.tutorial?.active) return 'T-34-85 TUTORIAL';
        if (this.sandbox?.active) return 'SIMULATION SANDBOX';
        if (this.gameMode === GAME_MODE.CUSTOM_BATTLE) return 'CUSTOM BATTLE';
        if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL) return 'CHRISTMAS ZOMBIE SURVIVAL';
        return 'PAUSED';
      },
      onOpenCustomBattle: () => {
        this.hud.setGameplayHudVisible(true);
        this.hud.openCustomBattleModal();
      },
      onReturnToMainMenu: () => this.returnToMainMenu(),
      onToggleAudio: () => {
        this.sound.init();
        const muted = this.sound.toggleMute();
        if (this.hud.elAudioBtn) {
          this.hud.elAudioBtn.textContent = muted ? 'AUDIO: OFF' : 'AUDIO: ON';
          this.hud.elAudioBtn.classList.toggle('muted', muted);
        }
      },
      onCycleQuality: () => {
        this.perf.cycleMode();
      },
      onSetQuality: (mode) => {
        this.perf.setMode(mode);
      },
      onToggleBgm: () => {
        this.bgm.toggleEnabled();
        this.zombieBgm.syncSettings();
        this._syncBgmUiControls();
      },
      onSetBgmVolume: (val) => {
        this.bgm.setVolume(Math.max(0, Math.min(1, Number(val) / 100)));
        this.zombieBgm.syncSettings();
        this._syncBgmUiControls();
      },
      onToggleFriendlyFire: () => {
        this.friendlyFireEnabled = !this.friendlyFireEnabled;
        this.hud._friendlyFireEnabled = this.friendlyFireEnabled;
        if (this.hud.elFriendlyFireBtn) {
          this.hud.elFriendlyFireBtn.textContent = this.friendlyFireEnabled ? 'FRIENDLY FIRE: ON' : 'FRIENDLY FIRE: OFF';
          this.hud.elFriendlyFireBtn.className = this.friendlyFireEnabled ? 'engine-btn state-running' : 'engine-btn state-idle';
        }
        this.projectiles.friendlyFireEnabled = this.isCombatMode() && this.friendlyFireEnabled;
      },
      onToggleNightMode: () => {
        this.nightMode = !this.nightMode;
        if (this.hud.elDayNightBtn) {
          this.hud.elDayNightBtn.textContent = this.nightMode ? 'MODE: NIGHT' : 'MODE: DAY';
          this.hud.elDayNightBtn.className = this.nightMode ? 'engine-btn state-starting' : 'engine-btn state-idle';
        }
      },
      onSetAudioVolume: (ch, val) => {
        this.sound.init();
        const ratio = Math.max(0, Math.min(1, val / 100));
        const map = {
          engine: ['setEngineVolume', 'vol-engine', 'val-vol-engine'],
          tracks: ['setTracksVolume', 'vol-tracks', 'val-vol-tracks'],
          cannon: ['setCannonVolume', 'vol-cannon', 'val-vol-cannon'],
          mg: ['setMgVolume', 'vol-mg', 'val-vol-mg'],
          infantry: ['setInfantryVolume', 'vol-infantry', 'val-vol-infantry'],
          reload: ['setReloadVolume', 'vol-reload', 'val-vol-reload'],
          crew: ['setCrewVolume', 'vol-crew', 'val-vol-crew'],
        };
        const entry = map[ch];
        if (entry) {
          this.sound[entry[0]]?.(ratio);
          const slider = document.getElementById(entry[1]);
          const label = document.getElementById(entry[2]);
          if (slider) slider.value = String(val);
          if (label) label.textContent = `${val}%`;
        }
      },
      getSettingsSnapshot: () => ({
        muted: Boolean(this.sound.muted),
        qualityMode: this.perf.mode,
        qualityLevel: this.perf.level,
        bgmEnabled: Boolean(this.bgm.enabled),
        bgmVolume: Math.round(this.bgm.volume * 100),
        friendlyFire: this.friendlyFireEnabled,
        nightMode: this.nightMode,
        volumes: {
          engine: Number(document.getElementById('vol-engine')?.value ?? 85),
          tracks: Number(document.getElementById('vol-tracks')?.value ?? 85),
          cannon: Number(document.getElementById('vol-cannon')?.value ?? 95),
          mg: Number(document.getElementById('vol-mg')?.value ?? 85),
          infantry: Number(document.getElementById('vol-infantry')?.value ?? 85),
          reload: Number(document.getElementById('vol-reload')?.value ?? 90),
          crew: Number(document.getElementById('vol-crew')?.value ?? 95),
        },
      }),
    });

    this._bindSandboxControls();
    this._bindZombieSurvivalControls();
    this._bindBgmControls();
    this._syncBgmUiControls();
    document.getElementById('btn-tut-restart')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.startTutorial();
    });
    this.hud.setGameplayHudVisible(false);
    this._loadCarouselMap(0);

    // Unlock Web Audio on first user interaction
    this.input.onFirstInteract(() => this.sound.init());
    window.addEventListener('pointerdown', () => this.sound.init(), { once: true });

    this._handleResize = this._handleResize.bind(this);
    this._loop = this._loop.bind(this);
    window.addEventListener('resize', this._handleResize);
    this.perf.onChange = () => this._handleResize();
    this._handleResize();
    if (typeof window !== 'undefined') window.__perf = this.perf;
  }

  isCombatMode() {
    return (
      this.gameMode === GAME_MODE.FIRING_RANGE ||
      this.gameMode === GAME_MODE.SOVIET_TRENCH_DEFENSE ||
      this.gameMode === GAME_MODE.CUSTOM_BATTLE
    );
  }

  spawnPanzerIII(x = 2060, y = 1480, angle = Math.PI * 0.78) {
    this.targets.push(
      new PanzerIIITarget(x, y, angle, {
        combatEnabled: this.isCombatMode(),
      })
    );
  }

  _bindMinimapControls() {
    const panel = document.getElementById('minimap-panel');
    const toggleBtn = document.getElementById('btn-minimap-toggle');
    const zoomInBtn = document.getElementById('btn-minimap-zoom-in');
    const zoomOutBtn = document.getElementById('btn-minimap-zoom-out');
    const zoomLabel = document.getElementById('minimap-zoom-label');

    const toggleCollapse = () => {
      const nextVis = !this.minimap.visible;
      this.minimap.setVisible(nextVis);
      if (panel) panel.classList.toggle('collapsed', !nextVis);
      if (toggleBtn) toggleBtn.textContent = nextVis ? '_' : '+';
    };

    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleCollapse();
      });
    }
    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const z = this.minimap.cycleZoom(1);
        if (zoomLabel) zoomLabel.textContent = `${z.toFixed(1)}x`;
      });
    }
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const z = this.minimap.cycleZoom(-1);
        if (zoomLabel) zoomLabel.textContent = `${z.toFixed(1)}x`;
      });
    }

    const miniCanvas = document.getElementById('minimap-canvas');
    if (miniCanvas) {
      const canNavigateMinimap = () => {
        if (this.appState !== 'PLAYING' || this.isModalOverlayOpen()) return false;
        if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL) {
          // Prioritize active deploy/drag tools over minimap navigation
          return !this.zombieSurvival?.buildTool;
        }
        return this.gameMode === GAME_MODE.CUSTOM_BATTLE && this.customPossession?.mode === 'SPECTATOR';
      };

      const navigateToPointer = (clientX, clientY) => {
        const w = this.minimap.screenToWorld(clientX, clientY, {
          playerTank: this.hasPlayerTank ? this.tank : null,
          controlledSoldier: this.controlMode === CONTROL_MODE.INFANTRY_CONTROL ? this.controlledSoldier : null,
          camera: this.camera,
          zombieSurvival: this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL ? this.zombieSurvival : null,
        });
        if (!w) return;
        this.camera.x = w.x;
        this.camera.y = w.y;
        this.camera.vx = 0;
        this.camera.vy = 0;
        this.camera.clampViewportInsideWorld(window.innerWidth, window.innerHeight);
        this.camera.spectatorAnchorX = this.camera.x;
        this.camera.spectatorAnchorY = this.camera.y;
      };

      miniCanvas.addEventListener('pointerenter', () => {
        this.minimap.isHovered = true;
        miniCanvas.style.cursor = canNavigateMinimap() ? 'grab' : 'default';
      });
      miniCanvas.addEventListener('pointerleave', () => {
        this.minimap.isHovered = false;
        if (!this.minimap.isDragging) miniCanvas.style.cursor = 'default';
      });
      miniCanvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !canNavigateMinimap()) return;
        e.preventDefault();
        e.stopPropagation();
        this.minimap.isDragging = true;
        miniCanvas.style.cursor = 'grabbing';
        miniCanvas.setPointerCapture?.(e.pointerId);
        navigateToPointer(e.clientX, e.clientY);
      });
      miniCanvas.addEventListener('pointermove', (e) => {
        if (this.minimap.isDragging) {
          e.preventDefault();
          e.stopPropagation();
          navigateToPointer(e.clientX, e.clientY);
        } else {
          miniCanvas.style.cursor = canNavigateMinimap() ? 'grab' : 'default';
        }
      });
      const endMiniDrag = (e) => {
        if (!this.minimap.isDragging) return;
        e.stopPropagation();
        this.minimap.isDragging = false;
        miniCanvas.style.cursor = this.minimap.isHovered && canNavigateMinimap() ? 'grab' : 'default';
        if (miniCanvas.hasPointerCapture?.(e.pointerId)) {
          miniCanvas.releasePointerCapture(e.pointerId);
        }
      };
      miniCanvas.addEventListener('pointerup', endMiniDrag);
      miniCanvas.addEventListener('pointercancel', endMiniDrag);
    }
  }

  _bindTankControlCallbacks() {
    this.tank.bailout.onManualDismountComplete = (soldier, roleId) => {
      soldier.isPlayerControlled = true;
      this.controlledSoldier = soldier;
      this.controlledCrewRole = roleId;
      this.controlMode = CONTROL_MODE.INFANTRY_CONTROL;
      this._gInfWasDown = this.input.isDown('KeyG');
    };
    this.tank.bailout.onReentryComplete = (roleId) => {
      this.controlMode = CONTROL_MODE.TANK_CONTROL;
      this.controlledSoldier = null;
      this.controlledCrewRole = null;
      this.tank.selectedCrewId = roleId;
    };
    this.tank.bailout.onReentryFailed = (_roleId, reason) => {
      this._hudNotice = reason || 'RE-ENTRY BLOCKED';
      this._hudNoticeTimer = 2.0;
    };
  }

  _bindReinforcementControls() {
    const menu = document.getElementById('reinforcement-menu');
    const optInfantry = document.getElementById('reinf-opt-infantry');
    const optTank = document.getElementById('reinf-opt-tank');

    const handleSelect = (type) => {
      if (!this.isCombatMode()) return;
      this.reinforcements.requestReinforcement(type, {
        playerTank: this.tank,
        targets: this.targets,
        infantry: this.infantry,
        environment: this.environment,
      });
      this._closeReinforcementMenu();
    };

    if (optInfantry) {
      optInfantry.addEventListener('click', (e) => {
        e.stopPropagation();
        handleSelect(REINFORCEMENT_TYPE.INFANTRY_SQUAD);
      });
    }
    if (optTank) {
      optTank.addEventListener('click', (e) => {
        e.stopPropagation();
        handleSelect(REINFORCEMENT_TYPE.TANK);
      });
    }

    const handleContextClose = (e) => {
      if (!this.reinforcementMenuOpen) return;
      e.preventDefault();
      e.stopPropagation();
      this._closeReinforcementMenu();
    };
    if (menu) menu.addEventListener('contextmenu', handleContextClose);
    window.addEventListener('contextmenu', handleContextClose);
  }

  _bindCustomBattlePossessionControls() {
    const isHudTarget = (t) => Boolean(t && t.closest && t.closest('.hud-panel, button, input, select, .settings-gear-btn'));

    window.addEventListener(
      'wheel',
      (e) => {
        if ((this.gameMode !== GAME_MODE.CUSTOM_BATTLE && this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) || this.pauseManager?.isPaused) return;
        if (isHudTarget(e.target)) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.camera.setZoom(
          (this.camera.zoom || 1.0) * factor,
          window.innerWidth,
          window.innerHeight
        );
      },
      { passive: false }
    );

    window.addEventListener('mousedown', (e) => {
      if (this.gameMode !== GAME_MODE.CUSTOM_BATTLE || this.pauseManager?.isPaused) return;
      if (e.button !== 0 || this.infantryCommand.active || this.isModalOverlayOpen()) return;
      if (isHudTarget(e.target)) return;
      const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      const hit = findSelectableCustomEntityAt(mw.x, mw.y, {
        friendlyTanks: this.reinforcements.friendlyTanks,
        targets: this.targets,
        artilleryGuns: this.artilleryGuns,
        heavyMGs: this.heavyMGs,
        infantry: this.infantry,
      });
      if (hit && hit.entity !== this.customPossession.entity) {
        this.possessCustomEntity(hit);
        this.input.mouseLeftDown = false;
        this._syncDefenseHUD();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.gameMode !== GAME_MODE.CUSTOM_BATTLE || this.pauseManager?.isPaused) return;
      if (this.isModalOverlayOpen() || this.infantryCommand.active) return;
      if (e.code === 'KeyV') {
        if (this.customPossession && this.customPossession.mode !== 'SPECTATOR') {
          this.releaseCustomPossession();
          this._syncDefenseHUD();
        }
      }
    });
  }

  _takeEmplacementPosition(candidate) {
    if (!candidate || !this.controlledSoldier || !this.controlledSoldier.combatCapable) return false;
    const { kind, entity, role } = candidate;
    if (!entity || entity.destroyed || entity.isPlayerPossessed) return false;

    if (kind === 'DSHK') {
      if (entity.operator && entity.operator.alive && entity.operator.combatCapable !== false) return false;
    } else if (kind === 'ZIS3') {
      const cur = entity.crew?.[role];
      if (cur && cur.alive && cur.combatCapable !== false) return false;
    }

    const s = this.controlledSoldier;
    s.isPlayerControlled = false;
    s._playerVx = 0;
    s._playerVy = 0;
    s._crewAssign = null;
    s.moveTarget = null;
    entity.isPlayerPossessed = true;

    if (kind === 'DSHK') {
      entity.operator = s;
      s.isHmgOperator = true;
      s.hmgEmplacement = entity;
    } else if (kind === 'ZIS3') {
      entity.crew[role] = s;
      entity.playerRole = role;
      s.isArtilleryCrew = true;
      s.artilleryRole = role;
      s.artilleryGun = entity;
    }

    this._takenEmplacement = { kind, entity, role, soldier: s };
    this.controlMode = CONTROL_MODE.EMPLACEMENT_CONTROL;
    this._emplacementHoldTimer = 0;
    this._emplacementPrompt = null;
    this._gInfWasDown = true;

    if (this.gameMode === GAME_MODE.CUSTOM_BATTLE) {
      this.customPossession = {
        mode: kind,
        entity,
        kind,
        label: `${candidate.label} [G: LEAVE • V: SPECTATOR]`,
      };
    }
    return true;
  }

  _leaveEmplacementPosition() {
    if (!this._takenEmplacement) return false;
    const { kind, entity, role, soldier } = this._takenEmplacement;
    this._takenEmplacement = null;
    this._emplacementHoldTimer = 0;
    this._emplacementPrompt = null;
    this._gInfWasDown = true;

    if (entity) {
      entity.isPlayerPossessed = false;
      entity.playerRole = null;
      if (kind === 'DSHK' && entity.operator === soldier) {
        entity.operator = null;
      } else if (kind === 'ZIS3' && entity.crew?.[role] === soldier) {
        entity.crew[role] = null;
      }
    }

    if (soldier) {
      soldier.isHmgOperator = false;
      soldier.hmgEmplacement = null;
      soldier.isArtilleryCrew = false;
      soldier.artilleryRole = null;
      soldier.artilleryGun = null;
    }

    if (soldier && soldier.alive && soldier.combatCapable !== false) {
      soldier.isPlayerControlled = true;
      this.controlledSoldier = soldier;
      this.controlMode = CONTROL_MODE.INFANTRY_CONTROL;
      if (this.gameMode === GAME_MODE.CUSTOM_BATTLE) {
        this.customPossession = {
          mode: 'INFANTRY',
          entity: soldier,
          kind: 'INFANTRY',
          label: `${soldier.faction === 'soviet' ? 'SOVIET' : 'GERMAN'} INFANTRY [V: SPECTATOR]`,
        };
      }
    } else if (this.gameMode === GAME_MODE.CUSTOM_BATTLE) {
      this.releaseCustomPossession();
    } else {
      this.controlledSoldier = null;
      this.controlledCrewRole = null;
      this.controlMode = CONTROL_MODE.TANK_CONTROL;
    }
    return true;
  }

  releaseCustomPossession() {
    const prev = this.customPossession?.entity;
    if (prev) {
      prev.isPlayerPossessed = false;
      prev.isPlayerControlled = false;
      prev._playerVx = 0;
      prev._playerVy = 0;
    }
    if (this.controlledSoldier) {
      this.controlledSoldier.isPlayerControlled = false;
      this.controlledSoldier._playerVx = 0;
      this.controlledSoldier._playerVy = 0;
      this.controlledSoldier = null;
    }
    this.controlMode = CONTROL_MODE.TANK_CONTROL;
    this.camera.vx = 0;
    this.camera.vy = 0;
    this.camera.spectatorAnchorX = this.camera.x;
    this.camera.spectatorAnchorY = this.camera.y;
    this.customPossession = {
      mode: 'SPECTATOR',
      entity: null,
      kind: null,
      label: 'SPECTATOR (CLICK UNIT TO POSSESS)',
    };
  }

  possessCustomEntity({ entity, kind, label }) {
    if (!entity) return;
    if (!this.customPossession || this.customPossession.mode === 'SPECTATOR') {
      this.camera.spectatorAnchorX = this.camera.x;
      this.camera.spectatorAnchorY = this.camera.y;
    }
    this.releaseCustomPossession();
    this.customPossession = {
      mode: kind,
      entity,
      kind,
      label: `${label} [V: SPECTATOR]`,
    };
    if (kind === 'INFANTRY') {
      entity.isPlayerControlled = true;
      this.controlMode = CONTROL_MODE.INFANTRY_CONTROL;
      this.controlledSoldier = entity;
    } else {
      entity.isPlayerPossessed = true;
    }
  }

  _bindInfantryCommandControls() {
    const toggleBtn = document.getElementById('btn-infantry-cmd');
    const clearBtn = document.getElementById('btn-inf-cmd-clear');

    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.infantryCommand.toggleMode();
        this._syncInfantryCommandUI();
        toggleBtn.blur();
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.infantryCommand.clearSelection();
        this._syncInfantryCommandUI();
        clearBtn.blur();
      });
    }

    const isHudTarget = (t) => Boolean(t && t.closest && t.closest('.hud-panel, button, input, .settings-gear-btn'));

    window.addEventListener('mousedown', (e) => {
      if (!this.infantryCommand.active || this.reinforcementMenuOpen) return;
      if (e.button === 0 && !isHudTarget(e.target)) {
        this.infantryCommand.onMouseDown(e.clientX, e.clientY, 0, e.shiftKey, {
          camera: this.camera,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          infantry: this.infantry,
        });
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.infantryCommand.active) return;
      this.infantryCommand.onMouseMove(e.clientX, e.clientY);
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.infantryCommand.active || e.button !== 0) return;
      if (
        this.infantryCommand.onMouseUp(e.clientX, e.clientY, 0, e.shiftKey, {
          camera: this.camera,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          infantry: this.infantry,
        })
      ) {
        this._syncInfantryCommandUI();
      }
    });

    window.addEventListener('contextmenu', (e) => {
      if (!this.infantryCommand.active || this.reinforcementMenuOpen) return;
      if (isHudTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      const res = this.infantryCommand.onMouseDown(e.clientX, e.clientY, 2, e.shiftKey, {
        camera: this.camera,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        infantry: this.infantry,
      });
      if (res && res.issueOrder) {
        const allVehicles = [this.tank, ...this.reinforcements.friendlyTanks, ...this.targets];
        this.infantryCommand.issueAttackOrder(res.x, res.y, {
          environment: this.environment,
          tanks: allVehicles,
          infantry: this.infantry,
        });
        this._syncInfantryCommandUI();
      }
    });
  }

  _syncInfantryCommandUI() {
    const toggleBtn = document.getElementById('btn-infantry-cmd');
    const panel = document.getElementById('hud-infantry-cmd-panel');
    const selEl = document.getElementById('inf-cmd-selected');
    const assaultEl = document.getElementById('inf-cmd-assault');
    const supportEl = document.getElementById('inf-cmd-support');
    const statusEl = document.getElementById('inf-cmd-status');
    const objEl = document.getElementById('inf-cmd-obj');
    const confirmEl = document.getElementById('inf-cmd-confirm');

    if (toggleBtn) {
      toggleBtn.classList.toggle('active', this.infantryCommand.active);
      toggleBtn.textContent = this.infantryCommand.active ? 'CMD INFANTRY: ON [C]' : 'CMD INFANTRY [C]';
    }
    const count = this.infantryCommand.selectedSoldiers.size;
    if (panel) {
      panel.classList.toggle('hidden', count === 0);
    }
    if (selEl) selEl.textContent = String(count);
    if (assaultEl) assaultEl.textContent = String(this.infantryCommand.assaultCount);
    if (supportEl) supportEl.textContent = String(this.infantryCommand.fireSupportCount);
    if (statusEl) statusEl.textContent = this.infantryCommand.groupStatus;
    if (objEl) {
      objEl.textContent = this.infantryCommand.objective
        ? `Obj: ${Math.round(this.infantryCommand.objective.x)}, ${Math.round(this.infantryCommand.objective.y)}`
        : 'Obj: NONE';
    }
    if (confirmEl) {
      if (this.infantryCommand.confirmationTimer > 0 && this.infantryCommand.confirmationText) {
        confirmEl.textContent = this.infantryCommand.confirmationText;
        confirmEl.classList.remove('hidden');
      } else {
        confirmEl.classList.add('hidden');
      }
    }
  }

  _openReinforcementMenu() {
    if (!this.isCombatMode()) return;
    this.reinforcementMenuOpen = true;
    const menu = document.getElementById('reinforcement-menu');
    if (menu) menu.classList.remove('hidden');
    this._syncReinforcementUI();
  }

  _closeReinforcementMenu() {
    this.reinforcementMenuOpen = false;
    const menu = document.getElementById('reinforcement-menu');
    if (menu) menu.classList.add('hidden');
  }

  _syncReinforcementUI() {
    const cdLabel = document.getElementById('reinf-cooldown-label');
    const optInf = document.getElementById('reinf-opt-infantry');
    const optTank = document.getElementById('reinf-opt-tank');
    const badgeInf = document.getElementById('reinf-badge-infantry');
    const badgeTank = document.getElementById('reinf-badge-tank');

    if (this.reinforcementMenuOpen) {
      const cd = Math.ceil(this.reinforcements.cooldownRemaining);
      if (cdLabel) {
        cdLabel.textContent = cd > 0 ? `COOLDOWN ${cd}S` : 'RADIO READY';
        cdLabel.classList.toggle('busy', cd > 0);
      }
      const infCheck = this.reinforcements.canRequest(REINFORCEMENT_TYPE.INFANTRY_SQUAD);
      if (optInf && badgeInf) {
        optInf.classList.toggle('disabled', !infCheck.ok);
        badgeInf.textContent = infCheck.ok
          ? 'AVAILABLE'
          : this.reinforcements.hasActiveRequestOfType(REINFORCEMENT_TYPE.INFANTRY_SQUAD)
            ? 'DEPLOYED'
            : `WAIT ${cd}S`;
      }
      const tankCheck = this.reinforcements.canRequest(REINFORCEMENT_TYPE.TANK);
      if (optTank && badgeTank) {
        optTank.classList.toggle('disabled', !tankCheck.ok);
        badgeTank.textContent = tankCheck.ok
          ? 'AVAILABLE'
          : this.reinforcements.hasActiveRequestOfType(REINFORCEMENT_TYPE.TANK)
            ? 'DEPLOYED'
            : `WAIT ${cd}S`;
      }
    }

    const banner = document.getElementById('reinforcement-banner');
    const bannerTitle = document.getElementById('reinforcement-banner-title');
    const bannerSub = document.getElementById('reinforcement-banner-sub');
    const note = this.reinforcements.notification;
    if (banner && bannerTitle && bannerSub) {
      if (note && this.isCombatMode()) {
        banner.classList.remove('hidden', 'tone-info', 'tone-success', 'tone-warn', 'tone-danger');
        banner.classList.add(`tone-${note.tone || 'info'}`);
        bannerTitle.textContent = note.text;
        bannerSub.textContent = note.subtext || '';
      } else {
        banner.classList.add('hidden');
      }
    }
  }

  _bindSandboxControls() {
    const unitSel = document.getElementById('sb-unit-select');
    const qtySel = document.getElementById('sb-qty-select');
    const btnSpawnTool = document.getElementById('btn-sb-tool-spawn');
    const btnSpawnFront = document.getElementById('btn-sb-spawn-front');
    const btnDeleteTool = document.getElementById('btn-sb-tool-delete');
    const btnCombat = document.getElementById('btn-sb-combat');
    const mapSel = document.getElementById('sb-map-select');
    const btnClear = document.getElementById('btn-sb-clear');
    const btnReset = document.getElementById('btn-sb-reset');

    const syncButtons = () => {
      if (btnSpawnTool) {
        btnSpawnTool.className = this.sandbox.toolMode === 'SPAWN' ? 'engine-btn state-running' : 'engine-btn state-idle';
      }
      if (btnDeleteTool) {
        btnDeleteTool.className = this.sandbox.toolMode === 'DELETE' ? 'engine-btn state-starting' : 'engine-btn state-idle';
      }
      if (btnCombat) {
        btnCombat.textContent = this.sandbox.combatEnabled ? 'AI COMBAT: ON' : 'AI COMBAT: OFF';
        btnCombat.className = this.sandbox.combatEnabled ? 'engine-btn state-running' : 'engine-btn state-idle';
      }
    };

    unitSel?.addEventListener('change', (e) => {
      this.sandbox.selectedType = e.target.value;
    });
    qtySel?.addEventListener('change', (e) => {
      this.sandbox.quantity = Number(e.target.value) || 1;
    });
    btnSpawnTool?.addEventListener('click', () => {
      this.sandbox.toolMode = 'SPAWN';
      syncButtons();
      btnSpawnTool.blur();
    });
    btnDeleteTool?.addEventListener('click', () => {
      this.sandbox.toolMode = 'DELETE';
      syncButtons();
      btnDeleteTool.blur();
    });
    btnCombat?.addEventListener('click', () => {
      this.sandbox.combatEnabled = !this.sandbox.combatEnabled;
      for (const t of this.targets) {
        if (t && t !== this.playerPanzer) t.combatEnabled = this.sandbox.combatEnabled;
      }
      for (const s of this.infantry) {
        if (s) s.combatEnabled = this.sandbox.combatEnabled;
      }
      syncButtons();
      btnCombat.blur();
    });
    mapSel?.addEventListener('change', (e) => {
      if (!this.sandbox.active || !this.activeSimConfig) return;
      this.startSimulationSandbox({
        ...this.activeSimConfig,
        map: e.target.value,
      });
      mapSel.blur();
    });
    btnSpawnFront?.addEventListener('click', () => {
      if (!this.sandbox.active) return;
      const origin = this.playerPanzer || this.tank;
      const ang = origin ? origin.angle : -Math.PI / 2;
      const fx = (origin ? origin.x : 1800) + Math.cos(ang) * 320;
      const fy = (origin ? origin.y : 1800) + Math.sin(ang) * 320;
      const n = this.sandbox.spawnAt(fx, fy, {
        facingAngle: ang + Math.PI,
        reinforcements: this.reinforcements,
        targets: this.targets,
        infantry: this.infantry,
        heavyMGs: this.heavyMGs,
        artilleryGuns: this.artilleryGuns,
      });
      this._hudNotice = `SPAWNED ${n} UNIT(S)`;
      this._hudNoticeTimer = 1.6;
      this._syncDefenseHUD();
      btnSpawnFront.blur();
    });
    btnClear?.addEventListener('click', () => {
      if (!this.sandbox.active) return;
      this.targets = this.playerPanzer ? [this.playerPanzer] : [];
      this.infantry = [];
      this.heavyMGs = [];
      this.artilleryGuns = [];
      this.reinforcements.reset();
      this.projectiles.projectiles.length = 0;
      this._hudNotice = 'CLEARED ALL SPAWNED UNITS';
      this._hudNoticeTimer = 1.6;
      this._syncDefenseHUD();
      btnClear.blur();
    });
    btnReset?.addEventListener('click', () => {
      if (!this.sandbox.active || !this.activeSimConfig) return;
      this.startSimulationSandbox(this.activeSimConfig);
      this._hudNotice = 'SANDBOX RESET';
      this._hudNoticeTimer = 1.6;
      btnReset.blur();
    });

    const isHudTarget = (t) => Boolean(t && t.closest && t.closest('.hud-panel, button, input, select, .settings-gear-btn'));
    window.addEventListener('mousedown', (e) => {
      if (this.appState !== 'PLAYING' || !this.sandbox.active || this.pauseManager?.isPaused) return;
      if (e.button !== 0 || this.isModalOverlayOpen() || isHudTarget(e.target)) return;
      const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      if (this.sandbox.toolMode === 'DELETE') {
        const deleted = this.sandbox.deleteEntityAt(mw.x, mw.y, {
          playerEntity: this.playerPanzer || this.tank,
          reinforcements: this.reinforcements,
          targets: this.targets,
          infantry: this.infantry,
          heavyMGs: this.heavyMGs,
          artilleryGuns: this.artilleryGuns,
        });
        if (deleted) {
          this._hudNotice = 'UNIT REMOVED';
          this._hudNoticeTimer = 1.2;
          this._syncDefenseHUD();
        }
      } else if (this.sandbox.toolMode === 'SPAWN') {
        const origin = this.playerPanzer || this.tank;
        const ang = origin ? Math.atan2(origin.y - mw.y, origin.x - mw.x) : Math.PI;
        const n = this.sandbox.spawnAt(mw.x, mw.y, {
          facingAngle: ang,
          reinforcements: this.reinforcements,
          targets: this.targets,
          infantry: this.infantry,
          heavyMGs: this.heavyMGs,
          artilleryGuns: this.artilleryGuns,
        });
        this._hudNotice = `SPAWNED ${n} UNIT(S)`;
        this._hudNoticeTimer = 1.4;
        this._syncDefenseHUD();
      }
      this.input.mouseLeftDown = false;
    });

    syncButtons();
  }

  _loadCarouselMap(index) {
    const slide = INTRO_CAROUSEL_MAPS[index % INTRO_CAROUSEL_MAPS.length];
    this._carouselIndex = index % INTRO_CAROUSEL_MAPS.length;
    this._carouselTimer = 0;
    this._cleanupBattleEntities();
    this.hasPlayerTank = false;
    this.playerPanzer = null;
    this.gameMode = slide.mode;
    this.firingRangePreset = slide.preset;
    this.environment = new BattlefieldEnvironment(slide.mode, 'AFTERNOON', slide.preset);
    this.camera.x = slide.startX;
    this.camera.y = slide.startY;
    this.camera.setZoom(0.9);
    this.menuController?.setCarouselInfo(slide.title, false);
  }

  _updateCarousel(dt) {
    const slide = INTRO_CAROUSEL_MAPS[this._carouselIndex] || INTRO_CAROUSEL_MAPS[0];
    this._carouselTimer += dt;
    this.camera.x += slide.panVx * dt;
    this.camera.y += slide.panVy * dt;
    this.camera.clampToBounds(window.innerWidth, window.innerHeight);
    this.environment.update(dt, null, this.particles);
    this.particles.update(dt);

    if (this._carouselTimer >= 6.4 && !this._carouselFading) {
      this._carouselFading = true;
      this.menuController?.setCarouselInfo(slide.title, true);
    }
    if (this._carouselTimer >= 7.1) {
      this._carouselFading = false;
      this._loadCarouselMap(this._carouselIndex + 1);
    }
  }

  pauseGame() {
    if (this.appState !== 'PLAYING' || this.pauseManager.isPaused) return false;
    this.pauseManager.pause({ isCampaign: Boolean(this.activeCampaignId) });
    this.sound?.stopAircraftAudio?.();
    this.input.keysDown.clear();
    this.input.mouseLeftDown = false;
    this.menuController?.showScreen(MENU_SCREEN.PAUSE);
    return true;
  }

  resumeGame() {
    if (!this.pauseManager.isPaused) return false;
    this.pauseManager.resume();
    this.input.keysDown.clear();
    this.input.mouseLeftDown = false;
    this.menuController?.hide();
    return true;
  }

  togglePause() {
    if (this.appState !== 'PLAYING') return null;
    const outcome = this.pauseManager.toggle({ isCampaign: Boolean(this.activeCampaignId) });
    this.input.keysDown.clear();
    this.input.mouseLeftDown = false;
    if (outcome === 'PAUSED' || outcome === 'BACK_TO_PAUSE') {
      this.menuController?.showScreen(MENU_SCREEN.PAUSE);
    } else if (outcome === 'RESUMED') {
      this.menuController?.hide();
    }
    return outcome;
  }

  backToCampaignSelect() {
    this.pauseManager.reset();
    this.returnToMainMenu();
    this.menuController?.showScreen(MENU_SCREEN.CAMPAIGN_SELECT);
  }

  _setVictoryCurtain(active) {
    if (this._victoryCurtainEl) {
      this._victoryCurtainEl.classList.toggle('active', Boolean(active));
    }
  }

  _bindBgmControls() {
    const btn = document.getElementById('btn-bgm-toggle');
    if (btn) {
      btn.addEventListener('click', () => {
        this.bgm.toggleEnabled();
        this.zombieBgm.syncSettings();
        this._syncBgmUiControls();
        btn.blur();
      });
    }
    const slider = document.getElementById('vol-bgm');
    if (slider) {
      slider.addEventListener('input', (e) => {
        this.bgm.setVolume(Math.max(0, Math.min(1, Number(e.target.value) / 100)));
        this.zombieBgm.syncSettings();
        this._syncBgmUiControls();
      });
    }
  }

  _syncBgmUiControls() {
    const enabled = Boolean(this.bgm.enabled);
    const pct = Math.round(this.bgm.volume * 100);
    const btn = document.getElementById('btn-bgm-toggle');
    if (btn) {
      btn.textContent = enabled ? 'BGM: ON' : 'BGM: OFF';
      btn.classList.toggle('muted', !enabled);
    }
    const slider = document.getElementById('vol-bgm');
    if (slider) slider.value = String(pct);
    const label = document.getElementById('val-vol-bgm');
    if (label) label.textContent = `${pct}%`;
  }

  retryCurrentMode() {
    this.input.keysDown.clear();
    this.input.mouseLeftDown = false;
    if (typeof document !== 'undefined') document.activeElement?.blur?.();
    if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL) {
      this.startZombieSurvival();
      return;
    }
    const cid = this.activeCampaignId || this.menuState.campaignSelection.missionId;
    if (cid) {
      this.startCampaign(cid);
      return;
    }
    if (this.sandbox.active && this.activeSimConfig) {
      this.startSimulationSandbox(this.activeSimConfig);
      return;
    }
    this.returnToMainMenu();
  }

  startCampaign(campaignId) {
    const mission = CAMPAIGN_MISSIONS.find((m) => m.id === campaignId);
    if (!mission) return;
    this.input.keysDown.clear();
    this.input.mouseLeftDown = false;
    if (typeof document !== 'undefined') document.activeElement?.blur?.();
    this.pauseManager.reset();
    this._setVictoryCurtain(false);
    this._victoryFadeTimer = 0;
    this.bgm.fadeOutAndStop(700);
    this.appState = 'PLAYING';
    this.sandbox.active = false;
    this.tutorial.cleanup();
    this.hud.updateTutorialHud(null);
    this.activeCampaignId = campaignId;
    this.playerPanzer = null;
    this.menuController?.hide();
    this.hud.setGameplayHudVisible(true);
    this.setGameMode(mission.mode, mission.preset);
    this._hudNotice = `${mission.code}: ${mission.title}`;
    this._hudNoticeTimer = 3.2;
  }

  startTutorial() {
    this.pauseManager.reset();
    this._setVictoryCurtain(false);
    this._victoryFadeTimer = 0;
    this.bgm.fadeOutAndStop(700);
    this.appState = 'PLAYING';
    this.sandbox.active = false;
    this.activeCampaignId = null;
    this.playerPanzer = null;
    this.menuController?.hide();
    this.hud.setGameplayHudVisible(true);
    this.setGameMode(GAME_MODE.SIMULATION, 'simulation', null, { skipDefaultEnemies: true });
    this.tutorial.init(this.tank);
    this.hud.updateTutorialHud(this.tutorial.getHudSnapshot(this.tank));
  }

  startSimulationSandbox({ faction = 'ussr', vehicleId = 't34_85', map = 'simulation' } = {}) {
    this.pauseManager.reset();
    this._setVictoryCurtain(false);
    this._victoryFadeTimer = 0;
    this.bgm.fadeOutAndStop(700);
    this.appState = 'PLAYING';
    this.activeCampaignId = null;
    this.activeSimConfig = { faction, vehicleId, map };
    this.sandbox.active = true;
    this.sandbox.mapPreset = map;
    this.menuController?.hide();
    this.hud.setGameplayHudVisible(true);

    const mapSel = document.getElementById('sb-map-select');
    if (mapSel) mapSel.value = map;

    this.setGameMode(GAME_MODE.SIMULATION, map, null, { skipDefaultEnemies: true });

    if (faction === 'germany' && vehicleId === 'panzer_iii') {
      this.hasPlayerTank = false;
      const pz = new PanzerIIITarget(this.environment.spawn.x, this.environment.spawn.y, this.environment.spawn.angle, {
        combatEnabled: true,
      });
      pz.isPlayerPossessed = true;
      this.playerPanzer = pz;
      this.targets.push(pz);
      this.camera.x = pz.x;
      this.camera.y = pz.y;
    } else {
      this.playerPanzer = null;
    }

    this._syncDefenseHUD();
    this._hudNotice = `SIMULATION SANDBOX • ${vehicleId.toUpperCase()}`;
    this._hudNoticeTimer = 2.6;
  }

  _bindZombieSurvivalControls() {
    const toolBtns = [
      ['zs-btn-reg', 'REGULAR'],
      ['zs-btn-ppsh', 'PPSH'],
      ['zs-btn-trench', 'TRENCH'],
      ['zs-btn-wire', 'BARBED_WIRE'],
      ['zs-btn-watchtower', 'WATCHTOWER'],
      ['zs-btn-flamethrower', 'FLAMETHROWER'],
      ['zs-btn-mortar', 'MORTAR'],
      ['zs-btn-artillery', 'ARTILLERY'],
      ['zs-btn-air-support', 'AIR_SUPPORT'],
      ['zs-btn-katyusha', 'KATYUSHA'],
      ['zs-btn-minefield', 'MINEFIELD'],
    ];
    for (const [id, tool] of toolBtns) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) return;
          this.zombieSurvival.buildTool = this.zombieSurvival.buildTool === tool ? null : tool;
          const parentCard = btn.closest?.('.zs-deploy-card, .zs-side-block');
          if (parentCard?.id) this._zsDismissedNewCards?.add(parentCard.id);
          this.zombieSurvival.trenchDragStart = null;
          this.zombieSurvival.wireDragStart = null;
          this.zombieSurvival.mineDragStart = null;
          this.zombieSurvival.airSupportDragStart = null;
          this.zombieSurvival.airSupportDragEnd = null;
          this.zombieSurvival.katyushaDragStart = null;
          this.zombieSurvival.katyushaDragEnd = null;
          this._syncZombieSurvivalHUD();
          btn.blur();
        });
      }
    }
    const artUpgBadge = document.getElementById('zs-btn-artillery-upg-badge');
    const artUpgModal = document.getElementById('zs-artillery-upgrade-modal');
    const closeArtUpgModal = () => {
      if (artUpgModal) artUpgModal.classList.add('hidden');
    };
    if (artUpgBadge && artUpgModal) {
      artUpgBadge.addEventListener('pointerenter', () => {
        this._hideZombieDeployTooltip?.();
      });
      artUpgBadge.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) return;
        this._hideZombieDeployTooltip?.();
        artUpgModal.classList.remove('hidden');
        this._syncZombieSurvivalHUD();
        artUpgBadge.blur();
      });
      artUpgModal.addEventListener('click', (e) => {
        if (e.target === artUpgModal) closeArtUpgModal();
      });
      document.getElementById('zs-btn-art-upg-close')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeArtUpgModal();
      });
      document.getElementById('zs-btn-art-upg-cancel')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeArtUpgModal();
      });
      document.getElementById('zs-btn-art-upg-confirm')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) return;
        const ok = this.zombieSurvival.buyArtilleryUpgrade();
        if (ok) closeArtUpgModal();
        this._syncZombieSurvivalHUD();
      });
    }
    const resupplyBtn = document.getElementById('zs-btn-resupply');
    if (resupplyBtn) {
      resupplyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) return;
        this.zombieSurvival.resupplyAmmo(this.infantry);
        this._syncZombieSurvivalHUD();
        resupplyBtn.blur();
      });
    }
    const waveBtn = document.getElementById('zs-btn-wave');
    if (waveBtn) {
      waveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) return;
        this.zombieSurvival.startWave(this.infantry);
        this._syncZombieSurvivalHUD();
        waveBtn.blur();
      });
    }
    const speedBtn = document.getElementById('zs-btn-speed');
    if (speedBtn) {
      const SPEED_STEPS = [1, 2, 3, 5, 10];
      speedBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) return;
        const idx = SPEED_STEPS.indexOf(this.zombieTimeScale || 1);
        this.zombieTimeScale = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
        this._syncZombieSurvivalHUD();
        speedBtn.blur();
      });
    }
    const zoneToggleBtn = document.getElementById('zs-btn-toggle-zone');
    if (zoneToggleBtn) {
      zoneToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) return;
        this.zombieSurvival.toggleDeployZone();
        this._syncZombieSurvivalHUD();
        zoneToggleBtn.blur();
      });
    }
    const sidebarToggle = document.getElementById('zs-sidebar-toggle');
    const sidebarEl = document.getElementById('zs-right-sidebar');
    if (sidebarToggle && sidebarEl) {
      sidebarToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const collapsed = sidebarEl.classList.toggle('collapsed');
        sidebarToggle.textContent = collapsed ? '◀' : '▼';
        sidebarToggle.blur();
      });
    }

    const isHudTarget = (t) => Boolean(t && t.closest && t.closest('.hud-panel, .zs-right-sidebar, .zs-minimap-stats, button, input, select, .settings-gear-btn'));
    window.addEventListener('pointerdown', (e) => {
      if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL || this.appState !== 'PLAYING' || this.pauseManager?.isPaused) return;
      if (isHudTarget(e.target)) return;
      if (this.zombieSurvival.buildTool === 'AIR_SUPPORT' && (e.button === 0 || e.pointerType === 'touch')) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        this.zombieSurvival.airSupportDragStart = { x: mw.x, y: mw.y };
        this.zombieSurvival.airSupportDragEnd = { x: mw.x, y: mw.y };
        this._syncZombieSurvivalHUD();
      } else if (this.zombieSurvival.buildTool === 'KATYUSHA' && (e.button === 0 || e.pointerType === 'touch')) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        this.zombieSurvival.katyushaDragStart = { x: mw.x, y: mw.y };
        this.zombieSurvival.katyushaDragEnd = { x: mw.x, y: mw.y };
        this._syncZombieSurvivalHUD();
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL || this.appState !== 'PLAYING' || this.pauseManager?.isPaused) return;
      if (this.zombieSurvival.buildTool === 'AIR_SUPPORT' && this.zombieSurvival.airSupportDragStart) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        this.zombieSurvival.airSupportDragEnd = { x: mw.x, y: mw.y };
      } else if (this.zombieSurvival.buildTool === 'KATYUSHA' && this.zombieSurvival.katyushaDragStart) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        this.zombieSurvival.katyushaDragEnd = { x: mw.x, y: mw.y };
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL || this.appState !== 'PLAYING' || this.pauseManager?.isPaused) return;
      if (this.zombieSurvival.buildTool === 'AIR_SUPPORT' && this.zombieSurvival.airSupportDragStart) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        const st = this.zombieSurvival.airSupportDragStart;
        this.zombieSurvival.airSupportDragStart = null;
        this.zombieSurvival.airSupportDragEnd = null;
        if (this.zombieSurvival.triggerAirSupport(st.x, st.y, mw.x, mw.y)) {
          this.zombieSurvival.buildTool = null;
        }
        this._syncZombieSurvivalHUD();
      } else if (this.zombieSurvival.buildTool === 'KATYUSHA' && this.zombieSurvival.katyushaDragStart) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        const st = this.zombieSurvival.katyushaDragStart;
        this.zombieSurvival.katyushaDragStart = null;
        this.zombieSurvival.katyushaDragEnd = null;
        if (this.zombieSurvival.triggerKatyusha(st.x, st.y, mw.x, mw.y)) {
          this.zombieSurvival.buildTool = null;
        }
        this._syncZombieSurvivalHUD();
      }
    });
    window.addEventListener('mousedown', (e) => {
      if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL || this.appState !== 'PLAYING' || this.pauseManager?.isPaused) return;
      if (isHudTarget(e.target)) return;
      if (e.button === 2) {
        this.zombieSurvival.selectedWatchtowerId = null;
        this.zombieSurvival.buildTool = null;
        this.zombieSurvival.trenchDragStart = null;
        this.zombieSurvival.wireDragStart = null;
        this.zombieSurvival.mineDragStart = null;
        this.zombieSurvival.airSupportDragStart = null;
        this.zombieSurvival.airSupportDragEnd = null;
        this.zombieSurvival.katyushaDragStart = null;
        this.zombieSurvival.katyushaDragEnd = null;
        this._syncZombieSurvivalHUD();
        return;
      }
      if (e.button !== 0) return;
      const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      if (!this.zombieSurvival.buildTool) {
        const wt = this.zombieSurvival.findWatchtowerAt(mw.x, mw.y, 28, true);
        if (wt) {
          this.zombieSurvival.selectedWatchtowerId = wt.id;
          this.zombieSurvival.selectedSoldierId = null;
          this._syncZombieSurvivalHUD();
          return;
        }
        this.zombieSurvival.selectedWatchtowerId = null;
        // Select clicked soldier to inspect rank, waves survived & bonuses
        const clickedSol = this.zombieSurvival
          .getLivingDefenders(this.infantry)
          .find((s) => Math.hypot(s.x - mw.x, s.y - mw.y) <= 18);
        this.zombieSurvival.selectedSoldierId = clickedSol ? clickedSol.id : null;
        this._syncZombieSurvivalHUD();
        return;
      }
      const tool = this.zombieSurvival.buildTool;
      if (tool === 'REGULAR' || tool === 'PPSH' || tool === 'FLAMETHROWER') {
        this.zombieSurvival.hireSoldier(tool, mw.x, mw.y, this.infantry);
      } else if (tool === 'MORTAR') {
        this.zombieSurvival.placeMortarTeam(mw.x, mw.y, this.infantry);
      } else if (tool === 'WATCHTOWER') {
        this.zombieSurvival.placeWatchtower(mw.x, mw.y, this.infantry);
      } else if (tool === 'TRENCH') {
        this.zombieSurvival.trenchDragStart = { x: mw.x, y: mw.y };
      } else if (tool === 'BARBED_WIRE') {
        const snapped = this.zombieSurvival.snapWireStart(mw.x, mw.y);
        this.zombieSurvival.wireDragStart = { x: snapped.x, y: snapped.y };
      } else if (tool === 'MINEFIELD') {
        this.zombieSurvival.mineDragStart = { x: mw.x, y: mw.y };
      } else if (tool === 'ARTILLERY') {
        this.zombieSurvival.triggerArtilleryStrike(mw.x, mw.y, this.particles, this.sound, this.camera);
        this.zombieSurvival.buildTool = null;
      }
      this._syncZombieSurvivalHUD();
    });

    window.addEventListener('mouseup', (e) => {
      if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL || e.button !== 0) return;
      if (this.zombieSurvival.buildTool === 'TRENCH' && this.zombieSurvival.trenchDragStart) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        const st = this.zombieSurvival.trenchDragStart;
        this.zombieSurvival.trenchDragStart = null;
        if (Math.hypot(mw.x - st.x, mw.y - st.y) >= 10) {
          this.zombieSurvival.placeTrench(st.x, st.y, mw.x, mw.y);
        }
        this._syncZombieSurvivalHUD();
      } else if (this.zombieSurvival.buildTool === 'BARBED_WIRE' && this.zombieSurvival.wireDragStart) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        const st = this.zombieSurvival.wireDragStart;
        this.zombieSurvival.wireDragStart = null;
        if (Math.hypot(mw.x - st.x, mw.y - st.y) >= 10) {
          this.zombieSurvival.placeBarbedWireLine(st.x, st.y, mw.x, mw.y);
        }
        this._syncZombieSurvivalHUD();
      } else if (this.zombieSurvival.buildTool === 'MINEFIELD' && this.zombieSurvival.mineDragStart) {
        const mw = this.camera.screenToWorld(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
        const st = this.zombieSurvival.mineDragStart;
        this.zombieSurvival.mineDragStart = null;
        if (Math.hypot(mw.x - st.x, mw.y - st.y) >= 10) {
          this.zombieSurvival.placeMinefieldLine(st.x, st.y, mw.x, mw.y);
        }
        this._syncZombieSurvivalHUD();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL || this.appState !== 'PLAYING') return;
      if (e.code === 'KeyR' && this.zombieSurvival.buildTool === 'BARBED_WIRE') {
        this.zombieSurvival.previewAngle += Math.PI * 0.25;
      } else if (
        e.code === 'Escape' &&
        (this.zombieSurvival.buildTool === 'AIR_SUPPORT' ||
          this.zombieSurvival.airSupportDragStart ||
          this.zombieSurvival.buildTool === 'KATYUSHA' ||
          this.zombieSurvival.katyushaDragStart)
      ) {
        this.zombieSurvival.airSupportDragStart = null;
        this.zombieSurvival.airSupportDragEnd = null;
        this.zombieSurvival.katyushaDragStart = null;
        this.zombieSurvival.katyushaDragEnd = null;
        this.zombieSurvival.buildTool = null;
        this._syncZombieSurvivalHUD();
      }
    });

    this._bindZombieDeployTooltips();
  }

  _bindZombieDeployTooltips() {
    this._zsHoldTimer = null;
    this._zsHoldingTip = false;
    this._zsSuppressClick = false;
    this._zsDiscoveryRenderedId = null;

    const tipEl = document.getElementById('zs-deploy-tooltip');
    if (!tipEl) return;

    const showTip = (wrapEl, key) => {
      if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL || this.appState !== 'PLAYING') return;
      const info = getDeployItemInfo(key, this.zombieSurvival?.wave || 1);
      if (!info) return;
      const rows = [...info.rows];
      if (key === 'PPSH' && this.zombieSurvival) {
        const counts = this.zombieSurvival.getDefenderTypeCounts(this.infantry || []);
        rows.push(['Active Squad', `PPSh-41: ${counts.ppsh} • DP-27: ${counts.dp27}`]);
      }
      tipEl.style.borderTopColor = info.accentColor || '#8fbf9a';
      tipEl.innerHTML =
        `<div class="zs-tip-top"><span class="zs-tip-title">${info.title}</span><span class="zs-tip-cost">${info.cost}</span></div>` +
        `<div class="zs-tip-cat">${info.category}</div>` +
        `<div class="zs-tip-rows">${rows
          .map(([lbl, val]) => `<div><span class="zs-tip-row-label">${lbl}:</span> <span class="zs-tip-row-val">${val}</span></div>`)
          .join('')}</div>`;
      tipEl.classList.remove('hidden');

      const rect = wrapEl.getBoundingClientRect();
      const tw = tipEl.offsetWidth || 272;
      const th = tipEl.offsetHeight || 110;
      const pad = 12;
      const left = Math.max(pad, Math.min(window.innerWidth - tw - pad, rect.left + rect.width * 0.5 - tw * 0.5));
      let top = rect.top - th - 10;
      if (top < pad) top = Math.min(window.innerHeight - th - pad, rect.bottom + 10);
      tipEl.style.left = `${Math.round(left)}px`;
      tipEl.style.top = `${Math.round(top)}px`;
      tipEl.classList.add('visible');
    };

    const hideTip = () => {
      tipEl.classList.remove('visible');
      tipEl.classList.add('hidden');
    };
    this._hideZombieDeployTooltip = hideTip;

    const wraps = document.querySelectorAll('.zs-tip-wrap[data-zs-info]');
    for (const wrap of wraps) {
      const key = wrap.getAttribute('data-zs-info');
      wrap.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch') return;
        showTip(wrap, key);
      });
      wrap.addEventListener('pointerleave', () => {
        if (!this._zsHoldingTip) hideTip();
      });
      wrap.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType !== 'touch') return;
        this._zsHoldingTip = true;
        this._zsSuppressClick = false;
        showTip(wrap, key);
        clearTimeout(this._zsHoldTimer);
        this._zsHoldTimer = setTimeout(() => {
          this._zsSuppressClick = true;
        }, 260);
      });
      const endHold = (e) => {
        clearTimeout(this._zsHoldTimer);
        const wasLongHold = this._zsSuppressClick;
        this._zsHoldingTip = false;
        if (e.pointerType === 'touch' || wasLongHold) {
          hideTip();
        }
      };
      wrap.addEventListener('pointerup', endHold);
      wrap.addEventListener('pointercancel', endHold);
      wrap.addEventListener(
        'click',
        (e) => {
          if (this._zsSuppressClick) {
            e.preventDefault();
            e.stopPropagation();
            this._zsSuppressClick = false;
          }
        },
        true
      );
    }
  }

  _renderZombieVariantIcon(iconType, accentColor) {
    if (iconType === 'elite') {
      return `<svg viewBox="0 0 32 32" width="26" height="26"><rect x="7" y="13" width="18" height="14" rx="2" fill="#3a434b" stroke="${accentColor}" stroke-width="1.5"/><path d="M9 12 C9 5, 23 5, 23 12 Z" fill="#23292e" stroke="#cfd8df" stroke-width="1.2"/><line x1="11" y1="18" x2="21" y2="18" stroke="${accentColor}" stroke-width="1.4"/></svg>`;
    }
    if (iconType === 'helmet') {
      return `<svg viewBox="0 0 32 32" width="26" height="26"><rect x="9" y="15" width="14" height="12" rx="2" fill="#525d4e" stroke="#222820" stroke-width="1.2"/><path d="M9 13 C9 6, 23 6, 23 13 Z" fill="#2c332d" stroke="${accentColor}" stroke-width="1.3"/></svg>`;
    }
    return `<svg viewBox="0 0 32 32" width="26" height="26"><rect x="9" y="15" width="14" height="12" rx="2" fill="#525d4e" stroke="#222820" stroke-width="1.2"/><circle cx="16" cy="10" r="5" fill="#7d8c6e" stroke="${accentColor}" stroke-width="1.2"/></svg>`;
  }

  _syncZombieSurvivalHUD() {
    const panel = document.getElementById('hud-zombie-panel');
    const sidebar = document.getElementById('zs-right-sidebar');
    const statsCluster = document.getElementById('zs-minimap-stats');
    if (!panel) return;
    const isZs = this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL && this.appState === 'PLAYING';
    panel.classList.toggle('hidden', !isZs);
    sidebar?.classList.toggle('hidden', !isZs);
    statsCluster?.classList.toggle('hidden', !isZs);
    if (!isZs) {
      this._hideZombieDeployTooltip?.();
      const discEl = document.getElementById('zs-discovery-popup');
      if (discEl) {
        discEl.classList.remove('visible');
        discEl.classList.add('hidden');
      }
      const swEl = document.getElementById('zs-special-wave-banner');
      if (swEl) {
        swEl.classList.remove('visible');
        swEl.classList.add('hidden');
      }
      document.getElementById('zs-subwave-countdown')?.classList.add('hidden');
      this._zsDiscoveryRenderedId = null;
      return;
    }

    const snap = this.zombieSurvival.getHudSnapshot(this.infantry);
    const setText = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };
    const swBannerEl = document.getElementById('zs-special-wave-banner');
    if (swBannerEl) {
      const b = snap.specialWaveBanner;
      if (b && b.timer > 0) {
        setText('zs-special-wave-kicker', b.kicker || `WAVE ${String(b.wave).padStart(2, '0')} // SPECIAL EVENT`);
        setText('zs-special-wave-title', b.title);
        setText('zs-special-wave-subtitle', b.subtitle);
        swBannerEl.classList.remove('hidden');
        const fadeOutAlpha = b.timer < 0.55 ? Math.max(0, b.timer / 0.55) : 1;
        swBannerEl.style.opacity = String(fadeOutAlpha);
        swBannerEl.classList.add('visible');
      } else {
        swBannerEl.classList.remove('visible');
        swBannerEl.classList.add('hidden');
        swBannerEl.style.opacity = '';
      }
    }
    const swCdEl = document.getElementById('zs-subwave-countdown');
    if (swCdEl) {
      const cd = snap.subwaveBreak;
      if (cd && cd.timer > 0) {
        setText('zs-subwave-kicker', `WAVE 0${cd.wave} • ĐỢT TIẾP THEO`);
        setText('zs-subwave-timer', `${Math.ceil(cd.timer)}S`);
        setText('zs-subwave-sub', `ĐỢT ${cd.nextSubwave}/${cd.totalSubwaves} • ${cd.nextCount} ENHANCED HEAVY`);
        swCdEl.classList.remove('hidden');
      } else {
        swCdEl.classList.add('hidden');
      }
    }
    // 1. Main bottom HUD (GOLD, ZOMBIES, SQUAD, Deploy Cards) + Top-left Minimap Stats (KILLS, SOLDIERS LOST)
    setText('zs-wave', `${String(snap.wave).padStart(2, '0')}/${snap.maxWaves}`);
    setText('zs-zombies-rem', String(snap.zombiesRemaining));
    setText('zs-kills', String(snap.zombiesKilled));
    setText('zs-soldiers-lost', String(snap.soldiersLost || 0));
    setText('zs-gold', String(snap.gold));
    setText('zs-squad', `${snap.squadAlive} / ${snap.squadMax}`);
    const towerNote = snap.selectedWatchtower
      ? `WATCHTOWER: ${snap.selectedWatchtower.hp}/${snap.selectedWatchtower.maxHp} HP (${snap.selectedWatchtower.statusLabel})`
      : (snap.mortarTooCloseCount > 0 ? 'MORTAR: TARGET TOO CLOSE (0–20M DEAD ZONE)' : '');
    setText('zs-notice-line', snap.noticeText || towerNote);

    const artStatusEl = document.getElementById('zs-artillery-status');
    const artBtnEl = document.getElementById('zs-btn-artillery');
    if (artStatusEl) {
      artStatusEl.textContent = !snap.artilleryUnlocked
        ? 'W3+'
        : (snap.artilleryCooldown > 0
            ? `${Math.ceil(snap.artilleryCooldown)}S (${snap.artilleryUsesLeft}/${snap.artilleryMaxUses})`
            : `${snap.artilleryUsesLeft}/${snap.artilleryMaxUses}`);
    }
    if (artBtnEl) {
      const artReady = snap.artilleryUnlocked && snap.artilleryUsesLeft > 0 && snap.artilleryCooldown <= 0;
      artBtnEl.disabled = !artReady;
      artBtnEl.className = `engine-btn ${snap.buildTool === 'ARTILLERY' ? 'state-running' : 'state-idle'}`;
      if (!snap.artilleryUnlocked) {
        artBtnEl.textContent = 'LOCKED (W3+)';
      } else if (snap.artilleryUsesLeft <= 0) {
        artBtnEl.textContent = 'NO SUPPORT AVAILABLE';
      } else if (snap.artilleryCooldown > 0) {
        artBtnEl.textContent = `COOLDOWN ${Math.ceil(snap.artilleryCooldown)}S`;
      } else {
        artBtnEl.textContent = snap.buildTool === 'ARTILLERY' ? 'TARGETING 10M' : 'CALL ARTILLERY';
      }
    }

    const waveBtn = document.getElementById('zs-btn-wave');
    if (waveBtn) {
      if (snap.waveState === 'ACTIVE') {
        waveBtn.textContent = 'WAVE IN PROGRESS';
        waveBtn.disabled = true;
      } else if (snap.waveState === 'WAVE_CLEARED') {
        waveBtn.textContent = `START WAVE ${String(snap.wave + 1).padStart(2, '0')}`;
        waveBtn.disabled = false;
      } else {
        waveBtn.textContent = `START WAVE ${String(snap.wave).padStart(2, '0')}`;
        waveBtn.disabled = false;
      }
    }

    const syncNewUnlockBadge = (el, shouldShow) => {
      if (!el) return;
      const isNew = Boolean(shouldShow && el.id && !this._zsDismissedNewCards?.has(el.id));
      el.classList.toggle('is-newly-unlocked', isNew);
      let newBadge = el.querySelector('.zs-card-new-badge');
      if (isNew) {
        if (!newBadge) {
          newBadge = document.createElement('span');
          newBadge.className = 'zs-card-new-badge';
          newBadge.textContent = 'NEW';
          el.appendChild(newBadge);
        }
      } else if (newBadge) {
        newBadge.remove();
      }
    };

    const setCardState = (cardId, btnId, badgeId, tool, { unlocked = true, unlockWave = 1, affordable = true, capped = false, badgeText = '', btnLabel = 'SELECT', activeLabel = 'ACTIVE' } = {}) => {
      const card = document.getElementById(cardId);
      const btn = document.getElementById(btnId);
      const badge = document.getElementById(badgeId);
      const selected = Boolean(tool && snap.buildTool === tool);
      const enabled = unlocked && !capped;

      if (badge && badgeText) badge.textContent = badgeText;
      if (card) {
        card.classList.toggle('hidden', !unlocked);
        card.classList.toggle('is-selected', selected);
        card.classList.toggle('is-locked', !unlocked);
        card.classList.toggle('is-capped', unlocked && capped);
        card.classList.toggle('is-no-gold', unlocked && !capped && !affordable);
        syncNewUnlockBadge(card, unlocked && unlockWave > 1 && snap.wave === unlockWave);
      }
      if (btn) {
        btn.disabled = !enabled;
        btn.className = `engine-btn zs-card-btn ${selected ? 'state-running' : 'state-idle'}`;
        if (!unlocked) btn.textContent = 'LOCKED';
        else if (capped) btn.textContent = 'MAX CAP';
        else if (selected) btn.textContent = activeLabel;
        else if (!affordable) btn.textContent = 'NO GOLD';
        else btn.textContent = btnLabel;
      }
    };

    const airSupBlock = document.getElementById('zs-air-support-block');
    const airSupStatusEl = document.getElementById('zs-air-support-status');
    const airSupBtnEl = document.getElementById('zs-btn-air-support');
    if (airSupBlock) {
      airSupBlock.classList.toggle('is-locked', !snap.airSupportUnlocked);
      syncNewUnlockBadge(airSupBlock, snap.airSupportUnlocked && snap.wave === 5);
    }
    if (airSupStatusEl) {
      airSupStatusEl.textContent = !snap.airSupportUnlocked
        ? 'W5+'
        : (snap.airSupportCooldown > 0 ? `${Math.ceil(snap.airSupportCooldown)}S` : 'READY');
    }
    if (airSupBtnEl) {
      const airReady = snap.airSupportUnlocked && snap.airSupportCooldown <= 0;
      airSupBtnEl.disabled = !airReady;
      airSupBtnEl.className = `engine-btn ${snap.buildTool === 'AIR_SUPPORT' ? 'state-running' : 'state-idle'}`;
      airSupBtnEl.textContent = !snap.airSupportUnlocked
        ? 'LOCKED'
        : (snap.airSupportCooldown > 0 ? `COOLDOWN ${Math.ceil(snap.airSupportCooldown)}S` : (snap.buildTool === 'AIR_SUPPORT' ? 'DRAG ON MAP...' : 'AIR SUPPORT'));
    }

    const artBlock = document.getElementById('zs-artillery-block');
    const artUpgBadge = document.getElementById('zs-btn-artillery-upg-badge');
    const artUpgModal = document.getElementById('zs-artillery-upgrade-modal');
    const artUpgGoldEl = document.getElementById('zs-art-upg-modal-gold');
    const artUpgConfirmBtn = document.getElementById('zs-btn-art-upg-confirm');
    if (artBlock) {
      artBlock.classList.toggle('is-upgraded', Boolean(snap.artilleryUpgraded));
      artBlock.classList.toggle('is-locked', !snap.artilleryUnlocked);
      syncNewUnlockBadge(artBlock, snap.artilleryUnlocked && snap.wave === 3);
    }
    if (artUpgBadge) {
      const showUpgradeBadge = snap.artilleryUpgradeUnlocked && !snap.artilleryUpgraded;
      artUpgBadge.classList.toggle('hidden', !showUpgradeBadge);
    }
    if (artUpgModal && !artUpgModal.classList.contains('hidden')) {
      if (artUpgGoldEl) artUpgGoldEl.textContent = `${snap.gold} G`;
      if (artUpgConfirmBtn) {
        const canBuy = snap.artilleryUpgradeUnlocked && !snap.artilleryUpgraded && snap.gold >= snap.artilleryUpgradeCost;
        artUpgConfirmBtn.disabled = !canBuy;
        if (snap.artilleryUpgraded) artUpgConfirmBtn.textContent = 'UPGRADED';
        else if (snap.gold < snap.artilleryUpgradeCost) artUpgConfirmBtn.textContent = `NEED ${snap.artilleryUpgradeCost}G`;
        else artUpgConfirmBtn.textContent = `UPGRADE (${snap.artilleryUpgradeCost}G)`;
      }
    }

    const katBlock = document.getElementById('zs-katyusha-block');
    const katStatusEl = document.getElementById('zs-katyusha-status');
    const katBtnEl = document.getElementById('zs-btn-katyusha');
    const katOnCd = snap.katyushaUnlocked && snap.katyushaCooldown > 0;
    if (katBlock) {
      katBlock.classList.toggle('is-cooldown', katOnCd);
      katBlock.classList.toggle('is-locked', !snap.katyushaUnlocked);
      syncNewUnlockBadge(katBlock, snap.katyushaUnlocked && snap.wave === 5);
    }
    if (katStatusEl) {
      katStatusEl.textContent = !snap.katyushaUnlocked
        ? 'W5+'
        : (katOnCd ? `${Math.ceil(snap.katyushaCooldown)}S` : 'READY');
    }
    if (katBtnEl) {
      const katReady = snap.katyushaUnlocked && snap.katyushaCooldown <= 0;
      katBtnEl.disabled = !katReady;
      katBtnEl.className = `engine-btn ${snap.buildTool === 'KATYUSHA' ? 'state-running' : 'state-idle'}`;
      katBtnEl.textContent = !snap.katyushaUnlocked
        ? 'LOCKED (W5+)'
        : (katOnCd ? `COOLDOWN ${Math.ceil(snap.katyushaCooldown)}S` : (snap.buildTool === 'KATYUSHA' ? 'DRAG ON MAP...' : 'KATYUSHA'));
    }

    setCardState('zs-card-minefield', 'zs-btn-minefield', 'zs-card-badge-minefield', 'MINEFIELD', {
      unlocked: snap.minefieldUnlocked,
      unlockWave: 5,
      affordable: snap.gold >= 120,
      badgeText: snap.minefieldUnlocked ? '120G/7M' : 'W5+',
      btnLabel: 'SELECT',
      activeLabel: 'MINING',
    });

    const regCapReached = snap.regularAlive >= snap.regularMax;
    const ppshCapReached = snap.ppshAlive >= snap.ppshMax;
    const squadFull = snap.squadAlive >= snap.squadMax;
    if (regCapReached && this.zombieSurvival.buildTool === 'REGULAR') this.zombieSurvival.buildTool = null;
    if (ppshCapReached && this.zombieSurvival.buildTool === 'PPSH') this.zombieSurvival.buildTool = null;

    setCardState('zs-card-reg', 'zs-btn-reg', 'zs-card-badge-reg', 'REGULAR', {
      unlocked: true,
      affordable: snap.gold >= ZS_COSTS.REGULAR_SOLDIER,
      capped: regCapReached || squadFull,
      badgeText: `${snap.regularAlive}/${snap.regularMax}`,
      btnLabel: 'DEPLOY',
      activeLabel: 'PLACING',
    });
    setCardState('zs-card-ppsh', 'zs-btn-ppsh', 'zs-card-badge-ppsh', 'PPSH', {
      unlocked: true,
      affordable: snap.gold >= ZS_COSTS.PPSH_SOLDIER,
      capped: ppshCapReached || squadFull,
      badgeText: `${snap.ppshAlive}/${snap.ppshMax}`,
      btnLabel: 'DEPLOY',
      activeLabel: 'PLACING',
    });
    setCardState('zs-card-trench', 'zs-btn-trench', 'zs-card-badge-trench', 'TRENCH', {
      unlocked: snap.fortificationsUnlocked,
      unlockWave: 2,
      affordable: snap.gold >= ZS_COSTS.TRENCH_PER_M,
      badgeText: snap.fortificationsUnlocked ? 'DRAG' : 'W2+',
      btnLabel: 'SELECT',
      activeLabel: 'DIGGING',
    });
    setCardState('zs-card-wire', 'zs-btn-wire', 'zs-card-badge-wire', 'BARBED_WIRE', {
      unlocked: snap.barbedWireUnlocked,
      unlockWave: 5,
      affordable: snap.gold >= 2,
      badgeText: snap.barbedWireUnlocked ? 'DRAG' : 'W5+',
      btnLabel: 'SELECT',
      activeLabel: 'DRAWING',
    });
    setCardState('zs-card-watchtower', 'zs-btn-watchtower', 'zs-card-badge-watchtower', 'WATCHTOWER', {
      unlocked: snap.watchtowerUnlocked,
      unlockWave: 3,
      affordable: snap.gold >= ZS_COSTS.WATCHTOWER,
      capped: snap.watchtowersCount >= snap.watchtowersMax,
      badgeText: `${snap.watchtowersCount}/${snap.watchtowersMax}`,
      btnLabel: 'SELECT',
      activeLabel: 'PLACING',
    });
    setCardState('zs-card-flamethrower', 'zs-btn-flamethrower', 'zs-card-badge-flamethrower', 'FLAMETHROWER', {
      unlocked: snap.flamethrowerUnlocked,
      unlockWave: 5,
      affordable: snap.gold >= ZS_COSTS.FLAMETHROWER,
      capped: (snap.flamethrowerAlive >= snap.flamethrowerMax) || squadFull,
      badgeText: snap.flamethrowerUnlocked ? `${snap.flamethrowerAlive}/${snap.flamethrowerMax}` : 'W5+',
      btnLabel: 'DEPLOY',
      activeLabel: 'PLACING',
    });
    setCardState('zs-card-mortar', 'zs-btn-mortar', 'zs-card-badge-mortar', 'MORTAR', {
      unlocked: snap.mortarUnlocked,
      unlockWave: 5,
      affordable: snap.gold >= ZS_COSTS.MORTAR,
      capped: snap.mortarCount >= snap.mortarMax,
      badgeText: snap.mortarUnlocked ? `${snap.mortarCount}/${snap.mortarMax}` : 'W5+',
      btnLabel: 'DEPLOY',
      activeLabel: 'PLACING',
    });
    setCardState('zs-card-resupply', 'zs-btn-resupply', 'zs-card-badge-resupply', null, {
      unlocked: true,
      affordable: snap.gold >= ZS_COSTS.AMMO_RESUPPLY,
      capped: Boolean(snap.airdrop?.inProgress),
      badgeText: snap.airdrop?.inProgress ? 'AIRDROP' : (snap.lowAmmo ? 'LOW!' : 'READY'),
      btnLabel: snap.airdrop?.inProgress ? 'INBOUND' : 'SUPPLY (120G)',
    });

    const zoneToggleBtn = document.getElementById('zs-btn-toggle-zone');
    if (zoneToggleBtn) {
      zoneToggleBtn.textContent = snap.showDeployZone ? 'ZONE 15M: ON' : 'ZONE 15M: OFF';
      zoneToggleBtn.className = `engine-btn ${snap.showDeployZone ? 'state-running' : 'state-idle'}`;
    }
    const speedBtn = document.getElementById('zs-btn-speed');
    if (speedBtn) {
      const scale = this.zombieTimeScale || 1;
      speedBtn.textContent = `${scale}X`;
      speedBtn.className = `engine-btn ${scale > 1 ? 'state-running' : 'state-idle'}`;
    }

    const ad = snap.airdrop;
    if (ad) {
      setText('zs-log-state', ad.statusLabel || 'IDLE');
      setText('zs-log-dist', ad.inProgress ? `${ad.distanceM}M (${ad.progressPct}%)` : '0M');
      setText('zs-log-carriers', `${ad.carriersAssigned}/${ad.carriersRequired}`);
      setText('zs-log-delivered', `+${ad.lastDeliveredRounds || 0} RDS / +${snap.lastDeliveredGrenades || 0} GREN`);
    }

    const grenCard = document.getElementById('zs-card-grenade');
    const grenBadge = document.getElementById('zs-btn-grenade');
    const grenPill = document.getElementById('zs-card-badge-grenade');
    if (grenCard) {
      grenCard.classList.toggle('is-locked', !snap.grenadeUnlocked);
      grenCard.classList.toggle('is-selected', snap.grenadeUnlocked);
    }
    if (grenPill) grenPill.textContent = snap.grenadeUnlocked ? '20%' : 'W3+';
    if (grenBadge) {
      grenBadge.disabled = true;
      grenBadge.className = `engine-btn zs-card-btn ${snap.grenadeUnlocked ? 'state-running' : 'state-idle'}`;
      grenBadge.textContent = snap.grenadeUnlocked ? 'AUTO 20%' : 'LOCKED';
    }

    // Sync Zombie Variant First-Discovery Popup (bottom-right, 20s auto-dismiss)
    const discEl = document.getElementById('zs-discovery-popup');
    if (discEl) {
      const popup = snap.discoveryPopup;
      if (!popup) {
        if (this._zsDiscoveryRenderedId !== null) {
          discEl.classList.remove('visible');
          discEl.classList.add('hidden');
          this._zsDiscoveryRenderedId = null;
        }
      } else {
        if (this._zsDiscoveryRenderedId !== popup.variantId) {
          this._zsDiscoveryRenderedId = popup.variantId;
          const d = popup.data;
          discEl.style.borderLeftColor = d.accentColor || '#e0b34c';
          discEl.innerHTML =
            `<div class="zs-disc-kicker"><span>NEW ZOMBIE DISCOVERED</span><span class="zs-disc-threat" style="border-color:${d.accentColor};color:${d.accentColor}">THREAT: ${d.threat}</span></div>` +
            `<div class="zs-disc-head">` +
            `<div class="zs-disc-icon">${this._renderZombieVariantIcon(d.iconType, d.accentColor)}</div>` +
            `<div><div class="zs-disc-name">${d.name}</div><div class="zs-disc-desc">${d.appearance}</div></div>` +
            `</div>` +
            `<ul class="zs-disc-stats">${d.stats.map((s) => `<li>${s}</li>`).join('')}</ul>` +
            `<div class="zs-disc-bar-track"><div class="zs-disc-bar-fill" id="zs-disc-bar-fill" style="background:${d.accentColor};width:100%"></div></div>`;
          discEl.classList.remove('hidden');
          requestAnimationFrame(() => discEl.classList.add('visible'));
        }
        const bar = document.getElementById('zs-disc-bar-fill');
        if (bar) {
          const pct = Math.max(0, Math.min(100, (popup.timer / popup.duration) * 100));
          bar.style.width = `${pct.toFixed(1)}%`;
        }
      }
    }
  }

  startZombieSurvival() {
    this.input.keysDown.clear();
    this.input.mouseLeftDown = false;
    if (typeof document !== 'undefined') document.activeElement?.blur?.();
    this.pauseManager.reset();
    this._setVictoryCurtain(false);
    this._victoryFadeTimer = 0;
    this.bgm.fadeOutAndStop(700);
    this.appState = 'PLAYING';
    this.sandbox.active = false;
    this.activeCampaignId = null;
    this.playerPanzer = null;
    this.menuController?.hide();
    this.hud.setGameplayHudVisible(true);
    this.setGameMode(GAME_MODE.ZOMBIE_SURVIVAL, 'natural', null, { skipDefaultEnemies: true });
    this.hasPlayerTank = false;
    this.targets = [];
    this.heavyMGs = [];
    this.artilleryGuns = [];
    this.zombieSurvival.initBattlefield(this.infantry, this.particles, this.sound);
    this.zombieBgm.startLoop();
    const cmdWrap = document.getElementById('hud-infantry-cmd-wrap');
    if (cmdWrap) cmdWrap.classList.add('hidden');
    this.camera.x = this.zombieSurvival.centerX;
    this.camera.y = this.zombieSurvival.centerY;
    this.camera.setZoom(0.9);
    this._syncZombieSurvivalHUD();
  }

  startCustomBattle(customCfg) {
    this.pauseManager.reset();
    this._setVictoryCurtain(false);
    this._victoryFadeTimer = 0;
    this.bgm.fadeOutAndStop(700);
    this.appState = 'PLAYING';
    this.sandbox.active = false;
    this.activeCampaignId = null;
    this.playerPanzer = null;
    this.menuController?.hide();
    this.hud.setGameplayHudVisible(true);
    this.setGameMode(GAME_MODE.CUSTOM_BATTLE, customCfg.map, customCfg);
  }

  returnToMainMenu() {
    this.pauseManager.reset();
    this._setVictoryCurtain(false);
    this._victoryFadeTimer = 0;
    this.appState = 'MENU';
    this.sandbox.active = false;
    this.tutorial?.cleanup();
    this.hud.updateTutorialHud(null);
    this.activeCampaignId = null;
    this.playerPanzer = null;
    this._cleanupBattleEntities();
    this.sound.resetEngineImmediate?.();
    this.sound.stopAllReloadSounds?.();
    this.sound.stopAircraftAudio?.();
    this.hud.updateSandboxStatus(false, 0);
    this.hud.updateDefenseStatus(false, null);
    this.hud.updateCustomBattleStatus(false, null);
    this.hud.setGameplayHudVisible(false);
    this._loadCarouselMap(0);
    this.menuController?.showScreen(MENU_SCREEN.MAIN_MENU);
    this.bgm.startOrResume();
  }

  _cleanupBattleEntities() {
    this._takenEmplacement = null;
    this._emplacementHoldTimer = 0;
    this._emplacementPrompt = null;
    if (this.zombieSurvival) {
      this.zombieSurvival.active = false;
      this.zombieSurvival.zombies?.reset();
    }
    this.zombieBgm?.stop();
    const zsPanel = document.getElementById('hud-zombie-panel');
    if (zsPanel) zsPanel.classList.add('hidden');
    const cmdWrap = document.getElementById('hud-infantry-cmd-wrap');
    if (cmdWrap) cmdWrap.classList.remove('hidden');
    this.releaseCustomPossession();
    this.tutorial?.cleanup();
    this.hud?.updateTutorialHud?.(null);
    this.projectiles.projectiles.length = 0;
    this.throwables?.reset();
    this.particles.reset();
    this.trackSystem.reset();
    this.infantryVoice.reset();
    this.reinforcements.reset();
    this.infantryCommand.reset();
    this._syncInfantryCommandUI();
    this.sound.stopAllReloadSounds();
    this.sound.stopAircraftAudio?.();
    this._closeReinforcementMenu();
    this.targets = [];
    this.heavyMGs = [];
    this.artilleryGuns = [];
    this.zombieSurvival?.restoreWorldDimensions?.();
    this.zombieSurvival = new ZombieSurvivalManager();
    this._zsDismissedNewCards?.clear();
    document.getElementById('zs-artillery-upgrade-modal')?.classList.add('hidden');
    this.zombieTimeScale = 1;
    this.crewReplacement = new CrewReplacementManager();
    this._takenEmplacement = null;
    this._emplacementHoldTimer = 0;
    this._emplacementHoldDuration = 0.85;
    this._emplacementPrompt = null;
    this.infantry = [];
    this.camera.setZoom(1.0);
  }

  setGameMode(mode, preset = 'trench', customConfig = null, options = {}) {
    if (mode === GAME_MODE.SOVIET_TRENCH_DEFENSE) {
      this.gameMode = GAME_MODE.SOVIET_TRENCH_DEFENSE;
    } else if (mode === GAME_MODE.CUSTOM_BATTLE) {
      this.gameMode = GAME_MODE.CUSTOM_BATTLE;
    } else if (mode === GAME_MODE.ZOMBIE_SURVIVAL) {
      this.gameMode = GAME_MODE.ZOMBIE_SURVIVAL;
    } else if (mode === GAME_MODE.FIRING_RANGE) {
      this.gameMode = GAME_MODE.FIRING_RANGE;
    } else {
      this.gameMode = GAME_MODE.SIMULATION;
    this.zombieTimeScale = 1;
    this._zsDismissedNewCards = new Set();
    }
    this.firingRangePreset = ['natural', 'simulation'].includes(preset) ? preset : 'trench';
    this._cleanupBattleEntities();
    this.playerPanzer = null;
    this.projectiles.friendlyFireEnabled =
      (this.isCombatMode() || this.sandbox.active) && this.friendlyFireEnabled;
    this.particles.windEnabled =
      (this.isCombatMode() || this.sandbox.active) && this.firingRangePreset !== 'simulation';
    this.environment = new BattlefieldEnvironment(
      this.gameMode,
      'AFTERNOON',
      this.firingRangePreset || 'trench',
      { allowCombatTerrain: Boolean(this.sandbox?.active) }
    );
    this.minimap.resetVisibility();

    // Reset player tank & camera without spawning a duplicate game loop or resetting audio settings
    this.sound.resetEngineImmediate?.();
    this.sound.setEngineDamage(false, 1.0);
    this.tank = new Tank(this.projectiles, this.particles, this.sound, this.camera);
    this.hasPlayerTank = true;
    this._customBattleTotals = null;
    this.controlMode = CONTROL_MODE.TANK_CONTROL;
    this.controlledSoldier = null;
    this.controlledCrewRole = null;
    this._gInfWasDown = false;
    this._hudNotice = '';
    this._hudNoticeTimer = 0;
    this._bindTankControlCallbacks();
    this.tank.x = this.environment.spawn.x;
    this.tank.y = this.environment.spawn.y;
    this.tank.angle = this.environment.spawn.angle;
    this.tank.turret.hullAngle = this.tank.angle;

    this.camera.x = this.tank.x;
    this.camera.y = this.tank.y;
    this.camera.shake = 0;

    if (this.gameMode === GAME_MODE.SOVIET_TRENCH_DEFENSE) {
      setupSovietTrenchDefense({
        playerTank: this.tank,
        reinforcements: this.reinforcements,
        environment: this.environment,
        targets: this.targets,
        infantry: this.infantry,
        heavyMGs: this.heavyMGs,
        artilleryGuns: this.artilleryGuns,
      });
      this.camera.x = this.tank.x;
      this.camera.y = this.tank.y;
    } else if (this.gameMode === GAME_MODE.CUSTOM_BATTLE && customConfig) {
      const res = spawnCustomBattle(customConfig, {
        playerTank: this.tank,
        reinforcements: this.reinforcements,
        environment: this.environment,
        targets: this.targets,
        infantry: this.infantry,
        heavyMGs: this.heavyMGs,
        artilleryGuns: this.artilleryGuns,
      });
      this.hasPlayerTank = res.hasPlayerTank;
      this._customBattleTotals = res.initialTotals;
      this.camera.x = res.focusX;
      this.camera.y = res.focusY;
      this.camera.vx = 0;
      this.camera.vy = 0;
      this.camera.clampToBounds(window.innerWidth, window.innerHeight);
      this.camera.spectatorAnchorX = this.camera.x;
      this.camera.spectatorAnchorY = this.camera.y;
    } else if (!options.skipDefaultEnemies) {
      this.spawnPanzerIII(
        this.environment.targetSpawn.x,
        this.environment.targetSpawn.y,
        this.environment.targetSpawn.angle
      );
      this.infantry = createPanzerIIISquad(
        this.environment.targetSpawn.x,
        this.environment.targetSpawn.y
      );
    }
    this._syncDefenseHUD();
  }

  _syncDefenseHUD() {
    if (this.sandbox?.active) {
      const spawnedCount =
        this.targets.filter((t) => t && t !== this.playerPanzer).length +
        this.reinforcements.friendlyTanks.length +
        this.infantry.filter((s) => s && !s.isArtilleryCrew && !s.isHmgOperator).length +
        this.artilleryGuns.length +
        this.heavyMGs.length;
      this.hud.updateSandboxStatus(true, spawnedCount);
    } else {
      this.hud.updateSandboxStatus(false, 0);
    }
    if (this.gameMode === GAME_MODE.SOVIET_TRENCH_DEFENSE) {
      this.hud.updateCustomBattleStatus(false, null);
      const counts = getDefenseForceCounts({
        playerTank: this.tank,
        friendlyTanks: this.reinforcements.friendlyTanks,
        targets: this.targets,
        infantry: this.infantry,
        heavyMGs: this.heavyMGs,
        artilleryGuns: this.artilleryGuns,
      });
      this.hud.updateDefenseStatus(true, counts);
    } else if (this.gameMode === GAME_MODE.CUSTOM_BATTLE) {
      this.hud.updateDefenseStatus(false, null);
      const counts = getCustomBattleCounts({
        playerTank: this.tank,
        hasPlayerTank: this.hasPlayerTank,
        friendlyTanks: this.reinforcements.friendlyTanks,
        targets: this.targets,
        infantry: this.infantry,
        heavyMGs: this.heavyMGs,
        artilleryGuns: this.artilleryGuns,
        initialTotals: this._customBattleTotals,
      });
      counts.possessionLabel = this.customPossession?.label || 'SPECTATOR (CLICK UNIT TO POSSESS)';
      this.hud.updateCustomBattleStatus(true, counts);
    } else {
      this.hud.updateDefenseStatus(false, null);
      this.hud.updateCustomBattleStatus(false, null);
    }
  }

  async init() {
    const [hull, turret, mainGun, coaxMG, hullMG, panzer3, panzer3Hull, panzer3Turret, soldierStand, soldierDown] = await Promise.all([
      loadImage('./assets/tank/hull.svg'),
      loadImage('./assets/tank/turret.svg'),
      loadImage('./assets/tank/main-gun.svg'),
      loadImage('./assets/tank/coax-mg.svg'),
      loadImage('./assets/tank/hull-mg.svg'),
      loadImage('./assets/targets/panzer3.svg'),
      loadImage('./assets/targets/panzer3_hull.svg'),
      loadImage('./assets/targets/panzer3_turret.svg'),
      loadImage('./assets/targets/german_soldier_stand.svg'),
      loadImage('./assets/targets/german_soldier_down.svg'),
    ]);

    this.sprites = { hull, turret, mainGun, coaxMG, hullMG, panzer3, panzer3Hull, panzer3Turret, soldierStand, soldierDown };
  }

  start() {
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this._loop);
  }

  _handleResize() {
    this.dpr = this.perf.dpr;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this._pausedFrameDrawn = false;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    if (this.gameMode === GAME_MODE.CUSTOM_BATTLE) {
      this.camera.clampToBounds(w, h);
    }
  }

  _loop(now) {
    if (!this.running) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    // Clamp dt to prevent huge jumps after tab switching
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    try {
      const speedSteps =
        this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL &&
        this.appState === 'PLAYING' &&
        !this.pauseManager.isPaused &&
        !this.isModalOverlayOpen()
          ? Math.max(1, Math.min(10, Math.round(this.zombieTimeScale || 1)))
          : 1;
      for (let step = 0; step < speedSteps; step++) {
        this._update(dt);
      }
      // While paused the world is static: keep the last drawn frame instead of re-rasterizing it
      const frozen = this.appState === 'PLAYING' && this.pauseManager.isPaused;
      if (!frozen || !this._pausedFrameDrawn) {
        const r0 = performance.now();
        this._render();
        this.perf.recordFrame(rawDt * 1000, performance.now() - r0);
        this._pausedFrameDrawn = frozen;
      }
    } catch (err) {
      console.error('[GameLoop]', err);
    }

    requestAnimationFrame(this._loop);
  }

  isModalOverlayOpen() {
    const settingsDrawer = document.getElementById('settings-drawer');
    const customModal = document.getElementById('custom-battle-modal');
    const artUpgModal = document.getElementById('zs-artillery-upgrade-modal');
    const settingsOpen = Boolean(settingsDrawer && !settingsDrawer.classList.contains('hidden'));
    const customOpen = Boolean(customModal && !customModal.classList.contains('hidden'));
    const artUpgOpen = Boolean(artUpgModal && !artUpgModal.classList.contains('hidden'));
    return Boolean(this.reinforcementMenuOpen || settingsOpen || customOpen || artUpgOpen);
  }

  _update(dt) {
    if (this.appState === 'MENU') {
      this._updateCarousel(dt);
      return;
    }
    if (this.appState === 'VICTORY_FADING') {
      this._victoryFadeTimer += dt;
      this.particles.update(dt);
      if (this._victoryFadeTimer >= this._victoryFadeDuration) {
        // PHASE 3: Stop engine & battlefield ambient audio cleanly
        this.sound.resetEngineImmediate?.();
        this.sound.stopAllReloadSounds?.();
        if (this.tank) {
          this.tank.throttle = 0;
          this.tank.speed = 0;
        }
        // PHASE 4: Resume global BGM and show Campaign Victory Screen
        this.appState = 'VICTORY';
        this.bgm.startOrResume();
        this.menuController?.showCampaignVictory(this.activeCampaignId);
      }
      return;
    }
    if (this.appState === 'GAME_OVER' || this.appState === 'VICTORY') {
      this.particles.update(dt);
      return;
    }

    const escDown = this.input.isDown('Escape');
    const escFresh = escDown && !this._escWasDown;
    this._escWasDown = escDown;

    if (this.pauseManager.isPaused) {
      if (escFresh) {
        this.togglePause();
      }
      return;
    }

    if (escFresh) {
      const artUpgModal = document.getElementById('zs-artillery-upgrade-modal');
      if (artUpgModal && !artUpgModal.classList.contains('hidden')) {
        artUpgModal.classList.add('hidden');
      } else if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL && this.zombieSurvival.buildTool) {
        this.zombieSurvival.buildTool = null;
        this.zombieSurvival.trenchDragStart = null;
        this.zombieSurvival.wireDragStart = null;
        this.zombieSurvival.mineDragStart = null;
        this._syncZombieSurvivalHUD();
      } else if (this.reinforcementMenuOpen) {
        this._closeReinforcementMenu();
      } else if (this.infantryCommand.active) {
        if (this.infantryCommand.dragBox.active) {
          this.infantryCommand.dragBox.active = false;
        } else if (this.infantryCommand.selectedSoldiers.size > 0) {
          this.infantryCommand.clearSelection();
        } else {
          this.infantryCommand.setModeActive(false);
        }
        this._syncInfantryCommandUI();
      } else if (this.gameMode === GAME_MODE.CUSTOM_BATTLE && this.customPossession.mode !== 'SPECTATOR') {
        this.releaseCustomPossession();
        this._syncDefenseHUD();
      } else if (!this.isModalOverlayOpen()) {
        this.togglePause();
        return;
      }
    }

    // Hold-to-inspect X-Ray (Y): gated during Tutorial
    const tutActive = Boolean(this.tutorial?.active);
    const effectiveInput = tutActive ? this.tutorial.getGatedInput(this.input) : this.input;
    this.inspectionMode = effectiveInput.isDown('KeyY');
    this.debugOverlay.updateInput(effectiveInput);

    // Toggle tactical minimap (M) - disabled during Tutorial
    const mDown = !tutActive && this.input.isDown('KeyM');
    if (mDown && !this._mWasDown) {
      const panel = document.getElementById('minimap-panel');
      const toggleBtn = document.getElementById('btn-minimap-toggle');
      const nextVis = !this.minimap.visible;
      this.minimap.setVisible(nextVis);
      if (panel) panel.classList.toggle('collapsed', !nextVis);
      if (toggleBtn) toggleBtn.textContent = nextVis ? '_' : '+';
    }
    this._mWasDown = mDown;

    // Toggle Reinforcement Request Menu (T) and close on ESC (Firing Range Mode only)
    const tDown = !tutActive && this.input.isDown('KeyT');
    if (tDown && !this._tWasDown && this.isCombatMode()) {
      if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL && this.zombieSurvival.buildTool) {
        this.zombieSurvival.buildTool = null;
        this.zombieSurvival.trenchDragStart = null;
        this.zombieSurvival.wireDragStart = null;
        this.zombieSurvival.mineDragStart = null;
        this._syncZombieSurvivalHUD();
      } else if (this.reinforcementMenuOpen) {
        this._closeReinforcementMenu();
      } else {
        this._openReinforcementMenu();
      }
    }
    this._tWasDown = tDown;

    // Toggle Infantry Command Mode (C) - disabled during Tutorial
    const cDown = !tutActive && this.input.isDown('KeyC');
    if (cDown && !this._cWasDown) {
      this.infantryCommand.toggleMode();
      this._syncInfantryCommandUI();
    }
    this._cWasDown = cDown;

    if (this._hudNoticeTimer > 0) {
      this._hudNoticeTimer = Math.max(0, this._hudNoticeTimer - dt);
      if (this._hudNoticeTimer === 0) this._hudNotice = '';
    }

    // Handle G-key Hold-to-Take-Position (DShK / ZiS-3) & return-to-tank while in INFANTRY_CONTROL / EMPLACEMENT_CONTROL
    if (this.controlMode === CONTROL_MODE.EMPLACEMENT_CONTROL && this._takenEmplacement && !tutActive) {
      this._emplacementPrompt = null;
      this._emplacementHoldTimer = 0;
      const emp = this._takenEmplacement.entity;
      const sol = this._takenEmplacement.soldier;
      const gDown = this.input.isDown('KeyG');
      if (!emp || emp.destroyed || !sol || !sol.alive || sol.combatCapable === false || (gDown && !this._gInfWasDown)) {
        this._leaveEmplacementPosition();
      }
      this._gInfWasDown = gDown;
    } else if (this.controlMode === CONTROL_MODE.INFANTRY_CONTROL && !tutActive) {
      const gDown = this.input.isDown('KeyG');
      const nearbyEmp = this.controlledSoldier?.combatCapable
        ? findNearbyTakeableEmplacement(this.controlledSoldier, this.heavyMGs, this.artilleryGuns, 72)
        : null;
      if (nearbyEmp) {
        if (gDown) {
          this._emplacementHoldTimer += dt;
          const progress = Math.min(1, this._emplacementHoldTimer / this._emplacementHoldDuration);
          this._emplacementPrompt = { label: nearbyEmp.label, progress };
          if (progress >= 1) {
            this._takeEmplacementPosition(nearbyEmp);
          }
        } else {
          this._emplacementHoldTimer = 0;
          this._emplacementPrompt = { label: nearbyEmp.label, progress: 0 };
        }
      } else {
        this._emplacementHoldTimer = 0;
        this._emplacementPrompt = null;
        if (this.hasPlayerTank && gDown && !this._gInfWasDown && this.controlledSoldier && this.controlledSoldier.combatCapable) {
          const res = this.tank.bailout.requestReentry(
            this.controlledCrewRole,
            this.infantry,
            {
              hullX: this.tank.x,
              hullY: this.tank.y,
              hullAngle: this.tank.angle,
              turretPivot: this.tank.getTurretPivot(),
              turretAngle: this.tank.turret.worldAngle,
            },
            this.tank.trackRepair
          );
          if (!res.ok) {
            this._hudNotice = res.reason;
            this._hudNoticeTimer = 2.0;
          }
        }
      }
      this._gInfWasDown = gDown;
    } else {
      this._gInfWasDown = false;
      this._emplacementHoldTimer = 0;
      this._emplacementPrompt = null;
    }

    const modalOpen = this.isModalOverlayOpen();
    const tankInput =
      this.controlMode === CONTROL_MODE.TANK_CONTROL && !modalOpen
        ? effectiveInput
        : NULL_INPUT;
    // Return to SPECTATOR on KeyV in CUSTOM_BATTLE, or auto-return if possessed unit dies/is destroyed
    const vDown = this.input.isDown('KeyV');
    if (vDown && !this._vWasDown && this.gameMode === GAME_MODE.CUSTOM_BATTLE) {
      this.releaseCustomPossession();
      this._syncDefenseHUD();
    }
    this._vWasDown = vDown;

    if (this.gameMode === GAME_MODE.CUSTOM_BATTLE && this.customPossession.entity) {
      const ent = this.customPossession.entity;
      const k = this.customPossession.kind;
      const deadOrDisabled =
        ent.alive === false ||
        ent.combatCapable === false ||
        ent.destroyed ||
        ent.damageSystem?.vehicleDestroyed ||
        ent.vehicleState === 'BURNT_OUT' ||
        ((k === 'ZIS3' || k === 'DSHK') && !ent.operational);
      if (deadOrDisabled) {
        this.releaseCustomPossession();
        this._syncDefenseHUD();
      }
    }

    // Camera WASD panning in Zombie Survival Mode
    if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL && !modalOpen) {
      this.camera.updateSpectator(this.input, dt, window.innerWidth, window.innerHeight);
    }

    const allEnemyAndAllied = [...this.targets, ...this.reinforcements.friendlyTanks];
    const isCombatRange = this.isCombatMode() || (this.sandbox.active && this.sandbox.combatEnabled);
    if (this.hasPlayerTank) {
      this.tank.update(dt, tankInput, allEnemyAndAllied, this.infantry, this.environment);
      this.environment.update(dt, this.tank, this.particles);
      this.environment.resolveTankCollisions(this.tank, this.particles);
      this.trackSystem.updateVehicleTracks(
        this.tank,
        dt,
        this.environment,
        45 * CONFIG.TANK.SCALE,
        15 * CONFIG.TANK.SCALE,
        isCombatRange
      );
    } else if (this.playerPanzer) {
      this.environment.update(dt, this.playerPanzer, this.particles);
    } else {
      this.environment.update(dt, null, this.particles);
      if (
        this.gameMode === GAME_MODE.CUSTOM_BATTLE &&
        this.customPossession &&
        this.customPossession.mode !== 'SPECTATOR' &&
        this.customPossession.entity
      ) {
        this.camera.update(this.customPossession.entity.x, this.customPossession.entity.y, dt);
        this.camera.clampToBounds(window.innerWidth, window.innerHeight);
      } else {
        // Exclusive free-camera pan in spectator mode (paused while any modal overlay is open)
        this.camera.updateSpectator(modalOpen ? NULL_INPUT : this.input, dt, window.innerWidth, window.innerHeight);
      }
    }
    if (isCombatRange || this.sandbox.active) {
      this.reinforcements.update(dt, {
        playerTank: this.hasPlayerTank ? this.tank : null,
        playerInput: (this.gameMode === GAME_MODE.CUSTOM_BATTLE || this.sandbox.active) && !modalOpen ? this.input : null,
        targets: this.targets,
        infantry: this.infantry,
        environment: this.environment,
        voiceSystem: this.infantryVoice,
        persistentTracks: {
          recordTankTracks: (t, stepDt, env) =>
            this.trackSystem.updateVehicleTracks(
              t,
              stepDt,
              env,
              45 * CONFIG.TANK.SCALE,
              15 * CONFIG.TANK.SCALE,
              true
            ),
        },
      });
      for (const ft of this.reinforcements.friendlyTanks) {
        this.environment.resolveTankCollisions(ft, this.particles);
      }
    }
    this._syncReinforcementUI();
    const projInfantry =
      this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL
        ? [...this.infantry, ...this.zombieSurvival.zombies.activeZombies]
        : this.infantry;
    this.projectiles.update(
      dt,
      this.targets,
      projInfantry,
      this.environment,
      this.hasPlayerTank ? this.tank : null,
      this.reinforcements.friendlyTanks
    );
    const targetCombatCtx = isCombatRange || Boolean(this.playerPanzer)
      ? {
          playerTank: this.hasPlayerTank ? this.tank : null,
          friendlyTanks: this.reinforcements.friendlyTanks,
          allTargets: this.targets,
          environment: this.environment,
          projectiles: this.projectiles,
          sound: this.sound,
          voiceSystem: this.infantryVoice,
          playerInput: (this.gameMode === GAME_MODE.CUSTOM_BATTLE || Boolean(this.playerPanzer)) && !modalOpen ? this.input : null,
        }
      : null;
    for (const target of this.targets) {
      target.update(dt, this.particles, this.infantry, targetCombatCtx);
      if (isCombatRange) {
        this.environment.resolveTankCollisions(target, this.particles);
        this.trackSystem.updateVehicleTracks(
          target,
          dt,
          this.environment,
          46 * CONFIG.TANK.SCALE,
          13 * CONFIG.TANK.SCALE,
          true
        );
      }
    }
    const mouseWorld = this.camera.screenToWorld(
      this.input.mouseScreenX,
      this.input.mouseScreenY,
      window.innerWidth,
      window.innerHeight
    );
    const infantryCmdInput =
      this.controlMode === CONTROL_MODE.INFANTRY_CONTROL && !modalOpen
        ? (this.infantryCommand.active
            ? {
                isDown: (c) => this.input.isDown(c),
                isAnyDown: (...c) => this.input.isAnyDown(...c),
                mouseLeftDown: false, // Suppress weapon firing while selecting/commanding squad
                _mouseOverHud: this.input._mouseOverHud,
              }
            : this.input)
        : null;
    const aiContext = {
      tanks: [
        ...(this.hasPlayerTank ? [this.tank] : []),
        ...this.reinforcements.friendlyTanks,
        ...this.targets,
      ],
      infantry: this.infantry,
      zombiePool: this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL ? this.zombieSurvival.zombies : null,
      zombieSurvival: this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL ? this.zombieSurvival : null,
      towerReservedTargets: this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL ? new Map() : null,
      baseAnchor: this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL
        ? { x: this.zombieSurvival.centerX, y: this.zombieSurvival.centerY }
        : null,
      baseMaxRadiusPx: this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL ? BASE_RADIUS_PX : 0,
      heavyMGs: this.heavyMGs,
      artilleryGuns: this.artilleryGuns,
      throwables: this.gameMode === GAME_MODE.CUSTOM_BATTLE ? this.throwables : null,
      customBattleMode: this.gameMode === GAME_MODE.CUSTOM_BATTLE,
      onHudNotice: (msg) => {
        if (msg) {
          this._hudNotice = msg;
          this._hudNoticeTimer = 2.2;
        }
      },
      environment: this.environment,
      projectiles: this.projectiles,
      particles: this.particles,
      sound: this.sound,
      listenerX: this.camera.x,
      listenerY: this.camera.y,
      input: infantryCmdInput,
      mouseWorld,
      combatEnabled: isCombatRange || this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL,
      voiceSystem: this.infantryVoice,
    };
    for (const soldier of this.infantry) {
      soldier.update(dt, this.particles, this.targets, aiContext);
    }
    if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL) {
      this.zombieSurvival.update(dt, {
        infantry: this.infantry,
        particles: this.particles,
        sound: this.sound,
        camera: this.camera,
      });
      this._syncZombieSurvivalHUD();
      if (this.zombieSurvival.waveState === 'GAME_OVER' && this.appState === 'PLAYING') {
        this.appState = 'GAME_OVER';
        this.sound?.stopAircraftAudio?.();
        this.hud.setGameplayHudVisible(false);
        this.menuController?.showGameOver('Tất cả lực lượng phòng thủ đã tử trận — Christmas Zombie Survival thất bại.');
      } else if (this.zombieSurvival.waveState === 'CAMPAIGN_WON' && this.appState === 'PLAYING') {
        this.appState = 'VICTORY';
        this.sound?.stopAircraftAudio?.();
        this.hud.setGameplayHudVisible(false);
        this.bgm.startOrResume();
        this.menuController?.showCampaignVictory('campaign_02');
      }
    }
    this.crewReplacement.update(dt, {
      infantry: this.infantry,
      heavyMGs: this.heavyMGs,
      artilleryGuns: this.artilleryGuns,
      environment: this.environment,
      voiceSystem: this.infantryVoice,
    });
    resolveAllInfantryCollisions(this.infantry, {
      tanks: aiContext.tanks,
      heavyMGs: this.heavyMGs,
      artilleryGuns: this.artilleryGuns,
      environment: this.environment,
    });
    const empPlayerInput =
      !modalOpen && (this.gameMode === GAME_MODE.CUSTOM_BATTLE || this.controlMode === CONTROL_MODE.EMPLACEMENT_CONTROL)
        ? this.input
        : null;
    for (const hmg of this.heavyMGs) {
      hmg.update(dt, {
        infantry: this.infantry,
        tanks: [
          ...(this.hasPlayerTank ? [this.tank] : []),
          ...this.reinforcements.friendlyTanks,
          ...this.targets,
        ],
        environment: this.environment,
        projectiles: this.projectiles,
        particles: this.particles,
        sound: this.sound,
        listenerX: this.camera.x,
        listenerY: this.camera.y,
        playerInput: empPlayerInput,
      });
    }
    for (const gun of this.artilleryGuns) {
      gun.update(dt, {
        infantry: this.infantry,
        tanks: [
          ...(this.hasPlayerTank ? [this.tank] : []),
          ...this.reinforcements.friendlyTanks,
          ...this.targets,
        ],
        environment: this.environment,
        projectiles: this.projectiles,
        particles: this.particles,
        sound: this.sound,
        listenerX: this.camera.x,
        listenerY: this.camera.y,
        playerInput: empPlayerInput,
      });
    }
    if (this.gameMode === GAME_MODE.CUSTOM_BATTLE) {
      this.throwables.update(dt, {
        infantry: this.infantry,
        tanks: [
          ...(this.hasPlayerTank ? [this.tank] : []),
          ...this.reinforcements.friendlyTanks,
          ...this.targets,
        ],
        heavyMGs: this.heavyMGs,
        artilleryGuns: this.artilleryGuns,
        environment: this.environment,
        friendlyFireEnabled: this.projectiles.friendlyFireEnabled,
      });
    }
    this._syncDefenseHUD();
    this.infantryCommand.update(dt, {
      environment: this.environment,
      tanks: [this.tank, ...this.reinforcements.friendlyTanks, ...this.targets],
    });
    this._syncInfantryCommandUI();
    this.infantryVoice.update(dt, this.infantry, this.environment, this.camera.x, this.camera.y);
    this.particles.update(dt);
    if (isCombatRange && Math.random() < dt * 2.2) {
      const dx = this.camera.x + (Math.random() - 0.5) * 900;
      const dy = this.camera.y + (Math.random() - 0.5) * 650;
      this.particles.spawnAmbientDust(dx, dy);
    }
    this.minimap.updateVisibility(dt, {
      environment: this.environment,
      playerTank: this.tank,
      friendlyTanks: this.reinforcements.friendlyTanks,
      targets: this.targets,
      infantry: this.infantry,
    });

    // If controlled soldier is wounded/incapacitated or KIA, immediately disable infantry controls & return to T-34-85 if operational
    if (this.controlMode === CONTROL_MODE.INFANTRY_CONTROL && this.controlledSoldier && !this.controlledSoldier.combatCapable) {
      this.controlledSoldier.isPlayerControlled = false;
      this.controlledSoldier._playerVx = 0;
      this.controlledSoldier._playerVy = 0;
      const tankOperational = !this.tank.damageSystem.vehicleDestroyed && !this.tank.damageSystem.vehicleAbandoned;
      if (tankOperational) {
        this.controlMode = CONTROL_MODE.TANK_CONTROL;
        this.controlledSoldier = null;
        this.controlledCrewRole = null;
      }
    }

    if (this.hasPlayerTank && this.gameMode !== GAME_MODE.CUSTOM_BATTLE) {
      if (this.controlMode === CONTROL_MODE.EMPLACEMENT_CONTROL && this._takenEmplacement?.entity) {
        this.camera.update(this._takenEmplacement.entity.x, this._takenEmplacement.entity.y, dt);
      } else if (this.controlMode === CONTROL_MODE.INFANTRY_CONTROL && this.controlledSoldier) {
        this.camera.update(this.controlledSoldier.x, this.controlledSoldier.y, dt);
      } else {
        this.camera.update(this.tank.x, this.tank.y, dt);
      }
    } else if (this.playerPanzer) {
      this.camera.update(this.playerPanzer.x, this.playerPanzer.y, dt);
    }
    const activeHudTank =
      this.gameMode === GAME_MODE.CUSTOM_BATTLE &&
      this.customPossession.kind === 'T34_85' &&
      this.customPossession.entity
        ? this.customPossession.entity
        : this.tank;
    this.hud.update(activeHudTank, CONFIG.WORLD.CELL_SIZE, this.inspectionMode, {
      gameMode: this.gameMode,
      customPossession: this.customPossession,
      playerPanzer: this.playerPanzer,
      controlMode: this.controlMode,
      controlledSoldier: this.controlledSoldier,
      controlledCrewRole: this.controlledCrewRole,
      takenEmplacement: this._takenEmplacement,
      emplacementPrompt: this._emplacementPrompt,
      notice: this._hudNotice,
    });

    // Interactive Tutorial progression & completion check
    if (this.tutorial?.active && this.appState === 'PLAYING') {
      this.tutorial.update(dt, this.tank, this.input, {
        targets: this.targets,
        infantry: this.infantry,
        inspectionMode: this.inspectionMode,
      });
      this.hud.updateTutorialHud(this.tutorial.getHudSnapshot(this.tank));
      if (this.tutorial.currentStep.id === 'STEP_13_COMPLETION') {
        this.appState = 'VICTORY';
        this.hud.updateTutorialHud(null);
        this.hud.setGameplayHudVisible(false);
        this.menuController?.showScreen(MENU_SCREEN.TUTORIAL_COMPLETION);
        return;
      }
    }

    // Campaign Win / Loss Evaluation
    if (this.activeCampaignId && this.appState === 'PLAYING') {
      const playerDead = Boolean(
        this.tank?.damageSystem?.vehicleDestroyed ||
        this.tank?.vehicleState === 'BURNT_OUT' ||
        this.tank?.damageSystem?.vehicleAbandoned
      );
      if (playerDead) {
        this.appState = 'GAME_OVER';
        this.hud.setGameplayHudVisible(false);
        this.menuController?.showGameOver(
          this.tank?.damageSystem?.vehicleAbandoned
            ? 'Kíp lái đã rời bỏ xe tăng T-34-85 — Nhiệm vụ thất bại.'
            : 'Xe tăng T-34-85 đã bị tiêu diệt — Nhiệm vụ thất bại.'
        );
        return;
      }
      const aliveEnemyTanks = this.targets.filter(
        (t) => t && t.faction !== 'soviet' && !t.destroyed && !t.damageSystem?.vehicleDestroyed && t.vehicleState !== 'BURNT_OUT'
      ).length;
      const aliveEnemyInf = this.infantry.filter(
        (s) => s && s.alive && s.faction !== 'soviet'
      ).length;
      if (aliveEnemyTanks === 0 && aliveEnemyInf === 0) {
        // PHASE 1 & 2: Lock gameplay input, stop mission progression, fade screen to black over 2000ms
        this.menuState.completeCampaign(this.activeCampaignId);
        this.appState = 'VICTORY_FADING';
        this._victoryFadeTimer = 0;
        this.input.keysDown.clear();
        this.input.mouseLeftDown = false;
        this.hud.setGameplayHudVisible(false);
        this._setVictoryCurtain(true);
      }
    }
  }

  _render() {
    const ctx = this.ctx;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Outer void outside the 3x3 proving ground
    ctx.fillStyle = '#0d0d0e';
    ctx.fillRect(0, 0, vw, vh);

    // Apply camera transform
    this.camera.applyTransform(ctx, vw, vh);

    const isFiringRange = this.isCombatMode() || (this.gameMode === GAME_MODE.SIMULATION && this.environment.firingRangePreset !== 'simulation');
    const lighting = isFiringRange ? this.environment.lighting : null;
    const vm = this.perf.preset.viewMargin;
    const viewBounds = this._viewBounds || (this._viewBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 });
    viewBounds.minX = this.camera.x - vw * vm;
    viewBounds.maxX = this.camera.x + vw * vm;
    viewBounds.minY = this.camera.y - vh * vm;
    viewBounds.maxY = this.camera.y + vh * vm;

    // 1. Grid (Simulation), Zombie Survival Battlefield, or Natural Terrain + Craters
    if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL) {
      const mw = this.camera.screenToWorld(this.input.mouseScreenX, this.input.mouseScreenY, vw, vh);
      this.zombieSurvival.renderWorld(ctx, viewBounds, mw, this.infantry);
    } else if (isFiringRange) {
      this.environment.renderTerrain(ctx);
      this.environment.renderGroundZones(ctx, viewBounds);
    } else {
      this._renderGridWorld(ctx, viewBounds);
      this.environment.renderGroundZones(ctx);
    }

    // 2. Persistent spatial-chunk track impressions, ground decals & low vegetation below vehicles
    this.trackSystem.render(ctx, viewBounds, isFiringRange);
    this.particles.renderTrackMarks(ctx, viewBounds);
    this.particles.renderBloodMarks(ctx, viewBounds);
    if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) {
      this.environment.renderLowVegetation(ctx, this.tank, viewBounds);
    }

    // 3. Subtle aim line from 85mm muzzle (only when player tank exists)
    if (this.hasPlayerTank) {
      this._renderAimSightLine(ctx);
    }

    // 3b. Neutralized infantry on ground (under vehicles)
    for (const s of this.infantry) {
      if (s.state === SOLDIER_STATE.DEAD) {
        if (
          s.x + 40 < viewBounds.minX ||
          s.x - 40 > viewBounds.maxX ||
          s.y + 40 < viewBounds.minY ||
          s.y - 40 > viewBounds.maxY
        ) {
          continue;
        }
        s.renderRifle(ctx);
        s.render(ctx, lighting);
      }
    }

    // 4. Target Vehicles (Panzer III) & Projectiles
    for (const target of this.targets) {
      target.render(
        ctx,
        this.sprites.panzer3,
        this.inspectionMode,
        this.sprites.panzer3Hull,
        this.sprites.panzer3Turret,
        lighting
      );
    }
    // Selection rings & attack objective marker beneath living infantry
    this.infantryCommand.renderWorld(ctx);

    // Fixed 12.7mm DShK heavy machine-gun emplacements & ZiS-3 76.2mm field gun
    for (const hmg of this.heavyMGs) {
      hmg.render(ctx);
    }
    for (const gun of this.artilleryGuns) {
      gun.render(ctx);
    }

    // Living, falling & ragdoll infantry around Panzer III
    for (const s of this.infantry) {
      if (s.state !== SOLDIER_STATE.DEAD) {
        if (
          s.x + 40 < viewBounds.minX ||
          s.x - 40 > viewBounds.maxX ||
          s.y + 40 < viewBounds.minY ||
          s.y - 40 > viewBounds.maxY
        ) {
          continue;
        }
        s.renderRifle(ctx);
        s.render(ctx, lighting);
      }
    }
    this.projectiles.render(ctx);
    if (this.gameMode === GAME_MODE.CUSTOM_BATTLE) {
      this.throwables.render(ctx);
      if (this.customPossession?.entity) {
        const ent = this.customPossession.entity;
        const r = this.customPossession.kind === 'INFANTRY' ? 18 : (this.customPossession.kind === 'DSHK' ? 26 : (this.customPossession.kind === 'ZIS3' ? 32 : 70));
        ctx.save();
        ctx.strokeStyle = 'rgba(137, 224, 108, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(ent.x, ent.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Friendly Reinforcement Tanks & Player T-34-85 Tank
    this.reinforcements.renderFriendlyTanks(ctx, this.sprites, this.inspectionMode, lighting);
    if (this.hasPlayerTank) {
      this.tank.render(ctx, this.sprites, this.inspectionMode, lighting);
    }
    if (this.tutorial?.active && this.appState === 'PLAYING') {
      this.tutorial.renderWorld(ctx, this.tank);
    }

    // 5. Overhead dugout roofs, tall standing vegetation & canopies (above vehicles/infantry) + 6. Effects
    if (this.gameMode !== GAME_MODE.ZOMBIE_SURVIVAL) {
      this.environment.renderOverhead(ctx, viewBounds);
      this.environment.renderTallVegetation(ctx, this.tank, viewBounds);
    }
    this.particles.render(ctx, viewBounds);
    this.particles.renderSmokeClouds(ctx, viewBounds);
    this.infantryVoice.renderCallouts(ctx);

    // Subtle aiming reticle at world mouse position during INFANTRY_CONTROL
    if (
      this.controlMode === CONTROL_MODE.INFANTRY_CONTROL &&
      this.controlledSoldier &&
      this.controlledSoldier.combatCapable &&
      !this.input._mouseOverHud
    ) {
      const mw = this.camera.screenToWorld(this.input.mouseScreenX, this.input.mouseScreenY, vw, vh);
      const s = this.controlledSoldier;
      const ready = s.magAmmo > 0 && s.aiState !== 'CYCLING_BOLT' && s.aiState !== 'RELOADING';
      ctx.save();
      ctx.strokeStyle = ready ? 'rgba(169, 204, 137, 0.85)' : 'rgba(240, 180, 67, 0.85)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(mw.x, mw.y, 9, 0, Math.PI * 2);
      ctx.moveTo(mw.x - 14, mw.y);
      ctx.lineTo(mw.x - 5, mw.y);
      ctx.moveTo(mw.x + 5, mw.y);
      ctx.lineTo(mw.x + 14, mw.y);
      ctx.moveTo(mw.x, mw.y - 14);
      ctx.lineTo(mw.x, mw.y - 5);
      ctx.moveTo(mw.x, mw.y + 5);
      ctx.lineTo(mw.x, mw.y + 14);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    if (this.tutorial?.active && this.appState === 'PLAYING') {
      this.tutorial.renderScreenOverlay(ctx, this.dpr, vw, vh, this.camera);
    }

    // 7. Atmospheric color grading & subtle distance haze (Firing Range Mode only)
    if (isFiringRange && lighting && !this.nightMode) {
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.fillStyle = lighting.tint;
      ctx.fillRect(0, 0, vw, vh);
      const vg = ctx.createRadialGradient(
        vw * 0.5,
        vh * 0.5,
        Math.min(vw, vh) * 0.36,
        vw * 0.5,
        vh * 0.5,
        Math.hypot(vw, vh) * 0.62
      );
      vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vg.addColorStop(1, `rgba(18, 22, 16, ${lighting.hazeAlpha.toFixed(2)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, vw, vh);
      ctx.restore();
    }

    // 8. Screen-space Night Combat darkness/headlights & localized optics damage overlays
    if (this.nightMode) {
      this._renderNightLighting(ctx, vw, vh);
    }
    this._renderOpticsEffects(ctx, vw, vh);

    this.minimap.render({
      environment: this.environment,
      playerTank: this.hasPlayerTank ? this.tank : null,
      friendlyTanks: this.reinforcements.friendlyTanks,
      controlledSoldier: this.controlMode === CONTROL_MODE.INFANTRY_CONTROL ? this.controlledSoldier : null,
      targets: this.targets,
      infantry: this.infantry,
      zombieSurvival: this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL ? this.zombieSurvival : null,
      camera: this.camera,
      viewportWidth: vw,
      viewportHeight: vh,
    });

    if (this.gameMode === GAME_MODE.ZOMBIE_SURVIVAL) {
      this.zombieSurvival.renderScreenWeather(ctx, this.dpr, vw, vh);
    }
    this.infantryCommand.renderScreenOverlay(
      ctx,
      this.dpr,
      vw,
      vh,
      this.input.mouseScreenX,
      this.input.mouseScreenY
    );
  }

  _renderGridWorld(ctx, view = null) {
    const cols = CONFIG.WORLD.GRID_COLS;
    const rows = CONFIG.WORLD.GRID_ROWS;
    const cell = CONFIG.WORLD.CELL_SIZE;
    const sub = CONFIG.WORLD.SUBGRID_STEP;
    const totalW = CONFIG.WORLD.WIDTH;
    const totalH = CONFIG.WORLD.HEIGHT;
    const colLabels = ['A', 'B', 'C'];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cell;
        const y = r * cell;
        if (view && (x + cell < view.minX || x > view.maxX || y + cell < view.minY || y > view.maxY)) continue;
        const isDark = (r + c) % 2 === 1;

        // High-contrast monochrome cell fill
        ctx.fillStyle = isDark ? '#18181a' : '#f0f0ec';
        ctx.fillRect(x, y, cell, cell);

        // Fine technical coordinate sub-grid
        ctx.strokeStyle = isDark
          ? 'rgba(255, 255, 255, 0.08)'
          : 'rgba(0, 0, 0, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let sx = sub; sx < cell; sx += sub) {
          ctx.moveTo(x + sx, y);
          ctx.lineTo(x + sx, y + cell);
        }
        for (let sy = sub; sy < cell; sy += sub) {
          ctx.moveTo(x, y + sy);
          ctx.lineTo(x + cell, y + sy);
        }
        ctx.stroke();

        // Center crosshairs in each cell
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        ctx.strokeStyle = isDark
          ? 'rgba(255, 255, 255, 0.18)'
          : 'rgba(0, 0, 0, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx - 24, cy);
        ctx.lineTo(cx + 24, cy);
        ctx.moveTo(cx, cy - 24);
        ctx.lineTo(cx, cy + 24);
        ctx.stroke();

        // Sector label
        ctx.fillStyle = isDark
          ? 'rgba(255, 255, 255, 0.22)'
          : 'rgba(0, 0, 0, 0.22)';
        ctx.font = '700 28px "JetBrains Mono", "SF Mono", monospace';
        ctx.fillText(`${colLabels[c]}${r + 1}`, x + 28, y + 48);
      }
    }

    // Crisp 3x3 cell divider lines
    ctx.strokeStyle = '#6e6e6a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let c = 1; c < cols; c++) {
      ctx.moveTo(c * cell, 0);
      ctx.lineTo(c * cell, totalH);
    }
    for (let r = 1; r < rows; r++) {
      ctx.moveTo(0, r * cell);
      ctx.lineTo(totalW, r * cell);
    }
    ctx.stroke();

    // Outer proving ground perimeter frame
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, totalW, totalH);
  }

  _renderAimSightLine(ctx) {
    const ds = this.tank.damageSystem;
    const gunOpt = ds ? ds.getState('GUNNER_OPTICS') : MODULE_STATE.NORMAL;
    const gunnerDead = ds ? ds.getState('GUNNER') === MODULE_STATE.DESTROYED : false;
    if (gunnerDead || gunOpt === MODULE_STATE.DESTROYED) return;

    const pivot = this.tank.getTurretPivot();
    const muzzle = this.tank.turret.getMainGunMuzzle(pivot);
    const angle = this.tank.turret.worldAngle;
    const len = gunOpt === MODULE_STATE.NORMAL ? 320 : 150;

    ctx.save();
    ctx.strokeStyle = gunOpt === MODULE_STATE.NORMAL
      ? 'rgba(130, 175, 95, 0.35)'
      : 'rgba(220, 155, 65, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(muzzle.x, muzzle.y);
    ctx.lineTo(muzzle.x + Math.cos(angle) * len, muzzle.y + Math.sin(angle) * len);
    ctx.stroke();
    ctx.restore();
  }

  _renderNightLighting(ctx, vw, vh) {
    if (this._lightCanvas.width !== vw || this._lightCanvas.height !== vh) {
      this._lightCanvas.width = vw;
      this._lightCanvas.height = vh;
    }
    const lctx = this._lightCtx;
    const ds = this.tank.damageSystem;
    const cmdrBad = ds && (ds.getState('COMMANDER_OPTICS') === MODULE_STATE.DESTROYED || ds.getState('COMMANDER') === MODULE_STATE.DESTROYED);
    const drvVisBad = ds && ds.getState('DRIVER_VISION') === MODULE_STATE.DESTROYED;

    lctx.save();
    lctx.clearRect(0, 0, vw, vh);
    lctx.fillStyle = cmdrBad ? 'rgba(4, 7, 14, 0.90)' : 'rgba(6, 10, 18, 0.82)';
    lctx.fillRect(0, 0, vw, vh);

    // Cut out light cones in world space
    lctx.translate(
      Math.round(vw / 2 - this.camera.x + this.camera.shakeOffsetX),
      Math.round(vh / 2 - this.camera.y + this.camera.shakeOffsetY)
    );
    lctx.globalCompositeOperation = 'destination-out';

    // Ambient close-range visibility around T-34-85
    const ambR = cmdrBad ? 120 : 175;
    const ambGrad = lctx.createRadialGradient(this.tank.x, this.tank.y, 20, this.tank.x, this.tank.y, ambR);
    ambGrad.addColorStop(0, 'rgba(0,0,0,0.92)');
    ambGrad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = ambGrad;
    lctx.beginPath();
    lctx.arc(this.tank.x, this.tank.y, ambR, 0, Math.PI * 2);
    lctx.fill();

    // Forward hull headlights cone (when tank is not destroyed)
    if (!ds || !ds.vehicleDestroyed) {
      const cos = Math.cos(this.tank.angle);
      const sin = Math.sin(this.tank.angle);
      const hx = this.tank.x + cos * 68;
      const hy = this.tank.y + sin * 68;
      const beamLen = drvVisBad ? 220 : 380;
      const beamGrad = lctx.createRadialGradient(hx, hy, 10, hx, hy, beamLen);
      beamGrad.addColorStop(0, drvVisBad ? 'rgba(0,0,0,0.75)' : 'rgba(0,0,0,0.95)');
      beamGrad.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = beamGrad;
      lctx.beginPath();
      lctx.moveTo(hx, hy);
      lctx.arc(hx, hy, beamLen, this.tank.angle - 0.38, this.tank.angle + 0.38);
      lctx.closePath();
      lctx.fill();
    }

    // Muzzle flash / explosion illumination
    if (this.tank.turret.mainGun.recoilOffset > 1.5 || this.tank.turret.coaxMG.isFiring || this.tank.hullMG.isFiring) {
      const pivot = this.tank.getTurretPivot();
      const m = this.tank.turret.getMainGunMuzzle(pivot);
      const flashR = this.tank.turret.mainGun.recoilOffset > 1.5 ? 240 : 140;
      const fg = lctx.createRadialGradient(m.x, m.y, 10, m.x, m.y, flashR);
      fg.addColorStop(0, 'rgba(0,0,0,0.95)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = fg;
      lctx.beginPath();
      lctx.arc(m.x, m.y, flashR, 0, Math.PI * 2);
      lctx.fill();
    }

    lctx.restore();

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.drawImage(this._lightCanvas, 0, 0);
    ctx.restore();
  }

  _renderOpticsEffects(ctx, vw, vh) {
    const ds = this.tank.damageSystem;
    if (!ds) return;
    const gunOpt = ds.getState('GUNNER_OPTICS');
    const drvVis = ds.getState('DRIVER_VISION');
    const cmdOpt = ds.getState('COMMANDER_OPTICS');

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Localized cracked sight indicator near center when Gunner Optics damaged (never darkens whole screen)
    if (gunOpt !== MODULE_STATE.NORMAL) {
      const cx = vw / 2;
      const cy = vh / 2;
      ctx.strokeStyle = gunOpt === MODULE_STATE.DESTROYED ? 'rgba(255, 110, 90, 0.45)' : 'rgba(255, 200, 100, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 48, 0, Math.PI * 2);
      ctx.moveTo(cx - 32, cy - 28);
      ctx.lineTo(cx + 12, cy + 16);
      ctx.moveTo(cx + 26, cy - 22);
      ctx.lineTo(cx - 14, cy + 26);
      ctx.stroke();
    }

    // Localized driver periscope scratch strip at top-center edge
    if (drvVis !== MODULE_STATE.NORMAL) {
      ctx.fillStyle = drvVis === MODULE_STATE.DESTROYED ? 'rgba(30, 20, 18, 0.24)' : 'rgba(40, 35, 25, 0.14)';
      ctx.fillRect(vw * 0.32, 0, vw * 0.36, 26);
    }

    // Subtle peripheral vignette when Commander Cupola damaged
    if (cmdOpt !== MODULE_STATE.NORMAL) {
      const g = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.34, vw / 2, vh / 2, Math.max(vw, vh) * 0.68);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, cmdOpt === MODULE_STATE.DESTROYED ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, vw, vh);
    }

    ctx.restore();
  }
}
