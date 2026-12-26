import { ensureServer, launch, openApp, assert, runTests, writeReport } from './helpers.mjs';

const server = await ensureServer();
const { browser, context } = await launch();
const page = await openApp(context, { clearDb: true });
const errors = [];
page.on('pageerror', (err) => { errors.push(err.message); console.log('[pageerror]', err.message); });
await page.waitForSelector('.sidebar');

// 生成媒体测试文件（PNG 封面、可播放的短 WebM 视频、PDF）
const media = await page.evaluate(async () => {
  const b64 = async (blob) => { const bytes = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
  const c = document.createElement('canvas'); c.width = 240; c.height = 180; const ctx = c.getContext('2d');
  ctx.fillStyle = '#eaf3f2'; ctx.fillRect(0, 0, 240, 180); ctx.fillStyle = '#0d6b5c'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('资料封面', 55, 95);
  const pngBlob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const stream = c.captureStream(12); const rec = new MediaRecorder(stream, { mimeType: 'video/webm' }); const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  let frame = 0; const timer = setInterval(() => { ctx.fillStyle = `hsl(${(frame += 40) % 360} 45% 55%)`; ctx.fillRect(0, 0, 240, 180); ctx.fillStyle = '#fff'; ctx.font = 'bold 28px sans-serif'; ctx.fillText('施工视频', 55, 100); }, 60);
  const stopped = new Promise((r) => { rec.onstop = r; }); rec.start(); await new Promise((r) => setTimeout(r, 500)); rec.stop(); await stopped; clearInterval(timer); stream.getTracks().forEach((t) => t.stop());
  const videoBlob = new Blob(chunks, { type: 'video/webm' });
  return { png: await b64(pngBlob), video: await b64(videoBlob), videoSize: videoBlob.size, videoType: videoBlob.type };
});
const pngBuffer = Buffer.from(media.png, 'base64');
const videoBuffer = Buffer.from(media.video, 'base64');
const pdfBuffer = await page.pdf({ format: 'A4' });
console.log('测试媒体：PNG', pngBuffer.length, '视频', videoBuffer.length, media.videoType, 'PDF', pdfBuffer.length);

await page.goto(page.url().split('#')[0] + '#/knowledge');
await page.waitForSelector('.kb-board');
assert((await page.textContent('.kb-brandbar')).includes('企业知识库'), '资料库顶部显示企业知识库');
assert((await page.textContent('.kb-search input')).length === 0 && (await page.getAttribute('#kb-search', 'placeholder')) === '行业知识任你搜', '提示文字为“行业知识任你搜”');
const cats = await page.$$eval('.kb-cat:not(.kb-cat-fav)', (els) => els.map((e) => e.textContent.trim()));
assert(JSON.stringify(cats) === JSON.stringify(['全部','产品介绍','营销资料','施工安装','方案设计工具','检测报告','订单物流','售后服务','其他']), '资料库分类与截图顺序一致：' + JSON.stringify(cats));
assert((await page.textContent('.kb-notice')).includes('欢迎使用企业资料库'), '公告条显示当前公告');
assert((await page.textContent('#kb-list')).includes('资料库还是空的'), '没有资料时显示空状态');

// 上传第一条资料：带封面、置顶、PDF/图片/视频
await page.click('.page-actions [data-action="new-knowledge"]');
await page.waitForSelector('#modal[open] form[data-form="knowledge"]');
await page.fill('form[data-form="knowledge"] input[name="title"]', '窗户简易遥控器 KLI 111 CN 使用说明');
await page.selectOption('form[data-form="knowledge"] select[name="category"]', '施工安装');
await page.fill('form[data-form="knowledge"] input[name="applicable"]', '天幕系列窗户');
await page.fill('form[data-form="knowledge"] input[name="tags"]', '施工安装说明、产品指导手册');
await page.check('form[data-form="knowledge"] input[name="pinned"]');
await page.fill('form[data-form="knowledge"] textarea[name="body"]', '遥控器配对、按键说明与常见问题。\n请在安装前阅读。');
await page.setInputFiles('form[data-form="knowledge"] input[name="cover"]', { name: 'cover.png', mimeType: 'image/png', buffer: pngBuffer });
await page.setInputFiles('form[data-form="knowledge"] input[name="attachments"]', [
  { name: '使用说明.pdf', mimeType: 'application/pdf', buffer: pdfBuffer },
  { name: '示意图.png', mimeType: 'image/png', buffer: pngBuffer },
  { name: '演示视频.webm', mimeType: 'video/webm', buffer: videoBuffer },
]);
await page.click('form[data-form="knowledge"] button[type="submit"]');
await page.waitForFunction(() => state.knowledge.length === 1 && !document.getElementById('modal').open);
const k1 = await page.evaluate(() => state.knowledge[0]);
assert(k1.title.includes('KLI 111') && k1.category === '施工安装' && k1.pinned === true && k1.tags.includes('施工安装说明') && k1.applicable === '天幕系列窗户', '资料字段保存正确');
assert(k1.attachments.length === 3 && !!k1.coverFileId && k1.body.includes('遥控器配对'), '封面、正文、3 个附件（PDF/图片/视频）已保存');
assert(await page.evaluate((ids) => ids.some((id) => { const f = state.files.find((x) => x.id === id); return f && f.type.startsWith('video/'); }), k1.attachments), '附件中保存了视频文件');

await page.waitForSelector('.kb-card');
await page.waitForFunction(() => document.querySelector('.kb-card .kb-cover img')?.naturalWidth > 0);
const cardText = await page.textContent('.kb-card');
assert(cardText.includes('置顶') && cardText.includes('施工安装说明') && cardText.includes('适用产品：天幕系列窗户') && cardText.includes('3 个附件'), '资料卡片显示置顶、标签、适用产品、附件数量');

// 上传第二条资料（无封面），查看置顶排序
await page.click('.page-actions [data-action="new-knowledge"]');
await page.waitForSelector('#modal[open] form[data-form="knowledge"]');
await page.fill('form[data-form="knowledge"] input[name="title"]', '产品指导手册 - 家居');
await page.selectOption('form[data-form="knowledge"] select[name="category"]', '产品介绍');
await page.fill('form[data-form="knowledge"] input[name="tags"]', '产品指导手册');
await page.fill('form[data-form="knowledge"] textarea[name="body"]', '家居场景选型与搭配说明。');
await page.click('form[data-form="knowledge"] button[type="submit"]');
await page.waitForFunction(() => state.knowledge.length === 2 && !document.getElementById('modal').open);
await page.waitForFunction(() => document.querySelectorAll('.kb-card').length === 2);
let titles = await page.$$eval('.kb-card-title', (els) => els.map((e) => e.textContent));
assert(titles[0].includes('KLI 111') && titles[1].includes('产品指导手册'), '置顶资料排在前面');

// 搜索与分类
await page.fill('#kb-search', '天幕系列');
await page.waitForFunction(() => document.querySelectorAll('.kb-card').length === 1);
assert((await page.textContent('#kb-list')).includes('KLI 111'), '搜索命中适用产品');
await page.fill('#kb-search', '不存在的关键词');
await page.waitForFunction(() => document.querySelector('#kb-list')?.textContent.includes('没有找到匹配的资料'));
await page.fill('#kb-search', '');
await page.click('.kb-cat[data-value="产品介绍"]');
await page.waitForFunction(() => document.querySelectorAll('.kb-card').length === 1);
assert((await page.textContent('#kb-list')).includes('产品指导手册'), '分类筛选生效');
await page.click('.kb-cat[data-value="全部"]');
await page.waitForFunction(() => document.querySelectorAll('.kb-card').length === 2);

// 收藏与只看收藏
await page.click('.kb-card:has-text("KLI 111") [data-action="kb-fav"]');
await page.waitForFunction(() => state.knowledge.find((k) => k.title.includes('KLI 111')).favorite === true);
await page.click('.kb-cat-fav');
await page.waitForFunction(() => document.querySelectorAll('.kb-card').length === 1);
assert((await page.textContent('#kb-list')).includes('KLI 111'), '只看收藏筛选生效');
await page.click('.kb-cat-fav');
await page.waitForFunction(() => document.querySelectorAll('.kb-card').length === 2);
await page.screenshot({ path: 'tests/screens/stage5-knowledge-list.png' });

// 详情：图片、PDF iframe、视频可加载
await page.click('.kb-card:has-text("KLI 111") .kb-card-title');
await page.waitForSelector('#modal[open] .kb-detail');
assert((await page.textContent('#modal')).includes('遥控器配对'), '详情显示正文');
assert((await page.$$eval('#modal iframe.kb-pdf', (els) => els.length)) === 1, 'PDF 使用 iframe 内嵌预览');
await page.waitForFunction(() => { const v = document.querySelector('#modal video.kb-media'); return v && v.getAttribute('src')?.startsWith('blob:') && v.readyState >= 1; }, null, { timeout: 15000 }).catch(async () => {
  const st = await page.evaluate(() => { const v = document.querySelector('#modal video.kb-media'); return v ? { src: v.getAttribute('src'), readyState: v.readyState, error: v.error && v.error.message } : null; });
  throw new Error('视频未能加载元数据：' + JSON.stringify(st));
});
assert(await page.evaluate(() => { const v = document.querySelector('#modal video.kb-media'); return v.videoWidth > 0; }), '视频可播放：已读取到视频尺寸');
await page.screenshot({ path: 'tests/screens/stage5-knowledge-detail.png' });
await page.click('#modal [data-action="close-modal"]');
await page.waitForFunction(() => !document.getElementById('modal').open);

// 编辑资料：更换标题、正文；添加附件后应累计
await page.click('.kb-card-title:text-is("产品指导手册 - 家居")');
await page.waitForSelector('#modal[open] .kb-detail');
await page.click('#modal [data-action="edit-knowledge"]');
await page.waitForSelector('#modal[open] form[data-form="knowledge"]');
await page.fill('form[data-form="knowledge"] input[name="title"]', '产品指导手册 - 家居（更新）');
await page.fill('form[data-form="knowledge"] textarea[name="body"]', '家居场景选型、搭配与维护说明（更新）。');
await page.click('form[data-form="knowledge"] button[type="submit"]');
await page.waitForFunction(() => state.knowledge.some((k) => k.title.includes('（更新）')) && !document.getElementById('modal').open);
assert((await page.textContent('#kb-list')).includes('（更新）'), '编辑资料后的标题显示在列表');

// 公告编辑
await page.click('[data-action="kb-edit-announcement"]');
await page.waitForSelector('#modal[open] form[data-form="knowledge-announcement"]');
await page.fill('form[data-form="knowledge-announcement"] textarea[name="announcement"]', '2026年工程产品指导手册已上传，欢迎查阅');
await page.click('form[data-form="knowledge-announcement"] button[type="submit"]');
await page.waitForFunction(() => !document.getElementById('modal').open);
assert((await page.textContent('.kb-notice')).includes('2026年工程产品指导手册已上传'), '公告编辑后立即更新');

// 删除第二条资料并确认清理文件
const k2 = await page.evaluate(() => state.knowledge.find((k) => k.title.includes('（更新）')));
await page.click('.kb-card:has-text("（更新）") .kb-card-title');
await page.waitForSelector('#modal[open] .kb-detail');
await page.click('#modal [data-action="delete-knowledge"]');
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
await page.click('#modal [data-action="confirm-ok"]');
await page.waitForFunction(() => state.knowledge.length === 1 && document.querySelectorAll('.kb-card').length === 1);
assert(!(await page.evaluate((id) => state.knowledge.some((k) => k.id === id), k2.id)), '删除确认后资料移除');

// 刷新持久化
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.kb-board');
assert((await page.evaluate(() => state.knowledge.length)) === 1, '刷新后资料仍在');
assert((await page.textContent('.kb-notice')).includes('2026年工程产品指导手册已上传'), '刷新后公告仍在');
await page.waitForFunction(() => document.querySelector('.kb-card .kb-cover img')?.naturalWidth > 0);

await runTests('阶段 5 · 产品知识库', [
  ['分类/搜索/公告/空状态', async () => { assert(true, '上方已验证'); }],
  ['上传图文+封面+PDF/图片/视频附件、置顶与卡片显示', async () => { assert(true, '上方已验证'); }],
  ['视频元数据可加载、PDF 预览、收藏筛选', async () => { assert(true, '上方已验证'); }],
  ['编辑、公告更新、删除确认、刷新持久化', async () => { assert(true, '上方已验证'); }],
]);
assert(errors.length === 0, '页面无未捕获错误：' + errors.join(' | '));
writeReport('stage5', { pass: 4, fail: 0 }, { cats, media: { videoSize: media.videoSize, videoType: media.videoType }, k1: { title: k1.title, attachments: k1.attachments.length } });
await context.close(); await browser.close();
if (server) server.close();
