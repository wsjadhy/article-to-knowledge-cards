const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const canvasUtil = require('../../utils/canvas');

Page(require('../../utils/themed-page')({
  data: { reportId: '', index: 0, elId: '', isDesign: false, hint: '', hasInk: false, saving: false },
  onLoad(options) {
    const elId = options.elId || '';
    this.setData({ reportId: options.reportId || '', index: Number(options.index) || 0, elId, isDesign: !!elId });
    wx.setNavigationBarTitle({ title: elId ? '填写签名位' : '手写签名' });
  },
  onReady() { this.initCanvas(); },
  async initCanvas() {
    try {
      const node = await canvasUtil.queryCanvas(this, '#sigCanvas');
      const canvas = node.canvas;
      const dpr = (ui.windowInfo().pixelRatio) || 1;
      const cssW = node.width || 320; const cssH = node.height || 240;
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
      const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
      ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111111';
      this._sig = { canvas, ctx, dpr, cssW, cssH, hasInk: false, drawing: false };
    } catch (err) { console.error(err); ui.toast('签名画布初始化失败'); }
  },
  touchPos(e) {
    const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || {};
    let x = typeof t.x === 'number' ? t.x : undefined; let y = typeof t.y === 'number' ? t.y : undefined;
    if (x === undefined) { x = t.clientX; y = t.clientY; }
    const sig = this._sig; if (!sig) return { x: 0, y: 0 };
    return { x: core.clamp(Number(x) || 0, 0, sig.cssW), y: core.clamp(Number(y) || 0, 0, sig.cssH) };
  },
  onStart(e) {
    const sig = this._sig; if (!sig) return; const p = this.touchPos(e);
    sig.drawing = true; sig.hasInk = true;
    sig.ctx.beginPath(); sig.ctx.moveTo(p.x, p.y); sig.ctx.lineTo(p.x + 0.1, p.y + 0.1); sig.ctx.stroke();
    if (!this.data.hasInk) this.setData({ hasInk: true });
  },
  onMove(e) {
    const sig = this._sig; if (!sig || !sig.drawing) return; const p = this.touchPos(e); sig.ctx.lineTo(p.x, p.y); sig.ctx.stroke();
  },
  onEnd() { if (this._sig) this._sig.drawing = false; },
  clear() {
    const sig = this._sig; if (!sig) return; sig.ctx.clearRect(0, 0, sig.cssW, sig.cssH); sig.hasInk = false; this.setData({ hasInk: false });
  },
  async save() {
    const sig = this._sig; if (!sig) return; if (!sig.hasInk) { ui.toast('请先手写签名'); return; }
    if (this.data.saving) return; this.setData({ saving: true }); ui.loading('正在保存签名…');
    try {
      const tempPath = await canvasUtil.canvasToTemp(sig.canvas, { fileType: 'png', quality: 1 });
      const state = store.getState(); const r = core.getReport(state, this.data.reportId);
      if (!r) { ui.hideLoading(); ui.toast('施工汇报不存在'); wx.navigateBack(); return; }
      const meta = store.saveTempFile(tempPath, `手写签名-${Date.now()}.png`, 'image/png');
      if (this.data.isDesign) { core.normalizeDesignReport(r); r.signatures[this.data.elId] = meta.id; }
      else { if (!r.signatures) r.signatures = []; if (!r.signatures[this.data.index]) r.signatures[this.data.index] = { label: '签字', signer: '', date: r.date || core.todayStr(), signatureFileId: null }; r.signatures[this.data.index].signatureFileId = meta.id; }
      r.updatedAt = core.nowISO(); store.flushSave(); ui.hideLoading(); this.setData({ saving: false }); ui.toast('签名已保存'); setTimeout(() => wx.navigateBack(), 400);
    } catch (err) { ui.hideLoading(); this.setData({ saving: false }); console.error(err); ui.toast('签名保存失败：' + ((err && err.message) || '未知错误')); }
  },
}));
