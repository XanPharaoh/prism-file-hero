#!/usr/bin/env node
/**
 * Plan A / Task A9 — the three financial tool pages driven in a real browser.
 *
 * A static server over ./site and a route rule that aborts every other host: a workbook that appears
 * here appeared with no network, no account, and no Worker call. Run `npm run build:financial` first —
 * these pages load site/assets/generated/financial-tools.js, which is not in git.
 *
 *   node tests/e2e/financial-tools.mjs
 *
 * Screenshots and the downloaded workbooks land in evidence/e2e-financial/ (git-ignored).
 */
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'url';
import { chromium, firefox, webkit } from 'playwright';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..', '..');
const SITE = join(ROOT, 'site');
const OUT = join(ROOT, 'evidence/e2e-financial');
const JULY = join(ROOT, 'tests/fixtures/statements/July 2026.pdf');
const SCAN = join(ROOT, 'tests/fixtures/scanned-statement.pdf');
const RUN_TIMEOUT = 240_000;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain',
  '.traineddata': 'application/octet-stream', '.ico': 'image/x-icon',
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  cond ? pass++ : fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !extra ? '' : ` — ${extra}`}`);
};

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent((request.url || '/').split('?')[0]);
    const file = join(SITE, pathname === '/' ? 'index.html' : pathname);
    response.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const origin = `http://127.0.0.1:${server.address().port}`;

// A1's fixture: a PDF with a real text layer, two cells on one page.
async function textLayerPdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('A1', { x: 50, y: 700, font, size: 12 });
  page.drawText('B1', { x: 300, y: 700, font, size: 12 });
  return Buffer.from(await doc.save());
}

// PW_BROWSER selects the engine (chromium|webkit|firefox); chromium stays the default.
const engines = { chromium, webkit, firefox };
const browser = await (engines[process.env.PW_BROWSER || 'chromium'] ?? chromium).launch();
const context = await browser.newContext({ acceptDownloads: true });
const blocked = [];
await context.route('**/*', (route) => {
  const url = new URL(route.request().url());
  // blob: and data: are objects the page built for itself — an OCR image, a Worker, the workbook it is
  // about to hand back — and no engine puts them on a socket. WebKit still hands them to this handler
  // while Chromium does not, so counting them made the same page look like it leaked on one engine only.
  if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
  if (`${url.protocol}//${url.host}` === origin) return route.continue();
  blocked.push(url.href);
  return route.abort();
});

const results = [];
async function openTool(path) {
  const page = await context.newPage();
  const issues = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') issues.push(`console ${msg.type()}: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) issues.push(`http ${res.status()}: ${res.url()}`);
  });
  page.on('requestfailed', (req) => {
    if (req.url().startsWith(origin)) issues.push(`failed: ${req.url()}`);
  });
  await page.goto(`${origin}/${path}`, { waitUntil: 'load' });
  await page.locator('.tool-empty').waitFor({ timeout: 30_000 });
  results.push({ path, issues });
  return page;
}

async function runWith(page, fixture) {
  await page.setInputFiles('.tool input[type=file]', fixture);
  await page.waitForFunction(() => {
    const b = document.querySelector('.tool-run');
    return b && !b.disabled;
  }, null, { timeout: 15_000 });
  // A second run on the same page must not be read against the first run's output.
  await page.evaluate(() => {
    document.querySelectorAll('.tool-result, .tool-error, .tool-result-note').forEach((n) => n.remove());
  });
  await page.locator('.tool-run').click();
  await page
    .locator('.tool-result-dl, .tool-error, .tool-result-note')
    .first()
    .waitFor({ timeout: RUN_TIMEOUT });
}

async function downloadName(page, saveAs) {
  const link = page.locator('.tool-result-dl');
  if (!(await link.count())) return null;
  const attr = link.first().getAttribute('download');
  const pending = page.waitForEvent('download', { timeout: 60_000 });
  await link.first().click();
  const download = await pending;
  const file = await download.path();
  if (saveAs) await download.saveAs(join(OUT, saveAs));
  return { attr, suggested: download.suggestedFilename(), bytes: readFileSync(file).length };
}

const noPaywall = async (page, path) => {
  const main = await page.locator('#main').innerText();
  const hit = main.match(/sign in|upgrade|consent|premium/i);
  ok(`${path}: no sign-in / upgrade / consent / premium wording in the page body`, !hit, hit?.[0] || '');
  return (main.match(/sign in|upgrade|premium|consent/gi) || []).length;
};

