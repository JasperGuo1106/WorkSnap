const { getSettings, saveSettings, getTheme } = require('../../services/repository');
const { normalizePieceworkGroups } = require('../../utils/constants');

const STRATEGY_OPTIONS = [
  {
    key: 'daily',
    title: '按天达标扣减',
    desc: '每天统计所选产品件数，不足部分按件数 x 单价扣减'
  },
  {
    key: 'monthly',
    title: '按月总量扣减',
    desc: '月总件数对比 实际工作天数 x 每天达标件数，不足部分按件数 x 单价扣减'
  },
  {
    key: 'offset',
    title: '差额相抵',
    desc: '按月用总件数和总标准件数相抵，超做和少做可互相抵消'
  }
];

function normalizeBaseSalary(baseSalary) {
  const raw = baseSalary || {};
  return {
    enabled: !!raw.enabled,
    amount: Number(raw.amount ?? raw.fixedBaseSalary ?? 0) || 0,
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

function buildProductOptions(settings, baseSalary) {
  const selectedProducts = new Set(baseSalary.targetProducts || []);
  const products = normalizePieceworkGroups(settings)
    .reduce((result, group) => result.concat(group.products || []), [])
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .filter((item, index, list) => list.indexOf(item) === index);
  return products.map((label) => ({
    label,
    selected: selectedProducts.has(label)
  }));
}

function buildRulePreview(baseSalary) {
  const productsText = (baseSalary.targetProducts && baseSalary.targetProducts.length)
    ? baseSalary.targetProducts.join(' / ')
    : '未选择产品';
  const dailyTargetText = baseSalary.dailyTargetQuantity > 0
    ? `${baseSalary.dailyTargetQuantity} 件`
    : '未设置';
  const unitPriceText = baseSalary.unitPrice > 0
    ? `${baseSalary.unitPrice} 元/件`
    : '未设置';
  if (baseSalary.strategy === 'offset') {
    return [
      `考核产品：${productsText}`,
      `差额公式：基本工资 + (月总件数 - 实际工作天数 x 每天达标件数) x ${unitPriceText}`,
      '每天净收入会先扣掉标准件数金额，月底再与基本工资一起汇总'
    ];
  }
  if (baseSalary.strategy === 'monthly') {
    return [
      `考核产品：${productsText}`,
      `月度公式：月总件数 - 实际工作天数 x 每天达标件数`,
      `扣减金额：不足件数 x ${unitPriceText}，加班和休息不计入实际工作天数`
    ];
  }
  return [
    `考核产品：${productsText}`,
    `每日标准：${dailyTargetText}`,
    `每天不足部分按 ${unitPriceText} 扣减，未配置规则时默认不扣减`
  ];
}

function buildViewData(settings) {
  const baseSalary = normalizeBaseSalary(settings.baseSalary || {});
  const productOptions = buildProductOptions(settings, baseSalary);
  return {
    settings: {
      ...settings,
      baseSalary
    },
    strategyOptions: STRATEGY_OPTIONS.map((item) => ({
      ...item,
      active: item.key === baseSalary.strategy
    })),
    productOptions,
    previewLines: buildRulePreview(baseSalary)
  };
}

Page({
  data: {
    elderMode: false,
    themeColor: '#3B82F6',
    settings: {
      baseSalary: {}
    },
    strategyOptions: STRATEGY_OPTIONS,
    productOptions: [],
    previewLines: []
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
  onStrategyChange(event) {
    this.updateBaseSalary({
      strategy: event.currentTarget.dataset.strategy
    });
  },
  onToggleTargetProduct(event) {
    const product = String(event.currentTarget.dataset.product || '').trim();
    if (!product) {
      return;
    }
    const selected = new Set(this.data.settings.baseSalary.targetProducts || []);
    if (selected.has(product)) {
      selected.delete(product);
    } else {
      selected.add(product);
    }
    this.updateBaseSalary({
      targetProducts: [...selected]
    });
  },
  onDailyTargetQuantityInput(event) {
    this.updateBaseSalary({
      dailyTargetQuantity: event.detail.value
    });
  },
  onUnitPriceInput(event) {
    this.updateBaseSalary({
      unitPrice: event.detail.value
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
    if (baseSalary.enabled && baseSalary.dailyTargetQuantity < 0) {
      wx.showToast({
        title: '每天达标件数不能小于 0',
        icon: 'none'
      });
      return;
    }
    if (baseSalary.enabled && baseSalary.unitPrice < 0) {
      wx.showToast({
        title: '扣减单价不能小于 0',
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
