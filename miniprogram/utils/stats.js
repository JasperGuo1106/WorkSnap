const { CATEGORY_DEFS, getCategoryDefFromList } = require('./constants');
const { getDateList, getRangeByType } = require('./date');

function round(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function normalizeBaseSalaryRule(baseSalary) {
  const raw = baseSalary || {};
  return {
    enabled: !!raw.enabled,
    amount: round(raw.amount ?? raw.fixedBaseSalary ?? 0),
    strategy: raw.strategy === 'monthly' || raw.strategy === 'offset' ? raw.strategy : 'daily',
    targetProducts: Array.isArray(raw.targetProducts)
      ? raw.targetProducts
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .filter((item, index, list) => list.indexOf(item) === index)
      : [],
    dailyTargetQuantity: Number(raw.dailyTargetQuantity) || 0,
    unitPrice: Number(raw.unitPrice) || 0
  };
}

function getQualifiedTargetAmount(records, settings) {
  const baseSalary = normalizeBaseSalaryRule((settings && settings.baseSalary) || {});
  if (!baseSalary.enabled
    || !baseSalary.targetProducts.length
    || baseSalary.dailyTargetQuantity <= 0
    || baseSalary.unitPrice <= 0) {
    return {
      totalAmount: 0,
      totalQuantity: 0,
      byDate: {}
    };
  }
  const workingDates = buildWorkingDates(records);
  const byDate = {};
  workingDates.forEach((dateKey) => {
    byDate[dateKey] = {
      amount: round(baseSalary.dailyTargetQuantity * baseSalary.unitPrice),
      quantity: round(baseSalary.dailyTargetQuantity)
    };
  });

  return {
    totalAmount: round(workingDates.length * baseSalary.dailyTargetQuantity * baseSalary.unitPrice),
    totalQuantity: round(workingDates.length * baseSalary.dailyTargetQuantity),
    byDate
  };
}

function isWorkingDayRecord(record) {
  if (!record || record.category === 'overtime' || record.category === 'rest') {
    return false;
  }
  if (record.category === 'dayWork') {
    return true;
  }
  if ((Number(record.hours) || 0) > 0) {
    return true;
  }
  if ((Number(record.quantity) || 0) > 0) {
    return true;
  }
  return false;
}

function buildWorkingDates(records) {
  return [...new Set(records.filter(isWorkingDayRecord).map((item) => item.date))].sort();
}

function buildTargetQuantityByDate(records, targetProducts) {
  const productSet = new Set(targetProducts || []);
  return records.reduce((result, record) => {
    if (record.category !== 'piecework') {
      return result;
    }
    if (productSet.size && !productSet.has(String(record.optionLabel || '').trim())) {
      return result;
    }
    const dateKey = record.date;
    result[dateKey] = round((result[dateKey] || 0) + (Number(record.quantity) || 0));
    return result;
  }, {});
}

function summarizeRecords(records, categoryDefs = CATEGORY_DEFS, options = {}) {
  const summary = {
    recordCount: records.length,
    totalIncome: 0,
    totalExpense: 0,
    netIncome: 0,
    totalHours: 0,
    totalQuantity: 0,
    categoryTotals: {}
  };

  (Array.isArray(categoryDefs) ? categoryDefs : CATEGORY_DEFS).forEach((item) => {
    summary.categoryTotals[item.key] = {
      label: item.label,
      color: item.color,
      amount: 0,
      count: 0
    };
  });

  records.forEach((record) => {
    const amount = Number(record.amount) || 0;
    const hours = Number(record.hours) || 0;
    const quantity = Number(record.quantity) || 0;
    if (!summary.categoryTotals[record.category]) {
      const def = getCategoryDefFromList(record.category, categoryDefs);
      summary.categoryTotals[record.category] = {
        label: def.label,
        color: def.color,
        amount: 0,
        count: 0
      };
    }
    const bucket = summary.categoryTotals[record.category];

    if (amount >= 0) {
      summary.totalIncome += amount;
    } else {
      summary.totalExpense += Math.abs(amount);
    }

    summary.netIncome += amount;
    summary.totalHours += hours;
    summary.totalQuantity += quantity;
    bucket.amount += amount;
    bucket.count += 1;
  });

  summary.totalIncome = round(summary.totalIncome);
  summary.totalExpense = round(summary.totalExpense);
  summary.netIncome = round(summary.netIncome);
  summary.totalHours = round(summary.totalHours);
  summary.totalQuantity = round(summary.totalQuantity);

  Object.keys(summary.categoryTotals).forEach((key) => {
    summary.categoryTotals[key].amount = round(summary.categoryTotals[key].amount);
  });

  const qualifiedTarget = getQualifiedTargetAmount(records, options.settings);
  summary.qualifiedTargetAmount = qualifiedTarget.totalAmount;
  summary.qualifiedTargetQuantity = qualifiedTarget.totalQuantity;
  summary.netIncome = round(summary.netIncome - qualifiedTarget.totalAmount);

  return summary;
}

function buildDayMarkers(records, settings) {
  const qualifiedTarget = getQualifiedTargetAmount(records, settings);
  return records.reduce((result, item) => {
    if (!result[item.date]) {
      result[item.date] = { count: 0, netIncome: 0 };
    }
    result[item.date].count += 1;
    result[item.date].netIncome = round(result[item.date].netIncome + (Number(item.amount) || 0));
    return result;
  }, Object.keys(qualifiedTarget.byDate).reduce((result, dateKey) => {
    result[dateKey] = {
      count: 0,
      netIncome: round(-qualifiedTarget.byDate[dateKey].amount)
    };
    return result;
  }, {}));
}

function buildBreakdown(records, categoryDefs = CATEGORY_DEFS) {
  const buckets = {};

  records.forEach((record) => {
    const def = getCategoryDefFromList(record.category, categoryDefs);
    const isPiecework = record.category === 'piecework';
    const pieceworkTypeLabel = String(record.pieceworkTypeLabel || '').trim() || '按件';
    const optionLabel = String(record.optionLabel || '').trim() || '未命名产品';
    const key = isPiecework ? `piecework:${pieceworkTypeLabel}:${optionLabel}` : record.category;
    const label = isPiecework ? `计件 · ${pieceworkTypeLabel} · ${optionLabel}` : def.label;
    const unitLabel = pieceworkTypeLabel.replace(/^按/, '') || '件';

    if (!buckets[key]) {
      buckets[key] = {
        key,
        label,
        color: def.color,
        amount: 0,
        count: 0,
        quantity: 0,
        unitLabel
      };
    }

    buckets[key].amount += Number(record.amount) || 0;
    buckets[key].count += 1;
    buckets[key].quantity += Number(record.quantity) || 0;
  });

  return Object.keys(buckets)
    .map((key) => ({
      ...buckets[key],
      amount: round(buckets[key].amount),
      quantity: round(buckets[key].quantity),
      countText: buckets[key].quantity
        ? `${buckets[key].count} 笔 · ${round(buckets[key].quantity)} ${buckets[key].unitLabel}`
        : `${buckets[key].count} 笔`
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}

function formatRecordValue(record, categoryDefs = CATEGORY_DEFS) {
  const def = getCategoryDefFromList(record.category, categoryDefs);
  if (def.amountMode === 'multiply-hours') {
    return `${record.hours || 0}h x ${record.unitPrice || 0}`;
  }
  if (def.amountMode === 'multiply-quantity') {
    if (record.category === 'piecework') {
      const unitLabel = String(record.pieceworkTypeLabel || '按件').replace(/^按/, '') || '件';
      return `${record.quantity || 0}${unitLabel} x ${record.unitPrice || 0}`;
    }
    return `${record.quantity || 0} x ${record.unitPrice || 0}`;
  }
  if (def.amountMode === 'amount') {
    return `金额 ${Math.abs(record.amount || 0)}`;
  }
  return '不计金额';
}

function buildTrendData(records, type, baseDate, options = {}) {
  const range = getRangeByType(type, baseDate, options);
  const dateKeys = getDateList(range.start, range.end);
  const qualifiedTarget = getQualifiedTargetAmount(records, options.settings);
  const buckets = dateKeys.reduce((result, key) => {
    result[key] = {
      label: key.slice(5),
      income: 0,
      expense: 0,
      net: 0
    };
    return result;
  }, {});

  records.forEach((record) => {
    const bucket = buckets[record.date];
    if (!bucket) {
      return;
    }
    const amount = Number(record.amount) || 0;
    if (amount >= 0) {
      bucket.income += amount;
    } else {
      bucket.expense += Math.abs(amount);
    }
    bucket.net += amount;
  });

  const maxValue = dateKeys.reduce((max, key) => {
    const bucket = buckets[key];
    const adjustedNet = round(bucket.net - (((qualifiedTarget.byDate[key] || {}).amount) || 0));
    return Math.max(max, bucket.income, bucket.expense, Math.abs(adjustedNet));
  }, 0) || 1;

  return dateKeys.map((key) => ({
    date: key,
    label: buckets[key].label,
    income: round(buckets[key].income),
    expense: round(buckets[key].expense),
    net: round(buckets[key].net - ((((qualifiedTarget.byDate || {})[key] || {}).amount) || 0)),
    lineHeight: `${Math.round((Math.abs(round(buckets[key].net - ((((qualifiedTarget.byDate || {})[key] || {}).amount) || 0))) / maxValue) * 140)}rpx`,
    incomeHeight: `${Math.round((buckets[key].income / maxValue) * 140)}rpx`,
    expenseHeight: `${Math.round((buckets[key].expense / maxValue) * 140)}rpx`
  }));
}

function evaluateBaseSalary(records, settings, statsType, categoryDefs = CATEGORY_DEFS) {
  const baseSalary = normalizeBaseSalaryRule((settings && settings.baseSalary) || {});
  const enabled = !!baseSalary.enabled;
  const amount = round(baseSalary.amount);
  const qualifiedTarget = getQualifiedTargetAmount(records, settings);
  const generalNetIncome = summarizeRecords(records, categoryDefs, { settings }).netIncome;
  const showInStats = enabled && statsType === 'month';
  const actualWorkDays = buildWorkingDates(records);
  const targetProducts = baseSalary.targetProducts;
  const targetQuantityByDate = buildTargetQuantityByDate(records, targetProducts);
  const actualQuantity = round(Object.keys(targetQuantityByDate).reduce((total, key) => total + (targetQuantityByDate[key] || 0), 0));
  const configured = targetProducts.length > 0
    && baseSalary.dailyTargetQuantity > 0
    && baseSalary.unitPrice > 0;
  let requiredQuantity = 0;
  let shortfallQuantity = 0;
  let deductionAmount = 0;
  let offsetAmount = 0;

  if (showInStats && configured) {
    requiredQuantity = round(actualWorkDays.length * baseSalary.dailyTargetQuantity);
    if (baseSalary.strategy === 'offset') {
      offsetAmount = round((actualQuantity - requiredQuantity) * baseSalary.unitPrice);
    } else if (baseSalary.strategy === 'monthly') {
      shortfallQuantity = round(Math.max(requiredQuantity - actualQuantity, 0));
    } else {
      shortfallQuantity = round(actualWorkDays.reduce((total, dateKey) => {
        const actualDailyQuantity = targetQuantityByDate[dateKey] || 0;
        return total + Math.max(baseSalary.dailyTargetQuantity - actualDailyQuantity, 0);
      }, 0));
    }
    deductionAmount = round(shortfallQuantity * baseSalary.unitPrice);
  }

  const appliedAmount = showInStats
    ? round(Math.max(baseSalary.strategy === 'offset' ? amount : (amount - deductionAmount), 0))
    : 0;
  const payableAmount = round(generalNetIncome + appliedAmount);
  return {
    enabled,
    amount,
    appliedAmount,
    deductionAmount,
    offsetAmount,
    configured,
    strategy: baseSalary.strategy,
    strategyLabel: baseSalary.strategy === 'monthly'
      ? '按月总量扣减'
      : (baseSalary.strategy === 'offset' ? '差额相抵' : '按天达标扣减'),
    targetProducts,
    targetProductsText: targetProducts.join(' / '),
    dailyTargetQuantity: baseSalary.dailyTargetQuantity,
    unitPrice: baseSalary.unitPrice,
    qualifiedTargetAmount: qualifiedTarget.totalAmount,
    qualifiedTargetQuantity: qualifiedTarget.totalQuantity,
    actualWorkDays: actualWorkDays.length,
    actualQuantity,
    requiredQuantity,
    shortfallQuantity,
    showInStats,
    settlementLabel: statsType === 'month' ? '按月统计计入' : '仅月统计计入',
    generalNetIncome,
    payableAmount
  };
}

module.exports = {
  summarizeRecords,
  buildDayMarkers,
  buildBreakdown,
  formatRecordValue,
  buildTrendData,
  evaluateBaseSalary
};
