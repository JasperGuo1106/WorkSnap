const { THEME_PRESETS } = require('../../utils/constants');
const { getTheme, getSettings, saveTheme } = require('../../services/repository');

Page({
  data: {
    elderMode: false,
    themeColor: '#3B82F6',
    themeOptions: THEME_PRESETS
  },
  async onLoad() {
    await this.refreshData();
  },
  async onShow() {
    await this.refreshData();
  },
  async refreshData() {
    const [themeColor, settings] = await Promise.all([getTheme(), getSettings()]);
    this.setData({
      elderMode: !!(settings && settings.elderMode),
      themeColor
    });
  },
  onSelectTheme(event) {
    this.setData({
      themeColor: event.currentTarget.dataset.value
    });
  },
  async onSave() {
    await saveTheme(this.data.themeColor);
    getApp().globalData.themeColor = this.data.themeColor;
    const pages = getCurrentPages();
    pages.forEach((page) => {
      if (page && typeof page.getTabBar === 'function') {
        const tabBar = page.getTabBar();
        if (tabBar && typeof tabBar.syncThemeColor === 'function') {
          tabBar.syncThemeColor(this.data.themeColor);
        }
      }
      if (page && page.route === 'pages/settings/settings' && typeof page.setData === 'function') {
        page.setData({
          themeColor: this.data.themeColor
        });
      }
    });
    wx.showToast({
      title: '主题已保存',
      icon: 'success'
    });
  }
});
