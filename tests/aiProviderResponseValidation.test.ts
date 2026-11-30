import { webcrypto } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../worker/src/index';
import { issueDeviceToken } from '../worker/src/deviceTokens';

const ISSUER = 'https://clerk.example.test';
const JWKS_URL = `${ISSUER}/.well-known/jwks.json`;
const SUPABASE_URL = 'https://supabase.example.test';
const NVIDIA_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const USER_ID = 'user_ai_validation';

class MemoryKv {
  values = new Map<string, string>();
  async put(key: string, value: string): Promise<void> { this.values.set(key, value); }
  async get(key: string, type?: string): Promise<unknown> {
    const value = this.values.get(key) ?? null;
    return type === 'json' && value ? JSON.parse(value) : value;
  }
  async delete(key: string): Promise<void> { this.values.delete(key); }
}

function base64url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let signingKey: CryptoKey;
let publicJwk: JsonWebKey;
let clerkToken: string;
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

beforeAll(async () => {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  const keys = await webcrypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  signingKey = keys.privateKey;
  publicJwk = { ...await webcrypto.subtle.exportKey('jwk', keys.publicKey), kid: 'ai-validation-key' };
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', kid: publicJwk.kid }));
  const payload = base64url(JSON.stringify({ sub: USER_ID, iss: ISSUER, iat: now, exp: now + 600 }));
  const input = `${header}.${payload}`;
  const signature = await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5', signingKey, new TextEncoder().encode(input));
  clerkToken = `${input}.${base64url(String.fromCharCode(...new Uint8Array(signature)))}`;
});

afterAll(() => {
  if (originalCrypto) Object.defineProperty(globalThis, 'crypto', originalCrypto);
  else delete (globalThis as { crypto?: Crypto }).crypto;
});

let kv: MemoryKv;
let deviceToken: string;
let providerCalls: string[];
let settlements: Array<Record<string, unknown>>;

const baseEnv = () => ({
  NVIDIA_API_KEY: 'nvidia-test-key',
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: 'service-test-key',
  CLERK_JWKS_URL: JWKS_URL,
  CLERK_JWT_ISSUER: ISSUER,
  KV: kv as unknown as KVNamespace,
});

function installProviderResponses(responses: Array<string | Response>): void {
  const pending = [...responses];
  providerCalls = [];
  settlements = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url === JWKS_URL) return Response.json({ keys: [publicJwk] });
    if (url === `${SUPABASE_URL}/rest/v1/rpc/reserve_usage`) {
      return Response.json([{ allowed: true, plan: 'free' }]);
    }
    if (url === `${SUPABASE_URL}/rest/v1/rpc/settle_usage`) {
      settlements.push(JSON.parse(String(init?.body)));
      return new Response('', { status: 200 });
    }
    if (url === NVIDIA_URL || url === GROQ_URL) {
      providerCalls.push(url);
      const next = pending.shift();
      if (next === undefined) throw new Error(`Unexpected provider call to ${url}`);
      return typeof next === 'string' ? new Response(next, { status: 200 }) : next;
    }
    throw new Error(`Unexpected request to ${url}`);
  }));
}

function aiRequest(token = clerkToken, env = baseEnv()): Promise<Response> {
  return worker.fetch(new Request('https://worker.example.test/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      toolId: 'ocr',
      messages: [{
        role: 'user',
        content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgo=' } }],
      }],
    }),
  }), env as never);
}

function expectPaidError(response: Response): void {
  expect(response.status).toBe(502);
  expect(settlements).toEqual([{
    p_request_id: expect.any(String),
    p_status: 'ERROR',
    p_tracking_key: USER_ID,
  }]);
}

