/**
 * Plan A / Tasks A5-A6 — the public catalogue.
 *
 * `site/assets/features.data.js` is the only list the site is allowed to advertise from, and after the
 * community pivot every entry in it must be something the browser actually does, locally. This file is
 * the gate on that claim: 36 tools, 6 groups, no cloud AI left in the list, and a real runner in
 * `site/assets/tool.js` behind every slug advertised here.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { TOOL_CATALOG } from '../shared/catalog/toolCatalog';
import { RETIRED_FEATURE_SLUGS as REMOVED } from '../scripts/retired-feature-slugs.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataSrc = readFileSync(resolve(ROOT, 'site/assets/features.data.js'), 'utf8');
const toolSrc = readFileSync(resolve(ROOT, 'site/assets/tool.js'), 'utf8');
const siteSrc = readFileSync(resolve(ROOT, 'site/assets/site.js'), 'utf8');

type Entry = {
  slug: string;
  name: string;
  family: string;
  group?: string;
  tag: string;
  lede: string;
  how: string[];
  runs: string[];
  related: string[];
};

// The data file is a classic script that hands its lists to whichever global it is given.
function catalogue(): Entry[] {
  const sandbox: any = {};
  new Function('window', dataSrc)(sandbox);
  return sandbox.PRISM.ALL as Entry[];
}
function guideSlugs(): string[] {
  const scope: any = {};
  new Function('window', readFileSync(resolve(ROOT, 'site/assets/guides.data.js'), 'utf8'))(scope);
  return (scope.PRISM_GUIDES as Array<{ slug: string }>).map((g) => g.slug);
}

// The seven pruned slugs come from `scripts/retired-feature-slugs.mjs`, the one list both this gate and
// the artifact's 404 probes read.

const GROUPS = ['organize', 'convert', 'optimize', 'security', 'ocr', 'financial'];
const COUNTS: Record<string, number> = { organize: 11, convert: 7, optimize: 6, security: 7, ocr: 2, financial: 3 };

const runnerKeys = new Set(Array.from(toolSrc.matchAll(/^\s{4}"([a-z0-9-]+)":\s*\{/gm), (m) => m[1]));

/** Every string anywhere in an entry, for the copy gate. */
function strings(entry: Entry): string[] {
  const out: string[] = [];
  JSON.stringify(entry, (_k, v) => {
    if (typeof v === 'string') out.push(v);
    return v;
  });
  return out;
}

describe('the 36-tool community catalogue', () => {
  it('has exactly 36 unique slugs', () => {
    const slugs = catalogue().map((t) => t.slug);
    expect(slugs).toHaveLength(36);
    expect(new Set(slugs).size).toBe(36);
  });

  it('removed slugs are absent', () => {
    const slugs = catalogue().map((t) => t.slug);
    expect(slugs.filter((s) => REMOVED.includes(s))).toEqual([]);
  });

  it('every related slug exists', () => {
    const slugs = new Set(catalogue().map((t) => t.slug));
    const dangling = catalogue()
      .filter((t) => (t.related || []).some((r) => !slugs.has(r)))
      .map((t) => `${t.slug}->${(t.related || []).filter((r) => !slugs.has(r)).join(',')}`);
    expect(dangling).toEqual([]);
  });

  it('every entry has a group, with the catalogue counts', () => {
    const entries = catalogue();
    expect(entries.filter((t) => !GROUPS.includes(t.group || '')).map((t) => `${t.slug}:${t.group}`)).toEqual([]);
    const byGroup: Record<string, number> = {};
    entries.forEach((t) => {
      byGroup[t.group as string] = (byGroup[t.group as string] || 0) + 1;
    });
    expect(byGroup).toEqual(COUNTS);
  });

  it('pdf-to-excel is generic', () => {
    const entry = catalogue().find((t) => t.slug === 'pdf-to-excel') as Entry;
    expect(entry.name).toBe('PDF to Excel');
    expect(entry.tag).toBe('Turn PDF tables into an Excel spreadsheet.');
    const banky = strings(entry).filter((s) => /bank|reconcil/i.test(s));
    expect(banky).toEqual([]);
  });

  it('every entry runs in the browser', () => {
    const offenders = catalogue().filter((t) => !(t.runs || []).every((r) => r === 'browser')).map((t) => `${t.slug}:${(t.runs || []).join(',')}`);
    expect(offenders).toEqual([]);
    catalogue().forEach((t) => expect(t.runs).toEqual(['browser']));
  });

  it('every slug has a runner in tool.js', () => {
    expect(catalogue().filter((t) => !runnerKeys.has(t.slug)).map((t) => t.slug)).toEqual([]);
  });

  it('no AI/Pro/pricing words in any string field', () => {
    const banned = /\bAI\b|Pro\b|pricing|premium|upgrade/i;
    const hits = catalogue().flatMap((t) => strings(t).filter((s) => banned.test(s)).map((s) => `${t.slug}: ${s}`));
    expect(hits).toEqual([]);
  });
});

