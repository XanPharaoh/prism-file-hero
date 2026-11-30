#!/usr/bin/env node
/**
 * Emit the entire tracked source tree as a single reviewable markdown document.
 *
 *   node scripts/source-dump.mjs [--out docs/CODEBASE-DUMP.md] [--baseline <ref>]
 *
 * Why a generator instead of a hand-written file: at ~600 files the alternative is
 * transcription, and a transcription error in a review document is worse than no document.
 * Every line here is read from disk at run time, so the dump cannot disagree with the tree.
 *
 * Structure: provenance header, the change set since the baseline commit (summary + full
 * diff), a file inventory, then every file verbatim grouped by area.
 *
 * Excluded on purpose:
 *   - binaries (images, fonts, wasm, pdf) and compiled artifacts (.pyc, .log)
 *   - generated lockfiles, which are machine output, not source
 *   - "complete source code with updates.md": a hand-maintained copy of this same idea that has
 *     drifted out of date. Embedding it would double the document and smuggle stale code into a
 *     review that is supposed to reflect what is on disk.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const argv = Object.fromEntries(process.argv.slice(2)
  .map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const OUT = typeof argv.out === 'string' ? argv.out : 'docs/CODEBASE-DUMP.md';

const git = (args, maxBuffer = 256 * 1024 * 1024) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer }).trim();

// ── provenance ─────────────────────────────────────────────────────────────────────────────
const head = git(['rev-parse', 'HEAD']);
const headShort = head.slice(0, 7);
const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
const headDate = git(['log', '-1', '--format=%ad', '--date=iso', 'HEAD']);
const dirty = git(['status', '--porcelain']).split('\n').filter(Boolean);

// Baseline: first commit on/after the audit engagement started, then its parent. If that cannot
// be resolved, an explicit --baseline wins, and failing that the previous release tag boundary.
function detectBaseline() {
  if (typeof argv.baseline === 'string') return argv.baseline;
  try {
    const log = git(['log', '--format=%H %ad', '--date=short']).split('\n');
    // The engagement is the run of commits from 2026-10-09 onward; take the last one and step back.
    const recent = log.filter((l) => l.split(' ')[1] >= '2026-10-09');
    const oldest = recent[recent.length - 1]?.split(' ')[0];
    if (oldest) return git(['rev-parse', `${oldest}^`]);
  } catch { /* fall through */ }
  return git(['rev-parse', 'HEAD~10']);
}
const baseline = detectBaseline();
const baselineShort = baseline.slice(0, 7);
const commitsSince = git(['log', '--reverse', '--format=%h|%ad|%s', '--date=short', `${baseline}..HEAD`]).split('\n').filter(Boolean);

// ── file selection ─────────────────────────────────────────────────────────────────────────
const EXCLUDE_NAME = [
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml',
  'complete source code with updates.md',
  // A dump must not contain itself: the second run picked up the first run's 40 MB output and
  // reported it as source.
  'docs/CODEBASE-DUMP.md',
];
const EXCLUDE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff', '.woff2', '.ttf',
  '.otf', '.eot', '.pdf', '.wasm', '.zip', '.gz', '.mp4', '.mov', '.pyc', '.log', '.so', '.dylib',
  '.a', '.class', '.jar', '.db', '.sqlite', '.map', '.lockb', '.p12', '.keystore', '.bin', '.model']);
const isExcluded = (p) => EXCLUDE_NAME.includes(p) || EXCLUDE_EXT.has(extname(p).toLowerCase())
  || p.startsWith('node_modules/') || p.includes('/node_modules/')
  || p.startsWith('.wrangler/') || p.startsWith('worker/.wrangler/');

// Vendored third-party bundles, committed build output and oversized notes are *listed* with a
// checksum instead of embedded. They are not this project's source, and pasting 4.7 MB of base64
// wasm into a reviewer's context window makes the review worse, not more complete.
const isListedNotEmbedded = (p) =>
  /(^|\/)(dist|dist-desktop|build|target)\//.test(p)
  || p.startsWith('site/assets/vendor/')
  || /\.min\.(js|mjs|css)$/i.test(p)
  || /\.wasm\.js$/i.test(p);

import { createHash } from 'node:crypto';
const manifest = [];

const tracked = git(['ls-files', '-z']).split('\0').filter(Boolean).filter((p) => !isExcluded(p));

function looksText(p) {
  // Extensionless files (Dockerfile, .gitignore, README) still belong in a source dump; a NUL in
  // the first 8 KiB is the cheap, dependency-free binary test.
  const fd = readFileSync(join(process.cwd(), p));
  const sample = fd.subarray(0, 8192);
  if (sample.includes(0)) return false;
  return true;
}
const files = [];
function classify(p) {
  let st; try { st = statSync(p); } catch { return; }
  if (isListedNotEmbedded(p) || (extname(p).toLowerCase() === '.txt' && st.size > 200_000)) {
    let sha = 'unreadable';
    try { sha = createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16); } catch { /* keep marker */ }
    manifest.push({ p, bytes: st.size, sha });
    return;
  }
  try { if (looksText(p)) files.push(p); } catch { /* unreadable: skip rather than abort */ }
}
for (const p of tracked) classify(p);

