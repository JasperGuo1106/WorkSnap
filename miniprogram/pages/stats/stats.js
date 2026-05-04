const { formatDate, getTheme, getRecordsByRange, getSettings } = require('../../services/repository');
const { addDays, addMonths, getRangeByType } = require('../../utils/date');
const { buildShareOptions, showPageShareMenu } = require('../../utils/share');
const { summarizeRecords, buildBreakdown, buildTrendData, formatRecordValue, evaluateBaseSalary } = require('../../utils/stats');
const { buildCategoryList, getCategoryDefFromList, normalizePieceworkGroups } = require('../../utils/constants');

const CHART_HEIGHT = 180;
const CHART_PADDING_X = 92;
const CHART_PADDING_Y = 22;
const MIN_CHART_WIDTH = 620;
const STEP_WIDTH = 88;
const AXIS_SPLIT_COUNT = 3;

function formatCompactRangeLabel(type, range) {
  if (!range || !range.start || !range.end) {
    return '';
  }
  if (type === 'day') {
    return range.start.slice(5).replace(/-/g, '.');
  }
  return `${range.start.slice(5).replace(/-/g, '.')}~${range.end.slice(5).replace(/-/g, '.')}`;
}

function shiftDateByGranularity(dateStr, granularity, step) {
  if (granularity === 'month') {
    return formatDate(addMonths(dateStr, step));
  }
  if (granularity === 'week') {
    return formatDate(addDays(dateStr, step * 7));
  }
  return formatDate(addDays(dateStr, step));
}

function buildStatsRangeOptions(type, cycleStartDay, manualStartDate) {
  if (type === 'month' && !manualStartDate) {
    return { cycleStartDay };
  }
  if ((type === 'week' || type === 'month') && manualStartDate) {
    return { useStartDate: true };
  }
  return {};
}

function buildDatePickerText(type, range, selectedDate, manualStartDate) {
  if (!range || !range.start || !range.end) {
    return selectedDate || '';
  }
  if (type === 'day') {
    return range.start;
  }
  if (manualStartDate) {
    return `${selectedDate} 起`;
  }
  return formatCompactRangeLabel(type, range);
}

function buildCategoryFilterItems(categoryList, settings) {
  const items = [{ label: '全部', type: 'all', value: 'all' }];
  const pieceworkGroups = normalizePieceworkGroups(settings);

  categoryList.forEach((item) => {
    items.push({
      label: item.label,
      type: 'category',
      value: item.key
    });
    if (item.key === 'piecework') {
      pieceworkGroups.forEach((group) => {
        items.push({
          label: `计件 · ${group.typeLabel}`,
          type: 'piecework_type',
          value: group.typeLabel
        });
        group.products.forEach((productLabel) => {
          items.push({
            label: `计件 · ${group.typeLabel} · ${productLabel}`,
            type: 'piecework_product',
            value: `${group.typeLabel}__${productLabel}`
          });
        });
      });
    }
  });

  return items;
}

function filterRecordsByItem(records, filterItem) {
  if (!filterItem || filterItem.type === 'all') {
    return records;
  }
  if (filterItem.type === 'piecework_type') {
    return records.filter((item) => item.category === 'piecework' && (item.pieceworkTypeLabel || '按件') === filterItem.value);
  }
  if (filterItem.type === 'piecework_product') {
    const [typeLabel, productLabel] = String(filterItem.value || '').split('__');
    return records.filter((item) => item.category === 'piecework'
      && (item.pieceworkTypeLabel || '按件') === typeLabel
      && item.optionLabel === productLabel);
  }
  return records.filter((item) => item.category === filterItem.value);
}

function getUnitLabelFromType(typeLabel) {
  return String(typeLabel || '按件').replace(/^按/, '') || '件';
}

function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function buildQuantityMeta(records, filterItem) {
  const pieceworkRecords = records.filter((item) => item.category === 'piecework');
  if (!pieceworkRecords.length) {
    return {
      label: '计件数量',
      unit: '项'
    };
  }

  if (filterItem && filterItem.type === 'piecework_type') {
    return {
      label: `${filterItem.value}数量`,
      unit: getUnitLabelFromType(filterItem.value)
    };
  }

  if (filterItem && filterItem.type === 'piecework_product') {
    const [typeLabel, productLabel] = String(filterItem.value || '').split('__');
    return {
      label: `${productLabel || '产品'}数量`,
      unit: getUnitLabelFromType(typeLabel)
    };
  }

  const typeLabels = [...new Set(pieceworkRecords.map((item) => item.pieceworkTypeLabel || '按件'))];
  if (typeLabels.length === 1) {
    return {
      label: `${typeLabels[0]}数量`,
      unit: getUnitLabelFromType(typeLabels[0])
    };
  }

  return {
    label: '计件总量',
    unit: '项'
  };
}

