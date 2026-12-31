#!/usr/bin/env node
/**
 * Verifies the ASSEMBLED release artifact (./deploy) the way the site Worker will serve it — not by
 * checking for a 200, but by booting the built bundle and asserting what actually renders.
 *
 *   npm run release:build && npm run check:release
 *
 * The Pages server is started and stopped by this script, and it refuses to start on a port that
 * already answers: a leftover `pages dev` from an earlier session silently supplied a *different*
 * artifact to the checks (measured — a three-day-old server on :8790 served the retired /app bundle).
 *
 * This artifact has no account, no plan and no payment surface to verify, so nothing here needs a
 * session, a token, or a database. The one live server it still asks for is the local Worker on
 * :8787: the four routes Plan B3 retired must answer 404 there, and a 404 from a Worker that is not
 * running at all is not evidence. If it is not listening, this gate says so and stops.
 */
import { chromium } from 'playwright';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { RETIRED_FEATURE_SLUGS } from './retired-feature-slugs.mjs';

const PORT = Number(process.env.PAGES_PORT || 8790);
const PAGES = process.env.PAGES_URL || `http://127.0.0.1:${PORT}`;
const LOCAL_WORKER = process.env.WORKER_URL || 'http://127.0.0.1:8787';
const PROD_WORKER_RE = /prism-worker\.prismfilehero\.workers\.dev/;

// The five pages Plan B1 deleted. They are named here because a page can vanish while its links,
// its redirect, and its assertion all survive.
const PAID_PAGES = ['pricing', 'account', 'usage', 'receipts', 'upgrade'];
// Where each retired path must land, read back from the builder's own table rather than restated.
const RETIRED_ROUTES = ['/api/usage', '/api/billing', '/api/execute', '/api/ai'];

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n} ${e}`)); return c; };

const buildSrc = readFileSync('scripts/build-release.mjs', 'utf8');
const redirectTable = Object.fromEntries(
  Array.from((buildSrc.match(/const REDIRECTS = \{([\s\S]*?)\n\};/)?.[1] ?? '').matchAll(/['"](\/[^'"]+)['"]:\s*['"]([^'"]+)['"]/g))
    .map((m) => [m[1], m[2]]),
);
ok('the builder still owns one redirect table', Object.keys(redirectTable).length >= 12, `keys=${Object.keys(redirectTable).length}`);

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

// The Worker must be genuinely listening before anything probes it.
try {
  const h = await fetch(`${LOCAL_WORKER}/api/health`, { signal: AbortSignal.timeout(4000) });
  ok('the local Worker answers on ' + LOCAL_WORKER, h.status === 200, `status=${h.status}`);
  await h.body?.cancel?.();
} catch (e) {
  ok('the local Worker answers on ' + LOCAL_WORKER, false, 'start it first: npx wrangler dev --port 8787');
  console.error(`FATAL ${LOCAL_WORKER} is not answering (/api/health): ${String(e).slice(0, 120)} — the 404 checks below need the real Worker.`);
  process.exit(2);
}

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
for (const path of ['/', '/tools.html', '/assets/site.js']) {
  const response = await fetch(`${PAGES}${path}`);
  const missing = REQUIRED_HEADERS.filter((name) => !response.headers.has(name));
  const cors = response.headers.get('access-control-allow-origin');
  const csp = response.headers.get('content-security-policy') || '';
  ok(`${path} carries the browser security headers`, missing.length === 0, `missing=${missing.join(',')}`);
  ok(`${path} does not allow wildcard CORS`, cors !== '*', `cors=${cors}`);
  ok(`${path} has a restrictive CSP connect policy`, /connect-src/.test(csp) && !/connect-src[^;]*https:\s*(?:;|$)/.test(csp), csp.slice(0, 160));
  ok(`${path} permits the Cloudflare Insights beacon`, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/.test(csp), csp.slice(0, 180));
  // Nothing in this product embeds a captcha or an identity widget, so the CSP must not vouch for a
  // third-party host that no code talks to any more.
  ok(`${path}'s CSP names no captcha or identity host`, !/challenges\.cloudflare\.com/.test(csp) && !/clerk/i.test(csp), csp.slice(0, 200));
  await response.body?.cancel?.();
}
for (const path of ['/features/merge-pdf.html', '/features/bank-statement-to-xlsx.html', '/404.html', '/financial.html', '/legal.html', '/support.html']) {
  const d = await doc(path);
  ok(`page ${path} serves the marketing document`, !d.isApp && /PDF|tool|statement|Prism|support|financ/i.test(d.text), d.text.slice(0, 60));
}

