# Branch review, change inventory and scan record — `community/d-donations`

Prepared 2026-12-08 against `/mnt/hdd/Prism/prism-file-hero`, branch `community/d-donations`, HEAD `82dc378`,
merge base with `main` `32217b7b47`.

Corrected 2026-12-09. The branch moved by three commits after this file was written (`93f4876`, `3d5a174`,
`c71f834`) and four statements here went stale as a result. Each is fixed in place, tagged
**[2026-12-09 correction]**, and §11 records what was wrong, what the measured value now is, and how it was
measured. Nothing outside those four points was re-run for the correction.

## 0. How to read this document

Every claim below carries one of two evidence classes. Nothing is asserted without one.

| Class | Meaning |
|---|---|
| **Verified now** | The command was re-run while this file was written, and its output is quoted or summarised here. |
| **Recorded in session** | The command was run during the work and its output was read at the time. The command is given so the claim can be reproduced. It has not been re-run for this document. |

No credential value appears anywhere in this file. Secret-shaped strings are described by shape, length and
location only.

---

## 1. Branch state — Verified now

**[2026-12-09 correction]** Re-measured at `c71f834`. The values originally written here were true of
`82dc378`; three commits landed after them.

| Property | Value at `c71f834` | Was at `82dc378` |
|---|---|---|
| Branch | `community/d-donations` | same |
| HEAD | `c71f834` | `82dc378` |
| Merge base with `main` | `32217b7b47` | same |
| Commits in `main..community/d-donations` | 70 | 67 |
| Range diff | 327 files changed, 14,949 insertions(+), 24,592 deletions(-) | 326 files, +14,890 / −24,589 |
| Committed feature pages | 36 (`site/features/*.html`) | same |
| Working tree | clean of tracked changes; the five paths formerly unlisted in §5.6 are now ignored, and this document plus `docs/audit/2026-12-09-branch-update-report.md` are the only untracked files | clean; five untracked paths |

```
$ git rev-parse --short HEAD
c71f834
$ git rev-list --count main..community/d-donations
70
$ git diff --shortstat main..community/d-donations
 327 files changed, 14949 insertions(+), 24592 deletions(-)
```

`git log --oneline 82dc378..c71f834` gives the three commits this correction is about:

| Hash | Subject |
|---|---|
| `93f4876` | fix(site): give the nav pill a background an engine without color-mix() can paint |
| `3d5a174` | chore(build): stop shipping Supabase and Clerk keys nothing reads |
| `c71f834` | chore(repo): ignore the foreign directories that sat in the working tree |

Their detail is §3.7 and §4.8.

---

## 2. Reviews

### 2.1 L3 deep security review — 0 findings — Recorded in session

The request was an explicit commit-range security request, so it was routed to the L3 deep committed-change
review. Settings resolved `l3_enabled: true` before it ran.

Result: **no security issues were found.**

Limit worth stating: the L3 deep review covers *unreviewed commits since the manual review baseline*. That is
the tool's own notion of scope and is not literally `main..community/d-donations`; the coverage of the range
itself is what §2.2 measures.

**[2026-12-09 correction]** The second L3 deep run was executed, over the two fix commits `93f4876..3d5a174`,
and again reported **no security issues**. §8 no longer lists it as pending.

### 2.2 History secret scan — 14 hits, all triaged as non-credentials — Verified now (reproduced)

The repository's own `npm run check:secrets` (`scripts/secret-scan.mjs`) reads only the tracked files in the
working tree at HEAD. That cannot see a credential that was committed and later deleted, so a throwaway
scanner read the object database instead: every blob object the range introduced, plus every commit message
and author/committer field.

Coverage and result, reproduced identically on a second run. **[2026-12-09 correction]** Re-run over the
whole moved range: 70 commits, 1011 blob objects, 11,313,464 bytes, and still exactly the same 14 hits — the
three commits added since the first run introduce no credential-shaped value, which is what `3d5a174` (keys
removed) and `c71f834` (an ignore file) are expected to do.

```
range: main..community/d-donations
commits scanned: 70
blob objects scanned: 1011 (11313464 bytes)
patterns: 16

FINDINGS (14)
```

The 16 patterns are the 8 from `scripts/secret-scan.mjs` (PostHog personal key, Groq key, Clerk secret,
OpenAI-style secret, Supabase secret, AWS access key, GitHub token, private key block) plus 8 added for this
branch's plausible shapes: Stripe, Slack, Google API key, Cloudflare API token, JWT, `Bearer` header value,
`Basic` header value, and any assigned secret-shaped string.

**None of the repository's own 8 patterns matched anything in the range.** All 14 hits come from the 8 added
patterns, and every one was read at its source line:

