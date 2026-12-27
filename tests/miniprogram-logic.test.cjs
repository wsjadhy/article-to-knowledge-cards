/* 小程序核心逻辑测试（Node.js，模拟 wx 本地文件 API；不启动微信开发者工具） */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gongzuotai-mp-test-'));
const USER_DATA = path.join(TMP, 'userdata');
fs.mkdirSync(USER_DATA, { recursive: true });

function toBuffer(data, encoding) {
  if (typeof data === 'string') {
    if (encoding === 'base64') return Buffer.from(data, 'base64');
    if (encoding === 'utf8' || encoding === 'utf-8' || !encoding) return Buffer.from(data, 'utf8');
    return Buffer.from(data, encoding);
  }
  if (data instanceof ArrayBuffer) return Buffer.from(new Uint8Array(data));
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return Buffer.from(String(data), 'utf8');
}
const fileManager = {
  accessSync(p) { fs.accessSync(p, fs.constants.F_OK); },
  mkdirSync(p, recursive) { fs.mkdirSync(p, { recursive: recursive !== false }); },
  readFileSync(p, encoding) {
    const b = fs.readFileSync(p);
    if (encoding === 'utf8' || encoding === 'utf-8') return b.toString('utf8');
    if (encoding === 'base64') return b.toString('base64');
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  },
  writeFileSync(p, data, encoding) { fs.writeFileSync(p, toBuffer(data, encoding)); },
  copyFileSync(src, dest) { fs.copyFileSync(src, dest); },
  unlinkSync(p) { fs.unlinkSync(p); },
  statSync(p) { const s = fs.statSync(p); return { size: s.size, isFile: () => s.isFile(), isDirectory: () => s.isDirectory() }; },
  readdirSync(p) { return fs.readdirSync(p); },
};
global.wx = {
  env: { USER_DATA_PATH: USER_DATA },
  getFileSystemManager: () => fileManager,
  showToast() {}, showLoading() {}, hideLoading() {}, showModal() {},
  getWindowInfo: () => ({ windowWidth: 1280, windowHeight: 900, pixelRatio: 1 }),
  getDeviceInfo: () => ({ platform: 'windows' }),
  previewImage() {}, openDocument(opts) { if (opts.success) opts.success({}); },
  shareFileMessage(opts) { if (opts.success) opts.success({}); },
  saveFileToDisk(opts) { if (opts.complete) opts.complete({ errMsg: 'saveFileToDisk:ok' }); },
  saveImageToPhotosAlbum(opts) { if (opts.success) opts.success({}); },
};

const core = require(path.join(ROOT, 'miniprogram/utils/core.js'));
const store = require(path.join(ROOT, 'miniprogram/utils/store.js'));
const photos = require(path.join(ROOT, 'miniprogram/utils/photos.js'));
const backup = require(path.join(ROOT, 'miniprogram/utils/backup.js'));
const sample = require(path.join(ROOT, 'miniprogram/utils/sample.js'));
const { buildPdfFromJpegs } = require(path.join(ROOT, 'miniprogram/utils/pdf-builder.js'));

let passed = 0;
async function test(name, fn) { try { await fn(); console.log('  ✓ ' + name); passed++; } catch (err) { console.error('  ✗ ' + name); throw err; } }

