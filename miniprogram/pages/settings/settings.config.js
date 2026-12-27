const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const backup = require('../../utils/backup');
const sample = require('../../utils/sample');
const theme = require('../../utils/theme');

module.exports = {
  data: {
    basic: { companyName: '', teamName: '', announcement: '', workStart: '08:30', workEnd: '18:00' },
    options: { productTypes: '', customerSources: '', productionStatuses: '', projectStatuses: '', knowledgeCategories: '' },
    basicError: '', optionsError: '', templateServiceUrl: '',
    storage: {}, counts: {}, lastBackupText: '从未导出', wideTip: '',
    themes: theme.THEMES, appearanceStyle: 'warm', appearanceCurrent: '暖纸',
  },
  onShow() { store.flushSave(); this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh(); },
  onResize() { this.updateWideTip(); },
  updateWideTip() { const w = ui.windowWidth(); this.setData({ wideTip: w >= 960 ? '当前窗口宽度 ' + w + 'px，已使用电脑宽屏布局；点右上角最大化即可铺满屏幕。' : '在电脑微信打开后，点窗口右上角最大化即可铺满屏幕，拖动窗口边缘会自动切换宽屏布局。' }); },
  refresh() {
    const state = store.getState(); const s = state.settings; const info = store.storageInfo(); const counts = store.countData();
    this.setData({
      basic: { companyName: s.companyName || '', teamName: s.teamName || '', announcement: s.announcement || '', workStart: s.workStart, workEnd: s.workEnd },
      options: { productTypes: (s.productTypes || []).join('\n'), customerSources: (s.customerSources || []).join('\n'), productionStatuses: (s.productionStatuses || []).join('\n'), projectStatuses: (s.projectStatuses || []).join('\n'), knowledgeCategories: (s.knowledgeCategories || []).join('\n') },
      templateServiceUrl: state.meta.templateServiceUrl || '',
      storage: { usedText: core.fmtFileSize(info.used), limitText: core.fmtFileSize(info.limit), fileText: core.fmtFileSize(info.fileBytes), stateText: core.fmtFileSize(info.stateBytes), percent: info.percent },
      counts: { ...counts, filesSizeText: core.fmtFileSize(counts.filesSize) },
      lastBackupText: state.meta.lastBackupAt ? core.fmtDateTimeCN(state.meta.lastBackupAt) : '从未导出',
      appearanceStyle: theme.currentKey(), appearanceCurrent: theme.meta(theme.currentKey()).label,
    });
    this.updateWideTip();
  },
  onBasicInput(e) { this.setData({ [`basic.${e.currentTarget.dataset.field}`]: e.detail.value }); },
  selectAppearance(e) {
    const key = e.currentTarget.dataset.key; if (!key || !theme.KEYS.includes(key)) return;
    if (key === theme.currentKey()) return;
    const k = theme.setTheme(key); const m = theme.meta(k);
    this.setData({ appearanceStyle: k, appearanceCurrent: m.label });
    ui.toast(`已切换为「${m.label}」`);
  },
  onTimeChange(e) { this.setData({ [`basic.${e.currentTarget.dataset.field}`]: e.detail.value }); },
  onOptionInput(e) { this.setData({ [`options.${e.currentTarget.dataset.field}`]: e.detail.value }); },
  onServiceInput(e) { this.setData({ templateServiceUrl: e.detail.value }); },
  saveBasic() {
    const state = store.getState(); const b = this.data.basic;
    const workStart = String(b.workStart || ''); const workEnd = String(b.workEnd || '');
    if (!/^\d{2}:\d{2}$/.test(workStart) || !/^\d{2}:\d{2}$/.test(workEnd)) { this.setData({ basicError: '请填写标准上下班时间。' }); return; }
    if (core.timeToMinutes(workStart) >= core.timeToMinutes(workEnd)) { this.setData({ basicError: '标准下班时间需要晚于上班时间。' }); return; }
    state.settings.companyName = String(b.companyName || '').trim() || '公司工作台';
    state.settings.teamName = String(b.teamName || '').trim() || '施工团队';
    state.settings.announcement = String(b.announcement || '').trim();
    state.settings.workStart = workStart; state.settings.workEnd = workEnd;
    store.flushSave(); this.setData({ basicError: '' }); this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh(); ui.toast('基本设置已保存');
  },
  saveOptions() {
    const state = store.getState(); const o = this.data.options;
    const next = {
      productTypes: core.splitOptionLines(o.productTypes), customerSources: core.splitOptionLines(o.customerSources),
      productionStatuses: core.splitOptionLines(o.productionStatuses), projectStatuses: core.splitOptionLines(o.projectStatuses),
      knowledgeCategories: core.splitOptionLines(o.knowledgeCategories),
    };
    if (!next.knowledgeCategories.length) { this.setData({ optionsError: '产品资料库分类至少保留一项。' }); return; }
    Object.assign(state.settings, next); store.flushSave(); this.setData({ optionsError: '' }); this.refresh(); ui.toast('选项已保存');
  },
  saveServiceUrl() {
    let url = String(this.data.templateServiceUrl || '').trim().replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) { ui.toast('服务地址需要以 https:// 或 http:// 开头'); return; }
    store.getState().meta.templateServiceUrl = url; store.flushSave(); this.setData({ templateServiceUrl: url }); ui.toast(url ? '模板导入服务地址已保存' : '已清空模板导入服务地址');
  },
  async exportBackup() { await backup.exportBackup(); this.refresh(); },
  async importBackup() { const ok = await backup.pickAndRestoreBackup(); if (ok) { this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh(); } },
  async seedSample() {
    const ok = await ui.confirm('载入示例数据会替换当前的全部数据。\n\n如果你想保留现在的数据，请先取消并导出完整备份。继续载入示例数据吗？', { title: '载入示例数据', confirmText: '载入示例数据', danger: true }); if (!ok) return;
    try { ui.loading('正在载入示例数据…'); sample.seedSampleData(); ui.hideLoading(); this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh(); ui.toast('示例数据已载入，可以体验各模块了'); }
    catch (err) { ui.hideLoading(); console.error(err); ui.toast('载入示例数据失败：' + ((err && err.message) || '未知错误')); }
  },
  async clearAll() {
    const ok = await ui.confirm('这会删除本小程序内的全部数据：项目、客户、员工、考勤、施工汇报、模板、照片、资料和设置，并删除本机保存的所有文件。\n\n清空后不能撤销（除非你事先导出过备份）。确定清空所有数据吗？', { title: '清空所有数据', confirmText: '继续清空', danger: true }); if (!ok) return;
    const ok2 = await ui.confirm('这是不可恢复的操作。真的要清空所有数据吗？', { title: '再次确认清空', confirmText: '确认清空', danger: true }); if (!ok2) return;
    try { store.clearAllData(); this.refresh(); const shell = this.selectComponent('#shell'); if (shell) shell.refresh(); ui.toast('所有数据已清空，已恢复初始空白状态'); }
    catch (err) { console.error(err); ui.toast('清空失败：' + ((err && err.message) || '未知错误')); }
  },
};
