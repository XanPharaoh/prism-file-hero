# Whole-branch review — findings, rulings and dispositions (Plans A+B+C+D)

Copied into the repository on 2026-12-09 from the git-ignored plan ledger
`.superpowers/sdd/D-paypal-donations/progress.md` (247 lines; the review section begins at line 147). The ledger
is scratch space: `git clean -fdx` deletes it and a clone never receives it, so without this file the branch's
one fresh-eyes review exists on exactly one laptop.

**Review as run.** One reviewer, no per-task reviewer, over `32217b7..531d58b` — 53 commits — reading
`review-core.diff` (348 KB) as its source with the 5.8 MB full package for spot-checks, both plans' Review Focus
sections verbatim, the spec and plan paths, and pointers to the `Ruling:` lines in all three ledgers.
**Verdict: with fixes.** 0 Critical · 5 Important · ~14 Minor (13 deferred) · 7 plan defects · 12 "declined to
judge" lines, of which 10 became rulings below.

**Recorded limitation:** the harness exposes no model override for the review agent, so the reviewer inherited the
session model rather than the named most-capable model the skill asks for.

---

## 1. The five Important findings — all fixed, all landed in `12e642a`

Each was verified test-first: the named test was watched RED against the unfixed tree, then GREEN, then the whole
suite re-run (105/105 files, 1148 tests).

| # | Finding | Fix and the test that carries it |
|---|---|---|
| 1 | `PAYPAL_ENV` **failed open to live**: an inverted justifying comment, and a divergent second copy of the rule in the probe. The unset case actually made one live token request | `mode()` accepts only the exact strings. `tests/paypalOrdersClient.test.ts` *"an unset or malformed PAYPAL_ENV makes no request at all"*, re-pinned in `tests/donationSandboxCheck.test.ts`; the probe's `apiHost` now uses the same rule |
| 2 | A lost KV binding silently un-counted every throttle while the suite stayed green — the guard only asserted `>= 1` binding | `tests/workerFreeCore.test.ts` pins the production and staging namespaces by id and pins localtest as unbound. Teeth: deleting the production block now fails with *"production lost its KV binding"* |
| 3 | The PayPal return/cancel URLs were the last `.html` URLs in the product, against this branch's own 308 ruling | exact-body and trailing-slash tests in `tests/paypalOrdersClient.test.ts`; the probe script's URLs moved with them |
| 4 | `/donate` — the one page this branch added with a form, a radio group, a tinted checked state and a disabled button — sat **outside** the branch's own contrast/overflow acceptance gate | `tests/e2e/community-redesign.mjs` PAGES includes it, 98 → 106 checks, all passing, with `legend` added to the measured text selectors; lowest measured pair 4.98:1 |
| 5 | The no-Origin branch of the CORS gate was untested, so a reader could "fix" it into a 403 and break PayPal's own return navigation | `tests/donationRoutes.test.ts` pins refuse-for-body and still-counted; teeth proved by removing `&& origin !== null` (the test then fails 403 ≠ 400) |

A sixth line is not a code finding but belongs in the record: the audit trail had quoted stale measurements (the
C1 approval date, client 20 → 22, routes 17 → 18, sandbox 10 → 11, visual system 17 → 16, whole tree
104/1134 → 105/1148, acceptance 98 → 106). All were re-measured from runs rather than copied from notes.

---

## 2. Rulings — the reviewer declined to judge these, so they were decided here

The spec is the argument, the code is the evidence, and the cost column is what a wrong call actually buys.

| Ruling | Why it stands | Cost if wrong |
|---|---|---|
| Unsalted `SHA-256(ip)` inside a 660-second KV key is effectively the IP — the IPv4 space brute-forces in seconds | the scheme predates this branch (`worker/src/index.ts` already hashed IPs for activation) and Plan D3 specified it, so the comment was corrected in `donationThrottle.ts` instead of the scheme being changed mid-plan. A per-deploy salt or HMAC remains an owner option | a KV dump exposes donation request volumes per IP for ten minutes |
| A caller with no Origin and a valid preset can open a $3–$10 order | the money credits the project, order ids are not enumerable, capture needs the payer's approval, and the window caps 10 creates / 5 captures per order per 10 minutes; blocking it breaks PayPal's own return navigation | quota-free donation spam against the project's own account |
| `captureStatusOf` refuses a multi-capture order | unreachable for a single purchase unit and errs toward refusing | none material |
| A payer editing the amount upward on PayPal's page | the re-read requires a preset value, so the capture is refused rather than a larger charge taken; already tested | none material |
| `script-src 'unsafe-eval'` stays | the vendored Tesseract worker calls `new Function` and `wasm-unsafe-eval` does not cover it; measured and documented at `scripts/build-release.mjs:40-43`, and this branch *narrowed* the CSP rather than widening it | a wider script surface than ideal |
| `connect-src https://*.cloudflare.com` breadth, and PostHog in the CSP | both predate Plan D and neither is a PayPal surface | owner decision, alongside the analytics question |
| No `<noscript>` fallback for the JS-mounted nav/footer | pre-existing architecture; `donate.html` states its button in noscript text | a visitor with scripting off sees no nav |
| `www.prismfilehero.com` is returned to the apex by `FRONTEND_URL` | deliberate per D0 ("nothing request-derived") and correct for one site identity | none |
| Paid-product leftovers in the operator's git-ignored `worker/.dev.vars.localtest` (`PAYPAL_WEBHOOK_ID`, `PAYPAL_PLAN_*`) | not repository state, and it is the owner's secret file: flagged for **optional owner rotation**, not deleted | a stale webhook id sitting in a local file |

