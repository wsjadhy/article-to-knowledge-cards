const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const photos = require('../../utils/photos');

Page(require('../../utils/themed-page')({
  data: { id: '', path: '', projectName: '', sourceLabel: '', when: '', team: '', address: '', stepName: '', fileName: '', date: '' },
  onLoad(options) { this.setData({ id: options.id || '' }); },
  onShow() { this.refresh(); },
  refresh() {
    const state = store.getState(); const ph = core.getPhoto(state, this.data.id);
    if (!ph) { ui.toast('照片不存在或已删除'); setTimeout(() => wx.navigateBack(), 500); return; }
    const dt = new Date(ph.takenAt);
    this.setData({
      path: store.filePath(ph.fileId), projectName: core.photoProjectLabel(state, ph), sourceLabel: ph.source === 'camera' ? '相机拍摄' : '上传',
      when: isNaN(dt.getTime()) ? ph.date : core.fmtFullDateTime(dt), team: ph.team || '—', address: ph.address || '—', stepName: ph.stepName || '—',
      fileName: core.fileName(state, ph.fileId), date: ph.date || '—',
    });
  },
  preview() { if (this.data.path) ui.previewImages([this.data.path], this.data.path); },
  async download() { await ui.downloadOrSaveFile(this.data.path, this.data.fileName || '现场照片.jpg', 'image'); },
  async remove() {
    const ok = await ui.confirm('确认删除这张现场照片吗？\n\n删除后，它也会从今日施工、项目现场照片和所属施工汇报的工序照片中移除。', { title: '删除照片', confirmText: '删除照片', danger: true }); if (!ok) return;
    await photos.deletePhotoRecord(this.data.id); ui.toast('照片已删除'); setTimeout(() => wx.navigateBack(), 400);
  },
}));