// 2c. The cache policy is part of the artifact, not a wish: the asset store alone would answer documents
//     with max-age=0 must-revalidate, `.html` with an uncached 307, and the /app redirect with nothing.
//     Locally there is no edge cache to hit, so this asserts the headers the router emits; the deployed
//     HIT/MISS behaviour is a separate probe against prismfilehero.com.
async function head(path) {
  const r = await fetch(`${PAGES}${path}`, { redirect: 'manual' });
  await r.body?.cancel?.();
  return { status: r.status, location: r.headers.get('location') || '', cache: r.headers.get('cache-control') || '' };
}
for (const path of ['/features/merge-pdf.html', '/financial.html', '/app/merge-pdf', '/pricing']) {
  const h = await head(path);
  ok(`${path} redirects permanently and cacheably`, h.status === 301 && /max-age=\d{5,}/.test(h.cache),
    `status=${h.status} location=${h.location} cache-control=${h.cache || '(none)'}`);
}
{
  const h = await head('/features/merge-pdf.html');
  ok('the .html spelling points at the canonical extensionless URL', h.location === '/features/merge-pdf', `location=${h.location}`);
}
const CACHE_EXPECT = [
  ['/', /s-maxage=1800/, 'the document gets an edge TTL while the browser still revalidates'],
  ['/assets/site.js', /s-maxage=86400/, 'an unversioned asset stays fresh at the edge for a day'],
  ['/assets/site.js?v=deadbeef', /max-age=31536000, immutable/, 'a fingerprinted asset is immutable for a year'],
  ['/robots.txt', /s-maxage=21600/, 'crawlers get a cached robots.txt'],
  ['/sitemap.xml', /s-maxage=21600/, 'crawlers get a cached sitemap'],
];
for (const [path, want, why] of CACHE_EXPECT) {
  const h = await head(path);
  ok(`${path} is 200 and ${why}`, h.status === 200 && want.test(h.cache), `status=${h.status} cache-control=${h.cache || '(none)'}`);
}
// A service worker given an edge TTL keeps serving an old shell after a deploy, so it keeps the asset
// store's revalidate-always answer and nothing is added to it.
{
  const h = await head('/sw.js');
  ok('the service worker is never given an edge TTL', h.status === 200 && !/s-maxage/.test(h.cache), `cache-control=${h.cache || '(none)'}`);
}

// 3. the paid pages are gone from the artifact, and every retired path lands on a free one.
for (const page of PAID_PAGES) {
  ok(`deploy/${page}.html is not published`, !existsSync(join('deploy', `${page}.html`)), '');
}
for (const [from, to] of Object.entries(redirectTable)) {
  const r = await fetch(`${PAGES}${from}`, { redirect: 'manual' });
  const location = r.headers.get('location') || '';
  await r.body?.cancel?.();
  ok(`${from} is a 301 to ${to}`, r.status === 301 && location === to, `status=${r.status} location=${location}`);
}

