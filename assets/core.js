/* 公司工作台 · 核心工具、数据模型与 IndexedDB */
'use strict';

const APP_VERSION = 1;
const DB_NAME = 'gongzuotai_local_v1';
const DB_VERSION = 1;
const STATE_KEY = 'main';
let db = null;
let state = null;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function icon(name, cls = '') {
  return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function uid(prefix = 'id') { return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`; }
function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
function safeArray(v) { return Array.isArray(v) ? v : []; }
function pad2(n) { return String(n).padStart(2, '0'); }
function dateStr(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function todayStr() { return dateStr(new Date()); }
function nowISO() { return new Date().toISOString(); }
function currentMonth() { return todayStr().slice(0, 7); }
function parseDate(s) { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y || 1970, (m || 1) - 1, d || 1); }
function shiftDate(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); }
function daysBetween(a, b) { return Math.round((parseDate(a) - parseDate(b)) / 86400000); }
function weekdayCN(s) { return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][parseDate(s).getDay()]; }
function fmtDateCN(s, withWeek = true) {
  if (!s) return '—';
  const d = parseDate(s);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日${withWeek ? ' · ' + weekdayCN(s) : ''}`;
}
function fmtDateShort(s, withWeek = false) {
  if (!s) return '—';
  const d = parseDate(s);
  return `${d.getMonth() + 1}月${d.getDate()}日${withWeek ? ' ' + weekdayCN(s) : ''}`;
}
function fmtMonthCN(ym) { const [y, m] = String(ym || '').split('-'); return `${y}年${Number(m)}月`; }
function fmtDateTimeCN(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function fmtFullDateTime(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function currentHHMM() { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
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
function firstChar(s) { return Array.from(String(s || '').trim())[0] || '工'; }
function truncate(s, n = 30) { const arr = Array.from(String(s || '')); return arr.length > n ? arr.slice(0, n).join('') + '…' : String(s || ''); }
function timeToMinutes(t) { if (!t) return null; const [h, m] = String(t).split(':').map(Number); if (Number.isNaN(h)) return null; return h * 60 + (m || 0); }
function minutesToHoursText(mins) { if (mins == null) return '—'; return (mins / 60).toFixed(1); }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function escapeAttr(s) { return esc(s); }

/* ---------------- IndexedDB ---------------- */
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('state')) d.createObjectStore('state');
      if (!d.objectStoreNames.contains('files')) d.createObjectStore('files');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function idbReq(storeName, mode, makeReq) {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, mode);
      const req = makeReq(tx.objectStore(storeName));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB 事务中止'));
    } catch (e) { reject(e); }
  });
}
function idbGet(storeName, key) { return idbReq(storeName, 'readonly', (s) => s.get(key)); }
function idbPut(storeName, value, key) { return idbReq(storeName, 'readwrite', (s) => key === undefined ? s.put(value) : s.put(value, key)); }
function idbDelete(storeName, key) { return idbReq(storeName, 'readwrite', (s) => s.delete(key)); }
function idbAll(storeName) { return idbReq(storeName, 'readonly', (s) => s.getAll()); }

let saveQueue = Promise.resolve();
let saveErrorShown = false;
function saveState() {
  const snapshot = deepClone(state);
  snapshot.updatedAt = nowISO();
  saveQueue = saveQueue.then(() => idbPut('state', snapshot, STATE_KEY)).catch((err) => {
    console.error('保存失败', err);
    if (!saveErrorShown) {
      saveErrorShown = true;
      try { toast('保存失败：' + (err && err.message ? err.message : '浏览器存储不可用'), 'error'); } catch (_) {}
      setTimeout(() => { saveErrorShown = false; }, 5000);
    }
  });
  return saveQueue;
}

/* ---------------- 默认数据 ---------------- */
const DEFAULT_KNOWLEDGE_CATEGORIES = ['产品介绍', '营销资料', '施工安装', '方案设计工具', '检测报告', '订单物流', '售后服务', '其他'];

