const { getTheme, getSettings, saveSettings } = require('../../services/repository');
const { normalizePieceworkGroups } = require('../../utils/constants');

function buildKey() {
  return `custom_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}

function buildRows(settings) {
  const raw = Array.isArray(settings && settings.customCategories) ? settings.customCategories : [];
  const signValues = [1, -1, 0];
  return raw.map((item) => {
    const sign = Number(item && item.sign);
    const signIndex = Math.max(signValues.indexOf(sign), 0);
    return {
      key: String((item && item.key) || buildKey()),
      label: String((item && item.label) || ''),
      sign: signValues[signIndex],
      signIndex,
      color: (item && item.color) || ''
    };
  });
}

function buildPieceworkGroups(settings) {
  return normalizePieceworkGroups(settings).map((group) => ({
    typeLabel: group.typeLabel,
    products: group.products.map((label) => ({ label }))
  }));
}

Page({
  data: {
    elderMode: false,
    themeColor: '#3B82F6',
    rows: [],
    pieceworkGroups: [],
    signOptions: ['收入', '扣款', '不计'],
    signValues: [1, -1, 0]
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
      rows: buildRows(settings),
      pieceworkGroups: buildPieceworkGroups(settings)
    });
  },
  onLabelInput(event) {
    const index = Number(event.currentTarget.dataset.index);
    const rows = [...this.data.rows];
    const row = rows[index];
    if (!row) {
      return;
    }
    row.label = event.detail.value;
    this.setData({ rows });
  },
  onSignChange(event) {
    const index = Number(event.currentTarget.dataset.index);
    const signIndex = Number(event.detail.value);
    const rows = [...this.data.rows];
    const row = rows[index];
    if (!row) {
      return;
    }
    row.signIndex = signIndex;
    row.sign = this.data.signValues[signIndex];
    this.setData({ rows });
  },
  onAdd() {
    this.setData({
      rows: this.data.rows.concat({
        key: buildKey(),
        label: '',
        sign: 1,
        signIndex: 0,
        color: ''
      })
    });
  },
  onPieceworkTypeInput(event) {
    const index = Number(event.currentTarget.dataset.index);
    const pieceworkGroups = [...this.data.pieceworkGroups];
    const group = pieceworkGroups[index];
    if (!group) {
      return;
    }
    group.typeLabel = event.detail.value;
    this.setData({ pieceworkGroups });
  },
  onPieceworkProductInput(event) {
    const groupIndex = Number(event.currentTarget.dataset.groupIndex);
    const productIndex = Number(event.currentTarget.dataset.productIndex);
    const pieceworkGroups = [...this.data.pieceworkGroups];
    const group = pieceworkGroups[groupIndex];
    if (!group || !group.products[productIndex]) {
      return;
    }
    group.products[productIndex].label = event.detail.value;
    this.setData({ pieceworkGroups });
  },
  onAddPieceworkGroup() {
    this.setData({
      pieceworkGroups: this.data.pieceworkGroups.concat({
        typeLabel: '',
        products: [{ label: '' }]
      })
    });
  },
  onRemovePieceworkGroup(event) {
    const index = Number(event.currentTarget.dataset.index);
    if (this.data.pieceworkGroups.length <= 1) {
      wx.showToast({
        title: '至少保留一个计件类型',
        icon: 'none'
      });
      return;
    }
    this.setData({
      pieceworkGroups: this.data.pieceworkGroups.filter((_, itemIndex) => itemIndex !== index)
    });
  },
  onAddPieceworkProduct(event) {
    const groupIndex = Number(event.currentTarget.dataset.groupIndex);
    const pieceworkGroups = [...this.data.pieceworkGroups];
    const group = pieceworkGroups[groupIndex];
    if (!group) {
      return;
    }
    group.products = group.products.concat({ label: '' });
    this.setData({ pieceworkGroups });
  },
  onRemovePieceworkProduct(event) {
    const groupIndex = Number(event.currentTarget.dataset.groupIndex);
    const productIndex = Number(event.currentTarget.dataset.productIndex);
    const pieceworkGroups = [...this.data.pieceworkGroups];
    const group = pieceworkGroups[groupIndex];
    if (!group) {
      return;
    }
    if (group.products.length <= 1) {
      wx.showToast({
        title: '每个计件类型至少保留一个产品',
        icon: 'none'
      });
      return;
    }
    group.products = group.products.filter((_, itemIndex) => itemIndex !== productIndex);
    this.setData({ pieceworkGroups });
  },
  onRemove(event) {
    const index = Number(event.currentTarget.dataset.index);
    const next = this.data.rows.filter((_, itemIndex) => itemIndex !== index);
    this.setData({
      rows: next
    });
  },
  async onSave() {
    const [themeColor, settings] = await Promise.all([getTheme(), getSettings()]);
    const customCategories = this.data.rows
      .map((item) => ({
        key: String(item.key || '').trim(),
        label: String(item.label || '').trim(),
        sign: Number(item.sign),
        color: item.color || ''
      }))
      .filter((item) => item.key && item.label);
    const pieceworkGroups = normalizePieceworkGroups({
      pieceworkGroups: this.data.pieceworkGroups.map((group) => ({
        typeLabel: group.typeLabel,
        products: group.products.map((product) => product.label)
      }))
    });

    const nextSettings = {
      ...settings,
      customCategories,
      pieceworkGroups
    };
    await saveSettings(nextSettings);
    getApp().globalData.settings = nextSettings;
    this.setData({
      themeColor
    });
    wx.showToast({
      title: '已保存',
      icon: 'success'
    });
  }
});
