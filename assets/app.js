/* 公司工作台 · 应用外壳、页面路由与各业务模块 */
'use strict';

const NAV = [
  { id: 'home', label: '首页总览', icon: 'home', kicker: 'TODAY', desc: '今天最需要关注的，都在这一页。' },
  { id: 'projects', label: '项目', icon: 'folder', kicker: 'PROJECTS', desc: '从下单到安装，每个项目一页看清。' },
  { id: 'reports', label: '施工汇报', icon: 'file', kicker: 'REPORTS', desc: '用模板把每天的施工内容整理成规范的施工日志。' },
  { id: 'customers', label: '客户', icon: 'users', kicker: 'CUSTOMERS', desc: '登记、跟进和成交情况集中留存。' },
  { id: 'knowledge', label: '产品', icon: 'book', kicker: 'KNOWLEDGE', desc: '产品资料、施工做法、检测报告，一搜就有。' },
  { id: 'reading', label: '阅读', icon: 'bookmark', kicker: 'READING', desc: '把想读、在读和读完的书放在书架上，记录每一次翻页与思考。' },
  { id: 'attendance', label: '考勤打卡', icon: 'clock', kicker: 'ATTENDANCE', desc: '一页录入所有员工的上下班，月底自动汇总。' },
  { id: 'today', label: '今日施工', icon: 'camera', kicker: 'ON SITE', desc: '今天拍了什么、在哪拍的，打开就能看到。' },
  { id: 'settings', label: '数据与设置', icon: 'settings', kicker: 'DATA & SETTINGS', desc: '团队信息、选项、备份与恢复。' },
];
const NAV_MAP = Object.fromEntries(NAV.map((n) => [n.id, n]));

const ui = {
  confirmHandler: null,
  knowledge: { search: '', category: '全部', favOnly: false },
  projects: { search: '', status: '', production: '' },
  customers: { search: '', deal: '' },
  attendance: { tab: 'daily', date: todayStr(), month: currentMonth() },
  today: { project: 'all' },
  reports: { search: '', status: 'all' },
  reading: defaultReadingUi(),
  designer: null,
  kbDraft: null,
  reportPhotoContext: null,
};
let currentRoute = { page: 'home', id: null, sub: null };
let appReady = false;
let lastDayCheck = todayStr();

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '').trim();
  const [page, ...rest] = (raw || 'home').split('/');
  const route = { page, id: rest[0] || null, sub: rest[1] || null };
  if (!['home', 'projects', 'reports', 'customers', 'knowledge', 'reading', 'attendance', 'today', 'settings', 'report-edit', 'templates', 'designer'].includes(page)) return { page: 'home', id: null, sub: null };
  if (page === 'report-edit' || page === 'designer') route.id = rest.join('/') || null;
  return route;
}
function navActiveId(page) {
  if (page === 'report-edit' || page === 'templates' || page === 'designer') return 'reports';
  return page;
}
function go(path) { const h = '#/' + String(path).replace(/^#?\/?/, ''); if (location.hash === h) render(); else location.hash = h; }
function placeholderPage(title, desc, iconName = 'spark') {
  return `<header class="page-head"><div><div class="page-kicker">COMING SOON</div><h1 class="page-title">${esc(title)}</h1><p class="page-sub">${esc(desc)}</p></div></header><div class="card placeholder-card">${icon(iconName)}<div>该模块将在后续开发批次接入。</div></div>`;
}

function shellHtml(pageTitle, mainHtml) {
  const company = state.settings.companyName || '公司工作台';
  return `<aside class="sidebar" aria-label="主导航">
      <a class="brand" href="#/home"><span class="brand-mark">${esc(firstChar(company))}</span><span class="brand-text"><strong>${esc(company)}</strong><small>工作台 · 本地运行</small></span></a>
      <div class="nav-caption">工作空间</div>
      <nav class="side-nav">${NAV.map((n) => `<a class="nav-item ${navActiveId(currentRoute.page) === n.id ? 'active' : ''}" href="#/${n.id}" ${navActiveId(currentRoute.page) === n.id ? 'aria-current="page"' : ''}>${icon(n.icon)}<span class="nav-label">${n.label}</span></a>`).join('')}</nav>
      <div class="sidebar-foot"><div class="side-note">${icon('lock')}<div><strong>数据只保存在本机</strong><span>刷新、关闭、重启后仍在。清理浏览器数据前请先备份。</span></div></div></div>
    </aside>
    <main class="main"><div class="page" id="page">${mainHtml}</div></main>`;
}

function pageContent(route) {
  switch (route.page) {
    case 'home': return typeof homePageHtml === 'function' ? homePageHtml() : placeholderPage('首页总览', '汇总之首页', 'home');
    case 'projects': return typeof projectsPageHtml === 'function' ? projectsPageHtml() : placeholderPage('项目', '项目列表');
    case 'reports': return typeof reportsPageHtml === 'function' ? reportsPageHtml() : placeholderPage('施工汇报', '施工汇报列表');
    case 'customers': return typeof customersPageHtml === 'function' ? customersPageHtml() : placeholderPage('客户', '客户列表');
    case 'knowledge': return typeof knowledgePageHtml === 'function' ? knowledgePageHtml() : placeholderPage('产品', '行业知识库');
    case 'reading': return typeof readingPageHtml === 'function' ? readingPageHtml() : placeholderPage('阅读', '书架与阅读笔记', 'bookmark');
    case 'attendance': return typeof attendancePageHtml === 'function' ? attendancePageHtml() : placeholderPage('考勤打卡', '员工考勤');
    case 'today': return typeof todayPageHtml === 'function' ? todayPageHtml() : placeholderPage('今日施工', '现场照片');
    case 'settings': return renderSettingsPage();
    case 'report-edit': return typeof reportEditorPageHtml === 'function' ? reportEditorPageHtml(route.id) : placeholderPage('施工汇报编辑', '');
    case 'templates': return typeof templatesPageHtml === 'function' ? templatesPageHtml() : placeholderPage('模板库', '');
    case 'designer': return typeof designerPageHtml === 'function' ? designerPageHtml(route.id) : placeholderPage('模板编辑器', '');
    default: return placeholderPage('首页总览', '');
  }
}
function pageTitleFor(route) {
  if (route.page === 'report-edit') return '编辑施工汇报';
  if (route.page === 'templates') return '模板库';
  if (route.page === 'designer') return '模板编辑器';
  return (NAV_MAP[route.page] || NAV_MAP.home).label;
}
function render() {
  if (!appReady) return;
  currentRoute = parseRoute();
  if (currentRoute.page === 'home' && typeof resetHomeUi === 'function') resetHomeUi();
  const title = pageTitleFor(currentRoute);
  let main = '';
  try { main = pageContent(currentRoute); } catch (e) { console.error(e); main = `<div class="card card-pad"><h2 style="font-size:18px;margin-bottom:8px">页面出错了</h2><p class="muted">${esc(e.message || String(e))}</p><p style="margin-top:10px"><button class="btn btn-primary" data-action="reload-page">重新加载</button></p></div>`; }
  document.getElementById('app').innerHTML = shellHtml(title, main);
  document.title = `${title} · ${state.settings.companyName || '公司工作台'}`;
  hydrateFiles(document.getElementById('page'));
  if (typeof afterPageRender === 'function') { try { afterPageRender(currentRoute); } catch (e) { console.error(e); } }
}
async function reloadAndRender() { render(); }
window.addEventListener('hashchange', () => { window.scrollTo({ top: 0, behavior: 'auto' }); render(); });

/* ---------------- 设置 ---------------- */
function settingsPageHead() {
  return `<header class="page-head"><div><div class="page-kicker">DATA & SETTINGS</div><h1 class="page-title">数据与设置</h1><p class="page-sub">团队信息、选项、备份与恢复，全部放在这里。</p></div></header>`;
}
function renderSettingsPage() {
  const s = state.settings;
  return `${settingsPageHead()}
  <div class="settings-grid">
    <section class="card settings-card">
      <h3>${icon('settings')}基本设置</h3>
      <p class="desc">公司名称显示在左上角；团队名称用于现场照片水印；公告显示在产品资料库顶部。</p>
      <form data-form="settings-basic" autocomplete="off">
        <div class="form-grid">
          <label class="field"><span class="label">公司名称</span><input class="input" name="companyName" maxlength="24" value="${esc(s.companyName)}" required></label>
          <label class="field"><span class="label">团队名称（拍照水印）</span><input class="input" name="teamName" maxlength="24" value="${esc(s.teamName)}" required></label>
          <label class="field span-2"><span class="label">产品资料库公告</span><textarea class="input" name="announcement" rows="2" maxlength="200">${esc(s.announcement)}</textarea></label>
          <label class="field"><span class="label">标准上班时间</span><input class="input" type="time" name="workStart" value="${esc(s.workStart)}" required></label>
          <label class="field"><span class="label">标准下班时间</span><input class="input" type="time" name="workEnd" value="${esc(s.workEnd)}" required></label>
          <div class="form-error span-2"></div>
          <div class="span-2" style="display:flex;justify-content:flex-end"><button type="submit" class="btn btn-primary">${icon('save')}保存基本设置</button></div>
        </div>
      </form>
    </section>
    <section class="card settings-card">
      <h3>${icon('list')}选项管理</h3>
      <p class="desc">每行一个。项目和客户表单里的建议值、知识库分类会使用这些选项；已有记录不会被改动。</p>
      <form data-form="settings-options" autocomplete="off">
        <div class="form-grid">
          <label class="field"><span class="label">产品类型</span><textarea class="input" name="productTypes" rows="4">${esc((s.productTypes || []).join('\n'))}</textarea></label>
          <label class="field"><span class="label">客户来源</span><textarea class="input" name="customerSources" rows="4">${esc((s.customerSources || []).join('\n'))}</textarea></label>
          <label class="field"><span class="label">排产状态</span><textarea class="input" name="productionStatuses" rows="4">${esc((s.productionStatuses || []).join('\n'))}</textarea></label>
          <label class="field"><span class="label">项目状态</span><textarea class="input" name="projectStatuses" rows="4">${esc((s.projectStatuses || []).join('\n'))}</textarea></label>
          <label class="field span-2"><span class="label">产品资料库分类</span><textarea class="input" name="knowledgeCategories" rows="3">${esc((s.knowledgeCategories || []).join('\n'))}</textarea></label>
          <div class="form-error span-2"></div>
          <div class="span-2" style="display:flex;justify-content:flex-end"><button type="submit" class="btn btn-primary">${icon('save')}保存选项</button></div>
        </div>
      </form>
    </section>
    <section class="card settings-card" id="data-settings">
      <h3>${icon('layers')}数据与备份</h3>
      <p class="desc">全部数据保存在这台电脑的浏览器本地存储中。${typeof dataStorageHtml === 'function' ? '' : '完整备份功能将在后续批次接入。'}</p>
      <div id="data-storage">${typeof dataStorageHtml === 'function' ? dataStorageHtml() : '<div class="hint-banner">' + icon('info') + '<div>备份、恢复、清空与示例数据功能正在接入。</div></div>'}</div>
    </section>
    <section class="card settings-card">
      <h3>${icon('info')}使用说明</h3>
      <p class="desc" style="margin-bottom:8px">· 数据只保存在这台电脑的浏览器中，不会上传网络。<br>· 清理浏览器数据、删除应用文件夹或换浏览器前，请先导出完整备份。<br>· 现场拍照第一次使用时，请允许浏览器使用摄像头；地址在拍摄前手动填写确认。<br>· 施工汇报导出 PDF 时，在打印窗口选择“另存为 PDF”，保存后可在微信里发送。</p>
    </section>
  </div>`;
}
function splitOptionLines(value) {
  return Array.from(new Set(String(value || '').split(/[\n\r,，、]+/).map((s) => s.trim()).filter(Boolean)));
}
async function submitSettingsBasic(form) {
  const fd = new FormData(form);
  const workStart = String(fd.get('workStart') || ''), workEnd = String(fd.get('workEnd') || '');
  if (!/^\d{2}:\d{2}$/.test(workStart) || !/^\d{2}:\d{2}$/.test(workEnd)) { setFormError(form, '请填写标准上下班时间。'); return; }
  if (timeToMinutes(workStart) >= timeToMinutes(workEnd)) { setFormError(form, '标准下班时间需要晚于上班时间。'); return; }
  state.settings.companyName = String(fd.get('companyName') || '').trim() || '公司工作台';
  state.settings.teamName = String(fd.get('teamName') || '').trim() || '施工团队';
  state.settings.announcement = String(fd.get('announcement') || '').trim();
  state.settings.workStart = workStart; state.settings.workEnd = workEnd;
  await saveState(); render(); toast('基本设置已保存');
}
async function submitSettingsOptions(form) {
  const fd = new FormData(form);
  const fields = ['productTypes', 'customerSources', 'productionStatuses', 'projectStatuses', 'knowledgeCategories'];
  const next = {};
  for (const key of fields) next[key] = splitOptionLines(fd.get(key));
  if (!next.knowledgeCategories.length) { setFormError(form, '产品资料库分类至少保留一项。'); return; }
  for (const key of fields) state.settings[key] = next[key];
  await saveState(); render(); toast('选项已保存');
}

/* ============================================================
   首页总览
   ============================================================ */
function todayPhotos() { return state.photos.filter((p) => p.date === todayStr()).sort((a, b) => String(b.takenAt || '').localeCompare(String(a.takenAt || ''))); }
function homeCounts() {
  const today = todayStr();
  const emps = activeEmployees();
  const att = state.attendance[today] || {};
  const leave = ['请假', '休息', '缺勤'];
  const present = emps.filter((e) => att[e.id] && att[e.id].in && !leave.includes(att[e.id].leave)).length;
  const onLeave = emps.filter((e) => leave.includes(att[e.id]?.leave)).length;
  const notClocked = emps.filter((e) => !att[e.id]?.in && !att[e.id]?.out && !att[e.id]?.leave).length;
  const photos = todayPhotos();
  const month = currentMonth();
  const monthReports = state.reports.filter((r) => String(r.date || '').startsWith(month));
  return {
    today, emps, att, present, onLeave, notClocked, photos,
    activeProjects: state.projects.filter((p) => p.status === '进行中'),
    monthReports, draftReports: state.reports.filter((r) => r.status !== 'exported'),
    dealCustomers: state.customers.filter((c) => c.deal === '是'),
    unplanned: state.projects.filter((p) => p.productionStatus === '未排产'),
    photoProjects: new Set(photos.map((p) => p.projectId).filter(Boolean)).size,
  };
}
function homePageHtml() {
  const c = homeCounts();
  const photos6 = c.photos.slice(0, 6);
  const activeProjects = c.activeProjects.slice(0, 4);
  const recentReports = [...state.reports].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))).slice(0, 4);
  const focusRows = [];
  if (c.notClocked > 0) focusRows.push(`<button class="home-kv" data-action="home-focus-attendance" style="width:100%;background:none;border:0;border-bottom:1px solid var(--line);cursor:pointer;text-align:left"><span class="k">未打卡员工</span><span class="v">${c.notClocked} 人 →</span></button>`);
  if (c.draftReports.length > 0) focusRows.push(`<button class="home-kv" data-action="home-focus-drafts" style="width:100%;background:none;border:0;border-bottom:1px solid var(--line);cursor:pointer;text-align:left"><span class="k">草稿施工汇报</span><span class="v">${c.draftReports.length} 份 →</span></button>`);
  if (c.unplanned.length > 0) focusRows.push(`<button class="home-kv" data-action="home-focus-unplanned" style="width:100%;background:none;border:0;cursor:pointer;text-align:left"><span class="k">未排产项目</span><span class="v">${c.unplanned.length} 个 →</span></button>`);
  return `<section class="home-hero">
      <div class="hero-copy"><div class="hero-date">${todayDateCN()}</div><h1>${greetingByHour()}<span>，</span>把今天的现场照顾好。</h1><p>工作安放好，生活过具体。今天最要紧的事，都在这一页。</p></div>
      <div class="hero-actions"><button class="hero-btn primary" data-action="open-camera">${icon('camera')}现场拍照</button><button class="hero-btn" data-action="new-report">${icon('file')}写施工汇报</button><a class="hero-btn" href="#/attendance">${icon('clock')}考勤打卡</a><a class="hero-btn" href="#/knowledge">${icon('book')}看资料</a></div>
    </section>
    <div class="stats-grid">
      <a class="stat-card" href="#/today"><div class="stat-top"><span class="stat-ico">${icon('camera')}</span>今日现场照片</div><div class="stat-value">${c.photos.length}<small>张</small></div><div class="stat-foot">${c.photos.length ? `覆盖 ${c.photoProjects} 个项目 · 最近 ${c.photos[0] ? new Date(c.photos[0].takenAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}) : ''}` : '今天还没有现场照片'}</div></a>
      <a class="stat-card" href="#/attendance"><div class="stat-top"><span class="stat-ico amber">${icon('users')}</span>今日出勤</div><div class="stat-value">${c.present}<small>/ ${c.emps.length} 人</small></div><div class="stat-foot">请假/休息 ${c.onLeave} 人 · 未打卡 ${c.notClocked} 人</div></a>
      <a class="stat-card" href="#/projects"><div class="stat-top"><span class="stat-ico blue">${icon('folder')}</span>进行中的项目</div><div class="stat-value">${c.activeProjects.length}<small>个</small></div><div class="stat-foot">项目总数 ${state.projects.length} 个</div></a>
      <a class="stat-card" href="#/reports"><div class="stat-top"><span class="stat-ico purple">${icon('file')}</span>本月施工汇报</div><div class="stat-value">${c.monthReports.length}<small>份</small></div><div class="stat-foot">草稿 ${c.draftReports.length} 份 · 已导出 ${c.monthReports.length - c.draftReports.length} 份</div></a>
    </div>
    <div class="home-grid">
      <div class="home-col">
        <section class="card card-pad">
          <div class="card-head"><h2>${icon('camera')}今日施工现场</h2><a class="text-link" href="#/today">查看全部 ${icon('chev-right')}</a></div>
          ${photos6.length ? `<div class="home-photo-row">${photos6.map((p) => `<button class="home-photo" data-action="view-photo" data-id="${p.id}" title="查看大图"><img data-file="${p.fileId}" alt="现场照片"><span class="photo-tag">${esc(p.projectId ? (getProject(p.projectId)?.name || '项目照片') : '未关联项目')}</span></button>`).join('')}</div>` : `<div class="empty" style="padding:22px 10px"><div class="empty-icon">${icon('camera')}</div><strong>今天还没有现场照片</strong><p>拍下第一张，现场的样子就有了记录。</p><button class="btn btn-soft btn-sm" data-action="open-camera">${icon('camera')}现场拍照</button></div>`}
        </section>
        <section class="card card-pad">
          <div class="card-head"><h2>${icon('folder')}进行中的项目</h2><a class="text-link" href="#/projects">全部项目 ${icon('chev-right')}</a></div>
          ${activeProjects.length ? activeProjects.map((p) => `<div class="home-project-row"><span class="pname" title="${esc(p.name)}">${esc(p.name)}</span><span class="progress"><i style="width:${clamp(Number(p.progress) || 0, 0, 100)}%"></i></span><span class="pct">${clamp(Number(p.progress) || 0, 0, 100)}%</span></div>`).join('') : `<div class="empty" style="padding:18px 10px"><strong>还没有进行中的项目</strong><p>在「项目」里新建一个，开始跟进吧。</p><a class="btn btn-soft btn-sm" href="#/projects">去项目</a></div>`}
        </section>
        <section class="card card-pad">
          <div class="card-head"><h2>${icon('file')}最近施工汇报</h2><a class="text-link" href="#/reports">全部汇报 ${icon('chev-right')}</a></div>
          ${recentReports.length ? recentReports.map((r) => `<div class="home-report-row"><span class="rname">${esc(r.projectName || '未命名汇报')}</span><span class="chip ${r.status === 'exported' ? 'chip-green' : 'chip-amber'}">${r.status === 'exported' ? '已导出' : '草稿'}</span><span class="rdate">${esc(r.date || '')}</span><button class="btn btn-ghost btn-sm" data-action="open-report" data-id="${r.id}">打开</button></div>`).join('') : `<div class="empty" style="padding:18px 10px"><strong>还没有施工汇报</strong><p>选一份模板，把今天的施工内容整理下来。</p><button class="btn btn-soft btn-sm" data-action="new-report">${icon('plus')}新建汇报</button></div>`}
        </section>
      </div>
      <div class="home-col">
        <section class="card card-pad">
          <div class="card-head"><h2>${icon('clock')}今日考勤</h2><a class="text-link" href="#/attendance">去打卡 ${icon('chev-right')}</a></div>
          ${c.emps.length ? `<div class="home-kv"><span class="k">已到岗</span><span class="v">${c.present} / ${c.emps.length} 人</span></div><div class="home-kv"><span class="k">请假 / 休息</span><span class="v">${c.onLeave} 人</span></div><div class="home-kv"><span class="k">未打卡</span><span class="v">${c.notClocked} 人</span></div>` : `<div class="empty" style="padding:16px 8px"><strong>还没有员工</strong><p>先在考勤打卡里添加员工名单。</p><a class="btn btn-soft btn-sm" href="#/attendance">去添加员工</a></div>`}
        </section>
        <section class="card card-pad">
          <div class="card-head"><h2>${icon('pin')}今日关注</h2></div>
          ${focusRows.length ? focusRows.join('') : `<p class="muted" style="font-size:12.5px;padding:6px 2px">今天没有需要特别关注的项。</p>`}
        </section>
        <section class="card card-pad">
          <div class="card-head"><h2>${icon('spark')}快捷入口</h2></div>
          <div class="quick-grid">
            <button class="quick-action" data-action="open-camera">${icon('camera')}现场拍照</button>
            <button class="quick-action" data-action="new-report">${icon('file')}新建汇报</button>
            <button class="quick-action" data-action="new-project">${icon('folder')}新建项目</button>
            <button class="quick-action" data-action="new-customer">${icon('users')}新建客户</button>
          </div>
        </section>
      </div>
    </div>`;
}

