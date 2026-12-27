/* 公司工作台 · 弹性下拉刷新（页面级触摸 + 阻尼 + 图标进度旋转 + 回弹） */
'use strict';
const motion = require('./motion');
const THRESHOLD = 70; const LIMIT = 150; const HOLD = 480;

const data = { pullDistance: 0, pullRotate: 0, refreshing: false, pullSpring: false };
const methods = {
  onPageScroll(e) { this._pullAtTop = !e || Number(e.scrollTop) <= 0.5; },
  onPullStart(e) {
    if (this.data.refreshing) { this._pull = null; return; }
    if (this._pullAtTop === false) { this._pull = null; return; }
    const t = e.touches && e.touches[0]; if (!t) return;
    this._pull = { startX: t.clientX, startY: t.clientY, pulling: false, ready: false };
  },
  onPullMove(e) {
    const p = this._pull; if (!p || this.data.refreshing) return;
    const t = e.touches && e.touches[0]; if (!t) return;
    const dy = t.clientY - p.startY; const dx = t.clientX - p.startX;
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (p.pulling) { p.pulling = false; p.ready = false; this.setData({ pullDistance: 0, pullRotate: 0, pullSpring: true }); setTimeout(() => { if (!this.data.refreshing) this.setData({ pullSpring: false }); }, 430); }
      return;
    }
    p.pulling = true; const m = motion.pullMetrics(dy, THRESHOLD, LIMIT); p.ready = m.ready;
    this.setData({ pullDistance: m.distance, pullRotate: m.rotate, pullSpring: false });
  },
  onPullEnd() {
    const p = this._pull; this._pull = null; if (!p || this.data.refreshing) return;
    if (!p.pulling) { return; }
    if (p.ready) {
      this.setData({ refreshing: true, pullDistance: 56, pullRotate: 180, pullSpring: false });
      try { if (typeof this.refresh === 'function') this.refresh(); } catch (err) { console.error('刷新数据失败', err); }
      setTimeout(() => {
        this.setData({ refreshing: false, pullDistance: 0, pullRotate: 0, pullSpring: true });
        if (typeof this.playStagger === 'function') { try { this.playStagger(); } catch (_) {} }
        setTimeout(() => { this.setData({ pullSpring: false }); }, 460);
      }, HOLD);
      return;
    }
    this.setData({ pullDistance: 0, pullRotate: 0, pullSpring: true });
    setTimeout(() => { this.setData({ pullSpring: false }); }, 430);
  },
};
module.exports = { data, methods, THRESHOLD };
