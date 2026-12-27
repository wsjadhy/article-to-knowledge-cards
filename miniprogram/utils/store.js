/* 公司工作台 · 小程序本地状态与本地文件存储 */
'use strict';

const core = require('./core');

const ROOT = `${wx.env.USER_DATA_PATH}/gongzuotai`;
const STATE_PATH = `${ROOT}/state.json`;
const FILES_DIR = `${ROOT}/files`;
const EXPORTS_DIR = `${ROOT}/exports`;
const BACKUPS_DIR = `${ROOT}/backups`;
const maxStorageBytes = 200 * 1024 * 1024;

let _state = null;
let _saveTimer = null;

function exists(path) {
  try { wx.getFileSystemManager().accessSync(path); return true; } catch (e) { return false; }
}
function ensureDir(path) {
  const fs = wx.getFileSystemManager();
  try { fs.accessSync(path); } catch (e) {
    try { fs.mkdirSync(path, true); } catch (err) { console.error('创建目录失败', path, err); }
  }
}
function ensureDirs() {
  ensureDir(ROOT); ensureDir(FILES_DIR); ensureDir(EXPORTS_DIR); ensureDir(BACKUPS_DIR);
}
function init() {
  if (_state) return _state;
  ensureDirs();
  let raw = null;
  try {
    if (exists(STATE_PATH)) raw = JSON.parse(wx.getFileSystemManager().readFileSync(STATE_PATH, 'utf8'));
  } catch (err) {
    console.error('读取本地状态失败，将使用初始数据', err);
    raw = null;
  }
  _state = raw ? core.normalizeState(raw) : core.newState();
  if (!raw) writeStateNow();
  return _state;
}
function getState() { return init(); }
function writeStateNow() {
  if (!_state) return;
  ensureDirs();
  _state.updatedAt = core.nowISO();
  const fs = wx.getFileSystemManager();
  const tmp = `${ROOT}/state.tmp.json`;
  fs.writeFileSync(tmp, JSON.stringify(_state), 'utf8');
  try { fs.copyFileSync(tmp, STATE_PATH); } catch (err) { fs.writeFileSync(STATE_PATH, JSON.stringify(_state), 'utf8'); }
  try { fs.unlinkSync(tmp); } catch (err) {}
}
function flushSave() {
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  if (_state) writeStateNow();
  return _state;
}
function saveSoon(delay = 280) {
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    _saveTimer = null;
    try { writeStateNow(); } catch (err) { console.error('自动保存失败', err); }
  }, delay);
}
function replaceState(next) {
  _state = core.normalizeState(next);
  writeStateNow();
  return _state;
}

