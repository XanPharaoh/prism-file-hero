/* Prism File Hero: single source of truth for feature content.
   Consumed in-browser (window.PRISM) and by the Node page generator (globalThis.PRISM). */
(function (g) {
  "use strict";

  // runs: where the job executes. demo: a job the marketing site can run live in-browser.
  // action: the primary button's verb on the tool page. howTitle: the how-to heading below the fold.
  var TOOLS = [
    { slug: "merge-pdf", name: "Merge PDF", family: "Organize", group: "organize", tag: "Combine several PDFs into one file.", seoTitle: "Merge PDF Online Free | Prism File Hero", seoDescription: "Merge PDF files online: choose two or more PDF files and get one combined PDF back, in the order you picked them.",
      action: "Merge PDF", howTitle: "How to merge PDF files", demo: "merge",
      article: [
        { h: "Combine PDFs in the order you choose", p: "Use Merge PDF when a report, application or handover is split across several files. Select two or more PDFs, drag the file cards into the order you want, and download one combined PDF." },
        { h: "Page order and mixed page sizes", p: "The merge works page by page: every page from the first file is followed by every page from the next. Existing page sizes and page content are kept as they were, so portrait and landscape pages can sit in the same document." }
      ],
      faq: [
        { q: "Can I change the order of the files?", a: "Yes. Before you merge, drag the file cards into the order you want. The combined PDF follows that list from top to bottom." },
        { q: "How many PDFs can I combine at once?", a: "You can add up to 20 PDF files in one merge. Each file is appended in full, including all of its pages." }
      ]
    },
    { slug: "split-pdf", name: "Split PDF", family: "Organize", group: "organize", tag: "Split a PDF into separate files.", seoTitle: "Split PDF Online Free | Prism File Hero", seoDescription: "Split a PDF online: choose a PDF and split it by page or range, and download the pages as separate PDF files.",
      action: "Split PDF", howTitle: "How to split a PDF",
      article: [
        { h: "Split a PDF into separate files", p: "Use Split PDF to break a long document into smaller files. Choose whether to create one PDF per page, one file per comma-separated range, or a new file every few pages, then download the results in a ZIP folder." },
        { h: "Page ranges stay in your order", p: "Range groups follow the order you type them, and repeated page numbers are ignored, so a group like 1-3, 5, 8-10 creates three separate PDFs. Each output page keeps its original size and content." }
      ],
      faq: [
        { q: "What does Each range do?", a: "Each comma-separated group becomes its own PDF. For example, 1-3, 4-6 creates two files with those three pages each." },
        { q: "Can I split every N pages?", a: "Yes. Pick Every N pages and enter a number such as 2 or 5. The PDF is cut into groups of that size, with any shorter final group kept as its own file." }
      ]
    },
    { slug: "compress-pdf", name: "Compress PDF", family: "Optimize", group: "optimize", tag: "Make your PDF file smaller.", seoTitle: "Compress PDF Online Free | Prism File Hero", seoDescription: "Compress a PDF online: choose a PDF and get a smaller PDF back, with the pages readable and the text intact.",
      action: "Compress PDF", howTitle: "How to compress a PDF",
      article: [
        { h: "Make a PDF smaller without flattening the text", p: "Compress PDF re-encodes images and rebuilds the file internals to reduce size while keeping text selectable. Choose High, Balanced or Small quality depending on how much detail you need." },
        { h: "Choose a quality level", p: "High keeps more detail for image-heavy documents, Balanced is a general-purpose setting, and Small favours the smallest file. If the file cannot be made smaller, the tool tells you instead of handing back a larger copy." }
      ],
      faq: [
        { q: "Will compression make my text blurry?", a: "No. Text stays selectable and pages keep their size; the size reduction comes from re-encoding images and rebuilding the file structure." },
        { q: "What happens if my PDF is already small?", a: "If re-encoding the images and rebuilding the file do not make it smaller, the tool stops and reports that the file came back unchanged rather than giving you a bigger file." }
      ]
    },
    { slug: "pdf-to-word", name: "PDF to Word", family: "Convert", group: "convert", tag: "Turn a PDF into an editable Word document.", seoTitle: "PDF to Word Converter Online Free | Prism File Hero", seoDescription: "Convert PDF to Word online: choose a PDF and get an editable DOCX document back with the text and paragraphs ready to edit in Word.",
      action: "Convert to Word", howTitle: "How to convert PDF to Word",
      article: [
        { h: "Convert PDF text into an editable Word document", p: "PDF to Word reads the text content of each page and builds a DOCX file with paragraphs you can edit in Word or another word processor. Page headings are added in multi-page documents." },
        { h: "What carries over and what does not", p: "The converter keeps the words and paragraph breaks it finds in the text layer of the PDF. It does not copy complex layouts, columns, images or exact fonts; for a visual copy of a page, use PDF to JPG instead." }
      ],
      faq: [
        { q: "Will a scanned PDF work?", a: "Only if the scan has a readable text layer. A scanned image with no text cannot be converted directly; run OCR PDF first to add searchable text, then convert the result." },
        { q: "Does PDF to Word keep images and columns?", a: "No. It produces a clean text-focused DOCX with paragraphs and page headings, not a visual replica of the original layout." },
        { q: "Can I edit the Word file after conversion?", a: "Yes. The output is a standard DOCX with paragraphs you can open and edit in Word or another word processor." },
        { q: "Will tables come across?", a: "Table text is placed as lines and paragraphs rather than a Word table, so a heavily tabulated page may need tidying after conversion." }
      ]
    },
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
      action: "Convert to JPG", howTitle: "How to convert PDF to JPG",
      article: [
        { h: "Save every PDF page as a JPG", p: "PDF to JPG renders each page at high resolution and saves the pages as numbered JPG images inside one ZIP download. It is useful for sharing a page as an image or posting slides where PDFs are not supported." },
        { h: "Good for slides, pages and previews", p: "Each page becomes its own image, so you can keep one page or use the whole set. The output is a ZIP because a PDF usually has more than one page, keeping every page together in order." }
      ],
      faq: [
        { q: "Is the download one image or a ZIP?", a: "A ZIP folder containing one JPG per page, named page-1.jpg, page-2.jpg and so on." },
        { q: "Will the page images be blurry?", a: "Pages are rendered at twice the base resolution, so text and diagrams stay clear for normal screen viewing and sharing." }
      ]
    },
    { slug: "jpg-to-pdf", name: "JPG to PDF", family: "Convert", group: "convert", tag: "Turn images into a PDF.", seoTitle: "JPG to PDF Online Free | Prism File Hero", seoDescription: "Convert JPG to PDF online: choose JPG or PNG images and get one PDF with a page for every image.",
      action: "Convert to PDF", howTitle: "How to convert images to PDF",
      article: [
        { h: "Put JPG and PNG images into one PDF", p: "Choose one or more JPG or PNG images and JPG to PDF places each image on its own PDF page. Every page matches the width and height of its image, with no cropping or stretching." },
        { h: "Build a document from photos or scans", p: "It works well for receipts, photographed notes and image-based forms. Add the images in the order you want, drag the cards to rearrange them, and download one PDF." }
      ],
      faq: [
        { q: "Are PNG files supported too?", a: "Yes. JPG, JPEG and PNG images can be combined in the same PDF, each on its own page." },
        { q: "Will my images be cropped?", a: "No. Each page takes the size of its image and places the image across the full page without cutting any part off." }
      ]
    },
    { slug: "rotate-pdf", name: "Rotate PDF", family: "Organize", group: "organize", tag: "Turn pages the right way up.", seoTitle: "Rotate PDF Online Free | Prism File Hero", seoDescription: "Rotate a PDF online: choose a PDF and turn its pages to the right angle, then download the rotated PDF.",
      action: "Rotate PDF", howTitle: "How to rotate a PDF", demo: "rotate",
      article: [
        { h: "Turn PDF pages by 90, 180 or 270 degrees", p: "Use Rotate PDF when a whole document is sideways or upside down. Pick a rotation angle and every page is turned by that amount, then download the updated PDF." },
        { h: "For documents that are consistently turned", p: "Rotation changes how each page is displayed without re-rendering its text or images, so the file stays sharp and selectable. If only some pages are sideways, Auto Rotate PDF Pages can turn just the landscape pages." }
      ],
      faq: [
        { q: "Can I rotate one page at a time?", a: "Rotate PDF applies the chosen angle to all pages. For mixed files, use Auto Rotate PDF Pages to turn only pages whose size is landscape." },
        { q: "Does rotating reduce quality?", a: "No. It sets the page rotation flag, so the original page content is kept as it was." }
      ]
    },
    { slug: "protect-pdf", name: "Protect PDF", family: "Security", group: "security", tag: "Add a password to your PDF.", seoTitle: "Protect PDF Online Free | Prism File Hero", seoDescription: "Protect a PDF online: choose a PDF and set a password, and get back a PDF that needs the password to open.",
      action: "Protect PDF", howTitle: "How to protect a PDF",
      article: [
        { h: "Add a password to a PDF", p: "Protect PDF encrypts a document with the password you enter before saving the new file. The original PDF stays as it was, and the protected copy requires the password to open." },
        { h: "Share a password separately from the file", p: "Choose a password you can share through a different channel from the PDF itself. Keep a record of the password: without it, the protected file cannot be opened." }
      ],
      faq: [
        { q: "Can I protect a PDF without a password?", a: "No. Enter a password first; the tool will not create an unencrypted copy when the field is empty." },
        { q: "Does the original file change?", a: "No. The tool creates a new protected PDF for download and leaves your original file untouched." }
      ]
    },
    { slug: "unlock-pdf", name: "Unlock PDF", family: "Security", group: "security", tag: "Remove the password from a PDF.", seoTitle: "Unlock PDF Online Free | Prism File Hero", seoDescription: "Unlock a PDF online: choose a locked PDF, enter its password, and get back a PDF that opens without one.",
      action: "Unlock PDF", howTitle: "How to unlock a PDF",
      article: [
        { h: "Remove a password from a PDF you can open", p: "Unlock PDF removes password protection from a PDF when you provide the password that opens it, or when the file is restricted from editing but opens without a password. The output is a new, unprotected PDF." },
        { h: "Text stays selectable when decryption succeeds", p: "The tool decrypts and rebuilds the document, so the words and page sizes usually stay intact. For protection methods that cannot be stripped in the browser, it rebuilds the pages as images and says that the text is no longer selectable." }
      ],
      faq: [
        { q: "What happens if I enter the wrong password?", a: "The tool stops and reports that the password is incorrect. The original file is not changed." },
        { q: "Why did my unlocked PDF become images?", a: "Some protection methods cannot be removed by the browser. In that case the pages are rebuilt as images so the content is readable, and the result note explains that the text is no longer selectable." }
      ]
    },
    { slug: "watermark", name: "Add Watermark", family: "Security", group: "security", tag: "Put text across your pages.", seoTitle: "Add Watermark to PDF Online Free | Prism File Hero", seoDescription: "Add a watermark to a PDF online: choose a PDF, type the words you want, and get a PDF with them across every page.",
      action: "Add watermark", howTitle: "How to add a watermark to a PDF",
      article: [
        { h: "Add a watermark across every page", p: "Type the words you want and Add Watermark places them across the centre of each PDF page on a faint diagonal. Common choices are DRAFT, COPY or CONFIDENTIAL, shown in capital letters." },
        { h: "Mark drafts and copies clearly", p: "The watermark is drawn onto each page without removing the existing text or images. The tool creates a new watermarked PDF and leaves your original file unchanged." }
      ],
      faq: [
        { q: "Can I choose the watermark text and colour?", a: "You can enter the text. It is shown in uppercase, semi-transparent black and rotated diagonally; the colour and opacity are fixed so existing page content stays readable." },
        { q: "Does the watermark appear on every page?", a: "Yes. Each page gets the watermark placed at its centre." }
      ]
    },
    { slug: "add-page-numbers", name: "Add Page Numbers", family: "Organize", group: "organize", tag: "Number the pages of your PDF.", seoTitle: "Add Page Numbers to PDF Online Free | Prism File Hero", seoDescription: "Add page numbers to a PDF online: choose a PDF and get it back with a number on every page, where you want it.",
      action: "Add page numbers", howTitle: "How to add page numbers to a PDF",
      article: [
        { h: "Number the pages of a PDF", p: "Add Page Numbers places a simple number at the bottom centre of every page, starting with 1 on the first page. It is useful for handouts, contracts and printed packs where pages need to be referenced." },
        { h: "Clean numbers without changing the layout", p: "The number is drawn into the footer margin of each existing page, keeping the page size and content as they were. The tool creates a new PDF for download." }
      ],
      faq: [
        { q: "Can I change the number position or format?", a: "The tool places plain numbers at the bottom centre of each page; position and formatting options are not available." },
        { q: "Does it change existing page content?", a: "No. The number is drawn in the bottom margin, while the rest of the page stays as it was." }
      ]
    },
    { slug: "delete-pages", name: "Remove Pages", family: "Organize", group: "organize", tag: "Delete the pages you don't need.", seoTitle: "Remove Pages from PDF Online Free | Prism File Hero", seoDescription: "Remove pages from a PDF online: choose a PDF, pick the pages to drop, and get back a PDF without them.",
      action: "Remove pages", howTitle: "How to remove pages from a PDF",
      article: [
        { h: "Remove pages you do not need", p: "Enter the page numbers or ranges to remove, such as 2, 4-5, and Remove Pages builds a new PDF without them. Page order for the remaining pages stays the same." },
        { h: "Page ranges accept commas and dashes", p: "You can mix single pages and ranges, and out-of-range numbers are ignored. A PDF must keep at least one page, so the tool refuses to remove every page." }
      ],
      faq: [
        { q: "Can I delete several ranges at once?", a: "Yes. Separate page numbers or ranges with commas, for example 2, 4-5, 9." },
        { q: "What happens to the original file?", a: "It is left untouched. You download a new PDF with the selected pages removed." }
      ]
    },
    { slug: "extract-pages", name: "Extract Pages", family: "Organize", group: "organize", tag: "Save chosen pages as a new PDF.", seoTitle: "Extract Pages from PDF Online Free | Prism File Hero", seoDescription: "Extract pages from a PDF online: choose a PDF, pick the pages you want, and get a new PDF with just those pages.",
      action: "Extract pages", howTitle: "How to extract pages from a PDF",
      article: [
        { h: "Keep only the pages you need", p: "Enter the pages or ranges to keep, such as 1-3, 5, and Extract Pages creates a new PDF containing exactly those pages in the order they appear in the original file." },
        { h: "Pull out a chapter, form or appendix", p: "Extraction copies the selected pages without re-rendering them, so text stays selectable and page sizes stay the same. The original document is not changed." }
      ],
      faq: [
        { q: "Can I keep pages from different parts of the document?", a: "Yes. Enter several pages or ranges separated by commas, such as 1, 4-6, 10." },
        { q: "Are the kept pages reordered?", a: "No. They appear in their original order from the source PDF." }
      ]
    },
    { slug: "reorder-pages", name: "Reorder Pages", family: "Organize", group: "organize", tag: "Put your pages in a new order.", seoTitle: "Reorder PDF Pages Online Free | Prism File Hero", seoDescription: "Reorder PDF pages online: choose a PDF, set the page order you want, and get the pages back in that order.",
      action: "Reorder pages", howTitle: "How to reorder pages in a PDF",
      article: [
        { h: "Put PDF pages in a new order", p: "Type the page numbers in the order you want, such as 3, 1, 2, and Reorder Pages rebuilds the PDF in that sequence. Leave the field blank to reverse all pages instead." },
        { h: "Every page must appear once", p: "The list must include each page exactly once and contain no duplicates. The tool checks the list before changing anything, so a typo produces a clear message instead of a missing page." }
      ],
      faq: [
        { q: "How do I reverse the page order?", a: "Leave the order field blank and run the tool. The pages are returned in reverse order." },
        { q: "Will the pages keep their size and text?", a: "Yes. Pages are copied in the new order without re-rendering, so their content and page size stay as they were." }
      ]
    },
    { slug: "ocr-to-searchable-pdf", name: "OCR PDF", family: "Scan to text", group: "ocr", tag: "Make a scanned PDF searchable.", seoTitle: "OCR PDF Online Free | Prism File Hero", seoDescription: "OCR a PDF online: choose a scanned PDF and get a searchable PDF back, with the words readable by search.",
      action: "Make searchable", howTitle: "How to make a scanned PDF searchable",
      faq: [
        { q: "What happens to pages that already have text?", a: "They are left alone. OCR PDF checks each page for a usable text layer first and only reads the pages that are missing one, so a mixed document keeps its original selectable text exactly as it was." },
        { q: "How does the hidden text work?", a: "Each scanned page is kept as an image with the recognised words placed over it in invisible text, so searching and copying work while the page still looks like the scan." }
      ],
      article: [
        { h: "Add a searchable text layer to scanned PDFs", p: "OCR PDF reads the words on scanned pages and places them in an invisible text layer over each page image. The page looks the same, but the words can now be selected, copied and searched." },
        { h: "Mixed documents keep their existing text", p: "The tool checks each page for a usable text layer first and only runs OCR on pages that need it. Pages that already contain selectable text are copied over untouched." }
      ]
    },
    { slug: "redact-pdf", name: "Redact PDF", family: "Security", group: "security", tag: "Black out private information.", seoTitle: "Redact PDF Online Free | Prism File Hero", seoDescription: "Redact a PDF online: choose a PDF, mark the words or areas to cover, and get a PDF with them blacked out.",
      action: "Redact PDF", howTitle: "How to redact a PDF",
      faq: [
        { q: "Are the redacted words really gone?", a: "Yes. Every page that carries a match is rebuilt as a flat image with the matches painted over, so the redacted words are no longer inside the file — not just hidden under a black box. Pages without a match keep their original selectable text." },
        { q: "Which words get covered?", a: "The words or phrases you type in. Matching ignores case and line spacing, so a phrase split across two text runs or hyphenated at the end of a line is still found and covered. If any one of your words cannot be found anywhere in the file, the tool names it and gives you no file rather than a partial redaction." },
        { q: "What happens with a password-protected PDF?", a: "Its pages cannot be copied without the password, so every page is rebuilt as an image: the redacted words are removed, but the whole file loses its selectable text. Unlock the PDF first if you want only the matching pages touched." }
      ],
      article: [
        { h: "Black out words and phrases before sharing", p: "Enter the words or phrases to remove and Redact PDF covers every match on each page. Pages that contain a match are rebuilt as flat images with the text painted out, so the covered words are gone from the file rather than hidden beneath a box." },
        { h: "Every term must match", p: "The matcher ignores case and spacing, so a phrase split across text runs or a line break is still found. If any requested term is missing from the document, the tool names the missing term and produces no file instead of a partial redaction." }
      ]
    },
    { slug: "crop-and-resize", name: "Crop PDF", family: "Optimize", group: "optimize", tag: "Trim margins or change the page size.", seoTitle: "Crop PDF Online Free | Prism File Hero", seoDescription: "Crop a PDF online: choose a PDF, trim the margins or set a page size, and get a PDF with pages that fit.",
      action: "Crop PDF", howTitle: "How to crop a PDF",
      article: [
        { h: "Trim PDF margins or change the page size", p: "Crop PDF trims a set number of points from every edge, or trims and then places each page centred on a new paper size such as A4 or US Letter. Enter the margin as points, where 72 points equals one inch." },
        { h: "Fit pages to a standard sheet", p: "Choosing a page size scales and centres each trimmed page on the new sheet while keeping the text selectable. Leave Page size as Keep original to only trim the edges." }
      ],
      faq: [
        { q: "What margin value should I enter?", a: "The value is in points measured from each edge. 36 points trims half an inch and 72 points trims one inch." },
        { q: "Does changing the page size reflow my text?", a: "No. The trimmed page content is scaled to fit the chosen sheet, so text stays selectable but line breaks do not change." }
      ]
    },
    { slug: "add-stamp-badge", name: "Stamp PDF", family: "Organize", group: "organize", tag: "Add a stamp like APPROVED or PAID.", seoTitle: "Stamp PDF Online Free | Prism File Hero", seoDescription: "Stamp a PDF online: choose a PDF, add a stamp like APPROVED or PAID, and get the PDF back with it on the page.",
      action: "Add stamp", howTitle: "How to add a stamp to a PDF",
      article: [
        { h: "Stamp a PDF as approved, paid, draft or confidential", p: "Choose a stamp word and Stamp PDF places it in red across the upper left of every page at a slight angle. It is a quick way to mark a document clearly without editing the underlying page content." },
        { h: "A visible label on every page", p: "The stamp is drawn on top of each existing page, with the rest of the page content left as it was. The tool creates a new stamped PDF for download." }
      ],
      faq: [
        { q: "Which stamp words can I choose?", a: "The tool offers APPROVED, CONFIDENTIAL, PAID and DRAFT." },
        { q: "Can I change the stamp colour or position?", a: "The stamp is fixed in red at the upper left of each page; the word is the only option." }
      ]
    },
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
      action: "Arrange pages", howTitle: "How to fit PDF pages on one sheet",
      article: [
        { h: "Fit two, four or nine PDF pages on one sheet", p: "Pages per Sheet places multiple pages from your PDF onto each new sheet in a grid, with a small margin between them. Choose 2-up, 4-up or 9-up depending on how much you need to fit on each page." },
        { h: "Save paper when printing handouts or notes", p: "Each original page is scaled to fit its grid cell on a portrait A4 sheet. The result is a new compact PDF you can print or share." }
      ],
      faq: [
        { q: "What page size does the output use?", a: "Each sheet is A4 portrait, with the selected number of pages arranged in a grid and a 16-point outer margin." },
        { q: "What happens if the number of pages does not divide evenly?", a: "The last sheet contains the remaining pages, with the unused grid spaces left blank." }
      ]
    },
    { slug: "repair-pdf", name: "Repair PDF", family: "Optimize", group: "optimize", tag: "Fix a damaged PDF.", seoTitle: "Repair PDF Online Free | Prism File Hero", seoDescription: "Repair a PDF online: choose a damaged PDF and get back a PDF that opens and reads the way it should.",
      action: "Repair PDF", howTitle: "How to repair a PDF",
      article: [
        { h: "Recover a PDF that will not open", p: "Repair PDF tries to rebuild a damaged file structure so it opens again with its text and pages intact. If the structure cannot be rebuilt, it renders the pages the reader can still open into a new PDF." },
        { h: "What the repaired file can contain", p: "When the structure is rebuilt, text stays selectable and pages keep their size. If recovery relies on page rendering, the repaired pages are images, so they are readable but not searchable." }
      ],
      faq: [
        { q: "Will repair always recover every page?", a: "It recovers as much as can be read. A file that is too damaged for the browser to read either its structure or page content returns a clear message instead of an empty PDF." },
        { q: "Why is the repaired text not selectable?", a: "When the original structure cannot be rebuilt, the pages are rendered as images so you can still read them. Run OCR PDF on the repaired file if you need searchable text." }
      ]
    },
    { slug: "remove-blank-pages", name: "Remove Blank Pages", family: "Optimize", group: "optimize", tag: "Delete empty pages automatically.", seoTitle: "Remove Blank Pages from PDF Online Free | Prism File Hero", seoDescription: "Remove blank pages from a PDF online: choose a PDF and get back a PDF with the empty pages taken out.",
      action: "Remove blank pages", howTitle: "How to remove blank pages from a PDF",
      article: [
        { h: "Remove empty pages automatically", p: "Remove Blank Pages checks each page for visible marks and drops pages that are essentially blank. The remaining pages keep their original text and size because the tool copies them from the source PDF." },
        { h: "Useful after scans, exports and merges", p: "Blank pages often appear after scanning batches or exporting reports. The check looks at a low-resolution render for any dark content, so pages with text, images or drawings are kept." }
      ],
      faq: [
        { q: "What counts as a blank page?", a: "A page with no visible dark marks after a low-resolution render is treated as blank. Pages with text, lines, images or stamps are kept." },
        { q: "Will it delete every page if the whole PDF is blank?", a: "No. At least one page is always kept, so the output remains a valid PDF." }
      ]
    },
    { slug: "auto-rotate-pages", name: "Auto Rotate PDF Pages", family: "Organize", group: "organize", tag: "Automatically turn sideways pages upright.", seoTitle: "Auto Rotate Sideways PDF Pages Online Free | Prism File Hero", seoDescription: "Auto rotate PDF pages online: choose a PDF and Prism automatically turns sideways pages upright, including mixed-orientation files, then download the fixed PDF.",
      action: "Auto rotate PDF", howTitle: "How to auto rotate PDF pages",
      article: [
        { h: "Auto rotate PDF pages automatically", p: "Auto rotate PDF pages when a document has sideways pages saved in landscape orientation. Prism checks each page's stored dimensions, turns the sideways pages upright, and gives you the fixed PDF to download." },
        { h: "For mixed-orientation documents", p: "Useful for mixed-orientation PDFs, scanned batches and pages that were turned sideways before export. The tool works page by page, so upright portrait pages are left alone and only sideways pages are rotated." }
      ],
      faq: [
        { q: "Does the auto rotate tool need an account?", a: "No. The tool is free, needs no account, and handles the PDF in your browser." },
        { q: "Will it rotate pages that are already upright?", a: "No. It only changes pages whose stored page size is landscape; upright portrait pages stay as they are." },
        { q: "What counts as a sideways page?", a: "A page whose stored width is noticeably larger than its height is treated as sideways and turned upright. Square and portrait pages are left alone." },
        { q: "Does auto rotate change the page size or content?", a: "No. It sets each sideways page's rotation so it displays upright; the text, images and page dimensions are unchanged." }
      ] },
    { slug: "extract-images", name: "Extract Images", family: "Convert", group: "convert", tag: "Save the pictures inside a PDF.", seoTitle: "Extract Images from PDF Online Free | Prism File Hero", seoDescription: "Extract images from a PDF online: choose a PDF and download each embedded picture as a separate PNG image in one ZIP file.",
      action: "Extract images", howTitle: "How to extract images from a PDF",
      article: [
        { h: "Pull embedded images out of a PDF", p: "Extract Images finds the raster pictures stored inside a PDF and saves each one as a separate PNG file in a ZIP folder. It is useful for recovering photos, logos and diagrams without taking whole-page screenshots." },
        { h: "Embedded pictures, not page snapshots", p: "The tool looks for image objects used on each page and writes them out at their stored size. Vector drawings and whole-page layouts are not extracted; use PDF to JPG if you need an image of the full page." }
      ],
      faq: [
        { q: "What format are the extracted images?", a: "Each embedded image is saved as a PNG file inside a ZIP download, named image-001.png and so on." },
        { q: "Why did the tool say no images were found?", a: "Some PDFs contain only text or vector drawings. If a page has no embedded raster image, there is nothing for Extract Images to save." },
        { q: "Are images extracted at full quality?", a: "Each embedded picture is written out at its stored size as a PNG, so you get the original image rather than a page screenshot." },
        { q: "Can I get a picture of the whole page instead?", a: "For a full-page image use PDF to JPG, which renders each page as a JPG. Extract Images only pulls the images embedded inside the file." }
      ]
    },
    { slug: "pdf-to-plain-text", name: "PDF to Text", family: "Convert", group: "convert", tag: "Copy all the text out of a PDF.", seoTitle: "PDF to Text Online Free | Prism File Hero", seoDescription: "Convert PDF to text online: choose a PDF and get all the words out as plain text you can copy and paste.",
      action: "Convert to text", howTitle: "How to convert PDF to text",
      article: [
        { h: "Copy all the text out of a PDF", p: "PDF to Text reads the text layer on every page and returns one plain text file you can open, search or paste into another program. Each page is written in order with a blank line between pages." },
        { h: "Plain text for notes, data and editing", p: "The conversion keeps the words and page order but drops images, fonts and layout. If the PDF has no selectable text, run OCR PDF first to add a text layer." }
      ],
      faq: [
        { q: "Why did the tool say no text was found?", a: "A scanned PDF can look like a document but contain no text layer. The tool reports that no text was found instead of giving you an empty file; use OCR PDF to make it searchable first." },
        { q: "Does it keep tables and columns?", a: "No. It returns the words as plain text in page order without column alignment or formatting." }
      ]
    },
    { slug: "ocr-to-markdown", name: "Scan to Text", family: "Scan to text", group: "ocr", tag: "Get the text out of a scanned PDF.", seoTitle: "Scan to Text from PDF Online Free | Prism File Hero", seoDescription: "Get text from a scanned PDF online: choose a scan and get the words out as text you can copy and edit.",
      action: "Get text", howTitle: "How to get text from a scanned PDF",
      article: [
        { h: "Turn a scanned PDF into Markdown text", p: "Scan to Text runs OCR on each page of a scanned PDF and writes the recognised words into a Markdown file, with a Page heading for every page. It is useful when a scan needs to become editable text." },
        { h: "For scans, photocopies and image-only documents", p: "The tool renders each page and reads the words with OCR, so it can recover text that is not stored as selectable text in the original. Review the output for recognition mistakes before publishing." }
      ],
      faq: [
        { q: "What does the Markdown file look like?", a: "The download is a .md file with a Page 1, Page 2 and so on heading before the recognised text for each page." },
        { q: "Can I use OCR PDF instead?", a: "If you need the original page layout kept, use OCR PDF to add a hidden searchable text layer while leaving the pages looking like the scan." }
      ]
    },
    { slug: "edit-metadata", name: "Edit PDF Metadata", family: "Security", group: "security", tag: "Change the title, author, subject and keywords.", seoTitle: "Edit PDF Metadata & Properties Online Free | Prism File Hero", seoDescription: "Edit PDF metadata online: choose a PDF, change its title, author, subject or keywords, then download the updated file with the new document properties.",
      action: "Save metadata", howTitle: "How to edit PDF metadata", demo: "meta",
      article: [
        { h: "Edit PDF metadata and document properties", p: "Change PDF metadata before sharing or archiving: set the title, author, subject and keywords, or leave a field blank to clear it. Prism updates the document information fields and gives you a new PDF to download." },
        { h: "Change file metadata without changing the page", p: "Editing PDF properties changes the document information fields, not the visible page content. It is useful when a document has the wrong title or author and you need to change file metadata before sending it." }
      ],
      faq: [
        { q: "Which PDF metadata fields can I change?", a: "You can set or clear the title, author, subject and keywords. Hidden producer and creator fields are cleared when the updated PDF is saved." },
        { q: "Is my PDF uploaded when I edit metadata?", a: "No. The metadata edit happens in your browser and the file is not sent anywhere." },
        { q: "Will changing metadata affect the visible pages?", a: "No. Metadata is document information such as title and author; the visible page content and layout are not modified." },
        { q: "Can I clear a metadata field?", a: "Yes. Leave a field blank to clear it. The producer and creator fields are emptied when you save the updated PDF." }
      ] },
    { slug: "flatten-pdf", name: "Flatten PDF", family: "Security", group: "security", tag: "Lock form fields so they can't be changed.", seoTitle: "Flatten PDF Online Free | Prism File Hero", seoDescription: "Flatten a PDF online: choose a PDF with form fields and get it back with the fields locked in place.",
      action: "Flatten PDF", howTitle: "How to flatten a PDF",
      article: [
        { h: "Lock filled form fields into the page", p: "Flatten PDF bakes the current values and appearances of a PDF form fields into the page content. Once flattened, the fields are no longer editable form controls, so the document cannot be changed by accident." },
        { h: "For final versions of filled forms", p: "Use flattening when a form has been completed and you want a fixed copy to send or archive. The tool builds a new PDF and refuses to flatten a form whose visible values cannot be locked in, rather than losing them." }
      ],
      faq: [
        { q: "Can I still edit the PDF after flattening?", a: "Form fields are locked into the page content, so they are no longer editable. The PDF can still be opened and read normally." },
        { q: "What happens if a form cannot be flattened?", a: "If the filled values cannot be baked into the page, the tool stops with an error instead of producing a file that has lost them." }
      ]
    },
    { slug: "sanitize-pdf", name: "Clean PDF", family: "Security", group: "security", tag: "Remove hidden scripts and attachments.", seoTitle: "Clean PDF Online Free | Prism File Hero", seoDescription: "Clean a PDF online: choose a PDF and get it back with hidden scripts and attachments taken out.",
      action: "Clean PDF", howTitle: "How to clean a PDF",
      article: [
        { h: "Clean out hidden scripts and attachments", p: "Clean PDF removes embedded scripts, file attachments and document details from a PDF while keeping the visible page content. It also drops script and launch actions attached to links or form fields." },
        { h: "Safer to share with other people", p: "Ordinary web links stay clickable when they only open an address, and a file with no forms does not get new ones. The cleaned copy is saved as a new PDF for download." }
      ],
      faq: [
        { q: "Does Clean PDF remove normal links?", a: "Working links that open a web address are kept. Actions that run scripts or launch programs are dropped." },
        { q: "Does it change how the pages look?", a: "No. The visible pages stay as they were; hidden scripts, attachments and document details are removed." }
      ]
    },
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
      action: "Make it look scanned", howTitle: "How to make a PDF look scanned",
      article: [
        { h: "Give a PDF the look of a paper scan", p: "The tool renders each page, washes it to the grey-white of scanned paper, and builds a new PDF from those page images. The result looks like a photocopy laid flat on a scanner." },
        { h: "For forms, letters and sign-and-return copies", p: "Useful when a document needs to carry the look of something printed, signed and scanned back. Each page is rebuilt as an image, so the scanned-look copy keeps the layout and is intended for sending and printing rather than selecting or editing text." }
      ],
      faq: [
        { q: "Will the text still be selectable?", a: "No. Make It Look Scanned rebuilds each page as an image so it can add the paper grain, which means the output PDF is for reading and printing rather than selecting text. If you need selectable text back afterwards, run OCR PDF on the result." },
        { q: "Is my PDF sent to a server?", a: "No. The tool handles the PDF in your browser and the file is not sent anywhere." }
      ] },
    { slug: "pdf-to-markdown", name: "PDF to Markdown", family: "Convert", group: "convert", tag: "Turn a PDF into Markdown text.", seoTitle: "PDF to Markdown Online Free | Prism File Hero", seoDescription: "Convert PDF to Markdown online: choose a PDF and get the text back as Markdown you can paste into a document.",
      action: "Convert to Markdown", howTitle: "How to convert PDF to Markdown",
      article: [
        { h: "Convert PDF pages into Markdown text", p: "PDF to Markdown reads the text layer from each page and writes a Markdown file with a Page heading before each page text. It is useful for moving notes or documentation into a Markdown editor." },
        { h: "Text-first output for notes and docs", p: "Images, fonts and exact layout are not carried over; the tool focuses on the words page by page. If a PDF has no text layer, run OCR PDF first so there are words to convert." }
      ],
      faq: [
        { q: "Does PDF to Markdown keep tables?", a: "No. Text is written as plain paragraph text in page order, without converting tables into Markdown tables." },
        { q: "Why did conversion fail on my scan?", a: "A scan without a text layer has no words to extract. OCR PDF adds searchable text first." }
      ]
    },
    { slug: "bank-statement-to-xlsx", name: "Bank Statement to Excel", family: "Financial", group: "financial", tag: "Turn a bank statement into a clean spreadsheet.", seoTitle: "Bank Statement PDF to Excel Online Free | Prism File Hero", seoDescription: "Convert a bank statement PDF to Excel online: choose a statement and get a clean spreadsheet with one row per transaction.",
      action: "Convert to Excel", howTitle: "How to convert a bank statement to Excel",
      article: [
        { h: "Turn a bank statement into a checked spreadsheet", p: "Bank Statement to Excel reads transactions from a bank statement PDF into one row per movement, with dates, descriptions, amounts and balances. It is built for South African bank statement layouts, including TymeBank, Standard Bank, FNB, ABSA, Capitec and Nedbank." },
        { h: "Review before you rely on the figures", p: "Keep the export mode on Checked spreadsheet for a validated workbook, or switch to Draft if the statement needs review. If the rows do not reconcile, the checked export is refused rather than presenting unchecked totals as final." }
      ],
      faq: [
        { q: "What is the difference between Checked spreadsheet and Draft?", a: "Checked spreadsheet exports a validated workbook and refuses to continue when rows need review. Draft exports the workbook with a clear unverified draft marker so you can inspect and correct it." },
        { q: "What if my statement does not show an opening balance?", a: "Enter the opening balance in the optional field. If the statement does include it, leave the field blank and the tool reads it from the statement." },
        { q: "Which banks does it handle?", a: "It is built for South African bank statement layouts, including TymeBank, Standard Bank, FNB, ABSA, Capitec and Nedbank. Open a bank-specific guide for that bank's layout." },
        { q: "Can I use it on a scanned statement?", a: "Yes. Scanned statements are read with OCR first, then the rows are checked. If a scan is unclear, the checked export flags it for review instead of guessing." }
      ]
    },
    { slug: "ledger-guard", name: "Check a Ledger", family: "Financial", group: "financial", tag: "Find mistakes in a ledger before you export it.", seoTitle: "Check a Ledger Online Free | Prism File Hero", seoDescription: "Check a ledger online: choose a spreadsheet and get a report of the rows that don't add up before you export.",
      action: "Check ledger", howTitle: "How to check a ledger",
      article: [
        { h: "Check a ledger before you export it", p: "Check a Ledger reads a CSV ledger, follows the running balance row by row, and writes a short report showing whether the movements add up. If every row agrees, it also produces an annotated CSV you can continue working with." },
        { h: "Catches arithmetic slips early", p: "The check compares each stated balance with the previous balance plus the row movement, using the description fields to recognise opening and closing rows. If a row disagrees, the ledger is marked BLOCKED and only the report is produced so a bad export does not circulate." }
      ],
      faq: [
        { q: "What files can I check?", a: "Upload a CSV ledger with date, description, amount or debit/credit, and balance columns. If the opening balance is not on the first row, enter it in the opening balance field." },
        { q: "Why did I only get a text report?", a: "When rows do not reconcile, the tool blocks the spreadsheet export and returns only the report listing the problem rows." }
      ]
    },
    { slug: "portfolio-statements", name: "Investment Statement to Excel", family: "Financial", group: "financial", tag: "Turn an investment statement into a spreadsheet.", seoTitle: "Investment Statement PDF to Excel Online Free | Prism File Hero", seoDescription: "Convert an investment statement PDF to Excel online: choose a statement and get a spreadsheet of your holdings.",
      action: "Convert to Excel", howTitle: "How to convert an investment statement to Excel",
      article: [
        { h: "Turn an investment statement into a spreadsheet", p: "Investment Statement to Excel reads holdings and transactions from an investment or portfolio statement PDF and builds an Excel workbook. It looks for fund names, units, prices, market values and transaction rows." },
        { h: "For portfolio valuations and policy statements", p: "Useful for retirement annuities, unit trusts and investment valuations where you need the figures in a spreadsheet. If the PDF contains no holdings or transactions, the tool stops with a clear message instead of saving an empty workbook." }
      ],
      faq: [
        { q: "Can I use it on a bank statement?", a: "No. This tool expects an investment or portfolio statement with holdings or investment transactions. Use Bank Statement to Excel for a bank account statement." },
        { q: "What if my statement layout is unfamiliar?", a: "The reader extracts the rows it can identify and flags when the statement needs review. Check the workbook against the original before relying on the figures." }
      ]
    }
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