try {
  const textPdf = { name: 'statement-text.pdf', mimeType: 'application/pdf', buffer: await textLayerPdf() };
  const july = { name: 'July 2026.pdf', mimeType: 'application/pdf', buffer: readFileSync(JULY) };
  const scan = { name: 'scanned-statement.pdf', mimeType: 'application/pdf', buffer: readFileSync(SCAN) };

  // 1. pdf-to-excel: a text-layer PDF becomes a downloadable workbook, named by the registry.
  {
    const page = await openTool('features/pdf-to-excel.html');
    await runWith(page, textPdf);
    const dl = await downloadName(page, 'pdf-to-excel.xlsx');
    ok('pdf-to-excel: a download appears', !!dl, 'no download control');
    ok('pdf-to-excel: named pdf-to-excel.xlsx', dl?.suggested === 'pdf-to-excel.xlsx', `got ${dl?.suggested}`);
    ok('pdf-to-excel: the workbook is a real non-empty file', (dl?.bytes || 0) > 0, `${dl?.bytes} bytes`);
    await page.screenshot({ path: join(OUT, 'pdf-to-excel.png') });
    await noPaywall(page, 'pdf-to-excel');
    await page.close();
  }

  // 2. bank statement, validated: the control says what it is and the export is honest.
  {
    const page = await openTool('features/bank-statement-to-xlsx.html');
    const modeLabel = page.locator('#opt-mode option').filter({ hasText: 'Checked spreadsheet' });
    ok('bank: the Export mode select offers Checked spreadsheet', (await modeLabel.count()) === 1);
    ok('bank: Checked spreadsheet is the selected default', (await page.locator('#opt-mode').inputValue()) === 'validated');
    await runWith(page, july);
    const dl = await downloadName(page, 'bank-statement-validated.xlsx');
    ok('bank: a download appears for July 2026.pdf', !!dl, 'no download control');
    ok('bank: named bank-statement.xlsx', dl?.suggested === 'bank-statement.xlsx', `got ${dl?.suggested}`);
    await page.screenshot({ path: join(OUT, 'bank-validated.png') });
    await noPaywall(page, 'bank-statement-to-xlsx');

    // 3. A scan either produces something or says why it cannot — never a silent empty answer.
    await runWith(page, scan);
    const error = page.locator('.tool-error');
    const hadError = (await error.count()) > 0;
    const dlScan = await downloadName(page);
    ok('bank: a scanned statement downloads or reports an honest error', !!dlScan || hadError, 'neither');
    if (hadError) {
      const text = await error.innerText();
      ok('bank: the scanned-statement error says what is missing', text.trim().length > 20, text);
    }
    await page.screenshot({ path: join(OUT, `bank-scanned-${hadError ? 'error' : 'draft'}.png`) });

    // 4. The draft label is visible to the user, not hidden in a value. The four-state page shows its
    //    options only while files are chosen, so the mode is picked after the file and before the run.
    await page.setInputFiles('.tool input[type=file]', scan);
    await page.waitForFunction(() => {
      const b = document.querySelector('.tool-run');
      return b && !b.disabled;
    }, null, { timeout: 15_000 });
    await page.locator('#opt-mode').selectOption('draft');
    const selectedLabel = await page.locator('#opt-mode option:checked').innerText();
    ok('bank: choosing Draft (not checked) shows that label on the page', /draft \(not checked\)/i.test(selectedLabel), selectedLabel);
    await page.locator('.tool-run').click();
    await page.locator('.tool-result-dl, .tool-error, .tool-result-note').first().waitFor({ timeout: RUN_TIMEOUT });
    const noteText = await page.locator('.tool-result-note').innerText().catch(() => '');
    const dlDraft = await downloadName(page);
    const draftErrored = (await page.locator('.tool-error').count()) > 0;
    ok('bank: the draft run answers with a file, a label, or an error — never silence', !!dlDraft || !!noteText || draftErrored);
    if (noteText) ok('bank: a draft result is labelled Draft (not checked)', /draft \(not checked\)/i.test(noteText), noteText);
    if (draftErrored) console.log(`NOTE  draft run on the scan reported: ${(await page.locator('.tool-error').innerText()).replace(/\s+/g, ' ').slice(0, 200)}`);
    await page.screenshot({ path: join(OUT, `bank-draft-${dlDraft ? 'file' : noteText ? 'note' : 'error'}.png`) });
    await page.close();
  }

  // 5. Portfolio, run for real: a bank statement has no holdings, so the page must say so rather than
  //    hand back a workbook built from a file it could not read.
  {
    const page = await openTool('features/portfolio-statements.html');
    ok('portfolio: the uploader is present', (await page.locator('.tool-empty').count()) === 1);
    await noPaywall(page, 'portfolio-statements');
    await runWith(page, july);
    const dlCount = await page.locator('.tool-result-dl').count();
    const errText = await page.locator('.tool-error').innerText().catch(() => '');
    ok('portfolio: a bank statement yields no workbook', dlCount === 0, `${dlCount} download control(s)`);
    ok('portfolio: the refusal names what is missing', /holding/i.test(errText), errText.trim().slice(0, 160) || 'no .tool-error');
    await page.screenshot({ path: join(OUT, 'portfolio-refused.png') });
    await page.close();
  }

  // 6. Nothing reached the network, and no worker/core asset failed to load.
  {
    const all = results.flatMap((r) => r.issues.map((i) => `${r.path} ${i}`));
    // A bare "404" would match the server's ephemeral port, so statuses come from the http entries the
    // collector already prefixes.
    const assetFailures = all.filter((i) => /Failed to load|worker|core|\.wasm|\.mjs/i.test(i) || /http [45]\d\d:/i.test(i));
    ok('console: no failed load for worker or core files', assetFailures.length === 0, assetFailures.join(' | '));
    ok('network: no request left the local server', blocked.length === 0, [...new Set(blocked)].join(' | '));
    if (all.length) console.log(`NOTE  console/http messages seen (not asserted): ${all.length}\n      ${all.slice(0, 12).join('\n      ')}`);
  }

  console.log(`\nscreenshots + workbooks: ${OUT}`);
  console.log(`external requests blocked: ${blocked.length}`);
} finally {
  await browser.close();
  await new Promise((closed) => server.close(closed));
}

console.log(`\n=== financial-tools e2e: ${pass} passed, ${fail} failed ===`);
process.exit(fail === 0 ? 0 : 1);