const changedTracked = new Set(git(['diff', '--name-only', `${baseline}..HEAD`]).split('\n').filter(Boolean));
for (const l of git(['diff', '--name-only', 'HEAD']).split('\n').filter(Boolean)) changedTracked.add(l);
for (const l of git(['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean)) {
  if (!isExcluded(l)) changedTracked.add(l);
}
const untracked = git(['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean)
  .filter((p) => !isExcluded(p));
for (const p of untracked) if (!files.includes(p)) classify(p);

// ── grouping ───────────────────────────────────────────────────────────────────────────────
const AREAS = [
  ['Root configuration and entry points', (p) => !p.includes('/') || /^\.(?:gitignore|editorconfig|npmrc)/.test(p)],
  ['Application shell and views (src/)', (p) => p.startsWith('src/')],
  ['Capability services (services/)', (p) => p.startsWith('services/')],
  ['Cloudflare Worker (worker/)', (p) => p.startsWith('worker/')],
  ['Database migrations (supabase/)', (p) => p.startsWith('supabase/')],
  ['Verification and build tooling (scripts/)', (p) => p.startsWith('scripts/')],
  ['Tests (tests/)', (p) => p.startsWith('tests/')],
  ['Marketing site (site/)', (p) => p.startsWith('site/')],
  ['Native shells (android, src-tauri, packaging)', (p) => /^(android|src-tauri|packaging|capacitor)/.test(p)],
  ['Documentation (docs/)', (p) => p.startsWith('docs/')],
  ['Other tracked source', () => true],
];
const groupOf = (p) => { for (const [name, test] of AREAS) if (test(p)) return name; return 'Other tracked source'; };
// One log walk for every file's last commit, instead of one `git log` per path (600 subprocesses
// for a tree this size).
const lastCommit = new Map();
{
  const raw = execFileSync('git', ['log', '--format=C%x09%h %ad', '--date=short', '--name-only', '--', '.'],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
  let cur = '';
  for (const line of raw.split('\n')) {
    if (line.startsWith('C\t')) cur = line.slice(2).trim();
    else if (line.trim() && cur && !lastCommit.has(line.trim())) lastCommit.set(line.trim(), cur);
  }
}
const byArea = new Map();
for (const p of files) {
  const a = groupOf(p);
  if (!byArea.has(a)) byArea.set(a, []);
  byArea.get(a).push(p);
}
for (const list of byArea.values()) list.sort();

const LANG = { '.ts': 'ts', '.tsx': 'tsx', '.js': 'js', '.mjs': 'js', '.cjs': 'js', '.jsx': 'jsx',
  '.css': 'css', '.html': 'html', '.sql': 'sql', '.json': 'json', '.md': 'md', '.toml': 'toml',
  '.yaml': 'yaml', '.yml': 'yaml', '.sh': 'sh', '.py': 'py', '.java': 'java', '.kt': 'kotlin',
  '.xml': 'xml', '.gradle': 'groovy', '.rs': 'rust', '.svg': 'xml', '.prisma': 'prisma' };

// A fence longer than any backtick run inside the file keeps verbatim content from escaping.
const fenceFor = (content) => {
  const runs = content.match(/`+/g) || [];
  const max = runs.reduce((m, r) => Math.max(m, r.length), 0);
  return '`'.repeat(Math.max(3, max + 1));
};

// ── secret hygiene ─────────────────────────────────────────────────────────────────────────
// Tracked files should hold no credentials; if one does, say so instead of publishing it.
// Patterns must match a credential *value*: an earlier version matched the bare identifier
// `SUPABASE_SERVICE_ROLE_KEY` (because it starts with "supa") and deleted real source lines
// from the dump, which is a worse failure than the one it was guarding against.
const SECRET_RE = [
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bsk-[A-Za-z0-9]{20,}\b/,
  /\bsk_live_[A-Za-z0-9_-]{20,}\b/,
  /\bphx_[A-Za-z0-9]{24,}\b/,
  /\bgsk_[A-Za-z0-9]{24,}\b/,
  /\bsb_(publishable|secret|user)_[A-Za-z0-9]{20,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/, // a real three-part JWT
];
const redactions = [];
const sanitize = (p, content) => {
  const lines = content.split('\n');
  let touched = false;
  const out = lines.map((l, i) => {
    if (SECRET_RE.some((re) => re.test(l))) {
      touched = true;
      redactions.push(`${p}:${i + 1}`);
      return `‹redacted: credential-shaped string elided by source-dump.mjs› ${l.slice(0, 24)}…`;
    }
    return l;
  });
  return touched ? out.join('\n') : content;
};

// ── emit ───────────────────────────────────────────────────────────────────────────────────
const totalLines = files.reduce((n, p) => n + readFileSync(p, 'utf8').split('\n').length, 0);
const out = [];
const w = (s = '') => out.push(s);

w('# Prism File Hero — complete source dump');
w('');
w('| | |');
w('|---|---|');
w(`| Generated | ${new Date().toISOString()} |`);
w(`| Branch / HEAD | \`${branch}\` @ \`${headShort}\` (${headDate}) |`);
w(`| Change baseline | \`${baselineShort}\` — everything after it is the audited work |`);
w(`| Commits since baseline | ${commitsSince.length} |`);
w(`| Source files embedded | ${files.length} — every tracked text file, verbatim |`);
w(`| Vendored / generated files | ${manifest.length} listed with sha256 in §4, not embedded (third-party bundles, committed build output, oversized notes) |`);
w(`| Deliberately not included | binaries (images, fonts, wasm, pdf), lockfiles, and \`complete source code with updates.md\` (a 150,419-line hand-maintained copy of this same idea that has drifted out of date) |`);
w(`| Total lines | ${totalLines.toLocaleString('en-US')} |`);
w(`| Working tree | ${dirty.length ? `${dirty.length} uncommitted path(s)` : 'clean'} |`);
w('');
w('Regenerate with `node scripts/source-dump.mjs`. Content is read from disk at run time; nothing is transcribed.');
if (redactions.length) {
  w('');
  w(`> **${redactions.length} credential-shaped string(s) were redacted** while building this document:`);
  for (const r of redactions) w(`> - ${r}`);
}
w('');
w('---');
w('');
w('## 1. What changed since the baseline');
w('');
w('| commit | date | subject |');
w('|---|---|---|');
for (const line of commitsSince) {
  const [h, d, s] = line.split('|');
  w(`| \`${h}\` | ${d} | ${s.replace(/\|/g, '\\|')} |`);
}
w('');
w('### Diffstat');
w('');
w('```');
w(execFileSync('git', ['diff', '--stat', `${baseline}..HEAD`, '--', '.'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
w('```');
w('');
w('### Full diff of the changed files');
w('');
w('```diff');
w(sanitize('git diff', execFileSync('git', ['diff', `${baseline}..HEAD`, '--', '.'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })));
w('```');
w('');
w('---');
w('');
w('## 2. File inventory');
w('');
w('| file | lines | status | last commit |');
w('|---|---|---|---|');
for (const p of files) {
  let lines = 0; try { lines = readFileSync(p, 'utf8').split('\n').length; } catch { /* skip */ }
  const last = lastCommit.get(p) || '(uncommitted)';
  w(`| \`${p}\` | ${lines} | ${changedTracked.has(p) ? '**changed**' : 'unchanged'} | ${last} |`);
}
w('');
w('---');
w('');
w('## 3. Source, verbatim');
w('');
for (const [name] of AREAS) {
  const list = byArea.get(name);
  if (!list?.length) continue;
  w(`### ${name}`);
  w('');
  for (const p of list) {
    let content = '';
    try { content = sanitize(p, readFileSync(p, 'utf8')); } catch (e) { content = `‹unreadable: ${e.message}›`; }
    const lines = content.split('\n').length;
    const f = fenceFor(content);
    const lang = LANG[extname(p).toLowerCase()] ?? '';
    w(`#### \`${p}\``);
    w('');
    w(`${lines} lines · ${statSync(p).size} bytes${changedTracked.has(p) ? ' · **changed in this work**' : ''}`);
    w('');
    w(`${f}${lang}`);
    w(content);
    w(f);
    w('');
  }
}

if (manifest.length) {
  w('---');
  w('');
  w('## 4. Vendored, generated and oversized files — listed, not embedded');
  w('');
  const mbytes = manifest.reduce((n, m) => n + m.bytes, 0);
  w(`${manifest.length} tracked file(s), ${(mbytes / 1024 / 1024).toFixed(1)} MB total. These are third-party bundles, committed build output, or oversized notes; they are not this project's source and embedding them would crowd out the code under review. The sha256 prefix pins the exact bytes, so any of them can be verified or expanded on demand with \`git show HEAD:<path>\`.`);
  w('');
  w('| file | bytes | sha256 (16) |');
  w('|---|---|---|');
  for (const m of manifest.sort((a, b) => b.bytes - a.bytes)) {
    w(`| \`${m.p}\` | ${m.bytes.toLocaleString('en-US')} | \`${m.sha}\` |`);
  }
  w('');
}

const doc = out.join('\n');
writeFileSync(OUT, doc.endsWith('\n') ? doc : doc + '\n');
const mb = (Buffer.byteLength(doc) / (1024 * 1024)).toFixed(1);
console.log(`wrote ${OUT}: ${files.length} files, ${totalLines.toLocaleString('en-US')} lines of source, ${mb} MB`);
if (redactions.length) console.log(`redacted ${redactions.length} credential-shaped line(s)`);
