#!/usr/bin/env node
/**
 * The sandbox probe for community donations — run it once, by hand, before production credentials exist.
 *
 *   node scripts/donation-sandbox-check.mjs
 *   node scripts/donation-sandbox-check.mjs --capture <orderId>
 *
 * What it proves: that a PayPal REST app can open an Orders v2 donation for $3 and, after a human approves it
 * in a browser with a sandbox buyer account, that the same credentials can capture it. Nothing in this product
 * has ever done that against PayPal, and no mocked test can; this is the one step that needs a person.
 *
 * What it deliberately cannot do:
 *   - run against live. `PAYPAL_ENV=live`, or unset, is refused before a single request is made;
 *   - run without both credentials. A half-configured environment is refused rather than probed;
 *   - approve or capture on its own. It opens an order, prints the approval URL to stdout, and stops. The
 *     capture only happens when a human passes `--capture <orderId>` after approving in the PayPal UI;
 *   - write anything to disk. The approval URL is a live payment link, so it goes to the terminal and nowhere
 *     else — no log file, no artifact, no committed note.
 *
 * `run()` takes its environment, fetch implementation and log sink as arguments so
 * tests/donationSandboxCheck.test.ts can assert the refusals above without making a request.
 */
// The same string the Worker writes and validates against. It is spelled here rather than imported from
// worker/src/donations/donationPolicy.ts because that import makes Node reparse a typeless package on every
// run of a manual, security-relevant script. tests/donationSandboxCheck.test.ts compares this constant against
// the Worker's own, so the two cannot drift without a failing test.
export const DONATION_MARKER = 'prism-community-donation-v1';

const SANDBOX_HOST = 'https://api-m.sandbox.paypal.com';
const LIVE_HOST = 'https://api-m.paypal.com';
/** The smallest preset: the probe should cost a sandbox buyer as little as possible. */
const PROBE_AMOUNT = '3.00';
const ORDER_ID = /^[A-Z0-9]{10,32}$/;

// The same exact-string rule the Worker uses: `Sandbox` and `SANDBOX` are not sandbox here either, so the two
// implementations of this decision cannot disagree about which PayPal a run touches.
export function apiHost(env) {
  return env.PAYPAL_ENV === 'sandbox' ? SANDBOX_HOST : LIVE_HOST;
}

/**
 * @param argv  the arguments after the script name
 * @param deps  { env, fetchImpl, log } — injected so the guards are testable without a network
 */
export async function run(argv, { env = {}, fetchImpl = fetch, log = console.log } = {}) {
  const out = [];
  const say = (line) => {
    out.push(line);
    log(line);
  };
  const fail = (line) => {
    say(line);
    return { code: 1, out, filesWritten: [] };
  };

  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET) return fail('sandbox credentials not configured');
  const mode = env.PAYPAL_ENV;
  if (mode !== 'sandbox') return fail('This check only runs against sandbox. Set PAYPAL_ENV=sandbox to use it.');

  const host = apiHost(env);
  const wantsCapture = argv[0] === '--capture';
  const orderId = wantsCapture ? argv[1] : '';
  if (wantsCapture && !ORDER_ID.test(String(orderId || ''))) {
    return fail('--capture needs a real order id (10-32 uppercase letters and digits)');
  }

  let token;
  try {
    const response = await fetchImpl(`${host}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_SECRET}`)}`,
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body: 'grant_type=client_credentials',
    });
    const body = await response.json();
    token = body && body.access_token;
    if (!response.ok || !token) return fail('the sandbox token request failed');
  } catch (error) {
    return fail('the sandbox token request could not be made');
  }

  const call = (method, path, body) =>
    fetchImpl(`${host}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).then(async (response) => {
      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      return { ok: response.ok, status: response.status, payload };
    });

  if (wantsCapture) {
    const read = await call('GET', `/v2/checkout/orders/${orderId}`);
    if (!read.ok) return fail(`order ${orderId} could not be read (${read.status})`);
    const units = Array.isArray(read.payload?.purchase_units) ? read.payload.purchase_units : [];
    if (read.payload?.intent !== 'CAPTURE' || units.length !== 1 || units[0].custom_id !== DONATION_MARKER) {
      return fail('that order is not a Prism sandbox donation probe');
    }
    const state = read.payload?.status;
    let payload = read.payload;
    if (state === 'APPROVED') {
      const captured = await call('POST', `/v2/checkout/orders/${orderId}/capture`, {});
      if (!captured.ok) return fail(`the capture request failed (${captured.status})`);
      payload = captured.payload;
    } else if (state !== 'COMPLETED') {
      return fail(`order ${orderId} is ${state}; approve it in the browser first`);
    }
    const capture = payload?.purchase_units?.[0]?.payments?.captures?.[0];
    if (!capture) return fail('the capture returned no capture record');
    // Only the status. Amounts, payer details and capture ids stay in PayPal's response, not in a terminal log.
    say(`status ${capture.status}`);
    return { code: 0, out, filesWritten: [] };
  }

  const created = await call('POST', '/v2/checkout/orders', {
    intent: 'CAPTURE',
    purchase_units: [
      {
        amount: { currency_code: 'USD', value: PROBE_AMOUNT },
        custom_id: DONATION_MARKER,
        description: 'Prism File Hero sandbox donation probe',
      },
    ],
    payment_source: {
      paypal: {
        experience_context: {
          brand_name: 'Prism File Hero',
          shipping_preference: 'NO_SHIPPING',
          user_action: 'PAY_NOW',
          return_url: 'https://prismfilehero.com/donate?donation=returned',
          cancel_url: 'https://prismfilehero.com/donate?donation=cancelled',
        },
      },
    },
  });
  if (!created.ok) return fail('the sandbox order could not be created');

  const approval = (created.payload?.links || []).find((l) => l.rel === 'payer-action' || l.rel === 'approve');
  let approvalUrl = '';
  let approvalHost = 'none';
  try {
    const parsed = new URL(approval.href);
    if (parsed.protocol !== 'https:') throw new Error('not https');
    approvalUrl = parsed.href;
    approvalHost = parsed.hostname;
  } catch {
    return fail('the sandbox response carried no usable approval link');
  }

  say('order created');
  say(`approval host: ${approvalHost}`);
  say(`approval url: ${approvalUrl}`);
  say(`Open the approval URL in a browser, approve with a sandbox buyer, then rerun with --capture ${created.payload.id}`);
  return { code: 0, out, filesWritten: [] };
}

if (process.argv[1] && process.argv[1].endsWith('donation-sandbox-check.mjs')) {
  const result = await run(process.argv.slice(2), { env: process.env });
  process.exit(result.code);
}
