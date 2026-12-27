/* Prism File Hero — bank statement guide landing pages. Separate from the tool catalogue in features.data.js. */
(function (g) {
  "use strict";

  var GUIDES = [
    {
      slug: "tymebank-statement-to-excel",
      bank: "TymeBank",
      name: "TymeBank Statement to Excel",
      seoTitle: "TymeBank Statement to Excel Free | Prism File Hero",
      seoDescription: "Convert a TymeBank statement PDF to Excel online free. Prism reads TymeBank layouts in your browser and gives you a checked spreadsheet.",
      lede: "Turn a TymeBank PDF statement into a checked Excel spreadsheet.",
      intro: "Prism File Hero includes a TymeBank statement reader built for TymeBank PDF layouts, including EveryDay Business statements. Choose the PDF above, keep the export mode on Checked spreadsheet, and Prism reads the transactions on your own device into one row per movement with dates, descriptions, amounts and running balances.",
      handles: "TymeBank statement PDFs, including EveryDay Business layouts, with TymeBank dates, descriptions, amounts and balances.",
      note: "If a TymeBank statement uses an unusual template, Prism may offer a draft you can review or flag rows that do not reconcile instead of pretending the totals are checked. Always verify important figures before relying on them."
    },
    {
      slug: "standard-bank-statement-to-excel",
      bank: "Standard Bank",
      name: "Standard Bank Statement to Excel",
      seoTitle: "Standard Bank Statement to Excel Free | Prism File Hero",
      seoDescription: "Convert a Standard Bank statement PDF to Excel online free. Prism handles Standard Bank statement layouts and returns a checked spreadsheet.",
      lede: "Turn a Standard Bank PDF statement into a checked Excel spreadsheet.",
      intro: "Prism File Hero includes a Standard Bank statement reader for Standard Bank PDF statements, including BizDirect and BIZLAUNCH layouts. Choose the PDF above, keep Checked spreadsheet selected, and Prism extracts each transaction into a clean spreadsheet on your own device — no account and no file upload.",
      handles: "Standard Bank statement PDFs, including BizDirect and BIZLAUNCH layouts, with dates, descriptions, debits, credits and balances.",
      note: "If a Standard Bank statement uses an unfamiliar layout, Prism may return a draft for review or flag rows that do not reconcile instead of claiming they are checked. Verify important figures before relying on them."
    },
    {
      slug: "fnb-statement-to-excel",
      bank: "FNB",
      name: "FNB Statement to Excel",
      seoTitle: "FNB Statement to Excel Free | Prism File Hero",
      seoDescription: "Convert an FNB statement PDF to Excel online free. Prism reads FNB South Africa statement layouts in your browser into a checked spreadsheet.",
      lede: "Turn an FNB PDF statement into a checked Excel spreadsheet.",
      intro: "Prism File Hero includes an FNB statement reader for FNB South Africa account statements. Drop the PDF above, keep the Checked spreadsheet mode, and Prism extracts the transaction rows and balances for you on your own device, then hands back an Excel file you can download.",
      handles: "FNB South Africa account statement PDFs with dates, descriptions, debits, credits and running balances.",
      note: "If an FNB statement uses an unusual layout, Prism may offer a draft for review or flag rows that do not reconcile instead of pretending they are checked. Always verify important figures before relying on them.",
      article: [
        { h: "What gets extracted from an FNB statement", p: "FNB statement pages are read row by row into a Transactions sheet with the date, description, debit, credit and running balance for each entry. A Summary sheet records the validation result, balance checks and the source opening and closing balances." },
        { h: "Why an FNB statement may be flagged for review", p: "Statement templates change from time to time. If the extracted rows do not add up from the opening balance to the closing balance, or a layout is unfamiliar, the checked export stops and reports the reason. Switch to Draft only when you want to inspect and correct the rows yourself; the draft is clearly marked as unverified." }
      ],
      faq: [
        { q: "Which FNB statements can I convert?", a: "FNB South Africa account statement PDFs with transaction rows and running balances. Download the statement as a PDF from FNB online banking before uploading it." },
        { q: "Why does the checked export stop?", a: "Checked spreadsheet mode refuses to produce a workbook when the extracted rows do not reconcile or need review. That keeps unchecked figures from being treated as final." },
        { q: "Is my FNB statement uploaded?", a: "No. The statement is processed in your browser and is not sent to a server." }
      ]
    },
    {
      slug: "absa-statement-to-excel",
      bank: "ABSA",
      name: "ABSA Statement to Excel",
      seoTitle: "ABSA Statement to Excel Free | Prism File Hero",
      seoDescription: "Convert an ABSA statement PDF to Excel online free. Prism reads ABSA South Africa statement layouts in your browser and returns a checked spreadsheet.",
      lede: "Turn an ABSA PDF statement into a checked Excel spreadsheet.",
      intro: "Prism File Hero includes an ABSA statement reader for ABSA South Africa account statements. Choose the PDF above, keep Checked spreadsheet selected, and Prism parses the transactions and balances on your device into a spreadsheet ready to download.",
      handles: "ABSA South Africa account statement PDFs, including statement rows with dates, descriptions, charges, debits, credits and balances.",
      note: "If an ABSA statement uses an unfamiliar template, Prism may return a draft for review or flag rows that do not reconcile instead of claiming they are checked. Verify important figures before relying on them.",
      article: [
        { h: "What gets extracted from an ABSA statement", p: "ABSA account statement pages are read into one row per transaction with dates, descriptions, charges, debits, credits and running balances. The values are placed in separate columns so you can sort, filter and total the rows in Excel." },
        { h: "Checking an ABSA statement before export", p: "Checked spreadsheet mode compares the running balances as it reads the PDF. If a row or template does not fit, the tool flags the statement for review instead of passing off unchecked totals; use Draft to inspect and correct the rows with a clear unverified marker." }
      ],
      faq: [
        { q: "Which ABSA statements can I convert?", a: "ABSA South Africa account statement PDFs with dates, descriptions, charges, debits, credits and running balances. Download the statement as a PDF from ABSA online banking first." },
        { q: "What is Draft mode for?", a: "Use Draft when the checked export flags review reasons and you want to inspect or edit the extracted rows. Draft workbooks carry an unverified draft marker." },
        { q: "Can I use this for an investment statement?", a: "No. It is built for ABSA account statements with transaction rows and running balances. For investment holdings, use Investment Statement to Excel." }
      ]
    },
    {
      slug: "capitec-statement-to-excel",
      bank: "Capitec",
      name: "Capitec Statement to Excel",
      seoTitle: "Capitec Statement to Excel Free | Prism File Hero",
      seoDescription: "Convert a Capitec statement PDF to Excel online free. Prism reads Capitec Bank statement layouts in your browser into a checked spreadsheet.",
      lede: "Turn a Capitec PDF statement into a checked Excel spreadsheet.",
      intro: "Prism File Hero includes a Capitec statement reader for Capitec Bank statements. Choose the PDF above and let Prism rebuild the transactions and balances into one clean spreadsheet on your own device, with no account and no upload.",
      handles: "Capitec Bank statement PDFs with dates, descriptions, amounts and running balances.",
      note: "If a Capitec statement uses an unusual layout, Prism may offer a draft for review or flag rows that do not reconcile instead of pretending they are checked. Always verify important figures before relying on them."
    },
    {
      slug: "nedbank-statement-to-excel",
      bank: "Nedbank",
      name: "Nedbank Statement to Excel",
      seoTitle: "Nedbank Statement to Excel Free | Prism File Hero",
      seoDescription: "Convert a Nedbank statement PDF to Excel online free. Prism reads Nedbank statement layouts in your browser into a checked spreadsheet.",
      lede: "Turn a Nedbank PDF statement into a checked Excel spreadsheet.",
      intro: "Prism File Hero includes a Nedbank statement reader for Nedbank account statements. Choose the PDF above, keep Checked spreadsheet selected, and Prism extracts each transaction and balance on your own device into a downloadable Excel workbook.",
      handles: "Nedbank account statement PDFs with dates, particulars, withdrawals, deposits and running balances.",
      note: "If a Nedbank statement uses an unfamiliar layout, Prism may return a draft for review or flag rows that do not reconcile instead of claiming they are checked. Verify important figures before relying on them."
    }
  ];

  g.PRISM_GUIDES = GUIDES;
})(typeof window !== "undefined" ? window : globalThis);
