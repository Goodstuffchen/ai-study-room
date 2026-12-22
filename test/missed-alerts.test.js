// 漏報和誤報的回歸測試，每一項都是 2026-12-21 模擬時實際出現過的問題。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Study } = require('../src/core');
const { Notifier } = require('../src/notifier');
const { translate } = require('../src/adapters');
const { parseTurnEnd, readTurnEnd, parseApproval, readApproval } = require('../src/codex-turn');
const { fakeAgent } = require('../tools/fake');
const hooks = require('../src/hooks');
const { DatabaseSync } = require('node:sqlite');
const { FILE, openJournal, RETAIN } = require('../src/journal');
const SEC = 1000, MIN = 60 * SEC;

function world(saved, t = new Date(2026, 11, 21, 14).getTime(), log = []) {
  const w = { t, log, sent: [] };
  w.study = new Study({ now: () => w.t, saved });
  w.note = new Notifier({ now: () => w.t, send: (m) => w.sent.push(m.title) });
  w.all = () => { const v = w.study.view(); return [...v.shown, ...v.more]; };
  w.step = () => {
    w.study.tick();
    // 和 main.js 的 notifyItems 相同
    w.note.update(w.all().flatMap((a) => (a.waits.length ? a.waits.map((x) => ({ ...x, id: a.id, kind: 'wait', name: a.name }))
      : a.status === 'error' ? [{ key: `${a.id}!${a.since}`, id: a.id, kind: 'error', name: a.name, warm: !a.seen, reason: a.reason }] : [])));
  };
  w.go = (ms) => { for (const end = w.t + ms; w.t < end;) { w.t += SEC; w.step(); } };
  w.miss = (...l) => { for (const { agent, raw } of l) { const e = translate(agent, raw); if (e) w.log.push({ ...e, at: w.t, receipt: w.log.length + 1 }); } };
  w.send = (...l) => { const n = w.log.length; w.miss(...l); for (const e of w.log.slice(n)) w.study.handle(e); };
  w.reopen = (later = 0) => { const x = world(JSON.parse(JSON.stringify(w.study.save())), w.t + later, w.log); x.study.recover(x.log); x.step(); return x; };
  return w;
}
const C = () => fakeAgent('claude', 'a', 'F'), X = () => fakeAgent('codex', 'x', 'F');

