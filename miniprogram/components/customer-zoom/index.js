const store = require('../../utils/store');
const page = require('../../pages/customer-form/customer-form.config.js');
const wrap = require('../../utils/page-component');

Component(wrap.wrapPageAsComponent(page, {
  properties: { show: { type: Boolean, value: false }, source: { type: Object, value: null } },
  methods: {
    closeAfterAction() { try { store.flushSave(); } catch (e) {} this.triggerEvent('closerequest'); },
    onSurfaceCloseRequested() { this.triggerEvent('closerequest'); },
    onSurfaceClosed() { this.triggerEvent('closed'); },
  },
}));
