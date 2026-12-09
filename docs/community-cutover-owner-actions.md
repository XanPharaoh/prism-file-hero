# Community cutover — owner-only actions

Everything here is something **only the owner can do**, because it acts on a live account, spends or moves
money, or destroys records nothing in the repository can restore. The agent must not perform any of these, and
no CI step does. Source: the `## Owner-only actions` table in
`docs/superpowers/plans/community/00-execution-guide.md`, Plan B rows.

Checked means done and confirmed in the service's own console — not "the code changed".

All four plans live on one branch: `community/d-donations` carries Plan A's catalogue, Plan B's removal of the
paid side, Plan C's redesign and Plan D's donations. The per-plan branches `community/a-catalogue` and
`community/b-free` exist only as local history — `git ls-remote --heads origin` on 2026-12-09 listed `main` and
`community/d-donations` and nothing else, so nothing merges from them and nothing below depends on them. Until
this branch is merged to `main` and deployed, the billing webhook and the paid pages are still what production
runs, so the "before" items below are still ahead of the cutover rather than overdue.

## Before Plan B ships

- [ ] **List every active PayPal subscription, cancel them, and deactivate the billing plans.** Then email the
      subscribers, including a refund decision for any period they have paid for and will not get.
      *Why:* Plan B deletes the webhook handler and the code that recorded payments. If a subscription keeps
      charging afterwards, nothing on this side records it and nobody finds out except the customer. This is the
      biggest real-world risk in the whole pivot.
- [ ] **Export the Clerk users and the Supabase billing/payment tables to a private backup** (accounting and tax
      records). `billing_payments`, `billing_subscriptions`, `billing_customers`, `billing_events`,
      `billing_payment_refunds`, `billing_feedback`, `user_plans`, `usage_logs`.
      *Why:* the forward migration destroys these records the moment it is applied, and git history holds no row
      of them.
- [ ] **Do NOT delete the PayPal REST credentials from Cloudflare.** Plan D reuses the same app for the donate
      button; re-creating it means a new app, new permissions, and a new round of live testing.

## After Plan B ships

- [ ] **Delete or disable the Clerk application and remove the user data**, as the published privacy policy
      promises, and update that text anywhere it still names Clerk.
      *Why:* the obligation ends when the data is gone, not when the login box disappears.
- [ ] **Take a verified Supabase backup, then apply the retirement migration to production:**
      `supabase/migrations/20261203000010_retire_billing_and_usage.sql`.
      *Verify the backup first* — the migration has no down path, and `drop function if exists` with a wrong
      signature would silently leave objects behind, which is why the rehearsal exists:
      `node scripts/schema-retirement-probe.mjs` applies the whole history to a throwaway Postgres three ways
      (fresh install, upgrade in place, dump/restore) and fails if any billing or usage object survives. It must
      print `5 passed, 0 failed`. CI never runs it and never applies a schema.
- [ ] **Decide what happens to the Supabase project once the export is verified and the migration is applied.**
      Two honest endings, and the only wrong one is leaving it undecided:
      **keep it** — the migration leaves the billing and usage objects gone, the project keeps existing and
      billing itself, and nothing on this branch connects to it (the Worker reads no Supabase binding: `grep -rn
      'env\.[A-Z_]*' worker/src` lists none, and no shipped source names `VITE_SUPABASE_*`); or **pause or delete
      it** in the Supabase dashboard — which is what "we hold no user data" actually means, and is
      unrecoverable, so only after the export above has been opened and read, not just downloaded. A live project
      with no reader is a surface to keep patched and a table of rows this product no longer has any code able to
      delete. Whether `SUPABASE_URL` was ever a production Worker secret is not something this file can answer:
      on 2026-12-09 the production list held `SUPABASE_SERVICE_ROLE_KEY` and no `SUPABASE_URL`.
