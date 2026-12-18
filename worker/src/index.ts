import { z } from 'zod';
import { activationCodeMatches, issueDeviceToken, revokeDeviceToken, sha256Base64Url } from './deviceTokens';
import {
  DonationNotCapturableError,
  PayPalProviderError,
  captureDonationOrder,
  createDonationOrder,
} from './donations/paypalOrders';
import { isDonationAmount, isPayPalOrderId } from './donations/donationPolicy';
import {
  allowDonationCaptureByIp,
  allowDonationCaptureForOrder,
  allowDonationCreate,
  retryAfterSeconds,
} from './donations/donationThrottle';

interface Env {
  /** Comma-separated explicit CORS origins. */
  ALLOWED_ORIGINS?: string;
  /** Comma-separated trusted HTTPS host suffixes for one-label preview subdomains. */
  ALLOWED_ORIGIN_SUFFIXES?: string;
  /** Legacy single-origin CORS setting, retained for existing deployments. */
  ALLOWED_ORIGIN?: string;
  /** Secret set with `wrangler secret put INTERNAL_ACTIVATION_CODE`. */
  INTERNAL_ACTIVATION_CODE?: string;
  /** Optional non-secret configuration; defaults to 90 days. */
  INTERNAL_DEVICE_TOKEN_TTL_DAYS?: string;
  /** Optional non-secret cap, constrained to 1-25 and defaulting to 10. */
  INTERNAL_MAX_ACTIVE_DEVICES?: string;
  KV: KVNamespace;
  /** PayPal REST credentials, set with `wrangler secret put`. Never read by any other route. */
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_SECRET?: string;
  /** Exactly 'live' or 'sandbox'. Anything else — unset, empty, misspelled — is refused before a request, because guessing either way decides which PayPal a donation touches. */
  PAYPAL_ENV?: string;
  /** The site's own bare origin. Return and cancel URLs are built from this and nothing else. */
  FRONTEND_URL?: string;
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
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self';",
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

function internalMaxActiveDevices(env: Env): number {
  const configured = Number(env.INTERNAL_MAX_ACTIVE_DEVICES ?? 10);
  return Number.isInteger(configured) && configured >= 1 && configured <= 25 ? configured : 10;
}

function internalTokenTtlDays(env: Env): number {
  const configured = Number(env.INTERNAL_DEVICE_TOKEN_TTL_DAYS ?? 90);
  return Number.isInteger(configured) && configured >= 1 && configured <= 365 ? configured : 90;
}

// ---- Zod schemas ----
const DeviceIdSchema = z.string().regex(/^[A-Za-z0-9_-]{24}$/);

const RevokeDeviceSchema = z.object({
  activationCode: z.string().min(32).max(256),
  deviceId: DeviceIdSchema,
}).strict();

const DonationCreateSchema = z
  .object({ amount: z.string() })
  .strict();

const ActivationSchema = z.object({
  activationCode: z.string().min(32).max(256),
  deviceLabel: z.string().trim().min(1).max(80),
}).strict();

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

// ---- anonymous product telemetry ----
// Counts only. No file names, document contents, account identifiers or raw IP addresses are stored here.
// The general /api/ throttle above already hashes the edge IP for abuse control; these counters do not.
const TELEMETRY_EVENTS = [
  'page_view',
  'tool_open',
  'tool_run',
  'tool_success',
  'tool_error',
  'tool_warning',
  'download_click',
  'js_error',
] as const;
const TELEMETRY_PAGES = ['home', 'financial', 'donate', 'support', 'legal', 'tools', 'other'] as const;
const TELEMETRY_KINDS = [
  'password',
  'no_text',
  'no_images',
  'reconcile',
  'invalid_file',
  'empty_file',
  'draft',
  'type_error',
  'reference_error',
  'range_error',
  'syntax_error',
  'unhandled',
  'unknown',
] as const;

const TelemetrySchema = z.object({
  event: z.enum(TELEMETRY_EVENTS),
  tool: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/).optional(),
  page: z.enum(TELEMETRY_PAGES).optional(),
  kind: z.enum(TELEMETRY_KINDS).optional(),
  durationMs: z.number().int().min(0).max(600_000).optional(),
  visitor: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/).optional(),
}).strict();

