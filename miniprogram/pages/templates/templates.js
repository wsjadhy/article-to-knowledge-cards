const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

Page(require('../../utils/themed-page')({
  data: { templates: [] },
  onShow() { store.flushSave(); this.refresh(); },
  refresh() {
    const state = store.getState();
    this.setData({ templates: state.templates.map((t) => ({ id: t.id, type: t.type, name: t.name, kindLabel: core.templateKindLabel(t), builtin: !!t.isBuiltin, desc: t.type === 'daily' ? `${(t.steps || []).length} 道工序 · 固定施工日志版式` : `${(t.pages || []).length || 0} 页 · 可拖拽的版式`, mark: t.type === 'daily' ? '▦' : '▧' })) });
  },
  useTemplate(e) {
    const state = store.getState(); const r = core.createReportFromTemplate(state, e.currentTarget.dataset.id);
    if (!r) return; store.flushSave(); wx.navigateTo({ url: `/pages/report-edit/report-edit?id=${r.id}` });
  },
  editTemplate(e) {
    const state = store.getState(); const t = core.getTemplate(state, e.currentTarget.dataset.id); if (!t) return;
    if (t.type === 'daily') wx.navigateTo({ url: `/pages/template-daily-form/template-daily-form?id=${t.id}` });
    else wx.navigateTo({ url: `/pages/designer/designer?id=${t.id}` });
  },
  cloneTemplate(e) {
    const state = store.getState(); const t = core.getTemplate(state, e.currentTarget.dataset.id); if (!t) return;
    state.templates.push(core.cloneTemplateWithName(state, t)); store.flushSave(); this.refresh(); ui.toast('模板已复制');
  },
  async deleteTemplate(e) {
    const state = store.getState(); const t = core.getTemplate(state, e.currentTarget.dataset.id); if (!t) return;
    if (t.isBuiltin) { ui.toast('内置模板不能删除，可以编辑或复制后再删除副本。'); return; }
    const ok = await ui.confirm(`确认删除模板「${t.name}」吗？\n\n已保存的施工汇报保留当时的模板快照，不会受影响。`, { title: '删除模板', confirmText: '删除模板', danger: true }); if (!ok) return;
    state.templates = state.templates.filter((x) => x.id !== t.id); store.flushSave(); this.refresh(); ui.toast('模板已删除');
  },
  newBlank() {
    const state = store.getState(); const t = core.newDesignTemplate(); state.templates.push(t); store.flushSave();
    wx.navigateTo({ url: `/pages/designer/designer?id=${t.id}` });
  },
  uploadTemplate() { wx.navigateTo({ url: '/pages/template-import/template-import' }); },
}));
