// 只記 hooks 轉接後的欄位。按寫入順序讀取，並用原始接收時間還原狀態。
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { trackWait } = require('./waits');

const RETAIN = 24 * 60 * 60 * 1000;
const FILE = 'task-events.sqlite';
const TYPES = new Set(['prompt', 'autoPrompt', 'toolStart', 'toolEnd', 'wait', 'waitNotice',
  'subStart', 'subStop', 'stop', 'error', 'interrupt', 'end']);
const KINDS = new Set(['search', 'edit', 'run', 'other']);
const opaque = (s) => typeof s === 'string' && /^[\w.:-]{1,160}$/.test(s) ? s : null;
const TRACK = new Set(['wait', 'waitNotice', 'toolStart', 'toolEnd', 'prompt', 'stop', 'error', 'interrupt', 'subStop', 'end']);

function clean(e) {
  if (!e || !['claude', 'codex'].includes(e.agent) || !TYPES.has(e.type)) return null;
  const session = opaque(e.session);
  if (!session?.startsWith(e.agent + ':')) return null;
  const sub = opaque(e.sub);
  if ((e.type === 'subStart' || e.type === 'subStop') && !sub) return null;
  return { agent: e.agent, type: e.type, session, sub, tool: opaque(e.tool), toolId: opaque(e.toolId),
    ...(e.reason === 'limit' ? { reason: 'limit' } : {}),
    toolKind: KINDS.has(e.toolKind) ? e.toolKind : null, folder: path.win32.basename(String(e.folder || '未命名')).slice(0, 255) };
}

