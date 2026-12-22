const { test } = require('node:test');
const assert = require('node:assert/strict');
const { settingsView, validateSettings } = require('../src/preferences');
const { RoomActivities, available } = require('../src/ui/room-activities');

test('設定沿用舊版時間與減少動態，選用音效和開機啟動預設關閉', () => {
  const original = settingsView({ times: { waitDelay: 9000 }, room: { display: 2, motion: true } });
  assert.equal(original.times.waitDelay, 9);
  assert.equal(original.motion, true);
  assert.equal(original.rain, false);
  assert.equal(original.pages, false);
  assert.equal(original.notificationSound, false);
  assert.equal(original.launchAtLogin, false);
  assert.equal(original.holidays, true); assert.equal(settingsView({ preferences: { holidays: false } }).holidays, false);
  const saved = validateSettings({ ...original, shortcut: 'Ctrl+Shift+J', rain: true });
  assert.equal(saved.times.waitDelay, 9000);
  assert.equal(saved.preferences.shortcut, 'Ctrl+Shift+J');
  assert.equal(saved.preferences.jumpShortcut, 'Ctrl+Alt+W');
  assert.equal(saved.preferences.rain, true);
});

test('環境音預設都關，音量有上下限', () => {
  const draft = settingsView({ preferences: { rain: true } });
  assert.deepEqual([draft.rain, draft.fire, draft.outside, draft.volume], [true, false, false, 60]);
  assert.equal(validateSettings({ ...draft, volume: 0 }).preferences.volume, 0);
  for (const volume of [-5, 105, 2.5, undefined]) assert.throws(() => validateSettings({ ...draft, volume }), /音量/);
});

test('暱稱：有預設名字，清空會記住，太長不收', () => {
  assert.deepEqual(settingsView({}).nicknames, { claude: 'Claudia', codex: 'Dexy', mouse: 'Subi', cat: 'Inky' });
  assert.equal(settingsView({ preferences: { nicknames: { cat: '' } } }).nicknames.cat, '');
  const draft = settingsView({}), save = (cat) => validateSettings({ ...draft, nicknames: { ...draft.nicknames, cat } }).preferences.nicknames.cat;
  assert.equal(save('  麻糬\n '), '麻糬');
  assert.equal(save('🐱'.repeat(12)), '🐱'.repeat(12));
  assert.throws(() => save('一二三四五六七八九十一二三'), /12 個字/);
  assert.throws(() => save(undefined), /格式/);
});

test('拒絕會用單鍵切換、未落在範圍內或順序矛盾的設定', () => {
  const draft = settingsView({});
  assert.throws(() => validateSettings({ ...draft, shortcut: 'B' }), /快捷鍵/);
  assert.throws(() => validateSettings({ ...draft, jumpShortcut: 'W' }), /快捷鍵/);
  assert.throws(() => validateSettings({ ...draft, jumpShortcut: draft.shortcut }), /不能一樣/);
  assert.throws(() => validateSettings({ ...draft, times: { ...draft.times, waitDelay: .5 } }), /整數/);
  assert.throws(() => validateSettings({ ...draft, times: { ...draft.times, leave: 3 } }), /沙發/);
  assert.throws(() => validateSettings({ ...draft, times: { ...draft.times, stuckLeave: 4 } }), /卡住/);
});

const pose = (agent, status, place, slot, active = []) => ({ slot, place, a: { id: agent, agent, status, subs: { active } } });

test('六個小動作只選擇符合條件的角色和家具', () => {
  const fox = pose('claude', 'rest', 'sofa', 0), owl = pose('codex', 'rest', 'sofa', 1);
  assert.deepEqual(available([fox, owl]).map((o) => o.kind), ['catJump', 'tea', 'owlTurn', 'chess', 'catCurl']);
  const work = pose('claude', 'working', 'desk', 0, ['search']);
  const waiting = pose('codex', 'waiting', 'bell', 1);
  assert.deepEqual(available([work, waiting]), [{ kind: 'catJump', target: 1 }, { kind: 'mouseBooks', target: 'claude' }]);
  const walking = pose('codex', 'working', 'walk', 1);
  assert.deepEqual(available([work, walking]).map((o) => o.kind), ['mouseBooks']);
});

test('小動作會讓出即將使用的書桌，減少動態時立即停止', () => {
  const motion = new RoomActivities(() => 0);
  assert.equal(motion.update(0, [], true), null);
  assert.equal(motion.update(30000, [], true).kind, 'catJump');
  assert.equal(motion.update(31000, [pose('claude', 'working', 'walk', 0)], true), null);
  assert.equal(motion.update(66000, [], true).kind, 'catJump');
  assert.equal(motion.update(67000, [], false), null);
  assert.equal(motion.update(68000, [], true), null);
});
