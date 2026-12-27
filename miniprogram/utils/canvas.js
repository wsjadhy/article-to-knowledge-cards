/* 公司工作台 · Canvas 2D 辅助（水印、签名、PDF 页面绘制） */
'use strict';

function queryCanvas(page, selector) {
  return new Promise((resolve, reject) => {
    const q = wx.createSelectorQuery().in(page);
    q.select(selector).fields({ node: true, size: true }).exec((res) => {
      const first = res && res[0];
      if (first && first.node) resolve({ canvas: first.node, width: first.width || 0, height: first.height || 0 });
      else reject(new Error('未找到画布节点：' + selector));
    });
  });
}
function createOffscreenCanvas(width, height) {
  try {
    if (typeof wx.createOffscreenCanvas === 'function') return wx.createOffscreenCanvas({ type: '2d', width, height });
  } catch (e) { console.warn('createOffscreenCanvas 失败', e); }
  return null;
}
function loadCanvasImage(canvas, src) {
  return new Promise((resolve, reject) => {
    if (!src) { reject(new Error('图片路径为空')); return; }
    const img = canvas.createImage();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error('图片加载失败：' + (err && err.errMsg ? err.errMsg : src)));
    img.src = src;
  });
}
function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  const paragraphs = String(text == null ? '' : text).split('\n');
  for (const para of paragraphs) {
    if (!para) { lines.push(''); continue; }
    let line = '';
    for (const ch of Array.from(para)) {
      const candidate = line + ch;
      if (line && ctx.measureText(candidate).width > maxWidth) { lines.push(line); line = ch; } else line = candidate;
    }
    lines.push(line);
  }
  return lines;
}
function drawWatermark(ctx, W, H, opts = {}) {
  const pad = Math.round(W * 0.028);
  const fontSize = Math.max(20, Math.round(W * 0.03));
  const lineH = Math.round(fontSize * 1.32);
  ctx.font = `600 ${fontSize}px sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const lines = [];
  for (const text of [`团队：${opts.team || '施工团队'}`, `地址：${opts.address || ''}`, `时间：${opts.time || ''}`]) {
    const wrapped = wrapLines(ctx, text, W - pad * 2 - 10);
    wrapped.forEach((ln) => lines.push(ln));
  }
  const bandH = pad * 2 + lines.length * lineH;
  const grad = ctx.createLinearGradient(0, H - bandH, 0, H);
  grad.addColorStop(0, 'rgba(6,18,14,0)');
  grad.addColorStop(0.28, 'rgba(6,18,14,.62)');
  grad.addColorStop(1, 'rgba(6,18,14,.84)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, H - bandH, W, bandH);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,.65)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  lines.forEach((ln, i) => ctx.fillText(ln, pad, H - bandH + pad + i * lineH));
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}
function canvasToTemp(canvas, opts = {}) {
  return new Promise((resolve, reject) => {
    const config = { canvas, x: 0, y: 0, width: opts.width || canvas.width, height: opts.height || canvas.height, destWidth: opts.destWidth || opts.width || canvas.width, destHeight: opts.destHeight || opts.height || canvas.height, fileType: opts.fileType || 'jpg', quality: opts.quality == null ? 0.9 : opts.quality, success: (res) => resolve(res.tempFilePath), fail: reject };
    wx.canvasToTempFilePath(config);
  });
}
async function watermarkOnPage(page, selector, src, opts = {}) {
  const node = await queryCanvas(page, selector);
  const canvas = node.canvas;
  const img = await loadCanvasImage(canvas, src);
  const iw = Number(img.width) || node.width || 1; const ih = Number(img.height) || node.height || 1;
  const maxSide = 2000;
  const scale = Math.min(1, maxSide / Math.max(iw, ih));
  const W = Math.max(1, Math.round(iw * scale)); const H = Math.max(1, Math.round(ih * scale));
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  drawWatermark(ctx, W, H, opts);
  return canvasToTemp(canvas, { width: W, height: H, destWidth: W, destHeight: H, fileType: 'jpg', quality: 0.9 });
}

module.exports = { queryCanvas, createOffscreenCanvas, loadCanvasImage, wrapLines, drawWatermark, canvasToTemp, watermarkOnPage };
