/**
 * Plan A / Task A2 — the browser-facing financial adapters that `site/assets/generated/financial-tools.js`
 * will expose as `window.PrismFinancial`.
 *
 * These are the three jobs that used to be app-only or cloud-AI-only. They must run on document
 * content with no network at all, so `fetch` is booby-trapped for the whole file: any adapter that
 * reaches out fails the suite rather than silently shipping a payer's statement to a provider.
 */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import ExcelJS from 'exceljs';
import {
  bankStatementToXlsx,
  portfolioStatementsToXlsx,
  genericPdfToXlsx,
  assertBankExportable,
  ReviewRequiredError,
  NoHoldingDataError,
} from '../site/tools/financial-entry';

vi.stubGlobal(
  'fetch',
  vi.fn(() => {
    throw new Error('network used');
  })
);

const ROOT = join(__dirname, '..');
const JULY = join(ROOT, 'tests/fixtures/statements/July 2026.pdf');
const SCAN = join(ROOT, 'tests/fixtures/scanned-statement.pdf');

function loadFile(path: string, name: string): File {
  return new File([readFileSync(path) as unknown as BlobPart], name, { type: 'application/pdf' });
}

async function loadWorkbook(blob: Blob): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  return wb;
}

/** Data rows on the workbook's transaction sheet, ignoring the draft banner and the header row. */
function dataRowCount(wb: ExcelJS.Workbook): number {
  const ws = wb.getWorksheet('Transactions');
  if (!ws) return 0;
  let n = 0;
  ws.eachRow({ includeEmpty: false }, (row) => {
    const values = (row.values as any[]).slice(1).map((v) => String(v ?? '').trim()).filter(Boolean);
    if (values.length === 0) return;
    const joined = values.join(' ');
    if (/UNVERIFIED DRAFT/i.test(joined)) return;
    if (values.length === 1 && /^(Date|Fund Name)$/i.test(values[0])) return;
    n++;
  });
  return n;
}

const OLD_MUTUAL_SAMPLE = `Old Mutual Max Investments
Portfolio Valuation Statement
Policy Number: 18492041
Investor Name: S. J. Van Der Merwe
Product Type: Retirement Annuity
Financial Advisor: Cape Financial Advisory Services
Valuation Date: 30/06/2026
Portfolio Valuation Summary
Opening Portfolio Value: R 850,000.00
Total Contributions: R 30,000.00
Total Withdrawals: R 0.00
Investment Return: R 45,620.00
Total Fees: R -3,250.00
Closing Portfolio Value: R 922,370.00
Portfolio Holdings
Fund Name Units Unit Price Market Value Portfolio %
Old Mutual Albaraka Equity Fund 1,245.5000 350.25 436,236.38 47.29%
Old Mutual Balanced Fund 2,500.0000 154.45 386,125.00 41.86%
Old Mutual Money Market Fund 1,000.0000 100.00 100,008.62 10.85%
Transaction History
01/05/2026 Monthly Debit Order Premium 10,000.00 860,000.00
01/06/2026 Monthly Debit Order Premium 10,000.00 870,000.00
15/06/2026 Management Fee -1,625.00 868,375.00`;

async function pdfFromText(text: string): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const lines = text.split('\n');
  for (let chunk = 0; chunk < Math.ceil(lines.length / 60); chunk++) {
    const page = doc.addPage([612, 792]);
    lines.slice(chunk * 60, chunk * 60 + 60).forEach((line, index) => {
      page.drawText(line, { x: 40, y: 760 - index * 12, size: 9, font });
    });
  }
  const bytes = await doc.save();
  return new File([bytes as unknown as BlobPart], 'portfolio.pdf', { type: 'application/pdf' });
}

