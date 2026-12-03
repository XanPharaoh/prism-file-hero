# Community edition: free local tools, task-first design, and PayPal donations

Date: 2026-12-03 · Status: owner direction set; execution follows `docs/superpowers/plans/community/`
(`00-execution-guide.md` plus plans A–D). The `docs/superpowers/plans/2026-12-03-*.md` drafts are the
superseded first drafts of those same four plans.

## Owner direction

The owner has decided to stop running Prism File Hero as a monetised SaaS and make it a completely
free, community-driven project. The product direction comes from two user-review recordings:

- lead with familiar PDF jobs, not a privacy story or a broad document-suite story;
- make the homepage and every tool page immediately useful, like iLovePDF and SmallPDF;
- name the PDF-to-Excel job plainly and stop hiding it under financial terminology;
- replace the dark, monotone presentation with something colourful and friendly;
- fund the project only through voluntary support, wired to the owner's existing PayPal account;
- remove paid plans, quotas, accounts, subscriptions, and AI-dependent tools.

The owner also named five outcomes: a simpler design, iLovePDF/SmallPDF as inspiration, all
monetisation replaced by Buy Me a Coffee via PayPal, an SEO strategy built around PDF intent, and a
more fun visual identity.

## What the product is today

- The published product is the static site in `site/`, assembled into `deploy/` by
  `scripts/build-release.mjs`. The React app is used for internal desktop builds but is not the
  published marketing/tools site.
- The static browser catalogue advertises 43 pages, but only 34 pages have working local browser
  runners. Four are cloud-AI previews and five have no browser runner.
- There is already a genuine local PDF-to-Excel runner at `site/assets/tool.js:495-507`, but the
  public page is titled “Bank Statement Extraction”. The reviewer's central complaint is therefore a
  real product defect, not only a copy preference.
- Paid tiers, Clerk sign-in, usage quotas, receipts, subscriptions, and Supabase billing/usage
  records are wired through the static site, Worker, React app, SQL, release checks, and tests.
- “AI Labs” contains four cloud-only tools plus AI fallbacks in three mixed tools. Local OCR is
  separate and runs through vendored Tesseract assets.
- No ads, donation link, canonical tags on hand-written pages, or structured data exist today.
- The production web tools are browser JavaScript/WebAssembly; the Python pipeline is a separate CLI
  and is not the execution engine behind the published tools. This plan will not claim Python-backed
  web execution that does not exist.

## Intent

Every visitor should be able to choose a familiar PDF task from the first screen, open its page,
drop a file, and get the result without an account, a quota, a payment, or an AI dependency. The
product should be pleasant, clearly free, and honest about what runs locally. Voluntary donations
support hosting and maintenance but unlock nothing.

## Goals

1. **A genuinely free product.** No plans, trials, entitlements, quotas, usage limits, upgrade
   prompts, account gates, receipts, subscription management, or paid-feature flags.
2. **An honest local catalogue.** Every advertised tool either runs in the browser on the page or is
   removed. Cloud-generative-AI tools and AI fallbacks are removed; local OCR remains.
3. **Task-first discovery.** The homepage presents the tool grid directly, with plain names such as
   PDF to Excel, Merge PDF, Split PDF, and Compress PDF.
4. **An immediate tool page.** The upload control is visible near the top of every tool page, before
   long explanatory content.
5. **A colourful, friendly identity inspired by category leaders without copying them.** One light
   theme, coloured tool tiles, simple typography, no dark photographic slabs or gradients.
6. **PDF-intent SEO.** Unique task-led titles/descriptions, task-named H1s, canonicals, accurate
   structured data, clean sitemap, and internal linking. No keyword stuffing and no ranking promise.
7. **Voluntary PayPal donations.** A “Buy me a coffee” flow using server-created PayPal Orders; no
   account, entitlement, database ledger, or paid side effect.
8. **A smaller system.** Remove Clerk, Supabase, subscription Worker routes, usage metering, the AI
   provider chain, and the paid release checks rather than leaving dead infrastructure behind.

## Non-goals

- Renaming the company, product, or domain. The reviewer explicitly accepted keeping the name and
  adding PDF meaning through the wordmark/profile imagery.
- Rebuilding the internal desktop application or its local-only workflow.
- Adding advertisements.
- Building a community forum, public roadmap, or user accounts for comments.
- Rewriting the deterministic PDF engines or porting the Python CLI to the browser.
- Guaranteeing search rankings or copying competitor copy, layouts, assets, or trade dress.
- Deleting historical financial records without a separate, explicitly approved production-data
  operation.

## Anti-goals