/**
 * Task A6 — the catalogue has exactly one source. `features.data.js` names the tools; `site.js` renders
 * whatever it finds there, the generator writes one page per slug and deletes the page of any slug that
 * is gone, and `shared/catalog/toolCatalog.ts` holds one row per public slug with no cloud-AI execution
 * left in it. Each of these replaces a list that used to be kept by hand in a second place.
 */
function runGenerator(outDir: string, extra: Record<string, string> = {}) {
  return spawnSync(process.execPath, [resolve(ROOT, 'site/tools/generate-features.mjs')], {
    encoding: 'utf8',
    env: { ...process.env, PRISM_FEATURE_OUT: outDir, ...extra },
  });
}

/**
 * The pages that advertise the product have to agree with the catalogue they link to. A 37-tool sweep
 * left the older number in `<title>`/`<meta>` tags that no data-file scan reads, and three sentences
 * about cloud AI survived on the homepage after the AI routes were deleted.
 *
 * Plan B Task B2 took `legal.html` out of the exclusion: its privacy wording still described accounts,
 * subscriptions, Clerk and plan enforcement, none of which the site ships any more. A page another
 * plan's gate steps around is a page nobody checks, so the copy was rewritten to pass this scan instead.
 */
describe('the marketing pages match the catalogue', () => {
  const pages = readdirSync(join(ROOT, 'site'))
    .filter((f) => f.endsWith('.html'))
    .sort();
  // The webmanifest is the sentence an installed PWA shows, so it states the count too.
  const sources = [...pages, 'assets/site.webmanifest'].map((f) => ({
    f,
    text: readFileSync(join(ROOT, 'site', f), 'utf8'),
  }));

  it('scans every shipping page', () => {
    expect(pages).toEqual([
      '404.html', 'donate.html', 'financial.html', 'index.html', 'legal.html', 'support.html',
    ]);
  });

  it('states the catalogue count everywhere a count appears', () => {
    const size = catalogue().length;
    const stale = sources.flatMap(({ f, text }) =>
      [...text.matchAll(/(\d{1,3})\s+(?:document\s+)?tools\b/gi)]
        .filter((m) => Number(m[1]) !== size)
        .map((m) => `${f}: "${m[0]}"`),
    );
    expect(stale).toEqual([]);
  });

  it('states the count in words as thirty-six, never an older number', () => {
    const hits = sources.flatMap(({ f, text }) =>
      [...text.matchAll(/\b(?:twenty|thirty|forty)[- ]?(?:one|two|three|four|five|six|seven|eight|nine|ty)\b/gi)]
        .filter((m) => !/^thirty[- ]six$/i.test(m[0]))
        .map((m) => `${f}: "${m[0]}"`),
    );
    expect(hits).toEqual([]);
  });

  it('promises no AI capability on any page', () => {
    const hits = sources.flatMap(({ f, text }) => [...text.matchAll(/\bAI\b/g)].map(() => `${f}: AI`));
    expect(hits).toEqual([]);
  });
});

