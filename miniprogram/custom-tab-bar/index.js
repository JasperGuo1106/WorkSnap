const { getTheme, getSettings } = require('../services/repository');
const { STORAGE_KEYS } = require('../utils/constants');

const THEME_ICON_SUFFIX = {
  '#3B82F6': 'blue',
  '#10B981': 'green',
  '#F97316': 'orange',
  '#EC4899': 'pink',
  '#8B5CF6': 'purple'
};

const TAB_ITEMS = [
  {
    key: 'home',
    pagePath: '/pages/home/home',
    route: 'pages/home/home',
    text: '记录'
  },
  {
    key: 'stats',
    pagePath: '/pages/stats/stats',
    route: 'pages/stats/stats',
    text: '统计'
  },
  {
    key: 'me',
    pagePath: '/pages/settings/settings',
    route: 'pages/settings/settings',
    text: '我的'
  }
];

function resolveThemeSuffix(themeColor) {
  const key = String(themeColor || '').toUpperCase();
  return THEME_ICON_SUFFIX[key] || 'blue';
}

function buildIconPath(key, active, themeColor) {
  if (active) {
    return `/assets/tabbar/${key}-${resolveThemeSuffix(themeColor)}.svg`;
  }
  return `/assets/tabbar/${key}-normal.svg`;
}

function getCurrentSelected() {
  const pages = getCurrentPages();
  const current = pages[pages.length - 1];
  const route = (current && current.route) || '';
  return TAB_ITEMS.findIndex((item) => item.route === route);
}

function getImmediateThemeColor() {
  const app = typeof getApp === 'function' ? getApp() : null;
  const globalThemeColor = app && app.globalData && app.globalData.themeColor;
  if (globalThemeColor) {
    return globalThemeColor;
  }
  return wx.getStorageSync(STORAGE_KEYS.theme) || '#3B82F6';
}

function getImmediateElderMode() {
  const app = typeof getApp === 'function' ? getApp() : null;
  const globalSettings = app && app.globalData && app.globalData.settings;
  if (globalSettings && typeof globalSettings.elderMode === 'boolean') {
    return !!globalSettings.elderMode;
  }
  const savedSettings = wx.getStorageSync(STORAGE_KEYS.settings) || {};
  return !!savedSettings.elderMode;
}

function buildList(selected, themeColor) {
  return TAB_ITEMS.map((item, index) => ({
    key: item.key,
    pagePath: item.pagePath,
    text: item.text,
    hideText: false,
    icon: buildIconPath(item.key, selected === index, themeColor)
  }));
}

Component({
  data: {
    selected: 0,
    themeColor: getImmediateThemeColor(),
    elderMode: getImmediateElderMode(),
    hidden: false,
    color: '#9ca3af',
    list: [],
    iconErrorShown: false
  },
  lifetimes: {
    async attached() {
      this.syncImmediateContext();
      await this.refreshContext();
    }
  },
  pageLifetimes: {
    async show() {
      this.syncImmediateContext();
      await this.refreshContext();
    }
  },
  methods: {
    syncFromPage(payload = {}) {
      this.applyState({
        selected: Number.isInteger(payload.selected) ? payload.selected : this.data.selected,
        themeColor: payload.themeColor || getImmediateThemeColor(),
        elderMode: typeof payload.elderMode === 'boolean' ? payload.elderMode : getImmediateElderMode(),
        hidden: typeof payload.hidden === 'boolean' ? payload.hidden : this.data.hidden
      });
    },
    syncImmediateContext() {
      const selected = getCurrentSelected();
      this.applyState({
        selected: selected > -1 ? selected : this.data.selected,
        themeColor: getImmediateThemeColor(),
        elderMode: getImmediateElderMode()
      });
    },
    applyState(nextData = {}) {
      const selected = Number.isInteger(nextData.selected) ? nextData.selected : this.data.selected;
      const themeColor = nextData.themeColor || this.data.themeColor || '#3B82F6';
      const elderMode = typeof nextData.elderMode === 'boolean' ? nextData.elderMode : this.data.elderMode;
      const hidden = typeof nextData.hidden === 'boolean' ? nextData.hidden : this.data.hidden;
      this.setData({
        selected,
        themeColor,
        elderMode,
        hidden,
        color: '#9ca3af',
        list: buildList(selected, themeColor)
      });
    },
    setHidden(hidden) {
      this.applyState({
        hidden: !!hidden
      });
    },
    async syncThemeColor(themeColor) {
      const nextThemeColor = themeColor || (await getTheme().catch(() => '#3B82F6')) || '#3B82F6';
      const selected = getCurrentSelected();
      const app = typeof getApp === 'function' ? getApp() : null;
      if (app && app.globalData) {
        app.globalData.themeColor = nextThemeColor;
      }
      this.applyState({
        themeColor: nextThemeColor,
        selected: selected > -1 ? selected : this.data.selected
      });
    },
    async refreshContext() {
      const [themeColor, settings] = await Promise.all([
        getTheme().catch(() => '#3B82F6'),
        getSettings().catch(() => ({}))
      ]);
      const latestSelected = getCurrentSelected();
      const app = typeof getApp === 'function' ? getApp() : null;
      if (app && app.globalData) {
        app.globalData.themeColor = themeColor || '#3B82F6';
        app.globalData.settings = settings || {};
      }
      this.applyState({
        themeColor: themeColor || '#3B82F6',
        elderMode: !!(settings && settings.elderMode),
        selected: latestSelected > -1 ? latestSelected : this.data.selected
      });
    },
    onSwitchTab(event) {
      const path = event.currentTarget.dataset.path;
      const selected = Number(event.currentTarget.dataset.index);
      if (!path) {
        return;
      }
      if (Number.isFinite(selected) && selected === this.data.selected) {
        return;
      }
      if (Number.isFinite(selected) && selected >= 0) {
        this.applyState({ selected });
      }
      wx.switchTab({ url: path });
    },
    onIconError(event) {
      if (this.data.iconErrorShown) {
        return;
      }
      this.setData({ iconErrorShown: true });
      console.error('tabbar svg load failed', event);
    }
  }
});
