const {
  formatDate,
  getAllRecords,
  getRecordsByDate,
  upsertRecord,
  deleteRecord,
  getTheme,
  getSettings,
  getReminderState,
  markReminderShown,
  getPreferredCategoryKey,
  getRecordCategoryPresets
} = require('../../services/repository');
const { CATEGORY_DEFS, buildCategoryList, getCategoryDefFromList } = require('../../utils/constants');
const { addMonths, parseDate, formatMonth, getMonthMatrix } = require('../../utils/date');
const { buildShareOptions, showPageShareMenu } = require('../../utils/share');
const { summarizeRecords, buildDayMarkers, formatRecordValue } = require('../../utils/stats');

function getCategoryIndexByKey(categoryKey, categoryList = CATEGORY_DEFS) {
  const index = categoryList.findIndex((item) => item.key === categoryKey);
  return index > -1 ? index : 0;
}

function toInputValue(value) {
  if (value === 0) {
    return '0';
  }
  if (value === '' || value === null || typeof value === 'undefined') {
    return '';
  }
  return String(value);
}

function getPieceworkUnitLabel(typeLabel) {
  const normalized = String(typeLabel || '').trim().replace(/^按/, '');
  return normalized || '件';
}

function buildQuickHourList(def, currentHours) {
  const quickHours = Array.isArray(def && def.quickHours) ? def.quickHours : [];
  const currentValue = toInputValue(currentHours);
  return quickHours.map((item) => {
    const value = toInputValue(item);
    return {
      value,
      label: `${value}小时`,
      active: currentValue === value
    };
  });
}

function buildPieceworkRecentCombos(records, limit = 4) {
  const result = [];
  const seen = {};
  (records || []).forEach((item) => {
    if (item.category !== 'piecework') {
      return;
    }
    const typeLabel = String(item.pieceworkTypeLabel || '').trim() || '按件';
    const optionLabel = String(item.optionLabel || '').trim();
    if (!optionLabel) {
      return;
    }
    const key = `${typeLabel}__${optionLabel}`;
    if (seen[key]) {
      return;
    }
    seen[key] = true;
    result.push({
      key,
      typeLabel,
      optionLabel,
      unitLabel: getPieceworkUnitLabel(typeLabel),
      label: `${typeLabel} · ${optionLabel}`
    });
  });
  return result.slice(0, limit);
}

function normalizeEditorForm(form = {}, fallbackDate = '') {
  return {
    ...form,
    date: form.date || fallbackDate,
    category: form.category || CATEGORY_DEFS[0].key,
    pieceworkTypeLabel: form.pieceworkTypeLabel || '',
    optionLabel: form.optionLabel || '',
    hours: toInputValue(form.hours),
    quantity: toInputValue(form.quantity),
    unitPrice: toInputValue(form.unitPrice),
    amount: toInputValue(form.amount),
    note: form.note || ''
  };
}

function buildDefaultForm(date, categoryKey = CATEGORY_DEFS[0].key, categoryList = CATEGORY_DEFS) {
  const categoryIndex = getCategoryIndexByKey(categoryKey, categoryList);
  const def = categoryList[categoryIndex] || categoryList[0];
  const pieceworkGroups = Array.isArray(def.pieceworkGroups) && def.pieceworkGroups.length
    ? def.pieceworkGroups
    : [];
  const defaultPieceworkGroup = pieceworkGroups[0];
  return {
    date,
    category: def.key,
    pieceworkTypeLabel: defaultPieceworkGroup ? defaultPieceworkGroup.typeLabel : '',
    optionLabel: defaultPieceworkGroup ? defaultPieceworkGroup.products[0] : def.options[0],
    hours: '',
    quantity: '',
    unitPrice: '',
    amount: '',
    note: ''
  };
}

function getCommonFormFields(form = {}) {
  return {
    date: form.date || '',
    note: form.note || ''
  };
}

