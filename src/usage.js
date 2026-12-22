const fs = require('node:fs/promises');
const path = require('node:path');

const MINUTE = 60_000;
const PERIODS = { fiveHour: 300, weekly: 10080 };
const TAIL_LIMIT = 512 * 1024;

function windowFrom(value, resetAt = null) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) return null;
  return { remaining: Math.round((100 - value) * 10) / 10, resetAt };
}

function parseCodexTail(text) {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line.includes('"token_count"') || !line.includes('"rate_limits"')) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    const rates = row?.payload?.rate_limits, at = Date.parse(row?.timestamp);
    if (row?.type !== 'event_msg' || row.payload?.type !== 'token_count' || !rates || !Number.isFinite(at)) continue;
    if (rates.limit_id && rates.limit_id !== 'codex') continue;
    const windows = {};
    for (const w of [rates.primary, rates.secondary]) {
      if (!w) continue;
      for (const [key, minutes] of Object.entries(PERIODS)) {
        if (w.window_minutes !== minutes && w.window_minutes !== minutes - 1) continue;
        const resetAt = Number.isFinite(w.resets_at) && w.resets_at > 0 ? w.resets_at * 1000 : null;
        const entry = windowFrom(w.used_percent, resetAt);
        if (entry) windows[key] = entry;
      }
    }
    if (Object.keys(windows).length) return { at, windows };
  }
  return null;
}

async function tail(file) {
  const handle = await fs.open(file, 'r');
  try {
    const { size } = await handle.stat(), offset = Math.max(0, size - TAIL_LIMIT);
    const buffer = Buffer.alloc(size - offset);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset);
    const data = buffer.toString('utf8', 0, bytesRead);
    return offset ? data.slice(data.indexOf('\n') + 1) : data;
  } finally { await handle.close(); }
}

async function readCodexUsage(root, now = new Date()) {
  const day = new Date(now);
  const files = [];
  for (let i = 0; i < 8; i++, day.setDate(day.getDate() - 1)) {
    const pad = (n) => String(n).padStart(2, '0');
    const dir = path.join(root, String(day.getFullYear()), pad(day.getMonth() + 1), pad(day.getDate()));
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.isFile() && /^rollout-.*\.jsonl$/.test(entry.name)) files.push(path.join(dir, entry.name));
    }
  }
  const candidates = await Promise.all(files.map(async (file) => {
    try { return { file, modified: (await fs.stat(file)).mtimeMs }; } catch { return null; }
  }));
  const newest = candidates.filter(Boolean).sort((a, b) => b.modified - a.modified).slice(0, 8);
  let latest = null;
  for (const { file, modified } of newest) {
    if (latest && modified < latest.at) break;
    const result = await tail(file).then(parseCodexTail).catch(() => null);
    if (result && (!latest || result.at > latest.at)) latest = result;
  }
  return latest;
}

function manualClaude(values, at = Date.now()) {
  const windows = {};
  for (const key of Object.keys(PERIODS)) {
    const value = values?.[key];
    if (!value || value.used === null) continue;
    const resetAt = value.resetAt;
    if (resetAt !== null && (!Number.isFinite(resetAt) || resetAt <= at)) throw Error('重置時間須晚於現在。');
    const entry = windowFrom(value.used, resetAt);
    if (!entry) throw Error('已使用百分比須介於 0 和 100。');
    windows[key] = entry;
  }
  return Object.keys(windows).length ? { at, windows } : null;
}

function usageView(snapshot, now = Date.now()) {
  const windows = {};
  for (const [key, minutes] of Object.entries(PERIODS)) {
    const current = snapshot?.windows?.[key];
    const expires = current?.resetAt ?? (snapshot?.at + minutes * MINUTE);
    windows[key] = current ? { ...current, expired: expires <= now } : null;
  }
  return { at: snapshot?.at ?? null, windows };
}

async function readClaudeUsage(file) {
  let handle;
  try {
    handle = await fs.open(file, 'r');
    const bytes = Buffer.alloc(4097);
    const { bytesRead } = await handle.read(bytes);
    if (!bytesRead || bytesRead >= bytes.length) return null;
    const row = JSON.parse(bytes.toString('utf8', 0, bytesRead));
    if (!Number.isFinite(row?.at) || row.at <= 0 || !Array.isArray(row.windows)) return null;
    const windows = {};
    for (const w of row.windows) {
      const name = w?.kind === 'five_hour' ? 'fiveHour' : w?.kind === 'seven_day' ? 'weekly' : null;
      const at = typeof w?.resetsAt === 'string' ? Date.parse(w.resetsAt) : NaN;
      const entry = windowFrom(w?.percentUsed, Number.isFinite(at) ? at : null);
      if (name && entry) windows[name] = entry;
    }
    return Object.keys(windows).length ? { at: row.at, windows } : null;
  } catch { return null; }
  finally { if (handle) await handle.close(); }
}

module.exports = { parseCodexTail, readCodexUsage, readClaudeUsage, manualClaude, usageView };