- [ ] **After the cutover deploy, delete every production Worker secret the code no longer reads.** Names first,
      then the deletes — `wrangler secret list` prints names and types only, never a value:
      ```bash
      cd worker
      npx wrangler secret list
      for s in PAYPAL_WEBHOOK_ID PAYPAL_PLAN_PRO_MONTHLY PAYPAL_PLAN_PRO_ANNUAL PAYPAL_PLAN_BUSINESS_MONTHLY \
               PAYPAL_PLAN_BUSINESS_ANNUAL SUPABASE_SERVICE_ROLE_KEY AI_PROXY_ENABLED GROQ_API_KEY \
               GROQ_API_KEY_1 GROQ_API_KEY_2 MISTRAL_API_KEY_1 MISTRAL_API_KEY_2 MISTRAL_API_KEY_3 NVIDIA_API_KEY
      do npx wrangler secret delete "$s"; done
      ```
      This wrangler (4.168.0) exposes no `--yes` flag on `secret delete`, so each name prompts in the terminal and
      waits for a `y` — the loop is interactive by design, which is the right shape for a delete list. Run the
      names one at a time if you would rather see each answer.
      Measured with `npx wrangler secret list` on 2026-12-09 against the default (production) Worker: 18
      `secret_text` bindings, 14 of them named above, and none of the 14 appears anywhere in `worker/src` — they
      are the paid product's webhook id, its four plan ids, its database key and its inference keys. A binding
      whose code is gone is not inert: it is a credential that can still leak, still be read by a future
      dependency, and still be pointed at a route this branch deleted.
      **Do not delete these four.** `PAYPAL_CLIENT_ID` and `PAYPAL_SECRET` are what Plan D's donate button uses
      (step 3). `INTERNAL_ACTIVATION_CODE` backs `POST /api/internal/activate`, which this branch keeps — it is
      asserted as a surviving route in `tests/workerFreeCore.test.ts:140` and read at `worker/src/index.ts:206`.
      `PAYPAL_ENV` stays until the configuration-placement defect in step 4 is fixed, because it is currently the
      only one of the two intended `[vars]` that production is measured to hold at all.
      Staging's copies (`--env staging`) are separate bindings and are not covered by the loop above.

## Plan C — shipped in the tree, owner-side steps still due

Plan C (the warm task-first redesign and the SEO surface) is complete in code: the owner approved the C1
mockups in writing on 2026-12-03, and Tasks C2–C8 each carry their own gate in
`docs/audit/baseline.md`. Two owner steps remain outside the repository:

- [ ] **Submit the new sitemap after the first production deploy of this branch.** It now lists exactly 40
      extensionless URLs (`/`, `/financial`, `/support`, `/legal` and the 36 tool pages) and no longer contains
      `tools.html`, which is retired. Submit `https://prismfilehero.com/sitemap.xml` in Google Search Console
      and ask it to recrawl.
      *Why:* the old index still points at pages this branch 301s away from.

## Plan D — donations: the live-money steps, in order

Nothing here can be done by an agent, and no step is optional except step 2. No secret value belongs in chat,
in a commit, or in a log.

- [ ] **1. Confirm the PayPal REST app, in both environments.** It must be a **Business** app with **standard
      checkout / Orders v2** enabled — not subscriptions-only — for the live app *and* the sandbox app.
      *Why:* this product creates and captures one-time Orders v2 payments. A subscriptions-only app cannot do
      it, and the failure only shows up when a real visitor presses the button.
- [ ] **2. Optional but strongly recommended — prove the sandbox first.** With the sandbox credentials in the
      environment:
      ```bash
      node scripts/donation-sandbox-check.mjs
      # open the printed approval URL in a browser, approve with a sandbox buyer account
      node scripts/donation-sandbox-check.mjs --capture <orderId>
      ```
      It prints `order created`, the approval host and the URL, then stops; `--capture` prints only the status.
      It refuses to run against live, refuses to run without both credentials, never approves anything itself and
      never writes the URL to a file.
