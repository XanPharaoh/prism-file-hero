import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'site/assets/site.js'), 'utf8');

function createNav(isSignedIn: boolean) {
  const dom = new JSDOM('<body data-page="home"><div id="nav-root"></div></body>', {
    url: 'https://prismfilehero.com/',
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
  window.PRISM = { ALL: [], AUTH: { clerkPublishableKey: 'pk_test_domain' } } as any;
  window.eval(script);
  const clerk = { isSignedIn };
  let ensureCalls = 0;
  window.PRFAuth = {
    enabled: true,
    ensure: () => { ensureCalls++; return Promise.resolve(clerk); },
    onChange: (listener: (value: typeof clerk) => void) => listener(clerk),
  } as any;
  return { window, ensureCalls: () => ensureCalls, domReady: () => readyListeners.forEach((listener) => listener()) };
}

async function renderNav(isSignedIn: boolean) {
  const nav = createNav(isSignedIn);
  nav.domReady();
  nav.window.dispatchEvent(new nav.window.Event('load'));
  await Promise.resolve();
  await Promise.resolve();
  const text = nav.window.document.getElementById('nav-root')?.textContent ?? '';
  const accountHref = nav.window.document.querySelector('#nav-root a[href$="account.html"]')?.getAttribute('href') ?? null;
  nav.window.close();
  return { text, accountHref };
}

describe('marketing navigation auth state', () => {
  it('shows Account instead of Sign in when Clerk already has a session', async () => {
    const nav = await renderNav(true);
    expect(nav.text).toContain('Account');
    expect(nav.text).not.toContain('Sign in');
    expect(nav.accountHref).toBe('account.html');
  });

  it('keeps Sign in when Clerk has no session', async () => {
    const nav = await renderNav(false);
    expect(nav.text).toContain('Sign in');
    expect(nav.text).not.toContain('Account');
  });

  it('does not start Clerk before the window load event', async () => {
    const nav = createNav(true);
    nav.domReady();
    await Promise.resolve();
    expect(nav.ensureCalls()).toBe(0);
    expect(nav.window.document.getElementById('nav-auth')?.textContent).toContain('Sign in');
    nav.window.dispatchEvent(new nav.window.Event('load'));
    await Promise.resolve();
    await Promise.resolve();
    expect(nav.ensureCalls()).toBe(1);
    expect(nav.window.document.getElementById('nav-auth')?.textContent).toContain('Account');
    nav.window.close();
  });
});

function bootBridge(url: string) {
  const dom = new JSDOM('<body data-page="account"><div id="nav-root"></div><div id="clerk-auth-root"></div></body>', {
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
  window.PRISM = { ALL: [], AUTH: { clerkPublishableKey: 'pk_live_Y2xlcmsucHJpc21maWxlaGVyby5jb20k' } } as any;
  window.eval(script);
  return { window, domReady: () => readyListeners.forEach((listener) => listener()) };
}

describe('Clerk auth bridge origin gate', () => {
  it('disables itself on a file:// preview so it cannot hammer the live Clerk instance', async () => {
    const { window, domReady } = bootBridge('file:///index.html');
    domReady();
    window.dispatchEvent(new window.Event('load'));
    await Promise.resolve();
    await Promise.resolve();
    const auth = (window as any).PRFAuth;
    expect(auth.enabled).toBe(false);
    expect(await auth.ensure()).toBe(null);
    expect(await auth.getToken()).toBe(null);
    const loadedClerk = [...window.document.head.querySelectorAll('script')].some(
      (s) => (s.getAttribute('src') || '').includes('clerk'),
    );
    expect(loadedClerk).toBe(false);
    expect(window.document.getElementById('nav-root')?.textContent).toContain('Sign in');
    window.close();
  });

  it('stays enabled on the real https origin', () => {
    const { window } = bootBridge('https://prismfilehero.com/');
    expect((window as any).PRFAuth.enabled).toBe(true);
    window.close();
  });
});
