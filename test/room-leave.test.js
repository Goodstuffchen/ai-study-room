const test = require('node:test'), assert = require('node:assert');
const { placeOf, leaves } = require('../src/room-leave');

test('在別的螢幕工作時，全螢幕書房留著', () => {
  assert.equal(leaves(placeOf({ cls: 'Notepad', same: false }), 2), false);
});
test('切到同一個螢幕的程式就收回', () => {
  assert.equal(leaves(placeOf({ cls: 'Notepad', same: true }), 2), true);
});
test('點別的螢幕的桌面或工作列時留著', () => {
  // 桌面橫跨所有螢幕，系統可能說它在書房這一邊；書房蓋滿自己的螢幕，點得到的一定是別的螢幕
  for (const cls of ['Progman', 'WorkerW']) assert.equal(leaves(placeOf({ cls, same: true }), 2), false);
  assert.equal(leaves(placeOf({ cls: 'Shell_SecondaryTrayWnd', same: false }), 2), false);
});
test('切換視窗的過程先不收，等切完再看', () => {
  assert.equal(leaves(placeOf(null), 2), false);
  assert.equal(leaves(placeOf({ cls: 'XamlExplorerHostIslandWindow', same: true }), 2), false);
});
test('只有一個螢幕時照舊，切走就收回', () => {
  for (const front of [null, { cls: 'Progman', same: true }, { cls: 'Notepad', same: true }]) assert.equal(leaves(placeOf(front), 1), true);
});
test('問不到 Windows 時照舊收回，免得擋住別人', () => {
  assert.equal(leaves(placeOf(undefined), 2), true);
});
