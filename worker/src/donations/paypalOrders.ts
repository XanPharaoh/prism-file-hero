/**
 * The PayPal Orders v2 client for community donations — the only module in this product that speaks to a
 * payment provider, and the only one that ever spends a visitor's money.
 *
 * Two rules shape everything below.
 *
 * 1. An approval URL is a redirect this site hands to a browser, so it is accepted only when its host is
 *    *exactly* PayPal's host for the configured environment. `endsWith('paypal.com')` would accept
 *    `paypal.com.evil.example`, and a donation page that bounces a payer to a stranger's checkout is the worst
 *    failure this file can have.
 * 2. An order's own status is not evidence that money moved. PayPal can report an order COMPLETED while its
 *    capture is PENDING, so `captureDonationOrder` reads the capture status and refuses anything that is not
 *    COMPLETED or PENDING. Before that it verifies the order is ours — intent, one purchase unit, our marker,
 *    USD, and an amount from the closed preset list — so a foreign or tampered id can never be captured.
 *
 * Nothing here returns, echoes or logs a payer email, name, address, capture id or a raw provider body.
 */
import {
  DONATION_CURRENCY,
  DONATION_DESCRIPTION,
  DONATION_MARKER,
  type DonationAmount,
  isDonationAmount,
  isPayPalOrderId,
} from './donationPolicy';

/** The order exists but must not be captured: wrong shape, wrong owner, wrong state, or gone. Routes map it to 409. */
export class DonationNotCapturableError extends Error {
  constructor(message = 'donation order cannot be captured') {
    super(message);
    this.name = 'DonationNotCapturableError';
  }
}

/** PayPal, or the network in front of it, did not answer usefully. Routes map it to 502. */
export class PayPalProviderError extends Error {
  constructor(message = 'paypal did not answer') {
    super(message);
    this.name = 'PayPalProviderError';
  }
}

export interface DonationEnv {
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_SECRET?: string;
  PAYPAL_ENV?: string;
  FRONTEND_URL?: string;
}

const API_HOST = { live: 'https://api-m.paypal.com', sandbox: 'https://api-m.sandbox.paypal.com' } as const;
const APPROVAL_HOST = { live: 'www.paypal.com', sandbox: 'www.sandbox.paypal.com' } as const;

type Mode = 'live' | 'sandbox';

/**
 * No default. A missing or misspelled `PAYPAL_ENV` must not decide which PayPal a donation talks to: guessing
 * "live" would send a half-configured environment's traffic to production PayPal with production credentials,
 * and guessing "sandbox" would make a real donation silently fake. Anything but the exact word is refused
 * before a single request is made.
 */
export function mode(env: DonationEnv): Mode {
  if (env.PAYPAL_ENV === 'sandbox') return 'sandbox';
  if (env.PAYPAL_ENV === 'live') return 'live';
  throw new PayPalProviderError('PAYPAL_ENV must be exactly "live" or "sandbox"');
}

/**
 * One token per API host and credential, held until 60 s before it expires. Keyed so a staging credential can
 * never be reused against the live host, and so tests that build a fresh client id get a fresh token.
 */
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

function basicAuth(env: DonationEnv): string {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET) throw new PayPalProviderError('paypal credentials are not configured');
  return `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_SECRET}`)}`;
}

async function accessToken(env: DonationEnv): Promise<string> {
  const host = API_HOST[mode(env)];
  const key = `${host}|${env.PAYPAL_CLIENT_ID ?? ''}`;
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.token;

  const response = await fetch(`${host}/v1/oauth2/token`, {
    method: 'POST',
    headers: { authorization: basicAuth(env), 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  }).catch(() => {
    console.warn('[PayPal] token request failed (network)');
    throw new PayPalProviderError('paypal token request failed');
  });
  const body = await readJson(response, 'token response');
  const token = typeof body.access_token === 'string' ? body.access_token : '';
  const expiresIn = Number(body.expires_in ?? 0);
  if (!response.ok || !token || !Number.isFinite(expiresIn) || expiresIn <= 0) {
    logProviderFailure('token', response, body);
    throw new PayPalProviderError('paypal token response was unusable');
  }
  tokenCache.set(key, { token, expiresAt: Date.now() + (expiresIn - 60) * 1000 });
  return token;
}

/** An empty or unparseable body is a provider failure: the caller must never see `undefined` as success. */
async function readJson(response: Response, what: string): Promise<Record<string, any>> {
  const text = await response.text().catch(() => '');
  if (!text.trim()) throw new PayPalProviderError(`paypal sent no ${what}`);
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
    return parsed as Record<string, any>;
  } catch {
    throw new PayPalProviderError(`paypal sent an unreadable ${what}`);
  }
}

function logProviderFailure(stage: string, response: Response, payload?: Record<string, any>): void {
  const name = typeof payload?.name === 'string' && /^[A-Z0-9_]{2,64}$/.test(payload.name) ? ` ${payload.name}` : '';
  console.warn(`[PayPal] ${stage} failed: HTTP ${response.status}${name}`);
}

async function call(
  env: DonationEnv,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<{ response: Response; payload: Record<string, any> }> {
  const host = API_HOST[mode(env)];
  const token = await accessToken(env);
  const response = await fetch(`${host}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json',
      ...(headers ?? {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }).catch(() => {
    console.warn(`[PayPal] ${method} ${path} failed (network)`);
    throw new PayPalProviderError(`paypal ${method} ${path} failed`);
  });
  return { response, payload: await readJson(response, 'response') };
}

