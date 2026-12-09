# Community cutover — owner-only actions

Everything here is something **only the owner can do**, because it acts on a live account, spends or moves
money, or destroys records nothing in the repository can restore. The agent must not perform any of these, and
no CI step does. Source: the `## Owner-only actions` table in
`docs/superpowers/plans/community/00-execution-guide.md`, Plan B rows.

Checked means done and confirmed in the service's own console — not "the code changed".

Plan B's code lives on `community/b-free`. Until that branch is merged to `main` and deployed, the billing
webhook and the paid pages are still what production runs, so the "before" items below are still ahead of the
cutover rather than overdue.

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
- [ ] **3. Set the two production secrets** (no values in this file, in chat, or in a commit):
      ```bash
      cd worker
      npx wrangler secret put PAYPAL_CLIENT_ID
      npx wrangler secret put PAYPAL_SECRET
      ```
      **Use no `--env` flag.** The plan's draft said `--env production`; there is no `[env.production]` block in
      `worker/wrangler.toml` — the *default* configuration is production (`name = "prism-worker"`), and the only
      named environments are `localtest` and `staging`. Passing `--env production` would create a fourth,
      unreferenced environment and leave production without credentials.
- [ ] **4. Confirm the production configuration** in the default `[vars]` block of `worker/wrangler.toml`:
      `PAYPAL_ENV = "live"` and `FRONTEND_URL = "https://prismfilehero.com"`. (The plan's draft called this
      `[env.production]`; the same correction as step 3 applies.) `tests/workerFreeCore.test.ts` fails if either
      moves, or if a credential value is ever written into the file.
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
(`tests/donationEntryPoints.test.ts`, 11, and `release-artifact-check` 81), and the sandbox guard
(`tests/donationSandboxCheck.test.ts`, 11). **Not proven until steps 2 and 6 run: that these PayPal credentials
can open and capture an order. No real donation has been made.**

## Credential and provider cleanup

The paid product spoke to four third-party services. This tree no longer speaks to any of them — no shipped page
signs in, no route bills, no client source names an AI provider — but **the credentials and the accounts on the
provider side are still live**, and a deleted call is not a revoked key. These are owner dashboard actions; no
agent can do them and no repository change substitutes for them. Name each credential by its shape and location,
never by its value.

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

None of these five are things the repository can verify for you, and none of them are gated by a check that runs
here. The secret scan asserts that no credential *shape* is present in tracked files; it cannot assert that a
credential was revoked at the provider.

## What the repository already guarantees

- No shipped page signs a user in, prices anything, or calls a metering RPC
  (`tests/communityFreeSite.test.ts`, `tests/workerFreeCore.test.ts`).
- Every tool runs in the browser on the user's own bytes; the client sources name no AI provider
  (`tests/noCloudAI.test.ts`).
- The retired routes answer 404 on both the artifact and the Worker, with or without a token
  (`scripts/release-artifact-check.mjs`, `scripts/worker-routes-check.mjs`).
- Nothing in `.github/workflows/deploy.yml` holds a database, auth, or payment credential.
