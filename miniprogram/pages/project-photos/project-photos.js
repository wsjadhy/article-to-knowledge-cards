const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

Page(require('../../utils/themed-page')({
  data: { projectId: '', projectName: '', photos: [] },
  onLoad(options) { this.setData({ projectId: options.id || '' }); },
  onShow() { this.refresh(); },
  refresh() {
    const state = store.getState(); const p = core.getProject(state, this.data.projectId);
    if (!p) { this.setData({ projectName: '', photos: [] }); return; }
    const list = state.photos.filter((x) => x.projectId === p.id).sort((a, b) => String(b.takenAt || '').localeCompare(String(a.takenAt || '')));
    this.setData({ projectName: p.name, photos: store.currentPhotoViews(state, list) });
    wx.setNavigationBarTitle({ title: `项目现场照片 · ${p.name}` });
  },
  preview(e) { const i = Number(e.currentTarget.dataset.index) || 0; ui.previewImages(this.data.photos.map((p) => p.path), this.data.photos[i] && this.data.photos[i].path); },
  goCamera() { wx.navigateTo({ url: `/pages/camera/camera?projectId=${this.data.projectId}` }); },
}));