---

## 3. The 13 deferred minors — disposition, re-read 2026-12-09

Minors were deliberately kept out of the fix pass; the owner decides about polish. Twelve of the thirteen are
closed by a commit on this branch; the one left is open by choice and is listed as such below. One of the twelve
closed itself: the `donationEntryPoints.test.ts` hook is the deferred minor that made the first full gate on this
branch fail on 2026-12-09, so it was fixed rather than re-deferred.

### Closed by a commit on this branch

| Minor | Closed by | Proof on disk |
|---|---|---|
| `.home-cta` had no `:disabled` affordance, so Donate looked live while dead | `5c36457` | `tests/communityVisualSystem.test.ts:390-407` — opacity `< 1`, `cursor: not-allowed`, and the rule declares no colour/background/border paint at all |
| Blocked `location.assign` left the button disabled forever with no recovery | `0c8da81` + `3c2e89e` | `site/assets/donate.js:96-104` (the 8-second recovery) and `:143-158` (`pagehide` / `pageshow`) |
| `worker/src/index.ts` logged the whole caught error object | `6e79a1c` | the uncaught branch logs `error instanceof Error ? error.name : 'non-Error'`, pinned in `tests/workerFreeCore.test.ts` |
| No byte-compare of the committed feature pages | `ee29805` | `tests/generatedFeaturePages.test.ts`, de-ambient-ed by `b8255fa` |
| Dead AI-family / desktop / android vocabulary in the generator | `1753d77` + `e1aaeee` | `grep -iE 'ai labs\|desktop\|android' site/tools/generate-features.mjs` → empty |
| Four superseded plan drafts one `git add -A` away from a competing copy | `12e642a` then `82dc378` | 0 tracked at HEAD; both commits still reachable, no history rewrite |
| `generate-sitemap.mjs` stamped `<lastmod>` with the day it ran, so any regeneration diffed a committed file | `f063749` | the generator emits `<loc>` only; `tests/seoMetadata.test.ts` "regenerating the sitemap changes nothing" compares bytes |
| A true-404 probe for only one of the seven retired feature slugs | `a1f876e` | `scripts/retired-feature-slugs.mjs` is the one list; `release-artifact-check` probes all seven (89 checks, up from 81) |
| The route-order assertion passed **vacuously** (`-1 < n`) if the donation routes were ever deleted | `a1f876e` | presence is asserted before ordering; measured: with the literals stripped the old expression still reported true, the new one reports false |
| `docs/staging-runbook.md` put the current procedure under the banner that replaced it | `2e64c70` | the free-product section leads the file; the historical banner now sits above the material it covers |
| Nothing said about a payer who approved and never came back | `54632e4` | `docs/community-cutover-owner-actions.md`: no webhook, capture is the returning browser's POST, PayPal's activity export is the only record |
| `tests/donationEntryPoints.test.ts` runs `build-release.mjs` in `beforeAll`, so `npm test` rebuilds `./deploy/` as a side effect | `f237b24` | the rebuild stays — it is what stops the artifact checks reading an assumed `deploy/` — but the hook now names its own 60 s budget. Measured under a deliberately hostile `--hookTimeout=100`: before the fix the file dies with `Hook timed out in 10000ms` and reports 7 passed / 4 skipped (the artifact checks never ran); after it, 11 passed under the same budget. Assembly itself measures ~1 s warm |

### Open, and accepted as such

| Minor | State today |
|---|---|
| `site/assets/donate.js` allowlists **both** PayPal hosts regardless of the deployed mode, so the client-side second check cannot catch a staging Worker on live credentials | open. The Worker is the authority and does catch it; the client check is defence in depth. Left deliberately |

---

## 4. Re-verify

```bash
# the ledger this file was copied from (git-ignored; may be gone)
sed -n '147,247p' .superpowers/sdd/D-paypal-donations/progress.md

# the five Important findings' tests
npx vitest run tests/paypalOrdersClient.test.ts tests/workerFreeCore.test.ts \
  tests/donationRoutes.test.ts tests/donationSandboxCheck.test.ts

# the browser gate that /donate was missing from
env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u all_proxy -u ALL_PROXY \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 node tests/e2e/community-redesign.mjs

# the minors' proof lines
grep -n 'nav-pill' site/assets/site.css
grep -niE 'ai labs|desktop|android' site/tools/generate-features.mjs   # expect empty
git log --oneline --format='%h %s' | grep -E '5c36457|0c8da81|ee29805|6e79a1c|1753d77|629bb6b'
```

What this file does **not** carry: the per-task ledgers' task-completion lines, and anything about live PayPal,
iPhone Safari or the production schema migration — all three remain unproven and are listed in
`docs/community-cutover-owner-actions.md`.
