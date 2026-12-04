/**
 * Plan C Task C4 — the homepage is the whole catalogue.
 *
 * The spec's experience contract (docs/superpowers/specs/2026-12-03-community-edition-design.md,
 * "Homepage order") says: compact navigation, a short task-led hero with search, all 33 general tool
 * tiles grouped by Organize/Convert/Optimize/Security/OCR, a distinct three-tile financial band, a short
 * free/community statement, then the footer. The tiles are rendered from `PRISM.ALL` by
 * `mountHomeCatalogue()` in site.js, so the page cannot advertise a tool the data does not list.
 *
 * These tests boot the real index.html with the real features.data.js and the real site.js in jsdom and
 * then ask what a visitor can see and do. Nothing here reads a second list of tools.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'site', 'assets');

const GROUPS = ['Organize', 'Convert', 'Optimize', 'Security', 'OCR'];

/** The shipped homepage, with the two shared scripts run inside it. */
function home() {
  const html = readFileSync(join(ROOT, 'site', 'index.html'), 'utf8').replace(/<script\b[^>]*><\/script>|<script\b[^>]*src="[^"]*"[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'https://prismfilehero.com/', runScripts: 'outside-only' });
  const w = dom.window as any;
  w.matchMedia = (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.eval(readFileSync(join(ASSETS, 'features.data.js'), 'utf8'));
  w.eval(readFileSync(join(ASSETS, 'site.js'), 'utf8'));
  const q = (sel: string) => [...(w.document.querySelectorAll(sel) as HTMLElement[])];
  const hidden = (node: HTMLElement) => {
    for (let n: HTMLElement | null = node; n; n = n.parentElement) if (n.hasAttribute('hidden')) return true;
    return false;
  };
  const tiles = () => q('[data-tile]');
  const visible = () => tiles().filter((t) => !hidden(t));
  const search = (query: string) => {
    const input = w.document.querySelector('#tool-search') as HTMLInputElement;
    input.value = query;
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
    return input;
  };
  return {
    w,
    q,
    tiles,
    visible,
    search,
    text: () => w.document.body.textContent.replace(/\s+/g, ' '),
    hrefs: (list: HTMLElement[]) => list.map((t) => t.querySelector('a')?.getAttribute('href') ?? t.getAttribute('href') ?? ''),
    groupHeading: (label: string) =>
      q('h2').find((h) => (h.textContent || '').trim().startsWith(label)) as HTMLElement | undefined,
    emptyMessage: () => w.document.querySelector('#home-empty') as HTMLElement | null,
    close: () => w.close(),
  };
}

describe('the homepage catalogue', () => {
  it('shows all 36 tools as links, extensionless', () => {
    const h = home();
    const links = h.visible();
    expect(links.length, 'the homepage must expose every tool in PRISM.ALL').toBe(36);
    expect(h.hrefs(links)).toEqual(
      h.w.PRISM.ALL.map((t: { slug: string }) => `/features/${t.slug}`),
    );
    h.close();
  });

  it('orders the chapters the contract lists, with the financial band last', () => {
    const h = home();
    const headings = h.q('h2').map((x) => (x.textContent || '').trim());
    const wanted = [...GROUPS, 'Bank statements and ledgers'];
    const positions = wanted.map((label) => headings.findIndex((text) => text.startsWith(label)));
    expect(positions.every((p) => p >= 0), `missing chapters: ${JSON.stringify(headings)}`).toBe(true);
    expect(positions, 'chapters appear out of contract order').toEqual([...positions].sort((a, b) => a - b));
    const financial = h.q('[data-group="financial"] a');
    expect(financial.length).toBe(3);
    h.close();
  });

  it('puts PDF to Excel under Convert', () => {
    const h = home();
    const chapter = h.q('[data-group="convert"]')[0]?.closest('section');
    expect(chapter, 'no Convert chapter').toBeTruthy();
    const names = [...(chapter?.querySelectorAll('[data-tile]') ?? [])].map((t) => (t.textContent || '').trim());
    expect(names.some((n) => n.startsWith('PDF to Excel'))).toBe(true);
    h.close();
  });

  it('keeps every visible tile honest about the query', () => {
    const h = home();
    h.search('excel');
    const shown = h.visible();
    expect(h.hrefs(shown)).toContain('/features/pdf-to-excel');
    for (const tile of shown) {
      const haystack = (tile.textContent || '').toLowerCase();
      expect(haystack, `"${haystack}" is not about excel`).toContain('excel');
    }
    h.search('');
    expect(h.visible().length, 'clearing the search must bring all 36 back').toBe(36);
    h.close();
  });

  it('says so, in words, when nothing matches', () => {
    const h = home();
    h.search('zzzz');
    expect(h.visible().length).toBe(0);
    const msg = h.emptyMessage();
    expect(msg, 'the empty sentence has no home').toBeTruthy();
    expect(msg?.hasAttribute('hidden'), 'the empty sentence stayed hidden').toBe(false);
    expect(msg?.textContent).toBe('No tool matches “zzzz”.');
    h.close();
  });

  it('treats a query as text, never as markup', () => {
    const h = home();
    const before = h.q('img').length;
    h.search('<img src=x onerror=alert(1)>');
    expect(h.q('img').length, 'a search query created an element').toBe(before);
    expect(h.emptyMessage()?.textContent).toBe('No tool matches “<img src=x onerror=alert(1)>”.');
    // the homepage does ship one script block: its own WebApplication JSON-LD. Only executable ones count here.
    const executable = h.q('script').filter((n) => !['application/ld+json', 'application/json'].includes(n.getAttribute('type') || ''));
    expect(executable.length, 'the page grew an executable script from the query').toBe(0);
    h.close();
  });

  it('carries the anchors the rest of the site points at', () => {
    const h = home();
    expect(h.q('#tools').length, 'the nav points at #tools').toBe(1);
    expect(h.q('#free').length, 'the retired billing pages redirect to #free').toBe(1);
    h.close();
  });

  it('has no demo window, no file input, no premium, and no AI claim', () => {
    const h = home();
    for (const id of ['#demo-window', '#pdf-input', '#drop-zone', '#job-grid']) {
      expect(h.q(id).length, `${id} is still on the homepage`).toBe(0);
    }
    for (const phrase of ['Premium', 'Explore all tools', 'Pricing', 'Upgrade', 'Sign in']) {
      expect(h.text(), `the homepage still says "${phrase}"`).not.toContain(phrase);
    }
    expect(h.text(), 'the homepage claims an AI feature').not.toMatch(/\bAI\b/);
    expect(h.q('a[href*="pricing"], a[href*="upgrade"], a[href*="account"]').length).toBe(0);
    h.close();
  });

  it('leads with the approved H1 and a labelled search', () => {
    const h = home();
    const h1 = h.q('h1');
    expect(h1.length).toBe(1);
    expect(h1[0].textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Every PDF tool you need. Free, in your browser.',
    );
    const input = h.q('#tool-search')[0] as HTMLInputElement;
    expect(input, 'the hero has no search box').toBeTruthy();
    expect(input.getAttribute('aria-label')).toBe('Search PDF tools');
    expect(input.getAttribute('type')).toBe('search');
    h.close();
  });

  it('paints each tile with its own group, without a remote image', () => {
    const h = home();
    for (const group of ['organize', 'convert', 'optimize', 'security', 'ocr', 'financial']) {
      const tiles = h.q(`[data-group="${group}"] [data-tile]`);
      expect(tiles.length, `no tiles carry the ${group} tint`).toBeGreaterThan(0);
      for (const tile of tiles) {
        expect(tile.getAttribute('data-group'), `${group} tile lost its group`).toBe(group);
        expect(tile.querySelector('svg'), `${group} tile has no inline icon`).toBeTruthy();
      }
    }
    expect(h.q('img').length, 'the homepage loads a remote image').toBe(0);
    h.close();
  });
});
