import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pdfjsLib } from '../services/pdfjsClient';
import { validatePDF, hasCompressionIssues } from '../services/pdfValidator';

vi.mock('../services/pdfjsClient', () => ({
  pdfjsLib: { getDocument: vi.fn() },
}));

describe('pdfValidator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hasCompressionIssues returns true for non-PDF bytes', async () => {
    const file = new File([new Uint8Array([0, 1, 2, 3])], 'bad.pdf', { type: 'application/pdf' });
    await expect(hasCompressionIssues(file)).resolves.toBe(true);
  });

  it('validatePDF returns unprocessable result when getDocument rejects with flate error', async () => {
    (pdfjsLib.getDocument as any).mockReturnValue({
      promise: Promise.reject(new Error('FormatError: Unknown compression method in flate stream')),
    });

    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], 'broken.pdf', {
      type: 'application/pdf',
    });
    const result = await validatePDF(file);
    expect(result.canExtract).toBe(false);
    expect(result.suggestedAction).toMatch(/compression|re-saving|different format/i);
    expect(result.issues.some((i) => /compression/i.test(i))).toBe(true);
  });

  it('validatePDF returns password message for password errors', async () => {
    const passwordError = Object.assign(new Error('Password required to open this PDF'), { name: 'PasswordException', code: 1 });
    (pdfjsLib.getDocument as any).mockReturnValue({ promise: Promise.reject(passwordError) });

    const bytes = readFileSync(path.resolve(__dirname, 'fixtures/statements/UserLocked_Sample.pdf'));
    const file = new File([bytes as BlobPart], 'locked.pdf', { type: 'application/pdf' });
    const result = await validatePDF(file);
    expect(result.canExtract).toBe(false);
    expect(result.suggestedAction).toMatch(/password/i);
  });
});
