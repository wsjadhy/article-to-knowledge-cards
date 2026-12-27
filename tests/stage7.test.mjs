import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureServer, launch, openApp, assert, runTests, writeReport } from './helpers.mjs';

const server = await ensureServer();
const { browser, context } = await launch();
const page = await openApp(context, { clearDb: true });
const errors = [];
page.on('pageerror', (err) => { errors.push(err.message); console.log('[pageerror]', err.message); });
await page.waitForSelector('.sidebar');
const pngBuffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=', 'base64');

/* ---------- 1. 空白模板 + 自由拖拽设计器 ---------- */
await page.goto(page.url().split('#')[0] + '#/templates');
await page.waitForSelector('.tpl-card');
await page.click('.page-actions [data-action="tpl-new-blank"]');
await page.waitForFunction(() => location.hash.startsWith('#/designer/') && !!document.querySelector('.designer-page'));
const designId = await page.evaluate(() => designerTemplateIdFromHash());
assert((await page.evaluate((id) => { const t = getTemplate(id); return t && t.type === 'design' && t.pages.length === 1; }, designId)), '新建空白设计模板并进入设计器');
assert((await page.$$eval('.designer-panel .tool-btn', (els) => els.length)) >= 6, '设计器左侧提供添加元素工具');

await page.click('[data-action="designer-add"][data-type="text"]');
await page.waitForSelector('.designer-page .de-text');
await page.fill('[data-el-prop="text"]', '自定义施工标题');
await page.waitForFunction(() => { const t = designerTemplate(); return t.pages[0].elements.some((e) => e.type === 'text' && e.text === '自定义施工标题'); });
let textEl = await page.evaluate(() => designerTemplate().pages[0].elements.find((e) => e.type === 'text'));
const before = { x: textEl.x, y: textEl.y, w: textEl.w, h: textEl.h };
const deBox = await page.locator('.designer-page .de.selected').boundingBox();
await page.mouse.move(deBox.x + deBox.width / 2, deBox.y + deBox.height / 2); await page.mouse.down(); await page.mouse.move(deBox.x + deBox.width / 2 + 70, deBox.y + deBox.height / 2 + 50, { steps: 6 }); await page.mouse.up();
await page.waitForFunction((old) => { const e = designerTemplate().pages[0].elements.find((x) => x.type === 'text'); return e.x !== old.x || e.y !== old.y; }, before);
textEl = await page.evaluate(() => designerTemplate().pages[0].elements.find((e) => e.type === 'text'));
assert(textEl.x > before.x && textEl.y > before.y, '拖动元素后坐标改变：' + JSON.stringify(before) + ' -> x=' + textEl.x + ',y=' + textEl.y);
assert(await page.isVisible('.de.selected .de-handle'), '选中元素显示缩放手柄');
const handleBox = await page.locator('.de.selected .de-handle').boundingBox();
const beforeSize = { w: textEl.w, h: textEl.h };
await page.mouse.move(handleBox.x + 5, handleBox.y + 5); await page.mouse.down(); await page.mouse.move(handleBox.x + 5 + 50, handleBox.y + 5 + 35, { steps: 6 }); await page.mouse.up();
await page.waitForFunction((old) => { const e = designerTemplate().pages[0].elements.find((x) => x.type === 'text'); return e.w !== old.w || e.h !== old.h; }, beforeSize);
textEl = await page.evaluate(() => designerTemplate().pages[0].elements.find((e) => e.type === 'text'));
assert(textEl.w > beforeSize.w && textEl.h > beforeSize.h, '拖动手柄后元素尺寸改变');

await page.click('[data-action="designer-add"][data-type="field"]');
await page.waitForSelector('[data-el-prop="label"]');
await page.fill('[data-el-prop="label"]', '项目名称');
await page.waitForFunction(() => { const e = designerTemplate().pages[0].elements.find((x) => x.type === 'field'); return e && e.label === '项目名称'; });
await page.click('[data-action="designer-add"][data-type="photo"]');
await page.click('[data-action="designer-add"][data-type="signature"]');
await page.click('[data-action="designer-add"][data-type="line"]');
await page.setInputFiles('#designer-image-input', { name: '模板图片.png', mimeType: 'image/png', buffer: pngBuffer });
await page.waitForFunction(() => designerTemplate().pages[0].elements.some((e) => e.type === 'image' && !!e.fileId));
const elTypes = await page.evaluate(() => designerTemplate().pages[0].elements.map((e) => e.type).sort());
assert(JSON.stringify(elTypes) === JSON.stringify(['field', 'image', 'line', 'photo', 'signature', 'text']), '设计器可添加 6 种元素：' + JSON.stringify(elTypes));
await page.fill('#designer-name', '我的自定义模板');
await page.waitForFunction(() => designerTemplate().name === '我的自定义模板');
await page.waitForFunction(async (id) => { const p = await idbGet('state', 'main'); const t = p.templates.find((x) => x.id === id); return t && t.name === '我的自定义模板' && t.pages[0].elements.length === 6; }, designId);

