import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Plan B5's contract, checked from the source that CI runs rather than from a built artifact, because
 * the gate has to fail for the right person at the right time: a reviewer of `deploy.yml` or of a gate
 * script sees the violation without first running a 100-second production build.
 *
 * The artifact section runs only when `./deploy` exists (it is build output, and `release:build`
 * rebuilds it); there it asserts the same facts the release gate is supposed to assert live.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

const artifactCheck = read('scripts/release-artifact-check.mjs');
const stagingProbe = read('scripts/staging-probe.mjs');
const buildRelease = read('scripts/build-release.mjs');
const workflow = read('.github/workflows/deploy.yml');
const scripts = JSON.parse(read('package.json')).scripts as Record<string, string>;

// The five pages Plan B1 deleted; none of them may survive in an assertion, a link, or the artifact.
const PAID_PAGES = ['pricing', 'account', 'usage', 'receipts', 'upgrade'];
// Routes B3 removed from the Worker: a request for any of them is a 404 now, never a 401.
const RETIRED_ROUTES = ['/api/usage', '/api/billing', '/api/execute', '/api/ai'];

const walk = (dir: string, at = ''): string[] => {
  const here = join(ROOT, dir, at);
  if (!existsSync(here)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(here, { withFileTypes: true })) {
    const rel = at ? join(at, entry.name) : entry.name;
    if (entry.isDirectory()) out.push(...walk(dir, rel));
    else out.push(rel);
  }
  return out;
};

describe('the release gate asserts a free product', () => {
  it('names no paid page in what it expects to find', () => {
    const named = PAID_PAGES.filter((p) => new RegExp(`${p}\\.html`).test(artifactCheck));
    expect(named, `gate still asserts ${named.join(', ')}`).toEqual([]);
  });

  it('depends on no account, session, or database to run', () => {
    // The words "clerk" and "supabase" legitimately appear in the gate: they are the strings its
    // forbidden-origin scans look for, exactly as the router names the retired paths it 301s. What must
    // stay absent is a dependency — a session the gate logs into, or a database it boots to ask.
    for (const token of ['getToken', 'signIn', 'storageState', 'createClient', 'supabase start', 'Authorization', 'Bearer']) {
      expect(artifactCheck.includes(token), `gate depends on ${token}`).toBe(false);
    }
  });

  it('does not probe a checkout query or an entitlement answer', () => {
    for (const token of ['checkout=success', 'entitlement', 'Confirming your payment', 'up-summary']) {
      expect(artifactCheck.toLowerCase().includes(token.toLowerCase()), `gate probes ${token}`).toBe(false);
    }
  });

  it('checks that the retired routes are gone instead of checking that they answer', () => {
    for (const route of RETIRED_ROUTES) {
      expect(artifactCheck.includes(route), `gate never mentions ${route}`).toBe(true);
    }
    expect(/status\s*===\s*404/.test(artifactCheck), 'no 404 assertion for the retired routes').toBe(true);
  });

  it('carries the redirect table through to the artifact', () => {
    expect(artifactCheck.includes('REDIRECTS') || artifactCheck.includes('/pricing'), 'gate ignores the redirects').toBe(true);
  });

  it('keeps the checks that have nothing to do with money', () => {
    for (const needle of [
      'content-security-policy',
      'marketing site still owns',
      'deploy',
      'returns an error, not another page',
      'no 4xx/5xx asset or script responses',
    ]) {
      expect(artifactCheck.includes(needle), `${needle} check is gone`).toBe(true);
    }
  });
});

describe('the staging probe stays anonymous', () => {
  it('sends no credentials of any kind', () => {
    for (const token of ['Authorization', 'Bearer', 'storageState', 'getToken', 'Clerk', 'session token']) {
      const hits = stagingProbe.match(new RegExp(token, 'gi')) ?? [];
      expect(hits.length, `${token} appears ${hits.length}x in the probe`).toBe(0);
    }
  });

  it('expects the retired data routes to be gone, not to refuse', () => {
    for (const route of RETIRED_ROUTES) {
      expect(stagingProbe.includes(route), `probe never checks ${route}`).toBe(true);
    }
    expect(/401/.test(stagingProbe), 'probe still expects a 401 anywhere').toBe(false);
  });

  it('still checks the staging housekeeping: noindex and robots', () => {
    for (const needle of ['noindex', 'robots.txt', '/app']) {
      expect(stagingProbe.includes(needle), `probe dropped ${needle}`).toBe(true);
    }
  });
});

describe('the release build itself', () => {
  it('publishes no Turnstile host now that no captcha exists', () => {
    expect(buildRelease.includes('challenges.cloudflare.com'), 'Turnstile host still in the CSP').toBe(false);
  });

  it('does not describe the site root as a payment confirmation page', () => {
    expect(buildRelease.toLowerCase().includes('payment confirmation')).toBe(false);
  });

  it('still redirects every retired path in both spellings', () => {
    const table = buildRelease.match(/const REDIRECTS = \{([\s\S]*?)\n\};/);
    expect(table, 'no REDIRECTS table').not.toBeNull();
    const keys = Array.from(table![1].matchAll(/['"](\/[^'"]+)['"]:/g)).map((m) => m[1]);
    for (const page of PAID_PAGES) {
      expect(keys, `missing ${page}.html`).toContain(`/${page}.html`);
      expect(keys, `missing ${page}`).toContain(`/${page}`);
    }
    expect(keys).toContain('/download.html');
    expect(keys).toContain('/download');
  });
});

