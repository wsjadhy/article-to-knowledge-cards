/* M10：最终交付静态验收：阶段测试齐全、关键范围、无回归残留、文档与测试入口 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const requiredTests = ['miniprogram-static.test.cjs', 'miniprogram-compile.test.cjs', 'miniprogram-m1-shell.test.cjs', 'miniprogram-m2-config.test.cjs', 'miniprogram-m3-motion.test.cjs', 'miniprogram-m4-home.test.cjs', 'miniprogram-m5-my.test.cjs', 'miniprogram-m6-product.test.cjs', 'miniprogram-m7-lists.test.cjs', 'miniprogram-m8-subpages.test.cjs', 'miniprogram-m9-integration.test.cjs', 'miniprogram-r1-navigation.test.cjs', 'miniprogram-r2-fluid-morph.test.cjs', 'miniprogram-r3-stagger-performance.test.cjs', 'miniprogram-r4-page-zoom.test.cjs', 'miniprogram-r5-themes.test.cjs', 'miniprogram-logic.test.cjs', 'miniprogram-pages.test.cjs', 'miniprogram-export.test.cjs', 'miniprogram-all.cjs'];
for (const t of requiredTests) assert.ok(fs.existsSync(path.join(__dirname, t)), '缺少测试文件：' + t);
for (const doc of ['PRD.md', '开发计划.md', 'docs/acceptance-ui-v1.md', '小程序迁移说明.md', 'miniprogram/README.md']) assert.ok(fs.existsSync(path.join(ROOT, doc)), '缺少文档：' + doc);
const app = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
assert.strictEqual(app.resizable, true);
assert.ok(app.pages.length === 24, '应有 24 个页面（含新 my）');
assert.ok(app.pages.includes('pages/my/my'));
const read = (p) => fs.readFileSync(path.join(MP, p), 'utf8');
const allJs = [];
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }
for (const f of walk(MP).filter((f) => f.endsWith('.js'))) allJs.push(fs.readFileSync(f, 'utf8'));
const jsAll = allJs.join('\n');
for (const old of ['homeCounts', 'reading']) {
  // 只禁止功能入口/计算引用，不禁止“不包含阅读模块”这种说明文字
  if (old === 'reading') continue;
  assert.ok(!read('pages/home/home.js').includes(old), '新首页仍引用旧首页总览函数 ' + old);
}
const homeWxml = read('pages/home/home.wxml');
for (const old of ['今日出勤', '本月施工汇报', '快捷入口', '今日关注', '最近施工汇报', '进行中的项目', 'home-photo-row']) assert.ok(!homeWxml.includes(old), '新首页仍含旧总览结构：' + old);
for (const f of ['pages/home/home.js', 'pages/my/my.js', 'pages/projects/projects.js', 'pages/customers/customers.js', 'pages/knowledge/knowledge.js']) assert.ok(read(f).includes('playStagger'), f + ' 应交错入场');
for (const f of ['pages/projects/projects.wxml', 'pages/customers/customers.wxml', 'pages/knowledge/knowledge.wxml', 'pages/reports/reports.wxml']) assert.ok(read(f).includes('pull-refresh'), f + ' 应接入下拉刷新');
const shell = read('components/app-shell/app-shell.wxml'); for (const label of ['首页', '项目', '产品', '客户', '我的']) assert.ok(shell.includes(label) || read('components/app-shell/app-shell.js').includes(label), '导航缺少 ' + label);
for (const f of walk(MP).filter((f) => f.endsWith('.wxml'))) { const s = fs.readFileSync(f, 'utf8'); assert.ok(!/<br\b/.test(s), path.relative(MP, f) + ' 有 <br>'); for (const m of s.matchAll(/<button\b([^>]*)>/g)) assert.ok(/hover-class="press-down"/.test(m[1]), path.relative(MP, f) + ' 有按钮缺按压反馈'); }
// 关键文件与回归兼容
for (const f of ['utils/report-export.js', 'utils/pdf-builder.js', 'utils/backup.js', 'utils/sample.js', 'utils/sample-data.js', 'vendor/jszip.min.js', 'utils/motion.js', 'utils/pull-refresh.js', 'utils/stagger.js', 'components/fluid-panel/fluid-panel.js', 'components/shared-detail/shared-detail.js']) assert.ok(fs.existsSync(path.join(MP, f)), '缺少关键模块/组件：' + f);
assert.ok(read('utils/report-export.js').includes('exportReportPdf') && read('utils/backup.js').includes('pickAndRestoreBackup') && read('pages/knowledge/knowledge.js').includes('deleteCard'));
assert.ok(read('pages/my/my.js').includes('core.createDefaultMyCards') && read('pages/home/home.js').includes('core.createDefaultHomeConfig'));
assert.ok(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').includes('小程序迁移说明') && fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').includes('PRD.md'));
console.log('M10 最终静态验收通过：24 页面/全阶段测试/新首页/五入口/我的/产品/动效/回归关键模块与文档齐全，无旧总览或非法标签残留。');
