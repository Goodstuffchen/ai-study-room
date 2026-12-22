// 有些結束方式 Codex 不會送 hook（例如額度用完）。從本機對話檔最後一段找「這一輪怎麼結束的」。
// 只看事件種類、時間和錯誤代碼，不取出對話內容。
// 另外讀目前的核准設定：開「代我核准」時 Codex 不會問使用者，請求核准就不算在等人。
const fs = require('node:fs/promises');
const path = require('node:path');
const TAIL = 64 * 1024;
const pad = (n) => String(n).padStart(2, '0');
const files = new Map(); // 對話編號 -> { file, modified, result }

function parseTurnEnd(text) {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!/"(task_started|task_complete|turn_aborted)"/.test(lines[i])) continue;
    let row;
    try { row = JSON.parse(lines[i]); } catch { continue; }
    const p = row?.payload, at = Date.parse(row?.timestamp);
    if (row?.type !== 'event_msg' || !Number.isFinite(at)) continue;
    if (p?.type === 'task_started') return null; // 新的一輪正在跑
    if (p?.type === 'turn_aborted') return { type: 'interrupt', at };
    if (p?.type !== 'task_complete') continue;
    if (!p.error) return { type: 'stop', at };
    return { type: 'error', at, reason: p.error.codex_error_info === 'usage_limit_exceeded' ? 'limit' : null };
  }
  return null;
}

// 對話編號（UUIDv7）開頭就是建立時間，可以直接找到存放的日期資料夾
async function locate(root, sid) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f-]{21}$/i.test(sid)) return null;
  const born = parseInt(sid.replace('-', '').slice(0, 12), 16);
  for (const shift of [0, -1, 1]) {
    const d = new Date(born);
    d.setDate(d.getDate() + shift);
    const dir = path.join(root, String(d.getFullYear()), pad(d.getMonth() + 1), pad(d.getDate()));
    const name = (await fs.readdir(dir).catch(() => [])).find((n) => n.startsWith('rollout-') && n.endsWith(`-${sid}.jsonl`));
    if (name) return path.join(dir, name);
  }
  return null;
}

async function readTurnEnd(root, sid) {
  const known = files.get(sid) || {}, file = known.file || await locate(root, sid);
  if (!file) return null;
  try {
    const handle = await fs.open(file, 'r');
    try {
      const { size, mtimeMs } = await handle.stat();
      if (known.modified === mtimeMs && known.size === size) return known.result;
      const buffer = Buffer.alloc(Math.min(size, TAIL));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, size - buffer.length);
      const result = parseTurnEnd(buffer.toString('utf8', 0, bytesRead));
      files.set(sid, { file, modified: mtimeMs, size, result });
      return result;
    } finally { await handle.close(); }
  } catch { files.delete(sid); return null; }
}
// 每一輪開始時 Codex 會寫一筆 turn_context，只取其中的核准方式
function parseApproval(text) {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"turn_context"')) continue;
    let row;
    try { row = JSON.parse(lines[i]); } catch { continue; }
    if (row?.type !== 'turn_context') continue;
    const policy = row.payload?.approval_policy, reviewer = row.payload?.approvals_reviewer;
    return { auto: policy === 'never' || (typeof reviewer === 'string' && reviewer !== 'user') };
  }
  return null;
}

// 一輪很長時 turn_context 會在前面，從尾端往前逐步加大讀取範圍
const APPROVAL_MAX = 16 * 1024 * 1024;
async function readApproval(root, sid) {
  const file = files.get(sid)?.file || await locate(root, sid);
  if (!file) return null;
  try {
    const handle = await fs.open(file, 'r');
    try {
      const { size } = await handle.stat();
      for (let span = 256 * 1024; ; span *= 4) {
        const length = Math.min(size, span, APPROVAL_MAX), buffer = Buffer.alloc(length);
        const { bytesRead } = await handle.read(buffer, 0, length, size - length);
        const result = parseApproval(buffer.toString('utf8', 0, bytesRead));
        if (result || length >= size || length >= APPROVAL_MAX) return result;
      }
    } finally { await handle.close(); }
  } catch { return null; }
}
module.exports = { parseTurnEnd, readTurnEnd, parseApproval, readApproval };
