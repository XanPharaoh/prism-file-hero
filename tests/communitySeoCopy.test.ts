/**
 * Plan C Task C5 — the copy that has to be true before it can rank.
 *
 * Search intent for these pages is "do <job> to a PDF, free, in the browser", so `seoTitle` and
 * `seoDescription` live next to the tool they describe in `site/assets/features.data.js` — one file, one
 * place to check, and the generator in C6 reads them from there instead of inventing them per page.
 *
 * Every rule here comes from the plan's C5 section and the spec's SEO contract: unique, honest, length-banded,
 * PDF-intent present, and no superlatives, ratings, or capability the product does not ship.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = readFileSync(join(ROOT, 'site', 'assets', 'features.data.js'), 'utf8');

const PRISM: { ALL: Array<{ slug: string; name: string; group: string; seoTitle?: string; seoDescription?: string }> } = (() => {
  const scope: any = {};
  new Function('window', DATA)(scope);
  return scope.PRISM;
})();

const TITLE_SUFFIX = ' Free Online | Prism File Hero';
const BANNED: Array<[RegExp, string]> = [
  [/\bbest\b/i, 'a superlative'],
  [/\btop[- ]?(rated|tools|free)\b/i, 'a ranking'],
  [/#1\b/, 'a "#1" claim'],
  [/\bAI\b/, 'an AI claim'],
  [/\bartificial intelligence\b/i, 'an AI claim'],
  [/unlimited/i, 'an "unlimited" claim'],
  [/\brating[s]?\b/i, 'a rating'],
  [/\breview[s]?\b/i, 'a review'],
  [/\bguarantee[ds]?\b/i, 'a guarantee'],
  [/\bworld[- ]class\b/i, 'a boast'],
];

const entries = PRISM.ALL;
const bySlug = (slug: string) => entries.find((t) => t.slug === slug)!;

describe('the SEO copy data', () => {
  it('gives every tool a title and a description', () => {
    expect(entries.length).toBe(36);
    for (const t of entries) {
      expect(typeof t.seoTitle, `${t.slug} has no seoTitle`).toBe('string');
      expect(typeof t.seoDescription, `${t.slug} has no seoDescription`).toBe('string');
    }
  });

  it('keeps titles unique, at most 65 characters, and ends them the same way', () => {
    const titles = entries.map((t) => t.seoTitle!);
    expect(new Set(titles).size, 'two tools share a title').toBe(36);
    for (const t of entries) {
      expect(t.seoTitle!.length, `${t.slug} title is ${t.seoTitle!.length} chars`).toBeLessThanOrEqual(65);
      expect(t.seoTitle!.endsWith(TITLE_SUFFIX), `${t.slug} title drifts off the pattern`).toBe(true);
      expect(t.seoTitle!.startsWith(`${t.name} `), `${t.slug} title must open with the shipped name`).toBe(true);
    }
  });

  it('adds the word PDF to a name that does not carry it', () => {
    for (const t of entries) {
      if (/pdf/i.test(t.name)) continue;
      expect(/\bPDF\b/.test(t.seoTitle!), `${t.slug}: "${t.seoTitle}" never says PDF`).toBe(true);
    }
  });

  it('says PDF intent in the title or the description, never nowhere', () => {
    for (const t of entries) {
      const combined = `${t.seoTitle} ${t.seoDescription}`;
      expect(/pdf/i.test(combined), `${t.slug} hides its PDF intent`).toBe(true);
    }
  });

  it('keeps descriptions unique and between 120 and 165 characters', () => {
    const descriptions = entries.map((t) => t.seoDescription!);
    expect(new Set(descriptions).size, 'two tools share a description').toBe(36);
    for (const t of entries) {
      const length = t.seoDescription!.length;
      expect(length, `${t.slug} description is ${length} chars`).toBeGreaterThanOrEqual(120);
      expect(length, `${t.slug} description is ${length} chars`).toBeLessThanOrEqual(165);
    }
  });

  it('says free in every description', () => {
    for (const t of entries) {
      expect(/\bfree\b/i.test(t.seoDescription!), `${t.slug} description never says free`).toBe(true);
    }
  });

  it('carries no superlative, ranking, AI claim, or invented metric', () => {
    for (const t of entries) {
      const text = `${t.seoTitle} ${t.seoDescription}`;
      for (const [pattern, why] of BANNED) {
        expect(pattern.test(text), `${t.slug} sells with ${why}: "${text}"`).toBe(false);
      }
    }
  });

  it('keeps the spreadsheet pair apart', () => {
    const excel = bySlug('pdf-to-excel');
    expect(/xlsx/i.test(excel.seoDescription!), 'pdf-to-excel must name the XLSX output').toBe(true);
    expect(/bank/i.test(excel.seoDescription!), 'pdf-to-excel is not the bank engine').toBe(false);
    const bank = bySlug('bank-statement-to-xlsx');
    expect(/bank statement/i.test(bank.seoDescription!), 'the bank tool should say bank statements').toBe(true);
  });

  it('describes what the tool does, not a category', () => {
    // a description that only restates the name and the suffix will pass the length rules and still be useless
    for (const t of entries) {
      const words = new Set(
        t.seoDescription!
          .toLowerCase()
          .replace(/[^a-z0-9 ]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length > 3 && !['free', 'your', 'with', 'from', 'this', 'into', 'than', 'tool', 'file', 'files'].includes(w)),
      );
      expect(words.size, `${t.slug} description is boilerplate: "${t.seoDescription}"`).toBeGreaterThanOrEqual(12);
    }
  });
});
