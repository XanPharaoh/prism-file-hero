import { PDFDocument } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { pdfjsLib } from '../pdfjsClient';

/**
 * Document intake — the one way a PDF enters this product.
 *
 * Every load states an intent. Reading is allowed for any document pdf.js can open, including
 * permission-only files whose owner restrictions pdf.js does not enforce. Rebuilding is only allowed
 * when the content can actually be copied, which an encrypted document cannot be today.
 *
 * Encryption is decided from the document's own `/Encrypt` entry, not from a load failure: pdf.js
 * throws nothing for permission-only files (it pads the empty password and renders content), so a
 * failure-based guard would silently classify the most common bank statement in this corpus as
 * readable-and-rebuildable. The user-password distinction is behavioural — pdf.js is the only
 * authority on whether an empty password opens the file.
 *
 * The engines stay visible: a caller gets the pdf.js document or the pdf-lib document it already
 * knows. The depth here is that it cannot get one without the guards, the teardown and the frame
 * facts.
 */

export type DocumentState = 'readable' | 'user-locked' | 'permission-only';
export type IntakeIntent = 'read' | 'rebuild' | 'repair';

export interface PageFrame {
  pageNumber: number;
  /** Visible page width in points, i.e. after /Rotate — the frame a reader sees. */
  width: number;
  /** Visible page height in points, after /Rotate. */
  height: number;
  /** Raw /Rotate value as pdf.js reports it (0, 90, 180, 270). */
  rotation: number;
}

export interface IntakeOptions {
  operation?: string;
  password?: string;
}

export class PasswordRequiredError extends Error {
  constructor(operation = 'This tool') {
    super(
      `${operation} needs the password for this PDF: it is password-protected and cannot be read ` +
      'without one. Run Unlock PDF with the password if the document should be re-saved.'
    );
    this.name = 'PasswordRequiredError';
  }
}

export class WrongPasswordError extends Error {
  constructor(operation = 'This tool') {
    super(`${operation} could not open this PDF: the supplied password is incorrect.`);
    this.name = 'WrongPasswordError';
  }
}

export class UnreadableDocumentError extends Error {
  constructor(operation = 'This tool', cause?: unknown) {
    const detail = cause instanceof Error && cause.message ? `: ${cause.message}` : '';
    super(`${operation} could not read this PDF — it is not a valid PDF document${detail}`);
    this.name = 'UnreadableDocumentError';
  }
}

export class EncryptedDocumentError extends Error {
  constructor(operation = 'This tool') {
    super(
      `${operation} cannot rebuild a password-protected PDF: its pages can be displayed, OCR'd and ` +
      'redacted, but their content cannot be copied or re-saved without the password. If you have ' +
      'the password, run Unlock PDF with it first.'
    );
    this.name = 'EncryptedDocumentError';
  }
}

/** pdf-lib raises a plain Error whose message names encryption; the name is not reliable. */
export function isEncryptedLoadFailure(err: unknown): boolean {
  const e = err as { name?: string; message?: string; constructor?: { name?: string } };
  if (e?.name === 'EncryptedPDFError' || e?.name === 'EncryptedDocumentError') return true;
  if (e?.constructor?.name === 'EncryptedPDFError') return true;
  return /is encrypted/i.test(String(e?.message ?? ''));
}

function pdfLatin1(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return text;
}

function dictionaryHasEncrypt(text: string, start: number, end: number): boolean {
  return /\/Encrypt(?=[\s/<>\[\]()])/.test(text.slice(start, end));
}

