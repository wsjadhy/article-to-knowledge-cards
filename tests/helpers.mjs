import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer, APP_ROOT } from '../tools/serve.mjs';

export const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export const BASE_URL = 'http://127.0.0.1:18765/';
export const TEST_ROOT = path.join(APP_ROOT, 'tests');

export async function ensureServer(port = 18765) {
  try {
    const server = await startServer({ port });
    return server;
  } catch (e) {
    if (String(e.code) === 'EADDRINUSE') return null;
    throw e;
  }
}

export async function launch({ headless = true, storageDir = null, fakeCamera = true } = {}) {
  const args = ['--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check'];
  if (fakeCamera) args.push('--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream');
  const opts = { executablePath: EDGE, headless, args };
  if (storageDir) {
    fs.mkdirSync(storageDir, { recursive: true });
    const context = await chromium.launchPersistentContext(storageDir, opts);
    return { context, browser: null };
  }
  const browser = await chromium.launch(opts);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' });
  return { context, browser };
}

export function tempDir(name = 'profile') {
  return fs.mkdtempSync(path.join(os.tmpdir(), `gongzuotai-${name}-`));
}

export function assert(cond, msg) {
  if (!cond) throw new Error('断言失败：' + msg);
}

export function eqActual(actual, expected, msg) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`断言失败：${msg}；期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
  }
}

export async function openApp(context, { clearDb = false } = {}) {
  const page = await context.newPage();
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  await page.goto(BASE_URL, { waitUntil: 'load' });
  await page.waitForSelector('#app .sidebar, #app .boot-screen, .boot-screen', { timeout: 15000 });
  if (clearDb) {
    await page.evaluate(() => new Promise((resolve) => {
      const req = indexedDB.deleteDatabase('gongzuotai_local_v1');
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    }));
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(300);
  }
  return page;
}

export async function screenshot(page, name) {
  const dir = path.join(TEST_ROOT, 'screens');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

export async function runTests(group, tests) {
  let pass = 0, fail = 0;
  const failures = [];
  for (const [name, fn] of tests) {
    const started = Date.now();
    try {
      await fn();
      pass++;
      console.log(`  PASS  ${name}  (${Date.now() - started}ms)`);
    } catch (e) {
      fail++;
      failures.push([name, e]);
      console.log(`  FAIL  ${name}  (${Date.now() - started}ms)\n        ${e.stack?.split('\n').slice(0, 4).join('\n        ')}`);
    }
  }
  console.log(`\n[${group}] 通过 ${pass}，失败 ${fail}`);
  if (fail) { process.exitCode = 1; throw new Error(`${group} 有 ${fail} 项失败`); }
  return { pass, fail };
}

export function writeReport(group, result, extra = {}) {
  const dir = path.join(TEST_ROOT, 'results');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, group + '.json'), JSON.stringify({ group, time: new Date().toISOString(), ...result, ...extra }, null, 2));
}
