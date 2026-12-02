import { z } from 'zod';
import { getUsageSummary, checkServerLimit, reportAndSummarize, reserveUsage, settleUsage } from './usageTracker';
import { isAiTool, isFreeTool } from '../../services/usageConfig';
import { activationCodeMatches, issueDeviceToken, revokeDeviceToken, sha256Base64Url, verifyDeviceToken } from './deviceTokens';
import { validateClerkClaims } from './jwtValidation';
import {
  createSubscription, activateSubscription, getSubscription, cancelSubscription, suspendSubscription, verifyWebhook,
  resolveSubscriptionId, coverageWindow, canBindWindow, BillingNotConfigured, type PayPalEnv,
} from './billing/paypalApi';
import { checkoutTargets } from './billing/urls';

interface Env {
  NVIDIA_API_KEY: string;
  GROQ_API_KEY_1?: string;
  GROQ_API_KEY_2?: string;
  MISTRAL_API_KEY_1?: string;
  MISTRAL_API_KEY_2?: string;
  MISTRAL_API_KEY_3?: string;
  /**
   * Free-model gateway (the operator's OmniRoute). Empty/absent leaves the chain exactly as it is
   * today — this is a config gate, not a code flag. Must be https outside localtest.
   */
  OMNIROUTE_BASE_URL?: string;
  OMNIROUTE_API_KEY?: string;
  /** Comma-separated tool ids allowed to use the free gateway, e.g. "ocr,pdf-summary,pdf-to-excel". */
  OMNIROUTE_TOOLS?: string;
  /** Per-provider wall-clock budget in ms. Default 30000, clamped to 5000-90000. */
  AI_PROVIDER_TIMEOUT_MS?: string;
  /** Comma-separated explicit CORS origins. */
  ALLOWED_ORIGINS?: string;
  /** Comma-separated trusted HTTPS host suffixes for one-label preview subdomains. */
  ALLOWED_ORIGIN_SUFFIXES?: string;
  /** Legacy single-origin CORS setting, retained for existing deployments. */
  ALLOWED_ORIGIN?: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  /**
   * Explicit base URL of the FRONTEND (e.g. https://prism.app or http://127.0.0.1:5173). PayPal
   * sends the buyer back here after approval, so it must never be derived from the Worker's own
   * request origin — that origin serves /api/* only and would land the browser on a JSON 404.
   */
  FRONTEND_URL?: string;
  /** R7 — PayPal (sub)scriptions. Credentials are server-side only; never sent to the browser. */
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_SECRET?: string;
  PAYPAL_ENV?: string;               // 'sandbox' (default) | 'live'
  PAYPAL_WEBHOOK_ID?: string;        // id of the registered PayPal webhook (for signature verification)
  /** Server-side map of internal plan+cycle → allowlisted PayPal plan id. Browser never supplies these. */
  PAYPAL_PLAN_PRO_MONTHLY?: string;
  PAYPAL_PLAN_PRO_ANNUAL?: string;
  PAYPAL_PLAN_BUSINESS_MONTHLY?: string;
  PAYPAL_PLAN_BUSINESS_ANNUAL?: string;
  CLERK_JWKS_URL: string;
  /**
   * The ONLY trusted token issuer on a deployed Worker. Deriving it from CLERK_JWKS_URL would make
   * one variable the whole trust anchor: whoever can point the JWKS URL at their own host also
   * decides what issuer a token must carry, and their tokens then verify. Required unless
   * ENVIRONMENT is 'localtest', where scripts/local-jwks.mjs is a deliberate stand-in for Clerk.
   */
  CLERK_JWT_ISSUER?: string;
  /** Configure only when the Clerk session token/template includes aud. */
  CLERK_JWT_AUDIENCE?: string;
  /** Which binding set this is. 'localtest' is the only one allowed to trust a non-https issuer. */
  ENVIRONMENT?: string;
  /**
   * Circuit breaker for the paid AI proxy. Anything other than 'false' leaves it open, so a missing
   * variable fails OPEN for traffic but cannot spend anything on its own (provider keys are secrets).
   * `wrangler secret put AI_PROXY_ENABLED` with the value false stops every provider call instantly,
   * without a redeploy.
   */
  AI_PROXY_ENABLED?: string;
  /** Secret set with `wrangler secret put INTERNAL_ACTIVATION_CODE`. */
  INTERNAL_ACTIVATION_CODE?: string;
  /** Optional non-secret configuration; defaults to 90 days. */
  INTERNAL_DEVICE_TOKEN_TTL_DAYS?: string;
  /** Optional non-secret cap, constrained to 1-25 and defaulting to 10. */
  INTERNAL_MAX_ACTIVE_DEVICES?: string;
  KV: KVNamespace;
}

export function parseAllowedOrigins(value: string | undefined): Set<string> {
  return new Set((value ?? '').split(',').map((origin) => origin.trim()).filter(Boolean));
}

export function parseAllowedOriginSuffixes(value: string | undefined): Set<string> {
  return new Set((value ?? "").split(",").map((suffix) => suffix.trim().toLowerCase()).filter(Boolean));
}

function allowedOrigins(env: Env): Set<string> {
  // ALLOWED_ORIGIN remains supported so existing deployed environments do not lose CORS access.
  return new Set([...parseAllowedOrigins(env.ALLOWED_ORIGINS), ...parseAllowedOrigins(env.ALLOWED_ORIGIN)]);
}

function getClientIp(request: Request): string {
  // Cloudflare sets this header at the edge; forwarded headers are client-spoofable.
  return request.headers.get('CF-Connecting-IP') ?? 'unknown';
}

function securityHeaders(): Record<string, string> {
  return {
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'X-XSS-Protection': '1; mode=block',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://*.supabase.co https://integrate.api.nvidia.com https://*.cloudflare.com;",
  };
}

export function isOriginAllowed(origin: string | null, origins: ReadonlySet<string>, suffixes: ReadonlySet<string> = new Set()): boolean {
  if (origin === null || origins.has(origin)) return origin !== null;
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && !url.port && [...suffixes].some((suffix) => {
      const prefix = url.hostname.slice(0, -(suffix.length + 1));
      return url.hostname.endsWith(`.${suffix}`) && Boolean(prefix) && !prefix.includes(".");
    });
  } catch { return false; }
}

/** Strict CORS: only return ACAO header for known origins, block unknown origins for non-OPTIONS */
function corsHeaders(origin: string | null, origins: ReadonlySet<string>, suffixes: ReadonlySet<string>): { cors: HeadersInit; isAllowed: boolean } {
  const isAllowed = isOriginAllowed(origin, origins, suffixes);
  const headers: Record<string, string> = {
    ...securityHeaders(),
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
  if (isAllowed) headers['Access-Control-Allow-Origin'] = origin!;
  return { cors: headers, isAllowed };
}

function base64urlDecode(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) { bytes[i] = binary.charCodeAt(i); }
  return bytes;
}

// ── Clerk RS256 JWT verification ─────────────────────────────────
// Clerk signs JWTs with RS256. We fetch the JWKS from Clerk's well-known endpoint,
// cache it in memory, and verify the signature using crypto.subtle.

interface JwkSet {
  keys: JsonWebKey[];
}

let _jwksCache: { keys: JsonWebKey[]; fetchedAt: number } | null = null;
const JWKS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

async function fetchJwks(jwksUrl: string): Promise<JsonWebKey[]> {
  if (_jwksCache && Date.now() - _jwksCache.fetchedAt < JWKS_CACHE_TTL_MS) {
    return _jwksCache.keys;
  }
  const resp = await fetch(jwksUrl);
  if (!resp.ok) throw new Error(`JWKS fetch failed: ${resp.status}`);
  const jwks: JwkSet = await resp.json();
  _jwksCache = { keys: jwks.keys, fetchedAt: Date.now() };
  return jwks.keys;
}

