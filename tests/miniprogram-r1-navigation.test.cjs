/* R1：主入口使用真实 tabBar + switchTab，避免 reLaunch 重建导致的白屏 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const app = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
const expected = ['pages/home/home', 'pages/projects/projects', 'pages/knowledge/knowledge', 'pages/customers/customers', 'pages/my/my'];
assert.strictEqual(app.tabBar && app.tabBar.custom, true, 'app.json 必须启用自定义 tabBar');
assert.deepStrictEqual((app.tabBar.list || []).map((x) => x.pagePath), expected, 'tabBar list 必须与五项主入口一一对应');
for (const item of app.tabBar.list) assert.ok(item.text, 'tabBar item 缺少 text');
const shellJs = fs.readFileSync(path.join(MP, 'components/app-shell/app-shell.js'), 'utf8');
const navJs = fs.readFileSync(path.join(MP, 'utils/nav.js'), 'utf8');
assert.ok(!shellJs.includes('wx.reLaunch') && !navJs.includes('wx.reLaunch'), '主入口切换不再允许 reLaunch');
assert.ok(shellJs.includes('wx.switchTab') && navJs.includes('wx.switchTab'), '主入口切换必须走 switchTab');
const shellWxml = fs.readFileSync(path.join(MP, 'components/app-shell/app-shell.wxml'), 'utf8');
assert.ok(shellWxml.includes('class="side-rail"') && !shellWxml.includes('class="tabbar"'), '手机导航应只在 custom-tab-bar 渲染，避免重复出现');
const customWxml = fs.readFileSync(path.join(MP, 'custom-tab-bar/index.wxml'), 'utf8');
const customWxss = fs.readFileSync(path.join(MP, 'custom-tab-bar/index.wxss'), 'utf8');
assert.ok(customWxml.includes('class="tabbar theme-tab-{{theme}}"') && customWxml.includes('hover-class="tab-pressed"') && customWxml.includes("selected === index ? 'active'"), '自定义 tabBar 模板缺少选中态/按压态/主题类');
assert.ok(customWxss.includes('position: fixed') && customWxss.includes('@media (min-width: 960px)'), '自定义 tabBar 应固定底部并在宽屏隐藏（交给侧栏）');
for (const [page, index] of [['home', 0], ['projects', 1], ['knowledge', 2], ['customers', 3], ['my', 4]]) {
  assert.ok(fs.readFileSync(path.join(MP, `pages/${page}/${page}.js`), 'utf8').includes(`tabBar.setSelected(${index})`), `${page} onShow 必须显式同步 custom-tab-bar 选中项 ${index}`);
}
// 模拟 custom-tab-bar 按当前路由选中，并通过 switchTab 切换
let cfg = null; let switched = ''; let calls = 0;
global.Component = (c) => { cfg = c; }; global.wx = { env: { USER_DATA_PATH: path.join(os.tmpdir(), 'r1-userdata') }, switchTab(o) { switched = o.url; calls++; } }; global.getCurrentPages = () => [{ route: 'pages/knowledge/knowledge' }];
delete require.cache[require.resolve(path.join(MP, 'custom-tab-bar/index.js'))];
require(path.join(MP, 'custom-tab-bar/index.js'));
assert.deepStrictEqual(cfg.data.nav.map((n) => n.label), ['首页', '项目', '产品', '客户', '我的']);
const inst = { data: JSON.parse(JSON.stringify(cfg.data)), setData(p) { Object.assign(this.data, p); } };
Object.assign(inst, cfg.methods);
inst.syncSelected(); assert.strictEqual(inst.data.selected, 2, '当前是产品页时自定义 tabBar 应选中第 3 项');
inst.setSelected(1); assert.strictEqual(inst.data.selected, 1, '页面 onShow 的 setSelected 应能直接更新选中项');
inst.setSelected(2);
inst.switchTab({ currentTarget: { dataset: { index: 3 } } }); assert.strictEqual(switched, '/pages/customers/customers'); assert.strictEqual(calls, 1);
inst.switchTab({ currentTarget: { dataset: { index: 2 } } }); assert.strictEqual(calls, 1, '点击当前 tab 不应重复 switchTab');
inst.setData({ selected: 4 }); inst.syncSelected(); assert.strictEqual(inst.data.selected, 2, '页面显示后应按当前路由同步选中态，而不是依赖点击状态');
// app-shell 的 go/brandTap 也改为 switchTab
let shellCfg = null; global.Component = (c) => { shellCfg = c; }; global.wx = { env: { USER_DATA_PATH: path.join(os.tmpdir(), 'r1-userdata') }, switchTab(o) { switched = o.url; } };
delete require.cache[require.resolve(path.join(MP, 'components/app-shell/app-shell.js'))];
require(path.join(MP, 'components/app-shell/app-shell.js'));
const shell = { data: { ...shellCfg.data, active: 'home' }, setData() {}, selectComponent() {} }; Object.assign(shell, shellCfg.methods);
switched = ''; shell.go({ currentTarget: { dataset: { id: 'customers' } } }); assert.strictEqual(switched, '/pages/customers/customers');
switched = ''; shell.go({ currentTarget: { dataset: { id: 'home' } } }); assert.strictEqual(switched, '', '当前 tab 不应重复跳转');
switched = ''; shell.brandTap.call({ data: { active: 'knowledge' } }); assert.strictEqual(switched, '/pages/home/home');
console.log('R1 测试通过：五项主入口改为真实自定义 tabBar + switchTab，选中态跟随路由，主入口不再 reLaunch 重建页面。');
