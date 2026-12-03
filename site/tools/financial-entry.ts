/**
 * Browser-facing entry points for the three financial jobs.
 *
 * Everything here runs on document content already in the page: no network, no account, no cloud AI.
 * Plan A / Task A2. The bundle in `site/assets/generated/financial-tools.js` (Task A3) exposes these
 * as `window.PrismFinancial`.
 */
import { processDocumentExcel } from '../../services/documentService';
import { getExcelBlob } from '../../services/excelService';
import { extractInvestmentStatement } from '../../services/investmentExtractService';
import { genericPdfToExcel } from '../../services/genericPdfToExcel';
import { pdfjsLib } from '../../services/pdfjsClient';
import { SITE_ROOT_GLOBAL } from '../../shared/ocr/assets';

export type BrowserFinancialResult = {
  blob: Blob;
  filename: string;
  review: { required: boolean; reasons: string[] };
};

export class ReviewRequiredError extends Error {
  reasons: string[];

  constructor(reasons: string[]) {
    super('This statement needs review before a validated workbook can be exported.');
    this.name = 'ReviewRequiredError';
    this.reasons = reasons;
  }
}

export class NoHoldingDataError extends Error {
  constructor() {
    super('No holdings or transactions were found in this statement.');
    this.name = 'NoHoldingDataError';
  }
}

export function assertBankExportable(
  metadata: { requiresReview: boolean; reviewReasons: string[] },
  mode: 'validated' | 'draft'
): void {
  if (mode === 'validated' && metadata.requiresReview) {
    throw new ReviewRequiredError(metadata.reviewReasons);
  }
}

export async function bankStatementToXlsx(
  file: File,
  options: { openingBalance?: string; mode: 'validated' | 'draft' }
): Promise<BrowserFinancialResult> {
  const result = await processDocumentExcel(file, {
    openingBalance: options.openingBalance,
    allowAIFallback: false,
  });
  const metadata = result.metadata;
  assertBankExportable(
    { requiresReview: Boolean(metadata.requiresReview), reviewReasons: metadata.reviewReasons ?? [] },
    options.mode
  );
  const blob = await getExcelBlob(
    result.rows,
    options.mode === 'draft' ? { ...metadata, exportMode: 'draft' as const } : metadata
  );
  return {
    blob,
    filename: 'bank-statement.xlsx',
    review: {
      required: Boolean(metadata.requiresReview),
      reasons: metadata.reviewReasons ?? [],
    },
  };
}

function isPortfolioHoldingRow(holding: {
  units: number | null;
  unitPrice: number | null;
  marketValue: number | null;
  portfolioPercentage?: number | null;
}): boolean {
  if (holding.marketValue == null || holding.marketValue <= 0) return false;
  if (holding.portfolioPercentage != null) return true;
  if (holding.units == null || holding.unitPrice == null) return false;
  const product = holding.units * holding.unitPrice;
  return Math.abs(product - holding.marketValue) <= Math.abs(holding.marketValue) * 0.01;
}

export async function portfolioStatementsToXlsx(file: File): Promise<BrowserFinancialResult> {
  const result = await extractInvestmentStatement(file);
  if (!result.holdings.some(isPortfolioHoldingRow)) {
    throw new NoHoldingDataError();
  }
  const blob = await getExcelBlob(result.rows, result.metadata);
  const metadata = result.metadata as { requiresReview?: boolean; reviewReasons?: string[] };
  return {
    blob,
    filename: 'portfolio-statement.xlsx',
    review: {
      required: Boolean(metadata.requiresReview),
      reasons: metadata.reviewReasons ?? [],
    },
  };
}

export async function genericPdfToXlsx(file: File): Promise<BrowserFinancialResult> {
  const result = await genericPdfToExcel(file);
  return { blob: result.blob, filename: 'pdf-to-excel.xlsx', review: { required: false, reasons: [] } };
}

/**
 * Site root, taken from the bundle's own URL (`<root>assets/generated/financial-tools.js`) so the
 * path works the same at the site root and under `/features/`. A module import in a test harness has
 * no `currentScript`, and `/` is where the repo serves the site from anyway.
 */
function siteRoot(): string {
  const src = typeof document === 'object' ? (document.currentScript as HTMLScriptElement | null)?.src : undefined;
  return src ? new URL('../../', src).pathname : '/';
}

if (typeof window !== 'undefined') {
  const root = siteRoot();
  (globalThis as any)[SITE_ROOT_GLOBAL] = root;
  // The bundle stubs pdf.js's worker imports, so it has to be pointed at the vendored file here.
  pdfjsLib.GlobalWorkerOptions.workerSrc = `${root}assets/vendor/pdf/pdf.worker.min.mjs`;
  (window as any).PrismFinancial = { bankStatementToXlsx, portfolioStatementsToXlsx, genericPdfToXlsx };
}
