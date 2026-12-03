/**
 * Plan B / Task B6 — one forward migration retires the billing and usage ledger.
 *
 * The product is free, so the tables and RPCs that metered, priced and billed a user are dead weight. They go
 * with a migration, never by editing history: `supabase/migrations/` is immutable and the deployed project has
 * already applied every file in it.
 *
 * `drop function if exists public.x(text)` with the wrong signature *succeeds* and drops nothing, which is why
 * the argument types are asserted here rather than left to the migration's own output. The full proof — that a
 * catalog query over a real Postgres returns zero retired objects after fresh install, in-place upgrade, and
 * dump/restore — is `scripts/schema-retirement-probe.mjs`, and the case that runs it is opt-in because it needs
 * docker. CI stays database-free (Plan B5's contract); the probe is run by whoever touches the schema.
 *
 * The lists below are not invented: they are the catalog of a fresh install with all earlier migrations
 * applied, pasted verbatim into docs/superpowers/plans/notes/B-discovery.md (`## Billing objects`).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase/migrations');
const MIGRATION_NAME = '20261203000010_retire_billing_and_usage.sql';
const PROBE = join(ROOT, 'scripts', 'schema-retirement-probe.mjs');

/** Argument types are part of the identity of a function: `(text)` and `(uuid)` are two different drops. */
const FUNCTIONS = [
  'apply_paypal_event(text,text,jsonb,jsonb)',
  'begin_paypal_subscription(text,text,text)',
  'set_payment_coverage(text,timestamptz,timestamptz)',
  'refresh_payment_refund_state(text,text)',
  'refresh_user_coverage(text)',
  'get_user_entitlement(text)',
  'resolve_plan_for_price(text)',
  'ensure_billing_customer(text,text)',
  'reserve_usage(uuid,text,text,text,text,integer,integer,integer)',
  'settle_usage(uuid,text,text)',
  'check_usage_limit(text,text,text,text,integer,integer,integer)',
];

/** Children before parents: refunds, payments, feedback, events, subscriptions, customers, plans, then the ledger. */
const TABLES = [
  'billing_payment_refunds',
  'billing_payments',
  'billing_feedback',
  'billing_events',
  'billing_subscriptions',
  'billing_customers',
  'billing_price_plans',
  'usage_logs',
  'user_plans',
];

const HEADER =
  '-- Retires the former customer billing and usage ledger. Apply to production only after a verified backup and explicit owner approval.';

const files = () => readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
function source() {
  const path = join(MIGRATIONS_DIR, MIGRATION_NAME);
  if (!existsSync(path)) throw new Error(`${MIGRATION_NAME} does not exist yet`);
  return readFileSync(path, 'utf8');
}

/** Drop lines as written, with the whitespace Postgres would ignore taken out. */
function dropsOf(kind: 'function' | 'table', text = source()) {
  const re = new RegExp(`drop\\s+${kind}\\s+if\\s+exists\\s+public\\.([a-z_][a-z0-9_]*)\\s*\\(([^)]*)\\)\\s*;`, 'gi');
  return [...text.matchAll(re)].map((m) => `${m[1].toLowerCase()}(${m[2].replace(/\s+/g, '').toLowerCase()})`);
}
function tableDrops(text = source()) {
  const re = /drop\s+table\s+if\s+exists\s+public\.([a-z_][a-z0-9_]*)\s*(?:\([^)]*\))?\s*;/gi;
  return [...text.matchAll(re)].map((m) => m[1].toLowerCase());
}
/** Line number of the first match, or -1. */
function firstAt(re: RegExp, text = source()) {
  const i = text.split('\n').findIndex((l) => re.test(l));
  return i;
}

describe('the retirement migration is the newest thing in the schema history', () => {
  it('is the last file in filename order', () => {
    expect(files().at(-1)).toBe(MIGRATION_NAME);
  });

  it('sorts after every migration production has already applied', () => {
    // B0 Step 7 recorded the newest file before this task; nothing already applied may sort later.
    const newestBefore = '20261201000020_weekly_quota_bucket.sql';
    expect(files()).toContain(newestBefore);
    expect(files().filter((f) => f !== MIGRATION_NAME).every((f) => f <= newestBefore)).toBe(true);
  });

  it('is pure retirement: it creates nothing', () => {
    const created = source()
      .split('\n')
      .filter((l) => !l.trimStart().startsWith('--'))
      .filter((l) => /^\s*create\s/i.test(l));
    expect(created).toEqual([]);
  });
});

