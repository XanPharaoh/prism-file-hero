/**
 * Plan D Task D7 — the sandbox probe, tested without ever reaching PayPal.
 *
 * `scripts/donation-sandbox-check.mjs` exists so the owner can prove, in PayPal's own sandbox, that the
 * credentials they are about to put in production actually open and capture an Orders v2 payment. The script
 * must therefore be incapable of three things: running against live, running without credentials, and approving
 * anything by itself. Those three are what this file tests, by calling the script's `run()` with an injected
 * fetch and an injected log sink — so "fetch is never called" is an assertion, not a hope.
 */
import { describe, expect, it, vi } from 'vitest';
import { DONATION_MARKER as WORKER_MARKER } from '../worker/src/donations/donationPolicy';
import { DONATION_MARKER as PROBE_MARKER, apiHost, run } from '../scripts/donation-sandbox-check.mjs';

const SANDBOX_CREDS = { PAYPAL_ENV: 'sandbox', PAYPAL_CLIENT_ID: 'sandbox-client', PAYPAL_SECRET: 'sandbox-secret' };

const sink = () => {
  const lines = [];
  return { lines, log: (line) => lines.push(line) };
};

const tokenFetch = (orderBody = {}) =>
  vi.fn(async (url) => {
    if (String(url).includes('/v1/oauth2/token')) {
      return Response.json({ access_token: 'TOKEN', expires_in: 300 });
    }
    return Response.json({
      id: '9XY12345AB6789012',
      status: 'CREATED',
      links: [{ rel: 'payer-action', href: 'https://www.sandbox.paypal.com/checkoutnow?token=9XY12345AB6789012' }],
      ...orderBody,
    });
  });