| # | Blob / path : line | Pattern | What it actually is | Disposition |
|---|---|---|---|---|
| 1 | `d6318969d0` `scripts/worker-routes-check.mjs:52` | Bearer value | Forged `alg:none` JWT in a route check whose point is that a bearer must not unlock a removed route | Test fixture |
| 2 | `d6318969d0` `scripts/worker-routes-check.mjs:102` | Bearer value | Same forged `alg:none` JWT, second assertion | Test fixture |
| 3 | `57106be79e` `scripts/worker-routes-check.mjs:52` | Bearer value | Earlier revision of the same file, same forged token | Test fixture |
| 4 | `6f2f3dc716` `scripts/staging-probe.mjs:37` | Bearer value | RS256 JWT, `kid:"fore"`, `exp` 2001-09-09 — hand-built and long expired, in a version of the probe that no longer exists | Expired, hand-built |
| 5, 6 | `e7d12c15b0`, `ee59dc3b74` `tests/donationRoutes.test.ts:44` | assigned secret | A `PAYPAL_SECRET` test stub, value not reproduced here | Test fixture |
| 7, 8 | `d949f09d4e`, `874ea8c187` `tests/donationSandboxCheck.test.ts:14` | assigned secret | A sandbox `PAYPAL_SECRET` test stub, value not reproduced here | Test fixture |
| 9, 10 | `746d18b0c6`, `828cf85b1e` `tests/paypalOrdersClient.test.ts:32` | assigned secret | `PAYPAL_SECRET` test stub | Test fixture |
| 11 | `05064bf919` `tests/stressTestAllTools.test.ts:510` | assigned secret | `testPassword` used to encrypt a local test PDF | Test fixture |
| 12 | `c3c4e93320` `tests/workstreamC.test.ts:140` | assigned secret | `unlockPassword` for the same kind of local test PDF | Test fixture |
| 13, 14 | `2b43da75d3`, `5bfb44b419` `tests/features/ocr-extraction.test.ts:166/167` | assigned secret | The documented Supabase local-stack default JWT secret, in a test for a minting script that has since been deleted | Local-dev placeholder |

Two supplementary checks — Verified now:

- **Credential-named files.** The only paths touched by range commits whose names look like credential storage
  are `scripts/mint-local-tokens.mjs` and `scripts/paypal-live-secrets-wizard.sh`. Neither exists at HEAD;
  both were deleted in `3f0ce70`. The wizard piped into `wrangler secret put` and echoed nothing, and the
  minting script used the documented local-dev default secret — neither embedded a real credential.
- **`.env.production`.** Tracked at HEAD and present on `main`.
  **[2026-12-09 correction]** It is now *touched by the range*: `3d5a174` deleted three lines from it. Three
  keys remain, all public-by-design — `VITE_WORKER_URL` (46 characters, the Worker origin), `VITE_POSTHOG_KEY`
  (14 characters, a placeholder) and `VITE_POSTHOG_HOST` (23 characters, the analytics endpoint).
  `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_CLERK_PUBLISHABLE_KEY` are gone: nothing in `src/`,
  `worker/`, `scripts/` or `vite.config.ts` read them, and the file no longer names a `supabase.co` or
  `clerk.accounts` host. `tests/communityFreeSite.test.ts:81` pins both halves — the three banned names must
  stay absent and the two the staging guard compares against must stay present. No service-role or secret key
  is present in any revision of this file in the range (see the scan above).

### 2.3 Repository gates that are themselves reviews — Recorded in session

See §6 for the full gate table. The security-relevant ones are `check:secrets`, `check:site-guard`,
`check:asset-integrity`, `check:worker` and `check:release`.

### 2.4 Render probe before/after the CSS bridge deletion — Verified now from `evidence/bridge-removal/`

The probe counted elements matching the deleted bridge's selectors, captured computed paint, read the retired
custom properties, and took full-page screenshots on all 42 shipped pages, once before and once after.

| Measurement | Before | After |
|---|---|---|
| Pages probed | 42 | 42 |
| Full-page screenshots | 7 | 7 |
| Elements matching bridge selectors | footer 42 pages, inline accent/ink ground 75 elements, `rounded-xl`/`rounded-2xl` 103 elements | **identical** — no page lost an element |
| Retired alias custom properties (`slab`, `slabInk`, `slabMuted`, `slabLine`, `navBg`, `navInk`, `navMuted`, `navLine`) | declared with real values on all 42 pages | all 8 read empty on all 42 pages |
| Screenshot pixel diff (`compare -metric AE`) | — | **0 differing pixels on all 7** |

The 120 differing `(page, selector)` computed-paint entries break down exactly as:

| Selector | Pages | What changed |
|---|---|---|
| `nav` | 42 | Background serialised differently — `rgba(255, 249, 242, 0.92)` → `color(srgb 1 0.976471 0.94902 / 0.92)`. Same colour, same alpha; the value now comes from `color-mix()` instead of a retired alias. |
| `bodyAfter` | 42 | `display` `none` → `inline` with `content: none` — renders nothing either way. |
| `toolCardHover` | 36 | Shadow `none` → `rgba(11, 15, 22, 0.35) 0px 14px 34px -18px`. The deleted bridge had been silencing the design system's own `.tool-card:hover` shadow; deleting it restores that shadow. This is a deliberate, visible change and was reported as such. |

