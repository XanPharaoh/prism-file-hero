import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GENERATOR = join(ROOT, 'site', 'tools', 'generate-guides.mjs');
const COMMITTED = join(ROOT, 'site', 'guides');
const GUIDES: Array<{ slug: string; name: string }> = (() => {
  const scope: any = {};
  new Function('window', readFileSync(join(ROOT, 'site/assets/guides.data.js'), 'utf8'))(scope);
  return scope.PRISM_GUIDES;
})();

const OUT = mkdtempSync(join(tmpdir(), 'prism-guide-pages-'));
const env = { ...process.env, PRISM_GUIDE_OUT: OUT };
delete env.PRF_SITE_URL;
execFileSync('node', [GENERATOR], { env, stdio: 'pipe', timeout: 60_000 });
afterAll(() => rmSync(OUT, { recursive: true, force: true }));

describe('the bank guide pages', () => {
  it('has one page per guide and matches the generator', () => {
    const committed = readdirSync(COMMITTED).filter((f) => f.endsWith('.html')).sort();
    const generated = readdirSync(OUT).filter((f) => f.endsWith('.html')).sort();
    expect(committed).toEqual(GUIDES.map((g) => `${g.slug}.html`).sort());
    expect(generated).toEqual(committed);
    for (const name of committed) {
      expect(readFileSync(join(COMMITTED, name), 'utf8'), `${name} drifted from the generator`)
        .toBe(readFileSync(join(OUT, name), 'utf8'));
    }
  });

  it('gives every guide a canonical URL, tool mount and internal links', () => {
    for (const guide of GUIDES) {
      const html = readFileSync(join(COMMITTED, `${guide.slug}.html`), 'utf8');
      expect(html).toContain(`<link rel="canonical" href="https://prismfilehero.com/guides/${guide.slug}">`);
      expect(html).toContain(`property="og:url" content="https://prismfilehero.com/guides/${guide.slug}"`);
      expect(html).toContain(`<h1`);
      expect(html).toContain(guide.name);
      expect(html).toContain('data-tool="bank-statement-to-xlsx"');
      expect(html).toContain('href="/features/ledger-guard"');
      expect(html).toContain('href="/features/bank-statement-to-xlsx"');
    }
  });

  it('gives the FNB and ABSA guides article and FAQ depth', () => {
    for (const slug of ['fnb-statement-to-excel', 'absa-statement-to-excel']) {
      const html = readFileSync(join(COMMITTED, `${slug}.html`), 'utf8');
      expect(html, `${slug} lost its FAQ`).toContain('Frequently asked');
      expect((html.match(/<h2\b/g) || []).length, `${slug} has no article headings`).toBeGreaterThanOrEqual(4);
    }
  });
});