// 4. no billing, usage, execution or AI surface exists on either half of the deployment.
for (const route of RETIRED_ROUTES) {
  const onPages = await fetch(`${PAGES}${route}`).then((r) => { r.body?.cancel?.(); return r.status; }).catch(() => 0);
  ok(`Pages does not serve ${route}`, onPages === 404, `status=${onPages}`);
  const onWorker = await fetch(`${LOCAL_WORKER}${route}`, { method: route === '/api/execute' || route === '/api/ai' ? 'POST' : 'GET' })
    .then((r) => { r.body?.cancel?.(); return r.status; }).catch(() => 0);
  ok(`the Worker does not serve ${route}`, onWorker === 404, `status=${onWorker}`);
}
const apiOnPages = await fetch(`${PAGES}/api/health`).then((r) => r.status).catch(() => 0);
ok('Pages does not serve /api/* (Worker origin stays separate)', apiOnPages === 404, `status=${apiOnPages}`);

// 5. A missing file is an error, not some other page (the failure mode a naive SPA fallback creates).
//    Every pruned feature page is probed, not one of them: a router that special-cased the slug it happened
//    to test would leave the other six answering someone else's HTML.
const MISSING_PATHS = [
  '/assets/does-not-exist.js',
  '/assets/does-not-exist.css',
  '/definitely-not-here.html',
  ...RETIRED_FEATURE_SLUGS.map((slug) => `/features/${slug}.html`),
];
ok('the retired-feature list is still the seven pruned slugs', RETIRED_FEATURE_SLUGS.length === 7, `count=${RETIRED_FEATURE_SLUGS.length}`);
for (const missing of MISSING_PATHS) {
  const r = await fetch(`${PAGES}${missing}`);
  const body = await r.text();
  const isAppDoc = /id="root"/.test(body) && /\/app\/assets\/index-/.test(body);
  ok(`missing file ${missing} returns an error, not another page`, r.status === 404 && !isAppDoc, `status=${r.status} appDoc=${isAppDoc}`);
}

// 6. The router travels inside the artifact (a deploy/functions directory is resolved relative to
//    the CLI's working directory and silently disappears from a repo-root `pages deploy deploy`).
const routerSrc = existsSync('deploy/_worker.js') ? readFileSync('deploy/_worker.js', 'utf8') : '';
ok('artifact carries its own router at deploy/_worker.js', routerSrc.includes('ASSETS') && routerSrc.includes('SECURITY_HEADERS'), '');
ok('the router sends /app back to the root', /\/app/.test(routerSrc) && /301/.test(routerSrc), '');
ok('the router carries the retired paid paths', PAID_PAGES.every((p) => routerSrc.includes(`/${p}`)), '');
ok('no stray functions/ directory that CI could fail to detect', !existsSync('deploy/functions'), '');
const webConfig = existsSync('wrangler.web.toml') ? readFileSync('wrangler.web.toml', 'utf8') : '';
ok('site Worker config serves assets through the security router', /run_worker_first\s*=\s*true/.test(webConfig) && /binding\s*=\s*"ASSETS"/.test(webConfig), '');
ok('site Worker owns both production custom domains', /pattern\s*=\s*"prismfilehero\.com"/.test(webConfig) && /pattern\s*=\s*"www\.prismfilehero\.com"/.test(webConfig), '');
const assetsIgnore = existsSync('deploy/.assetsignore') ? readFileSync('deploy/.assetsignore', 'utf8') : '';
ok('Worker asset upload excludes Pages-only routing files', /^_worker\.js$/m.test(assetsIgnore) && /^_headers$/m.test(assetsIgnore) && /^_redirects$/m.test(assetsIgnore), '');

