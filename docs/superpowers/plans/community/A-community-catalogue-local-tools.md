# Plan A — Community catalogue and local tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Read `00-execution-guide.md` first.

**Goal:** Leave exactly 36 advertised tools that all run in the browser, with cloud-AI tools and provider code gone.

**Architecture:** A shared TypeScript generic PDF-to-Excel extractor. A lazily loaded browser bundle (`PrismFinancial`) wraps the existing bank, portfolio, and Excel services. `features.data.js` becomes the only site catalogue. AI handlers, services, and the Worker AI route are deleted.

**Tech Stack:** TypeScript, Vite library build (IIFE), pdf.js, pdf-lib, Tesseract (vendored), ExcelJS, vanilla JS, Vitest/jsdom, Playwright, Cloudflare Worker.

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`

## Global Constraints

- Exactly 36 public tools (see guide table). Every advertised tool runs on its own page. No cloud AI anywhere.
- Keep local OCR, deterministic financial parsing, intake guards, reconciliation gates, and the explicit unverified-draft mode.
- Keep existing slugs. `pdf-to-excel` = generic tables. `bank-statement-to-xlsx` = bank statements.
- Generated feature pages come only from `site/assets/features.data.js`. Never hand-edit `site/features/`.
- `site/assets/generated/financial-tools.js` is generated, never committed, and built before release assembly.
- No deploy, no database change, no secret change, no paid external call.

## Review Focus

- A scanned bank statement uses local OCR and never invents rows when OCR finds none (A2, A9).
- A bank result with review reasons refuses the validated download; draft mode labels the result `Unverified draft.` (A2, A4).
- Ledger Guard `BLOCKED` returns the report but no CSV (A4).
- A portfolio PDF with no holdings and no transactions fails with the exact message and does not produce an empty workbook (A2).
- Removing catalogue entries deletes their HTML and every `related` reference, and every remaining page has a runner (A5, A6).

---

### Task A0: Branch, baseline, and discovery (no code changes)

**Files:** Create `docs/superpowers/plans/notes/A-discovery.md`

- [x] **Step 1:** Create a branch: `git checkout -b community/a-catalogue`. Expect: switched to the new branch.
- [x] **Step 2:** Run `npm test 2>&1 | tail -20`. Write the pass/fail/skip counts and the names of any tests that already fail into the notes under `## Baseline`. Already-failing tests are not your job. Just don't make the list longer.
- [x] **Step 3:** Open `site/assets/features.data.js`. For each of the 36 names in the guide table, write `name | slug | group` into the notes under `## Slug map`. Also write the slugs of the 7 removed tools. **STOP** if a name has no matching entry, or if there are not exactly 43 entries today.
- [x] **Step 4:** In `site/assets/tool.js`, list every slug that has a runner config. Write them under `## Runners today`. Expected: 34 of the 36 kept slugs have runners; `bank-statement-to-xlsx` and `portfolio-statements` do not. **STOP** if this differs.
- [x] **Step 5:** Find how the site already loads pdf.js and Tesseract (search `tool.js` for `workerSrc` and `tesseract`). Write the exact worker, core, and lang asset paths under `## Vendored worker paths`.
- [x] **Step 6:** In `src/registry/toolRegistry.ts`, count the handlers. Write `handlers_before = N` and `handlers_expected_after = N - 6 + 1`. **STOP** if `handlers_expected_after` is not 33.
- [x] **Step 7:** Find the signatures of `processDocumentExcel`, `getExcelBlob`, `extractInvestmentStatement`, `openForRead`, and the class `LedgerExportRefusedError`. Write each file path and signature under `## Service signatures`.
- [x] **Step 8:** Check `.gitignore` for `site/assets/generated/`. Write `gitignored: yes/no`.
- [x] **Step 9:** Commit the notes: `git add docs/superpowers/plans/notes && git commit -m "docs(plan-a): record catalogue discovery"`.

**Done when:** the notes file has all six sections filled and no STOP was hit.

