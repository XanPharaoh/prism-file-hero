import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = 'site/assets/vendor';
const lock = JSON.parse(readFileSync(`${dir}/clerk.lock.json`, 'utf8'));
const bundle = readFileSync(`${dir}/clerk.browser.js`);
const chunkPattern = /_clerk\.browser_[0-9a-f]+_[0-9.]+\.[a-z0-9]+$/;

describe('vendored Clerk browser bundle', () => {
  it('matches the reviewed version, size, and SHA-256 lock', () => {
    expect(lock.version).toBe('5.128.3');
    expect(bundle.length).toBe(lock.bytes);
    expect(createHash('sha256').update(bundle).digest('hex')).toBe(lock.sha256);
  });

  it('carries every lazy chunk the bundle can request, matching the lock', () => {
    // The bundle derives chunk names at runtime: `${name}_clerk.browser_${buildHash}_${version}.js`.
    // A missing chunk is exactly what broke sign-in in production on 2026-12-01: the UI never mounted.
    const chunkNames = Object.keys(lock.chunks ?? {});
    expect(chunkNames.length).toBeGreaterThan(0);
    const missing: string[] = [];
    const drifted: string[] = [];
    for (const name of chunkNames) {
      let bytes: Buffer;
      try {
        bytes = readFileSync(`${dir}/${name}`);
      } catch {
        missing.push(name);
        continue;
      }
      const digest = createHash('sha256').update(bytes).digest('hex');
      if (digest !== lock.chunks[name].sha256 || bytes.length !== lock.chunks[name].bytes) drifted.push(name);
    }
    expect(missing).toEqual([]);
    expect(drifted).toEqual([]);
  });

  it('keeps the chunk set identical to the lock, with no strays', () => {
    const onDisk = readdirSync(dir).filter((name) => chunkPattern.test(name)).sort();
    expect(onDisk).toEqual(Object.keys(lock.chunks ?? {}).sort());
  });

  it('pins the build hash and version the chunk names must carry', () => {
    const hash = /i\.h=\(\)=>"([0-9a-f]{16})"/.exec(bundle.toString('utf8'));
    expect(hash, 'the bundle no longer exposes its build hash; the chunk naming assumption must be re-verified').toBeTruthy();
    const suffix = `_clerk.browser_${hash![1].slice(0, 6)}_${lock.version}.js`;
    for (const name of Object.keys(lock.chunks ?? {})) expect(name.endsWith(suffix), name).toBe(true);
  });
});