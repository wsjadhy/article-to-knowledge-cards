const motion = require('../../utils/motion');

Component({
  options: { styleIsolation: 'apply-shared' },
  properties: { show: { type: Boolean, value: false }, source: { type: Object, value: null } },
  data: { rendered: false, surfaceStyle: '', backdropOpacity: 0, contentVisible: false },
  observers: { show(value) { if (value) this._open(); else if (this.data.rendered) this._close(); } },
  lifetimes: {
    attached() { if (this.data.show && !this.data.rendered) this._open(); },
    detached() { this._token = (this._token || 0) + 1; clearTimeout(this._timer); },
  },
  methods: {
    _morph() {
      const info = wx.getWindowInfo(); const s = this.data.source || {};
      return motion.morphMetrics(s, { left: 0, top: 0, width: info.windowWidth, height: info.windowHeight, radius: 0 });
    },
    _open() {
      if (this._renderedOpen) return; this._renderedOpen = true; this._opened = false;
      const token = (this._token = (this._token || 0) + 1); const m = this._morph(); this._m = m;
      this.setData({ rendered: true, contentVisible: false, backdropOpacity: 1, surfaceStyle: `opacity:1; transform:${m.fromTransform}; border-radius:${m.fromRadius}; transition:none;` });
      clearTimeout(this._timer);
      this._timer = setTimeout(() => {
        if (token !== this._token) return;
        this.setData({ surfaceStyle: 'opacity:1; transform:translate3d(0,0,0) scale(1,1); border-radius:0px; transition: transform .42s cubic-bezier(.2,.86,.24,1), border-radius .42s cubic-bezier(.2,.86,.24,1);' });
        this._timer = setTimeout(() => {
          if (token !== this._token) return;
          this._opened = true; this.setData({ contentVisible: true });
        }, 290);
      }, 24);
    },
    _close() {
      if (this._closing || !this.data.rendered) return; this._closing = true; this._renderedOpen = false; this._opened = false;
      const token = (this._token = (this._token || 0) + 1); const m = this._m || this._morph();
      clearTimeout(this._timer);
      this.setData({ contentVisible: false, surfaceStyle: `opacity:1; transform:${m.fromTransform}; border-radius:${m.fromRadius}; transition: transform .34s cubic-bezier(.4,0,.2,1), border-radius .34s cubic-bezier(.4,0,.2,1);` });
      this._timer = setTimeout(() => {
        if (token !== this._token) return;
        this._closing = false; this.setData({ rendered: false, surfaceStyle: '', contentVisible: false });
        this.triggerEvent('closed');
      }, 360);
    },
    requestClose() { this.triggerEvent('closerequest'); },
  },
});
