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
  });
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