// 7. Nothing from the paid era may survive in what gets published — not as a file, not as a string.
//    A page can be deleted while the links to it survive in 43 generated files, so the scan covers the
//    whole artifact. The router is excluded from the dead-link scan because naming the path is exactly
//    how it issues the 301 — that is a redirect rule, not a link, and a check that cannot tell the two
//    apart gets disabled instead of corrected.
const SYNTHETIC_MARKERS = ['127.0.0.1:8799', 'localhost:8799', '127.0.0.1:8787', '127.0.0.1:8788', 'localhost:8787', 'localhost:8788', '127.0.0.1:5173', '127.0.0.1:5174', 'localtest', '/mint?sub='];
const offenders = [];
const deadLinks = [];
const paidStrings = [];
const clerkFiles = [];
const scan = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) { scan(p); continue; }
    if (/clerk/i.test(entry.name)) clerkFiles.push(p);
    if (/\.(js|mjs|css|html|json|webmanifest|svg|png|jpg|txt|xml|pdf|wasm|map)$/i.test(entry.name)) {
      const buf = readFileSync(p);
      if (buf.length > 4_000_000) continue;
      const s = buf.toString('latin1');
      for (const marker of SYNTHETIC_MARKERS) {
        if (s.includes(marker)) offenders.push(`${p} contains ${marker}`);
      }
      if (p !== join('deploy', '_worker.js') && !/vendor\//.test(p)) {
        for (const page of [...PAID_PAGES, 'download']) {
          if (new RegExp(`\\b${page}\\.html\\b`).test(s)) deadLinks.push(`${p} -> ${page}.html`);
        }
      }
      if (!/vendor\//.test(p) && /(api\/billing|api\/usage|clerk\.accounts|supabase\.co|\.supabase\.|VITE_CLERK_|VITE_SUPABASE_)/.test(s)) {
        paidStrings.push(p);
      }
    }
  }
};
scan('deploy');
ok('no stand-in JWKS, localtest env or local Worker origin anywhere in the artifact', offenders.length === 0, offenders.slice(0, 3).join(' | '));
ok('nothing in the artifact still links to a retired paid page', deadLinks.length === 0 && PAID_PAGES.every((p) => !existsSync(join('deploy', `${p}.html`))), deadLinks.slice(0, 3).join(' | '));
ok('no billing, usage, Clerk or Supabase origin survives in the published text', paidStrings.length === 0, paidStrings.slice(0, 3).join(' | '));
ok('no Clerk file is vendored into the artifact', clerkFiles.length === 0, clerkFiles.slice(0, 3).join(' | '));

// 7b. A staging artifact must carry no production binding at all. The first staging build shipped
// with the live Worker host baked in, because the release build reads .env.production — this is the
// check that would have caught it.
//
// The markers are the exact values from .env.production, not prefixes: a guard that fires on library
// internals gets disabled rather than fixed.
if (process.env.PRISM_ARTIFACT_ENV === 'staging') {
  const prodEnv = Object.fromEntries((existsSync('.env.production') ? readFileSync('.env.production', 'utf8') : '')
    .split('\n').filter((l) => /=/.test(l) && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
  // Named so a leak can be reported without echoing the value into a log or a terminal capture.
  const PROD_MARKERS = [
    ['VITE_WORKER_URL', prodEnv.VITE_WORKER_URL],
    ['VITE_POSTHOG_KEY', prodEnv.VITE_POSTHOG_KEY],
  ].filter(([, v]) => typeof v === 'string' && v.length > 8);
  ok('production values are readable from .env.production for the guard', PROD_MARKERS.length >= 2, `markers=${PROD_MARKERS.length}`);
  const leaks = [];
  const present = { stagingWorker: false, noindex: false };
  const scanProd = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) { scanProd(p); continue; }
      if (!/\.(js|mjs|css|html|json|webmanifest|txt)$/i.test(entry.name)) continue;
      const s = readFileSync(p).toString('latin1');
      for (const [name, value] of PROD_MARKERS) if (s.includes(value)) leaks.push(`${p} contains the production ${name}`);
      if (s.includes('prism-worker-staging.prismfilehero.workers.dev')) present.stagingWorker = true;
      if (p.endsWith('_headers') || p.endsWith('_worker.js')) { if (/noindex/.test(s)) present.noindex = true; }
    }
  };
  scanProd('deploy');
  ok('staging artifact leaks no production Worker host or analytics token', leaks.length === 0, leaks.slice(0, 3).join(' | '));
  ok('staging artifact points at the staging Worker', present.stagingWorker, '');
  ok('staging artifact instructs robots not to index', present.noindex, '');
}

