/**
 * R7 (Req 5) — PayPal webhook verification is its documented cert/transmission mechanism via
 * /v1/notifications/verify-webhook-signature — NOT Paddle's HMAC. Covers the credential gate, the
 * SSRF cert-host allowlist, the SUCCESS / non-SUCCESS outcomes, and the exact verifier request
 * shape the sandbox accepts for v2-signed deliveries (webhook_event object, no auth_version).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import FIXTURE from './fixtures/paypal-subscription-created.v2.json';
import CAPTURE from './fixtures/paypal-payment-sale-completed.json';
import REFUND from './fixtures/paypal-payment-sale-refunded.json';
import CANCEL from './fixtures/paypal-subscription-cancelled.json';

const FIXTURES = { created: FIXTURE, completed: CAPTURE, refunded: REFUND, cancelled: CANCEL };
import { verifyWebhook, accessToken, resolveSubscriptionId, coverageWindow, canBindWindow, BillingNotConfigured } from '../worker/src/billing/paypalApi';

const ENV = { PAYPAL_CLIENT_ID: 'cid', PAYPAL_SECRET: 'sec', PAYPAL_ENV: 'sandbox', PAYPAL_WEBHOOK_ID: 'WH-1' };
const head = (certUrl: string) => new Headers({
  'paypal-transmission-id': 'tid', 'paypal-transmission-time': '2026', 'paypal-auth-algo': 'SHA256withRSA',
  'paypal-auth-version': 'v2', 'paypal-transmission-sig': 'sig', 'paypal-cert-url': certUrl,
});

afterEach(() => vi.unstubAllGlobals());

describe('PayPal environment binding', () => {
  it('refuses sandbox credentials in production before any network call', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(accessToken({ ...ENV, ENVIRONMENT: 'production' })).rejects.toBeInstanceOf(BillingNotConfigured);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses live credentials in staging before any network call', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(accessToken({ ...ENV, PAYPAL_ENV: 'live', ENVIRONMENT: 'staging' })).rejects.toBeInstanceOf(BillingNotConfigured);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('PayPal webhook verification', () => {
  it('rejects without credentials (no network)', async () => {
    expect(await verifyWebhook({}, head('https://api.sandbox.paypal.com/x'), '{}')).toBe(false);
  });

  it('rejects a missing transmission_sig BEFORE any network call', async () => {
    const spy = vi.fn(); vi.stubGlobal('fetch', spy);
    const h = head('https://api.sandbox.paypal.com/x'); h.delete('paypal-transmission-sig');
    expect(await verifyWebhook(ENV, h, '{}')).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a non-PayPal cert_url BEFORE any network call (SSRF guard)', async () => {
    const spy = vi.fn(); vi.stubGlobal('fetch', spy);
    expect(await verifyWebhook(ENV, head('https://evil.example.com/cert'), '{}')).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('posts the sandbox verifier shape: webhook_event object, transmission_sig, no auth_version/event_body', async () => {
    const calls: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (url.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 'tk' }), { status: 200 });
      calls.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ verification_status: 'SUCCESS' }), { status: 200 });
    }) as any);
    const raw = JSON.stringify(FIXTURE.body);
    expect(await verifyWebhook(ENV, new Headers(FIXTURE.headers as any), raw)).toBe(true);
    const sent = calls[0].body;
    expect(calls[0].url.endsWith('/v1/notifications/verify-webhook-signature')).toBe(true);
    expect(sent.webhook_event).toEqual(FIXTURE.body);
    expect(typeof sent.webhook_event).toBe('object');
    expect(sent.transmission_sig).toBe(FIXTURE.headers['paypal-transmission-sig']);
    expect(sent.cert_url).toBe(FIXTURE.headers['paypal-cert-url']);
    expect(sent.webhook_id).toBe('WH-1');
    expect('event_body' in sent).toBe(false);
    expect('auth_version' in sent).toBe(false);
    expect(Object.keys(sent).sort()).toEqual(
      ['auth_algo', 'cert_url', 'transmission_id', 'transmission_sig', 'transmission_time', 'webhook_event', 'webhook_id']);
  });

  it('grants only when PayPal answers verification_status=SUCCESS', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 'tk' }), { status: 200 });
      if (url.endsWith('/v1/notifications/verify-webhook-signature')) return new Response(JSON.stringify({ verification_status: 'SUCCESS' }), { status: 200 });
      return new Response('{}', { status: 500 });
    }) as any);
    expect(await verifyWebhook(ENV, head('https://api.sandbox.paypal.com/v1/notifications/webhooks/WH-1'), '{"id":"e1"}')).toBe(true);
  });

  it('rejects when verification is not SUCCESS', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 'tk' }), { status: 200 });
      return new Response(JSON.stringify({ verification_status: 'FAILURE' }), { status: 200 });
    }) as any);
    expect(await verifyWebhook(ENV, head('https://api.sandbox.paypal.com/x'), '{"id":"e1"}')).toBe(false);
  });

  it('rejects a body that is not JSON', async () => {
    const spy = vi.fn(); vi.stubGlobal('fetch', spy);
    expect(await verifyWebhook(ENV, head('https://api.sandbox.paypal.com/x'), 'not json')).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('accessToken throws BillingNotConfigured without creds', async () => {
    await expect(accessToken({})).rejects.toBeInstanceOf(BillingNotConfigured);
  });
});

describe('subscription identifier resolution', () => {
  it('takes a payment event\'s subscription from billing_agreement_id', () => {
    const r = resolveSubscriptionId('PAYMENT.SALE.COMPLETED', { id: 'SALE-1', billing_agreement_id: 'I-SUB1', custom_id: 'user-1' });
    expect(r.subscription_id).toBe('I-SUB1');
  });

  it('keeps an explicit subscription_id over billing_agreement_id', () => {
    const r = resolveSubscriptionId('PAYMENT.SALE.COMPLETED', { id: 'SALE-1', subscription_id: 'I-SUB1', billing_agreement_id: 'I-SUB2' });
    expect(r.subscription_id).toBe('I-SUB1');
  });

  it('does not invent a subscription for a payment event that names none', () => {
    const r = resolveSubscriptionId('PAYMENT.SALE.COMPLETED', { id: 'SALE-1', custom_id: 'user-1' });
    expect('subscription_id' in r).toBe(false);
  });

  it('leaves lifecycle events to their own resource.id', () => {
    const r = resolveSubscriptionId('BILLING.SUBSCRIPTION.CANCELLED', { id: 'I-SUB1', status: 'CANCELLED', custom_id: 'user-1' });
    expect(r).toEqual({ id: 'I-SUB1', status: 'CANCELLED', custom_id: 'user-1' });
  });
});

/**
 * Shapes pinned from THREE real sandbox deliveries (verified with PayPal's own verifier, then
 * sanitized: ids and our internal user id replaced). If one of these ever parses differently, the
 * durable inbox stops matching what PayPal sends — these tests are the tripwire.
 */
