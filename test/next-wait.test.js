const test = require('node:test');
const assert = require('node:assert/strict');
const { NextWait, jumpText, calmText } = require('../src/next-wait');
const a = { id: 'a', name: '網站', since: 100 }, b = { id: 'b', name: '報告', since: 200 }, c = { id: 'c', name: '論文', since: 300 };
const step = (n, l, t) => { const r = n.pick(l, t); return r && `${r.item.id}${r.number}/${r.total}`; };

test('連按依等待時間輪下去，看完一圈再從頭', () => {
  const n = new NextWait(), l = [c, a, b];
  assert.deepEqual([0, 9e3, 18e3, 27e3].map((t) => step(n, l, t)), ['a1/3', 'b2/3', 'c3/3', 'a1/3']);
});
test('超過 10 秒再按，從等最久的重新開始', () => {
  const n = new NextWait(); step(n, [a, b], 0); assert.equal(step(n, [a, b], 10001), 'a1/2');
});
test('連按途中有人處理完，不會跳過或重複別人', () => {
  const n = new NextWait(); step(n, [a, b, c], 0); assert.equal(step(n, [b, c], 1000), 'b1/2'); assert.equal(step(n, [b, c], 2000), 'c2/2');
  assert.equal(step(n, [], 3000), null);
});
test('泡泡的文字', () => {
  const t = (total, ms) => jumpText({ item: { name: '網站', since: 0 }, number: 1, total }, ms);
  assert.equal(t(1, 12 * 60e3), '網站 在等你（等了 12 分）');
  assert.equal(t(3, 5000), '網站 在等你（剛剛開始） 1/3');
  assert.equal(t(1, 90 * 60e3), '網站 在等你（等了 1 小時 30 分）');
  assert.equal(t(1, 50 * 3600e3), '網站 在等你（等了 2 天 2 小時）');
  assert.equal(calmText(2), '沒人在等你，2 位正在忙'); assert.equal(calmText(0), '書房很安靜，沒人在等你');
});