/** `/Encrypt` in a trailer or xref-stream dictionary, never in page content or comments. */
export function hasEncryptDictionary(bytes: Uint8Array): boolean {
  const text = pdfLatin1(bytes);
  const startxrefAt = text.lastIndexOf('startxref');
  if (startxrefAt !== -1) {
    const match = /startxref\s+(\d+)/.exec(text.slice(startxrefAt));
    const offset = match ? Number(match[1]) : -1;
    if (offset >= 0 && offset < text.length) {
      if (text.startsWith('xref', offset)) {
        const trailerAt = text.indexOf('trailer', offset);
        if (trailerAt !== -1) {
          const end = text.indexOf('startxref', trailerAt);
          if (dictionaryHasEncrypt(text, trailerAt, end === -1 ? text.length : end)) return true;
        }
      } else {
        const streamAt = text.indexOf('stream', offset);
        if (streamAt !== -1 && dictionaryHasEncrypt(text, offset, streamAt)) return true;
      }
    }
  }

  // Damaged startxref offsets still get a conservative trailer-only fallback.
  let from = 0;
  while (true) {
    const trailerAt = text.indexOf('trailer', from);
    if (trailerAt === -1) break;
    const end = text.indexOf('startxref', trailerAt);
    if (dictionaryHasEncrypt(text, trailerAt, end === -1 ? text.length : end)) return true;
    from = trailerAt + 7;
  }

  // Xref streams carry the trailer dictionary in the object before `stream`.
  from = 0;
  while (true) {
    const typeAt = text.indexOf('/Type', from);
    if (typeAt === -1) break;
    const xrefAt = text.indexOf('/XRef', typeAt);
    if (xrefAt !== -1 && xrefAt - typeAt < 32) {
      const objAt = text.lastIndexOf(' obj', typeAt);
      const streamAt = text.indexOf('stream', xrefAt);
      if (objAt !== -1 && streamAt !== -1 && dictionaryHasEncrypt(text, objAt, streamAt)) return true;
    }
    from = typeAt + 5;
  }
  return false;
}

/** Which intents a document state allows. Refusal is a policy, not a side effect of a failed load. */
export function assertIntentAllowed(state: DocumentState, intent: IntakeIntent, operation?: string): void {
  if (intent === 'read') {
    if (state === 'user-locked') throw new PasswordRequiredError(operation);
    return;
  }
  // rebuild and repair both produce a new document; pdf-lib cannot decrypt content, so any encrypted
  // document is refused here regardless of what pdf.js can display.
  if (state !== 'readable') throw new EncryptedDocumentError(operation);
}

export interface OpenedForRead {
  state: DocumentState;
  pdf: PDFDocumentProxy;
  pageCount: number;
  /** Visible frame of one page (1-based). Computed on demand and cached. */
  frame(pageNumber: number): Promise<PageFrame>;
  /** Idempotent. The handle owns teardown; callers must not destroy the document themselves. */
  release(): Promise<void>;
}

export interface OpenedForRebuild {
  state: 'readable';
  intent: 'rebuild' | 'repair';
  pdf: PDFDocument;
}

/** Internal seam: tests can supply a fake opener to reach branches the corpus cannot produce. */
export type PdfJsOpener = (
  bytes: Uint8Array,
  password?: string,
  options?: { disableFontFace?: boolean; useSystemFonts?: boolean }
) => Promise<PDFDocumentProxy>;

const openWithPdfJs: PdfJsOpener = async (bytes, password, options) => {
  const task = pdfjsLib.getDocument({
    data: bytes.slice(0),
    ...(password ? { password } : {}),
    ...(options ?? {}),
  });
  return task.promise;
};

function isPasswordException(err: unknown): err is { name: string; code?: number } {
  const e = err as { name?: string; code?: number };
  return e?.name === 'PasswordException';
}

function toUint8(bytes: Uint8Array | ArrayBuffer): Uint8Array {
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

function makeReadHandle(pdf: PDFDocumentProxy, state: DocumentState): OpenedForRead {
  const frameCache = new Map<number, PageFrame>();
  let released: Promise<void> | null = null;
  return {
    state,
    pdf,
    pageCount: pdf.numPages,
    async frame(pageNumber: number): Promise<PageFrame> {
      const cached = frameCache.get(pageNumber);
      if (cached) return cached;
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) {
        throw new RangeError(`Page ${pageNumber} is outside 1..${pdf.numPages}.`);
      }
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const frame: PageFrame = {
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        rotation: page.rotate ?? 0,
      };
      frameCache.set(pageNumber, frame);
      return frame;
    },
    release(): Promise<void> {
      // Teardown must never turn a finished operation into an error: a document without `destroy`
      // (thin doubles included) releases as a no-op rather than throwing on the way out.
      if (!released) released = Promise.resolve()
        .then(() => pdf.destroy?.())
        .then(() => undefined, () => undefined);
      return released;
    },
  };
}