describe('real delivered payloads (sanitized fixtures)', () => {
  const capture = FIXTURES.completed.resource;
  const refund = FIXTURES.refunded.resource;
  const cancel = FIXTURES.cancelled.resource;

  it('the delivered capture names no paid-through dates, so coverage must come from the subscription', () => {
    expect(capture.billing_period_end_date).toBeUndefined();
    expect(capture.billing_period_start_date).toBeUndefined();
    expect(capture.amount).toMatchObject({ currency: 'USD', total: '19.00' });
    const r = resolveSubscriptionId('PAYMENT.SALE.COMPLETED', capture as Record<string, unknown>);
    expect(r.subscription_id).toBe('I-TESTSUB000000000');
  });

  it('the delivered refund names the refund as id, the payment as sale_id, and no subscription', () => {
    expect(refund.id).toBe('REFUND-TEST000001');
    expect(refund.sale_id).toBe('SALE-TEST00000001');
    expect(refund.subscription_id).toBeUndefined();
    expect(refund.billing_agreement_id).toBeUndefined();
    const r = resolveSubscriptionId('PAYMENT.SALE.REFUNDED', refund as Record<string, unknown>);
    expect('subscription_id' in r).toBe(false);   // resolved in the DB through the affected payment
  });

  it('the delivered cancellation names the subscription as resource.id and has NO next_billing_time', () => {
    expect(cancel.status).toBe('CANCELLED');
    expect(typeof cancel.billing_info?.last_payment?.time).toBe('string');
    // Measured: once cancelled, PayPal reports no next_billing_time — so paid-through access cannot be
    // re-derived from the subscription and must rest on the payment window already stored.
    expect(cancel.billing_info?.next_billing_time).toBeUndefined();
    const r = resolveSubscriptionId('BILLING.SUBSCRIPTION.CANCELLED', cancel as Record<string, unknown>);
    expect(r.id).toBe('I-TESTSUB000000000');
    expect('subscription_id' in r).toBe(false);
  });
});

/**
 * Renewal coverage. A PAYMENT.SALE.COMPLETED carries no paid-through dates (measured above), so the
 * window has to come from the subscription object — and the sale stamp and billing_info.last_payment
 * are written by different PayPal services, so a genuine renewal arrives seconds out of step with the
 * snapshot that names it. Exact equality used to drop those renewals, leaving a paying customer on
 * free ceilings until a reconcile pass happened to run.
 */
