const theme = require('../utils/theme');
const NAV = [
  { id: 'home', label: '首页', mark: '⌂', path: 'pages/home/home' },
  { id: 'projects', label: '项目', mark: '▤', path: 'pages/projects/projects' },
  { id: 'knowledge', label: '产品', mark: '▣', path: 'pages/knowledge/knowledge' },
  { id: 'customers', label: '客户', mark: '◉', path: 'pages/customers/customers' },
  { id: 'my', label: '我的', mark: '☺', path: 'pages/my/my' },
];

Component({
  data: { nav: NAV, selected: 0, hidden: false, theme: 'warm' },
  lifetimes: { attached() { this.syncSelected(); this.setData({ theme: theme.currentKey() }); this._themeUnsubscribe = theme.subscribe((key) => this.setData({ theme: key })); }, detached() { if (this._themeUnsubscribe) { this._themeUnsubscribe(); this._themeUnsubscribe = null; } } },
  pageLifetimes: { show() { this.syncSelected(); const k = theme.currentKey(); if (this.data.theme !== k) this.setData({ theme: k }); } },
  methods: {
    syncSelected() {
      const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
      const route = pages.length ? pages[pages.length - 1].route : '';
      const index = NAV.findIndex((item) => item.path === route);
      if (index >= 0) this.setSelected(index);
    },
    setSelected(index) {
      if (index >= 0 && index !== this.data.selected) this.setData({ selected: index });
    },
    setHidden(hidden) { if (!!hidden !== !!this.data.hidden) this.setData({ hidden: !!hidden }); },
    switchTab(e) {
      const index = Number(e.currentTarget.dataset.index);
      const item = NAV[index];
      if (!item || index === this.data.selected) return;
      wx.switchTab({ url: '/' + item.path });
    },
  },
});