---

### Task A1: Shared generic PDF-to-Excel extractor

**Files:** Create `services/genericPdfToExcel.ts`, `tests/genericPdfToExcel.test.ts`

**Interfaces — Produces:**
- `genericPdfToExcel(file: File): Promise<{ blob: Blob; rows: Record<string, string>[]; metadata: { pageCount: number; rowCount: number } }>`
- `class NoPdfTextError extends Error`, message exactly: `This PDF has no text layer. Run OCR to Searchable PDF first, then convert it.`

- [x] **Step 1: Write the tests.**
  - `converts each page to its own sheet`: build a 2-page PDF with pdf-lib. Draw text `A1` at (50,700) and `B1` at (300,700) on page 1, and `A2` at (50,650) and `B2` at (300,650) on page 2. Assert sheet names `Page 1`, `Page 2`, 4 non-empty cells in total, and `metadata.pageCount === 2`.
  - `keeps rows top-to-bottom and cells left-to-right`: one page with `second` at y=600 and `first` at y=700. Assert row 1 col 1 is `first`.
  - `scrubs formulas`: text `=SUM(A1)` becomes the cell value `'=SUM(A1)`.
  - `throws NoPdfTextError on a blank page`: `await expect(...).rejects.toThrow(NoPdfTextError)` and check the exact message.
  - `makes no network call`: `vi.stubGlobal('fetch', vi.fn(() => { throw new Error('network used') }))` for the whole file.
- [x] **Step 2:** Run `npx vitest run tests/genericPdfToExcel.test.ts --pool=threads`. Expect: FAIL, module not found.
- [x] **Step 3: Implement.** Open with `openForRead(file, { operation: 'PDF to Excel' })` (signature from discovery). For each page, take text items, round the viewport Y to the nearest 2 px to group rows, sort rows top→bottom and cells by X, and write one ExcelJS sheet per page. Prefix a `'` to values that start with `=`, `+`, `-`, or `@` (same rule as `getExcelBlob`; reuse its helper if it is exported). Throw `NoPdfTextError` when the whole document has zero text items.
- [x] **Step 4:** Run the test command again. Expect: PASS.
- [x] **Step 5: Mutation.** Remove the Y grouping (put every item on row 1) → the row-order test FAILS → undo → PASS → `git diff` shows only the intended code.
- [x] **Step 6:** Commit `feat(tools): add a shared text-layer PDF to Excel extractor`.

**Done when:** 5 tests pass and no fetch is used.

---

### Task A2: Financial browser entry (pure functions only, no build yet)

**Files:** Create `site/tools/financial-entry.ts`, `tests/financialBrowserAdapters.test.ts`

**Interfaces — Consumes:** A1's `genericPdfToExcel`, and the services from discovery `## Service signatures`.
**Interfaces — Produces** (all exported from `financial-entry.ts`):
- `type BrowserFinancialResult = { blob: Blob; filename: string; review: { required: boolean; reasons: string[] } }`
- `bankStatementToXlsx(file: File, options: { openingBalance?: string; mode: 'validated' | 'draft' }): Promise<BrowserFinancialResult>` → filename `bank-statement.xlsx`
- `portfolioStatementsToXlsx(file: File): Promise<BrowserFinancialResult>` → filename `portfolio-statement.xlsx`
- `genericPdfToXlsx(file: File): Promise<BrowserFinancialResult>` → filename `pdf-to-excel.xlsx`
- `assertBankExportable(metadata: { requiresReview: boolean; reviewReasons: string[] }, mode: 'validated' | 'draft'): void`
- `class ReviewRequiredError extends Error` with `reasons: string[]`, message `This statement needs review before a validated workbook can be exported.`
- `class NoHoldingDataError extends Error`, message exactly `No holdings or transactions were found in this statement.`
- At the bottom: `if (typeof window !== 'undefined') (window as any).PrismFinancial = { bankStatementToXlsx, portfolioStatementsToXlsx, genericPdfToXlsx };`

