# Plan C discovery notes

Written during Plan B, before any Plan C task, so the design and SEO tasks start from measurements rather
than from the assumption that a `.html` URL is the URL a visitor gets.

## Cloudflare Pages canonicalises away the extension with a 308 (measured 2026-12-03)

Probed against the built artifact with `npx wrangler pages dev deploy --port 8791` + `curl -sI` (full table in
`B-discovery.md`):

```
/features/merge-pdf.html   308 → /features/merge-pdf     (200 after the hop)
/tools.html                308 → /tools
/financial.html            308 → /financial
/features/merge-pdf        200
```

So today, on every real page, the extensionless form is the canonical URL **as far as the host is
concerned** — and the site disagrees with itself about it:

- `site/features/*.html` (generated) emits `<link rel="canonical" href="https://prismfilehero.com/features/<slug>.html">`
  and `<meta property="og:url" content="…/<slug>.html">`;
- `site/sitemap.xml` lists the `.html` forms;
- internal links in the pages and in `site/assets/site.js` are `.html` too.

Every one of those is a URL that answers 308. The page is not broken — it resolves in one hop — but the
signal sent to a crawler is "the canonical address of this document is something that redirects", and every
internal click pays a redirect.

## What Plan C has to decide, deliberately, in one place

Plan C's task-first redesign and SEO work should pick **extensionless as the canonical form** and make the
three sources agree, because that is the form the host already redirects to:

1. **Canonicals + `og:url`** in the generator (`site/tools/generate-features.mjs`) → drop `.html`.
2. **Sitemap URLs** (`site/tools/generate-sitemap.mjs`) → same form as the canonicals, or the two disagree
   again.
3. **Internal links** — the nav and footer in `site/assets/site.js`, every hand-written page, and the
   generated pages → extensionless, so ordinary navigation stops costing a 308.
4. **The `.html` URLs must keep working.** Plan B's redirect table proves the router is the place to do
   that; a 301 from `/tools.html` to `/tools` is a permanent, cacheable statement, and it is the only way a
   bookmark or an old search hit arrives without a hop through a redirect chain. Do not solve this by
   deleting the 308 path's target.
5. **Two pages are absent from the sitemap today** — `support.html` and `legal.html` (the core list was
   `["", "tools", "financial"]` before Plan B, and Plan B only removed `pricing`). If Plan C's SEO strategy
   wants them advertised, add them as a decision with a test row, not as a side effect of the URL change.

`tests/communityCatalogue.test.ts` (sitemap case), `tests/seoMetadata.test.ts`, `tests/communityFreeSite.test.ts`
and `site/tools/generate-features.mjs` all assert the `.html` form. Plan C changes them together; a change to
only one of them makes the site contradict itself about its own URLs, which is the failure this note exists
to prevent.

No Plan C file has been touched to write this. The 308 is host behaviour, identical in production Pages, and
it is why the extensionless retired paths had to be added to `REDIRECTS` during B1.

## C1: the mockups, and the numbers they were built from (measured 2026-12-03)

Mockups and screenshots are throwaway approval artifacts in the plan's ignored workspace, not production
files: `.superpowers/sdd/C-task-first-redesign-seo/mockups/{home,tool,financial}.html` plus 9 PNGs
(the 6 the plan names, and 3 full-page shots so the whole design can be judged, not just its first screen).
Regenerate with `node .superpowers/sdd/C-task-first-redesign-seo/make-mockups.mjs && node …/shoot.mjs`.
The tile list is read from `site/assets/features.data.js` at build time, so all 36 names, slugs and tags are
the shipped ones — nothing in the mockup is invented.

**The tint set C2 must assert** (chosen here, measured with the WCAG relative-luminance formula in
`…/contrast.mjs`; every pair at or above its floor):

