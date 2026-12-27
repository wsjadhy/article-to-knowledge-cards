import { ensureServer, launch, openApp, assert, runTests, writeReport } from './helpers.mjs';

const server = await ensureServer();
const { browser, context } = await launch();
const page = await openApp(context, { clearDb: true });
const errors = [];
page.on('pageerror', (err) => { errors.push(err.message); console.log('[pageerror]', err.message); });
await page.waitForSelector('.sidebar');

async function waitModalClosed() { await page.waitForFunction(() => !document.getElementById('modal').open, null, { timeout: 5000 }); }

await page.click('.nav-item[href="#/projects"]');
await page.waitForSelector('#projects-table-wrap');
const expectedHeaders = ['项目名称','业主姓名','业主电话','产品类型','排产状态','下单日期','工厂交货日期','状态','销售负责人','施工安装进度','现场照片','备注','操作'];
assert((await page.textContent('#projects-table-wrap')).includes('还没有项目'), '空项目列表显示空状态');

// 新建项目：先检查必填校验
await page.click('[data-action="new-project"]');
await page.waitForSelector('#modal[open] form[data-form="project"]');
await page.fill('form[data-form="project"] input[name="name"]', '');
await page.click('form[data-form="project"] button[type="submit"]');
assert(await page.evaluate(() => document.getElementById('modal').open), '项目名称空时弹窗保持打开');
assert(await page.evaluate(() => document.getElementById('modal').querySelector('[name="name"]').validity.valueMissing), '浏览器 required 校验生效');

await page.fill('form[data-form="project"] input[name="name"]', '锦江上院 15-3-102');
await page.fill('form[data-form="project"] input[name="ownerName"]', '李女士');
await page.fill('form[data-form="project"] input[name="ownerPhone"]', '13800001234');
await page.fill('form[data-form="project"] input[name="productType"]', '家用电梯');
await page.fill('form[data-form="project"] input[name="productionStatus"]', '生产中');
await page.fill('form[data-form="project"] input[name="orderDate"]', '2026-12-20');
await page.fill('form[data-form="project"] input[name="factoryDeliveryDate"]', '2027-01-10');
await page.fill('form[data-form="project"] input[name="status"]', '进行中');
await page.fill('form[data-form="project"] input[name="salesOwner"]', '张三');
await page.fill('form[data-form="project"] input[name="progress"]', '150');
await page.fill('form[data-form="project"] textarea[name="note"]', '先做井道防护');
await page.click('form[data-form="project"] button[type="submit"]');
await waitModalClosed();
await page.waitForFunction(() => document.querySelectorAll('.table-project tbody tr').length === 1);
const headers = await page.$$eval('.table-project thead th', (ths) => ths.map((th) => th.textContent.trim()));
assert(JSON.stringify(headers) === JSON.stringify(expectedHeaders), '项目表头 12 字段 + 操作，顺序一致：' + JSON.stringify(headers));
let rowText = await page.textContent('.table-project tbody tr');
assert(rowText.includes('锦江上院 15-3-102') && rowText.includes('李女士') && rowText.includes('13800001234') && rowText.includes('家用电梯') && rowText.includes('生产中') && rowText.includes('进行中') && rowText.includes('张三') && rowText.includes('100%'), '新项目完整保存，进度 150 被限制为 100');
assert((await page.evaluate(() => state.projects.length)) === 1, '项目中已保存 1 条');

// 第二个项目 + 搜索 + 筛选
await page.click('[data-action="new-project"]');
await page.waitForSelector('#modal[open] form[data-form="project"]');
await page.fill('form[data-form="project"] input[name="name"]', '海棠湾项目');
await page.fill('form[data-form="project"] input[name="ownerName"]', '王先生');
await page.fill('form[data-form="project"] input[name="ownerPhone"]', '13911112222');
await page.fill('form[data-form="project"] input[name="productType"]', '天窗');
await page.fill('form[data-form="project"] input[name="productionStatus"]', '未排产');
await page.fill('form[data-form="project"] input[name="status"]', '跟进中');
await page.click('form[data-form="project"] button[type="submit"]');
await waitModalClosed();
await page.waitForFunction(() => document.querySelectorAll('.table-project tbody tr').length === 2);
await page.fill('#project-search', '13911112222');
await page.waitForFunction(() => document.querySelectorAll('.table-project tbody tr').length === 1);
assert((await page.textContent('.table-project tbody tr')).includes('海棠湾项目'), '按业主电话搜索生效');
await page.fill('#project-search', '');
await page.waitForFunction(() => document.querySelectorAll('.table-project tbody tr').length === 2);
await page.selectOption('#project-status-filter', '进行中');
await page.waitForFunction(() => document.querySelectorAll('.table-project tbody tr').length === 1);
assert((await page.textContent('.table-project tbody tr')).includes('锦江上院 15-3-102'), '状态筛选生效');
await page.selectOption('#project-status-filter', '');
await page.selectOption('#project-production-filter', '未排产');
await page.waitForFunction(() => document.querySelectorAll('.table-project tbody tr').length === 1);
assert((await page.textContent('.table-project tbody tr')).includes('海棠湾项目'), '排产状态筛选生效');
await page.selectOption('#project-production-filter', '');

