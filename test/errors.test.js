const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process');
const { logError, readErrors, scrub } = require('../src/errors');
const { openJournal, FILE } = require('../src/journal');
const temp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-err-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })); return d; };
const event = (type = 'prompt', x = {}) => ({ agent: 'claude', session: 'claude:a', type, folder: '網站', tool: 'Bash', toolId: 't1', toolKind: 'run', ...x });

test('錯誤紀錄不留完整路徑和對話編號', () => {
  assert.equal(scrub("ENOENT: open 'C:\\Users\\王小明\\我的 專案\\a.json'"), "ENOENT: open 'a.json'");
  assert.equal(scrub('    at run (C:\\Users\\John Smith\\app\\src\\main.js:12:3)'), '    at run (main.js:12:3)');
  assert.equal(scrub('file:///C:/Users/x/y/room.js:5'), 'room.js:5');
  assert.ok(!scrub('rollout-0190a1b2-c3d4-7abc-8def-0123456789ab.jsonl').includes('0190a1b2'));
});
test('錯誤紀錄有大小上限，舊的會清掉，重複的不洗版', (t) => {
  const d = temp(t), f = path.join(d, 'errors.log');
  fs.writeFileSync(f, `${new Date(Date.now() - 8 * 864e5).toISOString()} 很舊\n${new Date().toISOString()} 還新\n`);
  logError(d, '新的'); assert.ok(!readErrors(d).includes('很舊')); assert.ok(readErrors(d).includes('還新') && readErrors(d).includes('新的'));
  for (let i = 0; i < 50; i++) logError(d, '一樣'); assert.equal(readErrors(d).split('一樣').length, 2);
  for (let i = 0; i < 2000; i++) logError(d, `第 ${i} 個 ${'x'.repeat(80)}`); assert.ok(fs.statSync(f).size < 80 * 1024); assert.ok(readErrors(d).includes('第 1999 個'));
  assert.doesNotThrow(() => logError(path.join(d, '沒有這個資料夾'), Error('x')));
});
test('紀錄檔壞掉會自動重建，編號不和以前重複', (t) => {
  const d = temp(t); let j = openJournal(d); j.append(event()); const before = j.read(0).next; j.close();
  fs.writeFileSync(path.join(d, FILE), '壞掉'.repeat(3000)); for (const x of ['-wal', '-shm']) fs.rmSync(path.join(d, FILE + x), { force: true });
  j = openJournal(d); j.append(event()); const batch = j.read(0); assert.equal(batch.events.length, 1); assert.ok(batch.next > before + 1e9); j.close();
});
test('掛鉤遇到壞掉的紀錄檔，自己修好並寫入，不輸出任何東西', (t) => {
  const d = temp(t); for (const f of ['waits.js', 'adapters.js', 'journal.js', 'record-hook.js']) fs.copyFileSync(path.join(__dirname, '../src', f), path.join(d, f));
  let j = openJournal(d); for (let i = 0; i < 300; i++) j.append(event('toolStart', { toolId: 't' + i })); j.close();
  const f = path.join(d, FILE), bytes = fs.readFileSync(f); bytes.fill(0xff, 4096); fs.writeFileSync(f, bytes); // 開頭完好、裡面壞掉
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(d, 'record-hook.js'), 'claude'], { input: JSON.stringify({ session_id: 's', hook_event_name: 'UserPromptSubmit', cwd: 'C:\\p', transcript_path: 'C:\\x\\y.jsonl' }) });
  assert.deepEqual([r.status, String(r.stdout), String(r.stderr)], [0, '', '']); j = openJournal(d); assert.equal(j.read(0).events.at(-1).type, 'prompt'); j.close();
});
