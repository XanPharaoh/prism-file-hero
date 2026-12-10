/**
 * The generated feature pages must be exactly what the generator writes — a byte-compare, not a
 * reading of intent.
 *
 * The failure this exists to prevent is the one the C2 gate correction was about: `site/features/*.html`
 * are committed build output, and nothing checked they matched the generator that produced them, so
 * 42 pages quietly kept the pre-C2 `?v=` asset fingerprints and a returning visitor's cache could keep
 * serving stale engines. The pages can drift in two ways — someone hand-edits one (the reason AGENTS.md
 * forbids it) or the generator/data/assets move and nobody regenerates — and this catches both,
 * against a fresh run into a temporary directory, so the committed tree is never touched by the test.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GENERATOR = join(ROOT, 'site', 'tools', 'generate-features.mjs');
const COMMITTED = join(ROOT, 'site', 'features');

const OUT = mkdtempSync(join(tmpdir(), 'prism-feature-pages-'));
// The generator reads PRF_SITE_URL to point a staging preview at another origin. A byte-compare against
// the committed pages only means anything when the child writes the origin the committed pages were
// written with, so whatever this shell happens to export is dropped rather than inherited.
const childEnv = { ...process.env, PRISM_FEATURE_OUT: OUT };
delete childEnv.PRF_SITE_URL;
execFileSync('node', [GENERATOR], {
  env: childEnv,
  stdio: 'pipe',
  timeout: 60_000,
});

afterAll(() => rmSync(OUT, { recursive: true, force: true }));

const pages = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.html')).sort();

describe('the committed feature pages are exactly what the generator writes', () => {
  const generated = pages(OUT);
  const committed = pages(COMMITTED);

  it('writes one page per tool, and no stale page survives in either place', () => {
    expect(generated.length, 'the generator produced no pages').toBeGreaterThanOrEqual(36);
    expect(committed, 'site/features/ does not hold exactly the current catalogue').toEqual(generated);
  });

  it('byte-compares every committed page with its fresh regeneration', () => {
    const drift: string[] = [];
    for (const name of generated) {
      if (!readFileSync(join(OUT, name)).equals(readFileSync(join(COMMITTED, name)))) drift.push(name);
    }
    expect(
      drift,
      'site/features/ drifted from site/tools/generate-features.mjs — run `node site/tools/generate-features.mjs` and commit the pages',
    ).toEqual([]);
  });
});