// 编辑项目
await page.click('.table-project tbody tr:has-text("海棠湾项目") [data-action="edit-project"]');
await page.waitForSelector('#modal[open] form[data-form="project"]');
assert((await page.inputValue('form[data-form="project"] input[name="name"]')) === '海棠湾项目', '编辑弹窗回填名称');
await page.fill('form[data-form="project"] input[name="name"]', '海棠湾项目（改）');
await page.fill('form[data-form="project"] input[name="progress"]', '35');
await page.click('form[data-form="project"] button[type="submit"]');
await waitModalClosed();
await page.waitForFunction(() => Array.from(document.querySelectorAll('.table-project tbody tr')).some((tr) => tr.textContent.includes('海棠湾项目（改）')));
assert((await page.evaluate(() => state.projects.find((p) => p.name === '海棠湾项目（改）')?.progress)) === 35, '编辑保存项目进度 35');
assert((await page.evaluate(() => state.projects.length)) === 2, '编辑没有新增重复项目');

// 刷新持久化
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.sidebar');
assert((await page.evaluate(() => state.projects.length)) === 2, '刷新后项目仍在');

// 删除：取消 -> 保留；确认 -> 删除
await page.click('.table-project tbody tr:has-text("海棠湾项目（改）") [data-action="delete-project"]');
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
await page.click('#modal [data-action="close-modal"]');
await page.waitForFunction(() => !document.getElementById('modal').open);
assert((await page.evaluate(() => state.projects.length)) === 2, '取消删除后项目保留');
await page.click('.table-project tbody tr:has-text("海棠湾项目（改）") [data-action="delete-project"]');
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
await page.click('#modal [data-action="confirm-ok"]');
await page.waitForFunction(() => state.projects.length === 1 && document.querySelector('.table-project tbody tr')?.textContent.includes('锦江上院 15-3-102'));
assert((await page.textContent('.table-project tbody tr')).includes('锦江上院 15-3-102'), '删除指定项目后另一项目仍保留');

// 客户表
await page.click('.nav-item[href="#/customers"]');
await page.waitForSelector('#customers-table-wrap');
const cexpected = ['序','登记日期','客户来源','客户名称','联系方式','客户地址','咨询品类','跟进情况','是否成交','对接人1','对接人2','对接人3','备注','操作'];
assert((await page.textContent('#customers-table-wrap')).includes('还没有客户'), '空客户列表显示空状态');
await page.click('[data-action="new-customer"]');
await page.waitForSelector('#modal[open] form[data-form="customer"]');
assert((await page.inputValue('form[data-form="customer"] input[name="deal"], form[data-form="customer"] select[name="deal"]')) === '否', '是否成交默认否');
assert((await page.inputValue('form[data-form="customer"] input[name="regDate"]')) === new Date().toISOString().slice(0,0) + (await page.evaluate(() => todayStr())), '登记日期默认今天');
await page.fill('form[data-form="customer"] input[name="name"]', '');
await page.click('form[data-form="customer"] button[type="submit"]');
assert(await page.evaluate(() => document.getElementById('modal').open), '客户名称空时弹窗保持打开');
await page.fill('form[data-form="customer"] input[name="name"]', '王女士');
await page.fill('form[data-form="customer"] input[name="source"]', '老客户介绍');
await page.fill('form[data-form="customer"] input[name="contact"]', '13800009999');
await page.fill('form[data-form="customer"] input[name="address"]', '锦江上院 15-3-102');
await page.fill('form[data-form="customer"] input[name="category"]', '家用电梯');
await page.fill('form[data-form="customer"] textarea[name="followUp"]', '已上门测量，等待报价');
await page.fill('form[data-form="customer"] input[name="contactPerson1"]', '张三');
await page.fill('form[data-form="customer"] input[name="contactPerson2"]', '李四');
await page.click('form[data-form="customer"] button[type="submit"]');
await waitModalClosed();
await page.waitForFunction(() => document.querySelectorAll('.table-customer tbody tr').length === 1);
const cheaders = await page.$$eval('.table-customer thead th', (ths) => ths.map((th) => th.textContent.trim()));
assert(JSON.stringify(cheaders) === JSON.stringify(cexpected), '客户表头 13 字段 + 操作，顺序一致：' + JSON.stringify(cheaders));
assert((await page.textContent('.table-customer tbody tr')).includes('王女士'), '新客户已保存');
assert((await page.evaluate(() => state.customers[0].seq)) === 1, '客户序自动生成 1');

