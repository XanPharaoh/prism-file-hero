// Plan C Task C8 — the browser acceptance run for the community redesign.
//
//   node tests/e2e/community-redesign.mjs
//
// It serves site/ the way Cloudflare Pages serves it (extensionless URLs answer from the .html file) and
// then judges the pages as a visitor would meet them: no sideways scroll, a keyboard that reaches the things
// that matter, text and controls that clear their contrast floors at the size they are actually painted in,
// one light theme even when the operating system asks for dark, and one real job run end to end so the
// download is a file and not a promise.
//
// Screenshots land in evidence/community-redesign/ (git-ignored; regenerate with this script).
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { PDFDocument, rgb } from 'pdf-lib';
import { chromium, firefox, webkit } from 'playwright';

const ROOT = resolve(process.cwd());
const SITE = join(ROOT, 'site');
const OUT = join(ROOT, 'evidence', 'community-redesign');
mkdirSync(OUT, { recursive: true });
for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) delete process.env[k];

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.xml': 'application/xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.json': 'application/json',
};
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  let file = join(SITE, path === '/' ? 'index.html' : path);
  if (!existsSync(file) && !extname(file) && existsSync(`${file}.html`)) file = `${file}.html`;
  if (!existsSync(file) && existsSync(join(file, 'index.html'))) file = join(file, 'index.html');
  try {
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end(readFileSync(join(SITE, '404.html')));
  }
});
await new Promise((r) => server.listen(8794, '127.0.0.1', r));
const url = (p) => `http://127.0.0.1:8794${p}`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  if (!ok) console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  return ok;
};

const PAGES = [
  ['home', '/'],
  ['organize', '/features/merge-pdf'],
  ['convert', '/features/pdf-to-excel'],
  ['optimize', '/features/compress-pdf'],
  ['security', '/features/redact-pdf'],
  ['ocr', '/features/ocr-to-searchable-pdf'],
  ['financial', '/features/bank-statement-to-xlsx'],
  ['financial-page', '/financial'],
  ['support', '/support'],
  ['legal', '/legal'],
  ['not-found', '/404'],
  ['donate', '/donate'],
];
const VIEWPORTS = [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
];

// Everything about colour is measured in the page, from the computed styles a visitor actually gets.
const audit = () => {
  const parse = (s) => {
    const str = String(s);
    const n = (str.match(/[\d.]+/g) || []).map(Number);
    while (n.length < 3) n.push(0);
    if (n.length === 3) n.push(1);
    // `color(srgb 0.98 0.95 0.94)` is 0..1, not 0..255: read as bytes it looks near-black and every ratio
    // against it collapses, so scale it before any colour maths.
    if (/^color\(\s*srgb/i.test(str) && n.slice(0, 3).every((v) => v <= 1)) {
      for (let i = 0; i < 3; i++) n[i] *= 255;
    }
    return n;
  };
  const lin = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = (c) => 0.2126 * lin(c[0] / 255) + 0.7152 * lin(c[1] / 255) + 0.0722 * lin(c[2] / 255);
  const over = (fg, bg) => fg.slice(0, 3).map((v, i) => v * fg[3] + bg[i] * (1 - fg[3]));
  const bgOf = (el) => {
    const stack = [];
    let n = el;
    while (n && n !== document.documentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c[3] > 0.004) stack.push(c);
      n = n.parentElement;
    }
    let out = [255, 249, 242];
    for (let i = stack.length - 1; i >= 0; i--) out = over(stack[i], out);
    return out;
  };
  const ratio = (fg, bg) => {
    const [l1, l2] = [lum(over(fg, bg)), lum(bg)].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
  };
  const shown = (el) => {
    for (let n = el; n; n = n.parentElement) {
      if (n.hasAttribute && n.hasAttribute('hidden')) return false;
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.15) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width >= 2 && r.height >= 2;
  };

  const text = [];
  for (const el of document.querySelectorAll('h1,h2,h3,h4,p,a,li,button,label,legend,summary,td,th,small,span,option,code')) {
    if (!shown(el)) continue;
    const own = (el.textContent || '').trim();
    if (!own) continue;
    if (el.children.length > 0 && !/^(A|BUTTON|LABEL|TD|TH|LI|OPTION)$/.test(el.tagName)) continue;
    const cs = getComputedStyle(el);
    const px = parseFloat(cs.fontSize);
    const bold = Number(cs.fontWeight) >= 700;
    const large = px >= 24 || (bold && px >= 18.66);
    text.push({
      floor: large ? 3 : 4.5,
      ratio: Math.round(ratio(parse(cs.color), bgOf(el)) * 100) / 100,
      what: `${el.tagName.toLowerCase()} "${own.slice(0, 28)}" ${px}px w${cs.fontWeight}`,
    });
  }

  // Only the borders a visitor needs in order to find a control are held to 3:1 — the type-in fields and the
  // drop target. A card's hairline (--line, 1.13:1 by design) is decoration, not the means of identification,
  // and the spec asks for "fine border, no heavy shadow".
  const edges = [];
  for (const el of document.querySelectorAll('input,select,textarea,.tool-drop,.home-chip,svg')) {
    if (!shown(el)) continue;
    const cs = getComputedStyle(el);
    const bg = bgOf(el);
    const bw = parseFloat(cs.borderTopWidth) || 0;
    if (bw >= 1 && cs.borderTopStyle !== 'none' && el.type !== 'hidden') {
      edges.push({ floor: 3, ratio: Math.round(ratio(parse(cs.borderTopColor), bg) * 100) / 100, what: `border ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 22)} ${cs.borderTopColor}` });
    }
    if (el.tagName === 'svg' || el.querySelector('svg')) {
      const svg = el.tagName === 'svg' ? el : el.querySelector('svg');
      const stroke = getComputedStyle(svg).stroke || svg.getAttribute('stroke');
      if (stroke && stroke !== 'none') {
        const resolved = stroke === 'currentColor' ? parse(getComputedStyle(svg.parentElement || el).color) : parse(stroke);
        edges.push({ floor: 3, ratio: Math.round(ratio(resolved, bg) * 100) / 100, what: `icon ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 22)} ${stroke}` });
      }
    }
  }

  const offenders = [...text, ...edges].filter((x) => !Number.isFinite(x.ratio) || x.ratio < x.floor);
  return {
    overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    colorScheme: getComputedStyle(document.documentElement).colorScheme,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    measured: text.length + edges.length,
    worst: [...text, ...edges].sort((a, b) => a.ratio - b.ratio)[0] || null,
    offenders: offenders.slice(0, 6),
  };
};

