const { createStorageAdapter } = require('./storage-adapter');
const {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  buildCategoryList,
  getCategoryDefFromList,
  normalizePieceworkGroups
} = require('../utils/constants');
const { formatDate, getRangeByType, inRange } = require('../utils/date');
const { buildCsv } = require('../utils/export');
const { parseCsv } = require('../utils/csv');

function getAdapter() {
  const mode = wx.getStorageSync(STORAGE_KEYS.storageMode) || 'local';
  return createStorageAdapter(mode);
}

function sortRecords(records) {
  return [...records].sort((a, b) => {
    if (a.date === b.date) {
      return b.updatedAt - a.updatedAt;
    }
    return b.date.localeCompare(a.date);
  });
}

function numberize(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function toStoredFieldValue(value) {
  if (value === '' || value === null || typeof value === 'undefined') {
    return '';
  }
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : '';
}

function createUserId() {
  const stamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `TB_${stamp}_${random}`;
}

function normalizeBaseSalary(baseSalary) {
  const raw = baseSalary || {};
  const enabled = !!raw.enabled;
  const amount = Number(raw.amount ?? raw.fixedBaseSalary ?? raw.baseSalary ?? 0) || 0;
  const strategy = raw.strategy === 'monthly' || raw.strategy === 'offset' ? raw.strategy : 'daily';
  const targetProducts = Array.isArray(raw.targetProducts)
    ? raw.targetProducts
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .filter((item, index, list) => list.indexOf(item) === index)
    : [];
  const dailyTargetQuantity = Number(raw.dailyTargetQuantity) || 0;
  const unitPrice = Number(raw.unitPrice) || 0;
  return {
    enabled,
    amount,
    strategy,
    targetProducts,
    dailyTargetQuantity,
    unitPrice
  };
}

function normalizeProfile(profile) {
  const raw = profile || {};
  return {
    nickname: String(raw.nickname || '').trim(),
    avatarUrl: String(raw.avatarUrl || '').trim()
  };
}

function normalizeSettings(settings) {
  const merged = {
    ...DEFAULT_SETTINGS,
    ...(settings || {})
  };
  return {
    ...merged,
    customCategories: Array.isArray(merged.customCategories) ? merged.customCategories : [],
    pieceworkGroups: normalizePieceworkGroups(merged),
    elderMode: !!merged.elderMode,
    profile: normalizeProfile(merged.profile),
    baseSalary: normalizeBaseSalary(merged.baseSalary)
  };
}

function normalizeRecord(payload, settings) {
  const categoryList = buildCategoryList(settings);
  const def = getCategoryDefFromList(payload.category, categoryList);
  const hours = numberize(payload.hours);
  const quantity = numberize(payload.quantity);
  const unitPrice = numberize(payload.unitPrice);
  const inputAmount = numberize(payload.amount);
  let amount = 0;

  if (def.amountMode === 'multiply-hours') {
    amount = hours * unitPrice;
  } else if (def.amountMode === 'multiply-quantity') {
    amount = quantity * unitPrice;
  } else if (def.amountMode === 'amount') {
    amount = inputAmount;
  }

  if (def.sign < 0) {
    amount = -Math.abs(amount);
  }
  if (def.sign === 0) {
    amount = 0;
  }

  const pieceworkGroups = Array.isArray(def.pieceworkGroups) && def.pieceworkGroups.length
    ? def.pieceworkGroups
    : normalizePieceworkGroups(settings);
  const matchedPieceworkGroup = def.key === 'piecework'
    ? (pieceworkGroups.find((item) => item.typeLabel === payload.pieceworkTypeLabel) || pieceworkGroups[0])
    : null;

  return {
    id: payload.id || `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
    date: payload.date,
    category: def.key,
    pieceworkTypeLabel: matchedPieceworkGroup ? matchedPieceworkGroup.typeLabel : '',
    optionLabel: matchedPieceworkGroup
      ? ((matchedPieceworkGroup.products.includes(payload.optionLabel) && payload.optionLabel) || matchedPieceworkGroup.products[0])
      : (payload.optionLabel || def.options[0]),
    hours,
    quantity,
    unitPrice,
    amount: Math.round(amount * 100) / 100,
    note: payload.note || '',
    createdAt: payload.createdAt || Date.now(),
    updatedAt: Date.now()
  };
}

function buildCategoryPreset(record, def) {
  const preset = {
    optionLabel: record.optionLabel || '',
    pieceworkTypeLabel: def.key === 'piecework' ? (record.pieceworkTypeLabel || '') : '',
    hours: '',
    quantity: '',
    unitPrice: '',
    amount: '',
    updatedAt: Date.now()
  };

  if (def.amountMode === 'multiply-hours') {
    preset.hours = toStoredFieldValue(record.hours);
    preset.unitPrice = toStoredFieldValue(record.unitPrice);
  } else if (def.amountMode === 'multiply-quantity') {
    preset.unitPrice = toStoredFieldValue(record.unitPrice);
  } else if (def.amountMode === 'amount') {
    preset.amount = toStoredFieldValue(Math.abs(record.amount));
  }

  return preset;
}

async function getAllRecords() {
  const records = await getAdapter().getRecords();
  return sortRecords(records);
}

async function getRecordsByDate(date) {
  const records = await getAllRecords();
  return records.filter((item) => item.date === date);
}

async function upsertRecord(payload) {
  const adapter = getAdapter();
  const settings = normalizeSettings(await adapter.getSettings());
  const records = await adapter.getRecords();
  const record = normalizeRecord(payload, settings);
  const index = records.findIndex((item) => item.id === record.id);

  if (index > -1) {
    records[index] = record;
  } else {
    records.push(record);
  }

  await adapter.saveRecords(records);
  await markCategoryUsed(record.category);
  await saveRecordCategoryPreset(record.category, record, settings);
  return record;
}

async function deleteRecord(id) {
  const adapter = getAdapter();
  const records = await adapter.getRecords();
  const next = records.filter((item) => item.id !== id);
  await adapter.saveRecords(next);
  return next;
}

async function deleteRecordsByRange(type, baseDate, options = {}) {
  const adapter = getAdapter();
  const range = getRangeByType(type, baseDate, options);
  const records = await adapter.getRecords();
  const removedRecords = records.filter((item) => inRange(item.date, range.start, range.end));
  const nextRecords = records.filter((item) => !inRange(item.date, range.start, range.end));
  await adapter.saveRecords(nextRecords);
  return {
    range,
    removedCount: removedRecords.length,
    removedRecords: sortRecords(removedRecords),
    remainingCount: nextRecords.length
  };
}

async function getSettings() {
  const settings = await getAdapter().getSettings();
  return normalizeSettings(settings);
}

async function saveSettings(settings) {
  return getAdapter().saveSettings(settings);
}

async function getTheme() {
  return getAdapter().getTheme();
}

async function saveTheme(color) {
  return getAdapter().saveTheme(color);
}

async function getRecordsByRange(type, baseDate, options = {}) {
  const range = getRangeByType(type, baseDate, options);
  const records = await getAllRecords();
  return records.filter((item) => inRange(item.date, range.start, range.end));
}

async function exportRecords(type, baseDate) {
  const records = await getRecordsByRange(type, baseDate);
  const settings = await getSettings();
  const categoryList = buildCategoryList(settings);
  return buildCsv(records, type, baseDate, categoryList, settings);
}

function buildHeaderIndexMap(headerRow) {
  const map = {};
  headerRow.forEach((key, index) => {
    const name = String(key || '').trim();
    if (name) {
      map[name] = index;
    }
  });
  return map;
}

function findHeaderRowIndex(rows) {
  const required = ['日期', '分类', '选项', '工时', '数量', '单价', '金额', '备注'];
  return rows.findIndex((row) => {
    if (!Array.isArray(row) || row.length < required.length) {
      return false;
    }
    return required.every((name, index) => String(row[index] || '').trim() === name);
  });
}

function inferPieceworkTypeLabelByProduct(optionLabel, settings) {
  const label = String(optionLabel || '').trim();
  if (!label) {
    return '';
  }
  const groups = normalizePieceworkGroups(settings);
  const matched = groups.filter((group) => Array.isArray(group.products) && group.products.includes(label));
  return matched.length === 1 ? matched[0].typeLabel : '';
}

function ensureCustomCategory(nextSettings, key, label, sign) {
  const existed = Array.isArray(nextSettings.customCategories)
    ? nextSettings.customCategories
    : [];
  if (existed.some((item) => item && item.key === key)) {
    return false;
  }
  nextSettings.customCategories = existed.concat({
    key,
    label,
    sign: Number(sign) || 1,
    color: ''
  });
  return true;
}

function ensurePieceworkGroup(nextSettings, typeLabel) {
  const normalized = normalizePieceworkGroups(nextSettings);
  const label = String(typeLabel || '').trim();
  if (!label) {
    return false;
  }
  if (normalized.some((group) => group.typeLabel === label)) {
    nextSettings.pieceworkGroups = normalized;
    return false;
  }
  nextSettings.pieceworkGroups = normalized.concat({
    typeLabel: label,
    products: ['产品A']
  });
  return true;
}

function ensurePieceworkProduct(nextSettings, typeLabel, productLabel) {
  const typeText = String(typeLabel || '').trim();
  const productText = String(productLabel || '').trim();
  if (!typeText || !productText) {
    return false;
  }
  const normalized = normalizePieceworkGroups(nextSettings);
  const index = normalized.findIndex((group) => group.typeLabel === typeText);
  if (index < 0) {
    nextSettings.pieceworkGroups = normalized;
    return false;
  }
  const group = normalized[index];
  if (Array.isArray(group.products) && group.products.includes(productText)) {
    nextSettings.pieceworkGroups = normalized;
    return false;
  }
  normalized[index] = {
    ...group,
    products: (Array.isArray(group.products) ? group.products : []).concat(productText)
  };
  nextSettings.pieceworkGroups = normalized;
  return true;
}

async function importRecordsFromCsv(csvText) {
  const adapter = getAdapter();
  const settings = normalizeSettings(await adapter.getSettings());
  const existingRecords = await adapter.getRecords();
  const existingById = new Map(existingRecords.map((item) => [item.id, item]));
  const existingByFingerprint = new Map();
  existingRecords.forEach((item) => {
    const key = `${item.date}|${item.category}|${item.pieceworkTypeLabel || ''}|${item.optionLabel || ''}|${item.hours || 0}|${item.quantity || 0}|${item.unitPrice || 0}|${item.amount || 0}|${item.note || ''}`;
    existingByFingerprint.set(key, item);
  });

  const rows = parseCsv(csvText);
  const headerIndex = findHeaderRowIndex(rows);
  if (headerIndex < 0) {
    throw new Error('无法识别 CSV 表头');
  }
  const headerRow = rows[headerIndex];
  const indexMap = buildHeaderIndexMap(headerRow);
  const dataRows = rows.slice(headerIndex + 1);

  const nextSettings = { ...settings };
  let createdCustomCategories = 0;
  let createdPieceworkTypes = 0;
  let createdPieceworkProducts = 0;

  const categoryList = buildCategoryList(settings);
  const categoryByLabel = new Map();
  const createdCustomCategoryByLabel = new Map();
  categoryList.forEach((item) => {
    const label = String(item.label || '').trim();
    if (label && !categoryByLabel.has(label)) {
      categoryByLabel.set(label, item.key);
    }
  });

  let importedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  const nextRecords = [...existingRecords];

  dataRows.forEach((row) => {
    if (!Array.isArray(row) || row.length < 2) {
      return;
    }

    const date = String(row[indexMap['日期']] || '').trim();
    const categoryLabel = String(row[indexMap['分类']] || '').trim();
    const optionLabel = String(row[indexMap['选项']] || '').trim();
    const note = String(row[indexMap['备注']] || '').trim();

    if (!date || !categoryLabel) {
      skippedCount += 1;
      return;
    }

    const rawCategoryKey = String(row[indexMap['分类Key']] || '').trim();
    let categoryKey = rawCategoryKey || categoryByLabel.get(categoryLabel) || '';

    const hours = row[indexMap['工时']] || '';
    const quantity = row[indexMap['数量']] || '';
    const unitPrice = row[indexMap['单价']] || '';
    const amount = row[indexMap['金额']] || '';

    if (!categoryKey && categoryLabel) {
      const reusedKey = createdCustomCategoryByLabel.get(categoryLabel);
      if (reusedKey) {
        categoryKey = reusedKey;
      } else {
        const fallbackKey = `custom_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
        const sign = Number(amount) < 0 ? -1 : 1;
        if (ensureCustomCategory(nextSettings, fallbackKey, categoryLabel, sign)) {
          createdCustomCategories += 1;
          createdCustomCategoryByLabel.set(categoryLabel, fallbackKey);
        }
        categoryKey = fallbackKey;
      }
    }

    if (!categoryKey) {
      skippedCount += 1;
      return;
    }

    let pieceworkTypeLabel = String(row[indexMap['计件类型']] || '').trim();
    if (categoryKey === 'piecework' && !pieceworkTypeLabel) {
      pieceworkTypeLabel = inferPieceworkTypeLabelByProduct(optionLabel, nextSettings);
    }

    if (categoryKey === 'piecework') {
      if (pieceworkTypeLabel && ensurePieceworkGroup(nextSettings, pieceworkTypeLabel)) {
        createdPieceworkTypes += 1;
      }
      if (pieceworkTypeLabel && optionLabel && ensurePieceworkProduct(nextSettings, pieceworkTypeLabel, optionLabel)) {
        createdPieceworkProducts += 1;
      }
    }

    const recordId = String(row[indexMap['记录ID']] || '').trim();
    const payload = {
      id: recordId || '',
      date,
      category: categoryKey,
      pieceworkTypeLabel,
      optionLabel,
      hours,
      quantity,
      unitPrice,
      amount,
      note
    };

    const normalizedRecord = normalizeRecord(payload, normalizeSettings(nextSettings));
    const fingerprint = `${normalizedRecord.date}|${normalizedRecord.category}|${normalizedRecord.pieceworkTypeLabel || ''}|${normalizedRecord.optionLabel || ''}|${normalizedRecord.hours || 0}|${normalizedRecord.quantity || 0}|${normalizedRecord.unitPrice || 0}|${normalizedRecord.amount || 0}|${normalizedRecord.note || ''}`;

    if (recordId && existingById.has(recordId)) {
      const existed = existingById.get(recordId);
      const merged = {
        ...normalizedRecord,
        id: existed.id,
        createdAt: existed.createdAt
      };
      const index = nextRecords.findIndex((item) => item.id === existed.id);
      if (index > -1) {
        nextRecords[index] = merged;
      }
      updatedCount += 1;
      return;
    }

    if (existingByFingerprint.has(fingerprint)) {
      const existed = existingByFingerprint.get(fingerprint);
      const merged = {
        ...normalizedRecord,
        id: existed.id,
        createdAt: existed.createdAt
      };
      const index = nextRecords.findIndex((item) => item.id === existed.id);
      if (index > -1) {
        nextRecords[index] = merged;
      }
      updatedCount += 1;
      return;
    }

    nextRecords.push(normalizedRecord);
    importedCount += 1;
  });

  const settingsChanged = JSON.stringify(settings.customCategories) !== JSON.stringify(nextSettings.customCategories)
    || JSON.stringify(settings.pieceworkGroups) !== JSON.stringify(nextSettings.pieceworkGroups);

  if (settingsChanged) {
    await adapter.saveSettings(nextSettings);
    getApp().globalData.settings = nextSettings;
  }

  await adapter.saveRecords(nextRecords);
  return {
    importedCount,
    updatedCount,
    skippedCount,
    createdCustomCategories,
    createdPieceworkTypes,
    createdPieceworkProducts,
    recordCount: nextRecords.length
  };
}

