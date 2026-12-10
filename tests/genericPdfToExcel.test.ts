/**
 * Plan A / Task A1 — the shared, generic text-layer PDF-to-Excel extractor.
 *
 * This is the converter behind the advertised "PDF to Excel" tool: it reads whatever table-shaped
 * text a PDF carries and writes one worksheet per page. It is deliberately not the bank-statement
 * engine, and it must not reach the network: nothing here may send document content anywhere.
 */
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import ExcelJS from 'exceljs';
import { genericPdfToExcel, NoPdfTextError } from '../services/genericPdfToExcel';

vi.stubGlobal(
  'fetch',
  vi.fn(() => {
    throw new Error('network used');
  })
);

type Placed = { text: string; x: number; y: number };

async function pdfWith(pages: Placed[][], name = 'sample.pdf'): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const items of pages) {
    const page = doc.addPage([612, 792]);
    for (const item of items) {
      page.drawText(item.text, { x: item.x, y: item.y, size: 11, font });
    }
  }
  const bytes = await doc.save();
  return new File([bytes as unknown as BlobPart], name, { type: 'application/pdf' });
}

async function loadWorkbook(blob: Blob): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  return wb;
}

function nonEmptyCells(ws: ExcelJS.Worksheet): number {
  let n = 0;
  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (String(cell.value ?? '').trim() !== '') n++;
    });
  });
  return n;
}

describe('genericPdfToExcel', () => {
  it('converts each page to its own sheet', async () => {
    const file = await pdfWith([
      [
        { text: 'A1', x: 50, y: 700 },
        { text: 'B1', x: 300, y: 700 },
      ],
      [
        { text: 'A2', x: 50, y: 650 },
        { text: 'B2', x: 300, y: 650 },
      ],
    ]);

    const result = await genericPdfToExcel(file);
    expect(result.metadata.pageCount).toBe(2);

    const wb = await loadWorkbook(result.blob);
    expect(wb.worksheets.map((ws) => ws.name)).toEqual(['Page 1', 'Page 2']);
    expect(nonEmptyCells(wb.worksheets[0])).toBe(2);
    expect(nonEmptyCells(wb.worksheets[1])).toBe(2);
  });

  it('keeps rows top-to-bottom and cells left-to-right', async () => {
    const file = await pdfWith([
      [
        { text: 'first', x: 50, y: 700 },
        { text: 'firstRight', x: 300, y: 700 },
        { text: 'second', x: 50, y: 600 },
      ],
    ]);

    const result = await genericPdfToExcel(file);
    const wb = await loadWorkbook(result.blob);
    const ws = wb.worksheets[0];
    expect(String(ws.getRow(1).getCell(1).value)).toBe('first');
    expect(String(ws.getRow(1).getCell(2).value)).toBe('firstRight');
    expect(String(ws.getRow(2).getCell(1).value)).toBe('second');
  });

  it('scrubs formulas', async () => {
    const file = await pdfWith([[{ text: '=SUM(A1)', x: 50, y: 700 }]]);

    const result = await genericPdfToExcel(file);
    const wb = await loadWorkbook(result.blob);
    const value = wb.worksheets[0].getRow(1).getCell(1).value;
    expect(value).toBe("'=SUM(A1)");
  });

  it('throws NoPdfTextError on a blank page', async () => {
    const file = await pdfWith([[{ text: '', x: 50, y: 700 }]]);

    await expect(genericPdfToExcel(file)).rejects.toThrow(NoPdfTextError);
    await expect(genericPdfToExcel(file)).rejects.toThrow(
      'This PDF has no text layer. Run OCR to Searchable PDF first, then convert it.'
    );
  });

  it('makes no network call', async () => {
    const file = await pdfWith([[{ text: 'row', x: 50, y: 700 }]]);
    await genericPdfToExcel(file);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
