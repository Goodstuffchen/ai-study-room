const form = document.getElementById('settings'), fields = form.elements;
const shortcuts = ['shortcut', 'jumpShortcut'], hint = (name) => document.getElementById(name + '-hint');
const error = document.getElementById('error');
const save = document.getElementById('save');
const switches = ['rain', 'pages', 'fire', 'outside', 'notificationSound', 'launchAtLogin', 'holidays', 'autoCalm', 'calmSound', 'weather', 'purr'];
const roles = ['claude', 'codex', 'mouse', 'cat'];
let defaults, audible = false;

function fillNames(names) { for (const role of roles) fields['nick-' + role].value = names[role]; }

function fill(values) {
  for (const name of switches) fields[name].checked = values[name];
  fillNames(values.nicknames);
  fields.volume.value = values.volume;
  fields.motion.value = values.motion === null ? '' : values.motion ? 'on' : 'off';
  for (const name of shortcuts) {
    fields[name].value = values[name];
    hint(name).textContent = values.shortcutsReady[name] ? '點快捷鍵欄位後，按下新的組合鍵。' : '這組快捷鍵可能被其他程式占用，現在不能用。請在此換一組。';
  }
  for (const [name, value] of Object.entries(values.times)) fields[name].value = value;
  error.hidden = true;
}
for (const name of shortcuts) fields[name].addEventListener('keydown', (e) => {
  if (e.key === 'Tab' || e.key === 'Escape') return;
  e.preventDefault();
  const key = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.key;
  if (!(e.ctrlKey || e.altKey) || e.metaKey || e.getModifierState('AltGraph') || !/^(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(key)) return;
  fields[name].value = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+');
  hint(name).textContent = '儲存後生效。';
});
// 書房正在播聲音就直接聽那個，否則放開時播一小段翻書聲
fields.volume.addEventListener('input', () => study.send('volume', fields.volume.valueAsNumber));
fields.volume.addEventListener('change', () => { if (!audible) window.RoomAudio.sample(fields.volume.valueAsNumber); });
form.addEventListener('submit', (e) => {
  e.preventDefault();
  save.disabled = true;
  error.hidden = true;
  const values = Object.fromEntries(switches.map((name) => [name, fields[name].checked]));
  const times = Object.fromEntries(Object.keys(defaults.times).map((name) => [name, fields[name].valueAsNumber]));
  const nicknames = Object.fromEntries(roles.map((role) => [role, fields['nick-' + role].value]));
  study.send('save', { ...values, times, nicknames, volume: fields.volume.valueAsNumber, shortcut: fields.shortcut.value, jumpShortcut: fields.jumpShortcut.value, motion: fields.motion.value ? fields.motion.value === 'on' : null });
});
document.getElementById('defaults').addEventListener('click', () => { fill(defaults); study.send('volume', defaults.volume); });
// 填錯的欄位收在「進階」裡時，要先打開才看得到
form.addEventListener('invalid', () => { document.getElementById('advanced').open = true; }, true);
document.getElementById('cancel').addEventListener('click', () => study.send('close'));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') study.send('close'); });
save.disabled = true;
document.getElementById('defaults').disabled = true;
study.onState((state) => {
  save.disabled = false;
  if (state.error) { error.textContent = state.error; error.hidden = false; return; }
  if (state.nicknames) { fillNames(state.nicknames); return; } // 剛在書房裡改了暱稱，其他欄位不動
  defaults = state.defaults;
  audible = state.current.audible;
  fill(state.current);
  document.getElementById('defaults').disabled = false;
});
