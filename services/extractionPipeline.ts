import { withReadDocument } from './pdf/intake';

/**
 * Universal Financial Document Extraction Pipeline
 * Multi-strategy extraction with confidence scoring and fallback chains
 */

export interface ExtractionResult {
  rows: Record<string, any>[];
  metadata: {
    documentType: DocumentType;
    confidence: number;
    extractionMethod: 'text-layer' | 'ocr' | 'vision-ai' | 'hybrid';
    pagesProcessed: number;
    tablesDetected: number;
  };
  rawText?: string;
  tables?: DetectedTable[];
}

export interface DetectedTable {
  pageIndex: number;
  boundingBox: { x: number; y: number; width: number; height: number };
  rows: string[][];
  headers: string[];
  confidence: number;
}

export interface ExtractionOptions {
  docType?: DocumentType;
  openingBalance?: string;
  password?: string;
  enhanceForOcr?: boolean;
}

export type DocumentType =
  | 'bank-statement'
  | 'invoice'
  | 'financial-report'
  | 'data-collection'
  | 'receipt'
  | 'tax-document'
  | 'contract'
  | 'inventory'
  | 'unknown';

export type ExtractionStrategy = (
  file: File,
  docType: DocumentType,
  options: ExtractionOptions
) => Promise<ExtractionResult>;

/**
 * Main extraction orchestrator - tries multiple strategies in sequence
 * Returns first result with confidence > 0.8, or best effort
 */
export async function extractDocument(
  file: File,
  options: ExtractionOptions
): Promise<ExtractionResult> {
  // Phase 1: Document Type Detection (if not provided)
  const docType = options.docType || await detectDocumentType(file);

  // Phase 2: Multi-Strategy Extraction. Every strategy below is local: the table is read
  // from the bytes the user supplied, or the document is OCR'd. Nothing sends a page to a provider.
  const strategies: ExtractionStrategy[] = [
    extractFromTextLayer,
    extractFromOCR,
  ];

  let bestResult: ExtractionResult | null = null;
  let bestConfidence = 0;

  for (const strategy of strategies) {
    try {
      const result = await strategy(file, docType, options);
      
      // Return immediately if confidence is high enough
      if (result.metadata.confidence > 0.8) {
        return result;
      }

      // Track best result for fallback
      if (result.metadata.confidence > bestConfidence) {
        bestConfidence = result.metadata.confidence;
        bestResult = result;
      }
    } catch (error) {
      console.warn(`Strategy ${strategy.name} failed:`, error);
      continue;
    }
  }

  // Phase 3: Return best result or fallback to low-confidence extraction
  if (bestResult) {
    return bestResult;
  }

  return await extractWithLowConfidence(file, docType);
}

/**
 * Document Type Detection using keyword analysis
 */
async function detectDocumentType(file: File): Promise<DocumentType> {
  try {
    return await withReadDocument(await file.arrayBuffer(), { operation: 'Document type detection' }, async (opened) => {
      const pdf = opened.pdf;
      // Extract text from first 2 pages for classification
      let fullText = '';
      for (let i = 1; i <= Math.min(2, pdf.numPages); i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        fullText += textContent.items.map((item: any) => item.str).join(' ') + '\n';
      }

      return classifyDocumentType(fullText);
    });
  } catch (error) {
    console.error('Document type detection failed:', error);
    return 'unknown';
  }
}