function getCompatibleCarryFields(form, currentDef, nextDef) {
  const carry = getCommonFormFields(form);
  if (!currentDef || !nextDef || currentDef.amountMode !== nextDef.amountMode) {
    return carry;
  }
  if (nextDef.amountMode === 'multiply-hours') {
    carry.hours = form.hours || '';
    carry.unitPrice = form.unitPrice || '';
  } else if (nextDef.amountMode === 'multiply-quantity') {
    carry.quantity = form.quantity || '';
    carry.unitPrice = form.unitPrice || '';
  } else if (nextDef.amountMode === 'amount') {
    carry.amount = form.amount || '';
  }
  return carry;
}

function buildEditorFlags(def) {
  return {
    showHoursFields: def.amountMode === 'multiply-hours',
    showQuantityFields: def.amountMode === 'multiply-quantity',
    showAmountField: def.amountMode === 'amount',
    showPieceworkTypeField: def.key === 'piecework'
  };
}

function getPieceworkGroups(def) {
  return Array.isArray(def && def.pieceworkGroups) && def.pieceworkGroups.length
    ? def.pieceworkGroups
    : [];
}

function getPieceworkSelection(def, currentTypeLabel, currentOptionLabel) {
  const groups = getPieceworkGroups(def);
  if (!groups.length) {
    return {
      pieceworkTypeList: [],
      pieceworkTypeIndex: 0,
      optionList: buildOptionList(def, currentOptionLabel),
      optionIndex: 0,
      pieceworkTypeLabel: '',
      optionLabel: currentOptionLabel || ''
    };
  }

  const activeGroup = groups.find((item) => item.typeLabel === currentTypeLabel) || groups[0];
  const optionList = activeGroup.products.length ? activeGroup.products : ['默认产品'];
  const optionLabel = optionList.includes(currentOptionLabel) ? currentOptionLabel : optionList[0];

  return {
    pieceworkTypeList: groups.map((item) => item.typeLabel),
    pieceworkTypeIndex: Math.max(groups.findIndex((item) => item.typeLabel === activeGroup.typeLabel), 0),
    optionList,
    optionIndex: Math.max(optionList.findIndex((item) => item === optionLabel), 0),
    pieceworkTypeLabel: activeGroup.typeLabel,
    optionLabel
  };
}

function buildOptionList(def, currentOptionLabel) {
  const options = Array.isArray(def.options) ? [...def.options] : [];
  if (currentOptionLabel && !options.includes(currentOptionLabel)) {
    options.push(currentOptionLabel);
  }
  return options;
}

function prepareFormForCategory({
  date,
  categoryKey,
  categoryList,
  recentPreset = {},
  baseForm = {},
  useRecentPreset = true
}) {
  const fallbackDate = date || baseForm.date || '';
  const defaultForm = buildDefaultForm(fallbackDate, categoryKey, categoryList);
  const merged = normalizeEditorForm({
    ...defaultForm,
    ...(useRecentPreset ? recentPreset : {}),
    ...baseForm,
    date: baseForm.date || fallbackDate,
    category: categoryKey
  }, fallbackDate);
  const def = getCategoryDefFromList(categoryKey, categoryList);
  const pieceworkSelection = def.key === 'piecework'
    ? getPieceworkSelection(def, merged.pieceworkTypeLabel, merged.optionLabel)
    : null;
  const optionList = pieceworkSelection ? pieceworkSelection.optionList : buildOptionList(def, merged.optionLabel);
  const optionLabel = pieceworkSelection
    ? pieceworkSelection.optionLabel
    : ((optionList.includes(merged.optionLabel) && merged.optionLabel) || optionList[0] || '');

  return {
    ...merged,
    category: def.key,
    pieceworkTypeLabel: pieceworkSelection ? pieceworkSelection.pieceworkTypeLabel : '',
    optionLabel
  };
}

