import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'site/assets/site.js'), 'utf8');

/**
 * Production has no /app any more: PayPal returns the buyer to the site root, so the root page has to
 * carry the confirmation itself. The ?checkout= parameter may only choose the message — every plan or
 * payment claim must come from the Worker's /api/billing/entitlement answer.
 */
async function boot(url: string, { token, entitlement }: { token: string | null; entitlement: unknown }) {
  const dom = new JSDOM('<body data-page="home"><div id="nav-root"></div><main id="main"></main></body>', {
    url,
    runScripts: 'outside-only',
  });
  const { window } = dom;
  Object.defineProperty(window.document, 'readyState', { value: 'loading', configurable: true });
  const readyListeners: Array<() => void> = [];
  const addEventListener = window.document.addEventListener.bind(window.document);
  window.document.addEventListener = ((type: string, listener: any, options?: any) => {
    if (type === 'DOMContentLoaded') readyListeners.push(listener);
    else addEventListener(type, listener, options);
  }) as any;
  window.matchMedia = () => ({ matches: true }) as any;
  window.PRISM = { ALL: [], WORKER: 'https://prism-worker.prismfilehero.workers.dev', AUTH: { clerkPublishableKey: 'pk_test_x' } } as any;
  const calls: string[] = [];
  const authHeaders: Array<string | null> = [];
  window.fetch = vi.fn(async (input: any, init?: any) => {
    const u = String(input);
    calls.push(u);
    authHeaders.push(init?.headers?.authorization ?? null);
    if (u.includes('/api/billing/entitlement')) {
      return { ok: true, status: 200, json: async () => entitlement } as any;
    }
    return { ok: true, status: 200, json: async () => ({}) } as any;
  }) as any;
  window.eval(script);
  window.PRFAuth = {
    enabled: true,
    ensure: () => Promise.resolve({ isSignedIn: Boolean(token) }),
    getToken: () => Promise.resolve(token),
    onChange: () => () => {},
  } as any;
  readyListeners.forEach((listener) => listener());
  window.dispatchEvent(new window.Event('load'));
  for (let i = 0; i < 12; i++) await Promise.resolve();
  const panel = window.document.querySelector('[role="status"]');
  return {
    text: panel?.textContent ?? '',
    panel: Boolean(panel),
    calls,
    authHeaders,
    url: window.location.search,
    close: () => window.close(),
  };
}

describe('payment confirmation on the site root', () => {
  it('confirms an entitled buyer from the server answer, not from the URL', async () => {
    const r = await boot('https://prismfilehero.com/?checkout=success', {
      token: 'jwt-abc',
      entitlement: { entitled: true, plan: 'pro', subscription_status: 'active', paid_until: '2027-01-01T00:00:00Z' },
    });
    expect(r.panel).toBe(true);
    expect(r.text).toMatch(/Confirming your payment|pro is active/i);
    expect(r.text).toContain('pro is active');
    expect(r.calls.some((u) => u.endsWith('/api/billing/entitlement'))).toBe(true);
    expect(r.authHeaders).toContain('Bearer jwt-abc');
    r.close();
  });

  it('strips the checkout parameter so a reload cannot re-assert the state', async () => {
    const r = await boot('https://prismfilehero.com/?checkout=success', {
      token: 'jwt-abc',
      entitlement: { entitled: true, plan: 'business', subscription_status: 'active', paid_until: null },
    });
    expect(r.url).not.toContain('checkout');
    expect(r.text).toContain('business is active');
    r.close();
  });

  it('asks the buyer to sign in when there is no session to check', async () => {
    const r = await boot('https://prismfilehero.com/?checkout=success', { token: null, entitlement: null });
    expect(r.text).toMatch(/Sign in to confirm/i);
    r.close();
  });

  it('reports a cancelled checkout without claiming anything about a payment', async () => {
    const r = await boot('https://prismfilehero.com/?checkout=cancelled', { token: 'jwt-abc', entitlement: null });
    expect(r.text).toMatch(/Checkout cancelled/i);
    expect(r.calls.filter((u) => u.includes('/api/billing/entitlement'))).toHaveLength(0);
    r.close();
  });

  it('says nothing when the visitor did not come back from PayPal', async () => {
    const r = await boot('https://prismfilehero.com/', { token: 'jwt-abc', entitlement: null });
    expect(r.panel).toBe(false);
    expect(r.calls.filter((u) => u.includes('/api/billing/entitlement'))).toHaveLength(0);
    r.close();
  });
});
