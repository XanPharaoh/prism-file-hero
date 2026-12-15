# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Available Commands

### Development

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server at http://localhost:3000 |
| `npm run build` | Build the Vite frontend app |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run vitest unit/tests in headless mode |
| `npm run test:watch` | Run vitest in watch mode |
| `npm run pipeline` | Run the document processing pipeline (node pipeline/run.mjs) |
| `npm run pipeline:list-clients` | List pipeline clients |
| `npm run pipeline:list-rules` | List extraction rules |
| `npm run tauri` | Run Tauri desktop app |
| `npm run tauri:dev` | Run Tauri in dev mode |
| `npm run tauri:build` | Build Tauri app |

### Verification gates

| Command | What it proves | Needs |
|---------|----------------|-------|
| `npm test` | The whole vitest suite, including the registry and site gates | - |
| `npm run check:worker` | Retired routes answer 404 and the anonymous core answers | localtest Worker on :8788 |
| `npm run check:site-guard` / `check:asset-integrity` / `check:secrets` | Page inventory, fingerprints + SRI, no secret in the tree | - |
| `npm run release:build` then `npm run check:release` | The assembled `deploy/` boots in a Pages runtime and serves the free product | default Worker on :8787 |
| `node scripts/schema-retirement-probe.mjs` | The billing/usage migration really leaves nothing retired | docker (throwaway containers only) |

`AGENTS.md` is the authoritative protocol — the gate order, the strict prohibitions, and the no-ghost-claims
rule. Read it before committing anything that touches the schema, the Worker, the site, or the UI.

### Architecture & Structure

This is a **free, browser-only document toolkit**: a static site with a small anonymous Worker beside it. Every
tool transforms the user's own bytes in their browser. There is no sign-in, no plan, no quota, and no AI call.

#### Frontend (React + Vite)
- `src/App.tsx` - Main application shell: tool routing and processing flow, no sign-in
- `src/types.ts` - Type definitions (ToolID, ToolHandler, CanonicalTransaction, ProcessStatus)
- `src/store/appStore.ts` - Zustand state management for batch processing and UI state
- `src/registry/toolRegistry.ts` - The app's only tool list: 33 local handlers (merge, split, compress, convert, OCR, etc.)
- `src/components/` - React UI components (views, modals, badges, sidebars)
- `src/hooks/` - Custom React hooks (useExtractionState, useTransactionValidation)

#### Backend (Cloudflare Workers)
- `worker/src/index.ts` - Anonymous API: health probe, CORS, request-size limit, coarse throttling
- Handles: desktop device activation from KV. No JWT, no Clerk, no Supabase, no usage meter, no AI routing

#### Document Processing Pipeline (`services/documentService.ts`)
The core extraction follows a **multi-strategy pipeline**:

1. **Compression normalization** - Fix PDF flate/compression issues via pdf-lib re-encoding
2. **Bank detection** - Identify bank from statement text/patterns (`services/bankRegistry.ts`)
3. **Bank-specific extractors** - FNB, Capitec, Nedbank, TymeBank have dedicated extractors
4. **Spatial alignment rescue** - Coordinate-based table structure recognition fallback
5. **Generic layout rescue** - Layout-classified extraction for known banks
6. **Universal pipeline** - text layer first, then vendored Tesseract OCR, then coordinate reconstruction
7. **Generic table extraction** - Last resort, deterministic grid inference

#### Bank Detection (`services/bankRegistry.ts`)
- Supports 16+ banks (FNB_SA, ABSA_SA, NEDBANK_SA, ICICI_IN, CAPITEC_SA, TYMEBANK_SA, etc.)
- Pattern matching on header/footer text with confidence scoring
- `detectBank(text)` → returns bankCode, bankName, confidence, matchedPatterns

#### Key Data Types
- `CanonicalTransaction` - Unified transaction schema (date, description, debit, credit, balance, currency)
- `ToolHandler` - Each tool has: id, category, name, description, icon, color, allowedFileTypes, maxFiles, supportsBatchProcessing, handler
- `ProcessStatus` - IDLE | QUEUED | PROCESSING | COMPLETED | ERROR

#### Important Directories
- `services/` - Document processing services (pdfService, ocrService, normalizer, bankRegistry, excelService, etc.)
- `site/` - The public pages and tools that ship inside `deploy/`
- `supabase/migrations/` - Immutable schema history; changed only by a forward migration
- `tests/` - Vitest test suite (bank detection, extraction services, registry and site gates)
- `pipeline/` - Node.js pipeline runner for batch processing
- `worker/` - Cloudflare Worker (anonymous core only)

## Development Workflow

1. **Running tests**: `npm test` runs vitest in jsdom environment
2. **Adding a new tool**: Add a handler object to `src/registry/toolRegistry.ts` TOOL_REGISTRY array
3. **Adding bank patterns**: Update `services/bankRegistry.ts` BANK_PATTERNS record and detection logic
4. **Modifying extraction pipeline**: Update `services/documentService.ts` processDocumentExcel function
5. **Running the pipeline**: `npm run pipeline` for batch/document processing tasks

## Code Style

- TypeScript throughout with ES2022 target
- React components use JSX with function components + hooks
- Zustand for state management
- Vite with TailwindCSS for styling
- Follow existing patterns in the codebase — tools are registered as objects in TOOL_REGISTRY with consistent schema
- Tests use vitest with jsdom; see `tests/setup.ts` for polyfills

## Agent skills

### Issue tracker

Issues live as GitHub issues in `XanPharaoh/prism-file-hero`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles use their default label strings (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
