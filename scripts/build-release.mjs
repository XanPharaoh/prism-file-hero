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
 *    to return buyers there, and bookmarks exist), and `/download.html` 301s to `/pricing.html`
 *    because every upgrade CTA pointed at it until the checkout page replaced it;
 *  - the security headers are applied by the router to EVERY response, because a header set only in
 *    _headers was measured missing on the paths the router itself answered;
 *  - /api/* is NOT routed here: the site calls the Worker by absolute origin, so the hosting project
 *    must not proxy or shadow it.
 */
import { cpSync, rmSync, mkdirSync, writeFileSync, existsSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const DEPLOY = join(ROOT, 'deploy');
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com https://static.cloudflareinsights.com https://clerk.prismfilehero.com https://*.clerk.accounts.dev; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://prism-worker.prismfilehero.workers.dev https://prism-worker-staging.prismfilehero.workers.dev https://*.supabase.co https://integrate.api.nvidia.com https://*.cloudflare.com https://app.posthog.com https://clerk.prismfilehero.com https://*.clerk.accounts.dev https://formspree.io; frame-src 'self' https://challenges.cloudflare.com https://clerk.prismfilehero.com https://*.clerk.accounts.dev; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://formspree.io";
// Staging must never be indexed; the router has to carry the header itself because responses it
// produces (the /app redirect) bypass _headers.
const NOINDEX = process.argv.includes('--noindex');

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
  'const CORS_ORIGIN = ROBOTS ? "*" : "https://prismfilehero.com";',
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
  '  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });',
  '}',
  'export default {',
  '  async fetch(request, env) {',
  '    const url = new URL(request.url);',
  '    const method = request.method.toUpperCase();',
  '    // The React workspace app is no longer published. Old links, bookmarks and the PayPal return',
  '    // target all move to the root, which carries the payment confirmation itself.',
  '    if ((url.pathname === "/app" || url.pathname.startsWith("/app/")) && (method === "GET" || method === "HEAD")) {',
  '      return withSecurity(new Response(null, { status: 301, headers: { location: "/" } }));',
  '    }',
  '    // The download page was the destination of every upgrade CTA while offering installers that',
  '    // publish nothing. It is gone; its traffic goes to the page that actually sells something.',
  '    if (url.pathname === "/download.html" && (method === "GET" || method === "HEAD")) {',
  '      return withSecurity(new Response(null, { status: 301, headers: { location: "/pricing.html" } }));',
  '    }',
  '    // Everything else — pages, assets, genuinely missing files — is the asset store, so a missing',
  '    // .js/.css answers 404 instead of receiving the homepage.',
  '    const res = await env.ASSETS.fetch(request);',
  "    if (ROBOTS && !res.headers.has('x-robots-tag')) {",
  '      const h = new Headers(res.headers);',
  "      h.set('x-robots-tag', 'noindex, nofollow, noarchive');",
  '      return withSecurity(new Response(res.body, { status: res.status, headers: h }));',
  '    }',
  '    return withSecurity(res);',
  '  },',
  '};',
  '',
].join('\n'));
writeFileSync(join(DEPLOY, '_redirects'), '# No catch-all rule: every path is resolved by _worker.js against the asset store, so a real 404 stays a 404.\n');

// Staging must never carry a production binding, and the marketing bundle embeds two: the live
// Worker origin and the live Clerk publishable key (site/assets/features.data.js). Rewrite them in
// the copied artifact from .env.staging — the source file, and therefore production, is untouched.
if (NOINDEX) {
  const envFile = '.env.staging';
  if (!existsSync(envFile)) {
    console.error('--noindex requires .env.staging (VITE_WORKER_URL + VITE_CLERK_PUBLISHABLE_KEY) so staging cannot inherit production bindings');
    process.exit(2);
  }
  const read = (key) => (readFileSync(envFile, 'utf8').match(new RegExp(`^${key}=(.*)$`, 'm')) || [])[1]?.trim() || '';
  const worker = read('VITE_WORKER_URL');
  const clerkKey = read('VITE_CLERK_PUBLISHABLE_KEY');
  const dataFile = join(DEPLOY, 'assets', 'features.data.js');
  if (!worker || !clerkKey) { console.error('.env.staging is missing VITE_WORKER_URL or VITE_CLERK_PUBLISHABLE_KEY'); process.exit(2); }
  let src = readFileSync(dataFile, 'utf8');
  const before = src;
  // No comments are injected: the publishable key sits inside an object literal, and a trailing
  // `//` there swallows the closing brace (measured, not hypothetical).
  src = src.replace(/var WORKER = "[^"]*";/, `var WORKER = "${worker}";`);
  src = src.replace(/clerkPublishableKey: "[^"]*"/, `clerkPublishableKey: "${clerkKey}"`);
  if (src === before) { console.error('staging rewrite found no production bindings to replace — the artifact layout changed'); process.exit(2); }
  writeFileSync(dataFile, src);
  console.log('staging: marketing bundle re-pointed at the staging Worker and the Clerk development instance');
}

// Browser hardening applies to production and staging. Staging adds noindex on top.
writeFileSync(join(DEPLOY, '_headers'), [
  '/*',
  ...(NOINDEX ? ['  Access-Control-Allow-Origin: *'] : ['  Access-Control-Allow-Origin: https://prismfilehero.com']),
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
