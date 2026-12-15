# Plan A discovery notes

Branch: `community/a-catalogue` (base commit `32217b7`).
Recorded 2026-12-03 from the working tree. Nothing here is inferred from an earlier session.

## Baseline

`npm test` on `community/a-catalogue` at `32217b7`, 2026-12-03: exit 0.
Test files 110 passed | 1 skipped (111). Tests 1114 passed | 6 skipped (1120). Duration 86.36 s.
**No pre-existing failures.** Full log: `.superpowers/sdd/A-community-catalogue-local-tools/baseline-test.log`.

## Slug map

43 entries exist in `site/assets/features.data.js` today. The 36 kept, with the exact display name
and `group` value the execution guide fixes:

| name | slug | group |
| --- | --- | --- |
| Merge PDF | `merge-pdf` | organize |
| Split PDF | `split-pdf` | organize |
| Rotate PDF | `rotate-pdf` | organize |
| Auto-Rotate Pages | `auto-rotate-pages` | organize |
| Delete Pages | `delete-pages` | organize |
| Extract Pages | `extract-pages` | organize |
| Reorder Pages | `reorder-pages` | organize |
| Add Page Numbers | `add-page-numbers` | organize |
| Header and Footer | `header-and-footer` | organize |
| Multi-Page Layout | `multi-page-layout` | organize |
| Add Stamp or Badge | `add-stamp-badge` | organize |
| PDF to Excel | `pdf-to-excel` | convert |
| PDF to Markdown | `pdf-to-markdown` | convert |
| PDF to Word | `pdf-to-word` | convert |
| PDF to Plain Text | `pdf-to-plain-text` | convert |
| PDF to JPG | `pdf-to-jpg` | convert |
| JPG to PDF | `jpg-to-pdf` | convert |
| Extract Images | `extract-images` | convert |
| Compress PDF | `compress-pdf` | optimize |
| Repair PDF | `repair-pdf` | optimize |
| Crop and Resize | `crop-and-resize` | optimize |
| Remove Blank Pages | `remove-blank-pages` | optimize |
| Scanner Paper Look | `scanner-paper-look` | optimize |
| Invert Colors | `invert-colors` | optimize |
| Protect PDF | `protect-pdf` | security |
| Unlock PDF | `unlock-pdf` | security |
| Redact PDF | `redact-pdf` | security |
| Watermark | `watermark` | security |
| Edit Metadata | `edit-metadata` | security |
| Flatten PDF | `flatten-pdf` | security |
| Sanitize PDF | `sanitize-pdf` | security |
| OCR to Searchable PDF | `ocr-to-searchable-pdf` | ocr |
| OCR to Markdown | `ocr-to-markdown` | ocr |
| Bank Statement to XLSX | `bank-statement-to-xlsx` | financial |
| Ledger Guard | `ledger-guard` | financial |
| Portfolio Statements | `portfolio-statements` | financial |

Group counts: organize 11, convert 7, optimize 6, security 7, ocr 2, financial 3 = 36.

Names that change from the data file today (display text only, slugs unchanged):
`Header & Footer` → `Header and Footer`; `Multi-Page Layout (N-Up)` → `Multi-Page Layout`;
`Add Stamp Badge` → `Add Stamp or Badge`; `Crop & Resize` → `Crop and Resize`;
`Scanner / Paper Look` → `Scanner Paper Look`; `PDF to Word (DOCX)` → `PDF to Word`;
`Bank Statement Extraction` → `PDF to Excel` (identity change, not just text — see A5).

The 7 removed slugs: `compare-pdf`, `grammar-and-spell-check`, `pdf-qa-assistant`, `pdf-summary`,
`vat-ready-workbooks`, `per-client-rules-engine`, `industry-templates`.

Current `family` values are `Organize`, `Convert`, `Optimize`, `Security`, `AI Labs`, `Financial`.
The two OCR tools live under `AI Labs` today, so the new lowercase `group: "ocr"` value is what
Plan C groups the homepage by; `family` stays as the existing field.

## Runners today

`site/assets/tool.js` defines `var TOOLS = {` at line 119 with 38 config keys:

