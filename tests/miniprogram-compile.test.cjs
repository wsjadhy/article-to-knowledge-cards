/* 使用微信开发者工具自带的官方编译器 wcc / wcsc 全量编译 WXML / WXSS */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
function findDevTools() {
  const candidates = [process.env.WECHAT_DEVTOOLS_PATH, 'C:/Program Files (x86)/Tencent/微信web开发者工具', 'C:/Program Files/Tencent/微信web开发者工具'].filter(Boolean);
  return candidates.find((p) => fs.existsSync(path.join(p, 'resources/app.asar.unpacked/node_modules/wcc-exec/wcc.exe')));
}
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }
const base = findDevTools();
if (!base) { console.log('未找到微信开发者工具，跳过官方 WXML/WXSS 编译器检查（其余测试仍可执行）。'); process.exit(0); }
const wcc = path.join(base, 'resources/app.asar.unpacked/node_modules/wcc-exec/wcc.exe');
const wcsc = path.join(base, 'resources/app.asar.unpacked/node_modules/wcc-exec/wcsc.exe');
function rel(file) { return path.relative(MP, file).split(path.sep).join('/'); }
const env = { ...process.env, ELECTRON_RUN_AS_NODE: undefined };
for (const key of Object.keys(env)) if (env[key] === undefined) delete env[key];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gongzuotai-wcc-'));
try {
  const wxmlFiles = ['app.json', ...walk(MP).filter((f) => f.endsWith('.wxml')).map(rel)];
  const wccOut = path.join(tmp, 'wxml.js');
  const r1 = spawnSync(wcc, ['-d', '-o', wccOut, ...wxmlFiles], { cwd: MP, encoding: 'utf8', maxBuffer: 40 * 1024 * 1024, env });
  if (r1.status !== 0) throw new Error('wcc 编译失败：\n' + (r1.error ? r1.error.stack : '') + '\n' + (r1.stderr || '') + '\n' + (r1.stdout || ''));
  assert.ok(fs.existsSync(wccOut) && fs.statSync(wccOut).size > 10000, 'wcc 应输出编译结果');

  const wxssFiles = ['app.wxss', ...walk(MP).filter((f) => f.endsWith('.wxss') && path.basename(f) !== 'app.wxss').map(rel)];
  // wcsc 的多文件模式只把第一个 root 文件当作产物；逐个 WXSS 文件编译，确保每个页面/组件样式都真正经过官方编译器。
  let wxssTotal = 0;
  for (let i = 0; i < wxssFiles.length; i++) {
    const wcscOut = path.join(tmp, `wxss-${i}.js`);
    const r2 = spawnSync(wcsc, ['-lc', '-o', wcscOut, wxssFiles[i]], { cwd: MP, encoding: 'utf8', maxBuffer: 40 * 1024 * 1024, env });
    if (r2.status !== 0) throw new Error(`wcsc 编译 ${wxssFiles[i]} 失败：\n` + (r2.error ? r2.error.stack : '') + '\n' + (r2.stderr || '') + '\n' + (r2.stdout || ''));
    assert.ok(fs.existsSync(wcscOut) && fs.statSync(wcscOut).size > 50, `wcsc 应输出 ${wxssFiles[i]} 的编译结果`);
    wxssTotal += fs.statSync(wcscOut).size;
  }
  console.log(`微信官方编译器通过：wcc 编译 ${wxmlFiles.length - 1} 个 WXML（含 app.json）→ ${fs.statSync(wccOut).size} bytes；wcsc 逐个编译 ${wxssFiles.length} 个 WXSS → 合计 ${wxssTotal} bytes。`);
} finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
