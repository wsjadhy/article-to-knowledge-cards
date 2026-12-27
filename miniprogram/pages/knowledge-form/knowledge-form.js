const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

function metaView(file) {
  return { ...file, sizeText: core.fmtFileSize(file.size), kindName: core.kindName(core.fileKind(file.type, file.name)), path: store.filePath(file.id) };
}
Page(require('../../utils/themed-page')({
  data: {
    editingId: '', categories: [], categoryIndex: 0, form: { title: '', category: '', applicable: '', tagsText: '', body: '', pinned: false },
    existingAttachments: [], newAttachments: [], coverDraft: null, error: '',
  },
  onLoad(options) {
    const state = store.getState(); const id = options.id || ''; const k = id ? core.getKnowledge(state, id) : null;
    if (id && !k) { ui.toast('资料不存在或已删除'); setTimeout(() => wx.navigateBack(), 700); return; }
    const baseCats = state.settings.knowledgeCategories || [];
    const fallback = baseCats[0] || '产品介绍';
    const v = k || { title: '', category: fallback, tags: [], pinned: false, applicable: '', body: '', coverFileId: null, attachments: [] };
    const cats = baseCats.includes(v.category) ? baseCats : [v.category || fallback, ...baseCats];
    const idx = Math.max(0, cats.indexOf(v.category));
    const existingAttachments = (v.attachments || []).map((fid) => core.getFileMeta(state, fid)).filter(Boolean).map(metaView);
    let coverDraft = null;
    if (v.coverFileId) { const fm = core.getFileMeta(state, v.coverFileId); if (fm) coverDraft = { path: store.filePath(fm.id), name: fm.name, isNew: false }; }
    this.setData({
      editingId: id, categories: cats, categoryIndex: idx,
      form: { title: v.title || '', category: v.category || fallback, applicable: v.applicable || '', tagsText: (v.tags || []).join('、'), body: v.body || '', pinned: !!v.pinned },
      existingAttachments, coverDraft,
    });
    wx.setNavigationBarTitle({ title: k ? '编辑资料' : '上传资料' });
  },
  onInput(e) { this.setData({ [`form.${e.currentTarget.dataset.field}`]: e.detail.value }); },
  onPinned(e) { this.setData({ 'form.pinned': e.detail.value }); },
  onCategory(e) { const i = Number(e.detail.value) || 0; this.setData({ categoryIndex: i, 'form.category': this.data.categories[i] }); },
  async pickCover() {
    const file = await ui.chooseOneImage(['album', 'camera']); if (!file) return;
    this.setData({ coverDraft: { path: file.path, name: `封面图-${Date.now()}.jpg`, size: file.size || 0, type: 'image/jpeg', isNew: true } });
  },
  removeCover() { if (this.data.coverDraft && this.data.coverDraft.isNew) this.setData({ coverDraft: null }); },
  async addAttachments() {
    const files = await ui.chooseFiles(20);
    if (!files.length) return;
    const next = this.data.newAttachments.slice();
    files.forEach((f, i) => next.push({ key: `new_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`, path: f.path, name: f.name || '附件', size: f.size || 0, type: f.type || '', sizeText: core.fmtFileSize(f.size || 0), kindName: core.kindName(core.fileKind(f.type, f.name)) }));
    this.setData({ newAttachments: next });
  },
  removeNewAttachment(e) { const key = e.currentTarget.dataset.key; this.setData({ newAttachments: this.data.newAttachments.filter((f) => f.key !== key) }); },
  cancel() { wx.navigateBack(); },
  save() {
    const state = store.getState(); const f = this.data.form; const title = String(f.title || '').trim();
    if (!title) { this.setData({ error: '请填写资料标题。' }); return; }
    const editingId = this.data.editingId; const item = editingId ? core.getKnowledge(state, editingId) : null;
    if (editingId && !item) { ui.toast('资料不存在'); wx.navigateBack(); return; }
    const data = { title, category: f.category || this.data.categories[0] || '产品介绍', tags: core.splitTags(f.tagsText), pinned: !!f.pinned, applicable: String(f.applicable || '').trim(), body: String(f.body || '').trim() };
    const target = item || { id: core.uid('k'), favorite: false, coverFileId: null, attachments: [], createdAt: core.nowISO() };
    Object.assign(target, data, { updatedAt: core.nowISO() });
    const cover = this.data.coverDraft;
    if (cover && cover.isNew) { const meta = store.saveTempFile(cover.path, cover.name || '封面图', cover.type || 'image/jpeg', cover.size || 0); target.coverFileId = meta.id; }
    for (const file of this.data.newAttachments) { const meta = store.saveTempFile(file.path, file.name || '附件', file.type || '', file.size || 0); target.attachments.push(meta.id); }
    if (!item) state.knowledge.push(target);
    store.flushSave(); ui.toast(item ? '资料已更新' : '资料已上传'); setTimeout(() => wx.navigateBack(), 450);
  },
}));
