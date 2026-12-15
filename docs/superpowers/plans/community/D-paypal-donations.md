# Plan D — PayPal community donations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Read `00-execution-guide.md` first. Plans A–C must be complete.

**Goal:** Let a visitor optionally support the free project with a verified one-time PayPal donation. No account, entitlement, or database record.

**Architecture:** A small Worker module creates and captures PayPal Orders v2 using the existing REST credentials. A static `/donate.html` page with a page-scoped `donate.js` handles presets and honest return states. Shared nav, footer, and homepage provide entry points. Release checks enforce `noindex` and the absence of any paid side effect.

**Tech Stack:** TypeScript Cloudflare Worker, PayPal Orders v2 REST, KV throttling, vanilla JS, Vitest/jsdom, Playwright, static release router.

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`

## Global Constraints

- Presets are exactly `3.00`, `5.00`, `10.00` USD (labels `$3`, `$5`, `$10`); default `5.00`. No client-supplied free amount.
- Routes are anonymous: no Authorization header, Clerk, Supabase, entitlement, account, receipt, webhook, donation table, or plan change.
- Return and cancel URLs are built only from `FRONTEND_URL`. Approval URLs must be `https:` on `www.paypal.com` (live) or `www.sandbox.paypal.com` (sandbox).
- API hosts: live `https://api-m.paypal.com`, sandbox `https://api-m.sandbox.paypal.com`.
- Never print or commit credential values. Secret entry is an owner terminal step.
- Automation never makes a live transaction and never changes a production secret.
- Copy never says "charity" or "tax-deductible", and never implies a donation unlocks anything.

## Review Focus

- Cancel, double-click, refreshing the return URL, or a malformed/missing token never shows "thank you" (D5).
- A foreign order, wrong marker/amount/currency, non-approved order, or non-PayPal approval link is refused before capture (D2).
- A network failure after capture must not claim "No donation was captured". Show the `unknown` state instead (D5).
- Create and capture stay usable anonymously while resisting spam (body size and IP/order throttles) (D3).
- The CSP adds no PayPal script, frame, or connect host, and the page never calls entitlement or billing APIs (D5, D6).

---

### Task D0: Branch and discovery

**Files:** Create `docs/superpowers/plans/notes/D-discovery.md`

- [ ] **Step 1:** `git checkout -b community/d-donations`. Record the baseline test counts.
- [ ] **Step 2:** In `worker/src/index.ts`, find the names and signatures of the existing helpers for strict origin/CORS, bounded JSON reading, KV throttling, and JSON responses. Write them under `## Helpers`. **Reuse these. Do not write new ones.**
- [ ] **Step 3:** Find the KV namespace binding name used for throttling in `wrangler.toml`. Write it down.
- [ ] **Step 4:** List the `wrangler.toml` environment names (`[env.staging]`, `[env.production]`, …) and the current `ALLOWED_ORIGINS` for each. Note whether `https://www.prismfilehero.com` also serves the site. If it does, it must be in `ALLOWED_ORIGINS`.
- [ ] **Step 5:** Check how the static site knows the Worker origin (search `site/assets/*.js` for the API base). Write the constant name.
- [ ] **Step 6:** Commit the notes.

---

### Task D1: Donation policy module

**Files:** Create `worker/src/donations/donationPolicy.ts` and `tests/donationPolicy.test.ts`.

**Interfaces — Produces:**
```ts
export const DONATION_CURRENCY = 'USD';
export const DONATION_PRESETS = ['3.00', '5.00', '10.00'] as const;
export type DonationAmount = typeof DONATION_PRESETS[number];
export const DEFAULT_DONATION: DonationAmount = '5.00';
export const DONATION_MARKER = 'prism-community-donation-v1';
export const DONATION_DESCRIPTION = 'Prism File Hero community donation';
export function isDonationAmount(value: unknown): value is DonationAmount;
export function isPayPalOrderId(value: unknown): value is string; // /^[A-Z0-9]{10,32}$/
```

- [ ] **Step 1: Tests:** `'3.00'`, `'5.00'`, `'10.00'` pass. `5`, `'5'`, `'5.00 '`, `'0.01'`, `'1.00'`, `'$5'`, `{}`, `null`, and `['5.00']` fail. Order IDs: `'5O190127TN364715T'` passes; `'abc'`, `'5O19-0127'`, `'A'.repeat(33)`, and `123` fail.
- [ ] **Step 2:** Run `npx vitest run tests/donationPolicy.test.ts --pool=threads`. Expect: FAIL.
- [ ] **Step 3:** Implement with `DONATION_PRESETS.includes(value as any) && typeof value === 'string'`.
- [ ] **Step 4:** Run. Expect: PASS. Mutation: add `'1.00'` to the presets → FAIL → undo → PASS.
- [ ] **Step 5:** Commit `feat(donations): add donation policy`.

