import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PDFDocument } from 'pdf-lib';

vi.mock('../services/authService', () => ({
    getAuthToken: vi.fn().mockResolvedValue('test-token'),
}));

vi.mock('../services/internalDeviceAuth', () => ({
    getInternalAiHeaders: vi.fn().mockResolvedValue({
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-internal-token',
    }),
}));

// ──────────────────────────────────────────────────
// Mock pdfjs-dist (canvas-dependent)
// ──────────────────────────────────────────────────
vi.mock('pdfjs-dist', () => ({
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument: vi.fn().mockReturnValue({
        promise: Promise.resolve({
            numPages: 1,
            getPage: vi.fn().mockResolvedValue({
                getViewport: vi.fn().mockReturnValue({ width: 612, height: 792 }),
                render: vi.fn().mockReturnValue({ promise: Promise.resolve() }),
            }),
        }),
    }),
}));

// Mock encryptPDF
vi.mock('@pdfsmaller/pdf-encrypt-lite', () => ({
    encryptPDF: vi.fn().mockImplementation(async (bytes: Uint8Array) => bytes),
}));

// Mock global fetch
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

import { createTextPdf } from '../services/pdfService';

// Helper: create a Groq-like API response
function groqResponse(content: any) {
    return {
        ok: true,
        json: () => Promise.resolve({
            choices: [{ message: { content: JSON.stringify(content) } }],
        }),
    };
}

// ──────────────────────────────────────────────────
// INTEGRATION TESTS: OCR Pipeline & Recent Fixes
// ──────────────────────────────────────────────────

describe('Integration: OCR Pipeline', () => {
    beforeEach(() => {
        mockFetch.mockReset();
    });

    // ─── createTextPdf ─────────────────────────────
    describe('createTextPdf', () => {
        it('should create a valid PDF from plain text', async () => {
            // Arrange
            const text = 'Hello World\nLine two\nLine three';

            // Act
            const blob = await createTextPdf(text);

            // Assert
            expect(blob).toBeInstanceOf(Blob);
            expect(blob.type).toBe('application/pdf');
            expect(blob.size).toBeGreaterThan(0);

            // Verify it's a valid PDF by loading it
            const doc = await PDFDocument.load(await blob.arrayBuffer());
            expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
        });

        it('should include title when provided', async () => {
            // Arrange
            const text = 'Some transaction data';

            // Act
            const blob = await createTextPdf(text, 'OCR: November Statement.pdf');

            // Assert
            const doc = await PDFDocument.load(await blob.arrayBuffer());
            expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
            expect(blob.size).toBeGreaterThan(100);
        });

        it('should handle empty text without crashing', async () => {
            // Act
            const blob = await createTextPdf('');

            // Assert
            expect(blob).toBeInstanceOf(Blob);
            const doc = await PDFDocument.load(await blob.arrayBuffer());
            expect(doc.getPageCount()).toBe(1);
        });

        it('should paginate long text into multiple pages', async () => {
            // Arrange: 200 lines should exceed one A4 page
            const lines = Array.from({ length: 200 }, (_, i) => `Transaction ${i + 1}: R${(Math.random() * 1000).toFixed(2)}`);
            const text = lines.join('\n');

            // Act
            const blob = await createTextPdf(text, 'Bank Statement');

            // Assert: should have more than 1 page
            const doc = await PDFDocument.load(await blob.arrayBuffer());
            expect(doc.getPageCount()).toBeGreaterThan(1);
        });

        it('should handle Markdown headers and separators', async () => {
            // Arrange
            const text = [
                '# Statement Summary',
                '## Account Details',
                'Account: 123456789',
                '---',
                '### Transactions',
                '| Date | Description | Amount |',
                '| 2024-11-01 | Groceries | R150.00 |',
                '| 2024-11-02 | Fuel | R850.00 |',
            ].join('\n');

            // Act
            const blob = await createTextPdf(text, 'November Statement OCR');

            // Assert
            expect(blob).toBeInstanceOf(Blob);
            const doc = await PDFDocument.load(await blob.arrayBuffer());
            expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
        });

        it('should handle very long lines with word wrapping', async () => {
            // Arrange: a single line with 500+ characters
            const longLine = 'This is a very long transaction description that includes extensive details about the purchase including the merchant name, location, reference number, and various other metadata fields that would normally be truncated '.repeat(5);

            // Act
            const blob = await createTextPdf(longLine);

            // Assert: should not crash, should produce valid PDF
            expect(blob).toBeInstanceOf(Blob);
            const doc = await PDFDocument.load(await blob.arrayBuffer());
            expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
        });
    });

});
