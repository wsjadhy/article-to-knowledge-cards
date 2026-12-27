const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

Page(require('../../utils/themed-page')({
  data: { editingId: '', form: { name: '', role: '', active: true }, error: '' },
  onLoad(options) {
    const state = store.getState(); const id = options.id || ''; const e = id ? state.employees.find((x) => x.id === id) : null;
    if (id && !e) { ui.toast('员工不存在'); setTimeout(() => wx.navigateBack(), 600); return; }
    this.setData({ editingId: id, form: e ? { name: e.name, role: e.role || '', active: e.active !== false } : { name: '', role: '', active: true } });
    wx.setNavigationBarTitle({ title: e ? '编辑员工' : '添加员工' });
  },
  onInput(e) { this.setData({ [`form.${e.currentTarget.dataset.field}`]: e.detail.value }); },
  onActive(e) { this.setData({ 'form.active': e.detail.value }); },
  cancel() { wx.navigateBack(); },
  save() {
    const state = store.getState(); const name = String(this.data.form.name || '').trim();
    if (!name) { this.setData({ error: '请填写员工姓名。' }); return; }
    const data = { name, role: String(this.data.form.role || '').trim(), active: this.data.form.active !== false };
    if (this.data.editingId) {
      const e = state.employees.find((x) => x.id === this.data.editingId); if (!e) { ui.toast('员工不存在'); wx.navigateBack(); return; }
      Object.assign(e, data, { updatedAt: core.nowISO() });
    } else {
      state.employees.push({ id: core.uid('e'), ...data, createdAt: core.nowISO() });
    }
    store.flushSave(); ui.toast(this.data.editingId ? '员工信息已更新' : '员工已添加'); setTimeout(() => wx.navigateBack(), 450);
  },
}));