- [ ] **3. Confirm the two production credentials, and set only a missing one** (no values in this file, in chat,
      or in a commit):
      ```bash
      cd worker
      npx wrangler secret put PAYPAL_CLIENT_ID
      npx wrangler secret put PAYPAL_SECRET
      ```
      **Check before putting anything:** `npx wrangler secret list` prints names and types only, never a value, and
      on 2026-12-09 both `PAYPAL_CLIENT_ID` and `PAYPAL_SECRET` were already present in the production Worker —
      live credentials set in November for the paid product (`docs/audit/baseline.md`, production
      `PAYPAL_SECRET` on 2026-11-30). So for this pair step 3 is normally **confirm**, not **set**: re-running
      `secret put` on a working credential replaces it with whatever is typed, and if the app was not rebuilt the
      old value is what the paste should repeat. Set one only when the list is missing it.
      **Use no `--env` flag.** The plan's draft said `--env production`; there is no `[env.production]` block in
      `worker/wrangler.toml` — the *default* configuration is production (`name = "prism-worker"`), and the only
      named environments are `localtest` and `staging`. Passing `--env production` would create a fourth,
      unreferenced environment and leave production without credentials.
- [ ] **4. Confirm the production configuration reaches the Worker, not just the file.** The intent is
      `PAYPAL_ENV = "live"` and `FRONTEND_URL = "https://prismfilehero.com"` in the default configuration of
      `worker/wrangler.toml` (the plan's draft called this `[env.production]`; the same correction as step 3
      applies), and `tests/workerFreeCore.test.ts` fails if either line moves or a credential value is written
      into the file. **Measured on 2026-12-09, that test does not prove the deploy.** Those two lines sit *after*
      the `[[kv_namespaces]]` header at `worker/wrangler.toml:24`, so TOML attaches them to the KV namespace entry
      instead of to `[vars]` — wrangler says so out loud (`Unexpected fields found in kv_namespaces[0] field:
      "PAYPAL_ENV","FRONTEND_URL"`, printed by both `npx wrangler secret list` and a dry run), and
      `npx wrangler deploy --dry-run --outdir /tmp/wr-dry` lists exactly three bindings for the default
      environment: `KV`, `ALLOWED_ORIGIN_SUFFIXES`, `ALLOWED_ORIGINS`. What that costs: an unset `PAYPAL_ENV` is
      refused before any request (`worker/src/donations/paypalOrders.ts:61-65`) and an unset or non-origin
      `FRONTEND_URL` throws before an order is created (`:137-138`), so unless the dashboard supplies those values
      out-of-band, a Worker deployed from this file as it stands cannot take a donation — which is fail-safe, not
      fail-open, and is precisely why it can pass every check in the repository while live money stays dead. The
      production secret list does carry a
      `PAYPAL_ENV` entry (its value was not read here), so that name may resolve; `FRONTEND_URL` appears in no
      list this repository can read, and only the Cloudflare dashboard can say whether a plain-text copy is set
      there. Close it by moving both lines up into the `[vars]` table at `worker/wrangler.toml:16` and re-running
      the dry run until its binding table names all of `KV`, `ALLOWED_ORIGINS`, `ALLOWED_ORIGIN_SUFFIXES`,
      `PAYPAL_ENV` and `FRONTEND_URL` — **before** step 5, and check the two values in the dashboard while that
      tab is open.
- [ ] **5. Deploy through the normal `main` workflow.** `.github/workflows/deploy.yml` runs on push to `main`;
      it holds no payment credential, so it cannot be the step that turns money on — step 3 is.
- [ ] **6. Make one real $3 donation** as a normal visitor, from the live site. Confirm the page shows
      `Thank you — PayPal confirmed your donation.` and that PayPal shows the payment in the Business account.
      **Record the fee and the settled amount from PayPal's own records only** — this product stores nothing
      about a donation and cannot report one.
- [ ] **7. Optionally refund the test donation** in the PayPal dashboard. A refund proves the money was real and
      that nothing in this repository depends on keeping it.

**Donations approved but never returned.** A payer who approves on PayPal and then closes the tab, loses the
connection, or simply does not come back is invisible to this site, and that is the design rather than a gap in
it: the capture is a `POST /api/donations/paypal/orders/:id/capture` that only the returning browser makes
(`worker/src/index.ts:279`), there is no webhook to notify the Worker (`POST /api/paypal/webhook` is on the
deleted-route list that `scripts/worker-routes-check.mjs` asserts), and no donation state is stored anywhere, so
nothing retries, nothing warns, and no record of the approval ever appears here. What that means for the money:
this product settles nothing without that capture call, so an abandoned approval is not income the project
quietly lost and cannot recover. **PayPal's own account activity and transaction export are the only record such
an event exists in, and the only reconciliation available** — check there (search the Business account for the
preset amounts, $3.00 / $5.00 / $10.00 USD, `DONATION_PRESETS` in `worker/src/donations/donationPolicy.ts`) if a
donor says they approved but saw no thank-you page; the site can neither confirm nor refute them.

