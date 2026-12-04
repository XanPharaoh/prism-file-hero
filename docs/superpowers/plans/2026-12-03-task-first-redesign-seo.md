# Task-first redesign and PDF SEO implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dark, generic site with an approved warm, colourful task grid and make every page competitive for clear PDF jobs without dishonest SEO.

**Architecture:** Lock a small light design system and shared shell first, then rebuild the homepage as the complete 36-tool catalogue, rebuild generated tool pages around an above-the-fold uploader, and finish with truthful metadata, structured data, sitemap, and routing checks.

**Tech Stack:** Static HTML, CSS custom properties, Tailwind-free utility aliases, vanilla JS, Playwright screenshots/browser tests, Vitest/jsdom.

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`

## Global Constraints

- Palette: canvas `#FFF9F2`, surface `#FFFFFF`, ink `#17202A`, muted `#5E6B73`, line `#E7E1D8`, action `#C43C2C`, action hover `#A82F23`.
- One light theme; no gradients, photographic hero slab, dark-mode transformation, or paid/AI copy.
- The 36 tools derive from `PRISM.ALL`; no second hard-coded catalogue.
- Every feature page shows its uploader before explanations. Every link must resolve.
- Metadata must be true, unique, and free of invented ratings, reviews, rankings, or AI claims.
- Do not begin production UI code until the mockup task has explicit owner approval.

## Review Focus

- the homepage must expose all 36 jobs without requiring a second catalogue page; search must never hide a real tool permanently.
- every tool page must keep `#tool-mount` semantics and its uploader above the fold on a 390×844 viewport.
- text/icon/button contrast must hold in the single forced-light design, including disabled and hover states.
- removed pages must not enter the sitemap or redirect to a misleading soft-404.
- titles/descriptions must be unique and accurate for tools whose names do not naturally include “PDF”.

---

### Task 1: Approval mockups only

**Files:**
- Create: `.superpowers/community-edition/mockups/home.html`
- Create: `.superpowers/community-edition/mockups/tool.html`
- Create: `.superpowers/community-edition/mockups/financial.html`

This task intentionally has no production-code test. It is a visual gate.

- [ ] **Step 1: Build the two mockups from the spec.** Each file is self-contained HTML with inline CSS and the approved palette/type scale; inline the proposed wordmark/icon SVGs so no production asset changes. Include desktop and mobile breakpoints in the same HTML.
- [ ] **Step 2: Capture evidence.** Use Playwright Chromium to save `home-desktop.png` (1440×1000), `home-mobile.png` (390×844), `tool-desktop.png`, and `tool-mobile.png` under `.superpowers/community-edition/mockups/`.
- [ ] **Step 3: Present and stop.** Show the mockups and images to the owner. Record approval or requested changes in the conversation and update the mockups. Do not begin Task 2 without explicit approval of the visual direction.

### Task 2: Design tokens, shared shell, and brand assets

**Files:**
- Modify: `site/assets/site.css`, `site/assets/tw.js`, `site/assets/site.js`, `site/assets/site.webmanifest`
- Modify: `site/assets/img/brand/favicon.svg`; regenerate `favicon.ico`, 16/32 PNGs, apple-touch icon, 192/512 icons, `og-image.png`
- Create: `scripts/build-brand-assets.mjs`
- Test: `tests/communityVisualSystem.test.ts`

**Interfaces:**
- Produces CSS variables `--bg`, `--surface`, `--ink`, `--muted`, `--line`, `--accent`, `--accent-hover`, `--tint-coral`, `--tint-amber`, `--tint-sky`, `--tint-mint`, `--tint-lavender`, `--tint-teal` with the spec values.
- Produces shared nav: wordmark (PDF legible), All tools (`/#tools`), Bank statements (`/financial.html`), Support (`/support.html`); one accessible mobile menu. Donation is added by the donation plan.