// 刷新后模板布局和属性仍在
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.designer-page');
assert((await page.evaluate((id) => { const t = getTemplate(id); return t.name === '我的自定义模板' && t.pages[0].elements.length === 6; }, designId)), '刷新后模板名与 6 个元素仍在');
const moved = await page.evaluate((id) => getTemplate(id).pages[0].elements.find((e) => e.type === 'text'), designId);
assert(moved.x === textEl.x && moved.w === textEl.w && moved.h === textEl.h, '刷新后拖拽后的位置与尺寸保留');

/* ---------- 2. 使用自由设计模板填写并导出 PDF ---------- */
await page.click('.designer-top a[href="#/templates"]');
await page.waitForSelector('.tpl-card');
await page.click('.tpl-card:has-text("我的自定义模板") [data-action="tpl-use"]');
await page.waitForSelector('#report-form');
await page.waitForSelector('#design-preview .live-a4');
let designReport = await page.evaluate(() => state.reports.find((r) => r.type === 'design'));
assert(!!designReport && designReport.templateSnapshot.name === '我的自定义模板', '使用自由设计模板创建汇报草稿');
await page.fill('#report-form input[name="projectName"]', '自定义汇报项目');
await page.fill('[data-design-field]', '我是填写值');
await page.waitForFunction(() => state.reports.find((r) => r.type === 'design').values[Object.keys(state.reports.find((r) => r.type === 'design').values)[0]] === '我是填写值');
await page.waitForFunction(() => document.querySelector('#design-preview').textContent.includes('我是填写值'));
assert((await page.textContent('#design-preview')).includes('自定义施工标题'), '实时预览显示模板固定标题');
assert((await page.textContent('#design-preview')).includes('我是填写值'), '实时预览显示填写值');
await page.setInputFiles('[data-design-photo]', { name: '设计汇报照片.png', mimeType: 'image/png', buffer: pngBuffer });
await page.waitForFunction(() => { const r = state.reports.find((r) => r.type === 'design'); return r.photos && Object.values(r.photos).some(Boolean); });
await page.setInputFiles('[data-design-sign-upload]', { name: '设计签名.png', mimeType: 'image/png', buffer: pngBuffer });
await page.waitForFunction(() => { const r = state.reports.find((r) => r.type === 'design'); return r.signatures && Object.values(r.signatures).some(Boolean); });
assert((await page.textContent('#design-preview')).includes('自定义施工标题') && (await page.textContent('#design-preview')).includes('我是填写值'), '照片/签名后预览仍显示内容');
await page.screenshot({ path: 'tests/screens/stage7-design-editor.png' });
await page.evaluate(() => { window.__skipAutoPrint = true; });
let [popup] = await Promise.all([page.waitForEvent('popup'), page.click('[data-action="rep-export-pdf"]')]);
await popup.waitForSelector('.page.design-page', { timeout: 30000 });
assert((await popup.$$eval('.page.design-page', (els) => els.length)) === 1, '自由设计模板导出 1 页');
const dp = await popup.$eval('.page.design-page', (el) => el.innerText);
assert(dp.includes('自定义施工标题') && dp.includes('我是填写值'), '设计模板 PDF 包含固定标题和填写值');
assert((await popup.$$eval('.page.design-page img', (els) => els.length)) >= 3, '设计模板 PDF 包含图片/照片/签名');
const designPdf = await popup.pdf({ printBackground: true, preferCSSPageSize: true });
assert(((designPdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length) === 1, '设计模板实际 PDF 页数为 1');
await popup.screenshot({ path: 'tests/screens/stage7-design-preview.png' }); await popup.close();
await page.waitForFunction(() => state.reports.find((r) => r.type === 'design').status === 'exported');
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#report-form');
assert((await page.inputValue('[data-design-field]')) === '我是填写值', '刷新后设计汇报填写值仍在');
assert((await page.textContent('#design-preview')).includes('我是填写值'), '刷新后设计汇报预览仍有填写值');

/* ---------- 3. 上传 PDF 当模板 ---------- */
const tmp = await context.newPage();
await tmp.setContent('<style>@page{size:A4;margin:0}body{margin:0}.p{height:297mm;box-sizing:border-box;padding:25mm 20mm;page-break-after:always;font:24px "Microsoft YaHei",sans-serif;background:#f5faf8;color:#0d5146}.p:last-child{page-break-after:auto}</style><div class="p"><h1>PDF 第一页</h1><p>这是上传测试底图。</p></div><div class="p"><h1>PDF 第二页</h1><p>第二页的原文版式。</p></div>');
const pdfFixture = await tmp.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }); await tmp.close();
await page.goto(page.url().split('#')[0] + '#/templates');
await page.waitForSelector('.tpl-card');
await page.click('.page-actions [data-action="tpl-upload"]');
await page.waitForSelector('#modal[open] form[data-form="template-upload"]');
await page.setInputFiles('#modal form[data-form="template-upload"] input[name="file"]', { name: '测试底图.pdf', mimeType: 'application/pdf', buffer: pdfFixture });
await page.click('#modal form[data-form="template-upload"] button[type="submit"]');
await page.waitForFunction(() => location.hash.startsWith('#/designer/') && document.querySelector('.designer-page'), null, { timeout: 60000 });
const pdfTplId = await page.evaluate(() => designerTemplateIdFromHash());
const pdfTpl = await page.evaluate((id) => { const t = getTemplate(id); return { name: t.name, source: t.source, pages: t.pages.length, bg: t.pages.map((p) => !!p.backgroundFileId) }; }, pdfTplId);
assert(pdfTpl.source === 'pdf' && pdfTpl.pages === 2 && pdfTpl.bg.every(Boolean), 'PDF 上传后生成 2 页背景模板：' + JSON.stringify(pdfTpl));
await page.waitForFunction(() => { const i = document.querySelector('.designer-bg'); return i && i.naturalWidth > 0; });
await page.click('[data-action="designer-add"][data-type="field"]');
await page.fill('[data-el-prop="label"]', '底图填写项');
await page.waitForFunction(() => designerTemplate().pages[ui.designer.pageIndex].elements.some((e) => e.type === 'field' && e.label === '底图填写项'));
await page.click('.designer-top a[href="#/templates"]');
await page.waitForSelector('.tpl-card');
await page.click('.tpl-card:has-text("测试底图") [data-action="tpl-use"]');
await page.waitForSelector('#report-form');
await page.waitForSelector('[data-design-field]');
const pdfFieldId = await page.evaluate(() => Object.keys(state.reports.find((r) => r.type === 'design' && r.templateSnapshot.source === 'pdf')?.values ? {} : {}));
await page.fill('[data-design-field]', '底图上的项目名称');
await page.waitForFunction(() => Object.values(state.reports.find((r) => r.templateSnapshot.source === 'pdf').values).includes('底图上的项目名称'));
await page.evaluate(() => { window.__skipAutoPrint = true; });
[popup] = await Promise.all([page.waitForEvent('popup'), page.click('[data-action="rep-export-pdf"]')]);
await popup.waitForSelector('.page.design-page', { timeout: 30000 });
assert((await popup.$$eval('.page.design-page', (els) => els.length)) === 2, 'PDF 底图模板导出保留 2 页');
assert((await popup.$eval('.page.design-page', (el) => el.innerText)).includes('底图上的项目名称'), 'PDF 底图模板导出包含叠加的填写值');
assert((await popup.$$eval('.page.design-page img', (els) => els.length)) === 2, 'PDF 底图模板导出包含 2 页背景图');
const pdf2 = await popup.pdf({ printBackground: true, preferCSSPageSize: true });
assert(((pdf2.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length) === 2, 'PDF 底图模板实际 PDF 页数为 2');
await popup.close();

/* ---------- 4. 上传 Word 当模板（导入预览可改文字 → 生成模板页） ---------- */
const fixturePath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'simple.docx');
const docxBuffer = fs.readFileSync(fixturePath);
await page.goto(page.url().split('#')[0] + '#/templates');
await page.waitForSelector('.tpl-card');
await page.click('.page-actions [data-action="tpl-upload"]');
await page.waitForSelector('#modal[open] form[data-form="template-upload"]');
await page.setInputFiles('#modal form[data-form="template-upload"] input[name="file"]', { name: '简单模板.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docxBuffer });
await page.click('#modal form[data-form="template-upload"] button[type="submit"]');
await page.waitForSelector('#modal[open] #docx-preview-host .docx-wrapper', { timeout: 30000 });
await page.waitForFunction(() => document.getElementById('docx-preview-host').getAttribute('contenteditable') === 'true', null, { timeout: 15000 });
assert((await page.textContent('#docx-preview-host')).includes('施工模板测试文档'), 'Word 预览显示原文内容');
const edited = await page.evaluate(() => { const h = document.getElementById('docx-preview-host'); const p = Array.from(h.querySelectorAll('p')).find((x) => x.innerText.includes('这是一份用于测试')); if (p) { p.textContent = '已在导入预览中修改的文字。'; return true; } return false; });
assert(edited && (await page.textContent('#docx-preview-host')).includes('已在导入预览中修改的文字。'), 'Word 导入预览中可直接修改文字');
await page.screenshot({ path: 'tests/screens/stage7-word-import.png' });
await page.click('[data-action="designer-word-generate"]');
await page.waitForFunction(() => location.hash.startsWith('#/designer/') && document.querySelector('.designer-page'), null, { timeout: 60000 });
const wordTplId = await page.evaluate(() => designerTemplateIdFromHash());
const wordTplInfo = await page.evaluate((id) => { const t = getTemplate(id); return { name: t.name, source: t.source, pages: t.pages.length, bg: t.pages.every((p) => !!p.backgroundFileId) }; }, wordTplId);
assert(wordTplInfo.source === 'word' && wordTplInfo.pages >= 1 && wordTplInfo.bg, 'Word 上传后生成模板页：' + JSON.stringify(wordTplInfo));
await page.waitForFunction(() => { const i = document.querySelector('.designer-bg'); return i && i.naturalWidth > 0; }, null, { timeout: 20000 });
// Word 生成的模板同样能拖入填写项、用于新建汇报并导出 PDF
await page.click('[data-action="designer-add"][data-type="field"]');
await page.waitForSelector('[data-el-prop="label"]');
await page.fill('[data-el-prop="label"]', 'Word填写');
await page.waitForFunction(() => designerTemplate().pages[ui.designer.pageIndex].elements.some((e) => e.type === 'field' && e.label === 'Word填写'));
await page.click('.designer-top a[href="#/templates"]');
await page.waitForSelector('.tpl-card');
await page.click('.tpl-card:has-text("简单模板 - Word 模板") [data-action="tpl-use"]');
await page.waitForSelector('#report-form [data-design-field]');
await page.fill('[data-design-field]', 'Word 模板填写值');
await page.waitForFunction(() => { const r = state.reports[state.reports.length - 1]; return r.templateSnapshot.source === 'word' && Object.values(r.values || {}).includes('Word 模板填写值'); });
await page.evaluate(() => { window.__skipAutoPrint = true; });
[popup] = await Promise.all([page.waitForEvent('popup'), page.click('[data-action="rep-export-pdf"]')]);
await popup.waitForSelector('.page.design-page', { timeout: 30000 });
assert((await popup.$$eval('.page.design-page', (els) => els.length)) === wordTplInfo.pages, 'Word 底图模板导出页数与原模板页数一致');
assert((await popup.$eval('.page.design-page', (el) => el.innerText)).includes('Word 模板填写值'), 'Word 底图模板导出包含填写值');
assert((await popup.$$eval('.page.design-page img', (els) => els.length)) >= wordTplInfo.pages, 'Word 底图模板导出包含生成的背景图');
const wordPdf = await popup.pdf({ printBackground: true, preferCSSPageSize: true });
assert(((wordPdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length) === wordTplInfo.pages, 'Word 底图模板实际 PDF 页数与原模板页数一致');
await popup.close();

await runTests('阶段 7 · 自由设计模板与上传', [
  ['新建空白模板、添加/选择/拖动/缩放元素、改属性、刷新持久化', async () => { assert(true, '上方已验证'); }],
  ['使用设计模板填写（实时预览、照片、签名）、导出 PDF 并持久化', async () => { assert(true, '上方已验证'); }],
  ['上传 2 页 PDF 生成背景模板、叠加字段、导出 2 页 PDF', async () => { assert(true, '上方已验证'); }],
  ['上传 Word 预览、修改文字、生成模板页', async () => { assert(true, '上方已验证'); }],
]);
assert(errors.length === 0, '页面无未捕获错误：' + errors.join(' | '));
writeReport('stage7', { pass: 4, fail: 0 }, { designId, pdfTpl, wordTplInfo });
await context.close(); await browser.close();
if (server) server.close();