function buildEditorState(form, categoryList) {
  const normalizedForm = normalizeEditorForm(form, form.date);
  const categoryIndex = getCategoryIndexByKey(normalizedForm.category, categoryList);
  const activeDef = categoryList[categoryIndex] || categoryList[0] || CATEGORY_DEFS[0];
  const pieceworkSelection = activeDef.key === 'piecework'
    ? getPieceworkSelection(activeDef, normalizedForm.pieceworkTypeLabel, normalizedForm.optionLabel)
    : null;
  const optionList = pieceworkSelection
    ? pieceworkSelection.optionList
    : buildOptionList(activeDef, normalizedForm.optionLabel);
  const optionLabel = pieceworkSelection
    ? pieceworkSelection.optionLabel
    : ((optionList.includes(normalizedForm.optionLabel) && normalizedForm.optionLabel) || optionList[0] || '');
  const pieceworkTypeLabel = pieceworkSelection ? pieceworkSelection.pieceworkTypeLabel : '';

  return {
    categoryIndex,
    optionIndex: pieceworkSelection
      ? pieceworkSelection.optionIndex
      : Math.max(optionList.findIndex((item) => item === optionLabel), 0),
    optionList,
    quickHourList: buildQuickHourList(activeDef, normalizedForm.hours),
    pieceworkTypeList: pieceworkSelection ? pieceworkSelection.pieceworkTypeList : [],
    pieceworkTypeIndex: pieceworkSelection ? pieceworkSelection.pieceworkTypeIndex : 0,
    pieceworkUnitLabel: activeDef.key === 'piecework' ? getPieceworkUnitLabel(pieceworkTypeLabel) : '',
    activeDef,
    ...buildEditorFlags(activeDef),
    formPreviewAmount: getFormPreviewAmount({
      ...normalizedForm,
      pieceworkTypeLabel,
      optionLabel
    }, activeDef),
    form: {
      ...normalizedForm,
      pieceworkTypeLabel,
      optionLabel
    }
  };
}

function countWorkDays(records) {
  const workingDays = {};
  records.forEach((item) => {
    if (item.category !== 'rest' && item.category !== 'deduction') {
      workingDays[item.date] = true;
    }
  });
  return Object.keys(workingDays).length;
}

function buildMonthSummary(records, categoryList, settings) {
  const summary = summarizeRecords(records, categoryList, { settings });
  const subsidyTotal = (summary.categoryTotals.subsidy && summary.categoryTotals.subsidy.amount) || 0;
  const pieceworkTotal = (summary.categoryTotals.piecework && summary.categoryTotals.piecework.amount) || 0;
  const pieceworkQuantity = records
    .filter((item) => item.category === 'piecework')
    .reduce((result, item) => result + (Number(item.quantity) || 0), 0);
  return {
    monthTotalIncome: summary.totalIncome,
    monthNetIncome: summary.netIncome,
    monthHours: summary.totalHours,
    subsidyIncome: subsidyTotal,
    workDays: countWorkDays(records),
    pieceworkIncome: pieceworkTotal,
    pieceworkQuantity
  };
}

function getRecordOptionLabel(record) {
  if (record.category === 'piecework' && record.pieceworkTypeLabel) {
    return `${record.pieceworkTypeLabel} · ${record.optionLabel}`;
  }
  return record.optionLabel;
}

function getFormPreviewAmount(form, activeDef) {
  const sign = Number(activeDef.sign) || 0;
  if (!activeDef || sign === 0) {
    return 0;
  }
  if (activeDef.amountMode === 'multiply-hours') {
    return (Number(form.hours) || 0) * (Number(form.unitPrice) || 0) * sign;
  }
  if (activeDef.amountMode === 'multiply-quantity') {
    return (Number(form.quantity) || 0) * (Number(form.unitPrice) || 0) * sign;
  }
  return (Number(form.amount) || 0) * sign;
}