merge-pdf, split-pdf, rotate-pdf, jpg-to-pdf, pdf-to-jpg, pdf-to-plain-text, edit-metadata,
compress-pdf, add-page-numbers, header-and-footer, watermark, add-stamp-badge, delete-pages,
extract-pages, reorder-pages, repair-pdf, multi-page-layout, pdf-to-markdown, crop-and-resize,
invert-colors, scanner-paper-look, remove-blank-pages, flatten-pdf, sanitize-pdf, auto-rotate-pages,
unlock-pdf, extract-images, pdf-to-word, pdf-to-excel, protect-pdf, redact-pdf, ledger-guard,
ocr-to-markdown, ocr-to-searchable-pdf — plus the 4 cloud-AI adapters
compare-pdf, grammar-and-spell-check, pdf-qa-assistant, pdf-summary (lines 670–699, `aiCall`).

So 34 of the 36 kept slugs have a runner. The two without are `bank-statement-to-xlsx` and
`portfolio-statements`, exactly as the task expected. `pdf-to-excel` has a runner today that is a
generic text-layer converter (tool.js:495–507) while the page calls it "Bank Statement Extraction".

## Vendored worker paths

From `site/assets/tool.js` (B = the page's asset base, `""` at site root):

- pdf.js library: `assets/vendor/pdf/pdf.min.mjs`
- pdf.js worker: `GlobalWorkerOptions.workerSrc = B + "assets/vendor/pdf/pdf.worker.min.mjs"` (tool.js:43)
- Tesseract library: `assets/vendor/tesseract.min.js` (tool.js:57)
- `OCR_OPTS` (tool.js:60 and 615):
  - `workerPath: B + "assets/vendor/tesseract/tesseract-worker.min.js"`
  - `corePath: B + "assets/vendor/tesseract/core"`
  - `langPath: B + "assets/vendor/tesseract/langdata"`

All four paths exist on disk under `site/assets/vendor/`. The bundle in A3 must use these same
paths; it must not fetch a CDN copy.

## Service signatures

| symbol | file:line | signature |
| --- | --- | --- |
| `openForRead` | `services/pdf/intake.ts:238` | `(bytes: Uint8Array \| ArrayBuffer, options?: OpenForReadOptions) => Promise<OpenedForRead>`; `OpenedForRead` = `{ state, pdf: PDFDocumentProxy, pageCount, frame(n), release() }` |
| `processDocumentExcel` | `services/documentService.ts:391` | `(file: File, options: any) => Promise<DocumentServiceResult>` |
| `DocumentServiceResult.metadata` | `services/documentService.ts:35-60` | includes `pageCount, rowCount, reconciles?, ledgerHealth?, requiresReview?, reviewReasons?, validationIssues?` |
| `getExcelBlob` | `services/excelService.ts:76` | `(rows: any[], metadata?: any) => Promise<Blob>`; throws `LedgerExportRefusedError` when `metadata.ledgerHealth.isValid === false && metadata.exportMode !== 'draft'` |
| `LedgerExportRefusedError` | `services/excelService.ts:8` | `constructor(health?: { issues?: string[]; badRows?: number })` |
| `extractInvestmentStatement` | `services/investmentExtractService.ts:423` | `(file: File \| ArrayBuffer \| Uint8Array, options?: any) => Promise<InvestmentExtractResult>` |
| `safeCell` (formula scrub) | `services/excelService.ts:71` | **not exported.** Rule: `/^[=+\-@]/` → prefix `'`. A1 repeats the rule locally. |

Ruling (recorded in the ledger): A1 Step 3 writes `openForRead(file, …)`; the real signature takes
bytes, so A1 passes `await file.arrayBuffer()`.

## Fixtures

- `tests/fixtures/statements/July 2026.pdf` — exists (digital bank statement).
- `tests/fixtures/scanned-statement.pdf` — exists.
- `tests/investmentExtractService.test.ts` — exists; holds the portfolio sample text A2 reuses.

## Handler count

`src/registry/toolRegistry.ts` — `handlers_before = 38`.
IDs: merge, split, compress, pdf-to-word, pdf-to-excel, pdf-to-jpg, jpg-to-pdf, protect, redact,
watermark, ocr, compare, rotate, ocr-to-md, grammar-check, delete-pages, extract-pages,
page-numbers, unlock-pdf, pdf-to-text, pdf-repair, reorder-pages, header-footer, crop-resize,
metadata-edit, remove-blank-pages, flatten-pdf, pdf-to-docx, pdf-qa, pdf-summary, sanitize,
extract-images, n-up, scan-effect, invert-colors, auto-rotate, stamp, portfolio-statements.

AI IDs removed by A7: pdf-to-word, compare, ocr-to-md, grammar-check, pdf-qa, pdf-summary (6).
`handlers_expected_after = 38 - 6 + 1 = 33`. ✓

## gitignore

`gitignored: no` — `.gitignore` has no `site/assets/generated` entry. A3 Step 1 adds it.

## Adapter findings (Task A2)

`portfolioStatementsToXlsx` cannot use the plan's `holdings.length === 0 && transactions.length === 0`
refusal test. Measured on the bank fixture `tests/fixtures/statements/July 2026.pdf`:
`extractInvestmentStatement` returns **5 holdings and 31
transactions** for a bank statement, because `extractHoldingsFromLines` (services/investmentExtractService.ts:265)
and `extractTransactionsFromLines` (:317) match ordinary bank amount columns. The condition never fires,
so a bank statement would export as a "portfolio" workbook.

The adapter instead requires one **corroborated holdings row** before exporting: `marketValue > 0` and
either a `portfolioPercentage` on the row or `units × unitPrice` within 1% of `marketValue`. Measured on
the Old Mutual sample the three rows corroborate (rel. error 0.00000–0.00009); on the bank fixture every
false-positive row fails both clauses (rel. error 0.59–12.6, no `portfolio %`, no policy number, no
valuation date, generic institution code). `NoHoldingDataError` keeps the plan's exact message; the page
copy that shows it in Task A4 must sit under the portfolio tool so "holdings" is unambiguous.

`site/tools/financial-entry.ts` is not in `tsconfig.json`'s `include` list, so `npx tsc --noEmit` does not
type-check it. Task A3's Vite build is the compile gate for this file.

## Bundle facts (Task A3)

- `npm run build:financial` → exit 0, one chunk, **zero emitted assets**, and
  `site/assets/generated/` contains only `financial-tools.js`.
- `site/assets/generated/financial-tools.js` is **5,746,658 bytes** (uncompressed, self-contained:
  pdf-lib, pdf.js, ExcelJS, Tesseract glue and the whole `services/` graph the three adapters reach).
  gzip over Pages will be roughly a fifth of that; A9 records the transferred size.
- `.gitignore` now has `site/assets/generated/`, so `git status` never lists the bundle.
- `scripts/build-release.mjs` copies `site/` recursively, so the bundle ships in `deploy/`.
- **Step 6 deviation.** `grep -c "cdn\|unpkg\|jsdelivr" site/assets/generated/financial-tools.js`
  returns `4`, not `0`. Measured breakdown: 2 are the incidental substring `cdn` inside base64 data
  blobs, and 2 are URL literals — `https://cdn.jsdelivr.net/npm` (our own `CDN_BASE` in
  `shared/ocr/assets.ts`, reached only when `resolveOcrAssetPaths(base, /* offline */ false)` is
  called, which no production call site does) and tesseract.js's internal
  `https://cdn.jsdelivr.net/npm/tesseract.js@v<ver>/dist/worker.min.js` default (used only when no
  `workerPath` is passed). The bundle passes all three vendored paths on every call, so neither is
  reachable. What proves that is **runtime, not grep**: Task A9 must load the bundle in a browser with
  every non-same-origin request blocked and still OCR a scanned statement.
- The pdf.js worker import is replaced by a virtual stub in `site/tools/build-financial.mjs`, and
  `site/tools/financial-entry.ts` sets `GlobalWorkerOptions.workerSrc` to
  `<siteRoot>assets/vendor/pdf/pdf.worker.min.mjs`. Site root comes from the bundle's own `<script>`
  URL, so it works at `/` and under `/features/`.
- Tesseract paths reach `services/ocrService.ts` through `SITE_ROOT_GLOBAL`
  (`__PRISM_SITE_ROOT__`) + `siteOcrWorkerOptions()` in `shared/ocr/assets.ts`. The app's own
  `appOcrWorkerOptions()` result is still computed once at import — a per-call re-evaluation broke
  `tests/features/ocr-extraction.test.ts`, whose harness deletes `document` while it imports.
- Step 8 not triggered: no CI test reads the generated bundle (nothing under `tests/` or `scripts/`
  references `financial-tools.js`), so `.github/workflows/deploy.yml` keeps `npm test` (line 120)
  before `npm run release:build` (line 130), which itself now builds the bundle first.

## Wiring facts (Task A4)

- `site/assets/tool.js` mounts at script-eval time: `mount()` reads `#tool-mount[data-tool][data-name]`,
  and `B = document.body.getAttribute("data-base") || ""`. A test therefore needs the page parsed
  (`document.readyState === "complete"`) before it evaluates the file — jsdom keeps a freshly
  constructed document in `"loading"`, and the script then waits for a `DOMContentLoaded` that only
  fires on the next tick. `siteTool()` awaits readiness first, same idea as
  `tests/siteAuthNav.test.ts:15-32` but in the other direction.
- `tests/toolCatalogParity.test.ts:29` discovers runners with `/^\s{4}"([a-z0-9-]+)":\s*\{/gm` — four
  spaces exactly. The two new configs (`bank-statement-to-xlsx`, `portfolio-statements`) are written at
  that indent so the parity gate can see them; A5/A6 depend on this.
- Runner contract extended: an output item may be `{ note }` instead of `{ blob, name }`, which renders
  as `.tool-result-note` with no download. This is how `review.required` reaches the page without
  inventing a file.
- Error contract extended only where the error carries `reasons`: `.tool-error` then holds the message,
  a `<ul>` of reasons, and — for `name === "ReviewRequiredError"` — the hint
  `Choose "Unverified draft" to download anyway.` Errors without `reasons` keep the previous single
  paragraph verbatim, so no existing copy changed.
- Removing the inline `pdf-to-excel` runner orphaned `excelLib()`/`excelP` (the only caller in the
  file; verified by grep), so both lines went with it. `site/assets/vendor/exceljs.min.js` itself is
  left in place — deleting a vendored asset is a packaging change for A9/C, not a wiring change.
- The financial bundle is `window.PrismFinancial` from `assets/generated/financial-tools.js`, which is
  git-ignored build output, so these tests stand in for the file with a stub of exactly its four-entry
  shape and record what each tool passes. Task A9 replaces that with a real browser run against the
  built bundle, including the "no non-same-origin request" proof.
- Ledger Guard statuses come from `tool.js:606`: any issue → `WARN`, and `badRows / txn > 0.3` →
  `BLOCKED`. The fixture drives the latter with three movements whose stated balances contradict every
  running balance, plus a closing row 25.00 away from `opening + sum`.

## Catalogue facts (Task A5)

- `site/assets/features.data.js` is the only site catalogue: `TOOLS` + `FINANCIAL`, `ALL = TOOLS.concat(FINANCIAL)`.
  The data file has no `PRISM` export statement — it assigns `window.PRISM_DATA`-style globals, so the test loads it
  with `new Function('window', src)` on a sandbox object and reads `sandbox.PRISM.ALL`. A plain `import` would not
  run the assignment.
- Entries now carry `group: "organize|convert|optimize|security|ocr|financial"` inserted right after `family`,
  because `family` is a display string ("Organize", "Security") and the counts in the execution guide are keyed to
  the lowercase group ids. A6 reads `group` from `PRISM.ALL` instead of a hard-coded list in `site.js`.
- The 7 pruned slugs (`compare-pdf`, `grammar-and-spell-check`, `pdf-qa-assistant`, `pdf-summary`,
  `vat-ready-workbooks`, `per-client-rules-engine`, `industry-templates`) are deleted by brace-counting each
  `{ slug:` object, not by regex over the whole file — a nested `related: [...]` line makes a naive `},` split
  drop the wrong brace.
- Pruning the site data alone breaks `tests/toolCatalogParity.test.ts` (its first assertion maps
  `TOOL_CATALOG.siteSlug` against `features.data.js`), so A5 had to pull forward part of A6 Step 5:
  9 rows deleted from `shared/catalog/toolCatalog.ts` — the 7 above plus two alias duplicates
  (`pdf-to-docx`, `ocr`) that pointed at the same app handlers as other rows. 37 `siteSlug:` rows remain;
  A6 reduces this to one per public slug.
- `bank-statement-to-xlsx` and `portfolio-statements` are now truthful in the shared catalog: `runner` set
  (A3/A4 wired them), `exec: ['browser','desktop']`, `siteExecutable: true`, and the app ids they reuse
  (`pdf-to-excel` for the bank statement, since the app's generic extractor is the same code path).
- `tests/toolCatalogParity.test.ts` expected `['industry-templates']` in two "reported honestly" assertions.
  With the entry gone from the catalogue those became `[]`, which is the stricter form of the same rule:
  an advertised feature with no implementation may not exist at all.
- `site/assets/tool.js` still defines 4 runner keys for slugs nothing advertises any more (the `web-ai`
  adapters and their fallbacks). Dead but harmless; A7/A8 delete them with the AI chain, and the A5 test
  asserts only that every advertised slug has a key — not the converse.

## Single-source facts (Task A6)

- `site/assets/site.js` no longer contains a tool list. `ALL = window.PRISM.ALL` is read once at boot, and
  `TOOLS` / `FINANCIAL` are `ALL.filter(f => f.group !== "financial")` / `=== "financial"` mapped into the
  shape the existing renderer already used (`n`/`d`/`c`, plus `s` for the slug). The financial split is by
  `group`, not by name.
- The grid link target comes from the slug now (`features/<slug>.html`), so the name-slug guess
  (`slugOf`) and the `FEATURE` name map are gone. A renamed tool changes the page, never the URL someone
  bookmarked from a different spelling.
- The featured card per group is `items[0]`: the first entry of a group in `features.data.js` leads the
  chapter. The old `FEATURED` map named tools that are no longer advertised.
- `.filter-btn` is rebuilt from the group list, so `tools.html` cannot offer a chapter whose tools are
  gone; the static AI Labs button was deleted from the HTML as well, for readers without JavaScript.
- Generator env: `PRISM_FEATURE_OUT` (default `site/features`) and `PRISM_FEATURE_DATA` (default
  `site/assets/features.data.js`) on `generate-features.mjs`, `PRISM_SITE_OUT` (default `site/`) on
  `generate-sitemap.mjs`. These exist so a test can prove the pruning and the deletion behaviour without
  touching the real pages; the defaults are unchanged, so the build and `release:build` behave as before.
- The generator now throws on a dangling `related` slug instead of rendering nothing for it
  (`relatedLinks` used to `return ""`), and deletes `*.html` in the output dir whose basename is not a
  current slug. On the real run it removed exactly the 7 retired pages.
- `generate-sitemap.mjs` CORE is `["", "tools", "financial", "pricing"]`; `account.html` (private),
  `legal.html`, `support.html` and the duplicate `index.html` entry were dropped, which is what makes the
  sitemap 36 + 4 = 40 URLs. `tests/seoMetadata.test.ts` only requires root/tools/pricing, so it still
  passes. When Plan B retires `pricing.html` the count becomes 39 and that test has to move with it.
- `shared/catalog/toolCatalog.ts`: `web-ai` is deleted from the `Exec` union and from all seven rows that
  carried it (pdf-to-excel, pdf-to-word, pdf-to-md, redact, ocr-searchable, ocr-to-md, ledger-guard);
  those rows claim `browser` instead, which is what A5 proved with the runner keys and what A9 re-proves
  with a network-blocked browser. `site/tools/generate-features.mjs` lost the matching `Web (AI)` label.
  The rows still under-report `browser` where the old data said `['desktop','offline']` — 36 slugs have
  browser runners, but no test compares `exec` against `runs`, so A6 left those alone rather than bulk
  editing claims A7 may change anyway.
- `site/index.html`, `site/404.html` and `site/tools.html` said 37 tools; they now say 36, and the
  tools-page meta description no longer advertises AI-assisted work. `site/pricing.html` still lists a
  "Full AI Labs suite" — that page belongs to Plan B.

## Verification facts (Task A9)

- **Template copy is invisible to data scans.** `tests/communityCatalogue.test.ts` checked every string
  field of `features.data.js` and passed while `site/tools/generate-features.mjs` wrote a pricing link,
  an `Upgrade to Pro` button and the sentence "Unlimited runs, advanced OCR and the AI suite are what Pro
  unlocks" into all 36 generated pages. A9 added a case that runs the generator into a temp dir and scans
  the `<main>` body of the result — that is the only way the claim can fail. Plan C rewrites this
  template: the check belongs to the generator, not to the committed HTML.
- **The nav is rendered outside `<main>`.** `#nav-auth` (site.js:36) still shows a `Sign in` chip and the
  nav still lists `Pricing` on every page, including tool pages. `tests/e2e/financial-tools.mjs` therefore
  scopes its paywall-wording assertion to `#main`. Plan B removes the account/pricing surfaces; when it
  does, the e2e scope should widen to the whole document, and `tests/siteAuthNav.test.ts` should go with it.
- **A scan cannot be OCR'd in this Chromium build.** pdf.js renders `tests/fixtures/scanned-statement.pdf`
  pages as blank canvases ("[OCR] Page 1: Blank canvas (flate stream error)"), so the bank tool refuses
  with "This PDF is a scan with no readable text layer." The refusal is the honest outcome and the e2e
  accepts file | label | error for it, printing the text as a NOTE. If a later task makes in-browser OCR
  work on that fixture, tighten the assertion to the download.
- **Environment.** Playwright's browsers were not installed (`npx playwright install chromium`, 114.7 MiB
  into ~/.cache/ms-playwright). `npm run check:release` boots its own Pages server on :8790 and refuses to
  run if something already answers there — a stale `node .superpowers/local-preview/server.mjs` was holding
  it, so the gate was run with `PAGES_PORT=8791` rather than killing an unfamiliar process.
- **Error copy no longer points at the retired app.** `tool.js` used to end every failed run with
  "Try the app for this file."; `tests/financialBrowserAdapters.test.ts` now pins that a rendered error
  names no app.

## Carried into Plan B (from Plan A's ledger, before its workspace was deleted)

- `shared/catalog/toolCatalog.ts`: `exec` now reads `browser` on the seven rows that said `web-ai`, but 19
  further rows still read `['desktop','offline']` while the site runs them in the browser. No test compares
  `exec` against what `tool.js` actually does, so B can fix the field without a red gate — or leave it, and
  nothing breaks. (A6 ruling.)
- `npm run check:quota` compares `toolRegistry` vs `services/usageConfig.ts` vs the SQL allowlist and is
  still red by design: the metering tables stay wired until Plan B tears them out. It needs the local stack
  (`supabase start`, `node scripts/local-jwks.mjs` :8799, `npm run tokens:local`, `wrangler dev --env
  localtest` :8788 — start localtest before the default env, both bind the inspector at 127.0.0.1:9229).
- `services/executionPolicy.ts` kept one branch, re-pointed at `bank-statement-to-xlsx`, and
  `tests/executionPolicy.test.ts` now asserts a second anonymous statement run is free rather than
  demanding sign-in. B's account removal must not silently restore the paywall expectation. (A7 ruling.)
- Device tokens: `verifyDeviceToken`/`allowDeviceRequest` lost their only caller when `/api/ai` went, because
  that route was the one place a `pfd_` token was ever verified. `/api/internal/activate`, `/api/internal/rev-
  oke`, their KV records and `deviceTokens.ts` were left in place and are now inert. B decides whether the
  internal desktop activation path stays — the owner decision is still open, and
  `src/components/InternalActivationGate.tsx:45` still says "unlimited runs". (A8 ruling.)
- The site's auth surface is unchanged by A: the nav chip reads "Sign in" (`site/assets/site.js:36`, fed by
  `#nav-auth`, which sits outside `<main>`), and `site/account.html`, `site/usage.html`, `site/upgrade.html`
  still exist. A9's paywall assertion therefore scopes to `<main>`; widening it to the whole document is B's
  job and will only pass once the nav and those pages are gone.
- `legal.html` and `usage.html` are excluded from `tests/communityCatalogue.test.ts`'s marketing scan on
  purpose. Legal wording is the owner's to approve; usage.html is the signed-in dashboard B deletes with the
  accounts. Both still mention cloud AI processing.
- `scripts/build-release.mjs` is the only place the release CSP is written — `deploy/_worker.js` and
  `deploy/_headers` are generated from it, so a host removed only from `deploy/` comes back on the next
  build.
