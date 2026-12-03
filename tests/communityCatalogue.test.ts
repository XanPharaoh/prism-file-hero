/**
 * Plan A / Task A5 — the public catalogue.
 *
 * `site/assets/features.data.js` is the only list the site is allowed to advertise from, and after the
 * community pivot every entry in it must be something the browser actually does, locally. This file is
 * the gate on that claim: 36 tools, 6 groups, no cloud AI left in the list, and a real runner in
 * `site/assets/tool.js` behind every slug advertised here.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataSrc = readFileSync(resolve(ROOT, 'site/assets/features.data.js'), 'utf8');
const toolSrc = readFileSync(resolve(ROOT, 'site/assets/tool.js'), 'utf8');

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

const REMOVED = [
  'compare-pdf',
  'grammar-and-spell-check',
  'pdf-qa-assistant',
  'pdf-summary',
  'vat-ready-workbooks',
  'per-client-rules-engine',
  'industry-templates',
];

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
    expect(entry.tag).toBe('Turn text-based PDF tables into an editable Excel workbook.');
    expect(`${entry.tag} ${entry.lede} ${entry.how.join(' ')}`).toContain('XLSX');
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