`evidence/bridge-removal/after/hover-tool-card.png` exists only in the after set, so it is not part of the
pixel comparison.

### 2.5 End-to-end acceptance runs — Recorded in session (artifacts Verified now)

| Run | Engine | Result |
|---|---|---|
| `node tests/e2e/financial-tools.mjs` | WebKit (`PW_BROWSER=webkit`) | 19 passed, 0 failed, 0 external requests blocked |
| `node tests/e2e/financial-tools.mjs` | Chromium (default) | 19 passed, 0 failed, 0 external requests blocked |
| `node tests/e2e/community-redesign.mjs` | Chromium | 106 passed, 0 failed |

Artifacts present in `evidence/e2e-financial/` (7 files: three page screenshots, two error screenshots, two
downloaded workbooks) and `evidence/community-redesign/` (28 screenshots). `evidence/` is git-ignored
(`.gitignore:34`).

The WebKit runs were possible because Ubuntu noble's `libicu74` and `libflite1` packages were extracted into
the Playwright WebKit bundle's own `sys/lib/` (50 entries present at
`~/.cache/ms-playwright/webkit-2336/minibrowser-wpe/sys/lib/`). That is a change to the **host**, outside the
repository and outside git.

---

## 3. Change inventory — all 70 commits in `main..community/d-donations`

### 3.1 Plan A — local catalogue (14 commits, 2026-12-03)

| Hash | Subject |
|---|---|
| `9988610` | docs(plan-a): record catalogue discovery |
| `aca8fa5` | feat(tools): add a shared text-layer PDF to Excel extractor |
| `f8cb208` | feat(tools): add local bank, portfolio and generic Excel adapters |
| `9cd1920` | build(tools): bundle financial tools for the browser |
| `5476d5d` | feat(tools): run bank and portfolio exports locally and block Ledger Guard CSV |
| `2584147` | feat(site): reduce the catalogue to 36 browser tools |
| `ce2167b` | feat(site): advertise only the 36 locally executable tools |
| `9baf4df` | refactor(app): remove cloud AI and keep local deterministic tools |
| `3e37f47` | refactor(worker): remove the cloud AI provider chain |
| `057ebd3` | test(tools): verify the local-only 36-tool catalogue |
| `3f6e1b0` | docs(plans): record what Plan A's browser gate found |
| `ad0853a` | docs(plans): carry Plan A's forward-looking rulings into tracked notes |
| `caa19c4` | test: give the registry import in noCloudAI a real hook budget |
| `a33d79c` | fix(site): retire the last AI and 37-tool claims from the published site |

### 3.2 Plan B — retire the paid product (15 commits, 2026-12-03)

| Hash | Subject |
|---|---|
| `aa08b56` | docs(plan-b): record paid-system discovery |
| `a25ad3e` | refactor(site): delete paid pages and add free-product redirects |
| `98e2c17` | docs(plans): measure how Pages serves .html, and hand Plan C the finding |
| `19d1583` | refactor(site): remove accounts, quotas, and paid plans |
| `39a1e24` | refactor(worker): keep only the anonymous free core |
| `44f03b1` | docs(plans): tick Plan B Task B3 |
| `7fe42f6` | refactor(app): make every local tool anonymous and unlimited |
| `6a3ddb7` | docs(plans): tick Plan B Task B4 |
| `3f0ce70` | test(release): gate the free product and delete paid checks |
| `1e02202` | docs(plans): tick Plan B Task B5 |
| `5633776` | feat(db): retire billing and usage with a forward migration |
| `e9ee008` | docs(plans): tick Plan B Task B6 |
| `88b25e7` | docs: rewrite the engineering protocol for a free product |
| `3b36d11` | docs: record the verified free-product baseline |
| `989e15e` | docs(plans): tick Plan B Task B7 and close the phase |

### 3.3 Plan C — task-first redesign and SEO (15 commits, 2026-12-03 → 12-04)

| Hash | Subject |
|---|---|
| `d603786` | docs(plans): record the C1 mockup palette and measured layout |
| `4e37b37` | docs(plans): record the owner's C1 mockup approval |
| `820d445` | feat(site): add the warm community design system |
| `11cac31` | docs(plans): tick Plan C Task C2 |
| `9f2f4a3` | fix(site): re-fingerprint the assets C2 rewrote |
| `e63ac9c` | feat(site): add the PDF-legible brand assets |
| `e0f2fbe` | docs(plans): tick Plan C Task C3 |
| `06e94e2` | feat(site): put every free PDF task on the homepage |
| `4779cc5` | docs(plans): tick Plan C Task C4 |
| `8d183d5` | feat(site): add unique PDF-intent titles and descriptions |
| `0a109f7` | docs(plans): tick Plan C Task C5 |
| `9487d09` | feat(site): make every tool page upload-first and PDF-searchable |
| `0b75dd6` | docs(plans): tick Plan C Task C6 |
| `d17711d` | feat(site): finish the colourful SEO shell and route table |
| `39fc4c2` | test(site): verify the task-first redesign across viewports |

