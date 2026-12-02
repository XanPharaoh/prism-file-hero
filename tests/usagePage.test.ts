import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'site/assets/site.js'), 'utf8');

const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

interface UsageBootOptions {
  usage?: Record<string, unknown> | { httpStatus: number };
  signedIn?: boolean;
  enabled?: boolean;
  token?: string | null;
}

function boot(opts: UsageBootOptions = {}) {
  const dom = new JSDOM(
    `<body data-page="account">
      <div id="nav-root"></div>
      <main><section><div id="usage-shell">
        <p class="acct-month" id="usage-month">…</p>
        <div id="usage-root"><p class="acct-status">Reading…</p></div>
      </div></section></main>
      <div id="footer-root"></div>
    </body>`,
    { url: 'https://prismfilehero.com/usage.html', runScripts: 'outside-only' },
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
  window.PRISM = {
    ALL: [],
    WORKER: '',
    AUTH: { clerkPublishableKey: 'pk_live_Y2xlcmsucHJpc21maWxlJ3Jvby5jb20k' },
    bySlug: (slug: string) => ({ name: `Tool ${slug}` }),
  } as any;

  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });
  window.fetch = ((url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/api/usage/summary')) {
      const u = opts.usage ?? { plan: 'pro', month: '2026-12-07', aiPagesUsed: 0, aiPagesLimit: 1000, operationsUsed: 0, operationsLimit: 500, byTool: {} };
      return Promise.resolve('httpStatus' in (u as any) ? json((u as any).httpStatus, { error: 'nope' }) : json(200, u));
    }
    return Promise.resolve(json(404, { error: 'not found' }));
  }) as any;

  window.eval(script);
  window.PRFAuth = {
    enabled: opts.enabled ?? true,
    ensure: () => Promise.resolve({ isSignedIn: opts.signedIn ?? true }),
    getToken: () => Promise.resolve(opts.token === undefined ? 'session-token' : opts.token),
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

const busyUsage = {
  plan: 'pro',
  month: '2026-12-07',
  aiPagesUsed: 412,
  aiPagesLimit: 1000,
  operationsUsed: 38,
  operationsLimit: 500,
  byTool: {
    'bank-statement-to-xlsx': { operations: 120, aiPages: 0, lastUsed: '' },
    'merge-pdf': { operations: 41, aiPages: 0, lastUsed: '' },
    'compress-pdf': { operations: 22, aiPages: 0, lastUsed: '' },
    'other-tool': { operations: 1, aiPages: 0, lastUsed: '' },
  },
};

describe('the usage page', () => {
  it('shows the month, the meters and the tools used most, from the server', async () => {
    const app = boot({ usage: busyUsage });
    await app.ready();
    expect(app.$('#usage-month')?.textContent).toBe('Week of 7 December 2026');
    const meters = app.$$('.acct-meter-label').map((m) => m.textContent!.replace(/\s+/g, ' ').trim());
    expect(meters[0]).toContain('412 of 1,000');
    expect(meters[1]).toContain('38 of 500');
    const tools = app.$$('.acct-tool').map((t) => t.textContent!.replace(/\s+/g, ' ').trim());
    expect(tools).toHaveLength(3);
    expect(tools[0]).toContain('Tool bank-statement-to-xlsx');
    expect(tools[0]).toContain('120 operations');
    const call = app.calls.find((c) => c.url.includes('/api/usage/summary'));
    expect((call?.init?.headers as Record<string, string>)?.Authorization ?? '').toBe('Bearer session-token');
    app.window.close();
  });

  it('says so when nothing has run this month', async () => {
    const app = boot({ usage: { ...busyUsage, aiPagesUsed: 0, operationsUsed: 0, byTool: {} } });
    await app.ready();
    expect(app.$('#usage-root .acct-empty')?.textContent).toContain('Nothing yet this month');
    app.window.close();
  });

  it('shows an error state, not zeroed meters, when the summary cannot be read', async () => {
    const app = boot({ usage: { httpStatus: 500 } });
    await app.ready();
    expect(app.$('#usage-root')?.textContent).toContain("couldn't read");
    expect(app.$$('.acct-bar')).toHaveLength(0);
    app.window.close();
  });

  it('asks a signed-out visitor to sign in, pointing at the account page', async () => {
    const app = boot({ signedIn: false });
    await app.ready();
    const text = app.$('#usage-root')?.textContent ?? '';
    expect(text).toContain('Sign in to see your usage');
    expect(app.$('#usage-root a')?.getAttribute('href')).toBe('account.html');
    expect(app.calls.some((c) => c.url.includes('/api/usage/summary'))).toBe(false);
    app.window.close();
  });

  it('says sign in when Clerk cannot run at all', async () => {
    const app = boot({ enabled: false });
    await app.ready();
    expect(app.$('#usage-root')?.textContent).toContain('Sign in to see your usage');
    app.window.close();
  });
});