**What is already proven without any of this** (so a skipped step is a visible choice, not a silent gap): the
source contracts and the mocked PayPal requests (`tests/paypalOrdersClient.test.ts`, 22), the five page states in
jsdom (`tests/donatePage.test.ts`, 17), the anonymous routes and their refusals (`tests/donationRoutes.test.ts`,
18, plus `scripts/worker-routes-check.mjs` 37), the entry points and the artifact's absence of any PayPal surface
(`tests/donationEntryPoints.test.ts`, 11, and `release-artifact-check` 89), and the sandbox guard
(`tests/donationSandboxCheck.test.ts`, 11). **Not proven until steps 2 and 6 run: that these PayPal credentials
can open and capture an order. No real donation has been made.**

## Credential and provider cleanup

The paid product spoke to four third-party services. This tree no longer speaks to any of them — no shipped page
signs in, no route bills, no client source names an AI provider — but **the credentials and the accounts on the
provider side are still live**, and a deleted call is not a revoked key. These are owner dashboard actions; no
agent can do them and no repository change substitutes for them. Name each credential by its shape and location,
never by its value. The last item is not a provider at all: it is this repository's own GitHub settings, where the
paid product's build-time keys are still stored and still reach every deploy.

- [ ] **Revoke the Groq (`gsk_…`) API key at the provider.** One real 56-character key sat in
      `tests/e2e/passive-learning.spec.ts:18` from commit `f798ed4`, which is why 149 commits of that range appear
      to "contain" it; GitHub refused the push, but the file had already been mirrored off-site by the running
      `rclone sync` and most of the line was printed into a session transcript by a bad masking command. The whole
      account, including what was and was not proven about each surface, is in `docs/audit/baseline.md` under the
      2026-10-20 corrections. Scrubbing history is hygiene around a credential that is already burned: **revocation
      at Groq is the only fix.** While in that console, check the key's last-use date — nothing in this product can
      call it any more, so any recent use is someone else's.
      *Shape the repository scans for:* `scripts/secret-scan.mjs` ("Groq key").
- [ ] **Revoke the PostHog personal (`phx_…`) API key.** This is the administrative key, not the public `phc_`
      project token: `src/services/analyticsService.ts` refuses to initialise unless the configured key starts with
      `phc_`, and the secret scan carries a separate `phx_` pattern precisely because the personal key appeared in
      committed desktop bundles and, before that, pasted into a blocklist line of the same file. The tracked
      `VITE_POSTHOG_KEY` is now the literal placeholder `not-configured`, so client analytics is already dark;
      revoking the personal key is what makes that a fact rather than a build setting. The key also exists in this
      machine's git-ignored `.env.local` and in the Nextcloud mirror.
      *Coupling to keep in mind:* `.github/workflows/deploy.yml` still **requires a repository secret named
      `VITE_POSTHOG_KEY`** and writes it into the production build env. Deleting that repository secret fails every
      deploy at its own preflight step. Check which shape that secret holds before treating this item as closed: a
      `phx_` personal key in that slot makes `src/services/analyticsService.ts` print its security warning and
      disable tracking, so for that case rotating at PostHog and replacing the repository secret are one action,
      not two. If PostHog is being abandoned rather than rotated, the workflow's require and write lines go in the
      same change — not before it. (Nothing in this repository records what the secret's value is; only the
      GitHub secrets screen can answer that.)
- [ ] **Rotate (do not delete) the PayPal sandbox app secret.** The sandbox REST app was used for the paid
      product's subscription testing and its secret was disclosed during that work; `docs/staging-runbook.md`
      records both that the disclosed secret was not reused and that rotating REST app credentials has no API path
      — it is a dashboard action. Plan D reuses the **live** app, so leave the live `PAYPAL_CLIENT_ID` /
      `PAYPAL_SECRET` bindings alone until the Plan D steps above are done, and set only the two sandbox secrets
      under `--env staging`. Staging deliberately carries no AI provider key, so a staging Worker cannot spend on
      inference.
