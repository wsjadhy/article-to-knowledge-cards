const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const nav = require('../../utils/nav');
const motion = require('../../utils/motion');
const stagger = require('../../utils/stagger');
const tabbar = require('../../utils/tabbar');

const LINK_VALUES = ['none', ...nav.LINK_OPTIONS.map((x) => x.value)];
const LINK_LABELS = ['不跳转', ...nav.LINK_OPTIONS.map((x) => x.label)];
const ICON_LABELS = core.HOME_ICON_OPTIONS.map((x) => x.label);
const ICON_KEYS = core.HOME_ICON_OPTIONS.map((x) => x.key);
const BLOCK_NAMES = { hero: '主视觉', highlights: '三文化标签', feature: '主推文化卡', smallCards: '双列小卡', brand: '品牌区' };
const PANEL_TITLES = { brand: '编辑品牌区', hero: '编辑主视觉', highlights: '编辑三文化标签', feature: '编辑主推文化卡', smallCards: '编辑双列小卡' };
function linkIndex(link) { const i = LINK_VALUES.indexOf(link); return i < 0 ? 0 : i; }

Page(require('../../utils/themed-page')({
  data: {
    editing: false, brandName: '', brandMark: '工', logoPath: '', blocks: [], staggerOn: false, dragType: '',
    panelOpen: false, panelSource: null, activePanel: '', panelTitle: '', panelBlock: null, panelHighlights: [], panelCards: [],
    panelBrandName: '', panelBrandLogoPath: '', linkLabels: LINK_LABELS, iconLabels: ICON_LABELS,
  },
  onShow() {
    const tabBar = typeof this.getTabBar === 'function' ? this.getTabBar() : null; if (tabBar && tabBar.setSelected) tabBar.setSelected(0);
    try { store.flushSave(); } catch (e) {}
    this.refresh();
    const shell = this.selectComponent('#shell'); if (shell) shell.refresh();
    if (!this.data.editing) this.playStagger();
  },
  onHide() { if (this._dragBlock) { this._dragBlock = null; this.setData({ dragType: '' }); } try { store.flushSave(); } catch (e) {} },
  playStagger() { stagger.playStagger(this); },
  refresh() {
    const state = store.getState(); const hc = state.homeConfig;
    const order = hc.blocks.slice().sort((a, b) => a.order - b.order); const indexMap = new Map(order.map((b, i) => [b.type, i]));
    const blocks = order.map((b) => this.buildBlockView(state, b, indexMap.get(b.type)));
    const brandName = hc.brand.brandName || state.settings.companyName || '公司工作台';
    this.setData({ brandName, brandMark: core.firstChar(brandName), logoPath: hc.brand.logoFileId ? store.filePath(hc.brand.logoFileId) : '', blocks });
    if (this.data.activePanel) this.rebuildPanel();
  },
  buildBlockView(state, b, order) {
    const out = { ...b, name: BLOCK_NAMES[b.type] || b.type, order, delay: Math.min(order, 8) * 45 };
    if (b.type === 'hero' || b.type === 'feature') {
      out.imagePath = b.imageFileId ? store.filePath(b.imageFileId) : '';
      out.linkLabel = nav.labelOf(b.link);
    } else if (b.type === 'highlights') {
      out.items = (b.items || []).map((it, i) => ({ ...it, key: 'hi-' + i, mark: core.homeIconMark(it.iconKey) }));
    } else if (b.type === 'smallCards') {
      out.cards = (b.cards || []).map((c, i) => ({ ...c, key: 'sc-' + i, imagePath: c.imageFileId ? store.filePath(c.imageFileId) : '', linkLabel: nav.labelOf(c.link) }));
    }
    return out;
  },
  enterEdit() { this.setData({ editing: true }); },
  leaveEdit() {
    if (this.data.panelOpen) { this.closePanel(); return; }
    try { store.flushSave(); } catch (e) {}
    this.setData({ editing: false, dragType: '' });
    this.refresh();
  },
  onBlockTap(e) {
    const ds = e.currentTarget.dataset;
    if (this.data.editing) { this.openPanel(ds.type); return; }
    if (ds.link) nav.openLink(ds.link);
  },
  onCtaTap(e) {
    const ds = e.currentTarget.dataset;
    if (this.data.editing) { this.openPanel(ds.type); return; }
    if (ds.link) nav.openLink(ds.link);
  },
  onBrandTap() { if (this.data.editing) this.openPanel('brand', '#homeBrand'); },
  toggleBlock(e) {
    const state = store.getState(); const type = e.currentTarget.dataset.type; const block = state.homeConfig.blocks.find((b) => b.type === type); if (!block) return;
    block.visible = !block.visible; store.flushSave(); this.refresh(); ui.toast(block.visible ? '已显示该区块' : '已隐藏该区块');
  },
  moveBlockTap(e) { const ds = e.currentTarget.dataset; this.moveBlock(ds.type, Number(ds.dir) || 0); },
  moveBlock(type, dir) {
    const state = store.getState(); const blocks = state.homeConfig.blocks.slice().sort((a, b) => a.order - b.order); const i = blocks.findIndex((b) => b.type === type); const j = i + dir;
    if (i < 0 || j < 0 || j >= blocks.length) return;
    const tmp = blocks[i]; blocks[i] = blocks[j]; blocks[j] = tmp; blocks.forEach((b, idx) => { b.order = idx; }); state.homeConfig.blocks = blocks; store.flushSave(); this.refresh();
  },
  onBlockDragStart(e) {
    if (!this.data.editing || this.data.panelOpen || !e.touches || !e.touches[0]) return;
    const type = e.currentTarget.dataset.type; this._dragBlock = { type, startY: e.touches[0].clientY, delta: 0 }; this.setData({ dragType: type });
  },
  onBlockDragMove(e) { if (!this._dragBlock || !e.touches || !e.touches[0]) return; this._dragBlock.delta = e.touches[0].clientY - this._dragBlock.startY; },
  onBlockDragEnd() {
    const d = this._dragBlock; this._dragBlock = null; if (!d) return; this.setData({ dragType: '' });
    const delta = d.delta; if (delta > 36) this.moveBlock(d.type, 1); else if (delta < -36) this.moveBlock(d.type, -1);
  },
  async openPanel(type, selector) {
    if (!this.data.editing || this.data.panelOpen || this._openingPanel) return;
    this._openingPanel = true; this.setData({ activePanel: type }); this.rebuildPanel();
    let rect = null; try { rect = await motion.queryRect(this, selector || ('#hb-' + type)); } catch (e) { rect = null; }
    const info = ui.windowInfo(); const source = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, radius: 20 } : { left: info.windowWidth / 2 - 40, top: info.windowHeight - 90, width: 80, height: 46, radius: 20 };
    this._openingPanel = false; if (!this.data.editing) { this.setData({ activePanel: '' }); return; }
    tabbar.setHidden(this, true); this.setData({ panelOpen: true, panelSource: source });
  },
  rebuildPanel() {
    const type = this.data.activePanel; if (!type) return;
    const state = store.getState(); const hc = state.homeConfig;
    if (type === 'brand') { this.setData({ panelTitle: PANEL_TITLES.brand, panelBrandName: hc.brand.brandName, panelBrandLogoPath: hc.brand.logoFileId ? store.filePath(hc.brand.logoFileId) : '' }); return; }
    const block = hc.blocks.find((b) => b.type === type); if (!block) return;
    if (type === 'hero' || type === 'feature') {
      this.setData({ panelTitle: PANEL_TITLES[type], panelBlock: { ...block, imagePath: block.imageFileId ? store.filePath(block.imageFileId) : '', linkIndex: linkIndex(block.link), linkLabel: nav.labelOf(block.link) } });
    } else if (type === 'highlights') {
      const items = (block.items || []).map((it, i) => ({ ...it, key: 'phi-' + i, iconIndex: Math.max(0, ICON_KEYS.indexOf(it.iconKey)), mark: core.homeIconMark(it.iconKey) }));
      this.setData({ panelTitle: PANEL_TITLES.highlights, panelHighlights: items });
    } else if (type === 'smallCards') {
      const cards = (block.cards || []).map((c, i) => ({ ...c, key: 'psc-' + i, imagePath: c.imageFileId ? store.filePath(c.imageFileId) : '', linkIndex: linkIndex(c.link), linkLabel: nav.labelOf(c.link) }));
      this.setData({ panelTitle: PANEL_TITLES.smallCards, panelCards: cards });
    }
  },
  closePanel() { try { store.flushSave(); } catch (e) {} this.setData({ panelOpen: false }); },
  onPanelClosed() { tabbar.setHidden(this, false); this.setData({ panelOpen: false, activePanel: '', panelSource: null, panelBlock: null, panelHighlights: [], panelCards: [] }); this.refresh(); },
  onPanelInput(e) {
    const field = e.currentTarget.dataset.field; const value = e.detail.value; const state = store.getState(); const hc = state.homeConfig;
    if (this.data.activePanel === 'brand') { hc.brand.brandName = value; this.setData({ panelBrandName: value }); store.saveSoon(); return; }
    const block = hc.blocks.find((b) => b.type === this.data.activePanel); if (!block) return; block[field] = value; this.setData({ [`panelBlock.${field}`]: value }); store.saveSoon();
  },
  onPanelLink(e) {
    const i = Number(e.detail.value) || 0; const link = LINK_VALUES[i]; const state = store.getState(); const block = state.homeConfig.blocks.find((b) => b.type === this.data.activePanel); if (!block) return;
    block.link = link; this.setData({ 'panelBlock.linkIndex': i, 'panelBlock.linkLabel': LINK_LABELS[i] }); store.saveSoon();
  },
  onHighlightInput(e) { const i = Number(e.currentTarget.dataset.index); const value = e.detail.value; const state = store.getState(); const block = state.homeConfig.blocks.find((b) => b.type === 'highlights'); if (!block || !block.items[i]) return; block.items[i].label = value; this.setData({ [`panelHighlights[${i}].label`]: value }); store.saveSoon(); },
  onHighlightIcon(e) {
    const i = Number(e.currentTarget.dataset.index); const idx = Number(e.detail.value) || 0; const key = ICON_KEYS[idx]; const state = store.getState(); const block = state.homeConfig.blocks.find((b) => b.type === 'highlights'); if (!block || !block.items[i]) return;
    block.items[i].iconKey = key; this.setData({ [`panelHighlights[${i}].iconKey`]: key, [`panelHighlights[${i}].iconIndex`]: idx, [`panelHighlights[${i}].mark`]: core.homeIconMark(key) }); store.saveSoon();
  },
  onCardInput(e) { const i = Number(e.currentTarget.dataset.index); const field = e.currentTarget.dataset.field; const value = e.detail.value; const state = store.getState(); const block = state.homeConfig.blocks.find((b) => b.type === 'smallCards'); if (!block || !block.cards[i]) return; block.cards[i][field] = value; this.setData({ [`panelCards[${i}].${field}`]: value }); store.saveSoon(); },
  onCardLink(e) {
    const i = Number(e.currentTarget.dataset.index); const idx = Number(e.detail.value) || 0; const link = LINK_VALUES[idx]; const state = store.getState(); const block = state.homeConfig.blocks.find((b) => b.type === 'smallCards'); if (!block || !block.cards[i]) return;
    block.cards[i].link = link; this.setData({ [`panelCards[${i}].linkIndex`]: idx, [`panelCards[${i}].linkLabel`]: LINK_LABELS[idx] }); store.saveSoon();
  },
  async pickPanelImage(e) {
    const target = e.currentTarget.dataset.target; const idx = Number(e.currentTarget.dataset.index) || 0; const file = await ui.chooseOneImage(['album', 'camera']); if (!file) return;
    let meta; try { meta = store.saveTempFile(file.path, `首页图片-${Date.now()}.jpg`, 'image/jpeg', file.size || 0); } catch (err) { console.error(err); ui.toast('图片保存失败'); return; }
    const state = store.getState(); const hc = state.homeConfig; let old = null;
    if (target === 'brand') { old = hc.brand.logoFileId; hc.brand.logoFileId = meta.id; }
    else if (target === 'card') { const b = hc.blocks.find((x) => x.type === 'smallCards'); if (b && b.cards[idx]) { old = b.cards[idx].imageFileId; b.cards[idx].imageFileId = meta.id; } }
    else { const b = hc.blocks.find((x) => x.type === target); if (b) { old = b.imageFileId; b.imageFileId = meta.id; } }
    store.flushSave(); if (old && old !== meta.id) store.deleteFile(old); this.refresh(); ui.toast('图片已更新');
  },
  clearPanelImage(e) {
    const target = e.currentTarget.dataset.target; const idx = Number(e.currentTarget.dataset.index) || 0; const state = store.getState(); const hc = state.homeConfig; let old = null;
    if (target === 'brand') { old = hc.brand.logoFileId; hc.brand.logoFileId = null; }
    else if (target === 'card') { const b = hc.blocks.find((x) => x.type === 'smallCards'); if (b && b.cards[idx]) { old = b.cards[idx].imageFileId; b.cards[idx].imageFileId = null; } }
    else { const b = hc.blocks.find((x) => x.type === target); if (b) { old = b.imageFileId; b.imageFileId = null; } }
    store.flushSave(); if (old) store.deleteFile(old); this.refresh(); ui.toast('已清除图片');
  },
  async resetHome() {
    const ok = await ui.confirm('恢复默认首页内容会替换当前首页的文案、图片、排序和显示设置，不影响项目、客户、产品等业务数据。继续吗？', { title: '恢复默认首页内容', confirmText: '恢复默认', danger: true }); if (!ok) return;
    const state = store.getState(); state.homeConfig = core.createDefaultHomeConfig(state.settings); store.flushSave(); this.refresh(); ui.toast('已恢复默认首页内容');
  },
  noop() {},
}));
