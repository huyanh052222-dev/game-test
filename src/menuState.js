/**
 * Menu State Management, Campaign Progression Persistence & Intro Carousel Definitions.
 * Keeps menu navigation, unlock state, and scenario definitions separated from Game Engine.
 */

export const MENU_SCREEN = {
  MAIN_MENU: 'MAIN_MENU',
  CAMPAIGN_FACTION: 'CAMPAIGN_FACTION',
  CAMPAIGN_VEHICLE: 'CAMPAIGN_VEHICLE',
  CAMPAIGN_SELECT: 'CAMPAIGN_SELECT',
  SIMULATION_FACTION: 'SIMULATION_FACTION',
  SIMULATION_VEHICLE: 'SIMULATION_VEHICLE',
  SETTINGS: 'SETTINGS',
  ABOUT: 'ABOUT',
  GAME_OVER: 'GAME_OVER',
  CAMPAIGN_VICTORY: 'CAMPAIGN_VICTORY',
  TUTORIAL_COMPLETION: 'TUTORIAL_COMPLETION',
  PAUSE: 'PAUSE',
  PAUSE_CONFIRM_MAIN: 'PAUSE_CONFIRM_MAIN',
  IN_GAME: 'IN_GAME',
};

export const CAMPAIGN_STORAGE_KEY = 't34_sim_campaign_progress_v1';

export const INTRO_CAROUSEL_MAPS = [
  {
    id: 'trench_assault',
    mode: 'firing_range',
    preset: 'trench',
    title: 'CHIẾN TRƯỜNG CHIẾN HÀO — TRENCH SECTOR',
    startX: 1460,
    startY: 1940,
    panVx: 38,
    panVy: -24,
  },
  {
    id: 'trench_defense',
    mode: 'soviet_trench_defense',
    preset: 'trench',
    title: 'PHÒNG THỦ CHIẾN HÀO LIÊN XÔ — CENTRAL FORTIFICATION',
    startX: 1480,
    startY: 1580,
    panVx: 34,
    panVy: 20,
  },
  {
    id: 'natural_terrain',
    mode: 'firing_range',
    preset: 'natural',
    title: 'ĐỊA HÌNH TỰ NHIÊN — NATURAL STEPPE',
    startX: 1580,
    startY: 1680,
    panVx: 30,
    panVy: 18,
  },
  {
    id: 'proving_ground',
    mode: 'simulation',
    preset: 'simulation',
    title: 'BÃI THỬ KỸ THUẬT — PROVING GROUND',
    startX: 1620,
    startY: 1780,
    panVx: 28,
    panVy: -18,
  },
];

export const CAMPAIGN_FACTIONS = [
  {
    id: 'ussr',
    name: 'LIÊN XÔ (USSR)',
    subtitle: 'Hồng Quân Công Nông • Chiến dịch Mặt trận Phía Đông',
    available: true,
    badge: 'AVAILABLE',
  },
  {
    id: 'germany',
    name: 'ĐỨC (GERMANY)',
    subtitle: 'Wehrmacht • Chiến dịch đang phát triển',
    available: false,
    badge: 'LOCKED',
  },
];

export const SIMULATION_FACTIONS = [
  {
    id: 'ussr',
    name: 'LIÊN XÔ (USSR)',
    subtitle: 'Xe tăng hạng trung & pháo binh Hồng Quân',
    available: true,
    badge: 'AVAILABLE',
  },
  {
    id: 'germany',
    name: 'ĐỨC (GERMANY)',
    subtitle: 'Thiết giáp Wehrmacht (Panzer III Ausf. L)',
    available: true,
    badge: 'AVAILABLE',
  },
];

