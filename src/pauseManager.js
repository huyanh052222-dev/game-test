/**
 * Unified Global Pause Manager.
 * Shared across Campaign, Tutorial, Simulation, and Custom Battle modes.
 * Stops gameplay simulation without destroying or resetting the active scene.
 */

export const PAUSE_VIEW = {
  MAIN: 'MAIN',
  SETTINGS: 'SETTINGS',
  CONFIRM_MAIN_MENU: 'CONFIRM_MAIN_MENU',
};

export class PauseManager {
  constructor() {
    this.isPaused = false;
    this.view = PAUSE_VIEW.MAIN;
    this.isCampaign = false;
  }

  pause({ isCampaign = false } = {}) {
    if (this.isPaused) return false;
    this.isPaused = true;
    this.view = PAUSE_VIEW.MAIN;
    this.isCampaign = Boolean(isCampaign);
    return true;
  }

  resume() {
    if (!this.isPaused) return false;
    this.isPaused = false;
    this.view = PAUSE_VIEW.MAIN;
    return true;
  }

  toggle({ isCampaign = false } = {}) {
    if (this.isPaused) {
      if (this.view !== PAUSE_VIEW.MAIN) {
        this.view = PAUSE_VIEW.MAIN;
        return 'BACK_TO_PAUSE';
      }
      this.resume();
      return 'RESUMED';
    }
    this.pause({ isCampaign });
    return 'PAUSED';
  }

  openSettings() {
    if (!this.isPaused) return;
    this.view = PAUSE_VIEW.SETTINGS;
  }

  openConfirmMainMenu() {
    if (!this.isPaused) return;
    this.view = PAUSE_VIEW.CONFIRM_MAIN_MENU;
  }

  backToPauseMain() {
    if (!this.isPaused) return;
    this.view = PAUSE_VIEW.MAIN;
  }

  reset() {
    this.isPaused = false;
    this.view = PAUSE_VIEW.MAIN;
    this.isCampaign = false;
  }
}