/**
 * The trust anchor for every authenticated route. On a deployed Worker the issuer must be stated
 * explicitly over https; only the localtest environment may infer it from the JWKS URL, because
 * there the JWKS host is a local stand-in the tests control end to end.
 */
export function resolveTrustedIssuer(env: Env): string | null {
  const explicit = (env.CLERK_JWT_ISSUER ?? '').trim();
  if (explicit) {
    try {
      const url = new URL(explicit);
      if (env.ENVIRONMENT !== 'localtest' && url.protocol !== 'https:') return null;
      return url.origin;
    } catch {
      return null;
    }
  }
  if (env.ENVIRONMENT === 'localtest') {
    try { return new URL(env.CLERK_JWKS_URL).origin; } catch { return null; }
  }
  return null;
}

async function verifyClerkJWT(token: string, env: Env): Promise<{ sub: string } | null> {
  const issuer = resolveTrustedIssuer(env);
  if (!issuer) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;

    // Parse header to get kid and verify algorithm
    const headerBytes = base64urlDecode(headerB64!);
    const header = JSON.parse(new TextDecoder().decode(headerBytes)) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256') return null;
    if (!header.kid) return null;

    // Fetch JWKS and find matching key
    const keys = await fetchJwks(env.CLERK_JWKS_URL);
    const jwk = keys.find(k => (k as JsonWebKey & { kid?: string }).kid === header.kid);
    if (!jwk) return null;

    // Import the RSA public key
    const publicKey = await crypto.subtle.importKey(
      'jwk', jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false, ['verify']
    );

    // Verify signature
    const signingInput = new TextEncoder().encode(headerB64 + '.' + payloadB64);
    const signature = base64urlDecode(sigB64!);
    const valid = await crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      publicKey,
      signature as BufferSource,
      signingInput
    );
    if (!valid) return null;

    // Parse and validate payload
    const payloadBytes = base64urlDecode(payloadB64!);
    const payloadJson = new TextDecoder().decode(payloadBytes);
    const payload = JSON.parse(payloadJson) as Record<string, unknown>;

    return validateClerkClaims(payload, { issuer, audience: env.CLERK_JWT_AUDIENCE });
  } catch {
    return null;
  }
}

async function verifyJWT(token: string, env: Env): Promise<{ sub: string } | null> {
  return verifyClerkJWT(token, env);
}

async function allowCounter(env: Env, key: string, limit: number, ttlSeconds: number): Promise<boolean> {
  // localtest intentionally has no KV binding; deployed environments always bind it.
  if (!env.KV) return true;
  // KV is eventually consistent: this is a conservative edge throttle, not a distributed lock.
  const existing = await env.KV.get(key, 'json') as { count?: number } | null;
  const count = (existing?.count ?? 0) + 1;
  if (count > limit) return false;
  await env.KV.put(key, JSON.stringify({ count }), { expirationTtl: ttlSeconds });
  return true;
}

async function allowActivationAttempt(env: Env, ipAddress: string): Promise<boolean> {
  return allowCounter(env, `internal-activation-rate:${await sha256Base64Url(ipAddress)}`, 10, 600);
}

async function allowGlobalIssuance(env: Env): Promise<boolean> {
  return allowCounter(env, 'internal-device-issuance-rate:v1', 10, 300);
}

async function allowDeviceRequest(env: Env, deviceId: string): Promise<boolean> {
  return allowCounter(env, `internal-device-rate:${await sha256Base64Url(deviceId)}`, 20, 60);
}

function internalMaxActiveDevices(env: Env): number {
  const configured = Number(env.INTERNAL_MAX_ACTIVE_DEVICES ?? 10);
  return Number.isInteger(configured) && configured >= 1 && configured <= 25 ? configured : 10;
}

function internalTokenTtlDays(env: Env): number {
  const configured = Number(env.INTERNAL_DEVICE_TOKEN_TTL_DAYS ?? 90);
  return Number.isInteger(configured) && configured >= 1 && configured <= 365 ? configured : 90;
}

