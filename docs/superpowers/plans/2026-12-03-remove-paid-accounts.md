# Remove paid plans, accounts, and metering implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove every account, subscription, entitlement, quota, receipt, and billing surface so the free product runs anonymously end to end.

**Architecture:** Strip the paid UI and auth bridge from the static site first, then reduce the Worker to its anonymous core, remove auth/quota from the React app and dependencies, and finally retire the already-unused database objects with one forward migration and updated release gates.

**Tech Stack:** Static HTML/JS, TypeScript, Cloudflare Worker, Clerk removal, Supabase migration teardown, Vitest/jsdom, local Postgres schema checks, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`

## Global Constraints

- No paid tier, sign-in, account, subscription, entitlement, usage quota, receipts, metering, or upgrade copy remains in live source.
- No API, database, or secret dependency remains after the teardown; deleted routes return 404.
- Historical migrations are immutable. Only one new forward migration retires final billing/usage objects.
- Back up and apply nothing to production in this plan; that is a separate explicit owner operation.
- Preserve local tools, internal desktop device activation, support form, and document-quality gates.

## Review Focus

- a direct navigation to any removed page/route must not expose a blank shell, stale data, or an infinite Clerk/checkout loading state.
- anonymous tool execution must not send an Authorization header or call `/api/execute`, `/api/usage`, or `/api/billing/*`.
- deleting Supabase/Clerk dependencies must not remove PostHog or local-document features accidentally.
- the forward migration must fail loudly if an unknown dependency remains; no `CASCADE`.
- release checks and CI must reject stale Clerk bundles, paid links, or obsolete environment requirements.

---

### Task 1: Remove paid/account UI from the static site

**Files:**
- Delete: `site/pricing.html`, `site/upgrade.html`, `site/account.html`, `site/usage.html`, `site/receipts.html`, `site/assets/upgrade.js`
- Delete: `site/assets/vendor/clerk.browser.js`, `site/assets/vendor/clerk.lock.json`, and all `*_clerk.browser_7f6f7c_5.128.3.js` chunks
- Modify: `site/assets/site.js`, `site/assets/tool.js`, `site/assets/site.css`, `site/assets/features.data.js`
- Modify: `site/index.html`, `site/tools.html`, `site/financial.html`, `site/legal.html`, `site/support.html`, `site/404.html`
- Modify: `site/tools/generate-features.mjs`, `site/tools/generate-sitemap.mjs`, `scripts/build-release.mjs`
- Rewrite/delete: paid-page tests in `tests/` (see Steps 1 and 7)

**Interfaces:**
- Produces: site source with no link, script, fetch, or asset reference to Clerk, paid plans, checkout, usage, receipts, or entitlement.
- Keeps `/tools.html` as the working catalogue until the redesign plan replaces it; paid-page redirects `/pricing.html|/upgrade.html|/account.html|/usage.html|/receipts.html → /#free` are added here.

- [ ] **Step 1: Write the failing free-site audit.** `tests/communityFreeSite.test.ts` walks every non-vendor site HTML/JS/CSS file and asserts: no five paid pages; no Clerk asset; no link or interactive control targeting pricing/upgrade/account/usage/receipt/billing/checkout; no UI labels `Manage subscription`, `Upgrade to Pro`, `Compare plans`, `Premium`, or plan names; no `PRFAuth`, `checkout=success`, `/api/billing`, `/api/usage`, or bearer bridge; nav/footer contain only Tools, Financial, Support, and legal links; `tool.js` has no 401/402 sign-in/Premium branches; the generated feature page contains no paid CTA. Do not ban the ordinary words “account” or “usage” globally: bank-statement copy legitimately uses them. Add redirect assertions against the release router source/generated `_worker.js`.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/communityFreeSite.test.ts --pool=threads` → FAIL on all removed surfaces.
- [ ] **Step 3: Delete assets/pages and simplify static runtime.** Remove whole files listed above. In `site.js`, delete auth-aware nav, account/profile, entitlement, plan, usage, receipt, subscription action, checkout-return, and billing fetch code; keep mobile navigation, tool mount, financial copy, and footer. In `tool.js`, delete Clerk imports/token calls, 401/402 handling, and upgrade fallbacks; preserve local runners and generic 429 wording. Remove dead `.acct-*`, checkout, Clerk, and PayPal-return CSS.
- [ ] **Step 4: Rewrite truthful copy.** Replace premium/homepage CTAs with free/community copy; update legal/support to remove accounts, subscriptions, renewals, refunds, Clerk, PayPal billing, quotas, and plan enforcement while retaining cloud-document support/contact disclosures that remain true. Remove the financial page's pricing CTA. Delete the Clerk/Auth export from `features.data.js`.
- [ ] **Step 5: Update generation and release.** Remove paid links/CTAs from the feature template. Remove pricing/account from core sitemap entries. Update `scripts/build-release.mjs` CSP and route redirects; remove Clerk staging rewrites and obsolete comments. Never edit `deploy/`.
- [ ] **Step 6: Regenerate.** `node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`.
- [ ] **Step 7: Update tests.** Delete `accountPage.test.ts`, `upgradePage.test.ts`, `usagePage.test.ts`, `receiptsPage.test.ts`, `siteCheckoutReturn.test.ts`, and Clerk vendor tests. Rewrite `siteAuthNav.test.ts` to mobile-nav/tool-link coverage only. Replace paid assertions in `siteDownloadsRemoval.test.ts` with absence/redirect assertions. Update `seoMetadata.test.ts` pricing expectations.
- [ ] **Step 8: Run and commit.** `npx vitest run tests/communityFreeSite.test.ts tests/siteAuthNav.test.ts tests/siteDownloadsRemoval.test.ts tests/seoMetadata.test.ts --pool=threads` → PASS. Mutation: restore one `/pricing.html` href → test fails. `git add site scripts tests && git commit -m "refactor(site): remove accounts, quotas, and paid plans"`

### Task 2: Reduce the Worker to its anonymous core

**Files:**
- Delete: `worker/src/usageTracker.ts`, `worker/src/db.ts`, `worker/src/jwtValidation.ts`, `worker/src/billing/paypalApi.ts`, `worker/src/billing/urls.ts`
- Modify: `worker/src/index.ts`, `worker/wrangler.toml`, `scripts/worker-routes-check.mjs`
- Delete: billing/usage/execute tests and retired scripts listed in Step 1
- Test: `tests/workerFreeCore.test.ts`

**Interfaces:**
- Removes: all `/api/billing/*`, `/api/usage*`, `/api/execute`, Clerk JWT verification, Supabase helpers/cron, and PayPal subscription webhook/routes.
- Preserves: `/health`, strict CORS, bounded JSON, coarse throttling, internal device activation/revocation, and final 404/error behavior.

- [ ] **Step 1: Write failing core tests.** Assert worker production source/bindings contain no Supabase, Clerk, PayPal, billing, metering, reservation, settlement, or `/api/execute` references. In the local Worker, assert each removed route returns 404 without and with a bearer header. Preserve health 200. Add a source assertion that deleted modules are absent. Retire affected test files: `billingService`, `checkoutUrls`, `clerkJwtClaims`, `usageTrackingService`, `workerDbPlan`, `edgeEnforcement`, `executionPolicy`, `paypalVerify`, and auth modal tests.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/workerFreeCore.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Delete code/routes/bindings.** Remove imports and handlers for JWT, Supabase, plan/usage, billing, execution authorization, webhook, payments, feedback, cancel/suspend/resume/reconcile, and cron. Remove `[vars]`, secret declarations, local JWKS setup, and staging bindings used only by them. Preserve internal device token KV functions. Do not leave synthetic "allowed" responses; deleted routes fall through to 404.
- [ ] **Step 4: Update local route checks.** Keep health/CORS/404/internal-device checks; change removed routes to 404 assertions; remove Clerk/Supabase stack requirements. Delete the retired check scripts and their package entries only after references are gone.
- [ ] **Step 5: Verify.** Start the local Worker per `AGENTS.md`, run `npm run check:worker` and `npm run typecheck --prefix worker` → PASS. Mutation: re-add `/api/usage` → 404 test fails.
- [ ] **Step 6: Commit.** `git add worker scripts tests package.json && git commit -m "refactor(worker): keep only the anonymous free core"`

### Task 3: Remove auth, plans, and quotas from the React app

**Files:**
- Delete: `services/usageTrackingService.ts`, `services/executionPolicy.ts`, `services/usageConfig.ts`, `services/billingService.ts`, `services/edgeEnforcement.ts`, `services/authService.ts`, `services/historyService.ts`
- Delete: `src/components/AccountPanel.tsx`, `CheckoutStatus.tsx`, `AuthModal.tsx`, `UpgradeModal.tsx`, `QuotaExceededModal.tsx`, `UsageBadge.tsx`, `home/PricingPreview.tsx`, `PublicAdNotice.tsx`, `HistoryDashboard.tsx`
- Modify: `index.tsx`, `App.tsx`, `src/store/appStore.ts`, `src/types.ts`, `src/components/navigation/HeaderMegaMenu.tsx`, `src/components/views/ToolDashboard.tsx`, `ToolLandingView.tsx`, `ProcessingView.tsx`, `ExtractionReview.tsx`, `src/components/ToolSidebar.tsx`, `src/components/mobile/MobileBottomNav.tsx`, `src/services/analyticsService.ts`, `vite.config.ts`, `package.json`
- Update/delete: quota/auth/upgrade tests and component fixtures listed in Step 1

**Interfaces:**
- Removes: ClerkProvider, account/premium/user state, guest limits, page-budget truncation, upgrade/checkout/quota overlays, signed-in history gates, and `/api/execute` authorization.
- Preserves: file intake, all 33 remaining local handlers, extraction review/export integrity, internal activation, theme, batch, toasts, and mobile navigation. History UI is retired with its broken legacy schema.

- [ ] **Step 1: Write failing app tests.** Assert `index.tsx`/`App.tsx` have no Clerk/Supabase/auth/quota/upgrade imports or overlays; anonymous execution never calls `/api/execute`; `requiresAuth` is absent; store has no plan/user/quota state; nav/dashboard/sidebar/mobile contain no Pro/Pricing/account controls; header and mobile destinations still work. Update `appStore`, `HeaderMegaMenu`, `FeatureShowcase`, and dashboard refactor tests accordingly.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/appStore.test.ts tests/components/HeaderMegaMenu.test.tsx tests/components/FeatureShowcase.test.tsx tests/components/ToolDashboardRefactor.test.tsx --pool=threads` → FAIL.
- [ ] **Step 3: Delete/replace the paid and auth runtime.** Remove listed services/components. Rewrite `AppShell` to render tools directly, run all local handlers anonymously, and keep only checkout/auth-independent overlays. Replace page-budget truncation with no quota; preserve genuine per-file `maxPages` limits in tool options. Remove premium analytics events and identity/plan properties. Keep generic execution analytics only.
- [ ] **Step 4: Remove dependencies/config.** Remove `@clerk/react` and `@supabase/supabase-js`; regenerate both lockfiles; remove Clerk Vite optimization. The AI package was already removed by the catalogue plan. Keep Tesseract, PostHog, and all local PDF libraries.
- [ ] **Step 5: Run and commit.** `npx vitest run tests/appStore.test.ts tests/components/HeaderMegaMenu.test.tsx tests/components/FeatureShowcase.test.tsx tests/components/ToolDashboardRefactor.test.tsx tests/toolRegistry.test.ts --pool=threads` → PASS; `npx tsc --noEmit` → PASS. Mutation: add one Clerk import back → source test fails. `git add index.tsx App.tsx src services tests vite.config.ts package.json package-lock.json && git commit -m "refactor(app): make every local tool anonymous and unlimited"`

### Task 4: Retire billing and usage tables with one forward migration

**Files:**
- Create: `supabase/migrations/20261203000010_retire_billing_and_usage.sql`
- Modify: `scripts/schema-release-check.mjs`
- Test: `tests/communitySchemaRetirement.test.ts`

**Interfaces:**
- Drops exact functions before tables: `apply_paypal_event(text,text,jsonb,jsonb)`, `begin_paypal_subscription(text,text,text)`, `set_payment_coverage(text,timestamptz,timestamptz)`, `refresh_payment_refund_state(text,text)`, `refresh_user_coverage(text)`, `get_user_entitlement(text)`, `resolve_plan_for_price(text)`, `ensure_billing_customer(text,text)`, `reserve_usage(uuid,text,text,text,text,integer,integer,integer)`, `settle_usage(uuid,text,text)`, `check_usage_limit(text,text,text,text,integer,integer,integer)`.
- Drops tables in this order: `billing_payment_refunds`, `billing_payments`, `billing_feedback`, `billing_events`, `billing_subscriptions`, `billing_customers`, `billing_price_plans`, `usage_logs`, `user_plans`.
- No `CASCADE`; historical migration files are unchanged.

- [ ] **Step 1: Write failing schema tests.** Parse the newest migration and assert every exact drop exists in dependency order and no `CASCADE`; assert fresh install and an upgrade fixture finish with all listed tables/functions absent. Rewrite `schema-release-check.mjs` paid coverage/refund assertions into final-absence checks while preserving fresh/upgrade/backup-restore.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/communitySchemaRetirement.test.ts --pool=threads` → FAIL; `npm run check:schema-release` → expected failure on missing migration.
- [ ] **Step 3: Write the migration.** Use `drop function if exists` with exact signatures, then `drop table if exists` in the listed order. Do not drop `gen_random_uuid`/pgcrypto or unrelated document objects. Add a short header saying this retires the former customer ledger.
- [ ] **Step 4: Verify schema.** `npm run check:schema-release` → fresh install, historical upgrade, and dump/restore pass with every retired object absent. Mutation: use `CASCADE` → parser test fails.
- [ ] **Step 5: Commit.** `git add supabase scripts tests && git commit -m "feat(db): retire billing and usage with a forward migration"`

### Task 5: Rewrite release, staging, and CI gates

**Files:**
- Modify: `scripts/release-artifact-check.mjs`, `scripts/staging-probe.mjs`, `.github/workflows/deploy.yml`
- Delete: retired PayPal/Clerk/backend/quota/auth scripts under `scripts/` and their `package.json` commands
- Modify: `tests/seoMetadata.test.ts`, asset/download tests if release assertions overlap

**Interfaces:**
- Produces: release artifact checks that reject paid pages, Clerk chunks, auth fetches, paid links, stale sitemap URLs, and obsolete CSP origins.
- Produces: five paid-page redirects; Plan C owns retirement of the tool hub/download routes.
- Produces: staging probes that expect anonymous tools, deleted routes 404, static/noindex/robots behavior, and no auth requirements.

- [ ] **Step 1: Write failing artifact assertions.** Extend `tests/communityFreeSite.test.ts` or add a release-fixture test: artifact contains no five paid HTML files, Clerk bundle/chunks, paid links, PayPal checkout/receipt routes, Supabase/Clerk origins in CSP; the five paid redirects exist; removed paid pages do not expose stale HTML. Staging probe assertions expect no credentials.
- [ ] **Step 2: Run to fail.** `npm run release:build && npm run check:release` → expected failures; source fixture test fails before build updates.
- [ ] **Step 3: Update checks and CI.** Remove paid/checkout/entitlement/Clerk/Supabase assertions from `release-artifact-check.mjs`; add free-catalogue and redirect checks. Update `staging-probe.mjs` to anonymous static/free assertions. In `deploy.yml`, retain install/audit/typecheck/tests/release checks; remove Clerk/Supabase build secrets, database setup, and paid artifact assertions, but leave PayPal identifiers absent until the donation plan adds only what it needs.
- [ ] **Step 4: Delete dead scripts and package commands.** Remove scripts that exist only for subscriptions, plans, quotas, Clerk journeys, auth isolation, paid output, checkout, and remote billing. Keep secret scanning, asset integrity, uploader/site-guard, OCR, and generic browser checks.
- [ ] **Step 5: Verify.** `npm run release:build && npm run check:release` → PASS; previously local Worker on :8787 is required. `npm run check:asset-integrity`, `npm test` → PASS.
- [ ] **Step 6: Commit.** `git add scripts .github tests package.json && git commit -m "test(release): gate the free product and delete paid checks"`

### Task 6: Documentation and complete phase verification

**Files:**
- Modify: `AGENTS.md`, `CLAUDE.md`, `docs/staging-runbook.md`, `docs/audit/reproduce-local-checks.md`, `docs/omniroute-model-selection.md` (AI sections to retirement notes)
- Mark superseded: account/upgrade/retention specs and plans; `docs/PRODUCTION-CUTOVER-PLAN.md`, `src/registry/Plan.md`
- Update only after verification: `docs/audit/baseline.md`, `CHANGELOG.md`

- [ ] **Step 1: Rewrite authorities.** `AGENTS.md` must describe the static site/Worker/forward-migration authorities, remove ledger/quota gates, and keep immutable migrations, proof-before-claim, secret, and deployment rules. Remove Clerk/auth/quota/plan architecture from CLAUDE/runbooks.
- [ ] **Step 2: Run the full free-product gate.**
  - `npx tsc --noEmit && npm run typecheck --prefix worker`
  - `npm test`
  - `npm run check:schema-release`
  - `npm run check:worker` with the local Worker
  - `npm run release:build && npm run check:release`
  - `npm run check:asset-integrity && npm run check:secrets`
  - a source grep for deleted modules/bindings/routes returns no live references
- [ ] **Step 3: Record and commit.** Append the exact pass counts, route probes, and "not applied to production" statement to `docs/audit/baseline.md`; commit `docs: record the verified free-product baseline`.
