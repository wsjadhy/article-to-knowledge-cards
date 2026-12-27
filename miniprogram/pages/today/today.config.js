const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const photos = require('../../utils/photos');

module.exports = {
  data: {
    todayCN: '', filterNames: ['全部项目'], filterIndex: 0, filterValue: 'all',
    photos: [], stats: {}, allCount: 0, shownCount: 0, emptyAll: true,
  },
  onShow() { store.flushSave(); this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh(); },
  refresh() {
    const state = store.getState(); const all = core.todayPhotos(state);
    const filterNames = ['全部项目', ...state.projects.map((p) => p.name), '未关联项目'];
    let idx = Number(this.data.filterIndex) || 0;
    let filterValue = this.data.filterValue;
    if (idx >= filterNames.length) { idx = 0; filterValue = 'all'; }
    let shown = all;
    if (filterValue === 'none') shown = all.filter((p) => !p.projectId);
    else if (filterValue !== 'all') shown = all.filter((p) => p.projectId === filterValue);
    const today = core.todayStr();
    const reportCount = state.reports.filter((r) => r.date === today).length;
    const views = store.currentPhotoViews(state, shown).map((p) => ({ ...p, timeText: p.takenAt ? new Date(p.takenAt).toTimeString().slice(0, 5) : '', fileLabel: core.fileName(state, p.fileId) }));
    this.setData({
      todayCN: core.todayDateCN(), filterNames, filterIndex: idx, filterValue, photos: views,
      stats: { photoCount: all.length, projectCovered: new Set(all.map((p) => p.projectId).filter(Boolean)).size, reportCount },
      allCount: all.length, shownCount: shown.length, emptyAll: all.length === 0,
    });
  },
  onFilter(e) {
    const i = Number(e.detail.value) || 0; const state = store.getState();
    const value = i === 0 ? 'all' : i === this.data.filterNames.length - 1 ? 'none' : state.projects[i - 1].id;
    this.setData({ filterIndex: i, filterValue: value }, () => this.refresh());
  },
  openCamera() { wx.navigateTo({ url: '/pages/camera/camera' }); },
  viewPhoto(e) { wx.navigateTo({ url: `/pages/photo-detail/photo-detail?id=${e.currentTarget.dataset.id}` }); },
  previewPhoto(e) { const i = Number(e.currentTarget.dataset.index) || 0; ui.previewImages(this.data.photos.map((p) => p.path), this.data.photos[i] && this.data.photos[i].path); },
  async downloadPhoto(e) {
    const id = e.currentTarget.dataset.id; const state = store.getState(); const ph = core.getPhoto(state, id); if (!ph) return;
    await ui.downloadOrSaveFile(store.filePath(ph.fileId), core.fileName(state, ph.fileId) || '现场照片.jpg', 'image');
  },
  async deletePhoto(e) {
    const id = e.currentTarget.dataset.id; const state = store.getState(); const ph = core.getPhoto(state, id); if (!ph) return;
    const ok = await ui.confirm('确认删除这张现场照片吗？\n\n删除后，它也会从今日施工、项目现场照片和所属施工汇报的工序照片中移除。', { title: '删除照片', confirmText: '删除照片', danger: true }); if (!ok) return;
    await photos.deletePhotoRecord(id); this.refresh(); ui.toast('照片已删除');
  },
};
