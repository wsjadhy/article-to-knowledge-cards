# 公司工作台 · 微信小程序页面升级验收记录

- 依据：[PRD.md](../PRD.md) V1.0、[开发计划.md](../开发计划.md)
- 自动化验证环境：Windows、Node v24.22.3、微信开发者工具安装目录中的官方 `wcc/wcsc`、Microsoft Edge、Playwright 1.49.1
- 开发者工具模拟器抽检环境：微信开发者工具 2.02.2611301 RC；基础库 3.18.3；模拟器 iPhone 12/13
- 人工真机/电脑微信环境：微信开发者工具版本：________；手机/系统：________；电脑微信版本：________
- 自动化验收执行者：DeepSeek Harness；日期：2026-12-27

> **当前状态**：自动化测试 **20/20 个测试文件通过**（含 R1–R5 反馈/主题测试）；**微信开发者工具模拟器运行时抽检通过**（详见 1.1、1.2、1.3）。**真机触控/性能/慢放录制及完整 67 条 AC 人工签收尚未执行**。下方勾选项在人工验收前保持未勾选，不能把自动化结果等同于真机通过。

> 每条 AC 由执行者填写“通过/失败/未测”，并记录证据（截图或录屏文件名）。未测不得当作通过。动效 AC 至少用屏幕录制/开发者工具慢放检查。

## 1. 自动测试结果

| 测试 | 命令 | 结果 | 备注 |
|---|---|---|---|
| 静态检查 | `node tests/miniprogram-static.test.cjs` | 通过 | 24 页面 / 36 WXML / 177 文件；resizable=true；无阅读页面 |
| 官方 WXML/WXSS 编译 | `node tests/miniprogram-compile.test.cjs` | 通过 | wcc 36 WXML；wcsc 逐个编译 37 WXSS（合计 184375 bytes） |
| 逻辑/存储/备份 | `node tests/miniprogram-logic.test.cjs` | 通过 | 9 项逻辑/备份测试；新配置随备份恢复 |
| 页面生命周期/写操作 | `node tests/miniprogram-pages.test.cjs` | 通过 | 38 个页面实例、24 个页面模块；首页/我的/产品写操作 |
| Canvas/PDF 导出 | `node tests/miniprogram-export.test.cjs` | 通过 | 固定日志 4 页 / 自由设计 1 页；PDF 含图片页面 |
| M1 五项导航/暖色体系 | `node tests/miniprogram-m1-shell.test.cjs` | 通过 | 五入口、主/子页面分层、暖色令牌、路由白名单 |
| M2 配置/兼容 | `node tests/miniprogram-m2-config.test.cjs` | 通过 | 默认值、规范化、未知值回退、旧状态兼容 |
| M3 动效基础件 | `node tests/miniprogram-m3-motion.test.cjs` | 通过 | 橡皮筋/速度吸附/交错/下拉刷新/流体/共享组件基础实现 |
| M4 新首页 | `node tests/miniprogram-m4-home.test.cjs` | 通过 | 五区块、无旧首页总览、编辑入口/排序/显隐/链接/恢复默认；写操作见 pages 测试 |
| M5 我的 | `node tests/miniprogram-m5-my.test.cjs` | 通过 | 资料、四卡片、编辑/拖拽/隐藏恢复/恢复默认；写操作见 pages 测试 |
| M6 产品 | `node tests/miniprogram-m6-product.test.cjs` | 通过 | 企业知识库、双列卡片、管理/删除入口、下拉/交错接入 |
| M7 项目/客户 | `node tests/miniprogram-m7-lists.test.cjs` | 通过 | 卡片网格、筛选胶囊、业务字段/操作保留、刷新/交错 |
| M8 业务子页 | `node tests/miniprogram-m8-subpages.test.cjs` | 通过 | 去旧壳、暖色、功能标记/关键函数保留 |
| M9 全站动效/共享转场 | `node tests/miniprogram-m9-integration.test.cjs` | 通过 | 共享元素宿主/封面转场、按压/拖拽/下拉/交错覆盖 |
| M10 最终静态验收 | `node tests/miniprogram-m10-final.test.cjs` | 通过 | 范围、文件、关键模块、旧总览清理、文档 |
| R1 主入口白屏 | `node tests/miniprogram-r1-navigation.test.cjs` | 通过 | 自定义 tabBar + switchTab；选中态同步；主入口不再 reLaunch |
| R2 流体缩放 | `node tests/miniprogram-r2-fluid-morph.test.cjs` | 通过 | scale/圆角同步缓动；起点椭圆圆角补偿；收回复用同一参数 |
| R3 交错卡顿 | `node tests/miniprogram-r3-stagger-performance.test.cjs` | 通过 | 仅前 8 项 translate3d/opacity；播完回收 will-change |
| R4 卡片缩放转场 | `node tests/miniprogram-r4-page-zoom.test.cjs` | 通过 | 项目/客户/汇报卡片及我的四张工具卡片原地缩放到整屏并反向收回；产品共享转场升级；浮层期间隐藏 tabBar |
| R5 四套外观主题 | `node tests/miniprogram-r5-themes.test.cjs` | 通过 | 暖纸/极简黑白/暗夜霓虹/暖光玻璃；设置页切换、默认风格持久化、全页面主题注入、业务数据不变 |
| 全量汇总 | `node tests/miniprogram-all.cjs` | **20/20 文件通过** | 退出码 0 |