---

### Task D2: PayPal Orders client

**Files:** Create `worker/src/donations/paypalOrders.ts` and `tests/paypalOrdersClient.test.ts`.

**Interfaces — Consumes:** D1. Env `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `PAYPAL_ENV: 'live' | 'sandbox'`, `FRONTEND_URL`.
**Interfaces — Produces:**
```ts
export class DonationNotCapturableError extends Error {}   // routes map → 409
export class PayPalProviderError extends Error {}          // routes map → 502
export function createDonationOrder(env: DonationEnv, amount: DonationAmount, requestId: string):
  Promise<{ orderId: string; approvalUrl: string }>;
export function captureDonationOrder(env: DonationEnv, orderId: string, requestId: string):
  Promise<{ status: 'COMPLETED' | 'PENDING' }>;
```

**Create request body (exact):**
```json
{
  "intent": "CAPTURE",
  "purchase_units": [{
    "amount": { "currency_code": "USD", "value": "<amount>" },
    "custom_id": "prism-community-donation-v1",
    "description": "Prism File Hero community donation"
  }],
  "payment_source": { "paypal": { "experience_context": {
    "brand_name": "Prism File Hero",
    "shipping_preference": "NO_SHIPPING",
    "user_action": "PAY_NOW",
    "return_url": "<FRONTEND_URL>/donate.html?donation=returned",
    "cancel_url": "<FRONTEND_URL>/donate.html?donation=cancelled"
  } } }
}
```
PayPal appends `&token=<orderId>` to both URLs itself. Remove any trailing `/` from `FRONTEND_URL` first. Header `PayPal-Request-Id: <requestId>` (fresh `crypto.randomUUID()` per create).

**Approval link:** take the link with `rel === "payer-action"`. If there isn't one, take `rel === "approve"`. Parse it with `new URL()`. It must be `protocol === 'https:'` and `hostname` must equal the expected host **exactly** (not `endsWith`). Otherwise throw `PayPalProviderError`.

**Capture algorithm (follow exactly):**
1. `GET /v2/checkout/orders/{id}`. A 404 → `DonationNotCapturableError`. Other non-2xx → `PayPalProviderError`.
2. Verify: `intent === 'CAPTURE'`; exactly 1 purchase unit; `custom_id === DONATION_MARKER`; `amount.currency_code === 'USD'`; `isDonationAmount(amount.value)`. Any failure → `DonationNotCapturableError`.
3. If `status === 'COMPLETED'`, go to step 6 (no second capture).
4. If `status === 'APPROVED'`, `POST /v2/checkout/orders/{id}/capture` with header `PayPal-Request-Id: prism-donation-capture-<id>` and an empty JSON body. If you get 422 with issue `ORDER_ALREADY_CAPTURED`, re-GET and go to step 6.
5. Any other status (`CREATED`, `PAYER_ACTION_REQUIRED`, `SAVED`, `VOIDED`) → `DonationNotCapturableError`.
6. Read `purchase_units[0].payments.captures[0].status`. `COMPLETED` → `{status:'COMPLETED'}`. `PENDING` → `{status:'PENDING'}`. Missing or anything else (`DECLINED`, `FAILED`) → `DonationNotCapturableError`. **The order status alone is not proof**: an order can be `COMPLETED` while its capture is `PENDING`.

**OAuth:** `POST /v1/oauth2/token`, body `grant_type=client_credentials`, Basic auth. Cache the token in module scope until `expires_in − 60` seconds. All requests go through one `call(env, method, path, body?, headers?)` helper. `readJson` treats an empty or invalid body as `PayPalProviderError`. Never return or log payer email, name, address, capture IDs, or raw bodies.

- [ ] **Step 1: Write tests** with a mocked `fetch` (record every call):
  - `token is cached`: two creates → one OAuth call.
  - `create sends the exact body` (deep-equal the JSON above for `'10.00'`), plus the sandbox API host when `PAYPAL_ENV=sandbox`, the live host when `live`, and a non-empty `PayPal-Request-Id`.
  - `return/cancel URLs` when `FRONTEND_URL='https://prismfilehero.com/'`: no double slash.
  - `accepts payer-action link`, and `accepts approve link as fallback`.
  - `refuses foreign link`: `https://evil.example/checkoutnow`, `http://www.paypal.com/...`, `https://www.paypal.com.evil.example/...`, `https://evilpaypal.com/checkoutnow`, and a sandbox host while in live mode all throw `PayPalProviderError`.
  - Capture refusals (no capture POST made): wrong intent, wrong marker, `USD`→`EUR`, amount `'1.00'`, two purchase units, status `PAYER_ACTION_REQUIRED`, GET 404.
  - `capture uses deterministic request id` `prism-donation-capture-<id>`.
  - `already COMPLETED order is not recaptured` and returns the capture status.
  - `order COMPLETED but capture PENDING → PENDING`.
  - `422 ORDER_ALREADY_CAPTURED → re-GET → COMPLETED`.
  - `capture DECLINED → DonationNotCapturableError`.
  - `malformed JSON / empty body → PayPalProviderError`.
  - `result has only status`: `Object.keys(result)` deep-equals `['status']`.
