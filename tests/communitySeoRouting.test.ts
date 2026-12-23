/**
 * Plan C Task C7 — what is indexed, what redirects, and what the core pages say.
 *
 * Three things have to agree or a search engine gets a contradiction: the sitemap's URL list, the canonical
 * each page declares, and the router's retired-path table. This test reads all three from the shipped files
 * rather than from a description of them, and it checks the four core pages for the copy and the meta the
 * community product actually earns — including the privacy statements, which are compliance text, not prose.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');
const ORIGIN = 'https://prismfilehero.com';

const read = (rel: string) => readFileSync(join(SITE, rel), 'utf8');
const sitemap = read('sitemap.xml');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

const PRISM: { ALL: Array<{ slug: string; name: string; group: string }> } = (() => {
  const scope: any = {};
  new Function('window', read('assets/features.data.js'))(scope);
  return scope.PRISM;
})();
const GUIDES: Array<{ slug: string }> = (() => {
  const scope: any = {};
  new Function('window', read('assets/guides.data.js'))(scope);
  return scope.PRISM_GUIDES;
})();

// The guide's seven retired paths, each of which Pages also answers without the extension.
const RETIRED: Array<[string, string]> = [
  ['/pricing.html', '/#free'],
  ['/upgrade.html', '/#free'],
  ['/account.html', '/#free'],
  ['/usage.html', '/#free'],
  ['/receipts.html', '/#free'],
  ['/download.html', '/#tools'],
  ['/tools.html', '/#tools'],
];

/** Map a sitemap URL to the file that must exist for it. */
const fileFor = (loc: string) => {
  const path = loc.slice(ORIGIN.length).replace(/^\//, '');
  if (path === '') return 'index.html';
  return `${path}.html`;
};

describe('the sitemap', () => {
  it('lists exactly the shipping pages, once each, extensionless', () => {
    expect(new Set(locs).size, 'the sitemap lists a URL twice').toBe(locs.length);
    const wanted = [
      `${ORIGIN}/`,
      `${ORIGIN}/financial`,
      `${ORIGIN}/support`,
      `${ORIGIN}/legal`,
      ...PRISM.ALL.map((t) => `${ORIGIN}/features/${t.slug}`),
      ...GUIDES.map((g) => `${ORIGIN}/guides/${g.slug}`),
    ];
    expect(locs.sort()).toEqual([...wanted].sort());
    expect(locs.filter((u) => u === `${ORIGIN}/`).length, 'the root must appear once').toBe(1);
    for (const banned of ['/index.html', '/donate.html', '/404.html', '/tools.html', '/tools', '.html']) {
      expect(locs.some((u) => u.endsWith(banned) || u.includes(banned)), `the sitemap still lists ${banned}`).toBe(false);
    }
  });

  it('drops a slug that leaves the catalogue', () => {
    const removed = 'compare-pdf';
    expect(PRISM.ALL.some((t) => t.slug === removed), `${removed} is back in the catalogue`).toBe(false);
    expect(locs.some((u) => u.includes(removed)), `${removed} is still in the sitemap`).toBe(false);
    expect(existsSync(join(SITE, 'features', `${removed}.html`)), `${removed}.html is still on disk`).toBe(false);
  });

  it('lists only pages that exist and declare themselves canonical', () => {
    expect(locs.length).toBe(46);
    for (const loc of locs) {
      const rel = fileFor(loc);
      expect(existsSync(join(SITE, rel)), `${loc} has no ${rel}`).toBe(true);
      const html = read(rel);
      expect(html, `${rel} does not declare ${loc} canonical`).toContain(
        `<link rel="canonical" href="${loc}">`,
      );
      expect(html, `${rel} has no absolute og:url`).toContain(`property="og:url" content="${loc}"`);
    }
  });
});

describe('the core pages', () => {
  const pages = ['financial', 'support', 'legal'] as const;

  it('states a unique title and description for each', () => {
    const titles = pages.map((p) => /<title>([^<]*)<\/title>/.exec(read(`${p}.html`))![1]);
    const descriptions = pages.map((p) => /<meta name="description" content="([^"]*)"/.exec(read(`${p}.html`))![1]);
    expect(new Set(titles).size).toBe(3);
    expect(new Set(descriptions).size).toBe(3);
    for (const [name, title, description] of pages.map((p, i) => [p, titles[i], descriptions[i]])) {
      expect(title.length, `${name} title is ${title.length} chars`).toBeLessThanOrEqual(65);
      expect(title, `${name} title drops the brand`).toContain('Prism File Hero');
      expect(description.length, `${name} description is ${description.length} chars`).toBeGreaterThanOrEqual(20);
      expect(description.length, `${name} description is ${description.length} chars`).toBeLessThanOrEqual(165);
    }
  });

  it('names the financial page for the tools it ships', () => {
    const html = read('financial.html');
    expect(html).toMatch(/<title>Accounting tools \| Prism File Hero<\/title>/);
    expect(html, 'the financial page lost its line').toContain('Turn bank and investment statements into spreadsheets.');
    expect(html, 'the financial page still shows the old example table').not.toMatch(/<table/);
  });

  it('keeps the support form pointed at the real endpoint', () => {
    const html = read('support.html');
    expect(html).toContain('https://formspree.io/f/xljrdzgj');
    expect(html, 'the support page grew extra copy around the form').not.toMatch(/do not include/i);
    expect(html).toMatch(/id="support-form"/);
  });

  it('keeps the legal page truthful about what leaves the device', () => {
    const html = read('legal.html');
    expect(html).toMatch(/id="terms"/);
    expect(html).toMatch(/id="privacy"/);
    expect(html, 'the legal page lost the cookie policy anchor').toMatch(/id="cookies"/);
    expect(html, 'the legal page lost the cookie policy link').toMatch(/href="#cookies"[^>]*>Cookie Policy<\/a>/);
    expect(html, 'the legal page lost the donation/refund policy').toMatch(/id="donations"[^>]*>Donations and refunds<\/h3>/);
    expect(html, 'the legal page lost the accessibility statement').toMatch(/id="accessibility"/);
    expect(html, 'the legal page lost the children section').toMatch(/Children and age/i);
    expect(html, 'the legal page lost the operator identity').toContain('Prism Tech Ventures');
    expect(html, 'the legal page lost the CIPC registration number').toContain('2021/517656/07');
    expect(html).toContain('Formspree');
    // the libraries are vendored same-origin, so a policy that still names a CDN fetch is a false statement
    expect(html, 'the privacy policy claims a CDN fetch the site no longer makes').not.toMatch(/jsDelivr|jsdelivr/i);
    expect(html, 'the privacy policy claims a theme choice the site no longer offers').not.toMatch(/theme choice/i);
    expect(html).toMatch(/no cookie|does not store anything in your browser/i);
    expect(html, 'the privacy policy lost the anonymous telemetry disclosure').toMatch(/anonymous aggregate usage counts/i);
    expect(html, 'the privacy policy lost the no-third-party-analytics statement').toMatch(/No third-party analytics/i);
    expect(html, 'the privacy policy lost the anonymous visitor ID disclosure').toMatch(/anonymous visitor ID/i);
  });

  it('leaves the abandoned dark paint out of the core pages', () => {
    for (const rel of ['financial.html', 'support.html', 'legal.html', '404.html']) {
      const html = read(rel);
      expect(html.toLowerCase(), `${rel} still paints the dark ground`).not.toContain('#0b0f16');
      expect(html, `${rel} paints a gradient`).not.toMatch(/gradient\s*\(/i);
      expect(html, `${rel} lacks the light/dark color-scheme meta`).toContain('<meta name="color-scheme" content="light dark">');
      expect(html, `${rel} still animates a hero entrance`).not.toMatch(/hero-in|gsap|scrolltrigger/i);
      expect(html, `${rel} declares a black dark theme-color`).toContain('<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">');
    }
  });

  it('tells a search engine the 404 is a 404', () => {
    const html = read('404.html');
    expect(html).toMatch(/<meta name="robots" content="noindex"/);
    expect(html).toContain('/#tools');
    expect(html).toMatch(/This page may have been removed\./);
  });

  it('publishes a truthful WebApplication block on the homepage', () => {
    const html = read('index.html');
    const raw = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(raw.length, 'the homepage declares no structured data').toBeGreaterThan(0);
    const blocks = raw.map((m) => {
      expect(m[1], 'the homepage leaks an unescaped tag into its JSON-LD').not.toMatch(/</);
      return JSON.parse(m[1].replace(/\\u003c/g, '<'));
    });
    const app = blocks.find((b) => b['@type'] === 'WebApplication');
    expect(app, 'the homepage is not a WebApplication').toBeTruthy();
    expect(String(app.offers?.price), 'the homepage does not state the real price').toBe('0');
    const text = JSON.stringify(blocks);
    expect(/aggregateRating/i.test(text), 'the homepage invents ratings').toBe(false);
    expect(/"\@type":\s*"Review/i.test(text), 'the homepage invents reviews').toBe(false);
  });
});

describe('the route table', () => {
  const src = readFileSync(join(ROOT, 'scripts', 'build-release.mjs'), 'utf8');
  const table = /const REDIRECTS = \{([\s\S]*?)\n\};/.exec(src);

  it('redirects every retired path, in both spellings, with a 301', () => {
    expect(table, 'no REDIRECTS table in the release builder').not.toBeNull();
    const entries = Object.fromEntries(
      [...table![1].matchAll(/'(\/[^']+)'\s*:\s*'([^']+)'/g)].map((m) => [m[1], m[2]]),
    );
    expect(Object.keys(entries).length, `the table has ${Object.keys(entries).length} keys, not 14`).toBe(14);
    for (const [from, to] of RETIRED) {
      expect(entries[from], `${from} no longer redirects`).toBe(to);
      const bare = from.replace(/\.html$/, '');
      expect(entries[bare], `${bare} (the form Pages lands on after its own 308) no longer redirects`).toBe(to);
    }
    expect(src).toContain('status: 301, headers: { location: REDIRECTS[url.pathname] }');
  });

  it('redirects the www host to the apex origin with a 301', () => {
    expect(src).toContain('url.hostname === "www.prismfilehero.com"');
    expect(src).toContain('location: "https://prismfilehero.com" + url.pathname + url.search');
    expect(src).toContain('status: 301, headers: { location: "https://prismfilehero.com"');
  });

  it('keeps tools.html retired and out of the build', () => {
    expect(existsSync(join(SITE, 'tools.html')), 'site/tools.html still exists').toBe(false);
    expect(src.includes("join(SITE, 'tools.html')"), 'the builder still copies tools.html').toBe(false);
    expect(read('index.html'), 'the homepage still links tools.html').not.toMatch(/href="[^"]*tools\.html/);
    for (const rel of ['financial.html', 'support.html', 'legal.html', '404.html']) {
      expect(read(rel), `${rel} still links tools.html`).not.toMatch(/href="[^"]*tools\.html/);
    }
  });

  it('refuses to invent a page for an unknown path', () => {
    expect(src, 'the router no longer falls through to the asset store').toContain('await env.ASSETS.fetch(request)');
    expect(src, 'the router fabricates a 200 for something that does not exist').not.toMatch(/status:\s*200/);
    const redirects = /'_redirects'\),\s*'([^']*)'/.exec(src);
    expect(redirects, 'the builder stopped writing _redirects').toBeTruthy();
    expect(redirects![1], '_redirects grew a catch-all rule').not.toMatch(/^\s*\*/m);
  });
});
