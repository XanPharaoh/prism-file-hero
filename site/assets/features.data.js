/* Prism File Hero: single source of truth for feature content.
   Consumed in-browser (window.PRISM) and by the Node page generator (globalThis.PRISM). */
(function (g) {
  "use strict";

  // runs: where the job executes. demo: a job the marketing site can run live in-browser.
  // action: the primary button's verb on the tool page. howTitle: the how-to heading below the fold.
  var TOOLS = [
    { slug: "merge-pdf", name: "Merge PDF", family: "Organize", group: "organize", tag: "Combine several PDFs into one file.", seoTitle: "Merge PDF Online Free | Prism File Hero", seoDescription: "Merge PDF files online: choose two or more PDF files and get one combined PDF back, in the order you picked them.",
      action: "Merge PDF", howTitle: "How to merge PDF files", demo: "merge" },
    { slug: "split-pdf", name: "Split PDF", family: "Organize", group: "organize", tag: "Split a PDF into separate files.", seoTitle: "Split PDF Online Free | Prism File Hero", seoDescription: "Split a PDF online: choose a PDF and split it by page or range, and download the pages as separate PDF files.",
      action: "Split PDF", howTitle: "How to split a PDF" },
    { slug: "compress-pdf", name: "Compress PDF", family: "Optimize", group: "optimize", tag: "Make your PDF file smaller.", seoTitle: "Compress PDF Online Free | Prism File Hero", seoDescription: "Compress a PDF online: choose a PDF and get a smaller PDF back, with the pages readable and the text intact.",
      action: "Compress PDF", howTitle: "How to compress a PDF" },
    { slug: "pdf-to-word", name: "PDF to Word", family: "Convert", group: "convert", tag: "Turn a PDF into an editable Word document.", seoTitle: "PDF to Word Online Free | Prism File Hero", seoDescription: "Convert PDF to Word online: choose a PDF and get a DOCX Word document back that you can edit and reformat.",
      action: "Convert to Word", howTitle: "How to convert PDF to Word" },
    { slug: "pdf-to-excel", name: "PDF to Excel", family: "Convert", group: "convert", tag: "Turn PDF tables into an Excel spreadsheet.", seoTitle: "PDF to Excel Online Free | Prism File Hero", seoDescription: "Convert PDF to Excel online: choose a PDF with tables and get an XLSX spreadsheet with the rows and columns filled in.",
      action: "Convert to Excel", howTitle: "How to convert PDF to Excel",
      article: [
        { h: "Convert PDF tables to an Excel spreadsheet", p: "PDF to Excel reads the text on each PDF page, lays it out into rows and columns, and saves the result as an XLSX workbook with one sheet per page. Choose a PDF with a table and download the spreadsheet." },
        { h: "For statements, invoices and reports", p: "Works well when the PDF has selectable text arranged in columns. If a page is a scan with no text layer, the tool sends it through OCR first so the words can still be placed into the sheet." }
      ],
      faq: [
        { q: "Does PDF to Excel keep the original layout?", a: "It rebuilds the table as cells, one sheet per PDF page, so the columns can be sorted and edited in Excel. The exact spacing and styling of the PDF are not copied." },
        { q: "Will scanned pages work?", a: "If a page has no selectable text, the tool runs OCR on the page first, then places the recognised words into the sheet." }
      ] },
    { slug: "pdf-to-jpg", name: "PDF to JPG", family: "Convert", group: "convert", tag: "Save each page as a JPG image.", seoTitle: "PDF to JPG Online Free | Prism File Hero", seoDescription: "Convert PDF to JPG online: choose a PDF and get a JPG image of each page, ready to share or paste anywhere.",
      action: "Convert to JPG", howTitle: "How to convert PDF to JPG" },
    { slug: "jpg-to-pdf", name: "JPG to PDF", family: "Convert", group: "convert", tag: "Turn images into a PDF.", seoTitle: "JPG to PDF Online Free | Prism File Hero", seoDescription: "Convert JPG to PDF online: choose JPG or PNG images and get one PDF with a page for every image.",
      action: "Convert to PDF", howTitle: "How to convert images to PDF" },
    { slug: "rotate-pdf", name: "Rotate PDF", family: "Organize", group: "organize", tag: "Turn pages the right way up.", seoTitle: "Rotate PDF Online Free | Prism File Hero", seoDescription: "Rotate a PDF online: choose a PDF and turn its pages to the right angle, then download the rotated PDF.",
      action: "Rotate PDF", howTitle: "How to rotate a PDF", demo: "rotate" },
    { slug: "protect-pdf", name: "Protect PDF", family: "Security", group: "security", tag: "Add a password to your PDF.", seoTitle: "Protect PDF Online Free | Prism File Hero", seoDescription: "Protect a PDF online: choose a PDF and set a password, and get back a PDF that needs the password to open.",
      action: "Protect PDF", howTitle: "How to protect a PDF" },
    { slug: "unlock-pdf", name: "Unlock PDF", family: "Security", group: "security", tag: "Remove the password from a PDF.", seoTitle: "Unlock PDF Online Free | Prism File Hero", seoDescription: "Unlock a PDF online: choose a locked PDF, enter its password, and get back a PDF that opens without one.",
      action: "Unlock PDF", howTitle: "How to unlock a PDF" },
    { slug: "watermark", name: "Add Watermark", family: "Security", group: "security", tag: "Put text across your pages.", seoTitle: "Add Watermark to PDF Online Free | Prism File Hero", seoDescription: "Add a watermark to a PDF online: choose a PDF, type the words you want, and get a PDF with them across every page.",
      action: "Add watermark", howTitle: "How to add a watermark to a PDF" },
    { slug: "add-page-numbers", name: "Add Page Numbers", family: "Organize", group: "organize", tag: "Number the pages of your PDF.", seoTitle: "Add Page Numbers to PDF Online Free | Prism File Hero", seoDescription: "Add page numbers to a PDF online: choose a PDF and get it back with a number on every page, where you want it.",
      action: "Add page numbers", howTitle: "How to add page numbers to a PDF" },
    { slug: "delete-pages", name: "Remove Pages", family: "Organize", group: "organize", tag: "Delete the pages you don't need.", seoTitle: "Remove Pages from PDF Online Free | Prism File Hero", seoDescription: "Remove pages from a PDF online: choose a PDF, pick the pages to drop, and get back a PDF without them.",
      action: "Remove pages", howTitle: "How to remove pages from a PDF" },
    { slug: "extract-pages", name: "Extract Pages", family: "Organize", group: "organize", tag: "Save chosen pages as a new PDF.", seoTitle: "Extract Pages from PDF Online Free | Prism File Hero", seoDescription: "Extract pages from a PDF online: choose a PDF, pick the pages you want, and get a new PDF with just those pages.",
      action: "Extract pages", howTitle: "How to extract pages from a PDF" },
    { slug: "reorder-pages", name: "Reorder Pages", family: "Organize", group: "organize", tag: "Put your pages in a new order.", seoTitle: "Reorder PDF Pages Online Free | Prism File Hero", seoDescription: "Reorder PDF pages online: choose a PDF, set the page order you want, and get the pages back in that order.",
      action: "Reorder pages", howTitle: "How to reorder pages in a PDF" },
    { slug: "ocr-to-searchable-pdf", name: "OCR PDF", family: "Scan to text", group: "ocr", tag: "Make a scanned PDF searchable.", seoTitle: "OCR PDF Online Free | Prism File Hero", seoDescription: "OCR a PDF online: choose a scanned PDF and get a searchable PDF back, with the words readable by search.",
      action: "Make searchable", howTitle: "How to make a scanned PDF searchable" },
    { slug: "redact-pdf", name: "Redact PDF", family: "Security", group: "security", tag: "Black out private information.", seoTitle: "Redact PDF Online Free | Prism File Hero", seoDescription: "Redact a PDF online: choose a PDF, mark the words or areas to cover, and get a PDF with them blacked out.",
      action: "Redact PDF", howTitle: "How to redact a PDF" },
    { slug: "crop-and-resize", name: "Crop PDF", family: "Optimize", group: "optimize", tag: "Trim margins or change the page size.", seoTitle: "Crop PDF Online Free | Prism File Hero", seoDescription: "Crop a PDF online: choose a PDF, trim the margins or set a page size, and get a PDF with pages that fit.",
      action: "Crop PDF", howTitle: "How to crop a PDF" },
    { slug: "add-stamp-badge", name: "Stamp PDF", family: "Organize", group: "organize", tag: "Add a stamp like APPROVED or PAID.", seoTitle: "Stamp PDF Online Free | Prism File Hero", seoDescription: "Stamp a PDF online: choose a PDF, add a stamp like APPROVED or PAID, and get the PDF back with it on the page.",
      action: "Add stamp", howTitle: "How to add a stamp to a PDF" },
    { slug: "header-and-footer", name: "Add Header & Footer", family: "Organize", group: "organize", tag: "Add text to the top or bottom of every page.", seoTitle: "Add Header & Footer to PDF Online Free | Prism File Hero", seoDescription: "Add a header or footer to a PDF online: choose a PDF, type the text, and get it at the top or bottom of every page.",
      action: "Add header & footer", howTitle: "How to add a header and footer to a PDF",
      article: [
        { h: "Add a header and page numbers to a PDF", p: "Use Add Header & Footer when a document needs a running label across the top or numbered pages at the bottom. Enter the header text, and Prism places it at the top of every page and adds a Page X of Y footer." },
        { h: "Consistent labels for contracts, reports and handouts", p: "A repeated header makes long documents easier to identify after printing or forwarding. The tool works through the whole file page by page, keeps the original page size, and gives you a new PDF to download." }
      ],
      faq: [
        { q: "Can I leave the header text blank?", a: "Yes. Clear the header text if you only want page numbers at the bottom of each page." },
        { q: "Does it change the rest of the page?", a: "The header and page number are drawn on top of the existing page. The rest of the page content is left as it was." }
      ] },
    { slug: "multi-page-layout", name: "Pages per Sheet", family: "Organize", group: "organize", tag: "Fit several pages on one sheet.", seoTitle: "Pages per Sheet PDF Online Free | Prism File Hero", seoDescription: "Put PDF pages on one sheet online: choose a PDF, pick how many pages per sheet, and get a compact PDF back.",
      action: "Arrange pages", howTitle: "How to fit PDF pages on one sheet" },
    { slug: "repair-pdf", name: "Repair PDF", family: "Optimize", group: "optimize", tag: "Fix a damaged PDF.", seoTitle: "Repair PDF Online Free | Prism File Hero", seoDescription: "Repair a PDF online: choose a damaged PDF and get back a PDF that opens and reads the way it should.",
      action: "Repair PDF", howTitle: "How to repair a PDF" },
    { slug: "remove-blank-pages", name: "Remove Blank Pages", family: "Optimize", group: "optimize", tag: "Delete empty pages automatically.", seoTitle: "Remove Blank Pages from PDF Online Free | Prism File Hero", seoDescription: "Remove blank pages from a PDF online: choose a PDF and get back a PDF with the empty pages taken out.",
      action: "Remove blank pages", howTitle: "How to remove blank pages from a PDF" },
    { slug: "auto-rotate-pages", name: "Auto Rotate PDF Pages", family: "Organize", group: "organize", tag: "Automatically turn sideways pages upright.", seoTitle: "Auto Rotate PDF Pages Online Free | Prism File Hero", seoDescription: "Auto rotate PDF pages online: choose a PDF and Prism automatically turns sideways pages upright, then lets you download the fixed file.",
      action: "Auto rotate PDF", howTitle: "How to auto rotate PDF pages",
      article: [
        { h: "Auto rotate PDF pages automatically", p: "Auto rotate PDF pages when a document has sideways pages saved in landscape orientation. Prism checks each page's stored dimensions, turns the sideways pages upright, and gives you the fixed PDF to download." },
        { h: "For mixed-orientation documents", p: "Useful for mixed-orientation PDFs, scanned batches and pages that were turned sideways before export. The tool works page by page, so upright portrait pages are left alone and only sideways pages are rotated." }
      ],
      faq: [
        { q: "Does the auto rotate tool need an account?", a: "No. The tool is free, needs no account, and handles the PDF in your browser." },
        { q: "Will it rotate pages that are already upright?", a: "No. It only changes pages whose stored page size is landscape; upright portrait pages stay as they are." }
      ] },
    { slug: "extract-images", name: "Extract Images", family: "Convert", group: "convert", tag: "Save the pictures inside a PDF.", seoTitle: "Extract Images from PDF Online Free | Prism File Hero", seoDescription: "Extract images from a PDF online: choose a PDF and get the pictures inside it as separate image files.",
      action: "Extract images", howTitle: "How to extract images from a PDF" },
    { slug: "pdf-to-plain-text", name: "PDF to Text", family: "Convert", group: "convert", tag: "Copy all the text out of a PDF.", seoTitle: "PDF to Text Online Free | Prism File Hero", seoDescription: "Convert PDF to text online: choose a PDF and get all the words out as plain text you can copy and paste.",
      action: "Convert to text", howTitle: "How to convert PDF to text" },
    { slug: "ocr-to-markdown", name: "Scan to Text", family: "Scan to text", group: "ocr", tag: "Get the text out of a scanned PDF.", seoTitle: "Scan to Text from PDF Online Free | Prism File Hero", seoDescription: "Get text from a scanned PDF online: choose a scan and get the words out as text you can copy and edit.",
      action: "Get text", howTitle: "How to get text from a scanned PDF" },
    { slug: "edit-metadata", name: "Edit PDF Metadata", family: "Security", group: "security", tag: "Change the title, author, subject and keywords.", seoTitle: "Edit PDF Metadata Online Free | Prism File Hero", seoDescription: "Edit PDF metadata online: choose a PDF, change the title, author, subject or keywords, then save the updated file.",
      action: "Save metadata", howTitle: "How to edit PDF metadata", demo: "meta",
      article: [
        { h: "Edit PDF metadata and document properties", p: "Change PDF metadata before sharing or archiving: set the title, author, subject and keywords, or leave a field blank to clear it. Prism updates the document information fields and gives you a new PDF to download." },
        { h: "Change file metadata without changing the page", p: "Editing PDF properties changes the document information fields, not the visible page content. It is useful when a document has the wrong title or author and you need to change file metadata before sending it." }
      ],
      faq: [
        { q: "Which PDF metadata fields can I change?", a: "You can set or clear the title, author, subject and keywords. Hidden producer and creator fields are cleared when the updated PDF is saved." },
        { q: "Is my PDF uploaded when I edit metadata?", a: "No. The metadata edit happens in your browser and the file is not sent anywhere." }
      ] },
    { slug: "flatten-pdf", name: "Flatten PDF", family: "Security", group: "security", tag: "Lock form fields so they can't be changed.", seoTitle: "Flatten PDF Online Free | Prism File Hero", seoDescription: "Flatten a PDF online: choose a PDF with form fields and get it back with the fields locked in place.",
      action: "Flatten PDF", howTitle: "How to flatten a PDF" },
    { slug: "sanitize-pdf", name: "Clean PDF", family: "Security", group: "security", tag: "Remove hidden scripts and attachments.", seoTitle: "Clean PDF Online Free | Prism File Hero", seoDescription: "Clean a PDF online: choose a PDF and get it back with hidden scripts and attachments taken out.",
      action: "Clean PDF", howTitle: "How to clean a PDF" },
    { slug: "invert-colors", name: "Invert PDF Colors", family: "Optimize", group: "optimize", tag: "Light text on a dark background.", seoTitle: "Invert PDF Colors Online Free | Prism File Hero", seoDescription: "Invert PDF colors online: choose a PDF and get it back with dark pages that are easier to read at night.",
      action: "Invert colors", howTitle: "How to invert PDF colors",
      article: [
        { h: "Invert PDF colors for dark reading", p: "Turn a bright PDF into a dark version by inverting every page's colors. The tool renders each page, flips the light and dark pixels, and builds a new PDF you can download." },
        { h: "When an inverted PDF helps", p: "Useful for long reports, scanned pages and sheets you read at night. Each page is rebuilt as an image, so the inverted copy keeps the layout and is intended for reading rather than selecting or editing text." }
      ],
      faq: [
        { q: "Will the text still be selectable?", a: "No. Invert PDF Colors rebuilds each page as an image so it can flip the pixels, which means the inverted PDF is for reading rather than selecting text." },
        { q: "Is my PDF sent to a server?", a: "No. The tool handles the PDF in your browser and the file is not sent anywhere." }
      ] },
    { slug: "scanner-paper-look", name: "Make It Look Scanned", family: "Optimize", group: "optimize", tag: "Give a PDF a scanned-paper look.", seoTitle: "Make a PDF Look Scanned Online Free | Prism File Hero", seoDescription: "Make a PDF look scanned online: choose a PDF and get it back with the look of a paper scan, grain and all.",
      action: "Make it look scanned", howTitle: "How to make a PDF look scanned" },
    { slug: "pdf-to-markdown", name: "PDF to Markdown", family: "Convert", group: "convert", tag: "Turn a PDF into Markdown text.", seoTitle: "PDF to Markdown Online Free | Prism File Hero", seoDescription: "Convert PDF to Markdown online: choose a PDF and get the text back as Markdown you can paste into a document.",
      action: "Convert to Markdown", howTitle: "How to convert PDF to Markdown" },
    { slug: "bank-statement-to-xlsx", name: "Bank Statement to Excel", family: "Financial", group: "financial", tag: "Turn a bank statement into a clean spreadsheet.", seoTitle: "Bank Statement PDF to Excel Online Free | Prism File Hero", seoDescription: "Convert a bank statement PDF to Excel online: choose a statement and get a clean spreadsheet with one row per transaction.",
      action: "Convert to Excel", howTitle: "How to convert a bank statement to Excel" },
    { slug: "ledger-guard", name: "Check a Ledger", family: "Financial", group: "financial", tag: "Find mistakes in a ledger before you export it.", seoTitle: "Check a Ledger Online Free | Prism File Hero", seoDescription: "Check a ledger online: choose a spreadsheet and get a report of the rows that don't add up before you export.",
      action: "Check ledger", howTitle: "How to check a ledger" },
    { slug: "portfolio-statements", name: "Investment Statement to Excel", family: "Financial", group: "financial", tag: "Turn an investment statement into a spreadsheet.", seoTitle: "Investment Statement PDF to Excel Online Free | Prism File Hero", seoDescription: "Convert an investment statement PDF to Excel online: choose a statement and get a spreadsheet of your holdings.",
      action: "Convert to Excel", howTitle: "How to convert an investment statement to Excel" }
  ];

  TOOLS.forEach(function (t) {
    t.lede = t.tag;
    t.how = ["Select your PDF.", "Click " + t.action + ".", "Download your file."];
    t.runs = ["browser"];
    if (!t.demo) t.demo = null;
    t.related = [];
  });

  // The donate flow addresses the Worker through this one constant; the staging build re-points
  // it in the copied artifact, which is why it must stay a plain assignment.
  var WORKER = "https://prism-worker.prismfilehero.workers.dev";

  var by = {};
  TOOLS.forEach(function (t) { by[t.slug] = t; });

  g.PRISM = {
    WORKER: WORKER,
    ALL: TOOLS,
    bySlug: function (s) { return by[s]; }
  };
})(typeof window !== "undefined" ? window : globalThis);
