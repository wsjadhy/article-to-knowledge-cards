/* 运行全部小程序自动化测试；任何一项失败即返回非 0。外部程序（wcc/wcsc/Edge）需要相应执行权限。 */
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');
const tests = [
  'miniprogram-static.test.cjs', 'miniprogram-compile.test.cjs', 'miniprogram-m1-shell.test.cjs', 'miniprogram-m2-config.test.cjs',
  'miniprogram-m3-motion.test.cjs', 'miniprogram-m4-home.test.cjs', 'miniprogram-m5-my.test.cjs', 'miniprogram-m6-product.test.cjs',
  'miniprogram-m7-lists.test.cjs', 'miniprogram-m8-subpages.test.cjs', 'miniprogram-m9-integration.test.cjs',
  'miniprogram-r1-navigation.test.cjs', 'miniprogram-r2-fluid-morph.test.cjs', 'miniprogram-r3-stagger-performance.test.cjs', 'miniprogram-r4-page-zoom.test.cjs', 'miniprogram-r5-themes.test.cjs',
  'miniprogram-logic.test.cjs', 'miniprogram-pages.test.cjs', 'miniprogram-export.test.cjs', 'miniprogram-m10-final.test.cjs',
];
let failed = 0;
for (const t of tests) {
  console.log('\n=== ' + t + ' ===');
  const r = spawnSync(process.execPath, [path.join(__dirname, t)], { stdio: 'inherit', cwd: path.resolve(__dirname, '..') });
  if (r.status !== 0) { failed++; console.error('FAILED: ' + t + ' (exit ' + r.status + ')'); }
}
console.log(`\n小程序测试汇总：${tests.length - failed}/${tests.length} 个测试文件通过。`);
process.exit(failed ? 1 : 0);
