/* 列表交错入场控制：先关后开，强制重播 CSS 动画 */
'use strict';
const motion = require('./motion');
function playStagger(page, delay = 24) {
  if (!page || typeof page.setData !== 'function') return;
  clearTimeout(page._staggerTimer);
  page.setData({ staggerOn: false }, () => {
    page._staggerTimer = setTimeout(() => { page.setData({ staggerOn: true }); }, delay);
  });
}
function delays(count, step = 45, maxVisible = 8) {
  return Array.from({ length: count }, (_, i) => motion.staggerDelay(i, step, maxVisible));
}
module.exports = { playStagger, delays };
