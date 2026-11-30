import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseMatrixWithLLM } from '../services/semanticCellParser';

afterEach(() => vi.unstubAllGlobals());

describe('semantic cell parser cloud consent', () => {
  it('maps rows locally and never calls the network when cloud AI is not explicitly enabled', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const rows = await parseMatrixWithLLM(
      [
        ['01 Sep', 'Salary', '48 200,00', '112 480,14'],
        ['03 Sep', 'Card · Shoprite', '1 240,50', '111 239,64'],
      ],
      ['Date', 'Description', 'Amount', 'Balance'],
      'bank-statement',
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(rows).toHaveLength(2);
    expect(rows[0].Date).toMatch(/^\d{4}-09-01$/);
    expect(rows[0].Description).toContain('Salary');
    expect(rows[0].Balance).toBe(112480.14);
  });
});
