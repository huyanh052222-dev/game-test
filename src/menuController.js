/**
 * Menu UI Controller for WWII Soviet PC Game Interface.
 * Handles Main Menu, Intro Carousel UI, Campaign flow, Simulation flow,
 * Settings, About, Game Over, and Campaign Victory screens.
 */
import { isChristmasSeason } from './config.js';
import {
  MENU_SCREEN,
  CAMPAIGN_FACTIONS,
  SIMULATION_FACTIONS,
  VEHICLES_BY_FACTION,
  CAMPAIGN_MISSIONS,
} from './menuState.js?v=26';

export function getNewYearCelebrationState(now = new Date()) {
  const month = now.getMonth(); // 0 = Jan
  const day = now.getDate();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const isFirstTenDaysOfJan = month === 0 && day >= 1 && day <= 10;
  const after0001OnJan1 = day > 1 || hours > 0 || minutes >= 1;
  const active = isFirstTenDaysOfJan && after0001OnJan1;
  const displayYear = month === 0 ? now.getFullYear() : now.getFullYear() + 1;
  return { active, displayYear };
}

const VERSION_CHANGELOG = [
  {
    ver: '1.1.4ab.hpny',
    latest: true,
    items: [
      'Chúc mừng năm mới!',
      'Hiệu ứng pháo hoa mừng năm mới chạy nền ở chân trang Menu liên tục trong 10 ngày đầu tiên của tháng 1 hằng năm (từ 00:01 ngày 01/01 đến hết 10/01), kèm hiển thị năm mới ở góc trái và "Happy new year!" ở góc phải.',
    ],
  },
  {
    ver: '1.1.4ab',
    items: [
      'Những người bạn điên rồ của Giáng Sinh từ đâu ra thế?',
      'Lính Noel RPG-7 kẹo gậy thêm 5% cơ hội lôi bộ đàm gọi "Ho Ho Ho!" triệu hồi đàn 5 tuần lộc bay rối loạn vòng cung thả hộp quà bom nổ 10m sát thương gấp 3 lần pháo binh, hố bom 3x/2x kèm khói mù và vệt vàng RPG-7.',
    ],
  },
  {
    ver: '1.1.4a',
    items: [
      'Ho Ho Ho!',
      'Chế độ Zombie Giáng Sinh (từ Wave 2+): 5% cơ hội xuất hiện Siêu chiến binh Noel vác pháo kẹo gậy RPG-7 bắn kẹo hào quang vàng (tầm 500m, chính xác 100%, nổ lan ngang pháo binh mỗi 4s, đạn vô hạn, 600 HP).',
    ],
  },
  {
    ver: '1.1.3f',
    items: ['Điều chỉnh lại sức mạnh hoả lực, cân bằng lại game mode và điều chỉnh số đạn dự trữ của lính được thăng cấp (+35%).'],
  },
  {
    ver: '1.1.3be',
    items: [
      'Điều chỉnh lại cân bằng game mode, xuất hiện loại mìn chống zombie!',
      'Tinh chỉnh lại giao diện mới cho game mode, phát triển mini map trở nên thuận tiện sử dụng hơn bao giờ hết.',
    ],
  },
  {
    ver: '1.1.3ba',
    items: ['Điều chỉnh cân bằng game mode.'],
  },
  {
    ver: '1.1.3b',
    items: ['Phát triển thêm các loại zombie mới và các loại hỗ trợ mới, game mode đã không còn dễ!'],
  },
  {
    ver: '1.1.3ad',
    items: ['Phát triển lại giao diện game mode và giao diện menu mới tinh gọn hơn!'],
  },
  {
    ver: '1.1.3ac',
    items: ['Phát triển pháo binh hỗ trợ, máy bay, tiếp tế, binh lính mới!'],
  },
  {
    ver: '1.1.3ab',
    items: ['Phát triển cơ chế chiến hào, hành vi, tháp canh và nhiều hơn thế!'],
  },
  {
    ver: '1.1.3a',
    items: ['Chúc mừng giáng sinh với chế độ chơi Zombie!'],
  },
  {
    ver: '1.1.2ba',
    items: ['Cải thiện chất lượng môi trường, đổi tên game mới!'],
  },
  {
    ver: '1.1.2b',
    items: ['Cải thiện đồ hoạ trở nên chân thật hơn, chiến trường khói lửa hơn.'],
  },
  {
    ver: '1.1.2af',
    items: ['Phát triển cơ chế tác chiến của mô phỏng, cơ chế thay nhau sử dụng vũ khí.'],
  },
  {
    ver: '1.1.2ae',
    items: ['Phát triển phòng mô phỏng với nhiều loại môi trường, trường hợp khác nhau.'],
  },
  {
    ver: '1.1.2ad',
    items: ['Phát triển súng máy Dhsk 12 ly 7, pháo binh.'],
  },
  {
    ver: '1.1.2ac',
    items: ['Phát triển cơ chế điều khiển lính.'],
  },
  {
    ver: '1.1.2ab',
    items: ['Tạo loại chế độ game mới với tử thủ chiến hào với sự tấn công của phe Đức.'],
  },
  {
    ver: '1.1.2a',
    items: ['Tạo cơ chế gọi đồng minh bao gồm tăng và nhóm binh lính.'],
  },
  {
    ver: '1.1.1db',
    items: ['Phát triển binh lính Liên Xô với Morsin!'],
  },
  {
    ver: '1.1.1da',
    items: ['Phát triển hành vi của binh lính được chi tiết hơn, nói chuyện với nhau!'],
  },
  {
    ver: '1.1.1d',
    items: [
      'Phát triển hành vi của binh lính đã biết trốn sau xe đồng minh, bắn trả về phe địch.',
      'Cơ chế nổ tung binh lính, hoạt ảnh của binh lính và xe tăng, đồ hoạ được nâng cấp.',
    ],
  },
  {
    ver: '1.1.1c',
    items: [
      'Phát triển map mới, map môi trường demo, chiến hào cơ bản.',
      'Cơ chế loại đạn HE, đạn pháo tương tác với chiến hào, cơ chế nảy đạn.',
    ],
  },
  {
    ver: '1.1.1b',
    items: [
      'Xuất hiện xe tăng Panzer III và binh lính Đức.',
      'Điều chỉnh lại cơ chế xích và tốc độ xe tăng theo số máy, cơ chế mô đun trên xe tăng, âm thanh xe tăng chân thật hơn.',
    ],
  },
  {
    ver: '1.1.1a',
    items: ['Deploy lần đầu tiên với chế độ T-34-85, điều khiển cơ bản, các loại đạn pháo, súng máy trên xe tăng.'],
  },
];

