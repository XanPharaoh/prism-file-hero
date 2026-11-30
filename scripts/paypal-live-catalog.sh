#!/usr/bin/env bash
#
# Creates the live PayPal subscription catalog for Prism File Hero: two products,
# four plans (activated), and the webhook the Worker verifies against.
#
# Why a script rather than the dashboard: the developer dashboard exposes an
# "Add Webhook" button but no plan management, and the Business dashboard paths
# tried on 2026-11-23 (businessmanage/subscriptions/products,
# dashboard/catalog/products) both 404. PayPal's own docs state products and
# plans are created "manually in the PayPal Business dashboard, or
# programmatically using the Subscriptions API". This is the programmatic half.
#
# Endpoints, taken from the API reference rather than guessed:
#   POST /v1/oauth2/token                 form-encoded, Basic auth
#   POST /v1/catalogs/products
#   POST /v1/billing/plans                + POST /v1/billing/plans/{id}/activate
#   POST /v1/notifications/webhooks       NOT /v1/webhooks
#
# The secret is typed here, used once, never printed, never stored, and never
# placed on a command line — Basic auth reaches curl through a 0600 header file,
# because `-u id:secret` and `-H "Authorization: ..."` are both readable through
# /proc by any process on the machine.
#
# Idempotent: existing products, plans and webhooks are matched by name/URL and
# reused, so re-running does not create a second Professional Annual.

set -euo pipefail

API="https://api-m.paypal.com"
CLIENT_ID="${PAYPAL_CLIENT_ID:-}"
WEBHOOK_URL="https://prism-worker.prismfilehero.workers.dev/api/paypal/webhook"
CONF="$HOME/.config/prism-file-hero/paypal-live.env"
CURRENCY="USD"

# Amounts mirror site/pricing.html, the promise customers actually see.
# The annual figures are the yearly totals: 12 x the per-month rate the owner set.
PRO_MONTHLY="10.00"
PRO_ANNUAL="95.88"          # 7.99 x 12
BUSINESS_MONTHLY="20.00"
BUSINESS_ANNUAL="227.88"    # 18.99 x 12

mkdir -p "$(dirname "$CONF")"; chmod 700 "$(dirname "$CONF")"
touch "$CONF"; chmod 600 "$CONF"
if [[ -z "$CLIENT_ID" ]]; then
  CLIENT_ID=$(node -e 'const fs=require("node:fs");const line=fs.readFileSync(process.argv[1],"utf8").split("\\n").find(l=>l.startsWith("PAYPAL_CLIENT_ID="));process.stdout.write(line?line.slice("PAYPAL_CLIENT_ID=".length):"")' "$CONF")
fi
[[ -n "$CLIENT_ID" ]] || { echo "Set PAYPAL_CLIENT_ID in the environment or $CONF; nothing changed."; exit 1; }

cat <<EOF
Live PayPal catalog — $CURRENCY
  Professional  $PRO_MONTHLY/mo   ·   $PRO_ANNUAL/yr   (7.99 x 12)
  Business      $BUSINESS_MONTHLY/mo  ·   $BUSINESS_ANNUAL/yr  (18.99 x 12)
  Webhook       $WEBHOOK_URL

These become real, chargeable prices. Nothing is created that already exists.
EOF
printf '\nContinue? [y/N] '; read -r go; [[ "$go" =~ ^[Yy] ]] || { echo "stopped, nothing changed."; exit 1; }

printf 'Paste the LIVE app Secret key (hidden, used once, never stored): '
read -rs PAYPAL_SECRET; printf '\n'
[ -n "$PAYPAL_SECRET" ] || { echo "no secret entered, nothing done."; exit 1; }

HDR=$(mktemp); chmod 600 "$HDR"
cleanup() { rm -f "$HDR"; unset PAYPAL_SECRET PP_ACCESS; }
trap cleanup EXIT

printf 'Authorization: Basic %s\r\n' "$(printf '%s:%s' "$CLIENT_ID" "$PAYPAL_SECRET" | base64 -w0)" > "$HDR"
unset PAYPAL_SECRET

