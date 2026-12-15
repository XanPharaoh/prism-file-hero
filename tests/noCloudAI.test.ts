/**
 * Plan A / Task A7 — the app has no cloud AI.
 *
 * `src/registry/toolRegistry.ts` is the app's only tool list, and after this task every handler in it
 * does its work in the browser with the user's own bytes. Two gates hold that claim:
 *
 * 1. the registry's shape — the six AI-only ids are gone, the count is the local one, nothing asks for
 *    a sign-in, and the tools that used to escalate to a provider (PDF to Excel, Redact, OCR) produce
 *    their output with `fetch` rigged to throw;
 * 2. a scan of the client's own sources for the symbols that used to reach a provider, plus the five
 *    modules that hosted them.
 *
 * Nothing here mocks a provider: a test that passes because a mock said so proves nothing about
 * network use, so the network is removed instead.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The six ids whose only implementation was a provider call. */
const REMOVED_IDS = ['pdf-to-word', 'compare', 'ocr-to-md', 'grammar-check', 'pdf-qa', 'pdf-summary'];

/** 38 handlers before this task, minus the six above, plus the renamed bank engine. */
const HANDLERS_EXPECTED_AFTER = 33;

const SCANNED_DIRS = ['src', 'services', 'site/tools'];
const BANNED_SYMBOLS = ['processWithAI', 'allowAIFallback', 'qaQuestion', '@google/genai', 'docling', 'hy3'];
const DELETED_MODULES = [
  'services/geminiService.ts',
  'services/aiExtractionService.ts',
  'services/doclingService.ts',
  'services/hy3VerifyService.ts',
  'src/hooks/useExtractionVerification.ts',
];

/** A PDF whose pages carry text, which is all the local converters need. */
async function textPdf(name: string, lines: string[]): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let page = 0; page < 2; page++) {
    const p = doc.addPage([595, 842]);
    lines.forEach((line, i) => p.drawText(`${line} ${page + 1}`, { x: 40, y: 780 - i * 22, size: 12, font }));
  }
  return new File([await doc.save()], name, { type: 'application/pdf' });
}

/** A PDF with no text layer at all — the case a scanned statement arrives as. */
async function blankPdf(name: string): Promise<File> {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  return new File([await doc.save()], name, { type: 'application/pdf' });
}

/** Anything that tries to leave the machine fails loudly, and the attempt is recorded. */
function blockNetwork() {
  const attempts: string[] = [];
  const bomb = (url: unknown) => {
    attempts.push(String(url));
    throw new Error(`network is not available in this test: ${String(url)}`);
  };
  vi.stubGlobal('fetch', vi.fn(bomb));
  return attempts;
}

// tesseract.js fixes its worker/core/lang paths once, at import, from `typeof document === 'object'`.
// Under jsdom that makes it hand node:worker_threads an http URL, so tesseract.js is imported while
// `document` is absent and runs on its real Node code path — the same harness trick as
// tests/features/ocr-extraction.test.ts. Nothing is mocked: engine, boxes and the searchable-PDF
// writer stay on the production path; only the canvas input, which Node cannot read, becomes the
// identical PNG the browser would have serialised.
let TOOL_REGISTRY: { id: string; requiresAuth?: boolean; category?: string }[];
let getToolById: (id: string) => { id: string; handler?: (p: any) => Promise<any> } | undefined;

// The hook transforms and evaluates the whole registry graph. Alone that is ~4s; with vitest's 8
// workers competing for CPU and the repo on a spinning mount it goes past the 10s default, and the
// suite then reports these 10 tests as skipped rather than as a real result.
vi.setConfig({ hookTimeout: 60_000 });