| Token | Value | Icon mark on it | mark:tile ratio |
|---|---|---|---|
| `--tint-coral` (Organize) | `#FBE7E2` | `#C43C2C` | 4.37:1 |
| `--tint-amber` (Convert) | `#FCEFD6` | `#A8630B` | 4.14:1 |
| `--tint-sky` (Optimize) | `#E2EEF9` | `#1F5FA8` | 5.47:1 |
| `--tint-mint` (Security) | `#DFF2E6` | `#17713E` | 5.18:1 |
| `--tint-lavender` (OCR) | `#E9E6F8` | `#5B44B8` | 5.78:1 |
| `--tint-teal` (Financial) | `#DAEFEF` | `#0F6E74` | 5.02:1 |

Text pairs, same script: ink/bg 15.73, muted/bg 5.25, muted/surface 5.49, white/accent 5.21,
white/accent-hover 6.78, line-strong/bg 3.66, line-strong/surface 3.82, ink/tint-coral 13.81,
muted/tint-coral 4.61, ink/tint-teal 13.77, muted/tint-teal 4.59 — all ≥ their floor (4.5 text, 3 non-text).
Tile text always sits on `--surface`, never on a tint; only the 40 px icon chip is tinted, which is why the
muted-on-tint numbers are reported but not load-bearing.

**Measured layout facts** (Playwright Chromium, viewport screenshots, `shoot.mjs`):

| shot | tiles | horizontal overflow | uploader top | clipped tiles |
|---|---|---|---|---|
| home-desktop 1440×1000 | 36/36 | 0 px | — | 0 |
| home-mobile 390×844 | 36/36 | 0 px | — | 0 |
| tool-desktop 1440×1000 | 3 related | 0 px | 294 | 0 |
| tool-mobile 390×844 | 3 related | 0 px | 291 | 0 |
| financial-desktop 1440×1000 | 3 | 0 px | — | 0 |
| financial-mobile 390×844 | 3 | 0 px | — | 0 |

`tool-mobile`'s uploader at y=291 is the C6/C8 `y < 520` target with 229 px to spare, so the upload-first
template has room for the badge and one promise line and still lands above the fold.

Three things the first render got wrong and the screenshots caught (recorded because C2–C8 will re-tread them):
a skip link that was visible instead of focus-only; a nav whose flex row was never applied, so the wordmark
and links stacked; and a ≤420 px rule that hid the whole tile label instead of just its tag line, leaving
nameless boxes on mobile. All three are fixed in the generator; the mobile tiles now keep the tool name and
drop only the tag.

**Two copy/count facts for the owner, not blockers:**
- The catalogue's real name is `Add Stamp Badge`; the execution guide's table calls it "Add Stamp or Badge".
  The mockup uses the shipped name. C5 writes titles from the data file, so the guide's table is what is stale.
- The mock nav already shows "Buy me a coffee" → `/donate`, which Plan D builds. C2's test therefore checks
  required and banned links rather than a count, exactly as the guide requires.

## C1 approval (owner, 2026-12-03)

Asked "Approve this visual direction, or what should change?" against the 6 required screenshots plus 3
full-page shots. The owner chose **Approve — start C2**, i.e. the warm canvas, the per-group tint set above,
the upload-first tool page, and the mobile tile grid are the approved direction, unchanged. That is the gate
Plan C1 Step 4 and the guide's owner-only row required; C2 onward may now edit production UI. The approved
tint hexes are the ones C2's token test asserts, and `--line-strong: #8A8178` is approved with them.

## C2: what the warm canvas actually measured at (rendered 2026-12-04)

`node .superpowers/sdd/C-task-first-redesign-seo/render-check.mjs` serves `site/` on :8123 and walks every
leaf text element in a real Chromium, compositing its ancestor backgrounds onto the ground it really paints
on. 8 pages × 1440×1000 and 390×844 = 16 views: **0 strings below 4.5:1, 0 px of horizontal overflow, 0
pageerrors, body computes to `rgb(255, 249, 242)` everywhere, and the footer year is filled by
`textContent`.** Lowest pair per view: home 4.95:1, feature pages / tools / financial / support 5.21:1,
legal and 404 4.98:1. Live nav destinations resolved in the DOM: `#main`, `/`, `/#tools`, `/financial`,
`/support` — all extensionless, as the 308 ruling requires.

**Two findings the later tasks need.**

