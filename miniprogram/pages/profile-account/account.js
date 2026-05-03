const { getOrCreateUserId, getTheme, getSettings } = require('../../services/repository');

Page({
  data: {
    userId: '',
    elderMode: false,
    themeColor: '#3B82F6'
  },
  async onLoad() {
    await this.refreshData();
  },
  async onShow() {
    await this.refreshData();
  },
  async refreshData() {
    const [userId, themeColor, settings] = await Promise.all([getOrCreateUserId(), getTheme(), getSettings()]);
    this.setData({
      userId,
      themeColor,
      elderMode: !!(settings && settings.elderMode)
    });
  },
  onCopyUserId() {
    wx.setClipboardData({
      data: this.data.userId
    });
  }
});
