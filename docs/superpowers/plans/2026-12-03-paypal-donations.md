# PayPal community donations implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a visitor optionally support the free project through a verified PayPal one-time donation, with no account, entitlement, or database record.

**Architecture:** A small Worker module creates and captures PayPal Orders v2 using the existing PayPal REST credentials. A static `/donate.html` page handles presets and honest return states. Shared nav/footer/home provide entry points; release and route checks enforce noindex and the absence of any paid side effect.

**Tech Stack:** TypeScript Cloudflare Worker, PayPal Orders v2 REST, KV throttling, plain JS donation UI, Vitest/jsdom, Playwright, static release router.

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`

## Global Constraints

- Presets are exactly `{ "3.00": "$3", "5.00": "$5", "10.00": "$10" }` USD; default `5.00`; no client-supplied arbitrary amount.
- Anonymous routes; no Authorization header, Clerk, Supabase, entitlement, account, receipt, webhook, donation table, or plan mutation.
- Return/cancel URLs come only from `FRONTEND_URL`; approval URLs must be HTTPS on the expected PayPal host.
- Never print or commit credential values. Secret entry is an owner terminal handoff.
- No live transaction or production secret change is performed by automation.

## Review Focus

- a user who cancels, double-clicks, refreshes the return URL, or returns with a malformed/missing token must never see a false “thank you”.
- a tampered amount, foreign order marker, non-approved order, or non-PayPal approval link must be refused before capture.
- create/capture must remain usable without any account while resisting order-spam with request-size and IP/order throttles.
- the donation page must not call entitlement/billing APIs or imply the donation unlocks anything.
- CSP/release checks must show no PayPal script/frame requirement and no accidental PayPal data in the page.

---

### Task 1: PayPal Orders client and donation rules

**Files:**
- Create: `worker/src/donations/paypalOrders.ts`
- Create: `worker/src/donations/donationPolicy.ts`
- Test: `tests/donationPolicy.test.ts`
- Test: `tests/paypalOrdersClient.test.ts`

**Interfaces:**
- Produces policy constants: `DONATION_CURRENCY = 'USD'`, `DONATION_PRESETS = ['3.00','5.00','10.00'] as const`, `DONATION_MARKER = 'prism-community-donation-v1'`, `DEFAULT_DONATION = '5.00'`.
- Produces `isDonationAmount(value: unknown): value is DonationAmount`.
- Produces `isPayPalOrderId(value: unknown): boolean` using `/^[A-Z0-9]{10,32}$/`.
- Produces `createDonationOrder(env, amount, requestId): Promise<{ orderId: string; approvalUrl: string }>`.
- Produces `captureDonationOrder(env, orderId, requestId): Promise<{ status: 'COMPLETED' | 'PENDING' }>`.
- Consumes env `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `PAYPAL_ENV: 'live' | 'sandbox'`, `FRONTEND_URL`.

- [ ] **Step 1: Write failing policy/client tests.** Policy: only the three string amounts pass; `5`, `5.00 `, `0.01`, `$5`, and objects fail. Order client with mocked `fetch`: OAuth uses `grant_type=client_credentials` and caches the token until expiry; create sends `intent: CAPTURE`, one USD purchase unit, exact amount, `custom_id` marker, description `Prism File Hero community donation`, `shipping_preference: NO_SHIPPING`, `user_action: PAY_NOW`, absolute return/cancel URLs ending `donate.html` with the correct donation state, and a fresh non-empty `PayPal-Request-Id`. The chosen approval link must be HTTPS on `www.paypal.com` (live) or `www.sandbox.paypal.com` (sandbox); foreign/insecure links throw. Capture first GETs the order and rejects wrong intent, marker, amount, currency, or non-approved/completed state; capture uses deterministic `prism-donation-capture-<orderId>`; result is only `COMPLETED` or `PENDING`.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/donationPolicy.test.ts tests/paypalOrdersClient.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Implement the policy and client.** Put all outbound requests in a small `call()` helper using the live/sandbox API host and bearer token. `readJson` treats malformed/empty bodies as errors. Never return payer email, name, address, capture IDs, or raw PayPal bodies to callers. If a previously captured order is `COMPLETED`, return `COMPLETED` without recapturing.
- [ ] **Step 4: Run and mutate.** Run the two tests → PASS. Mutation: accept `amount: '1.00'` → policy test fails; accept the `approve` link from a non-PayPal host → client test fails.
- [ ] **Step 5: Commit.** `git add worker/src/donations tests && git commit -m "feat(donations): add secure PayPal order creation and capture"`

