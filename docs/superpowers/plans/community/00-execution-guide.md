# Community edition — execution guide (read this first)

**Spec:** `docs/superpowers/specs/2026-12-03-community-edition-design.md`
**Plans (run in this order):**

1. `A-community-catalogue-local-tools.md`
2. `B-remove-paid-accounts.md`
3. `C-task-first-redesign-seo.md`
4. `D-paypal-donations.md`

Each plan leaves a working, releasable site. Do not start a plan until the previous plan's final task is ticked.

---

## How to work (for the implementing agent)

1. Open **one** task. Read only: this guide's "Golden rules" and "Canonical values" sections, the plan header (Global Constraints), and that task.
2. Do the steps **in order**. Tick each `- [ ]` box when its "Expect" line is true.
3. If a step says **STOP**, stop. Write what you saw into the plan's discovery notes file and report back. Don't guess.
4. Each task ends with a **Done when** list. Every item must be true before you commit.
5. Commit once per task, using the commit message the task gives you, and add the attribution lines your harness requires.

### Standard test loop (every task that has tests uses this)

```
write test → run it → see it FAIL for the expected reason
→ write code → run it → see it PASS
→ (mutation step) break the code on purpose → run → see FAIL → undo the break → run → PASS
→ git diff  (check the break is really gone)
→ commit
```

If a test passes before you write any code, **STOP**: either the test is wrong or the work is already done.

### Discovery notes

Every plan starts with a Task 0 that looks things up in the repository and writes the answers to
`docs/superpowers/plans/notes/<plan-letter>-discovery.md`. Later steps say "use the value from discovery
notes". Never invent a file name, function name, or count. Look it up, then write it down.

---

## Golden rules (never break these)

- **No production actions.** Never run `wrangler deploy`, `wrangler secret put/delete`, `wrangler kv ... --remote`,
  `supabase db push`, `supabase link`, `psql` against a remote URL, or push to `main`. Those are owner jobs.
- **Never print, log, or commit a secret value.** Don't run `cat .env`, `echo $PAYPAL_SECRET`, or `wrangler secret list` with values.
- **Never hand-edit** `deploy/` or `site/features/*.html`. Regenerate them.
- **Never edit an existing file in `supabase/migrations/`.** Only add the one new migration in Plan B.
- **Never commit** `site/assets/generated/`.
- **No `CASCADE`** in any SQL.
- **No invented claims** in copy or docs: no ratings, reviews, "AI", "Pro", "unlimited cloud", or "fastest".
- Start the local Worker exactly as `AGENTS.md` says before any `npm run check:worker` / `check:release`.
- If a command fails for a reason the task does not predict, use the `superpowers:systematic-debugging` skill. Do not
  weaken or delete the test to make it pass.

---

## Canonical values (single source of truth: if a plan disagrees, this wins)

### The 36 public tools

| Group (field value) | Count | Tool names (exact display names) |
|---|---|---|
| `organize` | 11 | Merge PDF, Split PDF, Rotate PDF, Auto-Rotate Pages, Delete Pages, Extract Pages, Reorder Pages, Add Page Numbers, Header and Footer, Multi-Page Layout, Add Stamp or Badge |
| `convert` | 7 | PDF to Excel, PDF to Markdown, PDF to Word, PDF to Plain Text, PDF to JPG, JPG to PDF, Extract Images |
| `optimize` | 6 | Compress PDF, Repair PDF, Crop and Resize, Remove Blank Pages, Scanner Paper Look, Invert Colors |
| `security` | 7 | Protect PDF, Unlock PDF, Redact PDF, Watermark, Edit Metadata, Flatten PDF, Sanitize PDF |
| `ocr` | 2 | OCR to Searchable PDF, OCR to Markdown |
| `financial` | 3 | Bank Statement to XLSX, Ledger Guard, Portfolio Statements |

Known slugs: `pdf-to-excel`, `bank-statement-to-xlsx`, `portfolio-statements`, `ledger-guard`. Plan A Task 0 maps
every other name to its existing slug.

**Seven removed slugs:** `compare-pdf`, `grammar-and-spell-check`, `pdf-qa-assistant`, `pdf-summary`,
`vat-ready-workbooks`, `per-client-rules-engine`, `industry-templates`. They return a real **404 status**.

### Redirect table (all `301`; encoded once, in the release router / `_worker.js`)

| From | To | Added in |
|---|---|---|
| `/pricing.html` | `/#free` | B1 |
| `/upgrade.html` | `/#free` | B1 |
| `/account.html` | `/#free` | B1 |
| `/usage.html` | `/#free` | B1 |
| `/receipts.html` | `/#free` | B1 |
| `/download.html` | `/#tools` | B1 |
| `/tools.html` | `/#tools` | C7 (Plan B keeps `tools.html` alive) |

That makes 7 redirects in total. Any other missing path returns `404.html` **with HTTP status 404**, not 200, and not a redirect.
The homepage must always contain elements with `id="tools"` and `id="free"`. Plan B adds them; Plan C keeps them.

### Sitemap

Exactly **40** URLs: `https://prismfilehero.com/`, 36 × `https://prismfilehero.com/features/<slug>.html`,
`/financial.html`, `/support.html`, `/legal.html`. `/index.html`, `/donate.html`, and `/404.html` are never listed.

