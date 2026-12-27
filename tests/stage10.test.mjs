import { ensureServer, launch, openApp, assert, runTests, writeReport, screenshot } from './helpers.mjs';

const server = await ensureServer();
const { browser, context } = await launch();
const page = await openApp(context, { clearDb: true });
const errors = [];
const consoleErrors = [];
page.on('pageerror', (err) => { errors.push(err.message); console.log('[pageerror]', err.message); });
page.on('console', (m) => { if (m.type() === 'error') { consoleErrors.push(m.text()); console.log('[console.error]', m.text()); } });

const today = await page.evaluate(() => todayStr());
const yesterday = await page.evaluate(() => shiftDate(todayStr(), -1));
const month = today.slice(0, 7);
const coverSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480" viewBox="0 0 320 480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b6255"/><stop offset="1" stop-color="#0a2c27"/></linearGradient></defs><rect width="320" height="480" fill="url(#g)"/><circle cx="278" cy="398" r="118" fill="none" stroke="#edbf7e" stroke-opacity=".32" stroke-width="2"/><circle cx="278" cy="398" r="76" fill="#edbf7e" fill-opacity=".08"/><rect x="26" y="46" width="3" height="388" fill="#edbf7e" fill-opacity=".6"/><text x="50" y="88" fill="#edbf7e" font-family="sans-serif" font-size="15" letter-spacing="3">READING NOTES</text><text x="50" y="152" fill="#fff7e6" font-family="sans-serif" font-size="38" font-weight="700">深度工作</text><text x="50" y="425" fill="#edbf7e" font-family="sans-serif" font-size="18">卡尔·纽波特</text></svg>');

async function fillBookForm({ title, author, category, totalPages, currentPage = '', status = '想读', description = '', cover = null }) {
  await page.waitForSelector('#modal[open] form[data-form="reading-book"]');
  const form = '#modal[open] form[data-form="reading-book"]';
  await page.fill(`${form} input[name="title"]`, title);
  await page.fill(`${form} input[name="author"]`, author);
  await page.fill(`${form} input[name="category"]`, category);
  await page.fill(`${form} input[name="totalPages"]`, String(totalPages));
  if (currentPage !== '') await page.fill(`${form} input[name="currentPage"]`, String(currentPage));
  await page.selectOption(`${form} select[name="status"]`, status);
  if (description) await page.fill(`${form} textarea[name="description"]`, description);
  if (cover) await page.setInputFiles(`${form} input[name="cover"]`, { name: '深度工作-封面.svg', mimeType: 'image/svg+xml', buffer: cover });
}
async function addBook(data) {
  await page.click('.page-actions [data-action="read-new-book"]');
  await fillBookForm(data);
  await page.click('#modal[open] form[data-form="reading-book"] button[type="submit"]');
  await page.waitForFunction((title) => !document.getElementById('modal').open && state.reading.books.some((b) => b.title === title), data.title);
  await page.waitForSelector('.reading-book-card');
}
async function openLog(bookId) {
  await page.click(`.reading-book-card [data-action="read-add-log"][data-book-id="${bookId}"]`);
  await page.waitForSelector('#modal[open] form[data-form="reading-log"]');
}
async function fillLog({ date, fromPage, toPage = '', minutes, note = '' }) {
  const form = '#modal[open] form[data-form="reading-log"]';
  await page.fill(`${form} input[name="date"]`, date);
  if (fromPage !== undefined) await page.fill(`${form} input[name="fromPage"]`, String(fromPage));
  await page.fill(`${form} input[name="toPage"]`, String(toPage));
  await page.fill(`${form} input[name="minutes"]`, String(minutes));
  if (note) await page.fill(`${form} textarea[name="note"]`, note);
}
async function submitForm(selector) {
  await page.click(`#modal[open] ${selector} button[type="submit"]`);
  await page.waitForFunction(() => !document.getElementById('modal').open);
}
async function snap(name) {
  await page.waitForTimeout(340);
  await screenshot(page, name);
}

