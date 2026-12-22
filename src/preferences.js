const { DEFAULTS } = require('./core');
const MIN = 60_000;
const SHORTCUTS = { shortcut: 'Ctrl+Alt+B', jumpShortcut: 'Ctrl+Alt+W' };
const NICKNAMES = { claude: 'Claudia', codex: 'Dexy', mouse: 'Subi', cat: 'Inky' }, NICK_MAX = 12;
const FIELDS = {
  waitDelay: [1000, 1, 60], recheck: [MIN, 1, 120], rest: [MIN, 1, 120], leave: [MIN, 2, 1440],
  stuck: [MIN, 1, 120], stuckLeave: [MIN, 2, 1440], subSilent: [MIN, 1, 120], dayStartHour: [1, 0, 23],
};
const SOUNDS = ['rain', 'pages', 'fire', 'outside'], VOLUME = 60;
const SWITCHES = [...SOUNDS, 'notificationSound', 'launchAtLogin', 'holidays', 'autoCalm', 'calmSound', 'weather', 'purr'], DEFAULT_ON = new Set(['purr', 'weather', 'holidays', 'autoCalm', 'calmSound']);

// 存成空字串代表使用者清空了，不補回預設名字
const nicknamesOf = (config) => Object.fromEntries(Object.entries(NICKNAMES).map(([role, name]) => [role, config.preferences?.nicknames?.[role] ?? name]));
function validateNickname(value) {
  if (typeof value !== 'string') throw Error('暱稱格式有誤。');
  const name = value.replace(/\p{C}/gu, (c) => (c === '\u200d' ? c : '')).trim();
  if ([...name].length > NICK_MAX) throw Error(`暱稱最多 ${NICK_MAX} 個字。`);
  return name;
}

function settingsView(config, shortcutsReady = { shortcut: true, jumpShortcut: true }) {
  const time = { ...DEFAULTS, ...config.times };
  return {
    ...Object.fromEntries(SWITCHES.map((key) => [key, config.preferences?.[key] ?? DEFAULT_ON.has(key)])),
    ...Object.fromEntries(Object.entries(SHORTCUTS).map(([name, key]) => [name, config.preferences?.[name] || key])),
    shortcutsReady,
    nicknames: nicknamesOf(config),
    volume: config.preferences?.volume ?? VOLUME,
    motion: config.room?.motion ?? null,
    times: Object.fromEntries(Object.entries(FIELDS).map(([key, [unit]]) => [key, time[key] / unit])),
  };
}

const validVolume = (v) => Number.isInteger(v) && v >= 0 && v <= 100;
function validateSettings(values) {
  if (!values || SWITCHES.some((key) => typeof values[key] !== 'boolean')
      || ![true, false, null].includes(values.motion)) throw Error('選項格式有誤。');
  for (const name of Object.keys(SHORTCUTS)) {
    if (typeof values[name] !== 'string' || !/^(?:(?:Ctrl(?:\+Alt)?|Alt)(?:\+Shift)?)\+(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(values[name])) {
      throw Error('請用 Ctrl 或 Alt 搭配字母、數字或 F1 至 F12 設定快捷鍵。');
    }
  }
  if (values.shortcut === values.jumpShortcut) throw Error('兩個快捷鍵不能一樣。');
  if (!validVolume(values.volume)) throw Error('音量要在 0 到 100 之間。');
  const nicknames = Object.fromEntries(Object.keys(NICKNAMES).map((role) => [role, validateNickname(values.nicknames?.[role])]));
  const times = {};
  for (const [key, [unit, min, max]] of Object.entries(FIELDS)) {
    const value = values.times?.[key];
    if (!Number.isInteger(value) || value < min || value > max) throw Error('請填寫各欄位允許範圍內的整數。');
    times[key] = value * unit;
  }
  if (times.leave <= times.rest) throw Error('做完後離開的時間必須比到沙發休息晚。');
  if (times.stuckLeave <= times.stuck) throw Error('工作中沒動靜的離開時間必須比可能卡住晚。');
  return { preferences: { ...Object.fromEntries(SWITCHES.map((key) => [key, values[key]])), shortcut: values.shortcut, jumpShortcut: values.jumpShortcut, nicknames, volume: values.volume }, times, motion: values.motion };
}

module.exports = { SOUNDS, validVolume, settingsView, validateSettings, validateNickname, nicknamesOf, NICKNAMES };
