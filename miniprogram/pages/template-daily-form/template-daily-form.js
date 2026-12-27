const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

const INFO_FIELDS = [['projectName', '项目名称'], ['room', '房号 / 楼号'], ['model', '安装机型'], ['team', '安装班组'], ['recorder', '记录人'], ['date', '施工日期']];

Page(require('../../utils/themed-page')({
  data: {
    id: '', name: '', brandName: '', brandPinyin: '', reportTitle: '', headerNote: '', footerUrl: '', versionLabel: '',
    infoFields: [], steps: [], sigLabels: ['安装班组（签字）', '安装班组（签字）'], error: '',
  },
  onLoad(options) {
    const state = store.getState(); const t = core.getTemplate(state, options.id || '');
    if (!t || t.type !== 'daily') { ui.toast('模板不存在'); setTimeout(() => wx.navigateBack(), 600); return; }
    this._templateId = t.id;
    const labels = t.infoLabels || {};
    this.setData({
      id: t.id, name: t.name || '', brandName: t.brandName || '', brandPinyin: t.brandPinyin || '', reportTitle: t.reportTitle || '',
      headerNote: t.headerNote || '', footerUrl: t.footerUrl || '', versionLabel: t.versionLabel || '第 1 版',
      infoFields: INFO_FIELDS.map(([key, label]) => ({ key, label, value: labels[key] || label })),
      steps: core.deepClone(t.steps || []),
      sigLabels: [((t.signatureLabels || [])[0] || '安装班组（签字）'), ((t.signatureLabels || [])[1] || '安装班组（签字）')],
    });
    wx.setNavigationBarTitle({ title: '编辑固定施工日志模板' });
  },
  onField(e) { this.setData({ [e.currentTarget.dataset.field]: e.detail.value }); },
  onInfo(e) { const i = Number(e.currentTarget.dataset.index); this.setData({ [`infoFields[${i}].value`]: e.detail.value }); },
  onStep(e) { const i = Number(e.currentTarget.dataset.index); const field = e.currentTarget.dataset.field; this.setData({ [`steps[${i}].${field}`]: e.detail.value }); },
  onSig(e) { const i = Number(e.currentTarget.dataset.index); this.setData({ [`sigLabels[${i}]`]: e.detail.value }); },
  addStep() { this.setData({ steps: [...this.data.steps, { id: core.uid('s'), name: '', work: '', notes: '' }] }); },
  removeStep(e) {
    const i = Number(e.currentTarget.dataset.index);
    if (this.data.steps.length <= 1) { ui.toast('至少保留一道工序'); return; }
    const steps = this.data.steps.slice(); steps.splice(i, 1); this.setData({ steps });
  },
  cancel() { wx.navigateBack(); },
  save() {
    const state = store.getState(); const t = core.getTemplate(state, this.data.id); if (!t) { ui.toast('模板不存在'); return; }
    const name = String(this.data.name || '').trim(); if (!name) { this.setData({ error: '请填写模板名称。' }); return; }
    const steps = [];
    for (const step of this.data.steps) {
      const nm = String(step.name || '').trim(); if (!nm) { this.setData({ error: '工序名称不能为空。' }); return; }
      steps.push({ id: step.id || core.uid('s'), name: nm, work: step.work || '', notes: step.notes || '' });
    }
    if (!steps.length) { this.setData({ error: '至少保留一道工序。' }); return; }
    const infoLabels = {}; for (const f of this.data.infoFields) infoLabels[f.key] = String(f.value || '').trim() || f.label;
    Object.assign(t, {
      name, brandName: String(this.data.brandName || '').trim(), brandPinyin: String(this.data.brandPinyin || '').trim(),
      reportTitle: String(this.data.reportTitle || '').trim(), headerNote: String(this.data.headerNote || '').trim(), footerUrl: String(this.data.footerUrl || '').trim(),
      versionLabel: String(this.data.versionLabel || '').trim() || '第 1 版', infoLabels, steps,
      signatureLabels: [String(this.data.sigLabels[0] || '').trim() || '签字', String(this.data.sigLabels[1] || '').trim() || '签字'], updatedAt: core.nowISO(),
    });
    store.flushSave(); ui.toast('模板已保存，之后新建的汇报会使用新内容'); setTimeout(() => wx.navigateBack(), 500);
  },
}));
