/* 列表交错入场控制：只对前 8 项播放轻量动画；播完回收合成层，避免长列表同时动画/常驻图层 */
'use strict';
const motion = require('./motion');
const ANIMATION_MS = 360; const MAX_DELAY_MS = 8 * 45; const CLEANUP_GRACE_MS = 90;
function playStagger(page, delay = 24) {
  if (!page || typeof page.setData !== 'function') return;
  clearTimeout(page._staggerTimer); clearTimeout(page._staggerResetTimer);
  const start = () => {
    page._staggerTimer = setTimeout(() => {
      page.setData({ staggerOn: true });
      page._staggerResetTimer = setTimeout(() => { page.setData({ staggerOn: false }); }, MAX_DELAY_MS + ANIMATION_MS + CLEANUP_GRACE_MS);
    }, delay);
  };
  if (page.data && page.data.staggerOn) page.setData({ staggerOn: false }, start); else start();
}
function delays(count, step = 45, maxVisible = 8) {
  return Array.from({ length: count }, (_, i) => motion.staggerDelay(i, step, maxVisible));
}
module.exports = { playStagger, delays };
