/* Prism File Hero: single source of truth for feature content.
   Consumed in-browser (window.PRISM) and by the Node page generator (globalThis.PRISM). */
(function (g) {
  "use strict";

  // runs: where the job executes. demo: a job the marketing site can run live in-browser.
  var TOOLS = [
    // Organize
    { slug: "merge-pdf", name: "Merge PDF", family: "Organize", group: "organize", tag: "Combine multiple PDFs into one document.",
      lede: "Drop two or more PDFs and stack them into a single file, in the order you choose. Page bookmarks and metadata carry over.",
      how: ["Reads each file's page tree and copies pages into one document.", "Reorders by drag before you commit.", "Runs entirely on your machine; the merged file never leaves it."],
      runs: ["browser"], demo: "merge", related: ["split-pdf", "extract-pages", "reorder-pages"] },
    { slug: "split-pdf", name: "Split PDF", family: "Organize", group: "organize", tag: "Extract pages into separate files, zipped.",
      lede: "Break one PDF into many: every page on its own, a set of ranges, or a chosen split point.",
      how: ["Pick per-page, custom ranges, or a fixed chunk size.", "Outputs a folder or ZIP of valid, standalone PDFs.", "Original file is never modified."],
      runs: ["browser"], demo: null, related: ["extract-pages", "delete-pages", "merge-pdf"] },
    { slug: "rotate-pdf", name: "Rotate PDF", family: "Organize", group: "organize", tag: "Fix orientation: 90, 180 or 270 degrees.",
      lede: "Turn pages the right way up. Rotate the whole file or single pages you select.",
      how: ["Applies a page-level rotation, not a re-render, so quality is untouched.", "Per-page override for the odd landscape page in a portrait run."],
      runs: ["browser"], demo: "rotate", related: ["auto-rotate-pages", "crop-and-resize"] },
    { slug: "auto-rotate-pages", name: "Auto-Rotate Pages", family: "Organize", group: "organize", tag: "Standardise mixed landscape and portrait.",
      lede: "Scans each page and stands it upright automatically, so a mixed scan reads as one clean document.",
      how: ["Detects text baseline direction per page.", "Normalises upside-down and sideways pages in one pass."],
      runs: ["browser"], demo: null, related: ["rotate-pdf", "scanner-paper-look"] },
    { slug: "delete-pages", name: "Delete Pages", family: "Organize", group: "organize", tag: "Remove unwanted pages or ranges.",
      lede: "Strip the blanks, the cover sheets and the duplicates. Type the ranges, preview, done.",
      how: ["Accepts single pages, ranges and mixed lists (1, 4-6, 9).", "Live thumbnail preview before you commit."],
      runs: ["browser"], demo: null, related: ["extract-pages", "remove-blank-pages"] },
    { slug: "extract-pages", name: "Extract Pages", family: "Organize", group: "organize", tag: "Pull specific pages into a new PDF.",
      lede: "Lift the pages you need into a fresh, self-contained PDF, leaving the original intact.",
      how: ["Select by range or by clicking thumbnails.", "Output is a clean single-purpose file."],
      runs: ["browser"], demo: null, related: ["split-pdf", "delete-pages"] },
    { slug: "reorder-pages", name: "Reorder Pages", family: "Organize", group: "organize", tag: "Rearrange the page sequence.",
      lede: "Drag pages into the order you want. Useful when a scan comes out reversed or interleaved.",
      how: ["Drag-and-drop grid of every page.", "Reverse-all and select-move shortcuts for long documents."],
      runs: ["browser"], demo: null, related: ["merge-pdf", "delete-pages"] },
    { slug: "add-page-numbers", name: "Add Page Numbers", family: "Organize", group: "organize", tag: "Dynamic numbering with format and position.",
      lede: "Stamp page numbers where you want them, in the format you need, starting from any page.",
      how: ["Formats: 1, Page 1 of N, 01, roman numerals.", "Nine positions plus margin and font size."],
      runs: ["browser"], demo: null, related: ["header-and-footer", "multi-page-layout"] },
    { slug: "header-and-footer", name: "Header & Footer", family: "Organize", group: "organize", tag: "Stamp counts, dates and titles on every page.",
      lede: "Add running headers and footers with page numbers, dates, file names and custom text.",
      how: ["Token-based: drop in {page}, {total}, {date}, {title}.", "Different first/last page optional."],
      runs: ["browser"], demo: null, related: ["add-page-numbers", "watermark"] },
    { slug: "multi-page-layout", name: "Multi-Page Layout (N-Up)", family: "Organize", group: "organize", tag: "Fit 2, 4 or 9 pages onto one sheet.",
      lede: "Imposition for printing: place several pages on one sheet to save paper or make handouts.",
      how: ["2, 4, 6 or 9-up with margins and borders.", "Great for slides and contracts you print double-sided."],
      runs: ["browser"], demo: null, related: ["crop-and-resize", "add-page-numbers"] },
    { slug: "add-stamp-badge", name: "Add Stamp Badge", family: "Organize", group: "organize", tag: "Rubber APPROVED, CONFIDENTIAL, RECEIVED.",
      lede: "Drop classic rubber-stamp marks on any page: APPROVED, PAID, DRAFT, CONFIDENTIAL, or your own.",
      how: ["Preset stamps plus custom text, colour and rotation.", "Place once or tile across the document."],
      runs: ["browser"], demo: null, related: ["watermark", "header-and-footer"] },

    // Convert
    { slug: "pdf-to-excel", name: "PDF to Excel", family: "Convert", group: "convert", tag: "Turn text-based PDF tables into an editable Excel workbook.",
      lede: "Pull the tables out of any text-based PDF and into an XLSX workbook: one sheet per page, every cell as it reads. Nothing leaves your device.",
      how: ["Groups the text the PDF already carries into rows and columns.", "A cell that starts like a formula is written as text, so nothing executes when you open it."],
      runs: ["browser"], demo: null, related: ["pdf-to-word", "pdf-to-plain-text"] },
    { slug: "pdf-to-markdown", name: "PDF to Markdown", family: "Convert", group: "convert", tag: "Per-page Markdown from the PDF's own text.",
      lede: "Clean Markdown out of a PDF: a heading per page and the text under it, read from the file on your device. Nothing guessed, nothing uploaded.",
      how: ["Uses the text layer the PDF already carries.", "One page heading per page, so it drops straight into notes or code."],
      runs: ["browser"], demo: null, related: ["ocr-to-markdown", "pdf-to-word"] },
    { slug: "pdf-to-word", name: "PDF to Word (DOCX)", family: "Convert", group: "convert", tag: "Editable Microsoft Word output.",
      lede: "Get an editable .docx that keeps paragraphs, headings and tables close enough to skip reformatting.",
      how: ["Maps text blocks to Word paragraphs and runs.", "Tables and images carried across where present."],
      runs: ["browser"], demo: null, related: ["pdf-to-excel", "pdf-to-plain-text"] },
    { slug: "pdf-to-plain-text", name: "PDF to Plain Text", family: "Convert", group: "convert", tag: "Pure readable text, instantly.",
      lede: "Strip a PDF down to clean, readable text with the layout noise removed.",
      how: ["De-hyphenates line breaks and drops running headers.", "Instant and fully local for digital PDFs."],
      runs: ["browser"], demo: null, related: ["pdf-to-markdown", "ocr-to-searchable-pdf"] },
    { slug: "pdf-to-jpg", name: "PDF to JPG", family: "Convert", group: "convert", tag: "One high-quality image per page.",
      lede: "Render every page to a sharp JPG or PNG at the DPI you choose, for sharing or importing.",
      how: ["Selectable resolution and quality.", "Batch export all pages or the current one."],
      runs: ["browser"], demo: null, related: ["jpg-to-pdf", "extract-images"] },
    { slug: "jpg-to-pdf", name: "JPG to PDF", family: "Convert", group: "convert", tag: "Combine images into a single document.",
      lede: "Turn a stack of photos or scans into one tidy PDF, auto-fit to page with the margins straight.",
      how: ["Reorder and crop before building.", "Normalises mixed portrait/landscape onto one page size."],
      runs: ["browser"], demo: null, related: ["pdf-to-jpg", "scanner-paper-look"] },
    { slug: "extract-images", name: "Extract Images", family: "Convert", group: "convert", tag: "Pull every embedded graphic into a ZIP.",
      lede: "Get every image embedded in a PDF out as files, in a ZIP, at their original resolution.",
      how: ["De-duplicates repeated assets.", "Reports which page each image came from."],
      runs: ["browser"], demo: null, related: ["pdf-to-jpg", "compress-pdf"] },

    // Optimize
    { slug: "compress-pdf", name: "Compress PDF", family: "Optimize", group: "optimize", tag: "Shrink embedded images, keep page size.",
      lede: "Cut file size for email and upload without wrecking readability. Choose how hard to squeeze.",
      how: ["Re-samples and re-compresses embedded images.", "Shows before/after size so you can pick the trade-off."],
      runs: ["browser"], demo: null, related: ["crop-and-resize", "remove-blank-pages"] },
    { slug: "repair-pdf", name: "Repair PDF", family: "Optimize", group: "optimize", tag: "Recover corrupted, unreadable streams.",
      lede: "Open the PDF that other apps refuse to. Rebuilds broken object streams and cross-reference tables.",
      how: ["Re-parses with error tolerance and re-writes a clean file.", "Recovers from truncated downloads and bad saves."],
      runs: ["browser"], demo: null, related: ["sanitize-pdf", "flatten-pdf"] },
    { slug: "crop-and-resize", name: "Crop & Resize", family: "Optimize", group: "optimize", tag: "Trim margins or fit A4, Letter, Legal.",
      lede: "Trim wasted margins or resize every page to a standard sheet, so scans print cleanly.",
      how: ["Crop box editing with a live preview.", "Fit or rescale to A4, Letter, Legal or custom."],
      runs: ["browser"], demo: null, related: ["compress-pdf", "multi-page-layout"] },
    { slug: "remove-blank-pages", name: "Remove Blank Pages", family: "Optimize", group: "optimize", tag: "Detect and drop empty pages.",
      lede: "Finds the blank pages hiding in a scan or export and removes them in one action.",
      how: ["Detects pages with no text or meaningful content.", "Reports how many were dropped."],
      runs: ["browser"], demo: null, related: ["delete-pages", "compress-pdf"] },
    { slug: "scanner-paper-look", name: "Scanner / Paper Look", family: "Optimize", group: "optimize", tag: "Grain, toner contrast, deskew.",
      lede: "Makes a phone photo of a document look like a clean flatbed scan: straightened, whitened, legible.",
      how: ["Deskew and perspective correction.", "Background removal and toner-style contrast."],
      runs: ["browser"], demo: null, related: ["auto-rotate-pages", "jpg-to-pdf"] },
    { slug: "invert-colors", name: "Invert Colors", family: "Optimize", group: "optimize", tag: "Dark-mode reading, less eye strain.",
      lede: "Flip a document to a dark background for comfortable reading, without turning it into a negative mess.",
      how: ["Smart inversion keeps images and figures natural.", "Optional for night reading or accessibility."],
      runs: ["browser"], demo: null, related: ["scanner-paper-look", "compress-pdf"] },

    // Security
    { slug: "protect-pdf", name: "Protect PDF", family: "Security", group: "security", tag: "Encrypt the file with a password.",
      lede: "Lock a PDF behind a password so it cannot be opened without one.",
      how: ["Encrypts the document so no reader can open it without the password you set.", "PDF 1.4 RC4 128-bit for the broadest reader compatibility.", "An opening lock, not a permissions editor: printing, copying and editing stay available once it is open."],
      runs: ["browser"], demo: null, related: ["unlock-pdf", "redact-pdf"] },
    { slug: "unlock-pdf", name: "Unlock PDF", family: "Security", group: "security", tag: "Remove password and editing locks.",
      lede: "Take the restrictions off a file you own. Removes passwords and permission locks you hold the key to.",
      how: ["Owner-password removal for editing rights.", "User-password removal when you have it."],
      runs: ["browser"], demo: null, related: ["protect-pdf", "sanitize-pdf"] },
    { slug: "redact-pdf", name: "Redact PDF", family: "Security", group: "security", tag: "Detect and permanently remove PII.",
      lede: "Blacks out sensitive data for real. The text and pixels are deleted from the file, not painted over.",
      how: ["Finds IDs, account numbers and addresses, then removes them.", "Verified gone: nothing recoverable underneath."],
      runs: ["browser"], demo: null, related: ["sanitize-pdf", "edit-metadata"] },
    { slug: "watermark", name: "Watermark", family: "Security", group: "security", tag: "Tile or stamp text and image marks.",
      lede: "Add a text or image watermark across every page, tiled or centred, to mark ownership or status.",
      how: ["Opacity, rotation, scale and tiling.", "Applies to all pages or a range."],
      runs: ["browser"], demo: null, related: ["add-stamp-badge", "protect-pdf"] },
    { slug: "edit-metadata", name: "Edit Metadata", family: "Security", group: "security", tag: "Rewrite or strip author, title, producer.",
      lede: "See and change a PDF's hidden properties, or scrub them clean before you send it.",
      how: ["Edit title, author, subject, keywords, dates.", "One-click strip for privacy."],
      runs: ["browser"], demo: "meta", related: ["redact-pdf", "sanitize-pdf"] },
    { slug: "flatten-pdf", name: "Flatten PDF", family: "Security", group: "security", tag: "Lock form fields into static pages.",
      lede: "Freeze interactive form fields and annotations into the page so filled values can't be changed later.",
      how: ["Bakes form data and comments into content.", "Keeps text selectable where possible."],
      runs: ["browser"], demo: null, related: ["sanitize-pdf", "repair-pdf"] },
    { slug: "sanitize-pdf", name: "Sanitize PDF", family: "Security", group: "security", tag: "Strip JavaScript, triggers, attachments.",
      lede: "Remove the parts of a PDF that can misbehave: embedded scripts, launch actions, hidden attachments.",
      how: ["Strips JS, embedded files and automatic actions.", "Leaves a safer, plainer document."],
      runs: ["browser"], demo: null, related: ["redact-pdf", "unlock-pdf"] },

    // AI Labs
    { slug: "ocr-to-searchable-pdf", name: "OCR to Searchable PDF", family: "OCR", group: "ocr", tag: "Turn scans into searchable pages.",
      lede: "Read the text on a scanned page and lay an invisible, selectable text layer under it, so the PDF becomes searchable and copyable.",
      how: ["OCR runs on your own device, page by page.", "Keeps the original image, adds the text layer."],
      runs: ["browser"], demo: null, related: ["ocr-to-markdown", "pdf-to-plain-text"] },
    { slug: "ocr-to-markdown", name: "OCR to Markdown", family: "OCR", group: "ocr", tag: "Text from a scan, in Markdown.",
      lede: "Read a scan with OCR on your device and get the words back as Markdown, one heading per page — ready to paste into notes or a repo.",
      how: ["Renders each page and reads it with a local OCR engine.", "A page heading, then the recognised text. Tables stay lines, not grids."],
      runs: ["browser"], demo: null, related: ["ocr-to-searchable-pdf", "pdf-to-markdown"] }
                  ]

  var FINANCIAL = [
    { slug: "bank-statement-to-xlsx", name: "Bank Statement to XLSX", family: "Financial", group: "financial", tag: "Fourteen profiles, one canonical schema.",
      lede: "A bank statement in any layout comes out as a spreadsheet with the same columns every time, so fourteen different banks finally line up.",
      how: ["Signature-matches the bank, then extracts every line.", "Date, description, category, debit, credit and running balance in one shape."],
      runs: ["browser"], demo: null, related: ["ledger-guard"] },
        { slug: "ledger-guard", name: "Ledger Guard", family: "Financial", group: "financial", tag: "Five deterministic checks before export.",
      lede: "Five plain-arithmetic checks stand between your numbers and a wrong total. If one fails, the export is blocked, not guessed.",
      how: ["Balance recompute, debit/credit isolation, outlier detection, duplicate prevention, closing proof.", "Nothing ships that it cannot re-derive."],
      runs: ["browser"], demo: null, related: ["bank-statement-to-xlsx", "portfolio-statements"] },
            { slug: "portfolio-statements", name: "Portfolio Statements", family: "Financial", group: "financial", tag: "Unit trusts and holdings reconciled.",
      lede: "Unit trust and portfolio statements reconcile too: holdings, purchases and closing units checked against the source.",
      how: ["Reads Old Mutual, Sanlam and Allan Gray formats.", "Units and values balance before export."],
      runs: ["browser"], demo: null, related: ["bank-statement-to-xlsx", "ledger-guard"] }
  ];

  // The React workspace app at /app was retired on 2026-11-30: production is this site alone, so
  // there is no per-tool app route to hand off to. Anything that used to point there points at
  // upgrade.html (cloud tools, behind sign-in) or the tool's own page.

  // Auth wiring: the app uses Clerk (production instance clerk.prismfilehero.com).
  // This is a PUBLIC client key (safe to ship). account.html mounts real Clerk
  // sign-in with it, and the AI tool pages obtain a session JWT from it to call
  // the Cloudflare Worker /api/ai (Premium-gated; free tier AI is locked server-side).
  var WORKER = "https://prism-worker.prismfilehero.workers.dev";
  var AUTH = { clerkPublishableKey: "pk_live_Y2xlcmsucHJpc21maWxlaGVyby5jb20k" };

  g.PRISM = {
    WORKER: WORKER,
    AUTH: AUTH,
    TOOLS: TOOLS,
    FINANCIAL: FINANCIAL,
    ALL: TOOLS.concat(FINANCIAL),
    bySlug: function (s) { var a = TOOLS.concat(FINANCIAL); for (var i = 0; i < a.length; i++) if (a[i].slug === s) return a[i]; return null; }
  };
})(typeof window !== "undefined" ? window : globalThis);