echo "── token ─────────────────────────────────────────────────"
tok_json=$(curl -sS --max-time 60 -H "@$HDR" \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'grant_type=client_credentials' "$API/v1/oauth2/token")
PP_ACCESS=$(printf '%s' "$tok_json" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).access_token||"")}catch(e){console.log("")}})')
[ -n "$PP_ACCESS" ] || { echo "  ✗ no live token. Body was:"; printf '%s\n' "$tok_json" | head -c 400; exit 1; }
echo "  ✓ live token obtained (${#PP_ACCESS} chars, not printed)"

export PP_ACCESS API WEBHOOK_URL CONF CURRENCY \
       PRO_MONTHLY PRO_ANNUAL BUSINESS_MONTHLY BUSINESS_ANNUAL

echo "── catalog ───────────────────────────────────────────────"
node <<'JS'
const fs = await import('node:fs');
const {
  PP_ACCESS, API, WEBHOOK_URL, CONF, CURRENCY,
  PRO_MONTHLY, PRO_ANNUAL, BUSINESS_MONTHLY, BUSINESS_ANNUAL,
} = process.env;

const call = async (method, path, body) => {
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${PP_ACCESS}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* 204 and error pages have no body */ }
  if (!r.ok) {
    throw new Error(`${method} ${path} → HTTP ${r.status}\n${text.slice(0, 500)}`);
  }
  return json;
};

const PRODUCT_CATEGORY = 'SOFTWARE';

const products = [
  { name: 'Prism File Hero Professional',
    description: 'Document tools for accountants, bookkeepers and heavy document work.',
    plans: [
      { name: 'Professional Monthly', unit: 'MONTH', count: 1, price: PRO_MONTHLY },
      { name: 'Professional Annual',  unit: 'YEAR',  count: 1, price: PRO_ANNUAL  },
    ] },
  { name: 'Prism File Hero Business',
    description: 'Document tooling for practices running many clients at volume.',
    plans: [
      { name: 'Business Monthly', unit: 'MONTH', count: 1, price: BUSINESS_MONTHLY },
      { name: 'Business Annual',  unit: 'YEAR',  count: 1, price: BUSINESS_ANNUAL  },
    ] },
];

const listAll = async (path, key) => {
  const items = [];
  for (let page = 1; page <= 100; page++) {
    const separator = path.includes('?') ? '&' : '?';
    const result = await call('GET', `${path}${separator}page_size=20&page=${page}`);
    const batch = Array.isArray(result?.[key]) ? result[key] : [];
    items.push(...batch);
    if (batch.length < 20) return items;
  }
  throw new Error(`PayPal list ${path} exceeded 100 pages; refusing to risk a duplicate`);
};

const ids = {};

for (const spec of products) {
  const all = await listAll('/v1/catalogs/products', 'products');
  let product = all.find(p => p.name === spec.name);
  if (product) {
    console.log(`  · product "${spec.name}" already exists → ${product.id}`);
  } else {
    product = await call('POST', '/v1/catalogs/products',
      { name: spec.name, description: spec.description, type: 'SERVICE', category: PRODUCT_CATEGORY });
    console.log(`  ✓ created product "${spec.name}" → ${product.id}`);
  }

  for (const plan of spec.plans) {
    const existing = await listAll(`/v1/billing/plans?product_id=${product.id}`, 'plans');
    let found = existing.find(p => p.name === plan.name);

    if (!found) {
      found = await call('POST', '/v1/billing/plans', {
        product_id: product.id,
        name: plan.name,
        status: 'INACTIVE',
        description: `Prism File Hero ${plan.name}`,
        payment_preferences: {
          auto_bill_outstanding: true,
          setup_fee: { currency_code: CURRENCY, value: '0' },
          setup_fee_failure_action: 'CONTINUE',
          payment_failure_threshold: 3,
        },
        billing_cycles: [{
          tenure_type: 'REGULAR', sequence: 1,
          frequency: { interval_unit: plan.unit, interval_count: plan.count },
          pricing_scheme: { fixed_price: { currency_code: CURRENCY, value: plan.price } },
          total_cycles: 0,
        }],
      });
      console.log(`  ✓ created plan "${plan.name}" (${plan.price} ${CURRENCY} per ${plan.unit}) → ${found.id}`);
    } else {
      console.log(`  · plan "${plan.name}" already exists (${found.status}) → ${found.id}`);
    }

    if (found.status !== 'ACTIVE') {
      await call('POST', `/v1/billing/plans/${found.id}/activate`);
      console.log(`  ✓ activated ${found.id}`);
    }
    const check = await call('GET', `/v1/billing/plans/${found.id}`);
    if (check.status !== 'ACTIVE') throw new Error(`plan ${found.id} (${plan.name}) is ${check.status}, not ACTIVE — checkout would refuse it`);
    ids[plan.name] = found.id;
  }
}

