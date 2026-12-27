/* 小程序 PDF 导出浏览器集成测试：用真实 Canvas 2D 渲染页面，再由 PDF 打包器生成文件 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright-core');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'tests', 'miniprogram-export-results');
fs.mkdirSync(OUT, { recursive: true });

function edgePath() {
  const candidates = [process.env.EDGE_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  throw new Error('Edge not found; set EDGE_PATH');
}

(async () => {
  const browser = await chromium.launch({ executablePath: edgePath(), headless: true, args: ['--no-sandbox', '--disable-gpu', '--no-first-run'] });
  const page = await browser.newPage();
  page.on('console', (msg) => { if (msg.type() === 'error') console.error('[browser]', msg.text()); });
  page.on('pageerror', (err) => console.error('[pageerror]', err.message));
  await page.setContent('<!doctype html><html><body></body></html>');
  const files = {
    core: fs.readFileSync(path.join(ROOT, 'miniprogram/utils/core.js'), 'utf8'),
    canvas: fs.readFileSync(path.join(ROOT, 'miniprogram/utils/canvas.js'), 'utf8'),
    pdfBuilder: fs.readFileSync(path.join(ROOT, 'miniprogram/utils/pdf-builder.js'), 'utf8'),
    reportExport: fs.readFileSync(path.join(ROOT, 'miniprogram/utils/report-export.js'), 'utf8'),
  };
  const images = {
    img1: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(ROOT, 'tests/sample-photo-1.jpg')).toString('base64'),
    img2: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(ROOT, 'tests/sample-photo-2.jpg')).toString('base64'),
    img3: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(ROOT, 'tests/sample-cover.jpg')).toString('base64'),
    bg1: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(ROOT, 'tests/sample-cover.jpg')).toString('base64'),
  };
  const result = await page.evaluate(async ({ files, images }) => {
    const logs = [];
    window.__pages = []; window.__pdfs = [];
    const dataUrlToArrayBuffer = (dataUrl) => {
      const b64 = String(dataUrl).split(',')[1] || ''; const bin = atob(b64); const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return arr.buffer;
    };
    window.wx = {
      env: { USER_DATA_PATH: '/mock' },
      createOffscreenCanvas({ width, height }) {
        const c = document.createElement('canvas'); c.width = width; c.height = height; c.createImage = () => new Image(); return c;
      },
      canvasToTempFilePath(opts) {
        const url = opts.canvas.toDataURL('image/jpeg', opts.quality || 0.9);
        window.__pages.push(url);
        opts.success({ tempFilePath: url });
      },
      getFileSystemManager() { return {}; },
    };
    const modules = {};
    function load(name) {
      if (modules[name]) return modules[name].exports;
      const mod = { exports: {} }; modules[name] = mod;
      let code = files[name];
      if (name === 'core') { new Function('module', 'exports', code)(mod, mod.exports); return mod.exports; }
      if (name === 'canvas') { new Function('module', 'exports', 'wx', code)(mod, mod.exports, window.wx); return mod.exports; }
      if (name === 'pdfBuilder') { new Function('module', 'exports', code)(mod, mod.exports); return mod.exports; }
      if (name === 'reportExport') {
        const customRequire = (id) => {
          if (id === './store') return storeMock;
          if (id === './core') return core;
          if (id === './canvas') return load('canvas');
          if (id === './pdf-builder') return load('pdfBuilder');
          return {};
        };
        new Function('module', 'exports', 'require', code)(mod, mod.exports, customRequire); return mod.exports;
      }
    }
    const core = load('core');
    const state = core.newState();
    const today = core.todayStr();
    const photoIds = ['ph1', 'ph2', 'ph3', 'ph4', 'ph5', 'ph6'];
    state.photos = photoIds.map((id, i) => ({ id, fileId: i % 3 === 0 ? 'img1' : i % 3 === 1 ? 'img2' : 'img3', projectId: 'p1', date: today, takenAt: core.nowISO(), address: '锦江上院 15-3-102', team: '施工团队', source: 'upload' }));
    state.projects.push({ id: 'p1', name: '锦江上院 15-3-102', createdAt: core.nowISO(), updatedAt: core.nowISO() });
    const dailyTpl = state.templates[0]; const snap = core.deepClone(dailyTpl); delete snap.isBuiltin;
    const daily = { id: 'rdaily', type: 'daily', templateId: dailyTpl.id, templateSnapshot: snap, date: today, projectId: 'p1', projectName: '锦江上院 15-3-102', room: '15-3-102', model: 'KONE MonoSpace Home', team: '安装一组', recorder: '张三', reportNo: 'AZ-20261227-01', versionLabel: '第 1 版', selectedSteps: ['s02', 's05'], stepEntries: { s02: { work: '卸货、开箱，部件清点完毕。现场成品保护到位。', notes: '开箱部件有序摆放；开箱过程全程记录视频。', photos: ['ph1', 'ph2', 'ph3', 'ph4', 'ph5'] }, s05: { work: '固定样板架，安装轨道。', notes: '轨道安装时注意垂直度与扭度。', photos: ['ph6'] } }, otherWorks: ['现场清理', '材料入库登记'], plans: ['继续安装轨道', '完成慢车调试'], signatures: [{ label: '安装班组（签字）', signer: '张三', date: today, signatureFileId: 'sig1' }, { label: '客户确认（签字）', signer: '', date: today, signatureFileId: null }], status: 'draft', createdAt: core.nowISO(), updatedAt: core.nowISO(), exportedAt: null };
    state.reports.push(daily);
    const designTpl = core.newDesignTemplate('现场检查表');
    const bgImage = 'bg1';
    designTpl.pages[0].backgroundFileId = bgImage;
    const p = designTpl.pages[0];
    const textEl = { ...core.newDesignElement('text'), id: 'e_text', x: 10, y: 4, w: 80, h: 8, text: '施工质量检查表', fontSize: 28, bold: true, align: 'center', color: '#0d6b5c' };
    const fieldEl = { ...core.newDesignElement('field'), id: 'e_field', x: 10, y: 16, w: 80, h: 9, label: '项目名称', fontSize: 22, bold: true, align: 'left', color: '#14211e' };
    const photoEl = { ...core.newDesignElement('photo'), id: 'e_photo', x: 10, y: 30, w: 38, h: 26, label: '现场照片' };
    const sigEl = { ...core.newDesignElement('signature'), id: 'e_sig', x: 56, y: 30, w: 34, h: 16, label: '安装班组签字' };
    const lineEl = { ...core.newDesignElement('line'), id: 'e_line', x: 10, y: 58, w: 80, h: 1, lineWidth: 3, color: '#d87432' };
    const imgEl = { ...core.newDesignElement('image'), id: 'e_img', x: 10, y: 63, w: 26, h: 14, fileId: 'img1' };
    p.elements.push(textEl, fieldEl, photoEl, sigEl, lineEl, imgEl);
    state.templates.push(designTpl);
    const design = { id: 'rdesign', type: 'design', templateId: designTpl.id, templateSnapshot: core.deepClone(designTpl), date: today, projectId: 'p1', projectName: '锦江上院 15-3-102', reportNo: 'AZ-20261227-02', versionLabel: '第 1 版', values: { e_field: '锦江上院 15-3-102 · 家用电梯' }, photos: { e_photo: 'ph1' }, signatures: { e_sig: 'sig1' }, status: 'draft', createdAt: core.nowISO(), updatedAt: core.nowISO(), exportedAt: null };
    state.reports.push(design);
    const fileMap = { ...images, sig1: images.img3 };
    const storeMock = {
      getState: () => state,
      filePath: (id) => fileMap[id] || '',
      readFileBuffer: (dataUrl) => dataUrlToArrayBuffer(dataUrl),
      writeExport: (buffer, name) => { window.__pdfs.push({ name, bytes: new Uint8Array(buffer) }); return '/mock/' + name; },
      flushSave: () => {},
    };
    const reportExport = load('reportExport');
    const saved = [];
    const r1 = await reportExport.exportReportPdf('rdaily');
    saved.push({ type: 'daily', ...r1, dailyPages: window.__pages.slice(0, r1.pageCount) });
    window.__pages = [];
    const r2 = await reportExport.exportReportPdf('rdesign');
    saved.push({ type: 'design', ...r2, designPages: window.__pages.slice(0, r2.pageCount) });
    const toBase64 = (u8) => { let s = ''; const chunk = 0x8000; for (let i = 0; i < u8.length; i += chunk) s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk)); return btoa(s); };
    return { saved: saved.map((x) => ({ type: x.type, pageCount: x.pageCount, name: x.fileName, pages: x.type === 'daily' ? x.dailyPages : x.designPages })), pdfs: window.__pdfs.map((p) => ({ name: p.name, bytes: toBase64(p.bytes) })) };
  }, { files, images });
  for (const [i, pdf] of result.pdfs.entries()) {
    const out = path.join(OUT, pdf.name.replace(/[\\/:*?"<>|]/g, '_'));
    fs.writeFileSync(out, Buffer.from(pdf.bytes, 'base64'));
    console.log('PDF', pdf.name, fs.statSync(out).size, 'bytes');
  }
  for (const saved of result.saved) {
    console.log(saved.type, 'pageCount', saved.pageCount);
    for (let i = 0; i < saved.pages.length; i++) {
      const out = path.join(OUT, `${saved.type}-page-${i + 1}.jpg`);
      fs.writeFileSync(out, Buffer.from(saved.pages[i].split(',')[1], 'base64'));
      console.log(' page', i + 1, fs.statSync(out).size, 'bytes');
    }
  }
  assert.strictEqual(result.saved[0].pageCount, 4, 'daily report pages: 1 + ceil(5/4) + ceil(1/4) = 4');
  assert.strictEqual(result.saved[1].pageCount, 1, 'design report page count');
  assert.strictEqual(result.pdfs.length, 2);
  for (const pdf of result.pdfs) { const t = Buffer.from(pdf.bytes, 'base64').toString('latin1'); assert.ok(t.startsWith('%PDF-1.4')); assert.ok(t.trim().endsWith('%%EOF')); }
  console.log('PDF export browser test passed.');
  await browser.close();
})().catch((err) => { console.error(err); process.exit(1); });
