import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'site/assets/upgrade.js'), 'utf8');

const PAGE = `<!doctype html><html><body>
  <div id="up-summary"></div><div id="up-auth"></div>
  <div id="up-action"></div><div id="up-status" role="status" aria-live="polite"></div>
</body></html>`;

/**
 * The page between pricing and PayPal. Its whole job is to never claim more than the server said:
 * the URL may name a plan, but only /api/billing/entitlement decides whether someone already has it,
 * and only the Worker's subscribe answer decides whether a checkout exists. A click must not be able
 * to create two subscriptions.
 */
function boot({ search = '', token = 'jwt-1', entitlement, subscribe, mountSignIn, omitSignInMount }: {
  search?: string;
  token?: string | null;
  entitlement?: { status: number; body?: unknown } | 'network';
  subscribe?: { status: number; body?: unknown } | 'network';
  mountSignIn?: (el: Element) => Promise<void>;
  omitSignInMount?: boolean;
}) {
  const dom = new JSDOM(PAGE, { url: `https://prismfilehero.com/upgrade.html${search}`, runScripts: 'outside-only' });
  const { window } = dom;
  const calls: { url: string; init: any }[] = [];
  const navigations: string[] = [];
  const ent = entitlement ?? { status: 200, body: { entitled: false, plan: 'free', subscription_status: 'inactive', paid_until: null } };
  const sub = subscribe ?? { status: 201, body: { status: 'pending', plan: 'pro', subscriptionId: 'I-1', approveUrl: 'https://paypal.test/approve' } };
  window.fetch = vi.fn(async (url: any, init: any) => {
    const u = String(url);
    calls.push({ url: u, init });
    const isEnt = u.includes('/api/billing/entitlement');
    const spec = isEnt ? ent : sub;
    if (spec === 'network') throw new TypeError('failed to fetch');
    return { ok: spec.status < 400, status: spec.status, json: async () => spec.body } as any;
  }) as any;
  window.eval(script);
  const signInDep = omitSignInMount
    ? {}
    : { mountSignIn: mountSignIn ?? ((el: Element) => { el.textContent = 'CLERK_SIGN_IN_CARD'; return Promise.resolve(); }) };
  window.PrismUpgrade.boot({
    worker: 'https://worker.test',
    getToken: () => Promise.resolve(token),
    navigate: (href: string) => navigations.push(href),
    ...signInDep,
  });
  const text = (id: string) => window.document.getElementById(id)?.textContent ?? '';
  const flush = async () => { for (let i = 0; i < 25; i++) await Promise.resolve(); };
  return { window, calls, navigations, text, flush, doc: window.document };
}

describe('checkout parameters', () => {
  it('takes the plan and cycle the visitor chose', () => {
    expect(boot({}).window.PrismUpgrade.resolveParams('?plan=business&cycle=monthly'))
      .toEqual({ plan: 'business', cycle: 'monthly' });
  });

  it('falls back to pro/annual on missing or invented values', () => {
    const { PrismUpgrade } = boot({}).window;
    expect(PrismUpgrade.resolveParams('')).toEqual({ plan: 'pro', cycle: 'annual' });
    expect(PrismUpgrade.resolveParams('?plan=enterprise&cycle=weekly')).toEqual({ plan: 'pro', cycle: 'annual' });
  });
});