- [x] **Step 1: Write the tests** (stub `fetch` to throw for the whole file):
  - `bank validated returns a workbook with a Summary sheet` (fixture `tests/fixtures/statements/July 2026.pdf`; load the blob with ExcelJS; sheet `Summary` exists).
  - `assertBankExportable refuses review in validated mode`: `{ requiresReview: true, reviewReasons: ['Rows do not reconcile'] }` + `'validated'` → throws `ReviewRequiredError` with `reasons` equal to `['Rows do not reconcile']`.
  - `assertBankExportable allows review in draft mode`: same input + `'draft'` → no throw.
  - `scanned bank never invents rows`: fixture `tests/fixtures/scanned-statement.pdf`. The result is either a workbook whose rows came from OCR, or it throws the existing no-table error. Assert it never resolves with 0 data rows **and** `review.required === false`.
  - `portfolio converts the Old Mutual sample`: build a one-page PDF containing the same sample text as `tests/investmentExtractService.test.ts`; assert the holdings sheet has ≥1 data row.
  - `portfolio refuses a bank statement`: `July 2026.pdf` → `NoHoldingDataError` with the exact message.
  - `generic wrapper matches A1`: A1's fixture gives the same sheet count and the filename `pdf-to-excel.xlsx`.
- [x] **Step 2:** Run `npx vitest run tests/financialBrowserAdapters.test.ts --pool=threads`. Expect: FAIL, module missing.
- [x] **Step 3: Implement.** Bank: `processDocumentExcel(file, { openingBalance, allowAIFallback: false })` → `assertBankExportable(meta, mode)` → in draft mode set `exportMode: 'draft'` → `getExcelBlob`. Return `review.required = meta.requiresReview` and `reasons = meta.reviewReasons`. Portfolio: `extractInvestmentStatement`; if `holdings.length === 0 && transactions.length === 0`, throw `NoHoldingDataError`; otherwise call `getExcelBlob`. Generic: wrap `genericPdfToExcel`.
- [x] **Step 4:** Run again. Expect: PASS.
- [x] **Step 5: Mutation.** Make `assertBankExportable` return early in validated mode → refusal test FAILS → undo → PASS → `git diff` clean.
- [x] **Step 6:** Commit `feat(tools): add local bank, portfolio and generic Excel adapters`.

---

### Task A3: Build the financial bundle

**Files:** Create `site/tools/build-financial.mjs`. Modify `package.json` and `.gitignore`.

- [x] **Step 1:** Add `site/assets/generated/` to `.gitignore` (if discovery said "no").
- [x] **Step 2:** Write `build-financial.mjs` using Vite's `build()` with `configFile: false`, `build.lib = { entry: 'site/tools/financial-entry.ts', formats: ['iife'], name: 'PrismFinancial', fileName: () => 'financial-tools.js' }`, `build.outDir = 'site/assets/generated'`, `emptyOutDir: true`, and `rollupOptions.output.inlineDynamicImports = true`.
- [x] **Step 3:** In the bundle, make pdf.js and Tesseract use the **vendored paths from discovery** (set `GlobalWorkerOptions.workerSrc`, plus Tesseract `workerPath`/`corePath`/`langPath`) relative to `/assets/`. Do not let Vite inline or fetch a CDN copy.
- [x] **Step 4:** In `package.json`, add `"build:financial": "node site/tools/build-financial.mjs"`, and prepend `npm run build:financial &&` to **both** release build scripts.
- [x] **Step 5:** Run `npm run build:financial`. Expect: exit 0 and the file `site/assets/generated/financial-tools.js` exists. Write its size in bytes in the A-discovery notes.
- [x] **Step 6:** Run `grep -c "cdn\|unpkg\|jsdelivr" site/assets/generated/financial-tools.js`. Expect: `0`.
- [x] **Step 7:** Run `git status`. Expect: the generated file is **not** listed.
- [x] **Step 8:** If any CI test reads the generated file, add `npm run build:financial` before `npm test` in `.github/workflows/deploy.yml`.
- [x] **Step 9:** Commit `build(tools): bundle financial tools for the browser`.

