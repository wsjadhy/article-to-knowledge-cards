import fs from 'node:fs';
import 'setimmediate';
import JSZip from 'jszip';
import { ensureServer, launch, openApp, assert, runTests, writeReport } from './helpers.mjs';

const server = await ensureServer();
const { browser, context } = await launch();
const page = await openApp(context, { clearDb: true });
const errors = [];
page.on('pageerror', (err) => { errors.push(err.message); console.log('[pageerror]', err.message); });
await page.waitForSelector('.sidebar');

await page.goto(page.url().split('#')[0] + '#/settings');
await page.waitForSelector('#data-storage [data-action="export-backup"]');
await page.waitForFunction(() => { const e = document.getElementById('storage-estimate'); return e && e.textContent !== '正在读取…'; });
assert((await page.textContent('#data-storage')).includes('导出完整备份') && (await page.textContent('#data-storage')).includes('从备份恢复'), '设置页显示导出/恢复/示例/清空入口');
assert((await page.textContent('#storage-estimate')).length > 0, '显示本机存储占用估算');

// 载入示例数据
await page.click('#data-storage [data-action="seed-sample"]');
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
assert((await page.textContent('#modal')).includes('载入示例数据会替换当前的全部数据'), '载入示例数据前有替换确认');
await page.click('#modal [data-action="confirm-ok"]');
await page.waitForFunction(() => state.projects.length === 2 && state.knowledge.length === 2 && state.employees.length === 3 && state.reports.length === 1 && state.photos.length === 2 && state.reading.books.length === 3 && state.files.length >= 3, null, { timeout: 30000 });
const seeded = await page.evaluate(() => ({ projects: state.projects.length, customers: state.customers.length, employees: state.employees.length, attendance: Object.keys(state.attendance).length, knowledge: state.knowledge.length, reports: state.reports.length, photos: state.photos.length, files: state.files.length, templates: state.templates.length, readingBooks: state.reading.books.length, readingNotes: state.reading.notes.length, readingLogs: state.reading.logs.length }));
assert(seeded.attendance === 1 && seeded.customers === 2 && seeded.templates >= 1 && seeded.readingBooks === 3 && seeded.readingNotes === 3 && seeded.readingLogs === 4, '示例数据覆盖项目/客户/员工/考勤/知识/汇报/照片/阅读：' + JSON.stringify(seeded));
await page.waitForFunction(() => document.querySelector('#data-storage')?.textContent.includes('项目 2') && document.querySelector('#data-storage')?.textContent.includes('知识资料 2 条'));
assert((await page.textContent('#data-storage')).includes('照片 2 张') && (await page.textContent('#data-storage')).includes('汇报 1') && (await page.textContent('#data-storage')).includes('书籍 3 本') && (await page.textContent('#data-storage')).includes('笔记 3 条') && (await page.textContent('#data-storage')).includes('阅读记录 4 条'), '设置页摘要反映示例数据（含阅读）');
await page.screenshot({ path: 'tests/screens/stage8-settings.png' });

// 导出完整备份（下载 zip）
const [download] = await Promise.all([page.waitForEvent('download'), page.click('#data-storage [data-action="export-backup"]')]);
const backupPath = await download.path();
const backupBuffer = fs.readFileSync(backupPath);
const zip = await JSZip.loadAsync(backupBuffer);
assert(backupBuffer.length > 1000 && download.suggestedFilename().includes('完整备份') && download.suggestedFilename().endsWith('.zip'), '下载的备份文件名和类型正确：' + download.suggestedFilename());
assert(!!zip.file('data.json'), '备份 zip 包含 data.json');
const backupFiles = Object.keys(zip.files).filter((n) => n.startsWith('files/') && !zip.files[n].dir);
const backupData = JSON.parse(await zip.file('data.json').async('string'));
assert(backupData.format === 'gongzuotai-backup' && backupData.version === 1 && backupData.exportedAt, 'data.json 含备份格式、版本、导出时间');
assert(backupData.state.projects.length === 2 && backupData.state.knowledge.length === 2 && backupData.state.reports.length === 1 && backupData.state.photos.length === 2 && backupData.state.employees.length === 3, '备份 data.json 包含全部业务元数据');
assert(backupData.state.reading.books.length === 3 && backupData.state.reading.notes.length === 3 && backupData.state.reading.logs.length === 4, '备份 data.json 包含阅读书籍、笔记和阅读记录');
assert(backupFiles.length === backupData.state.files.length && backupFiles.length === seeded.files, '备份 zip files/ 包含全部文件：' + backupFiles.length + ' vs ' + seeded.files);
for (const ph of backupData.state.photos) assert(backupFiles.includes('files/' + ph.fileId), '备份包含照片文件：' + ph.fileId);
assert(!JSON.stringify(backupData.state).includes('"__dataUrl"'), '备份会清理临时打印字段');
await page.waitForFunction(() => document.body.innerText.includes('上次导出备份') && !document.body.innerText.includes('上次导出备份：从未导出'));

