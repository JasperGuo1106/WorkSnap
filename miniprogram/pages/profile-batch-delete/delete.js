const { formatDate, getRangeByType } = require('../../utils/date');
const { buildCategoryList } = require('../../utils/constants');
const { summarizeRecords } = require('../../utils/stats');
const { getTheme, getSettings, getRecordsByRange, deleteRecordsByRange } = require('../../services/repository');

function buildRangeLabel(type, baseDate, settings) {
  const range = getRangeByType(type, baseDate, {
    cycleStartDay: settings && settings.cycleStartDay
  });
  return `${range.start} ~ ${range.end}`;
}

Page({
  data: {
    elderMode: false,
    themeColor: '#3B82F6',
    deleteTypes: ['日', '周', '月'],
    deleteTypeValues: ['day', 'week', 'month'],
    deleteTypeIndex: 0,
    deleteTypeLabel: '日',
    deleteDate: formatDate(new Date()),
    rangeLabel: '',
    previewCount: 0,
    previewTotalIncome: 0,
    previewNetIncome: 0,
    previewText: '',
    cycleStartDay: 1
  },
  async onLoad() {
    await this.refreshData();
  },
  async onShow() {
    await this.refreshData();
  },
  async refreshData() {
    const [themeColor, settings] = await Promise.all([getTheme(), getSettings()]);
    const normalizedSettings = settings || {};
    this.setData({
      elderMode: !!normalizedSettings.elderMode,
      themeColor,
      cycleStartDay: Number(normalizedSettings.cycleStartDay) || 1
    });
    await this.refreshPreview(normalizedSettings, themeColor);
  },
  async refreshPreview(settingsArg) {
    const settings = settingsArg || await getSettings();
    const deleteType = this.data.deleteTypeValues[this.data.deleteTypeIndex];
    const records = await getRecordsByRange(deleteType, this.data.deleteDate, {
      cycleStartDay: settings && settings.cycleStartDay
    });
    const summary = summarizeRecords(records, buildCategoryList(settings), { settings });
    const rangeLabel = buildRangeLabel(deleteType, this.data.deleteDate, settings);
    const deleteTypeLabel = this.data.deleteTypes[this.data.deleteTypeIndex];
    const previewText = records.length
      ? `将删除 ${deleteTypeLabel}维度 ${records.length} 笔记录，当前范围净收入 ${summary.netIncome} 元。`
      : `当前${deleteTypeLabel}维度范围内暂无记录。`;
    this.setData({
      rangeLabel,
      previewCount: records.length,
      previewTotalIncome: summary.totalIncome,
      previewNetIncome: summary.netIncome,
      previewText
    });
  },
  onDeleteTypeChange(event) {
    const deleteTypeIndex = Number(event.detail.value);
    this.setData({
      deleteTypeIndex,
      deleteTypeLabel: this.data.deleteTypes[deleteTypeIndex]
    }, () => {
      this.refreshPreview().catch(() => {});
    });
  },
  onDeleteDateChange(event) {
    this.setData({
      deleteDate: event.detail.value
    }, () => {
      this.refreshPreview().catch(() => {});
    });
  },
  onDelete() {
    if (!this.data.previewCount) {
      wx.showToast({
        title: '当前范围暂无可删除记录',
        icon: 'none'
      });
      return;
    }
    const deleteType = this.data.deleteTypeValues[this.data.deleteTypeIndex];
    const deleteTypeLabel = this.data.deleteTypes[this.data.deleteTypeIndex];
    wx.showModal({
      title: '批量删除记录',
      content: `确认删除${deleteTypeLabel}维度 ${this.data.rangeLabel} 的 ${this.data.previewCount} 笔记录吗？删除后不可恢复。`,
      confirmColor: '#DC2626',
      success: async (res) => {
        if (!res.confirm) {
          return;
        }
        const settings = await getSettings();
        const result = await deleteRecordsByRange(deleteType, this.data.deleteDate, {
          cycleStartDay: settings && settings.cycleStartDay
        });
        wx.showToast({
          title: `已删除 ${result.removedCount} 笔`,
          icon: 'success'
        });
        await this.refreshPreview(settings);
      }
    });
  }
});
