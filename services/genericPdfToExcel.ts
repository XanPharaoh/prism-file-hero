import { Workbook } from 'exceljs';
import { withReadDocument } from './pdf/intake';

/**
 * Generic, local-only PDF to Excel.
 *
 * Reads whatever text a PDF already carries, rebuilds visual lines and cells from the text-item
 * geometry, snaps each table row onto a detected column grid (so an empty cell leaves its column
 * blank instead of shifting later values left), and writes one worksheet per page. Image-only pages
 * fall back to the vendored local OCR model first. This is the converter the "PDF to Excel" tool
 * advertises; the bank-statement engine in `documentService` is a different, statement-aware job
 * with its own page.
 *
 * No network access: text-layer text is parsed locally and OCR runs against same-origin assets.
 */

export interface GenericPdfToExcelResult {
  blob: Blob;
  rows: Record<string, string>[];
  metadata: { pageCount: number; rowCount: number };
}

export class NoPdfTextError extends Error {
  constructor() {
    super('This PDF has no readable text, even after local OCR. If it is password-protected, unlock it first with its password.');
    this.name = 'NoPdfTextError';
  }
}

/** Same rule as `safeCell` in excelService: a leading `=`, `+`, `-` or `@` must not become a formula. */
function scrubFormula(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

type Fragment = { text: string; x: number; x1: number; y: number; size: number };
type Cell = Fragment;
type Line = { y: number; cells: Cell[] };
type Band = { x0: number; x1: number; support: number };

function itemSize(item: any): number {
  const t = item.transform as number[] | undefined;
  if (Array.isArray(t)) {
    const vertical = Math.abs(t[3] ?? 0);
    if (vertical > 0) return vertical;
    const horizontal = Math.abs(t[0] ?? 0);
    if (horizontal > 0) return horizontal;
  }
  const h = Number(item.height);
  return h > 0 ? h : 10;
}

function itemWidth(item: any, text: string, size: number): number {
  const w = Number(item.width);
  if (Number.isFinite(w) && w > 0) return w;
  return Math.max(size * 0.5, text.length * size * 0.5);
}

/** Merge fragments that sit on the same visual line and are separated only by word spacing. */
function mergeFragments(fragments: Fragment[], gapRatio: number): Cell[] {
  const cells: Cell[] = [];
  for (const fragment of fragments) {
    const prev = cells[cells.length - 1];
    if (prev) {
      const gap = fragment.x - prev.x1;
      const fontSize = Math.min(prev.size, fragment.size) || 10;
      const mergeGap = Math.max(1.5, gapRatio * fontSize);
      if (gap <= mergeGap) {
        const needsSpace = gap > fontSize * 0.18 && !/\s$/.test(prev.text) && !/^\s/.test(fragment.text);
        prev.text = `${prev.text}${needsSpace ? ' ' : ''}${fragment.text}`;
        prev.x1 = Math.max(prev.x1, fragment.x1);
        prev.size = Math.max(prev.size, fragment.size);
        continue;
      }
    }
    cells.push({ ...fragment });
  }
  return cells
    .map((cell) => ({ ...cell, text: cell.text.replace(/\s+/g, ' ').trim() }))
    .filter((cell) => cell.text !== '');
}

function fragmentsFromTextItems(items: any[], pageHeight: number): Fragment[] {
  const fragments: Fragment[] = [];
  for (const item of items) {
    const text = 'str' in item ? String(item.str ?? '') : '';
    if (text.trim() === '') continue;
    const transform = item.transform as number[] | undefined;
    if (!Array.isArray(transform)) continue;
    const size = itemSize(item);
    const x = transform[4];
    const y = pageHeight - transform[5];
    const x1 = x + itemWidth(item, text, size);
    fragments.push({ text, x, x1, y, size });
  }
  return fragments;
}

function fragmentsFromOcrWords(
  words: Array<{ str: string; x: number; y: number; width: number; height: number }>
): Fragment[] {
  const fragments: Fragment[] = [];
  for (const word of words) {
    const text = word.str.trim();
    if (!text) continue;
    const size = Math.max(6, word.height || 10);
    const width = word.width > 0 ? word.width : Math.max(size * 0.5, text.length * size * 0.5);
    fragments.push({ text, x: word.x, x1: word.x + width, y: word.y, size });
  }
  return fragments;
}

function buildLines(input: Fragment[], gapRatio = 0.35): Line[] {
  const fragments = [...input].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Line[] = [];
  let bucket: Fragment[] = [];
  let anchorY = 0;
  let anchorSize = 10;

  const flush = () => {
    if (!bucket.length) return;
    bucket.sort((a, b) => a.x - b.x);
    lines.push({ y: bucket[0].y, cells: mergeFragments(bucket, gapRatio) });
    bucket = [];
  };

  for (const fragment of fragments) {
    if (!bucket.length) {
      bucket = [fragment];
      anchorY = fragment.y;
      anchorSize = fragment.size;
      continue;
    }
    const tolerance = Math.max(2.2, Math.min(6, 0.35 * Math.max(anchorSize, fragment.size)));
    if (Math.abs(fragment.y - anchorY) <= tolerance) {
      bucket.push(fragment);
      anchorSize = Math.max(anchorSize, fragment.size);
    } else {
      flush();
      bucket = [fragment];
      anchorY = fragment.y;
      anchorSize = fragment.size;
    }
  }
  flush();
  return lines;
}

/**
 * Detect column bands from the densest lines on the page. Neighbouring cells in a real column
 * share a left or right edge, so their union stays connected; whitespace between columns splits
 * the union into disjoint bands.
 */
function detectGrid(lines: Line[]): { bands: Band[]; minY: number; maxY: number; medianGap: number } | null {
  if (!lines.length) return null;
  const maxCells = Math.max(...lines.map((line) => line.cells.length));
  if (maxCells < 2) return null;
  const denseThreshold = maxCells >= 3 ? maxCells - 1 : 2;
  const dense = lines.filter((line) => line.cells.length >= denseThreshold);
  if (!dense.length) return null;

  const denseYs = [...new Set(dense.map((line) => line.y))].sort((a, b) => a - b);
  const minY = denseYs[0];
  const maxY = denseYs[denseYs.length - 1];
  const intervals = dense
    .flatMap((line) => line.cells.map((cell) => ({ x0: cell.x, x1: cell.x1 })))
    .sort((a, b) => a.x0 - b.x0 || a.x1 - b.x1);
  const sizes = dense.flatMap((line) => line.cells.map((cell) => cell.size)).sort((a, b) => a - b);
  const medianSize = sizes[Math.floor(sizes.length / 2)] || 9;
  const mergeGap = Math.max(1.5, Math.min(4, medianSize * 0.25));

  const bands: Band[] = [];
  for (const interval of intervals) {
    const last = bands[bands.length - 1];
    if (last && interval.x0 <= last.x1 + mergeGap) {
      last.x1 = Math.max(last.x1, interval.x1);
    } else {
      bands.push({ ...interval, support: 0 });
    }
  }
  // If the widest rows clearly have more cells than the grid found, the page has no reliable
  // column structure (e.g. loosely spaced OCR text); keep each line's own cells instead of
  // collapsing several of them into one column.
  if (bands.length < Math.max(2, maxCells - 1)) return null;

  const supportingLines = bands.map(() => new Set<number>());
  lines.forEach((line, lineIndex) => {
    for (const cell of line.cells) {
      for (let i = 0; i < bands.length; i++) {
        const overlap = Math.min(cell.x1, bands[i].x1) - Math.max(cell.x, bands[i].x0);
        if (overlap > 0) supportingLines[i].add(lineIndex);
      }
    }
  });
  bands.forEach((band, i) => {
    band.support = supportingLines[i].size;
  });

  const gaps = denseYs.slice(1).map((y, i) => y - denseYs[i]).filter((gap) => gap > 0).sort((a, b) => a - b);
  const medianGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : Infinity;

  return { bands, minY, maxY, medianGap };
}

function pickBand(cell: Cell, bands: Band[], occupied?: Set<number>): number {
  const all = bands.map((band, index) => ({ band, index }));
  const supported = all.filter((entry) => entry.band.support >= 2);
  let candidates = supported.length ? supported : all;
  if (occupied && occupied.size) {
    const freeSupported = candidates.filter((entry) => !occupied.has(entry.index));
    if (freeSupported.length) {
      candidates = freeSupported;
    } else {
      const freeAll = all.filter((entry) => !occupied.has(entry.index));
      if (freeAll.length) candidates = freeAll;
    }
  }

  let best = candidates[0].index;
  let bestOverlap = 0;
  for (const { band, index } of candidates) {
    const overlap = Math.min(cell.x1, band.x1) - Math.max(cell.x, band.x0);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      best = index;
    }
  }
  if (bestOverlap > 0) return best;

  let bestDistance = Infinity;
  for (const { band, index } of candidates) {
    const distance =
      cell.x1 < band.x0 ? band.x0 - cell.x1 : cell.x > band.x1 ? cell.x - band.x1 : 0;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

function snapLine(line: Line, bands: Band[]): string[] {
  const row: string[] = new Array(bands.length).fill('');
  const used = new Set<number>();
  for (const cell of line.cells) {
    const index = pickBand(cell, bands, used);
    used.add(index);
    row[index] = row[index] ? `${row[index]} ${cell.text}` : cell.text;
  }
  return row;
}

/**
 * Lines outside the table body only snap to the grid when every cell lands cleanly inside its own
 * column; misaligned key/value headers stay packed left rather than being scattered.
 */
function snapCleanOutsideLine(line: Line, bands: Band[]): string[] | null {
  if (line.cells.length < 2) return null;
  const used = new Set<number>();
  const placements: Array<{ index: number; text: string }> = [];
  for (const cell of line.cells) {
    const index = pickBand(cell, bands);
    const band = bands[index];
    const overlap = Math.min(cell.x1, band.x1) - Math.max(cell.x, band.x0);
    const ratio = overlap / Math.max(1, cell.x1 - cell.x);
    if (ratio < 0.5 || used.has(index)) return null;
    used.add(index);
    placements.push({ index, text: cell.text });
  }
  const row: string[] = new Array(bands.length).fill('');
  for (const placement of placements) row[placement.index] = placement.text;
  return row;
}

const STANDALONE_VALUE_RE = /^(?:[-–—]|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|[-+]?[R$£€]?\s*\d[\d,.\s]*%?)$/;
const CONTINUATION_REJECT_RE = /^(?:The Standard Bank|We subscribe|Please verify|VAT Reg)/i;

function pageRows(lines: Line[]): string[][] {
  const grid = detectGrid(lines);
  if (!grid) return lines.map((line) => line.cells.map((cell) => cell.text));

  const rows: string[][] = [];
  let lastTable: { row: string[]; y: number } | null = null;
  const continuationGap = Math.min(grid.medianGap * 0.7, 14);

  const appendContinuation = (snapped: string[]): boolean => {
    if (!lastTable) return false;
    // Only a multi-column table row can own a wrapped narrative; close-set cover/address lines
    // (a key/value row with one or two cells) stay as separate rows.
    if (lastTable.row.filter((value) => value !== '').length < 3) return false;
    const filled = snapped
      .map((text, index) => ({ text, index }))
      .filter((entry) => entry.text !== '');
    if (!filled.length || filled.length > 2) return false;
    if (new Set(filled.map((entry) => entry.index)).size !== filled.length) return false;
    if (!filled.every((entry) => lastTable!.row[entry.index])) return false;
    if (filled.some((entry) => STANDALONE_VALUE_RE.test(entry.text) || CONTINUATION_REJECT_RE.test(entry.text))) {
      return false;
    }
    if (filled.length > 1) {
      // Multi-cell continuations are for wrapped header rows (e.g. Post/Date, Bank/Charges), not
      // data rows that happen to sit close under another data row.
      if (lastTable.row.some((value) => value !== '' && STANDALONE_VALUE_RE.test(value))) return false;
    }
    for (const entry of filled) {
      lastTable.row[entry.index] = `${lastTable.row[entry.index]} ${entry.text}`.replace(/\s+/g, ' ').trim();
    }
    return true;
  };

  for (const line of lines) {
    const insideTable = line.y >= grid.minY - 1 && line.y <= grid.maxY + 1;
    if (!insideTable) {
      // A wrapped narrative can also sit just under the table's last row, before the footer.
      if (lastTable && line.y > grid.maxY + 1 && line.y - lastTable.y <= continuationGap) {
        if (appendContinuation(snapLine(line, grid.bands))) {
          lastTable!.y = line.y;
          continue;
        }
      }
      const clean = snapCleanOutsideLine(line, grid.bands);
      rows.push(clean ?? line.cells.map((cell) => cell.text));
      lastTable = null;
      continue;
    }

    const snapped = snapLine(line, grid.bands);
    // A wrapped narrative sits close under its table row and fills only its own cell; append it
    // instead of emitting a second, mostly-empty row.
    if (lastTable && line.y - lastTable.y <= continuationGap && appendContinuation(snapped)) {
      lastTable.y = line.y;
      continue;
    }

    rows.push(snapped);
    lastTable = { row: snapped, y: line.y };
  }

  return rows;
}

function parseNumericCell(raw: string): { value: number; numFmt: string } | null {
  let text = raw.trim();
  if (!text || text.length > 24) return null;
  text = text.replace(/^R\s*/i, '');
  let negative = false;
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  } else if (text.startsWith('+')) {
    text = text.slice(1);
  } else if (text.endsWith('-')) {
    negative = true;
    text = text.slice(0, -1);
  } else if (text.startsWith('(') && text.endsWith(')')) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (!/^(?:\d{1,3}(?:[ ,]\d{3})+|\d+)(?:\.\d{1,4})?$/.test(text)) return null;
  if (/^0\d/.test(text)) return null;
  const digits = text.replace(/[ ,]/g, '');
  const value = Number(digits) * (negative ? -1 : 1);
  if (!Number.isFinite(value) || Math.abs(value) > 1e12) return null;
  const decimals = digits.includes('.') ? digits.split('.')[1].length : 0;
  const numFmt = decimals > 0 ? `#,##0.${'0'.repeat(decimals)}` : '#,##0';
  return { value, numFmt };
}

export async function genericPdfToExcel(file: File): Promise<GenericPdfToExcelResult> {
  const { pages, pageCount } = await withReadDocument(
    await file.arrayBuffer(),
    { operation: 'PDF to Excel' },
    async ({ pdf }) => {
      const pageCount = pdf.numPages;
      const pages: Fragment[][] = [];
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1, rotation: page.rotate });
        const content = await page.getTextContent();
        pages.push(fragmentsFromTextItems(content.items as any[], viewport.height));
      }
      return { pages, pageCount };
    }
  );

  const imageOnlyPages = pages
    .map((fragments, index) => (fragments.length === 0 ? index + 1 : 0))
    .filter((pageNumber) => pageNumber > 0);
  const ocrPages = new Set<number>();
  if (imageOnlyPages.length) {
    try {
      const { ocrPdfToWordItems } = await import('./ocrService');
      const words = await ocrPdfToWordItems(file, { pages: imageOnlyPages });
      const byPage = new Map<number, typeof words>();
      for (const word of words) {
        const list = byPage.get(word.page) ?? [];
        list.push(word);
        byPage.set(word.page, list);
      }
      for (const pageNumber of imageOnlyPages) {
        const pageWords = byPage.get(pageNumber) ?? [];
        if (pageWords.length) {
          pages[pageNumber - 1] = fragmentsFromOcrWords(pageWords);
          ocrPages.add(pageNumber);
        }
      }
    } catch (error) {
      // OCR is a best-effort fallback; without a canvas/Tesseract the page stays empty and the
      // caller receives the no-readable-text error below.
      console.warn('[PDF to Excel] Local OCR fallback failed:', error);
    }
  }

  const sheets = pages.map((fragments, index) => ({
    name: `Page ${index + 1}`,
    rows: fragments.length ? pageRows(buildLines(fragments, ocrPages.has(index + 1) ? 0.75 : 0.35)) : [],
  }));
  const allRows = sheets.flatMap((sheet) => sheet.rows);
  if (allRows.length === 0) throw new NoPdfTextError();

  const width = Math.max(...allRows.map((row) => row.length));
  const rows = allRows.map((row) => {
    const record: Record<string, string> = {};
    for (let i = 0; i < width; i++) {
      const value = row[i] ?? '';
      record[`Column ${i + 1}`] = value === '' ? '' : scrubFormula(value);
    }
    return record;
  });

  const wb = new Workbook();
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(sheet.name);
    const widths: number[] = [];
    for (const row of sheet.rows) {
      const excelRow = ws.addRow([]);
      row.forEach((raw, index) => {
        const cell = excelRow.getCell(index + 1);
        const numeric = parseNumericCell(raw);
        if (numeric) {
          cell.value = numeric.value;
          cell.numFmt = numeric.numFmt;
        } else if (raw !== '') {
          cell.value = scrubFormula(raw);
        }
        widths[index] = Math.max(widths[index] ?? 0, raw.length);
      });
    }
    widths.forEach((length, index) => {
      ws.getColumn(index + 1).width = Math.min(60, Math.max(8, length + 2));
    });
  }
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  return { blob, rows, metadata: { pageCount, rowCount: rows.length } };
}
