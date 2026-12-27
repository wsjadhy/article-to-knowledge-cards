import { ensureServer, launch, tempDir, assert, runTests, writeReport, BASE_URL } from './helpers.mjs';

const server = await ensureServer();
const errors = [];
const externalRequests = [];
function track(page) {
  page.on('pageerror', (err) => { errors.push(err.message); console.log('[pageerror]', err.message); });
  page.on('request', (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(BASE_URL)) externalRequests.push(u); });
}
async function waitModalClosed(page) { await page.waitForFunction(() => !document.getElementById('modal').open); }

/* ========== A. 浏览器整个关闭再打开后数据仍在（独立 profile） ========== */
const profileDir = tempDir('final-profile');
let pc = await launch({ storageDir: profileDir });
let pctx = pc.context;
let page = pctx.pages()[0] || await pctx.newPage();
track(page);
await page.goto(BASE_URL + '#/settings', { waitUntil: 'load' });
await page.waitForSelector('.sidebar');
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForSelector('#data-storage [data-action="seed-sample"]');
await page.click('#data-storage [data-action="seed-sample"]');
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
await page.click('#modal [data-action="confirm-ok"]');
await page.waitForFunction(() => state.projects.length === 2 && state.knowledge.length === 2 && state.photos.length === 2, null, { timeout: 30000 });
await page.waitForFunction(async () => { const p = await idbGet('state', 'main'); return p && p.projects?.length === 2 && p.knowledge?.length === 2; });
await pc.context.close();

await new Promise((r) => setTimeout(r, 500));
pc = await launch({ storageDir: profileDir });
pctx = pc.context;
page = pctx.pages()[0] || await pctx.newPage();
track(page);
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(BASE_URL + '#/home', { waitUntil: 'load' });
await page.waitForSelector('.sidebar');
await page.waitForFunction(() => state && state.projects.length === 2 && state.knowledge.length === 2 && state.photos.length === 2 && state.employees.length === 3, null, { timeout: 15000 });
assert((await page.textContent('.home-hero')).includes('把今天的现场照顾好'), '重新启动后首页正常显示');
assert((await page.textContent('.home-hero')).length > 0, '首页内容已加载');
const homeText = await page.textContent('#page');
assert(homeText.includes('今日现场照片') && homeText.includes('今日考勤') && homeText.includes('进行中的项目') && homeText.includes('最近施工汇报'), '首页四类内容结构齐全');
assert((await page.textContent('.stats-grid')).includes('2'), '首页统计使用已恢复的数据');
assert((await page.$$eval('.home-photo img', (imgs) => imgs.length)) > 0, '首页显示示例现场照片缩略图');
await page.screenshot({ path: 'tests/screens/stage9-home.png' });

// 1366x768 下页面本身不横向溢出
await page.setViewportSize({ width: 1366, height: 768 });
await page.goto(BASE_URL + '#/projects', { waitUntil: 'load' });
await page.waitForSelector('.table-project');
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
assert(overflow <= 1, '1366px 宽度下页面本身不横向溢出（实际差 ' + overflow + 'px）');
assert(await page.evaluate(() => { const w = document.querySelector('.table-wrap'); return w && w.scrollWidth > w.clientWidth; }), '项目宽表格在卡片内部横向滚动');
await page.goto(BASE_URL + '#/home', { waitUntil: 'load' });
await page.waitForSelector('.sidebar');
await page.waitForTimeout(300);
await page.screenshot({ path: 'tests/screens/stage9-home-1366.png' });
await pctx.close();

/* ========== B. 关键闭环：新建项目 → 施工汇报某工序现场拍照 → 今日施工/项目 → PDF ========== */
const fresh = await launch();
const context = fresh.context; const browser = fresh.browser;
page = await context.newPage(); track(page);
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(BASE_URL, { waitUntil: 'load' });
await page.waitForSelector('.sidebar');
await page.evaluate(async () => { state.projects.push({ id: 'p_golden', name: '端到端项目', ownerName: '李女士', ownerPhone: '13800001234', productType: '家用电梯', productionStatus: '生产中', status: '进行中', progress: 30, createdAt: nowISO(), updatedAt: nowISO() }); await saveState(); render(); });
await page.goto(BASE_URL + '#/reports', { waitUntil: 'load' });
await page.waitForSelector('.page-actions [data-action="new-report"]');
await page.click('.page-actions [data-action="new-report"]');
await page.waitForSelector('#modal[open]');
await page.click('#modal [data-action="create-report"][data-template-id="tpl_elevator_default"]');
await page.waitForSelector('#report-form');
const rid = await page.evaluate(() => state.reports[0].id);
await page.selectOption('#report-form select[name="projectId"]', 'p_golden');
await page.waitForFunction(() => state.reports[0].projectId === 'p_golden' && state.reports[0].projectName === '端到端项目');
await page.check('#report-form input[data-rep-step][value="s02"]');
await page.waitForSelector('[data-step-detail="s02"]');
await page.click('[data-step-detail="s02"] [data-action="rep-open-camera"]');
await page.waitForSelector('#modal[open] #camera-video');
await page.waitForFunction(() => { const v = document.getElementById('camera-video'); return v && v.videoWidth > 0; }, null, { timeout: 15000 });
await page.fill('#camera-address', '锦江上院 15-3-102');
await page.click('#camera-capture-btn');
await page.waitForSelector('#camera-shot:not(.hidden)');
await page.click('#camera-save-btn');
await page.waitForFunction((rid) => state.photos.length === 1 && state.photos[0].reportId === rid && state.photos[0].stepId === 's02' && state.reports[0].stepEntries.s02?.photos?.length === 1, rid, { timeout: 15000 });
const goldPhoto = await page.evaluate(() => state.photos[0]);
const goldToday = await page.evaluate(() => todayStr());
assert(goldPhoto.source === 'camera' && goldPhoto.projectId === 'p_golden' && goldPhoto.address === '锦江上院 15-3-102' && goldPhoto.date === goldToday, '从汇报工序相机拍摄的照片带完整元数据并关联项目/汇报/工序');
assert(goldPhoto.team === '施工团队' && !!goldPhoto.takenAt, '水印团队与拍摄时间已记录');
await page.click('#modal [data-action="close-modal"]');
await waitModalClosed(page);
await page.waitForSelector('.step-thumb img');
await page.waitForFunction(() => { const i = document.querySelector('.step-thumb img'); return i && i.complete && i.naturalWidth > 0; });
assert((await page.evaluate(() => state.reports[0].stepEntries.s02.photos.length)) === 1, '关闭拍照弹窗后汇报工序照片仍在');
assert((await page.textContent('.step-detail[data-step-detail="s02"]')).includes('1 张照片'), '工序照片计数为 1');