(async () => {
try {
  await test('新状态不含阅读模块，内置模板含 14 道工序', () => {
    const s = store.init();
    assert.strictEqual(s.reading, undefined);
    assert.strictEqual(s.templates.length, 1);
    assert.strictEqual(s.templates[0].steps.length, 14);
    assert.strictEqual(s.templates[0].steps[0].name, '井道防护及成品保护');
  });

  await test('normalizeState 会丢弃旧备份里的阅读数据', () => {
    const s = core.normalizeState({ projects: [], customers: [], templates: [], reading: { books: [1], notes: [1], logs: [1] }, settings: { companyName: 'A' } });
    assert.strictEqual(Object.prototype.hasOwnProperty.call(s, 'reading'), false);
    assert.strictEqual(s.settings.companyName, 'A');
    assert.strictEqual(s.templates.length, 1);
  });

  await test('首页与考勤统计保持原口径', () => {
    const s = sample.seedSampleData();
    const c = core.homeCounts(s);
    assert.strictEqual(s.projects.length, 2);
    assert.strictEqual(s.customers.length, 2);
    assert.strictEqual(s.photos.length, 2);
    assert.strictEqual(c.emps.length, 3);
    assert.strictEqual(c.present, 2);
    assert.strictEqual(c.onLeave, 1);
    assert.strictEqual(c.notClocked, 0);
    assert.strictEqual(c.monthReports.length, 1);
    const m = core.monthlyStats(s, core.currentMonth());
    assert.strictEqual(m.length, 3);
    const z = m.find((x) => x.emp.name === '张三');
    assert.ok(z.attendance >= 1 && z.minutes >= 0);
  });

  await test('示例数据包含知识库、现场照片、施工汇报（不含阅读）', () => {
    const s = store.getState();
    assert.strictEqual(s.knowledge.length, 2);
    assert.strictEqual(s.reports.length, 1);
    assert.strictEqual(s.reports[0].selectedSteps[0], 's02');
    assert.strictEqual(s.reports[0].stepEntries.s02.photos.length, 2);
    assert.strictEqual(s.files.length, 3);
    for (const f of s.files) { assert.ok(fs.existsSync(store.filePath(f.id)), '文件应保存在本地用户目录'); assert.ok(f.size > 0); }
    assert.strictEqual(s.reading, undefined);
  });

  await test('拍照记录与上传记录能加入汇报并出现在项目照片', () => {
    const s = store.getState();
    const beforePhotos = s.photos.length;
    const temp = path.join(TMP, 'upload-test.jpg');
    fs.writeFileSync(temp, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
    const meta = store.saveTempFile(temp, '测试现场照片.jpg', 'image/jpeg', fs.statSync(temp).size);
    const ph = photos.addPhotoRecord({ fileId: meta.id, projectId: 'p_demo1', reportId: s.reports[0].id, stepId: 's05', stepName: '05 轨道安装', date: core.todayStr(), source: 'upload' });
    core.attachPhotoToReport(s, s.reports[0].id, 's05', ph.id);
    store.flushSave();
    assert.strictEqual(s.photos.length, beforePhotos + 1);
    assert.ok(s.reports[0].selectedSteps.includes('s05'));
    assert.ok(s.reports[0].stepEntries.s05.photos.includes(ph.id));
    assert.strictEqual(core.getPhoto(store.getState(), ph.id).projectId, 'p_demo1');
  });

  await test('自由设计模板、设计汇报与工序流转计算', () => {
    const s = store.getState();
    const t = core.newDesignTemplate('测试自由模板');
    const el = core.newDesignElement('field'); el.x = 20; el.y = 30; el.w = 40; el.h = 10; el.label = '填写项A';
    t.pages[0].elements.push(el); s.templates.push(t);
    const r = core.createReportFromTemplate(s, t.id); assert.ok(r && r.type === 'design');
    core.normalizeDesignReport(r); r.values[el.id] = '测试值'; assert.strictEqual(r.values[el.id], '测试值');
    const daily = s.reports.find((x) => x.type === 'daily'); daily.projectId = 'p_demo1'; daily.selectedSteps = ['s02'];
    const flow = core.calcFlowStates(s, daily); assert.strictEqual(flow.length, 14); assert.strictEqual(flow.find((x) => x.id === 's02').state, 'today');
    store.flushSave();
  });

  await test('PDF 打包器生成可解析的多页 PDF', () => {
    const jpg1 = fs.readFileSync(path.join(ROOT, 'tests/sample-photo-1.jpg'));
    const jpg2 = fs.readFileSync(path.join(ROOT, 'tests/sample-photo-2.jpg'));
    const pdf = buildPdfFromJpegs([{ bytes: new Uint8Array(jpg1), width: 640, height: 480 }, { bytes: new Uint8Array(jpg2), width: 640, height: 480 }]);
    const text = Buffer.from(pdf).toString('latin1');
    assert.ok(text.startsWith('%PDF-1.4'));
    assert.ok(text.includes('/Count 2'));
    assert.ok(text.includes('%%EOF'));
    assert.ok(text.includes('/DCTDecode'));
    assert.ok(pdf.length > jpg1.length + jpg2.length);
  });

  await test('完整备份可导出、清空、恢复且恢复后文件可用', async () => {
    const stateBefore = store.getState();
    stateBefore.homeConfig.blocks[0].title = '备份测试标题';
    stateBefore.profile.userName = '备份测试用户';
    stateBefore.myCards[0].visible = false;
    store.flushSave();
    const countsBefore = store.countData();
    const pdfPhotosBefore = stateBefore.photos.length;
    const backupPath = await backup.exportBackup();
    assert.ok(backupPath && fs.existsSync(backupPath), '应写出备份 zip');
    const JSZip = require(path.join(ROOT, 'miniprogram/vendor/jszip.min.js'));
    const zip = await JSZip.loadAsync(store.readFileBuffer(backupPath));
    const parsed = JSON.parse(await zip.file('data.json').async('string'));
    assert.strictEqual(parsed.format, 'gongzuotai-backup');
    assert.ok(parsed.state && Array.isArray(parsed.state.projects));
    assert.strictEqual(parsed.state.reading, undefined);
    const fileNames = Object.keys(zip.files).filter((n) => n.startsWith('files/') && !zip.files[n].dir);
    assert.strictEqual(fileNames.length, countsBefore.files);
    store.clearAllData();
    assert.strictEqual(store.getState().projects.length, 0);
    const restored = await backup.restoreParsedZip(zip, parsed, fileNames);
    assert.strictEqual(restored.projects.length, countsBefore.projects);
    assert.strictEqual(restored.photos.length, pdfPhotosBefore);
    assert.strictEqual(store.countData().files, countsBefore.files);
    assert.strictEqual(restored.homeConfig.blocks[0].title, '备份测试标题');
    assert.strictEqual(restored.profile.userName, '备份测试用户');
    assert.strictEqual(restored.myCards[0].visible, false);
    for (const f of restored.files) assert.ok(fs.existsSync(store.filePath(f.id)), '恢复的文件应存在');
  });

  await test('清空全部数据会清空本地文件与状态', () => {
    store.clearAllData();
    const s = store.getState();
    assert.strictEqual(s.projects.length, 0); assert.strictEqual(s.photos.length, 0); assert.strictEqual(s.files.length, 0);
    assert.strictEqual(s.knowledge.length, 0); assert.strictEqual(s.reports.length, 0); assert.strictEqual(s.reading, undefined);
    assert.strictEqual(s.templates.length, 1);
  });

  console.log(`\n小程序逻辑测试通过：${passed} 项。临时目录：${TMP}`);
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {}
}
})();