// 7c. The donation surface: a page that exists, stays unindexed, and brings no PayPal code with it.
//     A donation is the only money this product touches, and it moves through this Worker's own routes.
//     A merchant-hosted PayPal button would add a third-party origin to the CSP and a script this project
//     does not audit — so the artifact must not contain one, even if some future page asks for it.
{
  const files = [];
  const walkAll = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walkAll(p);
      else files.push(p);
    }
  };
  walkAll('deploy');
  const staticFiles = files.filter((f) => /\.(html|js|mjs|css|json|webmanifest|xml|txt|ico|svg)$/i.test(f));
  const donate = 'deploy/donate.html';
  ok('the donation page ships', existsSync(donate), '');
  ok('the donation page is noindex', existsSync(donate) && /name="robots" content="noindex"/.test(readFileSync(donate, 'utf8')), '');
  ok('the donation page is not in the sitemap', !/donate/.test(readFileSync('deploy/sitemap.xml', 'utf8')), '');

  const sdk = [];
  const credentialNames = [];
  for (const f of staticFiles) {
    const text = readFileSync(f, 'utf8');
    const lower = text.toLowerCase();
    for (const banned of ['paypal.com/sdk', 'paypalobjects', 'paypal.com/buttons', 'paypal.com/js-sdk']) {
      if (lower.includes(banned)) sdk.push(`${f}: ${banned}`);
    }
    for (const m of lower.matchAll(/<(?:script[^>]*src|iframe[^>]*src)="([^"]*)"/g)) if (/paypal/.test(m[1])) sdk.push(`${f}: ${m[1]}`);
    if (/PAYPAL_CLIENT_ID|PAYPAL_SECRET|PAYPAL_WEBHOOK/.test(text)) credentialNames.push(f);
  }
  ok('no merchant-hosted PayPal code is shipped in the artifact', sdk.length === 0, sdk.slice(0, 3).join(' | '));
  ok('no static file names a PayPal credential variable', credentialNames.length === 0, credentialNames.slice(0, 3).join(' | '));

  const router = readFileSync('deploy/_worker.js', 'utf8');
  const cspPaypal = [];
  for (const directive of ['script-src', 'frame-src', 'connect-src', 'img-src', 'worker-src']) {
    const match = new RegExp(`${directive}[^;"']*`).exec(router);
    if (match && /paypal/i.test(match[0])) cspPaypal.push(`${directive}: ${match[0].slice(0, 80)}`);
  }
  ok('the CSP grants PayPal no host', cspPaypal.length === 0, cspPaypal.join(' | '));

  const workerSrc = readFileSync('worker/src/index.ts', 'utf8');
  const firstDonationRoute = workerSrc.indexOf('/api/donations/');
  const finalNotFound = workerSrc.lastIndexOf("error: 'Not found'");
  // The presence test comes first: `indexOf` returns -1 for a route nobody registered, and -1 sorts before
  // every real offset, so the ordering assertion alone passed happily on a Worker with no donation routes at all.
  ok('the Worker registers the donation routes at all', firstDonationRoute !== -1, 'worker/src/index.ts names no /api/donations/ route');
  ok('the donation routes are registered before the final 404', firstDonationRoute !== -1 && firstDonationRoute < finalNotFound, `donations=${firstDonationRoute} notFound=${finalNotFound}`);
}

// 8. no broken static resources anywhere in the run
ok('no 4xx/5xx asset or script responses during the whole run', netFail.length === 0, netFail.slice(0, 5).join(' | '));
ok('no browser CSP violations during the whole run', cspErrors.length === 0, cspErrors.slice(0, 3).join(' | '));

await browser.close();
console.log(`\nNOTE  the browser's Worker origin was re-pointed to ${LOCAL_WORKER}; the 404 answers above came from the real local Worker, and nothing here needed a database or a session.`);
console.log(`=== release-artifact-check: ${pass} passed, ${fail} failed ===`);
process.exit(fail === 0 ? 0 : 1);
