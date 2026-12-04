/**
 * Plan D Task D2 — the only code in this product that talks to a payment provider.
 *
 * The rules it is tested against are the ones that keep a donation from becoming a transaction: an approval
 * link is accepted only when it is exactly PayPal's own https host for the configured environment, an order is
 * captured only after it has been read back and matched against our own marker, currency and preset amount,
 * and the proof of money moving is the *capture* status, never the order status. Nothing here returns, echoes
 * or logs a payer's name, email, address, capture id or a raw provider body.
 *
 * `fetch` is mocked and every call is recorded, so these tests assert the wire shape, not an implementation.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DonationNotCapturableError,
  PayPalProviderError,
  captureDonationOrder,
  createDonationOrder,
} from '../worker/src/donations/paypalOrders';
import { DONATION_MARKER } from '../worker/src/donations/donationPolicy';

type Recorded = { url: string; method: string; headers: Record<string, string>; body: unknown };

let calls: Recorded[] = [];
let clientIdSeq = 0;
const LIVE_HOST = 'https://api-m.paypal.com';
const SANDBOX_HOST = 'https://api-m.sandbox.paypal.com';

/** A PayPal-shaped env. `client` is unique per test so the module-scope token cache cannot leak between them. */
function env(over: Record<string, string> = {}) {
  return {
    PAYPAL_CLIENT_ID: `client-${(clientIdSeq += 1)}`,
    PAYPAL_SECRET: 'a-secret-never-returned',
    PAYPAL_ENV: 'live',
    FRONTEND_URL: 'https://prismfilehero.com',
    ...over,
  } as any;
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const tokenResponse = () => jsonResponse({ access_token: 'TOKEN-VALUE', expires_in: 3600, token_type: 'Bearer' });

function orderResponse(overrides: Record<string, any> = {}) {
  return {
    id: '5O190127TN364715T',
    status: 'PAYER_ACTION_REQUIRED',
    intent: 'CAPTURE',
    purchase_units: [
      {
        custom_id: DONATION_MARKER,
        description: 'Prism File Hero community donation',
        amount: { currency_code: 'USD', value: '10.00' },
        payments: { captures: [{ status: 'COMPLETED' }] },
      },
    ],
    links: [{ rel: 'payer-action', href: 'https://www.paypal.com/checkoutnow?token=5O190127TN364715T' }],
    ...overrides,
  };
}

/** Route every PayPal call the client may make; unmatched calls fail the test loudly. */
function installFetch(handler: (url: string, init: any) => Response | Promise<Response>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: any, init: any = {}) => {
      const url = String(typeof input === 'string' ? input : input.url);
      const headers: Record<string, string> = {};
      new Headers(init.headers || {}).forEach((value, key) => (headers[key.toLowerCase()] = value));
      let body: unknown = init.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          body = body;
        }
      }
      calls.push({ url, method: (init.method || 'GET').toUpperCase(), headers, body });
      return handler(url, init);
    }),
  );
}

const oauthCalls = () => calls.filter((c) => c.url.includes('/v1/oauth2/token'));
const createCalls = () => calls.filter((c) => c.url.endsWith('/v2/checkout/orders'));

beforeEach(() => {
  calls = [];
});

