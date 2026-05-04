const { buildCategoryList, getCategoryDefFromList, DEFAULT_SETTINGS } = require('../miniprogram/utils/constants');
const { summarizeRecords, buildBreakdown, formatRecordValue, buildTrendData, evaluateBaseSalary, buildDayMarkers } = require('../miniprogram/utils/stats');

function round(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function calcAmount(def, payload) {
  const hours = Number(payload.hours) || 0;
  const quantity = Number(payload.quantity) || 0;
  const unitPrice = Number(payload.unitPrice) || 0;
  const inputAmount = Number(payload.amount) || 0;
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

  return round(amount);
}

function makeRecord(settings, payload) {
  const categoryList = buildCategoryList(settings);
  const def = getCategoryDefFromList(payload.category, categoryList);
  return {
    id: payload.id || `t_${Math.random().toString(16).slice(2)}`,
    date: payload.date,
    category: def.key,
    optionLabel: payload.optionLabel || (def.options && def.options[0]) || '',
    pieceworkTypeLabel: payload.pieceworkTypeLabel || '',
    hours: Number(payload.hours) || 0,
    quantity: Number(payload.quantity) || 0,
    unitPrice: Number(payload.unitPrice) || 0,
    amount: calcAmount(def, payload),
    note: payload.note || ''
  };
}

function assert(name, actual, expected) {
  if (actual !== expected) {
    throw new Error(`${name} expected ${expected} but got ${actual}`);
  }
}

function main() {
  const settings = {
    ...DEFAULT_SETTINGS,
    baseSalary: {
      enabled: true,
      amount: 3500
    },
    customCategories: [
      { key: 'bonus', label: '奖金', sign: 1 },
      { key: 'fine', label: '额外罚款', sign: -1 }
    ]
  };
  const categoryList = buildCategoryList(settings);

  const records = [
    makeRecord(settings, { date: '2026-04-22', category: 'workHours', optionLabel: '白班', hours: 8, unitPrice: 20 }),
    makeRecord(settings, { date: '2026-04-22', category: 'overtime', optionLabel: '加班', hours: 3, unitPrice: 30 }),
    makeRecord(settings, { date: '2026-04-22', category: 'dayWork', optionLabel: '整天', amount: 200 }),
    makeRecord(settings, { date: '2026-04-22', category: 'piecework', pieceworkTypeLabel: '按箱', optionLabel: '产品A', quantity: 5, unitPrice: 12 }),
    makeRecord(settings, { date: '2026-04-22', category: 'deduction', optionLabel: '罚款', amount: 50 }),
    makeRecord(settings, { date: '2026-04-22', category: 'subsidy', optionLabel: '餐补', amount: 20 }),
    makeRecord(settings, { date: '2026-04-22', category: 'custom_bonus', optionLabel: '默认', amount: 500 }),
    makeRecord(settings, { date: '2026-04-22', category: 'custom_fine', optionLabel: '默认', amount: 30 }),
    makeRecord(settings, { date: '2026-04-22', category: 'rest', optionLabel: '休息', amount: 999, hours: 9, quantity: 9, unitPrice: 9 }),
    makeRecord(settings, { date: '2026-04-23', category: 'piecework', pieceworkTypeLabel: '按吨', optionLabel: '产品A', quantity: 2, unitPrice: 100 }),
    makeRecord(settings, { date: '2026-04-24', category: 'overtime', optionLabel: '加班', hours: 4, unitPrice: 25 })
  ];

  const byKey = Object.fromEntries(records.map((r) => [`${r.date}|${r.category}|${r.pieceworkTypeLabel}|${r.optionLabel}`, r]));

  assert('工时收入', byKey['2026-04-22|workHours||白班'].amount, 160);
  assert('加班收入', byKey['2026-04-22|overtime||加班'].amount, 90);
  assert('日结收入', byKey['2026-04-22|dayWork||整天'].amount, 200);
  assert('计件按箱收入', byKey['2026-04-22|piecework|按箱|产品A'].amount, 60);
  assert('扣款罚款为负', byKey['2026-04-22|deduction||罚款'].amount, -50);
  assert('奖金为正', byKey['2026-04-22|custom_bonus||默认'].amount, 500);
  assert('额外罚款为负', byKey['2026-04-22|custom_fine||默认'].amount, -30);
  assert('休息强制为0', byKey['2026-04-22|rest||休息'].amount, 0);

  const summaryAll = summarizeRecords(records, categoryList);
  assert('汇总总收入', summaryAll.totalIncome, 1330);
  assert('汇总总支出', summaryAll.totalExpense, 80);
  assert('汇总净收入', summaryAll.netIncome, 1250);

  const baseSalaryAmount = Number(settings.baseSalary.amount) || 0;
  const monthSummary = {
    ...summaryAll,
    totalIncome: summaryAll.totalIncome + baseSalaryAmount,
    netIncome: summaryAll.netIncome + baseSalaryAmount
  };
  assert('月汇总含基础工资总收入', monthSummary.totalIncome, 4830);
  assert('月汇总含基础工资净收入', monthSummary.netIncome, 4750);

  const dailyBaseSalary = evaluateBaseSalary(records, {
    ...settings,
    baseSalary: {
      enabled: true,
      amount: 3500,
      strategy: 'daily',
      targetProducts: ['产品A'],
      dailyTargetQuantity: 3,
      unitPrice: 100
    }
  }, 'month', categoryList);
  assert('按天策略工作天数去除加班休息', dailyBaseSalary.actualWorkDays, 2);
  assert('按天策略实际总件数', dailyBaseSalary.actualQuantity, 7);
  assert('按天策略应达总件数', dailyBaseSalary.requiredQuantity, 6);
  assert('按天策略不足件数', dailyBaseSalary.shortfallQuantity, 1);
  assert('按天策略扣减金额', dailyBaseSalary.deductionAmount, 100);
  assert('按天策略实发基础工资', dailyBaseSalary.appliedAmount, 3400);

  const monthlyBaseSalary = evaluateBaseSalary(records, {
    ...settings,
    baseSalary: {
      enabled: true,
      amount: 3500,
      strategy: 'monthly',
      targetProducts: ['产品A'],
      dailyTargetQuantity: 5,
      unitPrice: 10
    }
  }, 'month', categoryList);
  assert('按月策略工作天数去除加班休息', monthlyBaseSalary.actualWorkDays, 2);
  assert('按月策略实际总件数', monthlyBaseSalary.actualQuantity, 7);
  assert('按月策略应达总件数', monthlyBaseSalary.requiredQuantity, 10);
  assert('按月策略不足件数', monthlyBaseSalary.shortfallQuantity, 3);
  assert('按月策略扣减金额', monthlyBaseSalary.deductionAmount, 30);
  assert('按月策略实发基础工资', monthlyBaseSalary.appliedAmount, 3470);

  const adjustedSummary = summarizeRecords(records, categoryList, {
    settings: {
      ...settings,
      baseSalary: {
        enabled: true,
        amount: 3500,
        strategy: 'monthly',
        targetProducts: ['产品A'],
        dailyTargetQuantity: 3,
        unitPrice: 10
      }
    }
  });
  assert('达标件数总额从净收入扣减', adjustedSummary.qualifiedTargetAmount, 60);
  assert('扣减达标件数后的净收入', adjustedSummary.netIncome, 1190);
  const adjustedMarkers = buildDayMarkers(records, {
    ...settings,
    baseSalary: {
      enabled: true,
      amount: 3500,
      strategy: 'monthly',
      targetProducts: ['产品A'],
      dailyTargetQuantity: 3,
      unitPrice: 10
    }
  });
  assert('日历 4-22 净收入同步扣减', adjustedMarkers['2026-04-22'].netIncome, 920);
  assert('日历 4-23 净收入同步扣减', adjustedMarkers['2026-04-23'].netIncome, 170);

  const offsetRecords = [
    makeRecord(settings, { date: '2026-05-01', category: 'piecework', pieceworkTypeLabel: '按件', optionLabel: '产品A', quantity: 8, unitPrice: 7 }),
    makeRecord(settings, { date: '2026-05-02', category: 'piecework', pieceworkTypeLabel: '按件', optionLabel: '产品A', quantity: 12, unitPrice: 7 })
  ];
  const offsetSummary = summarizeRecords(offsetRecords, categoryList, {
    settings: {
      ...settings,
      baseSalary: {
        enabled: true,
        amount: 3500,
        strategy: 'offset',
        targetProducts: ['产品A'],
        dailyTargetQuantity: 10,
        unitPrice: 7
      }
    }
  });
  const offsetBaseSalary = evaluateBaseSalary(offsetRecords, {
    ...settings,
    baseSalary: {
      enabled: true,
      amount: 3500,
      strategy: 'offset',
      targetProducts: ['产品A'],
      dailyTargetQuantity: 10,
      unitPrice: 7
    }
  }, 'month', categoryList);
  assert('差额相抵标准金额', offsetSummary.qualifiedTargetAmount, 140);
  assert('差额相抵净收入相抵后为0', offsetSummary.netIncome, 0);
  assert('差额相抵基础工资全额计入', offsetBaseSalary.appliedAmount, 3500);
  assert('差额相抵超欠件数金额为0', offsetBaseSalary.offsetAmount, 0);

  const breakdown = buildBreakdown(records, categoryList);
  const pieceworkBox = breakdown.find((x) => x.label === '计件 · 按箱 · 产品A');
  if (!pieceworkBox) {
    throw new Error('分类明细缺少：计件 · 按箱 · 产品A');
  }
  assert('计件按箱明细金额', pieceworkBox.amount, 60);
  assert('计件按箱明细笔数件数文案', pieceworkBox.countText, '1 笔 · 5 箱');

  const trendDay = buildTrendData(records, 'day', '2026-04-22');
  const day22 = trendDay.find((x) => x.date === '2026-04-22');
  if (!day22) {
    throw new Error('日趋势数据缺少 2026-04-22');
  }
  assert('日趋势 4-22 收入', day22.income, 1030);
  assert('日趋势 4-22 支出', day22.expense, 80);
  assert('日趋势 4-22 净额', day22.net, 950);

  const trendWeek = buildTrendData(records, 'week', '2026-04-22');
  const week22 = trendWeek.find((x) => x.date === '2026-04-22');
  const week23 = trendWeek.find((x) => x.date === '2026-04-23');
  if (!week22 || !week23) {
    throw new Error('周趋势数据缺少目标日期');
  }
  assert('周趋势 4-22 收入', week22.income, 1030);
  assert('周趋势 4-22 支出', week22.expense, 80);
  assert('周趋势 4-22 净额', week22.net, 950);
  assert('周趋势 4-23 收入', week23.income, 200);
  assert('周趋势 4-23 支出', week23.expense, 0);
  assert('周趋势 4-23 净额', week23.net, 200);

  const sample = records.map((r) => ({
    date: r.date,
    category: r.category,
    optionLabel: r.optionLabel,
    pieceworkTypeLabel: r.pieceworkTypeLabel,
    amount: r.amount,
    valueText: formatRecordValue(r, categoryList)
  }));
  console.log(JSON.stringify({ ok: true, summaryAll, sample, topBreakdown: breakdown.slice(0, 8) }, null, 2));
}

main();
