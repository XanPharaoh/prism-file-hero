# AGENTS.md — Repository Engineering Protocol

## 1. Authoritative sources of truth

| Concern | The one place it lives | What enforces it |
| :--- | :--- | :--- |
| Tool catalogue and what each tool actually does | `src/registry/toolRegistry.ts` | `npm test` — `tests/toolRegistry.test.ts` and `tests/noCloudAI.test.ts` (33 handlers, none needing a sign-in, none reaching a provider) |
| Database schema | `supabase/migrations/` — immutable history, changed only by a **forward** migration | `tests/communitySchemaRetirement.test.ts` (always) and `node scripts/schema-retirement-probe.mjs` (fresh install, upgrade in place, dump/restore) |
| What ships | `npm run release:build` (production) / `release:build:staging` assemble `./deploy` | `npm run check:release` boots the artifact in a Pages runtime against a real Worker — and no database |
| Retired paths and where they redirect to | the one `REDIRECTS` table in `scripts/build-release.mjs` | `tests/communityFreeSite.test.ts` and the artifact section of `scripts/release-artifact-check.mjs` |
| Environment bindings | `worker/wrangler.toml` — every environment restates its own `vars`, because wrangler does **not** inherit `[vars]` into `[env.*]` | `npm run check:worker`, `node scripts/staging-probe.mjs` |

The product is free. There is no plan table, no entitlement RPC, no meter, and no payment record:
`supabase/migrations/20261203000010_retire_billing_and_usage.sql` drops the ledger that held them, and nothing
may bring one — or a second one — back. Money moves in one direction only, through a donation (Plan D): a
PayPal order with no user state behind it and no access gated by it.

Applying that migration to production is the owner's action, after a verified backup. No CI step, npm script,
or agent run applies a migration anywhere.

`supabase/legacy/` is not a migration directory and `supabase db push` never applies it. Files there
are dead features' specifications kept on purpose — read the header before using one.

## 2. Mandatory verification gates

Run, in this order, before committing anything that touches schema, Worker, site, or UI:

1. `npx tsc --noEmit` and `npm run typecheck --prefix worker`
2. `npm test` (vitest)
3. `node scripts/schema-retirement-probe.mjs` — when `supabase/migrations/` changed. It runs throwaway
   `postgres:17-alpine` containers, needs docker, and exits 2 rather than reporting a pass it could not
   measure. It never connects to the project database.
4. `npm run check:worker` — needs the localtest Worker: `cd worker && npx wrangler dev --env localtest --port 8788`
5. `npm run check:site-guard && npm run check:asset-integrity && npm run check:secrets`
6. `npm run release:build && npm run check:release` — needs the default-env Worker on :8787 (`npm run dev --prefix worker`)
7. Staging work: `npm run release:build:staging && PRISM_ARTIFACT_ENV=staging npm run check:release`,
   then `node scripts/staging-probe.mjs` against the deployed staging URLs

No local stack is needed for any of it: `supabase start`, `scripts/local-jwks.mjs`, and `npm run tokens:local`
are gone, along with the gates that required them (Task B5). If a script tells you to start one of those, that
script is the bug.

When two `wrangler dev` environments run at once, start `--env localtest` **before** the default one: both bind
the miniflare inspector at `127.0.0.1:9229`, and the second dies with `Address already in use` plus an esbuild
deadlock dump that looks like a code error.

## 3. THE GOLDEN RULE: no ghost claims

Nothing may be recorded as done — in a commit message, a changelog, `docs/audit/`, or a report to the
user — that has not been verified to exist on disk and to pass the gate that proves it works.

1. **READ** the file from disk. 2. **EDIT**. 3. **VERIFY** by re-reading or running the check.
4. **DOCUMENT** only after step 3 passes.

## 4. Anti-hallucination checks before claiming completion

- Did I actually write this, or did I plan to?
- If I grep for the new symbol right now, does it return a result?
- Did the gate that would catch this class of bug actually run, and what was its pass count?
- Is every claim about an environment backed by a probe of that environment (never by reading config
  and assuming)?

If any answer is "no" or "unsure", stop and do the missing work. A check that was never run is not a
pass.

## 5. Error recovery

If a claim turns out to be wrong (documented but not on disk, "fixed" but the gate still fails):

1. Halt new feature work. 2. Read the real state from disk. 3. Fix the real state. 4. Verify.
5. Correct the record in `docs/audit/baseline.md` with a dated entry saying what was wrong, what was
measured, and what the corrected result is.

## 6. Strict prohibitions

- Do not summarize a change where the reader needs the code, and do not present a plan as a result.
- Do not assume file state from an earlier context window; read it fresh.
- Do not add a second copy of a schema or a tool list "for convenience", and do not reinstate a plan,
  quota, or entitlement table — the registry tests and the schema-retirement probe are what keep the lists
  equal, and a second copy is a list nobody checks.
- Do not put secrets in tracked files: `worker/.dev.vars*`, `.env.*`, `evidence/**/*token*` are
  ignored for that reason; neither are credentials to be pasted into chat, commits, or logs.
- Do not mutate production resources, push code, or deploy without an explicit, scoped instruction.
  The production deploy is `.github/workflows/deploy.yml` running on push to `main`.
- Do not delete an untracked directory to free disk space without asking: 6 GB of ignored build
  output is not recoverable from git.