- [ ] **Step 2:** Run `npx vitest run tests/paypalOrdersClient.test.ts --pool=threads`. Expect: FAIL.
- [ ] **Step 3:** Implement to the rules above.
- [ ] **Step 4:** Run. Expect: PASS.
- [ ] **Step 5: Mutations:** (a) change the host check to `hostname.endsWith('paypal.com')` → the `evilpaypal.com` test FAILS. (b) Return the order status instead of the capture status → the PENDING test FAILS. Undo both → PASS → `git diff` clean.
- [ ] **Step 6:** Commit `feat(donations): add verified PayPal order creation and capture`.

---

### Task D3: Anonymous routes with throttles

**Files:** Modify `worker/src/index.ts` and `scripts/worker-routes-check.mjs`. Create `worker/src/donations/donationThrottle.ts` and `tests/donationRoutes.test.ts`.

**Routes:**

| Request | Responses |
|---|---|
| `POST /api/donations/paypal/orders` body `{"amount":"5.00"}` | 200 `{orderId, approvalUrl}` · 400 bad JSON / unknown field / bad amount / body > 1024 bytes · 403 unknown origin · 429 + `Retry-After` · 502 provider |
| `POST /api/donations/paypal/orders/:orderId/capture` (empty body) | 200 `{status:"COMPLETED"}` · 202 `{status:"PENDING"}` · 400 malformed ID · 403 · 409 not capturable · 429 · 502 |
| any other path or method under `/api/donations/` | 404 (405 only if the existing router already uses 405) |

**Throttle (fixed window, KV, key = `don:<kind>:<sha256(ip)>:<windowStart>`):** create 10 per 10 min per IP; capture 20 per 10 min per IP; capture 5 per 10 min per order ID (key `don:order:<orderId>:<windowStart>`). TTL 660 s. Never store or log a raw IP. KV is eventually consistent, so this is a coarse spam brake, not exact accounting. Write that in a code comment.

- [ ] **Step 1: Write tests** (mocked env, KV, and PayPal client):
  - Create works with **no** Authorization header; the response body has only `orderId` and `approvalUrl`.
  - A disallowed `Origin` → 403, and PayPal is not called.
  - Body `{"amount":"1.00"}`, `{"amount":5}`, `{"amount":"5.00","x":1}`, invalid JSON, and a 1025-byte body → 400, and PayPal is not called.
  - Capture with id `abc` → 400; `/orders/ABCDEFGHIJ12/capture/extra` → 404.
  - The client's `DonationNotCapturableError` → 409; `PayPalProviderError` → 502, and the body has no `stack`, `paypal`, or upstream text.
  - The 11th create in a window → 429 with a `Retry-After` header.
  - The KV key never contains the raw test IP `203.0.113.7`.
  - The source scan of `worker/src/donations/` and the new route block finds no `auth`, `clerk`, `supabase`, `entitlement`, or `usage` call.
- [ ] **Step 2:** Run. Expect: FAIL.
- [ ] **Step 3:** Register the routes **before** the final 404, using the D0 helpers for origin, CORS, and bounded JSON. Call no auth helper.
- [ ] **Step 4:** Run. Expect: PASS. Extend `worker-routes-check.mjs` with: create without credentials returns 400 for a bad amount, and capture with a malformed ID returns 400. Never call real PayPal from the route check.
- [ ] **Step 5:** Commit `feat(worker): expose anonymous throttled PayPal donation routes`.

---

