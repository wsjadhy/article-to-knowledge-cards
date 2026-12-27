import fs from 'node:fs';
import path from 'node:path';
import { ensureServer, launch, tempDir, assert, runTests, writeReport, BASE_URL } from './helpers.mjs';

const server = await ensureServer();
const profile = tempDir('stage0');

async function vendorCheck() {
  const { context, browser } = await launch({ storageDir: profile });
  try {
    const page = await context.newPage();
    await page.goto(BASE_URL + 'tests/fixtures/vendor-check.html', { waitUntil: 'load' });
    const info = await page.evaluate(async () => {
      const out = {
        JSZip: typeof JSZip,
        html2canvas: typeof html2canvas,
        pdfjsLib: typeof pdfjsLib,
        pdfVersion: typeof pdfjsLib !== 'undefined' ? pdfjsLib.version : null,
        docx: typeof docx,
        renderAsync: typeof docx?.renderAsync,
        secure: window.isSecureContext,
        idb: typeof indexedDB !== 'undefined',
      };
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        out.camera = stream.getVideoTracks().length > 0;
        const track = stream.getVideoTracks()[0];
        out.cameraLabel = track.label;
        stream.getTracks().forEach((t) => t.stop());
      } catch (e) { out.cameraError = String(e); }
      return out;
    });
    assert(info.JSZip === 'object' || info.JSZip === 'function', 'JSZip 已加载');
    assert(info.html2canvas === 'function', 'html2canvas 已加载');
    assert(info.pdfjsLib === 'object' && info.pdfVersion === '3.11.174', 'pdfjs-dist 已加载');
    assert(info.docx === 'object' && info.renderAsync === 'function', 'docx-preview 已加载');
    assert(info.secure === true, 'http://127.0.0.1 是安全上下文');
    assert(info.camera === true, '模拟摄像头可获取视频流: ' + JSON.stringify(info));
    return info;
  } finally { await context.close(); if (browser) await browser.close(); }
}

async function persistenceCheck() {
  {
    const { context, browser } = await launch({ storageDir: profile });
    try {
      const page = await context.newPage();
      await page.goto(BASE_URL + 'tests/fixtures/vendor-check.html');
      await page.evaluate(() => new Promise((resolve, reject) => {
        const req = indexedDB.open('stage0_probe', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onsuccess = () => {
          const tx = req.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ ok: true, at: 'persisted' }, 'probe');
          tx.oncomplete = () => { req.result.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }));
    } finally { await context.close(); if (browser) await browser.close(); }
  }
  {
    const { context, browser } = await launch({ storageDir: profile });
    try {
      const page = await context.newPage();
      await page.goto(BASE_URL + 'tests/fixtures/vendor-check.html');
      const val = await page.evaluate(() => new Promise((resolve, reject) => {
        const req = indexedDB.open('stage0_probe', 1);
        req.onsuccess = () => {
          const get = req.result.transaction('kv', 'readonly').objectStore('kv').get('probe');
          get.onsuccess = () => { req.result.close(); resolve(get.result); };
          get.onerror = () => reject(get.error);
        };
        req.onerror = () => reject(req.error);
      }));
      assert(val && val.ok === true, '关闭浏览器后 IndexedDB 数据应保留');
    } finally { await context.close(); if (browser) await browser.close(); }
  }
}

let vendorInfo = null;
await runTests('阶段 0 · 技术验证', [
  ['离线依赖与模拟摄像头可用', async () => { vendorInfo = await vendorCheck(); }],
  ['固定本机入口下 IndexedDB 关闭重开后保留', persistenceCheck],
]);
writeReport('stage0', { pass: 2, fail: 0 }, { vendorInfo });
if (server) server.close();