### 3.4 Plan D — donations and the 2026-12-04 close-out (11 commits)

| Hash | Subject |
|---|---|
| `cd4b815` | docs(plans): record the Plan D discovery |
| `23b5b35` | feat(donations): add donation policy |
| `d7f39b8` | feat(donations): add verified PayPal order creation and capture |
| `a05167b` | feat(worker): expose anonymous throttled PayPal donation routes |
| `74f0ba3` | chore(worker): declare donation bindings |
| `d40b441` | feat(site): add the optional PayPal donation page |
| `9f5acce` | feat(site): add community donation entry points |
| `dfd8969` | test(e2e): scale color(srgb) serialisations before computing a ratio |
| `531d58b` | docs(donations): record the verified handoff and remaining live proof |
| `12e642a` | fix(donations): fail closed on the provider environment, and close the review gaps |
| `f41e418` | docs(community): mirror the two B1 rulings into the tracked Plan B notes |

`12e642a` is also the commit that swept the four `docs/superpowers/plans/2026-12-03-*.md` drafts into the tree;
they were removed again by `82dc378` (§4.6).

### 3.5 Pre-launch hardening (6 commits, 2026-12-07)

| Hash | Subject |
|---|---|
| `5c36457` | fix(site): give the disabled call to action a visible dead state |
| `0c8da81` | fix(donate): say why and re-enable the button when PayPal never opens |
| `ee29805` | test(site): byte-compare every committed feature page with a fresh regeneration |
| `6e79a1c` | fix(worker): log only the error name on an uncaught failure, never the error object |
| `1753d77` | chore(site): drop the retired AI-family and desktop/android vocabulary from the generator |
| `629bb6b` | test(e2e): let PW_BROWSER run the acceptance scripts on another engine |

### 3.6 Staged "Option 2" items (6 commits, 2026-12-08) — the last turn

| Hash | Item | Subject |
|---|---|---|
| `9fb56a7` | 1 | refactor(site): delete the transitional paint bridge and its alias group |
| `3c2e89e` | 2 | fix(donate): stop the 8-second sentence outliving the page that earned it |
| `b8255fa` | 3 | test(site): regenerate the feature pages without an ambient PRF_SITE_URL |
| `e1aaeee` | 4 | fix(site): make the tool pages agree with themselves about what they are |
| `de637ae` | 5 | test(e2e): stop counting a page's own blob: objects as requests that left it |
| `82dc378` | 6 | docs: drop the four 2026-12-03 plan drafts |

Item 7 (the scan) produced no commit. See §4.7.

### 3.7 The two fixes and the ignore file (3 commits, 2026-12-08 → 12-09) — [2026-12-09 correction]

| Hash | Subject | Detail |
|---|---|---|
| `93f4876` | fix(site): give the nav pill a background an engine without color-mix() can paint | §4.8 |
| `3d5a174` | chore(build): stop shipping Supabase and Clerk keys nothing reads | §2.2, §4.9 |
| `c71f834` | chore(repo): ignore the foreign directories that sat in the working tree | makes §5.6 accurate: five paths that were untracked noise are now ignored |

---

## 4. The last turn in detail

### 4.1 Item 1 — `9fb56a7` — delete the transitional paint bridge and its alias group

- **Changed:** `site/assets/site.css` (bridge block and the `--slab-*` / `--nav-*` alias group deleted; nav
  rules rewired to real tokens), `site/assets/site.js` (the runtime nav pill now paints with
  `color-mix(in srgb, var(--bg) 92%, transparent)`), `tests/communityVisualSystem.test.ts` (asserts the bridge
  and the alias group are gone).
- **Verified now:** no occurrence of `TRANSITIONAL PAGE PAINT`, `--slab` or `--nav-` remains in
  `site/assets/site.css` or `site/assets/site.js`; `tests/communityVisualSystem.test.ts:68,178,181,182` carry
  the new assertions.
- **Evidence:** §2.4 — 42 pages probed, all 7 screenshots pixel-identical, aliases now empty, 120 paint
  entries differing in exactly three explained ways.
- **Reported side effect:** the deleted `.rounded-xl/.rounded-2xl { box-shadow: none !important }` rule had
  been silencing the design system's own `.tool-card:hover` shadow on 36 pages. Deleting it restores that
  shadow.

### 4.2 Item 2 — `3c2e89e` — donate.js page lifecycle