describe('one catalogue, generated pages, shared parity', () => {
  it('generator writes one page per slug and deletes the page of a slug that is gone', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prism-features-'));
    writeFileSync(join(dir, 'pdf-summary.html'), '<!DOCTYPE html><html><body>a page for a removed tool</body></html>');
    const res = runGenerator(dir);
    try {
      expect(res.status, res.stderr.slice(0, 500)).toBe(0);
      expect(existsSync(join(dir, 'pdf-summary.html'))).toBe(false);
      expect(readdirSync(dir).filter((f) => f.endsWith('.html')).sort())
        .toEqual(catalogue().map((t) => `${t.slug}.html`).sort());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('generator fails on a missing related slug', () => {
    const out = mkdtempSync(join(tmpdir(), 'prism-features-'));
    const data = mkdtempSync(join(tmpdir(), 'prism-data-'));
    const dataFile = join(data, 'features.data.js');
    // A synthetic catalogue with one dangling related slug: the generator must refuse to write pages
    // whose cross-links would 404. The shipping data carries no related lists any more.
    writeFileSync(dataFile, 'globalThis.PRISM = { ALL: [{ slug: "a", name: "A", family: "Organize", group: "organize", tag: "t", seoTitle: "A PDF Online Free | Prism File Hero", seoDescription: "d", related: ["nope"] }], bySlug: function () {} };');
    const res = runGenerator(out, { PRISM_FEATURE_DATA: dataFile });
    try {
      expect(res.status).not.toBe(0);
      expect(res.stderr).toContain('nope');
    } finally {
      rmSync(out, { recursive: true, force: true });
      rmSync(data, { recursive: true, force: true });
    }
  });

  it('generated tool pages carry no paywall or AI copy in their body', () => {
    const out = mkdtempSync(join(tmpdir(), 'prism-features-'));
    const res = runGenerator(out);
    try {
      expect(res.status, res.stderr.slice(0, 500)).toBe(0);
      const pages = readdirSync(out).filter((f) => f.endsWith('.html'));
      expect(pages.length).toBe(36);
      const soft = /sign in|upgrade|consent|premium|pricing/i;
      const hard = /\bAI\b|\bPro\b/;
      const hits = pages.flatMap((f) => {
        const html = readFileSync(join(out, f), 'utf8');
        const body = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
        const found = [...new Set(body.match(new RegExp(soft.source, 'gi')) || [])];
        const exact = [...new Set(body.match(new RegExp(hard.source, 'g')) || [])];
        return [...found, ...exact].map((m) => `${f}: ${m}`);
      });
      expect(hits).toEqual([]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it('keeps one tool list: site.js holds no copy of the catalogue', () => {
    // tools.html was deleted in C7 and the homepage renders from PRISM.ALL, so site.js has no grid of its
    // own any more. These guards are what keeps it that way: a second list is a list nobody checks.
    expect(siteSrc).not.toMatch(/var TOOLS = \[/);
    expect(siteSrc).not.toMatch(/var FINANCIAL = \[/);
    // An icon per tool is keyed by slug; what must not appear is a second copy of the catalogue's copy.
    expect(siteSrc).not.toMatch(/seoTitle|seoDescription|tag:\s*["']/);
    expect(siteSrc).toContain('window.PRISM && window.PRISM.ALL');
    expect(siteSrc).toContain('function mountHomeCatalogue');
  });

  it('TOOL_CATALOG holds one row per public slug and no web-ai execution', () => {
    expect(TOOL_CATALOG.map((t) => t.siteSlug).sort()).toEqual(catalogue().map((t) => t.slug).sort());
    expect(TOOL_CATALOG.filter((t) => t.exec.includes('web-ai')).map((t) => t.id)).toEqual([]);
  });

  it('sitemap lists the 36 feature pages and the three marketing pages, nothing else', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prism-sitemap-'));
    const res = spawnSync(process.execPath, [resolve(ROOT, 'site/tools/generate-sitemap.mjs')], {
      encoding: 'utf8',
      env: { ...process.env, PRISM_SITE_OUT: dir },
    });
    try {
      expect(res.status, res.stderr.slice(0, 500)).toBe(0);
      const xml = readFileSync(join(dir, 'sitemap.xml'), 'utf8');
      const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
      expect(urls.length).toBe(46);
      expect(urls.filter((u) => u.includes('/features/')).sort())
        .toEqual(catalogue().map((t) => `https://prismfilehero.com/features/${t.slug}`).sort());
      expect(urls.filter((u) => u.includes('/guides/')).sort())
        .toEqual(guideSlugs().map((s) => `https://prismfilehero.com/guides/${s}`).sort());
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
