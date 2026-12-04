# Community catalogue and local tools implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Leave 36 advertised tools that all execute locally, with cloud-AI tools and provider code gone.

**Architecture:** Move generic PDF-to-Excel into a shared TypeScript extractor. Bundle the existing deterministic financial services into a lazy browser module for Bank Statement to XLSX and Portfolio Statements. Make `features.data.js` the single site catalogue, prune removed pages, and remove every cloud-AI handler/provider.

**Tech Stack:** TypeScript, Vite library build, pdf.js/pdf-lib, Tesseract, ExcelJS, plain browser JavaScript, Vitest/jsdom, Playwright, Cloudflare Worker.

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`

## Global Constraints

- Exactly 36 public tools; every advertised tool must run on its page. No cloud-generative-AI tool or fallback.
- Keep local OCR, deterministic financial parsing, intake guards, reconciliation gates, and the explicit unverified-draft escape.
- Preserve existing slugs. `pdf-to-excel` is generic; `bank-statement-to-xlsx` is bank-specific.
- Never hand-edit generated files under `site/features/`; regenerate from `site/assets/features.data.js`.
- Generate, never commit, `site/assets/generated/financial-tools.js`; release builds must generate it before assembly.
- No production deploy, database mutation, secret change, or external paid call in this plan.

## Review Focus

- a scanned bank statement must use local OCR and must not invent rows when OCR finds none.
- a bank result with review reasons must refuse the validated workbook and only emit a visibly unverified draft after an explicit mode choice.
- Ledger Guard with a `BLOCKED` result must not emit the CSV.
- a portfolio PDF with no holdings or transactions must fail with an honest message, not an empty workbook.
- removing catalogue entries must delete stale generated HTML and every related-tool reference; no advertised page may lack a runner.

---

### Task 1: Shared generic PDF-to-Excel extractor

**Files:**
- Create: `services/genericPdfToExcel.ts`
- Test: `tests/genericPdfToExcel.test.ts`

**Interfaces:**
- Produces: `genericPdfToExcel(file: File): Promise<{ blob: Blob; rows: Record<string, string>[]; metadata: { pageCount: number; rowCount: number } }>`.
- Produces: `NoPdfTextError` with message `This PDF has no text layer. Run OCR to Searchable PDF first, then convert it.`

- [ ] **Step 1: Write the failing tests.** Build a two-page PDF with pdf-lib in the test, placing two text cells on each page at distinct X/Y positions. Assert the workbook has one sheet per page, four non-empty cells total, coordinates preserve row order, and no network/server call is used. Add a blank-page PDF case expecting `NoPdfTextError`.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/genericPdfToExcel.test.ts --pool=threads` → FAIL because the module is absent.
- [ ] **Step 3: Implement `genericPdfToExcel`.** Read through `openForRead(..., { operation: 'PDF to Excel' })`; per page, group text items by rounded viewport Y, sort rows top-to-bottom and cells by X, and add one ExcelJS worksheet named `Page 1`, `Page 2`, etc. Scrub spreadsheet formulas with the same leading `'` rule as `getExcelBlob`. Return an XLSX Blob.
- [ ] **Step 4: Run to pass, then mutate.** Remove the Y grouping and confirm the row-order assertion fails; restore it. `npx vitest run tests/genericPdfToExcel.test.ts --pool=threads` → PASS.
- [ ] **Step 5: Commit.** `git add services/genericPdfToExcel.ts tests/genericPdfToExcel.test.ts && git commit -m "feat(tools): add a shared text-layer PDF to Excel extractor"`

### Task 2: Lazy financial browser bundle and its three adapters

**Files:**
- Create: `site/tools/financial-entry.ts`
- Create: `site/tools/build-financial.mjs`
- Create: `tests/financialBrowserAdapters.test.ts`
- Modify: `site/assets/tool.js` (financial loader and `pdf-to-excel`, `bank-statement-to-xlsx`, `portfolio-statements` configs)
- Modify: `package.json` (`build:financial`, and prepend it to both release build scripts)