- **Changed:** `site/assets/donate.js` — the 8-second "PayPal didn't open" timer is cleared on `pagehide`; on
  `pageshow` with `event.persisted` the page resets `createStarted`, re-enables the button and clears the
  status.
- **Tests added** in `tests/donatePage.test.ts`: `never claims PayPal did not open once the page has been
  hidden` (line 207), `starts over as the idle form when it comes back from the back/forward cache` (line 225),
  `leaves an ordinary pageshow alone` (line 245).
- **Verified now:** handlers present at `site/assets/donate.js:147` (`pagehide`) and `:155` (`pageshow`);
  `leaveTimer` declared at `:40` and cleared at `:149`.

### 4.3 Item 3 — `b8255fa` — feature-page byte-compare is no longer coupled to the ambient environment

- **Changed:** `tests/generatedFeaturePages.test.ts` — the child process environment now deletes
  `PRF_SITE_URL` before running the generator, so a staging origin exported in the shell cannot make all 36
  committed pages look drifted.
- **Verified now:** `tests/generatedFeaturePages.test.ts:28` reads `delete childEnv.PRF_SITE_URL;`.
- **Recorded in session:** with the ambient variable present the test reported every page drifted; with it
  dropped the test is green with and without the variable in the parent environment.

### 4.4 Item 4 — `e1aaeee` — the tool pages agree with themselves

Four defects in `site/tools/generate-features.mjs`, all 36 pages regenerated:

| Defect | Fix |
|---|---|
| `og:type` said `article` for a page that is a tool | now `website` |
| The visible breadcrumb showed the tool's family where the page's own `BreadcrumbList` JSON-LD says `All tools` | visible crumb now uses the same label the JSON-LD names |
| `data-name` was escaped for text, so a quote in a tool name would close the attribute early | now uses the attribute escaper `meta()` |
| `FAMILY_BLURB` was a dead map nothing read | deleted |

- **Tests added** in `tests/communityToolPages.test.ts`: `declares itself a website, not an article` (line 130),
  `labels the visible breadcrumb with the crumb the JSON-LD names` (line 137), `carries no dead FAMILY_BLURB
  map in the generator` (line 151), and a new describe block whose test `writes data-name with the attribute
  escaper, so a quote in a name cannot break the mount` (line 221) runs the generator against a synthetic
  catalogue containing `Quote "Test" Tool`.
- **Verified now:** `site/tools/generate-features.mjs:114` is `<meta property="og:type" content="website">`,
  `:152` is `data-name="${meta(f.name)}"`, no `FAMILY_BLURB` remains in the generator, and
  `site/features/merge-pdf.html` carries the `website` og:type. 36 committed pages.
- **Recorded in session:** the four new tests were observed RED first (including `merge-pdf shows "Organize"
  where its JSON-LD says "All tools"`), then GREEN at 16/16 for the file; the full gate passed at 1161 passed /
  5 skipped before the commit.

### 4.5 Item 5 — `de637ae` — blob:/data: are not network requests

- **Changed:** `tests/e2e/financial-tools.mjs` — the route handler now continues `blob:` and `data:` URLs
  instead of counting them as external and aborting them.
- **Why:** WebKit hands `blob:` URLs to `context.route()` and Chromium does not, so the same page that never
  touched the network failed the isolation check on one engine only.
- **Verified now:** `tests/e2e/financial-tools.mjs:78` carries the guard.
- **Recorded in session:** the WebKit run was observed RED first (4 `blob:` URLs blocked, 18 passed / 1 failed),
  then GREEN after the fix at 19 passed / 0 failed with 0 external requests, on both WebKit and Chromium.

### 4.6 Item 6 — `82dc378` — remove the four plan drafts

`git rm` in a normal commit — **no history rewrite**. Four files, 570 deletions:

- `docs/superpowers/plans/2026-12-03-community-catalogue-local-tools.md`
- `docs/superpowers/plans/2026-12-03-paypal-donations.md`
- `docs/superpowers/plans/2026-12-03-remove-paid-accounts.md`
- `docs/superpowers/plans/2026-12-03-task-first-redesign-seo.md`

**Verified now:** 0 of them are tracked at HEAD; they were added by `12e642a` and removed by `82dc378`, and both
commits remain reachable — the drafts are gone from the tip and still present in history, which is the intended
outcome of a non-rewriting removal. No tracked file referenced them; the surviving references in tests, scripts,
CI and CSS all point at `docs/superpowers/plans/notes/`, which is untouched.

### 4.7 Item 7 — the scan — no commit

See §2.1 and §2.2.

### 4.8 Fix 1 — `93f4876` — a nav pill an engine without `color-mix()` can still paint

*[2026-12-09 correction — this section did not exist when the file was written.]*