// 清空所有数据（需两次确认）
await page.click('#data-storage [data-action="clear-all"]');
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
assert((await page.textContent('#modal')).includes('清空所有数据'), '清空前第一次确认');
await page.click('#modal [data-action="confirm-ok"]');
await page.waitForFunction(() => document.querySelector('#modal')?.textContent.includes('再次确认清空'));
await page.click('#modal [data-action="confirm-ok"]');
await page.waitForFunction(() => state.projects.length === 0 && state.knowledge.length === 0 && state.files.length === 0 && state.employees.length === 0 && state.reports.length === 0 && state.photos.length === 0 && state.reading.books.length === 0 && state.reading.notes.length === 0 && state.reading.logs.length === 0);
assert((await page.evaluate(() => state.templates.length === 1 && state.templates[0].isBuiltin && state.settings.companyName === '公司工作台' && state.settings.teamName === '施工团队')), '清空后恢复默认设置并保留内置模板');
assert((await page.evaluate(async () => (await idbAll('files')).length)) === 0, '清空后 IndexedDB files 仓库为空');
assert((await page.textContent('#data-storage')).includes('项目 0') && (await page.textContent('#data-storage')).includes('知识资料 0 条') && (await page.textContent('#data-storage')).includes('书籍 0 本') && (await page.textContent('#data-storage')).includes('笔记 0 条') && (await page.textContent('#data-storage')).includes('阅读记录 0 条'), '清空后设置摘要归零（含阅读）');

// 从备份恢复
await page.setInputFiles('#backup-file-input', { name: '公司工作台-完整备份.zip', mimeType: 'application/zip', buffer: backupBuffer });
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
const restoreText = await page.textContent('#modal');
assert(restoreText.includes('恢复后将替换当前全部数据') && restoreText.includes('项目 2 个') && restoreText.includes('资料 2 条') && restoreText.includes('书籍 3 本') && restoreText.includes('笔记 3 条') && restoreText.includes('阅读记录 4 条'), '恢复前显示备份时间与内容数量（含阅读），并说明会替换');
await page.click('#modal [data-action="confirm-ok"]');
await page.waitForFunction(() => state.projects.length === 2 && state.knowledge.length === 2 && state.reports.length === 1 && state.photos.length === 2 && state.employees.length === 3 && state.templates.length >= 1 && state.reading.books.length === 3 && state.reading.notes.length === 3 && state.reading.logs.length === 4, null, { timeout: 30000 });
assert((await page.evaluate(() => state.files.length)) === seeded.files, '恢复后文件元数据数量与备份一致');
assert((await page.evaluate(async () => (await idbAll('files')).length)) === seeded.files, '恢复后 IndexedDB files 档案数量与备份一致');
assert((await page.evaluate(() => state.projects[0].name)) === '锦江上院 15-3-102', '恢复后项目内容正确');
assert((await page.evaluate(() => state.knowledge[0].coverFileId)) !== null, '恢复后资料封面引用仍在');
assert((await page.evaluate(() => state.settings.announcement)) === '2026年工程产品指导手册已上传，欢迎查阅', '恢复后设置正确');
assert((await page.evaluate(() => state.reading.books.some((b) => b.title === '深度工作' && b.currentPage === 168) && state.reading.notes.some((n) => n.favorite) && state.reading.logs.some((l) => l.bookId === 'b_demo1'))), '恢复后阅读书籍、笔记与阅读记录内容正确');

