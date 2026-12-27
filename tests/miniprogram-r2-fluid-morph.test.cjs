/* R2：流体面板缩放/圆角过渡：非等比缩放时视觉圆角不压扁，起点/终点与实际卡片边界一致 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const motion = require(path.join(MP, 'utils/motion.js'));

const m = motion.morphMetrics({ left: 30, top: 100, width: 180, height: 90, radius: 20 }, { left: 10, top: 50, width: 360, height: 600, radius: 24 });
assert.ok(Math.abs(m.sx - .5) < 1e-9 && Math.abs(m.sy - .15) < 1e-9, '缩放必须由来源/目标矩形比例决定');
assert.strictEqual(m.dx, 20); assert.strictEqual(m.dy, 50, '位移必须指向卡片左上角');
assert.ok(Math.abs(m.radiusX * m.sx - 20) < 1e-9, '起点横向视觉圆角必须仍为卡片圆角');
assert.ok(Math.abs(m.radiusY * m.sy - 20) < 1e-9, '起点纵向视觉圆角必须仍为卡片圆角，不能被缩放压扁');
assert.ok(m.radiusX < m.radiusY, '非等比缩放需要椭圆补偿');
assert.ok(m.fromTransform.includes('translate3d(20px, 50px, 0)') && m.fromTransform.includes('scale(0.5, 0.15)'));
assert.ok(m.fromRadius.includes('px / ') && m.fromRadius.includes('px'), '起点圆角需输出 x / y 椭圆补偿');
const same = motion.morphMetrics({ left: 4, top: 6, width: 300, height: 400, radius: 24 }, { left: 4, top: 6, width: 300, height: 400 });
assert.strictEqual(same.dx, 0); assert.strictEqual(same.dy, 0); assert.strictEqual(same.sx, 1); assert.strictEqual(same.sy, 1); assert.ok(Math.abs(same.radiusX - 24) < 1e-9 && Math.abs(same.radiusY - 24) < 1e-9);
const tiny = motion.morphMetrics({ left: 0, top: 0, width: 1, height: 1, radius: 18 }, { left: 0, top: 0, width: 1000, height: 1000 }); assert.ok(tiny.sx >= .02 && tiny.sy >= .02 && Number.isFinite(tiny.radiusX) && Number.isFinite(tiny.radiusY), '极小来源不能产生 Infinity/NaN');

const fpJs = fs.readFileSync(path.join(MP, 'components/fluid-panel/fluid-panel.js'), 'utf8');
const fpCss = fs.readFileSync(path.join(MP, 'components/fluid-panel/fluid-panel.wxss'), 'utf8');
assert.ok(fpJs.includes('motion.morphMetrics(s, rect)') && fpJs.includes('m.fromTransform') && fpJs.includes('m.fromRadius'), '打开面板必须使用缩放/椭圆圆角补偿');
assert.ok(fpJs.includes('${f.fromTransform}') && fpJs.includes('${f.fromRadius}'), '收回面板必须从同一 morph 参数反向过渡');
assert.ok(fpJs.includes('translate3d') && !fpJs.includes('border-radius:${s.radius}px'), '旧版未补偿圆角的变换必须移除');
assert.ok(fpJs.includes('transition: transform .42s cubic-bezier(.2,.86,.24,1), border-radius .42s cubic-bezier(.2,.86,.24,1)'), '打开过渡必须同步缓动 scale 与圆角');
assert.ok(fpCss.includes('will-change: transform, border-radius') && fpCss.includes('backface-visibility: hidden') && fpCss.includes('transform-origin: top left') && fpCss.includes('overflow: hidden'), '面板需要 GPU 合成提示与正确变换原点/裁切');
assert.ok(fpCss.includes('.fp-scroll { transform: translateZ(0); }'), '滚动内容需独立合层，减少形变时的重绘抖动');

// 模拟真实打开：先让面板落在来源卡片矩形，再平滑过渡到目标，并验证圆角补偿样式实际写入
let cfg = null; let queryRect = { left: 10, top: 50, width: 360, height: 600 };
global.Component = (c) => { cfg = c; };
global.wx = { createSelectorQuery() { return { in() { return this; }, select() { return this; }, boundingClientRect(cb) { cb(queryRect); return this; }, exec() {} }; } };
delete require.cache[require.resolve(path.join(MP, 'components/fluid-panel/fluid-panel.js'))];
require(path.join(MP, 'components/fluid-panel/fluid-panel.js'));
const inst = { data: { rendered: true, source: { left: 30, top: 100, width: 180, height: 90, radius: 20 } }, styles: [], setData(p) { if (p.cardStyle) this.styles.push(p.cardStyle); Object.assign(this.data, p); }, triggerEvent() {} };
Object.assign(inst, cfg.methods); inst._token = 1; inst._measureAndOpen(1);
assert.ok(inst.styles[0].includes('translate3d(20px, 50px, 0) scale(0.5, 0.15)'), '首帧必须精确落在卡片矩形');
assert.ok(inst.styles[0].includes('border-radius:40px / 133.33333333333334px'), '首帧必须写入椭圆圆角补偿（20/0.5 与 20/0.15）');
(async () => {
  await new Promise((r) => setTimeout(r, 70));
  assert.ok(inst.styles.some((s) => s.includes('translate3d(0,0,0) scale(1,1)') && s.includes('transition: transform .42s cubic-bezier(.2,.86,.24,1), border-radius .42s cubic-bezier(.2,.86,.24,1)')), '第二帧应平滑过渡到完整面板');
  await new Promise((r) => setTimeout(r, 460));
  assert.strictEqual(inst.data.contentVisible, true); assert.strictEqual(inst._opened, true);
  console.log('R2 测试通过：流体面板以卡片边界为起点，scale 与椭圆圆角同步缓动到完整面板；收回复用同一 morph 参数。');
})().catch((e) => { console.error(e); process.exit(1); });
