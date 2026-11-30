#!/usr/bin/env node
/**
 * REAL-BROWSER feature audit for Prism File Hero.
 * Proves whether the UI actually DELIVERS features (uploads, runs, downloads), not just boots.
 * Boots the assembled ./deploy artifact with wrangler pages dev, drives it with Playwright,
 * captures browser DOWNLOADS and verifies their bytes with pdfinfo/pdftotext, synthesises
 * drag-and-drop, tests the landing-page handoff, premium gating as a signed-out visitor,
 * deep-link+refresh, console/page errors, and pdf.js standard-14 (Helvetica) rendering
 * measured as pixel coverage in the browser. Also reads usage_logs feature_type=ai before/after.
 *
 * Copy of the harness shape from scripts/release-artifact-check.mjs (worker-origin re-point).
 */
import { chromium } from 'playwright';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, execSync } from 'node:child_process';

// The published artifact stopped carrying /app on 2026-11-30 (production is the marketing design
// alone), so this audit runs against the dev server:
//   vite --port 5173 &  PRISM_APP_URL=http://127.0.0.1:5173 node scripts/feature-audit/ui-feature-audit.mjs
const EXTERNAL = process.env.PRISM_APP_URL || '';
const PORT = Number(process.env.PAGES_PORT || 8790);
const PAGES = EXTERNAL || `http://127.0.0.1:${PORT}`;
const LOCAL_WORKER = 'http://127.0.0.1:8787';
const PROD_WORKER_RE = /prism-worker\.prismfilehero\.workers\.dev/;
const EV = 'evidence/features/ui';
mkdirSync(EV, { recursive: true });

const FIXTURE_A = 'tests/fixtures/statements/Test.pdf';               // 4 pages
const FIXTURE_B = 'public/sample-bank-statement.pdf';                  // 8 pages -> merge = 12
const b64 = (p) => readFileSync(p).toString('base64');
const FILES = [
  { name: 'Test.pdf', b64: b64(FIXTURE_A) },
  { name: 'sample-bank-statement.pdf', b64: b64(FIXTURE_B) },
];

// ---- build a text-only Helvetica (standard-14) PDF: ground truth for the render test ----
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([420, 300]);
  page.drawText('HELLO PRISM 12345', { x: 30, y: 200, size: 34, font, color: rgb(0, 0, 0) });
  page.drawText('Helvetica standard font metrics render check', { x: 30, y: 130, size: 14, font, color: rgb(0, 0, 0) });
  writeFileSync(join(EV, 'helvetica-text.pdf'), await doc.save());
}
const HELV = { name: 'helvetica-text.pdf', b64: b64(join(EV, 'helvetica-text.pdf')) };

// ---- local ground-truth ink for the same Helvetica page (pdftoppm cannot be fooled) ----
function rasterInk(path) {
  const txt = execSync(`pdftotext ${path} - 2>/dev/null`).toString();
  const info = execSync(`pdfinfo ${path} 2>/dev/null`).toString();
  const pages = /Pages:\s+(\d+)/.exec(info)?.[1] ?? '?';
  const tmp = join(EV, 'helv_ground');
  try { execSync(`rm -f ${tmp}*.pgm && pdftoppm -gray -r 60 -singlefile ${path} ${tmp} 2>/dev/null`); } catch {}
  const pgm = `${tmp}.pgm`;
  let ink = -1;
  if (existsSync(pgm)) {
    const buf = readFileSync(pgm);
    // P5 binary PGM: header ends after 3 whitespace-delimited tokens + maxval line
    let i = 0, token = 0; const skip = () => { while (i < buf.length && !/\s/.test(String.fromCharCode(buf[i]))) i++; while (i < buf.length && /\s/.test(String.fromCharCode(buf[i]))) i++; };
    skip(); // magic
    // width, height, maxval
    const readNum = () => { while (i < buf.length && /\s/.test(String.fromCharCode(buf[i]))) i++; let s = ''; while (i < buf.length && !/\s/.test(String.fromCharCode(buf[i]))) { s += String.fromCharCode(buf[i]); i++; } return parseInt(s, 10); };
    i += 2; skip(); // P5
    const w = readNum(), h = readNum(), mv = readNum(); void w; void h; void mv;
    let dark = 0, tot = 0;
    for (; i < buf.length; i++) { tot++; if (buf[i] < 128) dark++; }
    ink = tot ? +(dark / tot * 100).toFixed(2) : 0;
    execSync(`rm -f ${pgm}`);
  }
  return { textChars: txt.trim().length, textHasHello: /HELLO PRISM/.test(txt.replace(/\s+/g, ' ')), pages, inkPct: ink };
}
const helvGround = rasterInk(join(EV, 'helvetica-text.pdf'));

