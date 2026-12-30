// Turns the Worker's per-event KV records into the monthly summary the report renders.
//
// The Worker writes one immutable KV key per telemetry event because Cloudflare KV has no atomic
// increment: a single shared value that every event reads, edits and writes back drops concurrent
// events (measured on production on 2026-12-30 — ten accepted events left one trace). Everything that
// needs a total therefore adds the records up here, in one place, for the report and for the tests.

export function telemetryEventPrefix(month) {
  return `metrics:v1:evt:${month}:`;
}

export function emptySummary(month) {
  return { month, events: {}, tools: {}, pages: {}, errors: {}, days: {}, updatedAt: '' };
}

function emptyTool() {
  return { open: 0, run: 0, success: 0, error: 0, warning: 0, download: 0, durationMs: 0, durationCount: 0 };
}

const TOOL_FIELD = {
  tool_open: 'open',
  tool_run: 'run',
  tool_success: 'success',
  tool_error: 'error',
  tool_warning: 'warning',
  download_click: 'download',
};

export function aggregateTelemetry(records) {
  const sorted = [...records].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const summary = emptySummary(sorted.length ? String(sorted[0].at).slice(0, 7) : '');

  for (const record of sorted) {
    if (!record || !record.event) continue;
    summary.events[record.event] = (summary.events[record.event] || 0) + 1;
    if (record.at > summary.updatedAt) summary.updatedAt = record.at;

    if (record.event === 'page_view' && record.page) summary.pages[record.page] = (summary.pages[record.page] || 0) + 1;
    if (record.kind && (record.event === 'tool_error' || record.event === 'js_error')) {
      summary.errors[record.kind] = (summary.errors[record.kind] || 0) + 1;
    }

    if (record.tool) {
      if (!summary.tools[record.tool]) summary.tools[record.tool] = emptyTool();
      const tool = summary.tools[record.tool];
      const field = TOOL_FIELD[record.event];
      if (field) tool[field] += 1;
      if (typeof record.durationMs === 'number') {
        tool.durationMs += record.durationMs;
        tool.durationCount += 1;
      }
    }

    const day = String(record.at || '').slice(0, 10);
    if (!day) continue;
    if (!summary.days[day]) summary.days[day] = { events: {}, visitors: [] };
    const dayStat = summary.days[day];
    dayStat.events[record.event] = (dayStat.events[record.event] || 0) + 1;
    if (record.visitor && !dayStat.visitors.includes(record.visitor)) dayStat.visitors.push(record.visitor);
  }

  return summary;
}
