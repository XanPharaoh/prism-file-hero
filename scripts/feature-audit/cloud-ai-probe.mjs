#!/usr/bin/env node
/**
 * Cloud-AI probe — read-only measurement of POST /api/ai on the LOCALTEST worker.
 * Produces no provider output (no keys exist locally); it measures the gate + the ledger.
 */
const WORKER = process.env.WORKER_URL || 'http://127.0.0.1:8788';
const JWKS = process.env.JWKS_ORIGIN || 'http://127.0.0.1:8799';
const SB = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
import { readFileSync } from 'node:fs';
const TOK = JSON.parse(readFileSync('.localdev/tokens.json', 'utf8'));

// 1x1 PNG — a real (tiny) base64 image_url part, matching what geminiService sends.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const body = (toolId) => ({
  toolId,
  messages: [{ role: 'user', content: [{ type: 'text', text: 'Summarise this page.' }, { type: 'image_url', image_url: { url: PNG } }] }],
});

const mint = async (sub) => (await fetch(`${JWKS}/mint?sub=${encodeURIComponent(sub)}`)).text();

async function post(label, token, toolId) {
  const res = await fetch(`${WORKER}/api/ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body(toolId)),
  });
  const text = await res.text();
  console.log(`\n### ${label}\n  tool=${toolId} status=${res.status}\n  body=${text.slice(0, 300)}`);
  return { status: res.status, text };
}

const FREE = '11111111-0000-4000-8000-0000free01';
const ENTITLED = process.env.ENTITLED_SUB || 'user_3KdoIR0BqZIJaW9Yh0aOXxKF13c';

await post('unauthenticated', null, 'pdf-summary');
const freeTok = await mint(FREE);
console.log(`  (free token minted: ${freeTok.slice(0, 24)}…)`);
await post('FREE subject', freeTok, 'pdf-summary');
const entTok = await mint(ENTITLED);
console.log(`  (entitled token minted: ${entTok.slice(0, 24)}…)`);
const r = await post('ENTITLED subject', entTok, 'pdf-summary');

// Also probe the pre-flight gate the browser uses, for contrast.
for (const [label, tok, sub] of [['FREE /api/execute', freeTok, FREE], ['ENTITLED /api/execute', entTok, ENTITLED]]) {
  const res = await fetch(`${WORKER}/api/execute`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
    body: JSON.stringify({ toolId: 'pdf-summary', pageCount: 2 }),
  });
  console.log(`\n### ${label}\n  status=${res.status} body=${(await res.text()).slice(0, 300)}`);
}

// LEDGER READ — every ai row for both subjects, newest first.
async function rows(table, query) {
  const res = await fetch(`${SB}/rest/v1/${table}?${query}`, { headers: { apikey: TOK.service_role, Authorization: `Bearer ${TOK.service_role}` } });
  const t = await res.text();
  return { status: res.status, json: t.slice(0, 1500) };
}
for (const sub of [FREE, ENTITLED]) {
  const u = await rows('usage_logs', `select=request_id,tracking_key,feature_type,tool_id,pages,status,created_at&user_id=eq.${sub}&order=created_at.desc&limit=8`);
  console.log(`\n### usage_logs for ${sub}  (http ${u.status})\n  ${u.json}`);
}
