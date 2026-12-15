/**
 * SEMANTIC CELL PARSER
 *
 * Maps the raw 2D table matrix into structured rows without leaving the machine: each column's role is
 * inferred from the cell contents (date / money / text) and values are cleaned locally — Cr/Dr
 * suffixes, the R prefix, and date formats. The cloud "LLM cleaner" that used to run in front of this
 * is gone, so this offline mapping is the only path and the matrix never travels anywhere.
 */

import type { DocumentType } from './extractionPipeline';

export function parseMatrix(
  matrix: string[][],
  headers: string[],
  docType: DocumentType
): Record<string, any>[] {
  if (matrix.length === 0) return [];

  // 1. Determine the semantic type of each column by sampling cell contents.
  const colCount = headers.length;
  const columnTypes: ('date' | 'money' | 'description' | 'unknown')[] = [];

  // First pass: try to classify columns from header names
  for (let c = 0; c < colCount; c++) {
    const headerName = (headers[c] || '').toLowerCase();
    if (/date|day|datum/.test(headerName)) { columnTypes[c] = 'date'; continue; }
    if (/debit|withdrawal|out/.test(headerName)) { columnTypes[c] = 'money'; continue; }
    if (/credit|deposit|in/.test(headerName)) { columnTypes[c] = 'money'; continue; }
    if (/amount|bedrag/.test(headerName)) { columnTypes[c] = 'money'; continue; }
    if (/balance|saldo/.test(headerName)) { columnTypes[c] = 'money'; continue; }
    if (/charge|fee/.test(headerName)) { columnTypes[c] = 'money'; continue; }
    if (/description|narrative|detail|particulars|desc/.test(headerName)) { columnTypes[c] = 'description'; continue; }
    columnTypes[c] = 'unknown';
  }

  // Second pass: classify remaining "unknown" columns by sampling data cells
  for (let c = 0; c < colCount; c++) {
    if (columnTypes[c] !== 'unknown') continue;
    let moneyHits = 0, dateHits = 0, textHits = 0, total = 0;
    for (const row of matrix) {
      const cell = (row[c] || '').trim();
      if (!cell) continue;
      total++;
      if (isMoneyCell(cell)) moneyHits++;
      else if (isDateCell(cell)) dateHits++;
      else textHits++;
    }
    if (total === 0) { columnTypes[c] = 'description'; continue; }
    if (moneyHits / total > 0.5) columnTypes[c] = 'money';
    else if (dateHits / total > 0.5) columnTypes[c] = 'date';
    else columnTypes[c] = 'description';
  }

  // 2. Build the target schema and map each row
  const schemaFields = getSchemaFields(docType);
  const result: Record<string, any>[] = [];

  for (const row of matrix) {
    const obj: Record<string, any> = {};
    // Initialize all schema fields to null
    for (const f of schemaFields) obj[f] = null;

    // Collect money values in column order (for Amount/Balance/Debit/Credit/Charges)
    const moneyValues: { value: number; raw: string; col: number }[] = [];
    let descriptionParts: string[] = [];
    let dateValue: string | null = null;

    for (let c = 0; c < colCount; c++) {
      const cell = (row[c] || '').trim();
      if (!cell) continue;

      if (columnTypes[c] === 'date') {
        if (!dateValue) dateValue = normalizeDate(cell);
      } else if (columnTypes[c] === 'money') {
        const parsed = parseMoneyOffline(cell);
        if (parsed.value !== null) moneyValues.push({ ...parsed, col: c });
      } else {
        // description / unknown
        descriptionParts.push(cell);
      }
    }

    // Assign to schema based on doc type
    if (docType === 'bank-statement') {
      obj['Date'] = dateValue;
      obj['Description'] = descriptionParts.join(' ').trim() || null;
      // Money column ordering: typically Amount first, then Balance
      // If a Cr suffix is present, treat as Credit; Dr suffix as Debit
      assignBankMoney(obj, moneyValues, row, columnTypes, headers);
    } else if (docType === 'invoice' || docType === 'receipt') {
      obj['Description'] = descriptionParts.join(' ').trim() || null;
      if (moneyValues.length >= 1) obj['Total'] = moneyValues[moneyValues.length - 1].value;
      if (moneyValues.length >= 2) obj['UnitPrice'] = moneyValues[0].value;
    } else {
      // Generic: keep original column values
      headers.forEach((h, idx) => { obj[h || `Field${idx + 1}`] = row[idx] || ''; });
    }

    // Skip rows that are entirely empty after mapping
    const hasAnyValue = Object.values(obj).some(v => v !== null && v !== '' && !(typeof v === 'number' && Number.isNaN(v)));
    if (hasAnyValue) result.push(obj);
  }

  return result;
}

function getSchemaFields(docType: DocumentType): string[] {
  switch (docType) {
    case 'bank-statement': return ['Date', 'Description', 'Debit', 'Credit', 'Amount', 'Balance'];
    case 'invoice': return ['Description', 'Quantity', 'UnitPrice', 'Total'];
    case 'receipt': return ['Item', 'Qty', 'Price', 'Total'];
    default: return ['Field1', 'Field2', 'Field3'];
  }
}

