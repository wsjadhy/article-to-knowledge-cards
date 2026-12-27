/* 将多张 JPEG 页面打包为图片型 PDF（纯 JS，不依赖 DOM 或浏览器打印） */
'use strict';

function asciiBytes(text) {
  const s = String(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}
function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}
function pad10(n) { return String(n).padStart(10, '0'); }
/**
 * @param {{bytes:Uint8Array,width:number,height:number}[]} images
 * @param {{width?:number,height?:number}} [opts] PDF page size in points (default A4)
 * @returns {Uint8Array}
 */
function buildPdfFromJpegs(images, opts = {}) {
  if (!Array.isArray(images) || !images.length) throw new Error('没有可写入 PDF 的页面');
  const pw = Number(opts.width) || 595.28; const ph = Number(opts.height) || 841.89;
  const chunks = []; const offsets = {};
  let length = 0;
  const push = (data) => {
    const bytes = typeof data === 'string' ? asciiBytes(data) : data;
    chunks.push(bytes); length += bytes.length;
  };
  const addObject = (num, build) => {
    offsets[num] = length;
    push(`${num} 0 obj\n`);
    build();
    push('\nendobj\n');
  };

  const header = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]);
  push(header);

  addObject(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  const kids = images.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  addObject(2, () => push(`<< /Type /Pages /Count ${images.length} /Kids [${kids}] >>`));

  for (let i = 0; i < images.length; i++) {
    const image = images[i]; const pageNum = 3 + i * 3; const imageNum = pageNum + 1; const contentNum = pageNum + 2;
    addObject(pageNum, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${imageNum} 0 R >> >> /Contents ${contentNum} 0 R >>`));
    addObject(imageNum, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${Math.round(image.width)} /Height ${Math.round(image.height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>\nstream\n`);
      push(image.bytes);
      push('\nendstream');
    });
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    addObject(contentNum, () => {
      push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    });
  }

  const count = 2 + images.length * 3;
  const xrefStart = length;
  let xref = `xref\n0 ${count + 1}\n0000000000 65535 f \n`;
  for (let n = 1; n <= count; n++) xref += `${pad10(offsets[n])} 00000 n \n`;
  xref += `trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  push(xref);
  return concatBytes(chunks);
}
function toBase64(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]; const b = i + 1 < bytes.length ? bytes[i + 1] : 0; const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += chars[a >> 2] + chars[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? chars[c & 63] : '=';
  }
  return out;
}
module.exports = { buildPdfFromJpegs, asciiBytes, concatBytes, toBase64 };
