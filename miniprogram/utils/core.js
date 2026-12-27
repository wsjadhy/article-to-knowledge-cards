/* 公司工作台 · 小程序核心工具、数据模型与业务纯函数 */
'use strict';

const APP_VERSION = 1;
const DEFAULT_KNOWLEDGE_CATEGORIES = ['产品介绍', '营销资料', '施工安装', '方案设计工具', '检测报告', '订单物流', '售后服务', '其他'];
const LEAVE_OPTIONS = ['请假', '休息', '缺勤'];
const HOME_BLOCK_TYPES = ['hero', 'highlights', 'feature', 'smallCards'];
const HOME_LINK_VALUES = ['projects', 'knowledge', 'customers', 'reports', 'today', 'attendance', 'settings', 'none'];
const HOME_ICON_OPTIONS = [
  { key: 'craft', label: '匠心', mark: '匠' }, { key: 'safety', label: '安全', mark: '安' },
  { key: 'care', label: '用心', mark: '心' }, { key: 'team', label: '团队', mark: '团' },
  { key: 'quality', label: '品质', mark: '质' }, { key: 'service', label: '服务', mark: '诚' },
  { key: 'innovation', label: '创新', mark: '新' }, { key: 'growth', label: '成长', mark: '进' },
];
const MY_ICON_OPTIONS = [
  { key: 'settings', label: '设置', mark: '⚙' }, { key: 'reports', label: '文档', mark: '▦' },
  { key: 'camera', label: '相机', mark: '◉' }, { key: 'clock', label: '时钟', mark: '◷' },
  { key: 'book', label: '知识', mark: '▣' }, { key: 'folder', label: '项目', mark: '▤' },
  { key: 'users', label: '客户', mark: '◎' }, { key: 'heart', label: '用心', mark: '♡' },
];
const MY_COLOR_OPTIONS = [
  { key: 'coffee', label: '深咖', value: '#5B4636' }, { key: 'caramel', label: '焦糖', value: '#A66A3E' },
  { key: 'sand', label: '香槟金', value: '#B28A5A' }, { key: 'olive', label: '橄榄', value: '#7D8862' },
  { key: 'terracotta', label: '陶土', value: '#B56952' }, { key: 'rose', label: '豆沙', value: '#A6757C' },
];
const MY_CARD_DEFAULTS = [
  { moduleKey: 'settings', title: '数据与设置', iconKey: 'settings', colorKey: 'coffee' },
  { moduleKey: 'reports', title: '施工汇报', iconKey: 'reports', colorKey: 'caramel' },
  { moduleKey: 'today', title: '今日施工', iconKey: 'camera', colorKey: 'sand' },
  { moduleKey: 'attendance', title: '考勤打卡', iconKey: 'clock', colorKey: 'olive' },
];