/* ============================================================
   项目
   ============================================================ */
function projectPhotoCount(pid) { return state.photos.filter((p) => p.projectId === pid).length; }
function filteredProjects() {
  const q = ui.projects.search.trim().toLowerCase();
  return state.projects.filter((p) => {
    if (ui.projects.status && p.status !== ui.projects.status) return false;
    if (ui.projects.production && p.productionStatus !== ui.projects.production) return false;
    if (!q) return true;
    return [p.name, p.ownerName, p.ownerPhone, p.productType, p.salesOwner, p.note].some((v) => String(v || '').toLowerCase().includes(q));
  }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}
function projectRowsHtml() {
  const list = filteredProjects();
  if (!list.length) {
    const has = state.projects.length > 0;
    return `<div class="card">${has ? showEmpty('search', '没有符合条件的项目', '换一个关键词，或者清空搜索和筛选条件再试。', `<button class="btn btn-soft btn-sm" data-action="clear-project-filters">清除筛选</button>`) : showEmpty('folder', '还没有项目', '新建第一个项目，把业主、产品类型、排产和安装进度集中记下来。', `<button class="btn btn-primary btn-sm" data-action="new-project">${icon('plus')}新建项目</button>`)}</div>`;
  }
  return `<div class="table-wrap"><table class="table table-project"><thead><tr><th>项目名称</th><th>业主姓名</th><th>业主电话</th><th>产品类型</th><th>排产状态</th><th>下单日期</th><th>工厂交货日期</th><th>状态</th><th>销售负责人</th><th>施工安装进度</th><th>现场照片</th><th>备注</th><th>操作</th></tr></thead><tbody>${list.map((p) => {
    const pct = clamp(Number(p.progress) || 0, 0, 100); const photoCount = projectPhotoCount(p.id);
    return `<tr data-project-id="${p.id}">
      <td><button class="link-btn cell-strong" data-action="edit-project" data-id="${p.id}">${esc(p.name)}</button></td>
      <td>${esc(p.ownerName || '—')}</td><td>${esc(p.ownerPhone || '—')}</td>
      <td>${p.productType ? `<span class="chip chip-plain">${esc(p.productType)}</span>` : '—'}</td>
      <td>${statusChip(p.productionStatus)}</td>
      <td class="mono-num">${esc(p.orderDate || '—')}</td><td class="mono-num">${esc(p.factoryDeliveryDate || '—')}</td>
      <td>${statusChip(p.status)}</td>
      <td>${esc(p.salesOwner || '—')}</td>
      <td><div class="progress-cell"><span class="progress"><i style="width:${pct}%"></i></span><span>${pct}%</span></div></td>
      <td><button type="button" class="photo-count-btn ${photoCount ? '' : 'muted'}" data-action="view-project-photos" data-id="${p.id}">${icon('image')}${photoCount ? photoCount + ' 张' : '暂无'}</button></td>
      <td><div class="clip" title="${esc(p.note || '')}">${esc(p.note || '—')}</div></td>
      <td class="cell-actions"><button type="button" class="icon-btn" data-action="edit-project" data-id="${p.id}" title="编辑项目" aria-label="编辑项目">${icon('edit')}</button><button type="button" class="icon-btn is-danger" data-action="delete-project" data-id="${p.id}" title="删除项目" aria-label="删除项目">${icon('trash')}</button></td>
    </tr>`;
  }).join('')}</tbody></table></div>`;
}
function projectsPageHtml() {
  const n = filteredProjects().length;
  return `<header class="page-head"><div><div class="page-kicker">PROJECTS</div><h1 class="page-title">项目</h1><p class="page-sub">从下单到安装，每个项目一页看清。共 ${state.projects.length} 个项目。</p></div><div class="page-actions"><button class="btn btn-primary" data-action="new-project">${icon('plus')}新建项目</button></div></header>
  <section class="card card-pad">
    <div class="toolbar">
      <div class="search-box">${icon('search')}<input class="input" id="project-search" type="search" placeholder="搜索项目名称、业主、电话、负责人…" value="${esc(ui.projects.search)}" autocomplete="off"></div>
      <select class="input" id="project-status-filter" aria-label="按项目状态筛选">${optionsHtml(state.settings.projectStatuses, ui.projects.status, '全部状态')}</select>
      <select class="input" id="project-production-filter" aria-label="按排产状态筛选">${optionsHtml(state.settings.productionStatuses, ui.projects.production, '全部排产状态')}</select>
      <span class="spacer"></span><span class="table-summary">当前 <strong id="projects-count">${n}</strong> 个项目</span>
    </div>
    <div id="projects-table-wrap">${projectRowsHtml()}</div>
  </section>`;
}
function refreshProjectRows() {
  const wrap = document.getElementById('projects-table-wrap'); if (!wrap) return;
  wrap.innerHTML = projectRowsHtml(); hydrateFiles(wrap);
  const c = document.getElementById('projects-count'); if (c) c.textContent = String(filteredProjects().length);
}
function openProjectModal(id = null) {
  const p = id ? getProject(id) : null;
  if (id && !p) { toast('项目不存在或已删除', 'error'); return; }
  const v = p || { name: '', ownerName: '', ownerPhone: '', productType: '', productionStatus: '', orderDate: '', factoryDeliveryDate: '', status: '', salesOwner: '', progress: 0, note: '' };
  const dl = 'dl-project-' + uid('x');
  const employees = activeEmployees().map((e) => e.name).filter(Boolean);
  openModal(`${modalHead(p ? '编辑项目' : '新建项目', p ? '修改后会立即保存在本机。' : '带 * 的为必填项；未确定的内容可以稍后再补。')}
    <form data-form="project" autocomplete="off" novalidate data-editing-id="${p ? p.id : ''}">
      <div class="modal-body"><div class="form-grid">
        <label class="field span-all"><span class="label">项目名称 *</span><input class="input" name="name" maxlength="120" value="${esc(v.name)}" required autofocus placeholder="例如：锦江上院 15-3-102"></label>
        <label class="field"><span class="label">业主姓名</span><input class="input" name="ownerName" maxlength="60" value="${esc(v.ownerName)}" placeholder="业主怎么称呼"></label>
        <label class="field"><span class="label">业主电话</span><input class="input" name="ownerPhone" maxlength="60" value="${esc(v.ownerPhone)}" placeholder="手机号或座机"></label>
        <label class="field"><span class="label">产品类型</span><input class="input" name="productType" list="${dl}-product" value="${esc(v.productType)}" placeholder="选择或输入"></label>
        <label class="field"><span class="label">排产状态</span><input class="input" name="productionStatus" list="${dl}-production" value="${esc(v.productionStatus)}" placeholder="选择或输入"></label>
        <label class="field"><span class="label">下单日期</span><input class="input" type="date" name="orderDate" value="${esc(v.orderDate || '')}"></label>
        <label class="field"><span class="label">工厂交货日期</span><input class="input" type="date" name="factoryDeliveryDate" value="${esc(v.factoryDeliveryDate || '')}"></label>
        <label class="field"><span class="label">状态</span><input class="input" name="status" list="${dl}-status" value="${esc(v.status)}" placeholder="选择或输入"></label>
        <label class="field"><span class="label">销售负责人</span><input class="input" name="salesOwner" list="${dl}-emp" value="${esc(v.salesOwner)}" placeholder="输入或从员工中选择"></label>
        <label class="field span-2"><span class="label">施工安装进度 <span class="hint">0 – 100%</span></span><div class="att-inline" style="width:100%"><input class="input" type="number" name="progress" min="0" max="100" step="1" value="${esc(v.progress ?? 0)}" style="width:110px;flex:0 0 110px"><input type="range" min="0" max="100" step="1" value="${clamp(Number(v.progress) || 0, 0, 100)}" style="flex:1" data-range-sync="progress" aria-label="施工安装进度滑块"></div></label>
        <label class="field span-all"><span class="label">备注</span><textarea class="input" name="note" rows="3" maxlength="1000" placeholder="现场情况、特殊要求等">${esc(v.note)}</textarea></label>
        <div class="span-all"><div class="hint-banner">${icon('info')}<div>“现场照片”不用在这里填：在「今日施工」拍照并选择这个项目，它会自动出现在项目表里。</div></div></div>
        <div class="form-error span-all"></div>
      </div>${datalistHtml(dl + '-product', state.settings.productTypes)}${datalistHtml(dl + '-production', state.settings.productionStatuses)}${datalistHtml(dl + '-status', state.settings.projectStatuses)}${datalistHtml(dl + '-emp', employees)}</div>
      <div class="modal-foot">${p ? `<button type="button" class="btn btn-outline-danger btn-sm" data-action="delete-project" data-id="${p.id}">${icon('trash')}删除项目</button>` : ''}<span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}保存项目</button></div>
    </form>`);
  const range = modalEl().querySelector('[data-range-sync="progress"]'); const num = modalEl().querySelector('input[name="progress"]');
  if (range && num) { range.addEventListener('input', () => { num.value = range.value; }); num.addEventListener('input', () => { const x = clamp(Number(num.value) || 0, 0, 100); range.value = String(x); }); }
}
async function submitProjectForm(form) {
  const fd = new FormData(form); const id = form.dataset.id || null;
  const name = String(fd.get('name') || '').trim();
  if (!name) { setFormError(form, '请填写项目名称。'); form.querySelector('[name="name"]')?.focus(); return; }
  let progress = Number(fd.get('progress')); if (!Number.isFinite(progress)) progress = 0; progress = Math.round(clamp(progress, 0, 100));
  const data = {
    name, ownerName: String(fd.get('ownerName') || '').trim(), ownerPhone: String(fd.get('ownerPhone') || '').trim(),
    productType: String(fd.get('productType') || '').trim(), productionStatus: String(fd.get('productionStatus') || '').trim(),
    orderDate: String(fd.get('orderDate') || ''), factoryDeliveryDate: String(fd.get('factoryDeliveryDate') || ''),
    status: String(fd.get('status') || '').trim(), salesOwner: String(fd.get('salesOwner') || '').trim(),
    progress, note: String(fd.get('note') || '').trim(),
  };
  const editingId = form.dataset.editingId || null;
  if (editingId) {
    const p = getProject(editingId); if (!p) { toast('项目不存在', 'error'); closeModal(); return; }
    Object.assign(p, data, { updatedAt: nowISO() });
  } else {
    state.projects.push({ id: uid('p'), ...data, createdAt: nowISO(), updatedAt: nowISO() });
  }
  await saveState(); closeModal(); render(); toast(editingId ? '项目已更新' : '项目已创建');
}
function openProjectPhotos(pid) {
  const p = getProject(pid); if (!p) return;
  const photos = state.photos.filter((x) => x.projectId === pid).sort((a, b) => String(b.takenAt || '').localeCompare(String(a.takenAt || '')));
  openModal(`${modalHead(`项目现场照片 · ${p.name}`, `共 ${photos.length} 张，点击照片可看大图。`, { kicker: 'PROJECT PHOTOS' })}
    <div class="modal-body">${photos.length ? `<div class="photo-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">${photos.map((ph) => `<article class="photo-card"><button class="ph-img" data-action="view-photo" data-id="${ph.id}"><img data-file="${ph.fileId}" alt="现场照片"></button><div class="ph-info"><div class="ph-meta">${icon('calendar')}${esc(ph.date || '')}</div>${ph.address ? `<div class="ph-meta">${icon('pin')}${esc(ph.address)}</div>` : ''}</div></article>`).join('')}</div>` : showEmpty('camera', '还没有现场照片', '到「今日施工」拍一张照片并选择这个项目，这里就会出现记录。')}</div>
    <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">关闭</button><button type="button" class="btn btn-primary" data-action="open-camera" data-project-id="${p.id}">${icon('camera')}去拍照</button></div>`, 'modal-wide');
}
async function deleteProjectById(id) {
  const p = getProject(id); if (!p) return;
  showConfirm('删除项目', `确认删除项目「${p.name}」吗？\n\n已有的施工汇报和现场照片不会被删除，但会解除与这个项目的关联。`, async () => {
    state.projects = state.projects.filter((x) => x.id !== id);
    state.reports.forEach((r) => { if (r.projectId === id) r.projectId = null; });
    state.photos.forEach((ph) => { if (ph.projectId === id) ph.projectId = null; });
    if (ui.projects && ui.today && ui.today.project === id) ui.today.project = 'all';
    await saveState(); closeModal(); render(); toast('项目已删除');
  }, { danger: true, confirmLabel: '删除项目' });
}

/* ============================================================
   客户
   ============================================================ */
function filteredCustomers() {
  const q = ui.customers.search.trim().toLowerCase();
  return state.customers.filter((c) => {
    if (ui.customers.deal && c.deal !== ui.customers.deal) return false;
    if (!q) return true;
    return [c.name, c.contact, c.source, c.address, c.category, c.followUp, c.contactPerson1, c.contactPerson2, c.contactPerson3, c.note].some((v) => String(v || '').toLowerCase().includes(q));
  }).sort((a, b) => (Number(b.seq) || 0) - (Number(a.seq) || 0));
}
function customerRowsHtml() {
  const list = filteredCustomers();
  if (!list.length) {
    const has = state.customers.length > 0;
    return `<div class="card">${has ? showEmpty('search', '没有符合条件的客户', '换一个关键词，或者清空搜索和筛选条件再试。', `<button class="btn btn-soft btn-sm" data-action="clear-customer-filters">清除筛选</button>`) : showEmpty('users', '还没有客户', '把登记的客户来源、联系方式和跟进情况集中记下来。', `<button class="btn btn-primary btn-sm" data-action="new-customer">${icon('plus')}新建客户</button>`)}</div>`;
  }
  return `<div class="table-wrap"><table class="table table-customer"><thead><tr><th>序</th><th>登记日期</th><th>客户来源</th><th>客户名称</th><th>联系方式</th><th>客户地址</th><th>咨询品类</th><th>跟进情况</th><th>是否成交</th><th>对接人1</th><th>对接人2</th><th>对接人3</th><th>备注</th><th>操作</th></tr></thead><tbody>${list.map((c) => `<tr data-customer-id="${c.id}">
    <td class="mono-num">${esc(c.seq)}</td><td class="mono-num">${esc(c.regDate || '—')}</td><td>${esc(c.source || '—')}</td>
    <td><button class="link-btn cell-strong" data-action="edit-customer" data-id="${c.id}">${esc(c.name)}</button></td>
    <td>${esc(c.contact || '—')}</td><td>${esc(c.address || '—')}</td><td>${esc(c.category || '—')}</td>
    <td><div class="clip-2" style="min-width:150px;max-width:230px" title="${esc(c.followUp || '')}">${esc(c.followUp || '—')}</div></td>
    <td>${c.deal === '是' ? '<span class="chip chip-green">已成交</span>' : '<span class="chip chip-plain">未成交</span>'}</td>
    <td>${esc(c.contactPerson1 || '—')}</td><td>${esc(c.contactPerson2 || '—')}</td><td>${esc(c.contactPerson3 || '—')}</td>
    <td><div class="clip" title="${esc(c.note || '')}">${esc(c.note || '—')}</div></td>
    <td class="cell-actions"><button type="button" class="icon-btn" data-action="edit-customer" data-id="${c.id}" title="编辑客户" aria-label="编辑客户">${icon('edit')}</button><button type="button" class="icon-btn is-danger" data-action="delete-customer" data-id="${c.id}" title="删除客户" aria-label="删除客户">${icon('trash')}</button></td>
  </tr>`).join('')}</tbody></table></div>`;
}
function customersPageHtml() {
  return `<header class="page-head"><div><div class="page-kicker">CUSTOMERS</div><h1 class="page-title">客户</h1><p class="page-sub">登记、跟进和成交情况集中留存。共 ${state.customers.length} 位客户，已成交 ${state.customers.filter((c) => c.deal === '是').length} 位。</p></div><div class="page-actions"><button class="btn btn-primary" data-action="new-customer">${icon('plus')}新建客户</button></div></header>
  <section class="card card-pad">
    <div class="toolbar">
      <div class="search-box">${icon('search')}<input class="input" id="customer-search" type="search" placeholder="搜索客户名称、联系方式、来源、对接人…" value="${esc(ui.customers.search)}" autocomplete="off"></div>
      <select class="input" id="customer-deal-filter" aria-label="按是否成交筛选"><option value="">全部</option><option value="是" ${ui.customers.deal === '是' ? 'selected' : ''}>已成交</option><option value="否" ${ui.customers.deal === '否' ? 'selected' : ''}>未成交</option></select>
      <span class="spacer"></span><span class="table-summary">当前 <strong id="customers-count">${filteredCustomers().length}</strong> 位客户</span>
    </div>
    <div id="customers-table-wrap">${customerRowsHtml()}</div>
  </section>`;
}
function refreshCustomerRows() {
  const wrap = document.getElementById('customers-table-wrap'); if (!wrap) return;
  wrap.innerHTML = customerRowsHtml(); hydrateFiles(wrap);
  const c = document.getElementById('customers-count'); if (c) c.textContent = String(filteredCustomers().length);
}
function nextCustomerSeq() { return state.customers.reduce((m, c) => Math.max(m, Number(c.seq) || 0), 0) + 1; }
function openCustomerModal(id = null) {
  const c = id ? state.customers.find((x) => x.id === id) : null;
  if (id && !c) { toast('客户不存在或已删除', 'error'); return; }
  const v = c || { regDate: todayStr(), source: '', name: '', contact: '', address: '', category: '', followUp: '', deal: '否', contactPerson1: '', contactPerson2: '', contactPerson3: '', note: '' };
  const dl = 'dl-customer-' + uid('x'); const employees = activeEmployees().map((e) => e.name).filter(Boolean);
  openModal(`${modalHead(c ? '编辑客户' : '新建客户', c ? '修改后会立即保存在本机。' : '把已经知道的先记下来，不清楚的可以留空。')}
    <form data-form="customer" autocomplete="off" novalidate data-editing-id="${c ? c.id : ''}">
      <div class="modal-body"><div class="form-grid">
        <label class="field"><span class="label">登记日期 *</span><input class="input" type="date" name="regDate" value="${esc(v.regDate || todayStr())}" required></label>
        <label class="field"><span class="label">客户来源</span><input class="input" name="source" list="${dl}-source" value="${esc(v.source)}" placeholder="选择或输入"></label>
        <label class="field span-all"><span class="label">客户名称 *</span><input class="input" name="name" maxlength="80" value="${esc(v.name)}" required autofocus placeholder="客户或公司名称"></label>
        <label class="field"><span class="label">联系方式</span><input class="input" name="contact" maxlength="80" value="${esc(v.contact)}" placeholder="电话、微信等"></label>
        <label class="field"><span class="label">咨询品类</span><input class="input" name="category" list="${dl}-product" value="${esc(v.category)}" placeholder="选择或输入"></label>
        <label class="field span-2"><span class="label">客户地址</span><input class="input" name="address" maxlength="160" value="${esc(v.address)}"></label>
        <label class="field span-2"><span class="label">跟进情况</span><textarea class="input" name="followUp" rows="3" maxlength="2000" placeholder="聊了什么、进行到哪一步…">${esc(v.followUp)}</textarea></label>
        <label class="field"><span class="label">是否成交</span><select class="input" name="deal"><option value="否" ${v.deal !== '是' ? 'selected' : ''}>否</option><option value="是" ${v.deal === '是' ? 'selected' : ''}>是</option></select></label>
        <label class="field"><span class="label">对接人1</span><input class="input" name="contactPerson1" list="${dl}-emp" value="${esc(v.contactPerson1)}"></label>
        <label class="field"><span class="label">对接人2</span><input class="input" name="contactPerson2" list="${dl}-emp" value="${esc(v.contactPerson2)}"></label>
        <label class="field"><span class="label">对接人3</span><input class="input" name="contactPerson3" list="${dl}-emp" value="${esc(v.contactPerson3)}"></label>
        <label class="field span-all"><span class="label">备注</span><textarea class="input" name="note" rows="2" maxlength="1000">${esc(v.note)}</textarea></label>
        <div class="form-error span-all"></div>
      </div>${datalistHtml(dl + '-source', state.settings.customerSources)}${datalistHtml(dl + '-product', state.settings.productTypes)}${datalistHtml(dl + '-emp', employees)}</div>
      <div class="modal-foot">${c ? `<button type="button" class="btn btn-outline-danger btn-sm" data-action="delete-customer" data-id="${c.id}">${icon('trash')}删除客户</button>` : ''}<span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}保存客户</button></div>
    </form>`);
}
async function submitCustomerForm(form) {
  const fd = new FormData(form); const editingId = form.dataset.editingId || null;
  const name = String(fd.get('name') || '').trim(); const regDate = String(fd.get('regDate') || '').trim();
  if (!regDate) { setFormError(form, '请选择登记日期。'); return; }
  if (!name) { setFormError(form, '请填写客户名称。'); form.querySelector('[name="name"]')?.focus(); return; }
  const data = { regDate, source: String(fd.get('source') || '').trim(), name, contact: String(fd.get('contact') || '').trim(), address: String(fd.get('address') || '').trim(), category: String(fd.get('category') || '').trim(), followUp: String(fd.get('followUp') || '').trim(), deal: fd.get('deal') === '是' ? '是' : '否', contactPerson1: String(fd.get('contactPerson1') || '').trim(), contactPerson2: String(fd.get('contactPerson2') || '').trim(), contactPerson3: String(fd.get('contactPerson3') || '').trim(), note: String(fd.get('note') || '').trim() };
  if (editingId) { const c = state.customers.find((x) => x.id === editingId); if (!c) { toast('客户不存在', 'error'); closeModal(); return; } Object.assign(c, data, { updatedAt: nowISO() }); }
  else state.customers.push({ id: uid('c'), seq: nextCustomerSeq(), ...data, createdAt: nowISO(), updatedAt: nowISO() });
  await saveState(); closeModal(); render(); toast(editingId ? '客户已更新' : '客户已创建');
}
async function deleteCustomerById(id) {
  const c = state.customers.find((x) => x.id === id); if (!c) return;
  showConfirm('删除客户', `确认删除客户「${c.name}」吗？删除后不能撤销。`, async () => { state.customers = state.customers.filter((x) => x.id !== id); await saveState(); closeModal(); render(); toast('客户已删除'); }, { danger: true, confirmLabel: '删除客户' });
}
function clearProjectFilters() { ui.projects.search = ''; ui.projects.status = ''; ui.projects.production = ''; render(); }
function clearCustomerFilters() { ui.customers.search = ''; ui.customers.deal = ''; render(); }

/* ---------------- 模块事件分发 ---------------- */
async function handleModuleAction(action, target) {
  if (action.startsWith('read-') && typeof handleReadingAction === 'function') {
    const rr = await handleReadingAction(action, target); if (rr !== null) return rr;
  }
  if (action.startsWith('att-') || action === 'new-employee' || action === 'edit-employee' || action === 'toggle-employee') {
    const ar = await handleAttendanceAction(action, target); if (ar !== null) return ar;
  }
  if (action.startsWith('camera-') || ['open-camera', 'view-photo', 'download-photo', 'delete-photo'].includes(action)) {
    const pr = await handlePhotoAction(action, target); if (pr !== null) return pr;
  }
  if (action.startsWith('kb-') || ['new-knowledge', 'edit-knowledge', 'delete-knowledge', 'download-file'].includes(action)) {
    const kr = await handleKnowledgeAction(action, target); if (kr !== null) return kr;
  }
  if (['export-backup', 'import-backup', 'seed-sample', 'clear-all'].includes(action)) {
    if (action === 'export-backup') await exportBackup();
    else if (action === 'import-backup') document.getElementById('backup-file-input')?.click();
    else if (action === 'seed-sample') confirmSeedSample();
    else if (action === 'clear-all') confirmClearAll();
    return true;
  }
  switch (action) {
    case 'new-project': openProjectModal(); return true;
    case 'edit-project': openProjectModal(target.dataset.id); return true;
    case 'delete-project': await deleteProjectById(target.dataset.id); return true;
    case 'view-project-photos': openProjectPhotos(target.dataset.id); return true;
    case 'clear-project-filters': clearProjectFilters(); return true;
    case 'new-customer': openCustomerModal(); return true;
    case 'edit-customer': openCustomerModal(target.dataset.id); return true;
    case 'delete-customer': await deleteCustomerById(target.dataset.id); return true;
    case 'clear-customer-filters': clearCustomerFilters(); return true;
    case 'home-focus-attendance': ui.attendance.tab = 'daily'; go('attendance'); return true;
    case 'home-focus-drafts': ui.reports.status = 'draft'; go('reports'); return true;
    case 'home-focus-unplanned': ui.projects.production = '未排产'; go('projects'); return true;
    default: break;
  }
  if (typeof handleReportAction === 'function') { const r = await handleReportAction(action, target); if (r !== null && r !== undefined) return r; }
  if (action === 'new-report') { toast('该功能将在后续开发批次接入。'); return true; }
  return null;
}
async function handleOtherForm(key, form) {
  if (key === 'project') { await submitProjectForm(form); return; }
  if (key === 'customer') { await submitCustomerForm(form); return; }
  if (key === 'employee') { await submitEmployeeForm(form); return; }
  if (key === 'knowledge') { await submitKnowledgeForm(form); return; }
  if (key === 'knowledge-announcement') { await submitKnowledgeAnnouncement(form); return; }
  if (key.startsWith('reading-') && typeof handleReadingForm === 'function') { await handleReadingForm(key, form); return; }
  if (typeof handleReportForm === 'function') { const r = await handleReportForm(key, form); if (r !== undefined && r !== null) return r; }
  toast('未识别的表单：' + key, 'error');
}
function handleInput(e) {
  const t = e.target;
  if (t.id === 'project-search') { ui.projects.search = t.value; refreshProjectRows(); return; }
  if (t.id === 'customer-search') { ui.customers.search = t.value; refreshCustomerRows(); return; }
  if (t.dataset && t.dataset.attField === 'note') { const date = ui.attendance.date || todayStr(); attSetRecord(date, t.dataset.empId, 'note', t.value); return; }
  if (t.id === 'reading-search') { ui.reading.search = t.value; refreshReadingResults(); return; }
  if (t.id === 'reading-note-search') { ui.reading.noteSearch = t.value; refreshReadingResults(); return; }
  if (typeof handleReportInput === 'function') { if (handleReportInput(e)) return; }
  if (t.id === 'kb-search' && typeof refreshKnowledgeList === 'function') { ui.knowledge.search = t.value; refreshKnowledgeList(); return; }
}
async function handleChange(e) {
  const t = e.target;
  if (await handleCameraFallbackFile(e)) return;
  if (t.id === 'backup-file-input') { await handleBackupFileInput(e); return; }
  if (t.id === 'today-project-filter') { ui.today.project = t.value; render(); return; }
  if (t.id === 'project-status-filter') { ui.projects.status = t.value; render(); return; }
  if (t.id === 'project-production-filter') { ui.projects.production = t.value; render(); return; }
  if (t.id === 'customer-deal-filter') { ui.customers.deal = t.value; render(); return; }
  if (t.id === 'reading-status-filter') { ui.reading.status = t.value; render(); return; }
  if (t.id === 'reading-sort') { ui.reading.sort = t.value; render(); return; }
  if (t.id === 'reading-note-book-filter') { ui.reading.noteBook = t.value; render(); return; }
  if (t.id === 'reading-note-type-filter') { ui.reading.noteType = t.value; render(); return; }
  if (t.id === 'reading-stats-month') { ui.reading.statsMonth = normalizeReadingMonth(t.value); render(); return; }
  if (t.id === 'att-date') { ui.attendance.date = t.value || todayStr(); render(); return; }
  if (t.id === 'att-month') { ui.attendance.month = t.value || currentMonth(); render(); return; }
  if (t.dataset && t.dataset.attField) {
    const date = ui.attendance.date || todayStr();
    (async () => { await attSetRecord(date, t.dataset.empId, t.dataset.attField, t.value); if (t.dataset.attField !== 'note') render(); })();
    return;
  }
  if (typeof handleReportChange === 'function') { if (handleReportChange(e)) return; }
  if (typeof handleModuleChange === 'function') { if (handleModuleChange(e)) return; }
}

/* ============================================================
   考勤打卡
   ============================================================ */
const LEAVE_OPTIONS = ['请假', '休息', '缺勤'];
function attRecord(date, empId) { return (state.attendance[date] || {})[empId] || null; }
function ensureAttRecord(date, empId) {
  if (!state.attendance[date]) state.attendance[date] = {};
  if (!state.attendance[date][empId]) state.attendance[date][empId] = { in: '', out: '', leave: '', note: '' };
  return state.attendance[date][empId];
}
function attendanceCalc(rec) {
  if (!rec) return { label: '未打卡', cls: 'chip-plain' };
  if (rec.leave) return { label: rec.leave, cls: rec.leave === '请假' ? 'chip-amber' : rec.leave === '休息' ? 'chip-blue' : 'chip-red' };
  const hasIn = !!rec.in, hasOut = !!rec.out;
  if (!hasIn && !hasOut) return { label: '未打卡', cls: 'chip-plain' };
  const s = state.settings;
  const late = hasIn && timeToMinutes(rec.in) > timeToMinutes(s.workStart);
  const early = hasOut && timeToMinutes(rec.out) < timeToMinutes(s.workEnd);
  const parts = [];
  if (!hasIn) parts.push('缺上班卡');
  if (late) parts.push('迟到');
  if (early) parts.push('早退');
  if (!hasOut) parts.push('未下班');
  if (!parts.length) return { label: '正常', cls: 'chip-green' };
  if (parts.length === 1 && parts[0] === '未下班') return { label: '已上班', cls: 'chip-green' };
  if (!hasIn && !hasOut) return { label: '未打卡', cls: 'chip-plain' };
  return { label: parts.join(' · '), cls: 'chip-amber' };
}
function monthlyStats(month) {
  const recs = Object.entries(state.attendance).filter(([d]) => d.startsWith(month));
  const emps = state.employees.filter((e) => e.active !== false || recs.some(([, r]) => r && r[e.id]));
  return emps.map((emp) => {
    const st = { emp, attendance: 0, late: 0, early: 0, leave: 0, rest: 0, absent: 0, minutes: 0 };
    for (const [, day] of recs) {
      const rec = day[emp.id]; if (!rec) continue;
      if (rec.leave) { if (rec.leave === '请假') st.leave++; else if (rec.leave === '休息') st.rest++; else if (rec.leave === '缺勤') st.absent++; continue; }
      if (rec.in) {
        st.attendance++;
        if (timeToMinutes(rec.in) > timeToMinutes(state.settings.workStart)) st.late++;
        if (rec.out && timeToMinutes(rec.out) < timeToMinutes(state.settings.workEnd)) st.early++;
        if (rec.out) { const d = timeToMinutes(rec.out) - timeToMinutes(rec.in); if (d > 0) st.minutes += d; }
      }
    }
    return st;
  });
}
function attendancePageHtml() {
  const tabs = `<div class="tabs" role="tablist"><button class="tab ${ui.attendance.tab === 'daily' ? 'active' : ''}" data-action="att-tab" data-value="daily">每日打卡</button><button class="tab ${ui.attendance.tab === 'monthly' ? 'active' : ''}" data-action="att-tab" data-value="monthly">月度汇总</button><button class="tab ${ui.attendance.tab === 'employees' ? 'active' : ''}" data-action="att-tab" data-value="employees">员工名单</button></div>`;
  let body = '';
  if (ui.attendance.tab === 'monthly') body = attendanceMonthlyHtml();
  else if (ui.attendance.tab === 'employees') body = attendanceEmployeesHtml();
  else body = attendanceDailyHtml();
  return `<header class="page-head"><div><div class="page-kicker">ATTENDANCE</div><h1 class="page-title">考勤打卡</h1><p class="page-sub">一页录入所有员工的上下班，月底自动汇总。标准时间：${esc(state.settings.workStart)} – ${esc(state.settings.workEnd)}（可在数据与设置修改）。</p></div></header>
    <div style="display:flex;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap;margin-bottom:16px">${tabs}<a class="text-link" href="#/settings">修改标准时间 ${icon('chev-right')}</a></div>${body}`;
}
function attendanceDailyHtml() {
  const date = ui.attendance.date || todayStr();
  const emps = activeEmployees();
  const c = homeCounts();
  // 用所选日期重新计算统计，而不是只算今天
  const day = state.attendance[date] || {};
  const leave = ['请假', '休息', '缺勤'];
  const present = emps.filter((e) => day[e.id]?.in && !leave.includes(day[e.id]?.leave)).length;
  const onLeave = emps.filter((e) => leave.includes(day[e.id]?.leave)).length;
  const notClocked = emps.filter((e) => !day[e.id]?.in && !day[e.id]?.out && !day[e.id]?.leave).length;
  const datebar = `<div class="att-datebar"><button type="button" class="icon-btn" data-action="att-prev-day" title="前一天" aria-label="前一天">${icon('chev-left')}</button><input class="input" id="att-date" type="date" value="${esc(date)}" aria-label="考勤日期"><button type="button" class="icon-btn" data-action="att-next-day" title="后一天" aria-label="后一天">${icon('chev-right')}</button><button type="button" class="btn btn-soft btn-sm" data-action="att-today">今天</button><span class="chip chip-plain">${esc(weekdayCN(date))}</span></div>`;
  const stats = `<div class="att-stats"><div class="att-stat"><span class="stat-ico">${icon('users')}</span><div><div class="n">${emps.length}</div><div class="l">在职员工</div></div></div><div class="att-stat"><span class="stat-ico">${icon('check')}</span><div><div class="n">${present}</div><div class="l">已到岗</div></div></div><div class="att-stat"><span class="stat-ico amber">${icon('clock')}</span><div><div class="n">${notClocked}</div><div class="l">未打卡</div></div></div><div class="att-stat"><span class="stat-ico purple">${icon('calendar')}</span><div><div class="n">${onLeave}</div><div class="l">请假 / 休息 / 缺勤</div></div></div></div>`;
  let table;
  if (!emps.length) {
    table = `<div class="card">${showEmpty('users', '还没有员工', '先在员工名单里添加员工，每日打卡表就会自动出现每个人的一行。', `<button class="btn btn-primary btn-sm" data-action="new-employee">${icon('plus')}添加员工</button>`)}</div>`;
  } else {
    table = `<div class="table-wrap"><table class="table table-att"><thead><tr><th>员工</th><th>上班时间</th><th>下班时间</th><th>状态</th><th>标记</th><th>备注</th><th>快捷打卡</th></tr></thead><tbody>${emps.map((e) => {
      const rec = day[e.id] || {}; const st = attendanceCalc(day[e.id]);
      return `<tr data-emp-id="${e.id}"><td><div class="att-who"><span class="avatar">${esc(firstChar(e.name))}</span><div><b>${esc(e.name)}</b>${e.role ? `<small>${esc(e.role)}</small>` : ''}</div></div></td>
        <td><div class="att-inline"><input class="input" type="time" data-att-field="in" data-emp-id="${e.id}" value="${esc(rec.in || '')}" aria-label="${esc(e.name)} 上班时间"><button class="btn btn-soft btn-sm" data-action="att-clock" data-kind="in" data-emp-id="${e.id}">上班</button></div></td>
        <td><div class="att-inline"><input class="input" type="time" data-att-field="out" data-emp-id="${e.id}" value="${esc(rec.out || '')}" aria-label="${esc(e.name)} 下班时间"><button class="btn btn-soft btn-sm" data-action="att-clock" data-kind="out" data-emp-id="${e.id}">下班</button></div></td>
        <td><span class="chip ${st.cls}">${esc(st.label)}</span></td>
        <td><select class="input att-leave" data-att-field="leave" data-emp-id="${e.id}" aria-label="${esc(e.name)} 考勤标记"><option value="">—</option>${LEAVE_OPTIONS.map((o) => `<option value="${o}" ${rec.leave === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td>
        <td><input class="input att-note" data-att-field="note" data-emp-id="${e.id}" maxlength="120" value="${esc(rec.note || '')}" placeholder="备注（可选）" aria-label="${esc(e.name)} 备注"></td>
        <td><div class="att-quick"><button class="btn btn-primary btn-sm" data-action="att-clock" data-kind="in" data-emp-id="${e.id}">上班打卡</button><button class="btn btn-secondary btn-sm" data-action="att-clock" data-kind="out" data-emp-id="${e.id}">下班打卡</button></div></td></tr>`;
    }).join('')}</tbody></table></div>`;
  }
  return `<section class="card card-pad"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px">${datebar}<button class="btn btn-secondary btn-sm" data-action="att-tab" data-value="employees">${icon('users')}员工名单</button></div>${stats}${table}<div class="hint-banner" style="margin-top:14px">${icon('info')}<div>时间可以直接输入，也可以点“上班打卡 / 下班打卡”填入当前时间。状态按标准时间自动判断：迟到、早退、正常、请假、休息、缺勤等；所有修改立即保存。</div></div></section>`;
}
function attendanceMonthlyHtml() {
  const month = ui.attendance.month || currentMonth();
  const stats = monthlyStats(month);
  const body = stats.length ? `<div class="table-wrap"><table class="table table-monthly"><thead><tr><th>员工</th><th>出勤天数</th><th>迟到次数</th><th>早退次数</th><th>请假</th><th>休息</th><th>缺勤</th><th>总工时（小时）</th></tr></thead><tbody>${stats.map((s) => `<tr><td><div class="att-who"><span class="avatar">${esc(firstChar(s.emp.name))}</span><div><b>${esc(s.emp.name)}</b>${s.emp.active === false ? '<small>已停用</small>' : ''}</div></div></td><td class="mono-num">${s.attendance}</td><td class="mono-num">${s.late}</td><td class="mono-num">${s.early}</td><td class="mono-num">${s.leave}</td><td class="mono-num">${s.rest}</td><td class="mono-num">${s.absent}</td><td class="mono-num">${minutesToHoursText(s.minutes)}</td></tr>`).join('')}</tbody></table></div>` : showEmpty('users', '还没有可汇总的员工', '先添加员工并录入考勤记录，再回来查看月度汇总。', `<button class="btn btn-primary btn-sm" data-action="new-employee">${icon('plus')}添加员工</button>`);
  return `<section class="card card-pad"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px"><input class="input" id="att-month" type="month" value="${esc(month)}" aria-label="汇总月份"><span class="chip chip-plain">${esc(month)}</span><span class="spacer"></span><span class="table-summary">出勤天数：有上班时间且未标记请假 / 休息 / 缺勤</span></div>${body}<div class="hint-banner" style="margin-top:16px">${icon('info')}<div>总工时 = 有上班和下班时间的记录合计（下班晚于上班才计入）。当前标准上下班时间：${esc(state.settings.workStart)} – ${esc(state.settings.workEnd)}。</div></div></section>`;
}
function attendanceEmployeesHtml() {
  const list = state.employees;
  return `<section class="card card-pad"><div class="card-head"><div><h3>${icon('users')}员工名单</h3><div class="card-sub" style="margin-top:4px">在职 ${activeEmployees().length} 人 · 共 ${list.length} 人。停用后保留历史考勤记录。</div></div><button class="btn btn-primary btn-sm" data-action="new-employee">${icon('plus')}添加员工</button></div>
    ${list.length ? list.slice().sort((a, b) => (a.active === false) - (b.active === false) || String(a.name).localeCompare(String(b.name), 'zh-CN')).map((e) => `<div class="emp-card"><span class="avatar">${esc(firstChar(e.name))}</span><div style="flex:1;min-width:0"><div class="ename">${esc(e.name)} <span class="chip ${e.active === false ? 'chip-plain' : 'chip-green'}" style="margin-left:4px">${e.active === false ? '停用' : '在职'}</span></div><div class="emeta">${esc(e.role || '未填写岗位 / 班组')}</div></div><button class="btn btn-secondary btn-sm" data-action="edit-employee" data-id="${e.id}">${icon('edit')}编辑</button>${e.active === false ? `<button class="btn btn-soft btn-sm" data-action="toggle-employee" data-id="${e.id}">恢复在职</button>` : `<button class="btn btn-ghost btn-sm" data-action="toggle-employee" data-id="${e.id}">停用</button>`}</div>`).join('') : showEmpty('users', '还没有员工', '添加公司员工名单后，就能在每日打卡里一页记录所有人的上下班。', `<button class="btn btn-primary btn-sm" data-action="new-employee">${icon('plus')}添加第一个员工</button>`)}
  </section>`;
}
function openEmployeeModal(id = null) {
  const e = id ? state.employees.find((x) => x.id === id) : null;
  if (id && !e) { toast('员工不存在', 'error'); return; }
  const v = e || { name: '', role: '', active: true };
  openModal(`${modalHead(e ? '编辑员工' : '添加员工', '员工资料只保存在本机。')}
    <form data-form="employee" autocomplete="off" data-editing-id="${e ? e.id : ''}">
      <div class="modal-body"><div class="form-grid">
        <label class="field span-all"><span class="label">姓名 *</span><input class="input" name="name" maxlength="30" value="${esc(v.name)}" required autofocus placeholder="员工姓名"></label>
        <label class="field span-all"><span class="label">岗位 / 班组</span><input class="input" name="role" maxlength="40" value="${esc(v.role)}" placeholder="例如：安装一组、销售、客服"></label>
        <label class="check-row span-all"><input type="checkbox" name="active" ${v.active !== false ? 'checked' : ''}>在职（取消勾选为停用，保留历史考勤）</label>
        <div class="form-error span-all"></div>
      </div></div>
      <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}保存员工</button></div>
    </form>`, 'modal-sm');
}
async function submitEmployeeForm(form) {
  const fd = new FormData(form); const name = String(fd.get('name') || '').trim();
  if (!name) { setFormError(form, '请填写员工姓名。'); return; }
  const data = { name, role: String(fd.get('role') || '').trim(), active: fd.get('active') === 'on' };
  const id = form.dataset.editingId || '';
  if (id) { const e = state.employees.find((x) => x.id === id); if (!e) { toast('员工不存在', 'error'); closeModal(); return; } Object.assign(e, data, { updatedAt: nowISO() }); }
  else state.employees.push({ id: uid('e'), ...data, createdAt: nowISO() });
  await saveState(); closeModal(); render(); toast(id ? '员工信息已更新' : '员工已添加');
}
async function attSetRecord(date, empId, field, value) {
  const rec = ensureAttRecord(date, empId); rec[field] = value;
  await saveState();
}
async function attClock(empId, kind) {
  const emp = getEmployee(empId); if (!emp) return;
  const date = ui.attendance.date || todayStr(); const rec = ensureAttRecord(date, empId);
  rec[kind] = currentHHMM(); if (rec.leave) rec.leave = '';
  await saveState(); render(); toast(`${emp.name} ${kind === 'in' ? '上班' : '下班'}打卡已记录 ${rec[kind]}`);
}
async function attToggleEmployee(id) {
  const e = getEmployee(id); if (!e) return;
  e.active = e.active === false; await saveState(); render(); toast(e.active ? `${e.name} 已恢复在职` : `${e.name} 已停用，历史考勤保留`);
}
async function handleAttendanceAction(action, target) {
  if (action === 'att-tab') { ui.attendance.tab = target.dataset.value || 'daily'; render(); return true; }
  if (action === 'att-prev-day') { ui.attendance.date = shiftDate(ui.attendance.date || todayStr(), -1); render(); return true; }
  if (action === 'att-next-day') { ui.attendance.date = shiftDate(ui.attendance.date || todayStr(), 1); render(); return true; }
  if (action === 'att-today') { ui.attendance.date = todayStr(); render(); return true; }
  if (action === 'att-clock') { await attClock(target.dataset.empId, target.dataset.kind); return true; }
  if (action === 'new-employee') { openEmployeeModal(); return true; }
  if (action === 'edit-employee') { openEmployeeModal(target.dataset.id); return true; }
  if (action === 'toggle-employee') { await attToggleEmployee(target.dataset.id); return true; }
  return null;
}

/* ============================================================
   现场照片、拍照、水印与今日施工
   ============================================================ */
let cameraStream = null;
let cameraShotBlob = null;
let cameraShotTakenAt = null;
let cameraContext = null;

function getPhoto(id) { return state.photos.find((p) => p.id === id) || null; }
function photoProjectLabel(ph) { return ph.projectId ? (getProject(ph.projectId)?.name || '已删除项目') : '未关联项目'; }
function photoSourceLabel(src) { return src === 'camera' ? '相机拍摄' : '上传'; }
function addPhotoRecord(data) {
  const ph = { id: uid('ph'), fileId: data.fileId, projectId: data.projectId || null, reportId: data.reportId || null, stepId: data.stepId || null, stepName: data.stepName || '', date: data.date || todayStr(), takenAt: data.takenAt || nowISO(), address: data.address || '', team: data.team || state.settings.teamName || '', source: data.source || 'upload' };
  state.photos.push(ph); return ph;
}
function removePhotoFromReports(photoId) {
  for (const r of state.reports) {
    if (Array.isArray(r.photoOrder)) r.photoOrder = r.photoOrder.filter((id) => id !== photoId);
    if (r.stepEntries && typeof r.stepEntries === 'object') for (const key of Object.keys(r.stepEntries)) { const e = r.stepEntries[key]; if (e && Array.isArray(e.photos)) e.photos = e.photos.filter((id) => id !== photoId); }
    if (r.photos && typeof r.photos === 'object') for (const key of Object.keys(r.photos)) { if (r.photos[key] === photoId) r.photos[key] = null; }
  }
}
async function deletePhotoRecord(photoId) {
  const ph = getPhoto(photoId); if (!ph) return;
  state.photos = state.photos.filter((p) => p.id !== photoId);
  removePhotoFromReports(photoId);
  await deleteFile(ph.fileId);
}
async function saveUploadedPhotos(files, ctx = {}) {
  let added = 0;
  for (const f of Array.from(files || [])) {
    if (!f) continue;
    if (f.type && !f.type.startsWith('image/')) { toast(`已跳过非图片文件：${f.name}`, 'error'); continue; }
    const meta = await storeBlob(f, f.name || '现场照片');
    const ph = addPhotoRecord({ fileId: meta.id, projectId: ctx.projectId || null, reportId: ctx.reportId || null, stepId: ctx.stepId || null, stepName: ctx.stepName || '', date: ctx.date || todayStr(), takenAt: nowISO(), address: ctx.address || '', team: state.settings.teamName, source: 'upload' });
    if (ctx.reportId && typeof attachPhotoToReport === 'function') attachPhotoToReport(ctx.reportId, ctx.stepId, ph.id);
    added++;
  }
  await saveState();
  return added;
}
function todayFilteredPhotos() {
  let arr = todayPhotos();
  if (ui.today.project === 'none') arr = arr.filter((p) => !p.projectId);
  else if (ui.today.project !== 'all') arr = arr.filter((p) => p.projectId === ui.today.project);
  return arr;
}
function todayPageHtml() {
  const all = todayPhotos(); const shown = todayFilteredPhotos();
  const projectCovered = new Set(all.map((p) => p.projectId).filter(Boolean)).size;
  const today = todayStr();
  const reportCount = state.reports.filter((r) => r.date === today).length;
  const projectOptions = `<option value="all">全部项目</option>${state.projects.map((p) => `<option value="${p.id}" ${ui.today.project === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="none" ${ui.today.project === 'none' ? 'selected' : ''}>未关联项目</option>`;
  return `<header class="page-head"><div><div class="page-kicker">ON SITE</div><h1 class="page-title">今日施工</h1><p class="page-sub">今日施工就是今天的现场照片：拍完立即出现在这里，不用再手填施工计划。</p></div><div class="page-actions"><button class="btn btn-primary" data-action="open-camera">${icon('camera')}现场拍照</button></div></header>
    <section class="today-hero"><div><div class="t-date">${todayDateCN()}</div><h2>把今天现场的样子留下来</h2><p>相机拍完立即同步到下面，团队、地址、时间水印已经印在照片上。</p></div><button class="hero-btn primary" data-action="open-camera">${icon('camera')}拍第一张</button></section>
    <div class="att-stats"><div class="att-stat"><span class="stat-ico">${icon('camera')}</span><div><div class="n">${all.length}</div><div class="l">今日照片</div></div></div><div class="att-stat"><span class="stat-ico blue">${icon('folder')}</span><div><div class="n">${projectCovered}</div><div class="l">覆盖项目</div></div></div><div class="att-stat"><span class="stat-ico amber">${icon('file')}</span><div><div class="n">${reportCount}</div><div class="l">今日施工汇报</div></div></div></div>
    <div class="toolbar"><select class="input" id="today-project-filter" aria-label="按项目筛选照片" style="min-width:200px">${projectOptions}</select><span class="spacer"></span><span class="table-summary">显示 <strong>${shown.length}</strong> 张</span></div>
    ${shown.length ? `<div class="photo-grid">${shown.map((ph) => {
      const dt = new Date(ph.takenAt); const time = isNaN(dt) ? '' : dt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      return `<article class="photo-card" data-photo-id="${ph.id}"><button class="ph-img" data-action="view-photo" data-id="${ph.id}" title="查看大图"><img data-file="${ph.fileId}" alt="现场照片"></button><div class="ph-info"><div class="ph-project"><span>${esc(photoProjectLabel(ph))}</span><span class="chip ${ph.source === 'camera' ? 'chip-green' : 'chip-blue'}" style="margin-left:auto">${photoSourceLabel(ph.source)}</span></div><div class="ph-meta">${icon('clock')}${esc(ph.date || '')} ${esc(time)}</div>${ph.address ? `<div class="ph-meta">${icon('pin')}${esc(ph.address)}</div>` : ''}${ph.stepName ? `<div class="ph-meta">${icon('file')}${esc(ph.stepName)}</div>` : ''}<div class="ph-actions"><button class="icon-btn" data-action="download-photo" data-id="${ph.id}" title="下载原图" aria-label="下载原图">${icon('download')}</button><button class="icon-btn is-danger" data-action="delete-photo" data-id="${ph.id}" title="删除照片" aria-label="删除照片">${icon('trash')}</button></div></div></article>`;
    }).join('')}</div>` : all.length ? showEmpty('search', '没有符合筛选的今日照片', '切换项目筛选查看其它照片。') : showEmpty('camera', '今天还没有现场照片', '点“现场拍照”，地址确认后拍摄；保存后照片会立刻出现在这里，并计入对应项目的现场照片。', `<button class="btn btn-primary btn-sm" data-action="open-camera">${icon('camera')}现场拍照</button>`)}
  `;
}
function openPhotoModal(id) {
  const ph = getPhoto(id); if (!ph) { toast('照片不存在或已删除', 'error'); return; }
  const dt = new Date(ph.takenAt); const when = isNaN(dt) ? ph.date : fmtFullDateTime(dt);
  openModal(`${modalHead('现场照片', `${photoProjectLabel(ph)} · ${esc(ph.date || '')}`, { kicker: 'SITE PHOTO' })}
    <div class="modal-body photo-viewer"><img data-file="${ph.fileId}" alt="现场照片"><div class="photo-viewer-meta"><div><b>项目：</b>${esc(photoProjectLabel(ph))}</div><div><b>来源：</b>${photoSourceLabel(ph.source)}</div><div><b>拍摄时间：</b>${esc(when)}</div><div><b>团队：</b>${esc(ph.team || '—')}</div><div><b>地址：</b>${esc(ph.address || '—')}</div><div><b>工序：</b>${esc(ph.stepName || '—')}</div><div><b>文件：</b>${esc(fileName(ph.fileId))}</div><div><b>施工日期：</b>${esc(ph.date || '—')}</div></div></div>
    <div class="modal-foot"><button class="btn btn-outline-danger btn-sm" data-action="delete-photo" data-id="${ph.id}">${icon('trash')}删除</button><span class="spacer"></span><button class="btn btn-secondary" data-action="close-modal">关闭</button><button class="btn btn-primary" data-action="download-photo" data-id="${ph.id}">${icon('download')}下载原图</button></div>`, 'modal-wide');
}
async function confirmDeletePhoto(id) {
  const ph = getPhoto(id); if (!ph) return;
  showConfirm('删除照片', `确认删除这张现场照片吗？\n\n删除后，它也会从今日施工、项目现场照片和所属施工汇报的工序照片中移除。`, async () => {
    await deletePhotoRecord(id); await saveState(); closeModal(); render(); toast('照片已删除');
  }, { danger: true, confirmLabel: '删除照片' });
}
function stopCameraPreview() {
  if (cameraStream) { try { cameraStream.getTracks().forEach((t) => t.stop()); } catch (_) {} }
  cameraStream = null; cameraShotBlob = null; cameraShotTakenAt = null;
}
function cameraWatermarkText(address) { return `团队：${state.settings.teamName || '施工团队'}\n地址：${address || '（待填写）'}\n时间：${fmtFullDateTime(cameraShotTakenAt || new Date())}`; }
function openCameraModal(opts = {}) {
  stopCameraPreview();
  cameraContext = { projectId: opts.projectId || null, reportId: opts.reportId || null, stepId: opts.stepId || null, stepName: opts.stepName || '', date: opts.date || todayStr(), afterSave: opts.afterSave || null };
  const projects = state.projects;
  const sel = cameraContext.projectId || '';
  openModal(`${modalHead('现场拍照', '拍照时生成带团队、地址、时间水印的照片。第一次使用需要允许浏览器访问摄像头。', { kicker: 'CAMERA' })}
    <div class="modal-body">
      <div class="form-grid">
        <label class="field"><span class="label">所属项目（可选）</span><select class="input" id="camera-project"><option value="">未关联项目</option>${projects.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label class="field"><span class="label">拍摄地址 *</span><input class="input" id="camera-address" maxlength="120" value="${esc(state.meta.lastAddress || '')}" placeholder="例如：锦江上院 15-3-102" required></label>
      </div>
      <div class="camera-stage" id="camera-stage" style="margin-top:14px"><video id="camera-video" autoplay playsinline muted></video><img id="camera-shot" class="hidden" alt="拍后预览"><div class="camera-watermark-bar" id="camera-wm-preview"></div></div>
      <div id="camera-error" class="hint-banner amber hidden" style="margin-top:10px">${icon('warning')}<div><b>没有可用的摄像头画面。</b> 请检查摄像头是否连接、是否允许浏览器使用摄像头，或者改用下面的“从电脑选择照片”。</div></div>
      <div class="camera-controls"><button type="button" class="btn btn-primary" id="camera-capture-btn" data-action="camera-capture">${icon('camera')}拍摄</button><button type="button" class="btn btn-secondary hidden" id="camera-retake-btn" data-action="camera-retake">重拍</button><button type="button" class="btn btn-primary hidden" id="camera-save-btn" data-action="camera-save">${icon('save')}保存照片</button><label class="file-inline">${icon('upload')}从电脑选择照片<input type="file" id="camera-fallback-file" accept="image/*" multiple></label><span class="spacer"></span><span class="camera-note">照片会保存在这台电脑上</span></div>
      ${cameraContext.reportId ? `<div class="hint-banner" style="margin-top:10px">${icon('info')}<div>这张照片会归入当前施工汇报${cameraContext.stepName ? `的「${esc(cameraContext.stepName)}」工序` : ''}，同时出现在今日施工。</div></div>` : ''}
    </div>`, 'modal-wide', { onClose: () => { stopCameraPreview(); if (typeof cameraContext?.afterSave === 'function') { /* 保存后已单独调用 */ } render(); } });
  const addressEl = document.getElementById('camera-address'); const wm = document.getElementById('camera-wm-preview');
  const updatePreview = () => { if (wm) wm.textContent = `团队：${state.settings.teamName || '施工团队'} ｜ 地址：${addressEl?.value.trim() || '（待填写）'} ｜ 时间：${fmtFullDateTime(new Date())}`; };
  updatePreview(); addressEl?.addEventListener('input', updatePreview);
  startCameraPreview();
}
async function startCameraPreview() {
  const video = document.getElementById('camera-video'); const errBox = document.getElementById('camera-error');
  if (!video) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { errBox?.classList.remove('hidden'); return; }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    const modal = modalEl(); if (!modal.open || !document.getElementById('camera-video')) { cameraStream.getTracks().forEach((t) => t.stop()); cameraStream = null; return; }
    video.srcObject = cameraStream; await video.play().catch(() => {});
  } catch (err) {
    console.warn('摄像头不可用', err); errBox?.classList.remove('hidden');
    const btn = document.getElementById('camera-capture-btn'); if (btn) btn.disabled = true;
  }
}
function wrapCanvasText(ctx, text, maxWidth) {
  const lines = []; let line = '';
  for (const ch of Array.from(String(text || ''))) { if (ctx.measureText(line + ch).width > maxWidth && line) { lines.push(line); line = ch; } else line += ch; }
  if (line) lines.push(line);
  return lines;
}
function drawPhotoWatermark(canvas, opts) {
  const ctx = canvas.getContext('2d'); const W = canvas.width, H = canvas.height;
  const pad = Math.round(W * 0.028); const lineH = Math.round(Math.max(20, W * 0.030) * 1.32);
  ctx.font = `600 ${Math.max(20, Math.round(W * 0.030))}px "Microsoft YaHei", sans-serif`;
  ctx.textBaseline = 'top';
  const lines = [];
  for (const text of [`团队：${opts.team || '施工团队'}`, `地址：${opts.address || ''}`, `时间：${opts.time || ''}`]) lines.push(...wrapCanvasText(ctx, text, W - pad * 2 - 10));
  const bandH = pad * 2 + lines.length * lineH;
  const grad = ctx.createLinearGradient(0, H - bandH, 0, H); grad.addColorStop(0, 'rgba(6,18,14,0)'); grad.addColorStop(0.28, 'rgba(6,18,14,.62)'); grad.addColorStop(1, 'rgba(6,18,14,.84)');
  ctx.fillStyle = grad; ctx.fillRect(0, H - bandH, W, bandH);
  ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
  lines.forEach((ln, i) => ctx.fillText(ln, pad, H - bandH + pad + i * lineH));
  ctx.shadowColor = 'transparent';
}
function captureCameraFrame() {
  const video = document.getElementById('camera-video'); const img = document.getElementById('camera-shot');
  if (!video || !video.videoWidth) { toast('还没有摄像头画面，请稍等或改用从电脑选择照片', 'error'); return; }
  const address = String(document.getElementById('camera-address')?.value || '').trim();
  if (!address) { toast('请先填写拍摄地址', 'error'); document.getElementById('camera-address')?.focus(); return; }
  const w = video.videoWidth, h = video.videoHeight; const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(video, 0, 0, w, h);
  cameraShotTakenAt = new Date();
  drawPhotoWatermark(canvas, { team: state.settings.teamName, address, time: fmtFullDateTime(cameraShotTakenAt) });
  canvas.toBlob((blob) => { cameraShotBlob = blob; if (!img) return; img.src = URL.createObjectURL(blob); img.classList.remove('hidden'); video.classList.add('hidden'); document.getElementById('camera-capture-btn')?.classList.add('hidden'); document.getElementById('camera-retake-btn')?.classList.remove('hidden'); document.getElementById('camera-save-btn')?.classList.remove('hidden'); const wm = document.getElementById('camera-wm-preview'); if (wm) wm.classList.add('hidden'); }, 'image/jpeg', 0.9);
}
function retakeCamera() {
  cameraShotBlob = null; cameraShotTakenAt = null;
  const img = document.getElementById('camera-shot'); const video = document.getElementById('camera-video'); const wm = document.getElementById('camera-wm-preview');
  if (img) { img.classList.add('hidden'); img.removeAttribute('src'); } if (video) video.classList.remove('hidden'); if (wm) wm.classList.remove('hidden');
  document.getElementById('camera-capture-btn')?.classList.remove('hidden'); document.getElementById('camera-retake-btn')?.classList.add('hidden'); document.getElementById('camera-save-btn')?.classList.add('hidden');
}
async function saveCameraShot() {
  if (!cameraShotBlob) { toast('请先拍摄照片', 'error'); return; }
  const address = String(document.getElementById('camera-address')?.value || '').trim(); if (!address) { toast('请先填写拍摄地址', 'error'); return; }
  const projectId = document.getElementById('camera-project')?.value || null;
  const ctx = cameraContext || {};
  const name = `现场照片-${dateStr(new Date())}-${pad2(new Date().getHours())}${pad2(new Date().getMinutes())}${pad2(new Date().getSeconds())}.jpg`;
  const meta = await storeBlob(cameraShotBlob, name);
  const ph = addPhotoRecord({ fileId: meta.id, projectId, reportId: ctx.reportId || null, stepId: ctx.stepId || null, stepName: ctx.stepName || '', date: ctx.date || todayStr(), takenAt: (cameraShotTakenAt || new Date()).toISOString(), address, team: state.settings.teamName, source: 'camera' });
  if (ctx.reportId && typeof attachPhotoToReport === 'function') attachPhotoToReport(ctx.reportId, ctx.stepId, ph.id);
  state.meta.lastAddress = address;
  await saveState();
  toast(ctx.reportId ? '照片已保存，并加入当前工序；可以继续拍下一张' : '照片已保存，已出现在今日施工；可以继续拍下一张');
  retakeCamera();
}
async function handlePhotoAction(action, target) {
  if (action === 'open-camera') { openCameraModal({ projectId: target.dataset.projectId || null }); return true; }
  if (action === 'view-photo') { openPhotoModal(target.dataset.id); return true; }
  if (action === 'download-photo') { const ph = getPhoto(target.dataset.id); if (ph) await downloadFileById(ph.fileId, '现场照片.jpg'); return true; }
  if (action === 'delete-photo') { await confirmDeletePhoto(target.dataset.id); return true; }
  if (action === 'camera-capture') { captureCameraFrame(); return true; }
  if (action === 'camera-retake') { retakeCamera(); return true; }
  if (action === 'camera-save') { await saveCameraShot(); return true; }
  return null;
}
async function handleCameraFallbackFile(e) {
  const t = e.target; if (!t || t.id !== 'camera-fallback-file') return false;
  const files = Array.from(t.files || []); if (!files.length) return true;
  const ctx = { ...(cameraContext || {}), projectId: document.getElementById('camera-project')?.value || null, date: cameraContext?.date || todayStr() };
  const n = await saveUploadedPhotos(files, ctx);
  t.value = '';
  if (n > 0) toast(`已从电脑添加 ${n} 张照片`);
  closeModal();
  return true;
}

/* ============================================================
   产品 · 行业知识库
   ============================================================ */
function getKnowledge(id) { return state.knowledge.find((k) => k.id === id) || null; }
function kbAttachments(k) { return (k.attachments || []).map((id) => getFileMeta(id)).filter(Boolean); }
function filteredKnowledge() {
  const q = ui.knowledge.search.trim().toLowerCase();
  return state.knowledge.filter((k) => {
    if (ui.knowledge.category !== '全部' && k.category !== ui.knowledge.category) return false;
    if (ui.knowledge.favOnly && !k.favorite) return false;
    if (!q) return true;
    const attNames = (k.attachments || []).map((id) => fileName(id)).join(' ');
    return [k.title, (k.tags || []).join(' '), k.applicable, k.body, attNames].some((v) => String(v || '').toLowerCase().includes(q));
  }).sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}
function kbCardHtml(k) {
  const cover = k.coverFileId ? `<img data-file="${k.coverFileId}" alt="">` : esc(firstChar(k.title));
  const atts = kbAttachments(k);
  const kinds = Array.from(new Set(atts.map((m) => fileKind(m.type, m.name))));
  const kindNames = { image: '图片', video: '视频', pdf: 'PDF', word: 'Word', excel: 'Excel', file: '文件' };
  const tags = (k.tags || []).slice(0, 5).map((t) => `<span class="kb-tag">${esc(t)}</span>`).join('');
  return `<article class="kb-card" data-action="kb-open" data-id="${k.id}" tabindex="0" role="button" aria-label="查看资料：${esc(k.title)}">
    <div class="kb-cover ${k.coverFileId ? '' : 'placeholder'}">${cover}</div>
    <div class="kb-card-main">
      <div class="kb-card-title-row"><div class="kb-card-title">${esc(k.title)}</div><button type="button" class="icon-btn kb-fav-btn ${k.favorite ? 'is-starred' : ''}" data-action="kb-fav" data-id="${k.id}" title="${k.favorite ? '取消收藏' : '收藏'}" aria-label="${k.favorite ? '取消收藏' : '收藏'}">${icon('star')}</button></div>
      <div class="kb-card-tags">${k.pinned ? '<span class="kb-tag kb-tag-pin">置顶</span>' : ''}${tags}</div>
      ${k.applicable ? `<div class="kb-applicable"><b>适用产品：</b>${esc(k.applicable)}</div>` : ''}
      <div class="kb-card-foot"><span class="chip chip-plain">${esc(k.category)}</span>${atts.length ? `<span class="chip chip-plain">${icon('paperclip')}${atts.length} 个附件</span>` : ''}${kinds.length ? `<span class="muted">${kinds.map((x) => kindNames[x] || '文件').join(' / ')}</span>` : ''}<span class="spacer"></span><span>${esc(fmtDateTimeCN(k.updatedAt))}</span></div>
    </div>
  </article>`;
}
function knowledgeListHtml() {
  const list = filteredKnowledge();
  if (list.length) return list.map(kbCardHtml).join('');
  if (!state.knowledge.length) return showEmpty('book', '资料库还是空的', '上传第一份产品介绍、施工安装说明或检测报告，之后就能随时搜索查看。', `<button class="btn btn-primary btn-sm" data-action="new-knowledge">${icon('upload')}上传资料</button>`);
  return showEmpty('search', '没有找到匹配的资料', '换一个关键词，或者切换分类和收藏筛选看看。', `<button class="btn btn-soft btn-sm" data-action="kb-reset-filter">清除筛选</button>`);
}
function knowledgePageHtml() {
  const cats = ['全部', ...state.settings.knowledgeCategories];
  const s = state.settings;
  return `<header class="page-head"><div><div class="page-kicker">PRODUCT LIBRARY</div><h1 class="page-title">产品</h1><p class="page-sub">产品介绍、营销资料、施工安装、检测报告……行业知识任你搜。</p></div><div class="page-actions"><button class="btn btn-primary" data-action="new-knowledge">${icon('upload')}上传资料</button></div></header>
    <div class="kb-board">
      <div class="kb-brandbar"><span class="kb-logo">${esc((s.companyName || '企业').slice(0, 6))}</span><h2>企业知识库</h2><span class="spacer"></span><span class="muted small">${state.knowledge.length} 条资料</span></div>
      <div class="kb-notice">${icon('info')}<span>${s.announcement ? esc(s.announcement) : '暂无公告'}</span><span class="spacer"></span><button type="button" class="icon-btn" data-action="kb-edit-announcement" title="编辑公告" aria-label="编辑公告">${icon('edit')}</button></div>
      <div class="kb-tools">
        <div class="kb-search">${icon('search')}<input id="kb-search" type="search" placeholder="行业知识任你搜" value="${esc(ui.knowledge.search)}" autocomplete="off" aria-label="搜索产品资料"></div>
        <div class="kb-cats">${cats.map((c) => `<button type="button" class="kb-cat ${ui.knowledge.category === c ? 'active' : ''}" data-action="kb-category" data-value="${esc(c)}">${esc(c)}</button>`).join('')}<button type="button" class="kb-cat kb-cat-fav ${ui.knowledge.favOnly ? 'active' : ''}" data-action="kb-fav-filter">${icon('star','icon-sm')}只看收藏</button></div>
      </div>
      <div class="kb-list-wrap">
        <div class="kb-summary"><span>共 <strong id="kb-count">${filteredKnowledge().length}</strong> 条资料</span><span class="kb-summary-tools">${ui.knowledge.search ? `搜索“${esc(ui.knowledge.search)}”` : ''}${ui.knowledge.category !== '全部' ? `分类：${esc(ui.knowledge.category)}` : ''}</span></div>
        <div class="kb-list" id="kb-list">${knowledgeListHtml()}</div>
      </div>
    </div>`;
}
function refreshKnowledgeList() {
  const list = document.getElementById('kb-list'); if (!list) return;
  list.innerHTML = knowledgeListHtml(); hydrateFiles(list);
  const c = document.getElementById('kb-count'); if (c) c.textContent = String(filteredKnowledge().length);
}
function openKnowledgeModal(id = null) {
  const k = id ? getKnowledge(id) : null;
  if (id && !k) { toast('资料不存在或已删除', 'error'); return; }
  const v = k || { title: '', category: state.settings.knowledgeCategories[0] || '产品介绍', tags: [], pinned: false, applicable: '', body: '', coverFileId: null, attachments: [] };
  const atts = kbAttachments(v);
  const cats = state.settings.knowledgeCategories;
  openModal(`${modalHead(k ? '编辑资料' : '上传资料', '图文可以直接写在下面，也可以只上传附件。附件保存在这台电脑上。', { kicker: 'KNOWLEDGE' })}
    <form data-form="knowledge" autocomplete="off" data-editing-id="${k ? k.id : ''}">
      <div class="modal-body"><div class="form-grid">
        <label class="field span-all"><span class="label">标题 *</span><input class="input" name="title" maxlength="160" value="${esc(v.title)}" required autofocus placeholder="例如：窗户简易遥控器使用说明"></label>
        <label class="field"><span class="label">分类 *</span><select class="input" name="category">${(cats.includes(v.category) ? cats : [v.category, ...cats]).map((c) => `<option value="${esc(c)}" ${c === v.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <label class="field"><span class="label">适用产品</span><input class="input" name="applicable" maxlength="120" value="${esc(v.applicable)}" placeholder="例如：天幕系列窗户"></label>
        <label class="field span-all"><span class="label">标签 <span class="hint">用逗号或顿号分隔，如：施工安装说明、产品指导手册</span></span><input class="input" name="tags" value="${esc((v.tags || []).join('、'))}" placeholder="施工安装说明、产品指导手册"></label>
        <label class="check-row span-all"><input type="checkbox" name="pinned" ${v.pinned ? 'checked' : ''}>置顶（排在资料列表最前面）</label>
        <label class="field span-all"><span class="label">正文 / 资料说明</span><textarea class="input" name="body" rows="5" maxlength="12000" placeholder="直接写资料内容、使用说明或摘要。">${esc(v.body)}</textarea></label>
        <label class="field span-all"><span class="label">封面图 <span class="hint">可选；不选则显示文字占位图</span></span><label class="file-inline">${icon('image')}选择封面图片<input type="file" name="cover" accept="image/*"></label>${v.coverFileId ? `<div class="muted small" style="margin-top:4px">已有封面：${esc(fileName(v.coverFileId))}（重新选择会替换）</div>` : ''}</label>
        <label class="field span-all"><span class="label">附件 <span class="hint">PDF、Word、Excel、图片、视频等，可多选</span></span><label class="file-inline">${icon('paperclip')}选择附件文件<input type="file" name="attachments" multiple></label>${atts.length ? `<div class="muted small" style="margin-top:5px;line-height:1.8">已有 ${atts.length} 个附件：${atts.map((m) => esc(m.name)).join('、')}<br>（新增附件会追加；删除附件请在资料详情里操作）</div>` : ''}</label>
        <div class="hint-banner span-all">${icon('info')}<div>图片可以直接查看，视频可以直接播放，PDF 会在资料详情里内嵌预览；Word、Excel 等可下载。</div></div>
        <div class="form-error span-all"></div>
      </div></div>
      <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}保存资料</button></div>
    </form>`, 'modal-wide');
}
async function submitKnowledgeForm(form) {
  const fd = new FormData(form); const title = String(fd.get('title') || '').trim();
  if (!title) { setFormError(form, '请填写资料标题。'); return; }
  const editingId = form.dataset.editingId || null;
  const item = editingId ? getKnowledge(editingId) : null;
  if (editingId && !item) { toast('资料不存在', 'error'); closeModal(); return; }
  const data = { title, category: String(fd.get('category') || state.settings.knowledgeCategories[0] || '产品介绍'), tags: Array.from(new Set(String(fd.get('tags') || '').split(/[,，、;；\n]+/).map((s) => s.trim()).filter(Boolean))), pinned: fd.get('pinned') === 'on', applicable: String(fd.get('applicable') || '').trim(), body: String(fd.get('body') || '').trim() };
  const target = item || { id: uid('k'), favorite: false, coverFileId: null, attachments: [], createdAt: nowISO() };
  Object.assign(target, data, { updatedAt: nowISO() });
  const coverInput = form.querySelector('input[name="cover"]'); const coverFile = coverInput?.files?.[0];
  if (coverFile) { const meta = await storeBlob(coverFile, coverFile.name || '封面图'); target.coverFileId = meta.id; }
  const attInput = form.querySelector('input[name="attachments"]'); const attFiles = attInput?.files ? Array.from(attInput.files) : [];
  for (const f of attFiles) { const meta = await storeBlob(f, f.name || '附件'); target.attachments.push(meta.id); }
  if (!item) state.knowledge.push(target);
  await saveState(); closeModal(); render(); toast(item ? '资料已更新' : '资料已上传');
}
function attachmentRowHtml(itemId, meta) {
  const kind = fileKind(meta.type, meta.name); const iconName = kind === 'image' ? 'image' : kind === 'video' ? 'video' : kind === 'pdf' ? 'file' : kind === 'word' ? 'file' : kind === 'excel' ? 'list' : 'paperclip';
  return `<div class="kb-attach"><span class="aticon">${icon(iconName)}</span><span class="aname" title="${esc(meta.name)}">${esc(meta.name)}</span><span class="asize">${fmtFileSize(meta.size)}</span><button type="button" class="icon-btn" data-action="download-file" data-file-id="${meta.id}" title="下载附件" aria-label="下载附件">${icon('download')}</button><button type="button" class="icon-btn is-danger" data-action="kb-remove-attachment" data-id="${itemId}" data-file-id="${meta.id}" title="删除附件" aria-label="删除附件">${icon('trash')}</button></div>`;
}
function openKnowledgeDetail(id) {
  const k = getKnowledge(id); if (!k) { toast('资料不存在', 'error'); return; }
  const atts = kbAttachments(k);
  const media = atts.map((m) => {
    const kind = fileKind(m.type, m.name);
    if (kind === 'image') return `<img data-file="${m.id}" alt="${esc(m.name)}" style="max-width:100%;max-height:420px;object-fit:contain;border-radius:12px;background:var(--surface-2);display:block;margin:0 auto">`;
    if (kind === 'video') return `<video class="kb-media" data-file="${m.id}" controls preload="metadata"></video>`;
    if (kind === 'pdf') return `<iframe class="kb-pdf" data-file="${m.id}" title="${esc(m.name)}"></iframe>`;
    return '';
  }).filter(Boolean).join('');
  openModal(`${modalHead(k.title, `${esc(k.category)} · 更新于 ${esc(fmtDateTimeCN(k.updatedAt))}`, { kicker: '资料详情' })}
    <div class="modal-body"><div class="kb-detail">
      ${k.coverFileId ? `<img class="kb-detail-cover" data-file="${k.coverFileId}" alt="封面">` : ''}
      <div class="kb-card-tags">${k.pinned ? '<span class="kb-tag">置顶</span>' : ''}${(k.tags || []).map((t) => `<span class="kb-tag">${esc(t)}</span>`).join('')}${k.favorite ? '<span class="kb-tag">已收藏</span>' : ''}</div>
      ${k.applicable ? `<div class="kb-applicable"><b>适用产品：</b>${esc(k.applicable)}</div>` : ''}
      ${k.body ? `<div class="kb-detail-body">${esc(k.body)}</div>` : ''}
      ${media ? `<div style="display:flex;flex-direction:column;gap:12px">${media}</div>` : ''}
      ${atts.length ? `<div><div class="field-label" style="margin-bottom:7px">附件（${atts.length}）</div><div class="kb-attach-list">${atts.map((m) => attachmentRowHtml(k.id, m)).join('')}</div></div>` : ''}
      ${!k.body && !atts.length ? '<p class="muted small">这条资料还没有正文或附件，点击“编辑资料”补充内容。</p>' : ''}
    </div></div>
    <div class="modal-foot"><button class="btn btn-outline-danger btn-sm" data-action="delete-knowledge" data-id="${k.id}">${icon('trash')}删除</button><span class="spacer"></span><button class="btn btn-secondary" data-action="kb-fav" data-id="${k.id}">${icon('star')}${k.favorite ? '取消收藏' : '收藏'}</button><button class="btn btn-secondary" data-action="edit-knowledge" data-id="${k.id}">${icon('edit')}编辑资料</button><button class="btn btn-primary" data-action="close-modal">关闭</button></div>`, 'modal-wide', { kind: 'kb-detail' });
}
function openAnnouncementModal() {
  openModal(`${modalHead('编辑资料库公告', '公告显示在产品资料库顶部。')}
    <form data-form="knowledge-announcement"><div class="modal-body"><label class="field"><span class="label">公告文字</span><textarea class="input" name="announcement" rows="3" maxlength="200" autofocus placeholder="例如：2026年工程产品指导手册已上传，欢迎查阅">${esc(state.settings.announcement)}</textarea></label></div><div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}保存公告</button></div></form>`, 'modal-sm');
}
async function submitKnowledgeAnnouncement(form) {
  state.settings.announcement = String(new FormData(form).get('announcement') || '').trim();
  await saveState(); closeModal(); render(); toast('公告已更新');
}
async function deleteKnowledgeById(id) {
  const k = getKnowledge(id); if (!k) return;
  showConfirm('删除资料', `确认删除「${k.title}」吗？\n\n这条资料的封面和附件也会一并删除，不能撤销。`, async () => {
    const fileIds = [...(k.attachments || []), ...(k.coverFileId ? [k.coverFileId] : [])];
    state.knowledge = state.knowledge.filter((x) => x.id !== id);
    for (const fid of fileIds) await deleteFile(fid);
    await saveState(); closeModal(); render(); toast('资料已删除');
  }, { danger: true, confirmLabel: '删除资料' });
}
async function handleKnowledgeAction(action, target) {
  if (action === 'kb-category') { ui.knowledge.category = target.dataset.value || '全部'; render(); return true; }
  if (action === 'kb-fav-filter') { ui.knowledge.favOnly = !ui.knowledge.favOnly; render(); return true; }
  if (action === 'kb-reset-filter') { ui.knowledge.search = ''; ui.knowledge.category = '全部'; ui.knowledge.favOnly = false; render(); return true; }
  if (action === 'kb-open') { openKnowledgeDetail(target.dataset.id); return true; }
  if (action === 'kb-fav') {
    const k = getKnowledge(target.dataset.id); if (!k) return true; k.favorite = !k.favorite; await saveState();
    if (modalEl().open && modalEl().dataset.kind === 'kb-detail') openKnowledgeDetail(k.id); else refreshKnowledgeList();
    return true;
  }
  if (action === 'new-knowledge') { openKnowledgeModal(); return true; }
  if (action === 'edit-knowledge') { openKnowledgeModal(target.dataset.id); return true; }
  if (action === 'delete-knowledge') { await deleteKnowledgeById(target.dataset.id); return true; }
  if (action === 'kb-edit-announcement') { openAnnouncementModal(); return true; }
  if (action === 'download-file') { await downloadFileById(target.dataset.fileId); return true; }
  if (action === 'kb-remove-attachment') {
    const k = getKnowledge(target.dataset.id); const fid = target.dataset.fileId; if (!k) return true;
    k.attachments = (k.attachments || []).filter((x) => x !== fid); await deleteFile(fid); k.updatedAt = nowISO(); await saveState(); openKnowledgeDetail(k.id); toast('附件已删除'); return true;
  }
  return null;
}

/* ============================================================
   完整备份、恢复、清空与示例数据
   ============================================================ */
function dataStorageHtml() {
  const files = state.files || []; const totalBytes = files.reduce((s, f) => s + (Number(f.size) || 0), 0);
  const reading = typeof readingOverallStats === 'function' ? readingOverallStats() : { totalBooks: 0, finished: 0, notes: [], logs: [] };
  return `<div class="storage-line"><span>本机存储占用（估算）</span><span id="storage-estimate">正在读取…</span></div><div class="storage-meter"><i id="storage-bar" style="width:4%"></i></div>
    <div class="storage-line" style="margin-top:10px"><span>数据摘要</span><span>项目 ${state.projects.length} · 客户 ${state.customers.length} · 员工 ${state.employees.length} · 汇报 ${state.reports.length}</span></div>
    <div class="storage-line"><span>知识资料 ${state.knowledge.length} 条 · 照片 ${state.photos.length} 张 · 文件 ${files.length} 个（${fmtFileSize(totalBytes)}）</span><span></span></div>
    <div class="storage-line"><span>阅读：书籍 ${reading.totalBooks} 本 · 已读完 ${reading.finished} 本 · 笔记 ${reading.notes.length} 条 · 阅读记录 ${reading.logs.length} 条</span><span></span></div>
    <div class="storage-line"><span>上次导出备份：${state.meta.lastBackupAt ? esc(fmtDateTimeCN(state.meta.lastBackupAt)) : '从未导出'}</span><span></span></div>
    <div class="data-actions"><button type="button" class="btn btn-primary btn-sm" data-action="export-backup">${icon('download')}导出完整备份</button><button type="button" class="btn btn-secondary btn-sm" data-action="import-backup">${icon('upload')}从备份恢复</button><button type="button" class="btn btn-secondary btn-sm" data-action="seed-sample">${icon('spark')}载入示例数据</button><button type="button" class="btn btn-outline-danger btn-sm" data-action="clear-all">${icon('trash')}清空所有数据</button></div>
    <input type="file" id="backup-file-input" accept=".zip,application/zip" hidden>
    <p class="credits-note" style="margin-top:10px">完整备份包含所有模块的数据、照片、视频、签名、表库背景和附件。清理浏览器数据或删除应用文件夹前，请先导出备份。</p>`;
}
async function refreshStorageMeter() {
  const est = document.getElementById('storage-estimate'), bar = document.getElementById('storage-bar'); if (!est) return;
  try {
    if (navigator.storage && navigator.storage.estimate) { const { usage = 0, quota = 0 } = await navigator.storage.estimate(); est.textContent = quota ? `${fmtFileSize(usage)} / ${fmtFileSize(quota)}` : fmtFileSize(usage); if (bar && quota) bar.style.width = clamp(Math.ceil(usage / quota * 100), 2, 100) + '%'; }
    else est.textContent = '浏览器未提供估算';
  } catch (_) { est.textContent = '无法读取'; }
}
function stripTransientDeep(value) {
  if (Array.isArray(value)) return value.map(stripTransientDeep);
  if (value && typeof value === 'object' && !(value instanceof Blob)) { const out = {}; for (const k of Object.keys(value)) { if (k.startsWith('__')) continue; out[k] = stripTransientDeep(value[k]); } return out; }
  return value;
}
async function exportBackup() {
  try {
    toast('正在打包完整备份，请稍候…');
    const clean = stripTransientDeep(deepClone(state)); const zip = new JSZip();
    zip.file('data.json', JSON.stringify({ format: 'gongzuotai-backup', version: 1, exportedAt: nowISO(), state: clean }, null, 2), { compression: 'DEFLATE' });
    const folder = zip.folder('files'); let missing = 0;
    for (const meta of state.files) {
      const rec = await getFileRecord(meta.id);
      if (rec && rec.blob) folder.file(meta.id, rec.blob, { binary: true, compression: 'STORE' }); else missing++;
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 } });
    const d = new Date(); const fname = `公司工作台-完整备份-${dateStr(d).replaceAll('-', '')}-${pad2(d.getHours())}${pad2(d.getMinutes())}.zip`;
    downloadBlob(blob, fname); state.meta.lastBackupAt = nowISO(); await saveState(); render();
    toast(missing ? `备份已导出（有 ${missing} 个文件记录缺失，未包含）` : '完整备份已导出');
  } catch (err) { console.error(err); toast('导出备份失败：' + (err.message || '未知错误'), 'error'); }
}
function validateBackupObject(parsed) {
  const raw = parsed && parsed.state ? parsed.state : null;
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.projects) || !Array.isArray(raw.customers) || !Array.isArray(raw.templates)) throw new Error('这不是“公司工作台”的完整备份文件。');
  if (parsed.format !== 'gongzuotai-backup') throw new Error('备份格式不认识，无法恢复。');
  if (Number(parsed.version) > 1) throw new Error('备份来自更新版本的应用，当前版本无法恢复。');
  return raw;
}
async function handleBackupFileInput(e) {
  const t = e.target; if (t.id !== 'backup-file-input') return false;
  const file = t.files && t.files[0]; t.value = ''; if (!file) return true;
  try {
    const zip = await JSZip.loadAsync(file); const dataFile = zip.file('data.json'); if (!dataFile) throw new Error('备份文件中缺少 data.json');
    const parsed = JSON.parse(await dataFile.async('string')); const raw = validateBackupObject(parsed);
    const zipFiles = Object.keys(zip.files).filter((n) => n.startsWith('files/') && !zip.files[n].dir);
    const counts = `项目 ${raw.projects?.length || 0} 个、客户 ${raw.customers?.length || 0} 位、员工 ${raw.employees?.length || 0} 名、汇报 ${raw.reports?.length || 0} 份、资料 ${raw.knowledge?.length || 0} 条、照片 ${raw.photos?.length || 0} 张、书籍 ${raw.reading?.books?.length || 0} 本、笔记 ${raw.reading?.notes?.length || 0} 条、阅读记录 ${raw.reading?.logs?.length || 0} 条、文件 ${zipFiles.length} 个。`;
    showConfirm('从备份恢复', `备份导出时间：${parsed.exportedAt ? fmtDateTimeCN(parsed.exportedAt) : '未知'}\n包含：${counts}\n\n恢复后将替换当前全部数据。确认恢复吗？`, async () => {
      try {
        toast('正在恢复备份…');
        const next = stripTransientDeep(deepClone(raw)); 
        await idbReq('files', 'readwrite', (s) => s.clear());
        const fileEntries = zipFiles.map((n) => ({ id: n.slice(6), entry: zip.files[n] }));
        for (const { id, entry } of fileEntries) {
          const blob = await entry.async('blob'); const meta = (next.files || []).find((f) => f.id === id) || { name: id, type: blob.type || 'application/octet-stream' };
          await idbPut('files', { id, name: meta.name || id, type: meta.type || blob.type, size: blob.size, blob }, id);
        }
        for (const k of Array.from(urlCache.keys())) revokeFileURL(k); dataUrlCache.clear();
        state = normalizeState(next); ui.designer = null; ui.knowledge = { search: '', category: '全部', favOnly: false }; ui.projects = { search: '', status: '', production: '' }; ui.customers = { search: '', deal: '' }; ui.attendance = { tab: 'daily', date: todayStr(), month: currentMonth() }; ui.today = { project: 'all' }; ui.reports = { search: '', status: 'all' }; if (typeof resetReadingUi === 'function') resetReadingUi();
        await saveState(); closeModal(); render(); toast('备份已恢复'); 
      } catch (err) { console.error(err); toast('恢复失败：' + (err.message || '未知错误'), 'error'); }
    }, { confirmLabel: '确认恢复并替换' });
    return true;
  } catch (err) { console.error(err); toast('无法读取备份：' + (err.message || '文件可能损坏'), 'error'); return true; }
}
function confirmClearAll() {
  showConfirm('清空所有数据', '这会删除本应用中的全部数据：项目、客户、员工、考勤、施工汇报、模板、照片、视频、资料、书籍、阅读记录、读书笔记和设置，并删除本机保存的所有文件。\n\n清空后不能撤销（除非你事先导出过备份）。确定清空所有数据吗？', async () => {
    showConfirm('再次确认清空', '这是不可恢复的操作。真的要清空所有数据吗？', async () => {
      try {
        await idbReq('files', 'readwrite', (s) => s.clear()); for (const k of Array.from(urlCache.keys())) revokeFileURL(k); dataUrlCache.clear();
        state = newState(); ui.knowledge = { search: '', category: '全部', favOnly: false }; ui.projects = { search: '', status: '', production: '' }; ui.customers = { search: '', deal: '' }; ui.attendance = { tab: 'daily', date: todayStr(), month: currentMonth() }; ui.today = { project: 'all' }; ui.reports = { search: '', status: 'all' }; ui.designer = null; if (typeof resetReadingUi === 'function') resetReadingUi();
        await saveState(); closeModal(); render(); toast('所有数据已清空，已恢复初始空白状态');
      } catch (err) { console.error(err); toast('清空失败：' + (err.message || '未知错误'), 'error'); }
    }, { danger: true, confirmLabel: '确认清空' });
  }, { danger: true, confirmLabel: '继续清空' });
}
async function makeSampleImage(text, bg, fg = '#eaf6f2') {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 640, 480); x.fillStyle = fg; x.font = 'bold 44px "Microsoft YaHei", sans-serif'; x.textAlign = 'center'; x.fillText(text, 320, 250); x.font = '24px "Microsoft YaHei", sans-serif'; x.fillText('公司工作台 · 示例图片', 320, 315);
  return await new Promise((r) => c.toBlob(r, 'image/jpeg', .82));
}
async function seedSampleData() {
  const old = state; try {
    const s = newState(); state = s; s.settings.announcement = '2026年工程产品指导手册已上传，欢迎查阅'; s.meta.lastAddress = '锦江上院 15-3-102';
    const now = nowISO(), today = todayStr();
    s.projects.push({ id: 'p_demo1', name: '锦江上院 15-3-102', ownerName: '李女士', ownerPhone: '13800001234', productType: '家用电梯', productionStatus: '生产中', orderDate: shiftDate(today, -12), factoryDeliveryDate: shiftDate(today, 5), status: '进行中', salesOwner: '张三', progress: 45, note: '示例项目', createdAt: now, updatedAt: now });
    s.projects.push({ id: 'p_demo2', name: '海棠湾天窗改造', ownerName: '王先生', ownerPhone: '13911112222', productType: '天窗', productionStatus: '未排产', status: '跟进中', salesOwner: '李四', progress: 10, note: '示例项目', createdAt: now, updatedAt: now });
    s.customers.push({ id: 'c_demo1', seq: 1, regDate: shiftDate(today, -3), source: '老客户介绍', name: '李女士', contact: '13800001234', address: '锦江上院 15-3-102', category: '家用电梯', followUp: '已上门测量，等待报价确认。', deal: '否', contactPerson1: '张三', contactPerson2: '', contactPerson3: '', note: '示例客户', createdAt: now, updatedAt: now });
    s.customers.push({ id: 'c_demo2', seq: 2, regDate: shiftDate(today, -9), source: '线上咨询', name: '陈先生', contact: '13922223333', address: '海棠湾 8 栋', category: '天窗', followUp: '已成交，预计下周进场。', deal: '是', contactPerson1: '李四', contactPerson2: '', contactPerson3: '', note: '示例客户', createdAt: now, updatedAt: now });
    s.employees = [{ id: 'e_demo1', name: '张三', role: '安装一组', active: true, createdAt: now }, { id: 'e_demo2', name: '李四', role: '销售', active: true, createdAt: now }, { id: 'e_demo3', name: '王五', role: '客服', active: true, createdAt: now }];
    s.attendance[today] = { e_demo1: { in: '08:22', out: '', leave: '', note: '' }, e_demo2: { in: '08:35', out: '', leave: '', note: '' }, e_demo3: { in: '', out: '', leave: '请假', note: '' } };
    const img1 = await storeBlob(await makeSampleImage('门窗安装现场', '#23695b'), '示例-现场照片.jpg'); const img2 = await storeBlob(await makeSampleImage('现场细节检查', '#c78545'), '示例-检查照片.jpg'); const cover = await storeBlob(await makeSampleImage('产品资料', '#2f6fa2'), '示例-资料封面.jpg');
    s.knowledge.push({ id: 'k_demo1', title: '产品指导手册 - 家居', category: '产品介绍', tags: ['产品指导手册'], pinned: true, applicable: '家居系列', body: '示例资料：介绍产品选型、使用场景和维护要点。', coverFileId: cover.id, attachments: [cover.id], favorite: false, createdAt: now, updatedAt: now });
    s.knowledge.push({ id: 'k_demo2', title: '窗户简易遥控器使用说明', category: '施工安装', tags: ['施工安装说明'], pinned: false, applicable: '天幕系列窗户', body: '示例资料：配对方法、按键说明与常见问题。', coverFileId: null, attachments: [], favorite: false, createdAt: now, updatedAt: now });
    const ph1 = addPhotoRecord({ fileId: img1.id, projectId: 'p_demo1', date: today, takenAt: now, address: '锦江上院 15-3-102', team: s.settings.teamName, source: 'upload' });
    const ph2 = addPhotoRecord({ fileId: img2.id, projectId: 'p_demo1', date: today, takenAt: now, address: '锦江上院 15-3-102', team: s.settings.teamName, source: 'upload' });
    const tpl = s.templates[0]; const snap = deepClone(tpl); delete snap.isBuiltin; const rid = uid('r');
    s.reports.push({ id: rid, type: 'daily', templateId: tpl.id, templateSnapshot: snap, date: today, projectId: 'p_demo1', projectName: '锦江上院 15-3-102', room: '15-3-102', model: 'KONE MonoSpace Home', team: '安装一组', recorder: '张三', reportNo: `AZ-${today.replaceAll('-', '')}-01`, versionLabel: '第 1 版', selectedSteps: ['s02'], stepEntries: { s02: { work: '卸货、开箱，部件清点完毕。', notes: '部件有序摆放，现场成品保护到位。', photos: [ph1.id, ph2.id] } }, otherWorks: ['现场清理'], plans: ['继续安装轨道'], signatures: (snap.signatureLabels || []).map((label) => ({ label, signer: '', date: today, signatureFileId: null })), status: 'draft', createdAt: now, updatedAt: now, exportedAt: null });
    ph1.reportId = rid; ph1.stepId = 's02'; ph1.stepName = '02 开箱'; ph2.reportId = rid; ph2.stepId = 's02'; ph2.stepName = '02 开箱';
    if (typeof seedReadingSamples === 'function') seedReadingSamples(s, now, today);
    if (typeof resetReadingUi === 'function') resetReadingUi();
    await saveState(); closeModal(); render(); toast('示例数据已载入，可以体验各模块了');
  } catch (err) { console.error(err); state = old; toast('载入示例数据失败：' + (err.message || '未知错误'), 'error'); }
}
function confirmSeedSample() {
  showConfirm('载入示例数据', '载入示例数据会替换当前的全部数据。\n\n如果你想保留现在的数据，请先取消并导出完整备份。继续载入示例数据吗？', async () => { await seedSampleData(); }, { confirmLabel: '载入示例数据' });
}

