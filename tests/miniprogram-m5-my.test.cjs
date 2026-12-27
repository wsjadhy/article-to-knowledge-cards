/* M5：我的页面、本机资料、可编辑卡片结构与动效接入 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const wxml = fs.readFileSync(path.join(MP, 'pages/my/my.wxml'), 'utf8'); const js = fs.readFileSync(path.join(MP, 'pages/my/my.js'), 'utf8'); const json = JSON.parse(fs.readFileSync(path.join(MP, 'pages/my/my.json'), 'utf8'));
assert.ok(json.usingComponents['app-shell'] && json.usingComponents['fluid-panel']);
for (const s of ['class="profile-card"', 'profile-avatar', 'profile-name', '我的工具', '编辑卡片', 'my-grid', 'my-hidden-block', 'fluid-panel', 'panelMode === \'profile\'', 'panelMode === \'card\'', 'color-swatches', 'onCardIconChange', 'onCardColorPick', 'onDragStart', 'restoreCard', 'resetCards']) assert.ok(wxml.includes(s) || js.includes(s), '我的页面缺少：' + s);
for (const s of ['profileName', '管理员', 'avatarFileId', 'companyLine', 'summaryOf', 'openProfileEditor', 'openCardEditor', 'openModule', 'MODULE_ROUTES', 'moveCard', 'restoreCard', 'resetCards', 'core.normalizeProfile', 'core.normalizeMyCards']) assert.ok(js.includes(s), '我的页面逻辑缺少：' + s);
for (const mod of ['settings', 'reports', 'today', 'attendance']) assert.ok(js.includes(`/pages/${mod}/${mod}`), '我的页面缺少模块路由：' + mod);
for (const old of ['placeholder: true', '将在 M5 阶段完成']) assert.ok(!wxml.includes(old) && !js.includes(old), '我的页面占位内容未移除：' + old);
assert.ok(wxml.includes('stagger-item') && wxml.includes('animation-delay:{{item.delay}}ms'), '我的卡片应接入交错入场');
assert.ok(wxml.includes('wx:if="{{editing && hiddenCards.length}}"'), '隐藏卡片需在编辑态进入已隐藏区域');
assert.ok(wxml.includes('class="my-card-icon" style="background:{{item.color}}"') || wxml.includes('style="background:{{item.color}};"'), '卡片主题色应生效');
assert.ok(!/<br\b/.test(wxml));
console.log('M5 静态测试通过：我的页面头像/用户名、四张工具卡片、编辑/拖拽/隐藏恢复/备份配置接入结构齐全。');