function textLimit(value, fallback, max) {
  let out = String(value == null ? '' : value).trim();
  if (!out) out = fallback;
  return Array.from(out).slice(0, max).join('');
}
function homeIconMark(key) { const i = HOME_ICON_OPTIONS.find((x) => x.key === key); return i ? i.mark : HOME_ICON_OPTIONS[0].mark; }
function iconMark(key) { const i = MY_ICON_OPTIONS.find((x) => x.key === key); return i ? i.mark : MY_ICON_OPTIONS[0].mark; }
function colorValue(key) { const c = MY_COLOR_OPTIONS.find((x) => x.key === key); return c ? c.value : MY_COLOR_OPTIONS[0].value; }
function createDefaultHomeConfig(settings = {}) {
  return {
    brand: { logoFileId: null, brandName: textLimit(settings.companyName || '公司工作台', '公司工作台', 24) },
    blocks: [
      { type: 'hero', visible: true, imageFileId: null, title: '把现场，做成作品', subtitle: '认真做事 · 把每一个细节做好', buttonText: '了解我们的文化', link: 'projects', order: 0 },
      { type: 'highlights', visible: true, items: [{ iconKey: 'craft', label: '匠心施工' }, { iconKey: 'safety', label: '安全第一' }, { iconKey: 'care', label: '客户为本' }], order: 1 },
      { type: 'feature', visible: true, imageFileId: null, title: '把标准做进每一道工序', subtitle: '从开工到交付，每一步都值得被认真记录。', buttonText: '查看工程记录', link: 'reports', order: 2 },
      { type: 'smallCards', visible: true, cards: [
        { imageFileId: null, title: '团队在现场', subtitle: '日常施工与现场记录', buttonText: '', link: 'today', order: 0 },
        { imageFileId: null, title: '成长的日常', subtitle: '一起把经验变成资料', buttonText: '', link: 'knowledge', order: 1 },
      ], order: 3 },
    ],
  };
}
function normalizeHomeConfig(raw, settings = {}) {
  const base = createDefaultHomeConfig(settings);
  if (!raw || typeof raw !== 'object') return base;
  const brand = raw.brand && typeof raw.brand === 'object' ? raw.brand : {};
  const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  const byType = new Map();
  for (const b of rawBlocks) if (b && HOME_BLOCK_TYPES.includes(b.type) && !byType.has(b.type)) byType.set(b.type, b);
  const validIcon = (key, fallback) => HOME_ICON_OPTIONS.some((x) => x.key === key) ? key : fallback;
  const validLink = (container, fallback) => container && container.link !== undefined ? (HOME_LINK_VALUES.includes(container.link) ? container.link : 'none') : fallback;
  const blocks = base.blocks.map((d) => {
    const r = byType.get(d.type) || {}; const out = { ...d, visible: r.visible !== false, order: Number.isFinite(Number(r.order)) ? Number(r.order) : d.order };
    if (d.type === 'hero' || d.type === 'feature') {
      out.imageFileId = typeof r.imageFileId === 'string' && r.imageFileId ? r.imageFileId : null;
      out.title = textLimit(r.title, d.title, 40); out.subtitle = r.subtitle == null ? d.subtitle : Array.from(String(r.subtitle).trim()).slice(0, 120).join('');
      out.buttonText = textLimit(r.buttonText, d.buttonText, 12); out.link = validLink(r, d.link);
    } else if (d.type === 'highlights') {
      const items = Array.isArray(r.items) ? r.items : [];
      out.items = d.items.map((di, i) => { const ri = items[i] || {}; return { iconKey: validIcon(ri.iconKey, di.iconKey), label: textLimit(ri.label, di.label, 12) }; });
    } else if (d.type === 'smallCards') {
      const cards = Array.isArray(r.cards) ? r.cards : [];
      out.cards = d.cards.map((dc, i) => { const rc = cards[i] || {}; return { imageFileId: typeof rc.imageFileId === 'string' && rc.imageFileId ? rc.imageFileId : null, title: textLimit(rc.title, dc.title, 24), subtitle: rc.subtitle == null ? dc.subtitle : Array.from(String(rc.subtitle).trim()).slice(0, 60).join(''), buttonText: textLimit(rc.buttonText, dc.buttonText || '', 12), link: validLink(rc, dc.link), order: i }; });
    }
    return out;
  }).sort((a, b) => a.order - b.order).map((b, i) => ({ ...b, order: i }));
  return { brand: { logoFileId: typeof brand.logoFileId === 'string' && brand.logoFileId ? brand.logoFileId : null, brandName: textLimit(brand.brandName, base.brand.brandName, 24) }, blocks };
}
function createDefaultProfile() { return { userName: '管理员', avatarFileId: null }; }
function normalizeProfile(raw) {
  if (!raw || typeof raw !== 'object') return createDefaultProfile();
  return { userName: textLimit(raw.userName, '管理员', 20), avatarFileId: typeof raw.avatarFileId === 'string' && raw.avatarFileId ? raw.avatarFileId : null };
}
function createDefaultMyCards() { return MY_CARD_DEFAULTS.map((c, i) => ({ ...c, visible: true, order: i })); }
function normalizeMyCards(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const byKey = new Map(list.filter((x) => x && typeof x === 'object').map((x) => [x.moduleKey, x]));
  const out = MY_CARD_DEFAULTS.map((d, i) => {
    const r = byKey.get(d.moduleKey) || {};
    return {
      moduleKey: d.moduleKey, title: textLimit(r.title, d.title, 10),
      iconKey: MY_ICON_OPTIONS.some((x) => x.key === r.iconKey) ? r.iconKey : d.iconKey,
      colorKey: MY_COLOR_OPTIONS.some((x) => x.key === r.colorKey) ? r.colorKey : d.colorKey,
      visible: r.visible !== false, order: Number.isFinite(Number(r.order)) ? Number(r.order) : i,
    };
  });
  return out.sort((a, b) => a.order - b.order).map((c, i) => ({ ...c, order: i }));
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
function deepClone(value) { return JSON.parse(JSON.stringify(value)); }
function safeArray(value) { return Array.isArray(value) ? value : []; }
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function pad2(n) { return String(n).padStart(2, '0'); }
function dateStr(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function todayStr() { return dateStr(new Date()); }
function nowISO() { return new Date().toISOString(); }
function currentMonth() { return todayStr().slice(0, 7); }
function parseDate(value) {
  const [y, m, d] = String(value || '').split('-').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
}
function shiftDate(value, n) { const d = parseDate(value); d.setDate(d.getDate() + n); return dateStr(d); }
function weekdayCN(value) { return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][parseDate(value).getDay()]; }
function fmtDateCN(value, withWeek = true) {
  if (!value) return '—';
  const d = parseDate(value);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日${withWeek ? ' · ' + weekdayCN(value) : ''}`;
}
function fmtDateShort(value, withWeek = false) {
  if (!value) return '—';
  const d = parseDate(value);
  return `${d.getMonth() + 1}月${d.getDate()}日${withWeek ? ' ' + weekdayCN(value) : ''}`;
}
function fmtDateTimeCN(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function fmtFullDateTime(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function currentHHMM() { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function timeToMinutes(t) {
  if (!t) return null;
  const [h, m] = String(t).split(':').map(Number);
  if (Number.isNaN(h)) return null;
  return h * 60 + (m || 0);
}
function minutesToHoursText(minutes) { return minutes == null ? '—' : (minutes / 60).toFixed(1); }
function fmtFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
function greetingByHour() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了'; if (h < 9) return '早上好'; if (h < 12) return '上午好';
  if (h < 14) return '中午好'; if (h < 18) return '下午好'; return '晚上好';
}
function firstChar(value) { return Array.from(String(value || '').trim())[0] || '工'; }
function truncate(value, n = 30) {
  const arr = Array.from(String(value || ''));
  return arr.length > n ? arr.slice(0, n).join('') + '…' : String(value || '');
}
function todayDateCN() {
  const d = new Date();
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${weekdayCN(dateStr(d))}`;
}
function splitOptionLines(value) {
  return Array.from(new Set(String(value || '').split(/[\n\r,，、]+/).map((s) => s.trim()).filter(Boolean)));
}
function splitTags(value) {
  return Array.from(new Set(String(value || '').split(/[,，、;；\n]+/).map((s) => s.trim()).filter(Boolean)));
}
function toneOf(value) {
  const tones = ['green', 'amber', 'blue', 'purple', 'red'];
  let h = 0; const s = String(value || '');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return tones[h % tones.length];
}
function statusTone(value) {
  if (!value) return 'plain';
  if (/已完工|已交货|完成|成交|正常|在职|是$/.test(value)) return 'green';
  if (/暂停|未排产|逾期|缺勤|否$/.test(value)) return 'red';
  if (/进行中|生产中|跟进中|已排产|迟到|早退|请假/.test(value)) return 'amber';
  return toneOf(value);
}
function fileKind(type = '', name = '') {
  const t = String(type).toLowerCase(); const n = String(name).toLowerCase();
  if (t.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg)$/.test(n)) return 'image';
  if (t.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg|mkv|avi)$/.test(n)) return 'video';
  if (t.includes('pdf') || n.endsWith('.pdf')) return 'pdf';
  if (t.includes('word') || /\.(docx?|rtf)$/.test(n)) return 'word';
  if (t.includes('sheet') || t.includes('excel') || /\.(xlsx?|csv)$/.test(n)) return 'excel';
  return 'file';
}
function kindName(kind) {
  return { image: '图片', video: '视频', pdf: 'PDF', word: 'Word', excel: 'Excel', file: '文件' }[kind] || '文件';
}

