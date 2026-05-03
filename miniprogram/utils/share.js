const APP_NAME = '极简记工';
const SHARE_SLOGAN = '记工不靠脑子，工资心里有数';
const SHARE_VERSION = '20260503v2';

const SHARE_MENUS = ['shareAppMessage', 'shareTimeline'];
const SHARE_IMAGE_CACHE = {};

const SHARE_SCENE_CONFIG = {
  home: {
    path: '/pages/home/home',
    imageUrl: '/assets/share/share-home.jpg',
    appMessageTitle: '记录工时不靠脑子，工资心里有数。工时、计件、补贴扣款，打开就能记',
    timelineTitle: '记录工时不靠脑子，工资心里有数',
    query: {
      from: 'share',
      scene: 'home',
      sv: SHARE_VERSION
    }
  },
  stats: {
    path: '/pages/stats/stats',
    imageUrl: '/assets/share/share-stats.jpg',
    appMessageTitle: '工资明细不用翻半天，趋势、分类、账单一眼看清',
    timelineTitle: '这个月挣多少，一眼就明白',
    query: {
      from: 'share',
      scene: 'stats',
      sv: SHARE_VERSION
    }
  },
  settings: {
    path: '/pages/settings/settings',
    imageUrl: '/assets/share/share-settings.jpg',
    appMessageTitle: '长辈模式、主题切换、CSV 导入导出都配齐了，家里人也能直接上手',
    timelineTitle: '把记录工时调顺手，记录工时更省心',
    query: {
      from: 'share',
      scene: 'settings',
      sv: SHARE_VERSION
    }
  }
};

function buildQuery(query = {}) {
  return Object.keys(query)
    .filter((key) => query[key] !== '' && query[key] !== null && typeof query[key] !== 'undefined')
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(String(query[key]))}`)
    .join('&');
}

function buildPath(path, query = {}) {
  const queryString = buildQuery(query);
  return queryString ? `${path}?${queryString}` : path;
}

function getShareSceneConfig(scene) {
  return SHARE_SCENE_CONFIG[scene] || SHARE_SCENE_CONFIG.home;
}

function getResolvedImageUrl(scene, imageUrl) {
  if (imageUrl) {
    return imageUrl;
  }
  if (SHARE_IMAGE_CACHE[scene]) {
    return SHARE_IMAGE_CACHE[scene];
  }
  const config = getShareSceneConfig(scene);
  return config.imageUrl;
}

function buildShareOptions(scene, extra = {}) {
  const config = getShareSceneConfig(scene);
  const mergedQuery = {
    ...(config.query || {}),
    ...(extra.query || {})
  };

  return {
    appMessage: {
      title: extra.appMessageTitle || config.appMessageTitle || `${APP_NAME}｜${SHARE_SLOGAN}`,
      path: buildPath(config.path, mergedQuery),
      imageUrl: getResolvedImageUrl(scene, extra.imageUrl)
    },
    timeline: {
      title: extra.timelineTitle || config.timelineTitle || SHARE_SLOGAN,
      query: buildQuery(mergedQuery),
      imageUrl: getResolvedImageUrl(scene, extra.imageUrl)
    }
  };
}

function preloadShareImage(scene) {
  const config = getShareSceneConfig(scene);
  if (SHARE_IMAGE_CACHE[scene]) {
    return Promise.resolve(SHARE_IMAGE_CACHE[scene]);
  }
  if (!wx.getImageInfo) {
    return Promise.resolve(config.imageUrl);
  }
  return new Promise((resolve) => {
    wx.getImageInfo({
      src: config.imageUrl,
      success: (res) => {
        const nextImageUrl = (res && res.path) || config.imageUrl;
        SHARE_IMAGE_CACHE[scene] = nextImageUrl;
        resolve(nextImageUrl);
      },
      fail: () => {
        resolve(config.imageUrl);
      }
    });
  });
}

function showPageShareMenu() {
  if (wx.showShareMenu) {
    wx.showShareMenu({
      menus: SHARE_MENUS
    });
  }
}

module.exports = {
  APP_NAME,
  SHARE_SLOGAN,
  buildShareOptions,
  preloadShareImage,
  showPageShareMenu
};
