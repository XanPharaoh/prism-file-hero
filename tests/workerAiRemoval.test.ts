import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import worker from '../worker/src/index';

const ROOT = resolve(__dirname, '..');

// Case-insensitive. The plan names the first eight; the provider hostnames and the kill-switch var
// are the same chain under different names, so a leftover reference to any of them is the same ghost.
const FORBIDDEN = [
  '/api/ai',
  'gemini',
  'openai',
  'openrouter',
  'anthropic',
  'hf_',
  'model_chain',
  'omniroute',
  'nvidia',
  'groq',
  'mistral',
  'ai_proxy',
];

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  });
}

function mentions(file: string): string[] {
  const text = readFileSync(file, 'utf8').toLowerCase();
  return FORBIDDEN.filter((needle) => text.includes(needle)).map((needle) => `${relative(ROOT, file)}: ${needle}`);
}

function dispatch(path: string, headers: Record<string, string> = {}) {
  return worker.fetch(new Request(`http://prism.test${path}`, { method: 'POST', headers, body: '{}' }), {} as any);
}

describe('the Worker has no cloud AI provider chain', () => {
  it('names no provider, gateway, or AI route anywhere in its source', () => {
    expect(filesUnder(join(ROOT, 'worker/src')).flatMap(mentions)).toEqual([]);
  });

  it('declares no AI variable or secret in any wrangler environment', () => {
    expect(mentions(join(ROOT, 'worker/wrangler.toml'))).toEqual([]);
  });

  it('leaves no caller for the retired route in the site scripts', () => {
    const files = ['site/assets/tool.js', 'site/assets/features.data.js', 'shared/catalog/toolCatalog.ts'];
    expect(files.map((p) => mentions(join(ROOT, p))).flat()).toEqual([]);
  });

  // The CSP is written into the artifact by the release builder, not by the Worker, so a provider host
  // left there is a ghost the Worker scan above cannot see.
  it('keeps every retired provider out of the release CSP', () => {
    expect(mentions(join(ROOT, 'scripts/build-release.mjs'))).toEqual([]);
  });

  it('answers 404 for a POST to the retired AI route', async () => {
    expect((await dispatch('/api/ai')).status).toBe(404);
  });

  it('answers 404 for an authenticated POST to the retired AI route', async () => {
    const res = await dispatch('/api/ai', { Authorization: 'Bearer whatever' });
    expect(res.status).toBe(404);
  });
});
