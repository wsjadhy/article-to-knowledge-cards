/* 公司工作台 · 外观主题（仅视觉，不影响数据/功能） */
'use strict';
const store = require('./store');

const THEMES = [
  { key: 'warm', label: '暖纸', desc: '现有风格 · 暖米色纸张感', navBg: '#F5EFE5', navFront: '#000000', pageBg: '#F5EFE5' },
  { key: 'minimal', label: '极简黑白', desc: '留白、黑白、克制的编辑感', navBg: '#FFFFFF', navFront: '#000000', pageBg: '#FFFFFF' },
  { key: 'neon', label: '暗夜霓虹', desc: '黑底、霓虹绿、高对比', navBg: '#0B0F0D', navFront: '#ffffff', pageBg: '#080B0A' },
  { key: 'amber', label: '暖光玻璃', desc: '琥珀暖光、半透明磨砂', navBg: '#2B170D', navFront: '#ffffff', pageBg: '#2B170D' },
];
const KEYS = THEMES.map((t) => t.key);
const pages = new Set(); const listeners = new Set();
function normalizeKey(key) { return KEYS.includes(key) ? key : 'warm'; }
function currentKey() { try { return normalizeKey(store.getState().settings.appearanceStyle); } catch (e) { return 'warm'; } }
function meta(key) { const k = normalizeKey(key); return THEMES.find((t) => t.key === k) || THEMES[0]; }
function applyWindow(key) {
  const m = meta(key);
  try { if (typeof wx !== 'undefined' && typeof wx.setNavigationBarColor === 'function') wx.setNavigationBarColor({ frontColor: m.navFront, backgroundColor: m.navBg, animation: { duration: 0, timingFunc: 'linear' } }); } catch (e) {}
  try { if (typeof wx !== 'undefined' && typeof wx.setBackgroundColor === 'function') wx.setBackgroundColor({ backgroundColor: m.pageBg, backgroundColorTop: m.pageBg, backgroundColorBottom: m.pageBg }); } catch (e) {}
}
function registerPage(page) { if (page) pages.add(page); }
function unregisterPage(page) { pages.delete(page); }
function subscribe(listener) { if (typeof listener !== 'function') return () => {}; listeners.add(listener); return () => listeners.delete(listener); }
function applyToPage(page) {
  const k = currentKey();
  if (page && page.data && page.data.theme !== k && typeof page.setData === 'function') { try { page.setData({ theme: k }); } catch (e) {} }
  applyWindow(k);
}
function notify(key) {
  const k = normalizeKey(key); applyWindow(k);
  pages.forEach((page) => { try { if (page.data && page.data.theme !== k) page.setData({ theme: k }); } catch (e) {} });
  listeners.forEach((fn) => { try { fn(k); } catch (e) {} });
}
function setTheme(key) { const k = normalizeKey(key); const state = store.getState(); state.settings.appearanceStyle = k; store.flushSave(); notify(k); return k; }
module.exports = { THEMES, KEYS, normalizeKey, currentKey, meta, applyWindow, registerPage, unregisterPage, subscribe, applyToPage, notify, setTheme };
