const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

const ALIGN_VALUES = ['left', 'center', 'right']; const ALIGN_LABELS = ['左对齐', '居中', '右对齐'];
const INPUT_VALUES = ['text', 'textarea', 'date', 'number']; const INPUT_LABELS = ['单行文字', '多行文字', '日期', '数字'];

function elementView(el, state) {
  let style = `left:${el.x}%;top:${el.y}%;width:${el.w}%;height:${el.h}%;`;
  let textStyle = '';
  if (el.type === 'text' || el.type === 'field') textStyle = `font-size:${Number(el.fontSize) || 16}px;font-weight:${el.bold ? 700 : 400};color:${el.color || '#14211e'};text-align:${el.align || 'left'};`;
  let imagePath = '';
  if (el.type === 'image' && el.fileId) imagePath = store.filePath(el.fileId);
  return { ...el, typeName: core.elementTypeName(el.type), style, textStyle, imagePath, lineStyle: `border-top:${Number(el.lineWidth) || 2}px solid ${el.color || '#0d6b5c'};` };
}
function makeProps(el) {
  if (!el) return null;
  return {
    ...el, typeName: core.elementTypeName(el.type),
    alignIndex: Math.max(0, ALIGN_VALUES.indexOf(el.align || 'left')),
    inputTypeIndex: Math.max(0, INPUT_VALUES.indexOf(el.inputType || 'text')),
  };
}

