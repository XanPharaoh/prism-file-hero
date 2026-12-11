#!/usr/bin/env node
/**
 * Staging verification probe — anonymous by construction.
 *
 * There is no account to sign in with, no plan to grant, and no token this script could legitimately
 * carry, so it makes plain GET/HEAD/OPTIONS requests to the deployed staging Worker and Pages project
 * and asserts what a visitor would get: the free pages serve, the routes Plan B3 retired answer 404,
 * and staging is not indexable.
 *
 * Run it after `npm run release:build:staging && PRISM_ARTIFACT_ENV=staging npm run check:release`,
 * against the deployed staging URLs. Override with STAGING_WORKER / STAGING_PAGES.
 */

const WORKER = process.env.STAGING_WORKER || 'https://prism-worker-staging.prismfilehero.workers.dev';
const PAGES = process.env.STAGING_PAGES || 'https://prism-file-hero-staging.pages.dev';

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n} ${e}`)); return c; };

const get = async (base, p, init) => {
  try {
    const r = await fetch(`${base}${p}`, { redirect: 'manual', ...init });
    const body = await r.text().catch(() => '');
    return { status: r.status, body, location: r.headers.get('location'), robots: r.headers.get('x-robots-tag'), type: r.headers.get('content-type'), headers: r.headers };
  } catch (e) {
    return { status: 0, body: String(e).slice(0, 120), headers: new Headers() };
  }
};
const worker = (p, init) => get(WORKER, p, init);
const pages = (p, init) => get(PAGES, p, init);

// ── 1. The Worker is up and has no paid surface left ───────────────────────────────────────
{
  const h = await worker('/api/health');
  ok('health responds on the staging Worker', h.status === 200 && /"ok"/.test(h.body), `status=${h.status}`);
  for (const [route, method] of [['/api/usage', 'GET'], ['/api/usage/summary', 'GET'], ['/api/billing/entitlement', 'GET'], ['/api/execute', 'POST'], ['/api/ai', 'POST']]) {
    const r = await worker(route, method === 'POST' ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' } : undefined);
    ok(`${route} is gone (404), not merely refused`, r.status === 404, `status=${r.status} ${r.body.slice(0, 80)}`);
  }
  const cors = await fetch(`${WORKER}/api/health`, { method: 'OPTIONS', headers: { Origin: PAGES, 'Access-Control-Request-Method': 'GET' } }).then((r) => r.headers.get('access-control-allow-origin')).catch(() => 'threw');
  ok('the staging Worker grants no wildcard origin', cors !== '*', `acao=${cors}`);
}

// ── 2. The staging site serves the free product ────────────────────────────────────────────
{
  const home = await pages('/');
  ok('staging homepage serves', home.status === 200, `status=${home.status}`);
  ok('staging is not indexable (homepage)', /noindex/.test(home.robots || ''), `x-robots-tag=${home.robots}`);
  ok('the homepage carries the security headers', home.headers.has('content-security-policy') && home.headers.has('x-content-type-options'), '');
  ok('the CSP on the served page names no captcha host', !/challenges\.cloudflare\.com/.test(home.headers.get('content-security-policy') || ''), (home.headers.get('content-security-policy') || '').slice(0, 160));
  for (const [page, to] of [['/pricing.html', '/#free'], ['/account.html', '/#free'], ['/usage.html', '/#free'], ['/receipts.html', '/#free'], ['/upgrade.html', '/#free'], ['/download.html', '/#tools']]) {
    const r = await pages(page);
    ok(`${page} redirects to ${to} rather than serving a paid page`, r.status === 301 && (r.location || '') === to, `status=${r.status} location=${r.location}`);
    const bare = await pages(page.replace(/\.html$/, ''));
    ok(`${page.replace(/\.html$/, '')} redirects too (Pages canonicalises first)`, bare.status === 301 || bare.status === 308, `status=${bare.status} location=${bare.location}`);
  }
  for (const gone of ['/app', '/app/']) {
    const r = await pages(gone);
    ok(`${gone} redirects to the site root on staging`, r.status === 301 && r.location === '/', `status=${r.status} location=${r.location}`);
  }
  // Pages canonicalises .html to the extensionless URL with a 308 (the product's own redirect ruling), so
  // the page under test is the one a visitor lands on.
  const toolHtml = await pages('/features/merge-pdf.html');
  const tool = toolHtml.status === 308 ? await pages(toolHtml.location || '/features/merge-pdf') : toolHtml;
  ok('a tool page serves HTML and is not indexable on staging', tool.status === 200 && /text\/html/.test(tool.type || '') && /noindex/.test(tool.robots || ''), `status=${toolHtml.status}->${tool.status} type=${tool.type} robots=${tool.robots}`);
  const missing = await pages('/assets/definitely-missing.js');
  ok('a missing asset is a real 404, not the homepage', missing.status === 404, `status=${missing.status}`);
  const robotsTxt = await pages('/robots.txt');
  ok('robots.txt disallows everything on staging', robotsTxt.status === 200 && /Disallow:\s*\/\s*$/im.test(robotsTxt.body), robotsTxt.body.slice(0, 40));
  const sitemap = await pages('/sitemap.xml');
  const paid = ['pricing', 'account', 'usage', 'receipts', 'upgrade'].filter((p) => sitemap.status === 200 && new RegExp(`<loc>[^<]*${p}`, 'i').test(sitemap.body));
  ok('the staging sitemap advertises no retired paid page', paid.length === 0, paid.join(','));
}

// ── 3. Nothing that requires a credential is reachable ──────────────────────────────────────
{
  for (const p of ['/billing.html', '/upgrade', '/account']) {
    const r = await pages(p, { redirect: 'manual' });
    const landed = r.status === 301 ? (r.location || '') : `status=${r.status}`;
    ok(`${p} cannot be reached as a page`, r.status === 301 || r.status === 404, landed);
  }
  const api = await pages('/api/billing/paypal/webhook', { method: 'POST' });
  // A POST to a static path is 405 on Pages and 404 where the path has no asset: both mean no handler
  // answers here, which is the property this check is about.
  ok('Pages serves no billing webhook (the Worker owns /api/*)', api.status === 405 || api.status === 404, `status=${api.status}`);
}

console.log(`\n=== staging-probe: ${pass} passed, ${fail} failed ===`);
process.exit(fail === 0 ? 0 : 1);
