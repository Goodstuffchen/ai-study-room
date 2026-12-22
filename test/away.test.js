const test = require('node:test');
const assert = require('node:assert/strict');
const { Study } = require('../src/core');
const { Away, sentence } = require('../src/away');
const { translate } = require('../src/adapters');
const { fakeAgent } = require('../tools/fake');
const MIN = 60e3;

function world() {
  const w = { t: new Date(2026, 11, 20, 14, 0).getTime() };
  w.study = new Study({ now: () => w.t });
  w.go = (ms) => { for (let end = w.t + ms; w.t < end;) { w.t = Math.min(end, w.t + 1000); w.study.tick(); } return w; };
  w.send = (...l) => { for (const { agent, raw } of l) { const e = translate(agent, raw); if (e) w.study.handle(e); } w.study.tick(); return w; };
  return w;
}
const C = (id, f) => fakeAgent('claude', id, f);

test('沒鎖定但 10 分鐘沒動，再動就算回來；從最後一次動算起', () => {
  const a = new Away();
  assert.equal(a.poll(9 * MIN, 9 * MIN), null); assert.equal(a.poll(9 * MIN + 1000, 0), null);
  assert.equal(a.poll(20 * MIN, 10 * MIN), null); assert.equal(a.poll(30 * MIN, 20 * MIN), null);
  assert.equal(a.poll(31 * MIN, 0), 10 * MIN); assert.equal(a.poll(31 * MIN + 1000, 0), null);
});
test('鎖定時動滑鼠不算回來，解鎖才算', () => {
  const a = new Away(); a.lock(1000);
  assert.equal(a.poll(2000, 0), null); a.unlock(); assert.equal(a.poll(3000, 0), 1000);
});
test('先閒置再鎖定，從閒置開始算；睡眠醒來但沒人動，還不算回來', () => {
  const a = new Away(); a.poll(11 * MIN, 11 * MIN); a.lock(12 * MIN); a.unlock(); assert.equal(a.poll(20 * MIN, 0), 0);
  a.sleep(21 * MIN); assert.equal(a.poll(21 * MIN, 0), null); a.wake();
  assert.equal(a.poll(40 * MIN, 19 * MIN), null); assert.equal(a.poll(41 * MIN, 1000), 21 * MIN);
});
test('一句話：急的在前，最多寫 3 個名稱，沒事就不說', () => {
  const s = (waiting, failed, done, ms = 40 * MIN) => sentence(ms, { waiting, failed, done });
  assert.equal(s([], [], []), null);
  assert.equal(s(['網站'], [], ['AI書房', '報告']), '你不在的 40 分鐘：網站 在等你，AI書房、報告 做完了');
  assert.equal(s(['a'], ['b'], ['c', 'd', 'e']), '你不在的 40 分鐘：a 在等你，b 出錯停下了，c等 3 個 做完了');
  assert.equal(s(['a', 'b', 'c', 'd'], [], ['e', 'f'], 80 * MIN), '你不在的 1 小時 20 分：a、b、c等 4 個 在等你，2 個做完了');
  assert.equal(s([], [], ['a'], 5000), '你不在的時候：a 做完了');
});
test('只算離開之後的事；子任務在等，算成主 Agent 在等', () => {
  const w = world(), old = C('a', '早就好了'), done = C('b', '報告'), ask = C('c', '網站'), sub = C('d', '論文');
  w.send(old.prompt(), done.prompt(), ask.prompt(), sub.prompt()); w.go(MIN); w.send(old.stop()); w.go(MIN);
  const from = w.t; w.go(MIN);
  assert.deepEqual(w.study.since(from), { waiting: [], failed: [], done: [] });
  w.send(done.stop(), ask.pre('Bash', 'x'), ask.ask('Bash'));
  w.study.handle({ agent: 'claude', session: 'claude:d', folder: '論文', type: 'wait', sub: 's1', tool: 'Bash', at: w.t }); w.go(5000);
  assert.deepEqual(w.study.since(from), { waiting: ['網站', '論文'], failed: [], done: ['報告'] });
});
test('做完後離開書房或關掉對話，摘要還是講得到，而且不重複', () => {
  const w = world(), a = C('a', '一'), b = C('b', '二'); w.send(a.prompt(), b.prompt()); w.go(MIN);
  const from = w.t; w.go(MIN); w.send(a.stop(), b.stop()); w.go(40 * MIN);
  w.study.handle({ agent: 'claude', session: 'claude:b', folder: '二', type: 'end', at: w.t });
  assert.deepEqual(w.study.since(from).done.sort(), ['一', '二']);
});
test('出錯的分開講，自己中斷的和隱藏的資料夾不講', () => {
  const w = world(), ids = ['e', 'i', 'h']; for (const id of ids) w.send(C(id, id).prompt()); const from = w.t; w.go(MIN);
  const ev = (id, type) => w.study.handle({ agent: 'claude', session: `claude:${id}`, folder: id, type, at: w.t });
  ev('e', 'error'); ev('i', 'interrupt'); ev('h', 'stop'); w.study.hideFolder('h');
  assert.deepEqual(w.study.since(from), { waiting: [], failed: ['e'], done: [] });
});
