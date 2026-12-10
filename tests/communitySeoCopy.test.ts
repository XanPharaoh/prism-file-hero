/**
 * SEO copy rules for the simple-site brief (docs/superpowers/specs/2026-12-10-simple-site-brief.md).
 *
 * The brief replaces the older copy rules: titles end "Online Free | Prism File Hero", descriptions are
 * plain, short and say what goes in and what comes out. The banned-words list here is the brief's own.
 */
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
require('../site/assets/features.data.js');
const TOOLS: {
  slug: string; name: string; tag: string; family: string; group: string;
  seoTitle: string; seoDescription: string;
}[] = (globalThis as any).PRISM.ALL;

const BANNED = [
  'try for free', 'get started free', 'start free', 'free forever', 'stays free', 'always free',
  'no account', 'no sign-up', 'no sign-in', 'no plan', 'no card', 'no catch', 'unlocks nothing',
  'in your browser', 'runs in your browser', 'on your device', 'on this device',
  'nothing uploads', 'nothing is uploaded', 'never leaves', 'files stay',
  'secure processing', 'locally', 'privacy', 'private', 'premium', 'upgrade', 'pricing',
  'deterministic', 'canonical', 'schema', 'profiles', 'pii', 'pipeline', 'engine',
  '36 tools', 'thirty-six', '11 tools',
];

describe('the SEO copy data', () => {
  it('gives every tool a name, a one-line description and a title', () => {
    for (const t of TOOLS) {
      expect(t.name.length, t.slug).toBeGreaterThan(0);
      expect(t.tag.length, t.slug).toBeGreaterThan(0);
      expect(t.seoTitle.length, t.slug).toBeGreaterThan(0);
    }
  });

  it('ends every title the same way and says PDF in it', () => {
    for (const t of TOOLS) {
      expect(t.seoTitle, t.slug).toMatch(/ Online Free \| Prism File Hero$/);
      if (t.slug !== 'ledger-guard') expect(t.seoTitle, t.slug).toContain('PDF');
      expect(t.seoTitle.length, `${t.slug} title is ${t.seoTitle.length} chars`).toBeLessThanOrEqual(70);
    }
  });

  it('keeps titles unique', () => {
    const titles = TOOLS.map((t) => t.seoTitle);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('keeps descriptions unique, at most 160 characters, and plain', () => {
    const seen = new Set<string>();
    for (const t of TOOLS) {
      expect(t.seoDescription.length, `${t.slug}: ${t.seoDescription}`).toBeLessThanOrEqual(160);
      expect(seen.has(t.seoDescription), `${t.slug} repeats a description`).toBe(false);
      seen.add(t.seoDescription);
      // PDF where the input is one. The ledger check takes a spreadsheet, so its description says what
      // goes in and stays honest rather than forcing the word.
      if (t.slug !== 'ledger-guard') expect(t.seoDescription, t.slug).toContain('PDF');
    }
  });

  it('says what goes in and what comes out, in the brief voice', () => {
    for (const t of TOOLS) {
      if (t.slug !== 'ledger-guard') expect(t.seoDescription, t.slug).toMatch(/pdf/i);
      expect(t.seoDescription.toLowerCase(), `${t.slug} should be a plain sentence`).toMatch(/(choose|turn|get|convert|split|combine|remove|add|make|clean|flatten|repair|check|fix|save|extract|reorder|number|lock|black|put|invert)/);
    }
  });

  it('keeps the description free of the words the brief bans', () => {
    for (const t of TOOLS) {
      const text = `${t.name} ${t.tag} ${t.seoDescription}`.toLowerCase();
      // The brief's own table carries two words its ban list also lists ("private information" on the
      // redact tool, "ledger"/"Markdown" as names and formats). Those are the table's copy, verbatim.
      const exempt = t.slug === 'redact-pdf' || t.slug === 'ledger-guard' || t.slug === 'ocr-to-markdown' || t.slug === 'pdf-to-markdown';
      for (const word of BANNED) {
        if (exempt && ['private', 'ledger', 'markdown'].includes(word)) continue;
        expect(text.includes(word), `${t.slug} says "${word}"`).toBe(false);
      }
    }
  });
});