- **Changed (45 files):** `site/assets/site.css:38` — a new `.nav-pill` rule carrying
  `background:rgba(255,249,242,.92)` immediately followed by `background:color-mix(in srgb, var(--bg) 92%,
  transparent)`; `site/assets/site.js:50` — the nav now takes that class and the inline `style` attribute is
  gone; the 42 shipped pages re-fingerprinted (`site/assets/asset-version.mjs` + the feature generator), and
  `tests/communityVisualSystem.test.ts:359-388` — two tests: the class declares the fallback directly before
  the `color-mix()`, and the mounted `<nav>` carries the class with **no** `style` attribute.
- **Why a class and not an inline style:** an inline declaration outranks the rule, so the fallback would sit
  in a file and never apply. Tailwind preflight paints `border-color` on `*` at specificity 0, so `.nav-pill`
  wins the border regardless of source order.
- **Verified now:** the rule text above was read from `site/assets/site.css:38` and the mount from
  `site/assets/site.js:50`; `tests/communityVisualSystem.test.ts` is green in the §6 run.
- **Recorded in session:** the computed paint of the nav was compared against
  `evidence/bridge-removal/after/report.json` on five page types before and after the move —
  `color(srgb 1 0.976471 0.94902 / 0.92)`, ink `rgb(23, 32, 42)`, border `rgb(231, 225, 216)`, shadow
  `rgba(23, 32, 42, 0.45) 0px 12px 30px -18px` — identical, so the change is paint-neutral on a
  `color-mix()` engine and only adds ground on one without it. `/tmp/prism-nav-paint-probe.mjs` (§5.1) is that
  comparison. The two new tests were watched RED first.

### 4.9 Fix 2 — `3d5a174` — stop shipping keys nothing reads

*[2026-12-09 correction — this section did not exist when the file was written.]*

- **Changed:** `.env.production` — three lines deleted by key name (`VITE_SUPABASE_URL`,
  `VITE_SUPABASE_ANON_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`); `tests/communityFreeSite.test.ts:81` pins the
  absence, the absence of any `supabase.co` / `clerk.accounts` host, and the presence of the two keys
  `scripts/release-artifact-check.mjs` compares against. See §2.2 for the measured key list.
- **Verified now:** nothing reads them — `git grep -n 'VITE_SUPABASE\|VITE_CLERK'` returns six hits and not one
  of them is a read: `scripts/release-artifact-check.mjs:238` (the guard that *bans* them in an artifact),
  `tests/communityFreeSite.test.ts:87` (the new assertion), and three documentation lines
  (`docs/audit/baseline.md:1812`, `docs/staging-runbook.md:150`, `docs/audit/reproduce-local-checks.md:105`).
  No `import.meta.env.VITE_SUPABASE_*` / `VITE_CLERK_*` lookup exists in `src/`, `worker/`, `scripts/` or
  `vite.config.ts`, and the `loadEnv` result at `vite.config.ts:8` is never used for a key lookup at all. The
  staging guard in `scripts/release-artifact-check.mjs`, which parses this file for `VITE_WORKER_URL` and
  `VITE_POSTHOG_KEY` and requires at least two markers, still finds two against the edited file.


- **CI is unaffected:** `.github/workflows/deploy.yml:84-94` rewrites this file from repository secrets at
  build time, so the committed copy is a developer convenience, not the production input.

---

## 5. Pre-commit work — what exists that no commit contains

### 5.1 Throwaway scripts (outside the repository)

| Path | Purpose |
|---|---|
| `/tmp/prism-history-secret-scan.mjs` | The history secret scanner described in §2.2. Not committed; it is a throwaway, not a project tool. |
| `/tmp/prism-bridge-probe.mjs` | The 42-page render probe behind `evidence/bridge-removal/`. |
| `/tmp/prism-gate.sh` | Wrapper that runs the full verification gate with the two local Workers started in the required order. |
| `/tmp/prism-nav-paint-probe.mjs` | **[2026-12-09 correction]** A fourth throwaway, written for §4.8: serves `site/`, reads the nav's computed paint per page type and compares it against the `evidence/bridge-removal/after/report.json` baseline. It was deliberately kept out of `scripts/` — it backs one decision, not a gate. |

### 5.2 Evidence artifacts (git-ignored)

| Path | Contents |
|---|---|
| `evidence/bridge-removal/before/` | 7 screenshots + `report.json` |
| `evidence/bridge-removal/after/` | 7 screenshots + `report.json` + `hover-tool-card.png` |
| `evidence/community-redesign/` | 28 screenshots |
| `evidence/e2e-financial/` | 5 screenshots + 2 downloaded workbooks |

### 5.3 RED observations made before each fix — Recorded in session

| Item | What was seen failing first |
|---|---|
| 4 | 4 failed / 12 passed in `tests/communityToolPages.test.ts`, including `merge-pdf shows "Organize" where its JSON-LD says "All tools"` |
| 5 | WebKit financial e2e: `FAIL network: no request left the local server` with 4 `blob:` URLs, 18 passed / 1 failed |
| 3 | The byte-compare reported all 36 pages drifted while `PRF_SITE_URL` was exported in the ambient environment |