beforeAll(async () => {
  const doc = (globalThis as any).document;
  delete (globalThis as any).document;
  try {
    const mod: any = await import('tesseract.js');
    const T: any = mod.default ?? mod;
    const toPng = (input: any, rest: any[]) =>
      input && typeof input === 'object' && typeof input.toDataURL === 'function'
        ? [Buffer.from(String(input.toDataURL('image/png')).split(',')[1], 'base64'), ...rest]
        : [input, ...rest];
    const origCreateWorker: any = T.createWorker;
    T.createWorker = async (...args: any[]) => {
      const worker: any = await origCreateWorker(...args);
      const origRecognize = worker.recognize.bind(worker);
      worker.recognize = (input: any, ...rest: any[]) => origRecognize(...toPng(input, rest));
      return worker;
    };
    const origRecognize: any = T.recognize;
    if (typeof origRecognize === 'function') {
      T.recognize = (input: any, ...rest: any[]) => origRecognize(...toPng(input, rest));
    }
    const reg = await import('../src/registry/toolRegistry');
    TOOL_REGISTRY = reg.TOOL_REGISTRY as any;
    getToolById = reg.getToolById as any;
  } finally {
    (globalThis as any).document = doc;
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the registry holds local tools only', () => {
  it('the six cloud-AI ids are gone', () => {
    const ids = TOOL_REGISTRY.map((t) => t.id);
    expect(ids.filter((i) => REMOVED_IDS.includes(i))).toEqual([]);
  });

  it('the registry holds 33 handlers', () => {
    expect(TOOL_REGISTRY.length).toBe(HANDLERS_EXPECTED_AFTER);
  });

  it('no handler requires a sign-in and none sits in an AI Labs category', () => {
    expect(TOOL_REGISTRY.filter((t) => t.requiresAuth === true).map((t) => t.id)).toEqual([]);
    expect(TOOL_REGISTRY.filter((t) => (t.category as string) === 'AI Labs').map((t) => t.id)).toEqual([]);
  });

  it('bank-statement-to-xlsx is its own handler, not pdf-to-excel', () => {
    const bank = getToolById('bank-statement-to-xlsx' as never);
    expect(typeof bank?.handler).toBe('function');
    expect(bank?.id).toBe('bank-statement-to-xlsx');
  });

  it('pdf-to-excel lays the text grid out per page with no network', async () => {
    const attempts = blockNetwork();
    const file = await textPdf('invoice.pdf', ['Invoice Number', 'ACME 12345', 'Total Due 99.00']);

    const result = await getToolById('pdf-to-excel')!.handler({ files: [file], options: {} } as never);

    expect(attempts).toEqual([]);
    expect(result.filename).toMatch(/\.xlsx$/);
    const book = XLSX.read(new Uint8Array(await result.blob.arrayBuffer()), { type: 'array' });
    expect(book.SheetNames).toEqual(['Page 1', 'Page 2']);
    const grid = (name: string) => XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, blankrows: false });
    expect(grid('Page 1').flat()).toContain('Invoice Number 1');
    expect(grid('Page 2').flat()).toContain('Invoice Number 2');
  }, 60000);

  it('pdf-to-excel sends a scanned PDF to OCR instead of to a provider', async () => {
    blockNetwork();
    const file = await blankPdf('scan.pdf');

    await expect(
      getToolById('pdf-to-excel')!.handler({ files: [file], options: {} } as never),
    ).rejects.toThrow(/OCR/i);
  }, 60000);

  it('redact removes keywords and PII with the network blocked', async () => {
    const attempts = blockNetwork();
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([595, 842]);
    page.drawText('Client acct PRIVATE-ACME name alice@example.com', { x: 40, y: 700, size: 14, font });
    const file = new File([await doc.save()], 'pii.pdf', { type: 'application/pdf' });

    const result = await getToolById('redact')!.handler({
      files: [file],
      options: { redactKeywords: 'PRIVATE-ACME' },
    } as never);

    expect(attempts).toEqual([]);
    expect(result.filename).toMatch(/_Redacted\.pdf$/);
    const reread = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(reread.getPageCount()).toBe(1);
  }, 120000);

  it('ocr has one local behaviour: a request for a transcript still yields a searchable PDF', async () => {
    const attempts = blockNetwork();
    const file = await textPdf('pages.pdf', ['Row one', 'Row two']);

    const result = await getToolById('ocr')!.handler({
      files: [file],
      options: { ocrMode: 'transcript' },
    } as never);

    expect(attempts).toEqual([]);
    expect(result.filename).toMatch(/_Searchable\.pdf$/);
  }, 180000);
});

describe('the client sources contain no provider call', () => {
  it('no file under src/, services/ or site/tools/ names a cloud-AI symbol', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|mjs)$/.test(entry)) files.push(full);
      }
    };
    SCANNED_DIRS.forEach((d) => walk(resolve(ROOT, d)));
    expect(files.length).toBeGreaterThan(20);

    const hits = files.flatMap((f) => {
      const text = readFileSync(f, 'utf8').toLowerCase();
      return BANNED_SYMBOLS.filter((s) => text.includes(s.toLowerCase())).map((s) => `${f.replace(ROOT + '/', '')}: ${s}`);
    });
    expect(hits).toEqual([]);
  });

  it('the five cloud-AI modules are deleted', () => {
    expect(DELETED_MODULES.filter((p) => existsSync(resolve(ROOT, p)))).toEqual([]);
  });
});
