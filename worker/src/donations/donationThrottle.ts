/**
 * The donation spam brake, in one place, with its keys spelled out.
 *
 * Donations are anonymous, so the only thing to rate-limit against is the edge-supplied client IP — hashed,
 * because a raw IP in a KV key is personal data sitting in a store the product never needs to hold. The window
 * is fixed (not sliding) so a key is `don:<kind>:<who>:<windowStart>` and a burst cannot drift its own key.
 *
 * The origin gate in the Worker is a browser check: a request with no `Origin` header at all — curl, a script,
 * or PayPal's own return navigation — passes it. So for anything that is not a browser tab, these windows are
 * the *only* brake, and they are what a caller can exhaust. That is why the window is counted before the body
 * is even parsed: a flood of malformed requests still has to cost something.
 *
 * Cloudflare KV is eventually consistent and `put` is not atomic with `get`, so this is a coarse brake that
 * makes bulk abuse expensive, not exact accounting. Two requests in different edge data centres can both see
 * count 1. That is the accepted trade: the thing being protected is a payment call that charges the visitor,
 * not this site's balance.
 */
export const WINDOW_SECONDS = 600;
/** Longer than the window so a key cannot expire mid-window and reset a burst to zero. */
export const TTL_SECONDS = 660;

export const LIMITS = {
  createPerIp: 10,
  capturePerIp: 20,
  capturePerOrder: 5,
} as const;

/** Injected so the Worker's own KV counter stays the single implementation of the counting rule. */
export type Counter = (key: string, limit: number, ttlSeconds: number) => Promise<boolean>;

export function windowStart(nowSeconds: number): number {
  return Math.floor(nowSeconds / WINDOW_SECONDS) * WINDOW_SECONDS;
}

export function retryAfterSeconds(nowSeconds: number): number {
  const remaining = windowStart(nowSeconds) + WINDOW_SECONDS - nowSeconds;
  return Math.max(1, Math.min(WINDOW_SECONDS, Math.ceil(remaining)));
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export async function allowDonationCreate(
  counter: Counter,
  hashedIp: string,
  at: number = nowSeconds(),
): Promise<boolean> {
  return counter(`don:create:${hashedIp}:${windowStart(at)}`, LIMITS.createPerIp, TTL_SECONDS);
}

export async function allowDonationCaptureByIp(
  counter: Counter,
  hashedIp: string,
  at: number = nowSeconds(),
): Promise<boolean> {
  return counter(`don:capture:${hashedIp}:${windowStart(at)}`, LIMITS.capturePerIp, TTL_SECONDS);
}

/** The per-order limit is what stops one approved order being replayed against the capture endpoint. */
export async function allowDonationCaptureForOrder(
  counter: Counter,
  orderId: string,
  at: number = nowSeconds(),
): Promise<boolean> {
  return counter(`don:order:${orderId}:${windowStart(at)}`, LIMITS.capturePerOrder, TTL_SECONDS);
}
