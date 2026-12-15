import { Workbook } from 'exceljs';
import { withReadDocument } from './pdf/intake';

/**
 * Generic, local-only PDF to Excel.
 *
 * Reads whatever text a PDF already carries, rebuilds visual lines and cells from the text-item
 * geometry, snaps each table row onto a detected column grid (so an empty cell leaves its column
 * blank instead of shifting later values left), and writes one worksheet per page. This is the
 * converter the "PDF to Excel" tool advertises; the bank-statement engine in `documentService` is a
 * different, statement-aware job with its own page.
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
function mergeFragments(fragments: Fragment[]): Cell[] {
  const cells: Cell[] = [];
  for (const fragment of fragments) {
    const prev = cells[cells.length - 1];
    if (prev) {
      const gap = fragment.x - prev.x1;
      const fontSize = Math.min(prev.size, fragment.size) || 10;
      const mergeGap = Math.max(1.5, 0.35 * fontSize);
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

function buildLines(items: any[], pageHeight: number): Line[] {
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
  fragments.sort((a, b) => a.y - b.y || a.x - b.x);

  const lines: Line[] = [];
  let bucket: Fragment[] = [];
  let anchorY = 0;
  let anchorSize = 10;

  const flush = () => {
    if (!bucket.length) return;
    bucket.sort((a, b) => a.x - b.x);
    lines.push({ y: bucket[0].y, cells: mergeFragments(bucket) });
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
  if (bands.length < 2) return null;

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
  if (!grid) return lines.map((line) => line.cells.map((cell) => scrubFormula(cell.text)));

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
    if (filled.length !== 1) return false;
    const entry = filled[0];
    if (!lastTable.row[entry.index] || STANDALONE_VALUE_RE.test(entry.text) || CONTINUATION_REJECT_RE.test(entry.text)) {
      return false;
    }
    lastTable.row[entry.index] = `${lastTable.row[entry.index]} ${entry.text}`.replace(/\s+/g, ' ').trim();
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

  return rows.map((row) => row.map((value) => (value === '' ? '' : scrubFormula(value))));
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
        const lines = buildLines(content.items as any[], viewport.height);
        sheets.push({ name: `Page ${pageNumber}`, rows: pageRows(lines) });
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