type TelemetryEvent = z.infer<typeof TelemetrySchema>;
type TelemetryToolStat = {
  open: number;
  run: number;
  success: number;
  error: number;
  warning: number;
  download: number;
  durationMs: number;
  durationCount: number;
};
type TelemetryDay = {
  events: Record<string, number>;
  visitors: string[];
};
type TelemetrySummary = {
  month: string;
  events: Record<string, number>;
  tools: Record<string, TelemetryToolStat>;
  pages: Record<string, number>;
  errors: Record<string, number>;
  days: Record<string, TelemetryDay>;
  updatedAt: string;
};

function emptyTelemetryTool(): TelemetryToolStat {
  return { open: 0, run: 0, success: 0, error: 0, warning: 0, download: 0, durationMs: 0, durationCount: 0 };
}

function telemetryMonthKey(month: string): string {
  return `metrics:v1:month:${month}`;
}

async function recordTelemetry(env: Env, data: TelemetryEvent): Promise<void> {
  const now = new Date();
  const month = now.toISOString().slice(0, 7);
  const day = now.toISOString().slice(0, 10);
  const key = telemetryMonthKey(month);
  const existing = env.KV ? (await env.KV.get(key, 'json')) as TelemetrySummary | null : null;
  const summary: TelemetrySummary = existing && existing.month === month
    ? existing
    : { month, events: {}, tools: {}, pages: {}, errors: {}, days: {}, updatedAt: now.toISOString() };

  summary.events[data.event] = (summary.events[data.event] || 0) + 1;
  if (data.page && data.event === 'page_view') summary.pages[data.page] = (summary.pages[data.page] || 0) + 1;
  if (data.kind && (data.event === 'tool_error' || data.event === 'js_error')) {
    summary.errors[data.kind] = (summary.errors[data.kind] || 0) + 1;
  }

  if (data.tool) {
    // A bounded tool map keeps a malformed or hostile caller from growing one KV value without limit.
    if (!summary.tools[data.tool] && Object.keys(summary.tools).length < 200) {
      summary.tools[data.tool] = emptyTelemetryTool();
    }
    const tool = summary.tools[data.tool];
    if (tool) {
      if (data.event === 'tool_open') tool.open += 1;
      if (data.event === 'tool_run') tool.run += 1;
      if (data.event === 'tool_success') tool.success += 1;
      if (data.event === 'tool_error') tool.error += 1;
      if (data.event === 'tool_warning') tool.warning += 1;
      if (data.event === 'download_click') tool.download += 1;
      if (typeof data.durationMs === 'number') {
        tool.durationMs += data.durationMs;
        tool.durationCount += 1;
      }
    }
  }

  let dayStat = summary.days[day] as unknown as TelemetryDay | Record<string, number> | undefined;
  if (!dayStat || typeof dayStat !== 'object' || Array.isArray(dayStat) || !('events' in dayStat)) {
    dayStat = { events: (dayStat as Record<string, number>) || {}, visitors: [] };
    summary.days[day] = dayStat as TelemetryDay;
  }
  const today = dayStat as TelemetryDay;
  today.events[data.event] = (today.events[data.event] || 0) + 1;

  if (data.visitor) {
    const visitorHash = await sha256Base64Url(data.visitor);
    if (!today.visitors.includes(visitorHash) && today.visitors.length < 10_000) {
      today.visitors.push(visitorHash);
    }
  }
  summary.updatedAt = now.toISOString();

  // Log only safe dimensions to Workers Logs (now enabled); never the request body.
  console.log('[telemetry]', data.event, data.tool || '', data.page || '', data.kind || '', typeof data.durationMs === 'number' ? data.durationMs : '');
  if (env.KV) await env.KV.put(key, JSON.stringify(summary), { expirationTtl: 60 * 60 * 24 * 400 });
}

