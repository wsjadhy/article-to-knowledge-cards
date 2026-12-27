const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

Page(require('../../utils/themed-page')({
  data: { id: '', title: '', category: '', updatedText: '', coverPath: '', tags: [], pinned: false, favorite: false, applicable: '', body: '', media: [], attachments: [] },
  onLoad(options) { this.setData({ id: options.id || '' }); },
  onShow() { this.refresh(); },
  refresh() {
    const state = store.getState(); const k = core.getKnowledge(state, this.data.id);
    if (!k) { ui.toast('资料不存在或已删除'); setTimeout(() => wx.navigateBack(), 500); return; }
    const attachments = (k.attachments || []).map((fid) => store.fileInfo(fid)).filter(Boolean).map((f) => ({
      ...f, sizeText: core.fmtFileSize(f.size), kindName: core.kindName(f.kind),
    }));
    const media = attachments.filter((a) => ['image', 'video', 'pdf'].includes(a.kind));
    this.setData({
      title: k.title, category: k.category, updatedText: core.fmtDateTimeCN(k.updatedAt), coverPath: k.coverFileId ? store.filePath(k.coverFileId) : '',
      tags: k.tags || [], pinned: !!k.pinned, favorite: !!k.favorite, applicable: k.applicable || '', body: k.body || '', media, attachments,
    });
    wx.setNavigationBarTitle({ title: k.title || '资料详情' });
  },
  previewImage(e) { const url = e.currentTarget.dataset.path; const urls = this.data.media.filter((m) => m.kind === 'image').map((m) => m.path).filter(Boolean); ui.previewImages(urls, url); },
  async openMedia(e) {
    const id = e.currentTarget.dataset.id; const item = this.data.attachments.find((a) => a.id === id) || this.data.media.find((a) => a.id === id); if (!item) return;
    await this.openAttachment({ currentTarget: { dataset: { id: item.id } } });
  },
  async openAttachment(e) {
    const item = this.data.attachments.find((a) => a.id === e.currentTarget.dataset.id); if (!item) return;
    const path = item.path || store.filePath(item.id); if (!path) { ui.toast('文件不存在或已被清理'); return; }
    if (item.kind === 'image') { const urls = this.data.attachments.filter((a) => a.kind === 'image').map((a) => a.path).filter(Boolean); ui.previewImages(urls, path); return; }
    if (item.kind === 'video') {
      if (typeof wx.previewMedia === 'function') { wx.previewMedia({ sources: [{ url: path, type: 'video' }], fail: () => ui.downloadOrSaveFile(path, item.name, item.kind) }); return; }
    }
    if (['pdf', 'word', 'excel'].includes(item.kind)) { const ok = await ui.openDocument(path); if (ok) return; }
    await ui.downloadOrSaveFile(path, item.name, item.kind);
  },
  async saveAttachment(e) {
    const item = this.data.attachments.find((a) => a.id === e.currentTarget.dataset.id); if (!item) return;
    await ui.downloadOrSaveFile(item.path, item.name, item.kind);
  },
  toggleFavorite() { const state = store.getState(); const k = core.getKnowledge(state, this.data.id); if (!k) return; k.favorite = !k.favorite; store.flushSave(); this.refresh(); ui.toast(k.favorite ? '已收藏' : '已取消收藏'); },
  edit() { wx.navigateTo({ url: `/pages/knowledge-form/knowledge-form?id=${this.data.id}` }); },
  async removeAttachment(e) {
    const fid = e.currentTarget.dataset.id; const state = store.getState(); const k = core.getKnowledge(state, this.data.id); if (!k) return;
    const ok = await ui.confirm('确认删除这个附件吗？删除后不能撤销。', { title: '删除附件', confirmText: '删除附件', danger: true }); if (!ok) return;
    k.attachments = (k.attachments || []).filter((id) => id !== fid); store.deleteFile(fid); k.updatedAt = core.nowISO(); store.flushSave(); this.refresh(); ui.toast('附件已删除');
  },
  async removeKnowledge() {
    const state = store.getState(); const k = core.getKnowledge(state, this.data.id); if (!k) return;
    const ok = await ui.confirm(`确认删除「${k.title}」吗？\n\n这条资料的封面和附件也会一并删除，不能撤销。`, { title: '删除资料', confirmText: '删除资料', danger: true }); if (!ok) return;
    const fileIds = [...(k.attachments || []), ...(k.coverFileId ? [k.coverFileId] : [])];
    state.knowledge = state.knowledge.filter((x) => x.id !== k.id);
    for (const fid of fileIds) store.deleteFile(fid);
    store.flushSave(); ui.toast('资料已删除'); setTimeout(() => wx.navigateBack(), 450);
  },
}));
