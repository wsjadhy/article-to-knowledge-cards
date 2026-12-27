/* 把现有 Page 配置复用到全屏缩放容器中（项目/客户/汇报表单共享同一份业务逻辑） */
'use strict';
const PAGE_ONLY_HOOKS = ['onLoad', 'onShow', 'onHide', 'onUnload', 'onReady', 'onPullDownRefresh', 'onReachBottom', 'onResize', 'onPageScroll'];
const theme = require('./theme');
function wrapPageAsComponent(page, options) {
  const opts = options || {}; const methods = {};
  Object.keys(page || {}).forEach((key) => { if (key === 'data' || PAGE_ONLY_HOOKS.includes(key)) return; if (typeof page[key] === 'function') methods[key] = page[key]; });
  const initialState = JSON.parse(JSON.stringify((page && page.data) || {}));
  return {
    options: { styleIsolation: 'apply-shared' },
    properties: { loadOptions: { type: Object, value: {} }, ...(opts.properties || {}) },
    data: Object.assign(initialState, { theme: theme.currentKey() }, opts.data || {}),
    lifetimes: {
      attached() {
        this._pageEmbedMounted = true;
        this._themeUnsubscribe = theme.subscribe((key) => { try { if (this.data.theme !== key) this.setData({ theme: key }); } catch (e) {} });
        if (typeof page.onLoad === 'function') page.onLoad.call(this, this.data.loadOptions || {});
        if (typeof page.onShow === 'function') page.onShow.call(this);
      },
      detached() {
        this._pageEmbedMounted = false;
        if (this._themeUnsubscribe) { this._themeUnsubscribe(); this._themeUnsubscribe = null; }
        try { if (typeof page.onUnload === 'function') page.onUnload.call(this); } catch (err) {}
      },
    },
    pageLifetimes: {
      show() { if (this._pageEmbedMounted && typeof page.onShow === 'function') page.onShow.call(this); },
      hide() { if (this._pageEmbedMounted && typeof page.onHide === 'function') page.onHide.call(this); },
    },
    methods: Object.assign(methods, opts.methods || {}),
  };
}
module.exports = { wrapPageAsComponent, PAGE_ONLY_HOOKS };