- A design that looks free but still checks entitlement, asks for sign-in, or counts runs.
- Advertising unavailable tools to inflate the catalogue count.
- Keeping AI-only pages hidden behind removed upsells while their routes remain live.
- Treating PayPal donation confirmation as a paid receipt or account feature.
- Turning SEO into repeated “PDF PDF PDF” copy or dozens of near-duplicate doorway pages.
- Removing local OCR, financial extraction, document-quality checks, or generic abuse protection
  merely because the paid product is gone.

## Approaches considered

### Delivery

1. **One big-bang change.** Rewrite catalogue, billing removal, UI, SEO, Worker, and donations
   together. Rejected: the failure surface is too large to verify and the site would be broken until
   every subsystem landed.
2. **Hide monetisation and AI but leave infrastructure.** Rejected: it does not satisfy “completely
   free”, keeps account/data obligations, and leaves dead routes and quotas waiting to return.
3. **Four sequential, independently working plans.** Selected: (A) catalogue and local tools,
   (B) remove paid/account systems, (C) approved redesign and SEO, (D) donations. Each can pass its
   own tests and leave a shippable product.

### Visual direction

1. **Clone iLovePDF/SmallPDF.** Rejected: copyright/trade-dress risk and the reviewer asked for
   inspiration, not a clone.
2. **Keep the dark theme and add brighter accents.** Rejected: this preserves the exact monotony
   the owner asked to remove.
3. **Original warm, light, colourful task grid.** Selected. Familiar category patterns, but its own
   prism palette, wordmark, icon treatment, and copy.

### Donations

1. **A plain hosted-button link.** Simplest, but the site cannot verify a completed donation and there
   is little to test beyond the link.
2. **PayPal Orders create/capture through the Worker.** Selected: no third party wallet account, uses
   the existing PayPal credentials and strict origin controls, and lets the site show an honest
   confirmed/failed state.
3. **Buy Me a Coffee's hosted service linked to PayPal.** Rejected: it adds another platform and does
   not directly wire the existing PayPal business account.

## Product contract

### Catalogue: 36 advertised tools, all executable

The production site will advertise exactly 36 tools.

**Organize (11):** Merge PDF, Split PDF, Rotate PDF, Auto-Rotate Pages, Delete Pages, Extract Pages,
Reorder Pages, Add Page Numbers, Header and Footer, Multi-Page Layout, Add Stamp or Badge.

**Convert (7):** **PDF to Excel**, PDF to Markdown, PDF to Word, PDF to Plain Text, PDF to JPG,
JPG to PDF, Extract Images.

**Optimize (6):** Compress PDF, Repair PDF, Crop and Resize, Remove Blank Pages, Scanner Paper Look,
Invert Colors.

**Security (7):** Protect PDF, Unlock PDF, Redact PDF, Watermark, Edit Metadata, Flatten PDF,
Sanitize PDF.

**OCR (2):** OCR to Searchable PDF, OCR to Markdown.

**Financial (3):** Bank Statement to XLSX, Ledger Guard, Portfolio Statements.

All 34 existing local browser runners are retained. Two new browser adapters are added for Bank
Statement to XLSX and Portfolio Statements, backed by the existing deterministic extraction and
Excel services with cloud-AI fallbacks removed.

The adapters are not reimplementations in `tool.js`. A small Vite library build will bundle a
TypeScript browser entry importing the existing intake, OCR, bank extraction, investment extraction,
reconciliation, ledger-guard, and Excel services. The generated module is loaded only by financial
tool pages. This keeps one financial implementation and adds one explicit build step rather than a
second parser. Bank Statement to XLSX supports text-layer and local OCR extraction. Its default
output is the validated workbook; if reconciliation or another integrity gate requires review, the
tool refuses the download, shows the exact reasons, and offers an explicitly labelled **unverified
draft** only when the user selects that mode. Portfolio Statements produces its deterministic
holdings/transactions workbook. Ledger Guard is corrected so a `BLOCKED` ledger returns the report
but no CSV download; the current site lets a blocked CSV out while claiming it blocks the export.

Generic PDF to Excel moves into a shared TypeScript table extractor used by both the browser bundle
and the app handler. This removes the current divergence where the site converts text-layer PDFs but
the app handler is bank-statement-first with an AI fallback.

The following seven pages are removed:

- four cloud-AI tools: Compare PDF, Grammar and Spell Check, PDF Q&A Assistant, PDF Summary;
- three advertised-but-not-runnable pages: VAT-Ready Workbooks, Per-Client Rules Engine, Industry
  Templates.

`pdf-to-excel` remains the public slug, is visibly **PDF to Excel**, and describes only generic
text-layer table extraction. Bank statement reconciliation keeps the separate
`bank-statement-to-xlsx` slug. The app registry gets the same separation: generic PDF-to-Excel and
bank-statement extraction are distinct handlers.

