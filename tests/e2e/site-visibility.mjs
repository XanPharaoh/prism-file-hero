// The homepage gate: the task-first contract, measured in a real browser at both viewports.
//
//   node tests/e2e/site-visibility.mjs
//
// It serves site/ the way Cloudflare Pages serves it — an extensionless URL answers with the .html file —
// because the whole site now links extensionless. It checks what a visitor can see and do, not what the
// markup looks like: the 36 tiles, the search, the contrast of the type that carries them, and that every
// link the homepage hands out resolves to something.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';

for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) delete process.env[k];

const SITE = resolve(process.cwd(), 'site');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
  '.xml': 'application/xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent((request.url || '/').split('?')[0]);
    let file = join(SITE, pathname === '/' ? 'index.html' : pathname);
    // Pages serves /features/merge-pdf from features/merge-pdf.html; the local server must not be the
    // reason a link looks broken.
    if (!existsSync(file) && !extname(file) && existsSync(`${file}.html`)) file = `${file}.html`;
    if (!existsSync(file) && existsSync(join(file, 'index.html'))) file = join(file, 'index.html');
    response.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const port = server.address().port;
const url = (path) => `http://127.0.0.1:${port}${path}`;

const rgb = (value) => {
  const parts = String(value).match(/[\d.]+/g)?.map(Number) ?? [];
  while (parts.length < 3) parts.push(0);
  return parts;
};
const luminance = ([r, g, b]) => {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const over = (fg, bg) => {
  const a = rgb(fg).length > 3 ? rgb(fg)[3] : 1;
  return rgb(fg).slice(0, 3).map((v, i) => v * a + rgb(bg).slice(0, 3)[i] * (1 - a));
};
const contrast = (fg, bg) => {
  const a = luminance(over(fg, bg));
  const b = luminance(rgb(bg));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const VIEWPORTS = [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
];
const H1 = 'Every PDF tool you need. Free, in your browser.';
const checks = [];
const record = (name, ok, detail = '') => {
  checks.push({ name, ok, detail });
  if (!ok) console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
};

const browser = await chromium.launch();
try {
  for (const [tag, viewport] of VIEWPORTS) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('requestfailed', (r) => errors.push(`requestfailed ${r.url()}`));
    await page.goto(url('/'), { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelectorAll('[data-tile]').length > 0, { timeout: 5000 });

    record(`${tag}: no page errors`, errors.length === 0, errors.join(' | ').slice(0, 200));

    const state = await page.evaluate(() => {
      const hiddenUp = (el) => {
        for (let n = el; n; n = n.parentElement) {
          if (n.hasAttribute('hidden')) return true;
          const cs = getComputedStyle(n);
          if (cs.display === 'none' || cs.visibility === 'hidden') return true;
        }
        return false;
      };
      const tiles = [...document.querySelectorAll('[data-tile]')];
      const visible = tiles.filter((t) => !hiddenUp(t));
      const name = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
      const h2s = [...document.querySelectorAll('h2')].filter((h) => !hiddenUp(h));
      return {
        h1: name(document.querySelector('h1')),
        tileCount: tiles.length,
        visibleCount: visible.length,
        hrefs: visible.map((t) => t.getAttribute('href')),
        labels: visible.map((t) => name(t)),
        headings: h2s.map((h) => name(h)),
        offscreen: h2s.filter((h) => h.getBoundingClientRect().height < 4).length,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        colorScheme: getComputedStyle(document.documentElement).colorScheme,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        searchLabel: document.querySelector('#tool-search')?.getAttribute('aria-label') ?? '',
        imgCount: document.querySelectorAll('img').length,
        samples: (() => {
          const tile = visible[0];
          if (!tile) return null;
          const cs = getComputedStyle(tile);
          const chip = tile.querySelector('.home-chip');
          const tag = tile.querySelector('.home-tile-tag');
          return {
            tileBg: cs.backgroundColor,
            nameColor: getComputedStyle(tile.querySelector('.home-tile-name')).color,
            tagColor: tag ? getComputedStyle(tag).color : '',
            chipColor: chip ? getComputedStyle(chip).color : '',
            chipBg: chip ? getComputedStyle(chip).backgroundColor : '',
          };
        })(),
      };
    });

    record(`${tag}: h1 is the approved line`, state.h1 === H1, state.h1);
    record(`${tag}: all 36 tiles are on the page`, state.tileCount === 36, `found ${state.tileCount}`);
    record(`${tag}: all 36 tiles are visible`, state.visibleCount === 36, `visible ${state.visibleCount}`);
    record(`${tag}: every tile has an accessible name`, state.labels.every((l) => l.length > 3) && state.labels.length === 36);
    record(`${tag}: five chapters then the financial band`,
      ['Organize', 'Convert', 'Optimize', 'Security', 'OCR', 'Bank statements and ledgers'].every((h, i) => state.headings.indexOf(h) === i),
      state.headings.join(' / '));
    record(`${tag}: every heading is reachable`, state.offscreen === 0, `${state.offscreen} collapsed headings`);
    record(`${tag}: no horizontal overflow`, state.overflow <= 0, `${state.overflow}px`);
    record(`${tag}: one light theme, no colour-scheme switch`, state.colorScheme === 'light' && state.bodyBg === 'rgb(255, 249, 242)', `${state.colorScheme} / ${state.bodyBg}`);
    record(`${tag}: the search box is labelled`, state.searchLabel === 'Search PDF tools', state.searchLabel);
    record(`${tag}: the homepage loads no image`, state.imgCount === 0, `${state.imgCount} img elements`);

    if (state.samples) {
      const nameRatio = contrast(state.samples.nameColor, state.samples.tileBg);
      const tagRatio = contrast(state.samples.tagColor, state.samples.tileBg);
      const chipRatio = contrast(state.samples.chipColor, state.samples.chipBg);
      record(`${tag}: tile name contrast`, nameRatio >= 4.5, `${nameRatio.toFixed(2)}:1`);
      record(`${tag}: tile summary contrast`, tagRatio >= 4.5, `${tagRatio.toFixed(2)}:1`);
      record(`${tag}: icon chip contrast`, chipRatio >= 3, `${chipRatio.toFixed(2)}:1`);
    } else {
      record(`${tag}: tile samples readable`, false, 'no visible tile to sample');
    }

    // search: filter, empty, and clear
    await page.fill('#tool-search', 'excel');
    const excel = await page.evaluate(() => {
      const hiddenUp = (el) => {
        for (let n = el; n; n = n.parentElement) if (n.hasAttribute('hidden')) return true;
        return false;
      };
      const tiles = [...document.querySelectorAll('[data-tile]')].filter((t) => !hiddenUp(t));
      return {
        hrefs: tiles.map((t) => t.getAttribute('href')),
        allMatch: tiles.every((t) => (t.textContent || '').toLowerCase().includes('excel')),
      };
    });
    record(`${tag}: "excel" shows pdf-to-excel`, excel.hrefs.includes('/features/pdf-to-excel'), excel.hrefs.join(' '));
    record(`${tag}: "excel" shows only excel tiles`, excel.allMatch && excel.hrefs.length > 0);

    await page.fill('#tool-search', 'zzzz');
    const empty = await page.evaluate(() => {
      const hiddenUp = (el) => {
        for (let n = el; n; n = n.parentElement) if (n.hasAttribute('hidden')) return true;
        return false;
      };
      const msg = document.querySelector('#home-empty');
      return { shown: msg ? !hiddenUp(msg) : false, text: msg ? msg.textContent : '', live: document.querySelectorAll('[data-tile]').length && [...document.querySelectorAll('[data-tile]')].filter((t) => !hiddenUp(t)).length };
    });
    record(`${tag}: "zzzz" leaves nothing`, empty.live === 0, `${empty.live} tiles still visible`);
    record(`${tag}: "zzzz" says so in words`, empty.shown && empty.text === 'No tool matches “zzzz”.', empty.text);

    await page.fill('#tool-search', '<img src=x onerror=alert(1)>');
    const injection = await page.evaluate(() => ({
      imgs: document.querySelectorAll('img').length,
      text: document.querySelector('#home-empty')?.textContent ?? '',
    }));
    record(`${tag}: a markup query stays text`, injection.imgs === 0 && injection.text.includes('<img src=x'), `${injection.imgs} imgs / ${injection.text}`);

    await page.fill('#tool-search', '');
    const cleared = await page.evaluate(() => {
      const hiddenUp = (el) => {
        for (let n = el; n; n = n.parentElement) if (n.hasAttribute('hidden')) return true;
        return false;
      };
      return [...document.querySelectorAll('[data-tile]')].filter((t) => !hiddenUp(t)).length;
    });
    record(`${tag}: clearing brings all 36 back`, cleared === 36, `${cleared} visible`);

    // every link the homepage hands out resolves
    const hrefs = await page.evaluate(() => {
      const out = new Set();
      for (const a of document.querySelectorAll('main a[href], #nav-root a[href], #footer-root a[href]')) {
        const raw = a.getAttribute('href');
        if (!raw || raw.startsWith('#') || /^https?:|^mailto:/.test(raw)) continue;
        out.add(new URL(a.href, location.href).pathname);
      }
      return [...out];
    });
    record(`${tag}: the homepage hands out links to walk`, hrefs.length >= 40, `${hrefs.length} same-origin hrefs`);
    const broken = [];
    for (const path of hrefs) {
      const res = await page.request.get(url(path));
      if (res.status() !== 200) broken.push(`${path} → ${res.status()}`);
    }
    record(`${tag}: every homepage link resolves`, broken.length === 0, broken.join(', ').slice(0, 300));

    await page.close();
  }

  // the retired demo is gone: nothing on the homepage should be able to run a job in place any more
  const page = await browser.newPage({ viewport: VIEWPORTS[0][1] });
  await page.goto(url('/'), { waitUntil: 'load' });
  const gone = await page.evaluate(() => ({
    demo: !!document.querySelector('#demo-window'),
    input: !!document.querySelector('#pdf-input'),
    gsap: typeof window.gsap,
    text: document.body.textContent.replace(/\s+/g, ' '),
  }));
  record('the demo window is gone', !gone.demo && !gone.input, `demo=${gone.demo} input=${gone.input}`);
  record('the homepage loads no animation library', gone.gsap === 'undefined', `gsap typeof ${gone.gsap}`);
  record('no premium, doorway or sign-in copy',
    !['Premium', 'Explore all tools', 'Pricing', 'Upgrade', 'Sign in'].some((w) => gone.text.includes(w)));
  record('no AI claim', !/\bAI\b/.test(gone.text));

  // a real PDF still opens the working page it was promised to
  const fixture = await PDFDocument.create();
  fixture.addPage();
  const pdfBuffer = Buffer.from(await fixture.save());
  await page.goto(url('/features/merge-pdf'), { waitUntil: 'load' });
  await page.setInputFiles('#tool-mount input[type="file"]', { name: 'statement.pdf', mimeType: 'application/pdf', buffer: pdfBuffer }).catch(() => {});
  const toolState = await page.evaluate(() => {
    const mount = document.querySelector('#tool-mount');
    const r = mount?.getBoundingClientRect();
    return { hasMount: !!mount, top: r ? Math.round(r.top) : -1, files: (document.querySelector('#tool-mount input[type="file"]')?.files.length ?? -1) };
  });
  record('the tile destination keeps its uploader', toolState.hasMount && toolState.top >= 0, JSON.stringify(toolState));

  await page.goto(url('/financial'));
  record('the financial CTA opens the statement tool, extensionless',
    (await page.getByRole('link', { name: 'Start with the engine' }).getAttribute('href')) === '/features/bank-statement-to-xlsx');
  await page.close();
} finally {
  await browser.close();
  await new Promise((closed) => server.close(closed));
}

const failed = checks.filter((c) => !c.ok);
for (const c of checks.filter((x) => x.ok)) console.log(`pass ${c.name}`);
console.log(`\nsite visibility: ${checks.length - failed.length} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