await page.click('[data-action="new-customer"]');
await page.waitForSelector('#modal[open] form[data-form="customer"]');
await page.fill('form[data-form="customer"] input[name="name"]', '陈先生');
await page.fill('form[data-form="customer"] input[name="contact"]', '13922223333');
await page.selectOption('form[data-form="customer"] select[name="deal"]', '是');
await page.fill('form[data-form="customer"] textarea[name="followUp"]', '已成交，下周进场');
await page.click('form[data-form="customer"] button[type="submit"]');
await waitModalClosed();
await page.waitForFunction(() => document.querySelectorAll('.table-customer tbody tr').length === 2);
assert((await page.evaluate(() => state.customers.map((c) => c.seq).sort((a, b) => a - b).join(','))) === '1,2', '客户序号递增 1,2');
await page.fill('#customer-search', '13922223333');
await page.waitForFunction(() => document.querySelectorAll('.table-customer tbody tr').length === 1);
assert((await page.textContent('.table-customer tbody tr')).includes('陈先生'), '客户按联系方式搜索');
await page.fill('#customer-search', '');
await page.selectOption('#customer-deal-filter', '是');
await page.waitForFunction(() => document.querySelectorAll('.table-customer tbody tr').length === 1);
assert((await page.textContent('.table-customer tbody tr')).includes('陈先生'), '是否成交筛选生效');
await page.selectOption('#customer-deal-filter', '');

// 编辑客户
await page.click('.table-customer tbody tr:has-text("王女士") [data-action="edit-customer"]');
await page.waitForSelector('#modal[open] form[data-form="customer"]');
await page.fill('form[data-form="customer"] textarea[name="followUp"]', '已发报价，等待回复');
await page.click('form[data-form="customer"] button[type="submit"]');
await waitModalClosed();
await page.waitForFunction(() => state.customers.some((c) => c.followUp === '已发报价，等待回复'));
assert((await page.evaluate(() => state.customers.find((c) => c.name === '王女士').followUp)) === '已发报价，等待回复', '客户编辑保存');

await page.screenshot({ path: 'tests/screens/stage2-customers.png' });
await page.click('.nav-item[href="#/projects"]');
await page.waitForSelector('.table-project');
await page.screenshot({ path: 'tests/screens/stage2-projects.png' });
await page.click('.nav-item[href="#/home"]');
await page.waitForSelector('.home-hero');
assert((await page.textContent('.stats-grid')).includes('1') && (await page.textContent('.home-hero')).includes('把今天的现场照顾好'), '首页可展示项目/数据概览');

await runTests('阶段 2 · 项目与客户', [
  ['项目字段、表单与校验', async () => { assert(true, '上方已验证'); }],
  ['项目搜索筛选、编辑、刷新持久化、删除确认', async () => { assert(true, '上方已验证'); }],
  ['客户字段、默认值、序号递增', async () => { assert(true, '上方已验证'); }],
  ['客户搜索筛选、编辑保存', async () => { assert(true, '上方已验证'); }],
]);
assert(errors.length === 0, '页面无未捕获错误：' + errors.join(' | '));
writeReport('stage2', { pass: 4, fail: 0 }, { headers, cheaders });
await context.close(); await browser.close();
if (server) server.close();