export const VEHICLES_BY_FACTION = {
  ussr: [
    {
      id: 't34_85',
      name: 'T-34-85 Model 1944',
      role: 'Xe tăng hạng trung • Pháo 85mm ZiS-S-53',
      specs: 'Giáp tháp pháo 90mm • 5 thành viên kíp lái • Động cơ V-2-34 500hp',
      available: true,
      badge: 'AVAILABLE',
    },
    {
      id: 'is_2',
      name: 'IS-2 Model 1944',
      role: 'Xe tăng hạng nặng • Pháo 122mm D-25T',
      specs: 'Chưa có mô hình & dữ liệu đạn đạo trong hệ thống',
      available: false,
      badge: 'LOCKED - IN DEVELOPMENT',
    },
    {
      id: 'su_85',
      name: 'SU-85',
      role: 'Pháo tự hành chống tăng • Pháo 85mm D-5S',
      specs: 'Chưa có mô hình & dữ liệu giáp trong hệ thống',
      available: false,
      badge: 'LOCKED - IN DEVELOPMENT',
    },
  ],
  germany: [
    {
      id: 'panzer_iii',
      name: 'Panzer III Ausf. L',
      role: 'Xe tăng hạng trung • Pháo 5 cm KwK 39 L/60',
      specs: 'Giáp trước 50+20mm • PzGr.39 / PzGr.40 / Sprgr.38 • 5 thành viên',
      available: true,
      badge: 'AVAILABLE',
    },
    {
      id: 'pz_iv',
      name: 'Panzer IV Ausf. H',
      role: 'Xe tăng hạng trung • Pháo 7.5 cm KwK 40 L/48',
      specs: 'Chưa có mô hình & hệ thống giáp trong game',
      available: false,
      badge: 'LOCKED - IN DEVELOPMENT',
    },
    {
      id: 'tiger_i',
      name: 'Tiger I Ausf. E',
      role: 'Xe tăng hạng nặng • Pháo 8.8 cm KwK 36 L/56',
      specs: 'Chưa có mô hình & hệ thống giáp trong game',
      available: false,
      badge: 'LOCKED - IN DEVELOPMENT',
    },
  ],
};

export const CAMPAIGN_MISSIONS = [
  {
    id: 'campaign_01',
    code: 'CAMPAIGN 01',
    title: 'TRENCH ASSAULT',
    subtitle: 'Tấn công phòng tuyến chiến hào địch',
    description:
      'Điều khiển xe tăng T-34-85 đột phá phòng tuyến chiến hào hiện có, tiêu diệt Panzer III và toàn bộ bộ binh địch cố thủ.',
    mode: 'firing_range',
    preset: 'trench',
    objectiveText: 'Tiêu diệt toàn bộ lực lượng địch và bảo toàn xe tăng T-34-85.',
  },
  {
    id: 'campaign_02',
    code: 'CAMPAIGN 02',
    title: 'TRENCH DEFENSE',
    subtitle: 'Phòng thủ cứ điểm chiến hào trung tâm',
    description:
      'Cùng 2 xe T-34-85 đồng minh, 20 bộ binh, 2 ụ súng máy DShK 12.7mm và pháo ZiS-3 76.2mm đẩy lùi đợt tổng tấn công của 5 xe Panzer III và 30 bộ binh Đức.',
    mode: 'soviet_trench_defense',
    preset: 'trench',
    objectiveText: 'Tiêu diệt toàn bộ lực lượng tấn công Đức và giữ vững chiến hào.',
  },
];

export function loadCampaignProgress(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const fallback = {
    completed: { campaign_01: false, campaign_02: false },
    unlocked: { campaign_01: true, campaign_02: false },
  };
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const c1Done = Boolean(parsed?.completed?.campaign_01);
    const c2Done = Boolean(parsed?.completed?.campaign_02);
    return {
      completed: {
        campaign_01: c1Done,
        campaign_02: c2Done,
      },
      unlocked: {
        campaign_01: true,
        campaign_02: c1Done || Boolean(parsed?.unlocked?.campaign_02),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveCampaignProgress(progress, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

export class MenuStateManager {
  constructor(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    this.storage = storage;
    this.screen = MENU_SCREEN.MAIN_MENU;
    this.progress = loadCampaignProgress(this.storage);
    this.campaignSelection = {
      faction: null,
      vehicle: null,
      missionId: null,
    };
    this.simulationSelection = {
      faction: null,
      vehicle: null,
      map: 'simulation',
    };
    this.lastFailureReason = '';
    this.lastCompletedMissionId = null;
  }

  isCampaignUnlocked(missionId) {
    if (missionId === 'campaign_01') return true;
    return Boolean(this.progress.unlocked[missionId]);
  }

  isCampaignCompleted(missionId) {
    return Boolean(this.progress.completed[missionId]);
  }

  completeCampaign(missionId) {
    if (!missionId) return;
    this.progress.completed[missionId] = true;
    if (missionId === 'campaign_01') {
      this.progress.unlocked.campaign_02 = true;
    }
    this.lastCompletedMissionId = missionId;
    saveCampaignProgress(this.progress, this.storage);
  }

  resetProgress() {
    this.progress = {
      completed: { campaign_01: false, campaign_02: false },
      unlocked: { campaign_01: true, campaign_02: false },
    };
    saveCampaignProgress(this.progress, this.storage);
  }
}
