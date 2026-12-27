#!/usr/bin/env node
/**
 * 公司工作台 · 模板转换服务（可选配套）
 * 将 Word(.docx) / PDF 转成逐页 JPEG，供微信小程序“上传 Word / PDF 当模板”使用。
 *
 * 启动：node tools/template-service/server.mjs
 * 环境变量：PORT（默认 18766）、HOST（默认 127.0.0.1）、EDGE_PATH（可选，指定 Edge/Chromium 路径）
 *
 * 生产环境请放在 HTTPS 反向代理之后，并在微信公众平台配置 uploadFile 合法域名。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');
const VENDOR = path.join(ROOT, 'vendor');
const PORT = Number(process.env.PORT) || 18766;
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY = 110 * 1024 * 1024;
const MAX_PAGES = 30;

function resolveBrowserPath() {
  const configured = (process.env.EDGE_PATH || '').trim().replace(/^"|"$/g, '');
  const candidates = [];
  if (configured) candidates.push(path.resolve(configured));
  const env = process.env;
  if (process.platform === 'win32') {
    for (const root of [env['ProgramFiles(x86)'], env.ProgramFiles, env.ProgramW6432]) {
      if (root) candidates.push(path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    }
    if (env.LOCALAPPDATA) candidates.push(path.join(env.LOCALAPPDATA, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    try {
      const output = execFileSync('where.exe', ['msedge.exe'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
      output.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).forEach((p) => candidates.push(p));
    } catch {}
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    for (const bin of ['microsoft-edge', 'microsoft-edge-stable', 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
      try {
        const output = execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
        output.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).forEach((p) => candidates.push(p));
      } catch {}
    }
  }
  const found = candidates.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  if (!found) throw new Error('没有找到 Edge/Chrome，请设置 EDGE_PATH 环境变量。');
  return found;
}

const BROWSER_PATH = resolveBrowserPath();
const MIME = { '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const VENDOR_FILES = new Set(['pdf.min.js', 'pdf.worker.min.js', 'jszip.min.js', 'docx-preview.min.js', 'html2canvas.min.js']);

let browserPromise = null;
let queue = Promise.resolve();
function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({ executablePath: BROWSER_PATH, headless: true, args: ['--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--font-render-hinting=none'] });
  }
  return browserPromise;
}
function enqueue(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}
function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': MIME['.json'], 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let total = 0;
    req.on('data', (chunk) => { total += chunk.length; if (total > MAX_BODY) { reject(Object.assign(new Error('文件太大（上限约 80MB）'), { statusCode: 413 })); req.destroy(); return; } chunks.push(chunk); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function parseMultipartFile(req, body, fallbackName) {
  const ct = String(req.headers['content-type'] || '');
  const match = ct.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!match) throw Object.assign(new Error('请求不是 multipart/form-data'), { statusCode: 400 });
  const boundary = '--' + (match[1] || match[2]).trim();
  const boundaryBuf = Buffer.from(boundary);
  const startBoundary = body.indexOf(boundaryBuf); if (startBoundary < 0) throw new Error('multipart 内容格式不正确');
  const headerStart = startBoundary + boundaryBuf.length;
  const headerEnd = body.indexOf(Buffer.from('\r\n\r\n'), headerStart); if (headerEnd < 0) throw new Error('multipart 缺少 header');
  const headers = body.slice(headerStart, headerEnd).toString('utf8');
  let fileStart = headerEnd + 4;
  if (body.slice(fileStart, fileStart + 2).toString() === '\r\n') fileStart += 2;
  const endBoundary = body.indexOf(Buffer.from('\r\n' + boundary), fileStart); if (endBoundary < 0) throw new Error('multipart 缺少结束边界');
  const filenameInPart = (headers.match(/filename="([^"]*)"/i) || [])[1];
  const filename = fallbackName || filenameInPart || 'template.pdf';
  return { buffer: body.slice(fileStart, endBoundary), filename: path.basename(filename) };
}

async function convertPdf(page, base64, filename, base) {
  await page.goto(`${base}/blank`, { waitUntil: 'load' });
  await page.addScriptTag({ url: `${base}/vendor/pdf.min.js` });
  return await page.evaluate(async ({ base64, workerUrl, maxPages }) => {
    const raw = atob(base64); const data = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
    const pdf = await window.pdfjsLib.getDocument({ data }).promise;
    if (pdf.numPages > maxPages) throw new Error(`文档有 ${pdf.numPages} 页，超过 ${maxPages} 页上限，请拆分后再导入`);
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(viewport.width)); canvas.height = Math.max(1, Math.round(viewport.height));
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      pages.push(canvas.toDataURL('image/jpeg', 0.86));
    }
    return { pages, total: pdf.numPages };
  }, { base64, workerUrl: `${base}/vendor/pdf.worker.min.js`, maxPages: MAX_PAGES });
}
async function convertDocx(page, base64, filename, base) {
  await page.goto(`${base}/blank`, { waitUntil: 'load' });
  await page.addScriptTag({ url: `${base}/vendor/jszip.min.js` });
  await page.addScriptTag({ url: `${base}/vendor/docx-preview.min.js` });
  await page.addScriptTag({ url: `${base}/vendor/html2canvas.min.js` });
  return await page.evaluate(async ({ base64, filename, maxPages }) => {
    const raw = atob(base64); const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const file = new File([bytes], filename, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const host = document.getElementById('host'); host.innerHTML = '';
    await window.docx.renderAsync(file, host, null, { inWrapper: true, ignoreWidth: false, ignoreHeight: false, breakPages: true });
    await new Promise((resolve) => setTimeout(resolve, 350));
    let sections = Array.from(host.querySelectorAll('.docx-wrapper > section.docx'));
    if (!sections.length) sections = Array.from(host.querySelectorAll('section.docx'));
    if (!sections.length) sections = [host];
    if (sections.length > maxPages) throw new Error(`文档有 ${sections.length} 页，超过 ${maxPages} 页上限，请拆分后再导入`);
    const pages = [];
    for (const section of sections) {
      const canvas = await window.html2canvas(section, { scale: 1.25, backgroundColor: '#ffffff', useCORS: true, logging: false });
      pages.push(canvas.toDataURL('image/jpeg', 0.86));
    }
    return { pages, total: sections.length };
  }, { base64, filename, maxPages: MAX_PAGES });
}

async function convert(fileBuffer, filename) {
  const ext = path.extname(filename).toLowerCase();
  if (!['.pdf', '.docx'].includes(ext)) throw Object.assign(new Error('只支持 .pdf 或 .docx 文件'), { statusCode: 415 });
  let page = null;
  try {
    const browser = await getBrowser();
    page = await browser.newPage();
    page.setDefaultTimeout(120000);
    const base = `http://127.0.0.1:${PORT}`;
    const base64 = fileBuffer.toString('base64');
    const result = ext === '.pdf' ? await convertPdf(page, base64, filename, base) : await convertDocx(page, base64, filename, base);
    result.pages = result.pages.map((dataUrl) => ({ image: dataUrl }));
    return result;
  } finally {
    if (page) { try { await page.close(); } catch {} }
  }
}

const BLANK_HTML = '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}#host{width:794px;margin:0 auto;background:#fff}</style></head><body><div id="host"></div></body></html>';

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { ok: true, service: 'gongzuotai-template', browser: BROWSER_PATH, maxPages: MAX_PAGES });
    if (req.method === 'GET' && url.pathname === '/blank') { res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' }); return res.end(BLANK_HTML); }
    if (req.method === 'GET' && url.pathname.startsWith('/vendor/')) {
      const name = url.pathname.slice('/vendor/'.length);
      if (!VENDOR_FILES.has(name)) return json(res, 404, { ok: false, error: 'not found' });
      const filePath = path.join(VENDOR, name); const content = fs.readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': MIME['.js'], 'Content-Length': content.length, 'Cache-Control': 'public, max-age=3600' }); return res.end(content);
    }
    if (req.method === 'POST' && url.pathname === '/convert') {
      const body = await readBody(req);
      const file = parseMultipartFile(req, body, url.searchParams.get('filename') || '');
      const ext = path.extname(file.filename).toLowerCase();
      if (!['.pdf', '.docx'].includes(ext)) return json(res, 415, { ok: false, error: '只支持 .pdf 或 .docx 文件' });
      const started = Date.now();
      try {
        const result = await enqueue(() => convert(file.buffer, file.filename));
        console.log(`[convert] ${file.filename} ${(file.buffer.length / 1024 / 1024).toFixed(1)}MB -> ${result.pages.length} 页，${Date.now() - started}ms`);
        return json(res, 200, { ok: true, pages: result.pages, total: result.total, filename: file.filename });
      } catch (err) {
        console.error('[convert-error]', err.message);
        const status = err.message.includes('页上限') ? 413 : 500;
        return json(res, status, { ok: false, error: err.message || '转换失败' });
      }
    }
    return json(res, 404, { ok: false, error: 'not found' });
  } catch (err) {
    console.error('[request-error]', err);
    try { return json(res, err.statusCode || 500, { ok: false, error: err.message || '请求失败' }); } catch {}
  }
});

server.listen(PORT, HOST, () => {
  console.log(`公司工作台模板转换服务已启动：http://127.0.0.1:${PORT}`);
  console.log(`浏览器：${BROWSER_PATH}`);
  console.log('健康检查：GET /health；转换接口：POST /convert（multipart 字段 file）');
});
process.on('SIGINT', async () => { try { const b = await browserPromise; if (b) await b.close(); } catch {} process.exit(0); });
process.on('SIGTERM', async () => { try { const b = await browserPromise; if (b) await b.close(); } catch {} process.exit(0); });
