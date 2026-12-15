# Plan D discovery (measured on `community/d-donations` at 39fc4c2, 2026-12-04)

Everything here was read from the files named, not from a plan note. D1–D7 reuse what is listed; a new helper
that duplicates one of these is the thing to avoid.

## Helpers (all in `worker/src/index.ts`)

| Concern | Name and signature | Note for reuse |
| :--- | :--- | :--- |
| explicit origins | `parseAllowedOrigins(value: string \| undefined): Set<string>` | exported, tested |
| preview-subdomain suffixes | `parseAllowedOriginSuffixes(value: string \| undefined): Set<string>` | exported |
| the env's origin set | `allowedOrigins(env: Env): Set<string>` (private) | reads `ALLOWED_ORIGINS` + legacy `ALLOWED_ORIGIN` |
| origin decision | `isOriginAllowed(origin: string \| null, origins: ReadonlySet<string>, suffixes: ReadonlySet<string> = new Set()): boolean` | exported |
| CORS + hardening | `corsHeaders(origin, origins, suffixes): { cors: HeadersInit; isAllowed: boolean }` | returns `Vary: Origin`, methods `GET, POST, OPTIONS`, and only echoes an allowed origin |
| security headers | `securityHeaders(): Record<string, string>` (private) | already attached inside `corsHeaders` |
| KV throttle | `allowCounter(env: Env, key: string, limit: number, ttlSeconds: number): Promise<boolean>` | **returns true when `env.KV` is unbound** (localtest), and is a conservative edge counter, not a lock |
| throttled examples | `allowActivationAttempt(env, ipAddress)`, `allowGlobalIssuance(env)` | both key off `sha256Base64Url(ip)` — hash the IP, never store it |
| bounded body | `readBoundedText(request, maxBytes): Promise<string \| null>` | checks `Content-Length` *and* counts streamed bytes, cancels the reader on overflow |
| bounded JSON | `readBoundedJson(request, maxBytes): Promise<unknown \| null>` | `null` on oversize **and** on invalid JSON, so the caller must distinguish 413 from 400 if it cares |
| client IP | `getClientIp(request: Request): string` (private) | use it for the throttle key |
| validation | `zod` is already a dependency; schemas are `.strict()` | `ActivationSchema` is the pattern to copy |

There is **no** shared JSON-response helper: every route writes
`new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors } })`.
Donation routes should follow that shape rather than invent a fourth style.

## Throttling binding

`[[kv_namespaces]] binding = "KV"` — production id `4b7542976fcb4b97ba52b08d6f92f73c`;
`[[env.staging.kv_namespaces]] binding = "KV"` id `638dafd65847402c8271625f9182d582` (created 2026-10-14, bound
as `KV` so the code is unchanged and staging cannot reach production tokens). `Env.KV: KVNamespace` is the
type the code sees.

## Environments and origins

`worker/wrangler.toml` defines the **default** configuration plus `[env.localtest]` and `[env.staging]`. There
is no `[env.production]` block: default *is* production (`name = "prism-worker"`).

| Environment | name | `ALLOWED_ORIGINS` | `ALLOWED_ORIGIN_SUFFIXES` |
| :--- | :--- | :--- | :--- |
| default (production) | `prism-worker` | `https://prismfilehero.com`, `https://www.prismfilehero.com`, `https://prismfilehero.free.nf`, `https://app.prismfilehero.free.nf`, `https://prism-file-hero.pages.dev`, `http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:5173`, `http://localhost:4173`, `https://localhost`, `http://tauri.localhost`, `tauri://localhost` | `""` — no wildcard preview trust in production |
| `localtest` | (inherits the name, no vars of its own) | — | — |
| `staging` | `prism-worker-staging` | `https://prism-file-hero-staging.pages.dev` | `prism-file-hero-staging.pages.dev` |

**Yes, `https://www.prismfilehero.com` serves the site** — it is already in the production `ALLOWED_ORIGINS`,
and `npm run check:release` asserts "site Worker owns both production custom domains". Anything D4 adds for
donations (a `FRONTEND_URL`) must therefore accept both hosts as the same site, and a donation return URL built
from a request `Origin` rather than from config would let a visitor land on `www` and be sent back to whichever
host the Worker guessed. Build return URLs from `FRONTEND_URL` only, exactly as the plan's constraints say.