// ---- signed-out free-tool guest page limits (must allow >=1 operation) ----
function pdfPages(path) { try { return /Pages:\s+(\d+)/.exec(execSync(`pdfinfo ${path} 2>/dev/null`).toString())?.[1] ?? '?'; } catch { return 'ERR'; } }

// ---- worker-origin AI usage counts via local PostgREST ----
async function aiUsage() {
  try {
    const tok = JSON.parse(readFileSync('.localdev/tokens.json', 'utf8')).service_role;
    const r = await fetch('http://127.0.0.1:54321/rest/v1/usage_logs?feature_type=eq.ai&select=id', {
      headers: { apikey: tok, Authorization: `Bearer ${tok}`, Prefer: 'count=exact', Range: '0-0' },
    });
    const cr = r.headers.get('content-range') || '';
    return { status: r.status, total: cr.split('/')[1] ?? (await r.text().then((t) => (JSON.parse(t) || []).length + '')) };
  } catch (e) { return { status: 'ERR', total: String(e).slice(0, 40) }; }
}
const aiBefore = await aiUsage();

// ================= start the Pages runtime over the artifact =================
const server = EXTERNAL ? null : spawn('npx', ['--yes', 'wrangler', 'pages', 'dev', 'deploy', '--port', String(PORT), '--ip', '127.0.0.1'], {
  cwd: process.cwd(), stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
const stop = () => { try { server?.kill('SIGTERM'); } catch {} };
process.on('exit', stop);
process.on('SIGINT', () => { stop(); process.exit(130); });
{ let up = false; for (let i = 0; i < 90; i++) { await new Promise((r) => setTimeout(r, 1000)); try { const r = await fetch(`${PAGES}/app/`, { redirect: 'manual' }); if (r.status < 500) { up = true; break; } } catch {} } if (!up) { console.error('FATAL Pages did not come up'); stop(); process.exit(2); } }
console.log(`Pages runtime on ${PAGES}\n`);

// ================= browser + measurement plumbing =================
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1040 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = { pageerror: [], consoleError: [], stdFontWarn: [], workerBlocked: 0, net4xx: [] };
page.on('pageerror', (e) => errors.pageerror.push(String(e).slice(0, 200)));
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errors.consoleError.push(t.slice(0, 200)); if (/standardFontDataUrl/i.test(t)) errors.stdFontWarn.push(t.slice(0, 160)); });
page.on('request', (r) => { if (PROD_WORKER_RE.test(r.url())) errors.workerBlocked++; });
await page.route(PROD_WORKER_RE, async (route) => { const u = new URL(route.request().url()); try { await route.fulfill({ response: await route.fetch({ url: `${LOCAL_WORKER}${u.pathname}${u.search}` }) }); } catch { await route.abort(); } });
page.on('response', (r) => { if (r.status() >= 400 && /\.(js|css|mjs|png|svg|webmanifest)$/.test(r.url())) errors.net4xx.push(`${r.status()} ${r.url().split('/').slice(-1)}`); });