beforeEach(async () => {
  kv = new MemoryKv();
  const issued = await issueDeviceToken({ KV: kv as unknown as KVNamespace }, 'AI validation laptop', 1, 2);
  deviceToken = issued!.token;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('paid /api/ai provider response validation', () => {
  it('settles ERROR and returns non-2xx for malformed JSON', async () => {
    installProviderResponses(['not json']);
    const response = await aiRequest();
    expectPaidError(response);
    expect(providerCalls).toEqual([NVIDIA_URL]);
  });

  it.each([
    ['missing choices', {}],
    ['empty choices', { choices: [] }],
    ['missing message', { choices: [{}] }],
    ['missing content', { choices: [{ message: {} }] }],
    ['empty content', { choices: [{ message: { content: '' } }] }],
    ['whitespace content', { choices: [{ message: { content: ' \n\t' } }] }],
  ])('settles ERROR and returns non-2xx for %s', async (_name, payload) => {
    installProviderResponses([JSON.stringify(payload)]);
    const response = await aiRequest();
    expectPaidError(response);
    expect(providerCalls).toEqual([NVIDIA_URL]);
  });

  it.each([
    ['empty data', { data: '' }],
    ['whitespace data', { data: ' \n\t' }],
    ['null data', { data: null }],
  ])('settles ERROR and returns non-2xx for %s', async (_name, payload) => {
    installProviderResponses([JSON.stringify(payload)]);
    const response = await aiRequest();
    expectPaidError(response);
    expect(providerCalls).toEqual([NVIDIA_URL]);
  });

  it('settles SUCCESS and returns valid non-empty content unchanged', async () => {
    const payload = { choices: [{ message: { role: 'assistant', content: 'Extracted document text' } }] };
    installProviderResponses([JSON.stringify(payload)]);
    const response = await aiRequest();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(payload);
    expect(settlements).toEqual([{
      p_request_id: expect.any(String),
      p_status: 'SUCCESS',
      p_tracking_key: USER_ID,
    }]);
  });

  it('accepts a non-empty data string payload', async () => {
    const payload = { data: 'Extracted document text' };
    installProviderResponses([JSON.stringify(payload)]);
    const response = await aiRequest();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(payload);
    expect(settlements[0]?.p_status).toBe('SUCCESS');
  });

  it.each([
    ['malformed JSON', 'not json'],
    ['empty choices content', JSON.stringify({ choices: [{ message: { content: '' } }] })],
    ['empty data', JSON.stringify({ data: '' })],
  ])('falls back after %s and settles SUCCESS only for the valid provider', async (_name, invalidBody) => {
    const validPayload = { choices: [{ message: { content: 'Fallback extracted text' } }] };
    installProviderResponses([invalidBody, JSON.stringify(validPayload)]);
    const response = await aiRequest(clerkToken, { ...baseEnv(), GROQ_API_KEY_1: 'groq-test-key' });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(validPayload);
    expect(providerCalls).toEqual([NVIDIA_URL, GROQ_URL]);
    expect(settlements).toEqual([{
      p_request_id: expect.any(String),
      p_status: 'SUCCESS',
      p_tracking_key: USER_ID,
    }]);
  });

  it('settles ERROR and returns non-2xx when every provider returns empty output', async () => {
    installProviderResponses([
      JSON.stringify({ choices: [{ message: { content: '' } }] }),
      JSON.stringify({ data: '   ' }),
    ]);
    const response = await aiRequest(clerkToken, { ...baseEnv(), GROQ_API_KEY_1: 'groq-test-key' });
    expectPaidError(response);
    expect(providerCalls).toEqual([NVIDIA_URL, GROQ_URL]);
  });
});

describe('internal-device /api/ai provider response validation', () => {
  it.each([
    ['malformed JSON', 'not json'],
    ['empty choices content', JSON.stringify({ choices: [{ message: { content: '' } }] })],
    ['empty data', JSON.stringify({ data: '' })],
  ])('returns non-2xx without billing settlement for %s', async (_name, body) => {
    installProviderResponses([body]);
    const response = await aiRequest(deviceToken);
    expect(response.status).toBe(502);
    expect(providerCalls).toEqual([NVIDIA_URL]);
    expect(settlements).toEqual([]);
  });

  it('falls back after empty output and returns the valid provider payload', async () => {
    const validPayload = { choices: [{ message: { content: 'Internal fallback text' } }] };
    installProviderResponses([
      JSON.stringify({ choices: [{ message: { content: '   ' } }] }),
      JSON.stringify(validPayload),
    ]);
    const response = await aiRequest(deviceToken, { ...baseEnv(), GROQ_API_KEY_1: 'groq-test-key' });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(validPayload);
    expect(providerCalls).toEqual([NVIDIA_URL, GROQ_URL]);
    expect(settlements).toEqual([]);
  });
});