**wrangler does not inherit `[vars]` into `[env.*]`.** Every new variable has to be restated in
`[env.staging.vars]` and, if the route tests need it, `[env.localtest.vars]`. AGENTS.md §1 records this and
`scripts/staging-probe.mjs` is what measures it.

## How the static site knows the Worker origin

One constant, in one file: `site/assets/features.data.js:173`

```js
var WORKER = "https://prism-worker.prismfilehero.workers.dev";
```

exposed as `PRISM.WORKER` (line 176) and read by pages as `window.PRISM.WORKER`. `scripts/build-release.mjs`
re-points exactly this line for the staging artifact, which is why the file's comment says the constant must
stay even though no shipped page calls the Worker any more (Plan B retired those callers). A donation page that
needs the Worker reads `PRISM.WORKER` — it must not hard-code an origin, or the staging artifact will donate
against production.

## Decisions mirrored from the execution ledger

The working ledger for this plan lives in `.superpowers/sdd/<plan>/progress.md`, which is git-ignored on
purpose (`.superpowers/sdd/.gitignore` holds `*`). Every decision that changed what was built — each
`Ruling:`, the gate `CORRECTION`, the donation `INCIDENT` and the deferred minors — is copied below so the
tracked record is self-sufficient: a reviewer cloning this branch can see what was decided and why without the
executor's machine. The ledger remains the running record; this section is the durable one.

Pre-flight: Task D3/D4 vs disk — the Worker has no `[env.production]` block; the *default* configuration is
production (`worker/wrangler.toml` name `prism-worker`, envs: default, `localtest`, `staging`). Ruling: D4 adds
PayPal vars to the default `[vars]` and restates them under `[env.staging.vars]` and `[env.localtest.vars]`,
because wrangler does not inherit `[vars]` into `[env.*]` — the same trap AGENTS.md §1 records. Cost if wrong:
a staging Worker with no FRONTEND_URL, failing closed at request time rather than at deploy time.

Pre-flight: Task D5 vs C2's gate — `tests/communityVisualSystem.test.ts` bans the labels Pricing/Account/Pro/
Upgrade/Sign in/Plans in the shared shell and asserts the nav drawer has ≥1 link "because Plan D adds one".
Ruling: D6 adds the donation entry point to that shell; the ban list stays (a donation is none of those words)
and the drawer count assertion stays a floor, not an equality. Cost if wrong: C2's test blocks D6 or D6 slips
past the ban list.

Pre-flight: Task D6 vs `scripts/build-release.mjs` CSP — the plan's Review Focus says the CSP must add no
PayPal script/frame/connect host. Ruling: donation calls go through the Worker (`connect-src 'self'` + the
Worker origin already listed), so the CSP string does not change; if a draft of D5 reaches for a PayPal JS SDK,
that is the defect, not a CSP gap to fill. Cost if wrong: a merchant-hosted button re-introduces a third-party
origin into the artifact's policy.

Task D3: INCIDENT (2026-12-04) — the first draft of the new donation checks in
`scripts/worker-routes-check.mjs` sent a VALID create (`{"amount":"5.00"}`) at the localtest Worker. That
Worker reads `worker/.dev.vars.localtest` (git-ignored by `*.dev.vars.*`, and on this machine it carries real
**sandbox** PayPal credentials — PAYPAL_ENV=sandbox plus an 80-char id and secret left over from the paid
product), so the request reached PayPal and answered 200 with a genuine order id and a
`www.sandbox.paypal.com` approval URL. No money moved: the order was CREATED, never captured, and PayPal
expires it. No live environment was touched; no credential was printed, logged or committed (only key names and
value lengths were read). This broke the plan's own constraint "Never call real PayPal from the route check",
and it was my new check that broke it, not an existing one.
  Fix: the route check now asserts only answers the Worker can give BEFORE it speaks to PayPal — origin 403,
body shape 400, unknown field 400, malformed order reference 400, unhandled subpath 404 — and the file says in
a comment why a valid create is never sent from here. Re-run: 37 passed, 0 failed. The sandbox order was left
to expire rather than voided, because voiding it would be a second live API call made on the owner's
credentials without instruction. Owner action possible but not required: revoke/rotate the sandbox REST
credentials in the PayPal developer dashboard if any leftover paid-product secret should stop working locally.

Task D3: Ruling: the throttle runs BEFORE body validation (a burst is counted even when every request in it is
malformed) and the key is `don:<kind>:<sha256(ip)>:<fixed window start>` with TTL 660s over a 600s window.
Cost if wrong: a spam brake a malformed flood never arms, or a sliding window that resets itself under load.

