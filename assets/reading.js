/* 公司工作台 · 阅读模块：书架、阅读进度、阅读统计与读书笔记 */
'use strict';

const READING_STATUSES = ['想读', '在读', '已读完', '搁置'];
const READING_NOTE_TYPES = ['摘录', '感悟', '书评'];
const READING_CATEGORY_SUGGESTIONS = ['文学', '商业', '历史', '心理', '成长', '技术', '科普', '艺术', '其他'];

function defaultReadingUi() {
  return {
    tab: 'shelf',
    search: '',
    status: 'all',
    sort: 'updated',
    noteSearch: '',
    noteBook: 'all',
    noteType: 'all',
    noteFavOnly: false,
    statsMonth: currentMonth(),
  };
}

function resetReadingUi() {
  ui.reading = defaultReadingUi();
}

/* ---------------- 数据访问与计算 ---------------- */
function readingStore() {
  if (!state.reading || typeof state.reading !== 'object') state.reading = {};
  const store = state.reading;
  if (!Array.isArray(store.books)) store.books = [];
  if (!Array.isArray(store.notes)) store.notes = [];
  if (!Array.isArray(store.logs)) store.logs = [];
  return store;
}
function getReadingBook(id) { return readingStore().books.find((b) => b.id === id) || null; }
function getReadingLog(id) { return readingStore().logs.find((l) => l.id === id) || null; }
function getReadingNote(id) { return readingStore().notes.find((n) => n.id === id) || null; }
function readingLogsForBook(bookId) {
  return readingStore().logs.filter((l) => l.bookId === bookId).sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}
function readingNotesForBook(bookId) {
  return readingStore().notes.filter((n) => n.bookId === bookId).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}
function readingBookProgress(book) {
  const total = Math.max(0, Math.round(Number(book?.totalPages) || 0));
  let current = Math.max(0, Math.round(Number(book?.currentPage) || 0));
  if (total > 0) current = clamp(current, 0, total);
  if (book?.status === '已读完' && total > 0) current = total;
  let percent = 0;
  if (book?.status === '已读完') percent = 100;
  else if (total > 0) percent = clamp(Math.round(current / total * 100), 0, 100);
  return { total, current, percent, left: total > 0 ? Math.max(0, total - current) : 0 };
}
function readingBookMinutes(bookId) {
  return readingStore().logs.filter((l) => l.bookId === bookId).reduce((sum, l) => sum + Math.max(0, Math.round(Number(l.minutes) || 0)), 0);
}
function readingBookTone(title) {
  let hash = 0;
  for (const ch of String(title || '读')) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return hash % 6;
}
function readingISOToDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : dateStr(d);
}
function isReadingDate(value) {
  const s = String(value || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && dateStr(parseDate(s)) === s;
}
function fmtReadingDuration(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60), rest = m % 60;
  return `${h} 小时${rest ? ` ${rest} 分钟` : ''}`;
}
function readingDurationParts(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return { value: String(m), unit: '分钟' };
  return { value: (m / 60).toFixed(1).replace(/\.0$/, ''), unit: '小时' };
}
function readingStatusClass(status) {
  if (status === '已读完') return 'chip-green';
  if (status === '在读') return 'chip-amber';
  if (status === '想读') return 'chip-blue';
  return 'chip-plain';
}
function readingOverallStats() {
  const store = readingStore();
  const { books, notes, logs } = store;
  const statusCounts = Object.fromEntries(READING_STATUSES.map((s) => [s, 0]));
  for (const b of books) { const s = READING_STATUSES.includes(b.status) ? b.status : '想读'; statusCounts[s]++; }
  const totalMinutes = logs.reduce((sum, l) => sum + Math.max(0, Math.round(Number(l.minutes) || 0)), 0);
  const pagesTurned = logs.reduce((sum, l) => sum + Math.max(0, Math.round(Number(l.pages) || 0)), 0);
  const activeDays = new Set(logs.map((l) => l.date).filter(Boolean)).size;
  const withPages = books.filter((b) => readingBookProgress(b).total > 0);
  const avgProgress = withPages.length ? Math.round(withPages.reduce((sum, b) => sum + readingBookProgress(b).percent, 0) / withPages.length) : 0;
  const finished = statusCounts['已读完'];
  return {
    books, notes, logs, statusCounts, totalMinutes, pagesTurned, activeDays, avgProgress, finished,
    totalBooks: books.length, readingNow: statusCounts['在读'], wishlist: statusCounts['想读'], paused: statusCounts['搁置'],
    completionRate: books.length ? Math.round(finished / books.length * 100) : 0,
    excerptCount: notes.filter((n) => n.type === '摘录').length,
    thoughtCount: notes.filter((n) => n.type === '感悟').length,
    reviewCount: notes.filter((n) => n.type === '书评').length,
  };
}

