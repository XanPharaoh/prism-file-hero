/**
 * Batch 10 — SEO metadata + sitemap, verified locally. Confirms every advertised feature
 * page carries a canonical + absolute og:url, and the generated sitemap lists every feature
 * page and core page. Live crawl / Search Console indexing is a separate deploy-time check.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const featuresSrc = readFileSync(resolve(ROOT, 'site/assets/features.data.js'), 'utf8');
const sitemapPath = resolve(ROOT, 'site/sitemap.xml');
const robotsPath = resolve(ROOT, 'site/robots.txt');

const slugs = Array.from(featuresSrc.matchAll(/\{\s*slug:\s*"([^"]+)"/g)).map(m => m[1]);

describe('SEO metadata on generated feature pages', () => {
  it('a sample feature page has an absolute canonical + og:url', () => {
    const html = readFileSync(resolve(ROOT, 'site/features/merge-pdf.html'), 'utf8');
    // extensionless, because Pages answers /features/x.html with a 308 to /features/x — the canonical is
    // the URL the site wants indexed, and the form the sitemap now lists too.
    expect(html).toMatch(/<link rel="canonical" href="https:\/\/prismfilehero\.com\/features\/merge-pdf">/);
    expect(html).toMatch(/property="og:url" content="https:\/\/prismfilehero\.com\/features\/merge-pdf"/);
    expect(html).toMatch(/property="og:image" content="https:\/\//); // absolute, not relative
  });

  it('every advertised slug has a physical feature page', () => {
    const pages = new Set(readdirSync(resolve(ROOT, 'site/features')).filter(f => f.endsWith('.html')));
    const missing = slugs.filter(s => !pages.has(`${s}.html`));
    expect(missing).toEqual([]);
  });
});

describe('sitemap + robots', () => {
  it('sitemap.xml exists, is well-formed XML, and lists every feature + core page', () => {
    expect(existsSync(sitemapPath)).toBe(true);
    const xml = readFileSync(sitemapPath, 'utf8');
    expect(xml).toMatch(/^<\?xml version="1\.0"/);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    // extensionless, the same form every canonical declares, because Pages 308s `X.html` down to `X`
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const s of slugs) expect(locs, `sitemap lost ${s}`).toContain(`https://prismfilehero.com/features/${s}`);
    expect(locs).toContain('https://prismfilehero.com/');
    for (const p of ['financial', 'support', 'legal']) expect(locs).toContain(`https://prismfilehero.com/${p}`);
    expect(locs.some((u) => u.includes('.html')), 'the sitemap lists a redirected form').toBe(false);
    expect(locs.some((u) => u.includes('/tools')), 'the sitemap still lists the retired tools page').toBe(false);
    // balanced <url> tags
    expect((xml.match(/<url>/g) || []).length).toBe((xml.match(/<\/url>/g) || []).length);
  });

  it('regenerating the sitemap changes nothing', () => {
    // <lastmod> used to be stamped with the day the generator ran, so a regeneration on a new day
    // produced a spurious diff to a committed file — a date nobody chose. The generator must be a
    // function of the feature data and PRF_SITE_URL alone.
    const dir = mkdtempSync(join(tmpdir(), 'prism-sitemap-stable-'));
    const res = spawnSync(process.execPath, [resolve(ROOT, 'site/tools/generate-sitemap.mjs')], {
      env: { ...process.env, PRISM_SITE_OUT: dir, PRF_SITE_URL: 'https://prismfilehero.com' },
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
    expect(readFileSync(join(dir, 'sitemap.xml'), 'utf8')).toBe(readFileSync(sitemapPath, 'utf8'));
  });

  it('robots.txt allows all and points at the sitemap', () => {
    const r = readFileSync(robotsPath, 'utf8');
    expect(r).toMatch(/User-agent: \*/);
    expect(r).toMatch(/Allow: \//);
    expect(r).toMatch(/Sitemap: https:\/\/prismfilehero\.com\/sitemap\.xml/);
  });
});