1. **GSAP re-serialises the inline styles it animates.** After the hero reveal, `site/index.html`'s lede
   reads `style="color: rgb(182, 191, 203); translate: none; …"`, so an attribute-substring rule written
   against `color:#b6bfcb` stops matching the moment the page settles. The bridge therefore lists both
   spellings. C4 deletes the GSAP hero entrance, and the `rgb()` half of that selector list with it; C6 and
   C7 must not reintroduce an animator that rewrites inline paint.
2. **`--accent` on `--tint-coral` is 4.37:1** — short of the 4.5:1 text floor. `--accent-hover` on the same
   tint is 5.69:1, so small coral type on a tint uses `--accent-hover` (the demo's PDF chip does now). C6
   needs the same rule for its coral Run button label and any tint-sitting caption: check the pair, don't
   assume the mark clears 4.5 on its own tint.

The bridge also converts the last inline dark grounds (`#0b0f16`, `#151b25`, `#12161c`, `#10231b`) to the
warm canvas instead of leaving dark islands on a light page, and re-inks the white type written for them.
One cosmetic consequence: hiding the old dark-theme hero photographs leaves a vertical gap above the
filters on `tools.html` — `site/tools.html` is deleted by C7, so it is not patched twice.

## C3: the brand, generated from one file (measured 2026-12-04)

`site/assets/img/brand/favicon.svg` is now the only hand-written brand source: a coral (`#C43C2C`) tile, three
pale document bars in the tint set, and `PDF` as a real `<text>` node. `node scripts/build-brand-assets.mjs`
rasterises it in Chromium to favicon-16x16 / favicon-32x32 (rounded, RGBA), apple-touch-icon 180 / icon-192 /
icon-512 (square, because iOS and maskable slots clip a rounded tile to black), a 16+32+48 PNG-compressed ICO,
and a 1200×630 social card built from an HTML page that loads the real `fonts.css`. Rebuilding produces
byte-identical files (md5 of all eight brand files matched across runs), so the committed binaries cannot
drift from the SVG.

Legibility was checked where the mark is actually seen, not assumed: `favicon-proof.mjs` composites the real
16 px raster into a mock tab strip on light (`#dee1e6`) and dark (`#202124`) chrome next to an 8× nearest-
neighbour enlargement — 5/5 images decoded at true natural size, 0 request failures, `PDF` readable in both
strips. The first version of that proof used `file://` and reported `0x0` for every image; a probe that
silently renders nothing is the failure mode to watch for in C8's browser gates too.

Two debts the render made visible, both already owned elsewhere in the plan: 42 `theme-color` metas still say
`#0b0f16` (C4/C6/C7 rewrite the files holding them), and `og:image` is relative on the 6 core pages but
absolute on the 36 feature pages (C7 settles the canonical form).

## C4: the homepage became the catalogue (measured 2026-12-04)

`site/index.html` now carries the spec's order and nothing else: task-led hero with a labelled search box,
five chapters of tiles, the three-tile financial band, the free statement, the support invitation. The tiles
are rendered by `mountHomeCatalogue()` in site.js from `PRISM.ALL`, each one an `<a href="/features/<slug>">`
with its group's tint on the 40 px icon chip. The demo window, `#pdf-input`, the job buttons, the GSAP hero
entrance, the financial hero image and the tools doorway are gone, together with their CSS and 200 lines of
demo JS; the homepage no longer loads an animation library at all.

**Measured in the browser** (`node tests/e2e/site-visibility.mjs`, rewritten to 50 checks, all passing at
1440×1000 and 390×844): 36 tiles on the page and 36 visible; chapter headings in contract order; every tile
has an accessible name; 0 px horizontal overflow; `color-scheme` is `light` and the body paints
`rgb(255, 249, 242)`; tile name 15.7:1 and summary 5.5:1 on the tile; icon mark on its tint ≥3:1 for all six
groups; `excel` shows `pdf-to-excel` and nothing unrelated; `zzzz` leaves 0 tiles and says
`No tool matches “zzzz”.`; a `<img src=x onerror=alert(1)>` query creates no element; clearing restores 36;
and a same-origin spider of every link in `main`, the nav and the footer returns 200 for all of them. The
local server maps `/features/merge-pdf` → `features/merge-pdf.html`, the way Pages does, so the spider tests
the link form the site actually ships rather than a shape only the test understands.

**One defect only the screenshots caught:** at 390 px the fixed nav pill overlapped the top of the `h1`
(`pt-16` = 64 px against a pill that ends near 72 px). The hero now starts at `pt-28 md:pt-36`. No assertion
saw it — the heading was present, reachable and readable; it was simply behind the pill. C8 should keep
screenshot review, not only numeric checks, in its acceptance list.

**Left for the tasks that own them:** homepage JSON-LD (`WebApplication`, `offers.price = "0"`, no
`aggregateRating`) is C7 Step 1's assertion and is not on the page yet; `mountTools()` and `mountFinBand()`
now serve only `site/tools.html`, which C7 deletes; `mountTicker()` already serves nothing, because no page
carries `[data-ticker]`.

## C5: the copy data, and what the length rules could not catch (2026-12-04)

`site/assets/features.data.js` now carries `seoTitle` and `seoDescription` for all 36 tools: 36 unique titles
of `≤65` characters in the form `{shipped name}[ PDF] Free Online | Prism File Hero`, and 36 unique
descriptions of 120–165 characters that name the task, the input, the output and the word "free". Nothing here
is wired into a page yet — C6's template is what emits them into `<title>`, the meta description and og/twitter
tags — so the data file is the only place to review the wording.

The brief's own rules were not enough to keep the copy honest. Every description passed the length band, the
uniqueness check and the banned-word scan while still reading like filler: `rotate-pdf`, `pdf-to-plain-text`
and `protect-pdf` each had eleven or fewer distinct meaningful words. `tests/communitySeoCopy.test.ts` therefore
adds a content floor (≥12 distinct words of four or more letters, minus a stop list) alongside the brief's
rules; it is the assertion that did the work, and it is the one a later copy pass should not soften.

Two copy decisions that were not in the brief: titles always open with the shipped tool name, so the plan's
example "Add Stamp or Badge to PDF Free Online" became "Add Stamp Badge PDF Free Online | Prism File Hero"
(the guide's "or" name does not exist in the catalogue — the same stale row C1 already recorded); and
`bank-statement-to-xlsx` must say "bank statement" in its description, because the two spreadsheet tools are
the pair a person and a search engine are most likely to confuse.

## C6: upload-first tool pages, and the states a visitor can actually reach (measured 2026-12-04)

The generator now writes the spec's order: breadcrumb → `h1` → one-line promise → `Free · Runs in your
browser` badge → `#tool-mount` → result area → How it works → local-processing note → related tools → footer.
`<title>` and the meta description come from C5's `seoTitle`/`seoDescription`, `theme-color` is `#C43C2C`, the
canonical/og:url/breadcrumb/related URLs are extensionless, and a `BreadcrumbList` JSON-LD block is built with
`JSON.stringify(…).replace(/</g,'\\u003c')` so no tag can break out of the script. GSAP, ScrollTrigger, the
gradient hero, the dark inline styles and the bottom "use this tool" CTA are gone from the template.

Measured at 390×844 (`c6-check.mjs`): `#tool-mount` sits at **y=272 on merge-pdf and y=298 on
pdf-to-excel**, both far above the C6/C8 target of 520 and above the first `h2` (y=766 / y=792). 0 px
overflow, and the lowest text pair in idle, loaded, result and error states is 5.21:1.

`state-sweep.mjs` walked all 36 pages with real PDFs and reported which states a visitor reaches: **17 pages
produce a result card, 19 produce an error card, 0 strings below 4.5:1**. The error card measures 5.69:1
(`--accent-hover` on `--tint-coral`), which is why that pair is now a gated floor in
`tests/communityVisualSystem.test.ts` rather than a guess. The review-required state (`.tool-error-list` plus
the "Unverified draft" hint) was **not** reachable with a blank fixture — C8 has to drive it with a real
unbalanced statement, and until then its colours rest on the token floors, not on a measurement.

Two template decisions worth keeping visible: related links are filtered to the tool's own group inside the
generator (the data's `related` arrays cross groups in twenty places, and `features.data.js` is C5's file), and
the Run button keeps the tool's own name rather than lowercasing it, because "Run merge pdf" mislabels the
primary action on a page that is otherwise naming the tool correctly everywhere else.

## C7: what is indexed, what redirects, and what the router actually answered (probed 2026-12-04)

`site/tools.html` is gone. The homepage is the catalogue, so the retired page redirects in both spellings and
the sitemap now lists **40 extensionless URLs**: `/`, `/financial`, `/support`, `/legal` and the 36 feature
pages. `generate-sitemap.mjs` no longer emits `.html`, so the sitemap and every page's own canonical agree for
the first time — the disagreement C6 left behind is closed.

The core pages were rebuilt on the warm shell: financial.html is now titled for the tools it ships
("Bank statement and ledger tools" with three real cards linking `/features/bank-statement-to-xlsx`,
`/features/ledger-guard`, `/features/portfolio-statements`), support.html keeps the Formspree endpoint and the
"do not include document contents" warning but hands its inputs to the tokenised control rule instead of a
`border-line` class, legal.html gained a canonical, and 404.html says `This page may have been removed.`,
links `/#tools`, and stays `noindex` without a canonical of its own. GSAP, ScrollTrigger, the gradient heroes
and the `#0b0f16` inline paint are out of all four, and the homepage carries a truthful `WebApplication` block
with `offers.price = "0"` and no `aggregateRating` or `review`.

**Runtime probe.** `npx wrangler pages dev deploy --port 8791` against the artifact from
`npm run release:build`, then `curl -sI` (headers abridged to status + location):

```
/pricing.html    → 301  Location: /#free      /receipts.html   → 301  Location: /#free
/pricing         → 301  Location: /#free      /receipts        → 301  Location: /#free
/upgrade.html    → 301  Location: /#free      /download.html   → 301  Location: /#tools
/upgrade         → 301  Location: /#free      /download        → 301  Location: /#tools
/account.html    → 301  Location: /#free      /tools.html      → 301  Location: /#tools
/account         → 301  Location: /#free      /tools           → 301  Location: /#tools
/usage.html      → 301  Location: /#free      /features/compare-pdf.html → 404 Not Found
/usage           → 301  Location: /#free      /nope.html                 → 404 Not Found
```

Every response also carried the hardened headers (`Strict-Transport-Security`, the CSP,
`X-Frame-Options: DENY`), and the two removed paths answered a genuine 404 rather than the homepage — the
soft-404 failure mode a catch-all rule creates. `npm run check:release` reports 74 passed, 0 failed over the
same artifact, including all fourteen redirect keys and `/features/compare-pdf.html`.

Two honesty fixes the rebuild surfaced, both in copy that predated this plan: the privacy policy still said
the processing libraries come from jsDelivr and that the browser stores a theme choice. Neither is now true —
every library is vendored under `site/assets/vendor/`, no page or script holds a remote `src`/`href`, and C2
removed the theme switch — so the paragraphs say what the site does instead. And the financial page promised a
"first statement run free", which implied a meter the product no longer has.

## Decisions mirrored from the execution ledger

The working ledger for this plan lives in `.superpowers/sdd/<plan>/progress.md`, which is git-ignored on
purpose (`.superpowers/sdd/.gitignore` holds `*`). Every decision that changed what was built — each
`Ruling:`, the gate `CORRECTION`, the donation `INCIDENT` and the deferred minors — is copied below so the
tracked record is self-sufficient: a reviewer cloning this branch can see what was decided and why without the
executor's machine. The ledger remains the running record; this section is the durable one.

Pre-flight: Task C4/C6/C7 vs docs/superpowers/plans/notes/C-discovery.md — the plan text asserts `.html`
canonicals, `.html` tile hrefs and `financial.html`/`support.html` nav links, while C-discovery (written in
Plan B at the owner's instruction) rules that extensionless is the canonical form because Cloudflare Pages
308s `/x.html → /x`. Ruling: extensionless canonicals, sitemap URLs and internal links; the `.html` forms
keep answering through the router's 301s. C6 Step 1 and C4 Step 1's `.html` assertions are superseded by the
owner directive; the existing tests that pin `.html` (tests/communityCatalogue.test.ts, tests/seoMetadata.test.ts,
tests/communityFreeSite.test.ts, tests/siteAuthNav.test.ts) change in the same task as the generator, not after.
Cost if wrong: every internal click costs a 308 and the sitemap contradicts the canonicals.

Pre-flight: Task C7 vs disk — the guide's "7 redirects" counts logical retired paths; REDIRECTS has 12 keys
because B1 added the extensionless aliases. Ruling: C7's router test asserts the guide's 7 destinations and
that both forms of each retired path 301s, plus no catch-all turns an unknown path into 200. Cost if wrong: a
test that "proves" 7 entries by deleting the aliases B added for the same 308 reason.

Task C1: Ruling: the mockups live in .superpowers/sdd/C-task-first-redesign-seo/mockups/ instead of the
plan's `.superpowers/community-edition/mockups/` — that path is not git-ignored (`.superpowers/sdd/.gitignore`
holds the `*`), so the plan's location would leave approval artifacts untracked at the repo root and one
`git add -A` away from the tree. Cost if wrong: the owner looks in a folder named in the plan; the real path
is recorded in the ledger and in C-discovery.

Task 2: Ruling: the palette bans (`prefers-color-scheme`/`data-theme`/gradient/`#0b0f16`) run over the
design-system files and over every shipped HTML for the scheme switches, but the gradient/dark-ground ban
over site.css stops at the `TRANSITIONAL PAGE PAINT` marker — the bridge has to name the colours it
neutralises, and a ban that matched its own selector text would either be toothless or block the bridge.
A separate assertion requires the bridge to name C4/C6/C7 as the tasks deleting it. Cost if wrong: the
bridge outlives Plan C because nothing records which tasks owe its deletion.

Task 2: Ruling: nav and footer destinations are root-absolute and extensionless (`/#tools`, `/financial`,
`/support`), superseding the plan's literal `.html` wording, per the pre-flight 308 ruling. Cost if wrong:
every internal click pays a 308.

Task 2: Ruling: the bridge also matches the `color: rgb(182, 191, 203)`-style spellings because GSAP's hero
reveal re-serialises the animated elements' inline styles and the hex disappears from the attribute once the
page settles. C4 deletes that animator and the rgb() half of the selector list with it. Cost if wrong: the
homepage lede renders at 1.78:1 — measured, not guessed.

Task 2: Ruling: small coral type on a tint uses `--accent-hover`, not `--accent`: `--accent` on
`--tint-coral` measures 4.37:1, under the 4.5:1 floor, while `--accent-hover` on it measures 5.69:1. C6
inherits this rule for its Run button label and tint captions. Cost if wrong: an approved-looking page
that fails WCAG AA at 9-15px.

Task 2: CORRECTION (2026-12-04) — the Task-2 gate I recorded ran tsc + vitest + the render probe, but not
AGENTS.md §2 step 5, so `npm run check:asset-integrity` never saw C2's asset edits: 42 pages still asked for
the pre-C2 `?v=` hashes (204 references). Found by the C3 gate, fixed by the checker's own instruction
(`node site/tools/generate-features.mjs && node site/tools/asset-version.mjs`), then re-measured: site-guard
4/4, asset integrity "every local asset URL matches the bytes on disk" over 204 fingerprinted + 168
SRI-pinned references, secrets 612 files clean. Cost had it shipped: every page serves stale CSS/JS after
deploy, i.e. the design system C2 just installed would not have reached a visitor. Task gates from here on
include §2 step 5.

Task 3: Ruling: the PNGs, the ICO and og-image.png are generated by `scripts/build-brand-assets.mjs` from
favicon.svg AND committed, because Pages serves them as static files and the release artifact check looks for
bytes on disk. The gate proves the build is byte-deterministic (md5 of all 8 brand files identical across a
rebuild), so a committed binary can never drift from the SVG without a run that changes both. Cost if wrong:
seven binaries with no way to tell which one the mark really is.

Task 3: Ruling: C3 did not touch the 42 per-page `theme-color` metas that still say `#0b0f16` — they live in
the pages C4 (index/tools), C6 (generated template) and C7 (core pages) rewrite, per the pre-flight ruling;
the manifest, which C3 does own, now declares coral on warm. Cost if wrong: mobile browsers paint a dark bar
above the warm site until those tasks land.

Task 3: Ruling: `og:image` is referenced two ways today — 6 core pages use a relative path, 36 feature pages
use `https://prismfilehero.com/…`. The icon test resolves both forms and pins the host rather than forcing one
spelling, because the canonical form is C7's SEO decision, not a brand-asset one. Cost if wrong: a crawler
resolves a relative og:image against the wrong base and the share card goes blank.

Task 4: Ruling: tile hrefs are root-absolute and extensionless (`/features/<slug>`), superseding the brief's
`features/<slug>.html`, and `tests/e2e/site-visibility.mjs`'s local server resolves extensionless paths to the
`.html` file the way Pages does. Cost if wrong: every tile click pays a 308, or the spider passes on a URL
shape production does not serve.

Task 4: Ruling: the financial band heading is "Bank statements and ledgers" — the brief requires a band with
all three financial links but names no heading; these are the words the tools themselves use and the nav
already says "Bank statements". Cost if wrong: a heading nobody chose, easy for C5/C7 copy work to rename.

Task 4: Ruling: a tile paints its group's tint on the 40 px icon chip, never under text, because that is what
the approved C1 mockups show and what C-discovery measured (tile text always sits on --surface). The four
marks that are not --accent/--credit became tokens (--mark-amber/sky/lavender/teal, values from C1's table)
and all six mark-on-tint pairs are now gated at the 3:1 non-text floor instead of assuming 4.5. Cost if wrong:
text on tints at 4.14–4.37:1 — the exact regression C1 measured away.

Task 4: Ruling: mountHomeCatalogue renders the five chapters AND the financial band into one mount so a single
search covers all 36, and an empty result hides the chapters instead of leaving five bare headings. Cost if
wrong: search silently misses the three financial tools, or `zzzz` shows five headings over nothing.

Task 4: Ruling: index.html stops loading GSAP entirely; `.hero-in` stays in motion() because the four core
pages (C7) and the feature template (C6) still use it, so the rgb() half of the C2 bridge selector list keeps
working until those rewrite their markup. Cost if wrong: deleting the bridge early leaves animated greys at
1.78:1 on the warm canvas.

Task 4: minor (deferred): mountTicker() is dead code (no page carries [data-ticker]); mountTools()/mountFinBand()
now serve only site/tools.html, which C7 deletes. Not removed in C4 because those are not C4's files.

Task 5: Ruling: titles open with the shipped tool name, so the plan's example title "Add Stamp or Badge to PDF
Free Online" is written as "Add Stamp Badge PDF Free Online | Prism File Hero". The catalogue ships "Add Stamp
Badge"; the guide's "or" row is the stale side (already recorded in C-discovery from C1). Cost if wrong: the
search result names a tool the visitor cannot find on the page.

Task 5: Ruling: added a content floor the brief does not have — every description must carry ≥12 distinct
meaningful words (≥4 letters, minus a stop list) — because length, uniqueness and the banned-word scan all
passed on three filler-grade strings. Cost if wrong: a copy gate that measures character counts and never
notices the sentence says nothing.

Task 5: Ruling: bank-statement-to-xlsx must say "bank statement" (the brief only permits it). Cost if wrong:
the bank engine and the generic table converter rank for each other's searches.

Task 6: Ruling: canonical, og:url, breadcrumb and related URLs are extensionless, superseding the brief's
`…/features/<slug>.html` canonical (pre-flight ruling). `tests/seoMetadata.test.ts`'s canonical + og:url
assertions changed here with their source; its sitemap assertion still pins the .html form because
`generate-sitemap.mjs` is C7's file, so canonicals and sitemap disagree until C7 lands. Cost if wrong: a
308-redirected URL indexed as canonical, or C7 "fixing" a sitemap that was never in this task's scope.

Task 6: Ruling: the generator filters related links to the same group and tops the list up from that group to
three (OCR's two-member group therefore offers one). The data's `related` arrays cross groups in 20 places and
features.data.js is C5's file, not C6's. Cost if wrong: either the spec's "link within the same job family"
breaks, or the section goes empty for the smallest group.

Task 6: Ruling: the bottom "Run X right in your browser" CTA section is deleted rather than re-pointed, because
the brief bans a CTA aimed at the mount and the mount is now the first thing on the page (y=272 at 390×844).
Cost if wrong: one fewer scroll-back invitation — measured, not assumed.

Task 6: Ruling: the Run button keeps the tool's own name ("Run Merge PDF") instead of `name.toLowerCase()`.
Cost if wrong: nothing functional; a primary action mislabelling the tool the page names correctly elsewhere.

Task 7: Ruling: the sitemap lists 40 extensionless URLs (root + financial + support + legal + 36 features) and
tools.html is retired with both spellings 301ing to /#tools. Cost if wrong: crawlers pay a 308/301 to reach a
page the sitemap could name directly, or keep an index for a page that no longer exists.

Task 7: Ruling: mountTools(), mountFinBand(), mountTicker(), the TOOLS/FINANCIAL mappings and window.PrismSite
were deleted with tools.html — grep shows no page carries #tool-groups, #fin-band or [data-ticker] — and the
communityCatalogue test that drove them became a guard that site.js holds no second tool list. Cost if wrong:
dead code that reads like live behaviour, or the anti-duplication rule lost along with the test.

Task 7: Ruling: legal.html's jsDelivr and "theme choice" paragraphs were rewritten rather than kept, even though
the brief says keep the privacy text. Evidence: every library is under site/assets/vendor/, no page or script
holds a remote src/href, and C2 removed the theme switch — so keeping them published a false statement about
what leaves the device. Cost if wrong: a compliance page that misdescribes network behaviour.

Task 7: Ruling: "First statement run free" is gone from financial.html (no meter exists after the billing
retirement); replaced with "Free · Runs in your browser · No sign-in". The example ledger rows are now labelled
as an example set, not a customer's statement. 404.html gets no canonical, because a noindex page declaring
itself canonical contradicts itself.

Task 7: CORRECTION (2026-12-04) — the first C7 gate I recorded chained `npm run check:site-guard &&
npm run check:asset-integrity && npm run check:secrets` on one line. bash's errexit does not fire for a command
that fails in the middle of an `&&` list, so when check:asset-integrity reported 82 stale `?v=` references
(C7 edited site.css and site.js without re-running asset-version) the chain skipped check:secrets, continued
straight into release:build, and the script still exited 0. The recorded "exit 0" was not a pass. Evidence from
the log: `82 PROBLEM(S): site/404.html: assets/site.css?v=d4ef76c90f is stale`, then
`npm notice run prism-file-hero@0.0.0 release:build` with no secrets line between them. Fixed by re-running
generate-features + asset-version (integrity now PASSes over 41 pages / 200 fingerprinted references) and by
rewriting every gate as newline-separated statements under `set -e`, so a failing step aborts the run. C5's and
C6's gates were re-read and used separate lines with each step's own output in the log; only this one was
affected. Task gates from here on never join steps with `&&`.

Task 8: Ruling: colour acceptance moved out of site-visibility.mjs into community-redesign.mjs, so one
implementation holds the large-text floors and the non-text floors; site-visibility keeps the homepage contract
(44 checks, down from 50 once its six sampled contrast records left). Cost if wrong: two contrast helpers that
disagree, and a 4.5-everywhere rule that fails a legitimate 3:1 border.

Task 8: Ruling: only the borders that identify a control are held to 3:1 — type-in fields and the drop target.
A tile's `--line` hairline (1.13:1 on the card) is decoration the spec asks for ("fine border, no heavy
shadow") and the tile is identified by its text. The exclusion is written into the baseline's not-performed
list rather than left as an unexplained gap. Cost if wrong: either a gate that fails the approved design, or a
silent exemption nobody can see.
