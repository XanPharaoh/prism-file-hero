# Prism File Hero — branch update tracker

**Product:** Prism File Hero (prismfilehero.com) · **Branch:** `community/d-donations` · **Base:** `main` (`32217b7b47392ec37ec168f2db802fe969335e5f`)
**HEAD at the time of writing:** `3d5a174`, **re-measured at HEAD `ca6698b`**, §1 re-measured again at `2bd165c`, at
`f237b24`, at `1f88963` and at this file's own commit · **Written:** 2026-12-09 08:30 local · **Full re-verification
pass:** 2026-12-09 09:36–09:43 local, and a full gate on `1f88963` that ended 12:00:47 local · **Repo:** `/mnt/hdd/Prism/prism-file-hero`
**Product posture (AGENTS.md §1):** free community edition — no plan table, no entitlement RPC, no meter, no payment record. Money moves one way only, through a PayPal donation with no user state behind it and nothing gated by it.

This file is the single place that tracks: every code update in the last three turns with the actual lines, every review that has run and what it concluded, what is verified versus merely recorded, and everything that exists but no commit contains. §1.2 covers the batch that landed on 2026-12-09 morning (eight commits, `c71f834`..`ca6698b`) and §5 now reports a full gate re-run against that HEAD.

---

## 0. How to read this file

Every claim carries one of two evidence classes. Nothing is asserted without one.

| Class | Meaning |
|---|---|
| **Verified now** | Re-run or re-read on this tree on 2026-12-09, in three passes: 08:22–08:30 against `3d5a174`, 09:36–09:43 against `ca6698b`, and the push batch against `1f88963` — full gate log closing 12:00:47, history scan closing 12:03:01 local. The output is quoted. |
| **Recorded in session** | Measured on 2026-12-07/08 while the work was done, and read at the time. **Not** re-run here. The command is named so it can be reproduced. |

No credential value appears anywhere in this file. Environment keys are described by name, value length and location only.

---

## 1. Branch state — Verified now

| Property | Value |
|---|---|
| Branch | `community/d-donations` |
| HEAD | `1f88963` was HEAD for the last full gate and for both security passes; the commit carrying this line is the pushed HEAD. Earlier: `f237b24` (last gate on a tree with code in it), `2bd165c` (this table first written), `3d5a174` (file created) |
| Commits in `origin/main..HEAD` | **78** at `2bd165c` · **79** at `2bc5098` · **80** at `f237b24` · **81** at `1f88963` · **82** = the pushed HEAD |
| Range diff | at `f237b24`: **331 files, 16,795+, 24,598−** · at `1f88963`: **331 files, 16,851+, 24,598−** · for the pushed HEAD, measured with its whole content staged: **331 files, 16,881+, 24,598−**, and this file is inside that diff |
| Tracked working-tree changes | **none** once this commit lands; the commit itself touches this file alone |
| Untracked entries | **0** (this file became tracked at `2bc5098`) |
| Remote branches | `git ls-remote --heads origin` 2026-12-09 11:5x local, authenticated as the repository owner (`gh auth status`: logged in, scopes `gist read:org repo workflow`) → `32217b7  refs/heads/main` only. **The branch was still unpushed and no PR existed at that measurement;** the push and the PR are the next two actions in the batch, and §8.2 records the earlier blocked attempts. |
| Local servers left running | none — ports 8787, 8788, 8794 all free at the end of the 09:36–09:43 pass; the probe's `postgres:17-alpine` container is removed |
| Committed feature pages | 36 (`site/features/*.html`), all generated, never hand-edited |
| Shipped pages | 42 |

The two numbers below were measured against `3d5a174`, the HEAD this file named when the block was pasted. They
are correct for `3d5a174` and wrong for the branch now, which is the defect this paragraph fixes: an unlabeled
transcript is read as current state by whoever finds it.

```
$ git rev-list --count origin/main..HEAD
69
$ git diff --shortstat origin/main..HEAD
 327 files changed, 14940 insertions(+), 24592 deletions(-)
```

Same two commands, re-run 2026-12-09 11:4x local at `2bd165c` — the credential-and-provider-cleanup commit, the
first documentation commit after `ca6698b`:

```
$ git rev-list --count origin/main..HEAD
78
$ git diff --shortstat origin/main..HEAD
 330 files changed, 15853 insertions(+), 24598 deletions(-)
```

Nothing between `ca6698b` and `f237b24` touches product code: `2bd165c` is one documentation file (+62), `2bc5098`
tracks this file (+940), and `f237b24` is test-only — `tests/donationEntryPoints.test.ts`, +3/−1, the hook budget
whose failure and fix §5 records. The full AGENTS.md §2 gate ran green at `f237b24` (vitest **1165 passed / 5
skipped**, worker-routes **37/0**, site-guard **4/0**, asset integrity 42 pages / 205 fingerprinted refs / 84 SRI
pins, secret scan **635** tracked files, release-artifact **89/0**), so every gate number in §5 describes the code
being pushed. What this recount adds on top of those commits is documentation only: `docs/audit/baseline.md`, the
findings file, and these lines.

Same two commands at `f237b24`, the HEAD the last full gate ran on:

```
$ git rev-list --count origin/main..HEAD
80
$ git diff --shortstat origin/main..HEAD
 331 files changed, 16795 insertions(+), 24598 deletions(-)
```

### 1.1 The eight commits of the last two turns, in order

| Time (2026-12-08) | Hash | Subject | Files |
|---|---|---|---|
| 22:19:41 | `9fb56a7` | refactor(site): delete the transitional paint bridge and its alias group | 45 files, +105/−155 = site.css + site.js + 1 test + 42 re-fingerprinted pages (36 feature + 6 root) |
| 22:23:10 | `3c2e89e` | fix(donate): stop the 8-second sentence outliving the page that earned it | 3 files, +73/−2 |
| 22:25:54 | `b8255fa` | test(site): regenerate the feature pages without an ambient PRF_SITE_URL | 1 file, +6/−1 |
| 22:29:55 | `e1aaeee` | fix(site): make the tool pages agree with themselves about what they are | 38 files, +124/−82 = generator + 36 feature pages + 1 test |
| 22:38:35 | `de637ae` | test(e2e): stop counting a page's own blob: objects as requests that left it | 1 file, +4 |
| 22:41:47 | `82dc378` | docs: drop the four 2026-12-03 plan drafts | 4 files, 570 deletions |
| 23:21:01 | `93f4876` | fix(site): give the nav pill a background an engine without color-mix() can paint | 45 files, +121/−86 |
| 23:25:05 | `3d5a174` | chore(build): stop shipping Supabase and Clerk keys nothing reads | 2 files, +15/−3 |

One commit per item, each preceded by a full gate run (AGENTS.md §2), under `set -e`.

### 1.2 The eight commits of 2026-12-09 morning — closing what §8 of this file reported as owed

| Time (2026-12-09) | Hash | Subject | Measured diffstat |
|---|---|---|---|
| 08:57:07 | `c71f834` | chore(repo): ignore the foreign directories that sat in the working tree | 1 file, +9 |
| 09:04:44 | `1029a0b` | docs(audit): correct the four stale points in the 2026-12-08 branch review | 1 file, +614 (the review is now tracked) |
| 09:11:11 | `2a7c8c6` | docs(audit): record 2026-12-07/08 in the baseline and unignore the whole-branch review | 2 files, +172 |
| 09:24:26 | `f063749` | fix(site): stop stamping `<lastmod>` with the day the generator ran | 3 files, +62/−44 |
| 09:30:30 | `a1f876e` | test(release): probe all seven retired feature slugs and un-vacuate the route-order check | 3 files, +37/−13 |
| 09:30:38 | `2e64c70` | docs: put the current staging procedure above the historical-record banner | 1 file, +14/−13 |
| 09:30:47 | `54632e4` | docs(cutover): say what happens to a donation that is approved but never returned | 1 file, +12 |
| 09:31:17 | `ca6698b` | docs(audit): mark the five scheduled minors closed | 1 file, +8/−13 |

These eight close most of what §8 of this file reported as owed: the `git add -A` exposure, the missing
`baseline.md` entries, the stale review document, the uncommitted audit reports, and five of the deferred minors.
Their actual lines are in §3.3; §2 and §3.1–3.2 describe the earlier batch and are unchanged by them.

---

## 2. Code updates in the last turn — "Option 2, staged", items 1–7

### 2.1 Item 1 — `9fb56a7` — the transitional paint bridge is gone

**Why it existed.** The bridge was a block of `!important` rules that kept pages still painted for the abandoned dark design readable on the new warm canvas. Plan C finished rewriting every page onto tokens, so the bridge had nothing left to rescue.

**The proof that preceded the deletion (recorded in session).** A grep over everything that ships plus a render probe over all 42 pages found: no page matching its inline-style/image/`body::after` selectors, no `var(--slab*)` reference anywhere, and zero accent/ink-ground elements carrying text or children — the forced on-accent colour had only ever painted empty 6 px dots.

**What was deleted from `site/assets/site.css`** — the alias group inside `:root`:

```css
-  /* Names the pages that Plan C has not rewritten yet still paint with, folded onto the warm values.
-     C4 (home), C6 (tool pages) and C7 (core pages) drop the references and this alias group with them. */
-  --slab:var(--bg);
-  --slab-ink:var(--ink);
-  --slab-muted:var(--muted);
-  --slab-line:var(--line);
-  --nav-bg:rgba(255,249,242,.92);
-  --nav-ink:var(--ink);
-  --nav-muted:var(--muted);
-  --nav-line:var(--line);
```

…and the bridge block itself (36 rules), abridged:

