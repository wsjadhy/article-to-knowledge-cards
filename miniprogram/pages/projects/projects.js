const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const pull = require('../../utils/pull-refresh');
const stagger = require('../../utils/stagger');
const motion = require('../../utils/motion');
const tabbar = require('../../utils/tabbar');

Page(require('../../utils/themed-page')({
  data: {
    wide: false, search: '', statusIndex: 0, prodIndex: 0, statusOptions: ['全部状态'], prodOptions: ['全部排产状态'],
    projects: [], total: 0, filteredCount: 0, status: '', production: '', staggerOn: false, zoomVisible: false, zoomShow: false, zoomSource: null, zoomLoadOptions: {}, ...pull.data,
  },
  ...pull.methods,
  onLoad(options) {
    const state = store.getState();
    const status = options.status ? decodeURIComponent(options.status) : '';
    const production = options.production ? decodeURIComponent(options.production) : '';
    const statusOptions = ['全部状态', ...state.settings.projectStatuses];
    const prodOptions = ['全部排产状态', ...state.settings.productionStatuses];
    this.setData({
      status: statusOptions.includes(status) ? status : '',
      production: prodOptions.includes(production) ? production : '',
      statusOptions, prodOptions,
    });
  },
  onShow() {
    const tabBar = typeof this.getTabBar === 'function' ? this.getTabBar() : null; if (tabBar && tabBar.setSelected) tabBar.setSelected(1);
    store.flushSave();
    const state = store.getState();
    const statusOptions = ['全部状态', ...state.settings.projectStatuses];
    const prodOptions = ['全部排产状态', ...state.settings.productionStatuses];
    let sIdx = statusOptions.indexOf(this.data.status); if (sIdx < 0) sIdx = 0;
    let pIdx = prodOptions.indexOf(this.data.production); if (pIdx < 0) pIdx = 0;
    this.setData({ statusOptions, prodOptions, statusIndex: sIdx, prodIndex: pIdx, status: sIdx ? statusOptions[sIdx] : '', production: pIdx ? prodOptions[pIdx] : '' });
    this.setData({ wide: ui.isWide() });
    this.refresh();
    const shell = this.selectComponent('#shell'); if (shell) shell.refresh();
    this.playStagger();
  },
  playStagger() { stagger.playStagger(this); },
  onResize(res) { this.setData({ wide: ui.isWide(res.size.windowWidth) }); },
  refresh() {
    const state = store.getState();
    const q = String(this.data.search || '').trim().toLowerCase();
    const list = state.projects.filter((p) => {
      if (this.data.status && p.status !== this.data.status) return false;
      if (this.data.production && p.productionStatus !== this.data.production) return false;
      if (!q) return true;
      return [p.name, p.ownerName, p.ownerPhone, p.productType, p.salesOwner, p.note].some((v) => String(v || '').toLowerCase().includes(q));
    }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).map((p, index) => ({
      ...p, pct: core.clamp(Number(p.progress) || 0, 0, 100), photoCount: core.projectPhotoCount(state, p.id),
      prodTone: core.statusTone(p.productionStatus), statusTone: core.statusTone(p.status),
      photoLabel: core.projectPhotoCount(state, p.id) ? `${core.projectPhotoCount(state, p.id)} 张` : '暂无',
      delay: Math.min(index, 8) * 45,
    }));
    this.setData({ projects: list, total: state.projects.length, filteredCount: list.length });
  },
  onSearch(e) { this.setData({ search: e.detail.value }); this.refresh(); },
  onStatus(e) { const i = Number(e.detail.value) || 0; this.setData({ statusIndex: i, status: i ? this.data.statusOptions[i] : '' }); this.refresh(); },
  onProd(e) { const i = Number(e.detail.value) || 0; this.setData({ prodIndex: i, production: i ? this.data.prodOptions[i] : '' }); this.refresh(); },
  clearFilters() { this.setData({ search: '', statusIndex: 0, prodIndex: 0, status: '', production: '' }); this.refresh(); },
  newProject() { wx.navigateTo({ url: '/pages/project-form/project-form' }); },
  async editProject(e) {
    const id = e.currentTarget.dataset.id; if (!id) return;
    let rect = null; try { rect = await motion.queryRect(this, '#projCard-' + id); } catch (err) { rect = null; }
    const info = ui.windowInfo(); const source = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius: 22 } : { left: info.windowWidth / 2 - 80, top: info.windowHeight / 2 - 60, width: 160, height: 120, radius: 22 };
    tabbar.setHidden(this, true); this.setData({ zoomVisible: true, zoomSource: source, zoomLoadOptions: { id }, zoomShow: true });
  },
  closeZoom() { this.setData({ zoomShow: false }); },
  onZoomClosed() { tabbar.setHidden(this, false); this.setData({ zoomVisible: false, zoomShow: false, zoomSource: null, zoomLoadOptions: {} }); try { wx.setNavigationBarTitle({ title: '项目' }); } catch (e) {} this.refresh(); },
  viewPhotos(e) { wx.navigateTo({ url: `/pages/project-photos/project-photos?id=${e.currentTarget.dataset.id}` }); },
  async deleteProject(e) {
    const id = e.currentTarget.dataset.id; const state = store.getState(); const p = core.getProject(state, id); if (!p) return;
    const ok = await ui.confirm(`确认删除项目「${p.name}」吗？\n\n已有的施工汇报和现场照片不会被删除，但会解除与这个项目的关联。`, { title: '删除项目', confirmText: '删除项目', danger: true });
    if (!ok) return;
    state.projects = state.projects.filter((x) => x.id !== id);
    state.reports.forEach((r) => { if (r.projectId === id) r.projectId = null; });
    state.photos.forEach((ph) => { if (ph.projectId === id) ph.projectId = null; });
    store.flushSave(); this.refresh(); ui.toast('项目已删除');
  },
}));
