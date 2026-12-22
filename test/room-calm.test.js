const test = require('node:test');
const assert = require('node:assert/strict');
const { RoomCalm } = require('../src/ui/room-calm');
const { settingsView, validateSettings } = require('../src/preferences');
const MIN = 60e3;

test('滑鼠停 1 分鐘自動進入，動一下就離開；畫面變動補送的同位置事件不算', () => {
  const c = new RoomCalm(0);
  c.move(0, 100, 100);
  assert.equal(c.rest(MIN - 1, true, MIN), false);
  assert.equal(c.rest(MIN, true, MIN), true); assert.equal(c.mode, 'auto');
  assert.equal(c.move(MIN + 10, 100, 100), false); assert.equal(c.move(MIN + 20, 102, 101), false);
  assert.equal(c.mode, 'auto');
  assert.equal(c.move(MIN + 30, 110, 100), true); assert.equal(c.mode, null);
  assert.equal(c.rest(MIN * 2, true, MIN), false);
});
test('有人在等或小卡開著時不自動進入，結束後重新算 1 分鐘', () => {
  const c = new RoomCalm(0);
  assert.equal(c.rest(5 * MIN, false, MIN), false);
  assert.equal(c.rest(5 * MIN + 100, true, MIN), false);
  assert.equal(c.rest(6 * MIN, true, MIN), true);
});
test('自己按的，動滑鼠和按鍵都不會離開', () => {
  const c = new RoomCalm(0); c.move(0, 0, 0); c.set('manual', 10);
  assert.equal(c.move(20, 300, 300), false); assert.equal(c.touch(30), false); assert.equal(c.mode, 'manual');
  assert.equal(c.set(null, 40), true);
});
test('3 秒淡出、半秒恢復；淡到一半離開不會跳一下；減少動態時直接切換', () => {
  const c = new RoomCalm(0);
  assert.equal(c.level(0), 0);
  c.set('manual', 0); assert.equal(c.level(1500), .5); assert.equal(c.level(3000), 1); assert.equal(c.level(1, true), 1);
  c.set(null, 1500 + 3000); assert.equal(c.level(5000), 0);
  c.set('manual', 10000); c.set(null, 11500); assert.equal(c.level(11500), .5); assert.equal(c.level(12000), 0);
});
test('兩個設定預設都開，舊設定檔沒有也一樣，可以關掉', () => {
  const view = settingsView({ preferences: { rain: true } });
  assert.deepEqual([view.autoCalm, view.calmSound], [true, true]);
  const saved = validateSettings({ ...view, autoCalm: false, calmSound: false }).preferences;
  assert.deepEqual([settingsView({ preferences: saved }).autoCalm, settingsView({ preferences: saved }).calmSound], [false, false]);
});