describe('the PayPal environment switch', () => {
  it('refuses to guess: an unset or malformed PAYPAL_ENV makes no request at all', async () => {
    for (const PAYPAL_ENV of [undefined, '', 'Sandbox', 'SANDBOX', 'production', 'sandbox ']) {
      const e = env();
      if (PAYPAL_ENV === undefined) delete e.PAYPAL_ENV;
      else e.PAYPAL_ENV = PAYPAL_ENV;
      installFetch(() => {
        throw new Error('no provider call expected while PAYPAL_ENV is unset or malformed');
      });
      await expect(createDonationOrder(e, '5.00', 'req-env')).rejects.toBeInstanceOf(PayPalProviderError);
      expect(calls.length, `${JSON.stringify(PAYPAL_ENV)} made ${calls.length} request(s) including a token call`).toBe(0);
    }
  });

  it('accepts exactly live or sandbox, case-sensitively', async () => {
    installFetch((url) =>
      url.includes('/v1/oauth2/token')
        ? tokenResponse()
        : jsonResponse(orderResponse({ links: [{ rel: 'payer-action', href: 'https://www.paypal.com/checkoutnow?token=A' }] })),
    );
    await expect(createDonationOrder(env(), '5.00', 'req-live')).resolves.toHaveProperty('orderId');

    installFetch((url) =>
      url.includes('/v1/oauth2/token')
        ? tokenResponse()
        : jsonResponse(orderResponse({ links: [{ rel: 'payer-action', href: 'https://www.sandbox.paypal.com/checkoutnow?token=A' }] })),
    );
    await expect(createDonationOrder(env({ PAYPAL_ENV: 'sandbox' }), '5.00', 'req-sbx')).resolves.toHaveProperty('orderId');
  });
});

