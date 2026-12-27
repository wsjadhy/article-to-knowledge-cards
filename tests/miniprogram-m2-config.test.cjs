/* M2：新配置数据模型、规范化、旧本机状态/旧备份兼容 */
'use strict';
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const core = require(path.join(ROOT, 'miniprogram/utils/core.js'));

const s = core.newState();
assert.strictEqual(s.reading, undefined, '阅读模块字段必须不存在');
assert.deepStrictEqual(s.homeConfig.blocks.map((b) => b.type), ['hero', 'highlights', 'feature', 'smallCards']);
assert.deepStrictEqual(s.homeConfig.blocks.map((b) => b.order), [0, 1, 2, 3]);
assert.strictEqual(s.homeConfig.brand.brandName, '公司工作台');
assert.ok(s.homeConfig.blocks[0].title && s.homeConfig.blocks[0].subtitle && s.homeConfig.blocks[0].buttonText);
assert.strictEqual(s.homeConfig.blocks[1].items.length, 3);
assert.strictEqual(s.homeConfig.blocks[3].cards.length, 2);
assert.deepStrictEqual(s.profile, { userName: '管理员', avatarFileId: null });
assert.deepStrictEqual(s.myCards.map((c) => [c.moduleKey, c.title, c.order, c.visible]), [
  ['settings', '数据与设置', 0, true], ['reports', '施工汇报', 1, true], ['today', '今日施工', 2, true], ['attendance', '考勤打卡', 3, true],
]);
for (const c of s.myCards) { assert.ok(c.iconKey); assert.ok(c.colorKey); assert.match(core.colorValue(c.colorKey), /^#[0-9A-Fa-f]{6}$/); assert.ok(core.iconMark(c.iconKey)); }

// 旧状态兼容：无 homeConfig/profile/myCards，保留所有业务数据
const old = core.newState();
delete old.homeConfig; delete old.profile; delete old.myCards;
old.projects.push({ id: 'p_old', name: '旧项目' }); old.reports.push({ id: 'r_old', type: 'daily' }); old.photos.push({ id: 'ph_old' });
old.settings.companyName = '旧公司'; old.reading = { books: [1] };
const migrated = core.normalizeState(old);
assert.strictEqual(migrated.projects[0].name, '旧项目'); assert.strictEqual(migrated.reports[0].id, 'r_old'); assert.strictEqual(migrated.photos[0].id, 'ph_old');
assert.strictEqual(migrated.reading, undefined, '旧备份里的阅读字段必须丢弃');
assert.strictEqual(migrated.homeConfig.brand.brandName, '旧公司', '旧状态升级时首页品牌名默认取当前公司名');
assert.deepStrictEqual(migrated.myCards.map((c) => c.title), ['数据与设置', '施工汇报', '今日施工', '考勤打卡']);
assert.strictEqual(migrated.profile.userName, '管理员');

// 首页配置规范化：排序、显隐、未知链接/图标回退、缺失字段补默认、超长截断
const rawHome = {
  brand: { brandName: '', logoFileId: 'file_logo' },
  blocks: [
    { type: 'smallCards', visible: false, order: 0, cards: [{ title: 'X'.repeat(80), subtitle: '', link: 'hack', imageFileId: '' }, null] },
    { type: 'hero', order: 1, title: '', subtitle: 'T'.repeat(300), buttonText: '', link: 'https://evil', imageFileId: 'img_hero' },
    { type: 'unknown-super', order: -10, title: '不能出现' },
    { type: 'highlights', visible: true, order: 2, items: [{ iconKey: 'no-such', label: '' }, { iconKey: 'team', label: '我的团队' }] },
    { type: 'feature', order: 3, title: '主推卡', link: 'knowledge', buttonText: '去看看' },
  ],
};
const hc = core.normalizeHomeConfig(rawHome, { companyName: '测试公司' });
assert.strictEqual(hc.brand.brandName, '测试公司', '空品牌名回退当前公司名');
assert.strictEqual(hc.brand.logoFileId, 'file_logo');
assert.deepStrictEqual(hc.blocks.map((b) => b.type), ['smallCards', 'hero', 'highlights', 'feature']);
assert.deepStrictEqual(hc.blocks.map((b) => b.order), [0, 1, 2, 3]);
assert.strictEqual(hc.blocks.find((b) => b.type === 'hero').link, 'none', '未知链接回退为不跳转');
assert.strictEqual(hc.blocks.find((b) => b.type === 'hero').imageFileId, 'img_hero');
assert.ok(Array.from(hc.blocks.find((b) => b.type === 'hero').subtitle).length <= 120);
assert.strictEqual(hc.blocks.find((b) => b.type === 'smallCards').visible, false, '显隐保留');
assert.strictEqual(hc.blocks.find((b) => b.type === 'smallCards').cards[0].link, 'none');
assert.strictEqual(hc.blocks.find((b) => b.type === 'smallCards').cards[1].title, '成长的日常', '缺失卡片回退默认');
assert.strictEqual(hc.blocks.find((b) => b.type === 'highlights').items[0].iconKey, 'craft', '非法图标回退默认');
assert.strictEqual(hc.blocks.find((b) => b.type === 'highlights').items[0].label, '匠心施工');
assert.strictEqual(hc.blocks.find((b) => b.type === 'highlights').items[1].label, '我的团队');
assert.strictEqual(hc.blocks.find((b) => b.type === 'feature').title, '主推卡');
assert.strictEqual(hc.blocks.find((b) => b.type === 'feature').link, 'knowledge');
assert.strictEqual(hc.blocks.every((b) => b.type !== 'unknown-super'), true);

// 我的卡片规范化
const cards = core.normalizeMyCards([
  { moduleKey: 'attendance', title: '', iconKey: 'nope', colorKey: 'nope', visible: false, order: 0 },
  { moduleKey: 'reports', title: '报告中心', iconKey: 'book', colorKey: 'terracotta', visible: true, order: 5 },
  { moduleKey: 'unknown', title: '注入', order: -1 },
  { moduleKey: 'settings', title: '123456789012345', order: 1 },
]);
assert.deepStrictEqual(cards.map((c) => c.moduleKey), ['attendance', 'settings', 'today', 'reports']);
assert.deepStrictEqual(cards.map((c) => c.order), [0, 1, 2, 3]);
assert.strictEqual(cards.find((c) => c.moduleKey === 'attendance').title, '考勤打卡');
assert.strictEqual(cards.find((c) => c.moduleKey === 'attendance').visible, false);
assert.strictEqual(cards.find((c) => c.moduleKey === 'attendance').iconKey, 'clock');
assert.strictEqual(cards.find((c) => c.moduleKey === 'attendance').colorKey, 'olive');
assert.strictEqual(cards.find((c) => c.moduleKey === 'reports').title, '报告中心');
assert.strictEqual(cards.find((c) => c.moduleKey === 'reports').iconKey, 'book');
assert.strictEqual(cards.find((c) => c.moduleKey === 'reports').colorKey, 'terracotta');
assert.strictEqual(Array.from(cards.find((c) => c.moduleKey === 'settings').title).length, 10);
assert.ok(!cards.some((c) => c.moduleKey === 'unknown'));
assert.strictEqual(core.normalizeProfile({ userName: '  ', avatarFileId: 'a' }).userName, '管理员');
assert.strictEqual(core.normalizeProfile({ userName: '张三丰', avatarFileId: null }).userName, '张三丰');
assert.strictEqual(core.normalizeProfile(undefined).avatarFileId, null);

console.log('M2 测试通过：新配置默认值、规范化、未知值回退、旧状态/旧备份兼容与业务数据保留均通过。');