---

### Task A4: Wire the three tools in `tool.js` and fix Ledger Guard

**Files:** Modify `site/assets/tool.js`. Extend `tests/financialBrowserAdapters.test.ts` (Ledger Guard case).

- [x]] **Step 1: Write the Ledger Guard test.** Using jsdom, feed the `ledger-guard` runner a CSV fixture whose closing balance disagrees with its rows. Assert status `BLOCKED`, the outputs contain the report, and no output has a `.csv` filename.
- [x]] **Step 2:** Run it. Expect: FAIL (the CSV leaks today).
- [x]] **Step 3:** In the `ledger-guard` runner, return only the report when `status === 'BLOCKED'`. Keep report + CSV for `OK`/`WARN`.
- [x]] **Step 4:** Add `financialTools()`. It injects `<script src="assets/generated/financial-tools.js">` once, waits for `window.PrismFinancial`, and caches the promise.
- [x]] **Step 5:** Point the configs at it:
  - `pdf-to-excel`: one PDF → `PrismFinancial.genericPdfToXlsx`. This replaces the old inline runner.
  - `bank-statement-to-xlsx`: one PDF + optional text input labelled `Opening balance (optional)` + select labelled `Export mode` with options `validated` (text `Validated workbook`, default) and `draft` (text `Unverified draft`).
  - `portfolio-statements`: one PDF → `portfolioStatementsToXlsx`.
- [x]] **Step 6:** When `review.required` is true, add a result line that starts with `Unverified draft.` followed by the reasons. When `ReviewRequiredError` is thrown, show its message and reasons as a list, offer no download, and add the hint `Choose "Unverified draft" to download anyway.`
- [x]] **Step 7:** Run all tests in the file. Expect: PASS. Then run `grep -n "sign in\|Sign in\|upgrade\|Upgrade" site/assets/tool.js` and check none of the new code added a match.
- [x]] **Step 8:** Commit `feat(tools): run bank and portfolio exports locally and block Ledger Guard CSV`.

---

### Task A5: Prune the catalogue to 36 and add `group`

**Files:** Modify `site/assets/features.data.js`. Create `tests/communityCatalogue.test.ts`.

- [x] **Step 1: Write the tests:**
  - `has exactly 36 unique slugs`.
  - `removed slugs are absent` (the 7 from the guide).
  - `every related slug exists`.
  - `every entry has a group` from `organize|convert|optimize|security|ocr|financial`, with counts 11/7/6/7/2/3.
  - `pdf-to-excel is generic`: name `PDF to Excel`, tag `Turn text-based PDF tables into an editable Excel workbook.`, the copy mentions `XLSX`, and no field matches `/bank|reconcil/i`.
  - `every entry runs in the browser`: `runs` deep-equals `["browser"]`.
  - `every slug has a runner in tool.js` (read the `tool.js` source and look for each slug as a config key).
  - `no AI/Pro/pricing words` in any string field: `/\bAI\b|Pro\b|pricing|premium|upgrade/i`.
- [x] **Step 2:** Run it. Expect: FAIL (43 entries).
- [x] **Step 3:** Edit the data: delete the 7 entries, remove their slugs from every `related` list, rename and retag `pdf-to-excel`, set `runs: ["browser"]` everywhere, and add `group` using the guide table.
- [x] **Step 4:** Run it. Expect: PASS.
- [x] **Step 5:** Commit `feat(site): reduce the catalogue to 36 browser tools`.

---

### Task A6: One catalogue in `site.js`, generator pruning, shared parity

**Files:** Modify `site/assets/site.js`, `site/tools/generate-features.mjs`, `site/tools/generate-sitemap.mjs`, `shared/catalog/toolCatalog.ts`, `tests/toolCatalogParity.test.ts`. Extend `tests/communityCatalogue.test.ts`. Regenerate `site/features/`.

