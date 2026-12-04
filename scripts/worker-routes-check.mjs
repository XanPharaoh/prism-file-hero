#!/usr/bin/env node
/**
 * Plan B / Task B3 — exercise the REAL Worker over HTTP (via `wrangler dev --env localtest`).
 *
 * Proves the two halves of the anonymous core: the routes that used to require a signed-in, paying user
 * now answer 404 to everyone, and the routes a free product still serves answer correctly. Nothing here
 * authenticates, so nothing here needs a database, a JWKS stand-in, or a token — the only prerequisite is
 * a Worker listening on :8788.
 *
 * A retired route must give the same answer to a forged bearer as to no header at all. That is the point
 * of sending both: the old check minted a correctly signed token and proved the claim checks still
 * rejected bad ones, which only made sense while the Worker granted anything based on a token.
 */
const WORKER = process.env.WORKER_URL || 'http://127.0.0.1:8788';   // `--env localtest`

/** Everything Task B3 deletes, from the `## Routes before` table in docs/superpowers/plans/notes/B-discovery.md. */
const REMOVED = [
  { method: 'POST', path: '/api/paypal/webhook' },
  { method: 'POST', path: '/api/billing/paypal/subscribe' },
  { method: 'GET', path: '/api/billing/entitlement' },
  { method: 'GET', path: '/api/billing/payments' },
  { method: 'POST', path: '/api/billing/feedback' },
  { method: 'POST', path: '/api/billing/paypal/cancel' },
  { method: 'POST', path: '/api/billing/paypal/suspend' },
  { method: 'POST', path: '/api/billing/paypal/resume' },
  { method: 'POST', path: '/api/billing/paypal/reconcile' },
  { method: 'GET', path: '/api/usage' },
  { method: 'POST', path: '/api/execute' },
  { method: 'POST', path: '/api/usage/report' },
  { method: 'GET', path: '/api/usage/summary' },
];

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n} ${e}`)); };

const call = (path, method, headers = {}) =>
  fetch(`${WORKER}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: method === 'GET' || method === 'HEAD' ? undefined : '{}' });

// 1. health — anonymous, and the only route that is not throttled. Everything below assumes it answered.
try {
  const r = await call('/api/health', 'GET');
  ok('health: GET /api/health → 200 ok', r.status === 200 && (await r.json()).status === 'ok', `status=${r.status}`);
} catch {
  console.error(`FAIL cannot reach a Worker at ${WORKER} — start one first: cd worker && npx wrangler dev --env localtest --port 8788`);
  process.exit(1);
}

// 2. every retired paid route is gone for every caller.
for (const route of REMOVED) {
  const anon = await call(route.path, route.method);
  ok(`${route.method} ${route.path} with no token → 404 (route removed)`, anon.status === 404, `status=${anon.status}`);
  const forged = await call(route.path, route.method, { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJhbnlvbmUifQ.z' });
  ok(`${route.method} ${route.path} with a bearer → 404 (no token unlocks it)`, forged.status === 404, `status=${forged.status}`);
}

// 3. a path that never existed.
{
  const r = await call('/api/definitely-not-a-route', 'GET');
  ok('unknown: GET /api/definitely-not-a-route → 404', r.status === 404, `status=${r.status}`);
}

// 4. the CORS gate is still a gate.
{
  const preflight = await fetch(`${WORKER}/api/health`, { method: 'OPTIONS', headers: { Origin: 'https://prismfilehero.com' } });
  // Which origins are listed is per-environment (the localtest Worker reads its own allowlist), so this
  // asserts the preflight contract itself; tests/workerFreeCore.test.ts pins the echo for a known list.
  ok('cors: preflight → 204 advertising the methods', preflight.status === 204 && (preflight.headers.get('access-control-allow-methods') || '').includes('POST'), `status=${preflight.status}`);
  const hostile = await call('/api/health', 'GET', { Origin: 'https://evil.example' });
  ok('cors: a request from an unknown origin → 403', hostile.status === 403, `status=${hostile.status}`);
}

// 5. the donation routes are anonymous and refuse before anything can reach a payment provider.
//
//    NOTHING HERE SENDS A VALID CREATE. A local Worker reads its PayPal settings from the operator's
//    `.dev.vars.localtest` (git-ignored, and on this machine it holds real sandbox credentials), so a request
//    that passed validation would open a genuine PayPal order — measured on 2026-12-04, when an earlier draft
//    of this check did exactly that and got back a 200 with an approval URL. Money did not move: the order was
//    CREATED, never captured, and PayPal lets it expire. The checks below are only the answers the Worker can
//    give before it has spoken to PayPal at all — origin, shape and path — so this file stays safe to run in CI
//    and on a laptop with credentials in it.
{
  const postJson = (path, body, headers = {}) =>
    fetch(`${WORKER}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

  const badAmount = await postJson('/api/donations/paypal/orders', { amount: '1.00' });
  const badText = await badAmount.text();
  ok('donate: create with an amount outside the presets → 400, no credentials needed', badAmount.status === 400, `status=${badAmount.status}`);
  ok('donate: the 400 body names no provider', !/stack|paypal|api-m\.|sandbox/i.test(badText), badText.slice(0, 80));

  const extraField = await postJson('/api/donations/paypal/orders', { amount: '5.00', plan: 'pro' });
  ok('donate: a body with an unknown field → 400 (no free-form payment request)', extraField.status === 400, `status=${extraField.status}`);

  const badId = await postJson('/api/donations/paypal/orders/abc/capture', {});
  ok('donate: capture with a malformed order reference → 400', badId.status === 400, `status=${badId.status}`);

  const extra = await postJson('/api/donations/paypal/orders/ABCDEFGHIJ12/capture/extra', {});
  ok('donate: a path under /api/donations/ with no handler → 404', extra.status === 404, `status=${extra.status}`);

  const hostile = await postJson('/api/donations/paypal/orders', { amount: '5.00' }, { Origin: 'https://evil.example' });
  ok('donate: an unknown origin → 403 before any provider call', hostile.status === 403, `status=${hostile.status}`);

  const withBearer = await postJson('/api/donations/paypal/orders', { amount: '1.00' }, { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJhbnlvbmUifQ.z' });
  ok('donate: a bearer token changes nothing about the answer', withBearer.status === 400, `status=${withBearer.status}`);
}

console.log(`\n=== worker-routes-check: ${pass} passed, ${fail} failed ===`);
process.exit(fail === 0 ? 0 : 1);
