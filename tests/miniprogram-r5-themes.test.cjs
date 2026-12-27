/* R5：三种新外观 + 原暖纸共四种主题；设置页切换、默认风格持久化、全页面主题注入；仅改外观不影响业务 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const read = (rel) => fs.readFileSync(path.join(MP, rel), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gongzuotai-theme-test-'));
let navCalls = []; let bgCalls = [];
function toBuffer(data, encoding) { if (typeof data === 'string') { if (encoding === 'base64') return Buffer.from(data, 'base64'); return Buffer.from(data, 'utf8'); } if (data instanceof ArrayBuffer) return Buffer.from(new Uint8Array(data)); if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength); return Buffer.from(String(data), 'utf8'); }
const fileManager = {
  accessSync(p) { fs.accessSync(p, fs.constants.F_OK); }, mkdirSync(p, recursive) { fs.mkdirSync(p, { recursive: recursive !== false }); },
  readFileSync(p, encoding) { const b = fs.readFileSync(p); if (encoding === 'utf8' || encoding === 'utf-8') return b.toString('utf8'); if (encoding === 'base64') return b.toString('base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
  writeFileSync(p, data, encoding) { fs.writeFileSync(p, toBuffer(data, encoding)); }, copyFileSync(src, dest) { fs.copyFileSync(src, dest); }, unlinkSync(p) { fs.unlinkSync(p); },
  statSync(p) { const s = fs.statSync(p); return { size: s.size, isFile: () => s.isFile(), isDirectory: () => s.isDirectory() }; }, readdirSync(p) { return fs.readdirSync(p); },
};
global.wx = {
  env: { USER_DATA_PATH: tmp },
  getFileSystemManager: () => fileManager,
  setNavigationBarColor(o) { navCalls.push(o); }, setBackgroundColor(o) { bgCalls.push(o); }, showToast() {},
};
const core = require(path.join(MP, 'utils/core.js'));
const store = require(path.join(MP, 'utils/store.js'));
const theme = require(path.join(MP, 'utils/theme.js'));

// 1) 四个主题与原默认值/迁移
assert.deepStrictEqual(theme.KEYS, ['warm', 'minimal', 'neon', 'amber']);
assert.deepStrictEqual(theme.THEMES.map((t) => t.label), ['暖纸', '极简黑白', '暗夜霓虹', '暖光玻璃']);
assert.strictEqual(core.normalizeState(null).settings.appearanceStyle, 'warm', '默认仍为现有暖纸风格');
assert.strictEqual(core.normalizeState({ settings: { appearanceStyle: 'neon' } }).settings.appearanceStyle, 'neon');
assert.strictEqual(core.normalizeState({ settings: { appearanceStyle: 'not-a-theme' } }).settings.appearanceStyle, 'warm', '未知风格回退暖纸');
const before = store.getState(); const snap = JSON.stringify({ projects: before.projects, customers: before.customers, reports: before.reports, photos: before.photos, knowledge: before.knowledge, templates: before.templates, employees: before.employees, attendance: before.attendance, files: before.files });
// 2) 切换主题：只改 settings.appearanceStyle / 外观 token，不改业务数据
const page = { data: { theme: 'warm' }, setData(p) { Object.assign(this.data, p); } };
theme.registerPage(page); let notified = ''; const unsub = theme.subscribe((k) => { notified = k; });
navCalls = []; bgCalls = [];
assert.strictEqual(theme.setTheme('neon'), 'neon');
assert.strictEqual(store.getState().settings.appearanceStyle, 'neon', '默认风格写入本机设置并持久化');
assert.strictEqual(theme.currentKey(), 'neon'); assert.strictEqual(page.data.theme, 'neon', '当前页面立即收到新主题'); assert.strictEqual(notified, 'neon');
assert.deepStrictEqual(navCalls[navCalls.length - 1].frontColor, '#ffffff'); assert.strictEqual(navCalls[navCalls.length - 1].backgroundColor, '#0B0F0D');
assert.strictEqual(bgCalls[bgCalls.length - 1].backgroundColor, '#080B0A');
assert.strictEqual(JSON.stringify({ projects: store.getState().projects, customers: store.getState().customers, reports: store.getState().reports, photos: store.getState().photos, knowledge: store.getState().knowledge, templates: store.getState().templates, employees: store.getState().employees, attendance: store.getState().attendance, files: store.getState().files }), snap, '切换外观不能改任何业务数据');
navCalls = [];
assert.strictEqual(theme.setTheme('minimal'), 'minimal'); assert.strictEqual(navCalls[navCalls.length - 1].frontColor, '#000000'); assert.strictEqual(navCalls[navCalls.length - 1].backgroundColor, '#FFFFFF');
assert.strictEqual(theme.setTheme('amber'), 'amber'); assert.strictEqual(page.data.theme, 'amber'); assert.strictEqual(navCalls[navCalls.length - 1].frontColor, '#ffffff');
assert.strictEqual(theme.setTheme('bogus'), 'warm', '非法主题回退暖纸'); assert.strictEqual(store.getState().settings.appearanceStyle, 'warm');
unsub(); theme.unregisterPage(page); page.data.theme = 'warm'; theme.setTheme('neon'); assert.strictEqual(page.data.theme, 'warm', '取消订阅/注销后不再收到通知'); theme.setTheme('warm');
// 3) 配置拆分 + themed-page 包装：onShow 注入主题，保留原 onShow/onUnload，所有 Page 仍注册
const themedPage = require(path.join(MP, 'utils/themed-page.js'));
let originalShow = 0, originalUnload = 0;
const wrapped = themedPage({ data: { foo: 1 }, onShow() { originalShow++; }, onUnload() { originalUnload++; } });
assert.strictEqual(typeof wrapped.data.theme, 'string'); assert.strictEqual(wrapped.data.foo, 1);
const fake = { data: { ...wrapped.data }, setData(p) { Object.assign(this.data, p); } };
wrapped.onShow.call(fake); assert.strictEqual(originalShow, 1); assert.ok(['warm', 'minimal', 'neon', 'amber'].includes(fake.data.theme), 'onShow 后应注入有效主题');
wrapped.onUnload.call(fake); assert.strictEqual(originalUnload, 1);
const pageNames = JSON.parse(read('app.json')).pages;
for (const rel of pageNames) {
  const name = rel.split('/').pop(); const js = read(`pages/${name}/${name}.js`); const wxml = read(`pages/${name}/${name}.wxml`);
  assert.ok(js.includes("Page(require('../../utils/themed-page')("), rel + ' 必须通过 themed-page 注册 Page'); assert.ok(wxml.trimStart().startsWith('<view class="theme-root theme-{{theme}}">'), rel + ' 必须以 theme-root 为根');
}
// 4) 设置页：四种风格按钮、可即时切换、写明默认风格并随本机设置持久化
const settingsW = read('pages/settings/settings.wxml'); const settingsCfg = read('pages/settings/settings.config.js'); const settingsCss = read('pages/settings/settings.wxss');
for (const s of ['外观风格', 'appearanceStyle', 'selectAppearance', 'theme-option', 'theme-preview-{{item.key}}', '不影响任何数据与操作', '下次打开仍沿用']) assert.ok(settingsW.includes(s), '设置页外观区缺少：' + s);
assert.ok(settingsCfg.includes('themes: theme.THEMES') && settingsCfg.includes('theme.setTheme(key)') && settingsCfg.includes('appearanceStyle: theme.currentKey()'), '设置页必须绑定主题选择并恢复当前默认风格');
assert.strictEqual((settingsW.match(/theme-preview-\{\{item\.key\}\}/g) || []).length, 1, '设置页应动态渲染四个主题预览');
for (const s of ['theme-option', 'theme-preview-warm', 'theme-preview-minimal', 'theme-preview-neon', 'theme-preview-amber', 'theme-option.active']) assert.ok(settingsCss.includes(s), '主题选择器样式缺少：' + s);
// 5) 主题 CSS：四套 token、三套新样式、保留暖纸为默认不覆盖；焦点元素/主要页面均接入
const appCss = read('app.wxss'); const tabCss = read('custom-tab-bar/index.wxss'); const tabWxml = read('custom-tab-bar/index.wxml');
assert.ok(appCss.includes('.theme-root.theme-minimal') && appCss.includes('.theme-root.theme-neon') && appCss.includes('.theme-root.theme-amber') && !appCss.includes('.theme-root.theme-warm'), '三套新主题需定义 token，暖纸继续使用原有规则');
assert.ok(appCss.includes('--primary: #2BE3A0') && appCss.includes('--primary: #FFB45E') && appCss.includes('--primary: #111111'), '三种新风格应各自定义主色');
for (const cls of ['.theme-minimal .hero-block', '.theme-neon .hero-block', '.theme-amber .hero-block', '.theme-minimal .kb-card', '.theme-neon .kb-card', '.theme-amber .kb-card', '.theme-minimal .my-card', '.theme-neon .my-card', '.theme-amber .my-card', '.theme-minimal .proj-card', '.theme-neon .proj-card', '.theme-amber .proj-card']) assert.ok(appCss.includes(cls), '主题缺少页面覆盖：' + cls);
for (const cls of ['theme-tab-minimal', 'theme-tab-neon', 'theme-tab-amber']) assert.ok(tabCss.includes('.' + cls) && tabWxml.includes('theme-tab-{{theme}}'), '自定义 tabBar 缺少主题：' + cls);
assert.ok(appCss.includes('backdrop-filter: blur(18px)') && appCss.includes('radial-gradient(620px 420px at 96% 2%'), '暖光玻璃主题应具备磨砂与琥珀背景');
// 6) 组件嵌入路径也注入 theme，保证设置浮层在主题切换后同步
assert.ok(read('utils/page-component.js').includes('theme: theme.currentKey()') && read('utils/page-component.js').includes('theme.subscribe'), '嵌入页面组件应注入并订阅主题');
console.log('R5 测试通过：暖纸/极简黑白/暗夜霓虹/暖光玻璃四套外观；设置页可切换、本机持久化默认风格、全页面主题注入，业务数据不受影响。');
