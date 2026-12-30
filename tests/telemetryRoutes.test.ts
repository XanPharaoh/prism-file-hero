/**
 * The telemetry route counts a product that has no accounts, so two things have to hold at once: nothing
 * personal may be stored, and an accepted event may not quietly disappear.
 *
 * The second half is the reason the Worker writes one immutable key per event. KV has no atomic increment,
 * so the earlier shared monthly blob — read, edited, written back by every event — dropped concurrent
 * events. That loss was measured against production on 2026-12-30: ten events all answered 204 and left one
 * trace. These tests hold the shape the report depends on, so a future change cannot silently reintroduce it.
 */
import { describe, expect, it } from 'vitest';
import workerHandler from '../worker/src/index';
import { aggregateTelemetry, telemetryEventPrefix } from '../scripts/lib/telemetry-aggregate.mjs';

class MemoryKv {
  values = new Map<string, string>();
  async put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void> {
    this.values.set(key, String(value));
    this.ttls = { ...(this.ttls ?? {}), [key]: opts?.expirationTtl };
  }
  async get(key: string, type?: string): Promise<unknown> {
    const value = this.values.get(key) ?? null;
    return type === 'json' && value ? JSON.parse(value) : value;
  }
  ttls: Record<string, unknown> = {};
}

const ORIGIN = 'https://prismfilehero.com';
const createEnv = () => ({ ALLOWED_ORIGINS: ORIGIN, ALLOWED_ORIGIN_SUFFIXES: '', KV: new MemoryKv() }) as any;

function send(env: any, body: unknown) {
  return workerHandler.fetch(
    new Request('https://worker.example/api/telemetry', {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
      body: JSON.stringify(body),
    }),
    env,
  );
}

function post(body: unknown, origin: string | null = ORIGIN) {
  const env = createEnv();
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' };
  if (origin) headers.origin = origin;
  return workerHandler.fetch(
    new Request('https://worker.example/api/telemetry', { method: 'POST', headers, body: JSON.stringify(body) }),
    env,
  );
}

/** Every accepted event owns a key; nothing is edited in place. */
function records(env: any) {
  return [...env.KV.values.entries()]
    .filter(([key]) => key.startsWith('metrics:v1:evt:'))
    .map(([key, value]) => ({ key, ...(JSON.parse(value) as Record<string, unknown>) }));
}

const summaryOf = (env: any) => aggregateTelemetry(records(env));

describe('anonymous telemetry', () => {
  it('writes one key per event so concurrent events cannot overwrite each other', async () => {
    const env = createEnv();
    const responses = await Promise.all(
      Array.from({ length: 12 }, () => send(env, { event: 'tool_run', tool: 'merge-pdf' })),
    );
    expect(responses.every((r) => r.status === 204)).toBe(true);

    const written = records(env);
    expect(written).toHaveLength(12);
    expect(new Set(written.map((r) => r.key)).size, 'two events shared a key and one would be lost').toBe(12);
    expect(summaryOf(env).events.tool_run).toBe(12);
    expect(summaryOf(env).tools['merge-pdf'].run).toBe(12);
  });

  it('keys each event under the month it happened so a month can be listed by prefix', async () => {
    const env = createEnv();
    await send(env, { event: 'page_view', page: 'home' });
    const month = new Date().toISOString().slice(0, 7);
    const [record] = records(env);
    expect(record.key.startsWith(telemetryEventPrefix(month))).toBe(true);
    expect(String(record.at).slice(0, 7)).toBe(month);
  });

  it('stores only aggregate dimensions and no request or file data', async () => {
    const env = createEnv();
    const response = await send(env, { event: 'tool_success', tool: 'merge-pdf', durationMs: 1234 });
    expect(response.status).toBe(204);

    const [record] = records(env);
    expect(record).toMatchObject({ event: 'tool_success', tool: 'merge-pdf', durationMs: 1234 });
    const summary = summaryOf(env);
    expect(summary.tools['merge-pdf'].success).toBe(1);
    expect(summary.tools['merge-pdf'].durationMs).toBe(1234);
    expect(JSON.stringify(records(env))).not.toMatch(/203\.0\.113\.9|filename|content/i);
  });

  it('counts draft outputs separately from failures', async () => {
    const env = createEnv();
    await send(env, { event: 'tool_warning', tool: 'bank-statement-to-xlsx', kind: 'draft' });
    const summary = summaryOf(env);
    expect(summary.tools['bank-statement-to-xlsx'].warning).toBe(1);
    expect(summary.errors.draft).toBeUndefined();
  });

  it('records coarse error categories and page views', async () => {
    const env = createEnv();
    await send(env, { event: 'tool_error', tool: 'ledger-guard', kind: 'reconcile' });
    await send(env, { event: 'page_view', page: 'home' });
    const summary = summaryOf(env);
    expect(summary.errors.reconcile).toBe(1);
    expect(summary.pages.home).toBe(1);
    expect(summary.days[Object.keys(summary.days)[0]].events.tool_error).toBe(1);
  });

  it('counts distinct anonymous visitors per day and stores only hashes', async () => {
    const env = createEnv();
    for (const visitor of [
      'visitor-aaaaaaaa-1111-2222-3333-444444444444',
      'visitor-aaaaaaaa-1111-2222-3333-444444444444',
      'visitor-bbbbbbbb-1111-2222-3333-444444444444',
    ]) {
      await send(env, { event: 'page_view', page: 'home', visitor });
    }
    const summary = summaryOf(env);
    const day = Object.keys(summary.days)[0];
    expect(summary.days[day].visitors).toHaveLength(2);
    expect(summary.events.page_view).toBe(3);
    expect(JSON.stringify(records(env))).not.toContain('visitor-aaaaaaaa-1111-2222-3333-444444444444');
  });

  it('rejects unknown origins, unknown event names, and tool events without a tool', async () => {
    await expect(post({ event: 'tool_open', tool: 'merge-pdf' }, 'https://evil.example')).resolves.toMatchObject({ status: 403 });
    await expect(post({ event: 'made_up_event', tool: 'merge-pdf' })).resolves.toMatchObject({ status: 400 });
    await expect(post({ event: 'tool_open' })).resolves.toMatchObject({ status: 400 });
  });
});
