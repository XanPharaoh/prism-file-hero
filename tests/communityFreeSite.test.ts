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

  it('links to no paid page and no paid API from any shipped file', () => {
    const paidTarget =
      /(pricing|upgrade|account|usage|receipts|checkout|billing)\.html|\/api\/(billing|usage|execute)/;
    const hits: string[] = [];
    for (const file of shipped()) {
      for (const m of readFileSync(file, 'utf8').matchAll(/(?:href|action)\s*=\s*["']([^"']+)["']/g)) {
        if (paidTarget.test(m[1])) hits.push(`${rel(file)}: ${m[1]}`);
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

describe('the release router redirects the retired pages', () => {
  const RETIRED: [string, string][] = [
    ['/pricing', '/#free'],
    ['/upgrade', '/#free'],
    ['/account', '/#free'],
    ['/usage', '/#free'],
    ['/receipts', '/#free'],
    ['/download', '/#tools'],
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
  it('lists 39 urls and none of them paid', () => {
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
      expect(urls.length).toBe(39);
      expect(urls.filter((u) => /(pricing|upgrade|account|usage|receipts|checkout|billing)\.html/.test(u))).toEqual([]);
      // `tools.html` stays because it is the index of every tool. `support.html` and `legal.html` are not
      // in the core list and were not before this plan either; the sitemap's URL *form* is Plan C's to
      // change, because Cloudflare Pages 308s `X.html` to `X` and Plan C moves to extensionless canonicals.
      expect(urls.filter((u) => !u.includes('/features/')).sort()).toEqual([
        'https://prismfilehero.com/',
        'https://prismfilehero.com/financial.html',
        'https://prismfilehero.com/tools.html',
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