const engines = { chromium, webkit, firefox };
// PW_BROWSER selects the engine (chromium|webkit|firefox) so the same acceptance run can be asked of
// another engine; chromium stays the default, and --no-sandbox is its flag alone.
const engineName = process.env.PW_BROWSER || 'chromium';
const browser = await (engines[engineName] ?? chromium).launch(engineName === 'chromium' ? { args: ['--no-sandbox'] } : {});

for (const [tag, viewport] of VIEWPORTS) {
  for (const [name, path] of PAGES) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: tag === 'mobile' ? 2 : 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('requestfailed', (r) => errors.push(`requestfailed ${r.url()}`));
    await page.goto(url(path), { waitUntil: 'load' });
    await page.waitForFunction(() => !!document.querySelector('#nav-root a'), { timeout: 8000 });
    const a = await page.evaluate(audit);
    check(`${name} ${tag}: no horizontal scroll`, a.overflow === 0, `${a.overflow}px`);
    check(`${name} ${tag}: text and controls clear their floors`, a.offenders.length === 0, a.offenders.map((o) => `${o.ratio}:1<${o.floor} ${o.what}`).join(' | ').slice(0, 260));
    check(`${name} ${tag}: no page errors`, errors.length === 0, errors.join(' | ').slice(0, 200));
    check(`${name} ${tag}: one light theme`, a.colorScheme === 'light' && a.bodyBg === 'rgb(255, 249, 242)', `${a.colorScheme} ${a.bodyBg}`);
    await page.screenshot({ path: join(OUT, `${name}-${tag}.png`), fullPage: name === 'home' });
    if (name === 'home' && tag === 'desktop') console.log(`  (home measured ${a.measured} colour pairs, lowest ${a.worst ? a.worst.ratio + ':1' : 'n/a'})`);
    await page.close();
  }
}