describe('states, in precedence order', () => {
  it('signed out mounts the sign-in card and fires no subscribe request', async () => {
    const r = boot({ token: null });
    await r.flush();
    expect(r.text('up-auth')).toContain('CLERK_SIGN_IN_CARD');
    expect(r.calls.map((c) => c.url)).not.toContain('https://worker.test/api/billing/paypal/subscribe');
    r.window.close();
  });

  it('a page that cannot run Clerk at all still says where to sign in', async () => {
    // Clerk only works on a secure origin, so the real mountSignIn is unavailable rather than failing
    // quietly. An empty box where a sign-in form should be is indistinguishable from a broken page.
    const r = boot({ token: null, omitSignInMount: true });
    await r.flush();
    const link = r.doc.querySelector('#up-auth a');
    expect(link?.getAttribute('href')).toBe('account.html');
    expect(link?.textContent).toMatch(/sign in/i);
    r.window.close();
  });

  it('someone who already has the plan is not sold it again', async () => {
    const r = boot({
      search: '?plan=business&cycle=annual',
      entitlement: { status: 200, body: { entitled: true, plan: 'business', subscription_status: 'active', paid_until: '2027-01-01T00:00:00Z' } },
    });
    await r.flush();
    expect(r.text('up-summary')).toMatch(/business/i);
    expect(r.text('up-summary')).not.toMatch(/Continue to PayPal/);
    expect(r.doc.querySelector('#up-action button')).toBeNull();
    expect(r.calls.map((c) => c.url)).not.toContain('https://worker.test/api/billing/paypal/subscribe');
    r.window.close();
  });

  it('signed in on free shows the price for the chosen cycle and one action', async () => {
    const r = boot({ search: '?plan=pro&cycle=monthly' });
    await r.flush();
    expect(r.text('up-summary')).toMatch(/\$10\.00/);
    const btn = r.doc.querySelector('#up-action button');
    expect(btn).toBeTruthy();
    expect(btn!.textContent).toContain('Continue to PayPal');
    expect(btn!.getAttribute('aria-disabled')).not.toBe('true');
    r.window.close();
  });

  it('clicking posts the internal plan and cycle with the session token, then goes to PayPal', async () => {
    const r = boot({ search: '?plan=business&cycle=annual' });
    await r.flush();
    const btn = r.doc.querySelector('#up-action button') as HTMLButtonElement;
    btn.click();
    await r.flush();
    const post = r.calls.find((c) => c.url.includes('/subscribe'));
    expect(post?.url).toBe('https://worker.test/api/billing/paypal/subscribe');
    expect(JSON.parse(post!.init.body)).toEqual({ plan: 'business', cycle: 'annual' });
    expect(post!.init.headers.authorization).toBe('Bearer jwt-1');
    expect(r.navigations).toEqual(['https://paypal.test/approve']);
    r.window.close();
  });

  it('a second click cannot create a second subscription', async () => {
    const r = boot({ search: '?plan=pro&cycle=annual' });
    await r.flush();
    const btn = r.doc.querySelector('#up-action button') as HTMLButtonElement;
    btn.click();
    // The lock is synchronous: by the time the first request has merely been queued, the control must
    // already be unusable. A guard that only lives in JS state would let a fast double click through.
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute('aria-disabled')).toBe('true');
    btn.click();
    btn.click();
    await r.flush();
    expect(r.calls.filter((c) => c.url.includes('/subscribe'))).toHaveLength(1);
    r.window.close();
  });
});

describe('every server answer gets its own sentence', () => {
  const cases: [string, { status: number; body?: unknown } | 'network', RegExp][] = [
    ['401', { status: 401, body: { error: 'Authentication required' } }, /sign in/i],
    ['402', { status: 402, body: { error: 'upgrade required' } }, /402|not available/i],
    ['429', { status: 429, body: { error: 'rate limited' } }, /try again shortly|rate/i],
    ['502 with detail', { status: 502, body: { error: 'could not create subscription', detail: 'LIMIT_EXCEEDED' } }, /LIMIT_EXCEEDED|PayPal refused/i],
    ['503 unconfigured', { status: 503, body: { error: 'no plan', configured: false } }, /not configured/i],
    ['network failure', 'network', /could not reach|try again/i],
  ];

  for (const [name, spec, expected] of cases) {
    it(`${name} on subscribe is reported, not swallowed`, async () => {
      const r = boot({ search: '?plan=pro&cycle=annual', subscribe: spec as any });
      await r.flush();
      const btn = r.doc.querySelector('#up-action button') as HTMLButtonElement;
      btn.click();
      await r.flush();
      expect(r.text('up-status')).toMatch(expected);
      // a failed checkout must not have navigated anywhere
      expect(r.navigations).toEqual([]);
      r.window.close();
    });
  }

  it('a pending answer with no approve link says so instead of looping', async () => {
    const r = boot({ search: '?plan=pro&cycle=annual', subscribe: { status: 201, body: { status: 'pending', subscriptionId: 'I-9' } } });
    await r.flush();
    (r.doc.querySelector('#up-action button') as HTMLButtonElement).click();
    await r.flush();
    expect(r.text('up-status')).toMatch(/did not return a PayPal link|no approval link/i);
    expect(r.navigations).toEqual([]);
    r.window.close();
  });
});
