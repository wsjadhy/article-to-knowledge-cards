/* 公司工作台 · 完整备份、恢复与清空（小程序本地文件版） */
'use strict';

const JSZip = require('../vendor/jszip.min.js');
const store = require('./store');
const core = require('./core');
const ui = require('./ui');

const BACKUP_FORMAT = 'gongzuotai-backup';

function validateBackupObject(parsed) {
  const raw = parsed && parsed.state ? parsed.state : null;
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.projects) || !Array.isArray(raw.customers) || !Array.isArray(raw.templates)) throw new Error('这不是“公司工作台”的完整备份文件。');
  if (parsed.format !== BACKUP_FORMAT) throw new Error('备份格式不认识，无法恢复。');
  if (Number(parsed.version) > 1) throw new Error('备份来自更新版本的应用，当前版本无法恢复。');
  return raw;
}
function backupCounts(raw, fileCount) {
  return `项目 ${raw.projects?.length || 0} 个、客户 ${raw.customers?.length || 0} 位、员工 ${raw.employees?.length || 0} 名、汇报 ${raw.reports?.length || 0} 份、资料 ${raw.knowledge?.length || 0} 条、照片 ${raw.photos?.length || 0} 张、模板 ${raw.templates?.length || 0} 个、文件 ${fileCount} 个。\n（原网页版备份中的“阅读”数据不会恢复到小程序。）`;
}
async function exportBackup() {
  try {
    ui.toast('正在打包完整备份，请稍候…');
    const state = store.getState(); const zip = new JSZip();
    const document = { format: BACKUP_FORMAT, version: 1, exportedAt: core.nowISO(), state: core.deepClone(state) };
    zip.file('data.json', JSON.stringify(document, null, 2), { compression: 'DEFLATE' });
    const folder = zip.folder('files'); let missing = 0;
    for (const meta of (state.files || [])) {
      const path = store.filePath(meta.id);
      if (path) folder.file(meta.id, store.readFileBuffer(path)); else missing++;
    }
    const buffer = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', compressionOptions: { level: 3 } });
    const d = new Date();
    const filename = `公司工作台-完整备份-${core.dateStr(d).replace(/-/g, '')}-${core.pad2(d.getHours())}${core.pad2(d.getMinutes())}.zip`;
    store.ensureDir(store.BACKUPS_DIR); const filePath = `${store.BACKUPS_DIR}/${filename}`;
    wx.getFileSystemManager().writeFileSync(filePath, buffer);
    state.meta.lastBackupAt = core.nowISO(); store.flushSave();
    ui.toast(missing ? `备份已导出（有 ${missing} 个文件记录缺失，未包含）` : '完整备份已导出');
    await ui.downloadOrSaveFile(filePath, filename, 'zip');
    return filePath;
  } catch (err) { console.error(err); ui.toast('导出备份失败：' + ((err && err.message) || '未知错误')); return ''; }
}
async function restoreParsedZip(zip, parsed, fileNames) {
  const raw = validateBackupObject(parsed);
  const next = core.normalizeState(core.deepClone(raw));
  next.files = Array.isArray(next.files) ? next.files : [];
  store.removeAllStoredFiles();
  store.replaceState(next);
  const state = store.getState(); const fs = wx.getFileSystemManager();
  for (const name of fileNames) {
    const id = name.slice(6); let meta = (state.files || []).find((f) => f.id === id);
    if (!meta) { meta = { id, name: id, type: 'application/octet-stream', size: 0, createdAt: core.nowISO() }; state.files.push(meta); }
    const ext = meta.ext || store.inferExt(meta.name, meta.type); meta.ext = ext;
    try {
      const entry = zip.file(name); const bytes = await entry.async('uint8array');
      const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      fs.writeFileSync(`${store.FILES_DIR}/${id}${ext}`, arrayBuffer);
      meta.size = bytes.length;
    } catch (err) { console.warn('恢复文件失败', name, err); }
  }
  store.flushSave();
  return state;
}
async function pickAndRestoreBackup() {
  const files = await ui.chooseFiles(1, ['zip']); if (!files.length) return false;
  const file = files[0];
  try {
    const buffer = store.readFileBuffer(file.path);
    const zip = await JSZip.loadAsync(buffer);
    const dataFile = zip.file('data.json'); if (!dataFile) throw new Error('备份文件中缺少 data.json');
    const parsed = JSON.parse(await dataFile.async('string'));
    const raw = validateBackupObject(parsed);
    const fileNames = Object.keys(zip.files).filter((n) => n.startsWith('files/') && !zip.files[n].dir);
    const content = `备份导出时间：${parsed.exportedAt ? core.fmtDateTimeCN(parsed.exportedAt) : '未知'}\n包含：${backupCounts(raw, fileNames.length)}\n\n恢复后将替换当前小程序内的全部数据和照片、文件。确认恢复吗？`;
    const ok = await ui.confirm(content, { title: '从备份恢复', confirmText: '确认恢复并替换', danger: true }); if (!ok) return false;
    ui.loading('正在恢复备份…');
    try { await restoreParsedZip(zip, parsed, fileNames); ui.hideLoading(); ui.toast('备份已恢复'); return true; }
    catch (err) { ui.hideLoading(); console.error(err); ui.toast('恢复失败：' + ((err && err.message) || '未知错误')); return false; }
  } catch (err) { console.error(err); ui.toast('无法读取备份：' + ((err && err.message) || '文件可能损坏')); return false; }
}
module.exports = { exportBackup, pickAndRestoreBackup, validateBackupObject, restoreParsedZip };