function makeBuiltinTemplate() {
  const rows = [
    ['s01', '井道防护及成品保护', '', ''],
    ['s02', '开箱', '卸货、开箱。', '1. 卸货开箱过程有一人全程记录视频，如有错缺件凭借视频向工厂反馈\n2. 开箱部件有序摆放，注意部件保护及成品保护；部件放置位置无安全风险，且不影响安装动线及客户其它装修动线'],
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

function newState() {
  const t = nowISO();
  return {
    version: APP_VERSION, createdAt: t, updatedAt: t,
    settings: {
      companyName: '公司工作台', teamName: '施工团队',
      announcement: '欢迎使用企业资料库，随时查阅产品与施工资料。',
      workStart: '08:30', workEnd: '18:00',
      productTypes: ['家用电梯', '商用电梯', '天窗', '遮阳', '其他'],
      productionStatuses: ['未排产', '已排产', '生产中', '已交货'],
      projectStatuses: ['跟进中', '进行中', '已暂停', '已完工'],
      customerSources: ['老客户介绍', '朋友推荐', '线上咨询', '门店来访', '电话咨询', '其他'],
      knowledgeCategories: [...DEFAULT_KNOWLEDGE_CATEGORIES],
    },
    meta: { lastAddress: '', lastBackupAt: '', lastRecorder: '', lastTeam: '' },
    projects: [], customers: [], employees: [], attendance: {},
    templates: [makeBuiltinTemplate()], reports: [], photos: [], knowledge: [], files: [],
    reading: { books: [], notes: [], logs: [] },
  };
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
    reading: {
      books: safeArray(raw.reading?.books),
      notes: safeArray(raw.reading?.notes),
      logs: safeArray(raw.reading?.logs),
    },
  };
  for (const key of ['productTypes', 'productionStatuses', 'projectStatuses', 'customerSources', 'knowledgeCategories']) {
    if (!Array.isArray(s.settings[key])) s.settings[key] = [...base.settings[key]];
  }
  if (!s.templates.length) s.templates.push(makeBuiltinTemplate());
  s.version = APP_VERSION;
  return s;
}

async function loadStateFromDB() {
  const raw = await idbGet('state', STATE_KEY);
  return raw ? normalizeState(raw) : null;
}

/* ---------------- 文件存储 ---------------- */
const urlCache = new Map();
const dataUrlCache = new Map();
async function storeBlob(blob, name = '未命名文件') {
  const id = uid('f');
  const type = blob.type || 'application/octet-stream';
  const meta = { id, name: name || '未命名文件', type, size: blob.size || 0, createdAt: nowISO() };
  await idbPut('files', { id, name: meta.name, type, size: meta.size, blob }, id);
  state.files.push(meta);
  return meta;
}
async function getFileRecord(id) { return await idbGet('files', id); }
async function getFileURL(id) {
  if (urlCache.has(id)) return urlCache.get(id);
  const rec = await idbGet('files', id);
  if (!rec || !rec.blob) return null;
  const url = URL.createObjectURL(rec.blob);
  urlCache.set(id, url);
  return url;
}
async function getFileDataURL(id) {
  if (dataUrlCache.has(id)) return dataUrlCache.get(id);
  const rec = await idbGet('files', id);
  if (!rec || !rec.blob) return null;
  const dataUrl = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(rec.blob);
  });
  dataUrlCache.set(id, dataUrl);
  return dataUrl;
}
function revokeFileURL(id) {
  if (urlCache.has(id)) { try { URL.revokeObjectURL(urlCache.get(id)); } catch (_) {} urlCache.delete(id); }
  dataUrlCache.delete(id);
}
async function deleteFile(id) {
  try { await idbDelete('files', id); } catch (_) {}
  revokeFileURL(id);
  state.files = state.files.filter((f) => f.id !== id);
  return true;
}
async function hydrateFiles(root = document) {
  if (!root) return;
  const nodes = Array.from(root.querySelectorAll('[data-file]:not([data-hydrated])'));
  for (const el of nodes) {
    const id = el.getAttribute('data-file');
    if (!id) continue;
    el.setAttribute('data-hydrated', '1');
    try {
      const url = await getFileURL(id);
      if (!url) { el.classList.add('hydrate-missing'); continue; }
      if (el.tagName === 'IMG' || el.tagName === 'VIDEO' || el.tagName === 'SOURCE' || el.tagName === 'IFRAME') {
        el.setAttribute('src', url);
      } else if (el.tagName === 'A') {
        el.setAttribute('href', url);
      }
    } catch (e) { console.warn('读取文件失败', e); }
  }
}
async function downloadFileById(id, fallbackName = '下载文件') {
  const rec = await getFileRecord(id);
  if (!rec) { toast('文件不存在或已被清理', 'error'); return; }
  const url = URL.createObjectURL(rec.blob);
  const a = document.createElement('a');
  a.href = url; a.download = rec.name || fallbackName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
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

/* ---------------- 状态查询小工具 ---------------- */
function getProject(projectId) { return state.projects.find((p) => p.id === projectId) || null; }
function getEmployee(empId) { return state.employees.find((e) => e.id === empId) || null; }
function activeEmployees() { return state.employees.filter((e) => e.active !== false); }
function getTemplate(id) { return state.templates.find((t) => t.id === id) || null; }
function getFileMeta(id) { return state.files.find((f) => f.id === id) || null; }
function fileName(id) { const f = getFileMeta(id); return f ? f.name : '文件'; }
function todayDateCN() { const d = new Date(); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${weekdayCN(dateStr(d))}`; }

/* ---------------- 提示与弹窗 ---------------- */
function toast(message, type = 'success') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'error' ? ' toast-error' : '');
  el.innerHTML = `${icon(type === 'error' ? 'warning' : 'check')}<span>${esc(message)}</span>`;
  host.appendChild(el);
  setTimeout(() => { el.classList.add('toast-leaving'); setTimeout(() => el.remove(), 260); }, type === 'error' ? 3800 : 2400);
}
const modalEl = () => document.getElementById('modal');
let modalAfterClose = null;
function openModal(innerHtml, className = '', opts = {}) {
  const d = modalEl();
  if (!d) return;
  d.className = 'modal ' + className;
  d.innerHTML = `<div class="modal-card">${innerHtml}</div>`;
  d.dataset.hasClose = opts.closable === false ? '0' : '1';
  d.dataset.kind = opts.kind || 'default';
  modalAfterClose = opts.onClose || null;
  if (!d.open) d.showModal();
  hydrateFiles(d);
  if (typeof opts.onOpen === 'function') setTimeout(() => { try { opts.onOpen(d); } catch (e) { console.error(e); } }, 0);
  const auto = d.querySelector('[autofocus]');
  if (auto && !opts.noAutoFocus) setTimeout(() => {
    if (!d.open) return;
    // 浏览器通常已在 showModal 时聚焦 autofocus 项。延时兜底只处理焦点仍在弹窗本身的情况，避免把用户或自动化已移走的焦点抢回标题栏。
    const active = document.activeElement;
    if (active && active !== d && d.contains(active) && active !== auto) return;
    try { auto.focus({ preventScroll: true }); } catch (_) {}
  }, 40);
}
function closeModal() { const d = modalEl(); if (d && d.open) d.close(); }
function modalHead(title, subtitle = '', opts = {}) {
  const { closable = true, kicker = '' } = opts;
  return `<div class="modal-head"><div>${kicker ? `<div class="page-kicker" style="margin-bottom:5px">${esc(kicker)}</div>` : ''}<h2>${esc(title)}</h2>${subtitle ? `<div class="modal-sub">${subtitle}</div>` : ''}</div>${closable ? `<button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>` : ''}</div>`;
}
function showConfirm(title, message, onConfirm, opts = {}) {
  const confirmLabel = opts.confirmLabel || '确认';
  const danger = opts.danger ? ' btn-danger' : ' btn-primary';
  openModal(`${modalHead(title)}<div class="modal-body"><div style="font-size:13.5px;color:var(--ink-2);line-height:1.8;white-space:pre-line">${esc(message)}</div></div><div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="button" class="btn${danger}" data-action="confirm-ok">${esc(confirmLabel)}</button></div>`, 'modal-sm', { kind: 'confirm' });
  ui.confirmHandler = onConfirm;
}
function showEmpty(iconName, title, desc = '', actionHtml = '') {
  return `<div class="empty"><div class="empty-icon">${icon(iconName)}</div><strong>${esc(title)}</strong>${desc ? `<p>${esc(desc)}</p>` : ''}${actionHtml}</div>`;
}
function clearFormError(form) { const el = form.querySelector('.form-error'); if (el) { el.textContent = ''; el.classList.remove('show'); } }
function setFormError(form, msg) {
  const el = form.querySelector('.form-error');
  if (el) { el.textContent = msg; el.classList.add('show'); } else toast(msg, 'error');
}

/* ---------------- 颜色 / 标签 ---------------- */
const CHIP_TONES = ['green', 'amber', 'blue', 'purple', 'red'];
function toneOf(value) { let h = 0; const s = String(value || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return CHIP_TONES[h % CHIP_TONES.length]; }
function statusChip(value, extra = '') {
  if (!value) return `<span class="muted">—</span>`;
  const v = String(value); let cls = 'chip-' + toneOf(v);
  if (/已完工|已交货|完成|成交|正常|在职|是$/.test(v)) cls = 'chip-green';
  else if (/暂停|未排产|逾期|缺勤|否$/.test(v)) cls = 'chip-red';
  else if (/进行中|生产中|跟进中|已排产|迟到|早退|请假/.test(v)) cls = 'chip-amber';
  return `<span class="chip ${cls} ${extra}">${esc(v)}</span>`;
}
function datalistHtml(id, items) {
  return `<datalist id="${esc(id)}">${(items || []).map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;
}
function optionsHtml(items, selected, placeholder = '') {
  return `${placeholder ? `<option value="">${esc(placeholder)}</option>` : ''}${(items || []).map((v) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(v)}</option>`).join('')}`;
}