async function getReminderState(date) {
  const adapter = getAdapter();
  const settings = normalizeSettings(await adapter.getSettings());
  const lastReminderDate = await adapter.getLastReminderDate();
  const dailyRecords = await getRecordsByDate(date);
  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return {
    shouldRemind: settings.dailyReminderEnabled
      && currentTime >= settings.dailyReminderTime
      && lastReminderDate !== date
      && dailyRecords.length === 0,
    reminderTime: settings.dailyReminderTime
  };
}

async function markReminderShown(date) {
  return getAdapter().saveLastReminderDate(date);
}

async function getOrCreateUserId() {
  const adapter = getAdapter();
  const existed = await adapter.getUserId();
  if (existed) {
    return existed;
  }
  const nextUserId = createUserId();
  await adapter.saveUserId(nextUserId);
  return nextUserId;
}

async function getCategoryUsage() {
  return getAdapter().getCategoryUsage();
}

async function getRecordCategoryPresets() {
  return getAdapter().getRecordCategoryPresets();
}

async function saveRecordCategoryPreset(categoryKey, record, settings) {
  if (!categoryKey || !record) {
    return getRecordCategoryPresets();
  }
  const adapter = getAdapter();
  const normalizedSettings = settings || normalizeSettings(await adapter.getSettings());
  const categoryList = buildCategoryList(normalizedSettings);
  const def = getCategoryDefFromList(categoryKey, categoryList);
  const current = await adapter.getRecordCategoryPresets();
  const next = {
    ...current,
    [categoryKey]: buildCategoryPreset(record, def)
  };
  await adapter.saveRecordCategoryPresets(next);
  return next;
}