const rows = [];
const rec = (id, path, expected, measured, verdict) => { rows.push({ id, path, expected, measured, verdict }); console.log(`\n[${id}] ${path}\n  exp: ${expected}\n  got: ${measured}\n  => ${verdict}`); };
const goto = async (p) => { await page.goto(`${PAGES}${p}`, { waitUntil: 'load', timeout: 45000 }); await page.waitForTimeout(2600); };
const mounted = () => page.evaluate(() => (document.getElementById('root')?.childElementCount ?? 0) > 0);
const startBtn = () => page.getByRole('button', { name: /Start Operation/i }).first();

async function dropDataTransfer(files, where) {
  await page.evaluate(async ({ files, where }) => {
    const mk = (f) => { const bin = atob(f.b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], f.name, { type: 'application/pdf' }); };
    const dt = new DataTransfer(); files.map(mk).forEach((f) => dt.items.add(f));
    let el;
    if (where === 'processing') el = [...document.querySelectorAll('div')].find((d) => /border-dashed/.test(d.className) && [...d.querySelectorAll('button')].some((b) => /Select Files/.test(b.textContent || '')));
    else el = document.querySelector('[aria-label="Upload PDF document"]');
    if (!el) { window.__dropErr = 'no-dropzone'; return; }
    el.dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer: dt }));
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: dt }));
  }, { files, where });
}
async function captureDownload(saveName, clickFn) {
  const dlP = page.waitForEvent('download', { timeout: 30000 });
  dlP.catch(() => {}); // never let the dangling listener crash the process
  await clickFn();
  const dl = await dlP;
  const out = join(EV, saveName); await dl.saveAs(out); return out;
}
async function hasStart() { return startBtn().isVisible().catch(() => false); }
const coverageOf = (src) => page.evaluate(async (src) => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let dark = 0, tot = 0;
  for (let i = 0; i < d.length; i += 4) { tot++; if ((d[i] + d[i + 1] + d[i + 2]) / 3 < 128) dark++; }
  return { w: c.width, h: c.height, dark, tot, pct: tot ? +(dark / tot * 100).toFixed(3) : 0 };
}, src);

// ================= TEST 1: free tool end-to-end via the WORKBENCH (Merge) =================
// Select the Merge tool card (sets store.selectedTool), then attach BOTH PDFs onto the
// workbench dropzone, press "Start Operation", capture the browser download.
try {
  await goto('/app/');
  await page.locator('.grid button:has-text("Merge PDF")').first().click({ timeout: 8000 });   // tool card
  await page.getByText('Select Files').first().waitFor({ timeout: 8000 });                      // ProcessingView up
  const inputMultiple = await page.locator('input[type="file"]').count();                       // workbench has none
  await dropDataTransfer(FILES, 'processing');
  await page.waitForTimeout(800);
  const queue = await page.getByText(/Queue \(\d+\)/).textContent().catch(() => 'no queue');
  await startBtn().waitFor({ timeout: 12000 });
  const out = await captureDownload('ui-merge-workbench.pdf', () => startBtn().click());
  const pg = pdfPages(out);
  rec('T1', '/app/ Merge via workbench drop -> Start', 'downloads a verified merged 4+8=12 page PDF', `workbenchInputs=${inputMultiple}; queue=${queue}; ${out.split('/').pop()} pdfinfo Pages=${pg}`, pg === '12' ? 'PASS' : (pg === 'ERR' || pg === '?' ? 'FAIL' : 'PARTIAL'));
} catch (e) { rec('T1', '/app/ Merge via workbench drop -> Start', 'verified merged 12-page PDF', `EXC ${String(e).slice(0, 140)}`, 'FAIL'); }

