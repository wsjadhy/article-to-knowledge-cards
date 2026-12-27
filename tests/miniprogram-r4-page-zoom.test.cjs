/* R4：卡片→页面缩放转场：项目/客户/汇报卡片在原页内展开为整屏，返回反向缩回卡片；共用 morph 缩放补偿 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const read = (p) => fs.readFileSync(path.join(MP, p), 'utf8');
// page-component/theme 依赖 store；为纯 Node 测试提供临时文件系统。
const themeTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gongzuotai-r4-theme-'));
function toBuffer(data, encoding) { if (typeof data === 'string') { if (encoding === 'base64') return Buffer.from(data, 'base64'); return Buffer.from(data, 'utf8'); } if (data instanceof ArrayBuffer) return Buffer.from(new Uint8Array(data)); if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength); return Buffer.from(String(data), 'utf8'); }
const fm = { accessSync(p) { fs.accessSync(p); }, mkdirSync(p, recursive) { fs.mkdirSync(p, { recursive: recursive !== false }); }, readFileSync(p, enc) { const b = fs.readFileSync(p); if (enc === 'utf8' || enc === 'utf-8') return b.toString('utf8'); if (enc === 'base64') return b.toString('base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }, writeFileSync(p, data, enc) { fs.writeFileSync(p, toBuffer(data, enc)); }, unlinkSync(p) { fs.unlinkSync(p); }, readdirSync(p) { return fs.readdirSync(p); }, statSync(p) { const s = fs.statSync(p); return { size: s.size, isFile: () => s.isFile(), isDirectory: () => s.isDirectory() }; } };
global.wx = { env: { USER_DATA_PATH: themeTmp }, getFileSystemManager: () => fm };
const wrap = require(path.join(MP, 'utils/page-component.js'));

// 1) 页面逻辑拆为可复用 config；Page 包装仍保持原页面行为
for (const name of ['project-form', 'customer-form', 'report-edit']) {
  assert.ok(fs.existsSync(path.join(MP, `pages/${name}/${name}.config.js`)), name + ' 缺少可复用 config');
  const pj = read(`pages/${name}/${name}.js`); assert.ok(pj.includes("Page(require('../../utils/themed-page')(") && pj.includes(`require('./${name}.config.js')`), name + ' 页面应仍通过 Page 注册同一配置（带主题包装）');
}
for (const name of ['project', 'customer', 'report']) {
  for (const f of ['index.js', 'index.json', 'index.wxml', 'index.wxss']) assert.ok(fs.existsSync(path.join(MP, `components/${name}-zoom`, f)), `缺少 ${name}-zoom/${f}`);
  const w = read(`components/${name}-zoom/index.wxml`); assert.ok(w.includes('<page-surface') && w.includes('<include src=') && w.includes('bind:closerequest="onSurfaceCloseRequested"') && w.includes('bind:closed="onSurfaceClosed"'), name + '-zoom 必须用 page-surface 包裹原页面模板');
  assert.ok(read(`components/${name}-zoom/index.js`).includes('wrapPageAsComponent') && read(`components/${name}-zoom/index.json`).includes('page-surface'));
}
// 我的四张工具卡片：同样以卡片矩形为起点原地展开（不向右侧滑入）
for (const name of ['settings', 'reports', 'today', 'attendance']) {
  for (const f of ['index.js', 'index.json', 'index.wxml', 'index.wxss']) assert.ok(fs.existsSync(path.join(MP, `components/${name}-zoom`, f)), `缺少 ${name}-zoom/${f}`);
  assert.ok(read(`components/${name}-zoom/index.wxml`).includes(`<include src="../../pages/${name}/${name}.wxml"`) && read(`pages/${name}/${name}.js`).includes(`require('./${name}.config.js')`), `${name}-zoom 需要复用页面 config/WXML`);
}
const myW = read('pages/my/my.wxml'); const myJ = read('pages/my/my.js'); const myJson = JSON.parse(read('pages/my/my.json'));
for (const name of ['settings', 'reports', 'today', 'attendance']) {
  assert.ok(myW.includes(`<${name}-zoom wx:if="{{zoomVisible && zoomKind === '${name}'}}" show="{{zoomShow}}" source="{{zoomSource}}" load-options="{{zoomLoadOptions}}" bind:closerequest="closeZoom" bind:closed="onZoomClosed"`), '我的页面缺少 ' + name + ' 缩放 overlay');
  assert.ok(myJson.usingComponents[`${name}-zoom`], '我的页面未注册 ' + name + '-zoom');
}
assert.ok(myJ.includes("motion.queryRect(this, '#myCard-' + key)") && myJ.includes('zoomKind: key') && myJ.includes('tabbar.setHidden(this, true)') && myJ.includes('tabbar.setHidden(this, false)'), '我的工具卡片需量测卡片矩形、隐藏 tabBar 并反向收回');
assert.ok(!/openModule\(e\)[\s\S]{0,400}wx\.navigateTo/.test(myJ), '我的工具卡片点击不应再直接 navigateTo 滑入');
// 2) 三个主列表的卡片 id、overlay 宿主、量测来源矩形与关闭事件
const checks = [
  ['projects', 'projCard-', 'project-zoom', 'zoomLoadOptions: { id }', 'editProject'],
  ['customers', 'custCard-', 'customer-zoom', 'zoomLoadOptions: { id }', 'editCustomer'],
  ['reports', 'reportRow-', 'report-zoom', 'zoomLoadOptions: { id }', 'openReport'],
];
for (const [page, idPrefix, tag, load, method] of checks) {
  const w = read(`pages/${page}/${page}.wxml`); const cfgPath = `pages/${page}/${page}.config.js`; const j = read(`pages/${page}/${page}.js`) + (fs.existsSync(path.join(MP, cfgPath)) ? '\n' + read(cfgPath) : ''); const jj = JSON.parse(read(`pages/${page}/${page}.json`));
  assert.ok(w.includes(`id="${idPrefix}{{item.id}}"`), page + ' 卡片缺少可量测 id');
  assert.ok(w.includes(`<${tag} wx:if="{{zoomVisible}}" show="{{zoomShow}}" source="{{zoomSource}}" load-options="{{zoomLoadOptions}}" bind:closerequest="closeZoom" bind:closed="onZoomClosed"`), page + ' 缺少按需挂载的全屏缩放 overlay');
  assert.ok(jj.usingComponents[tag], page + ' 未注册 ' + tag);
  assert.ok(j.includes(`motion.queryRect(this, '#${idPrefix}' + id)`) && j.includes(load), page + ' 必须先量测卡片矩形再打开 overlay');
  assert.ok(j.includes('closeZoom()') && j.includes('onZoomClosed()') && j.includes('this.refresh()'), page + ' 需要关闭与反向动画完成后的刷新');
  assert.ok(j.includes('zoomVisible: true') && j.includes('zoomVisible: false'), page + ' overlay 应按需挂载并在关闭完成后卸载');
  assert.ok(!new RegExp(method + '\\(e\\)\\s*\\{\\s*wx\\.navigateTo').test(j), page + ' 卡片点击不应再直接 navigateTo 滑入');
}
for (const page of ['projects', 'customers', 'reports']) { const cfgPath = `pages/${page}/${page}.config.js`; const j = read(`pages/${page}/${page}.js`) + (fs.existsSync(path.join(MP, cfgPath)) ? '\n' + read(cfgPath) : ''); assert.ok(j.includes('wx.setNavigationBarTitle({ title:'), page + ' 关闭 overlay 后应恢复列表页标题'); }
// 3) page-surface 用统一 morph 参数；打开/关闭都使用带椭圆补偿的起点
const psJs = read('components/page-surface/page-surface.js'); const psWxss = read('components/page-surface/page-surface.wxss');
assert.ok(psJs.includes('motion.morphMetrics(s, { left: 0, top: 0, width: info.windowWidth, height: info.windowHeight, radius: 0 })'), '全屏路径必须按卡片矩形+窗口尺寸计算缩放');
assert.ok(psJs.includes('transform:${m.fromTransform}') && psJs.includes('border-radius:${m.fromRadius}') && psJs.includes('translate3d(0,0,0) scale(1,1)'), '打开必须从卡片边界缩放到整屏');
assert.ok(psJs.includes('contentVisible: true') && psJs.includes('triggerEvent(\'closed\')') && psJs.includes('._close()'), '打开完成后才显示内容，关闭结束需通知宿主');
assert.ok(psJs.includes('attached()') && psJs.includes('this.data.show'), '按需挂载时首次 show=true 必须在 attached 启动动画');
assert.ok(psJs.includes('transform: translate .34s') || psJs.includes('transition: transform .34s cubic-bezier(.4,0,.2,1), border-radius .34s cubic-bezier(.4,0,.2,1)'), '反向收回需要同步的缩放/圆角过渡');
assert.ok(psWxss.includes('will-change: transform, border-radius') && psWxss.includes('transform-origin: top left') && psWxss.includes('overflow: hidden'), '全屏 surface 需要 GPU 合成提示与裁切');
// 4) 产品内联共享转场同样升级为 morph 缩放补偿
const kJs = read('pages/knowledge/knowledge.js'); const kCss = read('pages/knowledge/knowledge.wxss');
assert.ok(kJs.includes('motion.morphMetrics(source, { left: 0, top: 0, width: info.windowWidth, height: 280, radius: 0 })') && kJs.includes('border-radius:${m.fromRadius}'), '产品 cover 共享转场也需要缩放补偿');
assert.ok(kJs.includes('transition: transform .42s cubic-bezier(.2,.86,.24,1), border-radius .42s cubic-bezier(.2,.86,.24,1)'), '产品共享转场需使用 smooth 缩放曲线');
assert.ok(kCss.includes('.sd-ghost') && kCss.includes('will-change: transform, border-radius') && kCss.includes('transform-origin: top left'), '共享 cover ghost 应保圆角并 GPU 合成');
// 4b) 全屏转场/面板期间隐藏自定义 tabBar（自定义原生层始终在页面内容之上）
const tabJs = read('custom-tab-bar/index.js'); const tabW = read('custom-tab-bar/index.wxml');
assert.ok(tabJs.includes('hidden: false') && tabJs.includes('setHidden(hidden)') && tabW.includes('wx:if="{{!hidden}}"'), 'custom-tab-bar 必须支持面板期间隐藏');
for (const page of ['home', 'my', 'knowledge', 'projects', 'customers', 'reports']) {
  const cfgPath = `pages/${page}/${page}.config.js`;
  const j = read(`pages/${page}/${page}.js`) + (fs.existsSync(path.join(MP, cfgPath)) ? '\n' + read(cfgPath) : '');
  assert.ok(j.includes('utils/tabbar') && j.includes('tabbar.setHidden(this, true)') && j.includes('tabbar.setHidden(this, false)'), page + ' 在模态/全屏转场期间应隐藏并在结束后恢复 tabBar');
}
for (const name of ['project-form', 'customer-form']) {
  const cfg = read(`pages/${name}/${name}.config.js`);
  assert.ok(cfg.includes('closeAfterAction() { wx.navigateBack(); }') && cfg.includes('this.closeAfterAction()'), name + ' 保存/取消在页面与 overlay 中要复用 close hook');
}
// 5) 通用 Page→Component 适配器行为
let cap = null; global.Component = (c) => { cap = c; };
const comp = wrap.wrapPageAsComponent({ data: { count: 1, form: { name: 'a' } }, onLoad(opts) { this.loaded = opts.id; this.setData({ count: 2 }); }, onShow() { this.shown = (this.shown || 0) + 1; }, custom() { return 'ok'; }, onUnload() { this.unloaded = true; } }, { properties: { show: { type: Boolean, value: false } }, methods: { closeNow() { this.triggerEvent('closerequest'); } } });
const inst = { data: { ...JSON.parse(JSON.stringify(comp.data)), loadOptions: { id: 'p1' } }, events: [], setData(p) { Object.assign(this.data, p); }, triggerEvent(e) { this.events.push(e); } }; Object.assign(inst, comp.methods);
comp.lifetimes.attached.call(inst); assert.strictEqual(inst.loaded, 'p1'); assert.strictEqual(inst.data.count, 2); assert.strictEqual(inst.shown, 1); assert.strictEqual(inst.custom(), 'ok');
comp.pageLifetimes.show.call(inst); assert.strictEqual(inst.shown, 2); comp.lifetimes.detached.call(inst); assert.strictEqual(inst.unloaded, true); inst.closeNow(); assert.deepStrictEqual(inst.events, ['closerequest']);
assert.ok(Object.prototype.hasOwnProperty.call(comp.properties, 'show'), 'overlay 的 show 属性需合并进包装组件');

// 6) page-surface 打开/关闭真实定时路径
(async () => {
  let surfaceCfg = null; global.Component = (c) => { surfaceCfg = c; };
  global.wx = { getWindowInfo() { return { windowWidth: 390, windowHeight: 844 }; } };
  delete require.cache[require.resolve(path.join(MP, 'components/page-surface/page-surface.js'))];
  require(path.join(MP, 'components/page-surface/page-surface.js'));
  const events = []; const styles = [];
  const s = { data: { ...JSON.parse(JSON.stringify(surfaceCfg.data)), source: { left: 24, top: 180, width: 160, height: 120, radius: 22 } }, setData(p) { if (p.surfaceStyle) styles.push(p.surfaceStyle); Object.assign(this.data, p); }, triggerEvent(e) { events.push(e); } };
  Object.assign(s, surfaceCfg.methods); s._token = 1; s._open();
  assert.ok(styles[0].includes('transform:translate3d(24px, 180px, 0) scale(') && styles[0].includes('border-radius:') && styles[0].includes(' / '), '首帧需精确飞入卡片边界并补偿圆角');
  assert.ok(styles[0].includes('scale(') && /scale\(0\.\d+/.test(styles[0]), '首帧应带缩放');
  await new Promise((r) => setTimeout(r, 60));
  assert.ok(styles.some((v) => v.includes('translate3d(0,0,0) scale(1,1)') && v.includes('border-radius:0px') && v.includes('transition: transform .42s')), '第二帧应平滑扩到整屏');
  await new Promise((r) => setTimeout(r, 280));
  assert.strictEqual(s.data.contentVisible, true);
  s._close(); await new Promise((r) => setTimeout(r, 35));
  assert.ok(styles[styles.length - 1].includes('transform:translate3d(24px, 180px, 0) scale('), '关闭需反向缩回同一卡片位置');
  await new Promise((r) => setTimeout(r, 380));
  assert.strictEqual(s.data.rendered, false); assert.ok(events.includes('closed'));
  console.log('R4 测试通过：项目/客户/汇报卡片在原页内从卡片矩形缩放到整屏，关闭反向缩回并刷新列表；产品 cover 共享转场改用同一缩放补偿曲线。');
})().catch((e) => { console.error(e); process.exit(1); });
