/* R3：列表交错入场性能：前 8 项轻量合成动画、无 scale/阴影动画、播完回收 will-change */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
const css = fs.readFileSync(path.join(MP, 'app.wxss'), 'utf8');
const stagger = require(path.join(MP, 'utils/stagger.js'));

const kf = css.match(/@keyframes staggerSpring\s*\{([\s\S]*?)\n\}/);
assert.ok(kf, '缺少 staggerSpring 关键帧');
const body = kf[1];
assert.ok(body.includes('translate3d(0, 16px, 0)') && body.includes('translate3d(0, 0, 0)'), '入场应使用轻量 translate3d');
assert.ok(!/scale\s*\(/.test(body), '交错入场关键帧不得缩放带圆角和阴影的复杂卡片');
assert.ok(!/box-shadow/.test(body) && !/filter\s*:/.test(body), '关键帧不得动画 box-shadow/filter');
assert.ok((body.match(/\d+%/g) || []).length === 2, '关键帧只应保留起止两帧，避免回弹造成的重复重绘');
assert.ok(css.includes('.stagger-item.stagger-on { animation: staggerSpring .36s cubic-bezier(.2,.8,.3,1) both; will-change: transform, opacity; }'), '动画应使用短时缓动并声明 will-change');
assert.ok(css.includes('.stagger-item:nth-child(n+9).stagger-on { animation: none; will-change: auto; }'), '长列表只应让前 8 项参与动画');
assert.ok(fs.readFileSync(path.join(MP, 'utils/stagger.js'), 'utf8').includes('_staggerResetTimer'), '需要清理定时器并移除 stagger-on 以回收合成层');

(async () => {
  const calls = []; const page = { data: { staggerOn: false }, setData(patch, cb) { calls.push({ ...patch }); Object.assign(this.data, patch); if (cb) cb(); } };
  stagger.playStagger(page, 10);
  await new Promise((r) => setTimeout(r, 35));
  assert.deepStrictEqual(calls[0], { staggerOn: true }, '首次播放不应先额外 setData(false)');
  await new Promise((r) => setTimeout(r, 450));
  assert.strictEqual(page.data.staggerOn, true, '动画播放中保持 stagger-on');
  await new Promise((r) => setTimeout(r, 450));
  assert.strictEqual(page.data.staggerOn, false, '约 0.8s 后必须移除 stagger-on，释放 will-change 合成层');
  assert.deepStrictEqual(calls[calls.length - 1], { staggerOn: false });
  assert.strictEqual(calls.length, 2, '首次播放只应触发 true → false 两次 setData');
  // 再次播放（先清旧定时器，避免清理定时器误关新动画）
  calls.length = 0; stagger.playStagger(page, 10);
  await new Promise((r) => setTimeout(r, 35));
  assert.deepStrictEqual(calls[0], { staggerOn: true });
  stagger.playStagger(page, 10); // staggerOn=true 时立即重播
  await new Promise((r) => setTimeout(r, 35));
  assert.ok(calls.some((c) => c.staggerOn === false) && page.data.staggerOn === true, '重播逻辑仍能先关后开');
  await new Promise((r) => setTimeout(r, 900));
  assert.strictEqual(page.data.staggerOn, false);
  console.log('R3 测试通过：交错入场只动画前 8 项的 translate3d/opacity，无 scale/阴影；动画结束自动回收 stagger-on 与 will-change 合成层。');
})().catch((e) => { console.error(e); process.exit(1); });