- [ ] **Step 1: Write failing visual-system tests.** Assert exact token values; `color-scheme: light`; no `prefers-color-scheme`, `linear-gradient`, or `radial-gradient` in production site CSS/HTML; no `#0b0f16` page background; wordmark SVG contains readable `PDF`; manifest theme/background match the light palette; nav exposes the four required destinations and no Pricing/Account/Pro links.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/communityVisualSystem.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Implement tokens and shell.** Replace the light/dark token sets with the single warm palette; remove dark-media overrides and legacy account/checkout styling. Update Tailwind aliases so existing utility classes map to the new surface/ink/line tokens. Rewrite `mountNav` and footer markup around the four destinations; preserve keyboard/Escape/focus behavior and existing mobile drawer mechanics. Use textContent, not interpolated HTML, for anything dynamic.
- [ ] **Step 4: Build brand assets.** Create a simple prism/document SVG with a legible PDF label in coral/amber/sky. `scripts/build-brand-assets.mjs` renders SVG sizes and a 1200×630 HTML social card through the installed Playwright Chromium; write the manifest colours.
- [ ] **Step 5: Verify.** `npx vitest run tests/communityVisualSystem.test.ts --pool=threads` → PASS; `node scripts/build-brand-assets.mjs` → exit 0 and all referenced files exist. Run the existing contrast browser check after Task 3.
- [ ] **Step 6: Commit.** `git add site scripts tests && git commit -m "feat(site): add the warm community design system and PDF brand"`

### Task 3: The complete task-first homepage

**Files:**
- Modify: `site/index.html`, `site/assets/site.js`, `site/assets/site.css`
- Test: `tests/communityHome.test.ts`
- Modify: `tests/e2e/site-visibility.mjs`

**Interfaces:**
- Produces `mountHomeCatalogue()` rendering 36 anchors from `PRISM.ALL`, grouped Organize, Convert, Optimize, Security, OCR, then Financial.
- Produces search input `aria-label="Search PDF tools"`; filters by name/tag; exact empty copy `No tool matches “{query}”.`

- [ ] **Step 1: Write failing DOM tests.** With the real `features.data.js`, assert 36 visible tool links and correct hrefs; PDF to Excel is in Convert with its plain name; search `excel` leaves PDF to Excel and any honest XLSX entries; search `zzzz` shows the exact empty sentence and no fake results; clearing restores 36; no demo/drop zone, Premium block, pricing link, “Explore all tools” doorway, or AI wording remains. Assert the financial band links all three financial tools.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/communityHome.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Rebuild the homepage.** Header; H1 `Every PDF tool you need. Free, in your browser.`; short support statement; search; group headings and tool tiles directly from `PRISM.ALL`; a distinct financial band; free/community section; support link; footer. Remove the old `#demo-window`, `#pdf-input`, job buttons, GSAP hero entrance, Premium section, and financial hero image. Each tile uses its own pale tint and simple icon; no tile depends on remote images.
- [ ] **Step 4: Style and verify interactions.** Add 2px hover lift, visible focus rings, reduced-motion handling, 2-column mobile grid and wider desktop grid. Remove obsolete demo CSS/JS. Run `npx vitest run tests/communityHome.test.ts --pool=threads` → PASS. Mutation: omit financial entries from `PRISM.ALL` → 36-link test fails.
- [ ] **Step 5: Real-browser check.** Serve `site/`; assert at 1440 and 390 that all group headings are reachable, no horizontal overflow, search works, tool tiles have accessible names, and no link is dead (spider same-origin hrefs).
- [ ] **Step 6: Commit.** `git add site tests && git commit -m "feat(site): put every free PDF task on the homepage"`

### Task 4: Tool pages with the uploader first

**Files:**
- Modify: `site/tools/generate-features.mjs`
- Modify: `site/assets/features.data.js` (SEO text fields/copy only; keep 36 slugs)
- Modify: `site/assets/tool.js`, `site/assets/site.css`
- Modify: `site/tools/generate-sitemap.mjs`
- Regenerate: `site/features/*.html`
- Test: `tests/communityToolPages.test.ts`

**Interfaces:**
- Produces catalogue fields `seoTitle` and `seoDescription` for every entry.
- Page order: brief breadcrumb/H1/promise; `#tool-mount`; result; How it works; local-processing note; related tools; footer.
- Metadata/title pattern from the spec; absolute canonical and social URLs.

