/* 自定义 tabBar 在模态面板/全屏转场期间隐藏，避免浮层被底部导航遮挡 */
'use strict';
function barOf(page) { if (!page || typeof page.getTabBar !== 'function') return null; try { return page.getTabBar(); } catch (e) { return null; } }
function setHidden(page, hidden) { const bar = barOf(page); if (bar && typeof bar.setHidden === 'function') bar.setHidden(!!hidden); }
module.exports = { barOf, setHidden };
