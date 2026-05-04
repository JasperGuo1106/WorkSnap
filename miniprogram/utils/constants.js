const DEFAULT_PIECEWORK_GROUPS = [
  {
    typeLabel: '按件',
    products: ['产品A', '产品B']
  },
  {
    typeLabel: '按箱',
    products: ['产品A']
  },
  {
    typeLabel: '按吨',
    products: ['产品A']
  }
];
const DEFAULT_CUSTOM_CATEGORY_OPTIONS = ['默认'];

const CATEGORY_DEFS = [
  {
    key: 'workHours',
    label: '工时',
    iconText: '时',
    sign: 1,
    color: '#3B82F6',
    amountMode: 'multiply-hours',
    quickHours: [4, 8, 10, 12],
    options: ['白班', '夜班', '加班', '小时工']
  },
  {
    key: 'overtime',
    label: '加班',
    iconText: '加',
    sign: 1,
    color: '#6366F1',
    amountMode: 'multiply-hours',
    quickHours: [2, 4, 6, 8],
    options: ['加班']
  },
  {
    key: 'dayWork',
    label: '日结',
    iconText: '日',
    sign: 1,
    color: '#10B981',
    amountMode: 'amount',
    options: ['整天', '半天', '夜班', '包工日结']
  },
  {
    key: 'piecework',
    label: '计件',
    iconText: '件',
    sign: 1,
    color: '#8B5CF6',
    amountMode: 'multiply-quantity',
    options: DEFAULT_PIECEWORK_GROUPS[0].products,
    pieceworkGroups: DEFAULT_PIECEWORK_GROUPS
  },
  {
    key: 'subsidy',
    label: '补贴',
    iconText: '补',
    sign: 1,
    color: '#F59E0B',
    amountMode: 'amount',
    options: ['餐补', '车补', '高温补贴', '全勤奖励']
  },
  {
    key: 'deduction',
    label: '扣款',
    iconText: '扣',
    sign: -1,
    color: '#EF4444',
    amountMode: 'amount',
    options: ['迟到', '罚款', '住宿费', '餐费']
  },
  {
    key: 'rest',
    label: '休息',
    iconText: '休',
    sign: 0,
    color: '#64748B',
    amountMode: 'none',
    options: ['休息', '病假', '事假', '调休']
  }
];

const DEFAULT_SETTINGS = {
  cycleStartDay: 1,
  dailyReminderEnabled: false,
  dailyReminderTime: '20:00',
  pieceworkGroups: DEFAULT_PIECEWORK_GROUPS,
  customCategories: [],
  elderMode: false,
  profile: {
    nickname: '',
    avatarUrl: ''
  },
  baseSalary: {
    enabled: false,
    amount: 3500,
    strategy: 'daily',
    targetProducts: [],
    dailyTargetQuantity: 0,
    unitPrice: 0
  }
};

const THEME_PRESETS = [
  { name: '海蓝', value: '#3B82F6' },
  { name: '青绿', value: '#10B981' },
  { name: '暖橙', value: '#F97316' },
  { name: '莓粉', value: '#EC4899' },
  { name: '深紫', value: '#8B5CF6' }
];

const STORAGE_KEYS = {
  records: 'timebook_records',
  settings: 'timebook_settings',
  theme: 'timebook_theme',
  storageMode: 'timebook_storage_mode',
  lastReminderDate: 'timebook_last_reminder_date',
  userId: 'timebook_user_id',
  categoryUsage: 'timebook_category_usage',
  recordCategoryPresets: 'timebook_record_category_presets'
};

function getCategoryDef(key) {
  return CATEGORY_DEFS.find((item) => item.key === key) || CATEGORY_DEFS[0];
}

function clonePieceworkGroups(groups) {
  return groups.map((group) => ({
    typeLabel: group.typeLabel,
    products: [...group.products]
  }));
}