describe('createDonationOrder', () => {
  it('caches the OAuth token across creates', async () => {
    const shared = env();
    installFetch((url) => (url.includes('/v1/oauth2/token') ? tokenResponse() : jsonResponse(orderResponse())));
    await createDonationOrder(shared, '5.00', 'req-1');
    await createDonationOrder(shared, '10.00', 'req-2');
    expect(oauthCalls().length, 'two creates must reuse one token').toBe(1);
    expect(createCalls().length).toBe(2);
  });

  it('sends the exact create body for a 10.00 donation', async () => {
    const e = env({ FRONTEND_URL: 'https://prismfilehero.com' });
    installFetch((url) => (url.includes('/v1/oauth2/token') ? tokenResponse() : jsonResponse(orderResponse())));
    await createDonationOrder(e, '10.00', 'req-exact');
    const created = createCalls()[0];
    expect(created.body).toEqual({
      intent: 'CAPTURE',
      purchase_units: [
        {
          amount: { currency_code: 'USD', value: '10.00' },
          custom_id: 'prism-community-donation-v1',
          description: 'Prism File Hero community donation',
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: 'Prism File Hero',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'PAY_NOW',
            // extensionless, like every other internal URL on this branch: Pages 308s /donate.html to
            // /donate, and the most redirect-sensitive navigation in the product must not depend on it
            return_url: 'https://prismfilehero.com/donate?donation=returned',
            cancel_url: 'https://prismfilehero.com/donate?donation=cancelled',
          },
        },
      },
    });
    expect(created.headers['paypal-request-id']).toBeTruthy();
    expect(created.headers.authorization).toBe('Bearer TOKEN-VALUE');
    expect(created.url).toBe(`${LIVE_HOST}/v2/checkout/orders`);
    // the credential travels only on the token call, and only as Basic
    const oauth = oauthCalls()[0];
    expect(oauth.headers.authorization).toBe(`Basic ${btoa(`${e.PAYPAL_CLIENT_ID}:${e.PAYPAL_SECRET}`)}`);
    expect(JSON.stringify(created.body)).not.toMatch(/secret|TOKEN-VALUE/);
  });

  it('uses the sandbox API host only when PAYPAL_ENV is sandbox', async () => {
    installFetch((url) => (url.includes('/v1/oauth2/token') ? tokenResponse() : jsonResponse(orderResponse({
      links: [{ rel: 'payer-action', href: 'https://www.sandbox.paypal.com/checkoutnow?token=X' }],
    }))));
    const result = await createDonationOrder(env({ PAYPAL_ENV: 'sandbox' }), '3.00', 'req-sandbox');
    expect(createCalls()[0].url).toBe(`${SANDBOX_HOST}/v2/checkout/orders`);
    expect(result.approvalUrl).toContain('www.sandbox.paypal.com');
  });

  it('never builds a double slash from a trailing-slash FRONTEND_URL', async () => {
    installFetch((url) => (url.includes('/v1/oauth2/token') ? tokenResponse() : jsonResponse(orderResponse())));
    await createDonationOrder(env({ FRONTEND_URL: 'https://prismfilehero.com/' }), '5.00', 'req-slash');
    const body: any = createCalls()[0].body;
    const ctx = body.payment_source.paypal.experience_context;
    expect(ctx.return_url).toBe('https://prismfilehero.com/donate?donation=returned');
    expect(ctx.cancel_url).toBe('https://prismfilehero.com/donate?donation=cancelled');
    expect(ctx.return_url).not.toContain('.com//');
  });

  it('prefers payer-action and falls back to approve', async () => {
    installFetch((url) =>
      url.includes('/v1/oauth2/token')
        ? tokenResponse()
        : jsonResponse(orderResponse({ links: [{ rel: 'approve', href: 'https://www.paypal.com/checkoutnow?token=A' }] })),
    );
    const viaApprove = await createDonationOrder(env(), '5.00', 'req-approve');
    expect(viaApprove.approvalUrl).toBe('https://www.paypal.com/checkoutnow?token=A');

    installFetch((url) =>
      url.includes('/v1/oauth2/token')
        ? tokenResponse()
        : jsonResponse(orderResponse({
            links: [
              { rel: 'approve', href: 'https://www.paypal.com/checkoutnow?token=A' },
              { rel: 'payer-action', href: 'https://www.paypal.com/checkoutnow?token=P' },
            ],
          })),
    );
    const viaPayerAction = await createDonationOrder(env(), '5.00', 'req-payer');
    expect(viaPayerAction.approvalUrl).toContain('token=P');
  });

  it('refuses an approval link that is not PayPal’s own https host', async () => {
    const bad = [
      'https://evil.example/checkoutnow',
      'http://www.paypal.com/checkoutnow?token=A',
      'https://www.paypal.com.evil.example/checkoutnow',
      'https://evilpaypal.com/checkoutnow',
      'https://www.sandbox.paypal.com/checkoutnow?token=A', // sandbox host while in live mode
    ];
    for (const href of bad) {
      installFetch((url) =>
        url.includes('/v1/oauth2/token')
          ? tokenResponse()
          : jsonResponse(orderResponse({ links: [{ rel: 'payer-action', href }] })),
      );
      await expect(createDonationOrder(env(), '5.00', `req-${href.length}`)).rejects.toBeInstanceOf(PayPalProviderError);
    }
  });

  it('refuses when no approval link exists at all', async () => {
    installFetch((url) =>
      url.includes('/v1/oauth2/token') ? tokenResponse() : jsonResponse(orderResponse({ links: [{ rel: 'self', href: 'https://api-m.paypal.com/x' }] })),
    );
    await expect(createDonationOrder(env(), '5.00', 'req-nolink')).rejects.toBeInstanceOf(PayPalProviderError);
  });

  it('returns only an order id and an approval url', async () => {
    installFetch((url) => (url.includes('/v1/oauth2/token') ? tokenResponse() : jsonResponse(orderResponse())));
    const result = await createDonationOrder(env(), '5.00', 'req-keys');
    expect(Object.keys(result).sort()).toEqual(['approvalUrl', 'orderId']);
    expect(result.orderId).toBe('5O190127TN364715T');
  });

  it('treats a provider 5xx or a malformed body as a provider error', async () => {
    installFetch((url) => (url.includes('/v1/oauth2/token') ? tokenResponse() : new Response('boom', { status: 500 })));
    await expect(createDonationOrder(env(), '5.00', 'req-500')).rejects.toBeInstanceOf(PayPalProviderError);

    installFetch((url) =>
      url.includes('/v1/oauth2/token') ? tokenResponse() : new Response('<html>not json</html>', { status: 200 }),
    );
    await expect(createDonationOrder(env(), '5.00', 'req-badjson')).rejects.toBeInstanceOf(PayPalProviderError);
  });
});

