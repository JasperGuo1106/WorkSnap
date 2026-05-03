const { formatDate, getCycleRange } = require('../../utils/date');
const { getTheme, getSettings, saveSettings } = require('../../services/repository');

Page({
  data: {
    elderMode: false,
    themeColor: '#3B82F6',
    settings: {
      cycleStartDay: 1,
      dailyReminderEnabled: false,
      dailyReminderTime: '20:00'
    },
    cycleOptions: Array.from({ length: 28 }, (_, index) => `${index + 1}`),
    cycleIndex: 0,
    cyclePreview: ''
  },
  async onLoad() {
    await this.refreshData();
  },
  async onShow() {
    await this.refreshData();
  },
  async refreshData() {
    const [themeColor, settings] = await Promise.all([getTheme(), getSettings()]);
    const cycleRange = getCycleRange(formatDate(new Date()), settings.cycleStartDay);
    this.setData({
      elderMode: !!(settings && settings.elderMode),
      themeColor,
      settings,
      cycleIndex: Math.max((settings.cycleStartDay || 1) - 1, 0),
      cyclePreview: `${cycleRange.start} ~ ${cycleRange.end}`
    });
  },
  onCycleChange(event) {
    const cycleIndex = Number(event.detail.value);
    const cycleStartDay = Number(this.data.cycleOptions[cycleIndex]);
    const cycleRange = getCycleRange(formatDate(new Date()), cycleStartDay);
    this.setData({
      cycleIndex,
      'settings.cycleStartDay': cycleStartDay,
      cyclePreview: `${cycleRange.start} ~ ${cycleRange.end}`
    });
  },
  onReminderSwitch(event) {
    this.setData({
      'settings.dailyReminderEnabled': event.detail.value
    });
  },
  onReminderTimeChange(event) {
    this.setData({
      'settings.dailyReminderTime': event.detail.value
    });
  },
  async onSave() {
    await saveSettings(this.data.settings);
    getApp().globalData.settings = this.data.settings;
    wx.showToast({
      title: '已保存',
      icon: 'success'
    });
  }
});