### Task 2: Anonymous donation routes with throttles

**Files:**
- Modify: `worker/src/index.ts`
- Create: `worker/src/donations/donationThrottle.ts`
- Test: `tests/donationRoutes.test.ts`
- Modify: `scripts/worker-routes-check.mjs`, `worker/wrangler.toml`

**Interfaces:**
- Produces `POST /api/donations/paypal/orders` `{ amount: '3.00'|'5.00'|'10.00' }` → 200 `{ orderId, approvalUrl }`; 400 for bad JSON/amount; 403 unknown origin; 429 throttle; 502 provider failure.
- Produces `POST /api/donations/paypal/orders/:orderId/capture` → 200 `{ status: 'COMPLETED' }`, 202 `{ status: 'PENDING' }`, 400 malformed ID, 409 not approved, 429, 502.
- Produces per-IP fixed-window throttle: 10 creates/10 minutes; 20 captures/10 minutes; plus an order-key capture throttle.

- [ ] **Step 1: Write failing route tests.** Use a mocked Worker env/fetch. Assert anonymous success without Authorization; strict same-origin/CORS behavior; request bodies over 1024 bytes and unknown fields fail; invalid amounts never reach PayPal; create returns only `orderId`/`approvalUrl`; unknown host, malformed path, and extra path segments 404/400; capture rejects a tampered amount before calling capture; provider/JSON failures map to 502 without leaking internals; throttle counters return 429. Extend the local Worker check to these exact paths.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/donationRoutes.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Implement routes and throttles.** Register before the final 404 branch. Use the existing strict origin/CORS and bounded JSON helpers. Do not call any auth helper. Implement fixed-window KV counters with hashed IP/order keys, no raw IP in key/log. Return `Retry-After` on 429. Add no entitlement/usage/database call.
- [ ] **Step 4: Add bindings.** In every `worker/wrangler.toml` environment restate `PAYPAL_ENV`, `FRONTEND_URL`, `ALLOWED_ORIGINS`, and the relevant KV namespace; declare `PAYPAL_CLIENT_ID`/`PAYPAL_SECRET` as secrets. Preserve the project rule that `[vars]` do not inherit into `[env.*]`.
- [ ] **Step 5: Verify and commit.** Start the local Worker per `AGENTS.md`; `npm run check:worker` and `npm run typecheck --prefix worker` → PASS. Test no Authorization header is required. Commit `feat(worker): expose anonymous throttled PayPal donation routes`.

### Task 3: Donation page and honest return states

**Files:**
- Create: `site/donate.html`
- Create: `tests/donatePage.test.ts`
- Modify: `site/assets/site.js` for the shared nav/footer only; donation logic lives in a page-scoped `site/assets/donate.js`
- Modify: `site/assets/site.css`

**Interfaces:**
- Preset radio group labelled `Choose an amount`, options `$3`, `$5` selected, `$10`; submit button begins `Donate $5 with PayPal`.
- Browser calls only the two Task 2 routes; no entitlement/billing/usage call.
- Success copy exactly `Thank you — PayPal confirmed your donation.`; pending copy `PayPal is still processing this donation. Keep your PayPal receipt for confirmation.`; cancel `Donation cancelled. No donation was captured.`; unconfirmed `PayPal did not confirm this donation. No donation was captured.`

- [ ] **Step 1: Write failing page tests.** jsdom with mocked fetch: default button text; selecting $10 updates the label; clicking disables the button and POSTs `{amount:'10.00'}` once even on double-click; success navigates to the returned `approvalUrl`; create failure shows a retry message and re-enables; return page with valid token POSTs capture once; refresh/idempotent repeated return never shows failure after a verified 200; missing/malformed token, 409, network error, and PENDING never show the thank-you message; cancel shows cancel copy and makes no POST; the page never requests entitlement/billing and never mentions unlocking features.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/donatePage.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Build the page.** Use the approved visual system, no PayPal SDK iframe/script, no gradients. Explain that the project is free/community-supported and donations unlock nothing. Preserve a clear privacy sentence: PayPal processes the payment; Prism does not receive or store account/profile data. Use `textContent` for all server-derived text.
- [ ] **Step 4: Implement the state machine.** Create: validate returned approval URL is HTTPS before navigation (the server already owns host validation); use `window.location.assign`. Return: strip `donation`/`token` with `history.replaceState`, capture, render exact states, and never retry automatically in a way that could duplicate capture.
- [ ] **Step 5: Verify and mutate.** `npx vitest run tests/donatePage.test.ts --pool=threads` → PASS. Mutations: show success on 202 → pending test fails; enable the button before create returns → double-submit test fails.
- [ ] **Step 6: Commit.** `git add site tests && git commit -m "feat(site): add the optional PayPal coffee page"`

