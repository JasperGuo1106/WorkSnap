const { getTheme, getOrCreateUserId, getSettings, saveSettings } = require('../../services/repository');
const { buildShareOptions, showPageShareMenu } = require('../../utils/share');

const DEFAULT_PROFILE_NAME = '记工伙伴';

function buildSvgIcon({ bgColor, strokeColor, path, fill = 'none' }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
    <rect x="2" y="2" width="44" height="44" rx="14" fill="${bgColor}"/>
    <path d="${path}" fill="${fill}" stroke="${strokeColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function hexToRgba(hex, alpha) {
  const normalized = String(hex || '').replace('#', '');
  if (normalized.length !== 6) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getMiniProgramVersion() {
  try {
    if (!wx.getAccountInfoSync) {
      return { appVersion: '', envVersion: '' };
    }
    const info = wx.getAccountInfoSync();
    const miniProgram = (info && info.miniProgram) || {};
    return {
      appVersion: miniProgram.version || '',
      envVersion: miniProgram.envVersion || ''
    };
  } catch (error) {
    return { appVersion: '', envVersion: '' };
  }
}

function buildProfileState(profile = {}) {
  const nickname = String(profile.nickname || '').trim();
  const avatarUrl = String(profile.avatarUrl || '').trim();
  const displayName = nickname || DEFAULT_PROFILE_NAME;
  return {
    profileNickname: nickname,
    profileAvatarUrl: avatarUrl,
    profileDisplayName: displayName,
    profileInitial: displayName.slice(0, 1)
  };
}

function getUserDataPath() {
  return (wx.env && wx.env.USER_DATA_PATH) || '';
}

function isLocalAvatarPath(filePath) {
  const root = getUserDataPath();
  return !!root && String(filePath || '').startsWith(root);
}

function copyAvatarToLocal(tempPath) {
  if (!tempPath) {
    return Promise.resolve('');
  }
  if (isLocalAvatarPath(tempPath)) {
    return Promise.resolve(tempPath);
  }
  const fs = wx.getFileSystemManager && wx.getFileSystemManager();
  const root = getUserDataPath();
  if (!fs || !root) {
    return Promise.resolve(tempPath);
  }
  const matched = String(tempPath).match(/\.(png|jpg|jpeg|webp|gif)/i);
  const ext = matched ? matched[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
  const targetPath = `${root}/profile-avatar-${Date.now()}.${ext}`;
  if (String(tempPath).startsWith('http') && wx.downloadFile) {
    return new Promise((resolve) => {
      wx.downloadFile({
        url: tempPath,
        filePath: targetPath,
        success: (res) => {
          resolve((res && res.statusCode === 200 && res.filePath) || tempPath);
        },
        fail: () => resolve(tempPath)
      });
    });
  }
  return new Promise((resolve) => {
    fs.copyFile({
      srcPath: tempPath,
      destPath: targetPath,
      success: () => resolve(targetPath),
      fail: () => resolve(tempPath)
    });
  });
}

function removeLocalAvatar(filePath) {
  if (!isLocalAvatarPath(filePath)) {
    return Promise.resolve();
  }
  const fs = wx.getFileSystemManager && wx.getFileSystemManager();
  if (!fs) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    fs.unlink({
      filePath,
      complete: () => resolve()
    });
  });
}

function createMenus(themeColor = '#3B82F6') {
  const softBg = hexToRgba(themeColor, 0.1);
  return [
    {
      sectionTitle: '账号与外观',
      items: [
        {
          title: '身份信息',
          desc: '查看用户 ID',
          path: '/pages/profile-account/account',
          icon: buildSvgIcon({
            bgColor: softBg,
            strokeColor: themeColor,
            path: 'M24 14a5.5 5.5 0 1 1 0 11a5.5 5.5 0 0 1 0-11zm-10 21c1.8-4.6 5.9-7 10-7s8.2 2.4 10 7'
          })
        },
        {
          title: '主题设置',
          desc: '切换全局主题配色',
          path: '/pages/profile-theme/theme',
          icon: buildSvgIcon({
            bgColor: softBg,
            strokeColor: themeColor,
            path: 'M24 12c6.6 0 12 5.4 12 12c0 5.7-4 10.4-9.4 11.6c-1.8.4-3.1-1-2.8-2.8c.2-1.2.8-2.2 1.5-3c.8-.9.4-2.4-.8-2.8A10.4 10.4 0 0 1 14 17.5c0-3 4.3-5.5 10-5.5z'
          })
        }
      ]
    },
    {
      sectionTitle: '记录与规则',
      items: [
        {
          title: '考勤与提醒',
          desc: '设置考勤周期和每日提醒',
          path: '/pages/profile-attendance/attendance',
          icon: buildSvgIcon({
            bgColor: softBg,
            strokeColor: themeColor,
            path: 'M16 18v-3m16 3v-3M13 20h22M15 15h18a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2V17a2 2 0 0 1 2-2zm9 9v6m-3-3h6'
          })
        },
        {
          title: '薪资规则',
          desc: '设置是否启用基本工资',
          path: '/pages/profile-salary/salary',
          icon: buildSvgIcon({
            bgColor: softBg,
            strokeColor: themeColor,
            path: 'M16 18h16M16 24h16M16 30h10M14 12h20a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z'
          })
        },
        {
          title: '自定义分类',
          desc: '管理普通分类、计件类型和产品',
          path: '/pages/profile-categories/categories',
          icon: buildSvgIcon({
            bgColor: softBg,
            strokeColor: themeColor,
            path: 'M16 18h7l3 4h8v10a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2V20a2 2 0 0 1 2-2zm8 8v6m-3-3h6'
          })
        },
        {
          title: '数据导入导出',
          desc: '按日、周、月导出 CSV',
          path: '/pages/profile-export/export',
          icon: buildSvgIcon({
            bgColor: softBg,
            strokeColor: themeColor,
            path: 'M24 15v14m0 0l-5-5m5 5l5-5M15 33h18'
          })
        }
      ]
    }
  ];
}

