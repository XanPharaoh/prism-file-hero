/**
 * Plan D Task D3 — the donation routes are anonymous, and that has to be provable.
 *
 * There is no account in this product, so a donation cannot need one: the route must work with no
 * Authorization header, must never read a session, and must never write a record. What it may do is refuse —
 * an unknown origin, a body that is not exactly one preset amount, an order id that is not shaped like one, a
 * provider that says no, and a caller hammering the endpoint.
 *
 * The PayPal client is exercised over its real code path with `fetch` stubbed, so "PayPal is not called" means
 * the order endpoint was never hit, not that a mock was not invoked.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import workerHandler from '../worker/src/index';
import { LIMITS, TTL_SECONDS, WINDOW_SECONDS, retryAfterSeconds, windowStart } from '../worker/src/donations/donationThrottle';

const ROOT = resolve(import.meta.dirname, '..');
const CREATE_PATH = '/api/donations/paypal/orders';
const ORDER_ENDPOINT = '/v2/checkout/orders';

class MemoryKv {
  values = new Map<string, string>();
  async put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void> {
    this.values.set(key, String(value));
    this.ttls = { ...(this.ttls ?? {}), [key]: opts?.expirationTtl };
  }
  async get(key: string, type?: string): Promise<unknown> {
    const value = this.values.get(key) ?? null;
    return type === 'json' && value ? JSON.parse(value as string) : value;
  }
  ttls: Record<string, unknown> = {};
}

const IP = '203.0.113.7';
const ORIGIN = 'https://prismfilehero.com';

let clientIdSeq = 0;
function env(over: Record<string, unknown> = {}) {
  return {
    ALLOWED_ORIGINS: ORIGIN,
    ALLOWED_ORIGIN_SUFFIXES: '',
    PAYPAL_CLIENT_ID: `route-client-${(clientIdSeq += 1)}`,
    PAYPAL_SECRET: 'a-secret-never-returned',
    PAYPAL_ENV: 'sandbox',
    FRONTEND_URL: 'https://prismfilehero.com',
    KV: new MemoryKv(),
    ...over,
  } as any;
}

let providerCalls: string[] = [];
function stubPayPal(orderBody: Record<string, any> = {}) {
  providerCalls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: any, init: any = {}) => {
      const url = String(typeof input === 'string' ? input : input.url);
      providerCalls.push(`${(init.method || 'GET').toUpperCase()} ${url.replace(/^https:\/\/[^/]+/, '')}`);
      if (url.includes('/v1/oauth2/token')) {
        return Response.json({ access_token: 'TOKEN', expires_in: 3600, token_type: 'Bearer' });
      }
      if (url.endsWith(ORDER_ENDPOINT)) {
        return Response.json({
          id: '5O190127TN364715T',
          status: 'PAYER_ACTION_REQUIRED',
          links: [{ rel: 'payer-action', href: 'https://www.sandbox.paypal.com/checkoutnow?token=5O190127TN364715T' }],
          ...orderBody,
        });
      }
      if (url.endsWith('/capture')) {
        return Response.json({
          status: 'COMPLETED',
          purchase_units: [{ payments: { captures: [{ status: 'COMPLETED' }] } }],
        });
      }
      // the order read-back before capture
      return Response.json({
        id: '5O190127TN364715T',
        status: 'APPROVED',
        intent: 'CAPTURE',
        purchase_units: [
          {
            custom_id: 'prism-community-donation-v1',
            amount: { currency_code: 'USD', value: '5.00' },
          },
        ],
      });
    }),
  );
}

const post = (path: string, body: BodyInit | null, env_, headers: Record<string, string> = {}) =>
  workerHandler.fetch(
    new Request(`https://worker.example${path}`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'cf-connecting-ip': IP, 'content-type': 'application/json', ...headers },
      body,
      // @ts-expect-error - duplex is required for a streamed body in undici
      duplex: 'half',
    }),
    env_,
  );

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe('POST /api/donations/paypal/orders', () => {
  it('works with no credentials at all', async () => {
    stubPayPal();
    const response = await post(CREATE_PATH, JSON.stringify({ amount: '5.00' }), env());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(['approvalUrl', 'orderId']);
    expect(body.orderId).toBe('5O190127TN364715T');
    expect(providerCalls.some((c) => c.endsWith(ORDER_ENDPOINT))).toBe(true);
  });

  it('creates an order for a custom amount in the allowed range, to the cent', async () => {
    stubPayPal();
    const response = await post(CREATE_PATH, JSON.stringify({ amount: '7.50' }), env());
    expect(response.status).toBe(200);
    const call = (globalThis.fetch as any).mock.calls.find((c: any[]) => String(c[0]).endsWith(ORDER_ENDPOINT));
    expect(call, 'no order request reached PayPal').toBeTruthy();
    const sent = JSON.parse(String(call[1].body));
    expect(sent.purchase_units[0].amount).toEqual({ currency_code: 'USD', value: '7.50' });
  });

  it('refuses an unknown origin before touching the provider', async () => {
    stubPayPal();
    const response = await workerHandler.fetch(
      new Request(`https://worker.example${CREATE_PATH}`, {
        method: 'POST',
        headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
        body: JSON.stringify({ amount: '5.00' }),
        // @ts-expect-error undici streaming body
        duplex: 'half',
      }),
      env(),
    );
    expect(response.status).toBe(403);
    expect(providerCalls.length).toBe(0);
  });

  it('refuses every body that is not exactly one preset amount', async () => {
    const bad = [
      '{"amount":"0.50"}',
      '{"amount":"500.01"}',
      '{"amount":"05.00"}',
      '{"amount":"7.5"}',
      '{"amount":5}',
      '{"amount":"5.00","x":1}',
      'not json at all',
      '{}',
      '{"amount":"5.00 "} ',
      '[]',
    ];
    for (const body of bad) {
      stubPayPal();
      const response = await post(CREATE_PATH, body, env());
      expect(response.status, `${body} must be 400`).toBe(400);
      expect(providerCalls.filter((c) => c.endsWith(ORDER_ENDPOINT)), `${body} reached PayPal`).toEqual([]);
    }
  });

  it('refuses a body larger than 1024 bytes', async () => {
    stubPayPal();
    const padded = JSON.stringify({ amount: '5.00', pad: 'a'.repeat(1100) });
    expect(padded.length).toBeGreaterThan(1024);
    const response = await post(CREATE_PATH, padded, env());
    expect(response.status).toBe(400);
    expect(providerCalls.filter((c) => c.endsWith(ORDER_ENDPOINT))).toEqual([]);
  });

  it('counts a caller that sends no Origin at all, because that is the only brake it has', async () => {
    // The shared CORS helper admits a request with no Origin — curl, a script, PayPal's own return navigation.
    // That is correct for CSRF and wrong to "fix" into a 403, so the thing standing between a scripted caller
    // and a queue of PayPal orders is the IP window. This test pins both halves.
    stubPayPal();
    const e = env();
    const send = () =>
      workerHandler.fetch(
        new Request(`https://worker.example${CREATE_PATH}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ amount: '0.50' }),
          // @ts-expect-error undici streaming body
          duplex: 'half',
        }),
        e,
      );
    const first = await send();
    expect(first.status, 'a caller with no Origin is refused for its body, not its origin').toBe(400);
    const keys = [...(e.KV.values as Map<string, string>).keys()];
    expect(keys.some((k) => k.startsWith('don:create:')), 'the no-Origin caller was not counted').toBe(true);
  });

  it('throttles the eleventh create in a window with a Retry-After', async () => {
    stubPayPal();
    const e = env();
    let last: Response | null = null;
    for (let i = 0; i < LIMITS.createPerIp; i++) {
      last = await post(CREATE_PATH, JSON.stringify({ amount: '5.00' }), e);
      expect(last.status, `create ${i + 1} should succeed`).toBe(200);
    }
    const blocked = await post(CREATE_PATH, JSON.stringify({ amount: '5.00' }), e);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(Number(blocked.headers.get('retry-after'))).toBeLessThanOrEqual(WINDOW_SECONDS);
  });

  it('keys the throttle by a hash, never by the raw IP', async () => {
    stubPayPal();
    const e = env();
    await post(CREATE_PATH, JSON.stringify({ amount: '5.00' }), e);
    const keys = [...(e.KV.values as Map<string, string>).keys()];
    expect(keys.length, 'the throttle wrote no KV key').toBeGreaterThan(0);
    for (const key of keys) {
      expect(key, `key ${key} leaks the IP`).not.toContain(IP);
    }
    expect(keys.some((k) => k.startsWith('don:create:'))).toBe(true);
    for (const [key, ttl] of Object.entries((e.KV as any).ttls)) {
      if (key.startsWith('don:')) expect(ttl, `key ${key} TTL`).toBe(TTL_SECONDS);
    }
  });
});

describe('POST /api/donations/paypal/orders/:id/capture', () => {
  const capturePath = (id: string) => `${CREATE_PATH}/${id}/capture`;

  it('captures an approved order and reports only the status', async () => {
    stubPayPal();
    const response = await post(capturePath('5O190127TN364715T'), null, env());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Object.keys(body)).toEqual(['status']);
    expect(body.status).toBe('COMPLETED');
  });

  it('answers 202 when the capture is still pending', async () => {
    stubPayPal();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init: any = {}) => {
        const url = String(typeof input === 'string' ? input : input.url);
        const method = (init.method || 'GET').toUpperCase();
        if (url.includes('/v1/oauth2/token')) return Response.json({ access_token: 'TOKEN', expires_in: 3600 });
        if (method === 'GET') {
          return Response.json({
            id: '5O190127TN364715T',
            status: 'COMPLETED',
            intent: 'CAPTURE',
            purchase_units: [
              { custom_id: 'prism-community-donation-v1', amount: { currency_code: 'USD', value: '5.00' }, payments: { captures: [{ status: 'PENDING' }] } },
            ],
          });
        }
        return Response.json({ status: 'COMPLETED' });
      }),
    );
    const response = await post(capturePath('5O190127TN364715T'), null, env());
    expect(response.status).toBe(202);
    expect((await response.json()).status).toBe('PENDING');
  });

  it('refuses a malformed order id with 400 and no provider call', async () => {
    for (const id of ['abc', '5O19-0127', 'x'.repeat(40), '%20', 'AB12']) {
      stubPayPal();
      const response = await post(capturePath(id), null, env());
      expect(response.status, `${id} should be 400`).toBe(400);
      expect(providerCalls.filter((c) => c.includes(ORDER_ENDPOINT))).toEqual([]);
    }
  });

  it('404s a path that is not a donation route', async () => {
    stubPayPal();
    const e = env();
    const extra = await post(`${CREATE_PATH}/ABCDEFGHIJ12/capture/extra`, null, e);
    expect(extra.status).toBe(404);
    const wrongMethod = await workerHandler.fetch(
      new Request(`https://worker.example${CREATE_PATH}`, { method: 'GET', headers: { origin: ORIGIN } }),
      e,
    );
    expect([404, 405]).toContain(wrongMethod.status);
    const unrelated = await workerHandler.fetch(
      new Request('https://worker.example/api/donations', { method: 'POST', headers: { origin: ORIGIN } }),
      e,
    );
    expect(unrelated.status).toBe(404);
  });

  it('maps a not-capturable order to 409 without leaking the provider', async () => {
    stubPayPal();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any) => {
        const url = String(typeof input === 'string' ? input : input.url);
        if (url.includes('/v1/oauth2/token')) return Response.json({ access_token: 'TOKEN', expires_in: 3600 });
        return new Response('{"name":"RESOURCE_NOT_FOUND"}', { status: 404, headers: { 'content-type': 'application/json' } });
      }),
    );
    const response = await post(capturePath('5O190127TN364715T'), null, env());
    expect(response.status).toBe(409);
    const text = await response.text();
    expect(text.toLowerCase()).not.toMatch(/stack|paypal|resource_not_found|api-m\./);
  });

  it('maps a provider failure to 502 with a body that says nothing upstream', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any) => {
        const url = String(typeof input === 'string' ? input : input.url);
        if (url.includes('/v1/oauth2/token')) return Response.json({ access_token: 'TOKEN', expires_in: 3600 });
        throw new Error('ECONNRESET upstream detail');
      }),
    );
    const response = await post(CREATE_PATH, JSON.stringify({ amount: '5.00' }), env());
    expect(response.status).toBe(502);
    const text = await response.text();
    expect(text.toLowerCase()).not.toMatch(/stack|paypal|econnreset|upstream detail|api-m\./);
  });

  it('throttles captures per IP and, separately, per order', async () => {
    stubPayPal();
    // the IP limit is reached by distinct orders, so the per-order limit cannot be what stops it
    const e = env();
    for (let i = 0; i < LIMITS.capturePerIp; i++) {
      const r = await post(capturePath(`5O190127TN3647150${i}`), null, e);
      expect([200, 202], `capture ${i + 1} on a fresh ip/env`).toContain(r.status);
    }
    const ipBlocked = await post(capturePath('5O190127TN36471599'), null, e);
    expect(ipBlocked.status).toBe(429);

    // one approved order may be presented a handful of times, then no more
    const fresh = env();
    for (let i = 0; i < LIMITS.capturePerOrder; i++) {
      const r = await post(capturePath('5O190127TN364715T'), null, fresh);
      expect([200, 202], `order capture ${i + 1}`).toContain(r.status);
    }
    const orderBlocked = await post(capturePath('5O190127TN364715T'), null, fresh);
    expect(orderBlocked.status).toBe(429);
  });
});

describe('the throttle arithmetic', () => {
  it('fixes the window so a key cannot drift with every request', () => {
    const t = 1_700_000_000;
    expect(windowStart(t)).toBe(windowStart(t + 1));
    expect(windowStart(t)).toBe(Math.floor(t / WINDOW_SECONDS) * WINDOW_SECONDS);
    expect(windowStart(t + WINDOW_SECONDS)).toBe(windowStart(t) + WINDOW_SECONDS);
  });

  it('leaves a retry-after inside the window', () => {
    const start = windowStart(1_700_000_000);
    expect(retryAfterSeconds(start + 1)).toBeLessThanOrEqual(WINDOW_SECONDS);
    expect(retryAfterSeconds(start + 1)).toBeGreaterThan(0);
    expect(retryAfterSeconds(start + WINDOW_SECONDS - 5)).toBe(5);
  });

  it('uses the limits the plan set', () => {
    expect(LIMITS).toEqual({ createPerIp: 10, capturePerIp: 20, capturePerOrder: 5 });
    expect(WINDOW_SECONDS).toBe(600);
    expect(TTL_SECONDS).toBe(660);
  });
});

describe('the donation surface stays anonymous', () => {
  it('names no session, plan or usage call in the donation code', () => {
    const dir = join(ROOT, 'worker/src/donations');
    const moduleText = readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n').toLowerCase();
    const index = readFileSync(join(ROOT, 'worker/src/index.ts'), 'utf8');
    const routeBlock = index.slice(index.indexOf('/api/donations'), index.indexOf('/api/donations') + 8000).toLowerCase();
    for (const banned of ['clerk', 'supabase', 'entitlement', 'usage', 'jwt', 'devicetoken', 'activationcode', 'session', 'receipt']) {
      expect(moduleText, `the donation modules mention "${banned}"`).not.toContain(banned);
      expect(routeBlock, `the donation routes mention "${banned}"`).not.toContain(banned);
    }
    // the routes themselves must not read or write any credential at all
    expect(routeBlock, 'the donation routes touch a credential').not.toMatch(/\bauth/);
    // the provider client is the one place a credential appears, and it is PayPal's own API token
    for (const word of [...moduleText.matchAll(/\bauth\w*/g)].map((m) => m[0])) {
      expect(['auth', 'authorization'], `unexpected credential word "${word}"`).toContain(word);
    }
    expect(routeBlock).toContain('readboundedjson');
    expect(routeBlock).toContain('allowcounter');
  });
});
