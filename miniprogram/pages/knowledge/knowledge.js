const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const motion = require('../../utils/motion');
const pull = require('../../utils/pull-refresh');
const stagger = require('../../utils/stagger');
const tabbar = require('../../utils/tabbar');

Page(require('../../utils/themed-page')({
  data: {
    search: '', categories: ['全部'], activeCategory: '全部', favOnly: false, managing: false, staggerOn: false,
    cards: [], count: 0, total: 0, announcement: '', announcementEditing: false, announcementDraft: '',
    sharedRendered: false, sharedBackdrop: 0, sharedGhostVisible: false, sharedGhostStyle: '', sharedContentVisible: false, sharedSource: null, sharedImagePath: '', detailId: '', detail: null,
    ...pull.data,
  },
  ...pull.methods,
  onShow() {
    const tabBar = typeof this.getTabBar === 'function' ? this.getTabBar() : null; if (tabBar && tabBar.setSelected) tabBar.setSelected(2);
    try { store.flushSave(); } catch (e) {}
    this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh();
    if (!this.data.managing) this.playStagger();
  },
  playStagger() { stagger.playStagger(this); },
  refresh() {
    const state = store.getState(); const cats = ['全部', ...state.settings.knowledgeCategories];
    let active = this.data.activeCategory; if (!cats.includes(active)) active = '全部';
    const q = String(this.data.search || '').trim().toLowerCase();
    const cards = state.knowledge.filter((k) => {
      if (active !== '全部' && k.category !== active) return false;
      if (this.data.favOnly && !k.favorite) return false;
      if (!q) return true;
      const attNames = (k.attachments || []).map((id) => core.fileName(state, id)).join(' ');
      return [k.title, (k.tags || []).join(' '), k.applicable, k.body, attNames].some((v) => String(v || '').toLowerCase().includes(q));
    }).sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))).map((k, index) => {
      const atts = (k.attachments || []).map((id) => core.getFileMeta(state, id)).filter(Boolean);
      const kinds = Array.from(new Set(atts.map((m) => core.fileKind(m.type, m.name))));
      return {
        id: k.id, title: k.title, initial: core.firstChar(k.title), coverPath: k.coverFileId ? store.filePath(k.coverFileId) : '',
        tags: (k.tags || []).slice(0, 3), pinned: !!k.pinned, applicable: k.applicable || '', category: k.category,
        attCount: atts.length, kindsText: kinds.map((x) => core.kindName(x)).join(' / '), updatedText: core.fmtDateTimeCN(k.updatedAt),
        favorite: !!k.favorite, delay: Math.min(index, 8) * 45,
      };
    });
    this.setData({ categories: cats, activeCategory: active, cards, count: cards.length, total: state.knowledge.length, announcement: state.settings.announcement || '' });
  },
  onSearch(e) { this.setData({ search: e.detail.value }); this.refresh(); },
  setCategory(e) { this.setData({ activeCategory: e.currentTarget.dataset.value }); this.refresh(); },
  toggleFavFilter() { this.setData({ favOnly: !this.data.favOnly }); this.refresh(); },
  resetFilters() { this.setData({ search: '', activeCategory: '全部', favOnly: false }); this.refresh(); },
  toggleManage() { this.setData({ managing: !this.data.managing }, () => this.refresh()); },
  buildDetail(k) {
    const state = store.getState();
    const attachments = (k.attachments || []).map((fid) => store.fileInfo(fid)).filter(Boolean).map((f) => ({ ...f, sizeText: core.fmtFileSize(f.size), kindName: core.kindName(f.kind) }));
    return { id: k.id, title: k.title, initial: core.firstChar(k.title), category: k.category, updatedText: core.fmtDateTimeCN(k.updatedAt), coverPath: k.coverFileId ? store.filePath(k.coverFileId) : '', tags: k.tags || [], pinned: !!k.pinned, favorite: !!k.favorite, applicable: k.applicable || '', body: k.body || '', media: attachments.filter((a) => ['image', 'video', 'pdf'].includes(a.kind)), attachments };
  },
  async openDetail(e) {
    const id = e.currentTarget.dataset.id; const state = store.getState(); const k = core.getKnowledge(state, id); if (!k) return;
    let rect = null; try { rect = await motion.queryRect(this, '#kbCover-' + id); } catch (err) { rect = null; }
    const info = ui.windowInfo(); const source = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius: 22 } : { left: 20, top: 160, width: 150, height: 130, radius: 22 };
    const detail = this.buildDetail(k);
    const m = motion.morphMetrics(source, { left: 0, top: 0, width: info.windowWidth, height: 280, radius: 0 });
    this._sharedMorph = m; this._sharedWidth = info.windowWidth;
    tabbar.setHidden(this, true);
    const token = (this._sharedToken = (this._sharedToken || 0) + 1); clearTimeout(this._sharedTimer);
    this.setData({ detailId: id, detail, sharedSource: source, sharedImagePath: k.coverFileId ? store.filePath(k.coverFileId) : '', sharedRendered: true, sharedBackdrop: 0, sharedGhostVisible: true, sharedContentVisible: false, sharedGhostStyle: this._ghostStyle(m, info.windowWidth, 'transition:none;') });
    this._sharedTimer = setTimeout(() => {
      if (token !== this._sharedToken) return;
      this.setData({ sharedGhostStyle: `left:0; top:0; width:${info.windowWidth}px; height:280px; opacity:1; transform:translate3d(0,0,0) scale(1,1); border-radius:0px; transform-origin:top left; transition: transform .42s cubic-bezier(.2,.86,.24,1), border-radius .42s cubic-bezier(.2,.86,.24,1);`, sharedBackdrop: 1 });
      this._sharedTimer = setTimeout(() => { if (token === this._sharedToken) this.setData({ sharedContentVisible: true, sharedGhostVisible: false }); }, 290);
    }, 28);
  },
  _ghostStyle(m, width, transition) { return `left:0; top:0; width:${width}px; height:280px; opacity:1; transform:${m.fromTransform}; border-radius:${m.fromRadius}; transform-origin:top left; ${transition}`; },
  closeDetail() {
    try { store.flushSave(); } catch (e) {}
    if (!this.data.sharedRendered) return; const token = (this._sharedToken = (this._sharedToken || 0) + 1); clearTimeout(this._sharedTimer);
    const width = this._sharedWidth || ui.windowInfo().windowWidth; const m = this._sharedMorph || motion.morphMetrics(this.data.sharedSource || {}, { left: 0, top: 0, width, height: 280, radius: 0 });
    this.setData({ sharedContentVisible: false, sharedGhostVisible: true, sharedBackdrop: 0, sharedGhostStyle: this._ghostStyle(m, width, 'transition: transform .34s cubic-bezier(.4,0,.2,1), border-radius .34s cubic-bezier(.4,0,.2,1);') });
    this._sharedTimer = setTimeout(() => { if (token === this._sharedToken) this.onDetailClosed(); }, 360);
  },
  onDetailClosed() { tabbar.setHidden(this, false); this.setData({ sharedRendered: false, sharedBackdrop: 0, sharedGhostVisible: false, sharedGhostStyle: '', sharedContentVisible: false, detailId: '', detail: null, sharedSource: null, sharedImagePath: '' }); this.refresh(); },
  detailFavorite() {
    const state = store.getState(); const k = core.getKnowledge(state, this.data.detailId); if (!k) return; k.favorite = !k.favorite; store.flushSave();
    this.setData({ detail: this.buildDetail(k) }); this.refresh(); ui.toast(k.favorite ? '已收藏' : '已取消收藏');
  },
  detailEdit() { const id = this.data.detailId; (this._sharedToken = (this._sharedToken || 0) + 1); clearTimeout(this._sharedTimer); this.onDetailClosed(); try { store.flushSave(); } catch (e) {} if (id) wx.navigateTo({ url: `/pages/knowledge-form/knowledge-form?id=${id}` }); },
  detailPreviewImage(e) { const url = e.currentTarget.dataset.path; const urls = ((this.data.detail && this.data.detail.media) || []).filter((m) => m.kind === 'image').map((m) => m.path).filter(Boolean); ui.previewImages(urls, url); },
  async detailOpenAttachment(e) {
    const item = ((this.data.detail && this.data.detail.attachments) || []).find((a) => a.id === e.currentTarget.dataset.id); if (!item) return; const path = item.path || store.filePath(item.id); if (!path) { ui.toast('文件不存在或已被清理'); return; }
    if (item.kind === 'image') { this.detailPreviewImage({ currentTarget: { dataset: { path } } }); return; }
    if (['pdf', 'word', 'excel'].includes(item.kind)) { const ok = await ui.openDocument(path); if (ok) return; }
    await ui.downloadOrSaveFile(path, item.name, item.kind);
  },
  async detailSaveAttachment(e) { const item = ((this.data.detail && this.data.detail.attachments) || []).find((a) => a.id === e.currentTarget.dataset.id); if (item) await ui.downloadOrSaveFile(item.path, item.name, item.kind); },
  async detailRemoveAttachment(e) {
    const fid = e.currentTarget.dataset.id; const state = store.getState(); const k = core.getKnowledge(state, this.data.detailId); if (!k) return;
    const ok = await ui.confirm('确认删除这个附件吗？删除后不能撤销。', { title: '删除附件', confirmText: '删除附件', danger: true }); if (!ok) return;
    k.attachments = (k.attachments || []).filter((id) => id !== fid); store.deleteFile(fid); k.updatedAt = core.nowISO(); store.flushSave(); this.setData({ detail: this.buildDetail(k) }); this.refresh(); ui.toast('附件已删除');
  },
  onCardTap(e) { if (this.data.managing) this.editCard(e); else this.openDetail(e); },
  editCard(e) { const id = e.currentTarget.dataset.id; if (id) wx.navigateTo({ url: `/pages/knowledge-form/knowledge-form?id=${id}` }); },
  toggleFav(e) {
    const state = store.getState(); const k = core.getKnowledge(state, e.currentTarget.dataset.id); if (!k) return;
    k.favorite = !k.favorite; store.flushSave(); this.refresh(); ui.toast(k.favorite ? '已收藏' : '已取消收藏');
  },
  newKnowledge() { wx.navigateTo({ url: '/pages/knowledge-form/knowledge-form' }); },
  async deleteCard(e) {
    const state = store.getState(); const k = core.getKnowledge(state, e.currentTarget.dataset.id); if (!k) return;
    const ok = await ui.confirm(`确认删除资料「${k.title}」吗？\n\n这条资料的封面和附件也会一并删除，不能撤销。`, { title: '删除资料', confirmText: '删除资料', danger: true }); if (!ok) return;
    const fileIds = [...(k.attachments || []), ...(k.coverFileId ? [k.coverFileId] : [])]; state.knowledge = state.knowledge.filter((x) => x.id !== k.id);
    for (const fid of fileIds) store.deleteFile(fid); store.flushSave(); this.refresh(); ui.toast('资料已删除');
  },
  openAnnouncement() { this.setData({ announcementEditing: true, announcementDraft: this.data.announcement }); },
  closeAnnouncement() { this.setData({ announcementEditing: false }); },
  onAnnouncementInput(e) { this.setData({ announcementDraft: e.detail.value }); },
  saveAnnouncement() {
    const state = store.getState(); state.settings.announcement = String(this.data.announcementDraft || '').trim(); store.flushSave();
    this.setData({ announcementEditing: false }); this.refresh(); ui.toast('公告已更新');
  },
  noop() {},
}));
