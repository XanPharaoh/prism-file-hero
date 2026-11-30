#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
const patterns = [
  ['PostHog personal key', /\bphx_[A-Za-z0-9]{24,}\b/],
  ['Groq key', /\bgsk_[A-Za-z0-9]{24,}\b/],
  ['Clerk secret', /\bsk_live_[A-Za-z0-9_-]{20,}\b/],
  ['OpenAI-style secret', /\bsk-[A-Za-z0-9]{20,}\b/],
  ['Supabase secret', /\bsb_secret_[A-Za-z0-9_-]{20,}\b/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
const findings = [];
for (const file of files) {
  let size;
  try { size = statSync(file).size; } catch { continue; }
  if (size > 4 * 1024 * 1024) continue;
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { continue; }
  if (text.includes('\0')) continue;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    for (const [name, pattern] of patterns) {
      if (pattern.test(lines[i])) findings.push(`${file}:${i + 1}: ${name}`);
    }
  }
}
if (findings.length) {
  console.error(`Secret scan failed (${findings.length} finding(s)):`);
  for (const finding of findings) console.error(finding);
  process.exit(1);
}
console.log(`secret scan: ${files.length} tracked files checked; no credential-shaped values found.`);
