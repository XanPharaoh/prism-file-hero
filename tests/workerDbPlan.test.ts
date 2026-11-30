import { afterEach, describe, expect, it, vi } from 'vitest';
import { getUserPlan } from '../worker/src/db';

afterEach(() => vi.unstubAllGlobals());

describe('Worker plan lookup uses payment coverage', () => {
  it('returns the server-derived entitlement plan', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([{ entitled: true, plan: 'pro' }]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getUserPlan({ SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'service' }, 'user-1')).resolves.toBe('pro');
    expect(fetchMock.mock.calls[0][0]).toContain('/rest/v1/rpc/get_user_entitlement');
  });

  it('returns free when current payment coverage is absent', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([{ entitled: false, plan: 'free' }]), { status: 200 })));
    await expect(getUserPlan({ SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'service' }, 'user-1')).resolves.toBe('free');
  });
});