/* ---------------- 书架与笔记列表 ---------------- */
function filteredReadingBooks() {
  const q = String(ui.reading.search || '').trim().toLowerCase();
  const list = readingStore().books.filter((b) => {
    if (ui.reading.status !== 'all' && b.status !== ui.reading.status) return false;
    if (!q) return true;
    return [b.title, b.author, b.category, b.description].some((v) => String(v || '').toLowerCase().includes(q));
  });
  if (ui.reading.sort === 'progress') return list.sort((a, b) => readingBookProgress(b).percent - readingBookProgress(a).percent || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  if (ui.reading.sort === 'title') return list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN'));
  return list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}
function filteredReadingNotes() {
  const q = String(ui.reading.noteSearch || '').trim().toLowerCase();
  return readingStore().notes.filter((n) => {
    if (ui.reading.noteBook !== 'all' && n.bookId !== ui.reading.noteBook) return false;
    if (ui.reading.noteType !== 'all' && n.type !== ui.reading.noteType) return false;
    if (ui.reading.noteFavOnly && !n.favorite) return false;
    if (!q) return true;
    const book = getReadingBook(n.bookId);
    return [n.content, n.chapter, n.type, book?.title, book?.author].some((v) => String(v || '').toLowerCase().includes(q));
  }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}
function readingCoverHtml(book, large = false) {
  if (book.coverFileId) return `<div class="reading-cover has-image${large ? ' is-large' : ''}"><img data-file="${esc(book.coverFileId)}" alt="${esc(book.title)} 的封面"></div>`;
  return `<div class="reading-cover reading-cover-gen tone-${readingBookTone(book.title)}${large ? ' is-large' : ''}" aria-hidden="true"><span class="rc-top"><span>READING</span>${icon('bookmark')}</span><strong class="rc-title">${esc(truncate(book.title || '未命名', large ? 26 : 18))}</strong><span class="rc-author">${esc(truncate(book.author || '未署名', large ? 24 : 16))}</span></div>`;
}
function readingBookCardHtml(book) {
  const p = readingBookProgress(book);
  const notesCount = readingStore().notes.filter((n) => n.bookId === book.id).length;
  const minutes = readingBookMinutes(book.id);
  return `<article class="reading-book-card" data-book-id="${esc(book.id)}">
    <button type="button" class="reading-cover-btn" data-action="read-open-book" data-id="${esc(book.id)}" aria-label="查看《${esc(book.title)}》详情">${readingCoverHtml(book)}</button>
    <div class="reading-book-info">
      <div class="reading-book-top"><span class="chip ${readingStatusClass(book.status)}">${esc(book.status || '想读')}</span>${book.category ? `<span class="reading-book-category">${esc(book.category)}</span>` : ''}</div>
      <button type="button" class="link-btn reading-book-title" data-action="read-open-book" data-id="${esc(book.id)}" title="${esc(book.title)}">${esc(book.title)}</button>
      <div class="reading-book-author">${esc(book.author || '作者未填写')}</div>
      <div class="reading-book-progress">
        <div class="reading-book-progress-label"><span>${p.total ? `${p.current} / ${p.total} 页` : (p.current ? `读到第 ${p.current} 页` : '尚未开始阅读')}</span><strong>${p.percent}%</strong></div>
        <span class="reading-progressbar"><i style="width:${p.percent}%"></i></span>
      </div>
      <div class="reading-book-meta"><span>${icon('edit')}${notesCount} 条笔记</span><span>${icon('clock')}${minutes ? fmtReadingDuration(minutes) : '暂无记录'}</span></div>
      <div class="reading-book-actions">
        <button type="button" class="btn btn-soft btn-sm" data-action="read-add-log" data-book-id="${esc(book.id)}">${icon('plus')}记进度</button>
        <button type="button" class="btn btn-secondary btn-sm" data-action="read-new-note" data-book-id="${esc(book.id)}">${icon('edit')}笔记</button>
      </div>
    </div>
  </article>`;
}
function readingShelfListHtml() {
  const list = filteredReadingBooks();
  if (list.length) return list.map(readingBookCardHtml).join('');
  const hasBooks = readingStore().books.length > 0;
  if (!hasBooks) return `<div class="reading-list-empty">${showEmpty('bookmark', '书架还是空的', '把想读的书添进来，设定总页数，之后每读一次就记一笔进度。', `<button type="button" class="btn btn-primary btn-sm" data-action="read-new-book">${icon('plus')}添加第一本书</button>`)}</div>`;
  return `<div class="reading-list-empty">${showEmpty('search', '没有符合条件的书', '换一个关键词，或者切换阅读状态和排序方式再试。', `<button type="button" class="btn btn-soft btn-sm" data-action="read-clear-shelf-filters">清除筛选</button>`)}</div>`;
}
function readingNoteCardHtml(note) {
  const book = getReadingBook(note.bookId);
  const meta = note.type === '摘录' ? { cls: 'excerpt', icon: 'quote' } : note.type === '书评' ? { cls: 'review', icon: 'star' } : { cls: 'thought', icon: 'edit' };
  const metaBits = [];
  if (note.page) metaBits.push(`第 ${note.page} 页`);
  if (note.chapter) metaBits.push(note.chapter);
  return `<article class="reading-note-card note-${meta.cls}" data-note-id="${esc(note.id)}">
    <div class="reading-note-head">
      <span class="reading-note-type note-${meta.cls}">${icon(meta.icon)}${esc(note.type || '摘录')}</span>
      <button type="button" class="link-btn reading-note-book" data-action="read-open-book" data-id="${esc(note.bookId || '')}" ${book ? '' : 'disabled'}>${esc(book?.title || '已删除的书籍')}</button>
      <span class="spacer"></span>
      <button type="button" class="icon-btn ${note.favorite ? 'is-starred' : ''}" data-action="read-toggle-note-fav" data-id="${esc(note.id)}" title="${note.favorite ? '取消收藏笔记' : '收藏笔记'}" aria-label="${note.favorite ? '取消收藏笔记' : '收藏笔记'}">${icon('star')}</button>
    </div>
    <div class="reading-note-content">${esc(note.content || '')}</div>
    <div class="reading-note-foot">
      <span class="reading-note-meta">${metaBits.length ? esc(metaBits.join(' · ')) : '未标注页码'}</span>
      <span class="spacer"></span>
      <span class="reading-note-date">${esc(fmtDateShort(readingISOToDate(note.createdAt)))}</span>
      <button type="button" class="icon-btn" data-action="read-edit-note" data-id="${esc(note.id)}" title="编辑笔记" aria-label="编辑笔记">${icon('edit')}</button>
      <button type="button" class="icon-btn is-danger" data-action="read-delete-note" data-id="${esc(note.id)}" title="删除笔记" aria-label="删除笔记">${icon('trash')}</button>
    </div>
  </article>`;
}
function readingNoteListHtml() {
  const list = filteredReadingNotes();
  if (list.length) return list.map(readingNoteCardHtml).join('');
  const hasNotes = readingStore().notes.length > 0;
  if (!hasNotes) return `<div class="reading-list-empty">${showEmpty('edit', '还没有读书笔记', '读到打动你的句子，或者有了一个新想法，就把它留在这里。', readingStore().books.length ? `<button type="button" class="btn btn-primary btn-sm" data-action="read-new-note">${icon('plus')}写第一条笔记</button>` : `<button type="button" class="btn btn-primary btn-sm" data-action="read-new-book">${icon('plus')}先添加一本书</button>`)}</div>`;
  return `<div class="reading-list-empty">${showEmpty('search', '没有找到匹配的笔记', '换一个关键词，或者清除书籍、类型、收藏筛选。', `<button type="button" class="btn btn-soft btn-sm" data-action="read-clear-note-filters">清除筛选</button>`)}</div>`;
}
function refreshReadingResults() {
  if (!currentRoute || currentRoute.page !== 'reading') return;
  const area = document.getElementById('reading-list');
  if (!area) return;
  if (ui.reading.tab === 'shelf') {
    area.innerHTML = readingShelfListHtml(); hydrateFiles(area);
    const count = document.getElementById('reading-book-count'); if (count) count.textContent = String(filteredReadingBooks().length);
  } else if (ui.reading.tab === 'notes') {
    area.innerHTML = readingNoteListHtml(); hydrateFiles(area);
    const count = document.getElementById('reading-note-count'); if (count) count.textContent = String(filteredReadingNotes().length);
  }
}

/* ---------------- 阅读页面 ---------------- */
function readingOverviewHtml() {
  const s = readingOverallStats();
  const dur = readingDurationParts(s.totalMinutes);
  return `<div class="reading-overview" id="reading-overview">
    <div class="reading-ov-card"><span class="stat-ico amber">${icon('bookmark')}</span><div class="reading-ov-main"><div class="reading-ov-label">在读书籍</div><div class="reading-ov-value" id="reading-ov-reading">${s.readingNow}<small>本</small></div><div class="reading-ov-foot">想读 ${s.wishlist} 本 · 搁置 ${s.paused} 本</div></div></div>
    <div class="reading-ov-card"><span class="stat-ico">${icon('check')}</span><div class="reading-ov-main"><div class="reading-ov-label">已读完</div><div class="reading-ov-value" id="reading-ov-finished">${s.finished}<small>本</small></div><div class="reading-ov-foot">读完率 ${s.completionRate}% · 共 ${s.totalBooks} 本</div></div></div>
    <div class="reading-ov-card"><span class="stat-ico blue">${icon('clock')}</span><div class="reading-ov-main"><div class="reading-ov-label">累计阅读</div><div class="reading-ov-value" id="reading-ov-duration">${dur.value}<small>${dur.unit}</small></div><div class="reading-ov-foot">累计翻页 ${s.pagesTurned} 页 · ${s.logs.length} 条记录</div></div></div>
    <div class="reading-ov-card"><span class="stat-ico purple">${icon('edit')}</span><div class="reading-ov-main"><div class="reading-ov-label">读书笔记</div><div class="reading-ov-value" id="reading-ov-notes">${s.notes.length}<small>条</small></div><div class="reading-ov-foot">摘录 ${s.excerptCount} · 感悟 ${s.thoughtCount} · 书评 ${s.reviewCount}</div></div></div>
  </div>`;
}
function readingTabsHtml() {
  const s = readingOverallStats();
  const tab = (id, label, count) => `<button type="button" class="tab ${ui.reading.tab === id ? 'active' : ''}" role="tab" aria-selected="${ui.reading.tab === id}" data-action="read-tab" data-value="${id}">${label}${count == null ? '' : `<span class="reading-tab-count">${count}</span>`}</button>`;
  return `<div class="tabs" role="tablist" aria-label="阅读模块视图">${tab('shelf', '我的书架', s.totalBooks)}${tab('stats', '进度统计', null)}${tab('notes', '阅读笔记', s.notes.length)}</div>`;
}
function readingShelfHtml() {
  return `<section class="card card-pad reading-shelf-card">
    <div class="toolbar reading-toolbar">
      <div class="search-box">${icon('search')}<input class="input" id="reading-search" type="search" placeholder="搜索书名、作者、分类…" value="${esc(ui.reading.search)}" autocomplete="off" aria-label="搜索书架"></div>
      <select class="input" id="reading-status-filter" aria-label="按阅读状态筛选"><option value="all">全部状态</option>${READING_STATUSES.map((x) => `<option value="${x}" ${ui.reading.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <select class="input" id="reading-sort" aria-label="书架排序"><option value="updated" ${ui.reading.sort === 'updated' ? 'selected' : ''}>最近更新</option><option value="progress" ${ui.reading.sort === 'progress' ? 'selected' : ''}>进度最高</option><option value="title" ${ui.reading.sort === 'title' ? 'selected' : ''}>按书名</option></select>
      <span class="spacer"></span><span class="table-summary">显示 <strong id="reading-book-count">${filteredReadingBooks().length}</strong> 本</span>
    </div>
    <div class="reading-books-grid" id="reading-list">${readingShelfListHtml()}</div>
  </section>`;
}
function normalizeReadingMonth(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || '')) ? String(value) : currentMonth();
}
function readingMonthStatsHtml(month) {
  const store = readingStore();
  const logs = store.logs.filter((l) => String(l.date || '').startsWith(month));
  const minutes = logs.reduce((sum, l) => sum + Math.max(0, Math.round(Number(l.minutes) || 0)), 0);
  const pages = logs.reduce((sum, l) => sum + Math.max(0, Math.round(Number(l.pages) || 0)), 0);
  const finished = store.books.filter((b) => String(b.finishedAt || '').startsWith(month)).length;
  const activeDays = new Set(logs.map((l) => l.date).filter(Boolean)).size;
  const notes = store.notes.filter((n) => String(readingISOToDate(n.createdAt)).startsWith(month)).length;
  const [year, mon] = month.split('-').map(Number);
  const days = new Date(year, mon, 0).getDate();
  const dayMinutes = Array(days + 1).fill(0), dayPages = Array(days + 1).fill(0);
  for (const l of logs) {
    const day = Number(String(l.date || '').slice(8, 10));
    if (day >= 1 && day <= days) {
      dayMinutes[day] += Math.max(0, Math.round(Number(l.minutes) || 0));
      dayPages[day] += Math.max(0, Math.round(Number(l.pages) || 0));
    }
  }
  const useMinutes = minutes > 0;
  const values = useMinutes ? dayMinutes : dayPages;
  const peak = Math.max(0, ...values.slice(1));
  const maxVal = Math.max(1, peak);
  const metricName = useMinutes ? '阅读时长' : '阅读页数';
  const bars = Array.from({ length: days }, (_, i) => {
    const day = i + 1, value = values[day];
    const height = value > 0 ? Math.max(8, Math.round(value / maxVal * 100)) : 0;
    const tip = `${mon}月${day}日：${fmtReadingDuration(dayMinutes[day])}，${dayPages[day]} 页`;
    const showLabel = day === 1 || day === days || (day % 5 === 0 && days - day >= 3);
    return `<div class="reading-chart-col${value > 0 ? ' has-data' : ''}" title="${esc(tip)}"><div class="reading-chart-bar-wrap"><i style="height:${height}%"></i></div><span class="reading-chart-day">${showLabel ? day : ''}</span></div>`;
  }).join('');
  const metric = (value, unit, label) => `<div class="reading-month-metric"><strong>${value}<small>${unit}</small></strong><span>${label}</span></div>`;
  return `<div class="reading-month-stats">${metric(minutes, '分钟', '阅读时长')}${metric(pages, '页', '翻页数')}${metric(finished, '本', '读完书籍')}${metric(activeDays, '天', '阅读天数')}${metric(notes, '条', '新增笔记')}</div>
    <div class="reading-chart-head"><span>每日${metricName}</span><span class="reading-chart-peak">峰值 ${useMinutes ? fmtReadingDuration(peak) : peak + ' 页'}</span></div>
    <div class="reading-chart-scroll"><div class="reading-chart" role="img" aria-label="${esc(fmtMonthCN(month))}每日${metricName}柱状图">${bars}</div></div>
    ${logs.length ? '' : '<p class="reading-chart-tip">这个月还没有阅读记录，记一笔进度后这里会自动生成柱状图。</p>'}`;
}
function readingStatsHtml() {
  const s = readingOverallStats();
  const month = normalizeReadingMonth(ui.reading.statsMonth);
  ui.reading.statsMonth = month;
  const segs = [
    { name: '在读', cls: 'reading-seg-reading' }, { name: '已读完', cls: 'reading-seg-finished' },
    { name: '想读', cls: 'reading-seg-wishlist' }, { name: '搁置', cls: 'reading-seg-paused' },
  ];
  const dist = s.totalBooks ? `<div class="reading-dist-bar" aria-label="书架状态分布">${segs.filter((x) => s.statusCounts[x.name] > 0).map((x) => `<i class="${x.cls}" style="width:${(s.statusCounts[x.name] / s.totalBooks * 100).toFixed(2)}%" title="${x.name} ${s.statusCounts[x.name]} 本"></i>`).join('')}</div>
    <div class="reading-dist-legend">${segs.map((x) => `<div><span class="reading-dist-dot ${x.cls}"></span><span>${x.name}</span><strong data-reading-status-count="${x.name}">${s.statusCounts[x.name]}</strong><small>本</small></div>`).join('')}</div>` : `<div class="reading-stats-empty">${showEmpty('bookmark', '还没有可统计的书籍', '添加书籍并记录阅读后，这里会显示阅读概览。')}</div>`;
  const order = { '在读': 0, '搁置': 1, '想读': 2, '已读完': 3 };
  const sortedBooks = [...s.books].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const rows = sortedBooks.map((b) => {
    const p = readingBookProgress(b), logs = readingLogsForBook(b.id), minutes = logs.reduce((sum, l) => sum + Math.max(0, Math.round(Number(l.minutes) || 0)), 0);
    const notesCount = s.notes.filter((n) => n.bookId === b.id).length;
    const lastRead = logs[0]?.date || '';
    const miniCover = b.coverFileId ? `<span class="reading-mini-cover has-image"><img data-file="${esc(b.coverFileId)}" alt=""></span>` : `<span class="reading-mini-cover tone-${readingBookTone(b.title)}">${esc(firstChar(b.title))}</span>`;
    return `<tr data-book-id="${esc(b.id)}">
      <td><button type="button" class="reading-row-book" data-action="read-open-book" data-id="${esc(b.id)}">${miniCover}<span><strong>${esc(b.title)}</strong><small>${esc(b.author || '作者未填写')}${b.category ? ' · ' + esc(b.category) : ''}</small></span></button></td>
      <td><span class="chip ${readingStatusClass(b.status)}">${esc(b.status || '想读')}</span></td>
      <td><div class="reading-row-progress"><span class="reading-progressbar"><i style="width:${p.percent}%"></i></span><b>${p.percent}%</b><small>${p.total ? `${p.current} / ${p.total} 页` : (p.current ? `第 ${p.current} 页` : '未设置页数')}</small></div></td>
      <td class="mono-num">${minutes ? fmtReadingDuration(minutes) : '—'}</td>
      <td class="mono-num">${lastRead ? esc(fmtDateShort(lastRead, true)) : '—'}</td>
      <td class="mono-num">${notesCount} 条</td>
    </tr>`;
  }).join('');
  return `<div class="reading-stats-layout" id="reading-stats">
    <section class="card card-pad reading-stats-card">
      <div class="card-head"><div><h3>${icon('trend')}阅读概览</h3><div class="card-sub">书架状态分布与整体进度</div></div><span class="chip chip-plain">共 ${s.totalBooks} 本</span></div>
      ${dist}
      <div class="reading-highlights">
        <div><span>书架平均进度</span><strong>${s.avgProgress}<small>%</small></strong></div>
        <div><span>累计翻页</span><strong>${s.pagesTurned}<small>页</small></strong></div>
        <div><span>有阅读记录</span><strong>${s.activeDays}<small>天</small></strong></div>
      </div>
    </section>
    <section class="card card-pad reading-stats-card">
      <div class="card-head"><div><h3>${icon('calendar')}月度阅读</h3><div class="card-sub">按月份查看阅读时长与节奏</div></div><input class="input" id="reading-stats-month" type="month" value="${esc(month)}" aria-label="阅读统计月份"></div>
      ${readingMonthStatsHtml(month)}
    </section>
    <section class="card card-pad reading-stats-card reading-progress-card">
      <div class="card-head"><div><h3>${icon('list')}各书进度</h3><div class="card-sub">每本书读到哪、花了多少时间，一眼看清</div></div>${s.totalBooks ? `<span class="table-summary">读完率 <strong>${s.completionRate}%</strong></span>` : ''}</div>
      ${s.totalBooks ? `<div class="table-wrap"><table class="table reading-progress-table"><thead><tr><th>书籍</th><th>状态</th><th>阅读进度</th><th>阅读时长</th><th>最近阅读</th><th>笔记</th></tr></thead><tbody>${rows}</tbody></table></div>` : showEmpty('trend', '暂无进度数据', '添加第一本书后，这里会按书记录进度、时长和最近阅读日期。', `<button type="button" class="btn btn-primary btn-sm" data-action="read-new-book">${icon('plus')}添加书籍</button>`)}
    </section>
  </div>`;
}
function readingNotesHtml() {
  const books = readingStore().books;
  const bookOptions = `<option value="all">全部书籍</option>${books.map((b) => `<option value="${esc(b.id)}" ${ui.reading.noteBook === b.id ? 'selected' : ''}>${esc(b.title)}</option>`).join('')}`;
  return `<section class="card card-pad reading-notes-card">
    <div class="toolbar reading-toolbar">
      <div class="search-box">${icon('search')}<input class="input" id="reading-note-search" type="search" placeholder="搜索摘录、感悟、章节…" value="${esc(ui.reading.noteSearch)}" autocomplete="off" aria-label="搜索读书笔记"></div>
      <select class="input" id="reading-note-book-filter" aria-label="按书籍筛选笔记">${bookOptions}</select>
      <select class="input" id="reading-note-type-filter" aria-label="按笔记类型筛选"><option value="all">全部类型</option>${READING_NOTE_TYPES.map((x) => `<option value="${x}" ${ui.reading.noteType === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <button type="button" class="btn btn-secondary btn-sm reading-fav-filter${ui.reading.noteFavOnly ? ' is-active' : ''}" data-action="read-toggle-note-fav-filter" aria-pressed="${ui.reading.noteFavOnly}">${icon('star')}只看收藏</button>
      <span class="spacer"></span><span class="table-summary">共 <strong id="reading-note-count">${filteredReadingNotes().length}</strong> 条笔记</span>
    </div>
    <div class="reading-notes-grid" id="reading-list">${readingNoteListHtml()}</div>
  </section>`;
}
function readingPageHtml() {
  let body = '';
  if (ui.reading.tab === 'stats') body = readingStatsHtml();
  else if (ui.reading.tab === 'notes') body = readingNotesHtml();
  else { ui.reading.tab = 'shelf'; body = readingShelfHtml(); }
  return `<header class="page-head"><div><div class="page-kicker">READING</div><h1 class="page-title">阅读</h1><p class="page-sub">把想读、在读和读完的书放在书架上，记录每一次翻页与思考。</p></div><div class="page-actions"><button type="button" class="btn btn-secondary" data-action="read-add-log">${icon('clock')}记录阅读</button><button type="button" class="btn btn-primary" data-action="read-new-book">${icon('plus')}添加书籍</button></div></header>
    ${readingOverviewHtml()}
    <div class="reading-tabs-row">${readingTabsHtml()}<a class="text-link" href="#/settings">数据会随完整备份一起保存 ${icon('chev-right')}</a></div>
    ${body}`;
}

/* ---------------- 添加 / 编辑书籍 ---------------- */
function openReadingBookModal(id = null) {
  const book = id ? getReadingBook(id) : null;
  if (id && !book) { toast('书籍不存在或已删除', 'error'); return; }
  const v = book || { title: '', author: '', category: '', totalPages: '', currentPage: 0, status: '想读', startedAt: '', finishedAt: '', coverFileId: null, description: '' };
  const p = readingBookProgress(v);
  const statusOptions = READING_STATUSES.map((s) => `<option value="${s}" ${(v.status || '想读') === s ? 'selected' : ''}>${s}</option>`).join('');
  openModal(`${modalHead(book ? '编辑书籍' : '添加书籍', book ? '修改后立即保存在本机，阅读记录和笔记会保留。' : '带 * 的为必填项；总页数可以之后再补，先记下书名也可以。', { kicker: 'READING SHELF' })}
    <form data-form="reading-book" autocomplete="off" novalidate data-editing-id="${book ? esc(book.id) : ''}">
      <div class="modal-body"><div class="form-grid">
        <label class="field span-all"><span class="label">书名 *</span><input class="input" name="title" maxlength="120" value="${esc(v.title)}" required autofocus placeholder="例如：深度工作"></label>
        <label class="field"><span class="label">作者</span><input class="input" name="author" maxlength="80" value="${esc(v.author)}" placeholder="作者姓名"></label>
        <label class="field"><span class="label">分类</span><input class="input" name="category" list="reading-category-list" maxlength="30" value="${esc(v.category)}" placeholder="选择或输入，例如：成长"></label>
        <label class="field"><span class="label">总页数 <span class="hint">可选，填写后自动算进度百分比</span></span><input class="input" type="number" name="totalPages" min="1" max="100000" step="1" value="${p.total || ''}" placeholder="例如：320"></label>
        <label class="field"><span class="label">当前读到 <span class="hint">第几页</span></span><input class="input" type="number" name="currentPage" min="0" max="100000" step="1" value="${Number(v.currentPage) || 0}"></label>
        <label class="field"><span class="label">阅读状态</span><select class="input" name="status">${statusOptions}</select></label>
        <label class="field"><span class="label">封面图 <span class="hint">可选</span></span><label class="file-inline">${icon('image')}选择封面图片<input type="file" name="cover" accept="image/*"></label>${v.coverFileId ? `<div class="muted small" style="margin-top:4px">已有封面：${esc(fileName(v.coverFileId))}（重新选择会替换）</div>` : ''}</label>
        <label class="field"><span class="label">开始阅读日期</span><input class="input" type="date" name="startedAt" value="${esc(v.startedAt || '')}"></label>
        <label class="field"><span class="label">读完日期 <span class="hint">标记已读完时使用</span></span><input class="input" type="date" name="finishedAt" value="${esc(v.finishedAt || '')}"></label>
        <label class="field span-all"><span class="label">内容简介 / 想读的理由</span><textarea class="input" name="description" rows="3" maxlength="1000" placeholder="这本书讲什么，为什么想读它…">${esc(v.description || '')}</textarea></label>
        <div class="hint-banner span-all">${icon('info')}<div>当前页达到总页数时会自动标为「已读完」；标记已读完时，当前页会自动填到总页数。之后可以在书架里随时「记进度」。</div></div>
        <div class="form-error span-all"></div>
      </div>${datalistHtml('reading-category-list', READING_CATEGORY_SUGGESTIONS)}</div>
      <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}${book ? '保存修改' : '添加到书架'}</button></div>
    </form>`, 'modal-wide');
}
async function submitReadingBookForm(form) {
  const fd = new FormData(form);
  const editingId = form.dataset.editingId || null;
  const existing = editingId ? getReadingBook(editingId) : null;
  if (editingId && !existing) { toast('书籍不存在或已删除', 'error'); closeModal(); return; }
  const title = String(fd.get('title') || '').trim();
  if (!title) { setFormError(form, '请填写书名。'); form.querySelector('[name="title"]')?.focus(); return; }
  const rawTotal = String(fd.get('totalPages') || '').trim();
  const totalPages = rawTotal === '' ? 0 : Number(rawTotal);
  if (rawTotal !== '' && (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 100000)) { setFormError(form, '总页数需要是 1–100000 之间的整数，或者留空。'); return; }
  const rawCurrent = String(fd.get('currentPage') || '0').trim();
  let currentPage = rawCurrent === '' ? 0 : Number(rawCurrent);
  if (!Number.isInteger(currentPage) || currentPage < 0 || currentPage > 100000) { setFormError(form, '当前页需要是 0–100000 之间的整数。'); return; }
  if (totalPages > 0 && currentPage > totalPages) { setFormError(form, '当前页不能超过总页数。'); return; }
  let status = READING_STATUSES.includes(String(fd.get('status') || '')) ? String(fd.get('status')) : '想读';
  if (status === '已读完') { if (totalPages > 0) currentPage = totalPages; }
  else if (totalPages > 0 && currentPage >= totalPages) status = '已读完';
  else if (currentPage > 0 && status === '想读') status = '在读';
  let startedAt = String(fd.get('startedAt') || '').trim();
  let finishedAt = String(fd.get('finishedAt') || '').trim();
  if (status === '已读完') {
    if (!finishedAt) finishedAt = existing?.finishedAt || todayStr();
    if (!startedAt) startedAt = (existing?.startedAt && existing.startedAt <= finishedAt) ? existing.startedAt : finishedAt;
  } else {
    finishedAt = '';
    if (status === '在读' && !startedAt) startedAt = todayStr();
  }
  if (startedAt && finishedAt && finishedAt < startedAt) { setFormError(form, '读完日期不能早于开始阅读日期。'); return; }
  const data = {
    title, author: String(fd.get('author') || '').trim(), category: String(fd.get('category') || '').trim(),
    totalPages, currentPage, status, startedAt, finishedAt,
    description: String(fd.get('description') || '').trim(),
  };
  const target = existing || { id: uid('b'), coverFileId: null, createdAt: nowISO() };
  const oldCoverId = target.coverFileId || null;
  Object.assign(target, data, { updatedAt: nowISO() });
  const coverFile = form.querySelector('input[name="cover"]')?.files?.[0];
  if (coverFile) {
    const meta = await storeBlob(coverFile, coverFile.name || `${title} 封面`);
    target.coverFileId = meta.id;
  }
  if (!existing) readingStore().books.push(target);
  if (coverFile && oldCoverId) await deleteFile(oldCoverId);
  await saveState(); closeModal(); render(); toast(existing ? '书籍信息已更新' : '已添加到书架');
}
async function deleteReadingBookById(id) {
  const book = getReadingBook(id); if (!book) return;
  const notesCount = readingNotesForBook(id).length, logsCount = readingLogsForBook(id).length;
  showConfirm('删除书籍', `确认从书架删除《${book.title}》吗？\n\n这本书的 ${notesCount} 条笔记和 ${logsCount} 条阅读记录也会一并删除${book.coverFileId ? '，上传的封面图也会移除' : ''}。删除后不能撤销。`, async () => {
    const store = readingStore();
    store.books = store.books.filter((b) => b.id !== id);
    store.notes = store.notes.filter((n) => n.bookId !== id);
    store.logs = store.logs.filter((l) => l.bookId !== id);
    if (ui.reading.noteBook === id) ui.reading.noteBook = 'all';
    if (book.coverFileId) await deleteFile(book.coverFileId);
    await saveState(); closeModal(); render(); toast('书籍及关联笔记、阅读记录已删除');
  }, { danger: true, confirmLabel: '删除书籍' });
}

/* ---------------- 书籍详情 ---------------- */
function readingLogRowHtml(log) {
  return `<div class="reading-log-row" data-log-id="${esc(log.id)}">
    <div class="reading-log-date"><b>${esc(fmtDateShort(log.date, true))}</b><small>${esc(log.date || '')}</small></div>
    <div class="reading-log-main"><div class="reading-log-line"><span>第 ${Number(log.fromPage) || 0} → ${Number(log.toPage) || 0} 页</span>${Number(log.pages) > 0 ? `<span class="chip chip-green">+${Number(log.pages)} 页</span>` : ''}<span class="reading-log-time">${icon('clock')}${esc(fmtReadingDuration(log.minutes))}</span></div>${log.note ? `<div class="reading-log-note">${esc(log.note)}</div>` : ''}</div>
    <div class="reading-log-actions"><button type="button" class="icon-btn" data-action="read-edit-log" data-id="${esc(log.id)}" title="编辑阅读记录" aria-label="编辑阅读记录">${icon('edit')}</button><button type="button" class="icon-btn is-danger" data-action="read-delete-log" data-id="${esc(log.id)}" title="删除阅读记录" aria-label="删除阅读记录">${icon('trash')}</button></div>
  </div>`;
}
function readingMiniNoteHtml(note) {
  const meta = note.type === '摘录' ? { cls: 'excerpt', icon: 'quote' } : note.type === '书评' ? { cls: 'review', icon: 'star' } : { cls: 'thought', icon: 'edit' };
  const bits = [note.type || '摘录']; if (note.page) bits.push(`第 ${note.page} 页`); if (note.chapter) bits.push(note.chapter);
  return `<div class="reading-mini-note note-${meta.cls}">
    <div class="reading-mini-note-head"><span class="reading-note-type note-${meta.cls}">${icon(meta.icon)}${esc(note.type || '摘录')}</span><span class="reading-note-meta">${esc(bits.slice(1).join(' · '))}</span><span class="spacer"></span><button type="button" class="icon-btn ${note.favorite ? 'is-starred' : ''}" data-action="read-toggle-note-fav" data-id="${esc(note.id)}" title="${note.favorite ? '取消收藏笔记' : '收藏笔记'}" aria-label="${note.favorite ? '取消收藏笔记' : '收藏笔记'}">${icon('star')}</button></div>
    <div class="reading-mini-note-content">${esc(note.content || '')}</div>
    <div class="reading-note-foot"><span class="reading-note-date">${esc(fmtDateShort(readingISOToDate(note.createdAt)))}</span><span class="spacer"></span><button type="button" class="icon-btn" data-action="read-edit-note" data-id="${esc(note.id)}" title="编辑笔记" aria-label="编辑笔记">${icon('edit')}</button><button type="button" class="icon-btn is-danger" data-action="read-delete-note" data-id="${esc(note.id)}" title="删除笔记" aria-label="删除笔记">${icon('trash')}</button></div>
  </div>`;
}
function openReadingBookDetail(id) {
  const book = getReadingBook(id);
  if (!book) { toast('书籍不存在或已删除', 'error'); return; }
  const p = readingBookProgress(book), logs = readingLogsForBook(id), notes = readingNotesForBook(id);
  const minutes = logs.reduce((sum, l) => sum + Math.max(0, Math.round(Number(l.minutes) || 0)), 0);
  const facts = [
    `<span>${icon('calendar')}开始：${esc(book.startedAt ? fmtDateShort(book.startedAt, true) : '未记录')}</span>`,
    `<span>${icon('check')}${book.status === '已读完' && book.finishedAt ? `读完：${esc(fmtDateShort(book.finishedAt, true))}` : '读完：尚未完成'}</span>`,
    `<span>${icon('clock')}累计阅读：${esc(minutes ? fmtReadingDuration(minutes) : '暂无记录')}</span>`,
    `<span>${icon('edit')}笔记：${notes.length} 条</span>`,
  ].join('');
  openModal(`${modalHead(book.title, `${esc(book.author || '作者未填写')}${book.category ? ' · ' + esc(book.category) : ''}`, { kicker: 'BOOK DETAILS' })}
    <div class="modal-body"><div class="reading-detail">
      <div class="reading-detail-top">
        <div class="reading-detail-cover">${readingCoverHtml(book, true)}</div>
        <div class="reading-detail-main">
          <div class="reading-detail-tags"><span class="chip ${readingStatusClass(book.status)}">${esc(book.status || '想读')}</span>${book.category ? `<span class="chip chip-plain">${esc(book.category)}</span>` : ''}</div>
          <div class="reading-detail-progress"><div><span>阅读进度</span><strong>${p.percent}<small>%</small></strong></div><span class="reading-progressbar"><i style="width:${p.percent}%"></i></span><div class="reading-detail-pages"><span>${p.total ? `已读 ${p.current} 页 / 共 ${p.total} 页` : (p.current ? `读到第 ${p.current} 页` : '还没有开始阅读')}</span><span>${p.total && book.status !== '已读完' ? `还剩 ${p.left} 页` : ''}</span></div></div>
          <div class="reading-detail-facts">${facts}</div>
          ${book.description ? `<p class="reading-detail-desc">${esc(book.description)}</p>` : ''}
          <div class="reading-detail-actions"><button type="button" class="btn btn-primary btn-sm" data-action="read-add-log" data-book-id="${esc(book.id)}">${icon('plus')}更新进度 / 记阅读</button><button type="button" class="btn btn-secondary btn-sm" data-action="read-new-note" data-book-id="${esc(book.id)}">${icon('edit')}写笔记</button></div>
        </div>
      </div>
      <div class="reading-detail-cols">
        <section class="reading-detail-section"><h3>${icon('clock')}阅读记录 <small>${logs.length}</small></h3><div class="reading-log-list">${logs.length ? logs.map(readingLogRowHtml).join('') : '<p class="reading-section-empty">还没有阅读记录，点「更新进度 / 记阅读」记下第一次翻页。</p>'}</div></section>
        <section class="reading-detail-section"><h3>${icon('edit')}本书笔记 <small>${notes.length}</small></h3><div class="reading-mini-notes">${notes.length ? notes.map(readingMiniNoteHtml).join('') : '<p class="reading-section-empty">还没有这本书的笔记，写下第一句摘录或感悟吧。</p>'}</div></section>
      </div>
    </div></div>
    <div class="modal-foot"><button type="button" class="btn btn-outline-danger btn-sm" data-action="read-delete-book" data-id="${esc(book.id)}">${icon('trash')}删除书籍</button><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="read-edit-book" data-id="${esc(book.id)}">${icon('edit')}编辑书籍</button><button type="button" class="btn btn-primary" data-action="close-modal">关闭</button></div>`, 'modal-wide', { kind: 'reading-book-detail' });
}

/* ---------------- 记录阅读进度 ---------------- */
function syncReadingLogBook(select) {
  const form = select?.closest('form'); if (!form || form.dataset.editingId) return;
  const book = getReadingBook(select.value);
  const fromInput = form.querySelector('[name="fromPage"]');
  if (fromInput && book) fromInput.value = String(readingBookProgress(book).current);
  const hint = form.querySelector('[data-reading-log-hint]');
  if (hint) hint.textContent = !book ? '' : readingBookProgress(book).total ? `当前读到第 ${readingBookProgress(book).current} 页，共 ${readingBookProgress(book).total} 页。` : `当前读到第 ${readingBookProgress(book).current} 页。`;
}
function openReadingLogModal(bookId = null, logId = null) {
  const log = logId ? getReadingLog(logId) : null;
  if (logId && !log) { toast('阅读记录不存在或已删除', 'error'); return; }
  const books = readingStore().books;
  if (!books.length) { toast('请先添加一本书，再记录阅读。', 'error'); openReadingBookModal(); return; }
  const book = (log && getReadingBook(log.bookId)) || (bookId && getReadingBook(bookId)) || books.find((b) => b.status === '在读') || books[0];
  if (!book) { toast('未找到对应书籍', 'error'); return; }
  const p = readingBookProgress(book);
  const v = log || { bookId: book.id, date: todayStr(), fromPage: p.current, toPage: '', minutes: '', note: '' };
  const bookOptions = books.map((b) => `<option value="${esc(b.id)}" ${b.id === v.bookId ? 'selected' : ''}>${esc(b.title)}（${esc(b.status || '想读')}）</option>`).join('');
  openModal(`${modalHead(log ? '编辑阅读记录' : '记录阅读', log ? '修改后会重新计算对应书籍的阅读进度。' : '填下读到的页数和时长，书籍进度与统计会自动更新。', { kicker: 'READING LOG' })}
    <form data-form="reading-log" autocomplete="off" novalidate data-editing-id="${log ? esc(log.id) : ''}">
      <div class="modal-body"><div class="form-grid">
        <label class="field span-all"><span class="label">书籍 *</span><select class="input" name="bookId" required>${bookOptions}</select><span class="hint" data-reading-log-hint>${p.total ? `当前读到第 ${p.current} 页，共 ${p.total} 页。` : `当前读到第 ${p.current} 页。`}</span></label>
        <label class="field"><span class="label">阅读日期 *</span><input class="input" type="date" name="date" value="${esc(v.date || todayStr())}" required></label>
        <label class="field"><span class="label">阅读时长 <span class="hint">分钟，可留空</span></span><input class="input" type="number" name="minutes" min="0" max="1440" step="1" value="${esc(v.minutes ?? '')}" placeholder="例如：30"></label>
        <label class="field"><span class="label">开始页 <span class="hint">上次停在第几页</span></span><input class="input" type="number" name="fromPage" min="0" step="1" value="${esc(v.fromPage ?? p.current)}" required></label>
        <label class="field"><span class="label">结束页 <span class="hint">读到第几页</span></span><input class="input" type="number" name="toPage" min="0" step="1" value="${esc(v.toPage ?? '')}" placeholder="例如：42"></label>
        <label class="field span-all"><span class="label">这次阅读的小记 <span class="hint">可选</span></span><textarea class="input" name="note" rows="2" maxlength="500" placeholder="读到了什么，状态如何…">${esc(v.note || '')}</textarea></label>
        <div class="hint-banner span-all">${icon('info')}<div>书籍进度会前进到「结束页」，达到总页数时自动标记为已读完；只填阅读时长也可以记录，页数会记为 0。已有进度不会因为记录较早的日期或删除旧记录而后退。</div></div>
        <div class="form-error span-all"></div>
      </div></div>
      <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}${log ? '保存修改' : '保存阅读记录'}</button></div>
    </form>`);
  const select = modalEl().querySelector('select[name="bookId"]');
  if (select) select.addEventListener('change', () => syncReadingLogBook(select));
}
async function submitReadingLogForm(form) {
  const fd = new FormData(form);
  const editingId = form.dataset.editingId || null;
  const existing = editingId ? getReadingLog(editingId) : null;
  if (editingId && !existing) { toast('阅读记录不存在或已删除', 'error'); closeModal(); return; }
  const book = getReadingBook(String(fd.get('bookId') || ''));
  if (!book) { setFormError(form, '请选择一本存在于书架里的书。'); return; }
  const date = String(fd.get('date') || '').trim();
  if (!isReadingDate(date)) { setFormError(form, '请选择有效的阅读日期。'); return; }
  const rawFrom = String(fd.get('fromPage') || '').trim();
  const fromPage = rawFrom === '' ? readingBookProgress(book).current : Number(rawFrom);
  if (!Number.isInteger(fromPage) || fromPage < 0 || fromPage > 100000) { setFormError(form, '开始页需要是 0 及以上的整数。'); return; }
  const rawTo = String(fd.get('toPage') || '').trim();
  const toPage = rawTo === '' ? fromPage : Number(rawTo);
  if (!Number.isInteger(toPage) || toPage < 0 || toPage > 100000) { setFormError(form, '结束页需要是 0 及以上的整数。'); return; }
  if (toPage < fromPage) { setFormError(form, '结束页不能小于开始页。'); return; }
  const p = readingBookProgress(book);
  if (p.total > 0 && (fromPage > p.total || toPage > p.total)) { setFormError(form, `页数不能超过这本书的总页数（${p.total} 页）。`); return; }
  const rawMinutes = String(fd.get('minutes') || '').trim();
  const minutes = rawMinutes === '' ? 0 : Number(rawMinutes);
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) { setFormError(form, '阅读时长需要是 0–1440 之间的整数分钟。'); return; }
  const pages = toPage - fromPage;
  if (pages === 0 && minutes === 0) { setFormError(form, '请填写读到的新页数或阅读时长，至少记录一项。'); return; }
  const data = { bookId: book.id, date, fromPage, toPage, pages, minutes, note: String(fd.get('note') || '').trim() };
  if (existing) Object.assign(existing, data, { updatedAt: nowISO() });
  else readingStore().logs.push({ id: uid('rl'), ...data, createdAt: nowISO() });
  const beforeProgress = p.current;
  let bookChanged = false;
  const targetPage = p.total > 0 ? Math.min(p.total, toPage) : toPage;
  if (targetPage > beforeProgress) { book.currentPage = targetPage; bookChanged = true; }
  else if (toPage > (Number(book.currentPage) || 0)) { book.currentPage = targetPage; bookChanged = true; }
  if (minutes > 0 && book.status === '想读') { book.status = '在读'; if (!book.startedAt) book.startedAt = date; bookChanged = true; }
  if ((Number(book.currentPage) || 0) > 0 && book.status === '想读') { book.status = '在读'; if (!book.startedAt) book.startedAt = date; bookChanged = true; }
  if (book.status === '搁置' && targetPage > beforeProgress) { book.status = '在读'; if (!book.startedAt) book.startedAt = date; bookChanged = true; }
  let newlyFinished = false;
  if (p.total > 0 && (Number(book.currentPage) || 0) >= p.total) {
    if (book.status !== '已读完') { book.status = '已读完'; newlyFinished = true; }
    if (!book.finishedAt) book.finishedAt = date;
    if (!book.startedAt) book.startedAt = date;
    bookChanged = true;
  }
  if (bookChanged) book.updatedAt = nowISO();
  await saveState(); closeModal(); render();
  toast(newlyFinished ? `太棒了，《${book.title}》已读完！` : existing ? '阅读记录已更新' : pages > 0 ? `已记录 +${pages} 页${minutes ? `，阅读 ${fmtReadingDuration(minutes)}` : ''}` : `已记录阅读 ${fmtReadingDuration(minutes)}`);
}
async function deleteReadingLogById(id) {
  const log = getReadingLog(id); if (!log) return;
  const book = getReadingBook(log.bookId);
  showConfirm('删除阅读记录', `确认删除 ${log.date || ''} 的这条阅读记录吗？\n\n累计阅读时长和翻页数会重新统计；书架上的当前进度不会回退，如需调整请编辑书籍。`, async () => {
    const store = readingStore(); store.logs = store.logs.filter((l) => l.id !== id);
    await saveState(); closeModal(); render(); toast('阅读记录已删除');
  }, { danger: true, confirmLabel: '删除记录' });
}

/* ---------------- 读书笔记 ---------------- */
function openReadingNoteModal(bookId = null, noteId = null) {
  const note = noteId ? getReadingNote(noteId) : null;
  if (noteId && !note) { toast('笔记不存在或已删除', 'error'); return; }
  const books = readingStore().books;
  if (!books.length) { toast('请先添加一本书，再写读书笔记。', 'error'); openReadingBookModal(); return; }
  const preferred = (note && getReadingBook(note.bookId)) || (bookId && getReadingBook(bookId)) || books.find((b) => b.status === '在读') || books[0];
  if (!preferred) { toast('未找到对应书籍', 'error'); return; }
  const v = note || { bookId: preferred.id, type: '摘录', page: '', chapter: '', content: '', favorite: false };
  const bookOptions = books.map((b) => `<option value="${esc(b.id)}" ${b.id === v.bookId ? 'selected' : ''}>${esc(b.title)}</option>`).join('');
  openModal(`${modalHead(note ? '编辑读书笔记' : '写读书笔记', '摘录原句、记下感悟，或者写一段书评。', { kicker: 'READING NOTES' })}
    <form data-form="reading-note" autocomplete="off" novalidate data-editing-id="${note ? esc(note.id) : ''}">
      <div class="modal-body"><div class="form-grid">
        <label class="field"><span class="label">所属书籍 *</span><select class="input" name="bookId" required>${bookOptions}</select></label>
        <label class="field"><span class="label">笔记类型</span><select class="input" name="type">${READING_NOTE_TYPES.map((t) => `<option value="${t}" ${(v.type || '摘录') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span class="label">页码 <span class="hint">可选</span></span><input class="input" type="number" name="page" min="0" step="1" value="${esc(v.page ?? '')}" placeholder="例如：45"></label>
        <label class="field"><span class="label">章节 / 位置 <span class="hint">可选</span></span><input class="input" name="chapter" maxlength="80" value="${esc(v.chapter || '')}" placeholder="例如：第二章 · 深度工作是有价值的"></label>
        <label class="field span-all"><span class="label">笔记内容 *</span><textarea class="input" name="content" rows="6" maxlength="6000" required autofocus placeholder="写下摘录的句子，或此刻的感悟…">${esc(v.content || '')}</textarea></label>
        <label class="check-row span-all"><input type="checkbox" name="favorite" ${v.favorite ? 'checked' : ''}>收藏这条笔记（在「只看收藏」里能快速找到）</label>
        <div class="form-error span-all"></div>
      </div></div>
      <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}${note ? '保存修改' : '保存笔记'}</button></div>
    </form>`);
}
async function submitReadingNoteForm(form) {
  const fd = new FormData(form);
  const editingId = form.dataset.editingId || null;
  const existing = editingId ? getReadingNote(editingId) : null;
  if (editingId && !existing) { toast('笔记不存在或已删除', 'error'); closeModal(); return; }
  const book = getReadingBook(String(fd.get('bookId') || ''));
  if (!book) { setFormError(form, '请选择一本存在于书架里的书。'); return; }
  const content = String(fd.get('content') || '').trim();
  if (!content) { setFormError(form, '请填写笔记内容。'); form.querySelector('[name="content"]')?.focus(); return; }
  const rawPage = String(fd.get('page') || '').trim();
  const page = rawPage === '' ? null : Number(rawPage);
  if (page !== null && (!Number.isInteger(page) || page < 0 || page > 100000)) { setFormError(form, '页码需要是 0 及以上的整数，或者留空。'); return; }
  const type = READING_NOTE_TYPES.includes(String(fd.get('type') || '')) ? String(fd.get('type')) : '摘录';
  const data = { bookId: book.id, type, page, chapter: String(fd.get('chapter') || '').trim(), content, favorite: fd.get('favorite') === 'on' };
  if (existing) Object.assign(existing, data, { updatedAt: nowISO() });
  else readingStore().notes.push({ id: uid('rn'), ...data, createdAt: nowISO(), updatedAt: nowISO() });
  await saveState(); closeModal(); render(); toast(existing ? '笔记已更新' : '笔记已保存');
}
async function toggleReadingNoteFavorite(id) {
  const note = getReadingNote(id); if (!note) return;
  note.favorite = !note.favorite; note.updatedAt = nowISO();
  await saveState();
  if (modalEl().open && modalEl().dataset.kind === 'reading-book-detail') openReadingBookDetail(note.bookId);
  else { render(); toast(note.favorite ? '已收藏这条笔记' : '已取消收藏'); }
}
async function deleteReadingNoteById(id) {
  const note = getReadingNote(id); if (!note) return;
  showConfirm('删除笔记', `确认删除这条${note.type || '读书'}笔记吗？删除后不能撤销。`, async () => {
    const store = readingStore(); store.notes = store.notes.filter((n) => n.id !== id);
    await saveState(); closeModal(); render(); toast('笔记已删除');
  }, { danger: true, confirmLabel: '删除笔记' });
}

/* ---------------- 事件分发 ---------------- */
async function handleReadingAction(action, target) {
  if (action === 'read-tab') { ui.reading.tab = target.dataset.value || 'shelf'; render(); return true; }
  if (action === 'read-new-book') { openReadingBookModal(); return true; }
  if (action === 'read-edit-book') { openReadingBookModal(target.dataset.id); return true; }
  if (action === 'read-delete-book') { await deleteReadingBookById(target.dataset.id); return true; }
  if (action === 'read-open-book') { openReadingBookDetail(target.dataset.id); return true; }
  if (action === 'read-add-log') { openReadingLogModal(target.dataset.bookId || null); return true; }
  if (action === 'read-edit-log') { openReadingLogModal(null, target.dataset.id); return true; }
  if (action === 'read-delete-log') { await deleteReadingLogById(target.dataset.id); return true; }
  if (action === 'read-new-note') { openReadingNoteModal(target.dataset.bookId || null); return true; }
  if (action === 'read-edit-note') { openReadingNoteModal(null, target.dataset.id); return true; }
  if (action === 'read-delete-note') { await deleteReadingNoteById(target.dataset.id); return true; }
  if (action === 'read-toggle-note-fav') { await toggleReadingNoteFavorite(target.dataset.id); return true; }
  if (action === 'read-toggle-note-fav-filter') { ui.reading.noteFavOnly = !ui.reading.noteFavOnly; render(); return true; }
  if (action === 'read-clear-shelf-filters') { ui.reading.search = ''; ui.reading.status = 'all'; ui.reading.sort = 'updated'; render(); return true; }
  if (action === 'read-clear-note-filters') { ui.reading.noteSearch = ''; ui.reading.noteBook = 'all'; ui.reading.noteType = 'all'; ui.reading.noteFavOnly = false; render(); return true; }
  return null;
}
async function handleReadingForm(key, form) {
  if (key === 'reading-book') { await submitReadingBookForm(form); return; }
  if (key === 'reading-log') { await submitReadingLogForm(form); return; }
  if (key === 'reading-note') { await submitReadingNoteForm(form); return; }
}

/* ---------------- 示例数据 ---------------- */
function seedReadingSamples(targetState, now, today) {
  if (!targetState.reading) targetState.reading = { books: [], notes: [], logs: [] };
  const r = targetState.reading;
  r.books.push(
    { id: 'b_demo1', title: '深度工作', author: '卡尔·纽波特', category: '成长', totalPages: 280, currentPage: 168, status: '在读', startedAt: shiftDate(today, -14), finishedAt: '', coverFileId: null, description: '在分心的时代，如何把注意力还给真正重要的事。', createdAt: now, updatedAt: now },
    { id: 'b_demo2', title: '活着', author: '余华', category: '文学', totalPages: 220, currentPage: 220, status: '已读完', startedAt: shiftDate(today, -32), finishedAt: shiftDate(today, -3), coverFileId: null, description: '读一个人在时代里如何承受苦难、守住温情。', createdAt: now, updatedAt: now },
    { id: 'b_demo3', title: '人类简史', author: '尤瓦尔·赫拉利', category: '历史', totalPages: 520, currentPage: 0, status: '想读', startedAt: '', finishedAt: '', coverFileId: null, description: '从认知革命到科技革命，重新看一遍人类走过的路。', createdAt: now, updatedAt: now },
  );
  r.logs.push(
    { id: 'rl_demo1', bookId: 'b_demo2', date: shiftDate(today, -18), fromPage: 1, toPage: 110, pages: 109, minutes: 75, note: '读到福贵一次次失去，却还是把日子过下去。', createdAt: now },
    { id: 'rl_demo2', bookId: 'b_demo1', date: shiftDate(today, -6), fromPage: 96, toPage: 132, pages: 36, minutes: 45, note: '第二章：把时间块留给最重要的工作。', createdAt: now },
    { id: 'rl_demo3', bookId: 'b_demo2', date: shiftDate(today, -4), fromPage: 110, toPage: 220, pages: 110, minutes: 80, note: '读完了。活着本身，就是活着的意义。', createdAt: now },
    { id: 'rl_demo4', bookId: 'b_demo1', date: today, fromPage: 132, toPage: 168, pages: 36, minutes: 40, note: '专注不是天赋，是每天练习的选择。', createdAt: now },
  );
  r.notes.push(
    { id: 'rn_demo1', bookId: 'b_demo1', type: '摘录', page: 45, chapter: '第二章 · 深度工作是有价值的', content: '深度工作的能力正在变得越来越稀少，而与此同时，它的价值却在不断上升。', favorite: true, createdAt: now, updatedAt: now },
    { id: 'rn_demo2', bookId: 'b_demo2', type: '感悟', page: 210, chapter: '尾声', content: '福贵没有变成英雄，他只是没有放弃生活。读完之后，反而觉得平凡的日子很珍贵。', favorite: false, createdAt: now, updatedAt: now },
    { id: 'rn_demo3', bookId: 'b_demo1', type: '书评', page: null, chapter: '', content: '不是一本教人更忙的书，而是提醒我们：把时间花在值得的事情上，并允许自己慢下来。', favorite: true, createdAt: now, updatedAt: now },
  );
}