/* ---------------- 默认数据 ---------------- */
function makeBuiltinTemplate() {
  const rows = [
    ['s01', '井道防护及成品保护', '', ''],
    ['s02', '开箱', '卸货、开箱。', '1. 卸货开箱过程有一人全程记录视频，如有错缺件凭借视频向工厂反馈\n2. 开箱部件有序摆放，注意部件保护及成品保护；部件放置位置无安全风险，且不影响客户其它装修动线'],
    ['s03', '搭建脚手架', '', ''],
    ['s04', '放样线及样线固定', '', ''],
    ['s05', '轨道安装', '固定样板架，安装轨道。', '1. 轨道安装时注意垂直度与扭度'],
    ['s06', '主机、顶层组件与控制箱安装', '', ''],
    ['s07', '拼装龙门架', '', ''],
    ['s08', '放钢带/钢丝绳', '', ''],
    ['s09', '慢车调试', '', ''],
    ['s10', '厅门安装', '', ''],
    ['s11', '布井道线缆', '', ''],
    ['s12', '拼装轿厢', '', ''],
    ['s13', '收尾', '', ''],
    ['s14', '撤场', '', ''],
  ].map(([id, name, work, notes]) => ({ id, name, work, notes }));
  const t = nowISO();
  return {
    id: 'tpl_elevator_default', type: 'daily', isBuiltin: true, name: '家用电梯施工日志', source: 'builtin',
    brandName: '匠梯无忧', brandPinyin: 'JIANG TI WU YOU', reportTitle: '家用电梯施工日志',
    headerNote: '家用电梯安装 · 施工日志', footerUrl: 'JIANGTI.VIP',
    infoLabels: { projectName: '项目名称', room: '房号/楼号', model: '安装机型', team: '安装班组', recorder: '记录人', date: '施工日期' },
    steps: rows, signatureLabels: ['安装班组（签字）', '安装班组（签字）'],
    createdAt: t, updatedAt: t,
  };
}
const APPEARANCE_STYLES = ['warm', 'minimal', 'neon', 'amber'];
function newState() {
  const t = nowISO();
  const s = {
    version: APP_VERSION, createdAt: t, updatedAt: t,
    settings: {
      companyName: '公司工作台', teamName: '施工团队', appearanceStyle: 'warm',
      announcement: '欢迎使用企业资料库，随时查阅产品与施工资料。',
      workStart: '08:30', workEnd: '18:00',
      productTypes: ['家用电梯', '商用电梯', '天窗', '遮阳', '其他'],
      productionStatuses: ['未排产', '已排产', '生产中', '已交货'],
      projectStatuses: ['跟进中', '进行中', '已暂停', '已完工'],
      customerSources: ['老客户介绍', '朋友推荐', '线上咨询', '门店来访', '电话咨询', '其他'],
      knowledgeCategories: [...DEFAULT_KNOWLEDGE_CATEGORIES],
    },
    meta: { lastAddress: '', lastBackupAt: '', lastRecorder: '', lastTeam: '', templateServiceUrl: '' },
    projects: [], customers: [], employees: [], attendance: {},
    templates: [makeBuiltinTemplate()], reports: [], photos: [], knowledge: [], files: [],
  };
  s.homeConfig = createDefaultHomeConfig(s.settings);
  s.profile = createDefaultProfile();
  s.myCards = createDefaultMyCards();
  return s;
}
function normalizeState(raw) {
  const base = newState();
  if (!raw || typeof raw !== 'object') return base;
  const s = {
    ...base, ...raw,
    settings: { ...base.settings, ...(raw.settings || {}) },
    meta: { ...base.meta, ...(raw.meta || {}) },
    projects: safeArray(raw.projects), customers: safeArray(raw.customers), employees: safeArray(raw.employees),
    attendance: raw.attendance && typeof raw.attendance === 'object' ? raw.attendance : {},
    templates: safeArray(raw.templates), reports: safeArray(raw.reports), photos: safeArray(raw.photos),
    knowledge: safeArray(raw.knowledge), files: safeArray(raw.files),
  };
  delete s.reading;
  for (const key of ['productTypes', 'productionStatuses', 'projectStatuses', 'customerSources', 'knowledgeCategories']) {
    if (!Array.isArray(s.settings[key])) s.settings[key] = [...base.settings[key]];
  }
  if (!APPEARANCE_STYLES.includes(s.settings.appearanceStyle)) s.settings.appearanceStyle = 'warm';
  if (!s.templates.length) s.templates.push(makeBuiltinTemplate());
  s.homeConfig = normalizeHomeConfig(raw.homeConfig, s.settings);
  s.profile = normalizeProfile(raw.profile);
  s.myCards = normalizeMyCards(raw.myCards);
  s.version = APP_VERSION;
  return s;
}

