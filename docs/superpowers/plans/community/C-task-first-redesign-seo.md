# Plan C — Task-first redesign and PDF SEO Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Read `00-execution-guide.md` first. Plans A and B must be complete.

**Goal:** Replace the dark site with the approved warm, colourful task grid and make every page honest and competitive for clear PDF searches.

**Architecture:** Owner-approved mockups → tokens and shared shell → brand assets → homepage catalogue from `PRISM.ALL` → SEO copy data → upload-first tool template → core pages, sitemap, and routing → browser acceptance.

**Tech Stack:** Static HTML, CSS custom properties, Tailwind-free utility aliases, vanilla JS, Playwright, Vitest/jsdom.

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`

## Global Constraints

- Palette and tokens: see the guide (includes `--line-strong: #8A8178` for control borders).
- One light theme: `color-scheme: light`, no `prefers-color-scheme`, no gradients, no photo hero, no paid or AI copy.
- Fonts: Outfit (display), Geist (body), Geist Mono, all self-hosted. Card radius 14–18 px, fine border, no heavy shadow.
- The 36 tools come from `PRISM.ALL` only.
- Every tool page shows its uploader before any explanation. Every link resolves.
- Metadata is true and unique. No ratings, reviews, rankings, or AI claims.
- **No production UI code before the owner approves the C1 mockups in writing.**

## Review Focus

- The homepage exposes all 36 jobs. Search hides nothing permanently: clearing it brings back 36 (C4).
- `#tool-mount` keeps its semantics, and its top is at `y < 520` at 390×844 (C6, C8).
- Contrast holds for text, icons, buttons, control borders, and hover/disabled states (C2, C8).
- Removed pages are absent from the sitemap and return a true 404, not a soft 404 (C7).
- Titles and descriptions are unique and mention PDF intent even when the tool name does not (C5).

---

### Task C1: Approval mockups only (visual gate)

**Files:** Create `.superpowers/community-edition/mockups/home.html`, `tool.html`, `financial.html`, plus 6 PNGs in the same folder.

- [x] **Step 1:** Build 3 self-contained HTML files (inline CSS and inline SVG wordmark/icons, no production asset changes) using the palette, fonts, and spec order:
  - `home.html`: nav; H1 `Every PDF tool you need. Free, in your browser.`; search; 5 groups (33 tiles); a financial band (3 tiles); a free/community section; a support/donation invitation; footer.
  - `tool.html` (use Merge PDF): breadcrumb, H1, one-line promise, uploader + Run, result area, "How it works", local-processing note, related tools.
  - `financial.html`: `Bank statement and ledger tools` with 3 cards.
- [x] **Step 2:** Use Playwright Chromium to save `home-desktop.png`, `tool-desktop.png`, `financial-desktop.png` (1440×1000) and `home-mobile.png`, `tool-mobile.png`, `financial-mobile.png` (390×844).
- [x] **Step 3:** Open each PNG yourself and check: no horizontal overflow, the tool uploader is visible in `tool-mobile.png`, and no text is cut off. Fix and re-shoot until all three checks hold.
- [x] **Step 4: STOP.** Show the owner the 6 images and ask: "Approve this visual direction, or what should change?" Record the answer in `docs/superpowers/plans/notes/C-discovery.md`. Repeat Steps 1–4 for every requested change. Do not start C2 without the word "approve" (or equivalent) from the owner.

---

### Task C2: Design tokens and shared shell

**Files:** Modify `site/assets/site.css`, `site/assets/tw.js`, `site/assets/site.js`. Create `tests/communityVisualSystem.test.ts`.

