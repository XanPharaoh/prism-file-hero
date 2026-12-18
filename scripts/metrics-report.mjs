#!/usr/bin/env node
// Monthly product report from the Worker's anonymous KV counters.
// This reads Cloudflare KV through the locally authenticated Wrangler session and prints Markdown.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const valueOf = (flag) => {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
};
const month = valueOf('--month') || new Date().toISOString().slice(0, 7);
if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
  console.error('Usage: npm run metrics:report -- --month YYYY-MM [--out path]');
  process.exit(2);
}

const featureScope = {};
try {
  new Function('window', readFileSync(join(ROOT, 'site', 'assets', 'features.data.js'), 'utf8'))(featureScope);
} catch {}
const nameBySlug = new Map(
  ((featureScope.PRISM && featureScope.PRISM.ALL) || []).map((tool) => [tool.slug, tool.name]),
);

const config = readFileSync(join(ROOT, 'worker', 'wrangler.toml'), 'utf8');
const namespaceId = process.env.KV_NAMESPACE_ID || (/\[\[kv_namespaces\]\]\s*\r?\n\s*binding\s*=\s*"KV"\s*\r?\n\s*id\s*=\s*"([^"]+)"/.exec(config) || [])[1];
if (!namespaceId) {
  console.error('Could not find the KV namespace id in worker/wrangler.toml. Set KV_NAMESPACE_ID.');
  process.exit(2);
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
let raw = '';
try {
  raw = execFileSync(npx, [
    '--yes', 'wrangler', 'kv', 'key', 'get', `metrics:v1:month:${month}`,
    '--namespace-id', namespaceId, '--remote', '--text', '--config', 'worker/wrangler.toml',
  ], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
} catch (error) {
  const detail = `${error.stderr || ''}${error.stdout || ''}`;
  if (!/404: Not Found|not found/i.test(detail)) {
    console.error(detail.trim() || error.message);
    process.exit(1);
  }
}

let summary = null;
if (raw) {
  try { summary = JSON.parse(raw); } catch (error) {
    console.error('The KV value is not valid JSON:', error.message);
    process.exit(1);
  }
}

const label = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
const num = (n) => Number(n || 0).toLocaleString('en');
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
const table = (headers, rows) => [
  `| ${headers.join(' | ')} |`,
  `| ${headers.map(() => '---').join(' | ')} |`,
  ...rows.map((row) => `| ${row.join(' | ')} |`),
].join('\n');

let body;
if (!summary) {
  body = `No telemetry events were recorded for ${label}.`;
} else {
  const events = summary.events || {};
  const pages = summary.pages || {};
  const errors = summary.errors || {};
  const tools = summary.tools || {};
  const toolsUsed = Object.keys(tools).length;
  const opens = events.tool_open || 0;
  const runs = events.tool_run || 0;
  const successes = events.tool_success || 0;
  const failures = events.tool_error || 0;
  const downloads = events.download_click || 0;
  const rows = Object.entries(tools)
    .sort((a, b) => (b[1].run || 0) - (a[1].run || 0) || (b[1].open || 0) - (a[1].open || 0))
    .map(([slug, t]) => [
      nameBySlug.get(slug) || slug,
      num(t.open), num(t.run), num(t.success), num(t.error), num(t.download),
      t.durationCount ? `${Math.round(t.durationMs / t.durationCount)} ms` : '—',
    ]);
  const errorRows = Object.entries(errors).sort((a, b) => b[1] - a[1]).map(([kind, count]) => [kind, num(count)]);
  const dayRows = Object.entries(summary.days || {}).sort(([a], [b]) => a.localeCompare(b)).map(([day, counts]) => [
    day,
    ...['page_view', 'tool_open', 'tool_run', 'tool_success', 'tool_error', 'download_click', 'js_error'].map((e) => num(counts[e])),
  ]);
  body = [
    `- Total recorded events: **${num(Object.values(events).reduce((a, b) => a + b, 0))}**`,
    `- Tools used / tool pages opened: **${num(toolsUsed)} / ${num(opens)}**`,
    `- Runs started: **${num(runs)}**; successes: **${num(successes)}**; failures: **${num(failures)}**`,
    `- Run → success: **${pct(successes, runs)}**; tool open → run: **${pct(runs, opens)}**; downloads clicked: **${num(downloads)}**`,
    '',
    '### Tools',
    table(['Tool', 'Opens', 'Runs', 'Success', 'Errors', 'Downloads', 'Avg run'], rows.length ? rows : [['No tool events', '0', '0', '0', '0', '0', '—']]),
    '',
    '### Failure categories',
    table(['Category', 'Count'], errorRows.length ? errorRows : [['No failures recorded', '0']]),
    '',
    '### Daily activity',
    table(['Day', 'Page views', 'Opens', 'Runs', 'Success', 'Errors', 'Downloads', 'JS errors'], dayRows.length ? dayRows : [['No events', '0', '0', '0', '0', '0', '0', '0']]),
    '',
    '### Pages',
    table(['Page', 'Views'], Object.entries(pages).sort((a, b) => b[1] - a[1]).length
      ? Object.entries(pages).sort((a, b) => b[1] - a[1]).map(([page, count]) => [page, num(count)])
      : [['No page events', '0']]),
  ].join('\n');
}

const report = `# Prism File Hero — ${label}\n\n> Anonymous first-party telemetry. No file names, document contents, account identifiers or IP addresses are recorded. Counts are approximate aggregates and may miss events under concurrent writes or when a visitor sends Global Privacy Control / Do Not Track.\n\n${body}\n`;
const out = valueOf('--out');
if (out) {
  writeFileSync(out, report, 'utf8');
  console.log(`Wrote ${out}`);
} else {
  process.stdout.write(report);
}
