/* 公司工作台 · 小程序端施工汇报 PDF 导出（Canvas 2D → JPEG 页面 → PDF） */
'use strict';

const store = require('./store');
const core = require('./core');
const canvasUtil = require('./canvas');
const { buildPdfFromJpegs } = require('./pdf-builder');

const W = 1240; const H = 1754; const MX = 78; const CW = W - MX * 2;
const COLOR = {
  primary: '#0d6b5c', dark: '#0b4c40', ink: '#17231f', ink2: '#3d4e4a', muted: '#64756f', faint: '#8a9994',
  line: '#cbd8d4', pale: '#eef4f2', pale2: '#f3f7f5', white: '#ffffff', bright: '#19ab8e',
};

function font(ctx, size, bold, color) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px sans-serif`;
  ctx.fillStyle = color || COLOR.ink;
  ctx.textBaseline = 'top';
}
function fillRoundRect(ctx, x, y, w, h, r, color) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr); ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h); ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr); ctx.arcTo(x, y, x + rr, y, rr); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
}
function strokeRoundRect(ctx, x, y, w, h, r, color, lineWidth = 1) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr); ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h); ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr); ctx.arcTo(x, y, x + rr, y, rr); ctx.closePath();
  ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.stroke();
}
function drawLine(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
function wrapLimited(ctx, text, maxWidth, maxLines) {
  const lines = canvasUtil.wrapLines(ctx, text == null ? '' : text, Math.max(20, maxWidth));
  if (maxLines && lines.length > maxLines) {
    const out = lines.slice(0, maxLines);
    let last = out[out.length - 1] || '';
    while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
    out[out.length - 1] = last + '…';
    return out;
  }
  return lines;
}
function drawLines(ctx, lines, x, y, lineHeight, maxLines) {
  const list = maxLines ? lines.slice(0, maxLines) : lines;
  for (let i = 0; i < list.length; i++) ctx.fillText(list[i], x, y + i * lineHeight);
  return y + list.length * lineHeight;
}
function sectionBar(ctx, title, y, small) {
  fillRoundRect(ctx, MX, y, CW, 44, 6, COLOR.pale);
  ctx.fillStyle = COLOR.primary; ctx.fillRect(MX, y, 6, 44);
  font(ctx, 23, true, COLOR.dark); ctx.textAlign = 'left'; ctx.fillText(title, MX + 20, y + 10);
  if (small) { font(ctx, 15, false, COLOR.muted); ctx.textAlign = 'right'; ctx.fillText(small, W - MX - 16, y + 15); ctx.textAlign = 'left'; }
  return y + 44;
}
function pageFooter(ctx, headerNote, footerUrl, pageNo, total) {
  const y = H - 62;
  drawLine(ctx, MX, y, W - MX, y, COLOR.line, 1);
  font(ctx, 14, false, COLOR.faint);
  ctx.textAlign = 'left'; ctx.fillText(headerNote || '施工日志', MX, y + 14);
  ctx.textAlign = 'center'; ctx.fillText(footerUrl || '', W / 2, y + 14);
  ctx.textAlign = 'right'; ctx.fillText(`第 ${pageNo} 页 / 共 ${total} 页`, W - MX, y + 14);
  ctx.textAlign = 'left';
}
function makeImageCache(canvas) {
  const cache = new Map();
  return async (fileId) => {
    if (!fileId) return null;
    if (cache.has(fileId)) return cache.get(fileId);
    const path = store.filePath(fileId);
    let img = null;
    if (path) { try { img = await canvasUtil.loadCanvasImage(canvas, path); } catch (err) { console.warn('PDF 图片加载失败', path, err); img = null; } }
    cache.set(fileId, img); return img;
  };
}
function drawContained(ctx, img, x, y, w, h, mode = 'contain') {
  const iw = img.width; const ih = img.height; if (!iw || !ih) return;
  if (mode === 'cover') {
    const scale = Math.max(w / iw, h / ih); const sw = w / scale; const sh = h / scale;
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  } else {
    const scale = Math.min(w / iw, h / ih); const dw = iw * scale; const dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
}
function photoChunks(r) {
  const t = r.templateSnapshot || {}; const out = [];
  const selected = (t.steps || []).filter((s) => (r.selectedSteps || []).includes(s.id));
  for (const s of selected) {
    const entry = (r.stepEntries && r.stepEntries[s.id]) || {}; const ids = entry.photos || [];
    const idx = (t.steps || []).findIndex((x) => x.id === s.id);
    for (let start = 0; start < ids.length; start += 4) out.push({ step: s, idx, photoIds: ids.slice(start, start + 4), total: ids.length });
  }
  return out;
}

/* ---------------- 固定施工日志 ---------------- */
async function drawDailyFirstPage(ctx, state, r, total, getImg) {
  const t = r.templateSnapshot || {}; const flow = core.calcFlowStates(state, r); const steps = t.steps || [];
  const selected = steps.filter((s) => (r.selectedSteps || []).includes(s.id));
  const other = (r.otherWorks || []).map((v) => String(v || '').trim()).filter(Boolean);
  const plans = (r.plans || []).map((v) => String(v || '').trim()).filter(Boolean);
  const labels = t.infoLabels || {};
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);

  // 页眉
  let y = 58;
  font(ctx, 44, true, '#0c5346'); ctx.textAlign = 'left'; ctx.fillText(t.brandName || '', MX, y);
  font(ctx, 13, true, '#0c5346'); ctx.fillText(t.brandPinyin || '', MX + 2, y + 54);
  font(ctx, 41, true, '#16241f'); ctx.textAlign = 'right'; ctx.fillText(t.reportTitle || t.name || '施工日志', W - MX, y + 4);
  font(ctx, 15, false, COLOR.muted); ctx.fillText(`编号 ${r.reportNo || '—'} · ${r.versionLabel || ''}`, W - MX, y + 57);
  ctx.textAlign = 'left';
  drawLine(ctx, MX, 150, W - MX, 150, '#11604f', 1);
  y = 168;

  // 一、项目信息
  y = sectionBar(ctx, '一、项目信息', y);
  const infoRows = [
    [labels.projectName || '项目名称', r.projectName || '—', labels.room || '房号/楼号', r.room || '—'],
    [labels.model || '安装机型', r.model || '—', labels.team || '安装班组', r.team || '—'],
    [labels.recorder || '记录人', r.recorder || '—', labels.date || '施工日期', r.date || '—'],
  ];
  const half = CW / 2; const labelW = 128; const rowH = 55;
  for (const row of infoRows) {
    const cy = y;
    for (let side = 0; side < 2; side++) {
      const x0 = MX + side * half; const lx = x0; const vx = x0 + labelW; const vw = half - labelW;
      ctx.fillStyle = COLOR.pale2; ctx.fillRect(lx, cy, labelW, rowH - 1);
      ctx.strokeStyle = COLOR.line; ctx.lineWidth = 1; ctx.strokeRect(lx + 0.5, cy + 0.5, labelW - 1, rowH - 2); ctx.strokeRect(vx + 0.5, cy + 0.5, vw - 1, rowH - 2);
      font(ctx, 15, false, COLOR.muted); ctx.fillText(row[side * 2], lx + 10, cy + 18);
      font(ctx, 17, false, COLOR.ink2);
      const lines = wrapLimited(ctx, row[side * 2 + 1], vw - 20, 2);
      drawLines(ctx, lines, vx + 10, cy + 13, 20, 2);
    }
    y += rowH;
  }
  y += 12;

  // 二、工序流程
  y = sectionBar(ctx, '二、工序流程', y, '深绿为已完成 · 亮绿为今日施工');
  const cols = 5; const colW = CW / cols; const rowHFlow = 78; const maxNameW = colW - 10;
  flow.forEach((f, i) => {
    const cx = MX + (i % cols) * colW + colW / 2; const cy = y + Math.floor(i / cols) * rowHFlow;
    const s = steps.find((x) => x.id === f.id) || { name: '' };
    ctx.beginPath(); ctx.arc(cx, cy + 17, 14, 0, Math.PI * 2);
    if (f.state === 'today') { ctx.fillStyle = COLOR.bright; ctx.fill(); }
    else if (f.state === 'done') { ctx.fillStyle = '#0e5b4d'; ctx.fill(); }
    else { ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#cdd9d5'; ctx.lineWidth = 1.5; ctx.stroke(); }
    font(ctx, 12, true, f.state === 'todo' ? COLOR.faint : '#ffffff'); ctx.textAlign = 'center';
    ctx.fillText(core.pad2(i + 1), cx, cy + 9);
    font(ctx, 13.5, f.state === 'today', f.state === 'today' ? COLOR.primary : f.state === 'done' ? '#1e3f37' : COLOR.ink2);
    const nameLines = wrapLimited(ctx, s.name, maxNameW, 2); ctx.textAlign = 'center';
    drawLines(ctx, nameLines, cx, cy + 35, 16, 2);
    font(ctx, 11, false, COLOR.faint);
    ctx.fillText(`照片 ${f.photos || 0} 张`, cx, cy + 66);
    ctx.textAlign = 'left';
  });
  const flowRows = Math.max(1, Math.ceil(flow.length / cols));
  y += flowRows * rowHFlow + 8;

  // 三、今日工作步骤
  y = sectionBar(ctx, '三、今日工作步骤', y, `今日 ${selected.length} 道工序 · 其它工作 ${other.length} 项`);
  font(ctx, 17, true, COLOR.dark); ctx.fillText('工序', MX, y + 5);
  const chipText = selected.map((s) => core.stepNumber(t, s.id)).join('、') || '未选择';
  font(ctx, 17, false, COLOR.primary); ctx.fillText(`${chipText}（共 ${steps.length} 道工序）`, MX + 55, y + 5);
  y += 33;

  const colName = Math.round(CW * 0.22); const colWork = Math.round(CW * 0.34); const colNotes = CW - colName - colWork;
  // 表头
  ctx.fillStyle = '#f4f8f7'; ctx.fillRect(MX, y, CW, 38); ctx.strokeStyle = COLOR.line; ctx.strokeRect(MX + 0.5, y + 0.5, CW - 1, 37);
  font(ctx, 15, false, COLOR.muted);
  ctx.fillText('工序名称', MX + 10, y + 10); ctx.fillText('作业内容', MX + colName + 10, y + 10); ctx.fillText('注意事项', MX + colName + colWork + 10, y + 10);
  y += 38;
  const tableTop = y;
  const planBarY = 1334; const tableAvailable = planBarY - 14 - tableTop;
  // 同时生成普通工序列 + 其它工作列（与原版一致）
  const rawRows = [];
  selected.forEach((s) => {
    const idx = steps.findIndex((x) => x.id === s.id); const e = (r.stepEntries && r.stepEntries[s.id]) || {};
    rawRows.push({ name: `${core.pad2(idx + 1)} ${s.name}`, work: e.work != null ? e.work : (s.work || ''), notes: e.notes != null ? e.notes : (s.notes || '') });
  });
  other.forEach((v, i) => rawRows.push({ name: `其它工作 ${i + 1}`, work: v, notes: '' }));
  if (!rawRows.length) rawRows.push({ name: '—', work: '今天没有填写施工工序。', notes: '' });

  let chosen = null;
  for (let fs = 16; fs >= 10; fs -= 1) {
    const lh = Math.round(fs * 1.35);
    let totalH = 0; const computed = [];
    for (const row of rawRows) {
      font(ctx, fs, false, COLOR.ink2);
      const nameLines = wrapLimited(ctx, row.name, colName - 18, 3);
      const workLines = wrapLimited(ctx, row.work, colWork - 18, 8);
      const noteLines = wrapLimited(ctx, row.notes, colNotes - 18, 8);
      const lineCount = Math.max(nameLines.length, workLines.length, noteLines.length, 1);
      const rh = lineCount * lh + 14;
      totalH += rh; computed.push({ ...row, nameLines, workLines, noteLines, rh, fs, lh });
    }
    chosen = { rows: computed, totalH, fs, lh };
    if (totalH <= tableAvailable) break;
  }
  // 如果降到最小字号仍超出，按可用高度截断行（与原版首页固定高度、超出裁剪的表现一致）
  let cursor = tableTop; let remain = tableAvailable;
  let shownRows = 0;
  for (const row of chosen.rows) {
    if (cursor + row.rh > tableTop + tableAvailable + 0.5) break;
    font(ctx, row.fs, false, COLOR.ink2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(MX, cursor, CW, row.rh);
    ctx.strokeStyle = COLOR.line; ctx.strokeRect(MX + 0.5, cursor + 0.5, CW - 1, row.rh - 1);
    drawLine(ctx, MX + colName, cursor, MX + colName, cursor + row.rh, COLOR.line); drawLine(ctx, MX + colName + colWork, cursor, MX + colName + colWork, cursor + row.rh, COLOR.line);
    font(ctx, row.fs, /^其它工作/.test(row.name), COLOR.dark); drawLines(ctx, row.nameLines, MX + 9, cursor + 7, row.lh, 3);
    font(ctx, row.fs, false, COLOR.ink2); drawLines(ctx, row.workLines, MX + colName + 9, cursor + 7, row.lh, 8);
    font(ctx, row.fs, false, COLOR.ink2); drawLines(ctx, row.noteLines, MX + colName + colWork + 9, cursor + 7, row.lh, 8);
    cursor += row.rh; remain -= row.rh; shownRows++;
  }
  if (!shownRows) { font(ctx, 15, false, COLOR.muted); ctx.fillText('内容过多，首页无法显示。', MX + 10, tableTop + 10); }

  // 四、明日计划
  sectionBar(ctx, '四、明日计划', planBarY);
  const planBoxY = planBarY + 44 + 8; fillRoundRect(ctx, MX, planBoxY, CW, 70, 8, '#fbfdfc'); strokeRoundRect(ctx, MX, planBoxY, CW, 70, 8, '#58a696', 1.5);
  font(ctx, 17, false, COLOR.ink2);
  if (plans.length) {
    const planLines = []; plans.forEach((p, i) => { const lines = wrapLimited(ctx, `${i + 1}. ${p}`, CW - 30, 2); lines.forEach((l) => planLines.push(l)); });
    drawLines(ctx, planLines, MX + 15, planBoxY + 10, 23, 2);
  } else ctx.fillText('1. —', MX + 15, planBoxY + 18);

  // 五、签字确认
  const sigBarY = 1470; sectionBar(ctx, '五、签字确认', sigBarY);
  const sigTop = sigBarY + 44 + 8; const sigGap = 54; const sigW = (CW - sigGap) / 2; const sigH = 152;
  const sigs = r.signatures || [];
  for (let i = 0; i < sigs.length && i < 2; i++) {
    const sig = sigs[i]; const x = MX + i * (sigW + sigGap);
    const lineY = sigTop + 92; drawLine(ctx, x, lineY, x + sigW, lineY, '#1d2723', 1.5);
    if (sig.signatureFileId) { const img = await getImg(sig.signatureFileId); if (img) drawContained(ctx, img, x + 12, sigTop - 8, sigW - 24, 96, 'contain'); }
    font(ctx, 15, true, COLOR.ink); ctx.fillText(sig.label || (t.signatureLabels || [])[i] || '签字', x, lineY + 10);
    font(ctx, 14, false, COLOR.muted); ctx.fillText(`${sig.signer ? '签字人：' + sig.signer + ' · ' : ''}日期　${sig.date || r.date || ''}`, x, lineY + 34);
  }
  pageFooter(ctx, t.headerNote, t.footerUrl, 1, total);
}
async function drawDailyPhotoPage(ctx, r, spec, pageNo, total, getImg) {
  const t = r.templateSnapshot || {}; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  font(ctx, 24, true, COLOR.dark); ctx.fillText(t.brandName || '', MX, 54);
  font(ctx, 12, true, COLOR.dark); ctx.fillText(t.brandPinyin || '', MX, 84);
  font(ctx, 15, false, COLOR.muted); ctx.textAlign = 'right'; ctx.fillText(t.headerNote || '施工日志', W - MX, 69);
  ctx.textAlign = 'left'; drawLine(ctx, MX, 118, W - MX, 118, '#11604f', 1);
  // 工序标题条
  fillRoundRect(ctx, MX, 138, CW, 58, 6, COLOR.pale);
  fillRoundRect(ctx, MX + 12, 151, 66, 32, 7, '#0e5b4d');
  font(ctx, 20, true, '#ffffff'); ctx.textAlign = 'center'; ctx.fillText(core.pad2(spec.idx + 1), MX + 45, 156);
  ctx.textAlign = 'left'; font(ctx, 27, true, COLOR.dark); ctx.fillText(spec.step.name, MX + 94, 150);
  font(ctx, 15, false, COLOR.muted); ctx.textAlign = 'right'; ctx.fillText(`${spec.total} 张现场照片`, W - MX - 16, 158); ctx.textAlign = 'left';
  // 作业内容框
  const e = (r.stepEntries && r.stepEntries[spec.step.id]) || {}; const work = e.work != null ? e.work : (spec.step.work || '');
  strokeRoundRect(ctx, MX, 207, CW, 84, 7, COLOR.line, 1.2);
  font(ctx, 15, true, COLOR.ink2); ctx.fillText('作业内容', MX + 12, 220);
  font(ctx, 16, false, COLOR.ink2); const workLines = wrapLimited(ctx, work || '—', CW - 125, 3); drawLines(ctx, workLines, MX + 100, 218, 21, 3);

  // 2 x 2 照片
  const gap = 24; const cellW = (CW - gap) / 2; const cellH = 498; const gridTop = 314;
  for (let i = 0; i < 4; i++) {
    const x = MX + (i % 2) * (cellW + gap); const y = gridTop + Math.floor(i / 2) * (cellH + gap);
    ctx.fillStyle = '#eef2f1'; ctx.fillRect(x, y, cellW, cellH);
    const pid = spec.photoIds[i]; const ph = pid ? core.getPhoto(store.getState(), pid) : null;
    if (ph) { const img = await getImg(ph.fileId); if (img) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, cellW, cellH); ctx.clip(); drawContained(ctx, img, x, y, cellW, cellH, 'cover'); ctx.restore(); } else { font(ctx, 16, false, COLOR.faint); ctx.fillText('照片文件缺失', x + 22, y + 24); } }
    else if (pid) { font(ctx, 16, false, COLOR.faint); ctx.fillText('照片文件缺失', x + 22, y + 24); }
  }
  pageFooter(ctx, t.headerNote, t.footerUrl, pageNo, total);
}

/* ---------------- 自由设计模板 ---------------- */
async function drawDesignPage(ctx, r, p, getImg) {
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  if (p.backgroundFileId) { const bg = await getImg(p.backgroundFileId); if (bg) ctx.drawImage(bg, 0, 0, W, H); }
  const factor = W / 794;
  for (const el of (p.elements || [])) {
    const x = el.x / 100 * W; const y = el.y / 100 * H; const w = el.w / 100 * W; const h = el.h / 100 * H;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (el.type === 'text' || el.type === 'field') {
      const value = el.type === 'text' ? (el.text || '') : ((r.values && r.values[el.id]) || '');
      if (value) {
        const size = Math.max(8, (Number(el.fontSize) || 16) * factor); const lh = size * 1.35;
        font(ctx, size, !!el.bold, el.color || '#14211e');
        ctx.textAlign = el.align || 'left';
        const ax = el.align === 'center' ? x + w / 2 : el.align === 'right' ? x + w : x;
        const lines = canvasUtil.wrapLines(ctx, value, w);
        drawLines(ctx, lines, ax, y, lh);
        ctx.textAlign = 'left';
      }
    } else if (el.type === 'photo') {
      const pid = r.photos && r.photos[el.id]; const ph = pid ? core.getPhoto(store.getState(), pid) : null;
      if (ph) { const img = await getImg(ph.fileId); if (img) drawContained(ctx, img, x, y, w, h, 'cover'); }
    } else if (el.type === 'signature') {
      const fid = r.signatures && r.signatures[el.id]; if (fid) { const img = await getImg(fid); if (img) drawContained(ctx, img, x, y, w, h, 'contain'); }
    } else if (el.type === 'image') {
      if (el.fileId) { const img = await getImg(el.fileId); if (img) drawContained(ctx, img, x, y, w, h, 'contain'); }
    } else if (el.type === 'line') {
      const lw = Math.max(1, (Number(el.lineWidth) || 2) * factor);
      ctx.beginPath(); ctx.moveTo(x, y + lw / 2); ctx.lineTo(x + w, y + lw / 2); ctx.strokeStyle = el.color || '#0d6b5c'; ctx.lineWidth = lw; ctx.stroke();
    }
    ctx.restore();
  }
}

function sanitizeFilename(name) {
  return String(name || '施工汇报.pdf').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
}
async function exportReportPdf(reportId) {
  const state = store.getState(); const r = core.getReport(state, reportId);
  if (!r) throw new Error('施工汇报不存在或已删除');
  const canvas = canvasUtil.createOffscreenCanvas(W, H);
  if (!canvas || typeof canvas.getContext !== 'function') throw new Error('当前微信版本不支持离屏画布，无法导出 PDF');
  const ctx = canvas.getContext('2d'); const getImg = makeImageCache(canvas);
  const images = [];
  const tempPaths = [];
  const addPage = async () => {
    const temp = await canvasUtil.canvasToTemp(canvas, { width: W, height: H, destWidth: W, destHeight: H, fileType: 'jpg', quality: 0.88 });
    tempPaths.push(temp);
    images.push({ bytes: new Uint8Array(store.readFileBuffer(temp)), width: W, height: H });
  };
  if (r.type === 'daily') {
    const chunks = photoChunks(r); const total = 1 + chunks.length;
    await drawDailyFirstPage(ctx, state, r, total, getImg); await addPage();
    let pageNo = 1;
    for (const spec of chunks) { pageNo++; await drawDailyPhotoPage(ctx, r, spec, pageNo, total, getImg); await addPage(); }
  } else {
    const t = r.templateSnapshot || {}; const pages = t.pages || [];
    if (!pages.length) throw new Error('模板没有页面');
    for (const p of pages) { await drawDesignPage(ctx, r, p, getImg); await addPage(); }
  }
  const pdfBytes = buildPdfFromJpegs(images);
  const pdfBuffer = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength);
  const t = r.templateSnapshot || {};
  const name = sanitizeFilename(`${r.projectName || '施工汇报'}-${t.reportTitle || t.name || '施工汇报'}-${r.date || ''}.pdf`);
  const filePath = store.writeExport(pdfBuffer, name);
  r.status = 'exported'; r.exportedAt = core.nowISO(); r.updatedAt = core.nowISO(); store.flushSave();
  return { filePath, fileName: name, pageCount: images.length };
}

module.exports = { exportReportPdf, drawDailyFirstPage, drawDailyPhotoPage, drawDesignPage, photoChunks, W, H };