export class MenuController {
  constructor(menuState, callbacks = {}) {
    this.state = menuState;
    this.callbacks = callbacks;
    this._settingsReturnScreen = MENU_SCREEN.MAIN_MENU;

    this.root = document.getElementById('game-menu-root');
    this.fadeEl = document.getElementById('menu-carousel-fade');
    this.carouselLabelEl = document.getElementById('menu-carousel-label');
    this.carouselBadgeEl = document.getElementById('menu-carousel-badge');
    this.contentEl = document.getElementById('menu-screen-content');
    this._nyAnimId = null;
    this._nyRockets = [];
    this._nySparks = [];
    this._nySpawnTimer = 0;

    this._bindEvents();
    this.render();
    this._syncNewYearFireworks();
  }

  _bindEvents() {
    if (!this.contentEl) return;
    this.contentEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn || btn.disabled || btn.dataset.locked === 'true') return;
      const action = btn.dataset.action;
      const value = btn.dataset.value || '';

      switch (action) {
        case 'goto':
          if (value === MENU_SCREEN.SETTINGS) {
            this._settingsReturnScreen = MENU_SCREEN.MAIN_MENU;
          }
          this.showScreen(value);
          break;
        case 'pause-resume':
          this.callbacks.onPauseResume?.();
          break;
        case 'pause-back-campaign':
          this.callbacks.onPauseBackToCampaign?.();
          break;
        case 'pause-settings':
          this._settingsReturnScreen = MENU_SCREEN.PAUSE;
          this.callbacks.onPauseOpenSettings?.();
          this.showScreen(MENU_SCREEN.SETTINGS);
          break;
        case 'pause-confirm-main':
          this.callbacks.onPauseOpenConfirmMain?.();
          this.showScreen(MENU_SCREEN.PAUSE_CONFIRM_MAIN);
          break;
        case 'pause-cancel-main':
          this.callbacks.onPauseCancelConfirmMain?.();
          this.showScreen(MENU_SCREEN.PAUSE);
          break;
        case 'pause-exit-main':
          this.callbacks.onPauseConfirmExitMain?.();
          break;
        case 'select-campaign-faction':
          if (value !== 'ussr') return;
          this.state.campaignSelection.faction = value;
          this.showScreen(MENU_SCREEN.CAMPAIGN_VEHICLE);
          break;
        case 'select-campaign-vehicle':
          if (value !== 't34_85') return;
          this.state.campaignSelection.vehicle = value;
          this.showScreen(MENU_SCREEN.CAMPAIGN_SELECT);
          break;
        case 'launch-campaign':
          if (!this.state.isCampaignUnlocked(value)) return;
          this.state.campaignSelection.missionId = value;
          this.hide();
          this.callbacks.onStartCampaign?.(value);
          break;
        case 'start-tutorial':
          this.hide();
          this.callbacks.onStartTutorial?.();
          break;
        case 'select-sim-faction':
          this.state.simulationSelection.faction = value;
          this.showScreen(MENU_SCREEN.SIMULATION_VEHICLE);
          break;
        case 'select-sim-vehicle':
          this.state.simulationSelection.vehicle = value;
          this.hide();
          this.callbacks.onStartSimulation?.({
            faction: this.state.simulationSelection.faction,
            vehicleId: value,
            map: this.state.simulationSelection.map || 'simulation',
          });
          break;
        case 'select-sim-map':
          this.state.simulationSelection.map = value;
          this.render();
          break;
        case 'open-custom-battle':
          this.hide();
          this.callbacks.onOpenCustomBattle?.();
          break;
        case 'start-zombie-survival':
          this.hide();
          this.callbacks.onStartZombieSurvival?.();
          break;
        case 'retry-campaign':
          this.hide();
          if (typeof document !== 'undefined') document.activeElement?.blur?.();
          if (typeof this.callbacks.onRetry === 'function') {
            this.callbacks.onRetry();
          } else if (this.state.campaignSelection.missionId) {
            this.callbacks.onStartCampaign?.(this.state.campaignSelection.missionId);
          }
          break;
        case 'return-main-menu':
          this.callbacks.onReturnToMainMenu?.();
          this.showScreen(MENU_SCREEN.MAIN_MENU);
          break;
        case 'return-campaign-select':
          this.callbacks.onReturnToMainMenu?.();
          this.showScreen(MENU_SCREEN.CAMPAIGN_SELECT);
          break;
        case 'toggle-menu-audio':
          this.callbacks.onToggleAudio?.();
          this.render();
          break;
        case 'cycle-quality':
          this.callbacks.onCycleQuality?.();
          this.render();
          break;
        case 'set-quality':
          this.callbacks.onSetQuality?.(value);
          this.render();
          break;
        case 'set-settings-tab':
          this._settingsTab = value || 'general';
          this.render();
          break;
        case 'toggle-menu-bgm':
          this.callbacks.onToggleBgm?.();
          this.render();
          break;
        case 'toggle-menu-ff':
          this.callbacks.onToggleFriendlyFire?.();
          this.render();
          break;
        case 'toggle-menu-night':
          this.callbacks.onToggleNightMode?.();
          this.render();
          break;
        case 'reset-campaign-progress':
          this.state.resetProgress();
          this.render();
          break;
        case 'open-changelog':
          this._openChangelogModal();
          break;
        default:
          break;
      }
    });

    this.contentEl.addEventListener('input', (e) => {
      const bgmSlider = e.target.closest('input[data-bgm-volume]');
      if (bgmSlider) {
        const val = Number(bgmSlider.value);
        this.callbacks.onSetBgmVolume?.(val);
        const valEl = this.contentEl.querySelector('[data-bgm-val]');
        if (valEl) valEl.textContent = `${val}%`;
        return;
      }
      const slider = e.target.closest('input[data-audio-channel]');
      if (!slider) return;
      const ch = slider.dataset.audioChannel;
      const val = Number(slider.value);
      this.callbacks.onSetAudioVolume?.(ch, val);
      const valEl = this.contentEl.querySelector(`[data-audio-val="${ch}"]`);
      if (valEl) valEl.textContent = `${val}%`;
    });
  }

  setCarouselInfo(title, fading = false) {
    if (this.carouselLabelEl && title) {
      this.carouselLabelEl.textContent = title;
    }
    if (this.fadeEl) {
      this.fadeEl.classList.toggle('active', Boolean(fading));
    }
  }

  showScreen(screen) {
    this.state.screen = screen;
    if (this.root) {
      this.root.classList.remove('hidden', 'mode-gameover', 'mode-victory', 'mode-pause');
      if (screen === MENU_SCREEN.GAME_OVER) {
        this.root.classList.add('mode-gameover');
      } else if (screen === MENU_SCREEN.CAMPAIGN_VICTORY || screen === MENU_SCREEN.TUTORIAL_COMPLETION) {
        this.root.classList.add('mode-victory');
      } else if (screen === MENU_SCREEN.PAUSE || screen === MENU_SCREEN.PAUSE_CONFIRM_MAIN || (screen === MENU_SCREEN.SETTINGS && this._settingsReturnScreen === MENU_SCREEN.PAUSE)) {
        this.root.classList.add('mode-pause');
      }
    }
    if (this.carouselBadgeEl) {
      const hideBadge =
        screen === MENU_SCREEN.ABOUT ||
        screen === MENU_SCREEN.PAUSE ||
        screen === MENU_SCREEN.PAUSE_CONFIRM_MAIN ||
        screen === MENU_SCREEN.GAME_OVER ||
        screen === MENU_SCREEN.CAMPAIGN_VICTORY ||
        screen === MENU_SCREEN.TUTORIAL_COMPLETION ||
        (screen === MENU_SCREEN.SETTINGS && this._settingsReturnScreen === MENU_SCREEN.PAUSE);
      this.carouselBadgeEl.classList.toggle('hidden', hideBadge);
    }
    this.render();
    this._syncNewYearFireworks();
  }

  hide() {
    this._stopNewYearFireworks();
    if (this.root) this.root.classList.add('hidden');
  }

  showGameOver(reason = 'Xe tăng của bạn đã bị tiêu diệt trong chiến đấu.') {
    this.state.lastFailureReason = reason;
    this.showScreen(MENU_SCREEN.GAME_OVER);
  }

  showCampaignVictory(missionId) {
    this.state.lastCompletedMissionId = missionId;
    this.showScreen(MENU_SCREEN.CAMPAIGN_VICTORY);
  }

  hide() {
    this.state.screen = MENU_SCREEN.IN_GAME;
    if (this.root) {
      this.root.classList.add('hidden');
    }
  }

  render() {
    if (!this.contentEl) return;
    const s = this.state.screen;

    if (s === MENU_SCREEN.MAIN_MENU) {
      this.contentEl.innerHTML = this._renderMainMenu();
    } else if (s === MENU_SCREEN.CAMPAIGN_FACTION) {
      this.contentEl.innerHTML = this._renderFactionSelect('campaign');
    } else if (s === MENU_SCREEN.CAMPAIGN_VEHICLE) {
      this.contentEl.innerHTML = this._renderVehicleSelect('campaign', this.state.campaignSelection.faction || 'ussr');
    } else if (s === MENU_SCREEN.CAMPAIGN_SELECT) {
      this.contentEl.innerHTML = this._renderCampaignSelect();
    } else if (s === MENU_SCREEN.SIMULATION_FACTION) {
      this.contentEl.innerHTML = this._renderFactionSelect('simulation');
    } else if (s === MENU_SCREEN.SIMULATION_VEHICLE) {
      this.contentEl.innerHTML = this._renderVehicleSelect('simulation', this.state.simulationSelection.faction || 'ussr');
    } else if (s === MENU_SCREEN.SETTINGS) {
      this.contentEl.innerHTML = this._renderSettings();
    } else if (s === MENU_SCREEN.ABOUT) {
      this.contentEl.innerHTML = this._renderAbout();
    } else if (s === MENU_SCREEN.GAME_OVER) {
      this.contentEl.innerHTML = this._renderGameOver();
    } else if (s === MENU_SCREEN.CAMPAIGN_VICTORY) {
      this.contentEl.innerHTML = this._renderCampaignVictory();
    } else if (s === MENU_SCREEN.TUTORIAL_COMPLETION) {
      this.contentEl.innerHTML = this._renderTutorialCompletion();
    } else if (s === MENU_SCREEN.PAUSE) {
      this.contentEl.innerHTML = this._renderPauseMenu();
    } else if (s === MENU_SCREEN.PAUSE_CONFIRM_MAIN) {
      this.contentEl.innerHTML = this._renderPauseConfirmMain();
    }
  }

  _renderMainMenu() {
    const ny = getNewYearCelebrationState();
    const nyCornersHtml = ny.active
      ? `
        <div class="pc-ny-corner-left" aria-label="New Year">${ny.displayYear}</div>
        <div class="pc-ny-corner-right" aria-label="Happy New Year">Happy new year!</div>
      `
      : '';
    return `
      <div class="pc-menu-version-tag" aria-label="Game Version">v.<span class="pc-version-clickable" data-action="open-changelog" role="button" tabindex="0" title="Click để xem lịch sử phiên bản">1.1.4ab.hpny</span> (Phiên bản 1 - beta)</div>
      ${nyCornersHtml}
      <div class="pc-menu-box pc-main-menu">
        <div class="pc-emblem-row">
          <span class="pc-star">★</span>
          <span class="pc-era-tag">EASTERN FRONT • 1944</span>
          <span class="pc-star">★</span>
        </div>
        <h1 class="pc-game-title">IRON WINTER</h1>
        <div class="pc-game-subtitle">STEEL FRONT • ARMORED &amp; TACTICAL SIMULATOR</div>
        <div class="pc-menu-divider"></div>
        <nav class="pc-menu-nav" aria-label="Main Menu">
          <button type="button" class="pc-menu-btn primary" data-action="goto" data-value="${MENU_SCREEN.CAMPAIGN_FACTION}">
            <span class="pc-btn-idx">01</span>
            <span class="pc-btn-label">PLAY CAMPAIGN</span>
            <span class="pc-btn-sub">BẮT ĐẦU CHƠI</span>
          </button>
          <button type="button" class="pc-menu-btn" data-action="start-tutorial">
            <span class="pc-btn-idx">02</span>
            <span class="pc-btn-label">TUTORIAL</span>
            <span class="pc-btn-sub">HUẤN LUYỆN T-34-85</span>
          </button>
          <button type="button" class="pc-menu-btn" data-action="goto" data-value="${MENU_SCREEN.SIMULATION_FACTION}">
            <span class="pc-btn-idx">03</span>
            <span class="pc-btn-label">SIMULATION</span>
            <span class="pc-btn-sub">MÔ PHỎNG SANDBOX</span>
          </button>
          <button type="button" class="pc-menu-btn" data-action="open-custom-battle">
            <span class="pc-btn-idx">04</span>
            <span class="pc-btn-label">CUSTOM BATTLE</span>
            <span class="pc-btn-sub">TRẬN ĐÁNH GIẢ LẬP</span>
          </button>
          ${isChristmasSeason()
            ? `<button type="button" class="pc-menu-btn christmas-zombie-btn" data-action="start-zombie-survival">
            <span class="pc-xmas-snow-cap" aria-hidden="true">
              <svg viewBox="0 0 420 18" preserveAspectRatio="none">
                <path d="M0,0 L420,0 L420,8 C402,13 388,5 368,9 C344,14 326,4 298,8 C270,13 248,6 222,10 C196,15 174,5 148,9 C120,14 96,6 68,10 C42,14 20,6 0,9 Z" fill="#f2f8ff"/>
                <path d="M0,0 L420,0 L420,5 C398,9 376,3 352,6 C324,10 296,3 266,6 C236,10 206,4 176,7 C144,10 114,4 84,7 C54,10 26,4 0,6 Z" fill="#ffffff"/>
              </svg>
            </span>
            <span class="pc-btn-idx">05</span>
            <span class="pc-btn-label"><span class="pc-xmas-icon" aria-hidden="true">❄</span>CHRISTMAS ZOMBIE SURVIVAL</span>
            <span class="pc-btn-sub">SINH TỒN GIÁNG SINH (10 WAVES)</span>
          </button>`
            : `<button type="button" class="pc-menu-btn" data-action="start-zombie-survival">
            <span class="pc-btn-idx">05</span>
            <span class="pc-btn-label">ZOMBIE SURVIVAL</span>
            <span class="pc-btn-sub">SINH TỒN ZOMBIE (10 WAVES)</span>
          </button>`}
          <button type="button" class="pc-menu-btn" data-action="goto" data-value="${MENU_SCREEN.SETTINGS}">
            <span class="pc-btn-idx">06</span>
            <span class="pc-btn-label">SETTINGS</span>
            <span class="pc-btn-sub">CÀI ĐẶT</span>
          </button>
          <button type="button" class="pc-menu-btn" data-action="goto" data-value="${MENU_SCREEN.ABOUT}">
            <span class="pc-btn-idx">07</span>
            <span class="pc-btn-label">ABOUT</span>
            <span class="pc-btn-sub">VỀ CHÚNG TÔI</span>
          </button>
        </nav>
        <div class="pc-menu-footer">VER <span class="pc-version-clickable" data-action="open-changelog" role="button" tabindex="0" title="Click để xem lịch sử phiên bản">1.1.4ab.hpny</span> • WWII ARMOR, BALLISTICS &amp; INFANTRY ENGINE</div>
      </div>
    `;
  }

  _renderFactionSelect(flow) {
    const isCampaign = flow === 'campaign';
    const factions = isCampaign ? CAMPAIGN_FACTIONS : SIMULATION_FACTIONS;
    const action = isCampaign ? 'select-campaign-faction' : 'select-sim-faction';
    const title = isCampaign ? 'CHIẾN DỊCH — BƯỚC 1: CHỌN PHE' : 'MÔ PHỎNG — BƯỚC 1: CHỌN PHE';
    const desc = isCampaign
      ? 'Chọn lực lượng tham chiến trong chiến dịch Mặt trận Phía Đông.'
      : 'Chọn phe để lựa chọn xe tăng thực tế đưa vào bãi thử mô phỏng.';

    const cards = factions
      .map((f) => {
        const locked = !f.available;
        return `
          <button type="button" class="pc-card ${locked ? 'locked' : 'available'}" data-action="${action}" data-value="${f.id}" data-locked="${locked}">
            <div class="pc-card-top">
              <span class="pc-card-title">${f.name}</span>
              <span class="pc-status-badge ${locked ? 'badge-locked' : 'badge-avail'}">${f.badge}</span>
            </div>
            <div class="pc-card-desc">${f.subtitle}</div>
            <div class="pc-card-foot">${locked ? 'KHÔNG THỂ TRUY CẬP' : 'NHẤN ĐỂ TIẾP TỤC →'}</div>
          </button>
        `;
      })
      .join('');

    return `
      <div class="pc-menu-box pc-subscreen">
        <div class="pc-sub-header">
          <div>
            <div class="pc-sub-kicker">${isCampaign ? 'CAMPAIGN MODE' : 'SIMULATION SANDBOX'}</div>
            <h2 class="pc-sub-title">${title}</h2>
            <div class="pc-sub-desc">${desc}</div>
          </div>
          <button type="button" class="pc-back-btn" data-action="goto" data-value="${MENU_SCREEN.MAIN_MENU}">← MÀN HÌNH CHÍNH</button>
        </div>
        <div class="pc-card-grid two-col">${cards}</div>
      </div>
    `;
  }

  _renderVehicleSelect(flow, factionId) {
    const isCampaign = flow === 'campaign';
    const list = VEHICLES_BY_FACTION[factionId] || VEHICLES_BY_FACTION.ussr;
    const action = isCampaign ? 'select-campaign-vehicle' : 'select-sim-vehicle';
    const backScreen = isCampaign ? MENU_SCREEN.CAMPAIGN_FACTION : MENU_SCREEN.SIMULATION_FACTION;
    const factionLabel = factionId === 'germany' ? 'ĐỨC (GERMANY)' : 'LIÊN XÔ (USSR)';
    const title = isCampaign
      ? `CHIẾN DỊCH (${factionLabel}) — BƯỚC 2: CHỌN PHƯƠNG TIỆN`
      : `MÔ PHỎNG (${factionLabel}) — BƯỚC 2: CHỌN PHƯƠNG TIỆN`;

    const cards = list
      .map((v) => {
        const locked = !v.available;
        return `
          <button type="button" class="pc-card ${locked ? 'locked' : 'available'}" data-action="${action}" data-value="${v.id}" data-locked="${locked}">
            <div class="pc-card-top">
              <span class="pc-card-title">${v.name}</span>
              <span class="pc-status-badge ${locked ? 'badge-locked' : 'badge-avail'}">${v.badge}</span>
            </div>
            <div class="pc-card-desc">${v.role}</div>
            <div class="pc-card-specs">${v.specs}</div>
            <div class="pc-card-foot">${locked ? 'ĐANG PHÁT TRIỂN' : (isCampaign ? 'CHỌN CHIẾN DỊCH →' : 'VÀO SANDBOX →')}</div>
          </button>
        `;
      })
      .join('');

    const simMapHtml = !isCampaign
      ? `
        <div class="pc-sim-map-bar">
          <span class="pc-sim-map-label">BẢN ĐỒ MÔ PHỎNG:</span>
          <div class="pc-sim-map-pills">
            ${[
              { id: 'simulation', label: 'Bãi thử kỹ thuật (Grid)' },
              { id: 'trench', label: 'Chiến trường chiến hào' },
              { id: 'natural', label: 'Địa hình tự nhiên' },
            ]
              .map(
                (m) =>
                  `<button type="button" class="pc-pill-btn ${this.state.simulationSelection.map === m.id ? 'active' : ''}" data-action="select-sim-map" data-value="${m.id}">${m.label}</button>`
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    return `
      <div class="pc-menu-box pc-subscreen">
        <div class="pc-sub-header">
          <div>
            <div class="pc-sub-kicker">${isCampaign ? 'CAMPAIGN MODE' : 'SIMULATION SANDBOX'}</div>
            <h2 class="pc-sub-title">${title}</h2>
          </div>
          <button type="button" class="pc-back-btn" data-action="goto" data-value="${backScreen}">← CHỌN LẠI PHE</button>
        </div>
        ${simMapHtml}
        <div class="pc-card-grid three-col">${cards}</div>
      </div>
    `;
  }

  _renderCampaignSelect() {
    const cards = CAMPAIGN_MISSIONS.map((m) => {
      const unlocked = this.state.isCampaignUnlocked(m.id);
      const completed = this.state.isCampaignCompleted(m.id);
      const badgeClass = !unlocked ? 'badge-locked' : (completed ? 'badge-done' : 'badge-avail');
      const badgeText = !unlocked ? 'LOCKED' : (completed ? 'COMPLETED' : 'AVAILABLE');
      return `
        <button type="button" class="pc-card ${unlocked ? 'available' : 'locked'}" data-action="launch-campaign" data-value="${m.id}" data-locked="${!unlocked}">
          <div class="pc-card-top">
            <span class="pc-card-kicker">${m.code}</span>
            <span class="pc-status-badge ${badgeClass}">${badgeText}</span>
          </div>
          <div class="pc-card-title">${m.title}</div>
          <div class="pc-card-desc">${m.subtitle}</div>
          <div class="pc-card-specs">${m.description}</div>
          <div class="pc-card-obj"><strong>Mục tiêu:</strong> ${m.objectiveText}</div>
          <div class="pc-card-foot">${unlocked ? 'BẮT ĐẦU NHIỆM VỤ →' : 'HOÀN THÀNH CAMPAIGN 01 ĐỂ MỞ KHÓA'}</div>
        </button>
      `;
    }).join('');

    return `
      <div class="pc-menu-box pc-subscreen">
        <div class="pc-sub-header">
          <div>
            <div class="pc-sub-kicker">LIÊN XÔ (USSR) • T-34-85 MODEL 1944</div>
            <h2 class="pc-sub-title">BƯỚC 3: CHỌN CHIẾN DỊCH</h2>
            <div class="pc-sub-desc">Hoàn thành Campaign 01 để mở khóa Campaign 02. Tiến trình được tự động lưu lại.</div>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="pc-back-btn" data-action="goto" data-value="${MENU_SCREEN.CAMPAIGN_VEHICLE}">← ĐỔI XE</button>
            <button type="button" class="pc-back-btn" data-action="goto" data-value="${MENU_SCREEN.MAIN_MENU}">MÀN HÌNH CHÍNH</button>
          </div>
        </div>
        <div class="pc-card-grid two-col">${cards}</div>
      </div>
    `;
  }

  _renderSettings() {
    const snap = this.callbacks.getSettingsSnapshot?.() || {
      muted: false,
      friendlyFire: true,
      nightMode: false,
      volumes: { engine: 85, tracks: 85, cannon: 95, mg: 85, infantry: 85, reload: 90, crew: 95 },
    };
    const activeTab = this._settingsTab || 'general';
    const channels = [
      { id: 'engine', label: 'Động cơ' },
      { id: 'tracks', label: 'Xích xe' },
      { id: 'cannon', label: 'Pháo chính' },
      { id: 'mg', label: 'Súng máy 7.62' },
      { id: 'infantry', label: 'Bộ binh' },
      { id: 'reload', label: 'Nạp đạn' },
      { id: 'crew', label: 'Kíp lái' },
    ];
    const slidersHtml = channels
      .map((c) => {
        const val = snap.volumes[c.id] ?? 85;
        return `
          <label class="pc-clean-slider-row">
            <span class="pc-clean-label">${c.label}</span>
            <input type="range" min="0" max="100" value="${val}" data-audio-channel="${c.id}" />
            <span class="pc-setting-val" data-audio-val="${c.id}">${val}%</span>
          </label>
        `;
      })
      .join('');

    const bgmEnabled = snap.bgmEnabled !== false;
    const bgmVol = snap.bgmVolume ?? 60;
    const qMode = String(snap.qualityMode || 'auto').toLowerCase();
    const qLevel = String(snap.qualityLevel || '').toUpperCase();
    const qualityBtns = ['auto', 'low', 'medium', 'high']
      .map((m) => {
        const label = m === 'auto' && qMode === 'auto' && qLevel ? `AUTO (${qLevel})` : m.toUpperCase();
        return `<button type="button" class="pc-seg-btn ${qMode === m ? 'active' : ''}" data-action="set-quality" data-value="${m}">${label}</button>`;
      })
      .join('');

    let bodyHtml = '';
    if (activeTab === 'general') {
      bodyHtml = `
        <div class="pc-clean-list">
          <div class="pc-clean-row pc-clean-row-col">
            <div class="pc-clean-meta">
              <div class="pc-setting-name">Chất lượng đồ họa</div>
              <div class="pc-setting-desc">Chế độ AUTO tự điều chỉnh độ nét theo FPS thực tế</div>
            </div>
            <div class="pc-seg-group pc-seg-4">${qualityBtns}</div>
          </div>

          <div class="pc-clean-row">
            <div class="pc-clean-meta">
              <div class="pc-setting-name">Ánh sáng chiến trường</div>
              <div class="pc-setting-desc">Chọn bối cảnh ban ngày hoặc tác chiến ban đêm</div>
            </div>
            <div class="pc-seg-group">
              <button type="button" class="pc-seg-btn ${!snap.nightMode ? 'active' : ''}" data-action="toggle-menu-night">Ban ngày</button>
              <button type="button" class="pc-seg-btn ${snap.nightMode ? 'active' : ''}" data-action="toggle-menu-night">Ban đêm</button>
            </div>
          </div>

          <div class="pc-clean-row">
            <div class="pc-clean-meta">
              <div class="pc-setting-name">Bắn nhầm đồng minh</div>
              <div class="pc-setting-desc">Cho phép hỏa lực gây sát thương lên đơn vị phe mình</div>
            </div>
            <div class="pc-seg-group">
              <button type="button" class="pc-seg-btn ${snap.friendlyFire ? 'active' : ''}" data-action="toggle-menu-ff">Bật</button>
              <button type="button" class="pc-seg-btn ${!snap.friendlyFire ? 'active' : ''}" data-action="toggle-menu-ff">Tắt</button>
            </div>
          </div>
        </div>
        <div class="pc-clean-footer">
          <button type="button" class="pc-danger-btn" data-action="reset-campaign-progress">Đặt lại tiến trình chiến dịch</button>
        </div>
      `;
    } else if (activeTab === 'audio') {
      bodyHtml = `
        <div class="pc-clean-list">
          <div class="pc-clean-row">
            <div class="pc-clean-meta">
              <div class="pc-setting-name">Âm thanh tổng</div>
              <div class="pc-setting-desc">Bật hoặc tắt toàn bộ âm thanh trò chơi</div>
            </div>
            <div class="pc-seg-group">
              <button type="button" class="pc-seg-btn ${!snap.muted ? 'active' : ''}" data-action="toggle-menu-audio">Bật</button>
              <button type="button" class="pc-seg-btn ${snap.muted ? 'active danger' : ''}" data-action="toggle-menu-audio">Tắt</button>
            </div>
          </div>

          <div class="pc-clean-row">
            <div class="pc-clean-meta">
              <div class="pc-setting-name">Nhạc nền</div>
              <div class="pc-setting-desc">Nhạc menu chính và chế độ Zombie Survival</div>
            </div>
            <div class="pc-seg-group">
              <button type="button" class="pc-seg-btn ${bgmEnabled ? 'active' : ''}" data-action="toggle-menu-bgm">Bật</button>
              <button type="button" class="pc-seg-btn ${!bgmEnabled ? 'active danger' : ''}" data-action="toggle-menu-bgm">Tắt</button>
            </div>
          </div>

          <div class="pc-clean-sliders-grid">
            <label class="pc-clean-slider-row">
              <span class="pc-clean-label">Nhạc nền</span>
              <input type="range" min="0" max="100" value="${bgmVol}" data-bgm-volume />
              <span class="pc-setting-val" data-bgm-val>${bgmVol}%</span>
            </label>
            ${slidersHtml}
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="pc-keybind-grid">
          <div class="pc-keybind-group">
            <div class="pc-col-title">XE TĂNG</div>
            <div class="pc-keybind-row"><span>Tiến / Lùi</span><span><kbd>W</kbd> <kbd>S</kbd></span></div>
            <div class="pc-keybind-row"><span>Quay thân xe</span><span><kbd>A</kbd> <kbd>D</kbd></span></div>
            <div class="pc-keybind-row"><span>Xoay tháp pháo</span><span><kbd>Q</kbd> <kbd>E</kbd></span></div>
            <div class="pc-keybind-row"><span>Khởi động động cơ</span><span><kbd>I</kbd></span></div>
          </div>
          <div class="pc-keybind-group">
            <div class="pc-col-title">HỎA LỰC & HỆ THỐNG</div>
            <div class="pc-keybind-row"><span>Bắn pháo chính</span><span><kbd>SPACE</kbd></span></div>
            <div class="pc-keybind-row"><span>Súng máy DT</span><span><kbd>Z</kbd> <kbd>X</kbd></span></div>
            <div class="pc-keybind-row"><span>Chọn loại đạn</span><span><kbd>1</kbd>–<kbd>4</kbd></span></div>
            <div class="pc-keybind-row"><span>Soi giáp X-Ray</span><span><kbd>Y</kbd></span></div>
          </div>
          <div class="pc-keybind-group">
            <div class="pc-col-title">ZOMBIE SURVIVAL</div>
            <div class="pc-keybind-row"><span>Di chuyển Camera</span><span><kbd>WASD</kbd></span></div>
            <div class="pc-keybind-row"><span>Phóng to / Thu nhỏ</span><span><kbd>Wheel</kbd></span></div>
            <div class="pc-keybind-row"><span>Hủy chọn / Đóng</span><span><kbd>Chuột phải</kbd> <kbd>ESC</kbd></span></div>
          </div>
        </div>
      `;
    }

    return `
      <div class="pc-menu-box pc-subscreen pc-settings-box">
        <div class="pc-sub-header">
          <div>
            <div class="pc-sub-kicker">SYSTEM CONFIGURATION</div>
            <h2 class="pc-sub-title">CÀI ĐẶT</h2>
          </div>
          <button type="button" class="pc-back-btn" data-action="goto" data-value="${this._settingsReturnScreen || MENU_SCREEN.MAIN_MENU}">← QUAY LẠI</button>
        </div>

        <div class="pc-settings-tabs" role="tablist">
          <button type="button" class="pc-settings-tab ${activeTab === 'general' ? 'active' : ''}" data-action="set-settings-tab" data-value="general">Chung &amp; Đồ họa</button>
          <button type="button" class="pc-settings-tab ${activeTab === 'audio' ? 'active' : ''}" data-action="set-settings-tab" data-value="audio">Âm thanh</button>
          <button type="button" class="pc-settings-tab ${activeTab === 'controls' ? 'active' : ''}" data-action="set-settings-tab" data-value="controls">Điều khiển</button>
        </div>

        ${bodyHtml}
      </div>
    `;
  }

  _renderAbout() {
    return `
      <div class="pc-credits-screen" aria-label="About and Credits">
        <button type="button" class="pc-back-btn pc-credits-back" data-action="goto" data-value="${MENU_SCREEN.MAIN_MENU}">← QUAY LẠI</button>
        <div class="pc-credits-viewport">
          <div class="pc-credits-track">
            <div class="pc-credits-block">
              <div class="pc-credits-star">★ ★ ★</div>
              <h1 class="pc-credits-title">IRON WINTER: 1944</h1>
              <div class="pc-credits-sub">WWII ARMORED &amp; TACTICAL COMBAT SIMULATOR</div>
              <div class="pc-credits-ver">v.<span class="pc-version-clickable" data-action="open-changelog" role="button" tabindex="0" title="Click để xem lịch sử phiên bản">1.1.4ab.hpny</span> (Phiên bản 1 - beta)</div>
            </div>

            <div class="pc-credits-block">
              <div class="pc-credits-role">GIỚI THIỆU DỰ ÁN</div>
              <p class="pc-credits-text">
                Dự án mô phỏng chiến đấu thiết giáp Thế chiến II góc nhìn từ trên xuống,<br/>
                tái hiện chân thực cơ chế vận hành xe tăng hạng trung Liên Xô<br/>
                <strong>T-34-85 Model 1944</strong> cùng lực lượng bộ binh và pháo binh Mặt trận Phía Đông.
              </p>
            </div>

            <div class="pc-credits-block">
              <div class="pc-credits-role">HỆ THỐNG MÔ PHỎNG CỐT LÕI</div>
              <p class="pc-credits-text">
                Đạn đạo &amp; Xuyên giáp thực tế (APHE, APCR, HE, PzGr.39/40, 76.2mm ZiS-3)<br/>
                Mô hình hư hại module bên trong (X-Ray), động cơ, hộp số &amp; kíp lái 5 người<br/>
                Tương tác chiến hào, hố đạn, phá hủy công sự &amp; thương vong bộ binh 2 giai đoạn
              </p>
            </div>

            <div class="pc-credits-block">
              <div class="pc-credits-role">CHẾ ĐỘ CHƠI</div>
              <p class="pc-credits-text">
                Chiến dịch Mặt trận Phía Đông (Campaign)<br/>
                Huấn luyện T-34-85 tương tác (Tutorial)<br/>
                Mô phỏng tự do &amp; Trận đánh giả lập (Simulation &amp; Custom Battle)<br/>
                Sinh tồn Giáng Sinh 10 Waves (Christmas Zombie Survival)
              </p>
            </div>

            <div class="pc-credits-block">
              <div class="pc-credits-role">KHÍ TÀI &amp; VŨ KHÍ</div>
              <p class="pc-credits-text">
                T-34-85 Model 1944 &bull; Panzer III &bull; Pháo ZiS-3 76.2mm<br/>
                Mosin-Nagant M1891/30 &bull; PPSh-41 &bull; DP-27 &bull; DShK 12.7mm<br/>
                Pháo phản lực Katyusha &bull; Máy bay yểm trợ Petlyakov Pe-2
              </p>
            </div>

            <div class="pc-credits-block">
              <div class="pc-credits-role">NỀN TẢNG KỸ THUẬT</div>
              <p class="pc-credits-text">
                HTML5 Canvas2D &bull; Vanilla ES Modules &bull; Web Audio Synthesizer
              </p>
            </div>

            <div class="pc-credits-block">
              <div class="pc-credits-role">PHÁT TRIỂN</div>
              <p class="pc-credits-text"><strong>T-34-85 Simulator Dev Team</strong></p>
            </div>

            <div class="pc-credits-block" style="margin-top:42px;">
              <div class="pc-credits-end">CẢM ƠN BẠN ĐÃ TRẢI NGHIỆM TRÒ CHƠI</div>
              <div class="pc-credits-star" style="margin-top:10px;">★</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _renderGameOver() {
    const isCampaign = Boolean(this.callbacks.isCampaignMode?.());
    return `
      <div class="pc-menu-box pc-outcome-box gameover">
        <div class="pc-outcome-kicker">MISSION FAILED</div>
        <h1 class="pc-outcome-title">GAME OVER</h1>
        <p class="pc-outcome-desc">${this.state.lastFailureReason || 'Nhiệm vụ thất bại. Xe tăng T-34-85 đã mất khả năng chiến đấu.'}</p>
        <div class="pc-outcome-actions">
          <button type="button" class="pc-menu-btn primary" data-action="retry-campaign">
            <span class="pc-btn-label">THỬ LẠI (RETRY)</span>
          </button>
          ${isCampaign ? `
          <button type="button" class="pc-menu-btn" data-action="return-campaign-select">
            <span class="pc-btn-label">VỀ CHIẾN DỊCH (CAMPAIGN SELECT)</span>
          </button>` : ''}
          <button type="button" class="pc-menu-btn" data-action="return-main-menu">
            <span class="pc-btn-label">VỀ MÀN HÌNH CHÍNH (MAIN MENU)</span>
          </button>
        </div>
      </div>
    `;
  }

  _renderCampaignVictory() {
    const mission = CAMPAIGN_MISSIONS.find((m) => m.id === this.state.lastCompletedMissionId);
    const campaignLabel = mission ? `${mission.code}: ${mission.title}` : 'CAMPAIGN MISSION';
    const factionLabel = this.state.campaignSelection?.faction === 'germany' ? 'ĐỨC (GERMANY)' : 'LIÊN XÔ (USSR)';
    const unlockedNext = this.state.lastCompletedMissionId === 'campaign_01';
    return `
      <div class="pc-menu-box pc-outcome-box victory">
        <div class="pc-outcome-kicker">MISSION COMPLETED • VICTORY</div>
        <h1 class="pc-outcome-title">VICTORY!</h1>
        <div style="margin-bottom: 12px; font-size: 12px; color: #dbe8cc; font-weight: 700; letter-spacing: 0.06em;">
          CHIẾN DỊCH: <span style="color:#f5c842;">${campaignLabel}</span> &bull; PHE: <span style="color:#a9cc89;">${factionLabel}</span>
        </div>
        <p class="pc-outcome-desc">
          Toàn bộ lực lượng địch đã bị tiêu diệt và xe tăng T-34-85 được bảo toàn.
          ${unlockedNext ? '<br/><strong style="color:#a9cc89;">CAMPAIGN 02: TRENCH DEFENSE đã được mở khóa!</strong>' : ''}
        </p>
        <div class="pc-outcome-actions">
          <button type="button" class="pc-menu-btn primary" data-action="return-campaign-select">
            <span class="pc-btn-label">VỀ CHIẾN DỊCH (CAMPAIGN SELECT)</span>
          </button>
          <button type="button" class="pc-menu-btn" data-action="retry-campaign">
            <span class="pc-btn-label">CHƠI LẠI (RETRY)</span>
          </button>
          <button type="button" class="pc-menu-btn" data-action="return-main-menu">
            <span class="pc-btn-label">VỀ MÀN HÌNH CHÍNH (MAIN MENU)</span>
          </button>
        </div>
      </div>
    `;
  }

  _renderTutorialCompletion() {
    return `
      <div class="pc-menu-box pc-outcome-box victory">
        <div class="pc-outcome-kicker">T-34-85 TRAINING COMPLETE</div>
        <h1 class="pc-outcome-title">HOÀN THÀNH HUẤN LUYỆN!</h1>
        <p class="pc-outcome-desc">
          Chúc mừng! Bạn đã hoàn thành toàn bộ 13 bước huấn luyện vận hành xe tăng T-34-85 Model 1944:
          tháp pháo, động cơ diesel V-2-34, hộp số 5 cấp, điều hướng, ngắm bắn pháo 85mm, kiểm tra X-Ray và súng máy 7.62mm DT.
        </p>
        <div style="margin-bottom: 16px; padding: 8px 12px; border: 1px solid rgba(169,204,137,0.4); border-radius: 4px; background: rgba(45,62,36,0.35); font-size: 11px; color: #c8f5ac; font-weight: 700;">
          TRẠNG THÁI: TRAINING COMPLETED (13 / 13 STEPS)
        </div>
        <div class="pc-outcome-actions">
          <button type="button" class="pc-menu-btn primary" data-action="start-tutorial">
            <span class="pc-btn-label">CHƠI LẠI HUẤN LUYỆN (RESTART TUTORIAL)</span>
          </button>
          <button type="button" class="pc-menu-btn" data-action="return-main-menu">
            <span class="pc-btn-label">VỀ MÀN HÌNH CHÍNH (MAIN MENU)</span>
          </button>
        </div>
      </div>
    `;
  }

  _renderPauseMenu() {
    const isCampaign = Boolean(this.callbacks.isCampaignMode?.());
    const modeLabel = this.callbacks.getPausedModeLabel?.() || 'GAMEPLAY PAUSED';
    return `
      <div class="pc-menu-box pc-pause-menu">
        <div class="pc-emblem-row">
          <span class="pc-star">★</span>
          <span class="pc-era-tag">${modeLabel}</span>
          <span class="pc-star">★</span>
        </div>
        <h2 class="pc-pause-title">GAME PAUSED</h2>
        <div class="pc-menu-divider"></div>
        <nav class="pc-menu-nav" aria-label="Pause Menu">
          <button type="button" class="pc-menu-btn primary" data-action="pause-resume">
            <span class="pc-btn-idx">01</span>
            <span class="pc-btn-label">RESUME GAME</span>
            <span class="pc-btn-sub">TIẾP TỤC [ESC]</span>
          </button>
          ${isCampaign ? `
          <button type="button" class="pc-menu-btn" data-action="pause-back-campaign">
            <span class="pc-btn-idx">02</span>
            <span class="pc-btn-label">BACK TO CAMPAIGN</span>
            <span class="pc-btn-sub">CHỌN CHIẾN DỊCH</span>
          </button>` : ''}
          <button type="button" class="pc-menu-btn" data-action="pause-settings">
            <span class="pc-btn-idx">${isCampaign ? '03' : '02'}</span>
            <span class="pc-btn-label">SETTINGS</span>
            <span class="pc-btn-sub">CÀI ĐẶT</span>
          </button>
          <button type="button" class="pc-menu-btn danger" data-action="pause-confirm-main">
            <span class="pc-btn-idx">${isCampaign ? '04' : '03'}</span>
            <span class="pc-btn-label">MAIN MENU</span>
            <span class="pc-btn-sub">THOÁT TRẬN</span>
          </button>
        </nav>
      </div>
    `;
  }

  _openChangelogModal() {
    const host = this.root || document.body;
    if (!host) return;
    let modal = document.getElementById('pc-changelog-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pc-changelog-modal';
      modal.className = 'pc-changelog-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Version Changelog');
      const rowsHtml = VERSION_CHANGELOG.map((entry) => {
        const bullets = entry.items.map((line) => `<li>${line}</li>`).join('');
        return `
          <div class="pc-changelog-entry ${entry.latest ? 'is-latest' : ''}">
            <div class="pc-changelog-ver-row">
              <span class="pc-changelog-ver">v.${entry.ver}</span>
              ${entry.latest ? '<span class="pc-changelog-latest-pill">CURRENT</span>' : ''}
            </div>
            <ul class="pc-changelog-list">${bullets}</ul>
          </div>
        `;
      }).join('');
      modal.innerHTML = `
        <div class="pc-changelog-dialog">
          <div class="pc-changelog-header">
            <div>
              <div class="pc-changelog-kicker">RELEASE HISTORY • 1.1.1a → 1.1.4ab.hpny</div>
              <h2 class="pc-changelog-title">NHẬT KÝ PHIÊN BẢN (VERSION LOG)</h2>
            </div>
            <button type="button" class="pc-changelog-close" id="pc-changelog-close" aria-label="Đóng">✕</button>
          </div>
          <div class="pc-changelog-body">${rowsHtml}</div>
          <div class="pc-changelog-footer">
            <button type="button" class="pc-menu-btn primary" id="pc-changelog-ok" style="min-width: 140px; justify-content: center;">
              <span class="pc-btn-label">ĐÓNG (CLOSE)</span>
            </button>
          </div>
        </div>
      `;
      modal.addEventListener('click', (e) => {
        if (e.target === modal) this._closeChangelogModal();
      });
      modal.querySelector('#pc-changelog-close')?.addEventListener('click', () => this._closeChangelogModal());
      modal.querySelector('#pc-changelog-ok')?.addEventListener('click', () => this._closeChangelogModal());
      host.appendChild(modal);
    }
    modal.classList.remove('hidden');
  }

  _closeChangelogModal() {
    document.getElementById('pc-changelog-modal')?.classList.add('hidden');
  }

  _syncNewYearFireworks() {
    const ny = getNewYearCelebrationState();
    const isMenuVisible = Boolean(this.root && !this.root.classList.contains('hidden'));
    const onMainMenu = this.state?.screen === MENU_SCREEN.MAIN_MENU;
    if (!ny.active || !isMenuVisible || !onMainMenu) {
      this._stopNewYearFireworks();
      return;
    }
    this._startNewYearFireworks();
  }

  _startNewYearFireworks() {
    if (!this.root || typeof document === 'undefined') return;
    let canvas = document.getElementById('pc-ny-fireworks-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'pc-ny-fireworks-canvas';
      canvas.className = 'pc-ny-fireworks-canvas';
      this.root.appendChild(canvas);
    }
    canvas.classList.remove('hidden');
    if (this._nyAnimId) return;

    const COLORS = ['#fde047', '#f97316', '#ef4444', '#38bdf8', '#4ade80', '#e879f9', '#ffffff'];
    let lastTime = performance.now();

    const step = (now) => {
      if (!this.root || this.root.classList.contains('hidden') || this.state?.screen !== MENU_SCREEN.MAIN_MENU || !getNewYearCelebrationState().active) {
        this._stopNewYearFireworks();
        return;
      }
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTime) / 1000));
      lastTime = now;

      const w = window.innerWidth || 1280;
      const h = 230;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, w, h);

      this._nySpawnTimer -= dt;
      if (this._nySpawnTimer <= 0) {
        this._nySpawnTimer = 0.28 + Math.random() * 0.35;
        const burstCount = Math.random() < 0.35 ? 2 : 1;
        for (let b = 0; b < burstCount; b++) {
          this._nyRockets.push({
            x: w * (0.06 + Math.random() * 0.88),
            y: h - 4,
            vx: (Math.random() - 0.5) * 70,
            vy: -(165 + Math.random() * 95),
            targetY: 32 + Math.random() * 105,
            color: COLORS[Math.floor(Math.random() * COLORS.length)],
          });
        }
      }

      // Update rockets
      for (let i = this._nyRockets.length - 1; i >= 0; i--) {
        const r = this._nyRockets[i];
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.vy += 90 * dt;
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.1, 0, Math.PI * 2);
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -20) {
          this._nyRockets.splice(i, 1);
          const count = 26 + Math.floor(Math.random() * 18);
          const c2 = COLORS[Math.floor(Math.random() * COLORS.length)];
          for (let k = 0; k < count; k++) {
            const ang = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
            const spd = 45 + Math.random() * 105;
            this._nySparks.push({
              x: r.x,
              y: r.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 0.9 + Math.random() * 0.65,
              maxLife: 1.55,
              color: k % 3 === 0 ? c2 : r.color,
              size: 1.5 + Math.random() * 1.4,
            });
          }
        }
      }

      // Update sparks
      for (let i = this._nySparks.length - 1; i >= 0; i--) {
        const sp = this._nySparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this._nySparks.splice(i, 1);
          continue;
        }
        sp.vy += 88 * dt;
        sp.vx *= 0.985;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const alpha = Math.max(0, Math.min(1, sp.life / sp.maxLife));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      this._nyAnimId = requestAnimationFrame(step);
    };
    this._nyAnimId = requestAnimationFrame(step);
  }

  _stopNewYearFireworks() {
    if (this._nyAnimId) {
      cancelAnimationFrame(this._nyAnimId);
      this._nyAnimId = null;
    }
    this._nyRockets.length = 0;
    this._nySparks.length = 0;
    document.getElementById('pc-ny-fireworks-canvas')?.classList.add('hidden');
  }

  _renderPauseConfirmMain() {
    return `
      <div class="pc-menu-box pc-pause-menu">
        <div class="pc-outcome-kicker" style="color:#e8b856;">CONFIRM EXIT</div>
        <h2 class="pc-pause-title">THOÁT VỀ MAIN MENU?</h2>
        <p class="pc-outcome-desc" style="margin-top:8px;">
          Bạn có chắc chắn muốn rời khỏi màn chơi hiện tại và quay về Màn hình chính?
        </p>
        <div class="pc-outcome-actions">
          <button type="button" class="pc-menu-btn danger" data-action="pause-exit-main">
            <span class="pc-btn-label">XÁC NHẬN THOÁT (MAIN MENU)</span>
          </button>
          <button type="button" class="pc-menu-btn" data-action="pause-cancel-main">
            <span class="pc-btn-label">HỦY — QUAY LẠI PAUSE MENU</span>
          </button>
        </div>
      </div>
    `;
  }
}
