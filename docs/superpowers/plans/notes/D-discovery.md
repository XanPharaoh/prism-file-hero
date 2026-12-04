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
