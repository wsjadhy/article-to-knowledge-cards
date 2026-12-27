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
        const sx = Math.max(0.04, s.width / rect.width); const sy = Math.max(0.04, s.height / rect.height); const dx = s.left - rect.left; const dy = s.top - rect.top;
        this._from = { dx, dy, sx, sy, radius: s.radius };
        this.setData({ cardStyle: `opacity:1; transform: translate(${dx}px, ${dy}px) scale(${sx}, ${sy}); border-radius:${s.radius}px; transition:none;` });
        this._openTimer = setTimeout(() => {
          if (token !== this._token) return;
          this.setData({ cardStyle: 'opacity:1; transform: translate(0,0) scale(1,1); border-radius:24px; transition: transform .36s cubic-bezier(.22,.9,.24,1), border-radius .36s ease;', contentVisible: true, backdropOpacity: 1 });
          this._openTimer = setTimeout(() => { if (token === this._token) this._opened = true; }, 370);
        }, 24);
      }).exec();
    },
    _close() {
      if (!this.data.rendered || this._closing) return; this._closing = true; this._renderedOpen = false; this._opened = false;
      const token = (this._token = (this._token || 0) + 1); const f = this._from || { dx: 0, dy: 160, sx: .2, sy: .2, radius: 18 };
      this.setData({ contentVisible: false, backdropOpacity: 0, cardStyle: `opacity:1; transform: translate(${f.dx}px, ${f.dy}px) scale(${f.sx}, ${f.sy}); border-radius:${f.radius}px; transition: transform .3s cubic-bezier(.4,0,.2,1), border-radius .3s ease;` });
      clearTimeout(this._closeTimer);
      this._closeTimer = setTimeout(() => {
        if (token !== this._token) return;
        this._closing = false; this.setData({ rendered: false, cardStyle: '', contentVisible: false, backdropOpacity: 0 });
        this.triggerEvent('closed');
      }, 320);
    },
    onMaskTap() { this.triggerEvent('closerequest'); },
    noop() {},
    onDragStart(e) {
      if (!this._opened || !e.touches || !e.touches[0]) return;
      const t = e.touches[0];
      this._drag = { startY: t.clientY, startTime: Date.now(), raw: 0 };
      this.setData({ cardStyle: 'opacity:1; transform: translate(0,0) scale(1,1); border-radius:24px; transition:none;' });
    },
    onDragMove(e) {
      if (!this._drag || !e.touches || !e.touches[0]) return;
      const raw = Math.max(0, e.touches[0].clientY - this._drag.startY); this._drag.raw = raw;
      const damped = motion.rubberBand(raw, 160);
      this.setData({ cardStyle: `opacity:1; transform: translate(0, ${damped}px) scale(1,1); border-radius:24px; transition:none;`, backdropOpacity: Math.max(.18, 1 - damped / 300) });
    },
    onDragEnd() {
      const d = this._drag; if (!d) return; this._drag = null; const raw = d.raw || 0; const dt = Math.max(1, Date.now() - d.startTime); const velocity = raw / dt;
      if (raw > 105 || velocity > 0.5) { this.triggerEvent('closerequest'); return; }
      this.setData({ cardStyle: 'opacity:1; transform: translate(0,0) scale(1,1); border-radius:24px; transition: transform .32s cubic-bezier(.34,1.56,.64,1), border-radius .32s ease;', backdropOpacity: 1 });
    },
  },
});
