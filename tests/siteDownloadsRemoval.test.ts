import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The download page was the destination of every upgrade CTA while offering installer buttons that
 * pointed at `#` for builds that are not published. Removing it has to mean removing the whole
 * surface, not the file: a stale href in a generated page is invisible until someone clicks it.
 */
const SITE = 'site';
const WALK_EXT = /\.(html|js|mjs|xml|json)$/i;

function files(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) { files(p, acc); continue; }
    if (WALK_EXT.test(entry.name)) acc.push(p);
  }
  return acc;
}

const all = files(SITE);
const hits = all
  .filter((f) => readFileSync(f, 'utf8').includes('download.html'))
  .map((f) => relative(process.cwd(), f));

describe('the download surface is gone, not just deleted', () => {
  it('site/download.html no longer exists', () => {
    expect(existsSync(join(SITE, 'download.html'))).toBe(false);
  });

  it('no file under site/ still links to it', () => {
    expect(hits).toEqual([]);
  });

  it('features.data.js carries no DOWNLOADS config for a page that is gone', () => {
    expect(readFileSync(join(SITE, 'assets', 'features.data.js'), 'utf8')).not.toMatch(/DOWNLOADS/);
  });

  it('the sitemap does not advertise a retired URL', () => {
    expect(readFileSync(join(SITE, 'sitemap.xml'), 'utf8')).not.toContain('download.html');
  });
});

describe('pricing reaches the checkout page instead', () => {
  const pricing = () => readFileSync(join(SITE, 'pricing.html'), 'utf8');

  it('offers Pro and Business through the upgrade page with plan and cycle', () => {
    expect(pricing()).toMatch(/upgrade\.html\?plan=pro&cycle=/);
    expect(pricing()).toMatch(/upgrade\.html\?plan=business&cycle=/);
  });

  it('sends the free plan to the tools, not to an installer', () => {
    expect(pricing()).toMatch(/href="tools\.html"[^>]*>Start free|>Start free</);
    expect(pricing()).not.toMatch(/href="download\.html"/);
  });
});

describe('copy stops promising a build nobody can install', () => {
  it('the account hero does not claim a desktop app and Android app', () => {
    const account = readFileSync(join(SITE, 'account.html'), 'utf8');
    expect(account).not.toMatch(/the desktop app and Android/i);
  });
});
