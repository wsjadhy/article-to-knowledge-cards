/* M9：共享元素转场接入、列表动效覆盖、按压反馈全覆盖与详情编辑/收藏等联动 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const kJ = fs.readFileSync(path.join(MP, 'pages/knowledge/knowledge.js'), 'utf8'); const kW = fs.readFileSync(path.join(MP, 'pages/knowledge/knowledge.wxml'), 'utf8'); const kJson = JSON.parse(fs.readFileSync(path.join(MP, 'pages/knowledge/knowledge.json'), 'utf8'));
assert.ok(kW.includes('wx:if="{{sharedRendered}}"') && kW.includes('class="sd-ghost"') && kW.includes('style="{{sharedGhostStyle}}') && kW.includes('class="sd-content"') && kW.includes('catchtap="closeDetail"'), '产品页内联共享转场宿主缺失');
assert.ok(kW.includes('id="kbCover-{{item.id}}"'), '卡片封面必须有可量测 id');
assert.ok(kJ.includes('motion.queryRect(this, \'#kbCover-\' + id)') && kJ.includes('sharedRendered: true') && kJ.includes('sharedGhostVisible: true') && kJ.includes('sharedGhostStyle'), '打开详情应先量测封面再触发共享转场');
assert.ok(kJ.includes('detailFavorite()') && kJ.includes('detailEdit()') && kJ.includes('detailPreviewImage(e)') && kJ.includes('detailOpenAttachment(e)') && kJ.includes('onDetailClosed()'), '共享详情内容操作缺失');
assert.ok(!/openDetail\(e\)\s*\{[^}]*wx\.navigateTo/.test(kJ), '产品卡片 openDetail 不应再直接硬跳详情页');
assert.ok(kJ.includes('sharedContentVisible: true, sharedGhostVisible: false') && kJ.includes('sharedRendered: false'), '共享元素 ghost 应动画后交给内容接管并可在反向收回后卸载');
// 列表/入口动效覆盖
const listPages = ['projects/projects', 'customers/customers', 'knowledge/knowledge', 'reports/reports'];
for (const p of listPages) { const w = fs.readFileSync(path.join(MP, 'pages', p + '.wxml'), 'utf8'); const cfg = path.join(MP, 'pages', p + '.config.js'); const j = fs.readFileSync(path.join(MP, 'pages', p + '.js'), 'utf8') + (fs.existsSync(cfg) ? '\n' + fs.readFileSync(cfg, 'utf8') : ''); assert.ok(w.includes('pull-refresh') && w.includes('pull-spring') && w.includes('stagger-item'), p + ' 缺少下拉或交错动效'); assert.ok(j.includes('...pull.methods') && j.includes('playStagger'), p + ' 缺少动效 mixin/helper'); }
const homeW = fs.readFileSync(path.join(MP, 'pages/home/home.wxml'), 'utf8'); const myW = fs.readFileSync(path.join(MP, 'pages/my/my.wxml'), 'utf8');
assert.ok(homeW.includes('<fluid-panel') && myW.includes('<fluid-panel'), '首页/我的应使用流体形变面板');
assert.ok(homeW.includes('stagger-item') && myW.includes('stagger-item'), '首页/我的应接入交错入场');
assert.ok(myW.includes('hover-class="press-down"') && homeW.includes('hover-class="press-down"'), '入口卡片应接入按压回弹');
assert.ok(myW.includes('onDragStart') && myW.includes('onDragEnd'), '我的卡片应可拖拽排序');
// 确认所有 <button> 都有按压反馈，且所有 WXML 均没有 <br>
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }
let buttonCount = 0;
for (const f of walk(MP).filter((x) => x.endsWith('.wxml'))) { const s = fs.readFileSync(f, 'utf8'); assert.ok(!/<br\b/.test(s), path.relative(MP, f) + ' 含非法 <br>'); for (const m of s.matchAll(/<button\b([^>]*)>/g)) { buttonCount++; assert.ok(/hover-class="press-down"/.test(m[1]), path.relative(MP, f) + ' 的按钮缺少 press-down'); } }
// 今日照片：原生预览转场 + 保留详情页入口
const tJ = fs.readFileSync(path.join(MP, 'pages/today/today.js'), 'utf8') + '\n' + fs.readFileSync(path.join(MP, 'pages/today/today.config.js'), 'utf8'); const tW = fs.readFileSync(path.join(MP, 'pages/today/today.wxml'), 'utf8');
assert.ok(tJ.includes('previewPhoto(e)') && tJ.includes('ui.previewImages') && tW.includes('bindtap="previewPhoto"') && tW.includes('bindtap="viewPhoto"'), '今日照片应有点击原生放大转场且保留详情入口');
console.log(`M9 测试通过：产品卡片→详情共享元素转场、列表下拉/交错、首页/我的流体面板、拖拽排序、按压按钮（${buttonCount} 个）覆盖完成。`);