- [x] **Step 1: Write the tests:**
  - Exact token values for `--bg`, `--surface`, `--ink`, `--muted`, `--line`, `--line-strong`, `--accent`, `--accent-hover`, `--tint-coral`, `--tint-amber`, `--tint-sky`, `--tint-mint`, `--tint-lavender`, `--tint-teal` (use the tint values from the approved mockup; write them in C-discovery).
  - `:root` has `color-scheme: light`.
  - No `prefers-color-scheme`, `linear-gradient`, `radial-gradient`, or `#0b0f16` in any production site CSS or HTML.
  - `input`, `select`, `.dropzone` (or the existing drop target class), and the search box use `var(--line-strong)` for their border.
  - Nav contains wordmark → `/`, `All tools` → `/#tools`, `Bank statements` → `/financial.html`, `Support` → `/support.html`. Nav contains none of Pricing/Account/Pro/Upgrade/Sign in. **Do not assert an exact link count** (Plan D adds one).
  - A pure `contrast(hexA, hexB)` helper (put it in `tests/helpers/contrast.ts`) confirms: ink/bg ≥ 4.5, muted/bg ≥ 4.5, muted/surface ≥ 4.5, white/accent ≥ 4.5, white/accent-hover ≥ 4.5, line-strong/bg ≥ 3, line-strong/surface ≥ 3.
- [x] **Step 2:** Run `npx vitest run tests/communityVisualSystem.test.ts --pool=threads`. Expect: FAIL.
- [x] **Step 3:** Replace the light/dark token sets with the single palette. Delete the dark media overrides and any leftover account/checkout styles. Map the Tailwind aliases in `tw.js` to the new surface/ink/line tokens.
- [x] **Step 4:** Rewrite `mountNav` and the footer around those destinations. Keep keyboard, Escape, focus-return, and drawer behaviour. Use `textContent` for anything dynamic.
- [x] **Step 5:** Run. Expect: PASS.
- [x] **Step 6:** Commit `feat(site): add the warm community design system`.

---

### Task C3: Brand assets

**Files:** Modify `site/assets/img/brand/favicon.svg` and `site/assets/site.webmanifest`. Regenerate `favicon.ico`, the 16/32 PNGs, apple-touch, the 192/512 icons, and `og-image.png`. Create `scripts/build-brand-assets.mjs`. Extend `tests/communityVisualSystem.test.ts`.

- [x] **Step 1: Add tests:** the favicon SVG contains a `<text>` (or path group with `aria-label`) reading `PDF`; manifest `theme_color` = `#C43C2C` and `background_color` = `#FFF9F2`; every icon path referenced in the manifest and HTML `<link rel=icon>` exists on disk.
- [x] **Step 2:** Run. Expect: FAIL.
- [x] **Step 3:** Make the SVG a simple prism/document mark with a legible `PDF` label in coral/amber/sky, taken from the approved mockup.
- [x] **Step 4:** `build-brand-assets.mjs` renders the SVG to every PNG size and a 1200×630 social card (an HTML page screenshotted with the installed Playwright Chromium), and writes the ICO. Update the manifest colours.
- [x] **Step 5:** Run `node scripts/build-brand-assets.mjs` (expect exit 0), then run the tests. Expect: PASS.
- [x] **Step 6:** Open `og-image.png` and check that the wordmark and `PDF` are readable. Commit `feat(site): add the PDF-legible brand assets`.

---

### Task C4: Task-first homepage

**Files:** Modify `site/index.html`, `site/assets/site.js`, `site/assets/site.css`, `tests/e2e/site-visibility.mjs`. Create `tests/communityHome.test.ts`.

**Interfaces — Produces:** `mountHomeCatalogue()` in `site.js`. Search input `aria-label="Search PDF tools"`. Empty text exactly `No tool matches “{query}”.` (curly quotes, `{query}` replaced and set via `textContent`).

- [x] **Step 1: Write the DOM tests** with the real `features.data.js`:
  - 36 visible tool links, each `href` = `features/<slug>.html`.
  - Group headings in order: Organize, Convert, Optimize, Security, OCR; then a financial band containing all 3 financial links.
  - `PDF to Excel` appears under Convert.
  - Search `excel` → `pdf-to-excel` is visible, and every visible tile's name or tag contains `excel` (case-insensitive).
  - Search `zzzz` → the exact empty sentence appears and 0 tiles are visible.
  - Clearing the search → 36 visible again.
  - Search `<img src=x>` → no `img` element is created (`textContent` safety).
  - Elements `#tools` and `#free` exist.
  - None of `#demo-window`, `#pdf-input`, Premium, pricing link, `Explore all tools`, or `/\bAI\b/`.
  - The `h1` text is exactly `Every PDF tool you need. Free, in your browser.`