### Task D4: Worker bindings

**Files:** Modify `worker/wrangler.toml`.

- [ ] **Step 1:** In **every** environment block, restate `PAYPAL_ENV` (`sandbox` for local/staging, `live` for production), `FRONTEND_URL`, `ALLOWED_ORIGINS`, and the KV binding from D0. `[vars]` and KV bindings do **not** inherit into `[env.*]`.
- [ ] **Step 2:** Add a comment listing `PAYPAL_CLIENT_ID` and `PAYPAL_SECRET` as secrets set by the owner with `wrangler secret put`. Put **no values** in the file.
- [ ] **Step 3:** Start the local Worker per `AGENTS.md`. Run `npm run check:worker && npm run typecheck --prefix worker && npm run check:secrets`. Expect: PASS.
- [ ] **Step 4:** Commit `chore(worker): declare donation bindings`.

---

### Task D5: Donation page and honest return states

**Files:** Create `site/donate.html`, `site/assets/donate.js`, `tests/donatePage.test.ts`. Modify `site/assets/site.css`.

**Exact copy:**

| State | Trigger | Text |
|---|---|---|
| idle | no `donation` param | (form shown) |
| success | capture 200 | `Thank you — PayPal confirmed your donation.` |
| pending | capture 202 | `PayPal is still processing this donation. Keep your PayPal receipt for confirmation.` |
| cancelled | `?donation=cancelled` | `Donation cancelled. No donation was captured.` |
| unconfirmed | `?donation=returned` with a missing or invalid token, or capture 400/409 | `PayPal did not confirm this donation. No donation was captured.` |
| **unknown** (new, owner to approve) | network error, 429, 5xx | `We couldn't confirm this donation right now. Check your PayPal activity before trying again.` |

Form: radio group with legend `Choose an amount`, options `$3`, `$5` (checked), `$10`. Button text `Donate $5 with PayPal`, which updates to the selected amount. Body copy: `Prism File Hero is free and community-supported. A donation is optional and unlocks nothing.` Privacy: `PayPal processes your payment. Prism File Hero does not receive or store your PayPal account or profile details.`

**Return flow, in this order:** (1) read `donation` and `token` from `location.search`; (2) `history.replaceState(null, '', location.pathname)`; (3) if returned and `isPayPalOrderId(token)`, POST capture **once** (module-level `captureStarted` flag); (4) render the state via `textContent`. A later refresh has no params, so it shows the idle form. That is correct: never a false thank-you, never a false failure. Never retry capture automatically.

- [ ] **Step 1: Write the jsdom tests** (mock `fetch` and `location.assign`):
  - The default button reads `Donate $5 with PayPal`; selecting `$10` changes it to `Donate $10 with PayPal`.
  - Double-clicking submit → exactly 1 POST, body `{"amount":"10.00"}`, button disabled.
  - Create 200 with an `https:` URL → `location.assign` is called with it. With an `http:` or `javascript:` URL → not called, and the retry message is shown.
  - Create failure → the message `Couldn't start PayPal. Please try again.` is shown and the button is re-enabled.
  - Valid token + 200 → success text; and the URL no longer contains `token`.
  - Valid token + 202 → pending text, **not** the thank-you.
  - 409 → unconfirmed. A missing token → unconfirmed with **0** fetches. Token `abc` → unconfirmed with 0 fetches.
  - Network reject, 429, 502 → unknown text, never thank-you, never "No donation was captured".
  - `?donation=cancelled&token=ABCDEFGHIJ12` → cancelled text, 0 fetches.
  - Every fetch URL matches `/api\/donations\/paypal\//`; no URL matches `entitlement|billing|usage|execute`.
  - The page text contains `A donation is optional and unlocks nothing.` and does not match `/premium|\bpro\b|charity|tax-deductible|unlock (features|more|pro|premium)/i`.
  - `<meta name="robots" content="noindex">` is present.
  - No `<script src>` or `<iframe>` pointing at `paypal.com`.
- [ ] **Step 2:** Run `npx vitest run tests/donatePage.test.ts --pool=threads`. Expect: FAIL.
- [ ] **Step 3:** Build `donate.html` in the C shell (light palette, no gradients, no PayPal SDK). Write `donate.js` to the rules above, reusing `isPayPalOrderId`'s regex in plain JS.
- [ ] **Step 4:** Run. Expect: PASS.
- [ ] **Step 5: Mutations:** show success on 202 → the pending test FAILS. Re-enable the button before create resolves → the double-click test FAILS. Show "No donation was captured" on a network error → the unknown test FAILS. Undo all → PASS.
- [ ] **Step 6:** Commit `feat(site): add the optional PayPal donation page`.