### 1.1 开发者工具模拟器运行抽检（2026-12-27）

在微信开发者工具打开 `miniprogram/` 后，使用 iPhone 12/13 模拟器实际点选，确认如下路径（控制台最终为 No errors）：

- 首页：暖色公司文化页完整渲染；点击“编辑首页”进入编辑态，出现四区块工具条。
- 首页流体面板：点击主视觉打开“编辑主视觉”面板；在手柄处向下拖动可收起（弹性/速度关闭）；重新编译后首页标题在 390px 宽度内为两行。
- 我的：头像/用户名、公司行、四张工具卡片渲染正常，显示项目/汇报/照片/到岗摘要。
- 产品：企业知识库标题、搜索框、分类、公告和空状态渲染正常；控制台无错误。过程中发现初次启动缓存导致旧 `<shared-detail>` 组件解析失败，已把详情共享转场内联进产品页并重新编译验证。
- 产品新增→卡片→详情共享转场：通过“添加资料”表单新建临时资料“验收测试资料-共享转场”→ 保存回列表卡片 → 点击卡片 cover 打开内联共享元素详情 → 点“返回企业知识库”回到列表。
- 产品删除：管理态显示编辑/删除按钮，删除弹出系统确认框，确认后回到空状态且无控制台错误；临时测试资料已删除。
- 证据截图（取自开发者工具窗口）：
  - [首页运行态](acceptance-evidence/home-runtime.webp)
  - [首页编辑态](acceptance-evidence/home-edit-mode.webp)
  - [主视觉流体面板](acceptance-evidence/home-hero-fluid-panel.webp)
  - [拖动关闭后的首页编辑态](acceptance-evidence/home-after-drag-close.webp)
  - [我的运行态](acceptance-evidence/my-runtime.webp)
  - [产品空态](acceptance-evidence/product-empty-runtime.webp)
  - [资料表单](acceptance-evidence/knowledge-form.webp)
  - [保存后的产品卡片](acceptance-evidence/product-card-runtime.webp)
  - [知识详情共享转场](acceptance-evidence/knowledge-detail-shared-transition.webp)
  - [删除后的产品空态](acceptance-evidence/product-after-delete.webp)

**仍未完成的人工验收**：真机触摸拖动/取消手势、下拉刷新阈值与至少 400ms 停留的慢放确认、交错/按压/共享转场的录屏慢放、全部 67 条 AC 的逐项签收、电脑宽屏/最大化与电脑微信运行。以上项不得由模拟器抽检或自动化测试替代。

### 1.2 用户反馈修复 R1–R4（2026-12-27）

