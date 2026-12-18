/**
 * The marketing nav is one shared component, so the page a visitor lands on decides what the bar shows.
 * Plan B Task B2 removed the session pill from it, which left two things worth holding: the drawer that
 * carries the same destinations below `lg`, and the fact that nothing in the nav now depends on who is
 * looking. The auth-state half of this file used to assert `Account` versus `Sign in` against a stubbed
 * `PRFAuth`; with no sign-in to branch on, the assertions are about links, the drawer, and the absence of
 * a session surface at all.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'site/assets/site.js'), 'utf8');

/** Boot the real `site.js` in a page whose `data-page` is `page`, and hand back its nav plus the domready hook. */
function bootNav(page: string) {
  const dom = new JSDOM(`<body data-page="${page}"><div id="nav-root"></div><div id="footer-root"></div></body>`, {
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
  window.matchMedia = () => ({ matches: false }) as any;
  window.PRISM = { ALL: [], TOOLS: [], FINANCIAL: [] } as any;
  window.eval(script);
  return {
    window,
    domReady: () => readyListeners.forEach((listener) => listener()),
  };
}

/** Render the nav the way a browser would: domready, then the load event, then the microtasks. */
async function nav(page = 'home') {
  const n = bootNav(page);
  n.domReady();
  n.window.dispatchEvent(new n.window.Event('load'));
  await Promise.resolve();
  await Promise.resolve();
  return n;
}

const navRoot = (w: any) => w.document.getElementById('nav-root') as HTMLElement;

describe('the marketing nav', () => {
  it('lists the community destinations, and no way to sign in', async () => {
    const { window } = await nav('home');
    const bar = navRoot(window).querySelectorAll('div.hidden a') as NodeListOf<HTMLAnchorElement>;
    const links = [...bar];
    expect(links.map((a) => (a.textContent || '').trim())).toEqual([
      'Accounting tools',
      'All tools',
      'Donate',
    ]);
    // Extensionless and root-absolute: Pages 308s `/x.html` to `/x`, so a `.html` href costs a redirect.
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/financial', '/#tools', '/donate']);
    const text = navRoot(window).textContent ?? '';
    for (const banned of ['Sign in', 'Pricing', 'Upgrade']) {
      expect(text, `the nav still offers "${banned}"`).not.toContain(banned);
    }
    expect(navRoot(window).querySelector('#nav-auth')).toBeNull();
    window.close();
  });

  it('marks the page the visitor is on, in the bar and in the drawer alike', async () => {
    const { window } = await nav('donate');
    const marked = [...navRoot(window).querySelectorAll('[aria-current="page"]')] as HTMLAnchorElement[];
    expect(marked.length, 'one mark per copy of the destination').toBe(2);
    expect([...new Set(marked.map((a) => a.getAttribute('data-nav')))]).toEqual(['donate']);
    expect(marked.every((a) => a.getAttribute('href') === '/donate')).toBe(true);
    window.close();
  });

  it('toggles light and dark theme with the star button and remembers the choice', async () => {
    const { window } = await nav('home');
    const root = navRoot(window);
    window.localStorage.clear();
    const btn = root.querySelector('#theme-toggle') as HTMLButtonElement;
    expect(btn, 'the nav has no theme toggle').toBeTruthy();
    btn.click();
    expect(window.document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem('theme')).toBe('dark');
    expect(btn.getAttribute('aria-label')).toBe('Switch to light theme');
    expect((btn.querySelector('.theme-sun') as Element).hasAttribute('hidden')).toBe(false);
    expect((btn.querySelector('.theme-moon') as Element).hasAttribute('hidden')).toBe(true);
    btn.click();
    expect(window.document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(window.localStorage.getItem('theme')).toBe('light');
    expect(btn.getAttribute('aria-label')).toBe('Switch to dark theme');
    window.close();
  });


  it('registers the root service worker and keeps the install button out of the nav', async () => {
    const sw = readFileSync(resolve(process.cwd(), 'site/sw.js'), 'utf8');
    expect(sw).toContain("addEventListener('fetch'");
    expect(sw).toContain("addEventListener('install'");
    expect(script).toContain('navigator.serviceWorker.register("/sw.js"');

    const { window } = await nav('home');
    const root = navRoot(window);
    expect(root.querySelector('#install-app'), 'the nav still renders an install app button').toBeNull();
    const promptEvent = new window.Event('beforeinstallprompt', { cancelable: true });
    window.dispatchEvent(promptEvent);
    expect(promptEvent.defaultPrevented, 'the page still intercepts the browser install prompt').toBe(false);
    window.close();
  });

  it('asks for analytics consent and exposes the choice in the footer', async () => {
    const { window } = await nav('home');
    const banner = window.document.getElementById('cookie-banner') as HTMLElement;
    expect(banner, 'the cookie banner is missing').toBeTruthy();
    expect(banner.hasAttribute('hidden'), 'the first visit must show the choice').toBe(false);

    (banner.querySelector('[data-consent="analytics"]') as HTMLButtonElement).click();
    expect(window.localStorage.getItem('prism-consent-v1')).toBe('analytics');
    expect(banner.hasAttribute('hidden'), 'accepting must dismiss the banner').toBe(true);

    const settings = window.document.querySelector('#footer-root [data-cookie-settings]') as HTMLButtonElement;
    expect(settings, 'the footer has no Cookie settings control').toBeTruthy();
    settings.click();
    expect(banner.hasAttribute('hidden'), 'Cookie settings must reopen the choice').toBe(false);

    (banner.querySelector('[data-consent="necessary"]') as HTMLButtonElement).click();
    expect(window.localStorage.getItem('prism-consent-v1')).toBe('necessary');
    expect(banner.hasAttribute('hidden')).toBe(true);
    window.close();
  });

  it('uses the star clip-path view transition stylesheet hooks', () => {
    const css = readFileSync(resolve(process.cwd(), 'site/assets/site.css'), 'utf8');
    expect(css).toContain('::view-transition-new(root)');
    expect(css).toContain('data-theme-vt="active"');
    expect(css).toContain('html[data-theme="dark"]');
    expect(css).toContain('html[data-theme="light"]');
  });

  it('opens the drawer from the menu button and closes it again', async () => {
    const { window } = await nav('home');
    const root = navRoot(window);
    const btn = root.querySelector('#nav-menu-btn') as HTMLButtonElement;
    const drawer = root.querySelector('#nav-drawer') as HTMLElement;
    expect(drawer.hasAttribute('hidden'), 'the drawer starts closed').toBe(true);

    btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(drawer.hasAttribute('hidden'), 'the click did not open the drawer').toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.getAttribute('aria-label')).toBe('Close menu');

    window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(drawer.hasAttribute('hidden'), 'Escape left the drawer open').toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBe('Open menu');
    window.close();
  });

  it('carries the same destinations in the drawer as in the bar', async () => {
    const { window } = await nav('tools');
    const root = navRoot(window);
    const bar = [...root.querySelectorAll('div.hidden a')].map((a) => a.getAttribute('href'));
    const drawer = [...root.querySelectorAll('#nav-drawer a')].map((a) => a.getAttribute('href'));
    expect(drawer).toEqual(bar);
    expect(drawer.length).toBeGreaterThanOrEqual(1);

    const link = root.querySelector('#nav-drawer a') as HTMLAnchorElement;
    link.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(root.querySelector('#nav-drawer')?.hasAttribute('hidden'), 'a drawer link left the drawer open').toBe(true);
    window.close();
  });

  it('renders the same nav whatever session state a stale script claims', async () => {
    const clean = await nav('home');
    const text = navRoot(clean.window).innerHTML;
    clean.window.close();

    // A cached `site.js` from before the pivot, or a bookmarklet, can set `PRISM.AUTH` or `window.PRFAuth`.
    // Neither may change the page: there is no branch left to take.
    const dirty = bootNav('home');
    (dirty.window as any).PRFAuth = { enabled: true, ensure: () => Promise.resolve({ isSignedIn: true }) };
    (dirty.window as any).PRISM.AUTH = { clerkPublishableKey: 'pk_test_stale' };
    dirty.domReady();
    dirty.window.dispatchEvent(new dirty.window.Event('load'));
    await Promise.resolve();
    await Promise.resolve();
    expect(navRoot(dirty.window).innerHTML).toBe(text);
    dirty.window.close();
  });
});
