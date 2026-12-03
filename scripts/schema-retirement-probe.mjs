#!/usr/bin/env node
/**
 * Plan B / Task B6 — proves the retirement migration actually removes the objects.
 *
 * `drop function if exists public.x(text)` succeeds and drops nothing when the signature is wrong, so the
 * migration's own exit code is not evidence. The evidence is the catalog: after it runs, the B0 Step 6 query
 * must return zero rows. Three paths are measured because a new install and the deployed project arrive at the
 * schema differently, and because a retired ledger must stay retired through a backup cycle:
 *
 *   1. fresh install  — every migration in filename order onto an empty database;
 *   2. upgrade in place — every migration up to the retirement one (what production holds today), which must
 *      still show the objects, then the retirement migration, which must show none;
 *   3. backup/restore — the upgraded database is pg_dumped, restored into a third database, and asked again.
 *
 * Throwaway containers only: this never connects to the project database and applies nothing to production.
 * The migration is for the owner to run, after a verified backup.
 *
 *   node scripts/schema-retirement-probe.mjs
 *
 * Exits 0 on a clean run, 1 when a retired object survives, 2 when docker is missing or a migration fails to
 * apply — a run that could not measure anything never reports a pass.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const IMG = 'postgres:17-alpine';
const CONTAINER = 'prism-b6-schema-probe';
const PORT = 55436;
const DIR = 'supabase/migrations';
const RETIREMENT = '20261203000010_retire_billing_and_usage.sql';

/** The objects the retirement migration names. tests/communitySchemaRetirement.test.ts asserts equality. */
const FUNCTIONS = [
  'apply_paypal_event(text,text,jsonb,jsonb)',
  'begin_paypal_subscription(text,text,text)',
  'check_usage_limit(text,text,text,text,integer,integer,integer)',
  'ensure_billing_customer(text,text)',
  'get_user_entitlement(text)',
  'refresh_payment_refund_state(text,text)',
  'refresh_user_coverage(text)',
  'resolve_plan_for_price(text)',
  'reserve_usage(uuid,text,text,text,text,integer,integer,integer)',
  'set_payment_coverage(text,timestamptz,timestamptz)',
  'settle_usage(uuid,text,text)',
];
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

/** The B0 Step 6 query, verbatim from docs/superpowers/plans/notes/B-discovery.md. */
const ABSENCE = `
select 'function', p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname ~ '(paypal|payment|billing|coverage|entitlement|plan|usage|refund)'
union all
select 'table', c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind in ('r','v','m') and c.relname ~ '(billing|usage|plan)'
union all
select 'type', t.typname from pg_type t join pg_namespace n on n.oid=t.typnamespace
 where n.nspname='public' and t.typtype='e'
 order by 1, 2;
`;

// A vanilla Postgres lacks the Supabase roles and the auth schema the RLS policies reference.
const ROLES = `
create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin bypassrls;
`;
const STUB = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text);
create or replace function auth.uid() returns uuid language sql stable as $body$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $body$;
grant usage on schema public, auth to anon, authenticated, service_role;
`;

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = '') => {
  cond ? pass++ : fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  return cond;
};
const run = (args, opts = {}) => spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 64 << 20, ...opts });
const psql = (db, sql) => {
  const r = run(['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-Atq'], { input: sql });
  if (r.status !== 0) throw new Error(`psql on ${db} failed:\n${(r.stderr || r.stdout || '').slice(0, 1200)}`);
  return r.stdout;
};
const apply = (db, file) => psql(db, readFileSync(join(DIR, file), 'utf8'));
const catalog = (db) => psql(db, ABSENCE).split('\n').map((l) => l.trim()).filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const all = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
const missing = all.filter((f) => f !== RETIREMENT);
if (!all.includes(RETIREMENT)) {
  console.error(`${RETIREMENT} is not in ${DIR} — nothing to probe.`);
  process.exit(2);
}

try {
  if (run(['version'], { stdio: 'ignore' }).status !== 0) {
    console.error('docker is not available — this probe needs it to run a throwaway Postgres (prerequisite, not a failure).');
    process.exit(2);
  }
  run(['rm', '-f', CONTAINER], { stdio: 'ignore' });
  const up = run(['run', '-d', '--name', CONTAINER, '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', '-p', `${PORT}:5432`, IMG]);
  if (up.status !== 0) throw new Error(`container did not start:\n${up.stderr}`);

  // pg_isready succeeds during the image's temporary initdb server, so require a real query.
  for (let i = 0; i < 90; i++) {
    if (run(['exec', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atc', 'select 1'], { stdio: 'ignore' }).status === 0) break;
    if (i === 89) throw new Error(`${CONTAINER} never became ready`);
    await sleep(1000);
  }
  psql('postgres', ROLES);
  // `restored` stays empty: its schema arrives entirely from the dump, which is the point of the third path.
  for (const db of ['fresh', 'upgrade']) {
    run(['exec', CONTAINER, 'createdb', '-U', 'postgres', db]);
    psql(db, STUB);
  }
  run(['exec', CONTAINER, 'createdb', '-U', 'postgres', 'restored']);
  console.log(`throwaway Postgres ${IMG} on 127.0.0.1:${PORT} (container ${CONTAINER}; the project database is untouched)\n`);

  // 1. fresh install
  for (const f of all) apply('fresh', f);
  const afterFresh = catalog('fresh');
  ok(`fresh install: ${afterFresh.length} retired objects left`, afterFresh.length === 0, afterFresh.slice(0, 12).join(' | '));

  // 2. upgrade in place, from the schema production holds today
  for (const f of missing) apply('upgrade', f);
  const before = catalog('upgrade');
  ok(`upgrade: the objects existed before the migration (${before.length} found)`, before.length > 0);
  apply('upgrade', RETIREMENT);
  const afterUpgrade = catalog('upgrade');
  ok(`upgrade: ${afterUpgrade.length} retired objects left`, afterUpgrade.length === 0, afterUpgrade.slice(0, 12).join(' | '));

  // 3. the retired database survives a dump/restore still holding nothing
  const dump = run(['exec', CONTAINER, 'pg_dump', '-U', 'postgres', '-d', 'upgrade']);
  if (dump.status !== 0) throw new Error(`pg_dump failed:\n${dump.stderr}`);
  const restored = run(['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'restored', '-v', 'ON_ERROR_STOP=1', '-q'], { input: dump.stdout });
  if (restored.status !== 0) throw new Error(`restore failed:\n${(restored.stderr || '').slice(0, 1200)}`);
  const afterRestore = catalog('restored');
  ok(`restore: ${afterRestore.length} retired objects left`, afterRestore.length === 0, afterRestore.slice(0, 12).join(' | '));

  // The names the catalog reports must be the names the migration intended to drop — otherwise a pattern
  // change in the query could hide an object while the counts still read zero.
  const dropped = new Set(
    readFileSync(join(DIR, RETIREMENT), 'utf8')
      .split('\n')
      .flatMap((l) => [...l.matchAll(/drop\s+(?:function|table)\s+if\s+exists\s+public\.([a-z_][a-z0-9_]*)/gi)].map((m) => m[1].toLowerCase())),
  );
  const expected = new Set([...FUNCTIONS.map((f) => f.split('(')[0]), ...TABLES].map((s) => s.toLowerCase()));
  ok('the migration drops exactly the discovered objects', dropped.size === expected.size && [...expected].every((t) => dropped.has(t)), `${dropped.size} named vs ${expected.size} expected`);
} catch (err) {
  console.error(`\nERROR ${err.message}`);
  fail++;
} finally {
  run(['rm', '-f', CONTAINER], { stdio: 'ignore' });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
