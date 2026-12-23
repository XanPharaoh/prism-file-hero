/**
 * Plan B / Tasks B1-B2 — the shipped site has no paid surface.
 *
 * B1 deleted the five paid pages and the vendored Clerk SDK, and asserted the consequence from the outside:
 * the files are gone, nothing links to them, the homepage holds the anchors the redirects point at, the
 * release router actually redirects them, and the sitemap names only free pages.
 *
 * B2 strips the paid *code*, so the scan widened from the HTML to the browser files that ship with it:
 * `site/assets/*.js` and `site.css`. A page can advertise nothing and still have its script inject a sign-in
 * SDK and post an `Authorization` header, which is exactly what `site.js:605` did to a file B1 deleted — so
 * the nav, the tool runner and a real anonymous run are asserted here, not assumed from the markup.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');

const PAID_PAGES = ['pricing.html', 'upgrade.html', 'account.html', 'usage.html', 'receipts.html'];

/** Every HTML page that ships: the marketing pages plus the generated feature pages. */
function htmlPages(dir = SITE, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === 'vendor' || entry === 'generated') continue;
      htmlPages(full, out);
    } else if (entry.endsWith('.html')) out.push(full);
  }
  return out;
}

/** Every path under site/, including the vendored assets, by file name. */
function allNames(dir = SITE, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    out.push(entry);
    if (statSync(full).isDirectory()) allNames(full, out);
  }
  return out;
}

/** The browser code that ships: the site's own scripts and stylesheet, not the vendored or generated trees. */
function shippedCode(dir = join(SITE, 'assets')): string[] {
  return readdirSync(dir)
    .filter((f) => /\.(js|css)$/.test(f))
    .map((f) => join(dir, f));
}

/** Everything a visitor's browser can be handed: every page, plus every shipped script and sheet. */
function shipped(): string[] {
  return [...htmlPages(), ...shippedCode()];
}

const rel = (p: string) => p.replace(`${ROOT}/`, '');