### Task 4: Community entry points and release gates

**Files:**
- Modify: `site/assets/site.js` shared nav/footer, `site/index.html`, `site/support.html`
- Modify: `scripts/release-artifact-check.mjs`
- Test: `tests/donationEntryPoints.test.ts`, `tests/communitySeoRouting.test.ts`

**Interfaces:**
- Shared nav/footer expose `Buy me a coffee` linking to `/donate.html`; homepage has one short community section; support page links to donations without pressure.
- `/donate.html` is `noindex`, absent from the 40-page sitemap, and included in the release artifact.
- CSP adds no PayPal script/frame/connect host; requests still go to the Worker origin.

- [ ] **Step 1: Write failing entry/release tests.** Assert nav/footer link exactly `Buy me a coffee` → `donate.html` (relative from features), one homepage community section, no repeated donation prompts inside the tool uploader, donate page has `noindex`, sitemap stays exactly 40 URLs, release artifact contains donate.html but no PayPal SDK/script/iframe host, and no account/billing text is introduced.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/donationEntryPoints.test.ts tests/communitySeoRouting.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Implement entry points and update checks.** Add the shared link and copy. Extend `release-artifact-check.mjs` to verify the noindex page, links, absence of SDK/entitlement language, and valid CSP. Do not add credentials or PayPal URLs to static source.
- [ ] **Step 4: Verify and commit.** `npm run release:build && npm run check:release` → PASS (supported by the local Worker). `npx vitest run tests/donationEntryPoints.test.ts tests/communitySeoRouting.test.ts --pool=threads` → PASS. Commit `feat(site): add community donation entry points`.

### Task 5: Sandbox/manual proof and deployment handoff

**Files:**
- Create: `scripts/donation-sandbox-check.mjs` (opt-in; reads environment, never prints secrets)
- Modify: `docs/staging-runbook.md`, `docs/audit/baseline.md`, `CHANGELOG.md`
- No workflow code change: production secrets are set through the owner's terminal, and non-secret bindings live in `worker/wrangler.toml`.

**Interfaces:**
- `node scripts/donation-sandbox-check.mjs` requires local `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `PAYPAL_ENV=sandbox`, and `FRONTEND_URL`; prints only status/order-host facts. It never approves or captures automatically without a human at PayPal.
- Production secret setup remains a terminal handoff: owner runs `wrangler secret put PAYPAL_CLIENT_ID` and `wrangler secret put PAYPAL_SECRET` for the production Worker, plus the non-secret `PAYPAL_ENV=live`/`FRONTEND_URL=https://prismfilehero.com` bindings.

- [ ] **Step 1: Add the opt-in sandbox script and test its refusal path.** Without credentials it exits with a clear “sandbox credentials not configured” message and makes no network call. Unit-test URL/host construction separately; do not mock a completed donation as proof.
- [ ] **Step 2: Run all gates.**
  - `npx tsc --noEmit && npm run typecheck --prefix worker`
  - `npm test`
  - `npm run check:worker` with the local Worker and KV
  - `npm run release:build && npm run check:release`
  - `npm run check:asset-integrity && npm run check:secrets`
- [ ] **Step 3: Record the handoff.** Document exactly what is proven (source contracts, mocked PayPal requests, jsdom states, release artifact), what sandbox would add, and what only a real live donation can prove. Include step-by-step owner actions without secrets. Do not claim live Orders capability or a completed donation.
- [ ] **Step 4: Commit.** `git add scripts docs worker CHANGELOG.md && git commit -m "docs(donations): record the verified handoff and remaining live proof"`

## Deployment handoff (not part of implementation)

A real donation requires explicit owner approval, production secret/binding setup in a terminal, deployment through the existing `main` workflow, and a human completing PayPal approval. Afterward, record the observed result and any fee/settlement facts directly from PayPal; never infer them from a mock or sandbox.
