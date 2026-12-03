# Plan B — Remove paid plans, accounts, and metering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Read `00-execution-guide.md` first. Plan A must be complete.

**Goal:** Remove every account, subscription, entitlement, quota, receipt, and billing surface so the free product runs anonymously end to end.

**Architecture:** Strip the paid UI from the static site → reduce the Worker to its anonymous core → remove auth and quotas from the React app → update the release and CI gates → add one forward migration that retires billing and usage objects (never applied here) → update docs.

**Tech Stack:** Static HTML/JS, TypeScript, Cloudflare Worker, Clerk removal, Supabase migration, Vitest/jsdom, local Postgres schema checks, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`

## Global Constraints

- No paid tier, sign-in, account, subscription, entitlement, quota, receipt, metering, or upgrade copy left in live source.
- Deleted routes return 404. No synthetic "allowed" responses.
- Historical migrations are immutable. Exactly one new forward migration. No `CASCADE`.
- Nothing is applied to production. Owner actions are listed in the guide.
- Keep: local tools, internal desktop device activation, support form, document-quality gates, PostHog (without identity or plan data).
- The words "account" and "usage" are allowed in bank-statement copy. Ban only paid **controls and labels**.

## Review Focus

- Opening any removed page or route directly must not show a blank shell, stale data, or an endless Clerk/checkout spinner. It must be a 301 or a 404 (B1, B3).
- Anonymous tool runs send no `Authorization` header and never call `/api/execute`, `/api/usage`, or `/api/billing/*` (B2, B4).
- Removing Clerk/Supabase must not remove PostHog or local document features (B4).
- The migration fails loudly on an unknown dependency. A wrong function signature must not slip through silently (B6).
- Release checks reject Clerk bundles, paid links, and obsolete CSP origins (B5).

---

### Task B0: Branch, baseline, and discovery

**Files:** Create `docs/superpowers/plans/notes/B-discovery.md`

- [x] **Step 1:** `git checkout -b community/b-free`. Record the baseline `npm test` counts in the notes.
- [x] **Step 2:** `grep -rn "fetch(" site/assets/tool.js site/assets/site.js`. List every fetch target. Expect: after Plan A, only Worker paths under `/api/execute`, `/api/usage`, or `/api/billing` (if any), plus support/Formspree. **STOP** if a kept tool depends on a Worker call.
- [x] **Step 3:** In `.github/workflows/deploy.yml`, find any step that runs migrations against a real database (`supabase db push`, `psql $DATABASE_URL`, `migration up`). Write `auto_applies_migrations: yes/no` and the step name. **If yes, Task B5 must land before B6.**
- [x] **Step 4:** Check whether internal device activation uses Supabase or Clerk (read its Worker functions). Write `device_activation_deps: KV only / other`. **STOP** if it uses Supabase or Clerk.
- [x] **Step 5:** List every Worker route in `worker/src/index.ts` under `## Routes before`.
- [x] **Step 6:** Start a fresh local schema the way `scripts/schema-release-check.mjs` does, then run:
  ```sql
  select 'function', p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname ~ '(paypal|payment|billing|coverage|entitlement|plan|usage|refund)'
  union all
  select 'table', c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind in ('r','v','m') and c.relname ~ '(billing|usage|plan)'
  union all
  select 'type', t.typname from pg_type t join pg_namespace n on n.oid=t.typnamespace
   where n.nspname='public' and t.typtype='e';
  ```
  Paste the result under `## Billing objects`. Compare it with B6's drop list. Write any **extra** objects (views, enums, trigger functions) under `## Extra objects`.
- [x] **Step 7:** Run `ls supabase/migrations | tail -3` and write the newest filename. **STOP** if it is later than `20261203000010`.
- [x] **Step 8:** List the test files that mention Clerk, billing, usage, checkout, upgrade, receipts, or quota (`grep -rlE "clerk|billing|usage|checkout|upgrade|receipt|quota" tests`) under `## Tests to review`.
- [x] **Step 9:** Commit `docs(plan-b): record paid-system discovery`.

---

### Task B1: Remove paid pages and assets, add redirects and anchors

**Files:** Delete `site/pricing.html`, `site/upgrade.html`, `site/account.html`, `site/usage.html`, `site/receipts.html`, `site/assets/upgrade.js`, `site/assets/vendor/clerk.browser.js`, `site/assets/vendor/clerk.lock.json`, and every `*_clerk.browser_*.js` chunk. Modify `site/index.html`, `scripts/build-release.mjs`, `site/tools/generate-sitemap.mjs`. Create `tests/communityFreeSite.test.ts`.

- [x] **Step 1: Write the tests** (walk every non-vendor `.html/.js/.css` under `site/`):
  - `paid pages are gone`: the 5 files above do not exist.
  - `no Clerk asset`: no file name contains `clerk`, and no source contains `clerk.browser`.
  - `no paid links`: no `href` or `action` matches `/(pricing|upgrade|account|usage|receipts|checkout|billing)\.html|\/api\/(billing|usage|execute)/`.
  - `no paid labels`: none of `Manage subscription`, `Upgrade to Pro`, `Compare plans`, `Premium`, `PRFAuth`, `checkout=success`.
  - `homepage anchors`: `site/index.html` has an element with `id="tools"` and one with `id="free"`.
  - `redirect table`: the router source contains exactly the 6 B1 rows from the guide (5 paid pages → `/#free`, `/download.html` → `/#tools`), all with status `301`.
  - `sitemap has no paid pages`.
- [x] **Step 2:** Run `npx vitest run tests/communityFreeSite.test.ts --pool=threads`. Expect: FAIL.
- [x] **Step 3:** Delete the files listed above.
- [x] **Step 4:** On the current homepage, add a short section `<section id="free">` with the heading `Free for everyone` and one sentence: `Every tool is free, needs no account, and runs in your browser.` Put `id="tools"` on the existing tools section (or add a section linking to `/tools.html`).
- [x] **Step 5:** In `scripts/build-release.mjs`, add the 6 redirects, remove the Clerk staging rewrites, and remove Clerk/Supabase origins from the CSP. Never edit `deploy/`.
- [x] **Step 6:** Remove pricing/account from the sitemap generator's core list.
- [x] **Step 7:** Run the test. Some content tests may still fail until B2. Expect: the file, anchor, redirect, and sitemap tests PASS.
- [x] **Step 8:** Commit `refactor(site): delete paid pages and add free-product redirects`.

---

### Task B2: Strip paid runtime code and rewrite copy

**Files:** Modify `site/assets/site.js`, `site/assets/tool.js`, `site/assets/site.css`, `site/assets/features.data.js`, `site/index.html`, `site/tools.html`, `site/financial.html`, `site/legal.html`, `site/support.html`, `site/404.html`, `site/tools/generate-features.mjs`. Update or delete the tests from `## Tests to review`.

- [x] **Step 1: Add tests** to `communityFreeSite.test.ts`:
  - `nav/footer links`: nav contains Tools, Financial, and Support links; no Sign in/Account/Pricing.
  - `tool.js has no auth branches`: the source has no `401`, `402`, `Clerk`, `getToken`, or `Authorization`.
  - `anonymous run sends no auth header` (jsdom): spy on `fetch`, run a local tool, and assert no call has an `Authorization` header and no URL matches `/api/(execute|usage|billing)`.
  - `generated feature page has no paid CTA`.
- [x] **Step 2:** Run. Expect: FAIL.
- [x] **Step 3:** `site.js`: delete auth-aware nav, profile, entitlement, plan, usage, receipt, subscription, checkout-return, and billing fetches. Keep mobile nav, tool mount, financial copy, and footer.
- [x] **Step 4:** `tool.js`: delete Clerk imports, token calls, 401/402 handling, and upgrade fallbacks. Keep local runners and the generic 429 message.
- [x] **Step 5:** `site.css`: delete the `.acct-*`, checkout, Clerk, and PayPal-return rules.
- [x] **Step 6:** Copy: replace premium CTAs with free/community wording. In `legal.html`/`support.html`, remove accounts, subscriptions, renewals, refunds, Clerk, PayPal billing, quotas, and plan enforcement. **Keep** the true cloud-document, support-contact, Formspree, and PostHog disclosures. Remove the pricing CTA from `financial.html`. Delete the Clerk/Auth export from `features.data.js`. Remove paid CTAs from the feature template.
- [x] **Step 7:** Delete `accountPage.test.ts`, `upgradePage.test.ts`, `usagePage.test.ts`, `receiptsPage.test.ts`, `siteCheckoutReturn.test.ts`, and the Clerk vendor tests. Rewrite `siteAuthNav.test.ts` to cover mobile nav and tool links only. Change `siteDownloadsRemoval.test.ts` to absence and redirect assertions. Update the pricing expectations in `seoMetadata.test.ts`.
- [x] **Step 8:** Regenerate: `node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`.
- [x] **Step 9:** Run `npx vitest run tests/communityFreeSite.test.ts tests/siteAuthNav.test.ts tests/siteDownloadsRemoval.test.ts tests/seoMetadata.test.ts --pool=threads`. Expect: PASS.
- [x] **Step 10: Mutation.** Add `<a href="/pricing.html">` to `index.html` → FAIL → undo → PASS.
- [x] **Step 11:** Commit `refactor(site): remove accounts, quotas, and paid plans`.

---

### Task B3: Reduce the Worker to its anonymous core

**Files:** Delete `worker/src/usageTracker.ts`, `worker/src/db.ts`, `worker/src/jwtValidation.ts`, `worker/src/billing/paypalApi.ts`, `worker/src/billing/urls.ts`. Modify `worker/src/index.ts`, `worker/wrangler.toml`, `scripts/worker-routes-check.mjs`. Create `tests/workerFreeCore.test.ts`. Delete the retired tests: `billingService`, `checkoutUrls`, `clerkJwtClaims`, `usageTrackingService`, `workerDbPlan`, `edgeEnforcement`, `executionPolicy`, `paypalVerify`, and the auth modal tests.

- [x] **Step 1: Write the tests:** the Worker source and `wrangler.toml` contain none of `supabase`, `clerk`, `jwks`, `/api/billing`, `/api/usage`, `/api/execute`, `reserve_usage`, `settle_usage`, `scheduled(`, or `PAYPAL_WEBHOOK` (case-insensitive). The deleted module files do not exist. The local route check confirms each removed route from `## Routes before` returns 404 with and without a bearer header, `/health` returns 200, and an unknown path returns 404.
- [x] **Step 2:** Run. Expect: FAIL.
- [x] **Step 3:** Remove the handlers and imports for JWT, Supabase, plan, usage, billing, execute, webhook, payments, feedback, cancel/suspend/resume/reconcile, and cron. Removed routes fall through to the final 404.
- [x] **Step 4:** In `wrangler.toml`, remove the vars, secret declarations, JWKS setup, cron triggers, and staging bindings used only by the removed code, in **every** `[env.*]` block. Do **not** remove `PAYPAL_CLIENT_ID`/`PAYPAL_SECRET` from Cloudflare itself. Just stop declaring them here; Plan D re-declares them.
- [x] **Step 5:** Keep health, CORS, bounded JSON, coarse throttling, and the device-activation KV functions.
- [x] **Step 6:** Update `worker-routes-check.mjs`: removed routes expect 404, and the Clerk/Supabase stack requirements are gone. Delete retired check scripts and their `package.json` entries once `grep` finds no references.
- [x] **Step 7:** Start the local Worker per `AGENTS.md`. Run `npm run check:worker && npm run typecheck --prefix worker`. Expect: PASS.
- [x] **Step 8: Mutation.** Re-add an `/api/usage` handler that returns 200 → FAIL → undo → PASS.
- [x] **Step 9:** Commit `refactor(worker): keep only the anonymous free core`.

---

### Task B4: Remove auth, plans, and quotas from the React app

**Files:** As in the original plan. Delete `services/usageTrackingService.ts`, `executionPolicy.ts`, `usageConfig.ts`, `billingService.ts`, `edgeEnforcement.ts`, `authService.ts`, `historyService.ts`, and the components `AccountPanel`, `CheckoutStatus`, `AuthModal`, `UpgradeModal`, `QuotaExceededModal`, `UsageBadge`, `home/PricingPreview`, `PublicAdNotice`, `HistoryDashboard`. Modify `index.tsx`, `App.tsx`, `src/store/appStore.ts`, `src/types.ts`, `HeaderMegaMenu.tsx`, `ToolDashboard.tsx`, `ToolLandingView.tsx`, `ProcessingView.tsx`, `ExtractionReview.tsx`, `ToolSidebar.tsx`, `MobileBottomNav.tsx`, `src/services/analyticsService.ts`, `vite.config.ts`, `package.json`.

- [x] **Step 1: Write the tests:**
  - Source scan: `index.tsx`, `App.tsx`, and everything under `src/` have no `@clerk`, `@supabase`, `ClerkProvider`, `useAuth`, `requiresAuth`, `Upgrade`, `Quota`, or `PricingPreview`.
  - Store: initial state has no `plan`, `user`, `quota`, `usage`, or `isPremium` keys.
  - Anonymous execution: running a local handler with `fetch` spied makes no call to `/api/execute`.
  - Analytics: `analyticsService` has no `identify(` call and no `plan` property.
  - Nav: HeaderMegaMenu and MobileBottomNav render no Pro/Pricing/Account items, and their remaining destinations still navigate.
- [x] **Step 2:** Run `npx vitest run tests/appStore.test.ts tests/components/HeaderMegaMenu.test.tsx tests/components/FeatureShowcase.test.tsx tests/components/ToolDashboardRefactor.test.tsx --pool=threads`. Expect: FAIL.
- [x] **Step 3:** Delete the listed files. Make `AppShell` render the tools directly. Remove page-budget truncation, but **keep** per-tool `maxPages` options. Remove premium analytics events and identity/plan properties.
- [x] **Step 4:** Run `npm uninstall @clerk/react @supabase/supabase-js`, then regenerate **both** lockfiles (root and any nested one). Remove the Clerk entry from Vite `optimizeDeps`. Run `grep -n "posthog\|tesseract\|pdf-lib\|pdfjs" package.json` and confirm all four remain.
- [x] **Step 5:** Run the Step 2 tests plus `tests/toolRegistry.test.ts`, then `npx tsc --noEmit`. Expect: PASS.
- [x] **Step 6: Mutation.** Add `import { ClerkProvider } from '@clerk/react'` to `index.tsx` → FAIL → undo → PASS.
- [x] **Step 7:** Commit `refactor(app): make every local tool anonymous and unlimited`.

---

### Task B5: Rewrite the release, staging, and CI gates

> If discovery said `auto_applies_migrations: yes`, this task **must** be committed before B6, and it must delete that step.

**Files:** Modify `scripts/release-artifact-check.mjs`, `scripts/staging-probe.mjs`, `.github/workflows/deploy.yml`, `package.json`, and overlapping tests. Delete retired scripts.

- [x] **Step 1: Add release-fixture tests:** the built artifact has none of the 5 paid HTML files, no `clerk` file or string, no `/api/billing` or `/api/usage`, and no Supabase/Clerk origin in the CSP. It does contain the 6 B1 redirects. The staging probe source sends no credentials.
- [x] **Step 2:** Run `npm run release:build && npm run check:release`. Expect: FAIL on the old paid assertions.
- [x] **Step 3:** `release-artifact-check.mjs`: remove the paid, checkout, entitlement, Clerk, and Supabase assertions, and add the free-catalogue and redirect checks. `staging-probe.mjs`: anonymous static checks, removed routes return 404, plus noindex/robots behaviour.
- [x] **Step 4:** `deploy.yml`: keep install, audit, typecheck, tests, and release checks. Remove Clerk/Supabase build secrets, database setup, **any automatic migration step**, and the paid artifact assertions. Add no PayPal values.
- [x] **Step 5:** Delete scripts that exist only for subscriptions, plans, quotas, Clerk journeys, auth isolation, paid output, checkout, and remote billing, along with their `package.json` commands. Keep secret scanning, asset integrity, uploader/site-guard, OCR, and generic browser checks.
- [x] **Step 6:** Run `npm run release:build && npm run check:release` (local Worker on :8787), `npm run check:asset-integrity`, and `npm test`. Expect: PASS.
- [x] **Step 7:** Commit `test(release): gate the free product and delete paid checks`.

---

### Task B6: One forward migration that retires billing and usage

**Files:** Create `supabase/migrations/20261203000010_retire_billing_and_usage.sql` and `tests/communitySchemaRetirement.test.ts`. Modify `scripts/schema-release-check.mjs`.

**Drop order:** functions first, then tables, then extra objects from discovery.

Functions (exact signatures. **Check each one against the `## Billing objects` discovery output; if the text differs, use the discovered text**):
`apply_paypal_event(text,text,jsonb,jsonb)`, `begin_paypal_subscription(text,text,text)`, `set_payment_coverage(text,timestamptz,timestamptz)`, `refresh_payment_refund_state(text,text)`, `refresh_user_coverage(text)`, `get_user_entitlement(text)`, `resolve_plan_for_price(text)`, `ensure_billing_customer(text,text)`, `reserve_usage(uuid,text,text,text,text,integer,integer,integer)`, `settle_usage(uuid,text,text)`, `check_usage_limit(text,text,text,text,integer,integer,integer)`.

Tables: `billing_payment_refunds`, `billing_payments`, `billing_feedback`, `billing_events`, `billing_subscriptions`, `billing_customers`, `billing_price_plans`, `usage_logs`, `user_plans`.

- [x] **Step 1: Write the parser tests:** the newest migration file has this name; it contains every function drop before any table drop, and the tables in the listed order; the regex `/cascade/i` does not match; it does not mention `pgcrypto`, `gen_random_uuid`, or any document table.
- [x] **Step 2: Rewrite `schema-release-check.mjs`** so that after fresh install, after a historical upgrade, and after dump/restore, it runs the B0 Step 6 query and **fails if any row is returned** (apart from extra objects that are deliberately kept). This absence check is the real guard: a `drop function if exists` with the wrong signature still "succeeds".
- [x] **Step 3:** Run `npx vitest run tests/communitySchemaRetirement.test.ts --pool=threads` and `npm run check:schema-release`. Expect: FAIL (migration missing).
- [x] **Step 4:** Write the migration. Header comment: `-- Retires the former customer billing and usage ledger. Apply to production only after a verified backup and explicit owner approval.` Use `drop function if exists public.<sig>;` lines, then `drop table if exists public.<t>;` lines, then any extra objects from discovery (for example trigger functions or enums used only by these tables).
- [x] **Step 5:** Run `npm run check:schema-release`. Expect: PASS on all three paths with zero retired objects left. If a drop fails because of a dependent object, **do not add CASCADE**. Add that object's explicit drop above it and note it in the discovery file.
- [x] **Step 6: Mutation.** Change `refresh_user_coverage(text)` to `refresh_user_coverage(uuid)` → the absence check FAILS (proves it catches silent no-ops) → undo → PASS. Then add `cascade` to one line → the parser test FAILS → undo.
- [x] **Step 7:** Run `git diff --stat supabase/migrations`. Expect: exactly 1 file added and 0 modified.
- [x] **Step 8:** Commit `feat(db): retire billing and usage with a forward migration`.

---

### Task B7: Docs and full phase verification

**Files:** Modify `AGENTS.md`, `CLAUDE.md`, `docs/staging-runbook.md`, `docs/audit/reproduce-local-checks.md`, `docs/omniroute-model-selection.md`. Mark superseded: the account/upgrade/retention specs and plans, `docs/PRODUCTION-CUTOVER-PLAN.md`, `src/registry/Plan.md`. After verification: `docs/audit/baseline.md`, `CHANGELOG.md`. Create `docs/community-cutover-owner-actions.md`.

- [x] **Step 1:** Rewrite `AGENTS.md`/`CLAUDE.md`: static site + Worker + forward-migration authorities; remove ledger and quota gates; keep immutable migrations, proof-before-claim, secret rules, and deployment rules.
- [x] **Step 2:** Write `docs/community-cutover-owner-actions.md` by copying the owner-only rows for Plan B from the guide (subscription cancellation, data export, Clerk shutdown, migration apply), each as a checkbox, with no secret values.
- [x] **Step 3:** Run the full gate: `npx tsc --noEmit && npm run typecheck --prefix worker`, `npm test`, `npm run check:schema-release`, `npm run check:worker`, `npm run release:build && npm run check:release`, `npm run check:asset-integrity && npm run check:secrets`.
- [x] **Step 4:** Run `grep -rniE "clerk|supabase|/api/(billing|usage|execute)|usageTracker|jwtValidation" --include=*.{ts,tsx,js,mjs,html,toml,yml} . | grep -v node_modules | grep -v supabase/migrations | grep -v docs/`. Expect: no output.
- [x] **Step 5:** Append the pass counts, route probes, and `Migration NOT applied to production.` to the baseline. Commit `docs: record the verified free-product baseline`.