describe('CI and the script catalogue', () => {
  it('deploys with no auth, database, or payment secrets', () => {
    const named = Object.keys(scripts).filter((k) => /clerk|paypal|auth|upgrade|journey|privilege|schema|backend|paid/i.test(k));
    expect(named, `paid-era npm scripts: ${named.join(', ')}`).toEqual([]);
    for (const token of ['CLERK', 'SUPABASE', 'PAYPAL', 'DATABASE_URL']) {
      const hits = workflow.match(new RegExp(token, 'g')) ?? [];
      expect(hits.length, `${token} appears ${hits.length}x in deploy.yml`).toBe(0);
    }
  });

  it('keeps no paid-era check script on disk', () => {
    const dead = [
      'auth-isolation-check.mjs', 'backend-integration-check.mjs', 'checkout-return-check.mjs',
      'clerk-dns.mjs', 'clerk-instance-check.mjs', 'clerk-journey-check.mjs', 'local-jwks.mjs',
      'mint-local-tokens.mjs', 'paid-tool-output-check.mjs', 'paypal-capability-check.mjs',
      'paypal-entitlement-check.mjs', 'paypal-live-catalog.sh', 'paypal-live-secrets-wizard.sh',
      'paypal-sandbox-check.mjs', 'privilege-escalation-check.mjs', 'prod-auth-check.mjs',
      'prod-security-inspect.mjs', 'remote-schema-probe.mjs', 'schema-release-check.mjs',
      'supabase-cutover-wizard.sh',
    ];
    const stillThere = dead.filter((name) => existsSync(join(ROOT, 'scripts', name)));
    expect(stillThere, `paid-era scripts still in the repo: ${stillThere.join(', ')}`).toEqual([]);
  });

  it('runs no migration in the pipeline', () => {
    // Actions, not spellings: the artifact guard in deploy.yml forbids these origins by naming them, and a
    // pipeline that only greps for them applies no schema.
    for (const token of ['db push', 'migrate deploy', 'supabase start', 'supabase/setup-cli', 'schema-release', 'check:backend', 'check:quota']) {
      expect(workflow.toLowerCase().includes(token.toLowerCase()), `deploy.yml runs ${token}`).toBe(false);
    }
  });

  it('keeps the gates that a free product still needs', () => {
    for (const needle of ['typecheck', 'npm test', 'check:release', 'check:secrets', 'check:asset-integrity']) {
      expect((workflow + JSON.stringify(scripts)).includes(needle), `${needle} is gone`).toBe(true);
    }
  });
});

describe('the assembled artifact, when it has been built', () => {
  const built = existsSync(join(ROOT, 'deploy', 'index.html'));
  const names = built ? walk('deploy') : [];

  it.skipIf(!built)('ships none of the five paid pages', () => {
    const present = names.filter((n) => PAID_PAGES.some((p) => n === `${p}.html` || n.endsWith(`/${p}.html`)));
    expect(present).toEqual([]);
  });

  it.skipIf(!built)('ships no Clerk file and no Clerk string', () => {
    expect(names.filter((n) => /clerk/i.test(n))).toEqual([]);
    const textFiles = names.filter((n) => /\.(html|js|mjs|css|json|txt|xml|webmanifest)$/i.test(n))
      .filter((n) => statSync(join(ROOT, 'deploy', n)).size < 4_000_000);
    const hits = textFiles.filter((n) => /clerk\.|clerkaccounts|api\.clerk/i.test(readFileSync(join(ROOT, 'deploy', n), 'utf8')));
    expect(hits.slice(0, 5)).toEqual([]);
  });

  it.skipIf(!built)('serves no billing or usage route from the artifact router', () => {
    const router = readFileSync(join(ROOT, 'deploy', '_worker.js'), 'utf8');
    expect(router.includes('/api/billing')).toBe(false);
    expect(router.includes('/api/usage')).toBe(false);
  });

  it.skipIf(!built)('carries every retired-path redirect the builder owns', () => {
    const router = readFileSync(join(ROOT, 'deploy', '_worker.js'), 'utf8');
    for (const page of [...PAID_PAGES, 'download']) {
      expect(router, `router lost /${page}`).includes(`/${page}`);
    }
  });

  it.skipIf(!built)('exposes no Supabase origin in what it publishes', () => {
    const textFiles = names.filter((n) => /\.(html|js|mjs|json|txt|xml)$/i.test(n))
      .filter((n) => statSync(join(ROOT, 'deploy', n)).size < 4_000_000);
    const hits = textFiles.filter((n) => /supabase/i.test(readFileSync(join(ROOT, 'deploy', n), 'utf8')));
    expect(hits.slice(0, 5)).toEqual([]);
  });
});