function frontendBase(env: DonationEnv): string {
  const configured = (env.FRONTEND_URL ?? '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+$/.test(configured)) throw new PayPalProviderError('FRONTEND_URL is not a bare https origin');
  return configured;
}

/**
 * Create a one-time donation order. The amount must already pass isDonationAmount — a caller that forwards a
 * free-form value would be asking this module to build a payment form, which is not what this product ships.
 */
export async function createDonationOrder(
  env: DonationEnv,
  amount: DonationAmount,
  requestId: string,
): Promise<{ orderId: string; approvalUrl: string }> {
  if (!isDonationAmount(amount)) throw new DonationNotCapturableError('amount is not an allowed donation amount');
  const base = frontendBase(env);
  const id = requestId || crypto.randomUUID();

  const { response, payload } = await call(env, 'POST', '/v2/checkout/orders', {
    intent: 'CAPTURE',
    purchase_units: [
      {
        amount: { currency_code: DONATION_CURRENCY, value: amount },
        custom_id: DONATION_MARKER,
        description: DONATION_DESCRIPTION,
      },
    ],
    payment_source: {
      paypal: {
        experience_context: {
          brand_name: 'Prism File Hero',
          shipping_preference: 'NO_SHIPPING',
          user_action: 'PAY_NOW',
          return_url: `${base}/donate?donation=returned`,
          cancel_url: `${base}/donate?donation=cancelled`,
        },
      },
    },
  }, { 'PayPal-Request-Id': id });

  if (!response.ok) {
    logProviderFailure('create order', response, payload);
    throw new PayPalProviderError('paypal refused to create the donation order');
  }

  const orderId = typeof payload.id === 'string' ? payload.id : '';
  if (!isPayPalOrderId(orderId)) throw new PayPalProviderError('paypal returned an unusable order id');

  const links = Array.isArray(payload.links) ? payload.links : [];
  const chosen = links.find((l: any) => l?.rel === 'payer-action') ?? links.find((l: any) => l?.rel === 'approve');
  const approvalUrl = typeof chosen?.href === 'string' ? chosen.href : '';
  if (!approvalUrl) throw new PayPalProviderError('paypal returned no approval link');

  let parsed: URL;
  try {
    parsed = new URL(approvalUrl);
  } catch {
    throw new PayPalProviderError('paypal returned an unreadable approval link');
  }
  // exact host, https only: `endsWith` would accept paypal.com.attacker.example
  if (parsed.protocol !== 'https:' || parsed.hostname !== APPROVAL_HOST[mode(env)]) {
    throw new PayPalProviderError('paypal returned an approval link for an unexpected host');
  }
  return { orderId, approvalUrl };
}

function captureStatusOf(payload: Record<string, any>): 'COMPLETED' | 'PENDING' {
  const units = Array.isArray(payload.purchase_units) ? payload.purchase_units : [];
  const first = units[0] ?? {};
  const captures = first?.payments?.captures;
  const status = Array.isArray(captures) && captures.length === 1 ? captures[0]?.status : undefined;
  if (status === 'COMPLETED' || status === 'PENDING') return status;
  throw new DonationNotCapturableError(`paypal capture status was ${typeof status === 'string' ? status : 'absent'}`);
}

/**
 * Read the order back, prove it is ours, capture it only if PayPal says it is ready, and report the *capture*
 * status. Every refusal here happens before any POST that could move money.
 */
export async function captureDonationOrder(
  env: DonationEnv,
  orderId: string,
  _requestId: string,
): Promise<{ status: 'COMPLETED' | 'PENDING' }> {
  if (!isPayPalOrderId(orderId)) throw new DonationNotCapturableError('order id is not shaped like one');

  const read = async () => {
    const { response, payload } = await call(env, 'GET', `/v2/checkout/orders/${orderId}`);
    if (response.status === 404) throw new DonationNotCapturableError('paypal has no such order');
    if (!response.ok) {
      logProviderFailure('read order', response, payload);
      throw new PayPalProviderError('paypal could not read the order');
    }
    return payload;
  };

  let order = await read();

  const units = Array.isArray(order.purchase_units) ? order.purchase_units : [];
  const unit = units[0] ?? {};
  const amount = unit?.amount ?? {};
  if (order.intent !== 'CAPTURE') throw new DonationNotCapturableError('order intent is not CAPTURE');
  if (units.length !== 1) throw new DonationNotCapturableError('order does not hold exactly one purchase unit');
  if (unit.custom_id !== DONATION_MARKER) throw new DonationNotCapturableError('order is not a Prism community donation');
  if (amount.currency_code !== DONATION_CURRENCY) throw new DonationNotCapturableError('order currency is not USD');
  if (!isDonationAmount(amount.value)) throw new DonationNotCapturableError('order amount is not an allowed donation amount');

  if (order.status === 'APPROVED') {
    const { response, payload } = await call(
      env,
      'POST',
      `/v2/checkout/orders/${orderId}/capture`,
      {},
      { 'PayPal-Request-Id': `prism-donation-capture-${orderId}` },
    );
    if (response.status === 422 && JSON.stringify(payload).includes('ORDER_ALREADY_CAPTURED')) {
      order = await read();
    } else if (!response.ok) {
      throw new PayPalProviderError('paypal refused to capture the donation');
    } else {
      return { status: captureStatusOf(payload) };
    }
  }

  if (order.status === 'COMPLETED') return { status: captureStatusOf(order) };
  throw new DonationNotCapturableError(`order status was ${typeof order.status === 'string' ? order.status : 'unknown'}`);
}
