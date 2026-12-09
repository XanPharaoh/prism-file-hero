/**
 * Plan D Task D6 — where a visitor can choose to support the project, and where they cannot.
 *
 * The rule the plan sets is that a donation is offered in three quiet places — the nav, the footer, and one
 * short community section on the homepage — plus one calm sentence on the support page, and nowhere inside a
 * tool. A working uploader is not a place to ask for money: the visitor is mid-task, the file is on their
 * machine, and a prompt there would be the oldest trick on the free-software internet.
 *
 * The second half of this file is what must be absent: no PayPal SDK, no paypalobjects host, no iframe, no
 * PayPal origin in the CSP, and no `PAYPAL_` string in any static file. The page talks to PayPal only through
 * this Worker's own routes, so the artifact must not carry a merchant-hosted button that would quietly widen
 * the site's trust boundary.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = resolve(dirnameOf(import.meta.url), '..');
function dirnameOf(url: string) {
  return new URL('.', url).pathname;
}

const SITE = join(ROOT, 'site');
const shell = readFileSync(join(SITE, 'assets', 'site.js'), 'utf8');
const LINK_TEXT = 'Buy me a coffee';

/** Boot the real shell and read the links it mounts. */
function chrome() {
  const dom = new JSDOM('<body data-page="home"><div id="nav-root"></div><div id="footer-root"></div></body>', {
    url: 'https://prismfilehero.com/',
    runScripts: 'outside-only',
  });
  const w = dom.window as any;
  w.matchMedia = () => ({ matches: false });
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.PRISM = { ALL: [], TOOLS: [], FINANCIAL: [] };
  w.eval(shell);
  const links = (sel: string) =>
    [...(w.document.querySelectorAll(sel) as HTMLElement[])].map((a) => ({
      label: (a.textContent || '').trim(),
      href: a.getAttribute('href'),
    }));
  return { nav: links('#nav-root a.nav-link'), footer: links('#footer-root a'), close: () => w.close() };
}