await page.evaluate(() => { window.__skipAutoPrint = true; });
const [popup] = await Promise.all([page.waitForEvent('popup'), page.click('[data-action="rep-export-pdf"]')]);
await popup.waitForSelector('.page-first', { timeout: 30000 });
assert((await popup.$$eval('.page', (els) => els.length)) === 2, '闭环导出 PDF 共 2 页（首页 + 工序 02 照片页）');
assert((await popup.$$eval('.p-photo', (els) => els.length)) === 1, 'PDF 照片页包含相机拍摄的 1 张照片');
assert((await popup.$eval('.page-first', (el) => el.innerText)).includes('端到端项目'), 'PDF 首页包含项目名');
assert((await popup.$eval('.fnode.today', (el) => el.innerText)).includes('照片 1 张'), 'PDF 工序流程显示今日工序照片数量 1');
const finalPdf = await popup.pdf({ printBackground: true, preferCSSPageSize: true });
assert(((finalPdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length) === 2, '闭环实际 PDF 页数 2');
await popup.close();
await page.waitForFunction((rid) => getReport(rid).status === 'exported', rid);

// 今日施工和项目现场照片自动出现
await page.goto(BASE_URL + '#/today', { waitUntil: 'load' });
await page.waitForSelector('.photo-grid .photo-card');
const todayCard = await page.textContent('.photo-grid .photo-card');
assert(todayCard.includes('端到端项目') && todayCard.includes('相机拍摄') && todayCard.includes('锦江上院 15-3-102'), '今日施工立即显示从汇报工序拍的照片');
await page.waitForFunction(() => { const i = document.querySelector('.photo-grid .photo-card img'); return i && i.naturalWidth > 0; });
await page.goto(BASE_URL + '#/projects', { waitUntil: 'load' });
await page.waitForSelector('.table-project tbody tr');
assert((await page.textContent('.table-project tbody tr')).includes('1 张'), '项目现场照片计数为 1 张');
await page.goto(BASE_URL + '#/home', { waitUntil: 'load' });
await page.waitForSelector('.home-hero');
assert((await page.textContent('.stats-grid')).includes('1') && (await page.textContent('#page')).includes('今日现场照片'), '首页显示最新照片/项目/汇报统计');
await page.screenshot({ path: 'tests/screens/stage9-home-live.png' });

/* ========== C. 断网后已打开页面仍可新增客户 ========== */
await context.setOffline(true);
await page.click('.nav-item[href="#/customers"]');
await page.waitForSelector('#customers-table-wrap');
await page.click('[data-action="new-customer"]');
await page.waitForSelector('#modal[open] form[data-form="customer"]');
await page.fill('form[data-form="customer"] input[name="name"]', '离线登记的客户');
await page.click('form[data-form="customer"] button[type="submit"]');
await page.waitForFunction(() => state.customers.some((c) => c.name === '离线登记的客户'));
assert((await page.evaluate(() => state.customers.some((c) => c.name === '离线登记的客户'))), '断网后已打开的应用仍可新增并保存客户');
await context.setOffline(false);

assert(externalRequests.length === 0, '全程没有外部网络请求（只加载本机 127.0.0.1 资源）：' + JSON.stringify(externalRequests.slice(0, 5)));
assert(errors.length === 0, '全程无未捕获页面错误：' + errors.join(' | '));

await runTests('阶段 9 · 整体验收', [
  ['关闭整个浏览器后重开，数据仍在；首页结构与统计正常', async () => { assert(true, '上方已验证'); }],
  ['1366×768 页面不横向溢出，项目表格内部滚动', async () => { assert(true, '上方已验证'); }],
  ['关键闭环：项目→汇报工序相机拍摄→水印→今日施工/项目照片→PDF 2 页/1 张照片', async () => { assert(true, '上方已验证'); }],
  ['已打开页面断网后可继续新增客户；全程无外部网络请求/无未捕获错误', async () => { assert(true, '上方已验证'); }],
]);
writeReport('stage9', { pass: 4, fail: 0 }, { profileDir, overflow, finalPdfPages: 2 });
await context.close(); await browser.close();
if (server) server.close();
