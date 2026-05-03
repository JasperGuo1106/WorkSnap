const { DEFAULT_SETTINGS, STORAGE_KEYS } = require('../utils/constants');

class LocalStorageAdapter {
  async getRecords() {
    return wx.getStorageSync(STORAGE_KEYS.records) || [];
  }

  async saveRecords(records) {
    wx.setStorageSync(STORAGE_KEYS.records, records);
    return records;
  }

  async getSettings() {
    const saved = wx.getStorageSync(STORAGE_KEYS.settings) || {};
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      baseSalary: {
        ...DEFAULT_SETTINGS.baseSalary,
        ...(saved.baseSalary || {})
      }
    };
  }

  async saveSettings(settings) {
    wx.setStorageSync(STORAGE_KEYS.settings, settings);
    return settings;
  }

  async getTheme() {
    return wx.getStorageSync(STORAGE_KEYS.theme) || '#3B82F6';
  }

  async saveTheme(color) {
    wx.setStorageSync(STORAGE_KEYS.theme, color);
    return color;
  }

  async getLastReminderDate() {
    return wx.getStorageSync(STORAGE_KEYS.lastReminderDate) || '';
  }

  async saveLastReminderDate(date) {
    wx.setStorageSync(STORAGE_KEYS.lastReminderDate, date);
    return date;
  }

  async getUserId() {
    return wx.getStorageSync(STORAGE_KEYS.userId) || '';
  }

  async saveUserId(userId) {
    wx.setStorageSync(STORAGE_KEYS.userId, userId);
    return userId;
  }

  async getCategoryUsage() {
    return wx.getStorageSync(STORAGE_KEYS.categoryUsage) || {};
  }

  async saveCategoryUsage(categoryUsage) {
    wx.setStorageSync(STORAGE_KEYS.categoryUsage, categoryUsage);
    return categoryUsage;
  }

  async getRecordCategoryPresets() {
    return wx.getStorageSync(STORAGE_KEYS.recordCategoryPresets) || {};
  }

  async saveRecordCategoryPresets(recordCategoryPresets) {
    wx.setStorageSync(STORAGE_KEYS.recordCategoryPresets, recordCategoryPresets);
    return recordCategoryPresets;
  }
}

class CloudStorageAdapter {
  async getRecords() {
    return [];
  }

  async saveRecords(records) {
    return records;
  }

  async getSettings() {
    return { ...DEFAULT_SETTINGS };
  }

  async saveSettings(settings) {
    return settings;
  }

  async getTheme() {
    return '#3B82F6';
  }

  async saveTheme(color) {
    return color;
  }

  async getLastReminderDate() {
    return '';
  }

  async saveLastReminderDate(date) {
    return date;
  }

  async getUserId() {
    return '';
  }

  async saveUserId(userId) {
    return userId;
  }

  async getCategoryUsage() {
    return {};
  }

  async saveCategoryUsage(categoryUsage) {
    return categoryUsage;
  }

  async getRecordCategoryPresets() {
    return {};
  }

  async saveRecordCategoryPresets(recordCategoryPresets) {
    return recordCategoryPresets;
  }
}

function createStorageAdapter(mode) {
  return mode === 'cloud' ? new CloudStorageAdapter() : new LocalStorageAdapter();
}

module.exports = {
  createStorageAdapter
};
