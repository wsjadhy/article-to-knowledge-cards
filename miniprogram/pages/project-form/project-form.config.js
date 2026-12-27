const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

const EMPTY = { name: '', ownerName: '', ownerPhone: '', productType: '', productionStatus: '', orderDate: '', factoryDeliveryDate: '', status: '', salesOwner: '', progress: 0, note: '' };

module.exports = {
  data: { editingId: '', form: { ...EMPTY }, progress: 0, suggestions: {}, employeeNames: [], error: '' },
  closeAfterAction() { wx.navigateBack(); },
  onLoad(options) {
    const state = store.getState();
    const id = options.id || '';
    const existing = id ? core.getProject(state, id) : null;
    if (id && !existing) { ui.toast('项目不存在或已删除'); setTimeout(() => this.closeAfterAction(), 700); return; }
    const form = existing ? { ...EMPTY, ...existing, progress: Number(existing.progress) || 0 } : { ...EMPTY };
    const employeeNames = core.activeEmployees(state).map((e) => e.name).filter(Boolean);
    this.setData({
      editingId: id, form, progress: core.clamp(Number(form.progress) || 0, 0, 100), employeeNames,
      suggestions: { productType: state.settings.productTypes, productionStatus: state.settings.productionStatuses, status: state.settings.projectStatuses, salesOwner: employeeNames },
    });
    wx.setNavigationBarTitle({ title: existing ? '编辑项目' : '新建项目' });
  },
  onInput(e) {
    const field = e.currentTarget.dataset.field; const value = e.detail.value;
    this.setData({ [`form.${field}`]: value });
    if (field === 'progress') {
      const n = Number(value); this.setData({ progress: Number.isFinite(n) ? core.clamp(Math.round(n), 0, 100) : 0 });
    }
  },
  onDate(e) { this.setData({ [`form.${e.currentTarget.dataset.field}`]: e.detail.value }); },
  onSlider(e) { const n = Number(e.detail.value) || 0; this.setData({ 'form.progress': n, progress: n }); },
  pickSuggestion(e) { const { field, value } = e.currentTarget.dataset; this.setData({ [`form.${field}`]: value }); },
  cancel() { this.closeAfterAction(); },
  save() {
    const state = store.getState(); const f = this.data.form; const name = String(f.name || '').trim();
    if (!name) { this.setData({ error: '请填写项目名称。' }); return; }
    let progress = Number(f.progress); if (!Number.isFinite(progress)) progress = 0; progress = Math.round(core.clamp(progress, 0, 100));
    const data = {
      name, ownerName: String(f.ownerName || '').trim(), ownerPhone: String(f.ownerPhone || '').trim(),
      productType: String(f.productType || '').trim(), productionStatus: String(f.productionStatus || '').trim(),
      orderDate: f.orderDate || '', factoryDeliveryDate: f.factoryDeliveryDate || '',
      status: String(f.status || '').trim(), salesOwner: String(f.salesOwner || '').trim(), progress, note: String(f.note || '').trim(),
    };
    if (this.data.editingId) {
      const p = core.getProject(state, this.data.editingId); if (!p) { ui.toast('项目不存在'); this.closeAfterAction(); return; }
      Object.assign(p, data, { updatedAt: core.nowISO() });
    } else {
      state.projects.push({ id: core.uid('p'), ...data, createdAt: core.nowISO(), updatedAt: core.nowISO() });
    }
    store.flushSave(); ui.toast(this.data.editingId ? '项目已更新' : '项目已创建'); setTimeout(() => this.closeAfterAction(), 450);
  },
  async remove() {
    const id = this.data.editingId; if (!id) return;
    const state = store.getState(); const p = core.getProject(state, id); if (!p) return;
    const ok = await ui.confirm(`确认删除项目「${p.name}」吗？\n\n已有的施工汇报和现场照片不会被删除，但会解除与这个项目的关联。`, { title: '删除项目', confirmText: '删除项目', danger: true });
    if (!ok) return;
    state.projects = state.projects.filter((x) => x.id !== id);
    state.reports.forEach((r) => { if (r.projectId === id) r.projectId = null; });
    state.photos.forEach((ph) => { if (ph.projectId === id) ph.projectId = null; });
    store.flushSave(); ui.toast('项目已删除'); setTimeout(() => this.closeAfterAction(), 450);
  },
};
