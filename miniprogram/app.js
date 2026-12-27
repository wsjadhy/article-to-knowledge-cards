const store = require('./utils/store');

App({
  onLaunch() {
    store.init();
  },
  onHide() {
    try { store.flushSave(); } catch (e) { console.error('页面隐藏时保存失败', e); }
  },
  globalData: {},
});
