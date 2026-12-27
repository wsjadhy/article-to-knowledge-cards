Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    show: { type: Boolean, value: false }, source: { type: Object, value: null },
    imagePath: { type: String, value: '' }, heroHeight: { type: Number, value: 280 },
  },
  data: { rendered: false, backdropOpacity: 0, ghostStyle: '', ghostVisible: false, contentVisible: false },
  observers: { show(value) { if (value) this._open(); else if (this.data.rendered) this._close(); } },
  lifetimes: { detached() { this._token = (this._token || 0) + 1; clearTimeout(this._timer); } },
  methods: {
    _open() {
      if (this._renderedOpen) return; this._renderedOpen = true; this._opened = false;
      const token = (this._token = (this._token || 0) + 1); const src = this._sourceStyle();
      this.setData({ rendered: true, backdropOpacity: 0, ghostStyle: src + '; transition:none;', ghostVisible: true, contentVisible: false });
      this._timer = setTimeout(() => {
        if (token !== this._token) return;
        const info = wx.getWindowInfo(); const h = Math.max(160, Number(this.data.heroHeight) || 280);
        const target = `left:0px; top:0px; width:${info.windowWidth}px; height:${h}px; border-radius:0px;`;
        this.setData({ ghostStyle: target + '; transition: left .36s cubic-bezier(.22,.9,.24,1), top .36s cubic-bezier(.22,.9,.24,1), width .36s cubic-bezier(.22,.9,.24,1), height .36s cubic-bezier(.22,.9,.24,1), border-radius .32s ease;', backdropOpacity: 1 });
        this._timer = setTimeout(() => { if (token === this._token) { this._opened = true; this.setData({ contentVisible: true, ghostVisible: false }); } }, 290);
      }, 28);
    },
    _sourceStyle() {
      const s = this.data.source || {}; const w = Math.max(20, Number(s.width) || 120); const h = Math.max(20, Number(s.height) || 100);
      return `left:${Number(s.left) || 0}px; top:${Number(s.top) || 0}px; width:${w}px; height:${h}px; border-radius:${s.radius == null ? 16 : Number(s.radius)}px;`;
    },
    _close() {
      if (!this.data.rendered || this._closing) return; this._closing = true; this._renderedOpen = false; this._opened = false;
      const token = (this._token = (this._token || 0) + 1); const s = this.data.source || { left: 16, top: 80, width: 120, height: 100, radius: 16 };
      this.setData({ contentVisible: false, ghostVisible: true, backdropOpacity: 0, ghostStyle: this._sourceStyle() + '; transition: left .32s cubic-bezier(.4,0,.2,1), top .32s cubic-bezier(.4,0,.2,1), width .32s cubic-bezier(.4,0,.2,1), height .32s cubic-bezier(.4,0,.2,1), border-radius .3s ease;' });
      clearTimeout(this._timer);
      this._timer = setTimeout(() => { if (token !== this._token) return; this._closing = false; this.setData({ rendered: false, ghostStyle: '', ghostVisible: false, contentVisible: false, backdropOpacity: 0 }); this.triggerEvent('closed'); }, 330);
    },
    onTap() { this.triggerEvent('closerequest'); },
  },
});
