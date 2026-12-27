/* 小程序页面生命周期冒烟测试（Node.js 模拟 wx；检查 onLoad/onShow 数据构建不抛错） */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gongzuotai-mp-pages-'));
const USER_DATA = path.join(TMP, 'userdata'); fs.mkdirSync(USER_DATA, { recursive: true });
function toBuffer(data, encoding) {
  if (typeof data === 'string') return encoding === 'base64' ? Buffer.from(data, 'base64') : Buffer.from(data, encoding || 'utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(new Uint8Array(data));
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return Buffer.from(String(data), 'utf8');
}
const fm = {
  accessSync(p) { fs.accessSync(p, fs.constants.F_OK); }, mkdirSync(p, r) { fs.mkdirSync(p, { recursive: r !== false }); },
  readFileSync(p, encoding) { const b = fs.readFileSync(p); if (encoding === 'utf8' || encoding === 'utf-8') return b.toString('utf8'); if (encoding === 'base64') return b.toString('base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
  writeFileSync(p, data, encoding) { fs.writeFileSync(p, toBuffer(data, encoding)); }, copyFileSync(s, d) { fs.copyFileSync(s, d); }, unlinkSync(p) { fs.unlinkSync(p); },
  statSync(p) { const s = fs.statSync(p); return { size: s.size }; }, readdirSync(p) { return fs.readdirSync(p); },
};
const okCallback = (opts) => { if (opts && opts.success) opts.success({}); if (opts && opts.complete) opts.complete({ errMsg: ':ok' }); };
global.wx = {
  env: { USER_DATA_PATH: USER_DATA }, getFileSystemManager: () => fm, showToast() {}, showLoading() {}, hideLoading() {},
  showModal(opts) { if (opts && opts.success) opts.success({ confirm: true, cancel: false }); },
  getWindowInfo: () => ({ windowWidth: 1280, windowHeight: 900, pixelRatio: 1 }), getDeviceInfo: () => ({ platform: 'windows' }),
  previewImage: okCallback, openDocument: okCallback, shareFileMessage: okCallback, saveFileToDisk: okCallback, saveImageToPhotosAlbum: okCallback,
  chooseMedia: okCallback, chooseMessageFile: okCallback, navigateBack() {}, redirectTo() {}, navigateTo() {}, setNavigationBarTitle() {},
  canvasToTempFilePath: okCallback,
  createSelectorQuery() {
    return { in() { return this; }, select() { return this; }, boundingClientRect(cb) { if (cb) cb({ left: 0, top: 0, width: 600, height: 800, right: 600, bottom: 800 }); return this; }, fields() { return this; }, exec(cb) { if (cb) cb([{ node: {}, width: 600, height: 800, left: 0, top: 0 }]); } };
  },
};
const registry = {};
let lastComponent = null;
global.Page = function (cfg) { registry[global.__loading] = cfg; };
global.Component = function (cfg) { lastComponent = cfg; };
global.App = function () {};
global.getCurrentPages = () => [{}, {}]; global.__loading = '';
function loadModule(rel) { global.__loading = rel; const file = path.join(ROOT, 'miniprogram', rel + '.js'); delete require.cache[require.resolve(file)]; require(file); return registry[rel]; }
function setPath(obj, p, value) {
  const keys = p.replace(/\[(\d+)\]/g, '.$1').split('.'); let o = obj;
  for (let i = 0; i < keys.length - 1; i++) { if (o[keys[i]] == null) o[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {}; o = o[keys[i]]; }
  o[keys[keys.length - 1]] = value;
}
function instantiate(rel, options = {}, callShow = true) {
  const cfg = loadModule(rel); const inst = Object.assign({}, cfg); inst.data = JSON.parse(JSON.stringify(cfg.data || {}));
  inst.setData = function (patch, cb) { for (const k of Object.keys(patch || {})) setPath(this.data, k, patch[k]); if (typeof cb === 'function') cb(); };
  inst.selectComponent = () => null;
  inst.createSelectorQuery = () => ({ in() { return this; }, select() { return this; }, boundingClientRect(cb) { if (cb) cb({ left: 0, top: 0, width: 600, height: 800 }); return this; }, fields() { return this; }, exec() {} });
  if (typeof inst.onLoad === 'function') inst.onLoad(options);
  if (callShow && typeof inst.onShow === 'function') inst.onShow();
  return inst;
}
function fire(inst, method, dataset = {}, detail = {}) { if (typeof inst[method] !== 'function') throw new Error('缺少事件处理函数：' + method); return inst[method]({ currentTarget: { dataset }, target: { dataset }, detail }); }

(async () => {
  try {
    const store = require(path.join(ROOT, 'miniprogram/utils/store.js'));
    const core = require(path.join(ROOT, 'miniprogram/utils/core.js'));
    const sample = require(path.join(ROOT, 'miniprogram/utils/sample.js'));
    sample.seedSampleData();
    const state = store.getState(); const reportId = state.reports[0].id; const photoId = state.photos[0].id;
    const design = core.newDesignTemplate('页面冒烟设计模板');
    const field = core.newDesignElement('field'); field.id = 'fld1'; design.pages[0].elements.push(field, core.newDesignElement('text'), core.newDesignElement('photo'), core.newDesignElement('signature'), core.newDesignElement('line'));
    state.templates.push(design); store.flushSave();
    const dr = core.createReportFromTemplate(state, design.id); store.flushSave();

    const cases = [
      ['pages/home/home', ['onShow']], ['pages/projects/projects', ['onLoad', 'onShow', 'onSearch', 'onStatus', 'onProd']],
      ['pages/customers/customers', ['onShow', 'onSearch', 'onDeal']], ['pages/knowledge/knowledge', ['onShow', 'onSearch', 'toggleFavFilter', 'setCategory', 'openAnnouncement']],
      ['pages/attendance/attendance', ['onLoad', 'onShow', 'onTab', 'onDate', 'prevDay', 'nextDay', 'today']],
      ['pages/today/today', ['onShow', 'onFilter']], ['pages/settings/settings', ['onShow']],
      ['pages/my/my', ['onShow']],
      ['pages/reports/reports', ['onLoad', 'onShow', 'onSearch', 'onStatus']],
      ['pages/template-picker/template-picker', ['onShow']], ['pages/templates/templates', ['onShow']],
      ['pages/project-form/project-form', ['onLoad'], { id: 'p_demo1' }], ['pages/project-photos/project-photos', ['onLoad', 'onShow'], { id: 'p_demo1' }],
      ['pages/customer-form/customer-form', ['onLoad'], { id: 'c_demo1' }], ['pages/employee-form/employee-form', ['onLoad'], { id: 'e_demo1' }],
      ['pages/knowledge-form/knowledge-form', ['onLoad'], { id: 'k_demo1' }], ['pages/knowledge-detail/knowledge-detail', ['onLoad', 'onShow'], { id: 'k_demo1' }],
      ['pages/photo-detail/photo-detail', ['onLoad', 'onShow'], { id: photoId }],
      ['pages/camera/camera', ['onLoad'], { projectId: 'p_demo1', reportId, stepId: 's02', stepName: encodeURIComponent('02 开箱'), date: core.todayStr() }],
      ['pages/signature/signature', ['onLoad'], { reportId, index: '0' }],
      ['pages/report-edit/report-edit', ['onLoad', 'onShow'], { id: reportId }],
      ['pages/report-edit/report-edit', ['onLoad', 'onShow'], { id: dr.id }],
      ['pages/template-daily-form/template-daily-form', ['onLoad'], { id: state.templates[0].id }],
      ['pages/template-import/template-import', ['onShow']],
      ['pages/designer/designer', ['onLoad'], { id: design.id }],
    ];
    let count = 0;
    for (const [rel, lifecycle, options] of cases) {
      const cfg = loadModule(rel);
      assert.ok(cfg && cfg.data, rel + ' 应注册 Page');
      const optionSets = options ? [{}, options] : [{}];
      for (const opts of optionSets) {
        const inst = instantiate(rel, Object.assign({}, opts));
        // 对主页面触发代表性输入，确保 refresh/setData 数据构建可用
        if (rel === 'pages/projects/projects') { fire(inst, 'onSearch', {}, { value: '锦江' }); fire(inst, 'onStatus', {}, { value: '1' }); fire(inst, 'onProd', {}, { value: '1' }); }
        if (rel === 'pages/customers/customers') { fire(inst, 'onSearch', {}, { value: '李' }); fire(inst, 'onDeal', {}, { value: '1' }); }
        if (rel === 'pages/knowledge/knowledge') { fire(inst, 'onSearch', {}, { value: '手册' }); fire(inst, 'setCategory', { value: '全部' }); fire(inst, 'toggleFavFilter'); }
        if (rel === 'pages/attendance/attendance') { fire(inst, 'onTab', { tab: 'monthly' }); fire(inst, 'onTab', { tab: 'employees' }); fire(inst, 'onTab', { tab: 'daily' }); }
        if (rel === 'pages/today/today') fire(inst, 'onFilter', {}, { value: '0' });
        if (rel === 'pages/reports/reports') fire(inst, 'onStatus', {}, { value: '1' });
        if (inst.data.basic && inst.data.basic.workStart !== undefined) { /* noop */ }
        count++;
      }
    }
    // 结构/字段核对
    const attendance = instantiate('pages/attendance/attendance', {}); fire(attendance, 'onTab', { tab: 'monthly' }); assert.strictEqual(attendance.data.monthlyRows.length, 3);
    // 新首页：默认结构、编辑入口、面板改文字/链接、卡片改文字、排序、显隐、恢复默认
    const home = instantiate('pages/home/home', {}); assert.deepStrictEqual(home.data.blocks.map((b) => b.type), ['hero', 'highlights', 'feature', 'smallCards']); assert.ok(!('counts' in home.data), '新首页不能有旧首页总览数据');
    home.enterEdit(); assert.strictEqual(home.data.editing, true);
    await home.openPanel('hero'); assert.strictEqual(home.data.panelOpen, true); assert.strictEqual(home.data.activePanel, 'hero'); assert.ok(home.data.panelSource && home.data.panelSource.width > 0);
    home.onPanelInput({ currentTarget: { dataset: { field: 'title' } }, detail: { value: '页面测试主标题' } });
    const linkIdx = home.data.linkLabels.indexOf('客户'); home.onPanelLink({ detail: { value: String(linkIdx) } });
    assert.strictEqual(store.getState().homeConfig.blocks.find((b) => b.type === 'hero').title, '页面测试主标题'); assert.strictEqual(store.getState().homeConfig.blocks.find((b) => b.type === 'hero').link, 'customers');
    home.closePanel(); assert.strictEqual(home.data.panelOpen, false); home.onPanelClosed(); assert.strictEqual(home.data.activePanel, ''); assert.strictEqual(home.data.blocks.find((b) => b.type === 'hero').title, '页面测试主标题');
    home.setData({ activePanel: 'smallCards' }); home.rebuildPanel(); home.onCardInput({ currentTarget: { dataset: { index: 0, field: 'title' } }, detail: { value: '团队新卡片' } }); assert.strictEqual(store.getState().homeConfig.blocks.find((b) => b.type === 'smallCards').cards[0].title, '团队新卡片');
    home.onCardInput({ currentTarget: { dataset: { index: 0, field: 'subtitle' } }, detail: { value: '' } }); home.onPanelClosed(); assert.strictEqual(store.getState().homeConfig.blocks.find((b) => b.type === 'smallCards').cards[0].subtitle, '', '副标题允许清空');
    home.moveBlock('smallCards', -1); assert.deepStrictEqual(store.getState().homeConfig.blocks.slice().sort((a, b) => a.order - b.order).map((b) => b.type), ['hero', 'highlights', 'smallCards', 'feature']);
    home.toggleBlock({ currentTarget: { dataset: { type: 'highlights' } } }); assert.strictEqual(store.getState().homeConfig.blocks.find((b) => b.type === 'highlights').visible, false);
    await home.resetHome(); const resetBlocks = store.getState().homeConfig.blocks; assert.deepStrictEqual(resetBlocks.map((b) => b.type), ['hero', 'highlights', 'feature', 'smallCards']); assert.strictEqual(resetBlocks.find((b) => b.type === 'highlights').visible, true);
    home.leaveEdit(); assert.strictEqual(home.data.editing, false);
    // 我的：资料编辑、卡片改名称/图标/颜色/显隐、隐藏恢复、拖拽重排、恢复默认
    const my = instantiate('pages/my/my', {});
    assert.deepStrictEqual(my.data.cards.map((c) => c.moduleKey), ['settings', 'reports', 'today', 'attendance']);
    assert.strictEqual(my.data.profileName, '管理员');
    await my.openProfileEditor(); assert.strictEqual(my.data.panelMode, 'profile'); my.onProfileNameInput({ detail: { value: '测试用户' } }); my.closePanel(); my.onPanelClosed(); assert.strictEqual(store.getState().profile.userName, '测试用户'); assert.strictEqual(my.data.profileName, '测试用户');
    await my.openCardEditor('reports'); assert.strictEqual(my.data.panelMode, 'card'); my.onCardTitleInput({ detail: { value: '我的汇报' } }); my.onCardIconChange({ detail: { value: '4' } }); my.onCardColorPick({ currentTarget: { dataset: { index: 4 } } }); my.onCardVisibleChange({ detail: { value: false } }); my.closePanel(); my.onPanelClosed();
    let rc = store.getState().myCards.find((c) => c.moduleKey === 'reports'); assert.strictEqual(rc.title, '我的汇报'); assert.strictEqual(rc.iconKey, 'book'); assert.strictEqual(rc.colorKey, 'terracotta'); assert.strictEqual(rc.visible, false); assert.strictEqual(my.data.cards.some((c) => c.moduleKey === 'reports'), false); assert.strictEqual(my.data.hiddenCards.some((c) => c.moduleKey === 'reports'), true);
    my.restoreCard({ currentTarget: { dataset: { key: 'reports' } } }); assert.strictEqual(store.getState().myCards.find((c) => c.moduleKey === 'reports').visible, true);
    my.enterEdit(); my.moveCard('today', -1); assert.deepStrictEqual(store.getState().myCards.slice().sort((a, b) => a.order - b.order).map((c) => c.moduleKey), ['settings', 'today', 'reports', 'attendance']);
    await my.resetCards(); assert.deepStrictEqual(store.getState().myCards.slice().sort((a, b) => a.order - b.order).map((c) => c.moduleKey), ['settings', 'reports', 'today', 'attendance']); assert.strictEqual(my.data.profileName, '测试用户');
    // 产品知识库：管理态切换与删除卡片（同时清理文件/计数）
    const kb = instantiate('pages/knowledge/knowledge', {}); assert.strictEqual(kb.data.cards.length, 2); kb.toggleManage(); assert.strictEqual(kb.data.managing, true); await kb.deleteCard({ currentTarget: { dataset: { id: 'k_demo2' } } }); assert.strictEqual(store.getState().knowledge.length, 1); assert.strictEqual(kb.data.cards.length, 1); kb.toggleManage(); assert.strictEqual(kb.data.managing, false);
    const projectForm = instantiate('pages/project-form/project-form', { id: 'p_demo1' }); assert.strictEqual(projectForm.data.form.name, '锦江上院 15-3-102'); assert.ok(projectForm.data.suggestions.productType.includes('家用电梯'));
    const knowledgeDetail = instantiate('pages/knowledge-detail/knowledge-detail', { id: 'k_demo1' }); assert.ok(knowledgeDetail.data.media.length >= 1); assert.ok(knowledgeDetail.data.attachments.length >= 1);
    const reportPage = instantiate('pages/report-edit/report-edit', { id: reportId }); assert.strictEqual(reportPage.data.stepViews.length, 1); assert.strictEqual(reportPage.data.flow.length, 14); assert.strictEqual(reportPage.data.signatures.length, 2);
    const designPage = instantiate('pages/report-edit/report-edit', { id: dr.id }); assert.strictEqual(designPage.data.type, 'design'); assert.ok(designPage.data.previewPages.length === 1); assert.strictEqual(designPage.data.designBlocks[0].items.filter((x) => x.type === 'field').length, 1);
    const designer = instantiate('pages/designer/designer', { id: design.id }); assert.strictEqual(designer.data.elements.length, 5); assert.ok(designer.data.selected === null);
    assert.ok(designer.data.pageCount === 1);

    // 关键写操作：表单保存、考勤打卡、工序填写、设计字段实时预览、设计器添加元素
    const st2 = store.getState();
    const pf = instantiate('pages/project-form/project-form', {}); fire(pf, 'onInput', { field: 'name' }, { value: '页面测试项目' }); fire(pf, 'onInput', { field: 'progress' }, { value: '66' }); pf.save();
    assert.ok(store.getState().projects.some((p) => p.name === '页面测试项目' && p.progress === 66), '新建项目应保存');
    const cf = instantiate('pages/customer-form/customer-form', {}); fire(cf, 'onInput', { field: 'name' }, { value: '页面测试客户' }); cf.save();
    assert.ok(store.getState().customers.some((c) => c.name === '页面测试客户' && c.deal === '否'), '新建客户应保存');
    const ef = instantiate('pages/employee-form/employee-form', {}); fire(ef, 'onInput', { field: 'name' }, { value: '页面测试员工' }); fire(ef, 'onInput', { field: 'role' }, { value: '测试岗位' }); ef.save();
    assert.ok(store.getState().employees.some((e) => e.name === '页面测试员工'), '新建员工应保存');
    const att2 = instantiate('pages/attendance/attendance', {}); att2.setData({ date: core.todayStr() }); att2.refresh(); fire(att2, 'clock', { empId: 'e_demo1', kind: 'out' });
    assert.ok(store.getState().attendance[core.todayStr()].e_demo1.out, '下班打卡应写入当前时间');
    const re2 = instantiate('pages/report-edit/report-edit', { id: reportId });
    fire(re2, 'onStepsChange', {}, { value: ['s02', 's03'] }); assert.ok(store.getState().reports.find((r) => r.id === reportId).stepEntries.s03, '勾选工序应初始化条目');
    fire(re2, 'onStepInput', { stepId: 's03', field: 'work' }, { value: '搭建脚手架测试内容' }); assert.strictEqual(store.getState().reports.find((r) => r.id === reportId).stepEntries.s03.work, '搭建脚手架测试内容');
    re2.addOther(); fire(re2, 'onOtherInput', { index: '0' }, { value: '测试其它工作' }); re2.addPlan(); fire(re2, 'onPlanInput', { index: '0' }, { value: '测试计划' });
    const rd = store.getState().reports.find((r) => r.id === reportId); assert.strictEqual(rd.otherWorks[0], '测试其它工作'); assert.strictEqual(rd.plans[0], '测试计划');
    re2.save(); assert.strictEqual(store.getState().reports.find((r) => r.id === reportId).recorder, '张三');
    const de2 = instantiate('pages/report-edit/report-edit', { id: dr.id }); fire(de2, 'onDesignFieldInput', { elId: 'fld1' }, { value: '设计字段测试值' });
    assert.strictEqual(store.getState().reports.find((r) => r.id === dr.id).values.fld1, '设计字段测试值');
    assert.ok(de2.data.previewPages[0].elements.some((e) => e.kind === 'field' && e.content === '设计字段测试值'), '设计字段输入应更新实时预览');
    const des2 = instantiate('pages/designer/designer', { id: design.id }); await des2.addElement({ currentTarget: { dataset: { type: 'text' } } });
    const dt = store.getState().templates.find((t) => t.id === design.id); assert.strictEqual(dt.pages[0].elements.length, 6, '设计器添加文本应写入模板');
    des2.onTextProp({ currentTarget: { dataset: { prop: 'text' } }, detail: { value: '设计器文本测试' } }); assert.strictEqual(dt.pages[0].elements[5].text, '设计器文本测试');
    const kd = instantiate('pages/knowledge-detail/knowledge-detail', { id: 'k_demo1' }); kd.toggleFavorite(); assert.strictEqual(store.getState().knowledge.find((k) => k.id === 'k_demo1').favorite, true, '知识库收藏应切换');
    store.flushSave();

    // 错误 id 不应抛错
    instantiate('pages/report-edit/report-edit', { id: 'missing' }); instantiate('pages/knowledge-detail/knowledge-detail', { id: 'missing' });
    await new Promise((resolve) => setTimeout(resolve, 220));
    console.log(`小程序页面生命周期冒烟测试通过：${count} 个页面实例，24 个页面模块。`);
  } catch (err) { console.error(err); process.exitCode = 1; }
  finally { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {} }
})();
