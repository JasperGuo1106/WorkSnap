const { getSettings, getTheme } = require('./services/repository');
const { DEFAULT_SETTINGS, STORAGE_KEYS } = require('./utils/constants');

App({
  globalData: {
    themeColor: '#3B82F6',
    settings: null
  },
  async onLaunch() {
    const cachedThemeColor = wx.getStorageSync(STORAGE_KEYS.theme) || '#3B82F6';
    const cachedSettings = {
      ...DEFAULT_SETTINGS,
      ...(wx.getStorageSync(STORAGE_KEYS.settings) || {})
    };
    this.globalData.themeColor = cachedThemeColor;
    this.globalData.settings = cachedSettings;

    const [themeColor, settings] = await Promise.all([getTheme(), getSettings()]);
    this.globalData.themeColor = themeColor;
    this.globalData.settings = settings;
  }
});
