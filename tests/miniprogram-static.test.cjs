/* 小程序静态检查：页面文件齐全、WXML 标签与事件处理函数、JSON/JS 语法、结构约束 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }
const all = walk(MP); const errors = [];
function err(msg) { errors.push(msg); }
const app = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
assert.strictEqual(app.resizable, true, 'app.json 需要启用 resizable 电脑大屏适配');
assert.ok(!app.pages.some((p) => /reading/i.test(p)), 'app.json 不应再包含阅读页面');
assert.ok(app.pages.length >= 20, '页面清单应包含所有模块及子页面');
for (const p of app.pages) for (const ext of ['.js', '.json', '.wxml', '.wxss']) if (!fs.existsSync(path.join(MP, p + ext))) err(`缺少页面文件：${p}${ext}`);
const allowedTags = new Set(['view', 'text', 'button', 'input', 'textarea', 'picker', 'scroll-view', 'image', 'block', 'label', 'checkbox', 'checkbox-group', 'switch', 'canvas', 'video', 'slider', 'slot', 'app-shell', 'fluid-panel', 'shared-detail', 'project-zoom', 'customer-zoom', 'report-zoom', 'settings-zoom', 'reports-zoom', 'today-zoom', 'attendance-zoom', 'page-surface', 'include']);
for (const file of all.filter((f) => f.endsWith('.wxml'))) {
  const src = fs.readFileSync(file, 'utf8');
  const js = file.replace(/\.wxml$/, '.js'); const configJs = js.replace(/\.js$/, '.config.js');
  const jsrc = (fs.existsSync(js) ? fs.readFileSync(js, 'utf8') : '') + (fs.existsSync(configJs) ? '\n' + fs.readFileSync(configJs, 'utf8') : '');
  // 检查标签合法、配对
  const clean = src.replace(/<!--[\s\S]*?-->/g, '');
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^<>]*?)?)(\/?)>/g; const stack = []; let m;
  while ((m = re.exec(clean))) {
    const closing = m[1] === '/', tag = m[2], self = m[4] === '/';
    if (!allowedTags.has(tag)) err(`${path.relative(MP, file)}: 非法或未注册的标签 <${tag}>`);
    if (closing) { if (!stack.length || stack[stack.length - 1].tag !== tag) { err(`${path.relative(MP, file)}: 闭合标签不匹配 </${tag}>`); break; } stack.pop(); }
    else if (!self) stack.push({ tag, index: m.index });
  }
  if (stack.length) err(`${path.relative(MP, file)}: 未闭合标签 ${stack.slice(-2).map((x) => x.tag).join(',')}`);
  if ((src.match(/\{\{/g) || []).length !== (src.match(/\}\}/g) || []).length) err(`${path.relative(MP, file)}: {{ }} 不成对`);
  for (const hm of src.matchAll(/\b(?:bind|catch|capture-bind|capture-catch):?([a-zA-Z]+)="([A-Za-z_$][\w$]*)"/g)) {
    const handler = hm[2];
    const directlyDefined = new RegExp('(^|\\n)\\s*(?:async\\s+)?' + handler + '\\s*\\(').test(jsrc);
    const fromPullMixin = jsrc.includes('...pull.methods') && ['onPullStart', 'onPullMove', 'onPullEnd', 'onPageScroll'].includes(handler);
    if (!directlyDefined && !fromPullMixin) err(`${path.relative(MP, file)}: 事件处理函数 ${handler} 未在 ${path.basename(js)} 中定义`);
  }
  // 阅读模块不得残留
  if (/\bread-|active="reading"|我的书架|读书笔记|readingPage|readingShelf/.test(src)) err(`${path.relative(MP, file)}: 仍有阅读模块残留`);
}
for (const file of all.filter((f) => f.endsWith('.wxss'))) {
  const src = fs.readFileSync(file, 'utf8'); const o = (src.match(/\{/g) || []).length; const c = (src.match(/\}/g) || []).length;
  if (o !== c) err(`${path.relative(MP, file)}: WXSS 花括号不成对 ${o}/${c}`);
}
for (const file of all.filter((f) => f.endsWith('.json'))) { try { JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { err(`${path.relative(MP, file)}: JSON 无效 ${e.message}`); } }
// 关键功能标记：这些关键字必须仍存在于小程序代码中
const corpus = all.filter((f) => /\.(js|wxml|json)$/.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const required = ['家用电梯施工日志', '井道防护及成品保护', '施工安装进度', '客户来源', '是否成交', '标准上班时间', '迟到', '早退', '现场拍照', '团队：', '地址：', '时间：', '完整备份', '从备份恢复', '载入示例数据', '清空所有数据', '自由设计', '拖元素主体', '照片位', '签名位', '分隔线', '导出 PDF', '手写签名', '上传签名图片', 'word', 'pdf', 'resizable'];
for (const key of required) if (!corpus.includes(key)) err(`关键功能标记缺失：${key}`);
assert.strictEqual(errors.length, 0, errors.join('\n'));
const pages = app.pages.length; const wxml = all.filter((f) => f.endsWith('.wxml')).length;
console.log(`小程序静态检查通过：${pages} 个页面、${wxml} 个 WXML、${all.length} 个文件；resizable=true；无阅读模块页面。`);
