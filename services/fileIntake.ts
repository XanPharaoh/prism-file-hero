import type { ToolHandler } from '../src/types';
import { openForRead, PasswordRequiredError } from './pdf/intake';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

/**
 * Page count of a PDF. Non-PDF input is 0 by type; a PDF that cannot be opened is reported as such
 * rather than counted as 0 — "0 pages" must mean the document has no pages, or the quota gate bills
 * the wrong number and the UI shows an unreadable file as an empty one.
 */
export async function countPdfPages(file: File, password?: string): Promise<number> {
  if (file.type !== 'application/pdf') return 0;
  const opened = await openForRead(new Uint8Array(await file.arrayBuffer()), {
    operation: `Reading ${file.name}`,
    password,
  });
  try {
    return opened.pageCount;
  } finally {
    await opened.release();
  }
}

export interface FileIntake {
  accepted: File[];
  pages: number;
  warnings: string[];
}

/**
 * Single intake path for every entry point (workspace dropzone and tool landing page).
 * The page total it returns is what the quota gate measures a run against, so an entry
 * point that skipped it would both show "0 pages" and under-report usage. Unlock PDF is
 * the sole exception: a user-locked file is queued with 0 pages until its password screen
 * can establish the real count before execution.
 */
export async function intakeFiles(
  tool: ToolHandler,
  files: File[],
  currentBatchSize: number
): Promise<FileIntake> {
  const warnings: string[] = [];

  const typed = files.filter((file) => tool.allowedFileTypes.includes(file.type));
  if (typed.length !== files.length) warnings.push(`Some files are not supported by ${tool.name}.`);

  const sized = typed.filter((file) => file.size <= MAX_FILE_SIZE);
  if (sized.length !== typed.length) warnings.push('Some files exceed the 50MB limit.');

  const remainingSlots = tool.maxFiles > 0 ? Math.max(0, tool.maxFiles - currentBatchSize) : Infinity;
  const accepted = sized.slice(0, remainingSlots);
  if (accepted.length !== sized.length) {
    warnings.push(`${tool.name} accepts a maximum of ${tool.maxFiles} file${tool.maxFiles === 1 ? '' : 's'}.`);
  }

  let pages = 0;
  for (const file of accepted) {
    try {
      pages += await countPdfPages(file);
    } catch (error) {
      // Unlock PDF collects the password on the next screen. Only that tool may defer the
      // count; every other password-protected upload still fails intake here.
      if (tool.id !== 'unlock-pdf' || !(error instanceof PasswordRequiredError)) throw error;
    }
  }

  return { accepted, pages, warnings };
}
