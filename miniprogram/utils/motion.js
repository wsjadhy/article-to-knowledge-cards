/* 公司工作台 · 动效数学：橡皮筋、速度吸附、下拉刷新、交错延迟 */
'use strict';

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function rubberBand(distance, limit = 140) {
  const raw = Math.max(0, Number(distance) || 0); const cap = Math.max(1, Number(limit) || 140);
  return cap * (1 - Math.exp(-raw / cap));
}
function pullMetrics(rawDistance, threshold = 70, limit = 150) {
  const raw = Math.max(0, Number(rawDistance) || 0); const th = Math.max(1, Number(threshold) || 70); const cap = Math.max(1, Number(limit) || 150);
  const distance = rubberBand(raw, cap); const progress = clamp(raw / th, 0, 1);
  return { distance, progress, rotate: Math.round(progress * 180), ready: raw >= th };
}
function staggerDelay(index, step = 45, maxVisible = 8) {
  return clamp(Number(index) || 0, 0, Math.max(0, Number(maxVisible) || 0)) * Math.max(0, Number(step) || 0);
}
/** anchors 用升序数值表示（例如 0=收起、0.55=半开、0.92=全开）；velocity<0 向上、>0 向下（px/ms）。 */
function chooseAnchor(anchors, current, velocity, threshold = 0.5) {
  const list = (anchors || []).slice().sort((a, b) => a - b); if (!list.length) return 0;
  let nearest = 0; let best = Infinity;
  for (let i = 0; i < list.length; i++) { const diff = Math.abs(list[i] - current); if (diff < best) { best = diff; nearest = i; } }
  const v = Number(velocity) || 0; const limit = Math.max(0, Number(threshold) || 0.5);
  if (Math.abs(v) >= limit) return list[clamp(nearest + (v < 0 ? 1 : -1), 0, list.length - 1)];
  return list[nearest];
}
function velocityFromSamples(samples) {
  const arr = Array.isArray(samples) ? samples.filter((p) => p && Number.isFinite(p.y) && Number.isFinite(p.t)) : [];
  if (arr.length < 2) return 0; const a = arr[0]; const b = arr[arr.length - 1]; const dt = b.t - a.t; if (dt <= 0) return 0;
  return (b.y - a.y) / dt;
}
function queryRect(page, selector) {
  return new Promise((resolve) => {
    if (!selector) { resolve(null); return; }
    wx.createSelectorQuery().in(page).select(selector).boundingClientRect((rect) => resolve(rect || null)).exec();
  });
}
module.exports = { clamp, rubberBand, pullMetrics, staggerDelay, chooseAnchor, velocityFromSamples, queryRect };
