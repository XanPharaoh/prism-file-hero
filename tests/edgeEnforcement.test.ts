import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/authService', () => ({ getAuthToken: vi.fn(async () => 'token') }));
vi.mock('../services/apiConfig', () => ({ WORKER_BASE_URL: 'https://worker.example' }));

const { checkExecutionAuthorization } = await import('../services/edgeEnforcement');

afterEach(() => vi.unstubAllGlobals());

describe('execution authorization fails closed', () => {
  for (const status of [401, 403, 429, 500]) {
    it(`denies execution on HTTP ${status}`, async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'no' }), { status })));
      const result = await checkExecutionAuthorization('pdf-to-excel', 1);
      expect(result.allowed).toBe(false);
    });
  }

  it('denies execution when a 200 response does not explicitly allow it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ plan: 'pro' }), { status: 200 })));
    const result = await checkExecutionAuthorization('pdf-to-excel', 1);
    expect(result.allowed).toBe(false);
  });
});
