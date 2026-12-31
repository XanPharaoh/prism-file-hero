#!/usr/bin/env node
/**
 * Assemble the deployable artifact: the static marketing/tools site in ./site, as it will be served
 * at the root of prismfilehero.com. This is the whole production surface — the React workspace app is
 * NOT published. It was a second, divergent design of the same product, and one site now speaks one
 * design; the app source stays in the repo for the desktop builds and `npm run dev`.
 *
 *   node scripts/build-release.mjs              # assemble ./deploy from ./site
 *   node scripts/build-release.mjs --noindex    # staging: never indexable, staging bindings
 *
 * Rules this enforces, because they are the failure modes that matter:
 *  - retired routes are redirected, not left to rot: `/app` and `/app/*` 301 to the root (PayPal used
 *    to return buyers there, and bookmarks exist), and the retired paid pages 301 to the free section of
 *    the homepage — see REDIRECTS below, which is the one list the router and the test both read;
 *  - the security headers are applied by the router to EVERY response, because a header set only in
 *    _headers was measured missing on the paths the router itself answered;
 *  - /api/* is NOT routed here: the site calls the Worker by absolute origin, so the hosting project
 *    must not proxy or shadow it.
 */
import { cpSync, rmSync, mkdirSync, writeFileSync, existsSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const DEPLOY = join(ROOT, 'deploy');
// The retired pages, in one place: the router below embeds this object and
// tests/communityFreeSite.test.ts reads it back, so a redirect added without a test row (or the reverse)
// fails. `/app` is deliberately not here — it predates this table and redirects to the root.
// Every retired path is keyed twice. Cloudflare Pages canonicalises `X.html` to `X` with a 308 of its own
// (measured on `wrangler pages dev` on 2026-12-03), so the extensionless spelling is where a bookmark or a
// typed URL actually lands; with only the `.html` key, /pricing answered the 404 page.
const REDIRECTS = {
  '/pricing.html': '/#free', '/pricing': '/#free',
  '/upgrade.html': '/#free', '/upgrade': '/#free',
  '/account.html': '/#free', '/account': '/#free',
  '/usage.html': '/#free', '/usage': '/#free',
  '/receipts.html': '/#free', '/receipts': '/#free',
  '/download.html': '/#tools', '/download': '/#tools',
  '/tools.html': '/#tools', '/tools': '/#tools',
};
// Staging must never be indexed; the router has to carry the header itself because responses it
// produces (the /app redirect) bypass _headers.
const NOINDEX = process.argv.includes('--noindex');
// One Worker host per build: a staging artifact must not name the production Worker, and a production
// artifact has no reason to name the staging one. The site reaches the Worker through PRISM.WORKER, which
// the staging build re-points at the same host.
const WORKER_HOST = NOINDEX ? 'https://prism-worker-staging.prismfilehero.workers.dev' : 'https://prism-worker.prismfilehero.workers.dev';
// The origin the built site serves its own responses to. Was `ROBOTS ? "*" : apex`, which gave staging the
// wildcard: production was never affected (its branch was the apex), but neither build may serve one now.
const CORS_ORIGIN = NOINDEX ? 'https://prism-file-hero-staging.pages.dev' : 'https://prismfilehero.com';
// 'unsafe-eval' stays for one measured reason: the vendored OCR worker (site/assets/vendor/tesseract/
// tesseract-worker.min.js) calls `new Function`, and 'wasm-unsafe-eval' does not cover that. Nothing in
// this artifact embeds a captcha or an identity widget, so no third-party script host is permitted and
// frame-src has nothing left to allow.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' " + WORKER_HOST + " https://*.cloudflare.com https://app.posthog.com https://formspree.io; frame-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://formspree.io";
const count = (dir) => { let n = 0, bytes = 0; const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else { n++; bytes += statSync(p).size; } } }; walk(dir); return { n, bytes }; };

if (!existsSync(join(ROOT, 'site', 'index.html'))) { console.error('site/index.html missing — refusing to publish a site with no marketing root.'); process.exit(1); }

rmSync(DEPLOY, { recursive: true, force: true });
mkdirSync(DEPLOY, { recursive: true });

cpSync(join(ROOT, 'site'), DEPLOY, { recursive: true });

