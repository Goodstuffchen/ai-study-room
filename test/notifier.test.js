const test = require('node:test');
const assert = require('node:assert/strict');
const { Notifier } = require('../src/notifier');
const SEC = 1000, MIN = 60 * SEC;
function setup() {
  const w = { t: 1e9, sent: [], items: [] };
  w.n = new Notifier({ now: () => w.t, send: (m) => w.sent.push(m) });
  w.go = (ms) => { for (let i = 0; i < ms; i += SEC) { w.t += SEC; w.n.update(w.items); } };
  return w;
}
const it = (key, name = key, kind = 'wait') => ({ key, id: key, kind, name, warm: true });

test('同一次等待只通知一次，5 分鐘後再提醒一次，之後不再吵', () => {
  const w = setup(); w.items = [it('a')]; w.go(4 * MIN); assert.equal(w.sent.length, 1); w.go(MIN + SEC); assert.equal(w.sent.length, 2); w.go(60 * MIN); assert.equal(w.sent.length, 2);
});
test('5 秒內的合併成一則；60 秒內的先不跳', () => {
  const w = setup(); w.items = [it('a')]; w.go(2 * SEC); w.items = [it('a'), it('b')]; w.go(2 * SEC);
  assert.equal(w.sent.length, 2); assert.ok(w.sent[1].replace); assert.match(w.sent[1].title, /2 個/);
  w.go(5 * SEC); w.items = [...w.items, it('c')]; w.go(30 * SEC); assert.equal(w.sent.length, 2); w.go(40 * SEC); assert.equal(w.sent.length, 3); assert.match(w.sent[2].title, /c/);
});
test('間隔內就解決的不通知', () => {
  const w = setup(); w.items = [it('a')]; w.go(10 * SEC); w.items = [it('a'), it('b')]; w.go(10 * SEC); w.items = [it('a')]; w.go(2 * MIN); assert.equal(w.sent.length, 1);
});
test('出錯只通知一次，不提醒', () => { const w = setup(); w.items = [it('e', 'p', 'error')]; w.go(20 * MIN); assert.equal(w.sent.length, 1); assert.match(w.sent[0].title, /出錯/); });
test('專心模式不跳，結束時整理成一則', () => {
  const w = setup(); w.n.startFocus(30 * MIN); w.items = [it('a'), it('b')]; w.go(29 * MIN); assert.equal(w.sent.length, 0); w.go(2 * MIN); assert.equal(w.sent.length, 1); assert.match(w.sent[0].title, /專心時間結束/); assert.ok(!w.n.focusing);
});
test('專心結束時沒有人在等就不跳', () => { const w = setup(); w.n.startFocus(MIN); w.go(3 * MIN); assert.equal(w.sent.length, 0); });