function pgHeaders(env: Env): Record<string, string> {
  return { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
}
/** service-role RPC (bypasses RLS; only the Worker holds this key). */
async function pgRpc(env: Env, fn: string, body: Record<string, unknown>): Promise<any> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: pgHeaders(env), body: JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`${fn} ${r.status}: ${String(t).slice(0, 200)}`);
  return j;
}
async function pgSelectOne(env: Env, table: string, qs: string): Promise<any> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?${qs}`, { headers: pgHeaders(env) });
  if (!r.ok) throw new Error(`${table} ${r.status}`);
  const rows = await r.json(); return Array.isArray(rows) ? rows[0] : null;
}
function bearer(request: Request): string {
  const h = request.headers.get('Authorization') ?? '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}

async function proxyInternalAiRequest(env: Env, toolId: string, messages: NvidiaMessage[], cors: HeadersInit): Promise<Response> {
  try {
    const providers = getProviderChain(env, toolId);
    if (!providers.length) throw new Error('No provider configured');
    let failure = { error: 'AI processing failed. Please try again later.', status: 502 };
    for (const provider of providers) {
      const result = await callAiProviderResult(provider, toolId, messages);
      if (result.ok) {
        try {
          const providerData: unknown = JSON.parse(result.body);
          if (!hasNonEmptyAiProviderPayload(providerData)) throw new Error('Provider returned empty AI output');
          return new Response(result.body, { status: 200, headers: { ...(cors as Record<string, string>), 'Content-Type': 'application/json' } });
        } catch (parseError) {
          console.error(`[AI PROVIDER FAIL] ${provider.name.toUpperCase()} returned an invalid 200:`, String((parseError as Error)?.message).slice(0, 300));
          failure = mapProviderError(502);
          continue;
        }
      }
      failure = mapProviderError(result.status);
      if (!shouldTryNextProvider(result.status)) break;
    }
    return Response.json({ error: failure.error }, { status: failure.status, headers: cors });
  } catch (error) {
    console.error('[Internal AI] Provider request failed:', error);
    return Response.json({ error: 'AI processing failed. Please try again later.' }, { status: 502, headers: cors });
  }
}

function currentMonth(): string {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

type NvidiaMessage = { role: string; content: any };
type ProviderName = 'nvidia' | 'groq' | 'mistral' | 'omniroute';

interface ProviderConfig {
  name: ProviderName;
  apiKey?: string;
  endpoint: string;
  model: string;
  /** Wall-clock budget for this one call; the chain moves on when it expires. */
  timeoutMs?: number;
}

function getNvidiaModel(toolId: string): string {
  switch (toolId) {
    case 'redact': return 'nvidia/gliner-pii';
    case 'pdf-to-excel': return 'stockmark/stockmark-2-100b-instruct';
    case 'ocr':
    case 'ocr-to-md':
    case 'pdf-to-word':
    case 'compare':
      return 'microsoft/phi-4-multimodal-instruct';
    default:
      return 'microsoft/phi-4-mini-instruct';
  }
}

function getGroqModel(toolId: string): string {
  switch (toolId) {
    case 'pdf-to-excel':
    case 'pdf-to-word':
    case 'ocr':
    case 'ocr-to-md':
    case 'compare':
    case 'redact':
      return 'meta-llama/llama-4-scout-17b-16e-instruct';
    default:
      return 'llama-3.3-70b-versatile';
  }
}

function getMistralModel(toolId: string): string {
  switch (toolId) {
    case 'pdf-to-excel':
    case 'pdf-to-word':
    case 'ocr':
    case 'ocr-to-md':
    case 'compare':
    case 'redact':
      return 'pixtral-large-latest';
    default:
      return 'mistral-large-latest';
  }
}

// Server-owned system prompts (Batch 03). The prompt and model selection are the
// SERVER's responsibility: any client-supplied system message is stripped and the
// authoritative instruction for the tool is injected here, so a stale or hostile
// client cannot change what the model is told to do.
const SYSTEM_PROMPTS: Record<string, string> = {
  'pdf-to-excel': 'You are a financial document extraction engine. Extract tables into strict JSON: { "rows": [{ "Date": "", "Description": "", "Debit": 0, "Credit": 0, "Balance": 0 }], "document_metadata": {} }. No markdown, no commentary.',
  'redact': 'You are a PII detection engine. Return ONLY a JSON object { "regions": [{ page, x, y, width, height, text, category }] }. No markdown, no explanation.',
  'pdf-to-word': 'Reconstruct the document as structured Markdown preserving headings, lists and tables. Output Markdown only.',
  'ocr': 'Provide a COMPLETE, exhaustive, word-for-word transcript of the text. Do not summarize.',
  'ocr-to-md': 'Provide a COMPLETE, exhaustive, word-for-word transcript of the text as Markdown. Do not summarize.',
  'compare': 'Two versions of the SAME document are attached (A then B). List every change, addition and deletion as concise Markdown.',
  'grammar-check': 'Perform a grammar, spelling and style check. Return corrected text with brief explanations in Markdown.',
  'pdf-qa': 'Answer the user question with absolute fidelity using ONLY the provided document pages. Be concise and cite the page.',
  'pdf-summary': 'Write a structured executive summary: key takeaways, main topics, critical dates/numbers, action items.',
};

// Models that cannot read images must never receive image parts — reject early.
function toolNeedsVision(toolId: string): boolean {
  return toolId !== 'grammar-check';
}

function normalizeToServerOwnedMessages(toolId: string, messages: NvidiaMessage[]): NvidiaMessage[] {
  // Drop any client system message; keep the user turn(s).
  const userOnly = messages.filter(m => m.role !== 'system');
  const system = SYSTEM_PROMPTS[toolId] || 'Extract data accurately and return the result.';
  return [{ role: 'system', content: system } as NvidiaMessage, ...userOnly];
}

function buildNvidiaPayload(toolId: string, messages: NvidiaMessage[]) {
  const model = getNvidiaModel(toolId);
  const owned = normalizeToServerOwnedMessages(toolId, messages);

  const temperature = toolId === 'pdf-to-excel' || toolId === 'redact' ? 0.0 : 0.1;
  return {
    model,
    messages: owned,
    temperature,
    max_tokens: 4096,
  };
}

function buildOpenAiCompatPayload(toolId: string, model: string, messages: NvidiaMessage[]) {
  const nvidiaPayload = buildNvidiaPayload(toolId, messages);
  return { ...nvidiaPayload, model };
}

/**
 * Free-model gateway routing. Every id here was measured, not assumed — see
 * evidence/features/omniroute/ and scripts/feature-audit/omniroute-survey.mjs. Order is by measured
 * latency for the stage the tool actually needs:
 *
 *   north-mini-code:free            statement image read correctly in 5.5s, ledger sums exact
 *   nemotron-3-super-120b-a12b:free both correct, 26.2s on vision and 9.5s on the 12-row ledger
 *
 * Deliberately excluded: nemotron-3-ultra-550b returns HTTP 200 while saying it cannot see the
 * attached image (the gateway drops image parts upstream), and poolside/laguna-s-2.1 and
 * liquid/lfm-2.5-2.6b answer with confident, wrong totals — the worst possible failure for a tool
 * that touches bank statements.
 */
const OMNIROUTE_VISION_FIRST = [
  'kilocode/cohere/north-mini-code:free',
  'kilocode/nvidia/nemotron-3-super-120b-a12b:free',
];
const OMNIROUTE_TEXT_FIRST: string[] = [...OMNIROUTE_VISION_FIRST].reverse();

function omniRouteModels(toolId: string): string[] {
  // redact runs against gliner-pii, a named-entity model. Substituting a chat model that guesses at
  // spans is how a redaction quietly misses one, and that is not a trade worth making for free tokens.
  if (toolId === 'redact') return [];
  return toolId === 'grammar-check' ? OMNIROUTE_TEXT_FIRST : OMNIROUTE_VISION_FIRST;
}

function omniRouteProviders(env: Env, toolId: string): ProviderConfig[] {
  const base = env.OMNIROUTE_BASE_URL?.trim();
  if (!base) return [];
  const models = omniRouteModels(toolId);
  const tools = new Set((env.OMNIROUTE_TOOLS ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  if (!models.length || !tools.has(toolId)) return [];

  let endpoint: URL;
  try {
    endpoint = new URL(`${base.replace(/\/+$/, '')}/chat/completions`);
  } catch {
    console.error('[AI] OMNIROUTE_BASE_URL is not a parseable URL — free-model routing skipped');
    return [];
  }
  if (endpoint.protocol !== 'https:' && env.ENVIRONMENT !== 'localtest') {
    console.error(
      `[AI] refusing plaintext gateway ${endpoint.href} — document text and PII must not leave the Worker unencrypted; ` +
      'put an HTTPS tunnel in front of it',
    );
    return [];
  }

  return models.map((model) => ({
    name: 'omniroute' as ProviderName,
    apiKey: env.OMNIROUTE_API_KEY?.trim() || undefined,
    endpoint: endpoint.toString(),
    model,
  }));
}

export function getProviderChain(env: Env, toolId: string): ProviderConfig[] {
  const providers: ProviderConfig[] = [
    ...omniRouteProviders(env, toolId),
    {
      name: 'nvidia',
      apiKey: env.NVIDIA_API_KEY,
      endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
      model: getNvidiaModel(toolId),
    },
    {
      name: 'groq',
      apiKey: env.GROQ_API_KEY_1,
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      model: getGroqModel(toolId),
    },
    {
      name: 'groq',
      apiKey: env.GROQ_API_KEY_2,
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      model: getGroqModel(toolId),
    },
    {
      name: 'mistral',
      apiKey: env.MISTRAL_API_KEY_1,
      endpoint: 'https://api.mistral.ai/v1/chat/completions',
      model: getMistralModel(toolId),
    },
    {
      name: 'mistral',
      apiKey: env.MISTRAL_API_KEY_2,
      endpoint: 'https://api.mistral.ai/v1/chat/completions',
      model: getMistralModel(toolId),
    },
    {
      name: 'mistral',
      apiKey: env.MISTRAL_API_KEY_3,
      endpoint: 'https://api.mistral.ai/v1/chat/completions',
      model: getMistralModel(toolId),
    },
  ];

  // A paid provider without a key is not a provider. The free gateway is the exception: a self-hosted
  // OmniRoute may be unauthenticated, and it is already gated on OMNIROUTE_BASE_URL + OMNIROUTE_TOOLS.
  const timeoutMs = aiProviderTimeoutMs(env.AI_PROVIDER_TIMEOUT_MS);
  return providers
    .filter((provider) => provider.name === 'omniroute' || Boolean(provider.apiKey))
    .map((provider) => ({ ...provider, timeoutMs }));
}

export function shouldTryNextProvider(status: number): boolean {
  // 402 is what a spent free connection answers with ("credits exhausted — please reconnect").
  // Falling through to a paid provider is the only behaviour that keeps the tool working.
  if (status === 402) return true;
  return status === 400 || status === 413 || status === 422 || status === 429 || status >= 500;
}

function mapProviderError(status: number): { error: string; status: number } {
  if (status === 400 || status === 422) return { error: 'ERR_INVALID_FILE', status: 400 };
  if (status === 413) return { error: 'ERR_FILE_TOO_LARGE', status: 413 };
  if (status === 429) return { error: 'ERR_AI_RATE_LIMIT', status: 429 };
  return { error: 'AI processing failed. Please try again later.', status: 502 };
}

/** A paid 200 is useful only when the client receives non-empty model output. */
function hasNonEmptyAiProviderPayload(payload: unknown): boolean {
  const isNonEmptyString = (value: unknown): value is string =>
    typeof value === 'string' && value.trim().length > 0;
  if (isNonEmptyString(payload)) return true;
  if (!payload || typeof payload !== 'object') return false;

  const response = payload as {
    choices?: Array<{ message?: { content?: unknown } }>;
    data?: unknown;
  };
  const content = Array.isArray(response.choices) ? response.choices[0]?.message?.content : undefined;
  return isNonEmptyString(content) || isNonEmptyString(response.data);
}

export async function callAiProvider(provider: ProviderConfig, toolId: string, messages: NvidiaMessage[]) {
  const payload = buildOpenAiCompatPayload(toolId, provider.model, messages);
  try {
    return await fetch(provider.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // `Bearer undefined` is a valid-looking header that a gateway can only answer with 401.
        ...(provider.apiKey ? { Authorization: `Bearer ${provider.apiKey}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(provider.timeoutMs ?? aiProviderTimeoutMs()),
    });
  } catch (error) {
    // A hung provider becomes a 504 rather than an exception. That distinction is the whole point:
    // the loop above treats >=500 as "try the next provider", so one straggler costs the user a
    // fallback at worst instead of ending the request. Measured reason: nemotron-3-super returned a
    // 52.8s answer at four concurrent requests while its p50 was ~15s — without a budget that
    // request held the chain open and the paid provider behind it was never reached.
    console.error(`[AI] ${provider.name} call aborted or failed: ${(error as Error)?.name ?? ''} ${(error as Error)?.message ?? ''}`);
    return new Response('', { status: 504 });
  }
}

