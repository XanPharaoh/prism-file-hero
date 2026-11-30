import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { getToolById } from '../src/registry/toolRegistry';
import { countPdfPages, intakeFiles } from '../services/fileIntake';

const PASSWORD = 'unlock-correct-password';

async function protectedPdf(): Promise<File> {
  const document = await PDFDocument.create();
  document.addPage([200, 200]);
  document.addPage([300, 300]);
  const bytes = await encryptPDF(
    await document.save(),
    PASSWORD,
    'unlock-owner-password',
  );
  return new File([bytes], 'protected.pdf', { type: 'application/pdf' });
}

describe('file intake for password-protected PDFs', () => {
  it('defers page counting for a protected PDF queued by Unlock PDF', async () => {
    const file = await protectedPdf();
    const tool = getToolById('unlock-pdf');
    expect(tool).toBeDefined();

    const intake = await intakeFiles(tool!, [file], 0);

    expect(intake.accepted).toEqual([file]);
    expect(intake.pages).toBe(0);
    expect(intake.warnings).toEqual([]);
  });

  it('establishes the real page count when the password is available', async () => {
    const file = await protectedPdf();

    await expect(countPdfPages(file, PASSWORD)).resolves.toBe(2);
    await expect(countPdfPages(file, 'wrong-password')).rejects.toThrow(/supplied password is incorrect/i);
  });

  it('still refuses a protected PDF for unrelated tools', async () => {
    const file = await protectedPdf();
    const tool = getToolById('merge');
    expect(tool).toBeDefined();

    await expect(intakeFiles(tool!, [file], 0)).rejects.toThrow(/needs the password for this PDF/i);
  });
});
