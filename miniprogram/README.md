# 公司工作台 · 微信小程序

原生微信小程序工程，由本地浏览器版“公司工作台”迁移而来，并完成 2026-12-27 的页面升级（V1.0）。当前发布版本：**v0.2.0**（2026-12-28）。

- 用微信开发者工具导入本目录（`miniprogram/`）。
- 开发体验 AppID 暂为 `touristappid`，正式使用请改成自己的小程序 AppID。
- **底部五个主入口**：首页（公司文化页）、项目、产品（企业知识库）、客户、我的。电脑宽屏时切换为同序左侧导航。
- **首页**为暖色公司文化页，五个区块（品牌区、主视觉、三文化标签、主推文化卡、双列小卡）可在页面内编辑文字、图片、按钮文字/跳转、顺序和显隐；原“首页总览”已取消。
- **我的**包含本机头像/用户名和四张可编辑工具卡片（数据与设置、施工汇报、今日施工、考勤打卡）；卡片可改名称/图标/颜色/显隐并拖动排序。
- **外观风格**在“我的 → 数据与设置 → 外观风格”中切换：暖纸（默认）、极简黑白、暗夜霓虹、暖光玻璃；只改变颜色/字体/圆角/质感，不影响任何业务数据和功能，默认风格随完整备份保存/恢复。
- **产品**顶部是“企业知识库”背景标题，下有搜索框，资料以两列卡片展示，支持添加、编辑、删除卡片。
- 动效：流体形变面板、卡片到详情共享元素转场、带阻尼/速度吸附的底部抽屉、列表交错入场、按压弹性、弹性下拉刷新；均以 `utils/motion.js`、`components/fluid-panel`、`components/shared-detail`、`utils/pull-refresh.js` 等复用实现。
- 已取消阅读模块；施工汇报/模板/设计器、今日施工、拍照水印、手写签名、导出 PDF、数据与设置、完整备份等功能保留。
- 本版本继续保持本地单机模式（当前账号、当前设备），不含账号、云同步、多人协作等服务端功能；本地文件总量约 200MB 上限。
- Word/PDF 导入需要按根目录《小程序迁移说明.md》启动 `tools/template-service` 转换服务；不配置它时其他功能不受影响。

开发依据：[PRD.md](../PRD.md) · [开发计划.md](../开发计划.md) · [验收记录](../docs/acceptance-ui-v1.md) · [小程序迁移说明.md](../小程序迁移说明.md)。

## 自动化测试

```powershell
# 一次运行全部小程序测试（官方 wcc/wcsc 与 Edge 导出需要本机有对应程序/权限）
node tests/miniprogram-all.cjs
```

单独运行：`miniprogram-static`、`miniprogram-compile`、`miniprogram-m1-shell` … `miniprogram-m9-integration`、`miniprogram-logic`、`miniprogram-pages`、`miniprogram-export`、`miniprogram-m10-final`（均为 `tests/` 下的 `.test.cjs`）。

> 官方 WXML/WXSS 编译与 Node/Edge 自动化测试已通过；已在微信开发者工具 2.02.2611301 RC / iPhone 12/13 模拟器做运行抽检（证据见 `docs/acceptance-evidence/`）。真机手势/性能/慢放录制及完整 67 条 AC 签收仍须按 `docs/acceptance-ui-v1.md` 在微信环境逐项完成。
