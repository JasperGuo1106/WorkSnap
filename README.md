# WorkSnap

一个原生微信小程序记工工具，面向日常工时、计件、补贴扣款和收入统计场景，支持长辈模式、主题切换、自定义分类、CSV 导入导出和页面分享。

## 功能概览

- 记录页
  - 按日期快速记一笔
  - 支持工时、加班、日结、计件、补贴、扣款、休息和自定义分类
  - 支持常用选项、产品和计件类型的快捷录入
- 统计页
  - 支持按日、周、月查看统计
  - 提供趋势图、分类汇总和账单明细
  - 月汇总可叠加基础工资
- 我的页
  - 支持头像和昵称自定义
  - 支持主题设置、长辈模式、考勤提醒、薪资规则、自定义分类和数据导出
- 数据能力
  - CSV 导入导出
  - 本地存储
  - 页面分享给朋友与朋友圈

## 项目结构

```text
.
├── miniprogram
│   ├── assets                # 图标、分享封面、tabBar 资源
│   ├── custom-tab-bar        # 自定义底部导航
│   ├── pages                 # 页面与子页面
│   ├── services              # 数据仓储与存储适配
│   ├── utils                 # 常量、日期、统计、CSV、分享等工具
│   ├── app.js
│   ├── app.json
│   └── app.wxss
├── scripts
│   ├── generate-tabbar-svgs.py
│   └── verify-calcs.js       # 计算逻辑校验脚本
├── project.config.json
└── README.md
```

## 技术方案

- 原生微信小程序
- 自定义 `tabBar`
- 本地存储优先的数据层
- 通过 `repository` 统一管理设置、记录和用户信息
- 通过 `utils/stats.js` 统一计算趋势、汇总和明细数据

## 开发与调试

### 环境要求

- 微信开发者工具
- Node.js 18+

### 打开方式

1. 使用微信开发者工具导入项目根目录
2. 确认小程序根目录为 `miniprogram/`
3. 如需真机调试，使用 `miniprogram/project.config.json` 中的 AppID

### 关键说明

- `project.private.config.json` 为本地私有调试配置，不建议提交到仓库
- 分享封面资源位于 `miniprogram/assets/share/`
- 自定义底部导航图标资源位于 `miniprogram/assets/tabbar/`

## 校验脚本

项目内置了一个计算逻辑校验脚本，用于验证工时、加班、日结、计件、扣款、奖金、基础工资汇总等核心场景。

```bash
node scripts/verify-calcs.js
```

## 页面说明

- `pages/home/home`
  - 首页记录与按日期录入
- `pages/stats/stats`
  - 数据统计、图表和账单
- `pages/settings/settings`
  - 个人资料、主题与功能设置
- `pages/profile-*`
  - 设置页下的各功能子页面

## 发布前建议

- 真机检查自定义 `tabBar` 图标显示
- 真机检查分享菜单和分享卡片
- 回归 `verify-calcs.js`
- 检查 CSV 导入导出链路

## 仓库说明

当前仓库目标远程地址：

```text
git@github.com:JasperGuo1106/WorkSnap.git
```
