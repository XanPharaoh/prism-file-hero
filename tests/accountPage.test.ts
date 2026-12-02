import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'site/assets/site.js'), 'utf8');

interface BootOptions {
  user?: Record<string, unknown>;
  entitlement?: Record<string, unknown> | { httpStatus: number };
  usage?: Record<string, unknown> | { httpStatus: number };
  cancel?: { httpStatus: number; body?: Record<string, unknown> };
  suspend?: { httpStatus: number; body?: Record<string, unknown> };
  resume?: { httpStatus: number; body?: Record<string, unknown> };
  payments?: { payments: Record<string, unknown>[] } | { httpStatus: number };
  feedback?: { httpStatus: number; body?: Record<string, unknown> };
  token?: string | null;
}

const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

function boot(opts: BootOptions) {
  const dom = new JSDOM(
    `<body data-page="account">
      <div id="nav-root"></div>
      <div id="account-shell"><div class="grid"><p id="marketing-copy">Your tools, your files, everywhere you work.</p></div></div>
      <div id="clerk-auth-root"></div>
      <p id="auth-fallback" hidden></p>
      <div id="footer-root"></div>
    </body>`,
    { url: 'https://prismfilehero.com/account.html', runScripts: 'outside-only' },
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
    AUTH: { clerkPublishableKey: 'pk_live_Y2xlcmsucHJpc21maWxlaGVyby5jb20k' },
    bySlug: (slug: string) => ({ name: `Tool ${slug}` }),
  } as any;

  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });
  window.fetch = ((url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/api/billing/entitlement')) {
      const e = opts.entitlement ?? { entitled: false, plan: 'free' };
      return Promise.resolve('httpStatus' in (e as any) ? json((e as any).httpStatus, { error: 'nope' }) : json(200, e));
    }
    if (String(url).includes('/api/billing/feedback')) {
      const c = opts.feedback ?? { httpStatus: 200, body: { ok: true } };
      return Promise.resolve(json(c.httpStatus, c.body ?? {}));
    }
    if (String(url).includes('/api/billing/payments')) {
      const p = opts.payments ?? { payments: [] };
      return Promise.resolve('httpStatus' in (p as any) ? json((p as any).httpStatus, { error: 'nope' }) : json(200, p));
    }
    if (String(url).includes('/api/usage/summary')) {
      const u = opts.usage ?? { plan: 'free', month: '2026-12', aiPagesUsed: 0, aiPagesLimit: 50, operationsUsed: 0, operationsLimit: 100, byTool: {} };
      return Promise.resolve('httpStatus' in (u as any) ? json((u as any).httpStatus, { error: 'nope' }) : json(200, u));
    }
    if (String(url).includes('/api/billing/paypal/cancel')) {
      const c = opts.cancel ?? { httpStatus: 200, body: { status: 'canceled' } };
      return Promise.resolve(json(c.httpStatus, c.body ?? {}));
    }
    if (String(url).includes('/api/billing/paypal/suspend')) {
      const c = opts.suspend ?? { httpStatus: 200, body: { status: 'suspended' } };
      return Promise.resolve(json(c.httpStatus, c.body ?? {}));
    }
    if (String(url).includes('/api/billing/paypal/resume')) {
      const c = opts.resume ?? { httpStatus: 200, body: { status: 'active' } };
      return Promise.resolve(json(c.httpStatus, c.body ?? {}));
    }
    return Promise.resolve(json(404, { error: 'not found' }));
  }) as any;

  window.eval(script);
  const openUserProfile = vi.fn();
  const signOut = vi.fn(() => Promise.resolve());
  const clerk = { isSignedIn: true, user: opts.user ?? {}, openUserProfile, signOut };
  window.PRFAuth = {
    enabled: true,
    ensure: () => Promise.resolve(clerk),
    getToken: () => Promise.resolve(opts.token === undefined ? 'session-token' : opts.token),
    onChange: () => {},
    mountSignIn: () => Promise.resolve(),
    signOut,
  } as any;
  return {
    window,
    calls,
    openUserProfile,
    signOut,
    ready: async () => {
      readyListeners.forEach((listener) => listener());
      await flush();
    },
    $: (sel: string) => window.document.querySelector(sel),
    $$: (sel: string) => [...window.document.querySelectorAll(sel)],
  };
}