describe('bankStatementToXlsx', () => {
  it('bank validated returns a workbook with a Summary sheet', async () => {
    const result = await bankStatementToXlsx(loadFile(JULY, 'July 2026.pdf'), {
      mode: 'validated',
    });

    expect(result.filename).toBe('bank-statement.xlsx');
    const wb = await loadWorkbook(result.blob);
    expect(wb.getWorksheet('Summary')).toBeTruthy();
  });

  it('assertBankExportable refuses review in validated mode', () => {
    let caught: unknown;
    try {
      assertBankExportable({ requiresReview: true, reviewReasons: ['Rows do not reconcile'] }, 'validated');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ReviewRequiredError);
    expect((caught as ReviewRequiredError).reasons).toEqual(['Rows do not reconcile']);
    expect((caught as Error).message).toBe(
      'This statement needs review before a validated workbook can be exported.'
    );
  });

  it('assertBankExportable allows review in draft mode', () => {
    expect(() =>
      assertBankExportable({ requiresReview: true, reviewReasons: ['Rows do not reconcile'] }, 'draft')
    ).not.toThrow();
  });

  // jsdom cannot run the tesseract.js worker (see tests/features/ocr-extraction.test.ts:35-45, which
  // has to hide `document` and patch the worker to make OCR run at all), and fetch is booby-trapped
  // here. So this pins the contract, not the OCR quality: the scanned file either yields a workbook
  // that admits it needs review, or it fails outright. It must never hand back an empty workbook that
  // claims to be trustworthy. The real browser OCR run is proved in Task A9.
  it('scanned bank never invents rows', async () => {
    let outcome: { kind: 'workbook' | 'error'; value: any };
    try {
      outcome = { kind: 'workbook', value: await bankStatementToXlsx(loadFile(SCAN, 'scanned.pdf'), { mode: 'validated' }) };
    } catch (error) {
      outcome = { kind: 'error', value: error };
    }

    if (outcome.kind === 'error') {
      expect(String(outcome.value)).not.toBe('');
      return;
    }
    const wb = await loadWorkbook(outcome.value.blob);
    const rows = dataRowCount(wb);
    expect(rows > 0 || outcome.value.review.required === true).toBe(true);
  }, 30000);
});

describe('portfolioStatementsToXlsx', () => {
  it('portfolio converts the Old Mutual sample', async () => {
    const result = await portfolioStatementsToXlsx(await pdfFromText(OLD_MUTUAL_SAMPLE));

    expect(result.filename).toBe('portfolio-statement.xlsx');
    const wb = await loadWorkbook(result.blob);
    const ws = wb.getWorksheet('Transactions');
    expect(ws).toBeTruthy();
    expect(dataRowCount(wb)).toBeGreaterThanOrEqual(1);
    const flat = ws!.getRows(1, ws!.rowCount).map((r) => (r.values as any[]).join(' ')).join('\n');
    expect(flat).toContain('Old Mutual Albaraka Equity Fund');
  });

  it('portfolio refuses a statement with no data at all', async () => {
    const blank = await pdfFromText('Page produced by a printer, nothing else.');
    await expect(portfolioStatementsToXlsx(blank)).rejects.toThrow(NoHoldingDataError);
  });

  it('portfolio refuses a bank statement', async () => {
    await expect(portfolioStatementsToXlsx(loadFile(JULY, 'July 2026.pdf'))).rejects.toThrow(
      NoHoldingDataError
    );
    await expect(portfolioStatementsToXlsx(loadFile(JULY, 'July 2026.pdf'))).rejects.toThrow(
      'No holdings or transactions were found in this statement.'
    );
  });
});

describe('vendored asset resolution', () => {
  it('gives the site bundle the vendored tesseract trio', async () => {
    const { siteOcrWorkerOptions } = await import('../shared/ocr/assets');
    expect(siteOcrWorkerOptions('/')).toEqual({
      workerPath: '/assets/vendor/tesseract/tesseract-worker.min.js',
      corePath: '/assets/vendor/tesseract/core',
      langPath: '/assets/vendor/tesseract/langdata',
    });
  });

  it('publishes its site root and pdf.js worker when the entry loads', async () => {
    const { pdfjsLib } = await import('../services/pdfjsClient');
    await import('../site/tools/financial-entry');
    expect((globalThis as any).__PRISM_SITE_ROOT__).toBe('/');
    expect(pdfjsLib.GlobalWorkerOptions.workerSrc).toBe('/assets/vendor/pdf/pdf.worker.min.mjs');
  });
});

