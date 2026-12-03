import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  isFreeTool,
  isAiTool,
  isProTool,
  TOOL_COSTS,
  LOCAL_PER_TOOL_LIMIT,
  LOCAL_GLOBAL_CAP,
  AI_PER_TOOL_LIMIT,
  AI_GLOBAL_CAP,
  PLAN_LIMITS,
  getPerToolLimit,
  getGlobalCap,
  getCurrentWeekKey,
} from '../services/usageConfig';
import {
  getGuestTaskCount,
  incrementGuestTaskCount,
  canGuestPerformTask,
  resetGuestTaskCount,
} from '../services/usageTrackingService';

describe('Tool Tier Classification', () => {
  it('identifies everyday tools as standard free tools', () => {
    expect(isFreeTool('merge')).toBe(true);
    expect(isFreeTool('split')).toBe(true);
    expect(isFreeTool('compress')).toBe(true);
  });

  it('identifies no tool in the catalogue as an AI tool', () => {
    expect(isAiTool('bank-statement-to-xlsx')).toBe(false);
    expect(isAiTool('pdf-to-excel')).toBe(false);
    expect(isAiTool('ocr')).toBe(false);
    expect(isAiTool('redact')).toBe(false);
  });

  it('has valid tool cost entries with category and featureType', () => {
    expect(TOOL_COSTS['merge'].category).toBe('free');
    expect(TOOL_COSTS['bank-statement-to-xlsx'].category).toBe('free');
    expect(TOOL_COSTS['bank-statement-to-xlsx'].featureType).toBe('local');
  });

  it('provides isProTool helper that finds no AI-backed premium tool', () => {
    expect(isProTool('bank-statement-to-xlsx')).toBe(false);
    expect(isProTool('ocr')).toBe(false);
    expect(isProTool('redact')).toBe(false);
    expect(isProTool('merge')).toBe(false);
    // The password tools still carry the hard-coded entitlement flag; Plan B removes it with the plans.
    expect(isProTool('protect')).toBe(true);
    expect(isProTool('unlock-pdf')).toBe(true);
  });
});

describe('Freemium Quota Limits', () => {  it('enforces 1 weekly operation for free tier (3/month scaled ×12/52)', () => {
    expect(LOCAL_PER_TOOL_LIMIT).toBe(3);
    expect(LOCAL_GLOBAL_CAP).toBe(3);
    expect(PLAN_LIMITS.free.operations).toBe(1);
  });

  it('locks AI tools on free tier', () => {
    expect(AI_PER_TOOL_LIMIT).toBe(0);
    expect(AI_GLOBAL_CAP).toBe(0);
    expect(PLAN_LIMITS.free.aiPages).toBe(0);
  });

  it('maintains pro tier limits, scaled to the weekly bucket', () => {
    expect(PLAN_LIMITS.pro.operations).toBe(-1);
    expect(PLAN_LIMITS.pro.aiPages).toBe(115);
  });

  // The deployed `check_usage_limit` answers free with tool_limit 2 / global_cap 6 for
  // feature_type 'ai' and paid plans with -1: a Professional plan is bounded by its
  // 115-page weekly budget, not by a 6-page day ("Unlimited daily operations", site/pricing.html).
  it('gives paid tiers no daily ceiling and keeps the free tier ceilings', () => {
    expect(getPerToolLimit('ai', 'free')).toBe(0);
    expect(getGlobalCap('ai', 'free')).toBe(0);
    expect(getPerToolLimit('ai', 'pro')).toBe(-1);
    expect(getGlobalCap('ai', 'pro')).toBe(-1);
    expect(getPerToolLimit('local', 'pro')).toBe(-1);
    expect(getGlobalCap('local', 'business')).toBe(-1);
  });

  it('fails closed for a caller that does not name a plan', () => {
    expect(getPerToolLimit('ai')).toBe(AI_PER_TOOL_LIMIT);
    expect(getGlobalCap('ai')).toBe(AI_GLOBAL_CAP);
  });
});

describe('Guest Task Quota in localStorage', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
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

  it('allows 1 free guest task before requiring sign in', () => {
    expect(getGuestTaskCount()).toBe(0);
    expect(canGuestPerformTask()).toBe(true);

    incrementGuestTaskCount();
    expect(getGuestTaskCount()).toBe(1);
    expect(canGuestPerformTask()).toBe(false);

    resetGuestTaskCount();
    expect(getGuestTaskCount()).toBe(0);
    expect(canGuestPerformTask()).toBe(true);
  });
});

describe('the weekly quota bucket', () => {
  it('uses the SAST Monday date as the key, at the SAST boundary — same instant for everybody', () => {
    expect(getCurrentWeekKey(new Date('2026-12-02T10:00:00Z'))).toBe('2026-11-30'); // Wed → that Monday
    expect(getCurrentWeekKey(new Date('2026-11-29T23:59:59+02:00'))).toBe('2026-11-23'); // Sun 23:59 SAST
    expect(getCurrentWeekKey(new Date('2026-11-30T00:00:00+02:00'))).toBe('2026-11-30'); // Mon 00:00 SAST flips
    expect(getCurrentWeekKey(new Date('2026-11-29T21:59:59Z'))).toBe('2026-11-23'); // Sun 23:59 SAST, in UTC
    expect(getCurrentWeekKey(new Date('2026-11-29T22:00:00Z'))).toBe('2026-11-30'); // Mon 00:00 SAST, in UTC
  });
});