const proEntitlement = {
  entitled: true,
  plan: 'pro',
  subscription_status: 'ACTIVE',
  paid_until: '2026-12-12T00:00:00.000Z',
  activeSubscriptionId: 'I-ABC123',
  activePlanId: 'P-1',
};

const busyUsage = {
  plan: 'pro',
  month: '2026-12',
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

describe('receipts on the account page', () => {
  const onePayment = {
    payments: [{
      paymentId: 'P-1', currency: 'USD', grossAmount: 95.88,
      periodStart: '2026-12-12T00:00:00.000Z', periodEnd: '2027-12-11T00:00:00.000Z',
      status: 'captured', capturedAt: '2026-12-12T00:00:00.000Z',
    }],
  };

  it('renders a captured payment with its amount, covered period and status', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, payments: onePayment });
    await app.ready();
    const row = app.$('.acct-pay')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    expect(row).toContain('12 December 2026');
    expect(row).toContain('$95.88 USD');
    expect(row).toContain('12 December 2026 – 11 December 2027');
    expect(row).toContain('captured');
    const call = app.calls.find((c) => c.url.includes('/api/billing/payments'));
    expect((call?.init?.headers as Record<string, string>)?.Authorization ?? '').toBe('Bearer session-token');
    app.window.close();
  });

  it('says so when no payment exists instead of inventing rows', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, payments: { payments: [] } });
    await app.ready();
    expect(app.$('.acct-receipts .acct-empty')?.textContent).toContain('No payments yet');
    expect(app.$$('.acct-pay')).toHaveLength(0);
    app.window.close();
  });

  it('shows an error state, not a fake empty list, when receipts cannot be read', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, payments: { httpStatus: 500 } });
    await app.ready();
    expect(app.$('.acct-receipts')?.textContent).toContain("couldn't read");
    expect(app.$$('.acct-pay')).toHaveLength(0);
    app.window.close();
  });

  it('renders a payment that carries no captured date rather than dropping it', async () => {
    const app = boot({
      user: { username: 'fiscal-fox' }, entitlement: proEntitlement,
      payments: { payments: [{ ...onePayment.payments[0], paymentId: 'P-2', capturedAt: null }] },
    });
    await app.ready();
    const row = app.$('.acct-pay')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    expect(row).toContain('—');
    expect(row).toContain('$95.88 USD');
    app.window.close();
  });
});

