# Plan B discovery — paid systems as they stand after Plan A

Measured 2026-12-03 on `community/b-free`, cut from `community/a-catalogue` at `ad0853a` (Plan A complete:
36 browser-only tools, no cloud AI, 1082 tests passing).

## Branch and baseline

- Branch: `community/b-free` (the plan's Step 1 name).
- Plan A's own gates that B will break on purpose: `npm run check:quota` stays red until B3/B6 remove the
  metering; the suite is otherwise green (Plan A's final gate: 1082 passed / 4 skipped of 1086).

### Baseline `npm test` — measured, and the machine was the limiting factor

Two full-suite runs on 2026-12-03, both exit 1, neither because of an assertion about this code:

| Command | Files | Tests | Why it did not certify |
| :--- | :--- | :--- | :--- |
| `npm test` (config `maxWorkers: 8`, forks pool) | 102 of 106 | 1059 pass, 4 skip | 9 files never started: `[vitest-pool]: Failed to start forks worker` → `Caused by: Timeout waiting for worker to respond` |
| `npx vitest run --maxWorkers=2` | 105 of 106 | 1064 pass, 4 skip | 1 file never started, same cause (`tests/features/ocr-extraction.test.ts`) |

The cause is memory. `free` showed swap **15 GiB of 15 GiB used, 0 free** with the local PolyStrata engine
resident at 9.5 GiB and Android Studio's JVM at 2.2 GiB; under that pressure a fork's startup handshake exceeds
vitest's budget, and the file is reported as an unhandled error rather than a result. The one genuine assertion
failure in the 8-worker run was `Test timed out in 5000ms` at `tests/noCloudAI.test.ts:196`, the source-walk
case — measured warm that walk reads 100 files in 2.6 s, so it timed out because of the thrash, not the test.

**The gate recipe for this plan (owner-set, 2026-12-03):**

1. During a task, run only that task's test file(s).
2. Once per task, the full gate: `npx vitest run --pool=threads --maxWorkers=2`.
3. Any file reported under `Failed to start forks worker` is re-run alone with
   `npx vitest run --pool=threads <file>`.
4. Green means **every one of the 106 files ran and passed** — a worker that never started is not a pass, and
   `grep -c "Failed to start" <log>` must be 0.
5. Android Studio and PolyStrata stay running. Only processes the agent started get stopped: the `wrangler dev`
   Workers (:8787/:8788), `scripts/local-jwks.mjs` (:8799), throwaway docker containers, and stale shells. The
   Worker and database get started only for the step that needs them and stopped immediately after.

Stopping four duplicate `wrangler pages dev :8790` stacks, a `localtest` Worker, the JWKS server, the
`:8787` Worker and a stale preview server returned 2.4 GiB of swap and cleared :8787/:8788/:8790/:8799.

**Baseline, certified with that recipe:** `npx vitest run --pool=threads --maxWorkers=2` → exit 0,
`Test Files 106 passed (106)`, `Tests 1082 passed | 4 skipped (1086)`, 0 `Failed to start` lines, 219.81 s.
The four skips are the stack-dependent cases that need `supabase start` + a live Worker, and the `FAIL` string
that appears in the log is the informational row in the financial baseline defect table, not a test result —
the summary line is the authority. **1082 is the number Plan B's gates are compared against.**

Fixed while measuring the baseline: `tests/noCloudAI.test.ts` now sets `vi.setConfig({ hookTimeout: 60_000 })`.
Its `beforeAll` imports `tesseract.js` and the whole `src/registry/toolRegistry` graph, which exceeds vitest's
10 s default hook budget when workers compete — and a hook timeout silently reports those 10 tests as
*skipped*, which is how the count read 1072 instead of 1082.

## CI triggers (B0 Step 3, re-read for the push question)

`.github/workflows/` holds exactly two files. `deploy.yml` runs `on: push: branches: [main]` plus
`workflow_dispatch`; `build.yml` is `workflow_dispatch` only. There is **no `pull_request` trigger and no
push trigger for any other branch**, so pushing a feature branch to the remote starts no deployment. The
manual `workflow_dispatch` path can deploy whichever ref it is run from, so a dispatch is never an
accident-proof answer — pushing `main` remains the only automatic production deploy, and that stays the
owner's action.



## Site fetch targets (B0 Step 2)

`grep` of `site/assets/tool.js` and `site/assets/site.js` for `fetch(` and `/api/`:

- `site/assets/tool.js`: **zero** Worker calls — every tool runner is local after Plan A. No STOP.
- `site/assets/site.js`: nine call sites, all paid surfaces — `/api/billing/entitlement` (:789, :1172),
  `/api/billing/paypal/resume` (:871), `/api/billing/feedback` (:911), `/api/billing/paypal/suspend` (:924),
  `/api/billing/paypal/cancel` (:939), `/api/billing/payments` (:1014), `/api/usage/summary` (:1051), and one
  generic `fetch(W + path)` (:885) used by `billingPost`. All of them carry `Authorization: Bearer <token>`.
  So every Worker call the site still makes is a paid surface B1/B2 delete.

## CI and migrations (B0 Step 3)

`.github/workflows/deploy.yml` has no `supabase db push`, no `psql $DATABASE_URL`, and no `migration up`
step. What it does have is a job that runs `supabase start` to boot a **local** database so the release
artifact can be checked against a real Worker + Postgres (line ~169 of the window starting at 141).

`auto_applies_migrations: no` — nothing in CI touches a production database. B6's migration is therefore
never applied by the pipeline, and the release job will apply it locally as part of a fresh install, which is
the check that matters. B5 does not have to land before B6 for safety reasons, but it does have to land
before B6 for the artifact assertions to describe the free product.

## Device activation (B0 Step 4)

`worker/src/deviceTokens.ts` reads and writes `env.KV` only — no `supabase`, no `clerk`, no JWKS import. The
routes are `POST /api/internal/activate` (`worker/src/index.ts:686`) and `POST /api/internal/revoke` (:708).

`device_activation_deps: KV only` — no STOP. B3 can strip Supabase and Clerk from the Worker and keep
internal activation working, which is what the execution guide requires.

## Routes before (B0 Step 5)

From `worker/src/index.ts`, in source order:

| Route | Method | Line | Fate |
| :--- | :--- | :--- | :--- |
| `/api/health` | GET/HEAD | 367 | keep |
| `/api/*` catch-all guard | any | 372 | keep (401/404 behaviour is B's to restate without auth) |
| `/api/paypal/webhook` | POST | 390 | delete |
| `/api/billing/paypal/subscribe` | POST | 437 | delete |
| `/api/billing/entitlement` | GET | 477 | delete |
| `/api/billing/payments` | GET | 499 | delete |
| `/api/billing/feedback` | POST | 521 | delete |
| `/api/billing/paypal/cancel` | POST | 544 | delete |
| `/api/billing/paypal/suspend` | POST | 583 | delete |
| `/api/billing/paypal/resume` | POST | 616 | delete |
| `/api/billing/paypal/reconcile` | POST | 647 | delete |
| `/api/internal/activate` | POST | 686 | keep (KV only) |
| `/api/internal/revoke` | POST | 708 | keep (KV only) |
| `/api/usage` | GET | 720 | delete |
| `/api/execute` | POST | 737 | delete |
| `/api/usage/report` | POST | 771 | delete |
| `/api/usage/summary` | GET | 801 | delete |

`/api/ai` is already gone (Plan A / Task A8), and an unknown path falls through to 404.

## Newest migration (B0 Step 7)

`ls supabase/migrations | tail -3`:

```
20261126000002_refund_order_independence.sql
20261201000010_billing_feedback.sql
20261201000020_weekly_quota_bucket.sql
```

Newest is `20261201000020`, earlier than the `20261203000010` B6 will add. No STOP.

## Billing objects (B0 Step 6)

Mechanism: a fresh `postgres:17-alpine` container (`prism-b0-discovery`, port 55440) with the same roles +
`auth` stub `scripts/schema-release-check.mjs` uses, then all **24** files in `supabase/migrations/` applied in
filename order, then the plan's SQL. Output below is that query, verbatim (`kind|name`), and the container was
removed afterwards.

Functions (11):

```
apply_paypal_event(text,text,jsonb,jsonb)
begin_paypal_subscription(text,text,text)
check_usage_limit(text,text,text,text,integer,integer,integer)
ensure_billing_customer(text,text)
get_user_entitlement(text)
refresh_payment_refund_state(text,text)
refresh_user_coverage(text)
reserve_usage(uuid,text,text,text,text,integer,integer,integer)
resolve_plan_for_price(text)
set_payment_coverage(text, timestamp with time zone, timestamp with time zone)
settle_usage(uuid,text,text)
```

Tables (9):

```
billing_customers  billing_events  billing_feedback  billing_payment_refunds  billing_payments
billing_price_plans  billing_subscriptions  usage_logs  user_plans
```

Enums: **none** — the query's `pg_type ... typtype='e'` branch returned no rows, so there is no public enum to
drop and B6 needs no enum line.

Compared with B6's drop list: all 11 functions and all 9 tables match, in the same spelling, with one
equivalence — the plan writes `set_payment_coverage(text,timestamptz,timestamptz)` and the catalog prints
`timestamp with time zone`. They are the same type; `timestamptz` is the alias and is valid in the `drop
function` line.

## Extra objects (B0 Step 6)

Nothing to add. The `NOTICE: ... does not exist, skipping` lines emitted while the historical migrations ran
name objects that older schema versions used and later migrations already removed — `check_execution_context`,
`get_usage_summary(text,text)`, `increment_usage(text,text,int4,text,text)`, the 3-argument
`apply_paypal_event(text,text,jsonb)`, and the `user_plan` / `plan_grants` tables. None of them exist in a
fresh install, so they must not appear in the migration B6 writes; the absence check B6 adds covers them
anyway because it re-runs this same query.

No views, no trigger functions, no materialised views matched the billing/usage/plan name patterns. If B6's
drop of a table fails on a dependent object, the plan's rule applies: drop that object explicitly above the
table and record it here — do not add `CASCADE`.


## Tests to review (B0 Step 8)

`grep -rlEi "clerk|billing|usage|checkout|upgrade|receipt|quota" tests` — 31 files:

accountPage, apiAndUsageContract, appStore, billingService, checkoutUrls, clerkJwtClaims, clerkVendor,
communityCatalogue, components/AuthAndUpgradeModals, components/FeatureShowcase,
components/ToolDashboardRefactor, e2e/financial-tools, features/ocr-extraction, fixtures/paypal-*.json (3),
generateUserOutputs, guestAndFreemiumQuotas, paypalVerify, pipelineRulesEngine, receiptsPage, siteAuthNav,
siteCheckoutReturn, siteDownloadsRemoval, stressTestAllTools, toolRegistry, tymebankExtractService,
upgradePage, usagePage, usageTrackingService.

Which of these are deleted rather than rewritten is Task B2/B3's decision, but three need care because they
are Plan A's own gates, not paid-product tests:

- `communityCatalogue.test.ts` — asserts the marketing page list (`account/pricing/receipts/upgrade` are in
  it) and the 40-URL sitemap that includes `pricing.html`. B1 deletes those pages, so this file's expectations
  change with them.
- `toolRegistry.test.ts` and `stressTestAllTools.test.ts` — mention `usage`/quota fields on registry rows; the
  registry itself must keep working anonymously.
- `tymebankExtractService.test.ts`, `features/ocr-extraction.test.ts`, `e2e/financial-tools.mjs` — the word
  appears in bank-statement copy (`usage` of an account), which the plan's constraints allow.

## Redirect count reconciliation

The execution guide says the redirect table has 7 entries and its own table lists 7 rows, six of them marked
"Added in B1" plus `/tools.html → /#tools` marked "Added in C7". **Corrected by the owner on 2026-12-03:** the
7th is `/tools.html → /#tools` in Plan C, not the pre-existing `/app` rule. Task B1 therefore asserts exactly
its own 6 rows, and `/app` — which today 301s to the root because PayPal used to return buyers there — lives
outside the guide's table and outside B1's test. The deploy comment in `.github/workflows/deploy.yml` names
`/download.html → /pricing.html`, which B1 changes to `→ /#free`; that is the guide's row, restated, not a new
redirect.

## Plan A residue B inherits

- `site/legal.html` and `site/usage.html` are excluded from `communityCatalogue.test.ts`'s marketing scan by
  name. When B1 deletes `usage.html` the exclusion list must shrink, or the file's page-list assertion fails.
- `site/account.html`, `site/upgrade.html`, `site/receipts.html`, `site/usage.html` still exist and still
  render sign-in/plan copy; the nav chip reads "Sign in" from `site/assets/site.js:36` (`#nav-auth`).
- `worker/src/verifyDeviceToken`/`allowDeviceRequest` lost their only caller in Plan A (the AI route was the
  place a `pfd_` token was verified). The activation routes and KV records remain and are inert for
  verification until D or the owner decides.

## Pages `.html` handling, measured locally (2026-12-03, B1, at the owner's request)

Method: `node scripts/build-release.mjs`, then `npx wrangler pages dev deploy --port 8791`, then
`curl -sI` per path (`--noproxy '*'`; the server was stopped as soon as the probing was done). Nothing here
is inferred from wrangler docs — every row is a response header from the artifact in this repo.

| Path | Before B1's extensionless keys | After |
| :--- | :--- | :--- |
| `/pricing.html` | 301 → `/#free` | 301 → `/#free` |
| `/pricing` `/upgrade` `/account` `/usage` `/receipts` | **404** | 301 → `/#free` |
| `/download.html` | 301 → `/#tools` | 301 → `/#tools` |
| `/download` | **404** | 301 → `/#tools` |
| `/app/merge-pdf` | 301 → `/` | 301 → `/` |
| `/tools.html` `/financial.html` | 308 → `/tools` `/financial` | unchanged |
| `/features/merge-pdf.html` | 308 → `/features/merge-pdf` (200) | unchanged |
| `/features/merge-pdf` | 200 | 200 |
| `/nope.html` | 404 (the real 404 page, not the homepage) | 404 |

Three facts that were not knowable from the source:

1. **Pages canonicalises `X.html` to `X` with a 308 before the router's `.html` key can matter to a
   visitor who never types the extension.** A redirect table keyed only on `/pricing.html` therefore leaves
   `/pricing` — the URL Pages itself promotes — answering the 404 page. `REDIRECTS` now carries both
   spellings for all six retired pages (12 keys), and `tests/communityFreeSite.test.ts` derives its
   expectation from the six retired paths so a key can be added on one spelling only by failing the gate.
2. **The router's 301 wins over the 308 cleanup** where the file is genuinely gone: `/pricing.html` gets one
   hop to `/#free`, not 308 → 404. Verified, not assumed.
3. **Real pages are canonical at the extensionless URL.** `site/features/*.html` carries
   `<link rel="canonical" href="…/features/merge-pdf.html">` and the sitemap advertises the `.html` form, so
   both point at a URL that 308s. That is Plan C's to fix, not B1's — see
   `docs/superpowers/plans/notes/C-discovery.md`.

One correction found on the way: B1's first sitemap change dropped `tools.html` and added `support.html`
and `legal.html`. Plan B Step 6 says only "remove pricing/account from the sitemap generator's core list",
so `CORE` is `["", "tools", "financial"]` — 39 URLs — and the three sitemap assertions say the same.
`support.html` and `legal.html` were absent from the sitemap before this plan and stay absent; whether to
advertise them is an SEO call that belongs to Plan C.


## B4: two strings that still promised a metered allowance

Measured while running the suite, not assumed. Removing the quota code left two pieces of app copy
asserting behaviour that no longer exists, and both are false claims under the golden rule, so B4 fixed
them in the same commit:

1. `src/components/views/ToolLandingView.tsx` FAQ — "1 free guest task with zero sign-up, and 3 free
   tasks per day when signed in." There is no sign-in and no daily counter now.
2. `src/components/home/PopularToolsGrid.tsx` heading — "Try your first task free in seconds," which
   implies the second one costs something.

Plan C owns the rest of the marketing copy. Anything in `site/**` or the landing components that still
says "guest task", "per day", "trial", or "signed in" is the same class of defect and should be caught
by C's copy pass, not by another refactor.


## B5: the gates were the last things that needed an account or a database

Discovered while making `npm run check:release` honest without a stack:

1. `scripts/release-artifact-check.mjs` had a live dependency on a Postgres it no longer had any reason
   to ask. The published artifact serves no data route, so the only Worker call the gate still needs is
   the four retired routes answering 404 — and a 404 from a Worker that never started is not evidence.
   The script now probes `/api/health` first and exits 2 naming `npx wrangler dev --port 8787` instead of
   silently skipping. `auto_applies_migrations: no` (above) is why no migration step had to be deleted
   from `deploy.yml`: CI never applied a schema. What the workflow did do was start a database and write
   `worker/.dev.vars` so the Worker could reach it; both are gone.
2. The suite itself still carried a paid-era dependency. `tests/features/ocr-extraction.test.ts` minted a
   Supabase service-role JWT and counted `usage_logs` rows before and after an OCR run, then asserted the
   two counts were equal. With no local PostgREST both probes return `{n: -1}`, so `expect(after.n).toBe(before.n)`
   was `-1 === -1`: a case that "confirmed zero cloud credit" while measuring nothing. The same claim is
   now made by the request log of the run (`external` must be empty), which fails if anything leaves the
   machine. `scripts/feature-audit/ui-feature-audit.mjs:83` keeps an equivalent `usage_logs` probe; it is
   a manual evidence tool with no npm command and no CI step, so it stays until B7.
3. Two of my own new assertions in `tests/releaseArtifactFree.test.ts` were wrong about the world before
   they ever went green: they counted occurrences of "clerk"/"supabase" in the gate and in `deploy.yml`.
   Those words must appear — in the scans that forbid them, exactly as the router names the retired paths
   it 301s. The cases now assert the absence of a *dependency* (`getToken`, `signIn`, `storageState`,
   `createClient`, `supabase start`, `Authorization`, `Bearer`) and of a *migration action*
   (`db push`, `migrate deploy`, `supabase start`, `supabase/setup-cli`, `schema-release`). Both were
   mutation-proved: adding `await getToken()` to the gate and `supabase start` to the workflow makes them
   fail, and the reverted files make them pass.
4. `package.json` also still carried `test:internal-desktop`, which runs `tests/internalAiAuth.test.ts` —
   a file Plan A deleted. A command that can only fail is not a fallback, so it went with the rest.


## B5 → B6: the script B6 Step 2 tells you to rewrite no longer exists

`scripts/schema-release-check.mjs` was deleted in B5 (its whole body was the PayPal-era fresh-install vs
upgrade comparison plus the billing-table coverage assertions, and it read
`20261010000006_paypal_billing.sql` as its split point). Plan B Task B6 Steps 2, 3, 5 and 6 still name
`npm run check:schema-release`. The intent survives, and it belongs in the test B6 already creates:
`tests/communitySchemaRetirement.test.ts` is the place for the "after applying every migration, zero
retired objects remain" query, run against a throwaway Postgres — because the migration file itself is
immutable history and nothing else executes it. B6 should be worked that way and say so in its ledger
line; if the owner wants a standalone `npm run` gate back, it has to be written from scratch, not
"rewritten".

## B6: the ledger left the schema, measured three ways

`supabase/migrations/20261203000010_retire_billing_and_usage.sql` is the one file B6 adds; `git diff --cached --stat
supabase/migrations` after staging reads `1 file changed, 38 insertions(+)` and names no modified file, so no applied
migration was rewritten.

1. **The catalog agrees with the plan.** The probe's "objects existed before the migration" line counted **20** —
   the 11 functions and 9 tables of `## Billing objects` above — and dropped to **0** on all three paths (fresh
   install, upgrade in place, dump/restore of the upgraded database). No drop failed on a dependent object, so no
   extra object joined the list and no `CASCADE` was ever needed. The discovery's finding that `timestamptz` and
   `timestamp with time zone` are the same type is confirmed: Postgres accepted the alias and removed the function.
2. **The guard had to be the query, not the exit code.** With `refresh_user_coverage(text)` mutated to
   `(uuid)`, every `drop` statement still succeeded and the B0 query answered
   `function|refresh_user_coverage(text)` on all three paths — 3 FAIL, exit 1. That is the silent no-op the plan
   warned about, and it is why `tests/communitySchemaRetirement.test.ts` also compares the signatures statically.
3. **`check:schema-release` is gone** (B5), so B6 Steps 2/3/5/6 were carried by `node
   scripts/schema-retirement-probe.mjs` plus the retirement test, per the Task 5 ruling. The probe needs docker, so
   the test's live case runs only under `PRISM_SCHEMA_PROBE=1` and CI stays database-free; without the variable it
   reports skipped, and the 14 static cases still run. Running it costs about 7 s.
4. **One thing the dump does not forgive:** the stub must not be applied to the restore target. Pre-creating the
   `auth` schema there made the restore die on `ERROR: schema "auth" already exists`, because `pg_dump` of the
   upgraded database carries its own `auth` schema. `restored` is now created empty and receives its whole schema
   from the dump — which is the stronger form of the path anyway: what a backup of the retired database restores is
   the retired database, with nothing left to re-drop.

## Decisions mirrored from the execution ledger

The working ledger for this plan lives in `.superpowers/sdd/<plan>/progress.md`, which is git-ignored on
purpose (`.superpowers/sdd/.gitignore` holds `*`). Every decision that changed what was built — each
`Ruling:`, the gate `CORRECTION`, the donation `INCIDENT` and the deferred minors — is copied below so the
tracked record is self-sufficient: a reviewer cloning this branch can see what was decided and why without the
executor's machine. The ledger remains the running record; this section is the durable one.

Pre-flight: B0 Step 4 STOP condition. `worker/src/deviceTokens.ts` uses `env.KV` only →
  `device_activation_deps: KV only`, no STOP, and B3 can remove Supabase/Clerk without breaking activation.
Owner directive (2026-12-03, mid-B0): gate recipe = task's own tests during a task, then
`npx vitest run --pool=threads --maxWorkers=2` once per task, re-running alone any file reported
"Failed to start forks worker"; green = all 106 files ran and passed. Android Studio and PolyStrata stay up;
stop only agent-started processes and stop the Worker/DB right after the step that needed them.
Pre-existing ledger row on the 7-redirect total is SUPERSEDED: the 7th is /tools.html -> /#tools (C7), not /app.
B1 asserts exactly its own 6 rows.
Ruling: undo every mutation step with targeted edits, never `git checkout --` — the repo is on an NTFS/FUSE
mount where a checkout discards the task's own uncommitted work (it did exactly that in Plan A Task A8).
Pending owner decisions carried to the end of the plan: (1) keep or remove internal device activation — B
defaults to KEEP, which is spec decision 2 unchanged; (2) copy for the unknown donation state (D5);
(3) --line-strong #8A8178 in the approved palette (C2).

Task B1: Ruling: B1 deleted the pages, so it also deletes their tests. The suite gate came back with
`tests/clerkVendor.test.ts` and `tests/upgradePage.test.ts` unable to collect (subjects gone: the Clerk vendor
mirror and `site/assets/upgrade.js`) and three cases in `tests/siteDownloadsRemoval.test.ts` reading
`site/pricing.html`/`site/account.html`. Plan B2 Step 7 owns those deletions; doing them in B1 is the part B1
forced, and leaving a red suite trains the reader to ignore one. The download-surface cases in
`siteDownloadsRemoval.test.ts` describe a page that really is gone, so they stay; the two pricing/account
describes became one case asserting the files do not exist. — Cost if wrong: B2 finds tests it expected to
delete already deleted; nothing else.

Task B1: Ruling: sitemap `CORE` is `["", "tools", "financial"]`, not the set first written in the brief. Step 6
says "remove pricing/account from the core list" and says nothing about `tools.html`; dropping the tool index
from the sitemap is an SEO loss no task in this plan asked for. 39 URLs, and `support.html`/`legal.html` stay
out because they were never in the sitemap — Plan C's call. All three sitemap assertions say 39. — Cost if
wrong: a tool index disappears from the sitemap.

Task B3: Ruling: the static "no paid system" scan is scoped to the Worker's own shipped files (worker/src/**.ts and worker/wrangler.toml), not the repository — the same files npx vitest run --coverage attributes to the Worker build — because scripts/*.mjs are Plan B5's declared file list (they are deleted there, not here) and supabase/migrations/*.sql are immutable historical records that must keep naming the RPCs they created. A repo-wide grep would make B3 unpassable without violating two standing constraints. — Cost if wrong: a paid path outside worker/ survives B3 unnoticed; it is caught by B5's release gate instead, which is where it belongs.

Task B3: Ruling: `scripts/quota-policy-check.mjs` and its `npm run check:quota` entry are deleted here, not in B5 — Step 6 authorises deleting retired check scripts "once grep finds no references", and this one reads `worker/src/usageTracker.ts`, so leaving it would ship a gate that dies with ENOENT rather than one that fails. B5 Step 5 still owns the scripts that only assert on paid behaviour (paypal-*, clerk-pair, auth-isolation, backend, privilege, paid-output, checkout, prod-auth). — Cost if wrong: AGENTS.md §2 still names `npm run check:quota` in the mandatory gate list, so the protocol now points at a command that no longer exists; that line is B5/B7 documentation work, and the first person to follow AGENTS.md literally hits "missing script".

Task B3: Ruling: the four tests whose sources live in `src/services/` (billingService, executionPolicy, usageTrackingService, edgeEnforcement) are deleted in B3 even though those sources die in B4, because the plan names them in B3's file list and each one asserts paid behaviour that this commit makes unreachable. — Cost if wrong: B4 finds a test file it expected gone; nothing else.

Task B3: Ruling: `worker/wrangler.toml` drops `ENVIRONMENT` from every block — after this task nothing in `worker/src` reads it (grep: only a stale comment in `.github/workflows/deploy.yml`, B5's file) — and `[env.localtest.vars]` is left as an empty table so the environment still exists for `wrangler dev --env localtest`. The local `worker/.dev.vars*` files still declare SUPABASE_*/PAYPAL_* secrets: they are git-ignored, unread by the code now, and not mine to delete. — Cost if wrong: an environment that silently lost a var someone expected; the live check proves the Worker answers correctly with none of them bound.

Task B4: Ruling: the "anonymous execution" case drives `tool.handler` directly with `fetch` spied instead of driving `runHero` — `runHero` lives inside a `useCallback` in `AppShell` and jsdom cannot reach it without mounting the whole router plus the file-cache and provider stack, which is a different test's job. The behavioural claim ("no network call for a local run") is proven at the layer that actually makes the call. — Cost if wrong: a regression in `runHero`'s own plumbing (e.g. someone re-adds an `/api/execute` fetch there) is caught only by B4's source scan of `App.tsx`, not by a run.

Task B4: Ruling: files beyond the plan's B4 list were touched because the plan's list predates the survey — `src/components/home/PopularToolsGrid.tsx` (rendered a Pro badge), `tests/integration.test.ts` and `tests/toolRegistry.test.ts` and `tests/features/ocr-extraction.test.ts` (imported `usageConfig`/`authService` or asserted paid behaviour), `tests/components/{FeatureShowcase,ToolDashboardRefactor}.test.tsx` (mounted `PricingPreview`). Each one fails to compile or asserts retired behaviour if left alone. — Cost if wrong: none; the gate covers the same surface.

Task B4: Ruling: two user-visible strings that promised a metered allowance were corrected in this commit (`ToolLandingView.tsx` FAQ, `PopularToolsGrid.tsx` heading) — after the quota code is gone they are false claims, and AGENTS.md §3 forbids shipping those. Details in notes/B-discovery.md. — Cost if wrong: a copy pass in Plan C rewrites them; no function changes either way.

Task 5: Ruling: the CSP keeps `'unsafe-eval'` and drops `challenges.cloudflare.com` — measured, not assumed:
`site/assets/vendor/tesseract/tesseract-worker.min.js` calls `new Function` (which `wasm-unsafe-eval` does not
cover) and no Turnstile or captcha host is referenced anywhere in `site/**` after B1 removed Clerk. Owner item 5
asked for exactly this measurement. Cost if wrong: OCR throws at runtime in the published tool pages, and
`check:release`'s CSP-violation collector reports it on the first page load that runs OCR.

Task 5: Ruling: two assertions I had written in `tests/releaseArtifactFree.test.ts` were wrong about the world and
were re-specified before going green. They counted occurrences of "clerk"/"supabase" in the release gate and in
`deploy.yml`; both files must name those strings, because naming them is how a forbidden-origin scan forbids them —
the same reason the router is excluded from the dead-link scan. The cases now assert the absence of a *dependency*
(getToken/signIn/storageState/createClient/supabase start/Authorization/Bearer) and of a *migration action*
(db push/migrate deploy/supabase setup-cli/schema-release). Both mutation-proved: injecting `await getToken()` and a
`supabase start` line makes each fail; reverting makes both pass. Cost if wrong: a gate that fails on its own
guard-rails gets disabled instead of corrected.

Task 5: Ruling: deleted the paid-era check scripts (20 files: auth-isolation, backend-integration, checkout-return,
clerk-dns/instance/journey, local-jwks, mint-local-tokens, paid-tool-output, the three PayPal checks plus two PayPal
wizards, privilege-escalation, prod-auth, prod-security-inspect, remote-schema-probe, schema-release,
supabase-cutover-wizard) and their 17 npm commands. `prod-security-inspect.mjs`, `remote-schema-probe.mjs` and
`schema-release-check.mjs` are in that set because each one exists only to examine billing/usage objects — the first
lists `user_plans`/`usage_logs`/`billing_*` and the billing RPCs, the second probes the same tables over PostgREST,
the third splits the migration list at `20261010000006_paypal_billing.sql`. Kept, per the plan: secret scanning,
asset integrity, site-guard, uploader, OCR, worker routes, conversions/app/browser evidence, and the load seam.
`test:internal-desktop` also went: it runs `tests/internalAiAuth.test.ts`, a file Plan A deleted, so the command
could only fail. Cost if wrong: a gate the next executor needs is gone — it is all in git history, and `AGENTS.md` §2
still names several of them, which is B7's to correct.

Task 5: Ruling: `tests/features/ocr-extraction.test.ts` no longer mints a Supabase service-role JWT to count
`usage_logs` rows. With no local PostgREST both probes returned `{n: -1}`, so "confirms zero cloud credit" was
`-1 === -1`: a passing assertion that measured nothing. The same claim is now carried by the request log of the run
(`external` must be empty), which fails if any non-local URL is fetched, and the unused `createHmac` import went with
the helper. `scripts/feature-audit/ui-feature-audit.mjs:83` keeps an equivalent probe; it has no npm command and no CI
step, so it is left for B7 rather than widened into here. Cost if wrong: a real cloud-credit regression would be
invisible — but there is no credit system left to regress.

Plan B: Ruling: the fresh whole-branch review is run once after Plan D, not after each plan — this branch carries
A+B+C+D as one deliverable, and reviewing twice over the same diff pays for the same blind-spot pass — cost if wrong:
B-only defects reach the reviewer inside a larger diff, where they are cheaper to mis-rank. The B gates that would
have been the review's evidence were all run and are recorded in docs/audit/baseline.md (2026-12-03 section).
