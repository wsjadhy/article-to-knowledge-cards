const page = require('../../pages/attendance/attendance.config.js');
const wrap = require('../../utils/page-component');

Component(wrap.wrapPageAsComponent(page, {
  properties: { show: { type: Boolean, value: false }, source: { type: Object, value: null } },
  methods: {
    onSurfaceCloseRequested() { this.triggerEvent('closerequest'); },
    onSurfaceClosed() { this.triggerEvent('closed'); },
  },
}));
