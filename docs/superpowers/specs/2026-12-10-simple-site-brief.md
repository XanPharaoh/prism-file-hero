# Prism File Hero — simple site brief

**This brief overrides every earlier plan, test and ruling about site copy and layout.** Where an older test
pins old wording, change the test. Don't defend the old wording.

## What we are building

A free PDF tool site that feels as simple as iLovePDF. Someone at work wants to convert a file. They open the
site, click a tool, drop a file, click one button and download. They never read a sentence they didn't need.

The product is free, so we **don't keep saying so.** We don't talk about accounts, plans, cards, privacy,
browsers, devices or uploads on the public pages. Repeating "free" and "no catch" makes people suspect a catch.
A visitor who likes the site can find a quiet "Donate" link. That's all.

Use iLovePDF as the reference for *structure and simplicity only*. Don't copy its text, colours, logo or icons.

## How to work

- Use the copy in this brief **verbatim**. Don't add sentences, taglines, badges or explanations.
- Change site copy and layout only. Don't change tool logic, the Worker or the donation flow.
- Update or delete tests that pin old wording. Keep every functional test.
- No new audit, tracker or report documents. Each reply to the owner is **15 lines or fewer**.
- When done, send screenshots (desktop 1440 and mobile 390) of: home, Merge PDF (empty), PDF to Excel
  (empty, file chosen, finished), and donate. Then stop and wait for feedback.

## Words that must not appear on public pages

Search **every** file under `site/` (pages, generated pages, `site.js`, `tool.js`, `features.data.js`) for these
and remove them. The legal/privacy page is the only exception.

- try for free · get started free · start free · free forever · stays free · always free
- no account · no sign-up · no sign-in · no plan · no card · no catch · unlocks nothing
- in your browser · runs in your browser · on your device · on this device · nothing uploads ·
  nothing is uploaded · never leaves · files stay · local · locally · privacy · private · secure processing
- Pro · Premium · upgrade · pricing · plan
- deterministic · canonical · schema · profiles · PII · reconcile · ledger (except in a tool *name*) ·
  pipeline · engine · Markdown (except in a tool *name*)
- tool counts ("36 tools", "Thirty-six", "11 tools")

The word **"free"** may appear in: the homepage `<title>`, the meta description, and the homepage subheading.
Nowhere else.

## Navigation

- Left: the logo (PDF mark + "Prism File Hero"), linking to `/`.
- Right, plain text links: **Merge PDF · Compress PDF · PDF to Word · All tools** · then a quiet **Donate**
  (same style as the other links, not a button).
- Remove "Bank statements" and "Support" from the nav.
- Mobile: logo + menu button; the drawer holds the same five links.

## Homepage

Only three things, top to bottom: **heading, tool grid, footer.**

**Heading (centered):**
- H1: `All the PDF tools you need, in one place.`
- Subheading: `Merge, split, compress and convert PDFs in seconds. Free and easy to use.`

**Category filters** (pill buttons above the grid, like iLovePDF): `All · Organize · Convert · Optimize ·
Security · Scan to text`. "All" is selected by default. Clicking a pill filters the grid with no page load.
Remove the search box, the group headings and the tool counts.

**Tool grid:** one flat grid of tiles, 4 columns on desktop, 2 on mobile, in the order of the table below.
Each tile: **its own icon** (a simple line icon per tool from a vendored icon set such as Lucide, tinted with its
group colour; not one shared icon per group), the tool name, and the one-line description. The whole tile is the
link.

**Remove from the homepage entirely:** the bank statements band, "Free, and it stays free", "Built by people who
use it", "Something not working…", and any other block below the grid.

**Footer** (every page): left `Prism File Hero` and under it `Free online PDF tools.` Right, links:
`All tools · Accounting tools · Donate · Contact · Privacy · Terms`. Nothing else.
("Accounting tools" goes to `/financial`. "Contact" goes to `/support`.)

**Meta:**
- `<title>`: `Free PDF Tools – Merge, Split, Compress & Convert PDF | Prism File Hero`
- description: `Free online PDF tools to merge, split, compress and convert PDF files. PDF to Word, PDF to Excel,
  JPG to PDF and more, fast and easy to use.`

## Tool names and descriptions (homepage order)

