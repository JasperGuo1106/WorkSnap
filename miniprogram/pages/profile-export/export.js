const { formatDate } = require('../../utils/date');
const { getTheme, getSettings, exportRecords, importRecordsFromCsv } = require('../../services/repository');

Page({
  data: {
    elderMode: false,
    themeColor: '#3B82F6',
    exportTypes: ['日', '周', '月'],
    exportTypeValues: ['day', 'week', 'month'],
    exportTypeIndex: 1,
    exportTypeLabel: '周',
    exportDate: formatDate(new Date()),
    exportResultText: '',
    importResultText: '',
    lastExportFilePath: '',
    lastExportFileName: ''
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
  onExportTypeChange(event) {
    const exportTypeIndex = Number(event.detail.value);
    this.setData({
      exportTypeIndex,
      exportTypeLabel: this.data.exportTypes[exportTypeIndex]
    });
  },
  onExportDateChange(event) {
    this.setData({
      exportDate: event.detail.value
    });
  },
  async onExport() {
    const exportType = this.data.exportTypeValues[this.data.exportTypeIndex];
    const exportLabel = this.data.exportTypes[this.data.exportTypeIndex];
    const result = await exportRecords(exportType, this.data.exportDate);
    const filePath = `${wx.env.USER_DATA_PATH}/${result.fileName}`;

    try {
      wx.getFileSystemManager().writeFileSync(filePath, result.content, 'utf8');
      wx.setClipboardData({ data: result.content });
      this.setData({
        exportResultText: `已导出${exportLabel}维度，文件 ${result.fileName}，共 ${result.summary.recordCount} 笔，净收入 ${result.summary.netIncome}`,
        importResultText: '',
        lastExportFilePath: filePath,
        lastExportFileName: result.fileName
      });
      wx.showToast({
        title: '导出成功',
        icon: 'success'
      });
    } catch (error) {
      wx.showToast({
        title: '导出失败',
        icon: 'none'
      });
    }
  },
  async onShareExport() {
    if (!this.data.lastExportFilePath) {
      wx.showToast({
        title: '请先导出 CSV',
        icon: 'none'
      });
      return;
    }
    if (!wx.shareFileMessage) {
      wx.showToast({
        title: '当前微信版本不支持文件分享',
        icon: 'none'
      });
      return;
    }
    try {
      await new Promise((resolve, reject) => {
        wx.shareFileMessage({
          filePath: this.data.lastExportFilePath,
          fileName: this.data.lastExportFileName || '记工本.csv',
          success: resolve,
          fail: reject
        });
      });
    } catch (error) {
      wx.showToast({
        title: '分享失败',
        icon: 'none'
      });
    }
  },
  async onImport() {
    if (!wx.chooseMessageFile) {
      wx.showToast({
        title: '当前微信版本不支持从聊天导入文件',
        icon: 'none'
      });
      return;
    }
    try {
      const pick = await new Promise((resolve, reject) => {
        wx.chooseMessageFile({
          count: 1,
          type: 'file',
          extension: ['csv'],
          success: resolve,
          fail: reject
        });
      });
      const file = (pick && pick.tempFiles && pick.tempFiles[0]) || null;
      if (!file || !file.path) {
        return;
      }
      const content = wx.getFileSystemManager().readFileSync(file.path, 'utf8');
      const result = await importRecordsFromCsv(content);
      this.setData({
        importResultText: `导入完成：新增 ${result.importedCount}，更新 ${result.updatedCount}，跳过 ${result.skippedCount}，当前共 ${result.recordCount} 笔。`,
        exportResultText: ''
      });
      if (result.createdCustomCategories || result.createdPieceworkTypes || result.createdPieceworkProducts) {
        wx.showToast({
          title: '已导入并补齐配置',
          icon: 'success'
        });
        return;
      }
      wx.showToast({
        title: '导入成功',
        icon: 'success'
      });
    } catch (error) {
      wx.showToast({
        title: '导入失败',
        icon: 'none'
      });
    }
  }
});
