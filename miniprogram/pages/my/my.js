const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const motion = require('../../utils/motion');
const stagger = require('../../utils/stagger');
const tabbar = require('../../utils/tabbar');

const MODULE_ROUTES = { settings: '/pages/settings/settings', reports: '/pages/reports/reports', today: '/pages/today/today', attendance: '/pages/attendance/attendance' };
const ICON_LABELS = core.MY_ICON_OPTIONS.map((x) => x.label);

function summaryOf(state, moduleKey) {
  const today = core.todayStr();
  if (moduleKey === 'settings') return `项目 ${state.projects.length} · 客户 ${state.customers.length}`;
  if (moduleKey === 'reports') return `${state.reports.filter((r) => r.status !== 'exported').length} 份草稿 · ${state.reports.length} 份汇报`;
  if (moduleKey === 'today') return `今日 ${state.photos.filter((p) => p.date === today).length} 张照片`;
  if (moduleKey === 'attendance') {
    const emps = core.activeEmployees(state); const att = state.attendance[today] || {};
    const present = emps.filter((e) => att[e.id] && att[e.id].in && !att[e.id].leave).length;
    return `${present}/${emps.length} 已到岗 · ${state.employees.length} 名员工`;
  }
  return '';
}

Page(require('../../utils/themed-page')({
  data: {
    editing: false, profileName: '管理员', profileInitial: '管', avatarPath: '', companyLine: '', staggerOn: false, dragKey: '',
    cards: [], hiddenCards: [], panelOpen: false, panelSource: null, panelMode: '', panelTitle: '', profileDraftName: '', profileDraftAvatar: '',
    editCard: null, iconLabels: ICON_LABELS, colorOptions: core.MY_COLOR_OPTIONS, iconOptions: core.MY_ICON_OPTIONS,
    zoomVisible: false, zoomShow: false, zoomKind: '', zoomSource: null, zoomLoadOptions: {},
  },
  onShow() {
    const tabBar = typeof this.getTabBar === 'function' ? this.getTabBar() : null; if (tabBar && tabBar.setSelected) tabBar.setSelected(4);
    try { store.flushSave(); } catch (e) {}
    this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh();
    if (!this.data.editing) this.playStagger();
  },
  onHide() { if (this._drag) { this._drag = null; this.setData({ dragKey: '' }); } try { store.flushSave(); } catch (e) {} },
  playStagger() { stagger.playStagger(this); },
  refresh() {
    const state = store.getState(); const p = state.profile; const visible = []; const hidden = [];
    state.myCards.slice().sort((a, b) => a.order - b.order).forEach((c, i) => {
      const view = { ...c, iconMark: core.iconMark(c.iconKey), color: core.colorValue(c.colorKey), summary: summaryOf(state, c.moduleKey), delay: Math.min(i, 8) * 45 };
      (c.visible ? visible : hidden).push(view);
    });
    const pName = p.userName || '管理员';
    this.setData({
      profileName: pName, profileInitial: core.firstChar(pName), avatarPath: p.avatarFileId ? store.filePath(p.avatarFileId) : '',
      companyLine: `${state.settings.companyName || '公司工作台'} · ${state.settings.teamName || '施工团队'}`,
      cards: visible, hiddenCards: hidden,
    });
    if (this.data.panelMode) this.rebuildPanel();
  },
  enterEdit() { this.setData({ editing: true }); },
  leaveEdit() {
    if (this.data.panelOpen) { this.closePanel(); return; }
    try { store.flushSave(); } catch (e) {}
    this.setData({ editing: false, dragKey: '' }); this.refresh();
  },
  async openModule(e) {
    const key = e.currentTarget.dataset.key;
    if (this.data.editing) { this.openCardEditor(key); return; }
    if (!MODULE_ROUTES[key]) return;
    let rect = null; try { rect = await motion.queryRect(this, '#myCard-' + key); } catch (err) { rect = null; }
    const info = ui.windowInfo(); const source = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius: 22 } : { left: info.windowWidth / 2 - 80, top: info.windowHeight / 2 - 60, width: 160, height: 120, radius: 22 };
    tabbar.setHidden(this, true); this.setData({ zoomVisible: true, zoomKind: key, zoomSource: source, zoomLoadOptions: {}, zoomShow: true });
  },
  closeZoom() { this.setData({ zoomShow: false }); },
  onZoomClosed() { tabbar.setHidden(this, false); this.setData({ zoomVisible: false, zoomShow: false, zoomKind: '', zoomSource: null, zoomLoadOptions: {} }); try { wx.setNavigationBarTitle({ title: '我的' }); } catch (e) {} this.refresh(); },
  async openProfileEditor() {
    if (this.data.panelOpen || this._opening) return; this._opening = true;
    const rect = await motion.queryRect(this, '#myProfile'); this._opening = false;
    const state = store.getState(); this.setData({ panelMode: 'profile', panelTitle: '编辑个人资料', profileDraftName: state.profile.userName || '管理员', profileDraftAvatar: state.profile.avatarFileId ? store.filePath(state.profile.avatarFileId) : '' });
    const info = ui.windowInfo(); tabbar.setHidden(this, true); this.setData({ panelOpen: true, panelSource: rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius: 24 } : { left: info.windowWidth / 2 - 60, top: 120, width: 120, height: 60, radius: 24 } });
  },
  async openCardEditor(key) {
    if (this.data.panelOpen || this._opening) return; const state = store.getState(); const c = state.myCards.find((x) => x.moduleKey === key); if (!c) return;
    this._opening = true; const rect = await motion.queryRect(this, '#myCard-' + key); this._opening = false;
    const iconIndex = Math.max(0, core.MY_ICON_OPTIONS.findIndex((x) => x.key === c.iconKey)); const colorIndex = Math.max(0, core.MY_COLOR_OPTIONS.findIndex((x) => x.key === c.colorKey));
    tabbar.setHidden(this, true); this.setData({ panelMode: 'card', panelTitle: '编辑卡片', editCard: { ...c, iconMark: core.iconMark(c.iconKey), iconIndex, colorIndex, color: core.colorValue(c.colorKey) }, panelOpen: true, panelSource: rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius: 22 } : { left: 20, top: 160, width: 150, height: 110, radius: 22 } });
  },
  rebuildPanel() {
    const state = store.getState();
    if (this.data.panelMode === 'profile') {
      this.setData({ profileDraftName: state.profile.userName || '管理员', profileDraftAvatar: state.profile.avatarFileId ? store.filePath(state.profile.avatarFileId) : '' });
    } else if (this.data.panelMode === 'card' && this.data.editCard) {
      const c = state.myCards.find((x) => x.moduleKey === this.data.editCard.moduleKey); if (!c) return;
      const iconIndex = Math.max(0, core.MY_ICON_OPTIONS.findIndex((x) => x.key === c.iconKey)); const colorIndex = Math.max(0, core.MY_COLOR_OPTIONS.findIndex((x) => x.key === c.colorKey));
      this.setData({ editCard: { ...c, iconMark: core.iconMark(c.iconKey), iconIndex, colorIndex, color: core.colorValue(c.colorKey) } });
    }
  },
  closePanel() { try { store.flushSave(); } catch (e) {} this.setData({ panelOpen: false }); },
  onPanelClosed() {
    const state = store.getState(); state.profile = core.normalizeProfile(state.profile); state.myCards = core.normalizeMyCards(state.myCards); store.flushSave();
    tabbar.setHidden(this, false); this.setData({ panelOpen: false, panelMode: '', panelSource: null, editCard: null }); this.refresh();
  },
  onProfileNameInput(e) { const v = e.detail.value; store.getState().profile.userName = v; this.setData({ profileDraftName: v }); store.saveSoon(); },
  async pickAvatar() {
    const file = await ui.chooseOneImage(['album', 'camera']); if (!file) return;
    let meta; try { meta = store.saveTempFile(file.path, `头像-${Date.now()}.jpg`, 'image/jpeg', file.size || 0); } catch (err) { console.error(err); ui.toast('头像保存失败'); return; }
    const state = store.getState(); const old = state.profile.avatarFileId; state.profile.avatarFileId = meta.id; store.flushSave(); if (old && old !== meta.id) store.deleteFile(old); this.refresh(); ui.toast('头像已更新');
  },
  removeAvatar() { const state = store.getState(); const old = state.profile.avatarFileId; state.profile.avatarFileId = null; store.flushSave(); if (old) store.deleteFile(old); this.refresh(); ui.toast('已恢复默认头像'); },
  onCardTitleInput(e) { const c = store.getState().myCards.find((x) => x.moduleKey === this.data.editCard.moduleKey); if (!c) return; c.title = e.detail.value; this.setData({ 'editCard.title': e.detail.value }); store.saveSoon(); },
  onCardIconChange(e) { const idx = Number(e.detail.value) || 0; const opt = core.MY_ICON_OPTIONS[idx]; const c = store.getState().myCards.find((x) => x.moduleKey === this.data.editCard.moduleKey); if (!c || !opt) return; c.iconKey = opt.key; this.setData({ 'editCard.iconKey': opt.key, 'editCard.iconMark': opt.mark, 'editCard.iconIndex': idx }); store.saveSoon(); },
  onCardColorPick(e) { const idx = Number(e.currentTarget.dataset.index) || 0; const opt = core.MY_COLOR_OPTIONS[idx]; const c = store.getState().myCards.find((x) => x.moduleKey === this.data.editCard.moduleKey); if (!c || !opt) return; c.colorKey = opt.key; this.setData({ 'editCard.colorKey': opt.key, 'editCard.color': opt.value, 'editCard.colorIndex': idx }); store.saveSoon(); },
  onCardVisibleChange(e) { const c = store.getState().myCards.find((x) => x.moduleKey === this.data.editCard.moduleKey); if (!c) return; c.visible = !!e.detail.value; this.setData({ 'editCard.visible': c.visible }); store.saveSoon(); },
  restoreCard(e) { const c = store.getState().myCards.find((x) => x.moduleKey === e.currentTarget.dataset.key); if (!c) return; c.visible = true; store.flushSave(); this.refresh(); ui.toast('已恢复到我的工具'); },
  onDragStart(e) {
    if (!this.data.editing || this.data.panelOpen || !e.touches || !e.touches[0]) return;
    const key = e.currentTarget.dataset.key; this._drag = { key, startY: e.touches[0].clientY, delta: 0 }; this.setData({ dragKey: key });
  },
  onDragMove(e) { if (!this._drag || !e.touches || !e.touches[0]) return; this._drag.delta = e.touches[0].clientY - this._drag.startY; },
  onDragEnd() {
    const d = this._drag; this._drag = null; if (!d) return; this.setData({ dragKey: '' });
    if (d.delta > 34) this.moveCard(d.key, 1); else if (d.delta < -34) this.moveCard(d.key, -1);
  },
  moveCard(key, dir) {
    const state = store.getState(); const all = state.myCards.slice().sort((a, b) => a.order - b.order);
    const positions = []; all.forEach((c, i) => { if (c.visible) positions.push(i); });
    const visible = positions.map((i) => all[i]); const i = visible.findIndex((c) => c.moduleKey === key); const j = i + dir;
    if (i < 0 || j < 0 || j >= visible.length) return;
    const tmp = visible[i]; visible[i] = visible[j]; visible[j] = tmp; positions.forEach((pos, k) => { all[pos] = visible[k]; }); all.forEach((c, idx) => { c.order = idx; }); state.myCards = all; store.flushSave(); this.refresh();
  },
  async resetCards() {
    const ok = await ui.confirm('恢复默认卡片会还原四张工具卡片的默认名称、图标、颜色、顺序和显示状态，不影响任何业务数据。继续吗？', { title: '恢复默认卡片', confirmText: '恢复默认', danger: true }); if (!ok) return;
    store.getState().myCards = core.createDefaultMyCards(); store.flushSave(); this.refresh(); ui.toast('已恢复默认卡片');
  },
  noop() {},
}));
