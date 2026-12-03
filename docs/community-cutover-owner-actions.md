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

## Later plans, for completeness

The guide lists owner-only rows for Plan C (approve the mockups in writing before Task 2; submit the new sitemap
in Google Search Console after shipping) and Plan D (confirm the PayPal REST app is a **Business** app with
standard checkout enabled, in live and sandbox; then set the live bindings and secrets, deploy, and make one real
$3 donation and record what PayPal shows). They are not due in Plan B.

## What the repository already guarantees

- No shipped page signs a user in, prices anything, or calls a metering RPC
  (`tests/communityFreeSite.test.ts`, `tests/workerFreeCore.test.ts`).
- Every tool runs in the browser on the user's own bytes; the client sources name no AI provider
  (`tests/noCloudAI.test.ts`).
- The retired routes answer 404 on both the artifact and the Worker, with or without a token
  (`scripts/release-artifact-check.mjs`, `scripts/worker-routes-check.mjs`).
- Nothing in `.github/workflows/deploy.yml` holds a database, auth, or payment credential.