### 5.4 Gate runs before each commit — Recorded in session

A full gate was run before each of the three commits made in the last turn (`e1aaeee`, `de637ae`, `82dc378`),
and before each of §3.7's commits. **[2026-12-09 correction]** The run recorded in §6 is the one made on
`c71f834` immediately before this document's correction was committed. See §6.

### 5.5 Host changes outside the repository

- Playwright WebKit bundle augmented with Ubuntu noble's `libicu74` and `libflite1` libraries
  (`~/.cache/ms-playwright/webkit-2336/minibrowser-wpe/sys/lib/`, 50 entries). Nothing in git records this;
  a fresh machine needs it again before `PW_BROWSER=webkit` runs.

### 5.6 Untracked paths in the working tree — not part of the branch

`.qoder/`, `Prism File Hero Desktop/`, `docling-hf-space/`, `eng.traineddata`, `test-results/`.
None is tracked, none is in the range, and none was touched by this work.

**[2026-12-09 correction]** `c71f834` added all five to `.gitignore`, so `git status --porcelain` no longer
lists them. What remains untracked is the two documents in `docs/audit/` that carry this record: this file and
`docs/audit/2026-12-09-branch-update-report.md`. The first is committed by the correction this section belongs
to; the second is still uncommitted and is not this branch's work product.

---

## 6. Verification gates — commands and recorded results

Gate order is the one `AGENTS.md` §2 requires. All results below are **Recorded in session**; the counts are
from the runs made immediately before the three commits of the last turn.

**[2026-12-09 correction]** Re-run in full on `c71f834` on 2026-12-09, with both Workers started by
`/tmp/prism-gate.sh with-servers` in the required order, ending in `=== GATE PASS ===`. The suite grew by the
two nav-pill tests and the `.env.production` test:

| Gate | Command | Result at `c71f834` — Verified now |
|---|---|---|
| App typecheck | `npx tsc --noEmit` | exit 0 |
| Worker typecheck | `npm run typecheck --prefix worker` | exit 0 |
| Unit/integration suite | `npx vitest run --pool=threads --maxWorkers=2` | **106 files, 1164 passed, 5 skipped (1169)** in 80.01 s |
| Worker routes | `npm run check:worker` (localtest Worker on :8788) | **37 passed, 0 failed** |
| Site guard | `npm run check:site-guard` | **4 passed, 0 failed** |
| Asset integrity | `npm run check:asset-integrity` | exit 0 |
| Secrets (HEAD only) | `npm run check:secrets` | exit 0, 631 tracked files |
| Release artifact | `npm run release:build && npm run check:release` (default Worker on :8787) | **81 passed, 0 failed** |

The run as first recorded here — **Recorded in session**, the gates made immediately before `e1aaeee`,
`de637ae` and `82dc378`, kept for the diff in the suite count:

| Gate | Command | Result |
|---|---|---|
| App typecheck | `npx tsc --noEmit` | exit 0 |
| Worker typecheck | `npm run typecheck --prefix worker` | exit 0 |
| Unit/integration suite | `npx vitest run --pool=threads --maxWorkers=2` | **1161 passed, 5 skipped (1166)** |
| Worker routes | `npm run check:worker` (localtest Worker on :8788) | **37 passed, 0 failed** |
| Site guard | `npm run check:site-guard` | **4 passed, 0 failed** |
| Asset integrity | `npm run check:asset-integrity` | passed |
| Secrets (HEAD only) | `npm run check:secrets` | passed |
| Release artifact | `npm run release:build && npm run check:release` (default Worker on :8787) | **81 passed, 0 failed** |

The gate wrapper prints `=== GATE PASS ===` only when every step exits 0, and kills its own Workers by port
afterwards. `localtest` must be started before the default environment because both bind the miniflare
inspector at `127.0.0.1:9229`.

---

## 7. Findings and dispositions

| Finding | Source | Disposition |
|---|---|---|
| 14 secret-shaped strings in the range's history | §2.2 | All read at source; all are test fixtures, a documented local-dev placeholder, or hand-built/expired tokens. **No live credential.** |
| L3 deep review | §2.1 | No security issues found. |
| WebKit reported `blob:` URLs as external requests | §2.5 / §4.5 | Fixed in `de637ae`; both engines now 19/0 with 0 external requests. |
| Deleting the bridge restored `.tool-card:hover` shadows on 36 pages | §2.4 | Deliberate and reported; the deleted rule had been silencing the design system's own shadow. |
| `PRF_SITE_URL` in the ambient environment could make the byte-compare report false drift | §4.3 | Fixed in `b8255fa`. |
| The tool pages' `og:type` and visible breadcrumb contradicted their own JSON-LD | §4.4 | Fixed in `e1aaeee`; all 36 pages regenerated. |
| The nav pill's only background was a `color-mix()` declaration, discarded whole by an engine without it | §4.8 | Fixed in `93f4876`: `rgba()` fallback in a class, immediately before the token declaration, with the inline style removed. |
| `.env.production` still declared a Supabase and a Clerk identity the product no longer has | §4.9 | Fixed in `3d5a174`; `tests/communityFreeSite.test.ts:81` keeps it fixed. |

