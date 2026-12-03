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