Page(require('../../utils/themed-page')({
  data: {
    id: '', templateName: '', wide: false, pageIndex: 0, pagesView: [], pageCount: 1, canDeletePage: false,
    elements: [], selectedId: '', selected: null, bgPath: '', kindLabel: '自由设计', stageW: 340, stageH: 481,
    alignLabels: ALIGN_LABELS, inputTypeLabels: INPUT_LABELS,
  },
  onLoad(options) {
    const state = store.getState(); const t = core.getTemplate(state, options.id || '');
    if (!t || t.type !== 'design') { ui.toast('模板不存在或类型不对'); setTimeout(() => wx.navigateBack(), 600); return; }
    if (!Array.isArray(t.pages) || !t.pages.length) t.pages = [{ id: core.uid('pg'), backgroundFileId: null, elements: [] }];
    this.setData({ id: t.id, wide: ui.isWide() });
    wx.setNavigationBarTitle({ title: '模板编辑器' });
    this.refresh({ pageIndex: 0, selectedId: '' });
  },
  onReady() { setTimeout(() => this.measureStage(), 80); },
  onResize(res) { const wide = ui.isWide(res.size.windowWidth); this.setData({ wide }, () => setTimeout(() => this.measureStage(), 100)); },
  onShow() { if (this.data.id) { this.refresh({ pageIndex: this.data.pageIndex, selectedId: this.data.selectedId }); setTimeout(() => this.measureStage(), 100); } },
  measureStage() {
    wx.createSelectorQuery().in(this).select('#stageWrap').boundingClientRect((rect) => {
      if (!rect || !rect.width) return;
      const w = Math.max(220, Math.min(720, Math.floor(rect.width)));
      const h = Math.round(w * 297 / 210);
      this._stageRect = null;
      this.setData({ stageW: w, stageH: h });
    }).exec();
  },
  getTemplate() { return core.getTemplate(store.getState(), this.data.id); },
  getPage(t) { const tpl = t || this.getTemplate(); if (!tpl) return null; const i = core.clamp(Number(this.data.pageIndex) || 0, 0, tpl.pages.length - 1); return tpl.pages[i]; },
  refresh(opts = {}) {
    const t = this.getTemplate(); if (!t) return;
    const pageIndex = core.clamp(opts.pageIndex == null ? this.data.pageIndex : Number(opts.pageIndex), 0, t.pages.length - 1);
    const p = t.pages[pageIndex];
    let selectedId = opts.selectedId == null ? this.data.selectedId : opts.selectedId;
    const el = (p.elements || []).find((e) => e.id === selectedId);
    if (!el) selectedId = '';
    this.setData({
      wide: this.data.wide, templateName: t.name, pageIndex, pageCount: t.pages.length, canDeletePage: t.pages.length > 1, kindLabel: core.templateKindLabel(t),
      pagesView: t.pages.map((pg, i) => ({ id: pg.id, index: i, label: `第 ${i + 1} 页${pg.backgroundFileId ? ' · 底图' : ''}`, active: i === pageIndex })),
      bgPath: p.backgroundFileId ? store.filePath(p.backgroundFileId) : '',
      elements: (p.elements || []).map((e) => elementView(e, store.getState())), selectedId, selected: makeProps(el),
    });
  },
  refreshElements() {
    const p = this.getPage(); if (!p) return;
    const sel = (p.elements || []).find((e) => e.id === this.data.selectedId) || null;
    this.setData({ elements: (p.elements || []).map((e) => elementView(e, store.getState())), selected: makeProps(sel) });
  },
  buildElements(selectedId) {
    const p = this.getPage(); if (!p) return [];
    return (p.elements || []).map((e) => elementView(e, store.getState()));
  },
  onName(e) { const t = this.getTemplate(); if (!t) return; t.name = e.detail.value; t.updatedAt = core.nowISO(); this.setData({ templateName: t.name }); store.saveSoon(); },
  onPageTab(e) { this.refresh({ pageIndex: Number(e.currentTarget.dataset.index) || 0, selectedId: '' }); },
  addPage() {
    const t = this.getTemplate(); if (!t) return;
    t.pages.push({ id: core.uid('pg'), backgroundFileId: null, elements: [] }); t.updatedAt = core.nowISO(); store.flushSave();
    this.refresh({ pageIndex: t.pages.length - 1, selectedId: '' });
  },
  async deletePage() {
    const t = this.getTemplate(); if (!t || t.pages.length <= 1) return;
    const ok = await ui.confirm('确认删除当前页面吗？该页上的元素会一并删除。', { title: '删除当前页', confirmText: '删除页面', danger: true }); if (!ok) return;
    const i = core.clamp(this.data.pageIndex, 0, t.pages.length - 1); t.pages.splice(i, 1); t.updatedAt = core.nowISO(); store.flushSave();
    this.refresh({ pageIndex: Math.max(0, i - 1), selectedId: '' });
  },
  async addElement(e) {
    const type = e.currentTarget.dataset.type; const t = this.getTemplate(); const p = this.getPage(); if (!t || !p) return;
    const el = core.newDesignElement(type);
    if (type === 'image') {
      const file = await ui.chooseOneImage(['album', 'camera']); if (!file) return;
      const meta = store.saveTempFile(file.path, `模板图片-${Date.now()}.jpg`, 'image/jpeg', file.size || 0); el.fileId = meta.id;
    }
    const count = (p.elements || []).length; el.x = 12 + (count % 3) * 5; el.y = 12 + (count % 7) * 9;
    p.elements.push(el); t.updatedAt = core.nowISO(); store.saveSoon();
    this.refresh({ pageIndex: this.data.pageIndex, selectedId: el.id });
  },
  selectElement(e) {
    const id = e.currentTarget.dataset.id; const t = this.getTemplate(); const p = this.getPage(); if (!t || !p) return;
    const el = (p.elements || []).find((x) => x.id === id); if (!el) return;
    this.setData({ selectedId: id, selected: makeProps(el), elements: (p.elements || []).map((x) => elementView(x, store.getState())) });
  },
  deselect(e) { if (e.target === e.currentTarget) this.setData({ selectedId: '', selected: null, elements: this.buildElements('') }); },
  onElStart(e) {
    const id = e.currentTarget.dataset.id; const isHandle = !!e.currentTarget.dataset.handle;
    const t = this.getTemplate(); const p = this.getPage(); if (!t || !p) return;
    const el = (p.elements || []).find((x) => x.id === id); if (!el) return;
    const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]); if (!touch) return;
    this.setData({ selectedId: id, selected: makeProps(el), elements: (p.elements || []).map((x) => elementView(x, store.getState())) });
    wx.createSelectorQuery().in(this).select('#designerStage').boundingClientRect((rect) => {
      if (!rect) return;
      this._drag = { id, handle: isHandle, startX: touch.clientX, startY: touch.clientY, rect, orig: { x: el.x, y: el.y, w: el.w, h: el.h } };
    }).exec();
  },
  onElMove(e) {
    const d = this._drag; if (!d) return;
    const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]); if (!touch) return;
    const t = this.getTemplate(); const p = this.getPage(); if (!t || !p) return;
    const el = (p.elements || []).find((x) => x.id === d.id); if (!el) return;
    const dx = (touch.clientX - d.startX) / d.rect.width * 100; const dy = (touch.clientY - d.startY) / d.rect.height * 100;
    if (d.handle) {
      el.w = core.clamp(d.orig.w + dx, 4, 98); el.h = core.clamp(d.orig.h + dy, 2, 98);
    } else {
      el.x = core.clamp(d.orig.x + dx, 0, 100 - el.w); el.y = core.clamp(d.orig.y + dy, 0, 100 - el.h);
    }
    t.updatedAt = core.nowISO();
    this.setData({ elements: (p.elements || []).map((x) => elementView(x, store.getState())) });
  },
  onElEnd() {
    if (!this._drag) return; this._drag = null;
    const t = this.getTemplate(); if (t) t.updatedAt = core.nowISO();
    store.saveSoon(); this.refreshElements();
  },
  applyProp(prop, value) {
    const t = this.getTemplate(); const p = this.getPage(); if (!t || !p) return;
    const el = (p.elements || []).find((x) => x.id === this.data.selectedId); if (!el) return;
    el[prop] = value; t.updatedAt = core.nowISO(); store.saveSoon();
    this.refreshElements();
  },
  onTextProp(e) { this.applyProp(e.currentTarget.dataset.prop, e.detail.value); },
  onNumberProp(e) {
    const prop = e.currentTarget.dataset.prop; let value = Number(e.detail.value); if (!Number.isFinite(value)) value = 0;
    if (prop === 'x') value = core.clamp(value, 0, 100 - this.data.selected.w);
    if (prop === 'y') value = core.clamp(value, 0, 100 - this.data.selected.h);
    if (prop === 'w') value = core.clamp(value, 4, 100 - this.data.selected.x);
    if (prop === 'h') value = core.clamp(value, 2, 100 - this.data.selected.y);
    if (prop === 'fontSize') value = core.clamp(Math.round(value), 8, 120);
    if (prop === 'lineWidth') value = core.clamp(Math.round(value), 1, 20);
    this.applyProp(prop, value);
  },
  onBold(e) { this.applyProp('bold', e.detail.value); },
  onAlign(e) { this.applyProp('align', ALIGN_VALUES[Number(e.detail.value) || 0]); },
  onInputType(e) { this.applyProp('inputType', INPUT_VALUES[Number(e.detail.value) || 0]); },
  async replaceImage() {
    const t = this.getTemplate(); const p = this.getPage(); const el = (p && p.elements || []).find((x) => x.id === this.data.selectedId); if (!t || !el) return;
    const file = await ui.chooseOneImage(['album', 'camera']); if (!file) return;
    const meta = store.saveTempFile(file.path, `模板图片-${Date.now()}.jpg`, 'image/jpeg', file.size || 0); el.fileId = meta.id; t.updatedAt = core.nowISO(); store.flushSave(); this.refreshElements(); ui.toast('图片已更换');
  },
  deleteElement() {
    const t = this.getTemplate(); const p = this.getPage(); if (!t || !p) return;
    p.elements = (p.elements || []).filter((e) => e.id !== this.data.selectedId); t.updatedAt = core.nowISO(); store.flushSave();
    this.refresh({ pageIndex: this.data.pageIndex, selectedId: '' });
  },
  finish() { store.flushSave(); const pages = getCurrentPages(); if (pages.length > 1) wx.navigateBack(); else wx.redirectTo({ url: '/pages/templates/templates' }); },
}));