// The router must live INSIDE the artifact. `wrangler pages dev deploy` / `pages deploy deploy` run
// from the repo root report "No Functions. Shimming..." for a deploy/functions directory (measured:
// /app/merge-pdf then 404s), because Functions are looked up relative to the CLI's working directory.
// `_worker.js` in the output directory is read from the artifact itself, so CI cannot lose it.
//
// Why not _redirects either: a redirect rule is consulted BEFORE the static-asset lookup, so a
// catch-all answered real missing files with the homepage. Hence this router passes every path
// straight back to the asset store, and only rewrites the retired /app namespace.
writeFileSync(join(DEPLOY, '_worker.js'), [
  '// Prism File Hero release router: the marketing/tools site at /, /app retired to a redirect.',
  'const ROBOTS = ' + String(NOINDEX) + '; // set at build time by --noindex (staging)',
  'const REDIRECTS = ' + JSON.stringify(REDIRECTS) + ';',
  'const CORS_ORIGIN = ' + JSON.stringify(CORS_ORIGIN) + ';',
  // Cache policy lives here because the asset store answers a plain page with max-age=0 must-revalidate
  // and answers its own redirects with nothing at all — so old links, .html spellings and crawler files
  // each cost a full Worker trip forever. Browsers keep revalidating documents; only the edge is given a
  // TTL, so a deploy is still visible on the next navigation.
  'const REDIRECT_CACHE = "public, max-age=2592000";',
  'const PAGE_CACHE = "public, max-age=0, s-maxage=1800, stale-while-revalidate=86400";',
  'const CRAWLER_FILE_CACHE = "public, max-age=0, s-maxage=21600, stale-while-revalidate=604800";',
  'const SECURITY_HEADERS = {',
  '  "access-control-allow-origin": CORS_ORIGIN,',
  '  "content-security-policy": ' + JSON.stringify(CSP) + ',',
  '  "x-content-type-options": "nosniff",',
  '  "referrer-policy": "strict-origin-when-cross-origin",',
  '  "x-frame-options": "DENY",',
  '  "permissions-policy": "camera=(), microphone=(), geolocation=()",',
  '  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",',
  '};',
  'function withSecurity(response) {',
  '  const headers = new Headers(response.headers);',
  '  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);',
  '  // Every redirect in this router is permanent and derived from the path alone, so it is a fact about',
  '  // the site rather than about the request, and both the browser and the edge may remember it.',
  '  if (response.status === 301 && !headers.has("cache-control")) headers.set("cache-control", REDIRECT_CACHE);',
  '  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });',
  '}',
  'export default {',
  '  async fetch(request, env) {',
  '    const url = new URL(request.url);',
  '    const method = request.method.toUpperCase();',
  '    // One canonical host: www duplicates consolidated onto the apex origin with a permanent redirect.',
  '    if (url.hostname === "www.prismfilehero.com" && (method === "GET" || method === "HEAD")) {',
  '      return withSecurity(new Response(null, { status: 301, headers: { location: "https://prismfilehero.com" + url.pathname + url.search } }));',
  '    }',
  '    // The React workspace app is no longer published: the marketing/tools site is the whole',
  '    // product, so an old link or bookmark to /app moves to the root instead of dead-ending.',
  '    if ((url.pathname === "/app" || url.pathname.startsWith("/app/")) && (method === "GET" || method === "HEAD")) {',
  '      return withSecurity(new Response(null, { status: 301, headers: { location: "/" } }));',
  '    }',
  '    // The paid pages are retired with this product. Each answers 301 with the free section of the',
  '    // homepage, so old bookmarks, search hits and mail links land on something true.',
  '    if (REDIRECTS[url.pathname] && (method === "GET" || method === "HEAD")) {',
  '      return withSecurity(new Response(null, { status: 301, headers: { location: REDIRECTS[url.pathname] } }));',
  '    }',
  // The asset store canonicalises X.html itself, with a 307 it gives no cache-control to — temporary for a
  // URL that never moves back, uncached, and a weaker signal than the canonical tag on the page it points at.
  '    if (url.pathname.endsWith(".html") && (method === "GET" || method === "HEAD")) {',
  '      const bare = url.pathname.slice(0, -5);',
  '      return withSecurity(new Response(null, { status: 301, headers: { location: (bare === "/index" ? "/" : bare) + url.search } }));',
  '    }',
  '    // Everything else — pages, assets, genuinely missing files — is the asset store, so a missing',
  '    // .js/.css answers 404 instead of receiving the homepage.',
  '    const res = await env.ASSETS.fetch(request);',
  '    let assetRes = res;',
  '    // Fingerprinted asset URLs cache for a year in the browser; unversioned assets revalidate in the',
  '    // browser but stay fresh at the edge for a day. Documents and the two crawler files get an edge TTL',
  '    // too, which the asset store left them without.',
  '    if (res.status === 200 && (method === "GET" || method === "HEAD")) {',
  '      const contentType = res.headers.get("content-type") || "";',
  '      let policy = "";',
  '      if (url.pathname.startsWith("/assets/")) {',
  '        policy = url.searchParams.has("v")',
  '          ? "public, max-age=31536000, immutable"',
  '          : "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800";',
  '      } else if (contentType.indexOf("text/html") >= 0) {',
  '        policy = PAGE_CACHE;',
  '      } else if (url.pathname === "/robots.txt" || url.pathname === "/sitemap.xml") {',
  '        policy = CRAWLER_FILE_CACHE;',
  '      }',
  '      if (policy) {',
  '        const cacheHeaders = new Headers(res.headers);',
  '        cacheHeaders.set("cache-control", policy);',
  '        assetRes = new Response(res.body, { status: res.status, statusText: res.statusText, headers: cacheHeaders });',
  '      }',
  '    }',
  "    if (ROBOTS && !assetRes.headers.has('x-robots-tag')) {",
  '      const h = new Headers(assetRes.headers);',
  "      h.set('x-robots-tag', 'noindex, nofollow, noarchive');",
  '      return withSecurity(new Response(assetRes.body, { status: assetRes.status, statusText: assetRes.statusText, headers: h }));',
  '    }',
  '    return withSecurity(assetRes);',
  '  },',
  '};',
  '',
].join('\n'));
writeFileSync(join(DEPLOY, '_redirects'), '# No catch-all rule: every path is resolved by _worker.js against the asset store, so a real 404 stays a 404.\n');