function buildLineChart(trendData) {
  const chartWidth = Math.max(MIN_CHART_WIDTH, CHART_PADDING_X * 2 + Math.max(trendData.length - 1, 1) * STEP_WIDTH);
  const usableHeight = CHART_HEIGHT - CHART_PADDING_Y * 2;
  const maxValue = trendData.reduce((max, item) => Math.max(max, item.income, item.expense, Math.abs(item.net)), 0) || 1;

  const points = trendData.map((item, index) => {
    const parsedHeight = Number.parseInt(item.incomeHeight, 10);
    const pointHeight = Number.isFinite(parsedHeight) ? parsedHeight : 0;
    const x = CHART_PADDING_X + index * STEP_WIDTH;
    const y = CHART_HEIGHT - CHART_PADDING_Y - pointHeight;
    return {
      ...item,
      x,
      y,
      labelLeft: x - 26
    };
  });

  const segments = points.slice(0, -1).map((point, index) => {
    const next = points[index + 1];
    const dx = next.x - point.x;
    const dy = next.y - point.y;
    return {
      left: point.x,
      top: point.y,
      width: Math.sqrt(dx * dx + dy * dy),
      rotate: Math.atan2(dy, dx) * (180 / Math.PI)
    };
  });

  const axisLines = Array.from({ length: AXIS_SPLIT_COUNT + 1 }, (_, index) => {
    const stepValue = maxValue / AXIS_SPLIT_COUNT;
    const value = Math.round((maxValue - stepValue * index) * 100) / 100;
    return {
      top: `${Math.round((usableHeight / AXIS_SPLIT_COUNT) * index + CHART_PADDING_Y)}rpx`,
      label: Number.isInteger(value) ? `${value}` : `${value.toFixed(1)}`
    };
  });

  return {
    chartWidth,
    chartWidthStyle: `width:${chartWidth}rpx;`,
    points,
    segments,
    axisLines
  };
}

function buildBillList(records, categoryList) {
  return records.map((item) => {
    const category = getCategoryDefFromList(item.category, categoryList);
    const optionText = item.category === 'piecework' && item.pieceworkTypeLabel
      ? `${item.pieceworkTypeLabel} · ${item.optionLabel}`
      : item.optionLabel;
    return {
      ...item,
      categoryLabel: category.label,
      categoryColor: category.color,
      categoryIconText: category.iconText,
      optionText,
      valueText: formatRecordValue(item, categoryList),
      amountText: `${item.amount > 0 ? '+' : ''}${item.amount}`,
      amountClass: item.amount < 0 ? 'negative' : 'positive'
    };
  });
}