describe('live catalog request contract', () => {
  const requiredEventNames = [
    'BILLING.SUBSCRIPTION.ACTIVATED', 'BILLING.SUBSCRIPTION.CANCELLED', 'BILLING.SUBSCRIPTION.UPDATED',
    'BILLING.SUBSCRIPTION.SUSPENDED', 'BILLING.SUBSCRIPTION.EXPIRED', 'BILLING.SUBSCRIPTION.PAYMENT.FAILED',
    'PAYMENT.SALE.COMPLETED', 'PAYMENT.SALE.REFUNDED', 'PAYMENT.SALE.REVERSED',
  ];

  function runCatalog(options: { paginatedProducts?: boolean; paginatedPlans?: boolean; existingWebhookMissingEvents?: boolean } = {}) {
    const script = readFileSync(resolve(process.cwd(), 'scripts/paypal-live-catalog.sh'), 'utf8');
    const embedded = script.match(/node <<'JS'\n([\s\S]*?)\nJS\n/);
    if (!embedded) throw new Error('catalog script must contain its Node program');
    const dir = mkdtempSync(join(tmpdir(), 'prism-paypal-catalog-'));
    const capturePath = join(dir, 'calls.json');
    const confPath = join(dir, 'paypal.env');
    try {
      writeFileSync(join(dir, 'catalog.mjs'), embedded[1]);
      writeFileSync(join(dir, 'runner.mjs'), `
import fs from 'node:fs';
const calls = [];
const scenario = ${JSON.stringify(options)};
let productN = 0, planN = 0;
const fillerProducts = scenario.paginatedProducts
  ? Array.from({ length: 20 }, (_, i) => ({ id: 'PROD-FILLER' + String(i).padStart(14, '0'), name: 'Filler ' + i }))
  : [];
const fillerPlans = scenario.paginatedPlans
  ? Array.from({ length: 20 }, (_, i) => ({ id: 'P-FILLER' + String(i).padStart(14, '0'), name: 'Filler ' + i, status: 'ACTIVE' }))
  : [];
const requiredEventNames = [
  'BILLING.SUBSCRIPTION.ACTIVATED', 'BILLING.SUBSCRIPTION.CANCELLED', 'BILLING.SUBSCRIPTION.UPDATED',
  'BILLING.SUBSCRIPTION.SUSPENDED', 'BILLING.SUBSCRIPTION.EXPIRED', 'BILLING.SUBSCRIPTION.PAYMENT.FAILED',
  'PAYMENT.SALE.COMPLETED', 'PAYMENT.SALE.REFUNDED', 'PAYMENT.SALE.REVERSED',
];
let existingHook = scenario.existingWebhookMissingEvents
  ? { id: 'WH-EXISTING0000000001', url: 'https://worker.example/api/paypal/webhook', event_types: [{ name: 'PAYMENT.SALE.COMPLETED' }] }
  : null;
globalThis.fetch = async (url, init = {}) => {
  const method = init.method || 'GET';
  const parsed = new URL(url);
  const path = parsed.pathname;
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method, path, url, body });
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
  if (method === 'GET' && path === '/v1/catalogs/products') {
    const page = Number(parsed.searchParams.get('page') || 1);
    if (page === 1) return json({ products: fillerProducts });
    return json({ products: [
      { id: 'PROD-EXISTINGPRO000001', name: 'Prism File Hero Professional' },
      { id: 'PROD-EXISTINGBUS000001', name: 'Prism File Hero Business' },
    ] });
  }
  if (method === 'POST' && path === '/v1/catalogs/products') return json({ id: 'PROD-TEST' + String(++productN).padStart(17, '0') });
  if (method === 'GET' && path === '/v1/billing/plans') {
    const page = Number(parsed.searchParams.get('page') || 1);
    if (page === 1) return json({ plans: fillerPlans });
    return json({ plans: [
      { id: 'P-EXISTINGPROMONTH0001', name: 'Professional Monthly', status: 'ACTIVE' },
      { id: 'P-EXISTINGPROYEAR00001', name: 'Professional Annual', status: 'ACTIVE' },
      { id: 'P-EXISTINGBUSMONTH001', name: 'Business Monthly', status: 'ACTIVE' },
      { id: 'P-EXISTINGBUSYEAR0001', name: 'Business Annual', status: 'ACTIVE' },
    ] });
  }
  if (method === 'POST' && path === '/v1/billing/plans') return json({ id: 'P-TEST' + String(++planN).padStart(13, '0'), status: 'INACTIVE' });
  if (method === 'POST' && path.startsWith('/v1/billing/plans/P-TEST')) return json({ status: 'ACTIVE' });
  if (method === 'GET' && path.startsWith('/v1/billing/plans/P-TEST')) return json({ status: 'ACTIVE' });
  if (method === 'GET' && path.startsWith('/v1/billing/plans/P-EXISTING')) return json({ status: 'ACTIVE' });
  if (method === 'GET' && path === '/v1/notifications/webhooks') return json({ webhooks: existingHook ? [existingHook] : [] });
  if (method === 'POST' && path === '/v1/notifications/webhooks') return json({ id: 'WH-TEST00000000000000' });
  if (method === 'PATCH' && path.startsWith('/v1/notifications/webhooks/WH-EXISTING')) {
    existingHook = { ...existingHook, event_types: body[0].value };
    return new Response(null, { status: 204 });
  }
  throw new Error('unexpected PayPal request: ' + method + ' ' + path);
};
Object.assign(process.env, {
  PP_ACCESS: 'test-token', API: 'https://api-m.paypal.com',
  WEBHOOK_URL: 'https://worker.example/api/paypal/webhook', CONF: process.argv[2],
  CAPTURE_PATH: process.argv[3], CURRENCY: 'USD',
  PRO_MONTHLY: '10.00', PRO_ANNUAL: '95.88',
  BUSINESS_MONTHLY: '20.00', BUSINESS_ANNUAL: '227.88',
});
try { await import('./catalog.mjs'); }
catch (error) { console.error(error); process.exitCode = 1; }
finally { fs.writeFileSync(process.env.CAPTURE_PATH, JSON.stringify(calls)); }
`);
      const result = spawnSync(process.execPath, [join(dir, 'runner.mjs'), confPath, capturePath], { encoding: 'utf8' });
      const calls = existsSync(capturePath) ? JSON.parse(readFileSync(capturePath, 'utf8')) : [];
      const conf = existsSync(confPath) ? readFileSync(confPath, 'utf8') : '';
      return { result, calls, conf };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('runs the embedded catalog program and records identifiers without shell-only globals', () => {
    const { result, conf } = runCatalog();
    expect(result.status, result.stderr).toBe(0);
    expect(conf).toContain('PAYPAL_PLAN_PRO_MONTHLY=P-TEST');
    expect(conf).toContain('PAYPAL_WEBHOOK_ID=WH-TEST');
    expect(conf).not.toContain('test-token');
  });

  it('keeps catalog list requests within PayPal\'s pagination maximum', () => {
    const { calls } = runCatalog();
    const lists = calls.filter((call) => call.method === 'GET' &&
      (call.path === '/v1/catalogs/products' || call.path === '/v1/billing/plans'));
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      const pageSize = Number(new URL(list.url).searchParams.get('page_size'));
      expect(pageSize).toBeGreaterThanOrEqual(1);
      expect(pageSize).toBeLessThanOrEqual(20);
    }
  });

  it('finds existing products and plans beyond the first PayPal page instead of duplicating them', () => {
    const { result, calls, conf } = runCatalog({ paginatedProducts: true, paginatedPlans: true });
    expect(result.status, result.stderr).toBe(0);
    expect(calls.filter((call) => call.method === 'POST' && call.path === '/v1/catalogs/products')).toHaveLength(0);
    expect(calls.filter((call) => call.method === 'POST' && call.path === '/v1/billing/plans')).toHaveLength(0);
    expect(calls.some((call) => call.method === 'GET' && call.path === '/v1/catalogs/products' &&
      new URL(call.url).searchParams.get('page') === '2')).toBe(true);
    expect(calls.some((call) => call.method === 'GET' && call.path === '/v1/billing/plans' &&
      new URL(call.url).searchParams.get('page') === '2')).toBe(true);
    expect(conf).toContain('PAYPAL_PLAN_PRO_MONTHLY=P-EXISTINGPROMONTH0001');
    expect(conf).toContain('PAYPAL_PLAN_BUSINESS_ANNUAL=P-EXISTINGBUSYEAR0001');
  });

  it('repairs an existing webhook that is missing refund or reversal events', () => {
    const { result, calls } = runCatalog({ existingWebhookMissingEvents: true });
    expect(result.status, result.stderr).toBe(0);
    const patch = calls.find((call) => call.method === 'PATCH' &&
      call.path === '/v1/notifications/webhooks/WH-EXISTING0000000001');
    expect(patch?.body).toEqual([{
      op: 'replace',
      path: '/event_types',
      value: requiredEventNames.map((name) => ({ name })),
    }]);
  });

  it('emits product and recurring-plan requests that satisfy PayPal\'s documented schemas', () => {
    const { calls } = runCatalog();
    const products = calls.filter((call) => call.method === 'POST' && call.path === '/v1/catalogs/products');
    const plans = calls.filter((call) => call.method === 'POST' && call.path === '/v1/billing/plans');
    expect(products).toHaveLength(2);
    expect(plans).toHaveLength(4);
    for (const product of products) {
      expect(product.body.type).toBe('SERVICE');
      expect(product.body.category).toBe('SOFTWARE');
    }
    for (const plan of plans) {
      expect(plan.body.product_id).toMatch(/^PROD-[A-Z0-9]+$/);
      expect(plan.body.status).toBe('INACTIVE');
      expect(plan.body).not.toHaveProperty('billing_iterations');
      expect(plan.body.billing_cycles).toHaveLength(1);
      expect(plan.body.billing_cycles[0]).toMatchObject({
        tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
      });
      expect(plan.body.billing_cycles[0]).not.toHaveProperty('tenure');
      expect(plan.body.taxes === undefined || typeof plan.body.taxes.percentage === 'string').toBe(true);
    }
    const activations = calls.filter((call) => call.method === 'POST' && call.path.startsWith('/v1/billing/plans/P-TEST'));
    expect(activations).toHaveLength(4);
    for (const activation of activations) expect(activation.body).toBeUndefined();
    const webhook = calls.find((call) => call.method === 'POST' && call.path === '/v1/notifications/webhooks');
    expect(webhook?.body.event_types).toEqual([
      { name: 'BILLING.SUBSCRIPTION.ACTIVATED' },
      { name: 'BILLING.SUBSCRIPTION.CANCELLED' },
      { name: 'BILLING.SUBSCRIPTION.UPDATED' },
      { name: 'BILLING.SUBSCRIPTION.SUSPENDED' },
      { name: 'BILLING.SUBSCRIPTION.EXPIRED' },
      { name: 'BILLING.SUBSCRIPTION.PAYMENT.FAILED' },
      { name: 'PAYMENT.SALE.COMPLETED' },
      { name: 'PAYMENT.SALE.REFUNDED' },
      { name: 'PAYMENT.SALE.REVERSED' },
    ]);
  });
});

describe('renewal coverage tolerates PayPal clock drift', () => {
  const SALE_TIME = String(FIXTURES.completed.resource.create_time); // 2026-10-12T13:23:06Z
  const NEXT = '2026-11-11T13:23:06Z';
  const offset = (seconds: number) => new Date(Date.parse(SALE_TIME) + seconds * 1000).toISOString();

  function stubBillingInfo(billingInfo: unknown) {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 'tk' }), { status: 200 });
      return new Response(JSON.stringify({ id: 'I-TESTSUB000000000', start_time: '2026-09-12T13:23:06Z', billing_info: billingInfo }), { status: 200 });
    }) as any);
  }

  it('binds a renewal 45 seconds out of step with PayPal\'s own snapshot', async () => {
    stubBillingInfo({ next_billing_time: NEXT, last_payment: { time: offset(45) } });
    const win = await coverageWindow(ENV, 'I-TESTSUB000000000');
    expect(canBindWindow(SALE_TIME, win.lastPaymentTime, win.end)).toBe(true);
    expect([SALE_TIME, win.end]).toEqual(['2026-10-12T13:23:06Z', NEXT]);
  });

  it('binds at the tolerance edge and refuses one second past it', () => {
    expect(canBindWindow(SALE_TIME, offset(15 * 60), NEXT)).toBe(true);
    expect(canBindWindow(SALE_TIME, offset(15 * 60 + 1), NEXT)).toBe(false);
    expect(canBindWindow(SALE_TIME, offset(-15 * 60), NEXT)).toBe(true);
    expect(canBindWindow(SALE_TIME, offset(-(15 * 60 + 1)), NEXT)).toBe(false);
  });

  it('refuses a sale from the previous billing cycle', async () => {
    stubBillingInfo({ next_billing_time: NEXT, last_payment: { time: '2026-11-11T13:22:00Z' } });
    const win = await coverageWindow(ENV, 'I-TESTSUB000000000');
    expect(canBindWindow(SALE_TIME, win.lastPaymentTime, win.end)).toBe(false);
  });

  it('binds on the window alone when PayPal names no latest payment', () => {
    expect(canBindWindow(SALE_TIME, null, NEXT)).toBe(true);
    // ...but a window no subscription sells is not coverage, it is a stale or forged snapshot.
    expect(canBindWindow(SALE_TIME, null, '2028-01-01T00:00:00Z')).toBe(false);
  });
});