### Access and data model

- No sign-in, account page, profile, plan, receipt, usage page, usage counter, entitlement, checkout,
  or upgrade flow.
- Every advertised tool is available anonymously with no run/page caps imposed by Prism.
- Generic network abuse controls (strict CORS, request size limits, and coarse throttling) may remain;
  they must never be presented as a customer quota.
- No Supabase use remains in the free web product. Clerk, Supabase JS, billing, entitlement, usage,
  and subscription code are removed from the React app as well so the repository has one clear model.
- The broken legacy cloud-history path is retired. It is not production data and must not preserve an
  auth stack on its own.
- Internal desktop device activation is retained: it protects an internal distribution build and is
  not a customer paywall. This is a design call for review.
- Local OCR, deterministic financial extraction, document intake guards, local document-quality
  review, support form, and generic analytics without identity/plan data may remain.

### Data retirement

Historical migrations remain immutable. After a verified schema backup and explicit approval to
operate on production data, one forward migration drops the final billing/usage tables and their
RPCs. Billing routes and UI ship first, so no deployed caller depends on those objects when they are
removed. The plan will not silently destroy production records.

### Page inventory and retired URLs

Indexable pages: `/`, the 36 `/features/<slug>.html` pages, `/financial.html`, `/support.html`, and
`/legal.html`. `/donate.html` and `/404.html` are `noindex` and excluded from the sitemap.

`/tools.html` is retired because the homepage becomes the complete catalogue. It returns a permanent
redirect to `/#tools`. The five former account/billing pages (`/pricing.html`, `/upgrade.html`,
`/account.html`, `/usage.html`, `/receipts.html`) return permanent redirects to `/#free` so old links
reach the free-product explanation rather than a bare error. Feature pages link back to `/#tools` (or
`/financial.html` for financial tools).

Removed AI and unsupported feature pages return the real 404 page; they are not redirected to the
homepage. `/download.html` has no real installer offering, so it returns a permanent redirect to
`/#tools`. The release router must encode this table.

### SEO contract

- Homepage title: **Free PDF Tools That Work in Your Browser | Prism File Hero**.
- Homepage H1: **Every PDF tool you need. Free, in your browser.**
- Each feature page H1 is its exact tool name, beginning with a PDF verb/noun where applicable.
- Each feature title follows `{Tool name} Free Online | Prism File Hero` and may add intent-specific
  words where the tool name does not already contain PDF. Titles describe the task, not the suite.
- Each feature description states the task, the input, the output, and that it is free, within
  roughly 150-160 characters. Every description is unique.
- Canonical URLs are absolute and self-referential. Open Graph and Twitter image/URL values are
  absolute.
- Only indexable canonical pages enter the sitemap. `/` is listed once; `/index.html` is not a
  duplicate entry. Removed and noindex pages are absent.
- Homepage JSON-LD is a truthful `WebApplication` with `offers.price = "0"`, no invented ratings, and
  no fake review counts. Feature pages add a truthful `BreadcrumbList`; removed tools do not redirect
  softly to the homepage.
- Related tools link within the same job family. Copy is written for people first.

### Experience contract

**Homepage order:** compact navigation; short task-led hero with search; all 33 general tool tiles
grouped by Organize/Convert/Optimize/Security/OCR; a distinct three-tile financial band; a short
free/community statement; support/donation invitation; footer.

The homepage no longer uses a generic file-first demo, a premium section, a separate “explore tools”
doorway, or a dark photographic hero. Every tool tile goes straight to its working page.

**Tool page order:** compact header; tool name and one-line promise; working upload/drop zone and Run
button; result area; “How it works”; local-processing note; related tools. The uploader must appear
before the explainer on desktop and mobile.

**Visual system**

- One light theme. `color-scheme: light`; no OS-driven dark transformation of the production site.
- Canvas `#FFF9F2`; surface `#FFFFFF`; ink `#17202A`; muted `#5E6B73`; line `#E7E1D8`.
- Action coral `#C43C2C` with white text; hover `#A82F23`.
- Supporting blues/purples are for icon tiles and decorative accents, never low-contrast body text.
- Tool tile accents: coral, amber, sky, mint, lavender, and teal on pale tints. Each category has a
  recognisable tone but no tile uses a gradient.
- Display face remains Outfit; body remains Geist; mono remains Geist Mono, all self-hosted.
- Cards have 14-18 px radii, a fine border, and no heavy shadows. Icons are custom/simple line or
  filled marks with a friendly character, not photographic stock images.
