const test = require('node:test');
const assert = require('node:assert/strict');
const { sizeFor, place, settle, resize, beside } = require('../src/mini');
const D = { bounds: { x: 0, y: 0, width: 1536, height: 864 }, workArea: { x: 0, y: 0, width: 1536, height: 816 }, scaleFactor: 1.25 };

test('小窗大小：最小、最大，接近整數倍時靠過去', () => {
  assert.deepEqual(sizeFor(10, D), { width: 384, height: 216 });
  assert.deepEqual(sizeFor(5000, D), { width: 768, height: 432 });
  assert.equal(sizeFor(400, D).width, 384); assert.equal(sizeFor(740, D).width, 768); assert.equal(sizeFor(560, D).width, 560);
  assert.equal(sizeFor(10, { bounds: { width: 1440 }, scaleFactor: 2 }).width, 300);
});
test('預設右下角；記住的螢幕不在時移回看得到的地方', () => {
  assert.deepEqual(place(undefined, D), { x: 1140, y: 588, width: 384, height: 216 });
  assert.deepEqual(place({ x: 4000, y: -900, width: 560 }, D), { x: 976, y: 0, width: 560, height: 315 });
});
test('拉角落時對面的角不動；放開靠近邊緣會貼齊', () => {
  const s = { x: 1000, y: 500, width: 384, height: 216 }, r = resize(s, 'nw', -176, 0, D);
  assert.deepEqual(r, { x: 824, y: 401, width: 560, height: 315 });
  assert.deepEqual(resize(s, 'se', 0, 99, D), { x: 1000, y: 500, width: 560, height: 315 });
  assert.equal(settle({ ...s, x: 1145, y: 9 }, D).x, 1152); assert.equal(settle({ ...s, x: 1145, y: 9 }, D).y, 0);
});
test('小卡不蓋住小窗', () => {
  assert.equal(beside({ x: 1140, y: 588, width: 384, height: 216 }, D, 340, 300).x, 792);
  assert.equal(beside({ x: 0, y: 588, width: 384, height: 216 }, D, 340, 300).x, 392);
});