### Palette (Plan C)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#FFF9F2` | page canvas |
| `--surface` | `#FFFFFF` | cards |
| `--ink` | `#17202A` | body text (15.7:1 on canvas) |
| `--muted` | `#5E6B73` | secondary text (5.25:1 on canvas) |
| `--line` | `#E7E1D8` | **decorative** card borders only (1.3:1, too faint for controls) |
| `--line-strong` | `#8A8178` | **new**: borders of inputs, search box, drop zone, checkboxes (3.66:1 canvas / 3.82:1 white) |
| `--accent` | `#C43C2C` | buttons, white text 5.21:1 |
| `--accent-hover` | `#A82F23` | hover, white text 6.78:1 |

### Main navigation (final, after Plan D)

Wordmark → `/` · All tools → `/#tools` · Bank statements → `/financial.html` · Support → `/support.html` ·
Buy me a coffee → `/donate.html`. Tests check that the **required** links exist and the **banned** ones are absent
(Pricing, Account, Pro, Upgrade, Sign in). They must not assert an exact link count, so Plan D can add its link without breaking Plan C's test.

---

## Owner-only actions (the agent must NOT do these; the agent writes them into the handoff doc)

| When | Action | Why it matters |
|---|---|---|
| **Before Plan B ships** | In PayPal, list every **active subscription**. Cancel them, deactivate the billing plans, and email subscribers (with a refund decision for any unused period). | Plan B deletes the webhook and billing code. Without this step, PayPal keeps charging people and nothing on your side records it. This is the biggest real-world risk in the whole project. |
| Before Plan B ships | Export Clerk users and Supabase billing/payment tables to a private backup for accounting and tax records. | The forward migration destroys these records once you apply it. |
| Before Plan B ships | Do **not** delete the PayPal REST credentials from Cloudflare. | Plan D reuses them for donations. |
| After Plan B ships | Delete or disable the Clerk application and remove user data as your privacy policy promises. Update the published privacy text if it names Clerk. | Data obligations end only when the data is gone. |
| After Plan B ships, separately | Take a verified Supabase backup, then apply `20261203000010_retire_billing_and_usage.sql` to production. | Plan B never applies it. |
| Plan C, Task 1 | Approve the mockups in writing. | Plan C may not continue without this. |
| After Plan C ships | Submit the new sitemap in Google Search Console. | Tells Google about the 7 removed pages and the new URLs. |
| Before Plan D ships | Confirm the PayPal REST app is a **Business** app with standard checkout (Orders) enabled, in both live and sandbox. | The subscription app may not have Orders enabled. |
| Plan D handoff | Set the live bindings and secrets, deploy, make one real $3 donation, and record what PayPal shows. | Only a real transaction proves the live flow. |

Donation copy must not say "charity" or "tax-deductible". The project is not a registered charity.

---

## What changed compared with the original four plans

Fixes for contradictions or gaps between the plans:

1. **Redirect table unified** (7 entries). The originals disagreed on the count ("six retired-page redirects", and `/download.html` was handled twice).
2. **`#free` / `#tools` anchors** now exist from Plan B onward. Previously, the Plan B redirects pointed at anchors only Plan C created.
3. **`allowAIFallback` break**: Plan A Task 2 passed `allowAIFallback: false`, and then Plan A's AI-removal task deleted that option, which would break typecheck. A7 now updates `financial-entry.ts`.
4. **Hard-coded handler count**: "33 handlers" is now checked against a counted baseline (before − 6 + 1) instead of being trusted.
5. **Category field**: Plan C groups tools by category, but no plan added a category field. A5 adds `group` to every catalogue entry.
6. **Mockups**: Plan C Task 1 listed 3 mockup files but said "two mockups". It's now 3 mockups and 6 screenshots.
7. **Nav test**: Plan C's "exactly four destinations" test would have broken when Plan D added "Buy me a coffee". It now checks required + banned links.
8. **Migration safety**: `drop function if exists` with a slightly wrong signature does **nothing** silently. B6 now inventories the real objects first and relies on the absence check. It also confirms CI does not auto-apply migrations before committing one.
9. **PayPal approval link**: with `experience_context`, PayPal returns `rel: "payer-action"`, not `approve`. The client now accepts `payer-action` (and `approve` as a fallback).
10. **PayPal capture status**: an order can be `COMPLETED` while its capture is still `PENDING`. The result is now read from `purchase_units[0].payments.captures[0].status`.
11. **Honest unknown state**: after a network error or 5xx, the original plan said "No donation was captured". That may be false, because the Worker may have captured before the connection dropped. A new `unknown` message tells the user to check PayPal instead. **Needs owner approval of the copy.**
12. **Contrast**: the `--line` colour fails WCAG 1.4.11 for form controls, so `--line-strong` was added.
13. **Above-the-fold test made measurable**: the top of `#tool-mount` must be at `y < 520px` at 390×844.
14. **Financial bundle**: pdf.js and Tesseract workers must point at the existing vendored files. Otherwise the IIFE bundle fails in a real browser while still passing jsdom tests. A scanned-statement browser check was added.
15. **404 status**: tests now check the HTTP status is 404, not just that the page looks like a 404.
16. **Mutation steps** now always end with "undo → rerun → `git diff` clean".
17. **Owner-only actions** (subscriptions, data export, Clerk shutdown) were missing from every plan. They're listed above.

## Decisions waiting for the owner

- Copy for the new `unknown` donation state (D5).
- Adding `--line-strong: #8A8178` to the approved palette (C2).
- Keeping internal desktop device activation (spec decision 2, unchanged).
