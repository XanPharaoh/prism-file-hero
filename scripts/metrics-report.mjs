#!/usr/bin/env node
// Monthly product report from the Worker's anonymous telemetry events.
// Reads Cloudflare KV through the locally authenticated Wrangler session and prints Markdown. Each event is
// its own key, so a month is listed by prefix and totaled by scripts/lib/telemetry-aggregate.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aggregateTelemetry, telemetryEventPrefix } from './lib/telemetry-aggregate.mjs';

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

const previousMonth = (() => {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 2, 1));
  return date.toISOString().slice(0, 7);
})();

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
function wrangler(args) {
  return execFileSync(npx, ['--yes', 'wrangler', ...args, '--namespace-id', namespaceId, '--remote', '--config', 'worker/wrangler.toml'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

// Wrangler prints a banner to stderr and the payload to stdout, but the payload is not always the whole
// stdout, so the JSON is taken from its outermost delimiters rather than assumed to be everything.
function parseJson(out, open, close) {
  const start = out.indexOf(open);
  const end = out.lastIndexOf(close);
  if (start < 0 || end < start) return null;
  try { return JSON.parse(out.slice(start, end + 1)); } catch { return null; }
}

const keyFile = join(tmpdir(), `prism-metrics-keys-${process.pid}.json`);

function readSummary(targetMonth) {
  let listed;
  try {
    listed = parseJson(wrangler(['kv', 'key', 'list', '--prefix', telemetryEventPrefix(targetMonth)]), '[', ']') || [];
  } catch (error) {
    const detail = `${error.stderr || ''}${error.stdout || ''}`;
    if (!/404: Not Found|not found/i.test(detail)) {
      console.error(detail.trim() || error.message);
      process.exit(1);
    }
    return null;
  }
  const keys = listed.map((entry) => entry && entry.name).filter(Boolean);
  // Wrangler returns a page of 1,000 keys and offers no cursor, so a month that fills a page exactly may be
  // incomplete. Saying so beats reporting a quiet undercount as the truth.
  if (keys.length && keys.length % 1000 === 0) {
    console.error(`warning: ${targetMonth} listed exactly ${keys.length} keys, so the month may be truncated.`);
  }
  if (!keys.length) return null;

  const records = [];
  try {
    for (let i = 0; i < keys.length; i += 1000) {
      const chunk = keys.slice(i, i + 1000);
      writeFileSync(keyFile, JSON.stringify(chunk), 'utf8');
      const values = parseJson(wrangler(['kv', 'bulk', 'get', keyFile]), '{', '}') || {};
      for (const key of chunk) {
        if (typeof values[key] !== 'string') continue;
        try { records.push(JSON.parse(values[key])); } catch {}
      }
    }
  } finally {
    rmSync(keyFile, { force: true });
  }
  return records.length ? aggregateTelemetry(records) : null;
}

const summary = readSummary(month);
const previous = readSummary(previousMonth);

const label = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
const num = (n) => Number(n || 0).toLocaleString('en');
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
const growth = (currentValue, previousValue) => {
  if (!previousValue) return 'n/a';
  const delta = ((currentValue - previousValue) / previousValue) * 100;
  return `${delta >= 0 ? '+' : ''}${Math.round(delta)}%`;
};
const table = (headers, rows) => [
  `| ${headers.join(' | ')} |`,
  `| ${headers.map(() => '---').join(' | ')} |`,
  ...rows.map((row) => `| ${row.join(' | ')} |`),
].join('\n');

const dayCounts = (source, day) => {
  const entry = source && source.days && source.days[day];
  if (!entry || typeof entry !== 'object') return {};
  return entry.events && typeof entry.events === 'object' ? entry.events : entry;
};
const dayVisitors = (source, day) => {
  const entry = source && source.days && source.days[day];
  return entry && Array.isArray(entry.visitors) ? entry.visitors : [];
};
const weekKey = (day) => {
  const date = new Date(`${day}T00:00:00Z`);
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
};
const unionSize = (sets) => {
  const merged = new Set();
  for (const set of sets) for (const value of set) merged.add(value);
  return merged.size;
};
const eventTotal = (source) => Object.values(source?.events || {}).reduce((total, count) => total + Number(count || 0), 0);

let body;
if (!summary) {
  body = `No telemetry events were recorded for ${label}.`;
} else {
  const events = summary.events || {};
  const pages = summary.pages || {};
  const errors = summary.errors || {};
  const tools = summary.tools || {};
  const days = Object.keys(summary.days || {}).sort();
  const dailyVisitorSets = days.map((day) => new Set(dayVisitors(summary, day)));
  const dailyUnique = days.map((day, index) => dailyVisitorSets[index].size);
  const activeDays = days.filter((day, index) => eventTotal({ events: dayCounts(summary, day) }) > 0);
  const monthlyVisitors = new Set(dailyVisitorSets.flatMap((set) => [...set]));
  const previousMonthlyVisitors = new Set(
    Object.keys(previous?.days || {}).flatMap((day) => dayVisitors(previous, day)),
  );
  const weekly = new Map();
  for (let i = 0; i < days.length; i += 1) {
    const key = weekKey(days[i]);
    if (!weekly.has(key)) weekly.set(key, { visitors: new Set(), events: 0 });
    const entry = weekly.get(key);
    for (const visitor of dailyVisitorSets[i]) entry.visitors.add(visitor);
    entry.events += eventTotal({ events: dayCounts(summary, days[i]) });
  }
  const weekRows = [...weekly.entries()].sort(([a], [b]) => a.localeCompare(b));
  const weeklyUnique = weekRows.map(([, entry]) => entry.visitors.size);
  const averageDaily = dailyUnique.length ? dailyUnique.reduce((a, b) => a + b, 0) / dailyUnique.length : 0;
  const averageWeekly = weeklyUnique.length ? weeklyUnique.reduce((a, b) => a + b, 0) / weeklyUnique.length : 0;
  const latestWeek = weeklyUnique.at(-1) || 0;
  const priorWeek = weeklyUnique.at(-2) || 0;
  const newVisitors = [...monthlyVisitors].filter((visitor) => !previousMonthlyVisitors.has(visitor)).length;
  const returningVisitors = previousMonthlyVisitors.size
    ? [...monthlyVisitors].filter((visitor) => previousMonthlyVisitors.has(visitor)).length
    : 0;

  const opens = events.tool_open || 0;
  const runs = events.tool_run || 0;
  const successes = events.tool_success || 0;
  const failures = events.tool_error || 0;
  const drafts = events.tool_warning || 0;
  const downloads = events.download_click || 0;
  const toolRows = Object.entries(tools)
    .sort((a, b) => (b[1].run || 0) - (a[1].run || 0) || (b[1].open || 0) - (a[1].open || 0))
    .map(([slug, tool]) => [
      nameBySlug.get(slug) || slug,
      num(tool.open), num(tool.run), num(tool.success), num(tool.error), num(tool.warning), num(tool.download),
      tool.durationCount ? `${Math.round(tool.durationMs / tool.durationCount)} ms` : '—',
    ]);
  const errorRows = Object.entries(errors).sort((a, b) => b[1] - a[1]).map(([kind, count]) => [kind, num(count)]);
  const runTools = Object.entries(tools).filter(([, tool]) => Number(tool.run) > 0);
  const failureHotspots = runTools
    .filter(([, tool]) => Number(tool.error) > 0)
    .sort((a, b) => (b[1].error / b[1].run) - (a[1].error / a[1].run) || b[1].error - a[1].error)
    .slice(0, 5)
    .map(([slug, tool]) => `${nameBySlug.get(slug) || slug} — ${tool.error}/${tool.run} failed (${pct(tool.error, tool.run)})`);
  const draftHotspots = runTools
    .filter(([, tool]) => Number(tool.warning) > 0)
    .sort((a, b) => b[1].warning - a[1].warning)
    .slice(0, 5)
    .map(([slug, tool]) => `${nameBySlug.get(slug) || slug} — ${tool.warning} draft/review of ${tool.success} success(es)`);
  const dropOff = Object.entries(tools)
    .filter(([, tool]) => Number(tool.open) > 0 && Number(tool.run) < Number(tool.open))
    .sort((a, b) => (a[1].run / a[1].open) - (b[1].run / b[1].open))
    .slice(0, 5)
    .map(([slug, tool]) => `${nameBySlug.get(slug) || slug} — ${tool.run}/${tool.open} opened then run (${pct(tool.run, tool.open)})`);
  const slowTools = Object.entries(tools)
    .filter(([, tool]) => Number(tool.durationCount) > 0)
    .sort((a, b) => (b[1].durationMs / b[1].durationCount) - (a[1].durationMs / a[1].durationCount))
    .slice(0, 5)
    .map(([slug, tool]) => `${nameBySlug.get(slug) || slug} — ${Math.round(tool.durationMs / tool.durationCount)} ms average`);
  const bullets = (items, empty) => (items.length ? items.map((item) => `  - ${item}`) : [`  - ${empty}`]);
  const dayRows = days.map((day) => {
    const counts = dayCounts(summary, day);
    return [
      day,
      num(dayVisitors(summary, day).length),
      num(counts.page_view), num(counts.tool_open), num(counts.tool_run), num(counts.tool_success),
      num(counts.tool_error), num(counts.tool_warning), num(counts.download_click), num(counts.js_error),
    ];
  });
  const weekTableRows = weekRows.map(([start, entry]) => [
    start,
    num(entry.visitors.size),
    num(entry.events),
  ]);
  const visitorNote = monthlyVisitors.size
    ? ''
    : '\n> Unique-visitor counts need the anonymous visitor ID added in this release; events recorded before it have no visitor count.\n';

  body = [
    '### Audience',
    `- **Monthly unique visitors:** **${num(monthlyVisitors.size)}**`,
    `- **Average daily unique visitors:** **${averageDaily.toFixed(1)}** across **${num(activeDays.length)}** active day(s)`,
    `- **Average weekly unique visitors:** **${averageWeekly.toFixed(1)}** across **${num(weekRows.length)}** observed week(s)`,
    `- **Week-over-week unique growth:** **${growth(latestWeek, priorWeek)}** (${num(latestWeek)} this week vs ${num(priorWeek)} last week)`,
    `- **Month-over-month unique growth:** **${growth(monthlyVisitors.size, previousMonthlyVisitors.size)}** (${num(monthlyVisitors.size)} vs ${num(previousMonthlyVisitors.size)} in ${previousMonth})`,
    `- **New vs returning visitors:** **${num(newVisitors)} new / ${num(returningVisitors)} returning** compared with ${previousMonth}`,
    visitorNote,
    '',
    '### Product funnel',
    `- Page views: **${num(events.page_view || 0)}**; tool opens: **${num(opens)}**; runs started: **${num(runs)}**`,
    `- Successes: **${num(successes)}**; failures: **${num(failures)}**; downloads clicked: **${num(downloads)}**`,
    `- Run → success: **${pct(successes, runs)}**; tool open → run: **${pct(runs, opens)}**; download → success: **${pct(downloads, successes)}**`,
    '',
    '### Where we come up short',
    `- **Failed runs:** **${num(failures)}** of **${num(runs)}** (${pct(failures, runs)}); reconciliation failures: **${num(errors.reconcile || 0)}**`,
    `- **Draft / unverified outputs:** **${num(drafts)}** (${pct(drafts, successes)} of successful runs) — outputs the engine flagged for review instead of claiming checked`,
    '- **Highest failure rates:**',
    ...bullets(failureHotspots, 'none recorded'),
    '- **Draft / review hotspots:**',
    ...bullets(draftHotspots, 'none recorded'),
    '- **Biggest open → run drop-off:**',
    ...bullets(dropOff, 'none recorded'),
    '- **Slowest average runs:**',
    ...bullets(slowTools, 'no completed runs recorded'),
    `- **Client-side JS errors:** **${num(events.js_error || 0)}**`,
    '',
    '### Tools',
    table(['Tool', 'Opens', 'Runs', 'Success', 'Errors', 'Draft', 'Downloads', 'Avg run'], toolRows.length ? toolRows : [['No tool events', '0', '0', '0', '0', '0', '0', '—']]),
    '',
    '### Weekly audience',
    table(['Week starting', 'Unique visitors', 'Events'], weekTableRows.length ? weekTableRows : [['No weeks recorded', '0', '0']]),
    '',
    '### Daily activity',
    table(['Day', 'Unique', 'Page views', 'Opens', 'Runs', 'Success', 'Errors', 'Drafts', 'Downloads', 'JS errors'], dayRows.length ? dayRows : [['No events', '0', '0', '0', '0', '0', '0', '0', '0', '0']]),
    '',
    '### Failure categories',
    table(['Category', 'Count'], errorRows.length ? errorRows : [['No failures recorded', '0']]),
    '',
    '### Pages',
    table(['Page', 'Views'], Object.entries(pages).sort((a, b) => b[1] - a[1]).length
      ? Object.entries(pages).sort((a, b) => b[1] - a[1]).map(([page, count]) => [page, num(count)])
      : [['No page events', '0']]),
  ].join('\n');
}

const report = `# Prism File Hero — ${label}\n\n> Anonymous first-party telemetry. No file names, document contents, account identifiers or IP addresses are recorded. "Unique visitors" are counted from a random local visitor ID, are aggregate and approximate, and may undercount visitors who opt out via Global Privacy Control / Do Not Track or clear site data. Growth is only meaningful after more than one period has data.\n\n${body}\n`;
const out = valueOf('--out');
if (out) {
  writeFileSync(out, report, 'utf8');
  console.log(`Wrote ${out}`);
} else {
  process.stdout.write(report);
}