- **R1 页面跳转白屏**：主入口切换由 `wx.reLaunch` 改为真实 tab 页 + `custom-tab-bar` / `wx.switchTab`，保留页面实例；`onShow` 显式同步选中项。模拟器验证首页/项目/产品/客户/我的切换不再重建白屏；见证据 [项目 tab](acceptance-evidence/r1-projects-tab.webp)、[产品 tab](acceptance-evidence/r1-product-tab.webp)。
- **R2 水滴流体缩放**：流体面板改用 `motion.morphMetrics`，非等比缩放时以椭圆圆角补偿保持视觉圆角，`scale` 与 `border-radius` 同步缓动；收回复用同一起点。见 [起点帧](acceptance-evidence/r2-fluid-morph-start.webp)、[完成帧](acceptance-evidence/r2-fluid-morph-settled.webp)。
- **R3 交错入场卡顿**：移除卡片 `scale`/阴影动画与回弹关键帧；仅前 8 项做轻量 `translate3d + opacity`，动画结束后回收 `stagger-on` 与 `will-change` 合成层，并避免首次多余的 `setData(false)`。
- **R4 卡片缩放转场**：项目/客户/施工汇报卡片以及“我的”四张工具卡片不再原生右侧滑入；点击后在原页内从卡片矩形（带缩放/圆角补偿）展开到整屏，返回时反向缩回卡片。项目/客户/汇报/设置/今日施工/考勤页面配置拆为可复用 config，由 `page-surface` 和 `project-zoom` / `customer-zoom` / `report-zoom` / `settings-zoom` / `today-zoom` / `attendance-zoom` / `reports-zoom` 复用同一业务逻辑；产品详情共享转场也升级为相同 morph 曲线。全屏转场与流体面板期间隐藏 `custom-tab-bar`，关闭后恢复列表与标题。模拟器已验证项目卡片、汇报卡片与我的设置卡片：打开→返回均正常、无白屏、控制台 No errors；见 [项目缩放](acceptance-evidence/r4-project-zoom-open.webp)、[项目返回](acceptance-evidence/r4-project-zoom-back.webp)、[汇报缩放](acceptance-evidence/r4-report-zoom-open.webp)、[汇报返回](acceptance-evidence/r4-report-zoom-back.webp)、[我的设置缩放](acceptance-evidence/r4-my-settings-zoom-open.webp)、[我的设置返回](acceptance-evidence/r4-my-settings-zoom-back.webp)。

### 1.3 新增三种外观风格（2026-12-27，R5）

- 保留现有 **暖纸** 为默认；新增 **极简黑白**（白底、黑色粗标题、米色图片区、胶囊按钮）、**暗夜霓虹**（近黑底、薄荷霓虹绿点缀、高对比白字）、**暖光玻璃**（琥珀渐变背景、半透明磨砂卡片、暖橙强调色）。
- 在“我的 → 数据与设置 → 外观风格”中新增四个风格按钮（含预览缩略图、当前标记、说明），点击后立即应用并写入 `settings.appearanceStyle`；完整备份会随设置保存/恢复，重新打开小程序仍沿用。
- 主题只改变颜色 token、字体、圆角、阴影、背景与质感；不修改业务字段、按钮功能或页面结构。主题根包装覆盖全部 24 个页面，嵌入浮层（项目/客户/汇报/我的工具页）也通过 `theme.subscribe` 即时跟随。
- 模拟器验证：在设置中切换极简黑白、暗夜霓虹、暖光玻璃后设置页、我的页、首页、项目列表立即变色；重新编译/重新打开后仍保持所选默认风格；最终已切回暖纸，控制台 No errors。证据：[设置·极简](acceptance-evidence/r5-settings-minimal.webp)、[设置·霓虹](acceptance-evidence/r5-settings-neon.webp)、[设置·暖光](acceptance-evidence/r5-settings-amber.webp)、[我的·暖光](acceptance-evidence/r5-my-amber.webp)、[首页·暖光](acceptance-evidence/r5-home-amber.webp)、[首页·霓虹](acceptance-evidence/r5-home-neon.webp)、[项目·霓虹](acceptance-evidence/r5-projects-neon.webp)。

## 2. 67 条验收项

> 先按 PRD 第 8 章原样摘录编号与短标题；详细判定标准见 PRD 对应表格。**这些勾选框保留给真实微信环境的人工验收**；自动化测试只作辅助证据；实际点开小程序并录制六类动效后，再把对应项勾选并填写证据。

### 8.1 范围、导航与风格（N/V）
- [ ] AC-N01 五项导航与顺序；无首页总览/阅读
- [ ] AC-N02 我的四卡与所有子页可达
- [ ] AC-N03 无阅读、无旧首页总览
- [ ] AC-N04 电脑宽屏五项、最大化、自适应
- [ ] AC-V01 暖色视觉体系
- [ ] AC-V02 圆角/胶囊/层级/占位
- [ ] AC-V03 底部不遮内容、长文本不溢出
- [ ] AC-V04 产品标题+搜索+卡片列数

