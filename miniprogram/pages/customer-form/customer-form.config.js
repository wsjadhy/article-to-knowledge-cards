const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

function emptyForm() {
  return { regDate: core.todayStr(), source: '', name: '', contact: '', address: '', category: '', followUp: '', deal: '否', contactPerson1: '', contactPerson2: '', contactPerson3: '', note: '' };
}
module.exports = {
  data: { editingId: '', form: emptyForm(), sources: [], categories: [], employees: [], error: '' },
  closeAfterAction() { wx.navigateBack(); },
  onLoad(options) {
    const state = store.getState(); const id = options.id || ''; const c = id ? state.customers.find((x) => x.id === id) : null;
    if (id && !c) { ui.toast('客户不存在或已删除'); setTimeout(() => this.closeAfterAction(), 700); return; }
    this.setData({
      editingId: id, form: c ? { ...emptyForm(), ...c } : emptyForm(),
      sources: state.settings.customerSources, categories: state.settings.productTypes,
      employees: core.activeEmployees(state).map((e) => e.name).filter(Boolean),
    });
    wx.setNavigationBarTitle({ title: c ? '编辑客户' : '新建客户' });
  },
  onInput(e) { this.setData({ [`form.${e.currentTarget.dataset.field}`]: e.detail.value }); },
  onDate(e) { this.setData({ 'form.regDate': e.detail.value }); },
  pick(e) { const { field, value } = e.currentTarget.dataset; this.setData({ [`form.${field}`]: value }); },
  setDeal(e) { this.setData({ 'form.deal': e.currentTarget.dataset.value }); },
  cancel() { this.closeAfterAction(); },
  save() {
    const state = store.getState(); const f = this.data.form;
    const name = String(f.name || '').trim(); const regDate = String(f.regDate || '').trim();
    if (!regDate) { this.setData({ error: '请选择登记日期。' }); return; }
    if (!name) { this.setData({ error: '请填写客户名称。' }); return; }
    const data = {
      regDate, source: String(f.source || '').trim(), name, contact: String(f.contact || '').trim(), address: String(f.address || '').trim(),
      category: String(f.category || '').trim(), followUp: String(f.followUp || '').trim(), deal: f.deal === '是' ? '是' : '否',
      contactPerson1: String(f.contactPerson1 || '').trim(), contactPerson2: String(f.contactPerson2 || '').trim(), contactPerson3: String(f.contactPerson3 || '').trim(),
      note: String(f.note || '').trim(),
    };
    if (this.data.editingId) {
      const c = state.customers.find((x) => x.id === this.data.editingId); if (!c) { ui.toast('客户不存在'); this.closeAfterAction(); return; }
      Object.assign(c, data, { updatedAt: core.nowISO() });
    } else {
      state.customers.push({ id: core.uid('c'), seq: core.nextCustomerSeq(state), ...data, createdAt: core.nowISO(), updatedAt: core.nowISO() });
    }
    store.flushSave(); ui.toast(this.data.editingId ? '客户已更新' : '客户已创建'); setTimeout(() => this.closeAfterAction(), 450);
  },
  async remove() {
    const id = this.data.editingId; if (!id) return; const state = store.getState(); const c = state.customers.find((x) => x.id === id); if (!c) return;
    const ok = await ui.confirm(`确认删除客户「${c.name}」吗？删除后不能撤销。`, { title: '删除客户', confirmText: '删除客户', danger: true });
    if (!ok) return;
    state.customers = state.customers.filter((x) => x.id !== id); store.flushSave(); ui.toast('客户已删除'); setTimeout(() => this.closeAfterAction(), 450);
  },
};