function classifyDocumentType(text: string): DocumentType {
  const textLower = text.toLowerCase();

  // Keyword-based classification with scoring
  const patterns: Partial<Record<DocumentType, string[]>> = {
    'bank-statement': [
      'statement', 'account', 'balance', 'transaction', 'debit', 'credit',
      'opening balance', 'closing balance', 'bank', 'account number',
      'tran list', 'statement period'
    ],
    'invoice': [
      'invoice', 'bill to', 'ship to', 'invoice number', 'due date',
      'subtotal', 'tax', 'total due', 'payment terms', 'vendor',
      'purchase order'
    ],
    'financial-report': [
      'profit and loss', 'p&l', 'balance sheet', 'cash flow',
      'income statement', 'assets', 'liabilities', 'equity', 'revenue',
      'operating expenses'
    ],
    'receipt': [
      'receipt', 'thank you', 'change due', 'subtotal', 'tax',
      'total', 'cash', 'credit card', 'store', 'payment method'
    ],
    'tax-document': [
      'w-2', '1099', 'tax return', 'irs', 'social security',
      'wages', 'federal tax', 'state tax', 'taxable income'
    ],
    'contract': [
      'agreement', 'contract', 'party', 'terms', 'conditions',
      'payment schedule', 'milestone', 'deliverable', 'effective date'
    ],
    'inventory': [
      'inventory', 'stock', 'sku', 'quantity', 'unit price',
      'total value', 'item', 'description', 'warehouse'
    ],
    'data-collection': [
      'survey', 'questionnaire', 'response', 'participant',
      'data collection', 'form', 'field', 'entry'
    ]
  };

  // Score each document type
  const scores: Record<string, number> = {};
  for (const [docType, keywords] of Object.entries(patterns)) {
    scores[docType] = keywords.filter(kw => textLower.includes(kw)).length;
  }

  // Return highest scoring type
  const maxScore = Math.max(...Object.values(scores));
  if (maxScore < 3) return 'unknown';

  const bestMatch = Object.entries(scores).find(([_, score]) => score === maxScore);
  return (bestMatch?.[0] as DocumentType) || 'unknown';
}

/**
 * Strategy 1: Spatial TSR Engine (2D coordinate-based Table Structure Recognition)
 * Replaces regex-based text layer extraction with geometric grid analysis
 */
async function extractFromTextLayer(
  file: File,
  docType: DocumentType,
  options: ExtractionOptions
): Promise<ExtractionResult> {
  try {
    // 1. Run the Spatial TSR Engine
    const { extractSpatialMatrix } = await import('./spatialTableExtractor');
    const { matrix, headers, confidence } = await extractSpatialMatrix(file, docType);

    if (matrix.length === 0) {
      throw new Error('Spatial matrix is empty');
    }

    // 2. Run the Semantic Cell Parser (LLM as a cleaner, not an extractor)
    const { parseMatrix } = await import('./semanticCellParser');
    const structuredRows = parseMatrix(matrix, headers, docType);

    // If the cell parser produced no usable rows, force low confidence so the
    // pipeline falls through to OCR/Vision instead of returning an empty result.
    const effectiveConfidence = structuredRows.length === 0 ? 0 : confidence;

    return {
      rows: structuredRows,
      metadata: {
        documentType: docType,
        confidence: effectiveConfidence, // Dynamic confidence from spatial engine (0..0.95)
        extractionMethod: 'text-layer',
        pagesProcessed: 0, // Handled internally
        tablesDetected: 1
      },
      rawText: undefined,
      tables: undefined
    };
  } catch (error) {
    console.warn('Spatial extraction failed, falling back to next strategy:', error);
    throw error; // Let the pipeline catch the next strategy
  }
}

/**
 * Strategy 2: Extract using OCR (for scanned documents)
 */
async function extractFromOCR(
  file: File,
  docType: DocumentType,
  options: ExtractionOptions
): Promise<ExtractionResult> {
  const { extractWithOCR } = await import('./ocrService');
  
  // Verify the function exists before calling
  if (typeof extractWithOCR !== 'function') {
    throw new Error('extractWithOCR not found in ocrService');
  }
  
  return await extractWithOCR(file, docType, options);
}


/**
 * Fallback: Extract with low confidence when all strategies fail
 */
async function extractWithLowConfidence(
  file: File,
  docType: DocumentType
): Promise<ExtractionResult> {
  try {
    // Last resort: a plain table read over whatever text the PDF carries.
    const { extractTable } = await import('./tableExtractor');
    const table = await extractTable(file);

    const rows = table.rows.map(row => {
      const obj: Record<string, any> = {};
      table.headers.forEach((header, i) => {
        obj[header] = row[i] ?? '';
      });
      return obj;
    });

    return {
      rows,
      metadata: {
        documentType: docType,
        confidence: 0.2,
        extractionMethod: 'text-layer',
        pagesProcessed: 0,
        tablesDetected: rows.length > 0 ? 1 : 0
      }
    };
  } catch (error) {
    console.error('Low-confidence extraction failed:', error);
    return {
      rows: [],
      metadata: {
        documentType: docType,
        confidence: 0,
        extractionMethod: 'text-layer',
        pagesProcessed: 0,
        tablesDetected: 0
      }
    };
  }
}