export interface OpenForReadOptions extends IntakeOptions {
  /** Internal seam for tests; production always uses pdf.js. */
  opener?: PdfJsOpener;
  /** Engine-specific retry controls; intake still owns policy and teardown. */
  pdfjsOptions?: { disableFontFace?: boolean; useSystemFonts?: boolean };
}

export async function openForRead(
  bytes: Uint8Array | ArrayBuffer,
  options: OpenForReadOptions = {}
): Promise<OpenedForRead> {
  const operation = options.operation;
  const u8 = toUint8(bytes);
  const opener = options.opener ?? openWithPdfJs;
  const encrypted = hasEncryptDictionary(u8);

  if (!encrypted) {
    try {
      return makeReadHandle(await opener(u8, options.password, options.pdfjsOptions), 'readable');
    } catch (err) {
      throw new UnreadableDocumentError(operation, err);
    }
  }

  // Encrypted: an empty password opening the file means only owner restrictions apply.
  try {
    const permissionHandle = makeReadHandle(await opener(u8, undefined, options.pdfjsOptions), 'permission-only');
    if (!options.password) return permissionHandle;
    try {
      const suppliedHandle = makeReadHandle(await opener(u8, options.password, options.pdfjsOptions), 'permission-only');
      await permissionHandle.release();
      return suppliedHandle;
    } catch (err) {
      await permissionHandle.release();
      if (isPasswordException(err) && err.code === 2) throw new WrongPasswordError(operation);
      throw new UnreadableDocumentError(operation, err);
    }
  } catch (err) {
    if (err instanceof WrongPasswordError || err instanceof UnreadableDocumentError) throw err;
    if (!isPasswordException(err) || err.code !== 1) throw new UnreadableDocumentError(operation, err);
  }

  if (!options.password) throw new PasswordRequiredError(operation);
  try {
    return makeReadHandle(await opener(u8, options.password, options.pdfjsOptions), 'user-locked');
  } catch (err) {
    if (isPasswordException(err) && err.code === 2) throw new WrongPasswordError(operation);
    throw new UnreadableDocumentError(operation, err);
  }
}

export async function withReadDocument<T>(
  bytes: Uint8Array | ArrayBuffer,
  options: OpenForReadOptions,
  body: (opened: OpenedForRead) => Promise<T> | T
): Promise<T> {
  const opened = await openForRead(bytes, options);
  try {
    return await body(opened);
  } finally {
    await opened.release();
  }
}

export interface OpenForRebuildOptions extends IntakeOptions {
  intent?: 'rebuild' | 'repair';
}

/**
 * Load a document the caller will copy pages from, embed, or re-save. `intent` is required to be
 * explicit: a repair is something a caller asks for, never a fallback this module performs on its
 * own. The repair algorithm itself stays with the caller.
 */
export async function openForRebuild(
  bytes: Uint8Array | ArrayBuffer,
  options: OpenForRebuildOptions = {}
): Promise<OpenedForRebuild> {
  const u8 = toUint8(bytes);
  const intent = options.intent ?? 'rebuild';
  const state: DocumentState = hasEncryptDictionary(u8) ? 'permission-only' : 'readable';
  assertIntentAllowed(state, intent, options.operation);
  try {
    return { state: 'readable', intent, pdf: await PDFDocument.load(u8, { ignoreEncryption: false }) };
  } catch (err) {
    if (isEncryptedLoadFailure(err)) throw new EncryptedDocumentError(options.operation);
    throw new UnreadableDocumentError(options.operation, err);
  }
}

export async function withRebuildDocument<T>(
  bytes: Uint8Array | ArrayBuffer,
  options: OpenForRebuildOptions,
  body: (opened: OpenedForRebuild) => Promise<T> | T
): Promise<T> {
  return body(await openForRebuild(bytes, options));
}
