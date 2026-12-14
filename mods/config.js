import { backupFormat, backupSizeLimit, backupVersion, portableSettings } from './settingsBackup.js';

export const defaultThemeBackground = "#0f0f0f";
const CONFIG_KEY = 'ytaf-configuration';
const defaultConfig = {
  enableAdBlock: true,
  blockedChannels: [],
  disableAutomaticDubbing: false,
  disableAutomaticTitleTranslations: false,
  enableSponsorBlock: true,
  enableSponsorBlockToasts: true,
  sponsorBlockManualSkips: [],
  enableSponsorBlockSponsor: true,
  enableSponsorBlockIntro: true,
  enableSponsorBlockOutro: true,
  enableSponsorBlockInteraction: true,
  enableSponsorBlockSelfPromo: true,
  enableSponsorBlockPreview: true,
  enableSponsorBlockMusicOfftopic: true,
  enableSponsorBlockFiller: true,
  enableSponsorBlockExclusiveAccess: true,
  enableSponsorBlockHighlight: true,
  videoSpeed: 1,
  preferredVideoQuality: 'auto',
  enableDeArrow: true,
  enableDeArrowThumbnails: true,
  showDeArrowUnavailable: true,
  enableOLEDTheme: false,
  focusContainerColor: defaultThemeBackground,
  routeColor: defaultThemeBackground,
  enableFixedUI: (window.h5vcc) ? false : true,
  enableHqThumbnails: false,
  enableChapters: true,
  enableLongPress: true,
  enableShorts: true,
  dontCheckUpdateUntil: 0,
  enableWhoIsWatchingMenu: false,
  permanentlyEnableWhoIsWatchingMenu: false,
  enableWhosWatchingMenuOnAppExit: false,
  enableShowUserLanguage: true,
  enableShowOtherLanguages: false,
  enableCaptionStylePersistence: true,
  disableAutomaticCaptions: false,
  captionStyleSettings: null,
  captionRawKeyBackups: {},
  showWelcomeToast: true,
  enablePreviousNextButtons: true,
  enableSuperThanksButton: false,
  enableAIAskButton: false,
  enableSpeedControlsButton: true,
  enablePatchingVideoPlayer: true,
  enableMPButton: true,
  enableSwapMPWithPIP: false,
  enablePreviews: true,
  enableHideWatchedVideos: false,
  hideWatchedVideosThreshold: 80,
  hideWatchedVideosPages: [],
  enableHideEndScreenCards: false,
  enableYouThereRenderer: true,
  enableScreenDimming: false,
  dimmingTimeout: 60,
  dimmingOpacity: 0.5,
  enablePaidPromotionOverlay: true,
  speedSettingsIncrement: 0.25,
  videoPreferredCodec: 'any',
  launchToOnStartup: null,
  reloadHomeOnStartup: true,
  disabledSidebarContents: [],
  sidebarContentsOrder: [],
  showWatchLaterShortcut: false,
  disableChannelsOnSidebar: false,
  enableUpdater: true,
  autoFrameRate: false,
  autoFrameRatePauseVideoFor: 0,
  enableSigninReminder: false,
  sortSubscriptionsByAlphabet: false,
  enableClock: false,
  isClock12HourFormat: false,
  clockShowSeconds: false,
  clockHideWhenVideoPlaying: false,
  disableEnlargingThumbnails: false,
  enableShrinkingThumbnails: false,
  hideRelatedVideosPlayer: false,
};

let localConfig;

try {
  const saved = JSON.parse(window.localStorage[CONFIG_KEY]);
  localConfig = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
} catch (err) {
  console.warn('Config read failed:', err);
  localConfig = {};
}

// Older releases saved the player choice under a different key from the backup.
if (['any', 'vp9', 'av01', 'avc1'].includes(localConfig.preferredVideoCodec)) {
  localConfig.videoPreferredCodec = localConfig.preferredVideoCodec;
  delete localConfig.preferredVideoCodec;
}

// Migrate the former defaults once, preserving other manual-skip selections.
if (!localConfig.sponsorBlockManualDefaultsMigrated) {
  const manual = localConfig.sponsorBlockManualSkips;
  if (Array.isArray(manual) && manual.length === 3 &&
      ['intro', 'outro', 'filler'].every(category => manual.includes(category))) {
    localConfig.sponsorBlockManualSkips = [];
  }
  localConfig.sponsorBlockManualDefaultsMigrated = true;
  try {
    window.localStorage[CONFIG_KEY] = JSON.stringify(localConfig);
  } catch (error) {
    console.warn('Could not save WeTube SponsorBlock defaults:', error);
  }
}

export function configRead(key) {
  if (localConfig[key] === undefined) {
    console.warn('Populating key', key, 'with default value', defaultConfig[key]);
    const fallback = defaultConfig[key];
    if (Array.isArray(fallback)) localConfig[key] = [...fallback];
    else if (fallback && typeof fallback === 'object') localConfig[key] = { ...fallback };
    else localConfig[key] = fallback;
  }

  return localConfig[key];
}

export function configWrite(key, value) {
  console.info('Setting key', key, 'to', value);
  localConfig[key] = value;
  window.localStorage[CONFIG_KEY] = JSON.stringify(localConfig);
  configChangeEmitter.dispatchEvent(new CustomEvent('configChange', { detail: { key, value } }));
}

export function exportSettingsBackup() {
  const settings = portableSettings(localConfig, defaultConfig, { useDefaults: true });
  const json = JSON.stringify({ format: backupFormat, version: backupVersion, settings }, null, 2);
  if (new TextEncoder().encode(json).length > backupSizeLimit) throw new Error('Settings backup is too large');
  return json;
}

export function previewSettingsBackup(json) {
  if (typeof json !== 'string' || json.length > backupSizeLimit ||
      new TextEncoder().encode(json).length > backupSizeLimit) throw new Error('Settings backup is too large');
  const backup = JSON.parse(json);
  if (backup?.format !== backupFormat || backup.version !== backupVersion) {
    throw new Error('Unsupported settings backup version');
  }
  const settings = portableSettings(backup.settings, defaultConfig);
  if (!Object.keys(settings).length) throw new Error('No supported settings in backup');
  return settings;
}

export function restoreSettingsBackup(json) {
  const settings = previewSettingsBackup(json);
  const updated = { ...localConfig, ...settings };
  // Persist the whole validated import before updating live state or notifying listeners.
  window.localStorage[CONFIG_KEY] = JSON.stringify(updated);
  localConfig = updated;
  for (const [key, value] of Object.entries(settings)) {
    configChangeEmitter.dispatchEvent(new CustomEvent('configChange', { detail: { key, value } }));
  }
}

export const configChangeEmitter = {
  listeners: {},
  addEventListener(type, callback) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(callback);
  },
  removeEventListener(type, callback) {
    if (!this.listeners[type]) return;
    this.listeners[type] = this.listeners[type].filter(cb => cb !== callback);
  },
  dispatchEvent(event) {
    const type = event.type;
    if (!this.listeners[type]) return;
    this.listeners[type].forEach(cb => {
      try {
        cb.call(this, event)
      } catch (_) {};
    });
  }
};
