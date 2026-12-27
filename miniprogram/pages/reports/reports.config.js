const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const reportExport = require('../../utils/report-export');
const pull = require('../../utils/pull-refresh');
const stagger = require('../../utils/stagger');
const motion = require('../../utils/motion');
const tabbar = require('../../utils/tabbar');

module.exports = {
  data: {
    search: '', statusIndex: 0, statusLabels: ['全部状态', '草稿', '已导出'], statusValues: ['all', 'draft', 'exported'], status: 'all',
    reports: [], count: 0, stats: { monthReports: 0, drafts: 0, exported: 0 }, total: 0, staggerOn: false, zoomVisible: false, zoomShow: false, zoomSource: null, zoomLoadOptions: {}, ...pull.data,
  },
  ...pull.methods,
  onLoad(options) {
    const value = options.status || 'all'; const i = Math.max(0, this.data.statusValues.indexOf(value));
    this.setData({ statusIndex: i, status: this.data.statusValues[i] });
  },
  onShow() { store.flushSave(); this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh(); this.playStagger(); },
  playStagger() { stagger.playStagger(this); },
  refresh() {
    const state = store.getState(); const month = core.currentMonth(); const q = String(this.data.search || '').trim().toLowerCase();
    const list = state.reports.filter((r) => {
      if (this.data.status && this.data.status !== 'all') { if (this.data.status === 'draft' ? r.status === 'exported' : r.status !== 'exported') return false; }
      if (!q) return true;
      return [core.reportDisplayTitle(r), r.projectName, r.reportNo, r.recorder, r.templateSnapshot && r.templateSnapshot.name, r.date].some((v) => String(v || '').toLowerCase().includes(q));
    }).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))).map((r, index) => {
      const d = core.parseDate(r.date || core.todayStr());
      return {
        id: r.id, title: core.reportDisplayTitle(r), status: r.status === 'exported' ? '已导出' : '草稿', statusTone: r.status === 'exported' ? 'green' : 'amber',
        templateName: (r.templateSnapshot && r.templateSnapshot.name) || '模板', date: r.date || '', reportNo: r.reportNo || '', recorder: r.recorder || '',
        updatedText: core.fmtDateTimeCN(r.updatedAt), day: core.pad2(d.getDate()), monthDay: `${d.getMonth() + 1}月 · ${core.weekdayCN(r.date || core.todayStr())}`, delay: Math.min(index, 8) * 45,
      };
    });
    this.setData({
      reports: list, count: list.length, total: state.reports.length,
      stats: { monthReports: state.reports.filter((r) => String(r.date || '').startsWith(month)).length, drafts: state.reports.filter((r) => r.status !== 'exported').length, exported: state.reports.filter((r) => r.status === 'exported').length },
    });
  },
  onSearch(e) { this.setData({ search: e.detail.value }); this.refresh(); },
  onStatus(e) { const i = Number(e.detail.value) || 0; this.setData({ statusIndex: i, status: this.data.statusValues[i] }); this.refresh(); },
  newReport() { wx.navigateTo({ url: '/pages/template-picker/template-picker' }); },
  openTemplates() { wx.navigateTo({ url: '/pages/templates/templates' }); },
  async openReport(e) {
    const id = e.currentTarget.dataset.id; if (!id) return;
    let rect = null; try { rect = await motion.queryRect(this, '#reportRow-' + id); } catch (err) { rect = null; }
    const info = ui.windowInfo(); const source = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius: 20 } : { left: info.windowWidth / 2 - 80, top: info.windowHeight / 2 - 60, width: 160, height: 120, radius: 20 };
    tabbar.setHidden(this, true); this.setData({ zoomVisible: true, zoomSource: source, zoomLoadOptions: { id }, zoomShow: true });
  },
  closeZoom() { this.setData({ zoomShow: false }); },
  onZoomClosed() { tabbar.setHidden(this, false); this.setData({ zoomVisible: false, zoomShow: false, zoomSource: null, zoomLoadOptions: {} }); try { wx.setNavigationBarTitle({ title: '施工汇报' }); } catch (e) {} this.refresh(); },
  async deleteReport(e) {
    const id = e.currentTarget.dataset.id; const state = store.getState(); const r = core.getReport(state, id); if (!r) return;
    const ok = await ui.confirm(`确认删除「${core.reportDisplayTitle(r)}」这份施工汇报吗？\n\n汇报里的照片仍然保留在今日施工和项目照片里，不会删除照片文件。`, { title: '删除施工汇报', confirmText: '删除汇报', danger: true }); if (!ok) return;
    state.reports = state.reports.filter((x) => x.id !== id);
    state.photos.forEach((p) => { if (p.reportId === id) { p.reportId = null; p.stepId = null; p.stepName = ''; } });
    store.flushSave(); this.refresh(); ui.toast('施工汇报已删除');
  },
  async exportPdf(e) {
    const id = e.currentTarget.dataset.id; if (!id) return; ui.loading('正在生成 PDF…');
    try { const res = await reportExport.exportReportPdf(id); ui.hideLoading(); this.refresh(); ui.toast(`PDF 已生成（共 ${res.pageCount} 页）`); await ui.openDocument(res.filePath, 'pdf'); }
    catch (err) { ui.hideLoading(); console.error(err); ui.toast('导出失败：' + ((err && err.message) || '未知错误')); }
  },
};
