/* 公司工作台 · 小程序界面与文件选择辅助 */
'use strict';

const core = require('./core');

function windowInfo() {
  try { return wx.getWindowInfo(); } catch (e) { return wx.getSystemInfoSync(); }
}
function windowWidth() { return windowInfo().windowWidth || 375; }
function isWide(width) { return (width || windowWidth()) >= 960; }
function isDesktop() {
  try {
    const info = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync();
    return ['windows', 'mac'].includes(String(info.platform || '').toLowerCase());
  } catch (e) { return false; }
}
function toast(title, icon = 'none', duration = 1800) {
  if (!title) return;
  wx.showToast({ title: String(title), icon, duration, mask: false });
}
function confirm(content, opts = {}) {
  return new Promise((resolve) => {
    wx.showModal({
      title: opts.title || '请确认', content: String(content || ''), showCancel: true,
      cancelText: opts.cancelText || '取消', confirmText: opts.confirmText || '确定',
      confirmColor: opts.danger ? '#c94d43' : '#0d6b5c',
      success: (res) => resolve(!!res.confirm), fail: () => resolve(false),
    });
  });
}
function loading(title = '处理中…') { wx.showLoading({ title, mask: true }); }
function hideLoading() { try { wx.hideLoading(); } catch (e) {} }

function normalizeMediaFiles(res) {
  const files = (res && (res.tempFiles || res.tempFilePaths || [])) || [];
  return Array.from(files).map((f) => {
    if (typeof f === 'string') return { path: f, size: 0, type: 'image/jpeg' };
    return { path: f.tempFilePath || f.path, size: f.size || 0, type: f.type || (f.fileType === 'video' ? 'video/mp4' : 'image/jpeg') };
  }).filter((f) => f.path);
}
function chooseMedia(opts = {}) {
  const count = Math.max(1, Math.min(20, Number(opts.count) || 1));
  const mediaType = opts.mediaType || ['image'];
  const sourceType = opts.sourceType || ['album', 'camera'];
  return new Promise((resolve) => {
    if (typeof wx.chooseMedia === 'function') {
      wx.chooseMedia({
        count, mediaType, sourceType, sizeType: opts.sizeType || ['original', 'compressed'],
        camera: 'back', success: (res) => resolve(normalizeMediaFiles(res)),
        fail: (err) => {
          if (err && /cancel/i.test(String(err.errMsg || ''))) { resolve([]); return; }
          if (typeof wx.chooseImage === 'function') wx.chooseImage({ count, sourceType, sizeType: opts.sizeType || ['original', 'compressed'], success: (res2) => resolve(normalizeMediaFiles(res2)), fail: () => resolve([]) });
          else resolve([]);
        },
      });
    } else {
      wx.chooseImage({
        count, sourceType, sizeType: opts.sizeType || ['original', 'compressed'],
        success: (res) => resolve(normalizeMediaFiles(res)), fail: () => resolve([]),
      });
    }
  });
}
function chooseImages(opts = {}) { return chooseMedia({ ...opts, mediaType: ['image'] }); }
function chooseOneImage(sourceType = ['album', 'camera']) {
  return chooseImages({ count: 1, sourceType }).then((files) => files[0] || null);
}
function chooseFiles(count = 5, extensions = null) {
  return new Promise((resolve) => {
    if (typeof wx.chooseMessageFile !== 'function') { resolve([]); return; }
    const opts = { count: Math.max(1, Math.min(100, contractCount(count))), type: 'file', success: (res) => resolve((res.tempFiles || []).map((f) => ({ path: f.path, name: f.name, size: f.size, type: f.type || '', time: f.time }))), fail: () => resolve([]) };
    if (extensions && extensions.length) opts.extension = extensions;
    wx.chooseMessageFile(opts);
  });
}
function contractCount(count) { return Number(count) > 0 ? Number(count) : 1; }

function openDocument(filePath, fileType) {
  return new Promise((resolve) => {
    const opts = { filePath, showMenu: true, success: () => resolve(true), fail: (err) => { console.warn('openDocument失败', err); resolve(false); } };
    if (fileType) opts.fileType = fileType;
    wx.openDocument(opts);
  });
}
function shareFile(filePath, fileName) {
  return new Promise((resolve) => {
    if (typeof wx.shareFileMessage !== 'function') { resolve(false); return; }
    wx.shareFileMessage({ filePath, fileName: fileName || '文件', success: () => resolve(true), fail: (err) => { console.warn('shareFileMessage失败', err); resolve(false); } });
  });
}
function saveFileToDisk(filePath, fileName) {
  return new Promise((resolve) => {
    if (typeof wx.saveFileToDisk !== 'function') { resolve(false); return; }
    wx.saveFileToDisk({ filePath, complete: (res) => resolve(!!(res && res.errMsg && res.errMsg.indexOf(':ok') >= 0)) });
  });
}
function saveImageToAlbum(filePath) {
  return new Promise((resolve) => {
    if (typeof wx.saveImageToPhotosAlbum !== 'function') { resolve(false); return; }
    wx.saveImageToPhotosAlbum({ filePath, success: () => resolve(true), fail: () => resolve(false) });
  });
}
async function downloadOrSaveFile(filePath, fileName, kind = '') {
  if (!filePath) { toast('文件不存在或已被清理'); return false; }
  if (typeof wx.saveFileToDisk === 'function') {
    const ok = await saveFileToDisk(filePath, fileName);
    if (ok) toast('文件已保存'); else toast('已取消保存');
    return ok;
  }
  if (kind === 'image' && !isDesktop()) {
    const ok = await saveImageToAlbum(filePath);
    if (ok) { toast('图片已保存到相册'); return true; }
  }
  if (['pdf', 'word', 'excel'].includes(kind) || kind === '') {
    const ok = await openDocument(filePath);
    if (ok) return true;
  }
  const shared = await shareFile(filePath, fileName);
  if (shared) return true;
  toast('当前环境无法直接保存，请点右上角菜单转发文件');
  return false;
}
function previewImages(urls, current) {
  const list = (urls || []).filter(Boolean);
  if (!list.length) return;
  wx.previewImage({ urls: list, current: current || list[0] });
}

function statusTone(value) { return core.statusTone(value); }
function decorateChip(item, field) {
  return { ...item, [`_${field}Tone`]: core.statusTone(item[field]) };
}

module.exports = {
  windowInfo, windowWidth, isWide, isDesktop, toast, confirm, loading, hideLoading,
  chooseMedia, chooseImages, chooseOneImage, chooseFiles, openDocument, shareFile,
  saveFileToDisk, saveImageToAlbum, downloadOrSaveFile, previewImages, statusTone, decorateChip,
};
