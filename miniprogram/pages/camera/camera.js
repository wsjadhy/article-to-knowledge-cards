const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const photos = require('../../utils/photos');
const canvasUtil = require('../../utils/canvas');

Page(require('../../utils/themed-page')({
  data: {
    projectNames: ['未关联项目'], projectIndex: 0, projectId: '', address: '', team: '',
    shotPath: '', shotSize: 0, shotTakenAt: '', shotTakenText: '', hasShot: false, watermarkPreview: '',
    reportId: '', stepId: '', stepName: '', date: '', reportHint: '', saving: false, savedCount: 0,
  },
  onLoad(options) {
    const state = store.getState();
    const projectId = options.projectId || '';
    const reportId = options.reportId || '';
    const stepId = options.stepId || '';
    const stepName = options.stepName ? decodeURIComponent(options.stepName) : '';
    const date = options.date ? decodeURIComponent(options.date) : core.todayStr();
    const names = ['未关联项目', ...state.projects.map((p) => p.name)];
    const idx = projectId ? Math.max(0, state.projects.findIndex((p) => p.id === projectId) + 1) : 0;
    const address = state.meta.lastAddress || '';
    const reportHint = reportId ? `这张照片会归入当前施工汇报${stepName ? '的「' + stepName + '」工序' : ''}，同时出现在今日施工。` : '';
    this.setData({
      projectNames: names, projectIndex: idx, projectId: projectId || '', address, team: state.settings.teamName || '施工团队',
      reportId, stepId, stepName, date, reportHint,
    });
    wx.setNavigationBarTitle({ title: reportId ? '工序拍照' : '现场拍照' });
    this.updatePreview();
  },
  updatePreview() {
    const team = this.data.team || '施工团队'; const address = String(this.data.address || '').trim() || '（待填写）';
    const time = this.data.shotTakenText || core.fmtFullDateTime(new Date());
    this.setData({ watermarkPreview: `团队：${team}\n地址：${address}\n时间：${time}` });
  },
  onProject(e) {
    const i = Number(e.detail.value) || 0; const state = store.getState();
    this.setData({ projectIndex: i, projectId: i ? state.projects[i - 1].id : '' });
  },
  onAddress(e) { this.setData({ address: e.detail.value }); this.updatePreview(); },
  async takePhoto() {
    let files = await ui.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['camera', 'album'], sizeType: ['original'] });
    if (!files.length) files = await ui.chooseImages({ count: 1, sourceType: ['album'], sizeType: ['original'] });
    const file = files[0]; if (!file) return;
    const now = new Date(); const takenAt = now.toISOString();
    this.setData({ shotPath: file.path, shotSize: file.size || 0, shotTakenAt: takenAt, shotTakenText: core.fmtFullDateTime(now), hasShot: true }, () => this.updatePreview());
  },
  retake() { this.setData({ shotPath: '', shotSize: 0, shotTakenAt: '', shotTakenText: '', hasShot: false }, () => this.updatePreview()); },
  async saveShot() {
    if (!this.data.hasShot) { ui.toast('请先拍摄或选择照片'); return; }
    const address = String(this.data.address || '').trim(); if (!address) { ui.toast('请先填写拍摄地址'); return; }
    if (this.data.saving) return;
    this.setData({ saving: true }); ui.loading('正在添加水印并保存…');
    try {
      const temp = await canvasUtil.watermarkOnPage(this, '#workCanvas', this.data.shotPath, { team: this.data.team, address, time: this.data.shotTakenText });
      photos.saveCameraPhoto(temp, { projectId: this.data.projectId || null, reportId: this.data.reportId || null, stepId: this.data.stepId || null, stepName: this.data.stepName || '', date: this.data.date || core.todayStr(), address }, this.data.shotTakenAt, 0);
      ui.hideLoading();
      this.setData({ saving: false, savedCount: this.data.savedCount + 1, shotPath: '', shotSize: 0, shotTakenAt: '', shotTakenText: '', hasShot: false }, () => this.updatePreview());
      ui.toast(this.data.reportId ? '照片已保存，并加入当前工序；可以继续拍下一张' : '照片已保存，已出现在今日施工；可以继续拍下一张');
    } catch (err) {
      ui.hideLoading(); this.setData({ saving: false }); console.error(err); ui.toast((err && err.message) || '照片保存失败');
    }
  },
  async chooseExisting() {
    const files = await ui.chooseImages({ count: 9, sourceType: ['album'], sizeType: ['original'] }); if (!files.length) return;
    ui.loading('正在保存照片…');
    try {
      const added = await photos.saveUploadedPhotos(files, { projectId: this.data.projectId || null, reportId: this.data.reportId || null, stepId: this.data.stepId || null, stepName: this.data.stepName || '', date: this.data.date || core.todayStr() });
      ui.hideLoading();
      if (added > 0) { ui.toast(`已添加 ${added} 张照片`); setTimeout(() => wx.navigateBack(), 450); }
    } catch (err) { ui.hideLoading(); console.error(err); ui.toast('添加照片失败：' + ((err && err.message) || '未知错误')); }
  },
}));