**Interfaces:**
- Produces: `bankStatementToXlsx(file: File, options: { openingBalance?: string; mode: 'validated' | 'draft' }): Promise<BrowserFinancialResult>`.
- Produces: `portfolioStatementsToXlsx(file: File): Promise<BrowserFinancialResult>`.
- Produces: `genericPdfToXlsx(file: File): Promise<BrowserFinancialResult>`.
- Produces: `BrowserFinancialResult = { blob: Blob; filename: string; review: { required: boolean; reasons: string[] } }`.
- Produces: window global `PrismFinancial` from `site/assets/generated/financial-tools.js`.
- Consumes: `processDocumentExcel`, `getExcelBlob`, `LedgerExportRefusedError`, `extractInvestmentStatement`, and Task 1's `genericPdfToExcel`.

- [ ] **Step 1: Write failing adapter tests.**
  - Bank: use `tests/fixtures/statements/July 2026.pdf`; mode `validated` returns a workbook with a Summary sheet. Export a pure `assertBankExportable(metadata, mode)` and test that `{ requiresReview: true, reviewReasons: ['Rows do not reconcile'] }` throws exact `ReviewRequiredError` in validated mode and is allowed with `exportMode: 'draft'` in draft mode.
  - Scanned bank: run `tests/fixtures/scanned-statement.pdf` with global `fetch` replaced by a function that fails the test if called; assert the adapter either returns OCR-derived rows or throws the honest no-table error, never invents rows and never calls cloud AI.
  - Portfolio: generate a one-page PDF containing the known Old Mutual sample text used by `tests/investmentExtractService.test.ts`; assert holdings rows become a workbook. A bank statement with no holdings/transactions throws `NoHoldingDataError` with `No holdings or transactions were found in this statement.`
  - Generic: importing `genericPdfToXlsx` and converting Task 1's fixture returns the same sheet/row counts.
  - Ledger Guard regression: add a browser/jsdom fixture CSV with a closing balance that disagrees with the rows; after wiring the config, assert the result contains the report but has no CSV download while status is `BLOCKED`.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/financialBrowserAdapters.test.ts --pool=threads` → FAIL on missing module.
- [ ] **Step 3: Implement the entry and classes.** Bank calls `processDocumentExcel(file, { openingBalance, allowAIFallback: false })`, checks `assertBankExportable`, sets `exportMode: 'draft'` only in draft mode, then calls `getExcelBlob`. Portfolio calls `extractInvestmentStatement`, rejects empty holdings + transactions, and calls `getExcelBlob` with its metadata. In the existing `ledger-guard` runner, return only the report output when `status === 'BLOCKED'`; keep report + CSV for `OK`/`WARN`. Return the exact filenames `bank-statement.xlsx`, `portfolio-statement.xlsx`, and `pdf-to-excel.xlsx`. Attach exports to `window.PrismFinancial` only when `window` exists.
- [ ] **Step 4: Add the build.** `site/tools/build-financial.mjs` uses Vite's `build` API with `configFile: false`, `formats: ['iife']`, name `PrismFinancial`, `inlineDynamicImports: true`, and output `site/assets/generated/financial-tools.js`. Add `"build:financial": "node site/tools/build-financial.mjs"` and make both release build scripts run it before `build-release.mjs`.
- [ ] **Step 5: Wire `tool.js`.** Add a lazy `financialTools()` loader for `assets/generated/financial-tools.js`; point the three configs at it. `pdf-to-excel` accepts one PDF; bank accepts one PDF plus optional opening-balance text and a select with values `validated` (default) and `draft`; portfolio accepts one PDF. When review reasons exist, append a warning line starting `Unverified draft.` to the result card. Do not add any sign-in path.
- [ ] **Step 6: Run adapter and build checks.** `npx vitest run tests/financialBrowserAdapters.test.ts --pool=threads` → PASS; `npm run build:financial` → exits 0 and writes the generated file. Mutation: make validated mode accept `requiresReview` → exact-refusal test fails.
- [ ] **Step 7: Commit.** `git add services site/tools site/assets/tool.js package.json tests && git commit -m "feat(tools): run bank and portfolio Excel exports locally"`

### Task 3: Prune the catalogue to 36 and repair PDF-to-Excel

**Files:**
- Modify: `site/assets/features.data.js`
- Modify: `site/assets/site.js`
- Modify: `site/tools/generate-features.mjs`
- Modify: `site/tools/generate-sitemap.mjs`
- Modify: `shared/catalog/toolCatalog.ts`
- Modify: `tests/toolCatalogParity.test.ts`
- Create: `tests/communityCatalogue.test.ts`
- Delete/regenerate: removed pages under `site/features/`, `site/sitemap.xml`

**Interfaces:**
- Produces: `PRISM.ALL` with exactly 36 entries: 33 general + 3 financial.
- Produces: generator support for `PRISM_FEATURE_OUT` test output override and automatic deletion of stale generated `.html` files.

- [ ] **Step 1: Write failing tests.** Parse/evaluate `features.data.js`; assert 36 unique slugs, no `compare-pdf`, `grammar-and-spell-check`, `pdf-qa-assistant`, `pdf-summary`, `vat-ready-workbooks`, `per-client-rules-engine`, or `industry-templates`; every `related` slug exists; `pdf-to-excel` has name `PDF to Excel` and copy mentioning XLSX, not bank reconciliation. Assert every catalogue slug has a runner in `tool.js` after Task 2. Run the generator into a temp directory seeded with `stale.html` and assert the stale file is deleted. Assert no paid/AI wording remains in generated pages after a real regeneration.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/communityCatalogue.test.ts tests/toolCatalogParity.test.ts --pool=threads` → expected catalogue/count/name/stale-page failures.
- [ ] **Step 3: Edit `features.data.js`.** Remove the seven removed entries and every related reference to them. Rename `pdf-to-excel` to `PDF to Excel` with tag `Turn text-based PDF tables into an editable Excel workbook.` and a lede that does not claim bank extraction. Set truthful `runs: ["browser"]` for all 36 public pages. Keep Bank Statement to XLSX, Ledger Guard, and Portfolio Statements financial entries; fix their runner/browser metadata.
- [ ] **Step 4: Remove the duplicate catalogue.** In `site.js`, replace the hard-coded `TOOLS` group list and featured cards with structures derived from `PRISM.ALL`; keep financial entries separate. Remove all AI, Pro, and pricing references from tool names and cards.
- [ ] **Step 5: Prune generation.** After writing the 36 pages, delete `*.html` files in the feature output directory whose basename is not a current slug. Fail loudly if a current related slug is missing.
- [ ] **Step 6: Update shared parity.** Rewrite `TOOL_CATALOG` as one entry per public slug, dropping duplicate alias rows that made 45 records for 43 pages. Mark app handlers only when they actually exist. Remove `web-ai` from every retained entry.
- [ ] **Step 7: Regenerate.** Run `npm run build:financial && node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`. Confirm the seven pages are physically absent.
- [ ] **Step 8: Run to pass and commit.** `npx vitest run tests/communityCatalogue.test.ts tests/toolCatalogParity.test.ts --pool=threads` → PASS. `git add site shared tests && git commit -m "feat(site): advertise only the 36 locally executable tools"`