/* ---------------- 查询 ---------------- */
function getProject(state, id) { return state.projects.find((p) => p.id === id) || null; }
function getEmployee(state, id) { return state.employees.find((e) => e.id === id) || null; }
function getTemplate(state, id) { return state.templates.find((t) => t.id === id) || null; }
function getReport(state, id) { return state.reports.find((r) => r.id === id) || null; }
function getPhoto(state, id) { return state.photos.find((p) => p.id === id) || null; }
function getKnowledge(state, id) { return state.knowledge.find((k) => k.id === id) || null; }
function activeEmployees(state) { return state.employees.filter((e) => e.active !== false); }
function getFileMeta(state, id) { return state.files.find((f) => f.id === id) || null; }
function fileName(state, id) { const f = getFileMeta(state, id); return f ? f.name : '文件'; }
function findDesignEl(report, elId) {
  for (const p of ((report.templateSnapshot && report.templateSnapshot.pages) || [])) {
    for (const e of (p.elements || [])) if (e.id === elId) return e;
  }
  return null;
}
function normalizeReportShape(r) {
  if (!r || typeof r !== 'object') return r;
  if (!Array.isArray(r.selectedSteps)) r.selectedSteps = [];
  if (!r.stepEntries || typeof r.stepEntries !== 'object') r.stepEntries = {};
  if (!Array.isArray(r.otherWorks)) r.otherWorks = [];
  if (!Array.isArray(r.plans)) r.plans = [];
  if (!Array.isArray(r.signatures)) r.signatures = [];
  return r;
}
function normalizeDesignReport(r) {
  if (!r.values) r.values = {};
  if (!r.photos) r.photos = {};
  if (!r.signatures) r.signatures = {};
  return r;
}