describe('the paid pages are gone from the shipped site', () => {
  it('deletes the five paid pages and the upgrade script', () => {
    const stillThere = [
      ...PAID_PAGES.map((p) => `site/${p}`),
      'site/assets/upgrade.js',
    ].filter((p) => existsSync(resolve(ROOT, p)));
    expect(stillThere).toEqual([]);
  });

  it('ships no Clerk file and no reference to the Clerk bundle', () => {
    const named = allNames().filter((n) => /clerk/i.test(n));
    expect(named, `${named.length} Clerk-named file(s)`).toEqual([]);
    const referenced = shipped().filter((f) =>
      readFileSync(f, 'utf8').includes('clerk.browser')
    );
    expect(referenced.map(rel)).toEqual([]);
  });

  it('keeps the committed build environment free of the services the product no longer has', () => {
    // The deploy workflow rewrites .env.production from secrets, so a line left in the committed copy is a
    // value no build reads — and a Supabase URL or a Clerk publishable key sitting in the repo still says
    // the product has an account system behind it. The two keys the staging guard measures against stay.
    const envFile = readFileSync(resolve(ROOT, '.env.production'), 'utf8');
    const names = [...envFile.matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]);
    for (const banned of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_CLERK_PUBLISHABLE_KEY']) {
      expect(names, `.env.production still declares ${banned}`).not.toContain(banned);
    }
    expect(envFile, '.env.production still names a paid-service host').not.toMatch(/supabase\.co|clerk\.accounts/i);
    for (const needed of ['VITE_WORKER_URL', 'VITE_POSTHOG_KEY']) {
      expect(names, `.env.production no longer declares ${needed}, which scripts/release-artifact-check.mjs compares against`).toContain(needed);
    }
  });

  it('links to no paid page and no paid API from any shipped file', () => {
    const paidTarget =
      /(pricing|upgrade|account|usage|receipts|checkout|billing)\.html|\/api\/(billing|usage|execute)/;
    const hits: string[] = [];
    for (const file of shipped()) {
      const text = readFileSync(file, 'utf8');
      if (file.endsWith('.html')) {
        for (const m of text.matchAll(/(?:href|action)\s*=\s*["']([^"']+)["']/g)) {
          if (paidTarget.test(m[1])) hits.push(`${rel(file)}: ${m[1]}`);
        }
        continue;
      }
      // A script has no `href` attribute to read: `site.js` writes '<a href="' + BASE + 'pricing.html"',
      // which the pattern above cannot see. Its URLs are assembled at runtime, so the literal is the lead.
      for (const m of text.matchAll(new RegExp(paidTarget.source, 'g'))) {
        hits.push(`${rel(file)}: ${m[0]}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('names no paid feature in any shipped file', () => {
    const LABELS = ['Manage subscription', 'Upgrade to Pro', 'Compare plans', 'Premium', 'PRFAuth', 'checkout=success'];
    const hits: string[] = [];
    for (const file of shipped()) {
      const text = readFileSync(file, 'utf8');
      for (const label of LABELS) if (text.includes(label)) hits.push(`${rel(file)}: ${label}`);
    }
    expect(hits).toEqual([]);
  });

  it('gives the homepage the anchors every redirect lands on', () => {
    const home = readFileSync(join(SITE, 'index.html'), 'utf8');
    expect(/id="tools"/.test(home), 'id="tools"').toBe(true);
    expect(/id="free"/.test(home), 'id="free"').toBe(true);
  });
});

describe('the shipped scripts hold no auth surface', () => {
  const siteSrc = readFileSync(join(SITE, 'assets', 'site.js'), 'utf8');
  const toolSrc = readFileSync(join(SITE, 'assets', 'tool.js'), 'utf8');

  /** Boot the real `site.js` in a page and read the nav and footer a visitor is actually handed. */
  function chrome() {
    const dom = new JSDOM('<body data-page="home"><div id="nav-root"></div><div id="footer-root"></div></body>', {
      url: 'https://prismfilehero.com/',
      runScripts: 'outside-only',
    });
    const w = dom.window as any;
    w.matchMedia = () => ({ matches: false }) as any;
    Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
    w.PRISM = { ALL: [], TOOLS: [], FINANCIAL: [] };
    w.eval(siteSrc);
    const links = Array.from(w.document.querySelectorAll('#nav-root a, #footer-root a')) as HTMLAnchorElement[];
    const nav = links
      .filter((a) => a.closest('#nav-root'))
      .map((a) => (a.textContent || '').trim());
    const out = {
      navLabels: nav,
      hrefs: links.map((a) => a.getAttribute('href') || ''),
      text: links.map((a) => a.textContent || '').join(' | '),
    };
    w.close();
    return out;
  }

  it('offers the tools, the bank engine and support, and no way to sign in', () => {
    const c = chrome();
    for (const want of ['Accounting tools', 'All tools', 'Donate']) {
      expect(c.navLabels, `no nav link labelled "${want}"`).toContain(want);
    }
    // "Accounting tools" is a nav and footer destination, so the account ban has to be a whole word.
    for (const banned of [/Sign in/, /Pricing/, /Account/]) {
      expect(banned.test(c.text), `nav or footer still matches ${banned}`).toBe(false);
    }
    expect(c.hrefs.filter((h) => /(pricing|upgrade|account|usage|receipts)\.html/.test(h))).toEqual([]);
  });

  it('tool.js has no auth branches to take', () => {
    expect(['401', '402', 'Clerk', 'getToken', 'Authorization'].filter((w) => toolSrc.includes(w))).toEqual([]);
  });

  it('ships no stylesheet rule waiting on a signed-in page', () => {
    // The deleted pages are the only thing these class families ever styled: an account dashboard
    // (`.acct-*`), the sign-in form (`.auth-*`), the Clerk mount (`.clerk-*`), the PayPal return toast
    // (`.pay-return*`) and the upgrade page (`.up-*`, `#up-auth`). A rule left behind would be dead code
    // now, and dead billing CSS is how a removed feature comes back looking supported.
    const css = readFileSync(join(SITE, 'assets', 'site.css'), 'utf8');
    const selectors = ['.acct-', '.auth-', '.clerk', 'clerk-', '.pay-return', '.up-', '#up-auth', '.bill-switch', '.nav-auth'];
    const hits = selectors.filter((s) => css.includes(s));
    expect(hits, `paid selectors still in site.css: ${hits.join(', ')}`).toEqual([]);
  });

  it('an anonymous run sends no auth header and reaches no paid route', async () => {
    const ledger = [
      'Date,Description,Debit,Credit,Balance',
      '2026-01-05,Opening balance,0,0,100.00',
      '2026-01-06,Coffee,25.00,0,75.00',
      '2026-01-31,Closing balance,0,0,75.00',
    ].join('\n');
    const dom = new JSDOM(
      '<!doctype html><html><body data-base=""><div id="tool-mount" data-tool="ledger-guard" data-name="Ledger Guard"></div></body></html>',
      { url: 'https://prismfilehero.com/features/ledger-guard.html', runScripts: 'outside-only' },
    );
    const w = dom.window as any;
    const seen: { url: string; auth: boolean }[] = [];
    w.fetch = (input: any, init: any = {}) => {
      seen.push({
        url: String(typeof input === 'string' ? input : input.url),
        auth: new w.Headers(init.headers || {}).has('authorization'),
      });
      return Promise.reject(new Error('no network in this test'));
    };
    w.URL.createObjectURL = () => 'blob:stub';
    w.URL.revokeObjectURL = () => {};
    for (let i = 0; i < 200 && w.document.readyState !== 'complete'; i++) {
      await new Promise((r) => w.setTimeout(r, 5));
    }
    w.eval(toolSrc);
    const host = w.document.getElementById('tool-mount') as HTMLElement;
    const input = host.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [new w.File([ledger], 'ledger.csv', { type: 'text/csv' })],
      configurable: true,
    });
    input.dispatchEvent(new w.Event('change'));
    const opening = host.querySelector('#opt-opening') as HTMLInputElement | null;
    if (opening) opening.value = '100.00';
    const run = host.querySelector('.tool-run') as HTMLButtonElement;
    expect(run, 'Ledger Guard mounted no browser runner').toBeTruthy();
    run.click();
    for (let i = 0; i < 400 && host.querySelector('.tool-done')?.hasAttribute('hidden'); i++) {
      await new Promise((r) => w.setTimeout(r, 5));
    }
    // The run has to have happened, or the two assertions below are free.
    expect(host.querySelector('.tool-result-dl'), 'the run produced no download').toBeTruthy();
    expect(seen.filter((s) => s.auth).map((s) => s.url)).toEqual([]);
    expect(seen.filter((s) => /\/api\/(execute|usage|billing)/.test(s.url)).map((s) => s.url)).toEqual([]);
    w.close();
  }, 60000);

  it('generates feature pages that ask for nothing but a file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prism-free-features-'));
    try {
      const res = spawnSync(process.execPath, [resolve(SITE, 'tools/generate-features.mjs')], {
        encoding: 'utf8',
        env: { ...process.env, PRISM_FEATURE_OUT: dir },
      });
      expect(res.status, res.stderr.slice(0, 400)).toBe(0);
      const paid = /sign in|upgrade|pricing|premium|subscription|your plan/i;
      const hits = readdirSync(dir)
        .filter((f) => f.endsWith('.html'))
        .flatMap((f) => {
          const html = readFileSync(join(dir, f), 'utf8');
          const body = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
          return [...new Set(body.match(new RegExp(paid.source, 'gi')) || [])].map((m) => `${f}: ${m}`);
        });
      expect(hits).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the release router redirects the retired pages', () => {
  const RETIRED: [string, string][] = [
    ['/pricing', '/#free'],
    ['/upgrade', '/#free'],
    ['/account', '/#free'],
    ['/usage', '/#free'],
    ['/receipts', '/#free'],
    ['/download', '/#tools'],
    ['/tools', '/#tools'],
  ];
  // Pages canonicalises `X.html` down to `X` with a 308 of its own, so the extensionless spelling is the
  // URL a visitor ends up on. Measured on `wrangler pages dev` (2026-12-03): with only the `.html` keys,
  // /pricing, /upgrade, /account, /usage and /receipts answered 404 — the retired page, met at the door.
  const EXPECTED: [string, string][] = RETIRED.flatMap(([path, to]) => [
    [`${path}.html`, to] as [string, string],
    [path, to] as [string, string],
  ]);

  // The router embeds one object and the builder owns it, so the pairs are read back from that source
  // rather than trusted from a comment. `/app` is not in this table: it predates the plan's redirect list.
  function redirects(): [string, string][] {
    const src = readFileSync(join(ROOT, 'scripts/build-release.mjs'), 'utf8');
    const table = src.match(/const REDIRECTS = \{([\s\S]*?)\n\};/);
    expect(table, 'no REDIRECTS table in the release builder').not.toBeNull();
    return Array.from(table![1].matchAll(/['"](\/[^'"]+)['"]:\s*['"]([^'"]+)['"]/g)).map((m) => [m[1], m[2]] as [string, string]);
  }

  it('redirects each retired page at both spellings, all with 301', () => {
    expect(redirects().sort()).toEqual([...EXPECTED].sort());
  });

  it('ships that table in the router, redirected with the status the plan promises', () => {
    const src = readFileSync(join(ROOT, 'scripts/build-release.mjs'), 'utf8');
    // The builder serialises the object into _worker.js rather than hand-writing it twice, so the table
    // above is what the artifact contains. `npm run check:release` probes the running redirect.
    expect(src).toContain("'const REDIRECTS = ' + JSON.stringify(REDIRECTS)");
    expect(src).toContain('if (REDIRECTS[url.pathname] && (method === "GET" || method === "HEAD"))');
    expect(src).toContain('status: 301, headers: { location: REDIRECTS[url.pathname] }');
  });

  it('never sends traffic back to a page it deleted', () => {
    expect(redirects().filter(([, to]) => PAID_PAGES.some((p) => to.includes(p)))).toEqual([]);
  });
});

describe('the sitemap advertises only free pages', () => {
  it('lists 46 urls and none of them paid', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prism-free-sitemap-'));
    try {
      const res = spawnSync(process.execPath, [resolve(SITE, 'tools/generate-sitemap.mjs')], {
        encoding: 'utf8',
        env: { ...process.env, PRISM_SITE_OUT: dir },
      });
      expect(res.status, res.stderr.slice(0, 400)).toBe(0);
      const urls = Array.from(
        readFileSync(join(dir, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)
      ).map((m) => m[1]);
      expect(urls.length).toBe(46);
      expect(urls.filter((u) => /(pricing|upgrade|account|usage|receipts|checkout|billing)\.html/.test(u))).toEqual([]);
      // C7 retired tools.html (the homepage is the catalogue) and added support and legal, which were
      // never in the core list. Every URL is extensionless because Pages 308s `X.html` down to `X`, so the
      // sitemap now points at the canonical form instead of at a redirect.
      expect(urls.filter((u) => !u.includes('/features/') && !u.includes('/guides/')).sort()).toEqual([
        'https://prismfilehero.com/',
        'https://prismfilehero.com/financial',
        'https://prismfilehero.com/legal',
        'https://prismfilehero.com/support',
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
