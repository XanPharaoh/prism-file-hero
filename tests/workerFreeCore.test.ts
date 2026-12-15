/**
 * Plan B / Task B3 — the Worker keeps only its anonymous core.
 *
 * The Worker used to be the authority on who is signed in, what plan they hold, how much they have used
 * and whether PayPal paid. The site stopped asking any of that in Task B2: no shipped page calls it. What
 * has to survive is what a free product still needs — a health probe, CORS, a request-size limit, coarse
 * throttling, and the KV-backed device activation the desktop app uses.
 *
 * Scope ruling (ledger, Task B3): this scans the files the Worker actually ships — `worker/src/**.ts`
 * plus `worker/wrangler.toml` — and nothing else. `scripts/*.mjs` are Task B5's declared file list, and
 * `supabase/migrations/*.sql` are immutable history that must keep naming the RPCs they created; making
 * this gate repo-wide would ask B3 to delete another task's files or rewrite migration history.
 *
 * The assertions are on shipped text because a handler that is imported but never reached still drags its
 * dependency into the bundle, and a `[vars]` or `secrets:` line in `wrangler.toml` keeps attaching a
 * credential to the deployed Worker. Live behaviour — a retired route answers 404 whether or not a token
 * is presented — is checked over HTTP by `scripts/worker-routes-check.mjs` (`npm run check:worker`), whose
 * route table is read back from that script here so the two cannot drift.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import worker from '../worker/src/index';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORKER = join(ROOT, 'worker');
const SRC = join(WORKER, 'src');
const ROUTE_CHECK = join(ROOT, 'scripts', 'worker-routes-check.mjs');
const INDEX = readFileSync(join(SRC, 'index.ts'), 'utf8');
const TOML = readFileSync(join(WORKER, 'wrangler.toml'), 'utf8');

/** Every TypeScript file the Worker bundles, at any depth under `worker/src`. */
function workerFiles(dir = SRC, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) workerFiles(full, out);
    else if (entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

const shipped = [...workerFiles(), join(WORKER, 'wrangler.toml')];
const rel = (p: string) => p.replace(`${ROOT}/`, '');

/** The names of everything this Worker is no longer allowed to know about. */
const BANNED = [
  'supabase',
  'clerk',
  'jwks',
  '/api/billing',
  '/api/usage',
  '/api/execute',
  'reserve_usage',
  'settle_usage',
  'scheduled(',
  'PAYPAL_WEBHOOK',
];

/** The paid routes, taken from the live check's own table rather than restated here. */
function removedRoutes(): { method: string; path: string }[] {
  const src = readFileSync(ROUTE_CHECK, 'utf8');
  const table = src.match(/const REMOVED = \[([\s\S]*?)\n\];/);
  expect(table, 'the worker route check has no REMOVED route table').not.toBeNull();
  return [...table![1].matchAll(/\{\s*method:\s*'(GET|POST)',\s*path:\s*'([^']+)'\s*\}/g)]
    .map((m) => ({ method: m[1], path: m[2] }));
}

describe('the Worker knows nothing about accounts or billing', () => {
  it('names none of the paid systems in any file it ships', () => {
    const hits: string[] = [];
    for (const file of shipped) {
      const text = readFileSync(file, 'utf8').toLowerCase();
      for (const token of BANNED) {
        if (text.includes(token.toLowerCase())) hits.push(`${rel(file)}: ${token}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('routes none of the retired paths', () => {
    expect(removedRoutes().filter((r) => INDEX.includes(`'${r.path}'`)).map((r) => r.path)).toEqual([]);
  });

  it('deletes the modules that spoke to those systems', () => {
    const retired = [
      'worker/src/usageTracker.ts',
      'worker/src/db.ts',
      'worker/src/jwtValidation.ts',
      'worker/src/billing/paypalApi.ts',
      'worker/src/billing/urls.ts',
    ].filter((p) => existsSync(resolve(ROOT, p)));
    expect(retired).toEqual([]);
  });

  it('declares no billing, auth or database binding in any environment', () => {
    // A `[vars]` line or a secrets entry is how a value stays attached to the deployed Worker. Plan D added
    // the PayPal *names* back on purpose — a donation needs them — so the rule moved from "never name them"
    // to "never give them a value here": `PAYPAL_ENV` and `FRONTEND_URL` are configuration, and the two
    // credentials may only ever appear in a comment telling the owner to run `wrangler secret put`.
    // No environment may keep a cron trigger for a ledger that no longer exists either.
    const banned = ['SUPABASE_', 'CLERK_', 'reserve_usage', 'settle_usage'];
    const hits: string[] = [];
    TOML.split('\n').forEach((line, i) => {
      for (const token of banned) {
        if (line.toUpperCase().includes(token)) hits.push(`worker/wrangler.toml:${i + 1}: ${line.trim()}`);
      }
    });
    expect(hits).toEqual([]);
    expect(TOML).not.toMatch(/^cron\s*=/im);
    // Every environment that serves money or devices must bind its namespace. This is the only thing that
    // catches a deleted `[[kv_namespaces]]` block, and `allowCounter` fails OPEN when the binding is absent —
    // so a lost binding silently un-counts the donation throttle and the activation throttle alike.
    const production = /^\[\[kv_namespaces\]\]\nbinding = "KV"\nid = "4b7542976fcb4b97ba52b08d6f92f73c"/m;
    const staging = /^\[\[env\.staging\.kv_namespaces\]\]\nbinding = "KV"\nid = "638dafd65847402c8271625f9182d582"/m;
    expect(TOML, 'production lost its KV binding, which would un-throttle every anonymous route').toMatch(production);
    expect(TOML, 'staging lost its separate KV namespace and could reach production device records').toMatch(staging);
    // localtest deliberately binds nothing: `allowCounter` returns true without a namespace, which is what
    // lets scripts/worker-routes-check.mjs hammer a route without tripping a throttle it is not testing.
    expect(TOML, 'localtest binding KV would change what the route checks can prove').not.toMatch(/\[\[env\.localtest\.kv_namespaces\]\]/);
  });

  it('names the PayPal credentials only as secrets the owner sets, never as a value', () => {
    for (const name of ['PAYPAL_CLIENT_ID', 'PAYPAL_SECRET']) {
      expect(TOML, `${name} must never be assigned in the config`).not.toMatch(new RegExp(`^\\s*${name}\\s*=`, 'm'));
      expect(TOML, `${name} should be documented as a secret the owner sets`).toContain(name);
    }
    // wrangler does not inherit [vars] into [env.*], so each environment has to restate what it serves
    for (const name of ['PAYPAL_ENV', 'FRONTEND_URL', 'ALLOWED_ORIGINS']) {
      expect(TOML.match(new RegExp(`^${name} =`, 'gm'))?.length ?? 0, `${name} is not restated per environment`).toBeGreaterThanOrEqual(3);
    }
    expect(TOML).toMatch(/^PAYPAL_ENV = "live"/m);
    expect(TOML.match(/^PAYPAL_ENV = "sandbox"/gm)?.length).toBe(2);
    expect(TOML).toMatch(/^FRONTEND_URL = "https:\/\/prismfilehero\.com"/m);
  });

  it('delivers the donation configuration as vars, not as fields of another table', () => {
    // The assertions above count lines, and a line count is blind to TOML table membership: `PAYPAL_ENV` and
    // `FRONTEND_URL` once sat below the `[[kv_namespaces]]` header, so they parsed as fields of the KV binding,
    // wrangler warned "Unexpected fields found in kv_namespaces[0]", and a dry-run deploy listed only KV,
    // ALLOWED_ORIGIN_SUFFIXES and ALLOWED_ORIGINS. A Worker deployed like that cannot take a donation
    // (`worker/src/donations/paypalOrders.ts` throws on a missing FRONTEND_URL) while every text assertion here
    // still passed. This walks the file the way a TOML parser does — assignment belongs to the nearest preceding
    // table header — so a future edit that moves a line into the wrong block fails.
    const tables = new Map<string, string[]>();
    let current = '(root)';
    TOML.split('\n').forEach((raw, i) => {
      const line = raw.trim();
      if (!line || line.startsWith('#')) return;
      const header = line.match(/^\[\[?([a-zA-Z0-9_.\-]+)\]\]?$/);
      if (header) {
        current = `${header[1]}#line${i + 1}${line.startsWith('[[') ? '[]' : ''}`;
        if (!tables.has(current)) tables.set(current, []);
        return;
      }
      const assign = line.match(/^([A-Za-z0-9_\-]+)\s*=/);
      if (assign) {
        if (!tables.has(current)) tables.set(current, []);
        tables.get(current)!.push(assign[1]);
      }
    });

    const named = (predicate: (base: string) => boolean) =>
      [...tables.entries()].filter(([t]) => predicate(t.split('#')[0]));
    const varTables = named((base) => base === 'vars' || base.endsWith('.vars'));
    expect(varTables.map(([t]) => t.split('#')[0]).sort(), 'every environment restates its own vars').toEqual([
      'env.localtest.vars',
      'env.staging.vars',
      'vars',
    ]);
    for (const key of ['PAYPAL_ENV', 'FRONTEND_URL', 'ALLOWED_ORIGINS', 'ALLOWED_ORIGIN_SUFFIXES']) {
      for (const [table, keys] of varTables) {
        expect(keys, `${key} is missing from ${table.split('#')[0]}`).toContain(key);
      }
    }
    // A kv_namespaces entry holds a binding and an id and nothing else: any other key there is a var that
    // silently never reaches the Worker.
    for (const [table, keys] of named((base) => base === 'kv_namespaces' || base.endsWith('.kv_namespaces'))) {
      expect(keys, `${table} carries ${keys.filter((k) => !['binding', 'id'].includes(k)).join(', ')}`).toEqual(
        expect.arrayContaining(['binding', 'id']),
      );
      expect(keys.filter((k) => !['binding', 'id'].includes(k)), `${table} holds a key that is not a KV field`)
        .toEqual([]);
    }
    expect(named((base) => base === 'kv_namespaces').length, 'the production Worker binds KV').toBe(1);
  });
});

describe('the anonymous core still answers', () => {
  it('keeps health, device activation and revoke', () => {
    for (const kept of ["'/api/health'", "'/api/internal/activate'", "'/api/internal/revoke'"]) {
      expect(INDEX, `dropped the kept route ${kept}`).toContain(kept);
    }
    // Step 5's four surviving services: CORS, a bounded body, coarse throttling, the KV device store.
    for (const helper of ['corsHeaders(', 'readBoundedJson(', 'allowCounter(', 'issueDeviceToken(']) {
      expect(INDEX, `dropped ${helper}`).toContain(helper);
    }
  });

  it('gives every unknown path the same 404 instead of authenticating first', () => {
    expect(INDEX).toMatch(/error: 'Not found'[\s\S]{0,120}status: 404/);
    for (const gone of ['verifyJWT(', 'verifyClerkJWT(', 'pgRpc(', 'pgSelectOne(', 'bearer(request)']) {
      expect(INDEX, `still calls ${gone}`).not.toContain(gone);
    }
  });
});

/**
 * The same expectations the live check has, exercised in-process so they are measured on every `npm test`
 * rather than only when the local stack happens to be up. A retired route must answer 404 to a forged
 * bearer exactly as it answers to no token at all: there is no token that unlocks it any more.
 */
describe('the Worker itself answers', () => {
  const dispatch = (path: string, method: string, headers: Record<string, string> = {}, env: unknown = {}) =>
    worker.fetch(new Request(`https://prismfilehero.com${path}`, { method, headers, body: method === 'GET' ? undefined : '{}' }), env as any);

  it.each(removedRoutes())('404s $method $path with and without a token', async ({ method, path }) => {
    expect((await dispatch(path, method)).status).toBe(404);
    expect((await dispatch(path, method, { Authorization: 'Bearer forged' })).status).toBe(404);
  });

  it('answers health for anyone', async () => {
    const res = await dispatch('/api/health', 'GET');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('404s a path that never existed', async () => {
    expect((await dispatch('/api/definitely-not-a-route', 'GET')).status).toBe(404);
  });

  it('logs only the error name when something unexpected throws, never the error object', async () => {
    // The one line of this Worker that can see a failure it did not map, and it used to print the whole
    // error — one `throw error` away from writing a provider response (headers, body, ids) into the
    // Workers tail. The log may name the failure class and nothing else.
    const logged: unknown[][] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      logged.push(args);
    });
    const boom = new Error('provider replied with bearer SECRET-VALUE in the body');
    boom.name = 'ProviderBlewUp';
    const env = {
      KV: {
        get: () => {
          throw boom;
        },
        put: async () => {},
      },
    } as any;
    const res = await dispatch('/api/donations/nope', 'GET', {}, env);
    spy.mockRestore();
    expect(res.status, 'the answer is still a plain 500').toBe(500);
    expect(logged.length, 'the failure must be logged exactly once').toBe(1);
    for (const arg of logged[0]) {
      expect(typeof arg, `logged a ${typeof arg} instead of text`).toBe('string');
    }
    const flat = logged[0].join(' ');
    expect(flat, 'the error class is what the operator needs').toContain('ProviderBlewUp');
    expect(flat, 'the error object leaked its message into the log').not.toContain('SECRET-VALUE');
    expect(flat, 'the error object itself was logged').not.toContain('provider replied');
  });

  it('preflights a listed origin and refuses one that is not listed', async () => {
    const env = { ALLOWED_ORIGINS: 'https://prismfilehero.com' } as any;
    const preflight = await worker.fetch(
      new Request('https://prismfilehero.com/api/health', { method: 'OPTIONS', headers: { Origin: 'https://prismfilehero.com' } }),
      env,
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('https://prismfilehero.com');
    expect(preflight.headers.get('access-control-allow-methods')).toContain('POST');
    const hostile = await worker.fetch(
      new Request('https://prismfilehero.com/api/health', { headers: { Origin: 'https://evil.example' } }),
      env,
    );
    expect(hostile.status).toBe(403);
  });
});

describe('the live route check matches what the Worker now is', () => {
  it('carries every retired route from the B0 table', () => {
    expect(removedRoutes().map((r) => `${r.method} ${r.path}`).sort()).toEqual([
      'GET /api/billing/entitlement',
      'GET /api/billing/payments',
      'GET /api/usage',
      'GET /api/usage/summary',
      'POST /api/billing/feedback',
      'POST /api/billing/paypal/cancel',
      'POST /api/billing/paypal/reconcile',
      'POST /api/billing/paypal/resume',
      'POST /api/billing/paypal/subscribe',
      'POST /api/billing/paypal/suspend',
      'POST /api/execute',
      'POST /api/paypal/webhook',
      'POST /api/usage/report',
    ].sort());
  });

  it('probes each retired route with a token and without, and wants 404 both ways', () => {
    const src = readFileSync(ROUTE_CHECK, 'utf8');
    // A token must never be the thing that makes a retired route answer again, so the forged bearer is
    // the point: the old check minted a valid JWT, which only proved the claim checks still worked.
    expect(src).toMatch(/forgeries|forged/i);
    expect(src).toMatch(/=== 404/g);
    expect(src).toContain('REMOVED');
    expect(src).toMatch(/for \(const route of REMOVED\)/);
  });

  it('needs nothing but the Worker', () => {
    const src = readFileSync(ROUTE_CHECK, 'utf8');
    for (const stack of ['.localdev/tokens.json', 'worker/.dev.vars', '/rest/v1', 'service_role']) {
      expect(src, `still requires ${stack}`).not.toContain(stack);
    }
    expect(src).toContain('/api/health');
  });

  it('still fails the run when any expectation is wrong', () => {
    const src = readFileSync(ROUTE_CHECK, 'utf8');
    expect(src).toMatch(/process\.exit\(fail === 0 \? 0 : 1\)/);
    expect(src).toMatch(/fail\+\+/);
  });
});