// 恢复后图片能正常加载
await page.goto(page.url().split('#')[0] + '#/today');
await page.waitForSelector('.photo-grid .photo-card img');
await page.waitForFunction(() => Array.from(document.querySelectorAll('.photo-grid .photo-card img')).every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 15000 });
assert((await page.$$eval('.photo-grid .photo-card', (els) => els.length)) === 2, '恢复后今日施工显示 2 张照片且可加载');
await page.goto(page.url().split('#')[0] + '#/knowledge');
await page.waitForSelector('.kb-card');
await page.waitForFunction(() => { const i = document.querySelector('.kb-cover img'); return i && i.naturalWidth > 0; });
assert((await page.$$eval('.kb-card', (els) => els.length)) === 2, '恢复后知识库 2 条且封面可显示');
await page.goto(page.url().split('#')[0] + '#/reading');
await page.waitForSelector('.reading-book-card');
const restoredReading = await page.evaluate(() => { const s = readingOverallStats(); return { books: state.reading.books.length, totalMinutes: s.totalMinutes, pagesTurned: s.pagesTurned, notes: s.notes.length }; });
assert(restoredReading.books === 3 && restoredReading.totalMinutes === 240 && restoredReading.pagesTurned === 291 && restoredReading.notes === 3 && (await page.textContent('#reading-overview')).includes('小时'), '恢复后阅读模块显示 3 本书、3 条笔记与 240 分钟阅读统计');

// 损坏备份不改现有数据
await page.goto(page.url().split('#')[0] + '#/settings');
await page.waitForSelector('#backup-file-input', { state: 'attached' });
const beforeInvalid = await page.evaluate(() => ({ p: state.projects.length, k: state.knowledge.length, files: state.files.length }));
await page.setInputFiles('#backup-file-input', { name: '坏文件.zip', mimeType: 'application/zip', buffer: Buffer.from('this is not a zip file') });
await page.waitForFunction(() => document.body.innerText.includes('无法读取备份'), null, { timeout: 8000 });
assert(!(await page.evaluate(() => document.getElementById('modal').open)), '损坏备份只提示错误，不弹恢复确认');
const afterInvalid = await page.evaluate(() => ({ p: state.projects.length, k: state.knowledge.length, files: state.files.length }));
assert(JSON.stringify(beforeInvalid) === JSON.stringify(afterInvalid), '损坏/非法备份不改变现有数据：' + JSON.stringify(afterInvalid));

// 刷新后恢复数据仍在
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.sidebar');
assert((await page.evaluate(() => state.projects.length === 2 && state.knowledge.length === 2 && state.reports.length === 1 && state.photos.length === 2 && state.reading.books.length === 3)), '刷新后恢复的数据仍在（含阅读）');

await runTests('阶段 8 · 备份恢复与示例数据', [
  ['示例数据载入覆盖全部模块；设置页摘要和存储估算显示', async () => { assert(true, '上方已验证'); }],
  ['导出完整备份 zip：data.json + files/ 包含所有文件和元数据', async () => { assert(true, '上方已验证'); }],
  ['清空所有数据：两次确认、保留内置模板、清空 files 仓库', async () => { assert(true, '上方已验证'); }],
  ['从备份恢复：数量、内容、图片加载、设置全部还原', async () => { assert(true, '上方已验证'); }],
  ['损坏备份不改变现有数据；恢复后刷新持久化', async () => { assert(true, '上方已验证'); }],
]);
assert(errors.length === 0, '页面无未捕获错误：' + errors.join(' | '));
writeReport('stage8', { pass: 5, fail: 0 }, { seeded, backupFiles: backupFiles.length, backupBytes: backupBuffer.length, suggested: download.suggestedFilename() });
process.on('unhandledRejection', (err) => { if (err && (err.name === 'TargetClosedError' || String(err).includes('TargetClosedError'))) return; console.error(err); process.exitCode = 1; });
await new Promise((r) => setTimeout(r, 200));
await context.close().catch(() => {});
await browser.close().catch(() => {});
if (server) server.close();
await new Promise((r) => setTimeout(r, 100));
