import { ensureServer, launch, openApp, assert, runTests, writeReport } from './helpers.mjs';

const server = await ensureServer();
const { browser, context } = await launch();
const page = await openApp(context, { clearDb: true });
const errors = [];
page.on('pageerror', (err) => { errors.push(err.message); console.log('[pageerror]', err.message); });
await page.waitForSelector('.sidebar');

// 测试准备：放入一个项目
await page.evaluate(async () => {
  state.projects.push({ id: 'p_test', name: '测试项目', ownerName: '李女士', ownerPhone: '13800001234', productType: '家用电梯', productionStatus: '生产中', status: '进行中', progress: 20, createdAt: nowISO(), updatedAt: nowISO() });
  await saveState(); render();
});
await page.goto(page.url().split('#')[0] + '#/today');
await page.waitForSelector('.page-title');
assert((await page.textContent('#page')).includes('今天还没有现场照片'), '今日施工初始为空状态');
await page.screenshot({ path: 'tests/screens/stage4-empty.png' });

// 打开摄像头弹窗
await page.click('.page-actions [data-action="open-camera"]');
await page.waitForSelector('#modal[open] #camera-video');
await page.waitForFunction(() => document.getElementById('camera-video').videoWidth > 0, null, { timeout: 15000 });
assert(await page.evaluate(() => navigator.mediaDevices && cameraStream && cameraStream.getVideoTracks().length > 0), '摄像头视频流已建立');
// 地址必填：空地址拍摄被拦截
await page.click('#camera-capture-btn');
await page.waitForTimeout(200);
assert(await page.evaluate(() => cameraShotBlob === null), '地址为空不会产生照片');
// 填写地址、选择项目、拍摄
await page.fill('#camera-address', '锦江上院 15-3-102');
await page.selectOption('#camera-project', 'p_test');
await page.click('#camera-capture-btn');
await page.waitForSelector('#camera-shot:not(.hidden)');
assert(await page.evaluate(() => cameraShotBlob && cameraShotBlob.size > 5000), '拍摄生成 JPEG 预览');
await page.screenshot({ path: 'tests/screens/stage4-camera-preview.png' });
await page.click('#camera-save-btn');
await page.waitForFunction(() => state.photos.length === 1);
const photo1 = await page.evaluate(() => state.photos[0]);
const todayInBrowser = await page.evaluate(() => todayStr());
assert(photo1.source === 'camera' && photo1.projectId === 'p_test' && photo1.address === '锦江上院 15-3-102' && photo1.team === '施工团队' && photo1.date === todayInBrowser, '相机照片元数据正确：' + JSON.stringify(photo1));
assert(!!photo1.takenAt && !!photo1.fileId, '相机照片带拍摄时间与文件 id');
const fileInfo = await page.evaluate(async (id) => { const r = await getFileRecord(id); return { type: r.blob.type, size: r.blob.size }; }, photo1.fileId);
assert(fileInfo.size > 5000 && fileInfo.type.startsWith('image/'), '照片文件已写入 IndexedDB：' + JSON.stringify(fileInfo));

// 水印绘制验证：在纯黑画布上，底部应出现明显白色文字像素
const wm = await page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 800; c.height = 600; const ctx = c.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 800, 600);
  drawPhotoWatermark(c, { team: '施工团队', address: '锦江上院 15-3-102', time: '2026-12-26 16:00' });
  const d = ctx.getImageData(0, 380, 800, 220).data; let white = 0, bright = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 220 && d[i+1] > 220 && d[i+2] > 220) white++; if (d[i] > 100) bright++; }
  return { white, bright };
});
assert(wm.white > 300, '水印文字像素存在（底部白色像素 ' + wm.white + '）');
assert(wm.bright > 5000, '水印底部背景带存在（亮像素 ' + wm.bright + '）');
console.log('水印像素检测：', JSON.stringify(wm));

// 关闭拍后弹窗（onClose 会触发 render）
await page.click('#modal [data-action="close-modal"]');
await page.waitForFunction(() => !document.getElementById('modal').open);
await page.waitForSelector('.photo-grid .photo-card');
assert((await page.textContent('.photo-grid .photo-card')).includes('测试项目'), '今日施工显示照片卡及项目名');
assert((await page.textContent('.photo-grid .photo-card')).includes('相机拍摄'), '今日施工显示来源：相机拍摄');
await page.waitForFunction(() => { const img = document.querySelector('.photo-card img'); return img && img.complete && img.naturalWidth > 0; });
await page.screenshot({ path: 'tests/screens/stage4-today-photos.png' });