describe('the sandbox guard', () => {
  it('probes with the same marker the Worker validates against', () => {
    expect(PROBE_MARKER, 'the probe order would not look like a real donation').toBe(WORKER_MARKER);
  });

  it('refuses to run without credentials and never calls fetch', async () => {
    const fetchImpl = vi.fn();
    const out = sink();
    const result = await run([], { env: {}, fetchImpl, log: out.log });
    expect(result.code).not.toBe(0);
    expect(result.out.join('\n')).toContain('sandbox credentials not configured');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refuses a half-configured environment the same way', async () => {
    for (const env of [{ ...SANDBOX_CREDS, PAYPAL_SECRET: '' }, { ...SANDBOX_CREDS, PAYPAL_CLIENT_ID: '' }, { PAYPAL_ENV: 'sandbox' }]) {
      const fetchImpl = vi.fn();
      const result = await run([], { env, fetchImpl, log: sink().log });
      expect(result.code, JSON.stringify(env)).not.toBe(0);
      expect(result.out.join('\n')).toContain('sandbox credentials not configured');
      expect(fetchImpl).not.toHaveBeenCalled();
    }
  });

  it('refuses live, even with credentials present, and never calls fetch', async () => {
    const fetchImpl = vi.fn();
    const result = await run([], { env: { ...SANDBOX_CREDS, PAYPAL_ENV: 'live' }, fetchImpl, log: sink().log });
    expect(result.code).not.toBe(0);
    expect(result.out.join('\n')).toContain('This check only runs against sandbox.');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refuses an unset PAYPAL_ENV the same way it refuses live', async () => {
    const fetchImpl = vi.fn();
    const result = await run([], { env: { PAYPAL_CLIENT_ID: 'a', PAYPAL_SECRET: 'b' }, fetchImpl, log: sink().log });
    expect(result.code).not.toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('builds only the sandbox host, with the same exact-string rule the Worker uses', () => {
    expect(apiHost({ PAYPAL_ENV: 'sandbox' })).toBe('https://api-m.sandbox.paypal.com');
    expect(apiHost({ PAYPAL_ENV: 'live' })).toBe('https://api-m.paypal.com');
    expect(apiHost({})).toBe('https://api-m.paypal.com');
    // `Sandbox` is not sandbox: the probe and the Worker must agree about which PayPal a run touches
    expect(apiHost({ PAYPAL_ENV: 'Sandbox' })).toBe('https://api-m.paypal.com');
    expect(apiHost({ PAYPAL_ENV: 'SANDBOX' })).toBe('https://api-m.paypal.com');
  });
});

describe('the sandbox flow', () => {
  it('creates one $3 order and prints the approval host, the URL, and the next step', async () => {
    const fetchImpl = tokenFetch();
    const out = sink();
    const result = await run([], { env: SANDBOX_CREDS, fetchImpl, log: out.log });
    expect(result.code).toBe(0);
    const text = result.out.join('\n');
    expect(text).toContain('order created');
    expect(text).toContain('www.sandbox.paypal.com');
    expect(text).toContain('Open the approval URL in a browser, approve with a sandbox buyer, then rerun with --capture 9XY12345AB6789012');
    expect(text).toContain('https://www.sandbox.paypal.com/checkoutnow?token=9XY12345AB6789012');
    const created = fetchImpl.mock.calls.find(([url]) => String(url).endsWith('/v2/checkout/orders'));
    expect(JSON.parse(created[1].body).purchase_units[0].amount).toEqual({ currency_code: 'USD', value: '3.00' });
    expect(out.lines).toEqual(result.out);
  });

  it('prints only the capture status for --capture', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (String(url).includes('/v1/oauth2/token')) return Response.json({ access_token: 'TOKEN', expires_in: 300 });
      return Response.json({
        id: '9XY12345AB6789012',
        intent: 'CAPTURE',
        status: String(url).endsWith('/capture') ? 'COMPLETED' : 'APPROVED',
        purchase_units:
          String(url).endsWith('/capture')
            ? [{ custom_id: 'prism-community-donation-v1', payments: { captures: [{ status: 'COMPLETED' }] } }]
            : [{ custom_id: 'prism-community-donation-v1', amount: { currency_code: 'USD', value: '3.00' } }],
      });
    });
    const result = await run(['--capture', '9XY12345AB6789012'], { env: SANDBOX_CREDS, fetchImpl, log: sink().log });
    expect(result.code).toBe(0);
    expect(result.out).toEqual(['status COMPLETED']);
  });

  it('never approves, never captures on its own, and never writes the URL to a file', async () => {
    const fetchImpl = tokenFetch();
    const result = await run([], { env: SANDBOX_CREDS, fetchImpl, log: sink().log });
    const urls = fetchImpl.mock.calls.map(([url]) => String(url).replace(/^https:\/\//, ''));
    expect(urls.some((u) => u.includes('/capture'))).toBe(false);
    expect(urls.some((u) => /checkoutnow/i.test(u))).toBe(false);
    expect(result.filesWritten, 'the script wrote a file').toEqual([]);
  });

  it('captures only an order that carries our own marker', async () => {
    for (const foreign of [
      { intent: 'AUTHORIZE' },
      { custom: 'someone-elses-marker' },
      { units: 2 },
    ]) {
      const fetchImpl = vi.fn(async (url) => {
        if (String(url).includes('/v1/oauth2/token')) return Response.json({ access_token: 'TOKEN', expires_in: 300 });
        const unit: Record<string, unknown> = { custom_id: foreign.custom ?? 'prism-community-donation-v1' };
        return Response.json({
          id: '9XY12345AB6789012',
          intent: foreign.intent ?? 'CAPTURE',
          status: 'APPROVED',
          purchase_units: Array.from({ length: foreign.units ?? 1 }, () => unit),
        });
      });
      const result = await run(['--capture', '9XY12345AB6789012'], { env: SANDBOX_CREDS, fetchImpl, log: sink().log });
      expect(result.code, JSON.stringify(foreign)).not.toBe(0);
      const urls = fetchImpl.mock.calls.map(([u]) => String(u));
      expect(urls.some((u) => u.endsWith('/capture')), `a ${JSON.stringify(foreign)} order was captured`).toBe(false);
    }
  });

  it('refuses a malformed order id before any call', async () => {
    const fetchImpl = vi.fn();
    const result = await run(['--capture', 'abc'], { env: SANDBOX_CREDS, fetchImpl, log: sink().log });
    expect(result.code).not.toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