describe('captureDonationOrder', () => {
  const completedOrder = (captureStatus = 'COMPLETED') => ({
    ...orderResponse(),
    status: 'COMPLETED',
    purchase_units: [{ ...orderResponse().purchase_units[0], payments: { captures: [{ status: captureStatus }] } }],
  });

  it('reads the order back before capturing', async () => {
    installFetch((url, init) => {
      const method = (init.method || 'GET').toUpperCase();
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      if (method === 'GET') return jsonResponse(orderResponse({ status: 'APPROVED' }));
      return jsonResponse({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ status: 'COMPLETED' }] } }] });
    });
    const result = await captureDonationOrder(env(), '5O190127TN364715T', 'req-capture');
    expect(result).toEqual({ status: 'COMPLETED' });
    expect(calls.some((c) => c.method === 'GET' && c.url.endsWith('/v2/checkout/orders/5O190127TN364715T'))).toBe(true);
  });

  it('uses the deterministic capture request id', async () => {
    installFetch((url, init) => {
      const method = (init.method || 'GET').toUpperCase();
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      if (method === 'GET') return jsonResponse(orderResponse({ status: 'APPROVED' }));
      return jsonResponse({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ status: 'COMPLETED' }] } }] });
    });
    await captureDonationOrder(env(), '5O190127TN364715T', 'ignored-for-capture');
    const post = calls.find((c) => c.method === 'POST' && c.url.endsWith('/capture'));
    expect(post!.headers['paypal-request-id']).toBe('prism-donation-capture-5O190127TN364715T');
  });

  it('does not capture an already COMPLETED order again', async () => {
    installFetch((url, init) => {
      const method = (init.method || 'GET').toUpperCase();
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      if (method === 'GET') return jsonResponse(completedOrder());
      throw new Error('a capture POST must not be made for a COMPLETED order');
    });
    const result = await captureDonationOrder(env(), '5O190127TN364715T', 'req-done');
    expect(result).toEqual({ status: 'COMPLETED' });
    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/capture'))).toBe(false);
  });

  it('reports PENDING when the order is COMPLETED but the capture is not', async () => {
    installFetch((url, init) => {
      const method = (init.method || 'GET').toUpperCase();
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      if (method === 'GET') return jsonResponse(completedOrder('PENDING'));
      throw new Error('no POST expected');
    });
    const result = await captureDonationOrder(env(), '5O190127TN364715T', 'req-pending');
    expect(result).toEqual({ status: 'PENDING' });
  });

  it('refuses a declined or failed capture', async () => {
    for (const captureStatus of ['DECLINED', 'FAILED', 'REVERSED']) {
      installFetch((url, init) => {
        if (url.includes('/v1/oauth2/token')) return tokenResponse();
        if ((init.method || 'GET').toUpperCase() === 'GET') return jsonResponse(completedOrder(captureStatus));
        throw new Error('no POST expected');
      });
      await expect(captureDonationOrder(env(), '5O190127TN364715T', `req-${captureStatus}`)).rejects.toBeInstanceOf(
        DonationNotCapturableError,
      );
    }
  });

  it('refuses an order that is not ours, in any of the ways that matter', async () => {
    const refusals: Array<Record<string, any>> = [
      { intent: 'AUTHORIZE' },
      { customId: 'wrong' },
      { currency: 'EUR' },
      { value: '1.00' },
      { twoUnits: true },
      { status: 'PAYER_ACTION_REQUIRED' },
      { status: 'CREATED' },
      { status: 'VOIDED' },
      // an order that says COMPLETED but carries no capture is refused; an APPROVED one is still capturable
      { noCaptures: true, status: 'COMPLETED' },
    ];
    for (const shape of refusals) {
      const base = orderResponse();
      const unit = { ...base.purchase_units[0] };
      if (shape.customId) unit.custom_id = 'not-our-marker';
      if (shape.currency) unit.amount = { ...unit.amount, currency_code: shape.currency };
      if (shape.value) unit.amount = { ...unit.amount, value: shape.value };
      if (shape.noCaptures) delete unit.payments;
      const order = {
        ...base,
        intent: shape.intent || 'CAPTURE',
        status: shape.status || 'APPROVED',
        purchase_units: shape.twoUnits ? [unit, { ...unit }] : [unit],
      };
      installFetch((url, init) => {
        if (url.includes('/v1/oauth2/token')) return tokenResponse();
        if ((init.method || 'GET').toUpperCase() === 'GET') return jsonResponse(order);
        throw new Error(`a capture POST must not be made for ${JSON.stringify(shape)}`);
      });
      await expect(captureDonationOrder(env(), '5O190127TN364715T', 'req-refuse')).rejects.toBeInstanceOf(
        DonationNotCapturableError,
      );
    }
  });

  it('maps a 404 order to not-capturable and any other failure to the provider', async () => {
    installFetch((url) => {
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      return new Response('{"name":"RESOURCE_NOT_FOUND"}', { status: 404, headers: { 'content-type': 'application/json' } });
    });
    await expect(captureDonationOrder(env(), '5O190127TN364715T', 'req-404')).rejects.toBeInstanceOf(
      DonationNotCapturableError,
    );

    installFetch((url) => {
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      return new Response('nope', { status: 503 });
    });
    await expect(captureDonationOrder(env(), '5O190127TN364715T', 'req-503')).rejects.toBeInstanceOf(PayPalProviderError);
  });

  it('re-reads the order when PayPal says it was already captured', async () => {
    let reads = 0;
    installFetch((url, init) => {
      const method = (init.method || 'GET').toUpperCase();
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      if (method === 'POST') {
        return jsonResponse({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] }, 422);
      }
      reads += 1;
      // first read: approved, so a capture is attempted. second read: the capture already happened.
      return jsonResponse(reads === 1 ? orderResponse({ status: 'APPROVED' }) : completedOrder('COMPLETED'));
    });
    const result = await captureDonationOrder(env(), '5O190127TN364715T', 'req-already');
    expect(result).toEqual({ status: 'COMPLETED' });
    expect(reads, 'the client must re-GET after ORDER_ALREADY_CAPTURED').toBeGreaterThanOrEqual(2);
  });

  it('refuses an order id that is not shaped like one, without calling the provider', async () => {
    installFetch(() => {
      throw new Error('no provider call expected for a malformed order id');
    });
    for (const bad of ['abc', '5O19-0127', "1; DROP TABLE", 'x'.repeat(40)]) {
      await expect(captureDonationOrder(env(), bad, 'req-badid')).rejects.toBeInstanceOf(DonationNotCapturableError);
    }
    expect(calls.length).toBe(0);
  });

  it('returns only a status, and never a payer field or a raw body', async () => {
    installFetch((url, init) => {
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      if ((init.method || 'GET').toUpperCase() === 'GET') return jsonResponse(completedOrder());
      throw new Error('no POST');
    });
    const result = await captureDonationOrder(env(), '5O190127TN364715T', 'req-shape');
    expect(Object.keys(result)).toEqual(['status']);
    expect(JSON.stringify(result)).not.toMatch(/payer|email|capture_id|5O19/i);
  });

  it('treats an empty provider body as a provider error, not a crash', async () => {
    installFetch((url) => {
      if (url.includes('/v1/oauth2/token')) return tokenResponse();
      return new Response('', { status: 200 });
    });
    await expect(captureDonationOrder(env(), '5O190127TN364715T', 'req-empty')).rejects.toBeInstanceOf(
      PayPalProviderError,
    );
  });
});