Task D3: Ruling: `allowCounter` stayed in index.ts and donationThrottle takes an injected counter, because
`tests/workerFreeCore.test.ts` asserts the helper is still in the Worker's source and a second counting
implementation is what AGENTS.md §6 forbids. Cost if wrong: two rate limiters that drift apart.

Task D3: Ruling: a capture against a PayPal order whose id is not shaped like one is 400 (client error, no
provider call), not 404 — the route exists, the argument does not. Cost if wrong: a caller cannot tell a bad id
from a missing route.

Task D4: Ruling: localtest keeps NO KV binding even though D4 Step 1 says restate the binding in every block.
The file already documents that choice and `allowCounter` returns true when the namespace is absent, which is
what lets the HTTP route tests hammer a route without tripping a throttle they are not testing; binding KV
locally would make those tests order-dependent on a 600s window. The donation throttle is instead covered with
an in-memory KV in tests/donationRoutes.test.ts, where counting IS the thing under test. Cost if wrong: a local
429 that no CI run reproduces, and a route check that starts failing on its own second run.

Task D5: Ruling: the apostrophes in the plan's state copy are written as the typographic ’ that the rest of
the site already uses ("We couldn’t confirm…", "Couldn’t start PayPal."), wording otherwise byte-for-byte the
plan's table. Cost if wrong: a reviewer comparing the page to the plan sees a different character and has to
check whether the sentence changed.

Task D5: Ruling: the page re-checks the approval link's host even though the Worker already refused a foreign
one. Two independent checks on a money redirect cost nothing; one of them being wrong is how a payer ends up on
someone else's checkout. Cost if wrong: none but a slightly longer file.

Task D5: Ruling: `history.replaceState` runs BEFORE the capture branch, exactly as the plan orders the flow, and
is wrapped in try/catch so a browser that refuses it still cannot capture twice (the flag, not the URL, is the
guard). Cost if wrong: a page that leaves `token=…` in the address bar and reads as a fresh confirmation on
refresh.

Task D5: Ruling: jsdom's `location.assign` is non-writable and non-configurable, so the tests count the
navigation jsdom reports on its virtual console and assert the page's own state (button stays disabled on a
link it will follow, re-enabled plus the failure sentence on one it will not). A real-browser check of the
redirect itself is not possible without a live PayPal, so it is deliberately not claimed.

Task D6: Ruling: the nav/footer/homepage/support donation links are `/donate` (extensionless), not the plan's
`/donate.html` — the owner's Plan-C directive makes extensionless the internal-link form because Pages 308s the
`.html` spelling, and a 308 on every "support us" click is a worse experience than a marginally unusual href.
The sitemap and the artifact still refer to the FILE donate.html (that is what ships), and the noindex +
not-in-sitemap assertions are unchanged. Cost if wrong: one extra redirect per donation click.

Task D6: Ruling: the homepage's existing support-invitation section was renamed #say-hello so #community is the
donation region the plan asks for; nothing anywhere linked to #community before (grep: no references in site/,
tests/ or scripts/), so no anchor was broken. Cost if wrong: a stale bookmark to #community lands on the top of
the page rather than the support note.

Task D6: Ruling: tests/donationEntryPoints.test.ts runs `scripts/build-release.mjs` in beforeAll instead of
skipping when deploy/ is absent. Cost if wrong: ~3s per suite run, and a silent skip that would let the whole
artifact gate pass on a tree nobody built.

Task D7: Ruling: the handoff commands drop `--env production` and the confirmation points at the default
`[vars]` block, not `[env.production]`, because no such block exists — default IS production (D0 pre-flight row).
Following the plan literally would create a fourth unreferenced environment and leave production without
credentials. Cost if wrong: exactly that, discovered only when a real visitor's donation 502s.

Task D7: Ruling: docs/staging-runbook.md was not rewritten. Plan B's Task B5 marked it a historical record;
overwriting it would destroy the paid product's evidence. A "Current staging procedure — the free product"
section was added above the history and the banner now points at it. Cost if wrong: a reader follows the stale
steps anyway — mitigated by position and by the banner naming the two current documents.

Task D7: Ruling: the probe script spells DONATION_MARKER literally instead of importing the Worker's TS module
(that import made Node reparse a typeless package on every run of a manual money step), and the drift is closed
by a test comparing the two constants. Cost if wrong: a second copy nobody checks — which is why the equality
assertion exists rather than a comment.