- [x] **Step 1: Add tests:**
  - `generator deletes stale pages`: set `PRISM_FEATURE_OUT` to a temp dir containing `stale.html`, run the generator, and assert `stale.html` is gone and 36 `.html` files exist.
  - `generator fails on a missing related slug`: a temp data copy with `related: ['nope']` makes the generator exit non-zero.
  - `site.js has no hard-coded tool list`: the source has no literal `TOOLS = [`, and its groups come from `PRISM.ALL`.
  - `parity`: `TOOL_CATALOG` has one row per public slug (36) and no `web-ai` value.
- [x] **Step 2:** Run. Expect: FAIL.
- [x] **Step 3:** Generator: read `PRISM_FEATURE_OUT` (default `site/features`). After writing, delete `*.html` files whose basename is not a current slug. Throw if any `related` slug is missing.
- [x] **Step 4:** `site.js`: replace the hard-coded `TOOLS` group list and featured cards with data from `PRISM.ALL` grouped by `group`. Keep financial entries in their own block.
- [x] **Step 5:** `toolCatalog.ts`: one entry per public slug, remove alias duplicates, mark `app: true` only where an app handler really exists, and remove `web-ai`.
- [x] **Step 6:** Regenerate: `npm run build:financial && node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`.
- [x] **Step 7:** Run `ls site/features | wc -l`. Expect `36`. Run `ls site/features | grep -E "compare-pdf|grammar|qa-assistant|pdf-summary|vat-ready|per-client|industry"`. Expect: no output.
- [x] **Step 8:** Run `npx vitest run tests/communityCatalogue.test.ts tests/toolCatalogParity.test.ts --pool=threads`. Expect: PASS.
- [x] **Step 9:** Commit `feat(site): advertise only the 36 locally executable tools`.

---

### Task A7: Remove AI from the app registry and client services

**Files:** Modify `src/types.ts`, `src/registry/toolRegistry.ts`, `src/store/appStore.ts`, `App.tsx`, `services/semanticCellParser.ts`, `services/extractionPipeline.ts`, `services/documentService.ts`, `services/ocrService.ts`, **`site/tools/financial-entry.ts`**, `package.json`. Delete `services/geminiService.ts`, `services/aiExtractionService.ts`, `services/doclingService.ts`, `services/hy3VerifyService.ts`, `src/hooks/useExtractionVerification.ts`. Tests: `tests/toolRegistry.test.ts`, `tests/aiProcess.test.ts`, `tests/features/ocr-extraction.test.ts`, redaction suites.

- [x] **Step 1: Write the registry tests:** removed IDs `pdf-to-word`, `compare`, `ocr-to-md`, `grammar-check`, `pdf-qa`, `pdf-summary` are absent; the handler count equals `handlers_expected_after` from discovery (33); `pdf-to-excel` calls `genericPdfToExcel` and makes no fetch; `bank-statement-to-xlsx` exists; no handler has `requiresAuth`; Redact and OCR run with `fetch` stubbed to throw.
- [x] **Step 2: Write a source-scan test:** no file under `src/`, `services/`, or `site/tools/` contains `processWithAI`, `allowAIFallback`, `qaQuestion`, `@google/genai`, `docling`, or `hy3`.
- [x] **Step 3:** Run both. Expect: FAIL.
- [x] **Step 4:** Registry: delete the 6 AI handlers, rename the bank handler to `bank-statement-to-xlsx`, add the generic `pdf-to-excel`, remove `requiresAuth` and AI options, and route `/pdf-to-excel` → generic and `/bank-statement-to-excel` → bank.
- [x] **Step 5:** Services: remove the AI PII pass from Redact (keep keyword and custom-term redaction), remove the AI transcript branch from OCR, make `semanticCellParser` offline-only, and delete the 5 listed files.
- [x] **Step 6:** In `site/tools/financial-entry.ts`, delete `allowAIFallback: false` (the option no longer exists).
- [x] **Step 7:** Run `npm uninstall @google/genai`, then `npx tsc --noEmit`. Expect: PASS.
- [x] **Step 8:** Replace AI-success tests with no-network local tests, and delete `tests/aiProcess.test.ts` if nothing local remains to test. Run `npx vitest run tests/toolRegistry.test.ts tests/features/ocr-extraction.test.ts tests/redactionHardening.test.ts tests/redactionRemoval.test.ts tests/redactGeometry.test.ts tests/financialBrowserAdapters.test.ts --pool=threads`. Expect: PASS.
- [x] **Step 9:** Run `npm run build:financial`. Expect: exit 0.
- [x] **Step 10: Mutation.** Add `import { processWithAI } from '...'` to the Redact file → source-scan FAILS → undo → PASS.
- [x] **Step 11:** Commit `refactor(app): remove cloud AI and keep local deterministic tools`.