/* ---------------- 全局事件 ---------------- */
function closeDialogByBackdrop(e) {
  const d = modalEl();
  if (e.target === d && d.dataset.hasClose !== '0') closeModal();
}
function bindGlobalEvents() {
  const d = modalEl();
  if (!d) return;
  d.addEventListener('click', closeDialogByBackdrop);
  d.addEventListener('cancel', (e) => { if (d.dataset.hasClose === '0') e.preventDefault(); });
  d.addEventListener('close', () => {
    const fn = modalAfterClose; modalAfterClose = null;
    if (typeof fn === 'function') { try { fn(); } catch (e) { console.error(e); } }
  });
  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    clearFormError(form);
    try {
      const key = form.dataset.form;
      if (key === 'settings-basic') return await submitSettingsBasic(form);
      if (key === 'settings-options') return await submitSettingsOptions(form);
      if (typeof handleOtherForm === 'function') return await handleOtherForm(key, form, e);
    } catch (err) { console.error(err); setFormError(form, err.message || '操作失败，请重试。'); }
  });
  document.addEventListener('click', async (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    try { const handled = await handleAction(action, target, e); if (handled !== false && target.tagName === 'A') e.preventDefault(); }
    catch (err) { console.error(err); toast(err.message || '操作失败', 'error'); }
  });
  document.addEventListener('input', (e) => { if (typeof handleInput === 'function') handleInput(e); });
  document.addEventListener('change', (e) => { if (typeof handleChange === 'function') handleChange(e); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalEl().open) { /* 留给弹窗原生处理 */ }
    if (e.key === 'Enter' && e.target.matches('[data-enter-click]')) { e.target.click(); }
  });
  setInterval(() => {
    const t = todayStr();
    if (t !== lastDayCheck) { lastDayCheck = t; toast('日期已经更新，刷新首页数据。'); render(); }
  }, 60000);
}
async function handleAction(action, target, e) {
  if (action === 'close-modal') { closeModal(); return true; }
  if (action === 'confirm-ok') { const fn = ui.confirmHandler; ui.confirmHandler = null; if (typeof fn === 'function') await fn(); else closeModal(); return true; }
  if (action === 'reload-page') { await bootReload(); return true; }
  if (typeof handleModuleAction === 'function') { const r = await handleModuleAction(action, target, e); if (r !== null && r !== undefined) return r; }
  return false;
}

/* ---------------- 启动 ---------------- */
async function bootReload() {
  try {
    const raw = await idbGet('state', STATE_KEY);
    state = raw ? normalizeState(raw) : newState();
    render();
  } catch (err) { console.error(err); toast('加载失败：' + err.message, 'error'); }
}
async function initApp() {
  try {
    db = await openDB();
    let raw = null;
    try { raw = await idbGet('state', STATE_KEY); } catch (e) { console.warn('读取状态失败', e); }
    state = raw ? normalizeState(raw) : newState();
    if (!raw) await saveState();
    if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch (_) {} }
    if (!location.hash) history.replaceState(null, '', '#/home');
    appReady = true;
    bindGlobalEvents();
    render();
  } catch (err) {
    console.error(err);
    document.getElementById('app').innerHTML = `<div class="boot-screen"><div class="boot-mark">工</div><p>启动失败：${esc(err.message || String(err))}</p><p class="small">请确认浏览器允许本地存储，然后刷新页面。</p></div>`;
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp); else initApp();