/**
 * Per-provider wall-clock budget. Default sits above the slowest answer that was ever accepted
 * (26.2 s for a vision request) and below the pathological tail (52.8 s), so a normal call is never
 * cut off and a stalled one is. Clamped because a typo in a dashboard variable should not be able to
 * disable the timeout entirely or stretch it past a Worker's own request ceiling.
 */

/**
 * Call a provider and consume its body inside the same guarded call.
 *
 * Returning a Response from one function and reading it later in the caller's loop reintroduces the
 * exact failure the per-provider timeout exists to prevent: if headers arrive promptly and the body
 * then stalls, the signal fires while `response.text()` is awaited *outside* the try/catch, so the
 * loop dies instead of falling through to the next provider. Reading the body here means every
 * post-call failure - abort, reset, mid-stream error - becomes a status the loop already treats as
 * retryable.
 */
export async function callAiProviderResult(
  provider: ProviderConfig,
  toolId: string,
  messages: NvidiaMessage[],
): Promise<{ status: number; ok: boolean; body: string }> {
  const response = await callAiProvider(provider, toolId, messages);
  try {
    const body = await response.text();
    return { status: response.status, ok: response.ok, body };
  } catch (error) {
    console.error(
      `[AI] ${provider.name} response body failed after headers: ${(error as Error)?.name ?? ''} ${(error as Error)?.message ?? ''}`,
    );
    return { status: 504, ok: false, body: '' };
  }
}
export function aiProviderTimeoutMs(raw?: string): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 30_000;
  return Math.min(90_000, Math.max(5_000, Math.round(parsed)));
}

// ---- Zod schemas ----
const AiRequestSchema = z.object({
  toolId: z.string().min(1).max(64),
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.union([z.string().max(40_000), z.array(z.unknown()).max(20)]),
  })).min(1).max(12),
  response_format: z.unknown().optional(),
  options: z.unknown().optional(),
}).strict();

const ExecuteCheckSchema = z.object({
  toolId: z.string().min(1).max(64),
  pageCount: z.number().int().positive().max(500),
}).strict();

const DeviceIdSchema = z.string().regex(/^[A-Za-z0-9_-]{24}$/);

const RevokeDeviceSchema = z.object({
  activationCode: z.string().min(32).max(256),
  deviceId: DeviceIdSchema,
}).strict();

const ActivationSchema = z.object({
  activationCode: z.string().min(32).max(256),
  deviceLabel: z.string().trim().min(1).max(80),
}).strict();

const UsageReportSchema = z.object({
  toolId: z.string().min(1).max(64),
  pagesProcessed: z.number().int().positive().max(500),
  fileSizeBytes: z.number().int().nonnegative().max(100 * 1024 * 1024).optional(),
  fileName: z.string().max(255).optional(),
  status: z.enum(['SUCCESS', 'ERROR']),
  error: z.string().max(1_000).optional(),
}).strict();

function countImagePages(messages: Array<{ content: string | unknown[] }>): number | null {
  let imageCount = 0;
  for (const message of messages) {
    if (!Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (!part || typeof part !== 'object') return null;
      const record = part as Record<string, unknown>;
      if (record.type !== 'image_url') continue;
      const imageUrl = record.image_url;
      const url = typeof imageUrl === 'string'
        ? imageUrl
        : imageUrl && typeof imageUrl === 'object' && typeof (imageUrl as Record<string, unknown>).url === 'string'
          ? (imageUrl as Record<string, string>).url
          : null;
      if (!url || (!url.startsWith('data:image/') && !url.startsWith('https://'))) return null;
      imageCount += 1;
    }
  }
  return imageCount || 1;
}

