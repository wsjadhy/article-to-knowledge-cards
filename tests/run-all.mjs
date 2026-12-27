// 运行全部阶段测试（按依赖顺序 0 → 9）。任一失败即返回非零退出码。
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const files = ['stage0.test.mjs', 'stage1.test.mjs', 'stage2.test.mjs', 'stage3.test.mjs', 'stage4.test.mjs', 'stage5.test.mjs', 'stage6.test.mjs', 'stage7.test.mjs', 'stage8.test.mjs', 'stage9.test.mjs', 'stage10.test.mjs'];
const started = Date.now();
const results = [];
for (const file of files) {
  const t0 = Date.now();
  console.log(`\n========== ${file} ==========`);
  const r = spawnSync(process.execPath, [path.join(dir, file)], { stdio: 'inherit', env: { ...process.env } });
  results.push({ file, code: r.status, ms: Date.now() - t0 });
  if (r.status !== 0) { console.error(`\n[run-all] ${file} 失败（exit ${r.status}），停止后续测试。`); break; }
}
const summary = { time: new Date().toISOString(), durationMs: Date.now() - started, results, passed: results.every((x) => x.code === 0), files: files.length };
const out = path.join(dir, 'results'); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'run-all-summary.json'), JSON.stringify(summary, null, 2));
console.log('\n========== 汇总 ==========');
for (const r of results) console.log(`${r.code === 0 ? 'PASS' : 'FAIL'}  ${r.file}  (${(r.ms / 1000).toFixed(1)}s)`);
if (!summary.passed) process.exit(1);
console.log(`\n全部 ${results.length} 个阶段测试文件通过，用时 ${(summary.durationMs / 1000).toFixed(1)}s`);
