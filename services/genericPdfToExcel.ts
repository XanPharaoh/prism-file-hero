import { Workbook } from 'exceljs';
import { withReadDocument } from './pdf/intake';

/**
 * Generic, local-only PDF to Excel.
 *
 * Reads whatever text a PDF already carries, groups the fragments into a geometric grid, and writes
 * one worksheet per page. This is the converter the "PDF to Excel" tool advertises; the bank-statement
 * engine in `documentService` is a different, statement-aware job with its own page.
 *
 * No network access: a text-based PDF is parsed here or not at all.
 */

export interface GenericPdfToExcelResult {
  blob: Blob;
  rows: Record<string, string>[];
  metadata: { pageCount: number; rowCount: number };
}

export class NoPdfTextError extends Error {
  constructor() {
    super('This PDF has no text layer. Run OCR to Searchable PDF first, then convert it.');
    this.name = 'NoPdfTextError';
  }
}

/** Same rule as `safeCell` in excelService: a leading `=`, `+`, `-` or `@` must not become a formula. */
function scrubFormula(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

type Cell = { text: string; x: number; rowKey: number };

/** Items whose baselines fall within 2px of each other are treated as one row. */
function toRows(cells: Cell[]): string[][] {
  const byRow = new Map<number, Cell[]>();
  for (const cell of cells) {
    const bucket = byRow.get(cell.rowKey);
    if (bucket) bucket.push(cell);
    else byRow.set(cell.rowKey, [cell]);
  }
  return [...byRow.keys()]
    .sort((a, b) => a - b)
    .map((key) =>
      byRow
        .get(key)!
        .sort((a, b) => a.x - b.x)
        .map((cell) => scrubFormula(cell.text))
    );
}

export async function genericPdfToExcel(file: File): Promise<GenericPdfToExcelResult> {
  const sheets: { name: string; rows: string[][] }[] = [];

  const pageCount = await withReadDocument(
    await file.arrayBuffer(),
    { operation: 'PDF to Excel' },
    async ({ pdf }) => {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1, rotation: page.rotate });
        const content = await page.getTextContent();
        const cells: Cell[] = [];
        for (const item of content.items) {
          const text = 'str' in item ? String(item.str) : '';
          if (text.trim() === '') continue;
          const transform = (item as any).transform as number[];
          // PDF y grows upward; the worksheet reads top to bottom.
          cells.push({ text, x: transform[4], rowKey: Math.round((viewport.height - transform[5]) / 2) * 2 });
        }
        sheets.push({ name: `Page ${pageNumber}`, rows: toRows(cells) });
      }
      return pdf.numPages;
    }
  );

  const allRows = sheets.flatMap((sheet) => sheet.rows);
  if (allRows.length === 0) throw new NoPdfTextError();

  const width = Math.max(...allRows.map((row) => row.length));
  const rows = allRows.map((row) => {
    const record: Record<string, string> = {};
    for (let i = 0; i < width; i++) record[`Column ${i + 1}`] = row[i] ?? '';
    return record;
  });

  const wb = new Workbook();
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(sheet.name);
    for (const row of sheet.rows) ws.addRow(row);
  }
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  return { blob, rows, metadata: { pageCount, rowCount: rows.length } };
}