describe('the signed-in account page', () => {
  it('replaces the marketing copy with the dashboard and greets the username', async () => {
    const app = boot({ user: { username: 'fiscal-fox', primaryEmailAddress: { emailAddress: 'philander@example.co.za' } } });
    await app.ready();
    expect(app.$('#marketing-copy')).toBe(null);
    expect(app.$('.acct-title')?.textContent).toBe('Hi, @fiscal-fox.');
    expect(app.$('.acct-handle')?.textContent).toBe('@fiscal-fox');
    expect(app.$('.acct-email')?.textContent).toBe('philander@example.co.za');
    expect(app.window.document.title).toBe('Your account | Prism File Hero');
    app.window.close();
  });

  it('shows the profile picture when Clerk has one, and initials when it does not', async () => {
    const withImg = boot({ user: { username: 'fiscal-fox', imageUrl: 'https://img.clerk.com/x.png' } });
    await withImg.ready();
    expect(withImg.$('.acct-avatar img')?.getAttribute('src')).toBe('https://img.clerk.com/x.png');
    withImg.window.close();

    const noImg = boot({ user: { username: 'fiscal-fox' } });
    await noImg.ready();
    expect(noImg.$('.acct-avatar img')).toBe(null);
    expect(noImg.$('.acct-avatar')?.textContent).toBe('FI');
    noImg.window.close();
  });

  it('opens the Clerk profile modal from Edit profile', async () => {
    const app = boot({ user: { username: 'fiscal-fox' } });
    await app.ready();
    [...app.$$('.acct-btn')].find((b) => b.textContent === 'Edit profile')!.dispatchEvent(
      new app.window.MouseEvent('click', { bubbles: true }),
    );
    expect(app.openUserProfile).toHaveBeenCalledTimes(1);
    app.window.close();
  });

  it('offers the upgrade path, never a cancel, on the free plan', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: { entitled: false, plan: 'free', subscription_status: 'inactive' } });
    await app.ready();
    expect(app.$('.acct-plan-name')?.textContent).toBe('Free');
    const upgrade = [...app.$$('a.acct-btn')].find((a) => a.textContent === 'Upgrade to Pro');
    expect(upgrade?.getAttribute('href')).toBe('upgrade.html?plan=pro&cycle=annual');
    expect([...app.$$('.acct-btn')].some((b) => b.textContent === 'Manage subscription')).toBe(false);
    expect(app.calls.some((c) => c.url.includes('/cancel'))).toBe(false);
    app.window.close();
  });

  it('says Subscribe again for a cancelled subscription, and never for one awaiting approval', async () => {
    const cancelled = boot({ user: { username: 'fiscal-fox' }, entitlement: { entitled: false, plan: 'free', subscription_status: 'CANCELLED' } });
    await cancelled.ready();
    const again = [...cancelled.$$('a.acct-btn')].find((a) => a.textContent === 'Subscribe again');
    expect(again?.getAttribute('href')).toBe('upgrade.html?plan=pro&cycle=annual');
    expect([...cancelled.$$('a.acct-btn')].some((a) => a.textContent === 'Upgrade to Pro')).toBe(false);
    cancelled.window.close();

    const pending = boot({ user: { username: 'fiscal-fox' }, entitlement: { entitled: false, plan: 'free', subscription_status: 'APPROVAL_PENDING' } });
    await pending.ready();
    expect([...pending.$$('a.acct-btn')].some((a) => a.textContent === 'Subscribe again')).toBe(false);
    expect([...pending.$$('a.acct-btn')].some((a) => a.textContent === 'Upgrade to Pro')).toBe(true);
    pending.window.close();
  });

  it('offers pause and stop-renewal in the management panel, and never cancels on the first click', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, usage: busyUsage });
    await app.ready();
    expect(app.$('.acct-plan-name')?.textContent).toBe('Pro');
    expect(app.$('.acct-status')?.textContent).toContain('Paid through 12 December 2026');

    const manage = [...app.$$('.acct-btn')].find((b) => b.textContent === 'Manage subscription')!;
    manage.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    const confirm = app.$('.acct-confirm') as HTMLElement;
    expect(confirm.hidden).toBe(false);
    expect(confirm.textContent).not.toContain('Cancel on PayPal');
    expect([...confirm.querySelectorAll('.acct-btn')].map((b) => b.textContent)).toEqual(['Pause membership', 'Stop renewal']);

    const stop = [...confirm.querySelectorAll('.acct-btn')].find((b) => b.textContent === 'Stop renewal') as HTMLElement;
    stop.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    expect(app.calls.some((c) => c.url.includes('/cancel'))).toBe(false);
    expect(app.calls.some((c) => c.url.includes('/feedback'))).toBe(false);
    expect(confirm.textContent).toContain('Before you go');
    expect([...confirm.querySelectorAll('.acct-btn')].map((b) => b.textContent)).toEqual(['Pause membership', 'Still stop renewal']);
    expect(confirm.querySelector('input[aria-label="What made you stop?"]')).toBeTruthy();
    app.window.close();
  });

  it('files the reason, then stops renewal, when the visitor still leaves', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, usage: busyUsage });
    await app.ready();
    [...app.$$('.acct-btn')].find((b) => b.textContent === 'Manage subscription')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Stop renewal')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    const input = app.$('.acct-confirm input') as HTMLInputElement;
    input.value = 'Too expensive for me right now';
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Still stop renewal')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    const feedback = app.calls.find((c) => c.url.includes('/feedback'));
    expect(feedback?.url).toBe('/api/billing/feedback');
    expect(JSON.parse(String(feedback?.init?.body))).toEqual({
      action: 'stop_renewal',
      reason: 'Too expensive for me right now',
      subscriptionId: 'I-ABC123',
    });
    const cancel = app.calls.find((c) => c.url.includes('/cancel'));
    expect(cancel?.url).toBe('/api/billing/paypal/cancel');
    expect(JSON.parse(String(cancel?.init?.body))).toEqual({ subscriptionId: 'I-ABC123' });
    expect(app.window.document.querySelector('.acct-confirm')?.hasAttribute('hidden')).toBe(true);
    expect(app.$('.acct-status')?.textContent).toContain('stays active until 12 December 2026');
    app.window.close();
  });

  it('stops renewal without a feedback call when the reason is left empty', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, usage: busyUsage });
    await app.ready();
    [...app.$$('.acct-btn')].find((b) => b.textContent === 'Manage subscription')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Stop renewal')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Still stop renewal')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    expect(app.calls.some((c) => c.url.includes('/feedback'))).toBe(false);
    expect(app.calls.some((c) => c.url.includes('/cancel'))).toBe(true);
    app.window.close();
  });

  it('cancels even when storing the reason fails — feedback never blocks the cancel', async () => {
    const app = boot({
      user: { username: 'fiscal-fox' }, entitlement: proEntitlement, usage: busyUsage,
      feedback: { httpStatus: 500, body: { error: 'store failed' } },
    });
    await app.ready();
    [...app.$$('.acct-btn')].find((b) => b.textContent === 'Manage subscription')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Stop renewal')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    (app.$('.acct-confirm input') as HTMLInputElement).value = 'moving on';
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Still stop renewal')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    expect(app.calls.some((c) => c.url.includes('/feedback'))).toBe(true);
    const cancel = app.calls.find((c) => c.url.includes('/cancel'));
    expect(cancel?.init?.method).toBe('POST');
    expect(app.$('.acct-status')?.textContent).toContain('stays active until 12 December 2026');
    app.window.close();
  });

  it('pauses from the retention step and files the pause reason', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, usage: busyUsage });
    await app.ready();
    [...app.$$('.acct-btn')].find((b) => b.textContent === 'Manage subscription')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Stop renewal')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    (app.$('.acct-confirm input') as HTMLInputElement).value = 'just need a break';
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Pause membership')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    const feedback = app.calls.find((c) => c.url.includes('/feedback'));
    expect(JSON.parse(String(feedback?.init?.body))).toEqual({
      action: 'pause_offered',
      reason: 'just need a break',
      subscriptionId: 'I-ABC123',
    });
    expect(app.calls.find((c) => c.url.includes('/suspend'))?.init?.method).toBe('POST');
    expect(app.calls.some((c) => c.url.includes('/cancel'))).toBe(false);
    expect(app.$('.acct-badge')?.textContent).toBe('Paused');
    app.window.close();
  });

  it('pauses membership through the suspend route and offers resume afterwards', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, usage: busyUsage });
    await app.ready();
    [...app.$$('.acct-btn')].find((b) => b.textContent === 'Manage subscription')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    const pause = [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Pause membership') as HTMLElement;
    pause.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    const call = app.calls.find((c) => c.url.includes('/suspend'));
    expect(call?.url).toBe('/api/billing/paypal/suspend');
    expect(JSON.parse(String(call?.init?.body))).toEqual({ subscriptionId: 'I-ABC123' });
    expect(app.calls.some((c) => c.url.includes('/cancel'))).toBe(false);
    expect(app.$('.acct-badge')?.textContent).toBe('Paused');
    expect(app.$('.acct-status')?.textContent).toContain('Billing is paused');
    expect(app.$('.acct-status')?.textContent).toContain('12 December 2026');
    expect([...app.$$('.acct-btn')].some((b) => b.textContent === 'Resume membership')).toBe(true);
    app.window.close();
  });

  it('renders a suspended subscription as paused and resumes it through the resume route', async () => {
    const app = boot({
      user: { username: 'fiscal-fox' },
      entitlement: { ...proEntitlement, subscription_status: 'SUSPENDED' },
      usage: busyUsage,
    });
    await app.ready();
    expect(app.$('.acct-badge')?.textContent).toBe('Paused');
    expect([...app.$$('.acct-btn')].some((b) => b.textContent === 'Manage subscription')).toBe(false);
    const resume = [...app.$$('.acct-btn')].find((b) => b.textContent === 'Resume membership') as HTMLElement;
    resume.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    const call = app.calls.find((c) => c.url.includes('/resume'));
    expect(call?.url).toBe('/api/billing/paypal/resume');
    expect(JSON.parse(String(call?.init?.body))).toEqual({ subscriptionId: 'I-ABC123' });
    expect(app.$('.acct-badge')?.textContent).toBe('Active');
    expect(app.$('.acct-status')?.textContent).toContain('Paid through 12 December 2026');
    expect([...app.$$('.acct-btn')].some((b) => b.textContent === 'Manage subscription')).toBe(true);
    app.window.close();
  });

  it('reports an approval-pending subscription instead of pretending the cancel worked', async () => {
    const app = boot({
      user: { username: 'fiscal-fox' },
      entitlement: proEntitlement,
      cancel: { httpStatus: 409, body: { error: 'nothing to cancel', detail: 'This subscription is still awaiting buyer approval and grants nothing.' } },
    });
    await app.ready();
    [...app.$$('.acct-btn')].find((b) => b.textContent === 'Manage subscription')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Stop renewal')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    const stop = [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Still stop renewal') as HTMLButtonElement;
    stop.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    const status = app.$('.acct-status') as HTMLElement;
    expect(status.textContent).toContain('awaiting buyer approval');
    expect(status.getAttribute('data-kind')).toBe('warn');
    expect(stop.disabled).toBe(false);
    expect((app.$('.acct-confirm') as HTMLElement).hidden).toBe(false);
    app.window.close();
  });

  it('reports a refused pause instead of pretending billing stopped', async () => {
    const app = boot({
      user: { username: 'fiscal-fox' },
      entitlement: proEntitlement,
      suspend: { httpStatus: 409, body: { error: 'cannot pause', detail: 'A cancelled subscription cannot be paused.' } },
    });
    await app.ready();
    [...app.$$('.acct-btn')].find((b) => b.textContent === 'Manage subscription')!.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    const pause = [...app.$$('.acct-confirm .acct-btn')].find((b) => b.textContent === 'Pause membership') as HTMLButtonElement;
    pause.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
    await flush();
    expect(app.$('.acct-status')?.textContent).toContain('cannot be paused');
    expect(pause.disabled).toBe(false);
    expect(app.$('.acct-badge')?.textContent).toBe('Active');
    app.window.close();
  });

  it('shows this month’s meters and the tools used most, not invented numbers', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, usage: busyUsage });
    await app.ready();
    expect(app.$('.acct-month')?.textContent).toBe('December 2026');
    const meters = app.$$('.acct-meter-label').map((m) => m.textContent!.replace(/\s+/g, ' ').trim());
    expect(meters[0]).toContain('412 of 1,000');
    expect(meters[1]).toContain('38 of 500');
    const tools = app.$$('.acct-tool').map((t) => t.textContent!.replace(/\s+/g, ' ').trim());
    expect(tools).toHaveLength(3);
    expect(tools[0]).toContain('Tool bank-statement-to-xlsx');
    expect(tools[0]).toContain('120 operations');
    app.window.close();
  });

  it('says so when nothing has run this month', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: proEntitlement, usage: { ...busyUsage, aiPagesUsed: 0, operationsUsed: 0, byTool: {} } });
    await app.ready();
    expect(app.$('.acct-usage .acct-empty')?.textContent).toContain('Nothing yet this month');
    app.window.close();
  });

  it('asks the visitor to sign in again when the plan read is refused', async () => {
    const app = boot({ user: { username: 'fiscal-fox' }, entitlement: { httpStatus: 401 } });
    await app.ready();
    expect(app.$('.acct-plan')?.textContent).toContain('Sign in again');
    expect(app.$('.acct-plan-name')?.textContent).toBe('—');
    app.window.close();
  });

  it('renders a username as text, never as markup', async () => {
    const app = boot({ user: { username: '<img src=x onerror=alert(1)>' } });
    await app.ready();
    expect(app.$('.acct-handle')?.textContent).toBe('@<img src=x onerror=alert(1)>');
    expect(app.$$('.acct-handle img')).toHaveLength(0);
    expect(app.$('.acct-title')?.textContent).toBe('Hi, @<img src=x onerror=alert(1)>.');
    app.window.close();
  });
});