async function readBoundedText(request: Request, maxBytes: number): Promise<string | null> {
  const contentLength = Number(request.headers.get('Content-Length') ?? 0);
  if (contentLength > maxBytes) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown | null> {
  const body = await readBoundedText(request, maxBytes);
  if (body === null) return null;
  try { return JSON.parse(body); } catch { return null; }
}

export default {
  // --- Cron / Scheduled handler: Supabase keep-alive ---
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    try {
      const resp = await fetch(`${env.SUPABASE_URL}/rest/v1/`, {
        headers: {
          'apikey': env.SUPABASE_SERVICE_ROLE_KEY,
          'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        },
      });
      if (resp.ok) {
        console.log(`[Keepalive] Supabase ping successful at ${new Date().toISOString()}`);
      } else {
        console.error(`[Keepalive] Supabase ping failed with status ${resp.status}`);
      }
    } catch (err) {
      console.error('[Keepalive] Scheduled ping failed:', err);
    }
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const { cors, isAllowed } = corsHeaders(origin, allowedOrigins(env), parseAllowedOriginSuffixes(env.ALLOWED_ORIGIN_SUFFIXES));

    try {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: cors });
      }

      // Block requests from unknown origins
      if (!isAllowed && origin !== null) {
        return Response.json({ error: 'Forbidden' }, { status: 403, headers: cors });
      }

      const url = new URL(request.url);

      // Health check
      if (url.pathname === '/api/health' && (request.method === 'GET' || request.method === 'HEAD')) {
        return Response.json({ status: 'ok' }, { headers: cors });
      }

      // Health is public and cheap; every other API route gets a conservative edge throttle.
      if (url.pathname.startsWith('/api/') && url.pathname !== '/api/health') {
        const ipAddress = getClientIp(request);
        const isWebhook = url.pathname === '/api/paypal/webhook';
        const limit = isWebhook ? 600 : 180;
        if (!(await allowCounter(env, `api-rate:${await sha256Base64Url(ipAddress)}`, limit, 60))) {
          return Response.json({ error: 'Too many requests' }, { status: 429, headers: cors });
        }
      }

      // --- POST /api/paypal/webhook (public; authenticated by PayPal signature verification) ---
      // PayPal sends no Origin so it passes the CORS gate. The RAW body + the PayPal transmission
      // headers are verified via /v1/notifications/verify-webhook-signature (cert-based; NOT Paddle
      // HMAC). Non-SUCCESS → 401, mutates nothing. Verified events go through the durable
      // apply_paypal_event RPC (event_id PK ⇒ dedup/ordering survive restarts). RESOLUTION POLICY:
      // the subscription is identified through ACTUAL identifiers — resource.subscription_id, else
      // our server mapping resource.custom_id → user → that user's linked PayPal subscription — never
      // an assumed webhook field and never an invented date. If neither resolves, the event is still
      // recorded (apply returns 'unlinked') and NOTHING is granted; /reconcile recovers it later.
      if (url.pathname === '/api/paypal/webhook' && request.method === 'POST') {
        const raw = await readBoundedText(request, 256 * 1024);
        if (raw === null) return Response.json({ error: 'payload too large' }, { status: 413, headers: cors });
        console.log('[paypal-webhook] received', raw.length, 'bytes; header names:', [...request.headers.keys()].filter((k) => k.startsWith('paypal-')).join(','));
        const verified = await verifyWebhook(env, request.headers, raw);
        if (!verified) return Response.json({ error: 'invalid signature' }, { status: 401 });

        let evt: { id?: string; event_type?: string; resource?: Record<string, unknown> };
        try { evt = JSON.parse(raw); } catch { return Response.json({ error: 'malformed body' }, { status: 400 }); }
        const eventId = String(evt.id ?? '');
        if (!eventId || !evt.event_type) return Response.json({ error: 'missing id/type' }, { status: 400 });

        // Capture the GENUINE payload (sanitized of anything secret) so the parser can be validated
        // against real shapes and a fixture saved. PayPal event payloads contain no secrets.
        console.log('[paypal-webhook] verified', evt.event_type, 'resource id:', String(evt.resource?.id ?? ''));

        try {
          const et = String(evt.event_type);
          // PAYMENT.SALE.* → billing_agreement_id; BILLING.SUBSCRIPTION.* → resource.id. Ownership is
          // resolved from the persisted link inside apply_paypal_event, never from custom_id.
          const resource = resolveSubscriptionId(et, { ...(evt.resource ?? {}) });
          // A sale may arrive without billing_period_* dates. The paid-through window then comes from
          // PayPal's subscription object — and only for the payment PayPal names as its latest. It is
          // passed separately so billing_events keeps the RAW delivered payload.
          let coverage: { start: string; end: string } | null = null;
          const saleTime = String(resource.update_time ?? resource.create_time ?? resource.time_updated ?? '');
          if (et === 'PAYMENT.SALE.COMPLETED' && resource.subscription_id && !resource.billing_period_end_date) {
            const win = await coverageWindow(env, String(resource.subscription_id));
            const nextBilling = win.end;
            if (nextBilling && canBindWindow(saleTime, win.lastPaymentTime, nextBilling)) {
              coverage = { start: String(win.start ?? saleTime), end: nextBilling };
            } else {
              console.warn('[paypal-webhook] coverage left pending: not the payment behind PayPal\'s current window', { saleTime, lastPaymentTime: win.lastPaymentTime, nextBillingTime: win.end, sub: String(resource.subscription_id) });
            }
          }
          const result = await pgRpc(env, 'apply_paypal_event', { p_event_id: eventId, p_event_type: evt.event_type, p_resource: resource, p_coverage: coverage });
          return Response.json({ status: 'ok', result }); // 200 ack for applied/duplicate/out_of_order/unlinked/unknown_plan
        } catch (err) {
          console.error('[paypal webhook] apply_paypal_event failed', err);
          return Response.json({ error: 'processing failed' }, { status: 502 });
        }
      }

      // --- Billing (R2/R3). Identity is ALWAYS the server-verified Clerk sub; the browser never
      // supplies user_id/customer_id/plan as authority. PayPal calls are gated on client credentials.

      // POST /api/billing/paypal/subscribe — create a server-side PayPal subscription for an allowlisted plan.
      if (url.pathname === '/api/billing/paypal/subscribe' && request.method === 'POST') {
        const token = bearer(request);
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const body = await readBoundedJson(request, 4096);
        const plan = body && typeof body === 'object' ? (body as any).plan : undefined;         // 'pro' | 'business'
        const cycle = body && typeof body === 'object' ? (body as any).cycle : undefined;         // 'monthly' | 'annual'
        if (plan !== 'pro' && plan !== 'business') return Response.json({ error: 'plan must be pro|business' }, { status: 400, headers: cors });
        if (cycle !== 'monthly' && cycle !== 'annual') return Response.json({ error: 'cycle must be monthly|annual' }, { status: 400, headers: cors });
        // The browser names ONLY an internal plan + cycle; the SERVER resolves it to an allowlisted PayPal plan id.
        const paypalPlanId =
          plan === 'business' ? (cycle === 'annual' ? env.PAYPAL_PLAN_BUSINESS_ANNUAL : env.PAYPAL_PLAN_BUSINESS_MONTHLY)
          : (cycle === 'annual' ? env.PAYPAL_PLAN_PRO_ANNUAL : env.PAYPAL_PLAN_PRO_MONTHLY);
        if (!paypalPlanId) return Response.json({ error: 'PayPal plan not configured for this build', configured: false }, { status: 503, headers: cors });
        const targets = checkoutTargets(env.FRONTEND_URL);
        if (!targets) return Response.json({ error: 'FRONTEND_URL is not configured — PayPal would have no valid page to return the buyer to', configured: false }, { status: 503, headers: cors });
        try {
          const created = await createSubscription(env, {
            planId: paypalPlanId, userId: jp.sub,
            returnUrl: targets.returnUrl, cancelUrl: targets.cancelUrl,
          });
          const subId = created.json?.id;
          if (created.status >= 400 || !subId) {
            console.error('[paypal/subscribe] create failed', created.status, created.text?.slice(0, 300));
            return Response.json({ error: 'could not create subscription', detail: created.json?.message }, { status: 502, headers: cors });
          }
          // Persist the server-side owner+attempt BEFORE the buyer approves. Refuses unknown plans/foreign owners.
          const begin = await pgRpc(env, 'begin_paypal_subscription', { p_user_id: jp.sub, p_subscription_id: subId, p_plan_id: paypalPlanId });
          if (begin !== 'ok') return Response.json({ error: 'subscription link refused', detail: begin }, { status: 502, headers: cors });
          const approveUrl = (created.json?.links ?? []).find((l: any) => l.rel === 'approve')?.href ?? null;
          return Response.json({ status: 'pending', plan, subscriptionId: subId, approveUrl }, { status: 201, headers: cors });
        } catch (err: any) {
          if (err instanceof BillingNotConfigured) return Response.json({ error: err.message, configured: false }, { status: 503, headers: cors });
          console.error('[paypal/subscribe]', err);
          return Response.json({ error: 'subscribe failed' }, { status: 502, headers: cors });
        }
      }

      // GET /api/billing/entitlement — the SERVER-derived plan for the caller (UI confirms after redirect; refresh/logout see the same).
      if (url.pathname === '/api/billing/entitlement' && request.method === 'GET') {
        const token = bearer(request);
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const ent = await pgRpc(env, 'get_user_entitlement', { p_user_id: jp.sub });
        const row = Array.isArray(ent) ? ent[0] : ent;
        // Include the caller's own active PayPal subscription id so the account UI can offer cancel.
        const subs = await (await fetch(`${env.SUPABASE_URL}/rest/v1/billing_subscriptions?user_id=eq.${encodeURIComponent(jp.sub)}&provider=eq.paypal&status=eq.ACTIVE&order=updated_at.desc&limit=1&select=subscription_id,plan_id,status`, { headers: pgHeaders(env) })).json();
        const active = Array.isArray(subs) ? subs[0] : null;
        // Paid-through coverage comes from the captured payment rows, never from the browser.
        let paidUntil: string | null = null;
        if (active?.subscription_id) {
          const pays = await (await fetch(`${env.SUPABASE_URL}/rest/v1/billing_payments?select=period_end&subscription_id=eq.${encodeURIComponent(active.subscription_id)}&status=eq.captured&period_end=gt.${encodeURIComponent(new Date().toISOString())}&order=period_end.desc&limit=1`, { headers: pgHeaders(env) })).json();
          paidUntil = Array.isArray(pays) ? pays[0]?.period_end ?? null : null;
        }
        return Response.json({ userId: jp.sub, source: 'server', ...row, paid_until: paidUntil, activeSubscriptionId: active?.subscription_id ?? null, activePlanId: active?.plan_id ?? null }, { headers: cors });
      }

      // GET /api/billing/payments — the CALLER'S OWN captured payments, newest first. The user is the
      // verified token's subject; no request field names a user. Rows carry no plan label, so the page
      // must not invent one.
      if (url.pathname === '/api/billing/payments' && request.method === 'GET') {
        const token = bearer(request);
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const rows = await (await fetch(`${env.SUPABASE_URL}/rest/v1/billing_payments?user_id=eq.${encodeURIComponent(jp.sub)}&status=not.in.(refunded,reversed)&order=captured_at.desc.nullslast&limit=24&select=payment_id,currency,gross_amount,period_start,period_end,status,captured_at`, { headers: pgHeaders(env) })).json();
        if (!Array.isArray(rows)) return Response.json({ error: 'payments read failed' }, { status: 502, headers: cors });
        return Response.json({
          payments: rows.map((r: any) => ({
            paymentId: r.payment_id,
            currency: r.currency,
            grossAmount: r.gross_amount == null ? null : Number(r.gross_amount),
            periodStart: r.period_start,
            periodEnd: r.period_end,
            status: r.status,
            capturedAt: r.captured_at,
          })),
        }, { headers: cors });
      }

      // POST /api/billing/feedback — the cancel-save reason. Stored, not theatre; user_id comes from
      // the token. The UI must never let this call block or fail an actual cancellation.
      if (url.pathname === '/api/billing/feedback' && request.method === 'POST') {
        const token = bearer(request);
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const body = await readBoundedJson(request, 4096) as any;
        const action = String(body?.action ?? '');
        if (action !== 'pause_offered' && action !== 'stop_renewal') {
          return Response.json({ error: 'action must be pause_offered or stop_renewal' }, { status: 400, headers: cors });
        }
        const reason = body?.reason == null ? null : String(body.reason).trim().slice(0, 2000) || null;
        const subscriptionId = body?.subscriptionId == null ? null : String(body.subscriptionId).slice(0, 64);
        const ins = await fetch(`${env.SUPABASE_URL}/rest/v1/billing_feedback`, {
          method: 'POST',
          headers: { ...pgHeaders(env), Prefer: 'return=minimal' },
          body: JSON.stringify({ user_id: jp.sub, subscription_id: subscriptionId, action, reason }),
        });
        if (!ins.ok) return Response.json({ error: 'feedback store failed' }, { status: 502, headers: cors });
        return Response.json({ ok: true }, { headers: cors });
      }

      // POST /api/billing/paypal/cancel — cancel the CALLER'S OWN linked subscription (ownership checked
      // against the server mapping, never a browser claim), then apply the canceled state durably.
      if (url.pathname === '/api/billing/paypal/cancel' && request.method === 'POST') {
        const token = bearer(request);
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const body = await readBoundedJson(request, 4096);
        const subId = String((body as any)?.subscriptionId ?? '');
        if (!subId) return Response.json({ error: 'subscriptionId required' }, { status: 400, headers: cors });
        const owned = await pgSelectOne(env, 'billing_subscriptions', `subscription_id=eq.${encodeURIComponent(subId)}&user_id=eq.${encodeURIComponent(jp.sub)}&select=subscription_id`);
        if (!owned) return Response.json({ error: 'not your subscription' }, { status: 403, headers: cors }); // ownership is the server mapping
        try {
          // PayPal answers 404 RESOURCE_NOT_FOUND to /cancel while a subscription is still
          // APPROVAL_PENDING (the agreement is not cancellable until it exists). Check the
          // authoritative state first so the UI gets a true reason instead of a bare 502.
          const current = await getSubscription(env, subId);
          const state = String((current.json as any)?.status ?? '');
          if (current.status >= 400) return Response.json({ error: 'could not read subscription state', detail: (current.json as any)?.message }, { status: 502, headers: cors });
          if (state === 'CANCELLED') {
            return Response.json({ status: 'canceled' }, { headers: cors });
          }
          if (state === 'APPROVAL_PENDING') {
            return Response.json({ error: 'nothing to cancel', status: state, detail: 'This subscription is still awaiting buyer approval and grants nothing.' }, { status: 409, headers: cors });
          }
          if (state === 'SUSPENDED') {
            return Response.json({ error: 'subscription suspended', status: state, detail: 'A suspended subscription must be reactivated or resolved through PayPal before cancellation.' }, { status: 409, headers: cors });
          }
          const c = await cancelSubscription(env, subId);
          if (c.status >= 400) return Response.json({ error: 'cancel failed', detail: c.json?.message }, { status: 502, headers: cors });
          await pgRpc(env, 'apply_paypal_event', { p_event_id: `manual-cancel-${subId}`, p_event_type: 'BILLING.SUBSCRIPTION.CANCELLED', p_resource: { id: subId, status: 'CANCELLED' } });
          return Response.json({ status: 'canceled' }, { headers: cors });
        } catch (err: any) {
          if (err instanceof BillingNotConfigured) return Response.json({ error: err.message, configured: false }, { status: 503, headers: cors });
          console.error('[paypal/cancel]', err);
          return Response.json({ error: 'cancel failed' }, { status: 502, headers: cors });
        }
      }

      // POST /api/billing/paypal/suspend — pause billing on the CALLER'S OWN subscription. Access
      // continues to the paid-through date; `resume` re-activates it. Ownership is the server mapping.
      if (url.pathname === '/api/billing/paypal/suspend' && request.method === 'POST') {
        const token = bearer(request);
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const body = await readBoundedJson(request, 4096);
        const subId = String((body as any)?.subscriptionId ?? '');
        if (!subId) return Response.json({ error: 'subscriptionId required' }, { status: 400, headers: cors });
        const owned = await pgSelectOne(env, 'billing_subscriptions', `subscription_id=eq.${encodeURIComponent(subId)}&user_id=eq.${encodeURIComponent(jp.sub)}&select=subscription_id`);
        if (!owned) return Response.json({ error: 'not your subscription' }, { status: 403, headers: cors });
        try {
          const current = await getSubscription(env, subId);
          if (current.status >= 400) return Response.json({ error: 'could not read subscription state', detail: (current.json as any)?.message }, { status: 502, headers: cors });
          const state = String((current.json as any)?.status ?? '');
          if (state === 'SUSPENDED') return Response.json({ status: 'suspended' }, { headers: cors });
          if (state !== 'ACTIVE') {
            const detail = state === 'APPROVAL_PENDING'
              ? 'This subscription is still awaiting buyer approval and grants nothing.'
              : `A ${state.toLowerCase()} subscription cannot be paused.`;
            return Response.json({ error: 'cannot pause', status: state, detail }, { status: 409, headers: cors });
          }
          const s = await suspendSubscription(env, subId);
          if (s.status >= 400) return Response.json({ error: 'pause failed', detail: s.json?.message }, { status: 502, headers: cors });
          await pgRpc(env, 'apply_paypal_event', { p_event_id: `manual-suspend-${subId}`, p_event_type: 'BILLING.SUBSCRIPTION.SUSPENDED', p_resource: { id: subId, status: 'SUSPENDED' } });
          return Response.json({ status: 'suspended' }, { headers: cors });
        } catch (err: any) {
          if (err instanceof BillingNotConfigured) return Response.json({ error: err.message, configured: false }, { status: 503, headers: cors });
          console.error('[paypal/suspend]', err);
          return Response.json({ error: 'pause failed' }, { status: 502, headers: cors });
        }
      }

      // POST /api/billing/paypal/resume — re-activate the CALLER'S OWN suspended subscription.
      if (url.pathname === '/api/billing/paypal/resume' && request.method === 'POST') {
        const token = bearer(request);
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const body = await readBoundedJson(request, 4096);
        const subId = String((body as any)?.subscriptionId ?? '');
        if (!subId) return Response.json({ error: 'subscriptionId required' }, { status: 400, headers: cors });
        const owned = await pgSelectOne(env, 'billing_subscriptions', `subscription_id=eq.${encodeURIComponent(subId)}&user_id=eq.${encodeURIComponent(jp.sub)}&select=subscription_id`);
        if (!owned) return Response.json({ error: 'not your subscription' }, { status: 403, headers: cors });
        try {
          const current = await getSubscription(env, subId);
          if (current.status >= 400) return Response.json({ error: 'could not read subscription state', detail: (current.json as any)?.message }, { status: 502, headers: cors });
          const state = String((current.json as any)?.status ?? '');
          if (state === 'ACTIVE') return Response.json({ status: 'active' }, { headers: cors });
          if (state !== 'SUSPENDED') {
            return Response.json({ error: 'cannot resume', status: state, detail: `A ${state.toLowerCase()} subscription cannot be resumed.` }, { status: 409, headers: cors });
          }
          const a = await activateSubscription(env, subId);
          if (a.status >= 400) return Response.json({ error: 'resume failed', detail: a.json?.message }, { status: 502, headers: cors });
          await pgRpc(env, 'apply_paypal_event', { p_event_id: `manual-resume-${subId}`, p_event_type: 'BILLING.SUBSCRIPTION.ACTIVATED', p_resource: { id: subId, status: 'ACTIVE' } });
          return Response.json({ status: 'active' }, { headers: cors });
        } catch (err: any) {
          if (err instanceof BillingNotConfigured) return Response.json({ error: err.message, configured: false }, { status: 503, headers: cors });
          console.error('[paypal/resume]', err);
          return Response.json({ error: 'resume failed' }, { status: 502, headers: cors });
        }
      }

      // POST /api/billing/paypal/reconcile — read the AUTHORITATIVE PayPal subscription state for the
      // caller's own linked subscriptions and apply it, so a delayed/missing webhook still resolves.
      if (url.pathname === '/api/billing/paypal/reconcile' && request.method === 'POST') {
        const token = bearer(request);
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        try {
          const rows = (await (await fetch(`${env.SUPABASE_URL}/rest/v1/billing_subscriptions?user_id=eq.${encodeURIComponent(jp.sub)}&provider=eq.paypal&select=subscription_id,status`, { headers: pgHeaders(env) })).json()) as { subscription_id: string; status: string }[];
          const out: { subscriptionId: string; status: string; applied: string; repaired: number; coveragePending: number }[] = [];
          for (const r of rows ?? []) {
            const g = await getSubscription(env, r.subscription_id);
            if (g.status >= 400) return Response.json({ error: 'could not read subscription state', detail: g.json?.message }, { status: 502, headers: cors });
            const status = g.json?.status ?? r.status;
            const planId = g.json?.plan_id ?? null;
            const statusTime = g.json?.status_update_time ?? g.json?.update_time ?? new Date().toISOString();
            const applied = await pgRpc(env, 'apply_paypal_event', { p_event_id: `reconcile-${r.subscription_id}-${status}-${statusTime}`, p_event_type: status === 'ACTIVE' ? 'BILLING.SUBSCRIPTION.ACTIVATED' : 'BILLING.SUBSCRIPTION.UPDATED', p_resource: { id: r.subscription_id, status, plan_id: planId, update_time: statusTime } });
            // Repair captured payments that arrived without a paid-through date. Coverage is bound only
            // to the payment PayPal identifies as its latest; anything else stays pending rather than
            // borrowing a period that belongs to another sale.
            const open = (await (await fetch(`${env.SUPABASE_URL}/rest/v1/billing_payments?subscription_id=eq.${encodeURIComponent(r.subscription_id)}&status=eq.captured&period_end=is.null&select=payment_id,captured_at`, { headers: pgHeaders(env) })).json()) as { payment_id: string; captured_at: string | null }[];
            const win = open?.length ? await coverageWindow(env, r.subscription_id) : { start: null, end: null, lastPaymentTime: null };
            let repaired = 0;
            let pending = 0;
            for (const p of open ?? []) {
              const bound = canBindWindow(p.captured_at, win.lastPaymentTime, win.end);
              if (!bound) { pending++; continue; }
              const res = await pgRpc(env, 'set_payment_coverage', { p_payment_id: p.payment_id, p_period_start: win.start, p_period_end: win.end });
              if (res === 'applied') repaired++;
            }
            out.push({ subscriptionId: r.subscription_id, status, applied, repaired, coveragePending: pending });
          }
          return Response.json({ reconciled: out }, { headers: cors });
        } catch (err: any) {
          if (err instanceof BillingNotConfigured) return Response.json({ error: err.message, configured: false }, { status: 503, headers: cors });
          console.error('[paypal/reconcile]', err);
          return Response.json({ error: 'reconcile failed' }, { status: 502, headers: cors });
        }
      }

      // --- POST /api/internal/activate ---
      if (url.pathname === '/api/internal/activate' && request.method === 'POST') {
        const ipAddress = getClientIp(request);
        if (!env.INTERNAL_ACTIVATION_CODE) {
          return Response.json({ error: 'Activation failed' }, { status: 401, headers: cors });
        }
        if (!(await allowActivationAttempt(env, ipAddress))) {
          return Response.json({ error: 'Activation failed' }, { status: 429, headers: cors });
        }
        const parsed = ActivationSchema.safeParse(await readBoundedJson(request, 2_048));
        const activationCode = parsed.success ? parsed.data.activationCode.trim() : '';
        if (!parsed.success || !(await activationCodeMatches(activationCode, env.INTERNAL_ACTIVATION_CODE))) {
          return Response.json({ error: 'Activation failed' }, { status: 401, headers: cors });
        }
        if (!(await allowGlobalIssuance(env))) {
          return Response.json({ error: 'Activation failed' }, { status: 429, headers: cors });
        }
        const issued = await issueDeviceToken(env, parsed.data.deviceLabel, internalTokenTtlDays(env), internalMaxActiveDevices(env));
        if (!issued) return Response.json({ error: 'Activation failed' }, { status: 429, headers: cors });
        return Response.json({ token: issued.token, deviceLabel: issued.record.label, expiresAt: issued.record.expiresAt }, { status: 201, headers: cors });
      }

      // --- POST /api/internal/revoke ---
      if (url.pathname === '/api/internal/revoke' && request.method === 'POST') {
        const ipAddress = getClientIp(request);
        const parsed = RevokeDeviceSchema.safeParse(await readBoundedJson(request, 2_048));
        if (!env.INTERNAL_ACTIVATION_CODE || !parsed.success || !(await allowActivationAttempt(env, ipAddress)) || !(await activationCodeMatches(parsed.data.activationCode, env.INTERNAL_ACTIVATION_CODE))) {
          return Response.json({ error: 'Request failed' }, { status: 401, headers: cors });
        }
        // Idempotent generic response avoids exposing device inventory.
        await revokeDeviceToken(env, parsed.data.deviceId);
        return Response.json({ ok: true }, { status: 200, headers: cors });
      }

      // --- GET /api/usage ---
      if (url.pathname === '/api/usage' && request.method === 'GET') {
        const authHeader = request.headers.get('Authorization') ?? '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: cors });
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const ipAddress = getClientIp(request);
        const usage = await getUsageSummary(env, jp.sub, ipAddress);
        return Response.json({
          plan: usage.plan,
          pages_used: usage.aiPagesUsed,
          pages_limit: usage.aiPagesLimit,
          by_tool: usage.byTool,
        }, { headers: cors });
      }

      // --- POST /api/execute ---
      if (url.pathname === '/api/execute' && request.method === 'POST') {
        const authHeader = request.headers.get('Authorization') ?? '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        // CRITICAL: Require authentication - no more free checks for anonymous users
        if (!token) {
          return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        }
        const jp = await verifyJWT(token, env);
        if (!jp) return Response.json({ error: 'Invalid or expired token' }, { status: 401, headers: cors });

        const body = await readBoundedJson(request, 8_192);
        const parseResult = ExecuteCheckSchema.safeParse(body);
        if (!parseResult.success) return Response.json({ error: 'Invalid payload' }, { status: 400, headers: cors });

        const { toolId, pageCount } = parseResult.data;
        if (!isAiTool(toolId) && !isFreeTool(toolId)) {
          return Response.json({ error: 'Unknown tool' }, { status: 400, headers: cors });
        }
        const ipAddress = getClientIp(request);
        const limit = await checkServerLimit(env, jp.sub, ipAddress, toolId, pageCount);
        if (!limit.allowed) {
          return Response.json({
            allowed: false,
            reason: limit.reason,
            plan: limit.plan,
            pages_used: limit.aiPagesUsed,
            limit: limit.aiPagesLimit,
            next_reset: limit.nextReset,
          }, { status: 402, headers: cors });
        }
        return Response.json({ allowed: true, plan: limit.plan, pages_used: limit.aiPagesUsed, limit: limit.aiPagesLimit }, { headers: cors });
      }

      // --- POST /api/ai ---
      if (url.pathname === '/api/ai' && request.method === 'POST') {
        // Kill switch, checked before authentication, before any reservation, before any provider
        // call: one secret put stops paid spend without a redeploy.
        if ((env.AI_PROXY_ENABLED ?? 'true').trim().toLowerCase() === 'false') {
          return Response.json(
            { error: 'Cloud AI processing is temporarily disabled for maintenance.', configured: false },
            { status: 503, headers: cors },
          );
        }
        const authHeader = request.headers.get('Authorization') ?? '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        // Opaque internal device tokens are accepted only on this AI route; all other
        // endpoints retain their existing Clerk-only authentication contract.
        const device = token.startsWith('pfd_') ? await verifyDeviceToken(env, token) : null;
        const jp = device ? null : await verifyJWT(token, env);
        if (!device && !jp) return Response.json({ error: 'Invalid or expired token' }, { status: 401, headers: cors });
        if (device && !(await allowDeviceRequest(env, device.deviceId))) {
          return Response.json({ error: 'AI request failed. Please try again later.' }, { status: 429, headers: cors });
        }

        const ipAddress = getClientIp(request);
        const body = await readBoundedJson(request, 12 * 1024 * 1024);
        const parseResult = AiRequestSchema.safeParse(body);
        if (!parseResult.success) return Response.json({ error: 'Invalid AI request format' }, { status: 400, headers: cors });
        const { toolId, messages } = parseResult.data;
        if (!isAiTool(toolId)) return Response.json({ error: 'Unknown AI tool' }, { status: 400, headers: cors });
        const pagesRequested = countImagePages(messages);
        if (!pagesRequested || pagesRequested > 20) {
          return Response.json({ error: 'Invalid or excessive image payload' }, { status: 400, headers: cors });
        }
        // Capability verification (Batch 03): a vision tool must actually receive
        // images. Reject before spend when the payload can't satisfy the model.
        if (toolNeedsVision(toolId) && pagesRequested === 0) {
          return Response.json({ error: 'This tool requires document images in the request' }, { status: 400, headers: cors });
        }

        // Internal devices are provisioned outside the public Clerk/Supabase quota system.
        // Their authorization is the revocable KV record validated above.
        if (device) return proxyInternalAiRequest(env, toolId, messages, cors);

        // The reservation is atomic and includes PENDING rows in quota totals.
        const reservation = await reserveUsage(env, jp!.sub, ipAddress, toolId, pagesRequested);
        if (!reservation.limit.allowed) {
          return Response.json({ error: reservation.limit.reason, plan: reservation.limit.plan }, { status: 402, headers: cors });
        }

        let settled = false;
        try {
          const providers = getProviderChain(env, toolId);
          if (providers.length === 0) throw new Error('No AI providers configured');
          let providerData: unknown = null;
          let finalError: { error: string; status: number } = { error: 'AI processing failed. Please try again later.', status: 502 };

          for (const provider of providers) {
            const result = await callAiProviderResult(provider, toolId, messages);
            if (result.ok) {
              try {
                const parsed: unknown = JSON.parse(result.body);
                if (!hasNonEmptyAiProviderPayload(parsed)) throw new Error('Provider returned empty AI output');
                providerData = parsed;
                break;
              } catch (parseError) {
                // Malformed JSON or empty output is one provider having failed, not the whole request
                // having failed, so it gets treated like any other retryable status.
                console.error(`[AI PROVIDER FAIL] ${provider.name.toUpperCase()} returned an invalid 200:`, String((parseError as Error)?.message).slice(0, 300));
                finalError = mapProviderError(502);
                continue;
              }
            }
            console.error(`[AI PROVIDER FAIL] ${provider.name.toUpperCase()} returned ${result.status}`);
            finalError = mapProviderError(result.status);
            if (!shouldTryNextProvider(result.status)) break;
          }

          if (!providerData) {
            await settleUsage(env, reservation.requestId, 'ERROR', reservation.trackingKey);
            settled = true;
            return Response.json({ error: finalError.error }, { status: finalError.status, headers: cors });
          }

          // Do not disclose a paid response until authoritative settlement succeeds.
          await settleUsage(env, reservation.requestId, 'SUCCESS', reservation.trackingKey);
          settled = true;
          return new Response(JSON.stringify(providerData), {
            status: 200,
            headers: { ...cors as Record<string, string>, 'Content-Type': 'application/json' },
          });
        } catch (error) {
          if (!settled) {
            try {
              await settleUsage(env, reservation.requestId, 'ERROR', reservation.trackingKey);
              settled = true;
            } catch (settlementError) {
              console.error('[Billing] Unable to release reservation:', settlementError);
            }
          }
          console.error('[AI] Processing failed:', error);
          return Response.json({ error: 'AI processing failed. Please try again later.' }, { status: 502, headers: cors });
        }
      }

      // --- POST /api/usage/report ---
      if (url.pathname === '/api/usage/report' && request.method === 'POST') {
        const authHeader = request.headers.get('Authorization') ?? '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jwt = await verifyJWT(token, env);
        if (!jwt) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        const parseResult = UsageReportSchema.safeParse(await readBoundedJson(request, 32_768));
        if (!parseResult.success || !isFreeTool(parseResult.data.toolId)) {
          return Response.json({ error: 'Only known local tools may report telemetry' }, { status: 400, headers: cors });
        }
        try {
          const summary = await reportAndSummarize(env, jwt.sub, getClientIp(request), {
            toolId: parseResult.data.toolId,
            pagesProcessed: parseResult.data.pagesProcessed,
            fileSizeBytes: parseResult.data.fileSizeBytes ?? 0,
            fileName: parseResult.data.fileName ?? 'unknown',
            status: parseResult.data.status,
            error: parseResult.data.error,
          });
          return Response.json(summary, {
            status: 200,
            headers: { ...(cors as Record<string, string>), 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          console.error('[usage/report] error:', err);
          return Response.json({ error: 'Failed to record usage' }, { status: 500, headers: cors });
        }
      }

      // --- GET /api/usage/summary ---
      if (url.pathname === '/api/usage/summary' && request.method === 'GET') {
        const authHeader = request.headers.get('Authorization') ?? '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) return Response.json({ error: 'Authentication required' }, { status: 401, headers: cors });
        const jwt = await verifyJWT(token, env);
        if (!jwt) return Response.json({ error: 'Invalid token' }, { status: 401, headers: cors });
        try {
          const summary = await getUsageSummary(env, jwt.sub, getClientIp(request));
          return Response.json(summary, {
            status: 200,
            headers: { ...(cors as Record<string, string>), 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          console.error('[usage/summary] error:', err);
          return Response.json({ error: 'Failed to fetch summary' }, { status: 500, headers: cors });
        }
      }

      return Response.json({ error: 'Not found' }, { status: 404, headers: cors });
    } catch (error) {
      console.error('[Worker] Uncaught error:', error);
      return Response.json(
        { error: 'Internal server error' },
        { status: 500, headers: cors },
      );
    }
  },
};