// ================= TEST 2: drag-and-drop PARITY on the dashboard HERO dropzone =================
// The home hero is the first thing a visitor sees. Does a drop there register the files/pages?
try {
  await goto('/app/');
  await page.getByText('Merge PDF', { exact: true }).first().click();                 // dashboard tab
  await dropDataTransfer(FILES, 'dashboard');
  let dropErr = await page.evaluate(() => window.__dropErr || null);
  await page.waitForTimeout(1500);
  const startVisible = await hasStart();
  const queueAfterDrop = await page.getByText(/Queue \(\d+\)/).textContent().catch(() => 'none');
  const fileCountChip = await page.getByText(/\d+ files?$/).textContent().catch(() => '');
  // Now prove the same 2 files DO register when dropped on the already-selected workbench
  let workbenchPg = 'n/a';
  if (!startVisible) {
    await page.locator('.grid button:has-text("Merge PDF")').first().click({ timeout: 6000 }).catch(() => {});
    await page.getByText('Select Files').first().waitFor({ timeout: 6000 }).catch(() => {});
    await dropDataTransfer(FILES, 'processing');
    await page.waitForTimeout(800);
    if (await hasStart()) { const out = await captureDownload('ui-merge-drop.pdf', () => startBtn().click()); workbenchPg = pdfPages(out); }
  } else {
    const out = await captureDownload('ui-merge-drop.pdf', () => startBtn().click()); workbenchPg = pdfPages(out);
  }
  rec('T2', 'drag-drop parity: hero dropzone vs workbench', 'a drop should register pages from anywhere', `HERO drop: dropzoneErr=${dropErr}, StartAppeared=${startVisible}, queue=${queueAfterDrop}, filesChip=${fileCountChip || '(none)'}  =>  WORKBENCH drop Pages=${workbenchPg}`, (startVisible && workbenchPg === '12') ? 'PASS' : (!startVisible && workbenchPg === '12' ? 'FAIL' : 'PARTIAL'));
} catch (e) { rec('T2', 'drag-drop parity hero vs workbench', 'hero drop registers pages', `EXC ${String(e).slice(0, 140)}`, 'FAIL'); }

// ================= TEST 3a: marketing landing page delivers feature (self-contained) =================
// tool.js renders an inline "Run <tool>" button then, on success, a `.tool-result-dl` link
// that the USER clicks to download (it does not auto-download).
try {
  await goto('/features/merge-pdf.html');
  const hasRunner = await page.evaluate(() => !!document.querySelector('#tool-mount .tool-run'));
  await page.setInputFiles('#tool-mount input[type="file"]', [FIXTURE_A, FIXTURE_B]).catch(async () => {
    await page.setInputFiles('input[type="file"]', [FIXTURE_A, FIXTURE_B]);
  });
  await page.waitForFunction(() => { const b = document.querySelector('button.tool-run'); return b && !b.disabled; }, { timeout: 10000 });
  const label = ((await page.locator('button.tool-run').first().textContent()) || '').trim();
  const dlP = page.waitForEvent('download', { timeout: 25000 }); dlP.catch(() => {});
  await page.locator('button.tool-run').first().click();
  const link = page.locator('a.tool-result-dl').first();
  const gotLink = await link.waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  if (!gotLink) {
    const err = ((await page.locator('.tool-error').first().textContent().catch(() => '')) || '').trim();
    await page.screenshot({ path: join(EV, 'ui-marketing-merge-FAIL.png'), fullPage: false });
    rec('T3a', 'site /features/merge-pdf.html run', 'landing page runs in-place and yields a merged 12-page PDF', `runner=${hasRunner}; btn="${label}"; NO result link; .tool-error="${err.slice(0, 160)}"; url=${page.url().replace(PAGES, '')}`, 'FAIL');
  } else {
    await link.click();
    const dl = await dlP;
    const out = join(EV, 'ui-marketing-merge.pdf'); await dl.saveAs(out);
    const pg = pdfPages(out);
    rec('T3a', 'site /features/merge-pdf.html run', 'landing page runs in-place; Download link yields merged 12-page PDF', `runner=${hasRunner}; btn="${label}"; url=${page.url().replace(PAGES, '')}; ${out.split('/').pop()} Pages=${pg}`, (pg === '12') ? 'PASS' : 'FAIL');
  }
} catch (e) { rec('T3a', 'site /features/merge-pdf.html run', 'produces merged PDF via result link', `EXC ${String(e).slice(0, 140)}`, 'FAIL'); }