function createElderModeIcon(themeColor = '#3B82F6') {
  return buildSvgIcon({
    bgColor: hexToRgba(themeColor, 0.1),
    strokeColor: themeColor,
    path: 'M18 15v18M24 12v24M30 17v14M14 34h20'
  });
}

Page({
  data: {
    themeColor: '#3B82F6',
    themeShadowColor: hexToRgba('#3B82F6', 0.18),
    userId: '',
    elderMode: false,
    menuSections: createMenus('#3B82F6'),
    elderModeIcon: createElderModeIcon('#3B82F6'),
    profileAvatarUrl: '',
    profileDisplayName: DEFAULT_PROFILE_NAME,
    profileInitial: '记',
    showAvatarSheet: false,
    showNicknameSheet: false,
    showNicknameEditor: false,
    nicknameDraft: '',
    appVersion: '',
    envVersion: ''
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
      selected: 2,
      themeColor: (app && app.globalData && app.globalData.themeColor) || this.data.themeColor || '#3B82F6',
      elderMode: !!(app && app.globalData && app.globalData.settings && app.globalData.settings.elderMode),
      hidden: !!(this.data.showAvatarSheet || this.data.showNicknameSheet || this.data.showNicknameEditor)
    });
  },
  async onShow() {
    this.showShareMenu();
    this.syncTabBar();
    try {
      const versionInfo = getMiniProgramVersion();
      const [themeColor, userId, settings] = await Promise.all([
        getTheme().catch(() => '#3B82F6'),
        getOrCreateUserId().catch(() => ''),
        getSettings().catch(() => ({}))
      ]);
      this.setData({
        themeColor: themeColor || '#3B82F6',
        themeShadowColor: hexToRgba(themeColor || '#3B82F6', 0.18),
        userId: userId || '暂未生成',
        elderMode: !!(settings && settings.elderMode),
        menuSections: createMenus(themeColor || '#3B82F6'),
        elderModeIcon: createElderModeIcon(themeColor || '#3B82F6'),
        ...buildProfileState(settings && settings.profile),
        appVersion: versionInfo.appVersion,
        envVersion: versionInfo.envVersion
      });
      const app = getApp();
      if (app && app.globalData) {
        app.globalData.themeColor = themeColor || '#3B82F6';
        app.globalData.settings = settings || {};
      }
      this.syncTabBar();

      if (wx.setTabBarStyle) {
        wx.setTabBarStyle({ selectedColor: themeColor || '#3B82F6' });
      }
    } catch (error) {
      console.error('settings page load failed', error);
      this.setData({
        themeColor: '#3B82F6',
        userId: '加载失败，请重试',
        elderMode: false,
        elderModeIcon: createElderModeIcon('#3B82F6'),
        ...buildProfileState()
      });
    }
  },
  onShareAppMessage() {
    return buildShareOptions('settings', {
      imageUrl: '../../assets/share/share-settings.jpg'
    }).appMessage;
  },
  onShareTimeline() {
    return buildShareOptions('settings', {
      imageUrl: '../../assets/share/share-settings.jpg'
    }).timeline;
  },
  async onElderModeChange(event) {
    const enabled = !!(event && event.detail && event.detail.value);
    const settings = await getSettings().catch(() => ({}));
    const nextSettings = {
      ...settings,
      elderMode: enabled
    };
    await saveSettings(nextSettings);
    getApp().globalData.settings = nextSettings;
    this.setData({ elderMode: enabled });
    wx.showToast({
      title: enabled ? '已开启长辈模式' : '已关闭长辈模式',
      icon: 'none'
    });
  },
  onOpenAvatarSheet() {
    this.setData({
      showAvatarSheet: true,
      showNicknameSheet: false,
      showNicknameEditor: false
    }, () => this.syncTabBar());
  },
  onOpenNicknameSheet() {
    this.setData({
      showAvatarSheet: false,
      showNicknameSheet: true,
      showNicknameEditor: false
    }, () => this.syncTabBar());
  },
  onOpenNicknameEditor() {
    this.setData({
      showAvatarSheet: false,
      showNicknameSheet: false,
      showNicknameEditor: true,
      nicknameDraft: this.data.profileDisplayName === DEFAULT_PROFILE_NAME
        ? ''
        : this.data.profileDisplayName
    }, () => this.syncTabBar());
  },
  onCloseSheets() {
    this.setData({
      showAvatarSheet: false,
      showNicknameSheet: false,
      showNicknameEditor: false
    }, () => this.syncTabBar());
  },
  onNicknameDraftInput(event) {
    this.setData({
      nicknameDraft: String(event.detail.value || '')
    });
  },
  async saveProfile(nextProfile, options = {}) {
    const settings = await getSettings().catch(() => ({}));
    const previousProfile = (settings && settings.profile) || {};
    const mergedProfile = {
      nickname: typeof nextProfile.nickname === 'string'
        ? nextProfile.nickname.trim()
        : String(previousProfile.nickname || '').trim(),
      avatarUrl: typeof nextProfile.avatarUrl === 'string'
        ? nextProfile.avatarUrl.trim()
        : String(previousProfile.avatarUrl || '').trim()
    };
    const nextSettings = {
      ...settings,
      profile: mergedProfile
    };
    await saveSettings(nextSettings);
    const app = getApp();
    if (app && app.globalData) {
      app.globalData.settings = nextSettings;
    }
    this.setData(buildProfileState(mergedProfile));
    this.onCloseSheets();
    if (options.cleanupAvatar && previousProfile.avatarUrl && previousProfile.avatarUrl !== mergedProfile.avatarUrl) {
      await removeLocalAvatar(previousProfile.avatarUrl);
    }
    if (options.toastText) {
      wx.showToast({
        title: options.toastText,
        icon: 'none'
      });
    }
  },
  async onSaveNickname() {
    const nickname = String(this.data.nicknameDraft || '').trim();
    await this.saveProfile(
      { nickname },
      { toastText: nickname ? '昵称已更新' : '已恢复默认昵称' }
    );
  },
  async onChooseWechatAvatar(event) {
    const avatarUrl = event && event.detail && event.detail.avatarUrl;
    if (!avatarUrl) {
      return;
    }
    const localAvatarUrl = await copyAvatarToLocal(avatarUrl);
    await this.saveProfile(
      { avatarUrl: localAvatarUrl },
      { cleanupAvatar: true, toastText: '头像已更新' }
    );
  },
  onChooseCustomAvatar() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const tempFilePath = res && res.tempFilePaths && res.tempFilePaths[0];
        if (!tempFilePath) {
          return;
        }
        const localAvatarUrl = await copyAvatarToLocal(tempFilePath);
        await this.saveProfile(
          { avatarUrl: localAvatarUrl },
          { cleanupAvatar: true, toastText: '头像已更新' }
        );
      }
    });
  },
  onUseWechatNickname() {
    if (!wx.getUserProfile) {
      wx.showToast({
        title: '当前微信版本不支持',
        icon: 'none'
      });
      return;
    }
    wx.getUserProfile({
      desc: '用于同步你的微信昵称',
      success: async ({ userInfo = {} }) => {
        await this.saveProfile(
          {
            nickname: String(userInfo.nickName || '').trim()
          },
          { toastText: '已同步微信昵称' }
        );
      },
      fail: () => {
        wx.showToast({
          title: '未获取到微信昵称',
          icon: 'none'
        });
      }
    });
  },
  onCopyUserId() {
    const userId = this.data.userId;
    if (!userId || userId === '暂未生成' || userId === '加载失败，请重试') {
      wx.showToast({
        title: '暂无可复制的用户 ID',
        icon: 'none'
      });
      return;
    }
    wx.setClipboardData({
      data: userId,
      success: () => {
        wx.showToast({
          title: '已复制用户 ID',
          icon: 'none'
        });
      }
    });
  },
  onNavigate(event) {
    wx.navigateTo({
      url: event.currentTarget.dataset.path,
      fail: () => {
        wx.showToast({
          title: '页面打开失败',
          icon: 'none'
        });
      }
    });
  }
});