describe('the migration drops the ledger in the order the objects depend on', () => {
  it('drops all eleven billing and usage functions, signatures intact', () => {
    expect(dropsOf('function').sort()).toEqual([...FUNCTIONS].sort());
  });

  it('drops every function before the first table', () => {
    const lastFunction = Math.max(...dropsOf('function').map((sig) => firstAt(new RegExp(`drop\\s+function\\s+if\\s+exists\\s+public\\.${sig.split('(')[0]}\\s*\\(`))));
    const firstTable = firstAt(/drop\s+table\s+if\s+exists/i);
    expect(firstTable, 'no table drop in the migration').toBeGreaterThan(-1);
    expect(lastFunction, 'no function drop in the migration').toBeGreaterThan(-1);
    expect(lastFunction).toBeLessThan(firstTable);
  });

  it('drops the nine tables in the listed order', () => {
    expect(tableDrops()).toEqual(TABLES);
  });

  it('drops nothing that is not a retired billing or usage object', () => {
    const named = [...source().matchAll(/\bpublic\.([a-z_][a-z0-9_]*)/gi)].map((m) => m[1].toLowerCase());
    const allowed = new Set([...FUNCTIONS.map((f) => f.split('(')[0]), ...TABLES].map((s) => s.toLowerCase()));
    expect([...new Set(named.filter((n) => !allowed.has(n)))]).toEqual([]);
  });
});

describe('the migration obeys the rules that make it safe to apply', () => {
  it('never cascades', () => {
    expect(/cascade/i.test(source()), 'a CASCADE appeared: name the dependent object and drop it explicitly').toBe(false);
  });

  it('leaves pgcrypto, gen_random_uuid, and every document table alone', () => {
    for (const banned of ['pgcrypto', 'gen_random_uuid', 'document']) {
      expect(source().toLowerCase().includes(banned), `the migration mentions ${banned}`).toBe(false);
    }
  });

  it('carries the owner-approval header on one line', () => {
    expect(source().split('\n'), 'header is wrapped or missing').toContain(HEADER);
  });

  it('names the objects it retires, so a reader can find what they were', () => {
    expect(source()).toMatch(/B-discovery\.md/);
  });
});

describe('nothing applies this migration by itself', () => {
  it('is not referenced by CI, which has no database credentials to apply it with', () => {
    const workflow = readFileSync(join(ROOT, '.github/workflows/deploy.yml'), 'utf8');
    expect(workflow.includes(MIGRATION_NAME)).toBe(false);
    for (const action of ['db push', 'migrate deploy', MIGRATION_NAME]) {
      expect(workflow.toLowerCase().includes(action.toLowerCase()), `deploy.yml runs ${action}`).toBe(false);
    }
  });

  it('has no npm script that would apply it to a real project', () => {
    const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts as Record<string, string>;
    const applying = Object.entries(scripts).filter(([, cmd]) => /db push|migrate (deploy|up)|supabase db/.test(cmd));
    expect(applying).toEqual([]);
  });
});

describe('the probe and this test cannot drift', () => {
  it('the probe retires the same objects this test lists', () => {
    expect(existsSync(PROBE), 'scripts/schema-retirement-probe.mjs is missing').toBe(true);
    const src = readFileSync(PROBE, 'utf8');
    const grab = (name: string) => {
      const block = src.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\n\\];`));
      expect(block, `the probe has no ${name} list`).not.toBeNull();
      return [...block![1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1].replace(/\s+/g, '').toLowerCase());
    };
    expect(grab('FUNCTIONS').sort()).toEqual([...FUNCTIONS].map((f) => f.replace(/\s+/g, '').toLowerCase()).sort());
    expect(grab('TABLES').sort()).toEqual([...TABLES].sort());
  });
});

/**
 * Opt-in, because it needs docker and CI deliberately has no database. `PRISM_SCHEMA_PROBE=1` runs the three
 * paths against throwaway containers; a wrong signature, a missing drop, or a dependent object left behind all
 * fail it. Without the variable the case below is skipped, and the static assertions above still run.
 */
const probeRequested = process.env.PRISM_SCHEMA_PROBE === '1';
describe.skipIf(!probeRequested)('a real Postgres holds nothing retired', () => {
  it('leaves zero rows in the B0 catalog query after fresh install, upgrade, and restore', () => {
    const r = spawnSync(process.execPath, [PROBE], { cwd: ROOT, encoding: 'utf8', timeout: 900_000 });
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
    expect(r.status, `probe exited ${r.status}:\n${out.slice(-4000)}`).toBe(0);
    expect(out).toMatch(/fresh install.*0 retired/i);
    expect(out).toMatch(/upgrade.*0 retired/i);
    expect(out).toMatch(/restore.*0 retired/i);
  }, 900_000);
});