Change the **display names** and descriptions only. **Slugs stay exactly as they are.** Update each tool's
`seoTitle` to `{Display name} Online Free | Prism File Hero`; if the name has no "PDF", add it: `Add Watermark
to PDF Online Free | Prism File Hero`. Rewrite each `seoDescription` in the same plain voice (≤160 chars, says
what goes in and what comes out, includes "PDF", no banned words).

| # | Slug (unchanged) | Display name | Description | Group |
|---|---|---|---|---|
| 1 | merge-pdf | Merge PDF | Combine several PDFs into one file. | Organize |
| 2 | split-pdf | Split PDF | Split a PDF into separate files. | Organize |
| 3 | compress-pdf | Compress PDF | Make your PDF file smaller. | Optimize |
| 4 | pdf-to-word | PDF to Word | Turn a PDF into an editable Word document. | Convert |
| 5 | pdf-to-excel | PDF to Excel | Turn PDF tables into an Excel spreadsheet. | Convert |
| 6 | pdf-to-jpg | PDF to JPG | Save each page as a JPG image. | Convert |
| 7 | jpg-to-pdf | JPG to PDF | Turn images into a PDF. | Convert |
| 8 | rotate-pdf | Rotate PDF | Turn pages the right way up. | Organize |
| 9 | protect-pdf | Protect PDF | Add a password to your PDF. | Security |
| 10 | unlock-pdf | Unlock PDF | Remove the password from a PDF. | Security |
| 11 | watermark | Add Watermark | Put text across your pages. | Security |
| 12 | add-page-numbers | Add Page Numbers | Number the pages of your PDF. | Organize |
| 13 | delete-pages | Remove Pages | Delete the pages you don't need. | Organize |
| 14 | extract-pages | Extract Pages | Save chosen pages as a new PDF. | Organize |
| 15 | reorder-pages | Reorder Pages | Put your pages in a new order. | Organize |
| 16 | ocr-to-searchable-pdf | OCR PDF | Make a scanned PDF searchable. | Scan to text |
| 17 | redact-pdf | Redact PDF | Black out private information. | Security |
| 18 | crop-and-resize | Crop PDF | Trim margins or change the page size. | Optimize |
| 19 | add-stamp-badge | Stamp PDF | Add a stamp like APPROVED or PAID. | Organize |
| 20 | header-and-footer | Add Header & Footer | Add text to the top or bottom of every page. | Organize |
| 21 | multi-page-layout | Pages per Sheet | Fit several pages on one sheet. | Organize |
| 22 | repair-pdf | Repair PDF | Fix a damaged PDF. | Optimize |
| 23 | remove-blank-pages | Remove Blank Pages | Delete empty pages automatically. | Optimize |
| 24 | auto-rotate-pages | Fix Page Orientation | Straighten sideways pages automatically. | Organize |
| 25 | extract-images | Extract Images | Save the pictures inside a PDF. | Convert |
| 26 | pdf-to-plain-text | PDF to Text | Copy all the text out of a PDF. | Convert |
| 27 | ocr-to-markdown | Scan to Text | Get the text out of a scanned PDF. | Scan to text |
| 28 | edit-metadata | Edit PDF Properties | Change the title, author and other details. | Security |
| 29 | flatten-pdf | Flatten PDF | Lock form fields so they can't be changed. | Security |
| 30 | sanitize-pdf | Clean PDF | Remove hidden scripts and attachments. | Security |
| 31 | invert-colors | Invert PDF Colors | Light text on a dark background. | Optimize |
| 32 | scanner-paper-look | Make It Look Scanned | Give a PDF a scanned-paper look. | Optimize |
| 33 | pdf-to-markdown | PDF to Markdown | Turn a PDF into Markdown text. | Convert |

**Not on the homepage** (keep the pages live, keep them in the sitemap; reach them from the footer's
"Accounting tools" and from the PDF to Excel page):

| Slug (unchanged) | Display name | Description |
|---|---|---|
| bank-statement-to-xlsx | Bank Statement to Excel | Turn a bank statement into a clean spreadsheet. |
| ledger-guard | Check a Ledger | Find mistakes in a ledger before you export it. |
| portfolio-statements | Investment Statement to Excel | Turn an investment statement into a spreadsheet. |

## Every tool page: four states

Same template for every tool. Centered, one column, lots of white space.