// 檔案損壞（SQLITE_CORRUPT）或根本不是資料庫（SQLITE_NOTADB）。這些事件本來就只留 24 小時，直接重建
const broken = (e) => e?.code === 'ERR_SQLITE_ERROR' && [11, 26].includes(e.errcode & 255);
function resetJournal(base) { for (const tail of ['', '-wal', '-shm']) fs.rmSync(path.join(base, FILE + tail), { force: true }); }
function openJournal(base, wait) {
  try { return open(base, wait); } catch (e) {
    if (!broken(e)) throw e;
    resetJournal(base);
    // 編號接著時間往後排，不和壞掉之前的重複，否則新的等待會被當成已經通知過
    return open(base, wait, Date.now());
  }
}
// wait：資料庫忙碌時最多等多久。書房在畫面執行緒讀取，只等一下；hook 可以等久一點
function open(base, wait = 300, first = 0) {
  const db = new DatabaseSync(path.join(base, FILE));
  try {
    db.exec(`
      PRAGMA busy_timeout = ${wait};
      PRAGMA journal_mode = WAL;
      PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at INTEGER NOT NULL,
        body TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS events_time ON events(at);
      CREATE TABLE IF NOT EXISTS maintenance (id INTEGER PRIMARY KEY, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS pending_waits (
        receipt INTEGER PRIMARY KEY, session TEXT NOT NULL, folder TEXT NOT NULL, at INTEGER NOT NULL,
        sub TEXT, tool TEXT, tool_id TEXT, run INTEGER NOT NULL, notified INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS pending_waits_session ON pending_waits(session);
    `);
    if (first) db.prepare("INSERT INTO sqlite_sequence(name, seq) VALUES ('events', ?)").run(first);
    const append = db.prepare('INSERT INTO events(at, body) VALUES (?, ?)');
    const latest = db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM events');
    const select = db.prepare('SELECT id, at, body FROM events WHERE id > ? AND id <= ? AND at >= ? ORDER BY id');
    const oldest = db.prepare('SELECT at FROM events ORDER BY at LIMIT 1');
    const prune = db.prepare('DELETE FROM events WHERE at < ?');
    const migrated = db.prepare('SELECT 1 FROM maintenance WHERE id = 2');
    const markMigrated = db.prepare('INSERT INTO maintenance VALUES (2, ?)');
    const forSession = db.prepare('SELECT * FROM pending_waits WHERE session = ? ORDER BY receipt');
    const allWaits = db.prepare('SELECT * FROM pending_waits ORDER BY receipt');
    const insertWait = db.prepare(`
      INSERT INTO pending_waits(receipt, session, folder, at, sub, tool, tool_id, run, notified)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const linkTool = db.prepare('UPDATE pending_waits SET tool = ?, tool_id = ?, run = ? WHERE receipt = ?');
    const deleteWait = db.prepare('DELETE FROM pending_waits WHERE receipt = ?');
    const notifyWait = db.prepare('UPDATE pending_waits SET notified = 1 WHERE receipt = ? AND notified = 0');
    const context = db.prepare(`
      SELECT id, at, body FROM events WHERE at >= ? AND id < ? AND json_extract(body, '$.session') = ? ORDER BY id
    `);
    const eventFrom = (row) => {
      try {
        const e = clean(JSON.parse(row.body));
        return e && { ...e, at: row.at, receipt: row.id };
      } catch { return null; }
    };
    const waitFrom = (row) => ({
      key: row.receipt, receipt: row.receipt, session: row.session, agent: row.session.split(':')[0],
      folder: row.folder, at: row.at, sub: row.sub, tool: row.tool, toolId: row.tool_id,
      run: Boolean(row.run), notified: Boolean(row.notified),
    });
    function transaction(mode, work) {
      db.exec(mode);
      try {
        const result = work();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
    function saveWait(w, e, notified = false) {
      insertWait.run(w.key, e.session, e.folder, w.at, w.sub, w.tool, w.toolId, Number(w.run), Number(notified));
    }
    function updateWaits(e) {
      if (!TRACK.has(e.type)) return;
      const before = forSession.all(e.session).map(waitFrom);
      const state = { waits: before.map((w) => ({ ...w })), open: new Map() };
      if (e.type === 'wait' && !e.toolId) {
        // 有些 PermissionRequest 沒有工具編號。只用最近的事件找先到的 PreToolUse。
        const recent = { waits: [], open: state.open };
        for (const row of context.all(e.at - RETAIN, e.receipt, e.session)) {
          const prior = eventFrom(row);
          if (prior) trackWait(recent, prior, () => prior.receipt);
        }
      }
      trackWait(state, e, () => e.receipt);
      for (const old of before) {
        const active = state.waits.find((w) => w.key === old.key);
        if (!active) deleteWait.run(old.key);
        else if (active.toolId !== old.toolId || active.tool !== old.tool || active.run !== old.run) {
          linkTool.run(active.tool, active.toolId, Number(active.run), old.key);
        }
      }
      for (const w of state.waits) if (w.key === e.receipt) saveWait(w, e);
    }
    function updateKeys(keys, statement) {
      const receipts = keys.filter((key) => /^receipt:\d+$/.test(key)).map((key) => Number(key.slice(8)));
      if (receipts.length) transaction('BEGIN IMMEDIATE', () => {
        for (const id of receipts) statement.run(id);
      });
    }
    if (!migrated.get()) transaction('BEGIN IMMEDIATE', () => {
      if (migrated.get()) return;
      const now = Date.now();
      const states = new Map();
      for (const row of select.all(0, latest.get().id, now - RETAIN)) {
        const e = eventFrom(row);
        if (!e || !TRACK.has(e.type)) continue;
        if (!states.has(e.session)) states.set(e.session, { identity: e, waits: [], open: new Map() });
        trackWait(states.get(e.session), e, () => e.receipt);
      }
      // 舊版沒有通知紀錄。升級時先恢復畫面，避免把用戶可能已經看過的通知再送一次。
      for (const s of states.values()) for (const w of s.waits) saveWait(w, s.identity, true);
      markMigrated.run(now);
    });
    return {
      append(event, at = Date.now()) {
        const safe = clean(event);
        if (!safe) return false;
        transaction('BEGIN IMMEDIATE', () => {
          const receipt = append.run(at, JSON.stringify(safe)).lastInsertRowid;
          updateWaits({ ...safe, at, receipt });
          this.prune(at);
        });
        return true;
      },
      read(after, now = Date.now(), includeWaits = false) {
        const snapshot = () => {
          const next = Math.max(after, latest.get().id);
          const events = select.all(after, next, now - RETAIN).map(eventFrom).filter(Boolean);
          return { next, events, ...(includeWaits ? { waits: allWaits.all().map(waitFrom) } : {}) };
        };
        return includeWaits ? transaction('BEGIN', snapshot) : snapshot();
      },
      markNotified(keys) { updateKeys(keys, notifyWait); },
      dismiss(keys) { updateKeys(keys, deleteWait); },
      prune(now = Date.now()) {
        const cutoff = now - RETAIN;
        if (oldest.get()?.at < cutoff) prune.run(cutoff);
      },
      close() { db.close(); },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}

module.exports = { FILE, RETAIN, openJournal, resetJournal, broken };