### 8.2 首页（H）
- [ ] AC-H01 默认五区块
- [ ] AC-H02 编辑文字/图片/按钮并持久化
- [ ] AC-H03 链接目标选择与无跳转
- [ ] AC-H04 区块排序持久化
- [ ] AC-H05 显隐与恢复默认
- [ ] AC-H06 首页编辑不影响业务数据
- [ ] AC-H07 长文本/无图/替换图正常
- [ ] AC-H08 首页配置随备份恢复

### 8.3 项目与客户（P/C）
- [ ] AC-P01 项目新建/12字段/进度校验/持久化
- [ ] AC-P02 项目搜索与筛选
- [ ] AC-P03 删除项目解除关联、不删汇报照片
- [ ] AC-P04 项目卡片摘要与完整编辑
- [ ] AC-C01 客户必填/序号/全字段
- [ ] AC-C02 客户搜索/成交筛选/删除

### 8.4 产品（K）
- [ ] AC-K01 企业知识库标题、搜索框与搜索覆盖
- [ ] AC-K02 分类/收藏/置顶/清除筛选
- [ ] AC-K03 新增卡片及保存
- [ ] AC-K04 编辑卡片/封面/附件
- [ ] AC-K05 卡片编辑删除入口、删除确认和文件清理
- [ ] AC-K06 资料详情媒体预览与附件删除
- [ ] AC-K07 公告、空状态提示
- [ ] AC-K08 卡片网格/宽屏多列

### 8.5 我的（M）
- [ ] AC-M01 默认资料、本地编辑与持久化
- [ ] AC-M02 四卡默认顺序与对应模块入口
- [ ] AC-M03 改名称/图标/颜色
- [ ] AC-M04 拖动排序与持久化
- [ ] AC-M05 隐藏/已隐藏恢复/不删数据
- [ ] AC-M06 恢复默认卡片
- [ ] AC-M07 卡片编辑流体形变
- [ ] AC-M08 资料和卡片随备份/清空/旧备份

### 8.6 原有业务回归（R/T/A/S）
- [ ] AC-R01 汇报列表搜索筛选/新建/编辑/删除
- [ ] AC-R02 固定日志编辑字段、工序、照片、签字
- [ ] AC-R03 PDF 分页/导出/状态
- [ ] AC-R04 模板库编辑/复制/删除/旧快照
- [ ] AC-R05 自由设计器元素/拖拽/属性/多页
- [ ] AC-R06 自由设计填写/预览/导出
- [ ] AC-R07 模板导入（2页PDF/1页DOCX）与错误提示
- [ ] AC-T01 今日照片筛选/详情/下载/删除联动
- [ ] AC-T02 拍照水印/地址必填/上传来源
- [ ] AC-A01 每日打卡/时间/标记/状态
- [ ] AC-A02 月度汇总/员工启用停用
- [ ] AC-S01 基本设置/选项保存校验
- [ ] AC-S02 备份导出/清空/恢复/示例数据
- [ ] AC-S03 旧备份 reading 忽略/默认配置
- [ ] AC-S04 断网使用核心功能

### 8.7 动效（X）
- [ ] AC-X01 流体形变（入口自身变成面板）
- [ ] AC-X02 流体动画中断/快速点按
- [ ] AC-X03 共享元素进入/返回
- [ ] AC-X04 共享元素无图降级
- [ ] AC-X05 抽屉慢/快速吸附、橡皮筋、滚动
- [ ] AC-X06 列表交错入场与首屏时长
- [ ] AC-X07 按压缩放/内阴影/回弹
- [ ] AC-X08 下拉刷新阻尼/旋转/阈值/回弹
- [ ] AC-X09 动效性能与可用

### 8.8 数据与兼容（D）
- [ ] AC-D01 旧本机数据升级保留
- [ ] AC-D02 新配置随备份/恢复
- [ ] AC-D03 所有原业务操作可执行
- [ ] AC-D04 PC 宽屏适配
- [ ] AC-D05 重启数据保留/清理重置确认

## 3. 录屏/截图索引

| 证据文件 | 对应验收项 | 说明 |
|---|---|---|
|  |  |  |

## 4. 遗留问题

| 编号 | 现象 | 影响验收项 | 处理结论 |
|---|---|---|---|
|  |  |  |  |