- [ ] **Step 1: Write failing generated-page tests.** Generate to a temp directory. For every entry assert: H1 exact name; uploader precedes `How it works`; source has canonical `https://prismfilehero.com/features/<slug>.html`; OG/Twitter URL and image are absolute; title/description unique, 120-165 character descriptions, includes PDF intent in title or description; `BreadcrumbList` JSON-LD parses and ends at the visible H1; no Pro/pricing/AI wording. Assert the PDF to Excel page says XLSX and does not say bank statement.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/communityToolPages.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Add truthful SEO copy.** For each of 36 tools, write a unique `seoTitle` (≤65 chars) and `seoDescription` following the spec. Add PDF to tools whose names lack it (for example Watermark, Add Stamp or Badge) without keyword stuffing.
- [ ] **Step 4: Rewrite the generated template.** Compact light hero, immediate tool surface, local/free badge, no page-level CTA that scrolls to the same uploader. Insert safe JSON-LD with `<` escaped in JSON; add related links based on existing related slugs. Keep the `#tool-mount`/`.tool-run`/`.tool-result-dl` contracts for browser checks.
- [ ] **Step 5: Restyle the uploader.** Replace dark tool styles with white bordered cards, coral Run button, clear drop target, readable error/review/warning states, mobile stacked layout. Preserve disabled, drag, working, result, and error states.
- [ ] **Step 6: Regenerate and verify.** `node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`; `npx vitest run tests/communityToolPages.test.ts --pool=threads` → PASS. In a real browser at 390×844 assert the uploader is visible before the first explanatory heading on Merge PDF and PDF to Excel.
- [ ] **Step 7: Commit.** `git add site tests && git commit -m "feat(site): make every tool page upload-first and PDF-searchable"`

### Task 5: Core pages, sitemap, and routing

**Files:**
- Modify: `site/financial.html`, `site/support.html`, `site/legal.html`, `site/404.html`
- Delete: `site/tools.html`
- Modify: `site/tools/generate-sitemap.mjs`, `scripts/build-release.mjs`
- Test: `tests/communitySeoRouting.test.ts`

**Interfaces:**
- Indexable inventory: `/`, 36 features, `/financial.html`, `/support.html`, `/legal.html` = 40 sitemap URLs.
- Redirects: `/tools.html → /#tools`; five former paid pages `→ /#free`; removed tools and missing files 404.

- [ ] **Step 1: Write failing route/SEO tests.** Assert exactly 40 unique sitemap URLs, `/` listed once and `/index.html` absent, no removed/noindex pages; each sitemap page exists and has a self-canonical; support/legal/financial have unique titles/descriptions and absolute OG URLs; `/donate.html` absent and noindex; homepage has valid `WebApplication` JSON-LD with `price: "0"` and no rating/review; 404 has noindex; release router includes the exact redirect table and does not catch all missing paths.
- [ ] **Step 2: Run to fail.** `npx vitest run tests/communitySeoRouting.test.ts --pool=threads` → FAIL.
- [ ] **Step 3: Restyle and correct core pages.** Financial becomes `Bank statement and ledger tools` with three truthful local tool cards. Support/legal use the new shell and retain Formspree/privacy/security truth. 404 says the page may have been removed and links to `/#tools`. Add canonical/social metadata where missing.
- [ ] **Step 4: Fix sitemap/routing.** Generate one root URL, exclude noindex/deleted pages, ensure the generator's dedupe is canonical. Replace `/download.html` pricing redirect with the final honest route; add the six retired-page redirects to `_worker.js`; keep asset-store resolution so unknown files stay 404.
- [ ] **Step 5: Verify and commit.** `node site/tools/generate-sitemap.mjs`, run the tests → PASS, `npm run release:build && npm run check:release` → PASS. Probe every redirect and a missing URL in the local Pages runtime. Commit `feat(site): finish the colourful SEO shell and route table`.

### Task 6: Responsive, accessibility, and browser acceptance

**Files:**
- Modify: `tests/e2e/site-visibility.mjs`
- Add: `tests/e2e/community-redesign.mjs`
- Documentation: append verified evidence to `docs/audit/baseline.md`

- [ ] **Step 1: Add browser assertions.** At 1440×1000 and 390×844, verify no horizontal scroll; nav/search/tool links keyboard reachable; focus visible; all text ≥4.5:1 and large text ≥3:1 against actual computed backgrounds; buttons/drop states/icons ≥3:1; homepage and one page in each tool category render with uploader present; a real local tool still produces a download; forced OS dark preference does not alter production colours.
- [ ] **Step 2: Run the complete gate.**
  - `npx tsc --noEmit && npm run typecheck --prefix worker`
  - `npm test`
  - `npm run build:financial && node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`
  - `npm run check:asset-integrity`
  - `npm run release:build && npm run check:release`
  - `node tests/e2e/community-redesign.mjs`
- [ ] **Step 3: Record.** Save screenshots under `evidence/community-redesign/`, append exact pass counts and viewport results to baseline, and state any visual checks not performed. Commit `test(site): verify the task-first redesign across viewports`.