function inferExt(name, type) {
  const m = String(name || '').match(/\.([a-zA-Z0-9]{1,10})$/);
  if (m) return '.' + m[1].toLowerCase();
  const t = String(type || '').toLowerCase();
  const map = { 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'application/pdf': '.pdf', 'application/zip': '.zip' };
  return map[t] || '.bin';
}
function inferType(name, fallback = '') {
  const kind = core.fileKind(fallback, name);
  return { image: 'image/jpeg', video: 'video/mp4', pdf: 'application/pdf', word: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', excel: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }[kind] || fallback || 'application/octet-stream';
}
function metaPath(meta) {
  if (!meta) return '';
  const ext = meta.ext || inferExt(meta.name, meta.type);
  return `${FILES_DIR}/${meta.id}${ext}`;
}
function filePath(id) {
  const meta = core.getFileMeta(getState(), id);
  if (!meta) return '';
  const path = metaPath(meta);
  return exists(path) ? path : '';
}
function fileInfo(id) {
  const meta = core.getFileMeta(getState(), id);
  if (!meta) return null;
  const path = metaPath(meta);
  return { ...meta, path: exists(path) ? path : '', kind: core.fileKind(meta.type, meta.name) };
}
function statSize(path) {
  try { return wx.getFileSystemManager().statSync(path).size; } catch (e) { return 0; }
}
function saveTempFile(tempFilePath, name = '未命名文件', type = '', size = 0) {
  const state = getState();
  ensureDirs();
  const fs = wx.getFileSystemManager();
  const id = core.uid('f');
  const finalName = name || '未命名文件';
  const ext = inferExt(finalName, type);
  const dest = `${FILES_DIR}/${id}${ext}`;
  fs.copyFileSync(tempFilePath, dest);
  const meta = { id, name: finalName, type: type || inferType(finalName), size: Number(size) || statSize(dest), ext, createdAt: core.nowISO() };
  state.files.push(meta);
  return meta;
}
function saveBytes(bytes, name = '文件', type = 'application/octet-stream', subdir = FILES_DIR, addMeta = false) {
  const state = getState();
  ensureDirs();
  const fs = wx.getFileSystemManager();
  const finalName = name || '文件';
  if (!addMeta) {
    ensureDir(subdir);
    const dest = `${subdir}/${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}_${finalName.replace(/[\\/:*?"<>|]/g, '_')}`;
    fs.writeFileSync(dest, bytes);
    return dest;
  }
  const id = core.uid('f');
  const ext = inferExt(finalName, type);
  const dest = `${FILES_DIR}/${id}${ext}`;
  fs.writeFileSync(dest, bytes);
  const meta = { id, name: finalName, type, size: statSize(dest), ext, createdAt: core.nowISO() };
  state.files.push(meta);
  return meta;
}
function saveBase64(base64, name = '文件', type = 'application/octet-stream', subdir = FILES_DIR, addMeta = false) {
  const state = getState();
  ensureDirs();
  const fs = wx.getFileSystemManager();
  const finalName = name || '文件';
  const cleanName = finalName.replace(/[\\/:*?"<>|]/g, '_');
  if (!addMeta) {
    ensureDir(subdir);
    const dest = `${subdir}/${cleanName}`;
    fs.writeFileSync(dest, base64, 'base64');
    return dest;
  }
  const id = core.uid('f');
  const ext = inferExt(finalName, type);
  const dest = `${FILES_DIR}/${id}${ext}`;
  fs.writeFileSync(dest, base64, 'base64');
  const meta = { id, name: finalName, type: type || inferType(finalName), size: statSize(dest), ext, createdAt: core.nowISO() };
  state.files.push(meta);
  return meta;
}
function deleteFile(id) {
  const state = getState();
  const meta = core.getFileMeta(state, id);
  if (meta) {
    const path = metaPath(meta);
    try { if (exists(path)) wx.getFileSystemManager().unlinkSync(path); } catch (err) { console.warn('删除文件失败', path, err); }
  }
  state.files = state.files.filter((f) => f.id !== id);
}
function removeAllStoredFiles() {
  const fs = wx.getFileSystemManager();
  for (const dir of [FILES_DIR, EXPORTS_DIR]) {
    ensureDir(dir);
    let names = [];
    try { names = fs.readdirSync(dir); } catch (err) {}
    for (const name of names) {
      try { fs.unlinkSync(`${dir}/${name}`); } catch (err) {}
    }
  }
  getState().files = [];
}
function writeExport(bytesOrString, filename, encoding) {
  ensureDirs(); ensureDir(EXPORTS_DIR);
  const clean = String(filename || 'export').replace(/[\\/:*?"<>|]/g, '_');
  const path = `${EXPORTS_DIR}/${clean}`;
  if (encoding) wx.getFileSystemManager().writeFileSync(path, bytesOrString, encoding);
  else wx.getFileSystemManager().writeFileSync(path, bytesOrString);
  return path;
}
function readFileBuffer(path) {
  return wx.getFileSystemManager().readFileSync(path);
}
function readFileBase64(path) {
  return wx.getFileSystemManager().readFileSync(path, 'base64');
}
function utf8Length(text) {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}
function storageInfo() {
  const state = getState();
  const stateBytes = utf8Length(JSON.stringify(state));
  const fileBytes = (state.files || []).reduce((sum, f) => sum + (Number(f.size) || 0), 0);
  const used = stateBytes + fileBytes;
  return { used, fileBytes, stateBytes, limit: maxStorageBytes, percent: Math.min(100, Math.ceil(used / maxStorageBytes * 100)), free: Math.max(0, maxStorageBytes - used) };
}
function countData() {
  const s = getState();
  return {
    projects: s.projects.length, customers: s.customers.length, employees: s.employees.length, reports: s.reports.length,
    knowledge: s.knowledge.length, photos: s.photos.length, files: s.files.length, templates: s.templates.length,
    filesSize: (s.files || []).reduce((sum, f) => sum + (Number(f.size) || 0), 0),
  };
}
function clearAllData() {
  removeAllStoredFiles();
  _state = core.newState();
  writeStateNow();
  return _state;
}
function currentPhotoViews(state, photos) {
  return (photos || []).map((ph) => ({
    ...ph,
    path: filePath(ph.fileId),
    projectName: core.photoProjectLabel(state, ph),
    sourceLabel: ph.source === 'camera' ? '相机拍摄' : '上传',
    timeText: ph.takenAt ? new Date(ph.takenAt).toTimeString().slice(0, 5) : '',
  }));
}

module.exports = {
  ROOT, STATE_PATH, FILES_DIR, EXPORTS_DIR, BACKUPS_DIR, maxStorageBytes,
  init, getState, replaceState, flushSave, saveSoon, saveTempFile, saveBytes, saveBase64, deleteFile,
  removeAllStoredFiles, writeExport, readFileBuffer, readFileBase64, filePath, fileInfo, exists, ensureDir, ensureDirs,
  statSize, storageInfo, countData, clearAllData, currentPhotoViews, inferExt, inferType,
};