function normalizePieceworkGroups(settings) {
  const rawGroups = Array.isArray(settings && settings.pieceworkGroups)
    ? settings.pieceworkGroups
    : [];
  const legacyOptions = Array.isArray(settings && settings.pieceworkOptions)
    ? settings.pieceworkOptions
    : [];

  const normalized = [];
  const sourceGroups = rawGroups.length
    ? rawGroups
    : (legacyOptions.length ? [{ typeLabel: '按件', products: legacyOptions }] : []);

  sourceGroups.forEach((group, groupIndex) => {
    const typeLabel = String((group && group.typeLabel) || '').trim() || `计件类型${groupIndex + 1}`;
    const products = Array.isArray(group && group.products)
      ? group.products
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .filter((item, index, list) => list.indexOf(item) === index)
      : [];

    normalized.push({
      typeLabel,
      products: products.length ? products : ['默认产品']
    });
  });

  if (!normalized.length) {
    return clonePieceworkGroups(DEFAULT_PIECEWORK_GROUPS);
  }

  return normalized
    .filter((group, index, list) => list.findIndex((item) => item.typeLabel === group.typeLabel) === index)
    .map((group) => ({
      typeLabel: group.typeLabel,
      products: group.products.length ? group.products : ['默认产品']
    }));
}

function normalizePieceworkOptions(settings) {
  const groups = normalizePieceworkGroups(settings);
  return groups.reduce((result, group) => {
    group.products.forEach((product) => {
      if (!result.includes(product)) {
        result.push(product);
      }
    });
    return result;
  }, []);
}

function normalizeCustomCategories(settings) {
  const raw = Array.isArray(settings && settings.customCategories) ? settings.customCategories : [];
  const colorPool = ['#14B8A6', '#F97316', '#EC4899', '#0EA5E9', '#8B5CF6', '#22C55E', '#F59E0B', '#64748B'];
  const normalized = [];
  raw.forEach((item, index) => {
    const label = String((item && item.label) || '').trim();
    if (!label) {
      return;
    }
    const key = String((item && item.key) || '').trim() || `custom_${Date.now()}_${index}`;
    const safeKey = key.startsWith('custom_') ? key : `custom_${key}`;
    const sign = Number(item && item.sign);
    const normalizedSign = sign === -1 ? -1 : (sign === 0 ? 0 : 1);
    const color = (item && item.color) || colorPool[index % colorPool.length];
    normalized.push({
      key: safeKey,
      label,
      iconText: label.slice(0, 1),
      sign: normalizedSign,
      color,
      amountMode: normalizedSign === 0 ? 'none' : 'amount',
      options: DEFAULT_CUSTOM_CATEGORY_OPTIONS
    });
  });
  return normalized;
}

function buildCategoryList(settings) {
  const pieceworkGroups = normalizePieceworkGroups(settings);
  const customCategories = normalizeCustomCategories(settings);
  const base = CATEGORY_DEFS.map((item) => (
    item.key === 'piecework'
      ? {
        ...item,
        options: pieceworkGroups[0].products,
        pieceworkGroups
      }
      : item
  ));
  return base.concat(customCategories);
}

function getCategoryDefFromList(categoryKey, categoryList) {
  const list = Array.isArray(categoryList) ? categoryList : CATEGORY_DEFS;
  const found = list.find((item) => item.key === categoryKey);
  if (found) {
    return found;
  }
  if (String(categoryKey || '').startsWith('custom_')) {
    return {
      key: categoryKey,
      label: '自定义',
      iconText: '自',
      sign: 1,
      color: '#64748B',
      amountMode: 'amount',
      options: DEFAULT_CUSTOM_CATEGORY_OPTIONS
    };
  }
  return getCategoryDef(categoryKey);
}

module.exports = {
  CATEGORY_DEFS,
  DEFAULT_CUSTOM_CATEGORY_OPTIONS,
  DEFAULT_PIECEWORK_GROUPS,
  DEFAULT_SETTINGS,
  THEME_PRESETS,
  STORAGE_KEYS,
  getCategoryDef,
  buildCategoryList,
  getCategoryDefFromList,
  normalizeCustomCategories,
  normalizePieceworkGroups,
  normalizePieceworkOptions
};
