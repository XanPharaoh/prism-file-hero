// Renders the brand from one source of truth: site/assets/img/brand/logo.png.
//
// Every favicon, PNG, the ICO, favicon.svg and og-image.png come from that file, so a mark change is a
// one-file edit and a run of this script — never a hunt through the generated binaries. Chromium does the
// rasterising because it is already the project's rendering engine and resamples the logo the way a tab will.
//
//   node scripts/build-brand-assets.mjs
//
// Writes into site/assets/img/brand/ (plus the root site/favicon.ico fallback).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = resolve(fileURLToPath(import.meta.url), '..');
const REPO = resolve(HERE, '..');
const SITE = join(REPO, 'site');
const BRAND = join(SITE, 'assets', 'img', 'brand');
const require = createRequire(join(REPO, 'package.json'));
for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) delete process.env[k];
const { chromium } = require('playwright');

const markHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<style>
  html,body{margin:0;width:100%;height:100%;background:#FFFFFF;}
  img{display:block;width:100%;height:100%;object-fit:contain;}
</style></head><body><img src="/assets/img/brand/logo.png" alt=""></body></html>`;

const card = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="/assets/fonts.css">
<style>
  :root{--bg:#FFF9F2;--surface:#FFFFFF;--ink:#17202A;--muted:#5E6B73;--line:#E7E1D8;--accent:#C43C2C;}
  *{box-sizing:border-box}
  html,body{margin:0;width:1200px;height:630px}
  body{background:var(--bg);color:var(--ink);font-family:'Outfit',system-ui,sans-serif;
       display:flex;align-items:center;gap:64px;padding:0 84px}
  .copy{flex:1 1 auto}
  .word{font-size:30px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin:0}
  h1{font-size:86px;font-weight:700;line-height:1.04;margin:18px 0 0;word-spacing:.06em}
  p{font-size:34px;line-height:1.35;color:var(--muted);margin:26px 0 0;max-width:22ch}
  ul{list-style:none;display:flex;gap:14px;margin:44px 0 0;padding:0}
  li{font-family:'Geist Mono',ui-monospace,monospace;font-size:21px;letter-spacing:.02em;
     border:1px solid var(--line);background:var(--surface);border-radius:9999px;padding:12px 22px;color:var(--ink)}
  .mark{width:364px;height:364px;object-fit:contain;background:#fff;border:1px solid var(--line);
        border-radius:56px;padding:22px;box-shadow:0 40px 90px -46px rgba(23,32,42,.45)}
</style></head>
<body>
  <div class="copy">
    <p class="word">Prism File Hero</p>
    <h1>Every PDF job,<br>free in your browser.</h1>
    <p>Thirty-six tools. No account, and your files stay on your device.</p>
    <ul><li>Merge</li><li>Compress</li><li>Redact</li><li>OCR</li></ul>
  </div>
  <img class="mark" src="/assets/img/brand/logo.png" alt="Prism File Hero logo">
</body></html>`;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon',
};
const VIRTUAL = {
  '/__brand__/mark.html': { type: TYPES['.html'], body: markHtml },
  '/__brand__/card.html': { type: TYPES['.html'], body: card },
};
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  const virtual = VIRTUAL[path];
  if (virtual) { res.writeHead(200, { 'content-type': virtual.type }); return res.end(virtual.body); }
  const file = join(SITE, normalize(path).replace(/^(\.\.[/\\])+/, ''));
  try {
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404).end('nope');
  }
});
await new Promise((r) => server.listen(8126, '127.0.0.1', r));
const at = (p) => `http://127.0.0.1:8126${p}`;

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ deviceScaleFactor: 1 });
const written = [];

/** Rasterise the mark HTML to an exact square PNG buffer. */
async function raster(src, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.goto(src, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    const img = document.querySelector('img');
    if (img && !img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; });
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
  });
  return page.screenshot();
}

const MARK = at('/__brand__/mark.html');
const targets = [
  ['favicon-16x16.png', 16],
  ['favicon-32x32.png', 32],
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
];
const buffers = new Map();
for (const [out, size] of targets) {
  const buf = await raster(MARK, size);
  buffers.set(size, buf);
  writeFileSync(join(BRAND, out), buf);
  written.push([out, `${size}×${size}`, `${buf.length} bytes`, 'logo.png']);
}

// ICO with PNG-compressed entries (Vista and every browser since accept them).
function ico(entries) {
  const head = Buffer.alloc(6 + 16 * entries.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(entries.length, 4);
  let offset = head.length;
  const parts = [];
  entries.forEach(([size, png], i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(size === 256 ? 0 : size, o);
    head.writeUInt8(size === 256 ? 0 : size, o + 1);
    head.writeUInt8(0, o + 2);
    head.writeUInt8(0, o + 3);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(png.length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += png.length;
    parts.push(png);
  });
  return Buffer.concat([head, ...parts]);
}
const ICO_SIZES = [16, 32, 48];
for (const size of ICO_SIZES) if (!buffers.has(size)) buffers.set(size, await raster(MARK, size));
const icoBuf = ico(ICO_SIZES.map((size) => [size, buffers.get(size)]));
writeFileSync(join(BRAND, 'favicon.ico'), icoBuf);
writeFileSync(join(SITE, 'favicon.ico'), icoBuf);
written.push(['favicon.ico', ICO_SIZES.map((s) => `${s}px`).join(' + '), `${icoBuf.length} bytes`, 'png entries']);

// Self-contained SVG wrapper so browsers that prefer SVG favicons still get the supplied artwork.
const svgPng = await raster(MARK, 256);
const svg = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-labelledby="t d">
  <title id="t">Prism File Hero favicon</title>
  <desc id="d">Three stacked document cards labelled PDF, EXCEL and WORD behind a bold PFH monogram.</desc>
  <image width="512" height="512" href="data:image/png;base64,${svgPng.toString('base64')}"/>
</svg>
`;
writeFileSync(join(BRAND, 'favicon.svg'), svg);
written.push(['favicon.svg', '256px embedded', `${Buffer.byteLength(svg)} bytes`, 'svg wrapper']);

await page.setViewportSize({ width: 1200, height: 630 });
await page.goto(at('/__brand__/card.html'), { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
const ogBuf = await page.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 630 } });
writeFileSync(join(BRAND, 'og-image.png'), ogBuf);
written.push(['og-image.png', '1200×630', `${ogBuf.length} bytes`, 'social card']);

await browser.close();
server.close();

const width = Math.max(...written.map((r) => r[0].length));
for (const [file, size, bytes, label] of written) console.log(`  ${file.padEnd(width)}  ${size.padEnd(14)}  ${bytes.padStart(11)}  ${label}`);
console.log(`\n${written.length} brand files rebuilt from site/assets/img/brand/logo.png`);