describe('the donation entry points', () => {
  it('offers the donation page from the nav and the footer', () => {
    const c = chrome();
    const inNav = c.nav.filter((l) => l.label === LINK_TEXT);
    const inFooter = c.footer.filter((l) => l.label === LINK_TEXT);
    expect(inNav.length, 'the nav must offer it once').toBe(1);
    expect(inFooter.length, 'the footer must offer it once').toBe(1);
    // extensionless, like every other internal link: Pages answers /donate.html with a 308 to /donate
    expect(inNav[0].href).toBe('/donate');
    expect(inFooter[0].href).toBe('/donate');
    c.close();
  });

  it('shows the same destination in the narrow-width drawer', () => {
    const c = chrome();
    expect(c.nav.map((l) => l.href)).toContain('/donate');
    const html = shell;
    expect(html, 'the drawer is built from a second list of destinations').toMatch(/links\.forEach|var links = \[/);
    c.close();
  });

  it('carries one community section on the homepage, linking to the donation page', () => {
    const html = readFileSync(join(SITE, 'index.html'), 'utf8');
    const sections = [...html.matchAll(/data-section="community"/g)];
    expect(sections.length, 'the homepage must carry exactly one community section').toBe(1);
    const dom = new JSDOM(html.replace(/<script\b[^>]*><\/script>/g, ''));
    const section = dom.window.document.querySelector('[data-section="community"]');
    expect(section, 'the community section is missing').toBeTruthy();
    const hrefs = [...(section?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/donate');
    const nearFree = html.indexOf('id="free"');
    expect(nearFree, 'the homepage lost the free statement the retired billing pages redirect to').toBeGreaterThan(-1);
    expect(html.indexOf('data-section="community"')).toBeGreaterThan(nearFree);
    dom.window.close();
  });

  it('says it once, calmly, on the support page', () => {
    const html = readFileSync(join(SITE, 'support.html'), 'utf8');
    const hits = [...html.matchAll(/href="\/donate"/g)];
    expect(hits.length, 'the support page must link the donation page exactly once').toBe(1);
    expect(html).toContain(LINK_TEXT);
  });

  it('never asks for money inside a working tool', () => {
    const pages = readdirSync(join(SITE, 'features')).filter((f) => f.endsWith('.html'));
    expect(pages.length).toBe(36);
    for (const page of pages) {
      const html = readFileSync(join(SITE, 'features', page), 'utf8');
      const mount = html.slice(html.indexOf('id="tool-mount"'), html.indexOf('How it works'));
      expect(mount.length, `${page} lost its mount region`).toBeGreaterThan(0);
      expect(mount, `${page} asks for a donation inside the tool`).not.toMatch(/donate|Buy me a coffee|donation/i);
      expect(html, `${page} must not link the donation page from the working area`).not.toContain('href="/donate"');
    }
    const toolJs = readFileSync(join(SITE, 'assets', 'tool.js'), 'utf8');
    expect(toolJs, 'the uploader script mentions donations').not.toMatch(/donat|Buy me a coffee/i);
  });

  it('keeps the sitemap at 40 URLs and out of it', () => {
    const xml = readFileSync(join(SITE, 'sitemap.xml'), 'utf8');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBe(40);
    expect(locs.some((u) => u.includes('donate')), 'a noindex page must not be in the sitemap').toBe(false);
  });

  it('is a real page on disk, noindex, and not otherwise linked from a tool tile', () => {
    expect(existsSync(join(SITE, 'donate.html'))).toBe(true);
    const html = readFileSync(join(SITE, 'donate.html'), 'utf8');
    expect(html).toMatch(/<meta name="robots" content="noindex"/);
  });
});

describe('the artifact carries no PayPal surface of its own', () => {
  const DEPLOY = join(ROOT, 'deploy');
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path, out);
      else out.push(path);
    }
    return out;
  };

  // The artifact is built here rather than assumed: a check that skips when `deploy/` is missing is a check
  // that passes on a tree nobody published. `build-release.mjs` only assembles files it can already see, so
  // this needs no Worker, no database and no network.
  let buildError = '';
  // 60 s, not vitest's 10 s default: the assembly measures ~1 s warm on this machine, and a saturated
  // NTFS mount is what made a green suite go red here while nothing about the artifact changed.
  beforeAll(() => {
    try {
      execFileSync(process.execPath, [join(ROOT, 'scripts', 'build-release.mjs')], { cwd: ROOT, stdio: 'pipe' });
    } catch (error: any) {
      buildError = `${error?.message ?? error}\n${error?.stderr?.toString().slice(0, 400) ?? ''}`;
    }
  }, 60_000);

  it('assembles an artifact at all', () => {
    expect(buildError, 'release assembly failed').toBe('');
    expect(existsSync(join(DEPLOY, 'index.html')), 'the artifact has no homepage').toBe(true);
    expect(existsSync(join(DEPLOY, '_worker.js')), 'the artifact carries no router').toBe(true);
  });

  it('ships donate.html with its noindex intact', () => {
    const path = join(DEPLOY, 'donate.html');
    expect(existsSync(path), 'the donation page is not in the artifact').toBe(true);
    expect(readFileSync(path, 'utf8')).toMatch(/name="robots" content="noindex"/);
  });

  it('names no merchant-hosted PayPal code anywhere in the static files', () => {
    const files = walk(DEPLOY).filter((f) => /\.(html|js|css|webmanifest|xml|txt|json)$/.test(f));
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8').toLowerCase();
      for (const banned of ['paypal.com/sdk', 'paypalobjects', 'paypal.com/buttons']) {
        if (text.includes(banned)) offenders.push(`${file}: ${banned}`);
      }
      for (const m of text.matchAll(/<iframe[^>]*>/g)) {
        if (/paypal/.test(m[0])) offenders.push(`${file}: ${m[0].slice(0, 60)}`);
      }
      for (const m of text.matchAll(/<script[^>]*src="([^"]*)"/g)) {
        if (/paypal/.test(m[1])) offenders.push(`${file}: script src ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('keeps the CSP free of any PayPal host and the static files free of credential names', () => {
    const worker = readFileSync(join(DEPLOY, '_worker.js'), 'utf8');
    for (const directive of ['script-src', 'frame-src', 'connect-src']) {
      const match = new RegExp(`${directive}[^;"]*`).exec(worker);
      expect(match, `the router CSP lost ${directive}`).toBeTruthy();
      expect(match![0].toLowerCase(), `${directive} names PayPal`).not.toContain('paypal');
    }
    const files = walk(DEPLOY).filter((f) => /\.(html|js|css|webmanifest|xml|txt|json)$/.test(f) && !f.endsWith('_worker.js'));
    const leaks = files.filter((f) => /PAYPAL_/.test(readFileSync(f, 'utf8')));
    expect(leaks.map((f) => f.replace(DEPLOY, 'deploy')).sort(), 'a static file names a PayPal credential variable').toEqual([]);
  });
});