test('做完還沒看就重開：結果還在，不重複計算', () => {
  const w = world(), c = C(); w.send(c.prompt()); w.go(5 * MIN); w.send(c.stop()); w.go(10 * MIN);
  const x = w.reopen(MIN); assert.equal(x.all()[0].status, 'rest'); assert.equal(x.study.shelfBooks().length, 1);
  x.go(20 * MIN); assert.equal(x.study.view().unread.length, 1);
  const y = x.reopen(MIN); assert.equal(y.study.view().unread.length, 1); assert.equal(y.study.shelfBooks().length, 1);
});
test('看過或清掉的結果，重開後不會又冒出來', () => {
  const w = world(), c = C(); w.send(c.prompt()); w.go(5 * MIN); w.send(c.stop()); w.study.markSeen(c.id);
  assert.equal(w.reopen(40 * MIN).study.view().unread.length, 0);
  const v = world(); v.send(c.prompt()); v.go(5 * MIN); v.send(c.stop()); v.go(31 * MIN); v.study.clearUnread();
  assert.equal(v.reopen(MIN).study.view().unread.length, 0);
});
test('書房關著時做完或出錯：剛剛的看得到角色，較久的留下記號', () => {
  const w = world(), c = C(), e = fakeAgent('claude', 'b', 'G'); w.miss(c.prompt(), e.prompt()); w.t += 5 * MIN; w.miss(c.stop(), e.error());
  assert.deepEqual(w.reopen(MIN).all().map((a) => a.status).sort(), ['done', 'error']);
  const late = w.reopen(3 * 60 * MIN).study.view();
  assert.equal(late.unread.length, 2); assert.equal(late.unread.filter((u) => u.error).length, 1); assert.equal(late.books, 1);
});
test('昨天的結果換日後不補回', () => {
  const w = world(), c = C(); w.miss(c.prompt()); w.t += 5 * MIN; w.miss(c.stop());
  const v = w.reopen(18 * 60 * MIN).study.view(); assert.equal(v.unread.length, 0); assert.equal(v.books, 0);
});
test('子任務等到逾時才算做完，重開後的時間一致', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.subStart('s')); w.go(MIN); w.send(c.stop()); w.go(12 * MIN); w.study.markSeen(c.id);
  const x = w.reopen(MIN); assert.equal(x.all()[0].text, '做完了・4 分前'); assert.equal(x.all()[0].seen, true);
});
test('工作到一半沒消息，離開時留下記號；有新消息就收掉', () => {
  const w = world(), x = X(); w.send(x.prompt()); w.go(61 * MIN);
  assert.equal(w.study.view().unread[0].lost, true); assert.equal(w.reopen(MIN).study.view().unread.length, 1);
  w.send(x.pre('Bash', 'q')); assert.equal(w.study.view().unread.length, 0); assert.equal(w.all()[0].status, 'working');
});
test('子任務在等我時傳新訊息，等待還在', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.subStart('s'), c.pre('Bash', 'p', 's'), c.ask('Bash', 's')); w.go(5 * SEC); w.send(c.stop(), c.prompt()); w.go(5 * SEC);
  assert.equal(w.all()[0].status, 'waiting'); w.send(c.post('Bash', 'p', 's')); assert.equal(w.all()[0].status, 'working');
});
test('隱藏的資料夾，等我時照樣出現並通知，處理完又藏起來', () => {
  const w = world(), c = C(); w.send(c.prompt()); w.study.hideFolder('F'); w.go(MIN); assert.equal(w.all().length, 0);
  w.send(c.pre('Bash', 'p'), c.ask('Bash')); w.go(5 * SEC); assert.equal(w.all()[0].status, 'waiting'); assert.equal(w.sent.length, 1);
  w.send(c.post('Bash', 'p')); assert.equal(w.all().length, 0);
});
test('同一次等待最多通知兩次，點過去看過也一樣；執行指令久了會說明兩種可能', () => {
  for (const look of [true, false]) {
    const w = world(), c = C(); w.send(c.prompt(), c.pre('Bash', 'p'), c.ask('Bash')); w.go(10 * SEC); if (look) w.study.markSeen(c.id);
    w.go(60 * MIN); assert.equal(w.sent.length, 2); assert.match(w.all()[0].text, /^等你或仍在跑/);
  }
  const w = world(), c = C(); w.send(c.prompt(), c.pre('AskUserQuestion', 'p')); w.go(20 * MIN); assert.match(w.all()[0].text, /^等你回應/);
});
test('跨週末重開仍顯示未結案的等待，原事件已清掉且不會再通知', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-weekend-'));
  const friday = new Date(2026, 11, 18, 16).getTime(), monday = friday + 3 * RETAIN;
  const db = openJournal(home);
  t.after(() => { db.close(); fs.rmSync(home, { recursive: true, force: true }); });
  const x = X();
  for (const event of [x.pre('Bash', 'first'), x.ask('Bash')]) db.append(translate(event.agent, event.raw), friday);
  const first = db.read(0, friday + MIN, true);
  const original = world({}, friday + MIN);
  original.study.recover(first.events, first.waits);
  original.step();
  assert.equal(original.sent.length, 1);
  db.markNotified(original.all()[0].waitKeys);

  db.prune(monday);
  const weekend = db.read(0, monday, true);
  assert.deepEqual(weekend.events, []);
  const disk = new DatabaseSync(path.join(home, FILE), { readOnly: true });
  try { assert.equal(disk.prepare('SELECT COUNT(*) AS n FROM events').get().n, 0); }
  finally { disk.close(); }
  const reopened = world(original.study.save(), monday);
  reopened.study.recover(weekend.events, weekend.waits);
  reopened.go(10 * MIN);
  assert.equal(reopened.all()[0]?.status, 'waiting');
  assert.match(reopened.all()[0].text, /^等待未結案/);
  assert.deepEqual(reopened.sent, []);

  const end = x.post('Bash', 'first');
  db.append(translate(end.agent, end.raw), monday);
  const finished = db.read(0, monday + MIN, true);
  assert.deepEqual(finished.waits, []);
  const after = world({}, monday + MIN);
  after.study.recover(finished.events, finished.waits);
  after.step();
  assert.equal(after.study.view().urgent, false);
});
test('跨週末分別處理同一對話的兩個等待，手動結案後也不再補回', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-two-waits-'));
  const friday = Date.now() - 3 * RETAIN, monday = Date.now();
  let db;
  t.after(() => { db?.close(); fs.rmSync(home, { recursive: true, force: true }); });
  const codex = X();
  const record = (db, event, at) => db.append(translate(event.agent, event.raw), at);
  db = openJournal(home);
  record(db, codex.ask('Bash'), friday);
  record(db, codex.pre('Bash', 'first'), friday + 20);
  record(db, codex.pre('Bash', 'second'), friday + 3000);
  record(db, codex.ask('Bash'), friday + 3010);
  db.prune(monday);
  db.close();
  db = null;

  db = openJournal(home);
  assert.deepEqual(db.read(0, monday, true).waits.map((w) => w.toolId), ['first', 'second']);
  record(db, codex.post('Bash', 'unrelated'), monday);
  assert.equal(db.read(0, monday, true).waits.length, 2);
  record(db, codex.ev('PermissionDenied', { tool_name: 'Bash', tool_use_id: 'first' }), monday);
  const batch = db.read(0, monday, true);
  assert.deepEqual(batch.waits.map((w) => w.toolId), ['second']);
  const w = world({}, monday);
  w.study.recover(batch.events, batch.waits);
  w.step();
  assert.equal(w.sent.length, 1); // 從未通知過的等待仍可第一次提醒。
  db.dismiss(w.study.markHandled(codex.id));
  assert.deepEqual(db.read(0, monday, true).waits, []);
  const recent = codex.ev('PermissionRequest', { tool_name: 'Bash', tool_use_id: 'third' });
  record(db, recent, monday);
  const recentBatch = db.read(0, monday + MIN, true);
  const first = world({}, monday + MIN);
  first.study.recover(recentBatch.events, recentBatch.waits);
  db.dismiss(first.study.markHandled(codex.id));
  const finalBatch = db.read(0, monday + 2 * MIN, true);
  const reopened = world({}, monday + 2 * MIN);
  reopened.study.recover(finalBatch.events, finalBatch.waits);
  assert.equal(reopened.study.view().urgent, false);
});
test('升級舊事件庫時只補最近且未結案的等待，避免重送舊通知', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-old-waits-'));
  const old = new DatabaseSync(path.join(home, FILE));
  const now = Date.now();
  old.exec('CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, body TEXT NOT NULL)');
  const append = old.prepare('INSERT INTO events (at, body) VALUES (?, ?)');
  const record = (session, type, age) => append.run(now - age, JSON.stringify({
    session, type, agent: 'claude', folder: '稿件', tool: 'Bash', toolId: 'command', toolKind: 'run',
  }));
  record('claude:expired', 'wait', RETAIN + MIN);
  record('claude:closed', 'wait', 10 * MIN);
  record('claude:active', 'wait', 8 * MIN);
  record('claude:closed', 'toolEnd', 3 * MIN);
  old.close();
  const db = openJournal(home);
  t.after(() => { db.close(); fs.rmSync(home, { recursive: true, force: true }); });
  const batch = db.read(0, now, true);
  assert.deepEqual(batch.waits.map(({ session, notified }) => ({ session, notified })), [{ session: 'claude:active', notified: true }]);
  const reopened = world({}, now);
  reopened.study.recover(batch.events, batch.waits);
  reopened.step();
  assert.equal(reopened.study.view().urgent, true);
  assert.deepEqual(reopened.sent, []);
});
test('做完後很久才被叫醒，閒著的時間不算', () => {
  const w = world(), c = C(); w.send(c.prompt()); w.go(2 * MIN); w.send(c.stop()); w.go(120 * MIN); w.send(c.auto()); w.go(MIN);
  assert.equal(w.all()[0].text, '工作中・3 分'); w.send(c.stop());
  assert.deepEqual(w.study.shelfBooks(), [{ agent: 'claude', minutes: 3, kind: 'other', folder: w.study.day.books[0].folder }]); assert.equal(w.all()[0].elapsedMinutes, 3);
});
test('Codex 額度用完：立刻顯示並通知一次，看過後重開不再通知', () => {
  const w = world(), x = X(); w.send(x.prompt()); w.go(5 * MIN);
  const end = { type: 'error', at: w.t, reason: 'limit' }; w.go(6 * SEC);
  assert.equal(w.study.confirm(x.id, end), true); w.go(5 * SEC); assert.equal(w.study.confirm(x.id, end), false);
  assert.equal(w.all()[0].text, '額度用完・剛剛'); assert.deepEqual(w.sent, ['F 額度用完，停下來了']); assert.equal(w.study.view().books, 0);
  w.study.markSeen(x.id); const y = w.reopen(10 * SEC); y.study.confirm(x.id, end); y.go(MIN); assert.equal(y.sent.length, 0);
  w.send(x.prompt()); assert.equal(w.study.confirm(x.id, end), false); assert.equal(w.all()[0].status, 'working');
});
test('Codex 紀錄：只認最後一輪怎麼結束', () => {
  const row = (type, more = {}) => JSON.stringify({ timestamp: '2026-12-20T09:52:47Z', type: 'event_msg', payload: { type, ...more } });
  const limit = row('task_complete', { error: { message: 'PRIVATE', codex_error_info: 'usage_limit_exceeded' } }), at = Date.parse('2026-12-20T09:52:47Z');
  assert.deepEqual(parseTurnEnd([row('task_started'), limit].join('\n')), { type: 'error', at, reason: 'limit' });
  assert.equal(parseTurnEnd([limit, row('task_started')].join('\n')), null);
  assert.equal(parseTurnEnd(row('turn_aborted')).type, 'interrupt'); assert.equal(parseTurnEnd(row('task_complete')).type, 'stop');
  assert.equal(parseTurnEnd('{"task_complete" 半行'), null);
});
test('從對話編號找到 Codex 紀錄檔，檔案更新後會重讀', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-turn-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const born = new Date(2026, 11, 20, 12).getTime(), hex = born.toString(16).padStart(12, '0'), sid = `${hex.slice(0, 8)}-${hex.slice(8)}-7012-bc8a-533b9303c835`;
  const dir = path.join(root, '2026', '12', '20'), file = path.join(dir, `rollout-2026-12-20T12-00-00-${sid}.jsonl`); fs.mkdirSync(dir, { recursive: true });
  const row = (type) => JSON.stringify({ timestamp: '2026-12-20T09:52:47Z', type: 'event_msg', payload: { type } }) + '\n';
  fs.writeFileSync(file, row('task_started')); assert.equal(await readTurnEnd(root, sid), null);
  fs.appendFileSync(file, row('turn_aborted')); assert.equal((await readTurnEnd(root, sid)).type, 'interrupt');
  assert.equal(await readTurnEnd(root, '../../x'), null);
});
test('更新紀錄程式時不動兩邊的設定，沒安裝過就不放', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-sync-')); t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  hooks.syncRecorder(home); assert.equal(fs.existsSync(path.join(home, '.ai-study')), false);
  hooks.install('codex', home); const p = hooks.places(home), before = fs.readFileSync(p.codex, 'utf8'), f = path.join(p.base, 'adapters.js');
  fs.writeFileSync(f, 'old'); hooks.syncRecorder(home);
  assert.equal(fs.readFileSync(f, 'utf8'), fs.readFileSync(path.join(__dirname, '../src/adapters.js'), 'utf8')); assert.equal(fs.readFileSync(p.codex, 'utf8'), before);
});

