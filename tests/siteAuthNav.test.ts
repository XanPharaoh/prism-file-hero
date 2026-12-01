import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'site/assets/site.js'), 'utf8');

function createNav(state: boolean | Record<string, unknown>) {
  const clerkState = typeof state === 'boolean' ? { isSignedIn: state } : state;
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
  const clerk = clerkState;
  let ensureCalls = 0;
  window.PRFAuth = {
    enabled: true,
    ensure: () => { ensureCalls++; return Promise.resolve(clerk); },
    onChange: (listener: (value: typeof clerk) => void) => listener(clerk),
  } as any;
  return { window, ensureCalls: () => ensureCalls, domReady: () => readyListeners.forEach((listener) => listener()) };
}

async function renderNav(state: boolean | Record<string, unknown>) {
  const nav = createNav(state);
  nav.domReady();
  nav.window.dispatchEvent(new nav.window.Event('load'));
  await Promise.resolve();
  await Promise.resolve();
  const text = nav.window.document.getElementById('nav-root')?.textContent ?? '';
  const accountHref = nav.window.document.querySelector('#nav-root a[href$="account.html"]')?.getAttribute('href') ?? null;
  const slot = nav.window.document.getElementById('nav-auth');
  const anchor = slot?.querySelector('a') ?? null;
  const captured = {
    text,
    accountHref,
    authText: slot?.textContent ?? '',
    authLabel: anchor?.getAttribute('aria-label') ?? null,
    authChildTags: [...(slot?.querySelectorAll('*') ?? [])].map((el) => el.tagName),
  };
  nav.window.close();
  return captured;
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

/**
 * A signed-in visitor who sees only "Account" gets no confirmation that the session is theirs. The
 * name Clerk collected at sign-up is the thing that confirms it, so the pill shows that name and
 * still links to the account page. A name is data the visitor typed, never markup.
 */
describe('marketing navigation greets the signed-in person by name', () => {
  it('shows the username instead of the generic Account label', async () => {
    const nav = await renderNav({
      isSignedIn: true,
      user: { username: 'fiscal-fox', firstName: 'Philander', fullName: 'Philander Pretorius' },
    });
    expect(nav.authText).toBe('@fiscal-fox');
    expect(nav.authText).not.toContain('Account');
    expect(nav.accountHref).toBe('account.html');
  });

  it('ignores first and last name when the account has no username', async () => {
    const nav = await renderNav({
      isSignedIn: true,
      user: { firstName: 'Philander', fullName: 'Philander Pretorius', primaryEmailAddress: { emailAddress: 'philander@example.co.za' } },
    });
    expect(nav.authText).toBe('philander@example.co.za');
  });

  it('falls back to the account email when the session carries no username', async () => {
    const nav = await renderNav({
      isSignedIn: true,
      user: { primaryEmailAddress: { emailAddress: 'philander@example.co.za' } },
    });
    expect(nav.authText).toBe('philander@example.co.za');
  });

  it('keeps the Account label when the session carries neither a username nor an email', async () => {
    const nav = await renderNav({ isSignedIn: true, user: {} });
    expect(nav.authText).toBe('Account');
    expect(nav.authLabel).toBe(null);
  });

  it('names the pill for a screen reader so the greeting still says where it goes', async () => {
    const nav = await renderNav({ isSignedIn: true, user: { username: 'fiscal-fox' } });
    expect(nav.authLabel).toBe('Account, signed in as @fiscal-fox');
  });

  it('renders a username as text, never as markup', async () => {
    const nav = await renderNav({
      isSignedIn: true,
      user: { username: '<img src=x onerror=alert(1)>' },
    });
    expect(nav.authText).toBe('@<img src=x onerror=alert(1)>');
    expect(nav.authChildTags).toEqual(['A']);
  });
});

function bootBridge(url: string, key = 'pk_live_Y2xlcmsucHJpc21maWxlaGVyby5jb20k') {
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
  window.PRISM = { ALL: [], AUTH: { clerkPublishableKey: key } } as any;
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

  it('enables a development key on loopback http so local sign-in can be tested', () => {
    for (const url of ['http://localhost:8792/account', 'http://127.0.0.1:8792/account']) {
      const { window } = bootBridge(url, 'pk_test_ZWZtZXIuY2xlcmsuYWNjb3VudHMuZGV2JA==');
      expect((window as any).PRFAuth.enabled, url).toBe(true);
      window.close();
    }
  });

  it('keeps a production key disabled off https, even on loopback', () => {
    const { window } = bootBridge('http://127.0.0.1:8790/account');
    expect((window as any).PRFAuth.enabled).toBe(false);
    window.close();
  });

  it('keeps a development key disabled on a non-loopback http origin', () => {
    const { window } = bootBridge('http://192.168.1.210:8792/account', 'pk_test_ZWZtZXIuY2xlcmsuYWNjb3VudHMuZGV2JA==');
    expect((window as any).PRFAuth.enabled).toBe(false);
    window.close();
  });
});

function mountNavDom() {
  const { window, domReady } = createNav(false);
  domReady();
  const doc = window.document;
  const btn = doc.getElementById('nav-menu-btn');
  const drawer = doc.getElementById('nav-drawer');
  const click = (target: Element) => target.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  const key = (k: string) => doc.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true }));
  return { window, doc, btn, drawer, click, key };
}

/**
 * The mobile header used to drop every destination: links were `hidden lg:flex` and the account
 * action was `hidden sm:inline-block`, so a phone saw only the brand. The bar must offer the same
 * destinations at every width — the same three links, the same account action — with the smaller
 * widths reaching them through a menu button rather than losing them.
 */
describe('marketing navigation carries the same destinations at every width', () => {
  it('renders the account action with no small-screen hiding class', () => {
    const { window, doc } = mountNavDom();
    const slot = doc.getElementById('nav-auth');
    expect(slot).toBeTruthy();
    expect(slot!.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    window.close();
  });

  it('renders a menu button that is not hidden on small screens', () => {
    const { window, btn } = mountNavDom();
    expect(btn).toBeTruthy();
    expect(btn!.getAttribute('aria-expanded')).toBe('false');
    expect(btn!.getAttribute('aria-controls')).toBe('nav-drawer');
    expect(btn!.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    window.close();
  });

  it('opens the same three destinations, in the same order, in the drawer', () => {
    const { window, btn, drawer, click } = mountNavDom();
    expect(drawer!.hasAttribute('hidden')).toBe(true);
    click(btn!);
    expect(btn!.getAttribute('aria-expanded')).toBe('true');
    expect(drawer!.hasAttribute('hidden')).toBe(false);
    const links = [...drawer!.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.textContent]);
    expect(links).toEqual([
      ['tools.html', 'Tools'],
      ['financial.html', 'Financial Engine'],
      ['pricing.html', 'Pricing'],
    ]);
    window.close();
  });

  it('closes on Escape and on a click outside the nav', () => {
    const outside = mountNavDom();
    outside.click(outside.btn!);
    outside.key('Escape');
    expect(outside.drawer!.hasAttribute('hidden')).toBe(true);
    expect(outside.btn!.getAttribute('aria-expanded')).toBe('false');
    outside.window.close();

    const away = mountNavDom();
    away.click(away.btn!);
    away.click(away.doc.body);
    expect(away.drawer!.hasAttribute('hidden')).toBe(true);
    away.window.close();
  });
});