**1. Empty (what loads):**
- H1: the display name. One line under it: the description from the table.
- One **large** primary button: `Select PDF file` (`Select PDF files` for multi-file tools such as Merge;
  `Select images` for JPG to PDF). Under it, small: `or drop files here`.
- The whole visible page area accepts a dropped file.
- Nothing else above the fold: no breadcrumb, no badge, no result box, no "runs on" card.

**2. File chosen:**
- A card per file: name, page count, an × to remove it. Multi-file tools show `+ Add more files` and allow
  drag to reorder.
- Only the options this tool needs, with plain labels.
- One large primary button with the tool's verb: `Merge PDF`, `Split PDF`, `Compress PDF`, `Convert to Word`,
  `Convert to Excel`, `Convert to JPG`, `Convert to PDF`, `Rotate PDF`, `Protect PDF`, `Unlock PDF`,
  `Add watermark`, `Add page numbers`, `Remove pages`, `Extract pages`, `Reorder pages`, `Make searchable`,
  `Redact PDF`, `Crop PDF`, `Add stamp`, `Add header & footer`, `Arrange pages`, `Repair PDF`,
  `Remove blank pages`, `Fix orientation`, `Extract images`, `Convert to text`, `Get text`, `Save properties`,
  `Flatten PDF`, `Clean PDF`, `Invert colors`, `Make it look scanned`, `Convert to Markdown`.

**3. Working:** the button is replaced by a progress bar and `Working on your file…`.

**4. Done:**
- `Your file is ready.` and one large button: `Download` (the right file type in the label, e.g.
  `Download Excel file`).
- A small text link: `Start over`.
- Under it, small and quiet: `Found this useful?` followed by the link `Buy us a coffee`, linking to `/donate`.
  It appears only here, never before the download.
- Errors: one plain sentence saying what to do next ("This PDF has a password. Unlock it first, then try again."),
  plus `Try another file`. No stack traces or technical words.

**Below the fold (all tool pages):**
- `How to {verb} {thing}` (e.g. "How to convert PDF to Excel") as three numbered steps:
  1 `Select your PDF.` 2 `Click {button label}.` 3 `Download your file.`
- `More PDF tools`: 4 tiles from the same group.
- The PDF to Excel page also shows one line: `Working with a bank statement? Try Bank Statement to Excel.`
  linking to that tool.
- Remove: "How it works" technical bullets, "Runs on" card, "Every job runs on your own device. Nothing is
  uploaded.", the "Free · Runs in your browser" badge, the mono-caps breadcrumb.
- Keep the review-required warning and the validated/draft choice on the **Bank Statement to Excel** page,
  reworded plainly: option labels `Checked spreadsheet` / `Draft (not checked)`, and the warning
  `Some rows didn't add up, so we couldn't check this statement. Choose "Draft (not checked)" to download it anyway.`

## Donate page

- H1: `Buy us a coffee`
- One line: `Prism File Hero is free. If it saves you time, a small donation helps keep it running.`
- The $3 / $5 / $10 choice and the `Donate $5 with PayPal` button stay as they are.
- Remove both small-print paragraphs. Keep the return messages (thank you / pending / cancelled / couldn't
  confirm) exactly as they are.

## Accounting tools page (`/financial`)

- H1: `Accounting tools`
- One line: `Turn bank and investment statements into spreadsheets.`
- The three tool tiles. Nothing else: remove "Numbers you can hand to the revenue service", the "Same columns"
  section, the example table and the "Start with the engine" button.

## Contact page (`/support`)

- H1: `Contact us`. One line: `Something not working, or a tool you'd like? Tell us.` Then the form.

## Look and feel

- Keep the approved warm palette, fonts and rounded cards.
- No monospace text anywhere on public pages except inside a code sample.
- Bigger and simpler: tile names 16px, H1 on tool pages around 40px, primary buttons at least 52px tall and
  wide on mobile.
- Remove decorative extras that add noise (mono labels, pills that are not filters, counters).

## Done means

- The banned-words search over `site/` returns nothing outside the legal page.
- The homepage shows exactly the heading, filter pills, 33 tiles and the footer.
- Every tool page goes through the four states and downloads a real file (the existing browser tests still pass).
- The screenshots listed under "How to work" are sent to the owner.
