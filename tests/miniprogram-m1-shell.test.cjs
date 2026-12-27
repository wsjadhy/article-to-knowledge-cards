/* M1：五项导航壳层与暖色基础设计系统 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
function read(p) { return fs.readFileSync(path.join(MP, p), 'utf8'); }
const app = JSON.parse(read('app.json'));
assert.strictEqual(app.resizable, true, '电脑宽屏 resizable 必须保留');
for (const page of ['home', 'projects', 'knowledge', 'customers', 'my']) assert.ok(app.pages.includes(`pages/${page}/${page}`), `缺少主页面 ${page}`);
assert.ok(!app.pages.some((p) => /reading/i.test(p)), '不得有阅读页面');
assert.strictEqual(app.tabBar && app.tabBar.custom, true, '必须启用自定义 tabBar，以保留页面实例避免主入口切换白屏');
assert.deepStrictEqual((app.tabBar.list || []).map((x) => x.pagePath), ['pages/home/home', 'pages/projects/projects', 'pages/knowledge/knowledge', 'pages/customers/customers', 'pages/my/my']);
for (const f of ['index.js', 'index.json', 'index.wxml', 'index.wxss']) assert.ok(fs.existsSync(path.join(MP, 'custom-tab-bar', f)), '缺少 custom-tab-bar/' + f);

// 通过 Component 注册读取 app-shell 的真实导航数据
global.wx = { env: { USER_DATA_PATH: path.join(os.tmpdir(), 'm1-test-userdata') } };
let componentCfg = null; global.Component = (cfg) => { componentCfg = cfg; };
require(path.join(MP, 'components/app-shell/app-shell.js'));
const nav = componentCfg.data.nav;
assert.deepStrictEqual(nav.map((n) => n.label), ['首页', '项目', '产品', '客户', '我的'], '底部导航必须五项且顺序正确');
assert.deepStrictEqual(nav.map((n) => n.id), ['home', 'projects', 'knowledge', 'customers', 'my']);
assert.ok(typeof componentCfg.methods.go === 'function');
const shellWxml = read('components/app-shell/app-shell.wxml');
assert.ok(shellWxml.includes('class="side-rail"') && !shellWxml.includes('class="tabbar"'), 'app-shell 只保留电脑侧栏；手机 tabbar 由 custom-tab-bar 负责');
assert.ok(!/menuOpen|topbar|drawer|首页总览|阅读/.test(shellWxml), '旧 8 项菜单/抽屉/旧导航残留不得存在');
const customWxml = read('custom-tab-bar/index.wxml');
assert.ok(customWxml.includes('class="tabbar theme-tab-{{theme}}"') && customWxml.includes('wx:for="{{nav}}"'), 'custom-tab-bar 必须渲染五项手机导航并带主题类');
const mainActives = { home: 'home', projects: 'projects', knowledge: 'knowledge', customers: 'customers', my: 'my' };
for (const [page, active] of Object.entries(mainActives)) {
  const src = read(`pages/${page}/${page}.wxml`);
  assert.ok(new RegExp(`<app-shell[^>]*active="${active}"`).test(src), `${page} 必须挂载 app-shell 且 active=${active}`);
}
for (const sub of ['reports', 'attendance', 'today', 'settings']) {
  assert.ok(!read(`pages/${sub}/${sub}.wxml`).includes('<app-shell'), `${sub} 应已退出旧一级壳层`);
  assert.ok(!JSON.stringify(JSON.parse(read(`pages/${sub}/${sub}.json`)).usingComponents || {}).includes('app-shell'));
}
const globalCss = read('app.wxss');
for (const token of ['#F5EFE5', '#FFFDF9', '#33261E', '#9A6A3F', '#E6DACB']) assert.ok(globalCss.toUpperCase().includes(token), `缺少暖色令牌 ${token}`);
for (const old of ['#0d6b5c', '#123e36', '#15463d', '#0e332c']) {
  assert.ok(!globalCss.toLowerCase().includes(old), `app.wxss 仍含旧后台色 ${old}`);
  assert.ok(!read('components/app-shell/app-shell.wxss').toLowerCase().includes(old), `app-shell 仍含旧后台色 ${old}`);
}
const shellJs = read('components/app-shell/app-shell.js');
assert.ok(shellJs.includes('wx.switchTab') && !shellJs.includes('wx.reLaunch'), '主入口切换必须用 switchTab，既防止页面栈堆叠，也保留 tab 页实例');

const navUtil = require(path.join(MP, 'utils/nav.js'));
assert.deepStrictEqual(navUtil.TOP_NAV.map((n) => n.label), ['首页', '项目', '产品', '客户', '我的']);
assert.strictEqual(navUtil.pathFor('projects'), '/pages/projects/projects');
assert.strictEqual(navUtil.pathFor('reports'), '/pages/reports/reports');
assert.strictEqual(navUtil.pathFor('none'), '');
assert.strictEqual(navUtil.pathFor('unknown'), '');
assert.strictEqual(navUtil.labelOf('knowledge'), '产品');
assert.strictEqual(navUtil.openLink('nope'), false);
let launched = ''; let launchMode = ''; global.wx.switchTab = (o) => { launched = o.url; launchMode = 'switchTab'; }; global.wx.navigateTo = (o) => { launched = o.url; launchMode = 'navigateTo'; }; global.wx.reLaunch = () => { throw new Error('不应再使用 reLaunch'); };
assert.strictEqual(navUtil.openLink('reports'), true); assert.strictEqual(launched, '/pages/reports/reports'); assert.strictEqual(launchMode, 'navigateTo');
assert.strictEqual(navUtil.openLink('projects'), true); assert.strictEqual(launched, '/pages/projects/projects'); assert.strictEqual(launchMode, 'switchTab');
assert.strictEqual(navUtil.openLink('none'), false);

console.log('M1 测试通过：五项导航、自定义 tabBar、主/子页面分层、暖色令牌、路由白名单与 switchTab 行为均符合 PRD。');