### Task 4: Remove AI from the app registry and client services

**Files:**
- Modify: `src/types.ts`, `src/registry/toolRegistry.ts`, `src/store/appStore.ts`, `App.tsx`
- Modify: `services/semanticCellParser.ts`, `services/extractionPipeline.ts`, `services/documentService.ts`, `services/ocrService.ts` only where AI branches are removed
- Delete: `services/geminiService.ts`, `services/aiExtractionService.ts`, `services/doclingService.ts`, `services/hy3VerifyService.ts`, `src/hooks/useExtractionVerification.ts`
- Modify: `package.json` (remove `@google/genai`)
- Test: `tests/toolRegistry.test.ts`, `tests/aiProcess.test.ts` (delete or replace with local-only assertions), `tests/features/ocr-extraction.test.ts`, redaction suites

**Interfaces:**
- Produces: no `processWithAI` import in production source and no `allowAIFallback`, `qaQuestion`, or AI engine option.
- Produces: app IDs `pdf-to-excel` = generic and `bank-statement-to-xlsx` = bank-specific; 33 local handlers after removing six AI-only handlers and adding the generic split.
- Consumes: Task 1's `genericPdfToExcel`; existing `redactPdf`, local OCR, `processDocumentExcel`, portfolio extraction.

- [ ] **Step 1: Write failing registry tests.** Assert removed IDs (`pdf-to-word`, `compare`, `ocr-to-md`, `grammar-check`, `pdf-qa`, `pdf-summary`) are absent; `pdf-to-excel` is generic and performs no worker/AI request; `bank-statement-to-xlsx` exists; Redact and OCR run with no provider mock; every remaining handler has no `requiresAuth` field. Assert 33 handlers.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/toolRegistry.test.ts --pool=threads` → expected failures.
- [ ] **Step 3: Implement the registry changes.** Delete six AI-only handlers. Rename the existing bank handler to `bank-statement-to-xlsx`. Add generic `pdf-to-excel` using `genericPdfToExcel`. Remove the AI PII pass from Redact and keep keyword/custom-term redaction. Remove the AI transcript branch from OCR. Keep PDF-to-DOCX as the local PDF-to-Word path. Remove `requiresAuth` and AI-only options from types/store defaults; update routes so `/pdf-to-excel` selects generic and `/bank-statement-to-excel` selects bank.
- [ ] **Step 4: Remove AI branches and services.** Strip cloud branches from the extraction pipeline while keeping spatial extraction, local semantic mapping, local OCR, and review metadata. Delete the listed AI/Hugging-Face/Hy3 modules and hooks. Make `semanticCellParser` offline-only.
- [ ] **Step 5: Update affected tests and run.** Replace AI-success tests with no-network local assertions; keep OCR fixture, malformed-output, redaction, and bank reconciliation coverage that still applies. Run `npx vitest run tests/toolRegistry.test.ts tests/features/ocr-extraction.test.ts tests/redactionHardening.test.ts tests/redactionRemoval.test.ts tests/redactGeometry.test.ts --pool=threads` → PASS. Mutation: reintroduce `processWithAI` in Redact → absence test fails.
- [ ] **Step 6: Commit.** `git add src services tests package.json package-lock.json && git commit -m "refactor(app): remove cloud AI and keep local deterministic tools"`

### Task 5: Remove the Worker AI provider chain

**Files:**
- Modify: `worker/src/index.ts`, `worker/wrangler.toml`, `scripts/worker-routes-check.mjs`
- Delete: cloud-AI probe scripts and AI-only tests/fixtures
- Test: `tests/workerAiRemoval.test.ts`

**Interfaces:**
- Produces: `POST /api/ai` and every AI provider route return 404; no provider secret binding remains.
- Preserves: health, CORS origin policy, bounded JSON, coarse throttling, and internal device authorization until the paid-system plan decides its final Worker shape.

- [ ] **Step 1: Write failing source/route tests.** Assert production Worker source has no AI provider names, `/api/ai`, model chain, or AI env bindings. Add a local Worker check that `POST /api/ai` returns 404 with and without an Authorization header.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/workerAiRemoval.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Delete the route/provider code and bindings.** Remove AI request handling, model/provider selection, outbound provider calls, AI vars/secrets from every wrangler environment, and obsolete cloud-AI scripts/tests. Do not remove health, CORS, KV throttling, or internal device functions.
- [ ] **Step 4: Verify.** Start the local Worker exactly as `AGENTS.md` requires and run `npm run check:worker` after updating it to expect the 404; run `npm run typecheck --prefix worker` → PASS. Mutation: restore any provider binding → source test fails.
- [ ] **Step 5: Commit.** `git add worker scripts tests && git commit -m "refactor(worker): remove the cloud AI provider chain"`

### Task 6: End-to-end phase verification

**Files:**
- Create: `tests/e2e/financial-tools.mjs`
- Documentation: append verified phase evidence to `docs/audit/baseline.md` only after all commands pass

- [ ] **Step 1: Add a real-browser financial check.** Serve `site/` after `npm run build:financial`; visit `/features/pdf-to-excel.html`, `/features/bank-statement-to-xlsx.html`, `/features/portfolio-statements.html`. Upload the generic fixture and `July 2026.pdf`; assert a download appears, bank default shows the validated path, choosing `draft` is visibly labelled, and no consent/sign-in/upgrade element exists.
- [ ] **Step 2: Run the full gates.**
  - `npx tsc --noEmit`
  - `npm run typecheck --prefix worker`
  - `npm test`
  - `npm run build:financial && node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`
  - `npm run check:asset-integrity`
  - `node tests/e2e/financial-tools.mjs`
  - `npm run release:build && npm run check:release` (with the required local Worker on :8787)
- [ ] **Step 3: Record facts.** Append a dated baseline entry with exact pass counts, generated slug count, bundle bytes/checksum, browser evidence paths, and anything still unproven. Commit: `git commit -m "test(tools): verify the local-only 36-tool catalogue"`.