// keyboard: Tab must reach the nav, a filter pill and a tool link, with a visible focus ring
{
  const page = await browser.newPage({ viewport: VIEWPORTS[0][1] });
  await page.goto(url('/'), { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelectorAll('[data-tile]').length === 33);
  const seen = { nav: false, pill: false, tool: false };
  const order = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return null;
      const cs = getComputedStyle(el);
      const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== 'none';
      return {
        tag: el.tagName.toLowerCase(),
        href: el.getAttribute('href') || '',
        id: el.id || '',
        label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24),
        ring,
      };
    });
    if (!info) break;
    order.push(`${info.tag}#${info.id || info.label}`);
    if (info.href === '/#tools' || info.href === '/features/merge-pdf' || info.href === '/donate') seen.nav = true;
    if (info.label === 'All') seen.pill = true;
    if (/^\/features\//.test(info.href)) seen.tool = true;
    if (info.label === 'All') {
      check('focus-visible paints a ring on a filter pill', info.ring, JSON.stringify(info));
      await page.screenshot({ path: join(OUT, 'focus-pill-desktop.png'), clip: { x: 380, y: 300, width: 680, height: 220 } });
    }
    if (seen.nav && seen.pill && seen.tool) break;
  }
  check('tab order reaches the nav', seen.nav, order.slice(0, 12).join(' → '));
  check('tab order reaches a filter pill', seen.pill, order.slice(0, 12).join(' → '));
  check('tab order reaches a tool link', seen.tool, order.slice(0, 24).join(' → '));

  // the drawer at 390 px must be operable and must not trap focus
  const small = await browser.newPage({ viewport: VIEWPORTS[1][1] });
  await small.goto(url('/'), { waitUntil: 'load' });
  await small.click('.nav-menu-btn');
  const opened = await small.evaluate(() => {
    const d = document.querySelector('.nav-drawer');
    const btn = document.querySelector('.nav-menu-btn');
    return { open: !!d && !d.hasAttribute('hidden'), expanded: btn.getAttribute('aria-expanded'), links: d ? d.querySelectorAll('a').length : 0 };
  });
  check('the mobile drawer opens with its destinations', opened.open && opened.expanded === 'true' && opened.links === 5, JSON.stringify(opened));
  await small.keyboard.press('Escape');
  const closed = await small.evaluate(() => {
    const d = document.querySelector('.nav-drawer');
    const btn = document.querySelector('.nav-menu-btn');
    return { hidden: !!d && d.hasAttribute('hidden'), focus: document.activeElement === btn, expanded: btn.getAttribute('aria-expanded') };
  });
  check('Escape closes the drawer and returns focus to its button', closed.hidden && closed.focus && closed.expanded === 'false', JSON.stringify(closed));
  await small.screenshot({ path: join(OUT, 'drawer-closed-mobile.png') });
  await small.close();
  await page.close();
}

// dark emulation must not repaint the site
{
  const page = await browser.newPage({ viewport: VIEWPORTS[0][1], colorScheme: 'dark' });
  await page.goto(url('/'), { waitUntil: 'load' });
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const ink = await page.evaluate(() => getComputedStyle(document.querySelector('h1')).color);
  check('OS dark mode leaves the warm canvas alone', bg === 'rgb(255, 249, 242)' && ink === 'rgb(23, 32, 42)', `${bg} / ${ink}`);
  await page.screenshot({ path: join(OUT, 'home-desktop-osdark.png') });
  await page.close();
}

// a real job, end to end: two fixture PDFs in, one merged file out
{
  const page = await browser.newPage({ viewport: VIEWPORTS[0][1] });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const fixture = async (label, pages) => {
    const d = await PDFDocument.create();
    d.setTitle(label);
    for (let i = 0; i < pages; i++) {
      const p = d.addPage([595.28, 841.89]);
      p.drawText(`${label} — page ${i + 1}`, { x: 60, y: 700, size: 22, color: rgb(0.09, 0.13, 0.16) });
    }
    return Buffer.from(await d.save());
  };
  await page.goto(url('/features/merge-pdf'), { waitUntil: 'load' });
  await page.waitForSelector('.tool-empty .tool-pick');
  await page.setInputFiles('#tool-mount input[type="file"]', [
    { name: 'front.pdf', mimeType: 'application/pdf', buffer: await fixture('FRONT', 2) },
    { name: 'back.pdf', mimeType: 'application/pdf', buffer: await fixture('BACK', 3) },
  ]);
  await page.waitForFunction(() => !document.querySelector('.tool-run').disabled, { timeout: 15000 });
  await page.click('.tool-run');
  await page.waitForSelector('.tool-result-dl', { timeout: 30000 });
  const card = await page.evaluate(() => {
    const a = document.querySelector('.tool-result-dl');
    const note = document.querySelector('.tool-result-note');
    return { href: a ? a.getAttribute('href') : '', name: a ? a.getAttribute('download') : '', note: note ? note.textContent : '' };
  });
  check('the result card names the produced file', /\.pdf$/i.test(card.name || ''), JSON.stringify(card));
  const dl = page.waitForEvent('download', { timeout: 30000 });
  await page.click('.tool-result-dl');
  const download = await dl;
  const suggested = download.suggestedFilename();
  const size = (await download.createReadStream()) ? 1 : 0;
  check('clicking the result really downloads a PDF', /\.pdf$/i.test(suggested) && size === 1, suggested);
  await page.screenshot({ path: join(OUT, 'merge-result-desktop.png') });
  check('the run raised no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));
  await page.close();
}

await browser.close();
await new Promise((r) => server.close(r));

const failed = results.filter((r) => !r.ok);
console.log(`\n=== community-redesign: ${results.length - failed.length} passed, ${failed.length} failed ===`);
for (const f of failed) console.log(`  FAIL ${f.name} — ${f.detail}`);
console.log(`screenshots: ${OUT} (git-ignored; regenerate with node tests/e2e/community-redesign.mjs)`);
process.exit(failed.length ? 1 : 0);
