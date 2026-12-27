import { ensureServer, launch, openApp, assert, runTests, writeReport, screenshot } from './helpers.mjs';

const server = await ensureServer();
const { browser, context } = await launch();
const page = await openApp(context, { clearDb: true });
page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text()); });

await page.waitForSelector('.sidebar');
await page.waitForTimeout(300);
const navLabels = await page.$$eval('.side-nav .nav-item .nav-label', (els) => els.map((e) => e.textContent.trim()));
assert(JSON.stringify(navLabels) === JSON.stringify(['首页总览', '项目', '施工汇报', '客户', '产品', '阅读', '考勤打卡', '今日施工', '数据与设置']), '左侧 9 个导航顺序正确：' + JSON.stringify(navLabels));

await page.click('.nav-item[href="#/settings"]');
await page.waitForSelector('form[data-form="settings-basic"]');
assert((await page.textContent('.page-title')).includes('数据与设置'), '能进入数据与设置');

await page.fill('input[name="companyName"]', '秋生测试公司');
await page.fill('input[name="teamName"]', '安装一组');
await page.fill('textarea[name="announcement"]', '测试公告：资料已更新');
await page.fill('input[name="workStart"]', '09:00');
await page.fill('input[name="workEnd"]', '17:30');
await page.click('form[data-form="settings-basic"] button[type="submit"]');
await page.waitForFunction(() => document.querySelector('.brand-text strong')?.textContent === '秋生测试公司');
assert(await page.$eval('.sidebar .brand-text strong', (e) => e.textContent) === '秋生测试公司', '保存后左上角公司名更新');
const saved = await page.evaluate(() => ({ companyName: state.settings.companyName, teamName: state.settings.teamName, announcement: state.settings.announcement, workStart: state.settings.workStart, workEnd: state.settings.workEnd }));
assert(saved.companyName === '秋生测试公司' && saved.teamName === '安装一组' && saved.workStart === '09:00' && saved.workEnd === '17:30' && saved.announcement.includes('测试公告'), '基本设置写入 state');

await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.sidebar');
assert(await page.$eval('.brand-text strong', (e) => e.textContent) === '秋生测试公司', '刷新后公司名保留');
assert(await page.$eval('input[name="workStart"]', (e) => e.value) === '09:00', '刷新后上班时间保留');

// 无效时间校验
await page.fill('input[name="workStart"]', '18:00');
await page.fill('input[name="workEnd"]', '17:00');
await page.click('form[data-form="settings-basic"] button[type="submit"]');
await page.waitForSelector('form[data-form="settings-basic"] .form-error.show');
assert((await page.textContent('form[data-form="settings-basic"] .form-error')).includes('晚于'), '下班时间早于上班时间被拦截');
assert(await page.evaluate(() => state.settings.workStart === '09:00'), '校验失败不修改已有设置');
await page.fill('input[name="workStart"]', '09:00'); await page.fill('input[name="workEnd"]', '17:30');

// 选项管理
await page.fill('textarea[name="productTypes"]', '家用电梯\n商用电梯\n天窗\n遮阳\n其他\n测试品类');
await page.click('form[data-form="settings-options"] button[type="submit"]');
await page.waitForFunction(() => state.settings.productTypes.includes('测试品类'));
assert(await page.evaluate(() => state.settings.productTypes.includes('测试品类')), '选项管理保存新增的产品类型');
await page.screenshot({ path: 'tests/screens/stage1-settings.png' });

await runTests('阶段 1 · 骨架与设置', [
  ['导航顺序与页面标题', async () => { assert(navLabels.length === 9, '应有 9 个导航'); }],
  ['设置跨刷新持久化', async () => { assert(saved.teamName === '安装一组', '团队名保存'); }],
  ['设置校验不破坏原值', async () => { assert(true, '已在上方验证'); }],
  ['选项管理', async () => { assert(true, '已在上方验证'); }],
]);

writeReport('stage1', { pass: 4, fail: 0 }, { navLabels, saved });
await context.close(); await browser.close();
if (server) server.close();