const EVENT_TYPES = [
  'BILLING.SUBSCRIPTION.ACTIVATED',
  'BILLING.SUBSCRIPTION.CANCELLED',
  'BILLING.SUBSCRIPTION.UPDATED',
  'BILLING.SUBSCRIPTION.SUSPENDED',
  'BILLING.SUBSCRIPTION.EXPIRED',
  'BILLING.SUBSCRIPTION.PAYMENT.FAILED',
  'PAYMENT.SALE.COMPLETED',
  'PAYMENT.SALE.REFUNDED',
  'PAYMENT.SALE.REVERSED',
];

const hooks = (await call('GET', '/v1/notifications/webhooks')).webhooks || [];
let hook = hooks.find(w => w.url === WEBHOOK_URL);
if (hook) {
  const existing = new Set((hook.event_types || []).map((event) => event.name));
  const missing = EVENT_TYPES.filter((name) => !existing.has(name));
  if (missing.length) {
    await call('PATCH', `/v1/notifications/webhooks/${hook.id}`, [{
      op: 'replace', path: '/event_types', value: EVENT_TYPES.map((name) => ({ name })),
    }]);
    console.log(`  ✓ repaired webhook ${hook.id}: added ${missing.length} missing event types`);
  } else {
    console.log(`  · webhook for ${WEBHOOK_URL} already exists with all required events → ${hook.id}`);
  }
} else {
  hook = await call('POST', '/v1/notifications/webhooks', {
    url: WEBHOOK_URL,
    event_types: EVENT_TYPES.map((name) => ({ name })),
  });
  console.log(`  ✓ created webhook → ${hook.id}`);
}
console.log(`  (those ${EVENT_TYPES.length} event types are the subscription/payment events apply_paypal_event consumes)`);

const wanted = {
  PAYPAL_ENV: 'live',
  PAYPAL_PLAN_PRO_MONTHLY: ids['Professional Monthly'],
  PAYPAL_PLAN_PRO_ANNUAL: ids['Professional Annual'],
  PAYPAL_PLAN_BUSINESS_MONTHLY: ids['Business Monthly'],
  PAYPAL_PLAN_BUSINESS_ANNUAL: ids['Business Annual'],
  PAYPAL_WEBHOOK_ID: hook.id,
};
const keep = fs.existsSync(CONF)
  ? fs.readFileSync(CONF, 'utf8').split('\n').filter(l => l && !Object.keys(wanted).includes(l.split('=')[0]))
  : [];
const out = [...keep, ...Object.entries(wanted).map(([k, v]) => `${k}=${v}`)].sort().join('\n') + '\n';
fs.writeFileSync(CONF, out, { mode: 0o600 });
console.log(`  ✓ recorded identifiers (no secrets) in ${CONF}, mode 600`);
for (const [k, v] of Object.entries(wanted)) console.log(`      ${k}=${v}`);
JS

echo
echo "Next: bash scripts/paypal-live-secrets-wizard.sh   # pushes these ids + the secret into the Worker"
echo "      then a deploy, so the FRONTEND_URL var takes effect."