```css
-   TRANSITIONAL PAGE PAINT (Plan C)
-body::after{display:none !important;}
-[class*="absolute"][style*="gradient"]{background-image:none !important;}
-img[src*="hero-"],img[src*="scan-rescue"],img[src*="tools-archive"],img[src*="receipt"]{display:none !important;}
-[style*="background:#0b0f16"],[style*="background:#151b25"],[style*="background:#12161c"],[style*="background:#10231b"]{
-  background:var(--bg) !important;border-color:var(--line) !important;
-}
-[style*="color:#8b95a3"],… [style*="color:#f2f4f8"]{color:var(--muted) !important;}
-[style*="color: rgb(139, 149, 163)"],… {color:var(--muted) !important;}
-[style*="rgba(255,255,255,"]{background:var(--bg) !important;border-color:var(--line) !important;}
-.bg-white{background:var(--accent) !important;}
-.text-white,[style*="color:#fff"],…{color:var(--ink) !important;}
-.btn-accent,.bg-white,.btn-accent *,…{color:var(--on-accent) !important;}
-.rounded-2xl,.rounded-xl{box-shadow:none !important;}
-footer{background:var(--bg) !important;color:var(--ink) !important;}
```

**Two live dependencies had to be rewired, not just deleted** — the nav rules moved from aliases to real tokens:

```css
-.nav-menu-btn{…border:1px solid var(--nav-line);…color:var(--nav-ink);…}
+.nav-menu-btn{…border:1px solid var(--line);…color:var(--ink);…}
-.nav-menu-btn:hover{background:color-mix(in srgb, var(--nav-ink) 8%, transparent);}
+.nav-menu-btn:hover{background:color-mix(in srgb, var(--ink) 8%, transparent);}
-.nav-drawer{…border:1px solid var(--nav-line);…}
+.nav-drawer{…border:1px solid var(--line);…}
-.nav-drawer-link{…color:var(--nav-muted);…}
+.nav-drawer-link{…color:var(--muted);…}
```

**Reported side effect, deliberate:** `.rounded-xl,.rounded-2xl{box-shadow:none !important}` had been silencing the design system's own `.tool-card:hover` shadow. Deleting it **restores that hover shadow on 36 pages**. This is the one visible change the commit makes.