---

## 8. Not done / pending

- **The branch has not been pushed.** `community/d-donations` has no remote update from this work.
- **No pull request has been opened.** The instruction was to open a PR to `main` and **not** merge it.
- **`main` has not been pushed or touched.**
- **A second L3 deep review was approved at the pre-push handoff gate and has not been executed.**
  **[2026-12-09 correction]** It was executed, over `93f4876..3d5a174`, and found **no security issues** — see
  §2.1. This bullet no longer describes reality.
- **The branch is still not pushed and no PR exists**, so the last two bullets stand. The cause measured on
  2026-12-09 is this machine's GitHub credentials (a credential helper pointing at a deleted `gh` binary, no
  SSH key the remote accepts), not the branch: `git push --dry-run` authenticates and fails. The owner is
  fixing it.
- The four plan drafts remain in history at `12e642a`; removing them from history would require a rewrite,
  which was explicitly ruled out.

---

## 9. Reproduce

```bash
# branch state
git rev-list --count main..community/d-donations
git diff --shortstat main..community/d-donations

# history secret scan (throwaway, not committed)
node /tmp/prism-history-secret-scan.mjs main..community/d-donations

# the repository's own HEAD-only secret gate
npm run check:secrets

# full gate
npx tsc --noEmit && npm run typecheck --prefix worker
npx vitest run --pool=threads --maxWorkers=2
npm run check:worker                       # needs: cd worker && npx wrangler dev --env localtest --port 8788
npm run check:site-guard && npm run check:asset-integrity && npm run check:secrets
npm run release:build && npm run check:release   # needs the default-env Worker on :8787

# e2e (proxy env must be stripped or the local server returns 407)
env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u all_proxy -u ALL_PROXY \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 PW_BROWSER=webkit node tests/e2e/financial-tools.mjs
env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u all_proxy -u ALL_PROXY \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 node tests/e2e/financial-tools.mjs
```

---

## 10. Caveats and limits

1. **Pattern matching is not proof of absence.** The history scanner is a 16-pattern matcher over text blobs.
   It skips binary blobs, and it cannot recognise a credential that does not match one of its shapes. A clean
   result means "no credential-shaped value matched", not "no secret exists".
2. **The repository's own `check:secrets` reads only HEAD's tracked files.** It is a gate, not a history audit;
   §2.2 exists precisely because of that gap.
3. **The L3 deep review's scope is the tool's own baseline**, not the literal `main..community/d-donations` range.
4. **Gate numbers are from the runs made at the commits named in §6.** They are not re-run by this document;
   re-running them on a moved tree can legitimately produce different counts.
5. **`evidence/` is git-ignored**, so the screenshots and probe reports cited in §2.4 and §2.5 are not part of
   the branch and will not travel with a clone.
6. **The WebKit host setup (§5.5) is not in git** and must be repeated on a fresh machine.

---

## 11. Correction log, 2026-12-09

AGENTS.md §5 requires that a wrong record say what was wrong, what was measured, and the corrected result.
Four statements in this file went stale when the branch moved; all four were checked against the tree, not
against memory.

| # | Was | Measured now | How |
|---|---|---|---|
| 1 | HEAD `82dc378`, 67 commits, 326 files, +14,890 / −24,589 (§1) and "all 67 commits" (§3) | HEAD `c71f834`, **70 commits, 327 files, +14,949 / −24,592** | `git rev-parse --short HEAD`, `git rev-list --count main..HEAD`, `git diff --shortstat main..HEAD` |
| 2 | `.env.production` "touched by 0 commits in the range", six keys (§2.2) | touched by `3d5a174`; **three keys** — `VITE_WORKER_URL` (46), `VITE_POSTHOG_KEY` (14), `VITE_POSTHOG_HOST` (23) | `git show HEAD:.env.production`, `git show --stat 3d5a174` |
| 3 | Three throwaway scripts in `/tmp` (§5.1) | **four** — `/tmp/prism-nav-paint-probe.mjs` added for the nav-pill fix | `ls -la /tmp/prism-*` |
| 4 | "a second L3 deep review was approved and has not been executed" (§2.1, §8) | executed over `93f4876..3d5a174` — **0 findings** | the review run itself, at the pre-push handoff gate |

Everything else in the file was left as written, including the counts in §6's second table, which are labelled
with the commits they were measured before. The history scan was re-run rather than assumed: 70 commits, 1011
blob objects, 11,313,464 bytes, the same 14 hits, so the three new commits add no credential-shaped value.