Page({
  data: {
    weekdays: ['一', '二', '三', '四', '五', '六', '日'],
    selectedDate: '',
    monthDate: '',
    monthLabel: '',
    themeColor: '#3B82F6',
    calendarDays: [],
    dailyRecords: [],
    summary: {
      totalIncome: 0,
      totalExpense: 0,
      netIncome: 0,
      recordCount: 0
    },
    monthSummary: {
      monthTotalIncome: 0,
      monthNetIncome: 0,
      monthHours: 0,
      subsidyIncome: 0,
      workDays: 0,
      pieceworkIncome: 0,
      pieceworkQuantity: 0
    },
    elderMode: false,
    reminderVisible: false,
    reminderText: '',
    categoryList: CATEGORY_DEFS,
    categoryLabels: CATEGORY_DEFS.map((item) => item.label),
    optionList: CATEGORY_DEFS[0].options,
    formPreviewAmount: 0,
    quickHourList: [],
    dayPanelVisible: false,
    dayPanelClosing: false,
    editorVisible: false,
    editorClosing: false,
    editorTitle: '新增记录',
    preferredCategoryKey: CATEGORY_DEFS[0].key,
    categoryIndex: 0,
    optionIndex: 0,
    form: buildDefaultForm(''),
    activeDef: CATEGORY_DEFS[0],
    pieceworkRecentCombos: [],
    pieceworkTypeList: [],
    pieceworkTypeIndex: 0,
    pieceworkUnitLabel: '件',
    saveFeedbackVisible: false,
    saveFeedbackTitle: '',
    saveFeedbackDesc: '',
    ...buildEditorFlags(CATEGORY_DEFS[0]),
    currentRecordId: ''
  },
  showShareMenu() {
    showPageShareMenu();
  },
  syncTabBar() {
    const tabBar = typeof this.getTabBar === 'function' ? this.getTabBar() : null;
    const app = getApp();
    if (!tabBar || typeof tabBar.syncFromPage !== 'function') {
      return;
    }
    tabBar.syncFromPage({
      selected: 0,
      themeColor: (app && app.globalData && app.globalData.themeColor) || this.data.themeColor || '#3B82F6',
      elderMode: !!(app && app.globalData && app.globalData.settings && app.globalData.settings.elderMode),
      hidden: !!(this.data.editorVisible || this.data.dayPanelVisible)
    });
  },
  async onLoad() {
    const today = formatDate(new Date());
    this.showShareMenu();
    const categoryList = buildCategoryList({});
    this.categoryDrafts = {};
    this.recordCategoryPresets = {};
    this.editorDirty = false;
    this.setData({
      selectedDate: today,
      monthDate: today,
      monthLabel: formatMonth(today),
      categoryList,
      categoryLabels: categoryList.map((item) => item.label),
      optionList: categoryList[0].options,
      activeDef: categoryList[0],
      form: buildDefaultForm(today, categoryList[0].key, categoryList),
      ...buildEditorFlags(categoryList[0])
    });
    this.syncTabBar();
    await this.refreshPage();
  },
  async onShow() {
    this.showShareMenu();
    this.syncTabBar();
    await this.refreshPage();
  },
  onShareAppMessage() {
    return buildShareOptions('home', {
      imageUrl: '../../assets/share/share-home.jpg',
      query: {
        date: this.data.selectedDate || formatDate(new Date())
      }
    }).appMessage;
  },
  onShareTimeline() {
    return buildShareOptions('home', {
      imageUrl: '../../assets/share/share-home.jpg',
      query: {
        date: this.data.selectedDate || formatDate(new Date())
      }
    }).timeline;
  },
  resetEditorSession() {
    this.categoryDrafts = {};
    this.editorDirty = false;
    this.lastSavedRecord = null;
  },
  getCategoryRecentPreset(categoryKey) {
    return (this.recordCategoryPresets && this.recordCategoryPresets[categoryKey]) || {};
  },
  rememberCategoryDraft(form) {
    if (!form || !form.category) {
      return;
    }
    this.categoryDrafts = this.categoryDrafts || {};
    this.categoryDrafts[form.category] = normalizeEditorForm(form, form.date);
  },
  buildCreateForm(categoryKey, options = {}) {
    const categoryList = this.data.categoryList;
    const nextDef = getCategoryDefFromList(categoryKey, categoryList);
    const currentForm = options.currentForm;
    const currentDef = currentForm ? getCategoryDefFromList(currentForm.category, categoryList) : null;
    const cachedDraft = this.categoryDrafts && this.categoryDrafts[categoryKey];

    if (cachedDraft) {
      return prepareFormForCategory({
        date: cachedDraft.date || options.date || this.data.selectedDate,
        categoryKey,
        categoryList,
        baseForm: cachedDraft,
        useRecentPreset: false
      });
    }

    const baseForm = currentForm
      ? getCompatibleCarryFields(currentForm, currentDef, nextDef)
      : { date: options.date || this.data.selectedDate };

    return prepareFormForCategory({
      date: options.date || baseForm.date || this.data.selectedDate,
      categoryKey,
      categoryList,
      recentPreset: this.getCategoryRecentPreset(categoryKey),
      baseForm,
      useRecentPreset: options.useRecentPreset !== false
    });
  },
  applyEditorForm(nextForm, options = {}) {
    const editorState = buildEditorState(nextForm, this.data.categoryList);
    this.setData({
      ...editorState,
      saveFeedbackVisible: options.keepSaveFeedback === true ? this.data.saveFeedbackVisible : false,
      saveFeedbackTitle: options.keepSaveFeedback === true ? this.data.saveFeedbackTitle : '',
      saveFeedbackDesc: options.keepSaveFeedback === true ? this.data.saveFeedbackDesc : ''
    });
    if (options.rememberDraft !== false) {
      this.rememberCategoryDraft(editorState.form);
    }
    if (options.markDirty) {
      this.editorDirty = true;
    }
  },
  async refreshPage() {
    const [themeColor, settings, allRecords, dailyRecords, preferredCategoryKey, recordCategoryPresets] = await Promise.all([
      getTheme(),
      getSettings(),
      getAllRecords(),
      getRecordsByDate(this.data.selectedDate),
      getPreferredCategoryKey(),
      getRecordCategoryPresets()
    ]);
    const categoryList = buildCategoryList(settings);
    const markers = buildDayMarkers(allRecords, settings);
    const summary = summarizeRecords(dailyRecords, categoryList, { settings });
    const currentMonth = formatMonth(this.data.monthDate);
    const monthSummary = buildMonthSummary(
      allRecords.filter((item) => formatMonth(item.date) === currentMonth),
      categoryList,
      settings
    );
    const calendarDays = getMonthMatrix(this.data.monthDate, markers).map((item) => ({
      ...item,
      isSelected: item.date === this.data.selectedDate
    }));

    this.setData({
      themeColor,
      elderMode: !!(settings && settings.elderMode),
      categoryList,
      categoryLabels: categoryList.map((item) => item.label),
      preferredCategoryKey: preferredCategoryKey || CATEGORY_DEFS[0].key,
      monthLabel: formatMonth(this.data.monthDate),
      calendarDays,
      summary,
      monthSummary,
      dailyRecords: dailyRecords.map((item) => ({
        ...(() => {
          const def = getCategoryDefFromList(item.category, categoryList);
          return {
            categoryLabel: def.label,
            categoryColor: def.color,
            categoryIconText: def.iconText
          };
        })(),
        ...item,
        displayOptionLabel: getRecordOptionLabel(item),
        valueText: formatRecordValue(item, categoryList),
        amountText: `${item.amount > 0 ? '+' : ''}${item.amount}`,
        amountClass: item.amount < 0 ? 'negative' : 'positive'
      })),
      formPreviewAmount: getFormPreviewAmount(this.data.form, this.data.activeDef),
      pieceworkRecentCombos: buildPieceworkRecentCombos(allRecords)
    });
    const app = getApp();
    if (app && app.globalData) {
      app.globalData.themeColor = themeColor || '#3B82F6';
      app.globalData.settings = settings || {};
    }
    this.syncTabBar();
    this.recordCategoryPresets = recordCategoryPresets || {};

    if (!this.data.editorVisible) {
      const previewCategoryKey = preferredCategoryKey || CATEGORY_DEFS[0].key;
      const previewForm = this.buildCreateForm(previewCategoryKey, {
        date: this.data.selectedDate
      });
      this.applyEditorForm(previewForm, { rememberDraft: false });
    }

    if (wx.setTabBarStyle) {
      wx.setTabBarStyle({ selectedColor: themeColor });
    }
    this.checkReminder();
  },
  async checkReminder() {
    const today = formatDate(new Date());
    const state = await getReminderState(today);
    this.setData({
      reminderVisible: state.shouldRemind,
      reminderText: state.shouldRemind ? `今天还没有记工，${state.reminderTime} 后记得补一笔。` : ''
    });
    if (state.shouldRemind) {
      await markReminderShown(today);
    }
  },
  onPickDate(event) {
    this.selectDate(event.currentTarget.dataset.date);
  },
  async selectDate(date) {
    this.setData({
      selectedDate: date,
      monthDate: date,
      dayPanelVisible: true,
      dayPanelClosing: false
    });
    this.syncTabBar();
    await this.refreshPage();
    const preferredCategoryKey = this.data.preferredCategoryKey || CATEGORY_DEFS[0].key;
    this.applyEditorForm(this.buildCreateForm(preferredCategoryKey, {
      date
    }), {
      rememberDraft: false
    });
  },
  async onPrevMonth() {
    const monthDate = formatDate(addMonths(parseDate(this.data.monthDate), -1));
    this.setData({ monthDate });
    await this.refreshPage();
  },
  async onNextMonth() {
    const monthDate = formatDate(addMonths(parseDate(this.data.monthDate), 1));
    this.setData({ monthDate });
    await this.refreshPage();
  },
  openCreate(options = {}) {
    const preferredCategoryKey = options.categoryKey || this.data.preferredCategoryKey || CATEGORY_DEFS[0].key;
    const date = options.date || this.data.selectedDate;
    this.resetEditorSession();
    this.setData({
      editorVisible: true,
      editorTitle: '新增记录',
      currentRecordId: '',
      editorClosing: false
    });
    this.syncTabBar();
    this.applyEditorForm(this.buildCreateForm(preferredCategoryKey, { date }), {
      markDirty: false
    });
  },
  async openQuickCreate() {
    const today = formatDate(new Date());
    this.setData({
      selectedDate: today,
      monthDate: today,
      dayPanelVisible: false,
      dayPanelClosing: false
    });
    this.syncTabBar();
    await this.refreshPage();
    this.openCreate({ date: today });
  },
  openDayRecords() {
    this.selectDate(this.data.selectedDate);
  },
  onEditRecord(event) {
    const { id } = event.currentTarget.dataset;
    const record = this.data.dailyRecords.find((item) => item.id === id);
    if (!record) {
      return;
    }
    this.resetEditorSession();
    const nextForm = prepareFormForCategory({
      date: record.date,
      categoryKey: record.category,
      categoryList: this.data.categoryList,
      baseForm: {
        date: record.date,
        category: record.category,
        pieceworkTypeLabel: record.pieceworkTypeLabel || '',
        optionLabel: record.optionLabel,
        hours: record.hours || '',
        quantity: record.quantity || '',
        unitPrice: record.unitPrice || '',
        amount: Math.abs(record.amount) || '',
        note: record.note || ''
      },
      useRecentPreset: false
    });

    this.setData({
      editorVisible: true,
      editorTitle: '编辑记录',
      currentRecordId: id,
      editorClosing: false,
    });
    this.syncTabBar();
    this.applyEditorForm(nextForm, { markDirty: false });
  },
  applyCategorySelection(categoryIndex, options = {}) {
    const nextDef = this.data.categoryList[categoryIndex] || this.data.categoryList[0] || CATEGORY_DEFS[0];
    const currentForm = options.currentForm || this.data.form;

    if (options.rememberCurrentDraft !== false) {
      this.rememberCategoryDraft(currentForm);
    }

    const nextForm = options.nextForm || this.buildCreateForm(nextDef.key, {
      date: options.date || currentForm.date || this.data.selectedDate,
      currentForm,
      useRecentPreset: options.useRecentPreset !== false
    });

    this.applyEditorForm(nextForm, {
      markDirty: !!options.markDirty
    });
  },
  onDeleteRecord(event) {
    const { id } = event.currentTarget.dataset;
    wx.showModal({
      title: '删除记录',
      content: '确认删除这条记录吗？',
      success: async (res) => {
        if (res.confirm) {
          await deleteRecord(id);
          wx.showToast({ title: '已删除', icon: 'success' });
          this.refreshPage();
        }
      }
    });
  },
  requestCloseEditor() {
    if (!this.editorDirty) {
      this.closeEditor();
      return;
    }
    wx.showModal({
      title: '放弃本次编辑？',
      content: '当前内容还未保存，关闭后会丢失。',
      success: (res) => {
        if (res.confirm) {
          this.closeEditor();
        }
      }
    });
  },
  closeEditor() {
    this.resetEditorSession();
    this.setData({ editorClosing: true });
    setTimeout(() => {
      this.setData({
        editorVisible: false,
        editorClosing: false,
        currentRecordId: '',
        saveFeedbackVisible: false,
        saveFeedbackTitle: '',
        saveFeedbackDesc: ''
      });
      this.syncTabBar();
    }, 220);
  },
  closeDayPanel() {
    this.setData({ dayPanelClosing: true });
    setTimeout(() => {
      this.setData({
        dayPanelVisible: false,
        dayPanelClosing: false
      });
      this.syncTabBar();
    }, 220);
  },
  onCategorySwiperChange(event) {
    this.applyCategorySelection(Number(event.detail.current), {
      date: this.data.form.date,
      markDirty: true,
      useRecentPreset: !this.data.currentRecordId
    });
  },
  onCategoryPickerChange(event) {
    this.applyCategorySelection(Number(event.detail.value), {
      date: this.data.form.date,
      markDirty: true,
      useRecentPreset: !this.data.currentRecordId
    });
  },
  onTapCategory(event) {
    this.applyCategorySelection(Number(event.currentTarget.dataset.index), {
      date: this.data.form.date,
      markDirty: true,
      useRecentPreset: !this.data.currentRecordId
    });
  },
  onOptionSwiperChange(event) {
    const optionIndex = Number(event.detail.current);
    const optionLabel = this.data.optionList[optionIndex];
    this.applyEditorForm({
      ...this.data.form,
      optionLabel
    }, {
      markDirty: optionLabel !== this.data.form.optionLabel
    });
  },
  onOptionPickerChange(event) {
    const optionIndex = Number(event.detail.value);
    const optionLabel = this.data.optionList[optionIndex];
    this.applyEditorForm({
      ...this.data.form,
      optionLabel
    }, {
      markDirty: optionLabel !== this.data.form.optionLabel
    });
  },
  onPieceworkTypeChange(event) {
    const pieceworkTypeIndex = Number(event.detail.value);
    const nextTypeLabel = this.data.pieceworkTypeList[pieceworkTypeIndex] || '';
    this.applyEditorForm({
      ...this.data.form,
      pieceworkTypeLabel: nextTypeLabel,
      optionLabel: ''
    }, {
      markDirty: nextTypeLabel !== this.data.form.pieceworkTypeLabel
    });
  },
  onTapPieceworkTypeShortcut(event) {
    const nextTypeLabel = event.currentTarget.dataset.typeLabel || '';
    this.applyEditorForm({
      ...this.data.form,
      pieceworkTypeLabel: nextTypeLabel,
      optionLabel: ''
    }, {
      markDirty: nextTypeLabel !== this.data.form.pieceworkTypeLabel
    });
  },
  onTapPieceworkRecent(event) {
    const nextTypeLabel = event.currentTarget.dataset.typeLabel || '';
    const nextOptionLabel = event.currentTarget.dataset.optionLabel || '';
    const hasChanged = nextTypeLabel !== this.data.form.pieceworkTypeLabel
      || nextOptionLabel !== this.data.form.optionLabel;
    this.applyEditorForm({
      ...this.data.form,
      pieceworkTypeLabel: nextTypeLabel,
      optionLabel: nextOptionLabel
    }, {
      markDirty: hasChanged
    });
  },
  onDatePickerChange(event) {
    const nextDate = event.detail.value;
    this.applyEditorForm({
      ...this.data.form,
      date: nextDate
    }, {
      markDirty: nextDate !== this.data.form.date
    });
  },
  onTapOption(event) {
    const optionIndex = Number(event.currentTarget.dataset.index);
    const optionLabel = this.data.optionList[optionIndex];
    this.applyEditorForm({
      ...this.data.form,
      optionLabel
    }, {
      markDirty: optionLabel !== this.data.form.optionLabel
    });
  },
  onTapQuickHour(event) {
    const nextHours = event.currentTarget.dataset.value || '';
    this.applyEditorForm({
      ...this.data.form,
      hours: nextHours
    }, {
      markDirty: nextHours !== this.data.form.hours
    });
  },
  onInput(event) {
    const { field } = event.currentTarget.dataset;
    const nextForm = {
      ...this.data.form,
      [field]: event.detail.value
    };
    this.applyEditorForm(nextForm, {
      markDirty: event.detail.value !== this.data.form[field]
    });
  },
  noop() {},
  showSaveFeedback(record) {
    const def = getCategoryDefFromList(record.category, this.data.categoryList);
    const optionText = record.category === 'piecework' && record.pieceworkTypeLabel
      ? `${record.pieceworkTypeLabel} · ${record.optionLabel}`
      : record.optionLabel;
    this.lastSavedRecord = record;
    this.setData({
      saveFeedbackVisible: true,
      saveFeedbackTitle: '已保存，是否继续记录？',
      saveFeedbackDesc: `${def.label}${optionText ? ` · ${optionText}` : ''} 已加入 ${record.date} 的记录中。`
    });
  },
  buildContinueForm(record) {
    const categoryKey = record.category || this.data.preferredCategoryKey || CATEGORY_DEFS[0].key;
    const nextForm = prepareFormForCategory({
      date: record.date || this.data.selectedDate,
      categoryKey,
      categoryList: this.data.categoryList,
      recentPreset: this.getCategoryRecentPreset(categoryKey),
      baseForm: {
        date: record.date || this.data.selectedDate,
        category: categoryKey
      },
      useRecentPreset: true
    });
    const def = getCategoryDefFromList(categoryKey, this.data.categoryList);
    if (def.amountMode === 'multiply-hours') {
      nextForm.hours = '';
    } else if (def.amountMode === 'multiply-quantity') {
      nextForm.quantity = '';
    } else if (def.amountMode === 'amount') {
      nextForm.amount = '';
    }
    nextForm.note = '';
    return nextForm;
  },
  onContinueRecord() {
    if (!this.lastSavedRecord) {
      return;
    }
    this.editorDirty = false;
    this.setData({
      editorTitle: '继续记录',
      currentRecordId: '',
      saveFeedbackVisible: false,
      saveFeedbackTitle: '',
      saveFeedbackDesc: ''
    });
    this.applyEditorForm(this.buildContinueForm(this.lastSavedRecord), {
      markDirty: false
    });
  },
  onFinishAfterSave() {
    this.closeEditor();
  },
  async saveRecord() {
    const { activeDef, form, currentRecordId } = this.data;
    if (activeDef.amountMode === 'amount' && activeDef.sign !== 0 && !form.amount) {
      wx.showToast({ title: '请填写金额', icon: 'none' });
      return;
    }
    if (activeDef.amountMode === 'multiply-hours' && (!form.hours || !form.unitPrice)) {
      wx.showToast({ title: '请填写工时和单价', icon: 'none' });
      return;
    }
    if (activeDef.amountMode === 'multiply-quantity' && (!form.quantity || !form.unitPrice)) {
      wx.showToast({ title: '请填写数量和单价', icon: 'none' });
      return;
    }

    const savedRecord = await upsertRecord({
      ...form,
      id: currentRecordId || form.id
    });
    await this.refreshPage();
    this.categoryDrafts = {};
    this.editorDirty = false;
    if (currentRecordId) {
      this.closeEditor();
      wx.showToast({ title: '已更新', icon: 'success' });
      return;
    }
    wx.showToast({ title: '已保存', icon: 'success' });
    this.showSaveFeedback(savedRecord);
  }
});
