const store = require('../../utils/store');
const core = require('../../utils/core');

const NAV = [
  { id: 'home', label: '首页', mark: '⌂' },
  { id: 'projects', label: '项目', mark: '▤' },
  { id: 'knowledge', label: '产品', mark: '▣' },
  { id: 'customers', label: '客户', mark: '◉' },
  { id: 'my', label: '我的', mark: '☺' },
];

Component({
  options: { styleIsolation: 'apply-shared' },
  properties: { active: { type: String, value: 'home' } },
  data: { nav: NAV, companyName: '公司工作台', initial: '工' },
  lifetimes: {
    attached() { this.refresh(); },
  },
  pageLifetimes: {
    show() { this.refresh(); },
  },
  methods: {
    refresh() {
      const s = store.getState();
      this.setData({ companyName: s.settings.companyName || '公司工作台', initial: core.firstChar(s.settings.companyName || '工') });
    },
    go(e) {
      const id = e.currentTarget.dataset.id;
      if (id === this.data.active) return;
      const routes = { home: '/pages/home/home', projects: '/pages/projects/projects', knowledge: '/pages/knowledge/knowledge', customers: '/pages/customers/customers', my: '/pages/my/my' };
      if (routes[id]) wx.switchTab({ url: routes[id] });
    },
    brandTap() {
      if (this.data.active !== 'home') wx.switchTab({ url: '/pages/home/home' });
    },
  },
});