export default {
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
        if (!(await allowCounter(env, `api-rate:${await sha256Base64Url(ipAddress)}`, 180, 60))) {
          return Response.json({ error: 'Too many requests' }, { status: 429, headers: cors });
        }
      }

      // --- POST /api/telemetry ---
      // Same-origin only, strict schema, bounded body. The response is deliberately empty.
      if (url.pathname === '/api/telemetry' && request.method === 'POST') {
        if (!isAllowed) return Response.json({ error: 'Forbidden' }, { status: 403, headers: cors });
        const parsed = TelemetrySchema.safeParse(await readBoundedJson(request, 512));
        if (!parsed.success || (parsed.data.event.startsWith('tool_') && !parsed.data.tool)) {
          return Response.json({ error: 'Invalid telemetry event' }, { status: 400, headers: cors });
        }
        await recordTelemetry(env, parsed.data);
        return new Response(null, { status: 204, headers: cors });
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

      // --- donations ---
      // The only place this product touches money, and it is anonymous on purpose: no credential is read, no
      // record is written, and giving unlocks nothing. The throttle runs before validation so a burst is
      // counted even when every request in it is malformed, and the key is a hash of the edge IP because a raw
      // IP in a KV key is personal data this site has no reason to hold.
      if (url.pathname.startsWith('/api/donations/')) {
        const counter = (key: string, limit: number, ttlSeconds: number) => allowCounter(env, key, limit, ttlSeconds);
        const hashedIp = await sha256Base64Url(getClientIp(request));
        const tooSoon = () =>
          Response.json(
            { error: 'Too many requests' },
            {
              status: 429,
              headers: { ...cors, 'Retry-After': String(retryAfterSeconds(Math.floor(Date.now() / 1000))) },
            },
          );
        const providerProblem = (error: unknown): Response | null => {
          if (error instanceof PayPalProviderError) {
            return Response.json({ error: 'The donation service is unavailable' }, { status: 502, headers: cors });
          }
          if (error instanceof DonationNotCapturableError) {
            return Response.json({ error: 'That donation cannot be completed' }, { status: 409, headers: cors });
          }
          return null;
        };

        if (url.pathname === '/api/donations/paypal/orders' && request.method === 'POST') {
          if (!(await allowDonationCreate(counter, hashedIp))) return tooSoon();
          const parsed = DonationCreateSchema.safeParse(await readBoundedJson(request, 1024));
          if (!parsed.success || !isDonationAmount(parsed.data.amount)) {
            return Response.json({ error: 'Choose a donation amount between $1 and $500' }, { status: 400, headers: cors });
          }
          try {
            const order = await createDonationOrder(env, parsed.data.amount, crypto.randomUUID());
            return Response.json(order, { status: 200, headers: cors });
          } catch (error) {
            const mapped = providerProblem(error);
            if (mapped) return mapped;
            throw error;
          }
        }

        const captureRoute = /^\/api\/donations\/paypal\/orders\/([^/]+)\/capture$/.exec(url.pathname);
        if (captureRoute && request.method === 'POST') {
          const orderId = captureRoute[1];
          if (!isPayPalOrderId(orderId)) {
            return Response.json({ error: 'That is not an order reference' }, { status: 400, headers: cors });
          }
          if (!(await allowDonationCaptureByIp(counter, hashedIp))) return tooSoon();
          if (!(await allowDonationCaptureForOrder(counter, orderId))) return tooSoon();
          try {
            const captured = await captureDonationOrder(env, orderId, crypto.randomUUID());
            return Response.json(captured, { status: captured.status === 'PENDING' ? 202 : 200, headers: cors });
          } catch (error) {
            const mapped = providerProblem(error);
            if (mapped) return mapped;
            throw error;
          }
        }

        // Anything else under /api/donations/ has no handler, and a guess must not become a page.
        return Response.json({ error: 'Not found' }, { status: 404, headers: cors });
      }

      return Response.json({ error: 'Not found' }, { status: 404, headers: cors });
    } catch (error) {
      // Never the error object: it can carry a provider response, a request body or an id, and the
      // Workers tail is not where this product wants any of those. The class of failure is what an
      // operator needs, and the mapped donation errors never reach this line anyway.
      console.error('[Worker] Uncaught error:', error instanceof Error ? error.name : 'non-Error', '— answered 500');
      return Response.json(
        { error: 'Internal server error' },
        { status: 500, headers: cors },
      );
    }
  },
};