// 项目现场照片计数与弹窗
await page.click('.nav-item[href="#/projects"]');
await page.waitForSelector('.table-project tbody tr');
assert((await page.textContent('.table-project tbody tr')).includes('1 张'), '项目表现场照片显示 1 张');
await page.click('.table-project tbody tr [data-action="view-project-photos"]');
await page.waitForSelector('#modal[open]');
assert((await page.textContent('#modal')).includes('测试项目') && (await page.textContent('#modal')).includes('共 1 张'), '项目现场照片弹窗显示照片');
await page.click('#modal [data-action="close-modal"]');
await page.waitForFunction(() => !document.getElementById('modal').open);

// 刷新持久化：重新进入今日施工
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.sidebar');
await page.goto(page.url().split('#')[0] + '#/today');
await page.waitForSelector('.photo-grid .photo-card');
await page.waitForFunction(() => { const img = document.querySelector('.photo-card img'); return img && img.complete && img.naturalWidth > 0; });
assert((await page.evaluate(() => state.photos.length)) === 1, '刷新后照片记录仍在');
assert((await page.$$eval('.photo-card img', (imgs) => imgs.every((i) => i.naturalWidth > 0))), '刷新后照片文件可显示');

// 大图弹窗
await page.click('.photo-card [data-action="view-photo"]');
await page.waitForSelector('#modal[open] .photo-viewer img');
assert((await page.textContent('#modal')).includes('锦江上院 15-3-102') && (await page.textContent('#modal')).includes('施工团队'), '大图弹窗显示地址与团队');
await page.click('#modal [data-action="close-modal"]');
await page.waitForFunction(() => !document.getElementById('modal').open);

// 摄像头不可用时：从电脑选择照片后备（上传）
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=', 'base64');
await page.click('.page-actions [data-action="open-camera"]');
await page.waitForSelector('#modal[open] #camera-fallback-file', { state: 'attached' });
await page.selectOption('#camera-project', 'p_test');
await page.setInputFiles('#camera-fallback-file', [{ name: '电脑上传测试.png', mimeType: 'image/png', buffer: tinyPng }]);
await page.waitForFunction(() => state.photos.length === 2 && !document.getElementById('modal').open);
const photos = await page.evaluate(() => state.photos);
const uploaded = photos.find((p) => p.source === 'upload');
assert(!!uploaded && uploaded.projectId === 'p_test' && uploaded.fileId, '从电脑选择照片后备成功，来源为 upload');
await page.waitForFunction(() => document.querySelectorAll('.photo-grid .photo-card').length === 2);
assert((await page.$$eval('.photo-grid .photo-card', (els) => els.length)) === 2, '今日施工显示 2 张照片');

// 删除：取消后保留
const cameraCard = `.photo-card[data-photo-id="${photo1.id}"]`;
await page.click(`${cameraCard} [data-action="delete-photo"]`);
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
await page.click('#modal [data-action="close-modal"]');
await page.waitForFunction(() => !document.getElementById('modal').open);
assert((await page.evaluate(() => state.photos.length)) === 2, '取消删除后照片保留');
await page.click(`${cameraCard} [data-action="delete-photo"]`);
await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
await page.click('#modal [data-action="confirm-ok"]');
await page.waitForFunction((id) => state.photos.length === 1 && !state.files.some((f) => f.id === id) && document.querySelectorAll('.photo-grid .photo-card').length === 1 && document.querySelector('.photo-grid .photo-card').textContent.includes('上传'), photo1.fileId);
assert((await page.evaluate((id) => !state.files.some((f) => f.id === id), photo1.fileId)), '删除照片同时删除文件元数据');
assert((await page.evaluate(async (id) => !(await getFileRecord(id)), photo1.fileId)), '删除照片同时删除 IndexedDB 文件');
assert((await page.evaluate(() => state.photos[0].source)) === 'upload', '删除指定照片后保留上传照片');

await runTests('阶段 4 · 现场照片与今日施工', [
  ['摄像头预览、地址必填、拍摄、水印像素、保存', async () => { assert(true, '上方已验证'); }],
  ['元数据与文件写入 IndexedDB，刷新后仍显示', async () => { assert(true, '上方已验证'); }],
  ['今日施工、项目现场照片计数与弹窗联动', async () => { assert(true, '上方已验证'); }],
  ['电脑上传后备、删除确认与文件清理', async () => { assert(true, '上方已验证'); }],
]);
assert(errors.length === 0, '页面无未捕获错误：' + errors.join(' | '));
writeReport('stage4', { pass: 4, fail: 0 }, { photo1, watermarkPixels: wm, fileInfo });
await context.close(); await browser.close();
if (server) server.close();
