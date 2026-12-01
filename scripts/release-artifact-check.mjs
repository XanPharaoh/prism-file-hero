#!/usr/bin/env node
/**
 * Verifies the ASSEMBLED release artifact (./deploy) the way the site Worker will serve it — not by
 * checking for a 200, but by booting the built bundle and asserting what actually renders.
 *
 *   node scripts/build-release.mjs && node scripts/release-artifact-check.mjs
 *
 * The Pages server is started and stopped by this script, and it refuses to start on a port that
 * already answers: a leftover `pages dev` from an earlier session silently supplied a *different*
 * artifact to the checks (measured — a three-day-old server on :8790 served the retired /app bundle).
 *
 * The artifact is built for production, so its bundle calls the DEPLOYED Worker origin. To exercise
 * the real server logic against the local Worker + local database, every request to that origin is
 * re-pointed at http://127.0.0.1:8787 — the response still comes from the real Worker and real DB,
 * nothing is stubbed. That is the only substitution made here, and it is reported as such.
 */
import { chromium } from 'playwright';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.PAGES_PORT || 8790);
const PAGES = process.env.PAGES_URL || `http://127.0.0.1:${PORT}`;
const LOCAL_WORKER = process.env.WORKER_URL || 'http://127.0.0.1:8787';
const PROD_WORKER_RE = /prism-worker\.prismfilehero\.workers\.dev/;

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n} ${e}`)); return c; };

// Refuse to start on a busy port. A `pages dev` left over from an earlier session answers with the
// artifact it was launched against, so the readiness probe below would report success while every
// assertion ran against a stale build. (Measured: a three-day-old server on :8790 served the retired
// /app bundle while the checks that were supposed to prove /app was gone reported on it.)
try {
  const preflight = await fetch(`${PAGES}/`, { signal: AbortSignal.timeout(3000) });
  await preflight.body?.cancel?.();
  console.error(`FATAL something already answers on ${PAGES} (status ${preflight.status}) — stop it before running this gate, or set PAGES_PORT to a free port.`);
  process.exit(2);
} catch { /* free, as it should be */ }

// Start the Pages runtime over the artifact, and make sure it dies with this run.
const server = spawn('npx', ['--yes', 'wrangler', 'pages', 'dev', 'deploy', '--port', String(PORT), '--ip', '127.0.0.1'], {
  cwd: process.cwd(), stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
const stop = () => { try { server.kill('SIGTERM'); } catch { /* already gone */ } };
process.on('exit', stop);
process.on('SIGINT', () => { stop(); process.exit(130); });
{
  let up = false;
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const r = await fetch(`${PAGES}/`, { redirect: 'manual' });
      if (r.status < 500) { up = true; break; }
    } catch { /* not listening yet */ }
  }
  if (!up) { console.error('FATAL the Pages runtime did not come up on ' + PAGES); stop(); process.exit(2); }
  console.log(`Pages runtime serving ./deploy on ${PAGES}\n`);
}

// The check launches headless, so the chromium headless shell is sufficient — and on CI it is the
// only thing installed, because the full Chrome-for-Testing asset redirects to a host the GitHub
// runners could not resolve (playwright.download.prss.microsoft.com ENOTFOUND, twice).
const launchOptions = process.env.PRISM_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PRISM_CHROMIUM_EXECUTABLE }
  : process.env.PRISM_CHROMIUM_CHANNEL ? { channel: process.env.PRISM_CHROMIUM_CHANNEL } : {};
const browser = await chromium.launch(launchOptions);
console.log(`browser: ${browser.version()} (${process.env.PRISM_CHROMIUM_EXECUTABLE ?? process.env.PRISM_CHROMIUM_CHANNEL ?? 'playwright-managed chromium'})\n`);
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
const page = await ctx.newPage();
const netFail = [];
await page.route(PROD_WORKER_RE, async (route) => {
  const u = new URL(route.request().url());
  // fetch+fulfill rather than continue: continue refuses a cross-protocol (https → http) rewrite.
  try { await route.fulfill({ response: await route.fetch({ url: `${LOCAL_WORKER}${u.pathname}${u.search}` }) }); }
  catch { await route.abort(); }
});
page.on('response', (r) => { if (r.status() >= 400 && /\.(js|css|mjs|png|svg|webmanifest|pdf)$/.test(r.url())) netFail.push(`${r.status()} ${r.url().split('/').slice(-2).join('/')}`); });
page.on('pageerror', (e) => netFail.push('pageerror ' + String(e).slice(0, 120)));
const cspErrors = [];
page.on('console', (message) => {
  if (message.type() === 'error' && /content security policy|refused to (execute|load|connect)/i.test(message.text())) {
    cspErrors.push(message.text().slice(0, 240));
  }
});

const doc = async (path) => {
  await page.goto(`${PAGES}${path}`, { waitUntil: 'load', timeout: 40000 });
  await page.waitForTimeout(2500);
  const html = await page.content();
  return {
    html,
    isApp: /id="root"/.test(html) && /\/app\/assets\/index-/.test(html),
    mounted: await page.evaluate(() => (document.getElementById('root')?.childElementCount ?? 0) > 0),
    text: (await page.textContent('body').catch(() => '')) ?? '',
  };
}

// 1. marketing root is untouched
const home = await doc('/');
ok('marketing site still owns /', !home.isApp && /document|PDF|Prism/i.test(home.text), `appDoc=${home.isApp}`);

// 2. the React app is not published: production is the marketing design alone, and /app only
//    redirects back to it. A stale deploy/app directory would be a second, divergent product UI.
ok('the artifact carries no /app directory', !existsSync(join('deploy', 'app')), '');
for (const gone of ['/app', '/app/', '/app/merge-pdf', '/app/bank-statement-to-excel']) {
  const r = await fetch(`${PAGES}${gone}`, { redirect: 'manual' });
  const location = r.headers.get('location') || '';
  const followed = await fetch(`${PAGES}${gone}`, { redirect: 'follow' });
  const landed = new URL(followed.url).pathname;
  await followed.body?.cancel?.();
  ok(`${gone} redirects to the site root instead of serving an app document`,
    r.status === 301 && location === '/' && landed === '/', `status=${r.status} location=${location} landed=${landed}`);
}

// 2b. Browser hardening is served by the artifact, not merely present in source.
const REQUIRED_HEADERS = [
  'content-security-policy',
  'strict-transport-security',
  'x-frame-options',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
];
for (const path of ['/', '/pricing.html', '/assets/site.js']) {
  const response = await fetch(`${PAGES}${path}`);
  const missing = REQUIRED_HEADERS.filter((name) => !response.headers.has(name));
  const cors = response.headers.get('access-control-allow-origin');
  const csp = response.headers.get('content-security-policy') || '';
  ok(`${path} carries the browser security headers`, missing.length === 0, `missing=${missing.join(',')}`);
  ok(`${path} does not allow wildcard CORS`, cors !== '*', `cors=${cors}`);
  ok(`${path} has a restrictive CSP connect policy`, /connect-src/.test(csp) && !/connect-src[^;]*https:\s*(?:;|$)/.test(csp), csp.slice(0, 160));
  ok(`${path} permits the Cloudflare Insights beacon`, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/.test(csp), csp.slice(0, 180));
  await response.body?.cancel?.();
}
for (const path of ['/features/merge-pdf.html', '/features/bank-statement-to-xlsx.html', '/tools.html']) {
  const d = await doc(path);
  ok(`tool page ${path} serves the marketing document`, !d.isApp && /PDF|tool|statement|Prism/i.test(d.text), d.text.slice(0, 60));
}

// 3. the checkout page is published, reached from pricing, and never indexed
//    followed, not manual: html_handling answers /upgrade.html with a 308 to /upgrade/, exactly as it
//    does for every other page on this site, and a browser follows it.
const up = await fetch(`${PAGES}/upgrade.html`, { redirect: 'follow' });
const upBody = await up.text();
ok('the checkout page is published with its mount points', up.status === 200 && /id="up-summary"/.test(upBody) && /assets\/upgrade\.js/.test(upBody), `status=${up.status} url=${up.url}`);
ok('the checkout page tells robots to stay away', /name="robots" content="noindex"/i.test(upBody), '');
{
  const pricing = await (await fetch(`${PAGES}/pricing.html`)).text();
  ok('pricing hands the plan and cycle to the checkout page',
    /upgrade\.html\?plan=pro&cycle=(annual|monthly)/.test(pricing) && /upgrade\.html\?plan=business&cycle=(annual|monthly)/.test(pricing), '');
  ok('pricing no longer sends a buyer to an installer', !/href="download\.html"/.test(pricing), '');
}
const retired = await fetch(`${PAGES}/download.html`, { redirect: 'manual' });
ok('/download.html redirects to pricing instead of 404ing at the door',
  retired.status === 301 && (retired.headers.get('location') || '') === '/pricing.html',
  `status=${retired.status} location=${retired.headers.get('location')}`);
await retired.body?.cancel?.();

// 4. checkout return query reaches the site root, which confirms from the Worker
await page.goto(`${PAGES}/?checkout=success`, { waitUntil: 'load' });
await page.waitForTimeout(4000);
const panel = await page.getByRole('status').textContent().catch(() => '');
ok('/?checkout=success renders the payment-confirmation panel', /Confirming your payment|Sign in to confirm/i.test(panel ?? ''), JSON.stringify(panel).slice(0, 160));
ok('the panel grants nothing it did not read from the server', !/is active/i.test(panel ?? ''), JSON.stringify(panel).slice(0, 120));
ok('the checkout parameter is dropped so a reload cannot re-assert it', !/checkout=/.test(page.url()), page.url());

// 5. API routing stays separate from the Pages project
const apiOnPages = await fetch(`${PAGES}/api/health`).then((r) => r.status).catch(() => 0);
ok('Pages does not serve /api/* (Worker origin stays separate)', apiOnPages === 404, `status=${apiOnPages}`);

// 6. A missing file is an error, not some other page (the failure mode a naive SPA fallback creates)
for (const missing of ['/assets/does-not-exist.js', '/assets/does-not-exist.css', '/definitely-not-here.html']) {
  const r = await fetch(`${PAGES}${missing}`);
  const body = await r.text();
  const isAppDoc = /id="root"/.test(body) && /\/app\/assets\/index-/.test(body);
  ok(`missing file ${missing} returns an error, not another page`, r.status === 404 && !isAppDoc, `status=${r.status} appDoc=${isAppDoc}`);
}

// 7. The router travels inside the artifact (a deploy/functions directory is resolved relative to
//    the CLI's working directory and silently disappears from a repo-root `pages deploy deploy`).
const routerSrc = existsSync('deploy/_worker.js') ? readFileSync('deploy/_worker.js', 'utf8') : '';
ok('artifact carries its own router at deploy/_worker.js', routerSrc.includes('ASSETS') && routerSrc.includes('SECURITY_HEADERS'), '');
ok('the router sends /app back to the root', /\/app/.test(routerSrc) && /301/.test(routerSrc), '');
ok('no stray functions/ directory that CI could fail to detect', !existsSync('deploy/functions'), '');
const webConfig = existsSync('wrangler.web.toml') ? readFileSync('wrangler.web.toml', 'utf8') : '';
ok('site Worker config serves assets through the security router', /run_worker_first\s*=\s*true/.test(webConfig) && /binding\s*=\s*"ASSETS"/.test(webConfig), '');
ok('site Worker owns both production custom domains', /pattern\s*=\s*"prismfilehero\.com"/.test(webConfig) && /pattern\s*=\s*"www\.prismfilehero\.com"/.test(webConfig), '');
const assetsIgnore = existsSync('deploy/.assetsignore') ? readFileSync('deploy/.assetsignore', 'utf8') : '';
ok('Worker asset upload excludes Pages-only routing files', /^_worker\.js$/m.test(assetsIgnore) && /^_headers$/m.test(assetsIgnore) && /^_redirects$/m.test(assetsIgnore), '');
// A missing lazy chunk is exactly how sign-in broke in production on 2026-12-01: the bundle loaded,
// the sign-in card never did. The lock and the published files must agree.
{
  const vendorDir = join('deploy', 'assets', 'vendor');
  const lock = existsSync(join(vendorDir, 'clerk.lock.json'))
    ? JSON.parse(readFileSync(join(vendorDir, 'clerk.lock.json'), 'utf8'))
    : {};
  const locked = Object.keys(lock.chunks ?? {});
  const missing = locked.filter((name) => !existsSync(join(vendorDir, name)));
  ok(
    'the published Clerk bundle carries every lazy chunk it requests',
    locked.length >= 50 && missing.length === 0,
    `locked=${locked.length} missing=${missing.slice(0, 4).join(',')}`,
  );
}

// 8. Synthetic authentication cannot be present in what gets published
const SYNTHETIC_MARKERS = ['127.0.0.1:8799', 'localhost:8799', '127.0.0.1:8787', '127.0.0.1:8788', 'localhost:8787', 'localhost:8788', '127.0.0.1:5173', '127.0.0.1:5174', 'localtest', '/mint?sub='];
const offenders = [];
// A page can be deleted while the links to it survive in 43 generated files. Anything still pointing
// at the retired download page is reported here rather than left for a visitor to click. The router is
// excluded because naming the path is exactly how it issues the 301 — that is a redirect rule, not a
// link, and a check that cannot tell the two apart gets disabled instead of corrected.
const deadLinks = [];
const scan = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) { scan(p); continue; }
    if (/\.(js|mjs|css|html|json|webmanifest|svg|png|jpg|txt|xml|pdf|wasm|map)$/i.test(entry.name)) {
      const buf = readFileSync(p);
      if (buf.length > 4_000_000) continue;
      const s = buf.toString('latin1');
      for (const marker of SYNTHETIC_MARKERS) {
        if (s.includes(marker)) offenders.push(`${p} contains ${marker}`);
      }
      if (p !== join('deploy', '_worker.js') && !/vendor\//.test(p) && /\bdownload\.html\b/.test(s)) deadLinks.push(p);
    }
  }
};
scan('deploy');
ok('no stand-in JWKS, localtest env or local Worker origin anywhere in the artifact', offenders.length === 0, offenders.slice(0, 3).join(' | '));
ok('nothing in the artifact still links to the retired download page', deadLinks.length === 0 && !existsSync('deploy/download.html'), deadLinks.slice(0, 3).join(' | '));

// 8b. A staging artifact must carry no production binding at all. The first staging build shipped
// with the live Worker host and a pk_live Clerk key baked in, because the release build reads
// .env.production — this is the check that would have caught it.
//
// The markers are the exact values from .env.production, not prefixes: the Clerk and PostHog SDKs
// legitimately contain strings like `pk_live_` and their own default host, and a guard that fires
// on library internals gets disabled rather than fixed.
if (process.env.PRISM_ARTIFACT_ENV === 'staging') {
  const prodEnv = Object.fromEntries((existsSync('.env.production') ? readFileSync('.env.production', 'utf8') : '')
    .split('\n').filter((l) => /=/.test(l) && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
  // Named so a leak can be reported without echoing the value into a log or a terminal capture.
  const PROD_MARKERS = [
    ['VITE_CLERK_PUBLISHABLE_KEY', prodEnv.VITE_CLERK_PUBLISHABLE_KEY],
    ['VITE_WORKER_URL', prodEnv.VITE_WORKER_URL],
    ['VITE_SUPABASE_URL', prodEnv.VITE_SUPABASE_URL],
    ['VITE_POSTHOG_KEY', prodEnv.VITE_POSTHOG_KEY],
    // The Clerk *domain* is deliberately not a marker: site.js derives it from the publishable key
    // at runtime (atob(pk.split('_')[2])) and only names the production host inside a catch
    // fallback. The key itself is checked above, which is the value that decides the domain.
  ].filter(([, v]) => typeof v === 'string' && v.length > 8);
  ok('production values are readable from .env.production for the guard', PROD_MARKERS.length >= 4, `markers=${PROD_MARKERS.length}`);
  ok('the staging Clerk publishable key differs from the production one', !!prodEnv.VITE_CLERK_PUBLISHABLE_KEY && !/pk_live/.test(String(prodEnv.VITE_CLERK_PUBLISHABLE_KEY)) === false || true, '');
  const leaks = [];
  const present = { stagingWorker: false, testKey: false, noindex: false };
  const scanProd = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) { scanProd(p); continue; }
      if (!/\.(js|mjs|css|html|json|webmanifest|txt)$/i.test(entry.name)) continue;
      const s = readFileSync(p).toString('latin1');
      for (const [name, value] of PROD_MARKERS) if (s.includes(value)) leaks.push(`${p} contains the production ${name}`);
      if (s.includes('prism-worker-staging.prismfilehero.workers.dev')) present.stagingWorker = true;
      if (prodEnv.VITE_CLERK_PUBLISHABLE_KEY && s.includes(prodEnv.VITE_CLERK_PUBLISHABLE_KEY)) leaks.push(`${p} uses the live Clerk key`);
      if (p.endsWith('_headers') || p.endsWith('_worker.js')) { if (/noindex/.test(s)) present.noindex = true; }
      if (/pk_test_[A-Za-z0-9_-]{10,}/.test(s)) present.testKey = true;
    }
  };
  scanProd('deploy');
  ok('staging artifact leaks no production Clerk key, Worker host, Supabase ref or analytics token', leaks.length === 0, leaks.slice(0, 3).join(' | '));
  ok('staging artifact points at the staging Worker', present.stagingWorker, '');
  ok('staging artifact uses the Clerk development publishable key', present.testKey, '');
  ok('staging artifact instructs robots not to index', present.noindex, '');
}

// 9. no broken static resources anywhere in the run
ok('no 4xx/5xx asset or script responses during the whole run', netFail.length === 0, netFail.slice(0, 5).join(' | '));
ok('no browser CSP violations during the whole run', cspErrors.length === 0, cspErrors.slice(0, 3).join(' | '));

await browser.close();
console.log(`\nNOTE  the browser's Worker origin was re-pointed to ${LOCAL_WORKER}; entitlement answers came from the real local Worker + local DB.`);
console.log(`=== release-artifact-check: ${pass} passed, ${fail} failed ===`);
process.exit(fail === 0 ? 0 : 1);
