const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const pull = require('../../utils/pull-refresh');
const stagger = require('../../utils/stagger');
const motion = require('../../utils/motion');
const tabbar = require('../../utils/tabbar');

Page(require('../../utils/themed-page')({
  data: { wide: false, search: '', dealIndex: 0, dealOptions: ['全部', '已成交', '未成交'], customers: [], total: 0, dealCount: 0, staggerOn: false, zoomVisible: false, zoomShow: false, zoomSource: null, zoomLoadOptions: {}, ...pull.data },
  ...pull.methods,
  onShow() { const tabBar = typeof this.getTabBar === 'function' ? this.getTabBar() : null; if (tabBar && tabBar.setSelected) tabBar.setSelected(3); store.flushSave(); this.setData({ wide: ui.isWide() }); this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh(); this.playStagger(); },
  playStagger() { stagger.playStagger(this); },
  onResize(res) { this.setData({ wide: ui.isWide(res.size.windowWidth) }); },
  refresh() {
    const state = store.getState();
    const i = Number(this.data.dealIndex) || 0; const deal = i === 1 ? '是' : i === 2 ? '否' : '';
    const q = String(this.data.search || '').trim().toLowerCase();
    const list = state.customers.filter((c) => {
      if (deal && c.deal !== deal) return false;
      if (!q) return true;
      return [c.name, c.contact, c.source, c.address, c.category, c.followUp, c.contactPerson1, c.contactPerson2, c.contactPerson3, c.note].some((v) => String(v || '').toLowerCase().includes(q));
    }).sort((a, b) => (Number(b.seq) || 0) - (Number(a.seq) || 0)).map((c, index) => ({ ...c, dealTone: c.deal === '是' ? 'green' : 'plain', dealLabel: c.deal === '是' ? '已成交' : '未成交', delay: Math.min(index, 8) * 45 }));
    this.setData({ customers: list, total: state.customers.length, dealCount: state.customers.filter((c) => c.deal === '是').length });
  },
  onSearch(e) { this.setData({ search: e.detail.value }); this.refresh(); },
  onDeal(e) { this.setData({ dealIndex: Number(e.detail.value) || 0 }); this.refresh(); },
  clearFilters() { this.setData({ search: '', dealIndex: 0 }); this.refresh(); },
  newCustomer() { wx.navigateTo({ url: '/pages/customer-form/customer-form' }); },
  async editCustomer(e) {
    const id = e.currentTarget.dataset.id; if (!id) return;
    let rect = null; try { rect = await motion.queryRect(this, '#custCard-' + id); } catch (err) { rect = null; }
    const info = ui.windowInfo(); const source = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius: 22 } : { left: info.windowWidth / 2 - 80, top: info.windowHeight / 2 - 60, width: 160, height: 120, radius: 22 };
    tabbar.setHidden(this, true); this.setData({ zoomVisible: true, zoomSource: source, zoomLoadOptions: { id }, zoomShow: true });
  },
  closeZoom() { this.setData({ zoomShow: false }); },
  onZoomClosed() { tabbar.setHidden(this, false); this.setData({ zoomVisible: false, zoomShow: false, zoomSource: null, zoomLoadOptions: {} }); try { wx.setNavigationBarTitle({ title: '客户' }); } catch (e) {} this.refresh(); },
  async deleteCustomer(e) {
    const id = e.currentTarget.dataset.id; const state = store.getState(); const c = state.customers.find((x) => x.id === id); if (!c) return;
    const ok = await ui.confirm(`确认删除客户「${c.name}」吗？删除后不能撤销。`, { title: '删除客户', confirmText: '删除客户', danger: true });
    if (!ok) return;
    state.customers = state.customers.filter((x) => x.id !== id); store.flushSave(); this.refresh(); ui.toast('客户已删除');
  },
}));