// ================= TEST 3b: app landing -> workspace handoff preserves files =================
try {
  await goto('/app/merge-pdf');
  await page.setInputFiles('input[type="file"]', [FIXTURE_A, FIXTURE_B]);
  await page.waitForTimeout(1500);
  const landedUrl = page.url();
  await startBtn().waitFor({ timeout: 12000 });
  const queue = await page.getByText(/Queue \(\d+\)/).textContent().catch(() => '');
  const out = await captureDownload('ui-landing-handoff.pdf', () => startBtn().click());
  const pg = pdfPages(out);
  const onApp = /\/app/.test(landedUrl);
  rec('T3b', '/app/merge-pdf upload -> workspace', 'files/pages survive; not dropped; Start runs', `after upload URL=${landedUrl}; queue=${queue}; ${out.split('/').pop()} Pages=${pg}`, (onApp && pg === '12') ? 'PASS' : 'FAIL');
} catch (e) { rec('T3b', '/app/merge-pdf upload -> workspace', 'survives into /app/ and runs', `EXC ${String(e).slice(0, 120)}`, 'FAIL'); }

// ================= TEST 4: premium gating as signed-out visitor =================
for (const [slug, tool] of [['ocr-pdf', 'OCR'], ['redact-pdf', 'Redact']]) {
  try {
    await goto(`/app/${slug}`);
    await page.setInputFiles('input[type="file"]', [FIXTURE_A]);
    await page.waitForTimeout(1200);
    await startBtn().waitFor({ timeout: 12000 });
    let dlFired = false;
    page.once('download', () => { dlFired = true; });
    const beforeUrl = page.url();
    await startBtn().click();
    await page.waitForTimeout(3500);
    const bodyText = await page.textContent('body');
    const signInModal = /Prism File Hero Account/i.test(bodyText) && /Create Account/i.test(bodyText);
    const promptToast = /sign in to use AI/i.test(bodyText);
    const bouncedToMarketingHome = !/\/app/.test(page.url()) || /^(https?:)?\/\/[^/]+\/?$/.test(new URL(page.url()).pathname);
    const verdict = (signInModal && !dlFired && !bouncedToMarketingHome) ? 'PASS' : (!dlFired && !bouncedToMarketingHome ? 'PARTIAL' : 'FAIL');
    rec('T4', `/app/${slug} (${tool}) as signed-out`, 'paywall/sign-in prompt; NO silent home redirect; NO empty run', `url=${page.url().replace(PAGES, '')}; authModal=${signInModal}; promptToast=${promptToast}; downloadFired=${dlFired}; bouncedHome=${bouncedToMarketingHome}`, verdict);
  } catch (e) { rec('T4', `/app/${slug} (${tool}) signed-out`, 'sign-in prompt', `EXC ${String(e).slice(0, 120)}`, 'FAIL'); }
}

// ================= TEST 5: deep link + refresh =================
for (const slug of ['merge-pdf', 'ocr-pdf']) {
  try {
    await goto(`/app/${slug}`);
    const m1 = await mounted();
    const t1 = (await page.textContent('body')).slice(0, 400);
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2600);
    const m2 = await mounted();
    const t2 = (await page.textContent('body')).slice(0, 400);
    const notFound = /Tool Not Found|Page not found|404/i.test(t2);
    rec('T5', `/app/${slug} reload`, 'app shell + tool render survives refresh; no 404/blank', `mountedBefore=${m1}; mountedAfter=${m2}; notFoundText=${notFound}`, (m1 && m2 && !notFound) ? 'PASS' : 'FAIL');
  } catch (e) { rec('T5', `/app/${slug} reload`, 'survives refresh', `EXC ${String(e).slice(0, 120)}`, 'FAIL'); }
}