async function markCategoryUsed(categoryKey) {
  const adapter = getAdapter();
  const current = await adapter.getCategoryUsage();
  const next = {
    ...current,
    [categoryKey]: {
      count: ((current[categoryKey] && current[categoryKey].count) || 0) + 1,
      lastUsedAt: Date.now()
    }
  };
  await adapter.saveCategoryUsage(next);
  return next;
}

async function getPreferredCategoryKey() {
  const usage = await getCategoryUsage();
  const ranked = Object.keys(usage)
    .sort((left, right) => {
      const leftItem = usage[left] || {};
      const rightItem = usage[right] || {};
      if ((rightItem.count || 0) === (leftItem.count || 0)) {
        return (rightItem.lastUsedAt || 0) - (leftItem.lastUsedAt || 0);
      }
      return (rightItem.count || 0) - (leftItem.count || 0);
    });
  return ranked[0] || '';
}

module.exports = {
  formatDate,
  getAllRecords,
  getRecordsByDate,
  upsertRecord,
  deleteRecord,
  deleteRecordsByRange,
  getSettings,
  saveSettings,
  getTheme,
  saveTheme,
  getRecordsByRange,
  exportRecords,
  importRecordsFromCsv,
  getReminderState,
  markReminderShown,
  getOrCreateUserId,
  getPreferredCategoryKey,
  getRecordCategoryPresets
};
