import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('vendored Clerk browser bundle', () => {
  it('matches the reviewed version, size, and SHA-256 lock', () => {
    const lock = JSON.parse(readFileSync('site/assets/vendor/clerk.lock.json', 'utf8'));
    const bytes = readFileSync('site/assets/vendor/clerk.browser.js');
    expect(lock.version).toBe('5.128.3');
    expect(bytes.length).toBe(lock.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(lock.sha256);
  });
});
