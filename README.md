# 公司工作台（本地浏览器单机应用）

给公司日常工作使用的本地工作台：项目、施工汇报、客户、产品资料库、员工考勤、今日施工、首页总览、数据与设置。只在这台 Windows 电脑上运行；不需要登录、联网、云数据库、部署或手机端。

完整需求与验收口径见 [`PRD.md`](./PRD.md)；面向使用者的操作说明见 [`使用说明.md`](./使用说明.md)。

## 启动

- 双击桌面快捷方式 **公司工作台**（或本目录的 `公司工作台.lnk`）。
- 也可以双击 `启动公司工作台.cmd`。
- 启动器 `launcher/start.ps1` 会在后台启动 `launcher/server.ps1`（固定地址 `http://127.0.0.1:18765/`），然后用 Edge 应用窗口打开；专用配置目录为 `.edge-profile`，业务数据就保存在它的 IndexedDB 中。
- 开发时可单独运行 `node tools/serve.mjs`（同样监听 18765 端口）。

## 目录

```text
index.html                 应用入口（含 SVG 图标库）
assets/
  core.js                  工具、默认数据、IndexedDB、文件存取
  app.js                   外壳/路由/首页/项目/客户/考勤/知识库/拍照/设置/备份
  reports.js               汇报、模板库、固定施工日志、拖拽设计器、导入、PDF 打印
  styles.css               全部界面样式
vendor/                    离线第三方库（JSZip、html2canvas、pdfjs-dist、docx-preview）
launcher/                  PowerShell 本机静态服务器、启动器、图标
tests/                     阶段 0–9 的自动化验收测试、fixtures、结果与截图
tools/serve.mjs            开发/测试用 Node 静态服务
PRD.md                     需求、字段、交互、存储与验收标准
使用说明.md                给使用者的操作说明
```

## 关键实现

- **纯静态前端**：no framework/no bundler，HTML + CSS + 原生 JS；运行时无外部网络请求。
- **持久化**：IndexedDB `gongzuotai_local_v1`，`state` 存业务元数据，`files` 存 Blob（照片、签名、封面、附件、视频、模板底图、导入原文件）；写入串行队列并支持自恢复。启动时向浏览器申请持久化存储。
- **文件显示**：`data-file="<fileId>"` 占位，渲染后由 `hydrateFiles()` 异步从 IndexedDB 取 Blob URL，因此大文件不会塞进 state JSON。
- **拍摄水印**：`getUserMedia` 预览 → Canvas 截帧 → 绘制「团队：… / 地址：… / 时间：…」文字带 → JPEG Blob 入库；无摄像头时可从电脑选择照片。
- **施工汇报**：内置《家用电梯施工日志》固定模板（可编辑/复制）、自由拖拽 A4 模板、上传 PDF 作底图、上传 .docx 进预览（可改文字/表格文字）后由 html2canvas 生成底页。
- **PDF 输出**：由 `reports.js` 生成 A4 打印 HTML，在新窗口用浏览器打印“另存为 PDF”；不依赖在线服务。
- **备份恢复**：JSZip 生成 `data.json` + `files/<id>` 的完整 zip；恢复前校验并显示数量确认，替换前的非法备份不会改动当前数据；清空数据需两次确认并保留默认模板。
- **离线依赖**：全部复制到 `vendor/`，固定版本；`pdf.worker.min.js` 也本地加载。

## 测试

在本机已安装依赖的前提下：

```powershell
node tests/run-all.mjs        # 依次运行 stage0 ~ stage9，任何阶段失败即退出非零
node tests/stage6.test.mjs    # 单独运行某一阶段
```

- 测试使用 Playwright 驱动本机 Edge（headless），模拟摄像头（`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`），服务器为 `tools/serve.mjs` 的固定地址 18765。
- `tests/screens/` 保存关键页面截图；`tests/results/` 保存各阶段结果 JSON 与 `run-all-summary.json`。
- 阶段 0–9 的覆盖范围：环境/依赖/持久化、骨架与设置、项目与客户、考勤、拍照与今日施工、知识库（含视频/PDF）、汇报+模板+PDF、拖拽设计器与 Word/PDF 导入、完整备份恢复、跨重启/端到端/断网/1366 宽度整体验收。
- 真实使用验收还需人工检查：真实摄像头拍摄水印、Edge 打印窗口“另存为 PDF”、在微信中发送 PDF。
- 测试不跳过、不删除失败用例；`run-all.mjs` 任一失败即退出非零并停止后续阶段。
- 详细验收记录见 `tests/acceptance-report.md`。

## 数据位置与备份

- 应用的业务数据不在源码里，而在 `.edge-profile` 的 IndexedDB 中；不要删除/重置这个目录。清理浏览器数据会丢数据。
- 重要数据请定期在「数据与设置 → 导出完整备份」导出 zip，必要时用「从备份恢复」还原。
- 备份包含 state 和 files 中全部内容；大视频会使备份变大。
