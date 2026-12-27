/* M3：动效数学、按压反馈、流体面板与下拉刷新基础件 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const motion = require(path.join(MP, 'utils/motion.js'));
const stagger = require(path.join(MP, 'utils/stagger.js'));
const pull = require(path.join(MP, 'utils/pull-refresh.js'));

// 纯函数
assert.strictEqual(motion.rubberBand(0, 140), 0);
let prev = 0; for (const raw of [30, 70, 120, 200, 400]) { const d = motion.rubberBand(raw, 140); assert.ok(d > prev && d < raw, '橡皮筋必须递减且小于原始位移'); assert.ok(d < 140, '不能超过极限'); prev = d; }
assert.ok(motion.rubberBand(200, 140) - motion.rubberBand(100, 140) < motion.rubberBand(100, 140) - motion.rubberBand(0, 140), '越往后越难拉');
const p0 = motion.pullMetrics(0); assert.strictEqual(p0.ready, false); assert.strictEqual(p0.rotate, 0);
const p35 = motion.pullMetrics(35, 70, 150); assert.ok(Math.abs(p35.progress - .5) < 1e-9); assert.strictEqual(p35.rotate, 90); assert.strictEqual(p35.ready, false);
const p70 = motion.pullMetrics(70, 70, 150); assert.strictEqual(p70.progress, 1); assert.strictEqual(p70.rotate, 180); assert.strictEqual(p70.ready, true); assert.ok(p70.distance > 0 && p70.distance < 70, '下拉距离应被阻尼');
assert.ok(motion.pullMetrics(1000, 70, 150).distance < 150, '下拉不会无限拉走');
assert.strictEqual(motion.staggerDelay(0), 0); assert.strictEqual(motion.staggerDelay(2, 45, 8), 90); assert.strictEqual(motion.staggerDelay(99, 45, 8), 360);
assert.deepStrictEqual(stagger.delays(10, 40, 8), [0, 40, 80, 120, 160, 200, 240, 280, 320, 320]);
const anchors = [0, .55, .92];
assert.strictEqual(motion.chooseAnchor(anchors, .6, 0), .55, '慢速停在最近锚点');
assert.strictEqual(motion.chooseAnchor(anchors, .6, -0.8), .92, '快速上滑到更展开锚点');
assert.strictEqual(motion.chooseAnchor(anchors, .6, 0.8), 0, '快速下滑到更低锚点');
assert.strictEqual(motion.chooseAnchor(anchors, .91, -0.8), .92, '上边界不越界');
assert.strictEqual(motion.chooseAnchor(anchors, .01, 0.8), 0);
assert.ok(motion.velocityFromSamples([{ y: 0, t: 0 }, { y: 30, t: 30 }, { y: 80, t: 100 }]) === 0.8);
assert.strictEqual(motion.velocityFromSamples([{ y: 0, t: 0 }]), 0);

// 组件与样式静态检查
for (const f of ['components/fluid-panel/fluid-panel.js', 'fluid-panel.json', 'fluid-panel.wxml', 'fluid-panel.wxss']) assert.ok(fs.existsSync(path.join(MP, 'components/fluid-panel', f.replace('components/fluid-panel/', ''))), '缺少 fluid-panel 文件 ' + f);
const fpJs = fs.readFileSync(path.join(MP, 'components/fluid-panel/fluid-panel.js'), 'utf8');
const fpWxml = fs.readFileSync(path.join(MP, 'components/fluid-panel/fluid-panel.wxml'), 'utf8');
for (const part of ['createSelectorQuery', 'boundingClientRect', 'scale(', 'border-radius', 'closerequest', 'onDragStart', 'onDragMove', 'onDragEnd', 'raw > 105 || velocity > 0.5', 'rubberBand']) assert.ok(fpJs.includes(part) || fpWxml.includes(part), '流体面板缺少关键实现：' + part);
assert.ok(fpWxml.includes('<slot></slot>') && fpWxml.includes('fp-mask') && fpWxml.includes('fp-handle') && fpWxml.includes('fp-sheet'));
const sdDir = path.join(MP, 'components/shared-detail');
for (const f of ['shared-detail.js', 'shared-detail.json', 'shared-detail.wxml', 'shared-detail.wxss']) assert.ok(fs.existsSync(path.join(sdDir, f)), '缺少 shared-detail 文件 ' + f);
const sdJs = fs.readFileSync(path.join(sdDir, 'shared-detail.js'), 'utf8');
const sdWxml = fs.readFileSync(path.join(sdDir, 'shared-detail.wxml'), 'utf8');
for (const part of ['windowWidth', 'ghostStyle', 'closerequest', 'transition: left .36s', 'imagePath']) assert.ok(sdJs.includes(part) || sdWxml.includes(part), '共享元素转场缺少关键实现：' + part);
assert.ok(sdWxml.includes('<slot></slot>') && sdWxml.includes('sd-ghost') && sdWxml.includes('sd-content'));
const appCss = fs.readFileSync(path.join(MP, 'app.wxss'), 'utf8');
for (const cls of ['.press-down', '.stagger-item', '.stagger-on', '@keyframes staggerSpring', '.pull-refresh', '.pull-spring']) assert.ok(appCss.includes(cls), '全局动效样式缺失：' + cls);
assert.ok(appCss.includes('scale(.96)'), '按压缩放必须为 0.96');
assert.ok(appCss.includes('inset') || appCss.includes('inset 0'), '按压缩放必须有内阴影');
// 所有按钮都接入按压缩放 hover-class
const { execSync } = require('child_process');
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }
for (const f of walk(MP).filter((x) => x.endsWith('.wxml'))) { const s = fs.readFileSync(f, 'utf8'); for (const m of s.matchAll(/<button\b([^>]*)>/g)) assert.ok(/hover-class="press-down"/.test(m[1]), path.relative(MP, f) + ' 有按钮未接入按压反馈'); }
assert.ok(appCss.includes('.stagger-item.stagger-on'), '交错入场需由 stagger-on 触发');

// 下拉刷新 mixin 流程测试
(async () => {
  const page = {
    data: { ...pull.data }, refreshed: 0,
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); },
    refresh() { this.refreshed++; },
  };
  for (const [k, fn] of Object.entries(pull.methods)) page[k] = fn.bind(page);
  page.onPageScroll({ scrollTop: 20 }); page.onPullStart({ touches: [{ clientX: 100, clientY: 100 }] }); page.onPullMove({ touches: [{ clientX: 100, clientY: 160 }] }); assert.strictEqual(page.refreshed, 0, '不在顶部不应下拉');
  page.onPageScroll({ scrollTop: 0 }); page.onPullStart({ touches: [{ clientX: 100, clientY: 100 }] }); page.onPullMove({ touches: [{ clientX: 100, clientY: 135 }] });
  assert.ok(page.data.pullDistance > 0 && page.data.pullRotate < 180, '下拉过程产生阻尼位移与旋转');
  page.onPullEnd(); assert.strictEqual(page.refreshed, 0, '未过阈值不刷新');
  page.onPullStart({ touches: [{ clientX: 100, clientY: 100 }] }); page.onPullMove({ touches: [{ clientX: 100, clientY: 171 }] });
  assert.ok(page.data.pullRotate >= 180, '过阈值时旋转角应达 180');
  page.onPullEnd(); assert.strictEqual(page.refreshed, 1, '过阈值触发刷新'); assert.strictEqual(page.data.refreshing, true);
  await new Promise((r) => setTimeout(r, 560)); assert.strictEqual(page.data.refreshing, false); assert.strictEqual(page.data.pullDistance, 0); assert.strictEqual(page.data.pullSpring, true);
  await new Promise((r) => setTimeout(r, 500)); assert.strictEqual(page.data.pullSpring, false);
  console.log('M3 测试通过：橡皮筋/速度吸附/交错延迟/下拉刷新数学与流程、按压反馈、流体面板基础件均已实现。');
})().catch((e) => { console.error(e); process.exit(1); });
