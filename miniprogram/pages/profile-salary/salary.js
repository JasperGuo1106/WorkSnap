const { getSettings, saveSettings, getTheme } = require('../../services/repository');

function normalizeBaseSalary(baseSalary) {
  const raw = baseSalary || {};
  return {
    enabled: !!raw.enabled,
    amount: Number(raw.amount ?? raw.fixedBaseSalary ?? 0) || 0
  };
}

function buildViewData(settings) {
  const baseSalary = normalizeBaseSalary(settings.baseSalary || {});
  return {
    settings: {
      ...settings,
      baseSalary
    }
  };
}

Page({
  data: {
    elderMode: false,
    themeColor: '#3B82F6',
    settings: {
      baseSalary: {}
    }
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
      themeColor,
      ...buildViewData(settings)
    });
  },
  updateBaseSalary(nextBaseSalary) {
    this.setData(buildViewData({
      ...this.data.settings,
      baseSalary: {
        ...this.data.settings.baseSalary,
        ...nextBaseSalary
      }
    }));
  },
  onBaseSalarySwitch(event) {
    this.updateBaseSalary({
      enabled: event.detail.value
    });
  },
  onBaseSalaryAmountInput(event) {
    this.updateBaseSalary({
      amount: event.detail.value
    });
  },
  async onSave() {
    const baseSalary = normalizeBaseSalary(this.data.settings.baseSalary || {});
    if (baseSalary.enabled && baseSalary.amount < 0) {
      wx.showToast({
        title: '基本工资不能小于 0',
        icon: 'none'
      });
      return;
    }
    const nextSettings = {
      ...this.data.settings,
      baseSalary
    };
    await saveSettings(nextSettings);
    getApp().globalData.settings = nextSettings;
    this.setData(buildViewData(nextSettings));
    wx.showToast({
      title: '已保存',
      icon: 'success'
    });
  }
});
