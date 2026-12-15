# Account management implementation plan

<!-- Superseded 2026-12-03 -->
> **Superseded 2026-12-03 by the community pivot.** Prism File Hero is now a free,
> browser-only project: the account, receipt, retention and pause-first flows it builds were removed. Nothing here is to be implemented from. The current design is
> `docs/superpowers/specs/2026-12-03-community-edition-design.md` and the work is plans A–D under
> `docs/superpowers/plans/community/`. Kept because the reasoning is still worth reading.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (native) to implement
> this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Payment receipts, a two-step cancel-save with a stored reason, and a Subscribe-again path —
all resolved server-side.

**Architecture:** One new table (`billing_feedback`, deny-all RLS), two new Worker routes
(`GET /api/billing/payments`, `POST /api/billing/feedback`), and UI additions in `site.js` + `site.css`
following the existing account-card system (`.acct-*`).

**Tech Stack:** Worker (TS, Cloudflare), Supabase Postgres + REST via service role, plain JS UI + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-01-account-management-design.md`

## Global Constraints

- Ownership always from the verified token (`jp.sub`); no user id in any request body.
- Feedback is fire-and-forget and must never block or fail the cancel.
- Single metering/ledger system unchanged — only `billing_feedback` is new.
- Copy exactly as the spec pins it; all new UI uses existing tokens/classes.

## Review Focus

- payments ordering/limit and the `nulls last` captured_at edge; a row without captured_at must still render.
- feedback endpoint bounds (action enum, ≤2000 chars) and that a 400/500 never blocks cancel.
- resubscribe label only for CANCELLED/lapsed, never for APPROVAL_PENDING.
- empty/error states must not fake rows.
- the two-step panel: first click must fire no request.

---

### Task 1: feedback table, payments + feedback endpoints

**Files:**
- Create: `supabase/migrations/20261201000010_billing_feedback.sql`
- Modify: `worker/src/index.ts` (two routes, after `/api/billing/entitlement`)
- Modify: `scripts/worker-routes-check.mjs` (two 401 assertions)

**Interfaces:**
- Produces: `GET /api/billing/payments` → `{ payments: [{ paymentId, currency, grossAmount, periodStart, periodEnd, status, capturedAt }] }`
- Produces: `POST /api/billing/feedback { action, reason?, subscriptionId? }` → `{ ok: true }`, 400/401 as spec.

- [ ] **Step 1:** Migration: table `public.billing_feedback (id uuid pk default gen_random_uuid(), user_id text not null, subscription_id text, action text not null check (action in ('pause_offered','stop_renewal')), reason text, created_at timestamptz not null default now())`, `enable row level security`, index `(user_id, created_at desc)`.
- [ ] **Step 2:** Route payments: bearer → verifyJWT → REST select `billing_payments?user_id=eq.&captured_at=not.is.null&order=captured_at.desc.nullslast&limit=24&select=payment_id,currency,gross_amount,period_start,period_end,status,captured_at`; map camelCase; CORS headers like entitlement.
- [ ] **Step 3:** Route feedback: bearer → verifyJWT → `readBoundedJson(request, 4096)`; validate action in enum and `String(reason||'').length <= 2000`; insert via POST `/rest/v1/billing_feedback` with pgHeaders + `Prefer: return=minimal`; 200 `{ok:true}`; errors 400 (validation) / 502 (insert failed).
- [ ] **Step 4:** worker-routes-check: `GET /api/billing/payments` → 401; `POST /api/billing/feedback` no token → 401.
- [ ] **Step 5:** Verify: `npm run typecheck --prefix worker`; stack up (`supabase start` already; `node scripts/local-jwks.mjs`; `npm run tokens:local`; `cd worker && npx wrangler dev --env localtest --port 8788`); `npm run check:worker` (expect 24 passed); `npm run check:schema-release` (fresh install + upgrade path, backup/restore).
- [ ] **Step 6:** Commit `feat(worker): payment history and cancel-reason endpoints`.

### Task 2: the receipts card

**Files:**
- Modify: `site/assets/site.js` (`renderAccount`: add receipts section + `loadAccountPayments`; `renderUsage` untouched)
- Modify: `site/assets/site.css` (`.acct-pay*` rows)
- Test: `tests/accountPage.test.ts` (new describe)

**Interfaces:**
- Consumes: `GET /api/billing/payments` from Task 1.

- [ ] **Step 1: Failing tests** — rows render `12 December 2026 · $95.88 USD · covers … · captured` from a fixture `{payments:[{paymentId:'P-1',currency:'USD',grossAmount:95.88,periodStart:'2026-12-12T00:00:00Z',periodEnd:'2027-12-11T00:00:00Z',status:'captured',capturedAt:'2026-12-12T00:00:00Z'}]}`; empty `{payments:[]}` shows the empty sentence; `{httpStatus:500}` shows the error state; a row without `capturedAt` still renders.
- [ ] **Step 2:** Run to fail (4 failing at least).
- [ ] **Step 3:** Implement `loadAccountPayments` (token → fetch → states) and the card markup between plan and usage.
- [ ] **Step 4:** Green; mutation: drop the ownership header on the fetch → a test asserts `Authorization` present and fails.
- [ ] **Step 5:** Commit `feat(site): receipts card on the account page`.

### Task 3: the cancel-save step

**Files:**
- Modify: `site/assets/site.js` (`buildManagePanel` → two steps)
- Modify: `site/assets/site.css` (`.acct-feedback` input)
- Test: `tests/accountPage.test.ts` (rewrite the stop-renewal test, add feedback tests)

- [ ] **Step 1: Failing tests** — first click on Stop renewal fires no request and shows
  *Before you go — keep the tools and pause instead.* with [Pause membership] [Still stop renewal] and
  the reason input; typing a reason and clicking Still stop renewal POSTs `/api/billing/feedback`
  `{action:'stop_renewal', reason, subscriptionId}` then `/api/billing/paypal/cancel`; empty reason →
  cancel without a feedback call; feedback 500 → cancel still fires; Pause from the step POSTs
  `/api/billing/paypal/suspend`.
- [ ] **Step 2:** Run to fail.
- [ ] **Step 3:** Implement the step; feedback call is `catch(() => {})` and not awaited before cancel.
- [ ] **Step 4:** Green; mutations: make step 1 fire cancel directly → first-click test fails; await
  feedback before cancel and make it reject → cancel-still-fires test fails.
- [ ] **Step 5:** Commit `feat(site): keep-tools-first step before stopping renewal`.

### Task 4: Subscribe again

**Files:** `site/assets/site.js` (non-entitled branch), `tests/accountPage.test.ts`.

- [ ] **Step 1: Failing test** — entitlement `{entitled:false, plan:'free', subscription_status:'CANCELLED'}` → accent link text `Subscribe again` to `upgrade.html?plan=pro&cycle=annual`; `inactive` keeps `Upgrade to Pro`; `APPROVAL_PENDING` never shows Subscribe again.
- [ ] **Step 2:** Fail → implement → green.
- [ ] **Step 3:** Commit `feat(site): subscribe-again path for cancelled subscriptions`.

### Task 5: gates and the live record

- [ ] `npx tsc --noEmit`; `npm run typecheck --prefix worker`
- [ ] `npm test` (all)
- [ ] `npm run check:schema-release`
- [ ] stack: `check:worker`, `check:backend`, `check:privilege`, `check:quota`, `check:auth-isolation`
- [ ] `npm run release:build && npm run check:release` (ports free; localtest worker stopped first)
- [ ] re-version: `generate-features.mjs` + `asset-version.mjs` + `check:asset-integrity`
- [ ] `docs/audit/baseline.md` dated entry with the table + not-proven paragraph
- [ ] commit + push (owner approved deploy) + watch CI + live probes: `/account` bundle contains
  `Subscribe again`; `GET /api/billing/payments` 401 live; deploy run success.