**Verification.**
- *Verified now:* no occurrence of `TRANSITIONAL PAGE PAINT`, `--slab` or `--nav-` remains in `site/assets/site.css` or `site/assets/site.js`; the ban is asserted at [tests/communityVisualSystem.test.ts:68,178-183](file:///mnt/hdd/Prism/prism-file-hero/tests/communityVisualSystem.test.ts#L178):
  ```ts
  expect(css, 'the transitional bridge is still in site.css').not.toContain('TRANSITIONAL PAGE PAINT');
  expect(css, 'a dark ground the bridge used to neutralise is still in the stylesheet').not.toMatch(/#0b0f16/i);
  expect(css, 'a gradient the bridge used to neutralise is still in the stylesheet').not.toMatch(/gradient\s*\(/);
  expect(css, 'the slab/nav alias group the bridge painted with is still declared').not.toMatch(/--slab|--nav-/);
  expect(shell, 'site.js still paints the shell with a retired alias').not.toMatch(/--slab|--nav-/);
  ```
- *Recorded in session:* the 42-page before/after probe — 7 full-page screenshots **pixel-identical** (`compare -metric AE` = 0 on all 7), all 8 retired alias custom properties read empty on all 42 pages, and 120 computed-paint entries differing in exactly three explained ways (`nav` background serialisation, `bodyAfter` content-less `display`, `toolCardHover` shadow restored). `tests/e2e/community-redesign.mjs` → **106 passed / 0 failed**. Full gate → `=== GATE PASS ===`.

### 2.2 Item 2 — `3c2e89e` — donate page lifecycle

**The bug.** After clicking Donate, the page disables the button and, if it is still there 8 seconds later, tells the payer "PayPal didn't open". A page that was *hidden* — because the navigation really happened, or because the tab was frozen into the back/forward cache — kept that timer alive and could wake up asserting something it can no longer know.

**`site/assets/donate.js`, the exact lines added** — timer handle at [donate.js:40](file:///mnt/hdd/Prism/prism-file-hero/site/assets/donate.js#L40):

```js
+  var leaveTimer = null;
```

the timer now records its handle at `:99-104`:

```js
        leaveTimer = window.setTimeout(function () {
+         leaveTimer = null;
          createStarted = false;
          button.disabled = false;
          say(COPY.didntOpen);
        }, 8000);
```

and the two handlers at [donate.js:143-158](file:///mnt/hdd/Prism/prism-file-hero/site/assets/donate.js#L143):

```js
+  // A hidden page is not "still here": the navigation happened, or the tab is being frozen into the
+  // back/forward cache. Either way the 8-second sentence is a claim this page can no longer make.
+  window.addEventListener("pagehide", function () {
+    if (leaveTimer === null) return;
+    window.clearTimeout(leaveTimer);
+    leaveTimer = null;
+  });
+
+  // Restored from the back/forward cache, the order this button was waiting on is behind us and the page
+  // that comes back is a fresh visit — so it starts over as the idle form instead of a dead button.
+  window.addEventListener("pageshow", function (event) {
+    if (!event || !event.persisted) return;
+    createStarted = false;
+    button.disabled = false;
+    say("");
+  });
```

**Tests added** — `tests/donatePage.test.ts` +52 lines, three cases at [207](file:///mnt/hdd/Prism/prism-file-hero/tests/donatePage.test.ts#L207), [225](file:///mnt/hdd/Prism/prism-file-hero/tests/donatePage.test.ts#L225), [245](file:///mnt/hdd/Prism/prism-file-hero/tests/donatePage.test.ts#L245):

```ts
  it('never claims PayPal did not open once the page has been hidden', async () => { … 
    p.w.dispatchEvent(new p.w.Event('pagehide'));
    await vi.advanceTimersByTimeAsync(8000);
    expect(p.status(), 'a hidden page must not claim PayPal never opened').toBe('');
    expect(p.button().disabled, 'and must not quietly revive the button mid-leave').toBe(true);

  it('starts over as the idle form when it comes back from the back/forward cache', async () => { …
    const restored = new p.w.Event('pageshow'); (restored as any).persisted = true; p.w.dispatchEvent(restored);
    expect(p.status(), 'a restored page must not keep a sentence about the order it left with').toBe('');
    expect(p.button().disabled, 'the visitor must be able to donate again').toBe(false);
    p.button().click(); await vi.advanceTimersByTimeAsync(30);
    expect(p.urls.length, 'the restored page must be able to create a new order').toBe(2);

  it('leaves an ordinary pageshow alone', async () => { …
    (fresh as any).persisted = false; p.w.dispatchEvent(fresh);
    expect(p.button().disabled, 'a first load is not a restore, and the page is still leaving').toBe(true);
```

**Verified now:** all four code sites exist at the quoted lines; `tests/donatePage.test.ts` runs green inside the 1164-test suite run today.

### 2.3 Item 3 — `b8255fa` — the byte-compare no longer inherits the ambient origin

**The problem it fixes:** with `PRF_SITE_URL` exported in the shell (a staging-preview variable), the byte-compare reported **all 36 committed pages as drifted** — a false alarm that trains nobody to trust the gate.

`tests/generatedFeaturePages.test.ts:24-28`:

```ts
+// The generator reads PRF_SITE_URL to point a staging preview at another origin. A byte-compare against
+// the committed pages only means anything when the child writes the origin the committed pages were
+// written with, so whatever this shell happens to export is dropped rather than inherited.
+const childEnv = { ...process.env, PRISM_FEATURE_OUT: OUT };
+delete childEnv.PRF_SITE_URL;
 execFileSync('node', [GENERATOR], {
-  env: { ...process.env, PRISM_FEATURE_OUT: OUT },
+  env: childEnv,
```

**Verified now:** line 28 is `delete childEnv.PRF_SITE_URL;`. Recorded: the test is green with and without the variable in the parent environment.

### 2.4 Item 4 — `e1aaeee` — the tool pages agree with themselves

Four defects in [site/tools/generate-features.mjs](file:///mnt/hdd/Prism/prism-file-hero/site/tools/generate-features.mjs), all 36 pages regenerated:

| Defect | Why it was wrong | The line that changed |
|---|---|---|
| `og:type` was `article` | a tool page is not an article; the share card and the crawler are told the wrong kind of thing | `<meta property="og:type" content="website">` — `:114` |
| Visible breadcrumb showed the tool's **family** (`Organize`, `Convert`, …) while the page's own `BreadcrumbList` JSON-LD said `All tools` | a search engine and a human reading the same page get two different trails | `const groupLabel = isFin ? "Bank statements" : "All tools";` |
| `data-name` used the **text** escaper `esc()` | a `"` in a tool name closes the attribute early and breaks the mount | `data-name="${meta(f.name)}"` — `:152` |
| `FAMILY_BLURB` | a 5-entry map nothing read, plus retired desktop/android/offline run labels | deleted; only `RUN_LABEL = { browser: "Browser" }` remains |

```js
-const FAMILY_BLURB = {
-  Organize: "Everyday work on the pages themselves",
-  Convert: "Get the content out in a format you can use",
-  Optimize: "Make a file smaller, cleaner or more legible",
-  Security: "Control who can see, change or run what",
-  Financial: "The statement-to-ledger engine",
-};
```

**Tests added** in [tests/communityToolPages.test.ts](file:///mnt/hdd/Prism/prism-file-hero/tests/communityToolPages.test.ts) at lines 130, 137, 151 and a new describe at 221:

```ts
  it('declares itself a website, not an article', () => {
    for (const [slug, html] of Object.entries(pages)) {
      expect(html, `${slug} still declares og:type article`).toContain('<meta property="og:type" content="website">');
      expect(html, `${slug} still says article anywhere in its head`).not.toMatch(/content="article"/);
    }
  });

  it('labels the visible breadcrumb with the crumb the JSON-LD names', () => {
    … const second = data.itemListElement[1].name as string;
    expect(labels[1], `${t.slug} shows "${labels[1]}" where its JSON-LD says "${second}"`).toBe(second);
  });

  it('carries no dead FAMILY_BLURB map in the generator', () => { … .not.toContain('FAMILY_BLURB'); });

  it('writes data-name with the attribute escaper, so a quote in a name cannot break the mount', () => {
    // runs the generator against a synthetic catalogue containing  name: 'Quote "Test" Tool'
    expect(html, 'a quote in the tool name broke the data-name attribute')
      .toContain('data-name="Quote &quot;Test&quot; Tool"');
  });
```

**Verified now:** generator lines 114 and 152 read as quoted; `grep -n FAMILY_BLURB` over tracked files returns only the test that bans it. *Recorded in session:* the four tests were watched RED first — including `merge-pdf shows "Organize" where its JSON-LD says "All tools"` — then GREEN at 16/16 for the file; full gate **1161 passed / 5 skipped** before the commit.

### 2.5 Item 5 — `de637ae` — `blob:` and `data:` are not network requests

**What was seen first (recorded):** a fresh WebKit run failed with `FAIL network: no request left the local server` ×4 on URLs like `blob:http://127.0.0.1:35005/…`, 18 passed / 1 failed — while the identical Chromium run passed, because **WebKit hands `blob:` URLs to `context.route()` and Chromium does not**.

`tests/e2e/financial-tools.mjs:75-79`:

```js
 await context.route('**/*', (route) => {
   const url = new URL(route.request().url());
+  // blob: and data: are objects the page built for itself — an OCR image, a Worker, the workbook it is
+  // about to hand back — and no engine puts them on a socket. WebKit still hands them to this handler
+  // while Chromium does not, so counting them made the same page look like it leaked on one engine only.
+  if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
   if (`${url.protocol}//${url.host}` === origin) return route.continue();
   blocked.push(url.href);
   return route.abort();
```

The URL is **continued, not aborted, and not counted** — aborting it would break the page to satisfy the check.
**Recorded re-runs after the fix:** WebKit 19 passed / 0 failed and Chromium 19 passed / 0 failed, both with `external requests blocked: 0`.

### 2.6 Item 6 — `82dc378` — the four plan drafts removed without a history rewrite

```
 docs/superpowers/plans/2026-12-03-community-catalogue-local-tools.md  | 156 ---------
 docs/superpowers/plans/2026-12-03-paypal-donations.md                 | 132 --------
 docs/superpowers/plans/2026-12-03-remove-paid-accounts.md             | 144 ---------
 docs/superpowers/plans/2026-12-03-task-first-redesign-seo.md          | 138 ---------
 4 files changed, 570 deletions(-)
```

Plain `git rm` + commit — **no rebase, no filter-branch**. They were added by `12e642a` and removed by `82dc378`, and both commits remain reachable, so the drafts are gone from the tip and still present in history. The reason this mattered: they were untracked duplicates of the live plans in `docs/superpowers/plans/community/` and `…/notes/`, so one careless `git add -A` would have committed a second competing copy of each plan.
**Verified now:** 0 of the four tracked at HEAD; every surviving reference in tests, scripts, CI and CSS points at `docs/superpowers/plans/notes/`, which is untouched.

### 2.7 Item 7 — the history secret scan

Produced no commit — its output was a measurement, not a change. §4.4 carries both runs: the original over
`main..community/d-donations` (67 commits / 963 blobs / 14 triaged hits) and today's re-run over `main..HEAD`
(**77 commits / 1,023 blobs / the same 14 hits**, with a positive control). Nothing in either run matched a strict
credential shape, and no action was owed.

---

## 3. Code updates in the newest turn — the two fixes

### 3.1 Fix 1 — `93f4876` — a nav pill an older engine can still paint

**The defect `9fb56a7` introduced.** The pill's paint moved to `site/assets/site.js` as a **single inline `style` attribute** using only `color-mix()`. An engine without `color-mix()` discards the whole declaration → the navigation bar renders with **no background at all**: a transparent pill over page content.

**Before** (the two lines the commit deleted from `site/assets/site.js`):

```js
-        '<nav class="relative pointer-events-auto mx-auto max-w-5xl flex items-center justify-between gap-4 rounded-full border px-5 py-2.5 backdrop-blur-md" ' +
-          'style="border-color:var(--line);background:color-mix(in srgb, var(--bg) 92%, transparent);color:var(--ink);box-shadow:0 12px 30px -18px rgba(23,32,42,.45);">' +
```

**After** — [site/assets/site.js:50](file:///mnt/hdd/Prism/prism-file-hero/site/assets/site.js#L50), one line, paint moved into a class:

```js
        '<nav class="nav-pill relative pointer-events-auto mx-auto max-w-5xl flex items-center justify-between gap-4 rounded-full border px-5 py-2.5 backdrop-blur-md">' +
```

**New rule** — [site/assets/site.css:38](file:///mnt/hdd/Prism/prism-file-hero/site/assets/site.css#L38), quoted verbatim from disk today:

```css
/* The pill the destinations live in. The rgba() literal is the fallback, not the design: it is #FFF9F2 at
   .92 spelled without color-mix(), for an engine that discards the token declaration outright. It must
   stay in this class — an inline style would outrank it and the fallback would never be reached. */
.nav-pill{border-color:var(--line);background:rgba(255,249,242,.92);background:color-mix(in srgb, var(--bg) 92%, transparent);color:var(--ink);box-shadow:0 12px 30px -18px rgba(23,32,42,.45);}
```

Two properties matter and neither is stylistic:

1. **Order inside one declaration block.** The engine that cannot parse `color-mix()` throws away only that declaration and keeps the `rgba()` one. The engine that can parse it applies the later declaration. Same colour either way — `--bg` is `#FFF9F2`, i.e. `rgb(255,249,242)`.
2. **Class, not inline.** An inline style has higher cascade priority than any class rule, so a fallback declared in `.nav-pill` would be unreachable while the paint lived in `style=`. The move is the fix.

**Test added** — [tests/communityVisualSystem.test.ts:359-388](file:///mnt/hdd/Prism/prism-file-hero/tests/communityVisualSystem.test.ts#L359) (the `chrome()` helper now also returns `pill: w.document.querySelector('#nav-root nav')`):

```ts
describe('the nav pill keeps a background an older engine can still paint', () => {
  const rule = rules(css).find((r) => r.selector.split(',').some((s) => s.trim() === '.nav-pill'));

  it('declares the rgba() fallback immediately before the color-mix() background', () => {
    expect(rule, 'site.css has no .nav-pill rule, so the pill has nowhere to declare a fallback').toBeTruthy();
    const body = rule!.body;
    const fallback = /background:\s*rgba\(\s*255\s*,\s*249\s*,\s*242\s*,\s*\.92\s*\)\s*;/.exec(body);
    const mix = /background:\s*color-mix\(/.exec(body);
    expect(fallback, 'the .nav-pill rule declares no rgba(255,249,242,.92) fallback').toBeTruthy();
    expect(mix, 'the .nav-pill rule declares no color-mix() background').toBeTruthy();
    const between = body.slice(fallback!.index + fallback![0].length, mix!.index);
    expect(between, `something stands between the fallback and the color-mix() it backs up: "${between.trim()}"`)
      .toMatch(/^\s*$/);
    expect(fallback!.index, 'the fallback must come first, or it never applies').toBeLessThan(mix!.index);
  });

  it('is painted by that class, not by an inline style the fallback could never outrank', () => {
    const c = chrome('home');
    expect(c.pill, 'the shell mounted no nav').toBeTruthy();
    expect(c.pill.classList.contains('nav-pill'), 'the nav does not carry .nav-pill').toBe(true);
    expect(c.pill.getAttribute('style'), 'the pill is still painted inline, which would beat the fallback').toBeNull();
    c.close();
  });
});
```

**Commit composition:** 45 files = `site.css` (+4), `site.js` (+1/−2), the test (+32), and 42 pages of mandatory `?v=` fingerprint churn (`site.css?v=94fada8478 → 6a0ed77ba5`, `site.js?v=b73b4a7bf7 → 3624fa858f`). Skipping the regeneration step is exactly what `check:asset-integrity` catches; the fingerprints are current — Verified now.

**Verification.**
- *Verified now:* the CSS rule, the class on the `<nav>`, and the absence of the inline `style` are all on disk; `vitest run tests/communityVisualSystem.test.ts` → **19 passed / 0 failed**.
- *Recorded in session:* RED 2 failed / 17 passed before the edit, GREEN 19/19 after. The Chromium paint probe (`/tmp/prism-nav-paint-probe.mjs`) reported `SAME` against the pre-move baseline for `/`, `/features/merge-pdf.html`, `/donate.html`, `/support.html`, `/financial.html`: `bg=color(srgb 1 0.976471 0.94902 / 0.92)`, `color=rgb(23, 32, 42)`, `border=rgb(231, 225, 216)`, `shadow=rgba(23, 32, 42, 0.45) 0px 12px 30px -18px`, `style-attr=null`, `.nav-pill=true`, `backdrop=blur(12px)`, `radius=9999px`, and **the fallback value alone computes to `rgba(255, 249, 242, 0.92)`** — the same colour, which is the whole point. Printed `=== NAV PILL PAINT UNCHANGED ===`. `community-redesign` 106/0. Full gate `=== GATE PASS ===`, **1163 passed / 5 skipped**.

### 3.2 Fix 2 — `3d5a174` — stop shipping keys nothing reads

**The diff** (`.env.production`, values redacted):

```diff
-VITE_SUPABASE_URL=<redacted>
-VITE_SUPABASE_ANON_KEY=<redacted>
 VITE_WORKER_URL=<redacted>
 VITE_POSTHOG_KEY=<redacted>
 VITE_POSTHOG_HOST=<redacted>
-VITE_CLERK_PUBLISHABLE_KEY=<redacted>
```

**Every consumer traced before the deletion** (recorded in session), and the surviving state re-read today:

| Consumer | Finding |
|---|---|
| `src/` | no `@supabase` or `@clerk` dependency; no `import.meta.env` lookup of those names |
| [vite.config.ts:8](file:///mnt/hdd/Prism/prism-file-hero/vite.config.ts#L8) | `const env = loadEnv(mode, '.', '')` is assigned and **never used** — the build reads no key from this file |
| [scripts/release-artifact-check.mjs:238,251-265](file:///mnt/hdd/Prism/prism-file-hero/scripts/release-artifact-check.mjs#L238) | the only scripts naming those keys are the guards that **fail** if `VITE_CLERK_`/`VITE_SUPABASE_` reach an artifact. Its staging block builds `PROD_MARKERS` from `VITE_WORKER_URL` + `VITE_POSTHOG_KEY` and requires `PROD_MARKERS.length >= 2` — still 2 |
| [deploy.yml:78-94](file:///mnt/hdd/Prism/prism-file-hero/.github/workflows/deploy.yml#L78) | CI rewrites `.env.production` from repository secrets on every build, so the committed lines were read by nothing at all |

**Verified now:** the file declares exactly `VITE_WORKER_URL`, `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST` (value lengths 46/14/23, values not shown).

**Test added** — [tests/communityFreeSite.test.ts:81-94](file:///mnt/hdd/Prism/prism-file-hero/tests/communityFreeSite.test.ts#L81):

```ts
  it('keeps the committed build environment free of the services the product no longer has', () => {
    const envFile = readFileSync(resolve(ROOT, '.env.production'), 'utf8');
    const names = [...envFile.matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]);
    for (const banned of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_CLERK_PUBLISHABLE_KEY']) {
      expect(names, `.env.production still declares ${banned}`).not.toContain(banned);
    }
    expect(envFile, '.env.production still names a paid-service host').not.toMatch(/supabase\.co|clerk\.accounts/i);
    for (const needed of ['VITE_WORKER_URL', 'VITE_POSTHOG_KEY']) {
      expect(names, `.env.production no longer declares ${needed}, which scripts/release-artifact-check.mjs compares against`)
        .toContain(needed);
    }
  });
```

The last loop is deliberate: it locks the two keys **because the staging guard measures against them**, so a future cleanup cannot silently break that gate.
**Verified now:** `vitest run tests/communityFreeSite.test.ts` → **15 passed / 0 failed**. *Recorded in session:* RED before the deletion, full gate `=== GATE PASS ===` with **1164 passed / 5 skipped**, worker-routes 37/0, site-guard 4/0, release-artifact 81/0.

### 3.3 The 2026-12-09 morning batch — the actual lines

All of this is **Verified now**: each hunk below was read out of `git show <hash>` on 2026-12-09, and the file each
came from was then re-read on disk at the cited line.

**`c71f834` — the working tree stops being one `git add -A` away from a disaster.** Five paths inside the repo
directory are not this product (another project's Electron checkout, a Hugging Face Space checkout, Qoder's local
state, Playwright output, a stray tesseract pack). §7.1 of this file reported the exposure; the fix ignores them
by absolute path so no similarly-named file elsewhere is silently hidden — `.gitignore:71-78`:

```gitignore
# Directories that are other projects' checkouts or a tool's local state, sitting inside this working
# tree. None is a source file of this product, and `git add -A` would take all of them in.
/Prism File Hero Desktop/
/docling-hf-space/
/.qoder/
/test-results/
# A stray tesseract language pack dropped at the repo root; the real copy is vendored under public/ocr.
/eng.traineddata
```

Nothing was deleted, which AGENTS.md §6 requires (6 GB of unrecoverable output stayed on disk).
`git check-ignore -v` confirms all five rules; `git status --short` now returns exactly one line.

**`f063749` — the sitemap becomes a pure function of the tree.** `site/tools/generate-sitemap.mjs` deleted
`const today = new Date().toISOString().slice(0, 10);` and changed the emitter:

```js
// before
${uniq.map(u => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join("\n")}
// after
${uniq.map(u => `  <url><loc>${u}</loc></url>`).join("\n")}
```

The reason is not tidiness: `site/sitemap.xml` is a committed file, so a regeneration on any new day rewrote all
40 `<lastmod>` values and advertised a date nobody chose — and that diff is what would have made
`tests/generatedFeaturePages.test.ts`-style byte comparisons meaningless for the sitemap. The covering test is new
in `tests/seoMetadata.test.ts`: *"regenerating the sitemap changes nothing"* runs the generator into
`mkdtempSync(...)` with `PRISM_SITE_OUT` pointed there and asserts `readFileSync(dir/sitemap.xml) === readFileSync(committed)`.
Commit message records the test was written first and watched to fail on the date diff alone.

**`a1f876e` — two vacuous artifact assertions made real.** New single-source list,
[`scripts/retired-feature-slugs.mjs`](file:///mnt/hdd/Prism/prism-file-hero/scripts/retired-feature-slugs.mjs):

```js
export const RETIRED_FEATURE_SLUGS = [
  'compare-pdf', 'grammar-and-spell-check', 'pdf-qa-assistant', 'pdf-summary',
  'vat-ready-workbooks', 'per-client-rules-engine', 'industry-templates',
];
```

`scripts/release-artifact-check.mjs` then replaced a four-item literal list (which probed only
`/features/compare-pdf.html`) with a spread over that list, plus a guard so the list cannot be trimmed to restore
a green run, and `tests/communityCatalogue.test.ts` now imports the same array instead of keeping its own copy:

```js
const MISSING_PATHS = [
  '/assets/does-not-exist.js',
  '/assets/does-not-exist.css',
  '/definitely-not-here.html',
  ...RETIRED_FEATURE_SLUGS.map((slug) => `/features/${slug}.html`),
];
ok('the retired-feature list is still the seven pruned slugs', RETIRED_FEATURE_SLUGS.length === 7, `count=${RETIRED_FEATURE_SLUGS.length}`);
```

The second half is the more important change — the route-order assertion was satisfiable by deleting the feature it
checks. Before (`indexOf` of a route that need not exist, and `-1` sorts before every real offset):

```js
ok('the donation routes are registered before the final 404', donationRoutes.indexOf('/api/donations/') < donationRoutes.lastIndexOf("error: 'Not found'"), '');
```

After (`scripts/release-artifact-check.mjs:337-344`):

```js
const firstDonationRoute = workerSrc.indexOf('/api/donations/');
const finalNotFound = workerSrc.lastIndexOf("error: 'Not found'");
ok('the Worker registers the donation routes at all', firstDonationRoute !== -1, 'worker/src/index.ts names no /api/donations/ route');
ok('the donation routes are registered before the final 404', firstDonationRoute !== -1 && firstDonationRoute < finalNotFound, `donations=${firstDonationRoute} notFound=${finalNotFound}`);
```

**Verified now:** both new assertions appear as `PASS` lines in the 09:36 gate run, inside a block that needs no
`PRISM_ARTIFACT_ENV` — the bare block opened at `scripts/release-artifact-check.mjs:299`, which is why they run on
every artifact check and not only the staging one. `check:release` went **81 → 89 assertions**.

**`1029a0b` + `2a7c8c6` + `ca6698b` — the review record stops living only in a git-ignored file.** The findings and
the 2026-12-08 review are now tracked (`docs/audit/2026-12-04-whole-branch-review-findings.md`, 108 lines;
`docs/audit/2026-12-08-branch-review-and-scan.md`, 614 lines with the four stale points corrected in place and a §11
saying what was wrong and how it was re-measured), and `docs/audit/baseline.md` gained the two missing dated
sections — `## 2026-12-07 — pre-launch hardening: six deferred minors closed, each with a test` and
`## 2026-12-08 — the staged "Option 2" batch and the two fixes: the branch is push-ready, and not pushed`, which is
what AGENTS.md §3/§5 asked for and this file's §8.1 reported as owed.

**`2e64c70` — the runbook's banner now sits above what it covers.** The "Historical record" blockquote moved from
line 3 to line 36 of `docs/staging-runbook.md`, so the live three-step procedure leads the file and "everything
below this heading is the historical record" points at the material it actually describes. Two stale paragraphs
(staging Supabase/Clerk as the pre-production target, "steps 4–7") moved with the archive instead of being deleted,
and now say "sections 4–7 below".

**`54632e4` — the reconciliation gap this file could only point at is now written down for the owner.** New
paragraph in `docs/community-cutover-owner-actions.md`, and every load-bearing claim in it re-checked against the
tree today: capture happens only in `worker/src/index.ts:279`, `POST /api/paypal/webhook` is on the deleted-route
list that `scripts/worker-routes-check.mjs` asserts, `DONATION_PRESETS` lives in
`worker/src/donations/donationPolicy.ts:11`, and `intent: 'CAPTURE'` at `worker/src/donations/paypalOrders.ts:156`
is why an abandoned approval is not money quietly lost:

> **PayPal's own account activity and transaction export are the only record such an event exists in, and the only
> reconciliation available** — check there (search the Business account for the preset amounts, $3.00 / $5.00 /
> $10.00 USD …) if a donor says they approved but saw no thank-you page; the site can neither confirm nor refute them.

---


### 4.1 Whole-branch review (Plans A+B+C+D), 2026-12-04

Source: the git-ignored ledger [`.superpowers/sdd/D-paypal-donations/progress.md`](file:///mnt/hdd/Prism/prism-file-hero/.superpowers/sdd/D-paypal-donations/progress.md) (247 lines; the review section starts at line 147). One fresh reviewer over `32217b7..531d58b` (53 commits), reading `review-core.diff` (348 KB) with the 5.8 MB full package for spot-checks, plus both plans' Review Focus sections verbatim.

**Verdict: "with fixes". 0 Critical · 5 Important · ~14 Minor · 7 plan defects · 12 "declined to judge" lines.** Recorded limitation: this harness exposes no model override, so the reviewer inherited the session model rather than a named top model.

All five Important findings were fixed with RED→GREEN tests and landed in `12e642a`:

| # | Finding | Fix and the test that carries it |
|---|---|---|
| 1 | `PAYPAL_ENV` **failed open to live**, with an inverted justifying comment and a divergent second copy in the probe. The unset case actually made 1 live token request | `mode()` accepts only the exact strings; `tests/paypalOrdersClient.test.ts` *"an unset or malformed PAYPAL_ENV makes no request at all"*, re-pinned in `tests/donationSandboxCheck.test.ts` |
| 2 | A lost KV binding silently un-counted every throttle while the suite stayed green (the guard was `>= 1` binding) | `tests/workerFreeCore.test.ts` pins production + staging namespaces by id and pins localtest as unbound; deleting the production block now fails with *"production lost its KV binding"* |
| 3 | The PayPal return/cancel URLs were the last `.html` URLs in the product, against this branch's own 308 ruling | exact-body and trailing-slash tests in `tests/paypalOrdersClient.test.ts` |
| 4 | `/donate` — the one page this branch added with a form, radio group, tinted checked state and disabled button — was **outside** the branch's own contrast/overflow acceptance gate | `tests/e2e/community-redesign.mjs` PAGES includes it, 98 → 106 checks, `legend` added to the measured selectors |
| 5 | The no-Origin branch of the CORS gate was untested, so a reader could "fix" it into a 403 and break PayPal's own return navigation | `tests/donationRoutes.test.ts` pins refuse-for-body and still-counted; teeth proved by removing `&& origin !== null` (test fails 403 ≠ 400) |

Plus a measurement-correction pass: the audit trail had quoted stale counts (C1 approval date, client 20→22, routes 17→18, sandbox 10→11, visual system 17→16, suite 104/1134→105/1148, acceptance 98→106), all re-measured from runs.

### 4.2 Rulings the reviewer set aside and I decided (27 `Ruling:` lines; the material ones)

| Ruling | Reasoning | Cost if wrong |
|---|---|---|
| Unsalted `SHA-256(ip)` in a 660-second KV key is effectively the IP (IPv4 brute-forces in seconds) | the scheme predates this branch (`worker/src/index.ts` already hashed IPs for activation) and Plan D3 specified it; the comment was corrected in `donationThrottle.ts` instead of changing the scheme | a KV dump exposes donation request volumes per IP for ten minutes. A per-deploy salt or HMAC is an owner option |
| A caller with no Origin and a valid preset can open a $3–$10 order | money credits the project, order ids are not enumerable, capture needs the payer's approval, and the window caps 10 creates / 5 captures per order per 10 min. Blocking it breaks PayPal's own return navigation | quota-free donation spam against own account |
| `captureStatusOf` refusing a multi-capture order | unreachable for one purchase unit and errs toward refusing | none material |
| A payer editing the amount up on PayPal's page | the re-read requires a preset value, so we refuse rather than capture a larger charge; already tested | none material |
| `script-src 'unsafe-eval'` stays | the vendored Tesseract worker calls `new Function` and `wasm-unsafe-eval` does not cover it; measured and documented at `scripts/build-release.mjs:40-43`, and this branch *narrowed* the CSP | wider script surface than ideal |
| `connect-src https://*.cloudflare.com` breadth + PostHog in the CSP | predate Plan D and are not a PayPal surface | owner decision to narrow alongside the analytics question |
| `www.prismfilehero.com` returns to the apex via `FRONTEND_URL` | deliberate per D0 ("nothing request-derived") | none |
| Paid-product leftovers in the operator's git-ignored `worker/.dev.vars.localtest` (`PAYPAL_WEBHOOK_ID`, `PAYPAL_PLAN_*`) | not repo state; flagged for **optional owner rotation**, not deleted, because it is the owner's secret file | a stale webhook id |

### 4.3 The 13 deferred minors — disposition re-checked today

**Closed by commits made after the review (Verified now):**

| Minor | Closed by | Proof on disk |
|---|---|---|
| `.home-cta` had no `:disabled` affordance, so Donate looked live while dead | `5c36457` | `tests/communityVisualSystem.test.ts:390-407` asserts opacity `< 1`, `cursor: not-allowed`, and that the rule declares **no** colour/background/border paint |
| Blocked `location.assign` left the button disabled forever with no recovery | `0c8da81` + `3c2e89e` | `donate.js:96-104` (8 s recovery) and `:143-158` (pagehide/pageshow) |
| No byte-compare of the committed feature pages | `ee29805` | `tests/generatedFeaturePages.test.ts` |
| `worker/src/index.ts` logged the whole caught error object | `6e79a1c` | [worker/src/index.ts:306](file:///mnt/hdd/Prism/prism-file-hero/worker/src/index.ts#L306) `console.error('[Worker] Uncaught error:', error instanceof Error ? error.name : 'non-Error', '— answered 500');` |
| Dead AI-family / desktop / android vocabulary in the generator | `1753d77` + `e1aaeee` | `grep -iE 'ai labs\|desktop\|android' site/tools/generate-features.mjs` → **empty** |
| Four plan drafts one `git add -A` away from a competing copy | `12e642a` then `82dc378` | 0 tracked at HEAD |

**Disposition as of `ca6698b` — 11 closed by a commit, 2 open by choice.** Items 2–6 of the list below were scheduled
into the 2026-12-09 morning batch and are now closed; the same tracker keeps the history of what each was:

| # | Was | Closed by | Proof re-read on 2026-12-09 |
|---|---|---|---|
| 2 | `release-artifact-check.mjs:328` route-order assertion passed vacuously | `a1f876e` | presence test first (`:337-343`); the vacuity was reproduced by stripping the `/api/donations/` literals from a copy of `worker/src/index.ts` — old expression `true`, new expression `false` |
| 3 | only 1 of 7 retired slugs probed for a true 404 | `a1f876e` | `MISSING_PATHS` spreads `RETIRED_FEATURE_SLUGS`; length asserted at 7; `tests/communityCatalogue.test.ts` imports the same array |
| 5 | `<lastmod>` stamped with the day the generator ran | `f063749` | generator emits `<loc>` only; `tests/seoMetadata.test.ts` *"regenerating the sitemap changes nothing"* byte-compares against the committed file |
| 6 | current staging procedure sat under the `Historical record` banner | `2e64c70` | `docs/staging-runbook.md`: procedure leads, banner now at line 36 |
| 7 | no wording for "payer approved and never came back" | `54632e4` | new paragraph in `docs/community-cutover-owner-actions.md`; capture route, deleted webhook route, presets and `intent: 'CAPTURE'` all cited and re-verified |

**Still open (1) — accepted, and now written into `docs/audit/2026-12-04-whole-branch-review-findings.md` §3 as open by choice:**

1. [site/assets/donate.js:18](file:///mnt/hdd/Prism/prism-file-hero/site/assets/donate.js#L18) — `var APPROVAL_HOSTS = { "www.paypal.com": 1, "www.sandbox.paypal.com": 1 };` allowlists **both** hosts regardless of deployed mode, so the client-side second check cannot catch a staging Worker on live credentials. The Worker is the authority and does catch it; this is defence in depth, left deliberately.

**Closed after this file was written:** [tests/donationEntryPoints.test.ts:137-143](file:///mnt/hdd/Prism/prism-file-hero/tests/donationEntryPoints.test.ts#L137) — the `beforeAll` still runs `build-release.mjs`, because that is what stops the artifact checks reading an assumed `deploy/`, but the hook now names its own 60 s budget (`f237b24`). It stopped being a style question when it made the first full gate on this branch fail with `Hook timed out in 10000ms`; the RED/GREEN evidence is in §5.

### 4.4 Security reviews

| Review | Result | Class |
|---|---|---|
| **L3 deep review**, first run of the staged turn | **0 findings** — "No security issues found." | Recorded |
| **L3 deep review**, over the two newest commits `93f4876..3d5a174` | **0 findings** | Recorded |
| **L3 deep review over `3d5a174..ca6698b`** | run 2026-12-09: **0 findings** — "No security issues found." The morning batch is docs, tests and guard scripts only | **Verified now** |
| **L3 deep review over every commit after `ca6698b`, through `1f88963`** | run 2026-12-09, before the push: **0 findings** — "No security issues found." The commits it added to the reviewed range are docs, one test-hook budget, and this file | **Verified now** |
| **L3 deep review of the commit that carries this row** | cannot be recorded here before it exists: a pass runs after this commit and before the push, and its result is reported with the PR. Nothing in this commit is code — `git diff --name-only` for it lists `docs/` files only | stated as not-yet-run |
| **History secret scan** over `main..community/d-donations` (history, not HEAD) | 67 commits, **963 blob objects (10,956,813 bytes)**, 16 patterns → **14 hits, all triaged to non-credentials**. **None of the repository's own 8 patterns matched anything in the range.** | Recorded + reproduced in session |
| **History secret scan re-run over `origin/main..HEAD`** | newest pass 2026-12-09 at the push batch: **81 commits, 1,029 blobs (12,094,083 bytes), 16 patterns → the same 14 hits** (earlier passes: 67/963 at the staged turn, 70/1,011 at `1029a0b`, 77/1,023 in the morning). They are only the two loose shapes — 4 `Bearer header value`, 10 `assigned secret value`; every strict credential shape (GitHub, PostHog, Groq, Stripe, AWS, Slack, Google, Cloudflare, JWT, private key) matched **zero** blobs. Positive control run alongside it: synthetic PostHog/GitHub/JWT/`password:` inputs — all four patterns **FIRES** | **Verified now** |
| **`npm run check:secrets`** | `secret scan: 635 tracked files checked; no credential-shaped values found.` | **Verified now**, exit 0 |

The 14 hits, all read at their source line:

| Hits | Path | What it actually is |
|---|---|---|
| 3 | `scripts/worker-routes-check.mjs:52,102` (+ an earlier revision) | a forged `alg:none` JWT whose entire purpose is proving a bearer token does **not** unlock a removed route |
| 1 | `scripts/staging-probe.mjs:37` (a version that no longer exists) | RS256 JWT with `kid:"fore"`, `exp` **2001-09-09** — hand-built and long expired |
| 6 | `tests/donationRoutes.test.ts:44`, `tests/donationSandboxCheck.test.ts:14`, `tests/paypalOrdersClient.test.ts:32` (two revisions each) | `PAYPAL_SECRET` **test stubs** |
| 2 | `tests/stressTestAllTools.test.ts:510`, `tests/workstreamC.test.ts:140` | `testPassword` / `unlockPassword` encrypting a local test PDF |
| 2 | `tests/features/ocr-extraction.test.ts:166-167` | the documented Supabase **local-stack default** JWT secret, in a test for a minting script since deleted |

Supplementary checks: the only credential-named paths the range touched are `scripts/mint-local-tokens.mjs` and `scripts/paypal-live-secrets-wizard.sh`, both deleted in `3f0ce70`; the wizard piped into `wrangler secret put` and echoed nothing, and the mint script used the documented local-dev default — neither embedded a real credential.

**Stated limits:** pattern matching is not proof of absence — binary blobs are skipped and a credential that does not match one of the 16 shapes is invisible. `check:secrets` reads only HEAD's tracked files, which is precisely why the history scan exists. The L3 deep review's scope is the tool's own "unreviewed commits since the manual baseline", not literally `main..HEAD`.

### 4.5 The branch review document — was stale and untracked; now corrected and tracked

When this file was first written, [docs/audit/2026-12-08-branch-review-and-scan.md](file:///mnt/hdd/Prism/prism-file-hero/docs/audit/2026-12-08-branch-review-and-scan.md) sat untracked at 482 lines, written 2026-12-08 23:09:42 — **12 minutes before `93f4876`** — and was stale in exactly four places:

| Doc | Said | Actual |
|---|---|---|
| header, §1 | HEAD `82dc378`, 67 commits, 326 files, +14,890/−24,589 | HEAD `3d5a174` at the time, **69 / 327 / +14,940 / −24,592** |
| §2.2 | `.env.production` "touched by **0 commits in the range**", six keys | touched by `3d5a174`; **three** keys remain |
| §5.1 | three throwaway scripts | a fourth exists: `/tmp/prism-nav-paint-probe.mjs` (4,151 B, 23:18) |
| §8 | "a second L3 deep review was approved … and has not been executed" | it was run over the two new commits — 0 findings |

**Resolved by `1029a0b`** (09:04:44, 1 file, +614): the corrections were made in place, tagged as corrections, and
the file is now committed, with a §11 recording what was wrong, what was measured, and how. Its `file:line` claims
had all been re-read before that. The history scan was **re-run rather than assumed**: 70 commits / 1,011 blobs at
`1029a0b`, the same 14 non-credential hits — re-run again by me at 77 commits / 1,023 blobs, still 14, and once more
at the push batch: 81 commits / 1,029 blobs, still the same 14 (§4.4).

---

## 5. Verification gates

### 5.1 Full AGENTS.md §2 gate re-run on HEAD `ca6698b` — Verified now

`bash /tmp/prism-gate.sh with-servers` (localtest `:8788` started **before** the default `:8787`), started 09:36:56,
log complete 09:39:09 at `/tmp/gate-full-093656.log`, **exit 0**, ending `workers stopped, ports free` / `=== GATE PASS ===`:

| Step | Command | Result read from the output |
|---|---|---|
| 1 | `npx tsc --noEmit` + `npm run typecheck --prefix worker` | both **exit 0** (the script is `set -euo pipefail`; it reached step 6) |
| 2 | `npx vitest run --pool=threads --maxWorkers=2` | **106 test files passed · 1,165 passed, 5 skipped (1,170) · 67.48 s** |
| 4 | `npm run check:worker` vs localtest Worker :8788 | `=== worker-routes-check: 37 passed, 0 failed ===` |
| 5 | `npm run check:site-guard` | `=== site-guard-check: 4 passed, 0 failed ===` |
| 5 | `npm run check:asset-integrity` | `asset integrity: 42 pages, 205 fingerprinted references, 84 SRI-pinned references` + `PASS every local asset URL matches the bytes on disk.` |
| 5 | `npm run check:secrets` | `secret scan: 634 tracked files checked; no credential-shaped values found.` |
| 6 | `npm run release:build` | `deploy/ assembled: 102 files, 32.4 MB — the marketing/tools site at /, nothing else` (`financial-tools.js`, 1 chunk) |
| 6 | `npm run check:release` vs default Worker :8787 | `=== release-artifact-check: 89 passed, 0 failed ===` — **up from 81**. The +8 accounts exactly: six extra retired-slug probes (1 → 7), the list-length guard, and the new donation-route presence assertion. All of them appear as `PASS` lines in this run |

The earlier 08:22–08:30 pass on `3d5a174` (106 files, 1,164/5, `check:worker` 37/0, `check:release` 81/0) is superseded
by this one; the +1 test is `f063749`'s sitemap byte-compare.

### 5.1b The gate that failed, and the one that replaced it — Verified now

The first full gate of the push batch ran on `2bc5098` and **failed**: `GATE FAIL: vitest exit 1`,
`Hook timed out in 10000ms` at `tests/donationEntryPoints.test.ts:135`, `Test Files 1 failed | 105 passed (106)`,
`Tests 1,161 passed | 9 skipped`. The background task for that run reported *exit 0*, because the shell line that
launched it ended in a `tail` — the verdict lives in the log, never in the notification. Nothing was pushed on the
strength of the notification.

Root cause, measured rather than assumed: that `beforeAll` shells out to `scripts/build-release.mjs` so the artifact
checks read a built `deploy/` instead of an assumed one, and the assembly measures **~1 s warm** here. Vitest's
default 10 s hook budget was therefore never a product defect — it was NTFS and machine load, the same class `AGENTS.md`
§2 warns about. This is the deferred minor §4.3 used to list as accepted, and it is the reason that listing changed.

The fix is test-only (`f237b24`, 1 file, +3/−1) and was proven against the failure class, not against one afternoon:
`npx vitest run tests/donationEntryPoints.test.ts --hookTimeout=100` reproduces the identical timeout on the pre-fix
file (**7 passed / 4 skipped** — the four artifact checks never ran), and on the fixed file the same hostile global
budget yields **11 passed**, because an explicit per-hook value overrides it.

Full gate on `1f88963`, log closing 12:00:47 local, ending `workers stopped, ports free` / `=== GATE PASS ===`:
typecheck ×2 · vitest **1,165 passed / 5 skipped (1,170)**, started 11:54:50, **211.60 s** · `check:worker` **37/0** ·
`check:site-guard` **4/0** · asset integrity 42 pages / 205 fingerprinted refs / 84 SRI pins · `check:secrets`
**635** tracked files clean (the +1 file is this report) · `release:build` + `check:release` **89/0**. Ports 8787,
8788, 8790 and 8793 were re-checked free with `lsof` after the run.

### 5.2 AGENTS.md §2 step 3, and the browser gates — re-run today; step 7 (staging) was not

| Gate | Command | Result |
|---|---|---|
| Schema retirement probe | `node scripts/schema-retirement-probe.mjs` | **5 passed, 0 failed**, exit 0 — `fresh install: 0 retired objects left` · `upgrade: the objects existed before the migration (20 found)` · `upgrade: 0 retired objects left` · `restore: 0 retired objects left` · `the migration drops exactly the discovered objects — 20 named vs 20 expected`. Throwaway `postgres:17-alpine` on `127.0.0.1:55436`, container `prism-b6-schema-probe`, **the project database untouched**, container removed afterwards |
| Financial e2e, Chromium | `node tests/e2e/financial-tools.mjs` | **19 passed, 0 failed**, `external requests blocked: 0`, exit 0 |
| Financial e2e, WebKit | `PW_BROWSER=webkit node tests/e2e/financial-tools.mjs` | **19 passed, 0 failed**, 0 external requests — the `de637ae` `blob:`/`data:` fix still holds on the engine that surfaced it |
| Redesign e2e, Chromium | `node tests/e2e/community-redesign.mjs` | **106 passed, 0 failed**, `home measured 223 colour pairs, lowest 3.82:1` |
| Redesign e2e, WebKit | `PW_BROWSER=webkit node tests/e2e/community-redesign.mjs` | **106 passed, 0 failed** |
| Site visibility | `node tests/e2e/site-visibility.mjs` | **44 passed, 0 failed** — no premium/doorway/sign-in copy, no AI claim, tile destination keeps its uploader, financial CTA opens the statement tool |

**Not run, and no claim is made about it:** the staging artifact path —
`npm run release:build:staging && PRISM_ARTIFACT_ENV=staging npm run check:release` and
`node scripts/staging-probe.mjs` — needs the deployed staging URLs. That the fresh production-artifact run printed
the donation-route assertions is not a substitute: those assertions live in an ungated block
(`scripts/release-artifact-check.mjs:299`), so nothing here exercised the staging-only
`PRISM_ARTIFACT_ENV === 'staging'` guard at `:266`.

Gate ordering note (AGENTS.md §2): when two `wrangler dev` environments run at once, **start `--env localtest` before the default one** — both bind the miniflare inspector at `127.0.0.1:9229` and the second dies with `Address already in use` plus an esbuild deadlock dump that looks like a code error. The proxy environment also has to be stripped for local browser probes (`env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u all_proxy -u ALL_PROXY`, plus `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`), otherwise loopback navigations return **407 Proxy Authentication Required**. A measured trap to go with it: `tests/e2e/community-redesign.mjs` binds `127.0.0.1:8794` **itself** (`tests/e2e/community-redesign.mjs:44`), so a `wrangler pages dev deploy --port 8794` left running makes the script die with `EADDRINUSE` — that is what happened on the first attempt today, and the run above is the one after the port was freed.

---

## 6. What changed in the shipped surface, in plain product terms

| Change | What a visitor gets |
|---|---|
| Bridge deleted (`9fb56a7`) | identical pages, plus tool-card hover shadows **back** on 36 tool pages |
| Nav pill fallback (`93f4876`) | the navigation bar has a warm ground even on an engine without `color-mix()`, instead of going transparent |
| Donate lifecycle (`3c2e89e`) | a returning payer sees a fresh form instead of a dead button, and is never falsely told "PayPal didn't open" after a real navigation |
| Generator self-consistency (`e1aaeee`) | tool pages describe themselves as websites and show the same breadcrumb a crawler reads |
| Asset fingerprints (`ee29805`, `93f4876`) | returning visitors cannot keep executing a cached `?v=` copy of changed code |
| Keys removed (`3d5a174`) | nothing user-visible; the repo stops advertising an account system the product does not have |

---

## 7. Uncommitted state — what exists that no commit contains

### 7.1 Untracked working-tree entries — Verified now, and now nearly empty

At 08:30 this section listed six untracked paths and called out the `git add -A` hazard. **`c71f834` closed it**:
`git status --short` today returns exactly one line —

```
?? docs/audit/2026-12-09-branch-update-report.md
```

— which is this file. The other five went as follows: `docs/audit/2026-12-08-branch-review-and-scan.md` was
**committed** by `1029a0b` (+614 lines, corrections applied first), and the four foreign paths were **ignored by
absolute path**, not deleted, which is what AGENTS.md §6 requires:

| Path | Was | Now |
|---|---|---|
| `Prism File Hero Desktop/` | 6.1 GB untracked (a separate Tauri shell's `node_modules` + `src-tauri`) | ignored at `.gitignore:73`; still on disk, untouched |
| `docling-hf-space/` | 91 KB, containing only a nested `.git` | ignored at `.gitignore:74` |
| `.qoder/` | 8 KB of local Qoder settings | ignored at `.gitignore:75` |
| `test-results/` | 512 B runner state | ignored at `.gitignore:76` |
| `eng.traineddata` | 5.0 MB stray Tesseract pack | ignored at `.gitignore:78` |
| `docs/audit/2026-12-08-branch-review-and-scan.md` | the review record, carried by nothing | **tracked** since `1029a0b` |

**Verified now:** `git check-ignore -v` prints a matching rule for all five, and the ignore patterns are anchored
(leading slash), so a legitimately-named source directory elsewhere is not silently hidden.

### 7.2 Git-ignored artifacts (will not travel with a clone)

| Path | Contents, measured 09:44 |
|---|---|
| `evidence/bridge-removal/` | 2.5 MB — before/after screenshots + `report.json` (the §2.1 probe output), unchanged since 22:15 yesterday |
| `evidence/community-redesign/` | 3.8 MB — 28 screenshots, **rewritten 09:41 and 09:42 today** by the Chromium and WebKit runs |
| `evidence/e2e-financial/` | 356 KB — screenshots + downloaded workbooks, rewritten 09:42 today |
| `evidence/features/` | **74 MB** — the single largest ignored item in the tree |
| `evidence/design/`, `before-after/`, `checkout-return/`, `staging/`, `live/`, `paid-tool-output/` | 2.8 / 1.1 / 1.0 / 0.9 / 0.3 / 2.0 MB — several date from the paid product and show retired states (`journey-entitled`, `journey-paypal-approval`, `diag-signin-*`) |
| `.superpowers/sdd/` | self-ignored via `.superpowers/sdd/.gitignore`. Holds the review record's origin: `D-paypal-donations/progress.md` (247 lines), `review-32217b7..531d58b.diff` (5.8 MB), `review-core.diff` (348 KB) — now **copied into tracked `docs/audit/` by `2a7c8c6`**, so a clone carries the findings even though this directory does not |

**New observation from this pass:** `evidence/` totals roughly 90 MB and still holds paid-product screenshots that no
longer describe the free product. Nothing ships them (`/evidence/` is ignored, and `check:release` inspects only
`deploy/`), so this is hygiene, not correctness — and deletion is the owner's call, not mine.

### 7.3 Throwaway tooling in `/tmp` — Verified now

| Path | Size | Mtime | Purpose |
|---|---|---|---|
| `/tmp/prism-gate.sh` | 2,872 B | Dec 7 13:59 | full gate wrapper: starts localtest before default, kills by port (`lsof -ti`), prints `=== GATE PASS ===` only on full success — re-used at 09:36 today, exit 0 |
| `/tmp/prism-bridge-probe.mjs` | 9,414 B | Dec 8 22:12 | the 42-page render probe behind `evidence/bridge-removal/` |
| `/tmp/prism-history-secret-scan.mjs` | 4,048 B | Dec 8 22:42 | the §4.4 history scanner (16 patterns, skips binaries, redacts matched values) — re-run 09:40 today |
| `/tmp/prism-nav-paint-probe.mjs` | 4,151 B | Dec 8 23:18 | the pill computed-style probe |
| `/tmp/env.production.bak` | 334 B | Dec 8 23:22 | **pre-fix copy of `.env.production` — it still contains the three removed key values on disk.** Outside git, but it is the one file here carrying credential-shaped values; delete it when the rollback is no longer wanted |
| `/tmp/prism-gate-evidence-0933/` | 5 files | created 09:36 today | copy of the 09:31–09:33 gate logs, preserved before the fresh run overwrote `/tmp/gate-*.log` |
| `/tmp/gate-full-093656.log`, `/tmp/probe-schema-0940.log`, `/tmp/e2e-*.log` | — | 09:39–09:42 today | the raw §5.1/§5.2 output this file quotes |

**Method note worth keeping:** the first history-scan attempt today (09:38) was **invalid and silently so** — the pattern
string begins with `-`, so `grep` read it as an option, errored on every blob, and the loop reported `hit_blobs=0`.
That is a false pass, not a clean scan. It was discarded, the existing 16-pattern Node scanner was used instead, and
a positive control (synthetic PostHog / GitHub / JWT / `password:` inputs) was run to prove the patterns fire.

### 7.4 Host changes outside the repository — Verified now

Playwright's WebKit bundle was augmented with Ubuntu noble `libicu74` and `libflite1` extracted into
`~/.cache/ms-playwright/webkit-2336/minibrowser-wpe/sys/lib/` (50 entries). Nothing in git records this. It is still
in place: **both** WebKit e2e runs today (`financial-tools` 19/0, `community-redesign` 106/0) launched successfully,
which is the proof the patch survives — but a fresh machine still needs it before `PW_BROWSER=webkit` can run.

---

## 8. Gaps and what is owed

### 8.1 The baseline record gap — reported at 08:30, closed at 09:11 by `2a7c8c6`

When this file was written, `docs/audit/baseline.md` had **no entry dated 2026-12-07 or 2026-12-08**; the last
close-outs were `## 2026-12-04 — Plan C shipped` and `## 2026-12-04 — Plan D shipped`. AGENTS.md §3 makes that file
the documentation step after verification, and it had not been written since Plan D shipped.

**Resolved, and the fix is what AGENTS.md §3 asks for rather than a note in chat.** Verified now:

| Measure | Value |
|---|---|
| `docs/audit/baseline.md` | **235,499 bytes** (was 228,608), +59 lines |
| New sections | `## 2026-12-07 — pre-launch hardening: six deferred minors closed, each with a test` at **line 2983**; `## 2026-12-08 — the staged "Option 2" batch and the two fixes: the branch is push-ready, and not pushed` at **line 3008** |
| What each row carries | commit · what it closed · the test that proves it with its file:line · the suite count at that commit |
| Also un-ignored | `docs/audit/2026-12-04-whole-branch-review-findings.md` (108 lines) — the verdict, the five Important findings, the ten rulings, the thirteen deferred minors, each disposition re-read against this tree |

The honest boundary the entry keeps: the 2026-12-07 counts are labelled **"Recorded in session" for the dates shown**,
with the 2026-12-09 full re-measurement cited as the reason they are trusted, and the entry states outright that the
branch is *"push-ready, and not pushed"*, with the credential cause named.

### 8.2 Push and PR are still blocked — cause re-confirmed by an attempted write at 09:44

| Check | Result |
|---|---|
| `command -v gh` | **not on PATH** |
| `credential.https://github.com.helper` in `~/.gitconfig` | `!/tmp/kilo/gh_2.98.0_linux_amd64/bin/gh auth git-credential` — `test -x` on that path: **ABSENT** (same helper registered for `gist.github.com`) |
| `~/.config/gh/hosts.yml` | exists, **0** `oauth_token` entries |
| `GH_TOKEN` / `GITHUB_TOKEN` | unset (count of matching env vars: **0**) |
| Anonymous read | works — `git ls-remote --heads origin` exit 0 → `32217b7  refs/heads/main`, so **the remote has no copy of this branch and `main` is untouched** |
| `git push --dry-run -u origin community/d-donations` | **fails before anything is sent**: `/tmp/kilo/gh_2.98.0_linux_amd64/bin/gh auth git-credential get: line 1: …: No such file or directory` then `fatal: could not read Username for 'https://github.com': terminal prompts disabled` |

A `--dry-run` mutates nothing, so this is a genuine re-measurement rather than a restatement. Nothing was written to
git config, no helper was worked around, and no success was fabricated. When credentials are restored, the intended
commands are exactly:

```
git push -u origin community/d-donations
gh pr create --base main \
  --title "Community edition: free local tools, redesign, donations" \
  --body-file <body that links docs/community-cutover-owner-actions.md and lists §8.3>
```

**Standing constraints: do not merge. Do not push `main`. No history rewrite. No production action.**

**Resolved 2026-12-09, later the same day — the owner fixed the credentials, and the cause is gone.** `gh` now
exists at `/usr/bin/gh` (it was absent from PATH, from the login-shell PATH, from pacman, and from the filesystem
earlier today); `gh auth status` answers *Logged in to github.com account XanPharaoh (keyring)* with scopes
`gist read:org repo workflow`. The dead helper is gone too: `git config --get credential.https://github.com.helper`
now reads `!/usr/bin/gh auth git-credential` instead of the `/tmp/kilo/gh_2.98.0_linux_amd64/bin/gh` path that made
every write fail, and nothing in this batch edited git config. `/tmp/env.production.bak` is deleted.
`git ls-remote --heads origin`, authenticated, still returns `32217b7  refs/heads/main` only: nothing had been
pushed as of the measurement above.

### 8.3 Not proven anywhere — must appear in the PR body

| Claim | Why it is unproven | Where the nearest evidence stops |
|---|---|---|
| **Live PayPal money movement** | only the sandbox path and the fail-closed environment gate were exercised; no real order was captured against the live provider | `docs/audit/baseline.md` `## 2026-12-04 — Plan D shipped` (:2944); owner steps at [docs/community-cutover-owner-actions.md:54](file:///mnt/hdd/Prism/prism-file-hero/docs/community-cutover-owner-actions.md#L54) |
| **iPhone Safari** | the WebKit used here is Playwright's **desktop** WebKit on Linux, not iOS Safari; the pill fallback that fix 1 addresses was validated in Chromium, and today's WebKit runs (19/0, 106/0) are still desktop WebKit | `baseline.md:2110`; §5.2 of this file |
| **Production schema migration** | `supabase/migrations/20261203000010_retire_billing_and_usage.sql` exists, and the local retirement probe passed **5/0 in throwaway containers at 09:40 today**, but nothing in CI or any agent run applies a migration anywhere — it is the owner's action after a verified backup | `baseline.md:2490`; owner doc lines 29-41 |
| **The staging artifact path** | `release:build:staging` + `PRISM_ARTIFACT_ENV=staging npm run check:release` and `scripts/staging-probe.mjs` were not run today; the fresh gate exercised the production artifact only | §5.2 |
| **L3 security review of `3d5a174..ca6698b`** | closed: the deep review ran twice on 2026-12-09 — once over the commits after `3d5a174`, once again at `1f88963` over every commit after `ca6698b` — both reporting **0 findings**. What it does not cover is the range before `3d5a174`, which is the whole-branch review's job (§4.4) | §4.4 |

Everything else this file asserts was re-run today: §5.1 is the whole of AGENTS.md §2 steps 1, 2, 4, 5, 6, step 3 is
§5.2's probe, and the browser gates are §5.2 too.

### 8.4 Owner-only cutover actions already documented

[docs/community-cutover-owner-actions.md](file:///mnt/hdd/Prism/prism-file-hero/docs/community-cutover-owner-actions.md) — tracked, **9,110 bytes** (1,206 larger than yesterday, by `54632e4`), sections at lines **14 / 29 / 42 / 54 / 116**. *Before Plan B ships*: cancel active PayPal subscriptions and email subscribers, export Clerk users + billing tables to a private backup, and **do not** delete the PayPal REST credentials from Cloudflare. *After Plan B ships*: delete the Clerk app and user data, take a verified Supabase backup, then apply `20261203000010_retire_billing_and_usage.sql`, rehearsing first with `node scripts/schema-retirement-probe.mjs`, which must print `5 passed, 0 failed` — **that is exactly what the 09:40 run today printed.** New since the earlier draft of this file: the approved-but-never-returned reconciliation paragraph (§3.3).

---

## 9. Reproduce everything in this file

```bash
# branch state (§1)
git rev-list --count origin/main..HEAD
git diff --shortstat origin/main..HEAD
git status --porcelain
git ls-remote --heads origin

# the sixteen commits of both batches (§1.1, §1.2)
git log --format='%h %ad %s' --date=iso -16

# the code lines (§2, §3.1-3.2)
git show 9fb56a7 -- site/assets/site.css site/assets/site.js
git show 3c2e89e -- site/assets/donate.js tests/donatePage.test.ts
git show b8255fa -- tests/generatedFeaturePages.test.ts
git show e1aaeee -- site/tools/generate-features.mjs tests/communityToolPages.test.ts
git show de637ae -- tests/e2e/financial-tools.mjs
git show 82dc378 --stat
git show 93f4876 -- site/assets/site.css site/assets/site.js tests/communityVisualSystem.test.ts
git show 3d5a174 -- .env.production tests/communityFreeSite.test.ts   # pipe through a redactor if printing values

# the code lines of the 2026-12-09 batch (§3.3)
git show c71f834 -- .gitignore
git show f063749 -- site/tools/generate-sitemap.mjs tests/seoMetadata.test.ts
git show a1f876e -- scripts/retired-feature-slugs.mjs scripts/release-artifact-check.mjs tests/communityCatalogue.test.ts
git show 2e64c70 -- docs/staging-runbook.md
git show 54632e4 -- docs/community-cutover-owner-actions.md
git show 2a7c8c6 -- docs/audit/baseline.md
git show ca6698b -- docs/audit/2026-12-04-whole-branch-review-findings.md

# gates that need no server (§5.1 steps 1, 2, 5)
npx tsc --noEmit
npm run typecheck --prefix worker
npx vitest run --pool=threads --maxWorkers=2
npm run check:asset-integrity && npm run check:site-guard && npm run check:secrets

# the whole of AGENTS.md §2 steps 1-6, in one go — localtest started before the default env
bash /tmp/prism-gate.sh with-servers          # ends "=== GATE PASS ===", exit 0

# step 3, schema retirement (docker, throwaway containers, never the project DB)
node scripts/schema-retirement-probe.mjs      # expect "5 passed, 0 failed"

# the browser gates (§5.2) — proxy stripped; note community-redesign binds 8794 itself
env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u all_proxy -u ALL_PROXY \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 node tests/e2e/financial-tools.mjs
env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u all_proxy -u ALL_PROXY \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 PW_BROWSER=webkit node tests/e2e/financial-tools.mjs
env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u all_proxy -u ALL_PROXY \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 node tests/e2e/community-redesign.mjs
env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u all_proxy -u ALL_PROXY \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 PW_BROWSER=webkit node tests/e2e/community-redesign.mjs
node tests/e2e/site-visibility.mjs

# the throwaways (§7.3) — all still on disk
node /tmp/prism-history-secret-scan.mjs main..community/d-donations   # 77 commits, 1,023 blobs, 14 hits
```

---

## 10. One line

Eighty-two commits, none of them described by a claim older than today's runs: the six staged items and two fixes
(`9fb56a7`…`3d5a174`), the morning batch (`c71f834`…`ca6698b`) that closed the record gaps — `baseline.md` dated for
2026-12-07 and 2026-12-08, the review docs committed, the 6.1 GB of foreign directories ignored rather than deleted —
and the push batch (`2bd165c`…this commit) that added the credential-and-provider cleanup section, tracked this file,
gave the artifact-assembly hook the budget it needed, and recounted the branch state. Twelve of the thirteen deferred
minors landed; the thirteenth is accepted in writing. The full AGENTS.md §2 gate ran green on this tree and printed
`=== GATE PASS ===` (106 files, 1,165/5 · `check:worker` 37/0 · `check:site-guard` 4/0 · `check:release` **89**/0),
the retirement probe passed 5/0 in throwaway containers, both engines cleared the browser gates, the history scan
over 81 commits returned the same 14 non-credential hits with a positive control to prove the patterns fire, and the
L3 deep review of every commit after `3d5a174` reported **0 findings**. What is left: **the push and the pull
request**, which happen after this file is committed and so cannot be reported inside it, and **four things not
proven** — live PayPal money movement, iPhone Safari, the production schema migration, the staging artifact path.
