/* 公司工作台 · 现场照片记录与上传 */
'use strict';

const store = require('./store');
const core = require('./core');

function addPhotoRecord(data) {
  const state = store.getState();
  const ph = {
    id: core.uid('ph'), fileId: data.fileId, projectId: data.projectId || null, reportId: data.reportId || null,
    stepId: data.stepId || null, stepName: data.stepName || '', date: data.date || core.todayStr(),
    takenAt: data.takenAt || core.nowISO(), address: data.address || '', team: data.team || state.settings.teamName || '',
    source: data.source || 'upload',
  };
  state.photos.push(ph);
  return ph;
}
async function deletePhotoRecord(photoId) {
  const state = store.getState(); const ph = core.getPhoto(state, photoId); if (!ph) return;
  state.photos = state.photos.filter((p) => p.id !== photoId);
  core.removePhotoFromReports(state, photoId);
  store.deleteFile(ph.fileId);
  store.flushSave();
}
function tempName(file, fallback) {
  if (file.name) return file.name;
  const path = String(file.path || '');
  const m = path.match(/\.([a-zA-Z0-9]{1,8})(?:\?|$)/);
  return `${fallback}-${Date.now()}${m ? '.' + m[1] : '.jpg'}`;
}
async function saveUploadedPhotos(files, ctx = {}) {
  const state = store.getState(); let added = 0;
  for (const file of Array.from(files || [])) {
    if (!file || !file.path) continue;
    const kind = core.fileKind(file.type || '', file.path);
    if (kind !== 'image') { wx.showToast({ title: '已跳过非图片文件', icon: 'none' }); continue; }
    const meta = store.saveTempFile(file.path, tempName(file, '现场照片'), 'image/jpeg', file.size || 0);
    const ph = addPhotoRecord({
      fileId: meta.id, projectId: ctx.projectId || null, reportId: ctx.reportId || null, stepId: ctx.stepId || null,
      stepName: ctx.stepName || '', date: ctx.date || core.todayStr(), takenAt: ctx.takenAt || core.nowISO(),
      address: ctx.address || '', team: state.settings.teamName, source: 'upload',
    });
    if (ctx.reportId) core.attachPhotoToReport(state, ctx.reportId, ctx.stepId, ph.id);
    added++;
  }
  store.flushSave();
  return added;
}
function saveCameraPhoto(tempFilePath, ctx = {}, takenAt, size = 0) {
  const state = store.getState();
  const name = `现场照片-${core.dateStr(new Date())}-${core.pad2(new Date().getHours())}${core.pad2(new Date().getMinutes())}${core.pad2(new Date().getSeconds())}.jpg`;
  const meta = store.saveTempFile(tempFilePath, name, 'image/jpeg', size);
  const ph = addPhotoRecord({
    fileId: meta.id, projectId: ctx.projectId || null, reportId: ctx.reportId || null, stepId: ctx.stepId || null,
    stepName: ctx.stepName || '', date: ctx.date || core.todayStr(), takenAt: takenAt || core.nowISO(),
    address: ctx.address || '', team: state.settings.teamName, source: 'camera',
  });
  if (ctx.reportId) core.attachPhotoToReport(state, ctx.reportId, ctx.stepId, ph.id);
  if (ctx.address) state.meta.lastAddress = ctx.address;
  store.flushSave();
  return ph;
}
module.exports = { addPhotoRecord, deletePhotoRecord, saveUploadedPhotos, saveCameraPhoto };