function isMoneyCell(cell: string): boolean {
  const clean = cell.replace(/[R$€£¥\s\*]/g, '');
  return /^-?[\d,]+(\.\d{1,2})?(Cr|Dr|CR|DR)?$/i.test(clean) && /\d/.test(cell);
}

function isDateCell(cell: string): boolean {
  return /^\d{1,2}[-\/.]\d{1,2}([-\/.]\d{2,4})?$/.test(cell) ||
         /^\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}$/.test(cell) ||
         /^\d{1,2}\s+[A-Za-z]{3,}/.test(cell) ||
         /^[A-Za-z]{3,}\s+\d{1,2}/.test(cell);
}

function parseMoneyOffline(raw: string): { value: number | null; raw: string } {
  if (!raw) return { value: null, raw };
  let clean = String(raw).trim().replace(/\*/g, '').replace(/^R\s*/i, '').replace(/\s/g, '');
  if (!clean) return { value: null, raw };

  let isNegative = false;
  if (clean.startsWith('(') && clean.endsWith(')')) {
    isNegative = true;
    clean = clean.substring(1, clean.length - 1);
  }
  const lower = clean.toLowerCase();
  if (lower.endsWith('dr')) { isNegative = true; clean = clean.slice(0, -2).trim(); }
  else if (lower.endsWith('cr')) { isNegative = false; clean = clean.slice(0, -2).trim(); }

  // Locale-aware number normalization.
  // Strategy: if the rightmost separator is a comma, it's the decimal separator
  // (European: 1.234,56). Otherwise the dot is decimal (US/SA: 1,234.56).
  const lastComma = clean.lastIndexOf(',');
  const lastDot = clean.lastIndexOf('.');
  let normalized: string;
  if (lastComma > lastDot) {
    // Comma is decimal (European): remove dots, replace comma with dot
    normalized = clean.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma) {
    // Dot is decimal (US/SA): remove commas
    normalized = clean.replace(/,/g, '');
  } else if (lastComma > -1) {
    // Only comma: if 2 digits after → decimal, else → thousands
    const afterComma = clean.substring(lastComma + 1);
    normalized = afterComma.length === 2 ? clean.replace(/,/g, '.') : clean.replace(/,/g, '');
  } else {
    normalized = clean;
  }

  const num = parseFloat(normalized);
  if (isNaN(num)) return { value: null, raw };
  return { value: isNegative ? -Math.abs(num) : Math.abs(num), raw };
}

function normalizeDate(raw: string): string {
  const s = raw.trim();
  // "DD MMM" or "DD MMM YYYY" (e.g. "15 Jan", "15 Jan 2026")
  const dmy = s.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s*(\d{4})?$/);
  if (dmy) {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const mIdx = months.findIndex(m => m.toLowerCase() === dmy[2].toLowerCase().substring(0, 3));
    const year = dmy[3] || new Date().getFullYear();
    if (mIdx >= 0) {
      return `${year}-${String(mIdx + 1).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
    }
  }
  // "DD/MM/YYYY" or "DD-MM-YYYY"
  const slash = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/);
  if (slash) {
    let year = slash[3];
    if (year.length === 2) year = '20' + year;
    return `${year}-${slash[2].padStart(2, '0')}-${slash[1].padStart(2, '0')}`;
  }
  // Already ISO or unparseable — return as-is
  return s;
}

function assignBankMoney(
  obj: Record<string, any>,
  moneyValues: { value: number; raw: string; col: number }[],
  row: string[],
  columnTypes: ('date' | 'money' | 'description' | 'unknown')[],
  headers: string[]
): void {
  if (moneyValues.length === 0) return;

  // If any money cell had an explicit Cr/Dr suffix, use it to set Debit/Credit
  const withSuffix = moneyValues.filter(mv => /cr|dr/i.test(mv.raw));
  const lastIdx = moneyValues.length - 1;

  if (withSuffix.length > 0) {
    // Use the suffix-bearing cell as the Amount
    const amountCell = withSuffix[0];
    const absVal = Math.abs(amountCell.value);
    if (amountCell.value < 0) {
      obj['Debit'] = absVal;
      obj['Amount'] = -absVal;
    } else {
      obj['Credit'] = absVal;
      obj['Amount'] = absVal;
    }
    // Balance is typically the last money value that isn't the amount cell
    const balanceCell = moneyValues.find((mv, i) => i !== moneyValues.indexOf(amountCell));
    if (balanceCell) obj['Balance'] = Math.abs(balanceCell.value);
  } else {
    // No explicit suffix: first money value = Amount, last = Balance
    obj['Amount'] = moneyValues[0].value;
    if (moneyValues.length >= 2) {
      obj['Balance'] = Math.abs(moneyValues[lastIdx].value);
    }
    // Infer direction from header name if available
    const amountColIdx = moneyValues[0].col;
    const headerName = (headers[amountColIdx] || '').toLowerCase();
    if (/debit|withdrawal/.test(headerName)) { obj['Debit'] = Math.abs(moneyValues[0].value); }
    else if (/credit|deposit/.test(headerName)) { obj['Credit'] = Math.abs(moneyValues[0].value); }
  }
}