// 2026-12-22 實測：Codex 開「代我核准」時仍送 PermissionRequest，4 秒後自動核准
const ctx = (policy, reviewer) => JSON.stringify({ timestamp: '2026-12-22T02:14:41Z', type: 'turn_context', payload: { cwd: 'C:/秘密', approval_policy: policy, approvals_reviewer: reviewer, user_instructions: '內容' } });
test('Codex 紀錄：讀出目前的核准設定，以最後一輪為準', () => {
  assert.deepEqual(parseApproval([ctx('on-request', 'user'), ctx('never', 'auto_review')].join('\n')), { auto: true });
  assert.deepEqual(parseApproval([ctx('never', 'auto_review'), ctx('on-request', 'user')].join('\n')), { auto: false });
  assert.deepEqual(parseApproval(ctx('on-request', undefined)), { auto: false });
  assert.equal(parseApproval('{"type":"event_msg"}'), null);
});
test('從 Codex 紀錄檔讀核准設定，前面很長也找得到', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-ap-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sid = '01a2a0f2-0000-7000-8000-000000000001', born = new Date(parseInt('01a2a0f20000', 16)), pad = (n) => String(n).padStart(2, '0');
  const dir = path.join(root, String(born.getFullYear()), pad(born.getMonth() + 1), pad(born.getDate())); fs.mkdirSync(dir, { recursive: true });
  const filler = Array.from({ length: 3000 }, () => JSON.stringify({ type: 'response_item', payload: { text: 'x'.repeat(200) } }));
  fs.writeFileSync(path.join(dir, `rollout-x-${sid}.jsonl`), [ctx('never', 'auto_review'), ...filler].join('\n'));
  assert.deepEqual(await readApproval(root, sid), { auto: true });
  assert.equal(await readApproval(root, '01a2a0f2-0000-7000-8000-00000000ffff'), null);
});
test('Codex 自動核准的請求不算等你，也不通知', () => {
  const w = world(), x = X();
  w.send(x.prompt(), x.ask('Bash'), x.pre('Bash', 'b1'));
  w.study.markAuto(x.id, true); w.go(10 * SEC);
  assert.equal(w.sent.length, 0); assert.notEqual(w.all()[0].status, 'waiting');
  // 設定讀不到或是要問使用者時，照常提醒
  const v = world(); v.send(x.prompt(), x.ask('Bash')); v.study.markAuto(x.id, false); v.go(10 * SEC);
  assert.equal(v.sent.length, 1); assert.equal(v.all()[0].status, 'waiting');
  assert.deepEqual(v.study.uncheckedWaits(), []);
  const u = world(); u.send(x.prompt(), x.ask('Bash')); assert.deepEqual(u.study.uncheckedWaits(), [x.id]);
});