- [x] **Step 2:** Run `npx vitest run tests/communityHome.test.ts --pool=threads`. Expect: FAIL.
- [x] **Step 3:** Rebuild `index.html` in the spec order. Delete `#demo-window`, `#pdf-input`, the job buttons, the GSAP hero entrance, the Premium section, the financial hero image, and their CSS/JS. Each tile uses its group's pale tint and a simple inline icon (no remote images).
- [x] **Step 4:** Styles: 2 px hover lift, visible `:focus-visible` ring, `@media (prefers-reduced-motion: reduce)` disables the lift, 2-column grid under 640 px, wider grid on desktop.
- [x] **Step 5:** Run. Expect: PASS.
- [x] **Step 6: Mutation.** Filter out `group === 'financial'` inside `mountHomeCatalogue` → the 36-link test FAILS → undo → PASS.
- [x] **Step 7: Browser check.** Serve `site/`. At 1440×1000 and 390×844: all headings are reachable, `document.documentElement.scrollWidth <= innerWidth`, search works, every tile has an accessible name, and a same-origin spider of every `href` returns 200 or one of the guide's redirects.
- [x] **Step 8:** Commit `feat(site): put every free PDF task on the homepage`.

---

### Task C5: Truthful SEO copy data

**Files:** Modify `site/assets/features.data.js`. Create `tests/communitySeoCopy.test.ts`.

**Rules for every entry:**
- `seoTitle` ≤ 65 chars, pattern `{Tool name} Free Online | Prism File Hero`. If the name has no "PDF", add it naturally once: `Watermark PDF Free Online | Prism File Hero`, `Add Stamp or Badge to PDF Free Online | Prism File Hero`.
- `seoDescription` 120–165 chars (aim for 145–160). It says the task, the input, the output, and "free". No "best", "#1", "AI", "unlimited cloud", or ratings.
- `pdf-to-excel` description mentions XLSX and does not say "bank". `bank-statement-to-xlsx` description may mention bank statements and reconciliation.

- [x] **Step 1: Write the tests:** 36 `seoTitle` values, unique, ≤ 65; 36 `seoDescription` values, unique, length within 120–165; `/pdf/i` appears in the title or the description; banned words are absent; the `pdf-to-excel` rules hold.
- [x] **Step 2:** Run. Expect: FAIL.
- [x] **Step 3:** Write the 72 strings. Work one group at a time and rerun the test after each group.
- [x] **Step 4:** Run. Expect: PASS. Commit `feat(site): add unique PDF-intent titles and descriptions`.

---

### Task C6: Upload-first tool template and uploader restyle

**Files:** Modify `site/tools/generate-features.mjs`, `site/assets/tool.js`, `site/assets/site.css`. Regenerate `site/features/*.html`. Create `tests/communityToolPages.test.ts`.

- [ ] **Step 1: Write the tests** (generate into a temp dir via `PRISM_FEATURE_OUT`). For every entry:
  - `h1` text equals the tool name.
  - `#tool-mount` appears in the source **before** the heading `How it works`.
  - `<link rel="canonical" href="https://prismfilehero.com/features/<slug>.html">`.
  - `og:url`, `og:image`, and `twitter:image` are absolute `https://prismfilehero.com/...`.
  - `<title>` equals `seoTitle`; `meta[name=description]` equals `seoDescription`.
  - The `BreadcrumbList` JSON-LD parses, its last item name equals the `h1`, and the raw JSON contains no unescaped `<`.
  - Related links point at existing slugs in the same group.
  - No Pro/pricing/AI wording, and no in-page CTA whose `href` is `#tool-mount`.
  - `.tool-run` and `.tool-result-dl` hooks still exist.
- [ ] **Step 2:** Run. Expect: FAIL.
- [ ] **Step 3:** Template order: breadcrumb → H1 → one-line promise → small `Free · Runs in your browser` badge → `#tool-mount` → result → How it works → local-processing note → related tools → footer. Build the JSON-LD with `JSON.stringify(obj).replace(/</g, '\\u003c')`.
- [ ] **Step 4:** Uploader styles: white card with a `--line-strong` dashed drop target, coral Run button, clear error/review/warning colours (each text ≥ 4.5:1), stacked layout on mobile. Keep the disabled, drag-over, working, result, and error states.
- [ ] **Step 5:** Regenerate: `node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`. Run the tests. Expect: PASS.
- [ ] **Step 6: Browser check** at 390×844 on `merge-pdf` and `pdf-to-excel`: `document.querySelector('#tool-mount').getBoundingClientRect().top < 520`, and it is above the first `h2`.
- [ ] **Step 7:** Commit `feat(site): make every tool page upload-first and PDF-searchable`.