Page({
  data: {
    elderMode: false,
    selectedDate: '',
    themeColor: '#3B82F6',
    granularityList: ['日', '周', '月'],
    granularityValues: ['day', 'week', 'month'],
    granularityIndex: 1,
    granularityLabel: '周',
    categoryFilterIndex: 0,
    categoryFilterLabels: ['全部'],
    categoryFilterItems: [{ label: '全部', type: 'all', value: 'all' }],
    manualStartDate: false,
    chartMode: 'bar',
    chartModes: [
      { key: 'bar', label: '柱状图' },
      { key: 'line', label: '折线图' }
    ],
    summary: {
      totalIncome: 0,
      totalExpense: 0,
      netIncome: 0,
      totalHours: 0,
      totalQuantity: 0,
      recordCount: 0
    },
    breakdown: [],
    rangeLabel: '',
    compactRangeLabel: '',
    datePickerText: '',
    trendData: [],
    linePoints: [],
    lineSegments: [],
    chartWidthStyle: 'width:620rpx;',
    chartAxisLines: [],
    chartAxisLabels: [],
    detailExpanded: false,
    billExpanded: false,
    bills: []
    ,
    quantityMeta: {
      label: '计件数量',
      unit: '项'
    },
    baseSalarySummary: {
      enabled: false,
      showInStats: false,
      amount: 0,
      appliedAmount: 0,
      deductionAmount: 0
    }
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
      selected: 1,
      themeColor: (app && app.globalData && app.globalData.themeColor) || this.data.themeColor || '#3B82F6',
      elderMode: !!(app && app.globalData && app.globalData.settings && app.globalData.settings.elderMode)
    });
  },
  async onLoad() {
    const today = formatDate(new Date());
    this.showShareMenu();
    this.setData({ selectedDate: today });
    this.syncTabBar();
    await this.refreshData();
  },
  async onShow() {
    this.showShareMenu();
    this.syncTabBar();
    await this.refreshData();
  },
  onShareAppMessage() {
    return buildShareOptions('stats', {
      imageUrl: '../../assets/share/share-stats.jpg',
      query: {
        type: this.data.granularityValues[this.data.granularityIndex] || 'week',
        date: this.data.selectedDate || formatDate(new Date())
      }
    }).appMessage;
  },
  onShareTimeline() {
    return buildShareOptions('stats', {
      imageUrl: '../../assets/share/share-stats.jpg',
      query: {
        type: this.data.granularityValues[this.data.granularityIndex] || 'week',
        date: this.data.selectedDate || formatDate(new Date())
      }
    }).timeline;
  },
  async refreshData() {
    const type = this.data.granularityValues[this.data.granularityIndex];
    const [themeColor, settings] = await Promise.all([
      getTheme(),
      getSettings()
    ]);
    const rangeOptions = buildStatsRangeOptions(type, settings && settings.cycleStartDay, this.data.manualStartDate);
    const [rangeRecords] = await Promise.all([
      getRecordsByRange(type, this.data.selectedDate, rangeOptions)
    ]);
    const elderMode = !!(settings && settings.elderMode);
    const categoryList = buildCategoryList(settings);
    const categoryFilterItems = buildCategoryFilterItems(categoryList, settings);
    const categoryFilterLabels = categoryFilterItems.map((item) => item.label);
    const safeFilterIndex = Math.max(0, Math.min(this.data.categoryFilterIndex, categoryFilterItems.length - 1));
    const filterItem = categoryFilterItems[safeFilterIndex] || categoryFilterItems[0];
    const filteredRangeRecords = filterRecordsByItem(rangeRecords, filterItem);
    const rawSummary = summarizeRecords(filteredRangeRecords, categoryList, { settings });
    const rawBaseSalarySummary = evaluateBaseSalary(rangeRecords, settings, type, categoryList);
    const shouldApplyBaseSalary = rawBaseSalarySummary.showInStats
      && type === 'month'
      && (!filterItem || filterItem.type === 'all')
      && rawBaseSalarySummary.appliedAmount > 0;
    const summary = shouldApplyBaseSalary
      ? {
        ...rawSummary,
        totalIncome: roundMoney(rawSummary.totalIncome + rawBaseSalarySummary.appliedAmount),
        netIncome: roundMoney(rawSummary.netIncome + rawBaseSalarySummary.appliedAmount)
      }
      : rawSummary;
    const breakdown = buildBreakdown(filteredRangeRecords, categoryList);
    const currentRange = getRangeByType(type, this.data.selectedDate, rangeOptions);
    const trendData = buildTrendData(filteredRangeRecords, type, this.data.selectedDate, {
      ...rangeOptions,
      settings
    });
    const lineChart = buildLineChart(trendData);
    const quantityMeta = buildQuantityMeta(filteredRangeRecords, filterItem);

    this.setData({
      elderMode,
      themeColor,
      categoryFilterLabels,
      categoryFilterItems,
      categoryFilterIndex: safeFilterIndex,
      summary,
      breakdown,
      rangeLabel: `${currentRange.start} ~ ${currentRange.end}`,
      compactRangeLabel: formatCompactRangeLabel(type, currentRange),
      datePickerText: buildDatePickerText(type, currentRange, this.data.selectedDate, this.data.manualStartDate),
      trendData,
      linePoints: lineChart.points,
      lineSegments: lineChart.segments,
      chartWidthStyle: lineChart.chartWidthStyle,
      chartAxisLines: lineChart.axisLines,
      chartAxisLabels: lineChart.axisLines,
      bills: buildBillList(filteredRangeRecords, categoryList),
      quantityMeta,
      baseSalarySummary: {
        ...rawBaseSalarySummary,
        showInStats: rawBaseSalarySummary.showInStats
          && (!filterItem || filterItem.type === 'all')
      }
    });
    const app = getApp();
    if (app && app.globalData) {
      app.globalData.themeColor = themeColor || '#3B82F6';
      app.globalData.settings = settings || {};
    }
    this.syncTabBar();

    if (wx.setTabBarStyle) {
      wx.setTabBarStyle({ selectedColor: themeColor });
    }
  },
  async onDateChange(event) {
    const type = this.data.granularityValues[this.data.granularityIndex];
    this.setData({
      selectedDate: event.detail.value,
      manualStartDate: type === 'week' || type === 'month'
    });
    await this.refreshData();
  },
  async onGranularityChange(event) {
    const granularityIndex = Number(event.detail.value);
    this.setData({
      granularityIndex,
      granularityLabel: this.data.granularityList[granularityIndex],
      manualStartDate: false
    });
    await this.refreshData();
  },
  async onCategoryFilterChange(event) {
    this.setData({
      categoryFilterIndex: Number(event.detail.value)
    });
    await this.refreshData();
  },
  onChartModeChange(event) {
    this.setData({
      chartMode: event.currentTarget.dataset.mode
    });
  },
  async onShiftRange(event) {
    const step = Number(event.currentTarget.dataset.step) || 0;
    const granularity = this.data.granularityValues[this.data.granularityIndex];
    this.setData({
      selectedDate: shiftDateByGranularity(this.data.selectedDate, granularity, step)
    });
    await this.refreshData();
  },
  onToggleDetail() {
    this.setData({
      detailExpanded: !this.data.detailExpanded
    });
  },
  onToggleBills() {
    this.setData({
      billExpanded: !this.data.billExpanded
    });
  }
});
