const test = require('node:test');
const assert = require('node:assert/strict');
const { Study } = require('../src/core');
const { translate } = require('../src/adapters');
const { fakeAgent } = require('../tools/fake');
const MIN = 60e3;
function world(saved, t = new Date(2026, 11, 20, 14, 0).getTime()) {
  const w = { t }; w.study = new Study({ now: () => w.t, saved });
  w.go = (ms) => { for (let end = w.t + ms; w.t < end;) { w.t = Math.min(end, w.t + 1000); w.study.tick(); } return w; };
  w.send = (...l) => { for (const { agent, raw } of l) { const e = translate(agent, raw); if (e) w.study.handle(e); } w.study.tick(); return w; };
  return w;
}
const C = (id, f) => fakeAgent('claude', id, f), X = (id, f) => fakeAgent('codex', id, f);

test('回顧：書數、種類、資料夾時間、兩邊各多久；第 6 個之後和隱藏的合成其他', () => {
  const w = world(); assert.equal(w.study.recap().total, 0);
  for (let i = 1; i <= 7; i++) { const a = (i === 7 ? X : C)('s' + i, 'f' + i); w.send(a.prompt(), a.post('Edit', i)); w.go(i * 2 * MIN); w.send(a.stop()); }
  w.study.hideFolder('f7'); const r = w.study.recap();
  assert.equal(r.total, 7); assert.equal(r.kinds.edit, 7); assert.deepEqual(r.agents, { claude: 42, codex: 14 });
  assert.deepEqual(r.folders.map((f) => [f.name, f.value]), [['f6', 12], ['f5', 10], ['f4', 8], ['f3', 6], ['f2', 4], ['其他', 16]]);
});
test('等你的次數：很快就過的不算，同一次只算一次，重開後不重複', () => {
  const w = world(), a = C('a', '網站'), ask = (id) => [a.pre('Bash', id), a.ask('Bash')]; w.send(a.prompt());
  w.send(...ask('1')); w.go(1000); w.send(a.post('Bash', '1')); assert.equal(w.study.recap().asked.total, 0);
  w.send(...ask('2')); w.go(10 * MIN); w.study.markSeen('claude:a'); w.go(6 * MIN); w.send(a.post('Bash', '2'));
  w.send(...ask('3')); w.go(5000); assert.deepEqual(w.study.recap().asked, { total: 2, folders: [{ name: '網站', value: 2, color: w.study.recap().asked.folders[0].color }] });
  assert.equal(world(JSON.parse(JSON.stringify(w.study.save())), w.t).study.recap().asked.total, 2);
  assert.ok(!JSON.stringify(w.study.save()).includes('claude:a'));
});
test('Codex 自動核准的不算，要問我的才算；換日歸零，昨天留下的等待不重算', () => {
  const w = world(undefined, new Date(2026, 11, 20, 23, 0).getTime()), auto = X('x', '甲'), me = X('y', '乙');
  w.send(auto.prompt(), auto.pre('Bash', '1'), auto.ask('Bash'), me.prompt(), me.pre('Bash', '1'), me.ask('Bash'));
  w.study.markAuto('codex:x', true); w.study.markAuto('codex:y', false); w.go(5000);
  assert.deepEqual(w.study.recap().asked.folders.map((f) => f.name), ['乙']);
  w.t = new Date(2026, 11, 21, 4, 1).getTime(); w.go(5000); assert.equal(w.study.recap().asked.total, 0);
  assert.equal(world(JSON.parse(JSON.stringify(w.study.save())), w.t).study.recap().asked.total, 0);
});
test('書房關著時等過的，重開後補算一次', () => {
  const at = new Date(2026, 11, 20, 14, 0).getTime(), e = (type, s, receipt, x) => ({ agent: 'claude', session: 'claude:a', folder: '網站', type, at: at + s * 1000, receipt, ...x });
  const events = [e('prompt', 0, 1), e('wait', 5, 2, { tool: 'Bash', toolId: 't', toolKind: 'run' }), e('toolEnd', 65, 3, { tool: 'Bash', toolId: 't', toolKind: 'run' })];
  const w = world(undefined, at + 5 * MIN); w.study.recover(events, []); assert.equal(w.study.recap().asked.total, 1);
  const again = world(JSON.parse(JSON.stringify(w.study.save())), at + 6 * MIN); again.study.recover(events, []); assert.equal(again.study.recap().asked.total, 1);
});
test('小慶祝：第 1 本和第 10 本各一次；有人在等先不播；換日取消', () => {
  const w = world(), round = (i) => { const a = C('r' + i, 'p'); w.send(a.prompt()); w.go(MIN); w.send(a.stop()); };
  assert.equal(w.study.cheer(), null); round(1); assert.equal(w.study.cheer(), 1); w.study.markCheered(1); assert.equal(w.study.cheer(), null);
  for (let i = 2; i <= 10; i++) { assert.equal(w.study.cheer(), null); round(i); }
  const a = C('ask', 'q'); w.send(a.prompt(), a.pre('Bash', '1'), a.ask('Bash')); w.go(5000); assert.equal(w.study.cheer(), null);
  w.send(a.post('Bash', '1')); assert.equal(w.study.cheer(), 10);
  const again = world(JSON.parse(JSON.stringify(w.study.save())), w.t); assert.equal(again.study.cheer(), 10); again.study.markCheered(10); assert.equal(again.study.cheer(), null);
  w.t = new Date(2026, 11, 21, 4, 1).getTime(); w.study.tick(); assert.equal(w.study.cheer(), null);
});
test('一次累積到 10 本才打開，只慶祝大的那次', () => {
  const w = world(); for (let i = 0; i < 12; i++) w.study.day.books.push({ k: String(i), minutes: 1 });
  assert.equal(w.study.cheer(), 10); w.study.markCheered(10); assert.equal(w.study.cheer(), null);
});
