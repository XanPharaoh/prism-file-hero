import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Force the public distribution so the limit-checking logic is always exercised
// regardless of the VITE_DISTRIBUTION env var at build time.
vi.mock('../src/config/distribution', () => ({
  distribution: 'public',
  isInternalDesktopDistribution: false,
  isPublicDistribution: true,
}));

import { checkLimit } from '../services/usageTrackingService';

const CACHE_KEY = 'pfh_usage_cache_v2';
const storage = new Map<string, string>();

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});

afterEach(() => {
  storage.clear();
  vi.unstubAllGlobals();
});

describe('usageTrackingService', () => {
  // A hybrid tool that is running locally must not be blocked by the cloud-page ceilings: the
  // pages it books are the provider's, and only the AI worker knows whether it was called.
  it('governs a statement run by the local ceilings, not the cloud budget', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      userId: null,
      expiresAt: Date.now() + 60_000,
      summary: {
        plan: 'free',
        localGlobalUsed: 0,
        localGlobalCap: 15,
        aiGlobalUsed: 0,
        aiGlobalCap: 6,
        toolBreakdown: {},
        nextResetUtc: new Date(Date.now() + 60_000).toISOString(),
        aiPagesUsed: 0,
        aiPagesLimit: 10,
        operationsUsed: 0,
        operationsLimit: 50,
        byTool: {},
        localPagesUsedToday: 14,
        aiPagesUsedToday: 6,
      },
    }));

    const bank = await checkLimit('bank-statement-to-xlsx', 3, null);
    expect(bank.allowed).toBe(true);
    expect(bank.daily?.featureType).toBe('local');

    // Nothing escalates to a provider any more, so no statement run is metered as cloud work.
    const generic = await checkLimit('pdf-to-excel', 3, null);
    expect(generic.allowed).toBe(true);
    expect(generic.daily?.featureType).toBe('local');
  });

  it('allows standard free tools within freemium operations limit', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      userId: null,
      expiresAt: Date.now() + 60_000,
      summary: {
        plan: 'free',
        localGlobalUsed: 0,
        localGlobalCap: 3,
        aiGlobalUsed: 0,
        aiGlobalCap: 0,
        toolBreakdown: {},
        nextResetUtc: new Date(Date.now() + 60_000).toISOString(),
        aiPagesUsed: 0,
        aiPagesLimit: 0,
        operationsUsed: 0,
        operationsLimit: 3,
        byTool: {},
        localPagesUsedToday: 0,
        aiPagesUsedToday: 0,
      },
    }));

    const result = await checkLimit('merge', 1, null);
    expect(result.allowed).toBe(true);
    expect(result.daily?.featureType).toBe('local');
  });

  it('blocks standard free tools when freemium operations limit is reached', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      userId: null,
      expiresAt: Date.now() + 60_000,
      summary: {
        plan: 'free',
        localGlobalUsed: 3,
        localGlobalCap: 3,
        aiGlobalUsed: 0,
        aiGlobalCap: 0,
        toolBreakdown: {},
        nextResetUtc: new Date(Date.now() + 60_000).toISOString(),
        aiPagesUsed: 0,
        aiPagesLimit: 0,
        operationsUsed: 1,
        operationsLimit: 1,
        byTool: {},
        localPagesUsedToday: 3,
        aiPagesUsedToday: 0,
      },
    }));

    const result = await checkLimit('merge', 1, null);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('Weekly operation limit reached.');
  });

  // Regression: the daily AI ceiling used to be read as the free-tier lockout (0) for
  // every plan, so a paid user was denied by the browser after the backend allowed it.
  it('keeps a paid user past the free tier daily ceiling on a local statement run', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      userId: null,
      expiresAt: Date.now() + 60_000,
      summary: {
        plan: 'pro',
        localGlobalUsed: 0,
        localGlobalCap: 3,
        aiGlobalUsed: 100,
        aiGlobalCap: -1,
        toolBreakdown: { 'bank-statement-to-xlsx': 100 },
        nextResetUtc: new Date(Date.now() + 60_000).toISOString(),
        aiPagesUsed: 100,
        aiPagesLimit: 115,
        operationsUsed: 12,
        operationsLimit: -1,
        byTool: {},
        localPagesUsedToday: 0,
        aiPagesUsedToday: 100,
      },
    }));

    const result = await checkLimit('bank-statement-to-xlsx', 10, null);
    expect(result.allowed).toBe(true);
  });
});