---

### Task C7: Core pages, sitemap, and routing

**Files:** Modify `site/financial.html`, `site/support.html`, `site/legal.html`, `site/404.html`, `site/tools/generate-sitemap.mjs`, `scripts/build-release.mjs`. Delete `site/tools.html`. Create `tests/communitySeoRouting.test.ts`.

- [ ] **Step 1: Write the tests:**
  - The sitemap has exactly the 40 guide URLs, unique; `/` once; no `/index.html`, `/donate.html`, `/404.html`, or removed slug.
  - Every sitemap page exists and has a self-referencing canonical.
  - `financial`/`support`/`legal` have unique titles and descriptions and absolute OG URLs.
  - Homepage JSON-LD `@type` is `WebApplication`, `offers.price` is `"0"`, and there is no `aggregateRating` or `review`.
  - `404.html` has `<meta name="robots" content="noindex">` and links to `/#tools`.
  - The router has exactly the 7 guide redirects (all 301) and no catch-all that turns unknown paths into 200.
  - `site/tools.html` does not exist.
- [ ] **Step 2:** Run. Expect: FAIL.
- [ ] **Step 3:** Pages: Financial becomes `Bank statement and ledger tools` with 3 true cards. Support and legal use the new shell and keep the Formspree, privacy, and security text. 404 says `This page may have been removed.` and links to `/#tools`. Add canonical/social meta where it is missing.
- [ ] **Step 4:** Sitemap: one root URL, exclude noindex and deleted pages, dedupe by canonical. Router: add `/tools.html → /#tools`. Keep asset-store resolution so unknown files stay 404.
- [ ] **Step 5:** Run the tests, then `npm run release:build && npm run check:release`. Expect: PASS.
- [ ] **Step 6: Runtime probe.** In the local Pages runtime, run `curl -sI` on each of the 7 redirect sources (expect `301` and the right `location`), on `/features/compare-pdf.html` (expect `404`), and on `/nope.html` (expect `404`). Paste the output into C-discovery.
- [ ] **Step 7:** Commit `feat(site): finish the colourful SEO shell and route table`.

---

### Task C8: Responsive, accessibility, and browser acceptance

**Files:** Modify `tests/e2e/site-visibility.mjs`. Create `tests/e2e/community-redesign.mjs`. Append to `docs/audit/baseline.md`. Screenshots go in `evidence/community-redesign/`.

- [ ] **Step 1: Write the browser script.** At 1440×1000 and 390×844:
  - No horizontal scroll on `/`, one tool page per group (6 pages), `/financial.html`, `/support.html`, `/legal.html`, `/404.html`.
  - Tab order reaches nav, search, and tool links; `:focus-visible` outline is visible (screenshot it).
  - For every visible text node, the computed colour vs the computed background is ≥ 4.5 (≥ 3 for ≥ 24 px or ≥ 18.66 px bold). Buttons, drop target borders, and icons are ≥ 3.
  - Emulate `colorScheme: 'dark'` → the body background is still `rgb(255, 249, 242)`.
  - Run a real local tool (Merge PDF with two fixture PDFs) → a download appears.
- [ ] **Step 2: Full gate:** `npx tsc --noEmit && npm run typecheck --prefix worker`; `npm test`; `npm run build:financial && node site/tools/generate-features.mjs && node site/tools/generate-sitemap.mjs && node site/tools/asset-version.mjs`; `npm run check:asset-integrity`; `npm run release:build && npm run check:release`; `node tests/e2e/community-redesign.mjs`.
- [ ] **Step 3:** Save screenshots. Append pass counts, viewports, and an explicit list of visual checks **not** performed to the baseline. Commit `test(site): verify the task-first redesign across viewports`.
