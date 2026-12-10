# Account management: receipts, a cancel-save step, and resubscribe

<!-- Superseded 2026-12-03 -->
> **Superseded 2026-12-03 by the community pivot.** Prism File Hero is now a free,
> browser-only project: accounts, receipts, retention, resubscribe and every paid plan are gone. Nothing here is to be implemented from. The current design is
> `docs/superpowers/specs/2026-12-03-community-edition-design.md` and the work is plans A–D under
> `docs/superpowers/plans/community/`. Kept because the reasoning is still worth reading.

Date: 2026-12-01 · Owner decisions from two questions: retention appears **on Stop renewal** (pause-first
plus a one-line reason, no discounts), and this pass is **history + retention + resubscribe** —
plan changes (Pro↔Business, monthly↔annual) stay a separate spec.

## Intent

The account page already proves the plan state and can pause, resume and stop renewal. It cannot show
what was actually paid, it lets a paid customer cancel without one honest moment of friction, and a
cancelled customer has no way back except finding the pricing page. This pass closes those three gaps
and wires each to the server that owns the fact.

## Goals

1. **Payment history.** The caller sees their own captured payments, newest first: amount + currency,
   the period that payment covers, its status, and when it was captured. The server resolves the user
   from the token; the browser never names a user.
2. **Cancel-save step.** "Stop renewal" no longer fires on first click. The panel becomes: *Before you
   go — keep the tools and pause instead.* with **Pause membership** (existing suspend) and **Still
   stop renewal**, plus an optional one-line "What made you stop?" box. Stopping renewal first files
   the reason (non-blocking), then cancels. The reason is stored; the box is never theatre.
3. **Resubscribe.** A cancelled or lapsed subscription shows **Subscribe again** (accent) pointing at
   the existing `upgrade.html?plan=pro&cycle=annual` flow instead of the generic upgrade label.

## Non-goals

- Plan changes of any kind (needs PayPal `revise` semantics and its own spec).
- Discounts/retention offers (nothing to double-charge).
- Account deletion (irreversible; needs a cascade design).
- "Sign out everywhere" (Clerk headless revoke-all is not proven in our vendored bundle).

## Constraints

- The ledger stays single-source: `billing_payments` already exists; the only new table is
  `billing_feedback`, deny-all RLS (service role only), mirroring every other billing table.
- Feedback must never block the cancel: POST feedback is fire-and-forget, failures ignored.
- All new reads/writes are ownership-by-token (`jp.sub`); no endpoint accepts a user id from the body.
- Amounts and dates render exactly as stored; no invented plan labels on payments (the row holds no
  plan).

## Interfaces

- `GET /api/billing/payments` → 401 without a valid token; else
  `{ payments: [{ paymentId, currency, grossAmount, periodStart, periodEnd, status, capturedAt }] }`,
  ≤ 24 rows, `user_id=eq.jp.sub`, order `captured_at.desc nulls last`.
- `POST /api/billing/feedback` `{ action: 'pause_offered'|'stop_renewal', reason?: string ≤ 2000,
  subscriptionId?: string }` → 401 without token; 400 on bad action or over-long reason; 200 `{ ok:
  true }`. Ownership of `subscriptionId` is not required to store a reason (it is metadata, not an
  authorization decision); the row carries `user_id = jp.sub`.
- Migration `20261201000010_billing_feedback.sql`: table + `enable row level security` (no policies),
  index on `(user_id, created_at desc)`.

## UI (site.js, flat design system, no new colours)

- New card **Receipts** under the plan card: rows `12 Dec 2026 · $95.88 USD · covers 12 Dec 2026 –
  11 Dec 2027 · captured`; empty state "No payments yet — Free plan runs don't appear here."; error
  state with the same restraint as the plan card.
- Manage panel step 2: heading sentence, [Pause membership] [Still stop renewal], optional reason
  input (`aria-label="What made you stop?"`). Pause from this step behaves exactly like Pause today.
- Non-entitled plan card: when `subscription_status` is `CANCELLED` (or a paid plan lapsed), the
  primary action reads **Subscribe again**; otherwise **Upgrade to Pro**; both target the same page.

## Verifications that must exist

- jsdom: receipts rows/empty/error; the two-step stop flow (no request on first click, step 2 shown,
  reason → POST feedback then POST cancel, empty reason → no feedback call, cancel proceeds even when
  feedback fails); pause from step 2 posts suspend; resubscribe label.
- Local Worker: payments/feedback answer 401 unauthenticated (worker-routes-check).
- Schema: `check:schema-release` from a fresh install and the upgrade path.
- Live: after deploy, `/account` serves the new bundle; receipts endpoint 401 unauthenticated.

## Not proven, and not claimed

No real payment row was rendered from production data (local fixtures only), and no live PayPal cancel
was performed; the cancel path remains as previously measured.