// Staging must never carry a production binding. The marketing bundle embeds the live Worker origin, so
// it is re-pointed in the copied artifact from .env.staging — the source file, and therefore production, is
// untouched. There is no Clerk binding left to rewrite: the SDK left the site in Task B1.
if (NOINDEX) {
  const envFile = '.env.staging';
  if (!existsSync(envFile)) {
    console.error('--noindex requires .env.staging (VITE_WORKER_URL) so staging cannot inherit production bindings');
    process.exit(2);
  }
  const read = (key) => (readFileSync(envFile, 'utf8').match(new RegExp(`^${key}=(.*)$`, 'm')) || [])[1]?.trim() || '';
  const worker = read('VITE_WORKER_URL');
  const dataFile = join(DEPLOY, 'assets', 'features.data.js');
  if (!worker) { console.error('.env.staging is missing VITE_WORKER_URL'); process.exit(2); }
  let src = readFileSync(dataFile, 'utf8');
  const before = src;
  // No comments are injected: the value sits inside an object literal, and a trailing
  // `//` there swallows the closing brace (measured, not hypothetical).
  src = src.replace(/var WORKER = "[^"]*";/, `var WORKER = "${worker}";`);
  if (src === before) { console.error('staging rewrite found no production bindings to replace — the artifact layout changed'); process.exit(2); }
  writeFileSync(dataFile, src);
  console.log('staging: marketing bundle re-pointed at the staging Worker');
}

// Browser hardening applies to production and staging. Staging adds noindex on top.
writeFileSync(join(DEPLOY, '_headers'), [
  '/*',
  '  Access-Control-Allow-Origin: ' + CORS_ORIGIN,
  `  Content-Security-Policy: ${CSP}`,
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  X-Frame-Options: DENY',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
  '  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload',
  ...(process.argv.includes('--noindex') ? ['  X-Robots-Tag: noindex, nofollow, noarchive'] : []),
  '',
].join('\n'));
writeFileSync(join(DEPLOY, '.assetsignore'), '_worker.js\n_headers\n_redirects\n.assetsignore\n');
if (process.argv.includes('--noindex')) {
  writeFileSync(join(DEPLOY, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  console.log('noindex: deploy/_headers + disallow-all robots.txt written');
}

const all = count(DEPLOY);
console.log(`\ndeploy/ assembled: ${all.n} files, ${(all.bytes / 1e6).toFixed(1)} MB — the marketing/tools site at /, nothing else`);
console.log('\nverify locally (no deployment):');
console.log('  npx wrangler pages dev deploy --port 8790');
console.log('  curl -s -o /dev/null -w "%{http_code} %{redirect_url}\\n" http://127.0.0.1:8790/app/merge-pdf   # must be 301 to /');
