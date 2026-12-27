/* M7：项目/客户卡片化、筛选胶囊与刷新/交错动效接入 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const pW = fs.readFileSync(path.join(MP, 'pages/projects/projects.wxml'), 'utf8'); const pJ = fs.readFileSync(path.join(MP, 'pages/projects/projects.js'), 'utf8'); const pC = fs.readFileSync(path.join(MP, 'pages/projects/projects.wxss'), 'utf8');
const cW = fs.readFileSync(path.join(MP, 'pages/customers/customers.wxml'), 'utf8'); const cJ = fs.readFileSync(path.join(MP, 'pages/customers/customers.js'), 'utf8'); const cC = fs.readFileSync(path.join(MP, 'pages/customers/customers.wxss'), 'utf8');
assert.ok(pW.includes('<app-shell id="shell" active="projects">') && cW.includes('<app-shell id="shell" active="customers">'));
assert.ok(!pW.includes('dtable') && !pW.includes('table-scroll') && !pW.includes('project-table'), '项目页不应再用旧密集表格');
assert.ok(!cW.includes('dtable') && !cW.includes('table-scroll') && !cW.includes('customer-table'), '客户页不应再用旧密集表格');
for (const s of ['proj-grid', 'proj-card', 'proj-name', 'ownerName', 'ownerPhone', 'productType', 'productionStatus', 'orderDate', 'factoryDeliveryDate', 'salesOwner', 'pct', 'photoCount', 'progress-fill', '新建项目', '编辑', '删除']) assert.ok(pW.includes(s), '项目页缺少：' + s);
for (const s of ['cust-grid', 'cust-card', 'cust-name', 'contact', 'category', 'address', 'contactPerson1', 'contactPerson2', 'contactPerson3', 'followUp', 'dealLabel', '新建客户', '编辑', '删除']) assert.ok(cW.includes(s), '客户页缺少：' + s);
for (const [name, wxml, js, css] of [['项目', pW, pJ, pC], ['客户', cW, cJ, cC]]) {
  assert.ok(wxml.includes('pull-refresh') && wxml.includes('bindtouchstart="onPullStart"') && wxml.includes('translateY({{pullDistance}}px)'), name + '页未接入弹性下拉刷新');
  assert.ok(wxml.includes('stagger-item') && wxml.includes('stagger-on') && wxml.includes('animation-delay:{{item.delay}}ms'), name + '页未接入交错入场');
  assert.ok(js.includes('...pull.methods') && js.includes('stagger.playStagger(this)') && js.includes('delay: Math.min(index, 8) * 45'), name + '页逻辑缺少下拉刷新/交错延迟');
  assert.ok(css.includes('width: calc(50% - 8px)') && /border-radius:\s*2[0-9]px/.test(css), name + '页缺少圆角多列卡片样式');
  assert.ok(!/<br\b/.test(wxml), name + '页 WXML 不得有 <br>');
}
assert.ok(pW.includes('filter-pill') && cW.includes('filter-pill'), '筛选控件需为胶囊风格');
for (const [name, wxml] of [['项目', pW], ['客户', cW]]) {
  const buttons = [...wxml.matchAll(/<button\b([^>]*)>/g)]; for (const m of buttons) assert.ok(/hover-class="press-down"/.test(m[1]), name + '页有按钮未接入按压反馈');
}
console.log('M7 测试通过：项目/客户改为圆角卡片网格与胶囊筛选，字段/操作保留，下拉刷新与交错入场已接入。');
