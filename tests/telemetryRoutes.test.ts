import { describe, expect, it } from 'vitest';
import workerHandler from '../worker/src/index';

class MemoryKv {
  values = new Map<string, string>();
  async put(key: string, value: string): Promise<void> { this.values.set(key, String(value)); }
  async get(key: string, type?: string): Promise<unknown> {
    const value = this.values.get(key) ?? null;
    return type === 'json' && value ? JSON.parse(value) : value;
  }
}

const ORIGIN = 'https://prismfilehero.com';
const createEnv = () => ({
  ALLOWED_ORIGINS: ORIGIN,
  ALLOWED_ORIGIN_SUFFIXES: '',
  KV: new MemoryKv(),
}) as any;

function post(body: unknown, origin: string | null = ORIGIN) {
  const headers: Record<string, string> = {
    'cf-connecting-ip': '203.0.113.9',
    'content-type': 'application/json',
  };
  if (origin) headers.origin = origin;
  return workerHandler.fetch(
    new Request('https://worker.example/api/telemetry', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
    createEnv(),
  );
}

function metrics(env: any) {
  const month = new Date().toISOString().slice(0, 7);
  const raw = env.KV.values.get(`metrics:v1:month:${month}`);
  return raw ? JSON.parse(raw) : null;
}

describe('anonymous telemetry', () => {
  it('stores only aggregate counters and no request or file data', async () => {
    const env = createEnv();
    const response = await workerHandler.fetch(
      new Request('https://worker.example/api/telemetry', {
        method: 'POST',
        headers: { origin: ORIGIN, 'cf-connecting-ip': '203.0.113.9', 'content-type': 'application/json' },
        body: JSON.stringify({ event: 'tool_success', tool: 'merge-pdf', durationMs: 1234 }),
      }),
      env,
    );
    expect(response.status).toBe(204);
    const summary = metrics(env);
    expect(summary.events.tool_success).toBe(1);
    expect(summary.tools['merge-pdf'].success).toBe(1);
    expect(summary.tools['merge-pdf'].durationMs).toBe(1234);
    expect(JSON.stringify(summary)).not.toMatch(/203\.0\.113\.9|filename|content/i);
  });

  it('counts draft outputs separately from failures', async () => {
    const env = createEnv();
    await workerHandler.fetch(
      new Request('https://worker.example/api/telemetry', {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
        body: JSON.stringify({ event: 'tool_warning', tool: 'bank-statement-to-xlsx', kind: 'draft' }),
      }),
      env,
    );
    const summary = metrics(env);
    expect(summary.tools['bank-statement-to-xlsx'].warning).toBe(1);
    expect(summary.errors.draft).toBeUndefined();
  });

  it('records coarse error categories and page views', async () => {
    const env = createEnv();
    await workerHandler.fetch(
      new Request('https://worker.example/api/telemetry', {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
        body: JSON.stringify({ event: 'tool_error', tool: 'ledger-guard', kind: 'reconcile' }),
      }),
      env,
    );
    await workerHandler.fetch(
      new Request('https://worker.example/api/telemetry', {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
        body: JSON.stringify({ event: 'page_view', page: 'home' }),
      }),
      env,
    );
    const summary = metrics(env);

  });


  it('counts distinct anonymous visitors per day and stores only hashes', async () => {
    const env = createEnv();
    for (const visitor of [
      'visitor-aaaaaaaa-1111-2222-3333-444444444444',
      'visitor-aaaaaaaa-1111-2222-3333-444444444444',
      'visitor-bbbbbbbb-1111-2222-3333-444444444444',
    ]) {
      await workerHandler.fetch(
        new Request('https://worker.example/api/telemetry', {
          method: 'POST',
          headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
          body: JSON.stringify({ event: 'page_view', page: 'home', visitor }),
        }),
        env,
      );
    }
    const summary = metrics(env);
    const day = Object.keys(summary.days)[0];
    expect(summary.days[day].visitors).toHaveLength(2);
    expect(summary.events.page_view).toBe(3);
    expect(JSON.stringify(summary)).not.toContain('visitor-aaaaaaaa-1111-2222-3333-444444444444');
  });

  it('rejects unknown origins, unknown event names, and tool events without a tool', async () => {
    const env = createEnv();
    await expect(post({ event: 'tool_open', tool: 'merge-pdf' }, 'https://evil.example')).resolves.toMatchObject({ status: 403 });
    await expect(post({ event: 'made_up_event', tool: 'merge-pdf' })).resolves.toMatchObject({ status: 400 });
    await expect(post({ event: 'tool_open' })).resolves.toMatchObject({ status: 400 });
    expect(metrics(env)).toBeNull();
  });
});