describe('genericPdfToXlsx', () => {
  it('generic wrapper matches A1', async () => {
    const { genericPdfToExcel } = await import('../services/genericPdfToExcel');
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([612, 792]);
    page.drawText('A1', { x: 50, y: 700, size: 11, font });
    page.drawText('B1', { x: 300, y: 700, size: 11, font });
    const bytes = await doc.save();
    const makeFile = () => new File([bytes as unknown as BlobPart], 'grid.pdf', { type: 'application/pdf' });

    const direct = await loadWorkbook((await genericPdfToExcel(makeFile())).blob);
    const result = await genericPdfToXlsx(makeFile());

    expect(result.filename).toBe('pdf-to-excel.xlsx');
    const wrapped = await loadWorkbook(result.blob);
    expect(wrapped.worksheets).toHaveLength(direct.worksheets.length);
  });
});

/**
 * Plan A / Task A4 — the site's own tool UI. `site/assets/tool.js` is a classic script, so each case
 * builds a page with the `#tool-mount` host the script expects, evaluates the real file in it, and
 * drives it the way a visitor does: pick a file, press Run, read what appeared. `fetch` stays
 * booby-trapped and no network resource loads, which is the point — a tool that needed the CDN would
 * fail here instead of passing and then reaching out in a browser.
 */
const TOOL_JS = readFileSync(join(ROOT, 'site/assets/tool.js'), 'utf8');

async function siteTool(slug: string, name: string) {
  const dom = new JSDOM(
    `<!doctype html><html><body data-base=""><div id="tool-mount" data-tool="${slug}" data-name="${name}"></div></body></html>`,
    { url: 'http://localhost/', runScripts: 'outside-only' }
  );
  const w = dom.window as any;
  const created: Blob[] = [];
  // jsdom implements neither half of the download plumbing; the blobs themselves are real.
  w.URL.createObjectURL = (blob: Blob) => {
    created.push(blob);
    return `blob:stub#${created.length}`;
  };
  w.URL.revokeObjectURL = () => {};
  // The script mounts on DOMContentLoaded when it is still parsing, so wait for the page to be live
  // first; that is the state a visitor's browser is in when they reach the tool.
  await settle(w, () => w.document.readyState === 'complete');
  w.eval(TOOL_JS);
  const host = w.document.getElementById('tool-mount') as HTMLElement;
  expect(host.querySelector('.tool-run'), `${slug} has no browser runner`).toBeTruthy();
  return { w, host, created, text: (sel: string) => host.querySelector(sel)?.textContent ?? '' };
}

async function settle(w: any, finished: () => boolean) {
  const started = Date.now();
  while (!finished()) {
    if (Date.now() - started > 10_000) throw new Error('the page never came up');
    await new Promise((resolve) => w.setTimeout(resolve, 5));
  }
}

