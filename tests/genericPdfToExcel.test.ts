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

const ocrWordsMock = vi.hoisted(() => vi.fn(async (..._args: any[]) => [] as any[]));
vi.mock('../services/ocrService', () => ({ ocrPdfToWordItems: ocrWordsMock }));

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
      'This PDF has no readable text, even after local OCR. If it is password-protected, unlock it first with its password.'
    );
  });

  it('makes no network call', async () => {
    const file = await pdfWith([[{ text: 'row', x: 50, y: 700 }]]);
    await genericPdfToExcel(file);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  async function drawPdf(draw: (page: any, font: any) => void): Promise<File> {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([612, 792]);
    draw(page, font);
    const bytes = await doc.save();
    return new File([bytes as unknown as BlobPart], 'custom.pdf', { type: 'application/pdf' });
  }

  it('keeps values in their columns when another column is empty', async () => {
    const file = await drawPdf((page, font) => {
      page.drawText('Item', { x: 50, y: 700, size: 11, font });
      page.drawText('Debit', { x: 250, y: 700, size: 11, font });
      page.drawText('Credit', { x: 360, y: 700, size: 11, font });
      page.drawText('Balance', { x: 470, y: 700, size: 11, font });
      page.drawText('Alpha', { x: 50, y: 660, size: 11, font });
      page.drawText('10.00', { x: 250, y: 660, size: 11, font });
      page.drawText('90.00', { x: 470, y: 660, size: 11, font });
      page.drawText('Beta', { x: 50, y: 620, size: 11, font });
      page.drawText('20.00', { x: 360, y: 620, size: 11, font });
      page.drawText('110.00', { x: 470, y: 620, size: 11, font });
    });

    const result = await genericPdfToExcel(file);
    const wb = await loadWorkbook(result.blob);
    const ws = wb.worksheets[0];
    const cell = (row: number, col: number) => ws.getRow(row).getCell(col).value ?? '';

    expect([cell(1, 1), cell(1, 2), cell(1, 3), cell(1, 4)]).toEqual(['Item', 'Debit', 'Credit', 'Balance']);
    expect([cell(2, 1), cell(2, 2), cell(2, 3), cell(2, 4)]).toEqual(['Alpha', 10, '', 90]);
    expect([cell(3, 1), cell(3, 2), cell(3, 3), cell(3, 4)]).toEqual(['Beta', '', 20, 110]);
    expect(typeof cell(2, 2)).toBe('number');
  });

  it('joins word fragments on the same line into one cell', async () => {
    const file = await drawPdf((page, font) => {
      const helloWidth = font.widthOfTextAtSize('Hello', 11);
      page.drawText('Hello', { x: 50, y: 700, size: 11, font });
      page.drawText('World', { x: 50 + helloWidth + 2.2, y: 700, size: 11, font });
      const payWidth = font.widthOfTextAtSize('Pay', 11);
      page.drawText('Pay', { x: 50, y: 660, size: 11, font });
      page.drawText('Pal', { x: 50 + payWidth, y: 660, size: 11, font });
    });

    const result = await genericPdfToExcel(file);
    const wb = await loadWorkbook(result.blob);
    const ws = wb.worksheets[0];
    expect(String(ws.getRow(1).getCell(1).value)).toBe('Hello World');
    expect(String(ws.getRow(2).getCell(1).value)).toBe('PayPal');
  });

  it('folds a wrapped narrative line into the table row above it', async () => {
    const file = await drawPdf((page, font) => {
      page.drawText('Date', { x: 50, y: 700, size: 10, font });
      page.drawText('Description', { x: 140, y: 700, size: 10, font });
      page.drawText('Amount', { x: 420, y: 700, size: 10, font });
      page.drawText('Balance', { x: 500, y: 700, size: 10, font });
      page.drawText('01 Jan', { x: 50, y: 670, size: 10, font });
      page.drawText('Alice', { x: 140, y: 670, size: 10, font });
      page.drawText('10.00', { x: 420, y: 670, size: 10, font });
      page.drawText('90.00', { x: 500, y: 670, size: 10, font });
      page.drawText('Transfer from', { x: 140, y: 662, size: 10, font });
      page.drawText('02 Jan', { x: 50, y: 640, size: 10, font });
      page.drawText('Bob', { x: 140, y: 640, size: 10, font });
      page.drawText('5.00', { x: 420, y: 640, size: 10, font });
      page.drawText('95.00', { x: 500, y: 640, size: 10, font });
    });

    const result = await genericPdfToExcel(file);
    const wb = await loadWorkbook(result.blob);
    const ws = wb.worksheets[0];
    const cell = (row: number, col: number) => ws.getRow(row).getCell(col).value ?? '';
    expect(ws.rowCount).toBe(3);
    expect([cell(2, 1), cell(2, 2), cell(2, 3), cell(2, 4)]).toEqual(['01 Jan', 'Alice Transfer from', 10, 90]);
    expect([cell(3, 1), cell(3, 2), cell(3, 3), cell(3, 4)]).toEqual(['02 Jan', 'Bob', 5, 95]);
  });

  it('keeps close-set cover and address lines as separate rows', async () => {
    const file = await drawPdf((page, font) => {
      page.drawText('Name', { x: 50, y: 700, size: 11, font });
      page.drawText('Alice', { x: 300, y: 700, size: 11, font });
      page.drawText('Trading as Alice', { x: 50, y: 689, size: 11, font });
      page.drawText('Period', { x: 50, y: 670, size: 11, font });
      page.drawText('01 Jan - 31 Jan', { x: 300, y: 670, size: 11, font });
    });

    const result = await genericPdfToExcel(file);
    const wb = await loadWorkbook(result.blob);
    const ws = wb.worksheets[0];
    const cell = (row: number, col: number) => String(ws.getRow(row).getCell(col).value ?? '');
    expect(ws.rowCount).toBe(3);
    expect([cell(1, 1), cell(1, 2)]).toEqual(['Name', 'Alice']);
    expect(cell(2, 1)).toBe('Trading as Alice');
    expect([cell(3, 1), cell(3, 2)]).toEqual(['Period', '01 Jan - 31 Jan']);
  });

  it('merges wrapped multi-line header cells into one header row', async () => {
    const file = await drawPdf((page, font) => {
      page.drawText('Post', { x: 50, y: 700, size: 10, font });
      page.drawText('Trans.', { x: 160, y: 700, size: 10, font });
      page.drawText('Description', { x: 300, y: 700, size: 10, font });
      page.drawText('Amount', { x: 480, y: 700, size: 10, font });
      page.drawText('Date', { x: 50, y: 692, size: 10, font });
      page.drawText('Date', { x: 160, y: 692, size: 10, font });
      page.drawText('01/02/26', { x: 50, y: 660, size: 10, font });
      page.drawText('02/02/26', { x: 160, y: 660, size: 10, font });
      page.drawText('Coffee', { x: 300, y: 660, size: 10, font });
      page.drawText('10.00', { x: 480, y: 660, size: 10, font });
    });

    const result = await genericPdfToExcel(file);
    const wb = await loadWorkbook(result.blob);
    const ws = wb.worksheets[0];
    const cell = (row: number, col: number) => ws.getRow(row).getCell(col).value ?? '';
    expect(ws.rowCount).toBe(2);
    expect([cell(1, 1), cell(1, 2), cell(1, 3), cell(1, 4)]).toEqual([
      'Post Date', 'Trans. Date', 'Description', 'Amount',
    ]);
    expect([cell(2, 1), cell(2, 2), cell(2, 3), cell(2, 4)]).toEqual(['01/02/26', '02/02/26', 'Coffee', 10]);
  });

  it('writes clean numbers as numeric cells and leaves codes and formula-like text as text', async () => {
    const file = await drawPdf((page, font) => {
      page.drawText('Code', { x: 50, y: 700, size: 10, font });
      page.drawText('Amount', { x: 300, y: 700, size: 10, font });
      page.drawText('00457', { x: 50, y: 660, size: 10, font });
      page.drawText('-901.09', { x: 300, y: 660, size: 10, font });
      page.drawText('=1+1', { x: 50, y: 620, size: 10, font });
      page.drawText('+2 117.00', { x: 300, y: 620, size: 10, font });
    });

    const result = await genericPdfToExcel(file);
    const wb = await loadWorkbook(result.blob);
    const ws = wb.worksheets[0];
    const cell = (row: number, col: number) => ws.getRow(row).getCell(col).value;
    expect(cell(2, 1)).toBe('00457');
    expect(cell(2, 2)).toBe(-901.09);
    expect(cell(3, 1)).toBe("'=1+1");
    expect(cell(3, 2)).toBe(2117);
  });

  it('uses local OCR words on image-only pages and folds them into the table grid', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    const bytes = await doc.save();
    const file = new File([bytes as unknown as BlobPart], 'scan.pdf', { type: 'application/pdf' });
    ocrWordsMock.mockResolvedValueOnce([
      { str: 'Date', x: 40, y: 40, width: 25, height: 9, page: 1 },
      { str: 'Description', x: 120, y: 40, width: 60, height: 9, page: 1 },
      { str: 'Amount', x: 330, y: 40, width: 35, height: 9, page: 1 },
      { str: '01', x: 40, y: 60, width: 10, height: 9, page: 1 },
      { str: 'Feb', x: 52, y: 60, width: 14, height: 9, page: 1 },
      { str: 'Coffee', x: 120, y: 60, width: 28, height: 9, page: 1 },
      { str: '10.00', x: 330, y: 60, width: 20, height: 9, page: 1 },
      { str: '02', x: 40, y: 80, width: 10, height: 9, page: 1 },
      { str: 'Feb', x: 52, y: 80, width: 14, height: 9, page: 1 },
      { str: 'Tea', x: 120, y: 80, width: 16, height: 9, page: 1 },
      { str: '5.00', x: 330, y: 80, width: 16, height: 9, page: 1 },
    ]);

    const result = await genericPdfToExcel(file);
    expect(ocrWordsMock).toHaveBeenCalledWith(file, { pages: [1] });
    const wb = await loadWorkbook(result.blob);
    const ws = wb.worksheets[0];
    const cell = (row: number, col: number) => ws.getRow(row).getCell(col).value ?? '';
    expect([cell(1, 1), cell(1, 2), cell(1, 3)]).toEqual(['Date', 'Description', 'Amount']);
    expect([cell(2, 1), cell(2, 2), cell(2, 3)]).toEqual(['01 Feb', 'Coffee', 10]);
    expect([cell(3, 1), cell(3, 2), cell(3, 3)]).toEqual(['02 Feb', 'Tea', 5]);
  });
});