- Motion is limited to a subtle tile lift/fade and respects `prefers-reduced-motion`.
- The wordmark keeps “Prism File Hero” but the brand mark must make “PDF” legible; favicon, social
  image, manifest colours, and theme colour match the light palette.
- Body and UI text must meet WCAG AA contrast. Buttons and tool tiles must keep visible focus states,
  usable touch targets, semantic headings, labelled uploads, and keyboard/drop parity.

### Donation contract

- Entry points: navigation “Buy me a coffee”, footer link, homepage community section, and
  `/donate.html`.
- Copy: Prism File Hero is free and community-supported; a donation is optional and unlocks nothing.
- Presets are **$3, $5, and $10 USD**, with **$5** selected by default. No free-form client amount.
- Browser calls `POST /api/donations/paypal/orders` with `{ amount: '3.00' | '5.00' | '10.00' }`.
  Worker returns `{ orderId, approvalUrl }`; the browser navigates to the server-validated PayPal
  HTTPS approval URL.
- PayPal returns to `/donate.html?donation=returned&token=<orderId>`; cancellation returns to
  `/donate.html?donation=cancelled`.
- The return page calls `POST /api/donations/paypal/orders/:orderId/capture`. Only a server-verified
  `COMPLETED` capture produces “Thank you — PayPal confirmed your donation.”
- No account, database row, receipt, entitlement, webhook, or plan mutation is created. PayPal's own
  transaction record is authoritative.
- Create and capture routes are anonymous but origin-checked, bounded, amount-allowlisted, and
  throttled. The Worker validates order intent, marker, currency, amount, status, and PayPal host
  before capture. Responses contain no payer details.
- No live donation is executed by automation. A real transaction is a separate, owner-performed
  acceptance step. If sandbox Orders credentials are available, an opt-in sandbox integration check
  may precede that handoff; lack of sandbox access does not justify a fake claim that live Orders
  capability was proven.

### Internal app and removed AI

The published site is the product this design changes. The React/internal-desktop app loses every
cloud-AI handler, AI fallback, and orphaned hosted-AI service. It keeps tools where a deterministic
implementation already exists: local OCR searchable PDF, local redaction, local PDF-to-DOCX, bank
statement extraction, portfolio extraction, deterministic generic PDF-to-Excel, and all ordinary PDF
handlers. AI-only capabilities disappear from the app rather than being ported or promised. A static
site capability may therefore remain available without having an equivalent app handler; shared
catalogue parity will mark that honestly instead of inventing an app implementation. Docling/Hugging
Face and Hy3 services are removed with the other unused cloud-AI paths. This is not a desktop
rebuild; it is deletion plus reuse of already-local handlers.

## Constraints

- Follow `AGENTS.md`: immutable applied migrations, verified claims only, no secrets in tracked files
  or chat, no production mutation/deploy without explicit scoped approval.
- Preserve document-intake guards, real OCR, deterministic financial extraction, support/legal
  accuracy, release headers, and secret scanning.
- Existing slug URLs remain where possible to avoid unnecessary redirect churn.
- All production copy must be true. Unimplemented capabilities are not advertised.
- Generated feature pages are regenerated from source; `deploy/` is never hand-edited.
- Every phase passes its own gates and leaves the release build working.

## Phases

1. **Community catalogue and local tools** — add the two local financial adapters, prune the
   catalogue to 36 executable tools, correct PDF-to-Excel, remove cloud AI and AI provider code.
2. **Remove paid/account systems** — delete plans, auth, quotas, billing, receipts, Supabase usage,
   paid release checks, and dead routes; add the forward database teardown.
3. **Redesign and SEO** — produce mockups for approval, implement the light colourful task-first
   system, rebuild homepage/tool pages, update brand assets, implement the SEO contract.
4. **Donations** — build the Orders create/capture flow, donation page, community entry points, and
   tests; leave live approval to the owner.

Phases are sequential. Phase 3 includes a visual approval gate before production UI code is changed.

## Decisions for review

These are proposed calls, not choices the owner has already made:

1. Remove accounts/Clerk entirely, including the broken React cloud-history path, rather than keeping
   sign-in without billing.
2. Keep internal desktop device activation as distribution security.
3. Advertise 36 tools, which requires two new local financial adapters, rather than publishing only
   the 34 already-wired tools.
4. Keep local on-device OCR; “remove AI” means remove cloud-generative-AI tools/fallbacks.
5. Use one light theme rather than a colourful dark variant.
6. Donation presets of $3/$5/$10 USD with $5 default.
7. No ads and no donation ledger.

## Not proven by this design

- Search ranking outcomes.
- Live PayPal Orders capability for the production application until a real transaction is attempted.
- Production data teardown until the migration is applied with explicit approval.
- Any claim of Python-backed web execution.
