const test = require('node:test');
const assert = require('node:assert/strict');
const { RoomCat, companion } = require('../src/ui/room-cat');
const { available } = require('../src/ui/room-activities');
const p = (slot, urge, since, place = 'bell') => ({ slot, place, x: 0, y: 0, a: { id: 'x' + slot, urge, since, status: 'waiting' } });

test('等超過 5 分鐘才去陪，兩個都在等就陪等最久的；處理完回窗台', () => {
  assert.equal(companion([p(0, 1, 0)]), null);
  assert.equal(companion([p(0, 2, 50), p(1, 3, 10)]).slot, 1);
  const cat = new RoomCat(), home = cat.update(0, [], null, true);
  cat.update(1000, [p(0, 2, 0)], null, true); const mid = cat.update(1700, [p(0, 2, 0)], null, true);
  assert.ok(mid.x < home.x && mid.x > 262); assert.equal(cat.update(2500, [p(0, 2, 0)], null, true).x, 262);
  cat.update(3000, [p(0, 0, 0)], null, true); assert.deepEqual([cat.update(4500, [], null, true)].map((c) => [c.x, c.y]), [[home.x, home.y]]);
});
test('減少動態時直接出現在位置上', () => {
  const cat = new RoomCat(); cat.update(0, [], null, false);
  assert.equal(cat.update(1, [p(1, 3, 0)], null, false).x, 414);
});
test('點貓：不連續重複，反應中和走路中再點不理會，時間到就結束', () => {
  const cat = new RoomCat(() => 0); cat.update(0, [], null, true); const seen = [];
  for (let t = 0; t < 20000; t += 2000) { assert.equal(cat.react(t), true); assert.equal(cat.react(t + 100), false); seen.push(cat.update(t + 200, [], null, true).pose); assert.equal(cat.update(t + 1900, [], null, true).pose, null); }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
  cat.update(30000, [p(0, 2, 0)], null, true); assert.equal(cat.react(30100), false);
});
test('貓在陪人或反應時，不安排牠跳桌子或窩沙發', () => {
  const rest = { slot: 0, place: 'sofa', a: { id: 'r', agent: 'claude', status: 'rest' } };
  assert.deepEqual(available([rest], true).map((o) => o.kind), ['tea']);
});
