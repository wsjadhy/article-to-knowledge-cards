const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

Page(require('../../utils/themed-page')({
  data: { templates: [] },
  onShow() {
    const state = store.getState();
    this.setData({ templates: state.templates.map((t) => ({ id: t.id, name: t.name, kindLabel: core.templateKindLabel(t), desc: t.type === 'daily' ? `${(t.steps || []).length} 道工序 · 固定施工日志版式` : `${(t.pages || []).length || 0} 页 · 自由设计版式`, mark: t.type === 'daily' ? '▦' : '▧' })) });
  },
  choose(e) {
    const state = store.getState(); const r = core.createReportFromTemplate(state, e.currentTarget.dataset.id);
    if (!r) { ui.toast('模板不存在'); return; }
    store.flushSave(); wx.redirectTo({ url: `/pages/report-edit/report-edit?id=${r.id}` });
  },
  goTemplates() { wx.navigateTo({ url: '/pages/templates/templates' }); },
}));
