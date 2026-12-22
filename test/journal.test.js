const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Study } = require('../src/core');
const { openJournal, RETAIN } = require('../src/journal');
const MIN = 60_000, START = Date.now() - 8 * MIN;

const event = (id, type, extra = {}) => ({ session: `claude:${id}`, agent: 'claude', type, folder: '稿件', ...extra });
function folder() {
  const temp = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(temp, 'ai-study-journal-'));
  assert.equal(path.dirname(fs.realpathSync(dir)), temp);
  return dir;
}

test('書房未開啟時的任務、等待和結果可補回，已處理的等待不會誤報', (t) => {
  const dir = folder(), db = openJournal(dir);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (const id of ['working', 'waiting', 'accepted', 'done', 'ended', 'reviewed']) db.append(event(id, 'prompt'), START);
  for (const id of ['waiting', 'accepted', 'done', 'ended', 'reviewed']) {
    db.append(event(id, 'wait', { tool: 'Bash', toolId: 'task-1' }), START + MIN);
  }
  db.append(event('accepted', 'toolEnd', { tool: 'Bash', toolId: 'task-1' }), START + 2 * MIN);
  db.append(event('done', 'stop'), START + 2 * MIN);
  db.append(event('ended', 'end'), START + 2 * MIN);

  const now = () => START + 3 * MIN, { events, next } = db.read(0, now());
  const first = new Study({ now });
  first.recover(events);
  const states = (study) => Object.fromEntries([...study.view().shown, ...study.view().more].map((a) => [a.id, a.status]));
  assert.deepEqual(states(first), {
    'claude:waiting': 'waiting', 'claude:reviewed': 'waiting', 'claude:working': 'working', 'claude:accepted': 'working', 'claude:done': 'done',
  });
  assert.match(first.view().shown[0].text, /等了 2 分/);
  assert.equal(first.shelfBooks().length, 1);
  assert.deepEqual(first.view().unread, []);
  first.markHandled('claude:reviewed');
  const restarted = new Study({ now, saved: first.save() });
  restarted.recover(events);
  assert.equal(states(restarted)['claude:reviewed'], 'working');

  db.append(event('waiting', 'toolEnd', { tool: 'Bash', toolId: 'task-1' }), now());
  const live = db.read(next, now());
  assert.equal(live.events.length, 1);
  restarted.handle(live.events[0]);
  assert.equal(restarted.view().urgent, false);
  assert.equal(db.read(live.next, now()).events.length, 0);
});

test('hook 在沒有中樞的情況下仍可寫入，且只留下整理過的事件', (t) => {
  const dir = folder();
  let db;
  t.after(() => { db?.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (const name of ['record-hook.js', 'adapters.js', 'journal.js', 'waits.js']) fs.copyFileSync(path.join(__dirname, '../src', name), path.join(dir, name));
  const child = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(dir, 'record-hook.js'), 'codex'], {
    input: JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: 'demo', cwd: 'C:/hidden/full/草稿',
      transcript_path: 'C:/hidden/transcript.jsonl', tool_name: 'shell', tool_input: { command: 'private' }, prompt: 'secret' }),
    encoding: 'utf8',
  });
  assert.equal(child.status, 0);
  assert.equal(child.stdout, '');
  assert.equal(child.stderr, '');
  db = openJournal(dir);
  const { events } = db.read(0);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'wait');
  assert.equal(events[0].folder, '草稿');
  assert.equal(events[0].toolKind, 'run');
  assert.doesNotMatch(JSON.stringify(events), /hidden|private|secret/);

  db.append(event('old', 'wait'), Date.now() - RETAIN - MIN);
  assert.equal(db.read(0).events.length, 1);
  db.prune(Date.now() + 2 * MIN);
  assert.equal(db.read(0).events.length, 1);
});