async function pressRun(t: ReturnType<typeof siteTool>, files: File[], opts: Record<string, string> = {}) {
  const input = t.host.querySelector('input[type=file]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new t.w.Event('change'));
  for (const [key, value] of Object.entries(opts)) {
    const control = t.host.querySelector(`#opt-${key}`) as HTMLInputElement | HTMLSelectElement | null;
    expect(control, `no control for option "${key}"`).toBeTruthy();
    control!.value = value;
  }
  const run = t.host.querySelector('.tool-run') as HTMLButtonElement;
  expect(run.disabled, 'Run stayed disabled after a file was chosen').toBe(false);
  run.click();
  // The four-state UI hides the button while working, so the wait is for the finished state itself.
  await settle(t.w, () => !t.host.querySelector('.tool-done')!.hasAttribute('hidden'));
}

/** A ledger whose every movement contradicts its own running balance. */
const DISAGREEING_LEDGER = [
  'Date,Description,Debit,Credit,Balance',
  '2026-01-05,Opening balance,0,0,100.00',
  '2026-01-06,Coffee,25.00,0,200.00',
  '2026-01-07,Salary,0,50.00,260.00',
  '2026-01-08,Rent,90.00,0,150.00',
  '2026-01-31,Closing balance,0,0,175.00',
].join('\n');

const BALANCED_LEDGER = [
  'Date,Description,Debit,Credit,Balance',
  '2026-01-05,Opening balance,0,0,100.00',
  '2026-01-06,Coffee,25.00,0,75.00',
  '2026-01-07,Salary,0,50.00,125.00',
  '2026-01-31,Closing balance,0,0,125.00',
].join('\n');

function csvFile(text: string) {
  return new File([text], 'ledger.csv', { type: 'text/csv' });
}

function outputNames(host: HTMLElement): string[] {
  return Array.from(host.querySelectorAll('a[download]')).map((a) => a.getAttribute('download') ?? '');
}

/** How many times the page has asked for the financial bundle. */
function scripts(t: { w: any }): number {
  return Array.from(t.w.document.querySelectorAll('script')).filter(
    (node: any) => /financial-tools\.js$/.test(node.getAttribute('src') || '')
  ).length;
}

describe('Ledger Guard in the site tool UI', () => {
  it('blocks the annotated CSV when the ledger does not reconcile', async () => {
    const t = await siteTool('ledger-guard', 'Ledger Guard');
    await pressRun(t, [csvFile(DISAGREEING_LEDGER)], { opening: '100.00' });

    expect(outputNames(t.host)).toEqual(['ledger-report.txt']);
    expect(t.created).toHaveLength(1);
    expect(await t.created[0].text()).toContain('Status: BLOCKED');
  });

  it('still offers the annotated CSV when the ledger balances', async () => {
    const t = await siteTool('ledger-guard', 'Ledger Guard');
    await pressRun(t, [csvFile(BALANCED_LEDGER)], { opening: '100.00' });

    expect(outputNames(t.host)).toEqual(['ledger-report.txt', 'ledger-annotated.csv']);
    expect(await t.created[0].text()).toContain('Status: OK');
  });

  it('infers the opening balance from the first row when the field is left blank', async () => {
    const t = await siteTool('ledger-guard', 'Ledger Guard');
    const history = [
      'Date,Description,Amount,Balance',
      '2026-09-01,Credit,100.00,300.00',
      '2026-09-02,Coffee,-25.00,275.00',
    ].join('\n');
    await pressRun(t, [csvFile(history)], { opening: '' });

    expect(outputNames(t.host)).toEqual(['ledger-report.txt', 'ledger-annotated.csv']);
    const report = await t.created[0].text();
    expect(report).toContain('Status: OK');
    expect(report).toContain('Opening balance: 200.00 (inferred from the first row');
  });

  it('blocks on a single unreconciled row even in a long ledger', async () => {
    const t = await siteTool('ledger-guard', 'Ledger Guard');
    const rows = ['Date,Description,Amount,Balance'];
    let balance = 1000;
    for (let i = 1; i <= 40; i++) {
      const amount = i === 20 ? 50 : 10;
      const stated = i === 20 ? balance + 999 : balance + 10;
      rows.push(`2026-09-${String((i % 28) + 1).padStart(2, '0')},Row ${i},${amount.toFixed(2)},${stated.toFixed(2)}`);
      balance = stated;
    }
    await pressRun(t, [csvFile(rows.join('\n'))], { opening: '1000.00' });

    expect(outputNames(t.host)).toEqual(['ledger-report.txt']);
    expect(await t.created[0].text()).toContain('Status: BLOCKED');
  });
});

function pdfStub(name = 'statement.pdf') {
  return new File(['%PDF-1.4\nnot a real document\n'], name, { type: 'application/pdf' });
}

/**
 * Stands in for `site/assets/generated/financial-tools.js`, which is build output and is not in git —
 * A2 tests the real adapters, and Task A9 drives the real bundle in a browser. What these cases pin is
 * the wiring: which entry point a tool calls, with what, and what the page does with the answer.
 */
function finStub(overrides: Record<string, (...args: any[]) => any> = {}) {
  const calls: Array<[string, ...any[]]> = [];
  const done = (filename: string, review = { required: false, reasons: [] as string[] }) =>
    Promise.resolve({ blob: new Blob(['workbook'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename, review });
  const entry = (name: string, filename: string) => (...args: any[]) => {
    calls.push([name, ...args]);
    return done(filename);
  };
  return {
    calls,
    stub: {
      genericPdfToXlsx: entry('genericPdfToXlsx', 'pdf-to-excel.xlsx'),
      bankStatementToXlsx: entry('bankStatementToXlsx', 'bank-statement.xlsx'),
      portfolioStatementsToXlsx: entry('portfolioStatementsToXlsx', 'portfolio-statement.xlsx'),
      ...overrides,
    },
  };
}

describe('the financial bundle in the site tool UI', () => {
  it('runs pdf-to-excel through the bundle', async () => {
    const t = await siteTool('pdf-to-excel', 'PDF to Excel');
    const fin = finStub();
    t.w.PrismFinancial = fin.stub;
    const file = pdfStub();
    await pressRun(t, [file]);

    expect(fin.calls.map((c) => c[0])).toEqual(['genericPdfToXlsx']);
    expect(t.host.querySelector('.tool-result-dl')!.getAttribute('download')).toBe('pdf-to-excel.xlsx');
  });

  it('runs a bank statement through the bundle with the chosen mode', async () => {
    const t = await siteTool('bank-statement-to-xlsx', 'Bank Statement to XLSX');
    const fin = finStub();
    t.w.PrismFinancial = fin.stub;
    const file = pdfStub();
    await pressRun(t, [file], { opening: '1 234,50' });

    expect(fin.calls).toHaveLength(1);
    expect(fin.calls[0][0]).toBe('bankStatementToXlsx');
    expect(fin.calls[0][1]).toBe(file);
    expect(fin.calls[0][2]).toEqual({ openingBalance: '1 234,50', mode: 'validated' });
    expect(t.host.querySelector('.tool-result-dl')!.getAttribute('download')).toBe('bank-statement.xlsx');
  });

  it('labels the bank controls and defaults to the validated workbook', async () => {
    const t = await siteTool('bank-statement-to-xlsx', 'Bank Statement to XLSX');
    const labels = Array.from(t.host.querySelectorAll('.tool-opt-l')).map((n) => n.textContent);
    expect(labels).toContain('Opening balance (optional)');
    expect(labels).toContain('Export mode');
    const mode = t.host.querySelector('#opt-mode') as HTMLSelectElement;
    expect(Array.from(mode.options).map((o) => `${o.value}=${o.textContent}`)).toEqual([
      'validated=Checked spreadsheet',
      'draft=Draft (not checked)',
    ]);
    expect(mode.value).toBe('validated');
  });

  it('passes draft mode through when asked for an unverified draft', async () => {
    const t = await siteTool('bank-statement-to-xlsx', 'Bank Statement to XLSX');
    const fin = finStub();
    t.w.PrismFinancial = fin.stub;
    await pressRun(t, [pdfStub()], { mode: 'draft' });

    expect(fin.calls[0][2]).toEqual({ openingBalance: undefined, mode: 'draft' });
  });

  it('runs portfolio statements through the bundle', async () => {
    const t = await siteTool('portfolio-statements', 'Portfolio Statements');
    const fin = finStub();
    t.w.PrismFinancial = fin.stub;
    const file = pdfStub('portfolio.pdf');
    await pressRun(t, [file]);

    expect(fin.calls.map((c) => c[0])).toEqual(['portfolioStatementsToXlsx']);
    expect(fin.calls[0][1]).toBe(file);
    expect(t.host.querySelector('.tool-result-dl')!.getAttribute('download')).toBe('portfolio-statement.xlsx');
  });

  it('says so on the result when the workbook is an unverified draft', async () => {
    const t = await siteTool('bank-statement-to-xlsx', 'Bank Statement to XLSX');
    const fin = finStub({
      bankStatementToXlsx: () =>
        Promise.resolve({
          blob: new Blob(['workbook']),
          filename: 'bank-statement.xlsx',
          review: { required: true, reasons: ['Rows do not reconcile', 'No opening balance found'] },
        }),
    });
    t.w.PrismFinancial = fin.stub;
    await pressRun(t, [pdfStub()], { mode: 'draft' });

    const out = t.host.querySelector('.tool-out')!.textContent ?? '';
    expect(out).toMatch(/Draft \(not checked\)\. .*Rows do not reconcile/);
    expect(out).toContain('No opening balance found');
    expect(t.host.querySelectorAll('.tool-result-dl')).toHaveLength(1);
  });

  it('offers no download when a validated export needs review', async () => {
    const t = await siteTool('bank-statement-to-xlsx', 'Bank Statement to XLSX');
    const reviewError = Object.assign(
      new Error('This statement needs review before a validated workbook can be exported.'),
      { name: 'ReviewRequiredError', reasons: ['Rows do not reconcile'] }
    );
    t.w.PrismFinancial = finStub({ bankStatementToXlsx: () => Promise.reject(reviewError) }).stub;
    await pressRun(t, [pdfStub()]);

    const out = t.host.querySelector('.tool-out')!;
    // The brief's plain warning is what a visitor reads; the technical reason list is not shown.
    expect(out.textContent).toContain('Some rows didn\'t add up, so we couldn\'t check this statement.');
    expect(out.textContent).toContain('Choose "Draft (not checked)" to download it anyway.');
    expect(out.querySelectorAll('.tool-result-dl')).toHaveLength(0);
  });

  it('injects the bundle once and reuses the promise', async () => {
    const t = await siteTool('pdf-to-excel', 'PDF to Excel');
    const input = t.host.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [pdfStub()], configurable: true });
    input.dispatchEvent(new t.w.Event('change'));
    const run = t.host.querySelector('.tool-run') as HTMLButtonElement;
    run.click();
    await settle(t.w, () => scripts(t) === 1);
    // Let the script report in WITHOUT defining the global, which fails the run and hands the button
    // back. A second run must reuse the cached load instead of fetching a 5 MB file again.
    t.w.document.querySelector('script[src*="financial-tools"]')!.dispatchEvent(new t.w.Event('load'));
    await settle(t.w, () => !(t.host.querySelector('.tool-run') as HTMLButtonElement).disabled);
    run.click();
    await new Promise((resolve) => t.w.setTimeout(resolve, 25));

    expect(scripts(t)).toBe(1);
    expect(t.text('.tool-error')).toContain('the financial bundle loaded without defining PrismFinancial');
  });

  it('names no retired app when a run fails', async () => {
    const t = await siteTool('bank-statement-to-xlsx', 'Bank Statement to XLSX');
    const fin = finStub({
      bankStatementToXlsx: () => Promise.reject(new Error('This PDF is a scan with no readable text layer.')),
    });
    t.w.PrismFinancial = fin.stub;
    await pressRun(t, [pdfStub()]);

    expect(t.text('.tool-error')).toContain('This PDF is a scan with no readable text layer.');
    expect(t.text('.tool-error')).not.toMatch(/app\b/i);
  });
});