// ================= TEST 6: pdf.js standard-14 (Helvetica) render coverage =================
try {
  await goto('/app/');
  // open the full 37-tool directory, then pick a tool whose ProcessingView mounts PDFPageGrid
  await page.locator('button:has-text("See All 37 PDF Tools")').first().click({ timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(600);
  let picked = null;
  for (const nm of ['Delete Pages', 'Flatten PDF', 'PDF to Plain Text', 'Extract Pages']) {
    const card = page.locator(`button:has-text("${nm}")`).first();
    if (await card.count().then((c) => c > 0).catch(() => false)) {
      await card.click({ timeout: 6000 }).catch(() => {});
      if (await page.getByText('Select Files').first().isVisible().catch(() => false)) { picked = nm; break; }
    }
  }
  await page.getByText('Select Files').first().waitFor({ timeout: 6000 });   // ProcessingView is up
  await dropDataTransfer([HELV], 'processing');
  await page.locator('img[alt="Page 1"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  const dropErr = await page.evaluate(() => window.__dropErr || null);
  const pageCountHdr = (await page.getByText(/\d+\s+Pages?/).first().textContent().catch(() => ''))?.trim();
  const src = await page.locator('img[alt="Page 1"]').getAttribute('src');
  const cov = await coverageOf(src);
  const blankInApp = cov.pct < 0.05;
  const inkInRaster = helvGround.inkPct > 0.05;
  rec('T6', `/app/ ${picked} preview of Helvetica text page`, 'preview paints Helvetica text (non-zero ink)', `tool=${picked}; dropErr=${dropErr}; gridPageCount="${pageCountHdr}"; appPreviewInk=${cov.pct}% (${cov.dark}/${cov.tot} @${cov.w}x${cov.h}); local pdftoppm ink=${helvGround.inkPct}%, pdftotext chars=${helvGround.textChars} hasHello=${helvGround.textHasHello}`, (blankInApp && inkInRaster) ? 'FAIL(high render defect)' : (cov.pct > 0 ? 'PASS' : 'PARTIAL'));
} catch (e) { rec('T6', '/app/ Helvetica preview ink', 'non-zero preview ink', `EXC ${String(e).slice(0, 160)}`, 'UNPROVEN'); }

const aiAfter = await aiUsage();
rec('T7', 'usage_logs feature_type=ai (local runs only)', 'AI usage count unchanged by local free runs', `before={status:${aiBefore.status},count:${aiBefore.total}}; after={status:${aiAfter.status},count:${aiAfter.total}}; worker-origin requests seen in browser=${errors.workerBlocked}`, (String(aiBefore.total) === String(aiAfter.total)) ? 'PASS' : 'CHECK');

// ================= error summary =================
rec('T8', 'console/page errors across the whole run', 'no uncaught page errors; note warnings', `pageerror=${errors.pageerror.length}; consoleError=${errors.consoleError.length}; standardFontDataUrlWarnings=${errors.stdFontWarn.length}; asset4xx=${errors.net4xx.length}`, errors.pageerror.length === 0 ? 'PASS' : 'CHECK');

await browser.close();
stop();

// ---- measurement table ----
console.log('\n\n================= UI FEATURE AUDIT MEASUREMENT TABLE =================');
console.log(['ID', 'PATH', 'EXPECTED', 'MEASURED', 'VERDICT'].join('\t'));
for (const r of rows) console.log([r.id, r.path, r.expected, String(r.measured).replace(/\s+/g, ' '), r.verdict].join('\t'));
console.log('\npageErrors:', JSON.stringify(errors.pageerror.slice(0, 6), null, 1));
console.log('standardFontDataUrl warnings (first 3):', JSON.stringify(errors.stdFontWarn.slice(0, 3), null, 1));
console.log('consoleError sample:', JSON.stringify(errors.consoleError.slice(0, 8), null, 1));
console.log('artifacts in', EV + ':', readdirSync(EV).join(', '));