---

### Task D6: Entry points and release gates

**Files:** Modify `site/assets/site.js`, `site/index.html`, `site/support.html`, `scripts/release-artifact-check.mjs`, `tests/communityVisualSystem.test.ts` (add the new nav link to the required list), `tests/communitySeoRouting.test.ts`. Create `tests/donationEntryPoints.test.ts`.

- [ ] **Step 1: Write tests:**
  - Nav and footer each contain a link with text exactly `Buy me a coffee`. Its href is `/donate.html` from root pages and `../donate.html` (or the repo's existing relative style) from `features/` pages.
  - The homepage has exactly 1 element with `data-section="community"` linking to the donate page.
  - The support page links to the donate page once.
  - No donation prompt inside `#tool-mount` on any generated feature page.
  - The sitemap is still exactly 40 URLs and has no `donate.html`.
  - The release artifact contains `donate.html` with `noindex`. Across the whole artifact there is no `paypal.com/sdk`, `paypalobjects`, or `<iframe` with paypal; the CSP has no `paypal` in `script-src`, `frame-src`, or `connect-src`; and there is no `PAYPAL_` string in static files.
- [ ] **Step 2:** Run `npx vitest run tests/donationEntryPoints.test.ts tests/communitySeoRouting.test.ts tests/communityVisualSystem.test.ts --pool=threads`. Expect: FAIL.
- [ ] **Step 3:** Add the nav and footer link, one short homepage community section (`data-section="community"`, inside or next to `#free`), and one calm support-page sentence. Extend `release-artifact-check.mjs` with the artifact assertions above.
- [ ] **Step 4:** Run the tests, then `npm run release:build && npm run check:release` (local Worker). Expect: PASS.
- [ ] **Step 5:** Commit `feat(site): add community donation entry points`.

---

### Task D7: Sandbox check script and owner handoff

**Files:** Create `scripts/donation-sandbox-check.mjs` and `tests/donationSandboxCheck.test.ts`. Modify `docs/staging-runbook.md`, `docs/audit/baseline.md`, `CHANGELOG.md`, and `docs/community-cutover-owner-actions.md`.

- [ ] **Step 1: Tests:** with no env vars, the script exits non-zero, prints `sandbox credentials not configured`, and `fetch` is never called. With `PAYPAL_ENV=live`, it refuses with `This check only runs against sandbox.` The URL/host builder unit returns `https://api-m.sandbox.paypal.com`.
- [ ] **Step 2:** Run. Expect: FAIL. Implement. Run. Expect: PASS.
- [ ] **Step 3:** Behaviour with real sandbox env vars: create one `$3` order, print only `order created`, the approval host, and the instruction `Open the approval URL in a browser, approve with a sandbox buyer, then rerun with --capture <orderId>`. Print the approval URL itself only to stdout, never to a file. `--capture` prints only `status`. The script never approves anything by itself.
- [ ] **Step 4: Full gate:** `npx tsc --noEmit && npm run typecheck --prefix worker`; `npm test`; `npm run check:worker`; `npm run release:build && npm run check:release`; `npm run check:asset-integrity && npm run check:secrets`.
- [ ] **Step 5: Handoff doc.** In `docs/community-cutover-owner-actions.md`, add these steps in order, with no secret values:
  1. Confirm the PayPal REST app (live and sandbox) is a Business app with standard checkout/Orders enabled.
  2. Optional: run `node scripts/donation-sandbox-check.mjs` with sandbox credentials and approve as a sandbox buyer.
  3. `wrangler secret put PAYPAL_CLIENT_ID --env production`, then `wrangler secret put PAYPAL_SECRET --env production`.
  4. Confirm `PAYPAL_ENV=live` and `FRONTEND_URL=https://prismfilehero.com` in `[env.production]`.
  5. Deploy through the normal `main` workflow.
  6. Make one real `$3` donation. Check that the page shows the thank-you and that PayPal shows the payment. Record the fee and settlement **from PayPal only**.
  7. Refund the test donation in PayPal if you wish.
- [ ] **Step 6:** In the baseline, record what is proven (source contracts, mocked PayPal requests, jsdom states, release artifact), what sandbox would add, and `Not proven: live Orders capability; no real donation made.`
- [ ] **Step 7:** Commit `docs(donations): record the verified handoff and remaining live proof`.
