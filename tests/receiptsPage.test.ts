import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'site/assets/site.js'), 'utf8');

const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

interface BootOptions {
  payments?: { payments: Record<string, unknown>[] } | { httpStatus: number };
  signedIn?: boolean;
  enabled?: boolean;
}

function boot(opts: BootOptions = {}) {
  const dom = new JSDOM(
    `<body data-page="account">
      <div id="nav-root"></div>
      <main><section><div id="receipts-shell">
        <div id="receipts-root"><p class="acct-status">Reading…</p></div>
      </div></section></main>
      <div id="footer-root"></div>
    </body>`,
    { url: 'https://prismfilehero.com/receipts.html', runScripts: 'outside-only' },
  );
  const { window } = dom;
  Object.defineProperty(window.document, 'readyState', { value: 'loading', configurable: true });
  const readyListeners: Array<() => void> = [];
  const addEventListener = window.document.addEventListener.bind(window.document);
  window.document.addEventListener = ((type: string, listener: any, options?: any) => {
    if (type === 'DOMContentLoaded') readyListeners.push(listener);
    else addEventListener(type, listener, options);
  }) as any;
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) as any;
  window.PRISM = { ALL: [], WORKER: '', AUTH: { clerkPublishableKey: 'pk_live_Y2xlcmsucHJpc21maWxlJ3Jvby5jb20k' }, bySlug: (s: string) => ({ name: s }) } as any;

  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });
  window.fetch = ((url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/api/billing/payments')) {
      const p = opts.payments ?? { payments: [] };
      return Promise.resolve('httpStatus' in (p as any) ? json((p as any).httpStatus, { error: 'nope' }) : json(200, p));
    }
    return Promise.resolve(json(404, { error: 'not found' }));
  }) as any;

  window.eval(script);
  window.PRFAuth = {
    enabled: opts.enabled ?? true,
    ensure: () => Promise.resolve({ isSignedIn: opts.signedIn ?? true }),
    getToken: () => Promise.resolve('session-token'),
    onChange: () => {},
    mountSignIn: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
  } as any;
  return {
    window,
    calls,
    ready: async () => {
      readyListeners.forEach((listener) => listener());
      await flush();
    },
    $: (sel: string) => window.document.querySelector(sel),
    $$: (sel: string) => [...window.document.querySelectorAll(sel)],
  };
}

const onePayment = {
  payments: [{
    paymentId: 'P-1', currency: 'USD', grossAmount: 95.88,
    periodStart: '2026-12-12T00:00:00.000Z', periodEnd: '2027-12-11T00:00:00.000Z',
    status: 'captured', capturedAt: '2026-12-12T00:00:00.000Z',
  }],
};

describe('the receipts page', () => {
  it('renders a captured payment with labelled columns and the caller’s own token', async () => {
    const app = boot({ payments: onePayment });
    await app.ready();
    const row = app.$('.acct-pay-row')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    expect(row).toContain('12 December 2026');
    expect(row).toContain('$95.88 USD');
    expect(row).toContain('12 December 2026 – 11 December 2027');
    expect(row).toContain('captured');
    const head = app.$('.acct-pays-head')?.textContent ?? '';
    for (const label of ['Date', 'Amount', 'Covers', 'Status']) expect(head).toContain(label);
    const call = app.calls.find((c) => c.url.includes('/api/billing/payments'));
    expect((call?.init?.headers as Record<string, string>)?.Authorization ?? '').toBe('Bearer session-token');
    app.window.close();
  });

  it('says so when no payment exists instead of inventing rows', async () => {
    const app = boot({ payments: { payments: [] } });
    await app.ready();
    expect(app.$('#receipts-root .acct-empty')?.textContent).toContain('No payments yet');
    app.window.close();
  });

  it('shows an error state, not a fake empty list, when receipts cannot be read', async () => {
    const app = boot({ payments: { httpStatus: 500 } });
    await app.ready();
    expect(app.$('#receipts-root')?.textContent).toContain("couldn't read");
    expect(app.$$('.acct-pay-row')).toHaveLength(0);
    app.window.close();
  });

  it('renders a payment that carries no captured date rather than dropping it', async () => {
    const app = boot({ payments: { payments: [{ ...onePayment.payments[0], capturedAt: null }] } });
    await app.ready();
    const row = app.$('.acct-pay-row')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    expect(row).toContain('—');
    expect(row).toContain('$95.88 USD');
    app.window.close();
  });

  it('asks a signed-out visitor to sign in without calling the API', async () => {
    const app = boot({ signedIn: false });
    await app.ready();
    expect(app.$('#receipts-root')?.textContent).toContain('Sign in to see your receipts');
    expect(app.$('#receipts-root a')?.getAttribute('href')).toBe('account.html');
    expect(app.calls.some((c) => c.url.includes('/api/billing/payments'))).toBe(false);
    app.window.close();
  });

  it('says sign in when Clerk cannot run at all', async () => {
    const app = boot({ enabled: false });
    await app.ready();
    expect(app.$('#receipts-root')?.textContent).toContain('Sign in to see your receipts');
    app.window.close();
  });
});