/* ---------------- 首页与考勤 ---------------- */
function todayPhotos(state) {
  const today = todayStr();
  return state.photos.filter((p) => p.date === today).sort((a, b) => String(b.takenAt || '').localeCompare(String(a.takenAt || '')));
}
function homeCounts(state) {
  const today = todayStr();
  const emps = activeEmployees(state);
  const att = state.attendance[today] || {};
  const leave = LEAVE_OPTIONS;
  const present = emps.filter((e) => att[e.id] && att[e.id].in && !leave.includes(att[e.id].leave)).length;
  const onLeave = emps.filter((e) => leave.includes(att[e.id] && att[e.id].leave)).length;
  const notClocked = emps.filter((e) => !(att[e.id] && att[e.id].in) && !(att[e.id] && att[e.id].out) && !(att[e.id] && att[e.id].leave)).length;
  const photos = todayPhotos(state);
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
function ensureAttRecord(state, date, empId) {
  if (!state.attendance[date]) state.attendance[date] = {};
  if (!state.attendance[date][empId]) state.attendance[date][empId] = { in: '', out: '', leave: '', note: '' };
  return state.attendance[date][empId];
}
function attendanceCalc(rec, settings) {
  if (!rec) return { label: '未打卡', tone: 'plain' };
  if (rec.leave) return { label: rec.leave, tone: rec.leave === '请假' ? 'amber' : rec.leave === '休息' ? 'blue' : 'red' };
  const hasIn = !!rec.in; const hasOut = !!rec.out;
  if (!hasIn && !hasOut) return { label: '未打卡', tone: 'plain' };
  const late = hasIn && timeToMinutes(rec.in) > timeToMinutes(settings.workStart);
  const early = hasOut && timeToMinutes(rec.out) < timeToMinutes(settings.workEnd);
  const parts = [];
  if (!hasIn) parts.push('缺上班卡');
  if (late) parts.push('迟到');
  if (early) parts.push('早退');
  if (!hasOut) parts.push('未下班');
  if (!parts.length) return { label: '正常', tone: 'green' };
  if (parts.length === 1 && parts[0] === '未下班') return { label: '已上班', tone: 'green' };
  return { label: parts.join(' · '), tone: 'amber' };
}
function monthlyStats(state, month) {
  const recs = Object.entries(state.attendance).filter(([d]) => d.startsWith(month));
  const emps = state.employees.filter((e) => e.active !== false || recs.some(([, r]) => r && r[e.id]));
  return emps.map((emp) => {
    const st = { emp, attendance: 0, late: 0, early: 0, leave: 0, rest: 0, absent: 0, minutes: 0 };
    for (const [, day] of recs) {
      const rec = day[emp.id]; if (!rec) continue;
      if (rec.leave) {
        if (rec.leave === '请假') st.leave++;
        else if (rec.leave === '休息') st.rest++;
        else if (rec.leave === '缺勤') st.absent++;
        continue;
      }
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

/* ---------------- 客户与项目 ---------------- */
function nextCustomerSeq(state) { return state.customers.reduce((m, c) => Math.max(m, Number(c.seq) || 0), 0) + 1; }
function projectPhotoCount(state, pid) { return state.photos.filter((p) => p.projectId === pid).length; }
function photoProjectLabel(state, ph) {
  if (!ph) return '';
  return ph.projectId ? ((getProject(state, ph.projectId) && getProject(state, ph.projectId).name) || '已删除项目') : '未关联项目';
}

/* ---------------- 施工汇报 ---------------- */
function reportDisplayTitle(r) {
  if (r.projectName) return r.projectName;
  if (r.type === 'daily') return '未命名施工汇报';
  const first = Object.values(r.values || {}).find((v) => String(v || '').trim());
  return first ? truncate(first, 40) : ((r.templateSnapshot && r.templateSnapshot.name) || '未命名汇报');
}
function templateKindLabel(t) {
  if (!t) return '模板';
  if (t.type === 'daily') return '固定施工日志';
  if (t.source === 'pdf') return 'PDF 底图';
  if (t.source === 'word') return 'Word 底图';
  return '自由设计';
}
function stepNumber(t, stepId) {
  const i = (t.steps || []).findIndex((s) => s.id === stepId);
  return pad2(i >= 0 ? i + 1 : 1);
}
function calcReportNo(state, date) {
  const d = String(date || todayStr()).replace(/-/g, '');
  return `AZ-${d}-${pad2(state.reports.filter((r) => r.date === date).length + 1)}`;
}
function cloneTemplateData(t, name) {
  const c = deepClone(t);
  c.id = uid('tpl'); c.name = name; c.isBuiltin = false; c.createdAt = nowISO(); c.updatedAt = nowISO();
  if (c.type === 'daily') c.source = 'clone';
  return c;
}
function attachPhotoToReport(state, reportId, stepId, photoId) {
  const r = getReport(state, reportId); if (!r) return;
  if (!r.stepEntries) r.stepEntries = {};
  if (stepId) {
    if (!r.stepEntries[stepId]) r.stepEntries[stepId] = { work: '', notes: '', photos: [] };
    if (!r.stepEntries[stepId].photos) r.stepEntries[stepId].photos = [];
    if (!r.stepEntries[stepId].photos.includes(photoId)) r.stepEntries[stepId].photos.push(photoId);
    r.selectedSteps = Array.from(new Set([...(r.selectedSteps || []), stepId]));
  }
  r.updatedAt = nowISO();
}
function removePhotoFromReports(state, photoId) {
  for (const r of state.reports) {
    if (Array.isArray(r.photoOrder)) r.photoOrder = r.photoOrder.filter((id) => id !== photoId);
    if (r.stepEntries && typeof r.stepEntries === 'object') {
      for (const key of Object.keys(r.stepEntries)) {
        const e = r.stepEntries[key];
        if (e && Array.isArray(e.photos)) e.photos = e.photos.filter((id) => id !== photoId);
      }
    }
    if (r.photos && typeof r.photos === 'object') {
      for (const key of Object.keys(r.photos)) if (r.photos[key] === photoId) r.photos[key] = null;
    }
  }
}
function createReportFromTemplate(state, templateId) {
  const t = getTemplate(state, templateId);
  if (!t) return null;
  const snap = deepClone(t); delete snap.isBuiltin;
  const now = nowISO(); const date = todayStr(); const id = uid('r');
  let r;
  if (t.type === 'daily') {
    r = {
      id, type: 'daily', templateId: t.id, templateSnapshot: snap, date, projectId: null, projectName: '', room: '', model: '',
      team: state.meta.lastTeam || '', recorder: state.meta.lastRecorder || '', reportNo: calcReportNo(state, date),
      versionLabel: snap.versionLabel || '第 1 版', selectedSteps: [], stepEntries: {}, otherWorks: [], plans: [],
      signatures: (snap.signatureLabels || ['安装班组（签字）', '安装班组（签字）']).map((label) => ({ label, signer: '', date, signatureFileId: null })),
      status: 'draft', createdAt: now, updatedAt: now, exportedAt: null,
    };
  } else {
    r = {
      id, type: 'design', templateId: t.id, templateSnapshot: snap, date, projectId: null, projectName: '',
      reportNo: calcReportNo(state, date), versionLabel: '第 1 版', values: {}, photos: {}, signatures: {},
      status: 'draft', createdAt: now, updatedAt: now, exportedAt: null,
    };
  }
  state.reports.push(r);
  return r;
}
function calcFlowStates(state, r) {
  const t = r.templateSnapshot || {}; const steps = t.steps || [];
  const todaySet = new Set(r.selectedSteps || []);
  const previous = new Set(); const counts = {};
  if (r.projectId) {
    for (const other of state.reports) {
      if (!other || other.id === r.id || other.type !== 'daily' || other.templateId !== r.templateId || other.projectId !== r.projectId) continue;
      const od = String(other.date || ''); const own = String(r.date || '');
      if (own && od && od > own) continue;
      const arr = other.selectedSteps || [];
      if (od < own) arr.forEach((s) => previous.add(s));
      for (const sid of arr) counts[sid] = (counts[sid] || 0) + ((other.stepEntries && other.stepEntries[sid] && other.stepEntries[sid].photos || []).length);
    }
  }
  for (const sid of todaySet) counts[sid] = (counts[sid] || 0) + ((r.stepEntries && r.stepEntries[sid] && r.stepEntries[sid].photos || []).length);
  return steps.map((s) => ({ id: s.id, state: todaySet.has(s.id) ? 'today' : previous.has(s.id) ? 'done' : 'todo', photos: counts[s.id] || 0 }));
}

/* ---------------- 自由设计模板 ---------------- */
function newDesignTemplate(name = '未命名自由模板', pages = null) {
  const now = nowISO();
  return {
    id: uid('tpl'), type: 'design', name, source: 'blank',
    pages: pages || [{ id: uid('pg'), backgroundFileId: null, elements: [] }], createdAt: now, updatedAt: now,
  };
}
function elementTypeName(type) {
  return { text: '文本', field: '填写项', photo: '照片', signature: '签名', image: '图片', line: '分隔线' }[type] || '元素';
}
function newDesignElement(type) {
  const base = { id: uid('el'), type, x: 12, y: 14, w: 38, h: 8 };
  if (type === 'text') return { ...base, text: '在这里输入文字', fontSize: 20, bold: false, align: 'left', color: '#14211e' };
  if (type === 'field') return { ...base, key: uid('k'), label: '填写项', inputType: 'text', placeholder: '请填写', fontSize: 16, bold: false, align: 'left', color: '#14211e' };
  if (type === 'photo') return { ...base, w: 36, h: 28, key: uid('k'), label: '现场照片' };
  if (type === 'signature') return { ...base, w: 32, h: 13, key: uid('k'), label: '签名' };
  if (type === 'image') return { ...base, w: 26, h: 14, key: uid('k'), fileId: null };
  if (type === 'line') return { ...base, w: 50, h: 2, lineWidth: 2, color: '#0d6b5c' };
  return base;
}
function cloneTemplateWithName(state, t) {
  let name = t.name + '（副本）'; let n = 2;
  while (state.templates.some((x) => x.name === name)) name = t.name + `（副本 ${n++}）`;
  return cloneTemplateData(t, name);
}

module.exports = {
  APP_VERSION, DEFAULT_KNOWLEDGE_CATEGORIES, LEAVE_OPTIONS, APPEARANCE_STYLES, HOME_BLOCK_TYPES, HOME_LINK_VALUES, HOME_ICON_OPTIONS,
  MY_ICON_OPTIONS, MY_COLOR_OPTIONS, MY_CARD_DEFAULTS, homeIconMark, iconMark, colorValue,
  createDefaultHomeConfig, normalizeHomeConfig, createDefaultProfile, normalizeProfile, createDefaultMyCards, normalizeMyCards,
  uid, deepClone, safeArray, clamp, pad2, dateStr, todayStr, nowISO, currentMonth, parseDate, shiftDate, weekdayCN,
  fmtDateCN, fmtDateShort, fmtDateTimeCN, fmtFullDateTime, currentHHMM, timeToMinutes, minutesToHoursText, fmtFileSize,
  greetingByHour, firstChar, truncate, todayDateCN, splitOptionLines, splitTags, toneOf, statusTone, fileKind, kindName,
  makeBuiltinTemplate, newState, normalizeState, getProject, getEmployee, getTemplate, getReport, getPhoto, getKnowledge,
  activeEmployees, getFileMeta, fileName, findDesignEl, normalizeReportShape, normalizeDesignReport,
  todayPhotos, homeCounts, ensureAttRecord, attendanceCalc, monthlyStats, nextCustomerSeq, projectPhotoCount, photoProjectLabel,
  reportDisplayTitle, templateKindLabel, stepNumber, calcReportNo, cloneTemplateData, attachPhotoToReport, removePhotoFromReports,
  createReportFromTemplate, calcFlowStates, newDesignTemplate, elementTypeName, newDesignElement, cloneTemplateWithName,
};
