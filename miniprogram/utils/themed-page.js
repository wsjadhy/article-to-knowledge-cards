/* Page 注册包装：注入 theme 数据，onShow 时恢复本机默认风格并同步导航栏颜色 */
'use strict';
const theme = require('./theme');
function themedPage(config) {
  if (!config || typeof config !== 'object') return config;
  const originalOnShow = config.onShow; const originalOnUnload = config.onUnload;
  return Object.assign({}, config, {
    data: Object.assign({ theme: theme.currentKey() }, config.data || {}),
    onShow() {
      theme.registerPage(this); theme.applyToPage(this);
      if (typeof originalOnShow === 'function') return originalOnShow.apply(this, arguments);
    },
    onUnload() {
      theme.unregisterPage(this);
      if (typeof originalOnUnload === 'function') return originalOnUnload.apply(this, arguments);
    },
  });
}
module.exports = themedPage;
