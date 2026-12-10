/**
 * The homepage under the simple-site brief (docs/superpowers/specs/2026-12-10-simple-site-brief.md).
 *
 * Three things top to bottom: heading, tool grid, footer. Above the grid sit the category filter pills;
 * the grid is one flat list of the 33 general tools in catalogue order, one tile per tool, each with its
 * own icon and its group colour. The three accounting tools are not on the homepage.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'site', 'assets');

const H1 = 'All the PDF tools you need, in one place.';
const SUB = 'Merge, split, compress and convert PDFs in seconds. Free and easy to use.';
const PILLS = ['All', 'Organize', 'Convert', 'Optimize', 'Security', 'Scan to text'];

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
  const clickPill = (label: string) => {
    const btn = q('[data-pill]').find((b) => b.textContent === label) as HTMLButtonElement;
    btn.click();
    return btn;
  };
  return { w, q, tiles, visible, clickPill };
}

describe('the homepage heading and grid', () => {
  it('leads with the brief heading and subheading and nothing else above the grid', () => {
    const { w } = home();
    const h1 = w.document.querySelector('h1');
    expect(h1.textContent.trim()).toBe(H1);
    const sub = w.document.querySelector('main p');
    expect(sub.textContent.trim()).toBe(SUB);
    expect(w.document.querySelector('#tool-search')).toBeNull();
  });

  it('shows exactly the 33 general tools as flat links, in catalogue order', () => {
    const { tiles } = home();
    expect(tiles().length).toBe(33);
    const names = tiles().map((t) => t.querySelector('.home-tile-name')!.textContent);
    expect(names[0]).toBe('Merge PDF');
    expect(names).not.toContain('Bank Statement to Excel');
    for (const t of tiles()) {
      expect(t.getAttribute('href')!.startsWith('/features/')).toBe(true);
      expect(t.getAttribute('href')!.endsWith('.html')).toBe(false);
    }
    // One grid, no chapter headings and no tool counts.
    expect(home().q('.home-chapter, .home-band, .home-count').length).toBe(0);
  });

  it('gives every tile its own icon, tinted by its group', () => {
    const { tiles } = home();
    for (const t of tiles()) {
      expect(t.querySelector('svg'), t.getAttribute('href')!).toBeTruthy();
    }
    const groups = new Set(tiles().map((t) => t.getAttribute('data-group')));
    expect([...groups].sort()).toEqual(['convert', 'ocr', 'optimize', 'organize', 'security']);
  });

  it('puts the five filter pills above the grid, All on by default', () => {
    const { q, visible } = home();
    const pills = q('[data-pill]');
    expect(pills.map((p) => p.textContent)).toEqual(PILLS);
    expect(pills[0].className).toContain('is-on');
    expect(visible().length).toBe(33);
  });

  it('filters the grid with no page load', () => {
    const { w, clickPill, visible } = home();
    clickPill('Optimize');
    expect(visible().length).toBe(6);
    expect(visible().every((t) => t.getAttribute('data-group') === 'optimize')).toBe(true);
    clickPill('All');
    expect(visible().length).toBe(33);
  });

  it('removes the blocks the brief removes', () => {
    const { w } = home();
    const text = w.document.querySelector('main')!.textContent!;
    for (const gone of ['Free, and it stays free', 'Built by people who use it', 'Bank statements', '36 tools', 'Thirty-six']) {
      expect(text.includes(gone), `homepage still says "${gone}"`).toBe(false);
    }
  });
});
