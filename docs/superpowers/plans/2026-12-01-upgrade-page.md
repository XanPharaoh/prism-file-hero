# Upgrade page + downloads removal Implementation Plan

<!-- Superseded 2026-12-03 -->
> **Superseded 2026-12-03 by the community pivot.** Prism File Hero is now a free,
> browser-only project: the upgrade page, the pricing page, and the checkout it wired were removed. Nothing here is to be implemented from. The current design is
> `docs/superpowers/specs/2026-12-03-community-edition-design.md` and the work is plans A–D under
> `docs/superpowers/plans/community/`. Kept because the reasoning is still worth reading.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dead-end download surface with a real checkout page at `/upgrade.html`, and repoint every CTA that used to send a buyer to `download.html`.

**Architecture:** One new static page in `site/` plus a small state-machine client in `site/assets/upgrade.js`, talking to the Worker routes that already exist (`/api/billing/paypal/subscribe`, `/api/billing/entitlement`). The download page, its config and its links are deleted; the router 301s the retired URL to pricing.

**Tech Stack:** Vanilla ES5-style JS (no build step), Tailwind-JIT + `site.css` design tokens, jsdom/vitest, Playwright, `scripts/build-release.mjs` router, GitHub Actions deploy.

**Spec:** [docs/superpowers/specs/2026-12-01-upgrade-page-design.md](../specs/2026-12-01-upgrade-page-design.md)

## Global Constraints

- No new Worker endpoints, no schema change, no PayPal plan id accepted from the browser — the client names only `plan` ∈ `pro|business` and `cycle` ∈ `annual|monthly`.
- No automated call that creates a PayPal subscription. Only side-effect-free validation (400 on a bad plan) may hit the real route.
- The marketing site ships **no build step**: `site/` is copied verbatim into `deploy/`. Anything in `site/assets/*.js` must run as plain script (the existing files use `var`/`function`, no modules).
- Every page keeps: skip link, `nav-root`/`footer-root` mounts, SRI-pinned `fonts.css`/`tailwind-jit.js`/`tw.js`/`site.css`/`site.js`, `theme-color`, og/twitter meta, `data-page` on `<body>`.
- `checkoutTargets()` returns `${FRONTEND_URL}/?checkout=success|cancelled`; the root panel already confirms from the server. Do not duplicate that panel.
- `check:release` must pass with `PAGES_PORT` set when a preview server holds 8790.
- Contrast ≥ 4.5:1 in light, OS-dark and explicit-dark at 390/768/1440.

## File structure

| File | Responsibility |
|:--|:--|
| `site/upgrade.html` | the checkout page: markup, plan summary shell, `noindex` |
| `site/assets/upgrade.js` | the page's state machine: params → state → one action → server answer → message |
| `site/assets/features.data.js` | drop `DOWNLOADS`; it is consumed by the generator and the browser |
| `site/tools/generate-features.mjs` | stop emitting the two download CTAs; emit pricing/tool CTAs |
| `site/assets/tool.js` | the "runs in the full app" fallback points at `upgrade.html`, not `download.html` |
| `site/pricing.html` | three CTAs repointed, cycle carried from the toggle |
| `site/account.html` | hero copy stops promising an installable desktop/Android app |
| `site/tools/generate-sitemap.mjs` + `site/sitemap.xml` | no download URL |
| `scripts/build-release.mjs` | router adds `/download.html → /pricing.html` 301 |
| `scripts/release-artifact-check.mjs` | asserts the upgrade page, the retired-URL redirect, and that no `download.html` href survives |
| `tests/upgradePage.test.ts` | jsdom state machine |
| `tests/siteDownloadsRemoval.test.ts` | repo-wide "no download surface" sweep |

---

### Task 1: Prove the removal, then remove it

**Files:**
- Create: `tests/siteDownloadsRemoval.test.ts`
- Modify: `site/assets/features.data.js`, `site/tools/generate-features.mjs`, `site/assets/tool.js`, `site/pricing.html`, `site/account.html`, `site/tools/generate-sitemap.mjs`
- Delete: `site/download.html`

**Interfaces:**
- Consumes: nothing.
- Produces: a `site/` tree with zero `download.html` references; `PRISM.DOWNLOADS` gone; feature pages whose secondary CTA is `../pricing.html`; `tool.js` fallback link `B + "upgrade.html"` with label `Upgrade to Pro`.

- [ ] **Step 1: Write the sweep test** — it must fail for every reason the design lists, not just one.

```ts
// tests/siteDownloadsRemoval.test.ts
// Walks site/ (excluding node_modules) and asserts: no file named download.html,
// no href/src containing download.html in any .html/.js, no PRISM.DOWNLOADS, and that
// the pricing CTAs carry plan + cycle.
```

- [ ] **Step 2: Run it and read every failure**

Run: `npx vitest run tests/siteDownloadsRemoval.test.ts`
Expected: FAIL listing `site/download.html`, the generator's two blocks, `tool.js:711`, the three pricing CTAs, `features.data.js` `DOWNLOADS`, and the sitemap entry.

- [ ] **Step 3: Remove, in dependency order** — `features.data.js` first (the generator reads it), then the generator template, then `tool.js`, then pricing CTAs (`Start free` → `tools.html`; `Upgrade to Pro` → `upgrade.html?plan=pro&cycle=` + `data-plan` hook; `Choose Business` → `upgrade.html?plan=business&cycle=`), then the account hero sentence, then delete `site/download.html`, then regenerate:

```bash
node site/tools/generate-sitemap.mjs && node site/tools/generate-features.mjs && node site/tools/asset-version.mjs
```

Expected: 43 feature pages rewritten; `grep -rn "download.html" site/` returns nothing.

- [ ] **Step 4: Re-run the sweep test** — Expected: PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat(site): remove the download surface that led nowhere"`

---

### Task 2: The checkout state machine

**Files:**
- Create: `site/assets/upgrade.js`, `tests/upgradePage.test.ts`

**Interfaces:**
- Consumes: `window.PRISM.WORKER`, `window.PRFAuth.getToken()/mountSignIn()`, `document` mount points `#up-summary`, `#up-auth`, `#up-action`, `#up-status` created by Task 3's page.
- Produces: `window.PrismUpgrade = { resolveParams(search), render(state), subscribe() }` and a DOM contract the page test can assert.

- [ ] **Step 1: Write the failing jsdom tests** — one per state, asserting real `fetch` calls and rendered text:

```
params: ?plan=business&cycle=monthly → {plan:'business', cycle:'monthly'}
params: garbage/missing → {plan:'pro', cycle:'annual'}
signed out: getToken() → null → sign-in card mounted, no subscribe request fired
entitled: entitlement.plan === chosen plan → "already on business" text, action hidden, no subscribe
ready: entitlement.plan === 'free' → action enabled, price matches cycle
click: POST WORKER/api/billing/paypal/subscribe with {plan, cycle} + Bearer token, button disabled
redirect: 201 {approveUrl} → location.href set to approveUrl
no approveUrl: 201 without link → names the missing link, does not retry
401 / 402 / 429 / 502(detail) / 503(configured:false) / network → six distinct messages
double click: second click while pending fires exactly one request
```

- [ ] **Step 2: Run** `npx vitest run tests/upgradePage.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement `site/assets/upgrade.js`** as a plain script (no modules, `var`/`function`, matching `site.js` style): read params, fetch entitlement with the token, choose state by the precedence in the spec, wire the button. Status region is `role="status" aria-live="polite"`.
- [ ] **Step 4: Run the tests** — Expected: PASS, all states.
- [ ] **Step 5: Commit** — `git commit -m "feat(site): add the checkout state machine for the upgrade page"`

---

### Task 3: The page itself

**Files:**
- Create: `site/upgrade.html`
- Modify: `site/assets/site.css` (upgrade-card styles), `site/assets/site.js` (nav `data-page="upgrade"` needs no new link; confirm drawer works)

**Interfaces:**
- Consumes: `assets/upgrade.js`, `assets/features.data.js` (plan bullets are already in `PRISM`/pricing copy — reuse the same sentences verbatim).
- Produces: `/upgrade.html` serving with `<meta name="robots" content="noindex">`, `data-page="upgrade"`, and the four mount points Task 2 asserts.

- [ ] **Step 1: Write the page** — head copied in shape from `pricing.html` (SRI pins, og, theme-color), body: slab card with plan name, price for the chosen cycle, bullets, `#up-auth`, `#up-action`, `#up-status`, plus a "what happens next" line naming PayPal and the return to `/`.
- [ ] **Step 2: Serve and shoot** `npx wrangler pages dev site --port 8790`, then screenshot `/upgrade.html?plan=pro&cycle=annual` at 390/768/1440 in light and dark.
  Expected: readable in every combination, no horizontal overflow, action button ≥ 4.5:1.
- [ ] **Step 3: Verify the states render for real** — with the local stack up (localtest Worker + minted token), drive: signed-out card, ready-with-action, and the 503 path.
- [ ] **Step 4: Commit** — `git commit -m "feat(site): add the upgrade checkout page"`

---

### Task 4: Router and artifact gates

**Files:**
- Modify: `scripts/build-release.mjs`, `scripts/release-artifact-check.mjs`, `.github/workflows/deploy.yml`

**Interfaces:**
- Consumes: the assembled `deploy/`.
- Produces: `/download.html → 301 /pricing.html` in the router; gate assertions the release check must satisfy.

- [ ] **Step 1: Add the failing gate assertions first**

```js
ok('upgrade page is published and not indexable', …status 200 + /noindex/…)
ok('pricing CTAs reach the checkout page', …href contains upgrade.html?plan= and cycle=…)
for (const retired of ['/download.html']) → 301 with location /pricing.html
ok('no download surface survives in the artifact', …no file named download.html, no href to it…)
```

Run: `PAGES_PORT=8795 node scripts/release-artifact-check.mjs` — Expected: FAIL on the new assertions.

- [ ] **Step 2: Add the redirect to the router** in `build-release.mjs`, next to the `/app` rule, and update the CI structure assertions in `deploy.yml` (`test ! -e deploy/download.html`).
- [ ] **Step 3: Re-run** — Expected: all pass (count goes up from 37).
- [ ] **Step 4: Commit** — `git commit -m "feat(release): route the retired download URL and gate the checkout page"`

---

### Task 5: Full verification

- [ ] `npx tsc --noEmit` and `npm run typecheck --prefix worker` — pass.
- [ ] `npm test` — no failures; report the exact totals.
- [ ] `npm run check:asset-integrity`, `npm run check:site-guard`, `node tests/e2e/site-visibility.mjs` — pass.
- [ ] `node scripts/build-release.mjs && PAGES_PORT=8795 node scripts/release-artifact-check.mjs` — pass, report count.
- [ ] Record the measured results in `docs/audit/baseline.md` with what was **not** proven (no real PayPal subscription created; live checkout still unverified until a human completes one).
