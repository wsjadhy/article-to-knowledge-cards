const motion = require('../../utils/motion');

Component({
  options: { styleIsolation: 'apply-shared' },
  properties: { show: { type: Boolean, value: false }, source: { type: Object, value: null } },
  data: { rendered: false, cardStyle: '', contentVisible: false, backdropOpacity: 0 },
  observers: {
    show(value) { if (value) this._open(); else if (this.data.rendered) this._close(); },
  },
  lifetimes: { detached() { this._token = (this._token || 0) + 1; clearTimeout(this._openTimer); clearTimeout(this._closeTimer); } },
  methods: {
    _open() {
      if (this._renderedOpen) return; this._renderedOpen = true; this._opened = false;
      const token = (this._token = (this._token || 0) + 1);
      this.setData({ rendered: true, contentVisible: false, backdropOpacity: 0, cardStyle: 'opacity:0; transform: scale(.96); transition:none;' });
      clearTimeout(this._openTimer);
      this._openTimer = setTimeout(() => { if (token === this._token) this._measureAndOpen(token); }, 30);
    },
    _measureAndOpen(token) {
      wx.createSelectorQuery().in(this).select('#fpSheet').boundingClientRect((rect) => {
        if (token !== this._token) return;
        if (!rect) { this.setData({ rendered: false }); this._renderedOpen = false; this.triggerEvent('closed'); return; }
        const source = this.data.source || {}; const s = { left: Number(source.left) || 0, top: Number(source.top) || 0, width: Math.max(10, Number(source.width) || 40), height: Math.max(10, Number(source.height) || 40), radius: source.radius == null ? 18 : Number(source.radius) };
        const m = motion.morphMetrics(s, rect); this._from = m;
        this.setData({ cardStyle: `opacity:1; transform: ${m.fromTransform}; border-radius:${m.fromRadius}; transition:none;` });
        this._openTimer = setTimeout(() => {
          if (token !== this._token) return;
          this.setData({ cardStyle: 'opacity:1; transform: translate3d(0,0,0) scale(1,1); border-radius:24px; transition: transform .42s cubic-bezier(.2,.86,.24,1), border-radius .42s cubic-bezier(.2,.86,.24,1);', contentVisible: true, backdropOpacity: 1 });
          this._openTimer = setTimeout(() => { if (token === this._token) this._opened = true; }, 440);
        }, 24);
      }).exec();
    },
    _close() {
      if (!this.data.rendered || this._closing) return; this._closing = true; this._renderedOpen = false; this._opened = false;
      const token = (this._token = (this._token || 0) + 1); const f = this._from || motion.morphMetrics({ left: 0, top: 160, width: 80, height: 80, radius: 18 }, { left: 0, top: 0, width: 360, height: 600 });
      this.setData({ contentVisible: false, backdropOpacity: 0, cardStyle: `opacity:1; transform: ${f.fromTransform}; border-radius:${f.fromRadius}; transition: transform .32s cubic-bezier(.4,0,.2,1), border-radius .32s cubic-bezier(.4,0,.2,1);` });
      clearTimeout(this._closeTimer);
      this._closeTimer = setTimeout(() => {
        if (token !== this._token) return;
        this._closing = false; this.setData({ rendered: false, cardStyle: '', contentVisible: false, backdropOpacity: 0 });
        this.triggerEvent('closed');
      }, 340);
    },
    onMaskTap() { this.triggerEvent('closerequest'); },
    noop() {},
    onDragStart(e) {
      if (!this._opened || !e.touches || !e.touches[0]) return;
      const t = e.touches[0];
      this._drag = { startY: t.clientY, startTime: Date.now(), raw: 0 };
      this.setData({ cardStyle: 'opacity:1; transform: translate3d(0,0,0) scale(1,1); border-radius:24px; transition:none;' });
    },
    onDragMove(e) {
      if (!this._drag || !e.touches || !e.touches[0]) return;
      const raw = Math.max(0, e.touches[0].clientY - this._drag.startY); this._drag.raw = raw;
      const damped = motion.rubberBand(raw, 160);
      this.setData({ cardStyle: `opacity:1; transform: translate3d(0, ${damped}px, 0) scale(1,1); border-radius:24px; transition:none;`, backdropOpacity: Math.max(.18, 1 - damped / 300) });
    },
    onDragEnd() {
      const d = this._drag; if (!d) return; this._drag = null; const raw = d.raw || 0; const dt = Math.max(1, Date.now() - d.startTime); const velocity = raw / dt;
      if (raw > 105 || velocity > 0.5) { this.triggerEvent('closerequest'); return; }
      this.setData({ cardStyle: 'opacity:1; transform: translate3d(0,0,0) scale(1,1); border-radius:24px; transition: transform .34s cubic-bezier(.34,1.56,.64,1), border-radius .34s ease;', backdropOpacity: 1 });
    },
  },
});
