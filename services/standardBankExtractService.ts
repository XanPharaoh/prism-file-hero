import { withReadDocument } from './pdf/intake';
import { moneyToNumber } from '../shared/finance/locale';

/**
 * Standard Bank South Africa Statement Extractor
 * 
 * Layout & Characteristics:
 * - Date format: DD Mon YYYY (e.g. "07 May 2026", "23 Apr 2026") or DD/MM/YYYY
 * - Columns: Date | Description (narrative) | Payments/Debits | Deposits/Credits | Balance
 * - Multi-line transaction narratives: continuations follow transaction rows
 * - Metadata: Account number, branch name/code, statement period, opening & closing balances
 */

export interface StandardBankTransaction {
  Date: string;
  Description: string;
  Debit: number | null;
  Credit: number | null;
  Amount?: number | null;
  Balance: number | null;
  BankFee?: number | null;
  Direction: 'DEBIT' | 'CREDIT' | 'UNKNOWN';
  Confidence?: number;
  _raw?: string;
  _page?: number;
}

export interface StandardBankMetadata {
  bankCode: 'STANDARD_BANK_SA';
  bankName: string;
  accountNumber: string | null;
  branchCode: string | null;
  branchName: string | null;
  statementPeriod: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  pagesProcessed: number;
  rowCount: number;
  reconciles: boolean;
  parseErrors: number;
  method: string;
}

export interface StandardBankExtractResult {
  transactions: StandardBankTransaction[];
  openingBalance: number | null;
  closingBalance: number | null;
  rows: Record<string, any>[];
  metadata: StandardBankMetadata;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04',
  may: '05', jun: '06', jul: '07', aug: '08',
  sep: '09', oct: '10', nov: '11', dec: '12',
};

const SBSA_DATE_RE = /^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{2,4})\s+(.+)$/i;
const SBSA_NUMERIC_DATE_RE = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\s+(.+)$/;
const BIZDIRECT_ROW_RE = /^(.*?)\s*([\d,]+\.\d{2})(-?)\s+(\d{2})\s+(\d{2})\s+([\d,]+\.\d{2})(-?)\s*$/;
const BBF_LINE_RE = /^balance\s+brought\s+forward\b.*?(\d[\d,]*\.\d{2})(-?)\s*$/i;
const TABLE_START_RE = /^(?:details\s+service\b|date\s+description\b|debits\s+credits\b|balance\s+brought\s+forward\b)/i;
const TABLE_END_RE = /^(?:please\s+verify\s+all\s+transactions|vat\s+summary|account\s+summary|please\s+visit\s+our\s+website|balance\s+at\s+date\s+of\s+statement|statement\s+closing\s+balance)/i;

const NOISE_PATTERNS = [
  /^standard\s+bank/i,
  /^sbsa/i,
  /^tax\s+invoice/i,
  /^vat\s+reg/i,
  /^customer\s+care/i,
  /^lost\s+or\s+stolen/i,
  /^statement\s+number/i,
  /^statement\s+frequency/i,
  /^statement\s+opening\s+balance/i,
  /^statement\s+closing\s+balance/i,
  /^opening\s+balance/i,
  /^closing\s+balance/i,
  /^available\s+balance/i,
  /^total\s+payments/i,
  /^total\s+deposits/i,
  /^total\s+charges/i,
  /^total\s+debits/i,
  /^total\s+credits/i,
  /^total\s+charge/i,
  /^total\s+vat/i,
  /^page\s+\d+/i,
  /^pg\s+\d+/i,
  /^from\s*:\s*\d+/i,
  /^to\s*:\s*\d+/i,
  /^transaction\s+details/i,
  /^date\s+description/i,
  /^payments\s+deposits\s+balance/i,
  /^standard\s+bank\s+is\s+a\s+licensed/i,
  /^authorised\s+financial\s+services/i,
  /^registered\s+credit\s+provider/i,
  /^please\s+verify/i,
  /^please\s+visit/i,
  /^statement\s+summary/i,
  /^payments\s+-?r/i,
  /^deposits\s+r/i,
  /^today'?s\s+debits/i,
  /^the\s+standard\s+bank/i,
  /^we\s+subscribe/i,
  /ombudsman/i,
  /code\s+of\s+banking/i,
  /authorised\s+financial\s+service\s+provider/i,
  /vat\s+reg\s+no/i,
  /^details\s+service\b/i,
  /^debits\s+credits\b/i,
  /^fee\s*$/i,
  /^##/,
  /^month-end\s+balance/i,
  /^vat\s+summary/i,
  /^account\s+summary/i,
  /^details\s+of\s+agreement/i,
  /^balance\s+at\s+date\s+of\s+statement/i,
  /^balance\s+brought\s+forward\b/i,
  /^statement\s+from\b/i,
  /^bank\s+statement/i,
  /^account\s+number\b/i,
  /^statement\s+no\b/i,
  /^bizdirect/i,
  /^bizlaunch/i,
  /^monthly\s+no\s+print/i,
  /^e-?mail:/i,
];

function isNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 2) return true;
  if (NOISE_PATTERNS.some((p) => p.test(trimmed))) return true;
  if (/please verify all transactions|statement summary|today's debits have not yet been paid|ombudsman for banking services/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function cleanStandardBankDescription(desc: string): string {
  return desc
    .replace(/Please verify all transactions reflected on this statement[\s\S]*/i, '')
    .replace(/Statement Summary[\s\S]*/i, '')
    .replace(/Today's debits have not yet been paid[\s\S]*/i, '')
    .replace(/The Standard Bank of South Africa Limited[\s\S]*/i, '')
    .replace(/Pg \d+ of \d+[\s\S]*/i, '')
    .replace(/We subscribe to the Code of Banking Association[\s\S]*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseStandardBankDate(dayStr: string, monthStr: string, yearStr: string): string {
  const day = dayStr.padStart(2, '0');
  const month = MONTH_MAP[monthStr.toLowerCase()] || '01';
  const year = yearStr.length === 2 ? `20${yearStr}` : yearStr;
  return `${year}-${month}-${day}`;
}

export function parseStandardBankMoney(str: string | null | undefined): number | null {
  if (!str) return null;
  const clean = str.replace(/[R\s,]/gi, '');
  return moneyToNumber(clean, { locale: 'en-ZA', allowForeignCurrency: true });
}

function extractMetadataFromText(text: string): {
  accountNumber: string | null;
  branchCode: string | null;
  branchName: string | null;
  statementPeriod: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
} {
  let accountNumber: string | null = null;
  let branchCode: string | null = null;
  let branchName: string | null = null;
  let statementPeriod: string | null = null;
  let openingBalance: number | null = null;
  let closingBalance: number | null = null;

  const accMatch = text.match(/account\s*(?:number|no\.?)[:\s]+([0-9\s]{6,16})/i);
  if (accMatch) accountNumber = accMatch[1].replace(/\s+/g, '');

  const branchMatch = text.match(/branch\s*(?:code|no\.?)[:\s]+(\d{4,8})/i) || text.match(/branch[:\s]+(\d{4,8})/i);
  if (branchMatch) branchCode = branchMatch[1].trim();

  const branchNameMatch = text.match(/branch\s+name[:\s]+([A-Za-z\s]{3,30})(?:\n|\r|\s{2,}|$)/i) ||
    text.match(/branch[:\s]+(?!(?:code|no|number)\b)([A-Za-z\s]{3,30})(?:\n|\r|\s{2,}|$)/i);
  if (branchNameMatch) {
    const candidate = branchNameMatch[1].trim();
    if (!/^\d+$/.test(candidate) && !/^(?:code|number|no)/i.test(candidate)) {
      branchName = candidate;
    }
  }

  const periodMatch = text.match(/statement\s*(?:period|from)[:\s]+([^.\n\r]+?)(?:\s+to\s+([^.\n\r]+))?(?:\n|\r|$)/i);
  if (periodMatch) statementPeriod = periodMatch[0].trim();

  const bbfMatch = text.match(/^[^\S\n]*balance\s+brought\s+forward\b[^\n]*?(\d[\d,]*\.\d{2})(-?)\s*$/im);
  if (bbfMatch) {
    const v = parseStandardBankMoney(bbfMatch[1]);
    openingBalance = v != null && bbfMatch[2] === '-' ? -Math.abs(v) : v;
  }
  if (openingBalance == null) {
    const openMatch = text.match(/(?:statement\s+opening\s+balance|opening\s+balance)[:\s]*R?\s*(-?[\d,]+\.\d{2})(-?)/i);
    if (openMatch) {
      const v = parseStandardBankMoney(openMatch[1]);
      openingBalance = v != null && openMatch[2] === '-' ? -Math.abs(v) : v;
    }
  }

  const closeMatch = text.match(/(?:statement\s+closing\s+balance|closing\s+balance|balance\s+at\s+date\s+of\s+statement)[:\s]*R?\s*(-?[\d,]+\.\d{2})(-?)/i);
  if (closeMatch) {
    const v = parseStandardBankMoney(closeMatch[1]);
    closingBalance = v != null && closeMatch[2] === '-' ? -Math.abs(v) : v;
  }

  return {
    accountNumber,
    branchCode,
    branchName,
    statementPeriod,
    openingBalance,
    closingBalance,
  };
}

interface ParsedStandardBankLine {
  text: string;
  page: number;
}

interface PeriodContext {
  endMonth: number | null;
  endYear: number | null;
}

function parsePeriodContext(text: string): PeriodContext {
  const m = text.match(/statement\s+from\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s+to\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i);
  if (m) {
    const month = MONTH_MAP[m[5].slice(0, 3).toLowerCase()];
    if (month) return { endMonth: Number(month), endYear: Number(m[6]) };
  }
  return { endMonth: null, endYear: null };
}

function parseBizDirectRow(
  line: string,
  period: PeriodContext,
  page: number
): StandardBankTransaction | null {
  const m = line.match(BIZDIRECT_ROW_RE);
  if (!m) return null;
  const month = Number(m[4]);
  const day = Number(m[5]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const amountAbs = Number(m[2].replace(/,/g, ''));
  const balanceAbs = Number(m[6].replace(/,/g, ''));
  if (!Number.isFinite(amountAbs) || !Number.isFinite(balanceAbs)) return null;
  const isDebit = m[3] === '-';
  let year = period.endYear;
  if (year != null && period.endMonth != null && month > period.endMonth) year -= 1;
  if (year == null) year = new Date().getFullYear();
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const description = m[1].replace(/##/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    Date: isoDate,
    Description: description,
    Debit: isDebit ? amountAbs : null,
    Credit: isDebit ? null : amountAbs,
    Amount: isDebit ? -amountAbs : amountAbs,
    Balance: m[7] === '-' ? -balanceAbs : balanceAbs,
    Direction: isDebit ? 'DEBIT' : 'CREDIT',
    Confidence: 0.95,
    _raw: line,
    _page: page,
  };
}

function parseStandardBankLines(
  inputLines: ParsedStandardBankLine[],
  period: PeriodContext
): { transactions: StandardBankTransaction[]; bbfOpening: number | null } {
  const transactions: StandardBankTransaction[] = [];
  let pending: StandardBankTransaction | null = null;
  let pendingBase = '';
  let pendingCont: string[] = [];
  let inTable = false;
  let bbfOpening: number | null = null;

  const pendingDescription = () =>
    [pendingBase, ...pendingCont].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  for (const { text: raw, page } of inputLines) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;

    const bbf = line.match(BBF_LINE_RE);
    if (bbf) {
      inTable = true;
      const v = parseStandardBankMoney(bbf[1]);
      if (bbfOpening == null && v != null) bbfOpening = bbf[2] ? -Math.abs(v) : v;
      continue;
    }

    if (TABLE_END_RE.test(line)) {
      inTable = false;
      continue;
    }

    if (TABLE_START_RE.test(line)) {
      inTable = true;
      continue;
    }

    const textMatch = line.match(SBSA_DATE_RE);
    const numDateMatch = !textMatch ? line.match(SBSA_NUMERIC_DATE_RE) : null;
    if (textMatch || numDateMatch) {
      const moneyMatches = [...line.matchAll(/-?[\d,]+\.\d{2}/g)].map((v) =>
        Number(v[0].replace(/,/g, ''))
      );
      if (moneyMatches.length >= 2) {
        inTable = true;
        let isoDate = '';
        let descriptionWithMoney = '';
        if (textMatch) {
          const [, day, month, year, rest] = textMatch;
          isoDate = parseStandardBankDate(day, month, year);
          descriptionWithMoney = rest;
        } else if (numDateMatch) {
          const [, day, mo, yr, rest] = numDateMatch;
          const year = yr.length === 2 ? `20${yr}` : yr;
          isoDate = `${year}-${mo.padStart(2, '0')}-${day.padStart(2, '0')}`;
          descriptionWithMoney = rest;
        }

        const description = descriptionWithMoney.replace(/-?[\d,]+\.\d{2}/g, '').trim();
        const amount = moneyMatches[moneyMatches.length - 2];
        const balance = moneyMatches[moneyMatches.length - 1];
        pendingBase = description;
        pendingCont = [];
        pending = {
          Date: isoDate,
          Description: description,
          Debit: amount < 0 ? Math.abs(amount) : null,
          Credit: amount >= 0 ? amount : null,
          Amount: amount,
          Balance: balance,
          Direction: amount < 0 ? 'DEBIT' : 'CREDIT',
          Confidence: 0.95,
          _raw: line,
          _page: page,
        };
        transactions.push(pending);
        continue;
      }
    }

    // BizDirect / BIZLAUNCH layout: columns Details | Service Fee | Debit | Credit | MM DD | Balance.
    const biz = parseBizDirectRow(line, period, page);
    if (biz) {
      inTable = true;
      if (!biz.Description && pending && pendingCont.length > 0) {
        // A truncated narrative line (e.g. "IB PAYMENT TO") printed above its numeric row.
        biz.Description = pendingCont.pop()!.replace(/##/g, ' ').replace(/\s+/g, ' ').trim();
        pending.Description = pendingDescription();
      }
      pendingBase = biz.Description;
      pendingCont = [];
      pending = biz;
      transactions.push(pending);
      continue;
    }

    if (!inTable) continue;
    if (isNoiseLine(line)) continue;

    if (pending) {
      pendingCont.push(line);
      pending.Description = pendingDescription();
    }
  }

  return { transactions, bbfOpening };
}

/**
 * Extract Standard Bank statement transactions from raw text.
 */
export function extractStandardBankStatementFromText(
  fullText: string,
  pageCount = 1
): StandardBankExtractResult {
  const meta = extractMetadataFromText(fullText);
  const period = parsePeriodContext(fullText);
  const lines = fullText.split(/\r?\n/).map((text) => ({ text, page: 1 }));
  const { transactions, bbfOpening } = parseStandardBankLines(lines, period);

  for (const tx of transactions) {
    tx.Description = cleanStandardBankDescription(tx.Description);
  }

  const firstBal = transactions[0]?.Balance ?? null;
  const lastBal = transactions[transactions.length - 1]?.Balance ?? null;
  const openingBalance = meta.openingBalance ?? bbfOpening ?? firstBal;
  const closingBalance = meta.closingBalance ?? lastBal;

  const totalDebits = transactions.reduce((acc, t) => acc + (t.Debit || 0), 0);
  const totalCredits = transactions.reduce((acc, t) => acc + (t.Credit || 0), 0);
  const doesReconcile = openingBalance !== null && closingBalance !== null
    ? Math.abs(openingBalance + totalCredits - totalDebits - closingBalance) <= 0.05
    : true;

  const rows = convertStandardBankToExcelRows(transactions);

  return {
    transactions,
    openingBalance,
    closingBalance,
    rows,
    metadata: {
      bankCode: 'STANDARD_BANK_SA',
      bankName: 'Standard Bank South Africa',
      accountNumber: meta.accountNumber,
      branchCode: meta.branchCode,
      branchName: meta.branchName,
      statementPeriod: meta.statementPeriod,
      openingBalance,
      closingBalance,
      pagesProcessed: pageCount,
      rowCount: transactions.length,
      reconciles: doesReconcile,
      parseErrors: 0,
      method: 'standard-bank-native-extraction',
    },
  };
}

/**
 * Extract Standard Bank statement from PDF File or ArrayBuffer.
 */
export async function extractStandardBankStatement(
  file: File | ArrayBuffer | Uint8Array,
  options?: any
): Promise<StandardBankExtractResult> {
  const bytes = file instanceof Uint8Array
    ? file
    : file instanceof ArrayBuffer
    ? new Uint8Array(file)
    : new Uint8Array(await file.arrayBuffer());

  const { lines, pageCount } = await withReadDocument(bytes, {}, async ({ pdf }) => {
    const pageCount = pdf.numPages;
    const lines: ParsedStandardBankLine[] = [];

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const items = (content.items as any[])
        .filter((item) => item.str && item.str.trim())
        .map((item) => ({
          str: String(item.str).trim(),
          x: item.transform[4] as number,
          y: item.transform[5] as number,
        }))
        .sort((a, b) => b.y - a.y || a.x - b.x);

      // Cluster by visual row with a tolerance: items on one baseline can differ by ~1px in y, and
      // snapping to fixed buckets splits a row (description away from its amounts) when they straddle one.
      const buckets: Array<Array<{ str: string; x: number; y: number }>> = [];
      let anchorY: number | null = null;
      for (const item of items) {
        if (anchorY == null || Math.abs(item.y - anchorY) > 2.5) {
          anchorY = item.y;
          buckets.push([]);
        }
        buckets[buckets.length - 1].push(item);
      }

      for (const bucket of buckets) {
        const text = bucket.sort((a, b) => a.x - b.x).map((item) => item.str).join(' ');
        lines.push({ text, page: pageNumber });
      }
    }

    return { lines, pageCount };
  });

  const fullText = lines.map((l) => l.text).join('\n');
  const meta = extractMetadataFromText(fullText);
  const period = parsePeriodContext(fullText);
  const { transactions, bbfOpening } = parseStandardBankLines(lines, period);

  for (const tx of transactions) {
    tx.Description = cleanStandardBankDescription(tx.Description);
  }

  const firstBal = transactions[0]?.Balance ?? null;
  const lastBal = transactions[transactions.length - 1]?.Balance ?? null;
  const openingBalance = meta.openingBalance ?? bbfOpening ?? firstBal;
  const closingBalance = meta.closingBalance ?? lastBal;

  const totalDebits = transactions.reduce((acc, t) => acc + (t.Debit || 0), 0);
  const totalCredits = transactions.reduce((acc, t) => acc + (t.Credit || 0), 0);
  const doesReconcile = openingBalance !== null && closingBalance !== null
    ? Math.abs(openingBalance + totalCredits - totalDebits - closingBalance) <= 0.05
    : true;

  const rows = convertStandardBankToExcelRows(transactions);

  return {
    transactions,
    openingBalance,
    closingBalance,
    rows,
    metadata: {
      bankCode: 'STANDARD_BANK_SA',
      bankName: 'Standard Bank South Africa',
      accountNumber: meta.accountNumber,
      branchCode: meta.branchCode,
      branchName: meta.branchName,
      statementPeriod: meta.statementPeriod,
      openingBalance,
      closingBalance,
      pagesProcessed: pageCount,
      rowCount: transactions.length,
      reconciles: doesReconcile,
      parseErrors: 0,
      method: 'standard-bank-native-extraction',
    },
  };
}

/**
 * Convert Standard Bank transactions to normalized Excel row records
 */
export function convertStandardBankToExcelRows(
  transactions: StandardBankTransaction[]
): Record<string, any>[] {
  return transactions.map((tx) => ({
    Date: tx.Date,
    Description: tx.Description,
    Debit: tx.Debit,
    Credit: tx.Credit,
    Balance: tx.Balance,
    Direction: tx.Direction,
    ...(tx.BankFee != null ? { 'Bank Fee': tx.BankFee } : {}),
  }));
}

/**
 * Detect if a PDF or text is from Standard Bank
 */
export async function isStandardBankStatement(file: File | string): Promise<boolean> {
  try {
    if (typeof file === 'string') {
      return /standard\s+bank|\bsbsa\b/i.test(file);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    return await withReadDocument(bytes, {}, async ({ pdf }) => {
      const page = await pdf.getPage(1);
      const content = await page.getTextContent();
      const text = content.items.map((i: any) => i.str).join(' ').toLowerCase();
      return text.includes('standard bank') || text.includes('sbsa');
    });
  } catch {
    return false;
  }
}