- [ ] **Check for active live subscriptions, then deactivate the four live plans and delete the live webhook.**
      The live PayPal catalog was written on 2026-11-25 — two products, four active recurring plans, one webhook
      registered for the nine subscription and payment events — and the binding that makes a subscription possible
      at all, production `PAYPAL_SECRET`, was set later, on **2026-11-30** (`docs/audit/baseline.md`, the
      2026-11-25 and 2026-11-26 checkpoints). So the window to search is subscriptions created on or after
      2026-11-30. Settle every one found — cancel plus a refund decision for any paid period that will not be
      delivered — **before** deactivating the plans, and delete the webhook last. Deactivating a plan stops new
      subscribers; only the subscription list stops people who already pay from being charged by a product that no
      longer records the charge. This is the same duty as the first item under "Before Plan B ships", seen from the
      account side instead of the code side; the answer may well be zero subscriptions, but a checked zero is what
      makes it safe to deactivate. Deleting the webhook cannot break this branch: `POST /api/paypal/webhook` is on
      the deleted-route list that `scripts/worker-routes-check.mjs` asserts, and nothing in Plan D receives one.
- [ ] **Delete the Clerk DNS records when the Clerk instance is shut down.** Production DNS carries five Clerk
      CNAMEs (plus `_dmarc`), and `clerk.prismfilehero.com` resolves to `frontend-api.clerk.services`
      (`docs/audit/baseline.md` §33). Order matters: **shut the instance down first, then remove the records.** A
      CNAME left pointing at a released Clerk instance is a subdomain somebody else can claim, and for
      `clerk.prismfilehero.com` that means a stranger controls a host this site's users were taught to trust. The
      records for `prismfilehero.com` itself and the Pages/Worker routes stay — this branch still serves the site.
- [ ] **Delete the GitHub Actions secrets the workflow no longer reads.** `gh secret list` on 2026-12-09 showed
      six repository secrets; `grep -rhoE 'secrets\.[A-Z0-9_]+' .github/workflows/` names exactly three —
      `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `VITE_POSTHOG_KEY`. The other three are the CI copies of the
      lines this branch already removed from `.env.production`, so nothing reads them and they go:
      ```bash
      gh secret delete VITE_CLERK_PUBLISHABLE_KEY
      gh secret delete VITE_SUPABASE_URL
      gh secret delete VITE_SUPABASE_ANON_KEY
      ```
      No shipped source names any of the three (`grep -rlE 'VITE_SUPABASE_|VITE_CLERK' src site worker/src` is
      empty), so deleting them changes no build output — Vite simply stops receiving keys it never asked for.
      **Keep the two Cloudflare names** (they are what publishes the site) and **keep `VITE_POSTHOG_KEY`** for the
      reason in the PostHog item above: `deploy.yml:71` fails the deploy outright when that one is absent, so the
      repository secret goes only in the same change that removes its require-and-write lines.
      Do the deletes after the merge deploy, never before: an earlier delete makes a rollback to `main` build
      without the variables the paid pages still expect.

None of these six are things the repository can verify for you, and none of them are closed by a code change
here. A check in this repo can prove which *names* the code reads — it cannot prove what a provider account, a
Cloudflare Worker, or the GitHub secrets screen still holds.

## What the repository already guarantees

- No shipped page signs a user in, prices anything, or calls a metering RPC
  (`tests/communityFreeSite.test.ts`, `tests/workerFreeCore.test.ts`).
- Every tool runs in the browser on the user's own bytes; the client sources name no AI provider
  (`tests/noCloudAI.test.ts`).
- The retired routes answer 404 on both the artifact and the Worker, with or without a token
  (`scripts/release-artifact-check.mjs`, `scripts/worker-routes-check.mjs`).
- Nothing in `.github/workflows/deploy.yml` holds a database, auth, or payment credential.