---

### Task A8: Remove the Worker AI provider chain

**Files:** Modify `worker/src/index.ts`, `worker/wrangler.toml`, `scripts/worker-routes-check.mjs`. Create `tests/workerAiRemoval.test.ts`. Delete cloud-AI probe scripts, AI-only tests, and their `package.json` entries.

- [x] **Step 1: Write the tests:** the Worker source and `wrangler.toml` contain none of `/api/ai`, `GEMINI`, `OPENAI`, `OPENROUTER`, `ANTHROPIC`, `HF_`, `MODEL_CHAIN`, `omniroute` (case-insensitive). Add to the local route check: `POST /api/ai` → 404, with and without `Authorization: Bearer x`.
- [x] **Step 2:** Run. Expect: FAIL.
- [x] **Step 3:** Delete the AI routes, model selection, provider calls, and AI vars/secrets from **every** `[env.*]` block. Do **not** touch health, CORS, bounded JSON, KV throttling, or internal device functions.
- [x] **Step 4:** Start the local Worker per `AGENTS.md`. Run `npm run check:worker` and `npm run typecheck --prefix worker`. Expect: PASS.
- [x] **Step 5: Mutation.** Re-add `GEMINI_API_KEY` to `wrangler.toml` → test FAILS → undo → PASS.
- [x] **Step 6:** Commit `refactor(worker): remove the cloud AI provider chain`.

---

### Task A9: End-to-end verification and baseline record

**Files:** Create `tests/e2e/financial-tools.mjs`. Append to `docs/audit/baseline.md`.

- [x] **Step 1:** Write a Playwright script. Serve `site/` after `npm run build:financial`, then:
  - `/features/pdf-to-excel.html`: upload the A1 fixture → a download named `pdf-to-excel.xlsx` appears.
  - `/features/bank-statement-to-xlsx.html`: upload `July 2026.pdf` → the Export mode select shows `Validated workbook` → a download appears.
  - Same page, upload `scanned-statement.pdf` → either a download appears, or an honest error appears. The console has no `Failed to load` / 404 for worker or core files.
  - Choose `Unverified draft` → the label text is visible on the page.
  - `/features/portfolio-statements.html` → the page loads and the uploader is present.
  - On all three pages: no element matching `/sign in|upgrade|consent|premium/i`.
- [x] **Step 2: Run every gate** and record each pass count:
  - `npx tsc --noEmit`
  - `npm run typecheck --prefix worker`
  - `npm test`
  - `npm run build:financial && node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`
  - `npm run check:asset-integrity`
  - `node tests/e2e/financial-tools.mjs`
  - `npm run release:build && npm run check:release` (local Worker on :8787)
- [x] **Step 3:** Append a dated entry to `docs/audit/baseline.md` with the pass counts, `36` generated slugs, the bundle bytes plus `sha256sum` of the bundle, screenshot paths, and a line `Not proven: production behaviour; no deploy performed.`
- [x] **Step 4:** Commit `test(tools): verify the local-only 36-tool catalogue`.

**Plan A done when:** every gate passes and the failing-test list is no longer than the baseline.
