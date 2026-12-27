/* 公司工作台 · 主入口与首页可配置链接路由 */
'use strict';

const LINK_OPTIONS = [
  { value: 'projects', label: '项目', url: '/pages/projects/projects', main: true },
  { value: 'knowledge', label: '产品', url: '/pages/knowledge/knowledge', main: true },
  { value: 'customers', label: '客户', url: '/pages/customers/customers', main: true },
  { value: 'reports', label: '施工汇报', url: '/pages/reports/reports', main: false },
  { value: 'today', label: '今日施工', url: '/pages/today/today', main: false },
  { value: 'attendance', label: '考勤打卡', url: '/pages/attendance/attendance', main: false },
  { value: 'settings', label: '数据与设置', url: '/pages/settings/settings', main: false },
];

const MAIN_ROUTES = {
  home: '/pages/home/home', projects: '/pages/projects/projects', knowledge: '/pages/knowledge/knowledge',
  customers: '/pages/customers/customers', my: '/pages/my/my',
};
const TOP_NAV = [
  { id: 'home', label: '首页', mark: '⌂' }, { id: 'projects', label: '项目', mark: '▤' },
  { id: 'knowledge', label: '产品', mark: '▣' }, { id: 'customers', label: '客户', mark: '◉' }, { id: 'my', label: '我的', mark: '☺' },
];
function optionOf(value) { return LINK_OPTIONS.find((x) => x.value === value) || null; }
function labelOf(value) { const o = optionOf(value); return o ? o.label : '不跳转'; }
function pathFor(value) { const o = optionOf(value); return o ? o.url : ''; }
function openLink(value) {
  const o = optionOf(value); if (!o) return false;
  if (o.main) wx.switchTab({ url: o.url }); else wx.navigateTo({ url: o.url });
  return true;
}
function openMain(id) { const url = MAIN_ROUTES[id]; if (!url) return; wx.switchTab({ url }); }

module.exports = { LINK_OPTIONS, MAIN_ROUTES, TOP_NAV, optionOf, labelOf, pathFor, openLink, openMain };
