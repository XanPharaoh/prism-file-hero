# Upgrade page + downloads removal — design

<!-- Superseded 2026-12-03 -->
> **Superseded 2026-12-03 by the community pivot.** Prism File Hero is now a free,
> browser-only project: there is nothing to upgrade to any more, and the pricing and upgrade pages were deleted.
> Nothing here is to be implemented from. The current design is
> `docs/superpowers/specs/2026-12-03-community-edition-design.md` and the work is plans A–D under
> `docs/superpowers/plans/community/`. Kept because the reasoning is still worth reading.

**Date:** 2026-12-01 · **Owner decision:** "remove the downloads stuff and make a page that would make sense after the user clicks on upgrade to pro" · **Status:** awaiting approval

## Intent and why

`Upgrade to Pro` currently sends a paying customer to `download.html`, a page of installer buttons that
point at `href="#"` and a GitHub releases page with no published builds. The click is the highest-value
moment on the site and it dead-ends. There is nothing to download: production is the browser product,
and the desktop/Android builds are not distributed.

So two things, one change: delete the download surface, and put the page that actually belongs there —
the checkout page — between pricing and PayPal.

## Goals

1. `upgrade.html` is the destination of every upgrade CTA. It knows the plan and cycle the visitor
   picked, gets them signed in if they are not, and hands them to PayPal.
2. Every claim on it comes from the server. The page never says a payment happened.
3. `download.html` and its links are gone, and the URL 301s to pricing so indexed traffic and old
   bookmarks land somewhere honest.
4. One design: same nav, footer, slab cards, accent, type, SRI-pinned assets, skip link.

## Non-goals (this pass)

- No plan management on `account.html` (cancel, change plan). `POST /api/billing/paypal/cancel` already
  works server-side; wiring it into the account page is the obvious next page and is deliberately not
  smuggled in here.
- No new Worker endpoints, no schema change. `subscribe`, `entitlement` and `cancel` already exist.
- No automated PayPal subscription creation. A test that clicks "Continue to PayPal" would create a
  real sandbox subscription on the shared account — a side effect no gate should take.
- No desktop/Android build work.

## Anti-goal

A page that looks like a checkout and is actually a dead end — the exact failure it replaces.

## Approaches considered

| | Shape | Trades |
|:--|:--|:--|
| **A — dedicated `upgrade.html`** *(chosen)* | pricing stays a comparison page; the checkout page owns sign-in gate, plan summary, error states | one more page to keep in the design system |
| B — inline checkout on `pricing.html` | no new URL | pricing becomes a stateful app page; its SEO copy and a payment widget fight over the same screen |
| C — do it on `account.html` | reuses the existing Clerk card | bounces the buyer away from the plan they just chose |

A is chosen because the buyer's intent is created on pricing and must be carried, not re-asked.

## The page

**URL:** `/upgrade.html?plan=pro|business&cycle=annual|monthly`. Missing or invalid values fall back to
`plan=pro`, `cycle=annual` (pricing's default). The page never accepts a PayPal plan id — the browser
names only an internal plan and cycle; the Worker resolves it.

**States, in order of precedence:**

1. **Already entitled at or above the chosen plan** — `/api/billing/entitlement` says `pro`/`business`.
   Show what they already have and its paid-through date; do not offer a second subscription.
2. **Signed out** — the plan summary stays visible above an inline Clerk sign-in card
   (`PRFAuth.mountSignIn`). Signing in flips the page to state 3 without a reload. No "sign in first"
   dead text with nothing to act on.
3. **Signed in** — plan name, price for the chosen cycle, what you get (the same bullets as pricing,
   same numbers), a `role="status"` line that says nothing about payment yet, and one primary action:
   **Continue to PayPal** → `POST /api/billing/paypal/subscribe` with the Clerk bearer token →
   `location.href = approveUrl`.
4. **Failure** — each server answer gets its own honest sentence, never a generic spinner:
   `401` session expired (show the sign-in card again), `402`/`429` try again shortly,
   `502` PayPal refused to create the subscription (with the server's `detail`),
   `503 configured:false` billing is not configured on this deployment, network failure → retry.
   The button is disabled the moment it is pressed and stays disabled until the request settles, so a
   double click cannot create two subscriptions.
5. **Missing `approveUrl`** — the Worker returned `pending` but no link. Say so; do not loop.

**After PayPal:** the buyer returns to `/?checkout=success`, which already confirms from
`/api/billing/entitlement` (shipped 2026-11-30). Cancel returns to `/?checkout=cancelled`.

**Indexing:** `noindex` like `account.html` — a checkout page has nothing to rank for.

## Removing the downloads surface

| Where | Today | After |
|:--|:--|:--|
| `site/download.html` | the whole page | deleted |
| `features.data.js` | `DOWNLOADS` object + release URLs | removed |
| `generate-features.mjs` | `dlHref` and two blocks per page: "Get the offline app", "Download for offline" | the tool's own live panel is the action; the secondary CTA becomes `../pricing.html`, and the AI-only fallback in `tool.js` points at `upgrade.html` instead of "Download the app" |
| `pricing.html` | 3 CTAs → `download.html` | `Start free` → `tools.html`; `Upgrade to Pro` → `upgrade.html?plan=pro&cycle=<toggle>`; `Choose Business` → `upgrade.html?plan=business&cycle=<toggle>` |
| `sitemap.xml` | download URL | regenerated without it |
| `account.html` hero | "unlocks the browser, the desktop app and Android" | reworded to what a visitor can actually get today |
| router (`build-release.mjs`) | `/app` → `/` | adds `/download.html` → `/pricing.html` (301), same wrapper as the `/app` redirect |

Copy that still promises an installable app elsewhere on the site is found by grep, not by memory, and
each hit is either repointed or reworded — no silent "we'll catch it later".

## Left to the builder

Exact sentence-level copy, spacing, and which bullets to show per plan (they are already on pricing and
should be reused verbatim, not re-invented). Test structure and task order go in the plan.

## How it will be proven

- jsdom state-machine tests for `upgrade.html`: param fallbacks, signed-out shows the sign-in card,
  signed-in posts `{plan, cycle}` with the bearer token, entitled blocks a second subscription, each
  error code renders its own message, and a second click cannot fire a second request.
- `check:release` assertions on the assembled artifact: the upgrade page serves and is `noindex`,
  `download.html` is absent from the artifact and answers `301 → /pricing.html`, no `download.html`
  href survives anywhere in `deploy/`, and pricing CTAs carry plan + cycle.
- The Worker's own validation is exercised without side effects: an unknown plan must come back `400`
  from the real route, which proves the request shape without creating a subscription.
- Visual: 390/768/1440 screenshots of each state, light and dark, at ≥4.5:1 contrast.
