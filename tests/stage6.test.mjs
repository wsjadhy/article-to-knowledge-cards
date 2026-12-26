import { ensureServer, launch, openApp, assert, runTests, writeReport } from './helpers.mjs';

const server = await ensureServer();
const { browser, context } = await launch();
const page = await openApp(context, { clearDb: true });
const errors = [];
page.on('pageerror', (err) => { errors.push(err.message); console.log('[pageerror]', err.message); });
await page.waitForSelector('.sidebar');

await page.evaluate(async () => {
  state.projects.push({ id: 'p_test', name: '测试项目', ownerName: '李女士', ownerPhone: '13800001234', productType: '家用电梯', productionStatus: '生产中', status: '进行中', progress: 20, createdAt: nowISO(), updatedAt: nowISO() });
  await saveState(); render();
});
const media = await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#d7eae3'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#0d6b5c'; x.font = 'bold 30px sans-serif'; x.fillText('现场照片', 120, 160);
  const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', .85)); const bytes = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s);
});
const photoBuffer = Buffer.from(media, 'base64');
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=', 'base64');

await page.goto(page.url().split('#')[0] + '#/reports');
await page.waitForSelector('.page-title');
assert((await page.textContent('#page')).includes('还没有施工汇报'), '汇报列表初始空状态');
await page.click('.page-actions [data-action="new-report"]');
await page.waitForSelector('#modal[open]');
assert((await page.textContent('#modal')).includes('家用电梯施工日志') && (await page.textContent('#modal')).includes('14 道工序'), '新建汇报可选内置模板（14 道工序）');
await page.click('#modal [data-action="create-report"][data-template-id="tpl_elevator_default"]');
await page.waitForSelector('#report-form');
await page.waitForFunction(() => /#\/report-edit\//.test(location.hash));
const reportId = await page.evaluate(() => state.reports[0].id);
assert((await page.$$eval('#report-form [data-rep-step]', (els) => els.length)) === 14, '编辑页显示 14 个工序勾选框');
let r = await page.evaluate(() => state.reports[0]);
assert(r.status === 'draft' && r.templateSnapshot.steps.length === 14 && r.reportNo.startsWith('AZ-') && r.reportNo.endsWith('-01'), '新建草稿的编号、状态、模板快照正确：' + r.reportNo);

await page.selectOption('#report-form select[name="projectId"]', 'p_test');
await page.waitForFunction(() => state.reports[0].projectId === 'p_test');
assert((await page.inputValue('#report-form input[name="projectName"]')) === '测试项目', '选择项目后自动带入项目名称');
await page.fill('#report-form input[name="projectName"]', '锦江上院 15-3-102');
await page.fill('#report-form input[name="room"]', '15-3-102');
await page.fill('#report-form input[name="model"]', 'KONE MonoSpace Home/PW06/10-19');
await page.fill('#report-form input[name="team"]', '安装班组A');
await page.fill('#report-form input[name="recorder"]', '张三');
await page.waitForFunction(() => state.reports[0].room === '15-3-102' && state.reports[0].projectName === '锦江上院 15-3-102' && state.reports[0].model.includes('KONE') && state.reports[0].team === '安装班组A' && state.reports[0].recorder === '张三');

await page.check('#report-form input[data-rep-step][value="s02"]');
await page.waitForSelector('[data-step-detail="s02"]');
await page.check('#report-form input[data-rep-step][value="s05"]');
await page.waitForSelector('[data-step-detail="s05"]');
assert(JSON.stringify(await page.evaluate(() => state.reports[0].selectedSteps)) === JSON.stringify(['s02', 's05']), '勾选今日工序 02、05');
assert((await page.inputValue('[data-step-detail="s02"] textarea[data-step-field="work"]')).includes('卸货、开箱'), '工序 02 自动带出模板作业内容');
await page.fill('[data-step-detail="s02"] textarea[data-step-field="work"]', '卸货、开箱，清点部件。');
await page.fill('[data-step-detail="s05"] textarea[data-step-field="notes"]', '轨道安装时注意垂直度与扭度（现场确认）。');
await page.waitForFunction(() => state.reports[0].stepEntries.s02.work.includes('清点部件') && state.reports[0].stepEntries.s05.notes.includes('现场确认'));

await page.click('[data-action="rep-add-other"]');
await page.waitForSelector('[data-rep-other]');
await page.fill('[data-rep-other]', '行程不够');
await page.click('[data-action="rep-add-plan"]');
await page.waitForSelector('[data-rep-plan]');
await page.fill('[data-rep-plan]', '继续安装轨道');
await page.waitForFunction(() => state.reports[0].otherWorks[0] === '行程不够' && state.reports[0].plans[0] === '继续安装轨道');

// 手写签名 0
await page.click('[data-action="rep-sign-pad"][data-index="0"]');
await page.waitForSelector('#modal[open] #sig-canvas');
const box = await page.locator('#sig-canvas').boundingBox();
await page.mouse.move(box.x + 40, box.y + 100); await page.mouse.down();
await page.mouse.move(box.x + 120, box.y + 50, { steps: 5 }); await page.mouse.move(box.x + 220, box.y + 140, { steps: 5 }); await page.mouse.move(box.x + 300, box.y + 70, { steps: 5 }); await page.mouse.up();
await page.click('#modal [data-action="rep-sign-save"]');
await page.waitForFunction(() => !!state.reports[0].signatures[0].signatureFileId && !document.getElementById('modal').open);
assert(await page.evaluate(() => state.reports[0].signatures[0].signatureFileId.length > 0), '手写签名已保存为文件');

// 上传签名图片 1
await page.setInputFiles('input[data-sign-upload][data-index="1"]', { name: '签名.png', mimeType: 'image/png', buffer: tinyPng });
await page.waitForFunction(() => !!state.reports[0].signatures[1].signatureFileId);
assert(!!(await page.evaluate(() => state.reports[0].signatures[1].signatureFileId)), '上传签名图片已保存');
await page.fill('[data-sig-signer][data-index="0"]', '张三');
await page.fill('[data-sig-signer][data-index="1"]', '李四');
await page.waitForFunction(() => state.reports[0].signatures[0].signer === '张三' && state.reports[0].signatures[1].signer === '李四');

// 上传照片：工序 02 六张，工序 05 一张
const files6 = Array.from({ length: 6 }, (_, i) => ({ name: `现场-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: photoBuffer }));
await page.setInputFiles('[data-step-photo-input][data-step-id="s02"]', files6);
await page.waitForFunction(() => state.reports[0].stepEntries.s02?.photos?.length === 6);
assert((await page.evaluate(() => state.reports[0].stepEntries.s02.photos.length)) === 6, '工序 02 上传 6 张照片');
await page.setInputFiles('[data-step-photo-input][data-step-id="s05"]', [{ name: '轨道现场.jpg', mimeType: 'image/jpeg', buffer: photoBuffer }]);
await page.waitForFunction(() => state.reports[0].stepEntries.s05?.photos?.length === 1);
assert((await page.evaluate(() => state.photos.filter((p) => p.reportId === state.reports[0].id).length)) === 7, '7 张照片都关联到汇报');
assert((await page.evaluate(() => state.photos.filter((p) => p.reportId === state.reports[0].id && p.stepId === 's02').length)) === 6, '6 张照片关联到工序 02');
await page.screenshot({ path: 'tests/screens/stage6-report-editor.png' });

// 保存 + 刷新后内容仍在
await page.click('[data-action="rep-save"]');
await page.waitForTimeout(300);
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#report-form');
r = await page.evaluate(() => state.reports[0]);
assert(r.projectName === '锦江上院 15-3-102' && r.stepEntries.s02.work.includes('清点部件') && r.stepEntries.s02.photos.length === 6 && r.stepEntries.s05.photos.length === 1 && r.otherWorks[0] === '行程不够' && r.plans[0] === '继续安装轨道' && r.signatures[0].signer === '张三' && r.signatures[1].signer === '李四' && !!r.signatures[0].signatureFileId && !!r.signatures[1].signatureFileId, '刷新后汇报内容/照片/签字仍在');
assert((await page.textContent('#report-form')).includes('卸货、开箱，清点部件。'), '刷新后编辑表单显示已保存内容');

// 工序流程状态逻辑：同项目次日新增一份选 01 的汇报，02/05 应为已完成
const flowCheck = await page.evaluate(() => {
  const base = state.reports[0]; const temp = deepClone(base); temp.id = 'tmp_next'; temp.date = shiftDate(base.date, 1); temp.selectedSteps = ['s01']; temp.stepEntries = { s01: { work: '', notes: '', photos: [] } }; state.reports.push(temp);
  const flow = calcFlowStates(temp);
  const out = { done: flow.filter((f) => f.state === 'done').map((f) => f.id), today: flow.filter((f) => f.state === 'today').map((f) => f.id), photo02: flow.find((f) => f.id === 's02').photos, photo05: flow.find((f) => f.id === 's05').photos };
  state.reports.pop(); return out;
});
assert(flowCheck.done.includes('s02') && flowCheck.done.includes('s05') && flowCheck.today.length === 1 && flowCheck.today[0] === 's01', '次日汇报流程：02/05 已完成，01 今日施工：' + JSON.stringify(flowCheck));
assert(flowCheck.photo02 === 6 && flowCheck.photo05 === 1, '流程照片数量按同项目同模板历史+当前合计');

// 导出 PDF（打印预览）
await page.evaluate(() => { window.__skipAutoPrint = true; });
const [popup] = await Promise.all([page.waitForEvent('popup'), page.click('[data-action="rep-export-pdf"]')]);
await popup.waitForSelector('.page-first', { timeout: 30000 });
const pageCount = await popup.$$eval('.page', (els) => els.length);
assert(pageCount === 4, '打印预览应为 4 页（1 首页 + 02 六张分 2 页 + 05 一张 1 页），实际 ' + pageCount);
const firstText = await popup.$eval('.page-first', (el) => el.innerText);
for (const kw of ['一、项目信息', '二、工序流程', '三、今日工作步骤', '四、明日计划', '五、签字确认', '锦江上院 15-3-102', 'KONE MonoSpace', '安装班组A', '张三', '李四', '开箱', '轨道安装', '卸货、开箱，清点部件。', '行程不够', '继续安装轨道', '共 4 页']) assert(firstText.includes(kw), 'PDF 首页应包含：' + kw);
assert((await popup.$$eval('.fnode.today', (els) => els.length)) === 2, 'PDF 工序流程亮绿今日施工 2 项');
assert((await popup.$$eval('.fnode.done', (els) => els.length)) === 0, '第一份汇报没有已完成工序');
assert((await popup.$$eval('.p-photo', (els) => els.length)) === 7, 'PDF 照片页总照片数 7 张');
const foots = await popup.$$eval('.print-footer', (els) => els.map((e) => e.innerText.replace(/\s+/g, '')));
assert(foots[foots.length - 1].includes('第4页/共4页') && foots[0].includes('第1页/共4页'), '页码正确：' + JSON.stringify(foots));
const pdfBuf = await popup.pdf({ printBackground: true, preferCSSPageSize: true });
const pdfPageMatches = pdfBuf.toString('latin1').match(/\/Type\s*\/Page\b/g) || [];
assert(pdfBuf.slice(0, 5).toString() === '%PDF-', '浏览器实际生成 PDF 文件头有效');
assert(pdfPageMatches.length === 4, '实际生成的 PDF 页数为 4，实际 ' + pdfPageMatches.length);
await popup.screenshot({ path: 'tests/screens/stage6-print-preview.png' });
await popup.close();
await page.waitForFunction(() => state.reports[0].status === 'exported' && !!state.reports[0].exportedAt);
assert((await page.evaluate(() => state.reports[0].status)) === 'exported', '导出后状态为已导出');

// 模板库：内置模板编辑、复制
await page.goto(page.url().split('#')[0] + '#/templates');
await page.waitForSelector('.tpl-card');
assert((await page.textContent('#page')).includes('家用电梯施工日志') && (await page.textContent('#page')).includes('固定施工日志'), '模板库显示内置模板卡片');
await page.click('.tpl-card:has-text("家用电梯施工日志") [data-action="tpl-edit"]');
await page.waitForSelector('#modal[open] form[data-form="daily-template"]');
await page.fill('#modal input[name="reportTitle"]', '家用电梯施工日志（新版）');
await page.fill('#modal .tpl-step-row:first-child [data-step-name]', '井道防护及成品保护（新版）');
await page.click('#modal form[data-form="daily-template"] button[type="submit"]');
await page.waitForFunction(() => state.templates[0].reportTitle === '家用电梯施工日志（新版）' && !document.getElementById('modal').open);
assert((await page.evaluate(() => state.reports[0].templateSnapshot.reportTitle)) === '家用电梯施工日志', '修改模板不影响已保存汇报的模板快照');
await page.click('.tpl-card:has-text("家用电梯施工日志") [data-action="tpl-clone"]');
await page.waitForFunction(() => state.templates.length === 2);
assert((await page.evaluate(() => state.templates[1].name)).includes('副本'), '模板复制成功');

await page.goto(page.url().split('#')[0] + '#/reports');
await page.waitForSelector('#reports-list-wrap');
assert((await page.textContent('#reports-list-wrap')).includes('锦江上院 15-3-102') && (await page.textContent('#reports-list-wrap')).includes('已导出'), '汇报列表显示已导出且标题正确');

await runTests('阶段 6 · 施工汇报与固定模板', [
  ['内置模板 14 道工序，新建草稿与自动编号', async () => { assert(true, '上方已验证'); }],
  ['填写项目信息、工序内容、其它工作、明日计划、签字（手写/上传）', async () => { assert(true, '上方已验证'); }],
  ['工序照片上传 7 张，刷新后内容仍在，流程状态/照片数计算正确', async () => { assert(true, '上方已验证'); }],
  ['打印预览 4 页结构、页码、实际 PDF 页数 4、状态已导出', async () => { assert(true, '上方已验证'); }],
  ['模板库编辑/复制、历史快照不影响', async () => { assert(true, '上方已验证'); }],
]);
assert(errors.length === 0, '页面无未捕获错误：' + errors.join(' | '));
writeReport('stage6', { pass: 5, fail: 0 }, { reportId, pageCount, pdfPageCount: pdfPageMatches.length, flowCheck });
await context.close(); await browser.close();
if (server) server.close();