let ids = {};
try {
  await page.waitForSelector('.sidebar');
  await page.click('.nav-item[href="#/reading"]');
  await page.waitForSelector('#reading-overview');
  assert((await page.textContent('.page-title')) === '阅读', '左侧导航可以进入阅读模块');
  assert((await page.textContent('#reading-list')).includes('书架还是空的'), '空书架显示引导');
  assert((await page.textContent('#reading-overview')).includes('在读书籍'), '顶部显示阅读概览');

  // 添加 3 本书：想读、已读完、在读各一本，其中第一本上传封面。
  await addBook({ title: '深度工作', author: '卡尔·纽波特', category: '成长', totalPages: 300, currentPage: 0, status: '想读', description: '把注意力留给真正重要的事。', cover: coverSvg });
  await addBook({ title: '活着', author: '余华', category: '文学', totalPages: 200, currentPage: 0, status: '已读完', description: '读一个人在时代里如何守住温情。' });
  await addBook({ title: '人类简史', author: '尤瓦尔·赫拉利', category: '历史', totalPages: 500, currentPage: 50, status: '在读' });
  ids = await page.evaluate(() => Object.fromEntries(state.reading.books.map((b) => [b.title, b.id])));
  const added = await page.evaluate(() => state.reading.books.map((b) => ({ title: b.title, status: b.status, currentPage: b.currentPage, totalPages: b.totalPages, startedAt: b.startedAt, finishedAt: b.finishedAt, coverFileId: b.coverFileId })));
  assert(added.length === 3 && added[0].title === '深度工作' && added[0].status === '想读' && added[0].currentPage === 0, '可添加想读的书并保存作者、分类、简介');
  assert(added[0].coverFileId && added[1].status === '已读完' && added[1].currentPage === 200 && added[1].finishedAt === today && added[1].startedAt === today, '上传封面；标记已读完自动补满当前页和日期');
  assert(added[2].status === '在读' && added[2].currentPage === 50 && added[2].startedAt === today, '添加在读的书自动记录开始日期');
  await page.waitForFunction(() => { const i = document.querySelector('.reading-book-card .reading-cover img'); return i && i.complete && i.naturalWidth > 0; });
  assert((await page.evaluate(() => state.files.length)) === 1, '上传的封面保存为本地文件');
  assert((await page.$$eval('.reading-book-card', (els) => els.length)) === 3, '书架显示全部 3 本书');
  assert((await page.textContent(`.reading-book-card[data-book-id="${ids['深度工作']}"]`)).includes('深度工作') && (await page.textContent('#reading-list')).includes('100%') && (await page.textContent('#reading-list')).includes('10%'), '书卡显示书名、状态与进度百分比');

  // 记录阅读：跨两天、累计时长、只记时长、读到末页自动读完。
  await openLog(ids['深度工作']);
  assert((await page.inputValue('#modal[open] input[name="fromPage"]')) === '0' && (await page.textContent('[data-reading-log-hint]')).includes('共 300 页'), '记录阅读自动带出当前页与总页数');
  await fillLog({ date: yesterday, fromPage: 0, toPage: 30, minutes: 45, note: '第一天：先读完第一章。' });
  await submitForm('form[data-form="reading-log"]');
  await page.waitForFunction(() => state.reading.logs.length === 1 && state.reading.books[0].currentPage === 30 && state.reading.books[0].status === '在读');
  assert((await page.textContent('.reading-book-card[data-book-id="' + ids['深度工作'] + '"]')).includes('30 / 300 页'), '记录后书卡立即显示最新进度');
  await openLog(ids['深度工作']);
  assert((await page.inputValue('#modal[open] input[name="fromPage"]')) === '30', '再次记录从上次读到的页继续');
  await fillLog({ date: today, fromPage: 30, toPage: 90, minutes: 60, note: '第二天：第二章。' });
  await submitForm('form[data-form="reading-log"]');
  await page.waitForFunction(() => state.reading.logs.length === 2 && state.reading.books[0].currentPage === 90);

  // 非法页数校验，不应写入记录或改动进度。
  await openLog(ids['深度工作']);
  await fillLog({ date: today, fromPage: 90, toPage: 301, minutes: 10 });
  await page.click('#modal[open] form[data-form="reading-log"] button[type="submit"]');
  await page.waitForSelector('#modal[open] form[data-form="reading-log"] .form-error.show');
  assert((await page.textContent('#modal[open] .form-error')).includes('不能超过这本书的总页数') && await page.evaluate(() => state.reading.logs.length === 2 && state.reading.books[0].currentPage === 90), '超过总页数被拦截，不写入记录');
  await page.click('#modal[open] [data-action="close-modal"]');
  await page.waitForFunction(() => !document.getElementById('modal').open);

  await openLog(ids['深度工作']);
  await fillLog({ date: today, fromPage: 90, toPage: 300, minutes: 30, note: '今天读完了，把方法整理成一张清单。' });
  await submitForm('form[data-form="reading-log"]');
  await page.waitForFunction(() => state.reading.logs.length === 3 && state.reading.books[0].currentPage === 300 && state.reading.books[0].status === '已读完');
  assert(await page.evaluate(() => Boolean(state.reading.books[0].finishedAt) && readingBookProgress(state.reading.books[0]).percent === 100), '读到末页自动标记已读完并填满 100%');

  await openLog(ids['活着']);
  await fillLog({ date: today, fromPage: 200, toPage: '', minutes: 25, note: '重温尾声，只记阅读时长。' });
  await submitForm('form[data-form="reading-log"]');
  await page.waitForFunction(() => state.reading.logs.length === 4 && state.reading.books[1].status === '已读完' && state.reading.books[1].currentPage === 200);
  const logCheck = await page.evaluate(() => state.reading.logs.map((l) => ({ pages: l.pages, minutes: l.minutes, fromPage: l.fromPage, toPage: l.toPage })));
  assert(logCheck[0].pages === 30 && logCheck[1].pages === 60 && logCheck[2].pages === 210 && logCheck[3].pages === 0 && logCheck[3].minutes === 25, '阅读记录正确保存页数差、时长与只记时长的记录');
  const statsAfterLogs = await page.evaluate(() => { const s = readingOverallStats(); return { totalMinutes: s.totalMinutes, pagesTurned: s.pagesTurned, activeDays: s.activeDays, finished: s.finished, readingNow: s.readingNow, wishlist: s.wishlist }; });
  assert(statsAfterLogs.totalMinutes === 160 && statsAfterLogs.pagesTurned === 300 && statsAfterLogs.activeDays === 2 && statsAfterLogs.finished === 2 && statsAfterLogs.readingNow === 1 && statsAfterLogs.wishlist === 0, '累计时长、翻页数、阅读天数与状态统计正确：' + JSON.stringify(statsAfterLogs));
  assert((await page.textContent('#reading-overview')).includes('160') || (await page.textContent('#reading-overview')).includes('2.7'), '顶部累计阅读时长随记录更新');
  await snap('stage10-reading-shelf.png');

  // 读书笔记：新增摘录与感悟。
  await page.click(`.reading-book-card [data-action="read-new-note"][data-book-id="${ids['深度工作']}"]`);
  await page.waitForSelector('#modal[open] form[data-form="reading-note"]');
  assert((await page.inputValue('#modal[open] form[data-form="reading-note"] select[name="bookId"]')) === ids['深度工作'], '从书卡写笔记自动选中当前书籍');
  await page.fill('#modal[open] form[data-form="reading-note"] input[name="page"]', '45');
  await page.fill('#modal[open] form[data-form="reading-note"] input[name="chapter"]', '第二章 · 深度工作是有价值的');
  await page.fill('#modal[open] form[data-form="reading-note"] textarea[name="content"]', '专注是一种可以练习的能力，把注意力留给真正重要的事。');
  await page.check('#modal[open] form[data-form="reading-note"] input[name="favorite"]');
  await submitForm('form[data-form="reading-note"]');
  await page.waitForFunction(() => state.reading.notes.length === 1);
  await page.click(`.reading-book-card [data-action="read-new-note"][data-book-id="${ids['活着']}"]`);
  await page.waitForSelector('#modal[open] form[data-form="reading-note"]');
  await page.selectOption('#modal[open] form[data-form="reading-note"] select[name="type"]', '感悟');
  await page.fill('#modal[open] form[data-form="reading-note"] input[name="page"]', '210');
  await page.fill('#modal[open] form[data-form="reading-note"] input[name="chapter"]', '尾声');
  await page.fill('#modal[open] form[data-form="reading-note"] textarea[name="content"]', '福贵没有放弃生活，平凡的日子也很珍贵。');
  await submitForm('form[data-form="reading-note"]');
  await page.waitForFunction(() => state.reading.notes.length === 2);
  const noteAdded = await page.evaluate(() => state.reading.notes.map((n) => ({ id: n.id, bookId: n.bookId, type: n.type, page: n.page, chapter: n.chapter, content: n.content, favorite: n.favorite })));
  const noteA = noteAdded.find((n) => n.bookId === ids['深度工作']);
  const noteB = noteAdded.find((n) => n.bookId === ids['活着']);
  assert(noteA.type === '摘录' && noteA.page === 45 && noteA.favorite === true && noteA.chapter.includes('第二章') && noteB.type === '感悟' && noteB.page === 210 && noteB.favorite === false, '新增摘录/感悟笔记并保存页码、章节、收藏状态');

  // 阅读笔记视图：搜索、类型筛选、收藏筛选、编辑、收藏切换、删除。
  await page.click('[data-action="read-tab"][data-value="notes"]');
  await page.waitForSelector('#reading-note-search');
  assert((await page.$$eval('.reading-note-card', (els) => els.length)) === 2 && (await page.textContent('#reading-note-count')) === '2', '阅读笔记页显示全部 2 条笔记');
  await page.fill('#reading-note-search', '专注');
  await page.waitForFunction(() => document.querySelectorAll('.reading-note-card').length === 1);
  assert((await page.textContent('#reading-list')).includes('专注是一种可以练习的能力') && (await page.textContent('#reading-note-count')) === '1', '可按笔记内容搜索');
  await page.fill('#reading-note-search', '不存在的关键词');
  await page.waitForFunction(() => document.querySelectorAll('.reading-note-card').length === 0);
  assert((await page.textContent('#reading-list')).includes('没有找到匹配的笔记'), '搜索无结果时显示空状态');
  await page.fill('#reading-note-search', '');
  await page.waitForFunction(() => document.querySelectorAll('.reading-note-card').length === 2);
  await page.selectOption('#reading-note-type-filter', '感悟');
  await page.waitForFunction(() => document.querySelectorAll('.reading-note-card').length === 1);
  assert((await page.textContent('#reading-list')).includes('平凡的日子也很珍贵'), '可按笔记类型筛选');
  await page.selectOption('#reading-note-type-filter', 'all');
  await page.waitForFunction(() => document.querySelectorAll('.reading-note-card').length === 2);
  await page.click('[data-action="read-toggle-note-fav-filter"]');
  await page.waitForFunction(() => document.querySelectorAll('.reading-note-card').length === 1);
  assert((await page.textContent('#reading-list')).includes('专注是一种可以练习的能力') && (await page.getAttribute('[data-action="read-toggle-note-fav-filter"]', 'aria-pressed')) === 'true', '可只看收藏的笔记');
  await page.click('[data-action="read-toggle-note-fav-filter"]');
  await page.waitForFunction(() => document.querySelectorAll('.reading-note-card').length === 2);
  await snap('stage10-reading-notes.png');

  await page.click(`.reading-note-card[data-note-id="${noteA.id}"] [data-action="read-edit-note"]`);
  await page.waitForSelector('#modal[open] form[data-form="reading-note"]');
  await page.fill('#modal[open] form[data-form="reading-note"] textarea[name="content"]', '专注是一种可以练习的能力，把注意力留给真正重要的事。（已补充）');
  await page.fill('#modal[open] form[data-form="reading-note"] input[name="page"]', '46');
  await page.uncheck('#modal[open] form[data-form="reading-note"] input[name="favorite"]');
  await submitForm('form[data-form="reading-note"]');
  await page.waitForFunction((id) => state.reading.notes.find((n) => n.id === id)?.page === 46, noteA.id);
  let editedNote = await page.evaluate((id) => state.reading.notes.find((n) => n.id === id), noteA.id);
  assert(editedNote.content.endsWith('（已补充）') && editedNote.page === 46 && editedNote.favorite === false, '可编辑笔记内容、页码和收藏状态');
  await page.click(`.reading-note-card[data-note-id="${noteA.id}"] [data-action="read-toggle-note-fav"]`);
  await page.waitForFunction((id) => state.reading.notes.find((n) => n.id === id)?.favorite === true, noteA.id);
  assert(await page.evaluate((id) => state.reading.notes.find((n) => n.id === id).favorite, noteA.id), '笔记卡片可一键收藏');
  await page.click(`.reading-note-card[data-note-id="${noteB.id}"] [data-action="read-delete-note"]`);
  await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
  assert((await page.textContent('#modal')).includes('确认删除这条感悟笔记'), '删除笔记前弹出确认');
  await page.click('#modal[open] [data-action="confirm-ok"]');
  await page.waitForFunction((id) => state.reading.notes.length === 1 && !state.reading.notes.some((n) => n.id === id), noteB.id);
  await page.waitForFunction(() => document.getElementById('reading-ov-notes')?.textContent.trim().startsWith('1'));
  assert((await page.textContent('#reading-ov-notes')).includes('1'), '删除笔记后顶部统计同步更新');

  // 进度统计：状态分布、月度指标、柱状图、各书进度表。
  await page.click('[data-action="read-tab"][data-value="stats"]');
  await page.waitForSelector('#reading-stats');
  const statDisplay = await page.evaluate(() => { const s = readingOverallStats(); return { totalBooks: s.totalBooks, finished: s.finished, readingNow: s.readingNow, totalMinutes: s.totalMinutes, pagesTurned: s.pagesTurned, activeDays: s.activeDays, avgProgress: s.avgProgress, completionRate: s.completionRate, notes: s.notes.length, excerptCount: s.excerptCount, thoughtCount: s.thoughtCount }; });
  assert(statDisplay.totalBooks === 3 && statDisplay.finished === 2 && statDisplay.readingNow === 1 && statDisplay.avgProgress === 70 && statDisplay.completionRate === 67 && statDisplay.notes === 1 && statDisplay.excerptCount === 1 && statDisplay.thoughtCount === 0, '阅读统计口径正确：' + JSON.stringify(statDisplay));
  const dist = await page.$$eval('[data-reading-status-count]', (els) => Object.fromEntries(els.map((e) => [e.dataset.readingStatusCount, e.textContent.trim()])));
  assert(dist['在读'] === '1' && dist['已读完'] === '2' && dist['想读'] === '0' && dist['搁置'] === '0', '状态分布显示各状态书籍数量：' + JSON.stringify(dist));
  const progressRows = await page.$$eval('.reading-progress-table tbody tr', (rows) => rows.map((r) => r.innerText));
  assert(progressRows.length === 3 && progressRows.some((t) => t.includes('深度工作') && t.includes('100%') && t.includes('300 / 300 页') && t.includes('2 小时 15 分钟') && t.includes('1 条')), '各书进度表显示百分比、页数、阅读时长和笔记数');
  assert(progressRows.some((t) => t.includes('人类简史') && t.includes('10%') && t.includes('50 / 500 页')), '各书进度表显示在读的书当前进度');
  const expectedMonth = await page.evaluate((m) => {
    const logs = state.reading.logs.filter((l) => String(l.date || '').startsWith(m));
    return { minutes: logs.reduce((s, l) => s + l.minutes, 0), pages: logs.reduce((s, l) => s + l.pages, 0), days: new Set(logs.map((l) => l.date)).size, finished: state.reading.books.filter((b) => String(b.finishedAt || '').startsWith(m)).length };
  }, month);
  const monthMetrics = await page.$$eval('.reading-month-metric strong', (els) => els.map((e) => e.textContent.trim()));
  assert(monthMetrics[0] === expectedMonth.minutes + '分钟' && monthMetrics[1] === expectedMonth.pages + '页' && monthMetrics[2] === expectedMonth.finished + '本' && monthMetrics[3] === expectedMonth.days + '天', '月度阅读时长、翻页数、读完书籍、阅读天数与记录一致：' + JSON.stringify({ monthMetrics, expectedMonth }));
  const chart = await page.evaluate(() => ({ total: document.querySelectorAll('.reading-chart-col').length, active: document.querySelectorAll('.reading-chart-col.has-data').length }));
  const daysInMonth = await page.evaluate((m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); }, month);
  assert(chart.total === daysInMonth && chart.active === expectedMonth.days && chart.active >= 1, '柱状图按当月天数绘制，并标出有阅读记录的天数：' + JSON.stringify(chart));
  await page.fill('#reading-stats-month', '2020-01');
  await page.waitForFunction(() => ui.reading.statsMonth === '2020-01' && document.querySelector('.reading-chart-col'));
  const zeroMetrics = await page.$$eval('.reading-month-metric strong', (els) => els.map((e) => e.textContent.trim()));
  assert(zeroMetrics[0] === '0分钟' && zeroMetrics[1] === '0页' && (await page.$$eval('.reading-chart-col.has-data', (els) => els.length)) === 0 && (await page.textContent('#reading-stats')).includes('这个月还没有阅读记录'), '切换统计月份后数据与图表归零');
  await snap('stage10-reading-stats-empty-month.png');
  await page.fill('#reading-stats-month', month);
  await page.waitForFunction((m) => ui.reading.statsMonth === m && document.querySelectorAll('.reading-chart-col.has-data').length > 0, month);
  await page.waitForFunction(() => { const c = document.querySelector('.reading-chart-col.has-data .reading-chart-bar-wrap i'); return c && parseFloat(c.style.height) > 0; });
  await snap('stage10-reading-stats.png');

  // 1366×768 常见窗口宽度下三个视图都不横向撑破页面。
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.waitForTimeout(320);
  const measureOverflow = () => page.evaluate(() => ({ doc: document.documentElement.scrollWidth, page: document.getElementById('page').scrollWidth, win: window.innerWidth }));
  const overflowStats = await measureOverflow();
  assert(overflowStats.doc <= overflowStats.win && overflowStats.page <= overflowStats.win, '1366×768 下进度统计页不横向溢出：' + JSON.stringify(overflowStats));
  await screenshot(page, 'stage10-reading-stats-1366.png');
  await page.click('[data-action="read-tab"][data-value="shelf"]');
  await page.waitForSelector('.reading-books-grid');
  await page.waitForTimeout(320);
  const overflowShelf = await measureOverflow();
  assert(overflowShelf.doc <= overflowShelf.win && overflowShelf.page <= overflowShelf.win, '1366×768 下书架页不横向溢出：' + JSON.stringify(overflowShelf));
  await screenshot(page, 'stage10-reading-shelf-1366.png');
  await page.click('[data-action="read-tab"][data-value="notes"]');
  await page.waitForSelector('.reading-notes-grid');
  await page.waitForTimeout(320);
  const overflowNotes = await measureOverflow();
  assert(overflowNotes.doc <= overflowNotes.win && overflowNotes.page <= overflowNotes.win, '1366×768 下阅读笔记页不横向溢出：' + JSON.stringify(overflowNotes));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.click('[data-action="read-tab"][data-value="shelf"]');
  await page.waitForSelector('.reading-books-grid');

  // 书籍详情与编辑校验。
  await page.click(`.reading-book-title[data-id="${ids['深度工作']}"]`);
  await page.waitForSelector('#modal[open][data-kind="reading-book-detail"]');
  const detailText = await page.textContent('#modal');
  assert(detailText.includes('深度工作') && detailText.includes('已读 300 页 / 共 300 页') && detailText.includes('100%') && detailText.includes('2 小时 15 分钟') && detailText.includes('阅读记录') && detailText.includes('本书笔记'), '书籍详情汇总进度、阅读时长、阅读记录与本书笔记');
  assert((await page.$$eval('#modal .reading-log-row', (els) => els.length)) === 3 && (await page.$$eval('#modal .reading-mini-note', (els) => els.length)) === 1, '书籍详情列出 3 条阅读记录和 1 条笔记');
  await snap('stage10-reading-book-detail.png');
  await page.click('#modal[open] [data-action="read-edit-book"]');
  await page.waitForSelector('#modal[open] form[data-form="reading-book"]');
  await page.fill('#modal[open] form[data-form="reading-book"] input[name="currentPage"]', '301');
  await page.click('#modal[open] form[data-form="reading-book"] button[type="submit"]');
  await page.waitForSelector('#modal[open] form[data-form="reading-book"] .form-error.show');
  assert((await page.textContent('#modal[open] form[data-form="reading-book"] .form-error')).includes('当前页不能超过总页数') && await page.evaluate(() => state.reading.books[0].currentPage === 300), '编辑书籍时非法进度被拦截，不破坏原数据');
  await page.click('#modal[open] [data-action="close-modal"]');
  await page.waitForFunction(() => !document.getElementById('modal').open);
  await page.click(`.reading-book-title[data-id="${ids['人类简史']}"]`);
  await page.waitForSelector('#modal[open][data-kind="reading-book-detail"]');
  await page.click('#modal[open] [data-action="read-edit-book"]');
  await page.waitForSelector('#modal[open] form[data-form="reading-book"]');
  await page.fill('#modal[open] form[data-form="reading-book"] input[name="title"]', '人类简史（修订版）');
  await page.fill('#modal[open] form[data-form="reading-book"] input[name="currentPage"]', '80');
  await page.fill('#modal[open] form[data-form="reading-book"] textarea[name="description"]', '从认知革命到科技革命。');
  await page.click('#modal[open] form[data-form="reading-book"] button[type="submit"]');
  await page.waitForFunction((id) => !document.getElementById('modal').open && getReadingBook(id)?.title === '人类简史（修订版）', ids['人类简史']);
  const editedBook = await page.evaluate((id) => { const b = getReadingBook(id); return { title: b.title, currentPage: b.currentPage, percent: readingBookProgress(b).percent, status: b.status, description: b.description }; }, ids['人类简史']);
  assert(editedBook.currentPage === 80 && editedBook.percent === 16 && editedBook.status === '在读' && editedBook.description.includes('认知革命'), '可编辑书名、当前页与简介，进度百分比同步重算');

  // 删除书籍：级联删除它的笔记、阅读记录和上传封面。
  await page.click(`.reading-book-title[data-id="${ids['深度工作']}"]`);
  await page.waitForSelector('#modal[open][data-kind="reading-book-detail"]');
  await page.click('#modal[open] [data-action="read-delete-book"]');
  await page.waitForSelector('#modal[open] [data-action="confirm-ok"]');
  const deleteText = await page.textContent('#modal');
  assert(deleteText.includes('1 条笔记和 3 条阅读记录') && deleteText.includes('封面图也会移除'), '删除书籍前说明将一并清理的笔记、记录与封面');
  await page.click('#modal[open] [data-action="confirm-ok"]');
  await page.waitForFunction((id) => !document.getElementById('modal').open && state.reading.books.length === 2 && !getReadingBook(id), ids['深度工作']);
  const afterDelete = await page.evaluate(async () => ({ books: state.reading.books.map((b) => b.title), notes: state.reading.notes.length, logs: state.reading.logs.length, files: state.files.length, idbFiles: (await idbAll('files')).length, selStatus: ui.reading.status, overview: document.getElementById('reading-overview').innerText }));
  assert(afterDelete.notes === 0 && afterDelete.logs === 1 && afterDelete.files === 0 && afterDelete.idbFiles === 0, '删除书籍级联清理它的笔记、阅读记录与本地封面文件：' + JSON.stringify(afterDelete));
  assert(afterDelete.books.length === 2 && afterDelete.books.includes('活着') && afterDelete.books.includes('人类简史（修订版）') && afterDelete.overview.includes('已读完'), '删除后书架与顶部概览保留其他书籍并更新统计');

  // 刷新页面后数据从 IndexedDB 正常恢复。
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.sidebar');
  await page.waitForSelector('#reading-overview');
  const persisted = await page.evaluate(async () => { const raw = await idbGet('state', 'main'); const edited = state.reading.books.find((b) => b.title.includes('修订版')); return { books: state.reading.books.length, notes: state.reading.notes.length, logs: state.reading.logs.length, rawBooks: raw.reading.books.length, rawNotes: raw.reading.notes.length, rawLogs: raw.reading.logs.length, title: edited.title, currentPage: edited.currentPage }; });
  assert(persisted.books === 2 && persisted.logs === 1 && persisted.rawBooks === 2 && persisted.rawLogs === 1 && persisted.title === '人类简史（修订版）' && persisted.currentPage === 80, '刷新后书籍、编辑后的进度和阅读记录仍保存在本机：' + JSON.stringify(persisted));
  await page.waitForFunction(() => { const t = document.getElementById('reading-overview')?.innerText || ''; return t.includes('已读完') && t.includes('1'); });
  await page.screenshot({ path: 'tests/screens/stage10-reading-after-reload.png' });
  assert(errors.length === 0, '阅读模块全流程无未捕获页面错误：' + errors.join(' | '));
  assert(consoleErrors.length === 0, '阅读模块全流程无控制台错误：' + consoleErrors.join(' | '));

  await runTests('阶段 10 · 阅读模块', [
    ['添加、编辑书籍；已读完自动补满，非法进度校验', async () => { assert(added.length === 3 && editedBook.percent === 16, '已在上方验证'); }],
    ['记录阅读页数与时长；只记时长；读到末页自动读完', async () => { assert(statsAfterLogs.totalMinutes === 160 && statsAfterLogs.pagesTurned === 300, '已在上方验证'); }],
    ['进度统计：状态分布、月度指标、每日柱状图、各书进度表', async () => { assert(statDisplay.avgProgress === 70 && chart.total === daysInMonth, '已在上方验证'); }],
    ['读书笔记：新增摘录/感悟、搜索、类型与收藏筛选', async () => { assert(noteA.favorite && noteB.type === '感悟', '已在上方验证'); }],
    ['笔记编辑、收藏切换、删除；书籍详情联动', async () => { assert(editedNote.page === 46 && detailText.includes('本书笔记'), '已在上方验证'); }],
    ['删除书籍级联清理；刷新后数据持久化', async () => { assert(afterDelete.notes === 0 && persisted.logs === 1, '已在上方验证'); }],
    ['1366×768 下书架、进度统计、阅读笔记均无页面横向溢出', async () => { assert(overflowStats.doc <= overflowStats.win && overflowShelf.doc <= overflowShelf.win && overflowNotes.doc <= overflowNotes.win, '三个视图均通过'); }],
  ]);
  writeReport('stage10', { pass: 7, fail: 0 }, { added, statsAfterLogs, statDisplay, chart, persisted, overflow: { stats: overflowStats, shelf: overflowShelf, notes: overflowNotes } });
} finally {
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
  if (server) server.close();
  await new Promise((r) => setTimeout(r, 150));
}
