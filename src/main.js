const { app, BrowserWindow, clipboard, Menu, Notification, Tray, globalShortcut, ipcMain, nativeImage, powerMonitor, powerSaveBlocker, screen, shell } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
const { execFile } = require('child_process');
const { Study, COLORS } = require('./core');
const { Notifier } = require('./notifier');
const { Away, sentence } = require('./away');
const { NextWait, jumpText, calmText } = require('./next-wait');
const mini = require('./mini');
const { Weather, NAMES: WEATHER } = require('./weather');
const { logError, readErrors, scrub } = require('./errors');
const { fullscreenOver, frontWindow } = require('./fullscreen');
const { placeOf, leaves } = require('./room-leave');
const hooks = require('./hooks');
const { loginEntry } = require('./login');
const Sprites = require('./ui/sprites');
const { SOUNDS, validVolume, settingsView, validateSettings, validateNickname, nicknamesOf, NICKNAMES } = require('./preferences');
const { readCodexUsage, readClaudeUsage, manualClaude, usageView } = require('./usage');
const { readTurnEnd, readApproval } = require('./codex-turn');
const quotaPlugin = require('./quota-plugin');
const { claudeLink } = require('./claude-session');
const { FILE: JOURNAL_FILE, openJournal, resetJournal, broken } = require('./journal');

const MIN = 60e3;
const TESTING = !!process.env.AISTUDY_HOME;                 // 測試時資料放別處，不碰真的 App
const HOME = process.env.AISTUDY_HOME || os.homedir();
const SPEED = Number(process.env.AISTUDY_SPEED) || 1;       // 測試時加快時間
const BASE = path.join(HOME, '.ai-study'), DATA = path.join(BASE, 'data'), ICON = path.join(__dirname, '..', 'assets', 'icon.png').replace('app.asar', 'app.asar.unpacked'); // Windows 讀不到包在 asar 裡的圖
const born = Date.now(), now = () => born + (Date.now() - born) * SPEED;
const RELEASES = 'https://github.com/Goodstuffchen/ai-study-room/releases';
const BUBBLE_W = 480, WELCOME = 15e3, HINT = 2e3;
const H = 48, SNAP = 18, CARD_W = 340, PART = { more: 44, unread: 52, failed: 52, lost: 52, trouble: 44, cat: 60, usage: 166 };

fs.mkdirSync(DATA, { recursive: true });
// 錯誤寫進本機的小檔案，出問題時才有東西可查。沒接住的錯誤也只記下來，不跳出系統的錯誤視窗
const report = (e) => logError(DATA, e);
if (!TESTING) console.error = (...a) => report(a.join(' '));
process.on('uncaughtException', report);
process.on('unhandledRejection', report);
app.setPath('userData', path.join(DATA, 'electron'));
app.setAppUserModelId('AIStudy.Library');
app.disableHardwareAcceleration(); // 窄條是靜態畫面，用不到顯示卡
if (!app.requestSingleInstanceLock()) app.exit(0);

const load = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
const written = {};
function store(f, o) {
  const s = JSON.stringify(o), t = path.join(DATA, f);
  if (written[f] === s) return true;
  try { fs.writeFileSync(t + '.tmp', s); fs.renameSync(t + '.tmp', t); written[f] = s; return true; }
  catch (e) { console.error(e.message); return false; }
}

const config = load('config.json', {});
const study = new Study({ now, settings: config.times, saved: load('state.json', {}) });
const notifier = new Notifier({ now, send: notify, remind: study.cfg.recheck });
let strip, card = null, cardData = null, tray, health = [], quiet = [], lastSent = '', drag = null, hidden = false, cardReady = false, toast = null, quitting = false;
const activeToasts = new Map();
let room = null, shortcutsReady = { shortcut: false, jumpShortcut: false }, settingsWindow = null, bubble = null;
const weather = new Weather(load('weather.json', null));
const away = new Away(), nextWait = new NextWait();
let journal = null, journalCursor = null, journalError = null;
let claudeUsage = load('usage.json', null), claudeAuto = null, codexUsage = null, checkingUsage = false;
const codexSessions = path.join((!TESTING && process.env.CODEX_HOME) || path.join(HOME, '.codex'), 'sessions');
function quota() {
  const auto = claudeAuto && claudeAuto.at >= (claudeUsage?.at ?? 0);
  return {
    claude: { ...usageView(auto ? claudeAuto : claudeUsage), automatic: !!auto },
    codex: usageView(codexUsage),
  };
}
// 窄條和書房只列有資料的那一邊，沒用的不留空白行
function quotaLines() { return Object.fromEntries(Object.entries(quota()).filter(([, q]) => q.at)); }
let pluginNote = null; // null、busy、done，或失敗的原因
async function setupQuota() {
  if (pluginNote === 'busy') return;
  pluginNote = 'busy'; pushCard(); pushGuide();
  const source = app.isPackaged ? path.join(process.resourcesPath, 'claude-usage-plugin') : path.join(__dirname, '..', 'claude-usage-plugin');
  try {
    await quotaPlugin.installQuota(HOME, source, TESTING ? { env: { ...process.env, USERPROFILE: HOME, HOME, CLAUDE_CONFIG_DIR: path.join(HOME, '.claude') } } : {});
    pluginNote = 'done';
  } catch (e) { pluginNote = e.message; console.error('額度外掛：' + e.message); }
  pushCard(); pushGuide();
}

async function refreshUsage() {
  if (checkingUsage) return;
  checkingUsage = true;
  try {
    const [snapshot, claude] = await Promise.all([readCodexUsage(codexSessions), readClaudeUsage(path.join(DATA, 'claude-usage.json'))]);
    if (snapshot) codexUsage = snapshot;
    if (claude && (!claudeAuto || claude.at >= claudeAuto.at)) claudeAuto = claude;
    refresh();
  } catch (e) { console.error('無法讀取 Codex 額度：' + e.message); }
  finally { checkingUsage = false; }
}

/* ---------- 窄條 ---------- */
function makeWindow(opts, file) {
  const w = new BrowserWindow({ frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, show: false, alwaysOnTop: true, backgroundColor: '#33271f', title: 'AI 書房', ...opts,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false,
      ...(file === 'room.html' ? { autoplayPolicy: 'no-user-gesture-required' } : {}) } });
  w.setAlwaysOnTop(true, 'screen-saver');
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.webContents.on('console-message', (d) => { if (d.level === 'error') console.error(`${file}：${d.message}`); });
  w.loadFile(path.join(__dirname, 'ui', file));
  return w;
}
function stripState() {
  const v = study.view(), failed = v.unread.filter((u) => u.error).length, lost = v.unread.filter((u) => u.lost).length, unread = v.unread.length - failed - lost;
  const trouble = journalError || health.length ? 'bad' : quiet.length ? 'soft' : null, parts = {};
  if (v.more.length) parts.more = PART.more;
  if (unread) parts.unread = PART.unread;
  if (failed) parts.failed = PART.failed;
  if (lost) parts.lost = PART.lost;
  if (trouble) parts.trouble = PART.trouble;
  const lines = quotaLines();
  if (Object.keys(lines).length) parts.usage = PART.usage;
  if (!v.shown.length || trouble || notifier.focusing) parts.cat = PART.cat;
  return { shown: v.shown, more: v.more.length, unread, failed, lost, trouble, urgent: v.urgent, focus: notifier.focusing, parts,
    usage: parts.usage ? lines : null };
}
// 位置記成「離哪一邊多遠」，寬度變化時靠近的那一邊不動；記住的螢幕不在就回主螢幕右下角
function place(st) {
  if (drag) return;
  const saved = config.strip, d = (saved && screen.getAllDisplays().find((x) => x.id === saved.display)) || screen.getPrimaryDisplay();
  const p = saved && saved.display === d.id ? saved : { side: 'right', dx: 0, dy: 0 }, wa = d.workArea;
  // 寬度取 4 的倍數：125%、150%、175% 縮放下才會剛好是整數像素
  const width = Math.min(wa.width, st.shown.length * Math.floor(d.bounds.width / 20) * 4 + Object.values(st.parts).reduce((a, b) => a + b, 0));
  const x = p.side === 'right' ? wa.x + wa.width - p.dx - width : wa.x + p.dx, bottom = wa.y + wa.height - H;
  const want = { x: Math.round(Math.max(wa.x, Math.min(x, wa.x + wa.width - width))), y: Math.round(Math.max(wa.y, Math.min(bottom - p.dy, bottom))), width, height: H };
  const b = strip.getBounds();
  if (['x', 'y', 'width', 'height'].some((k) => Math.abs(b[k] - want[k]) > 1)) strip.setBounds(want);
}
function remember() {
  const b = strip.getBounds(), d = screen.getDisplayMatching(b), wa = d.workArea, snap = (n) => (n < SNAP ? 0 : n);
  const left = snap(b.x - wa.x), right = snap(wa.x + wa.width - b.x - b.width), side = right <= left ? 'right' : 'left';
  const dy = b.y - wa.y < SNAP ? wa.height - H : snap(wa.y + wa.height - b.y - b.height);
  config.strip = { display: d.id, side, dx: side === 'right' ? right : left, dy };
  store('config.json', config);
}
function refresh() {
  if (!strip || strip.isDestroyed()) return;
  const st = stripState(), s = JSON.stringify(st);
  place(st);
  if (s !== lastSent) { lastSent = s; strip.webContents.send('state', st); updateTray(); }
  pushRoom();
  if (cardData) pushCard();
  placeBubble();
}
function checkFullscreen() {
  if ((room && (!room.mini || !room.ready)) || !strip || strip.isDestroyed()) return;
  const f = fullscreenOver((room?.window ?? strip).getNativeWindowHandle());
  if (f === hidden) return;
  hidden = f;
  if (room) {
    if (f) { closeCard(); room.window.hide(); } else { room.window.showInactive(); room.window.setAlwaysOnTop(true, 'screen-saver'); }
    return;
  }
  if (f) { closeCard(); closeBubble(); strip.hide(); } else showStrip();
}
function showStrip() { strip.showInactive(); strip.setAlwaysOnTop(true, 'screen-saver'); }

/* ---------- 窄條旁的小泡泡 ---------- */
function openBubble(text, ms) {
  closeBubble();
  const w = makeWindow({ width: BUBBLE_W, height: 44, focusable: false, thickFrame: false }, 'bubble.html');
  bubble = { window: w, text, ms, size: null };
  w.on('closed', () => { if (bubble?.window === w) bubble = null; });
}
function closeBubble() { const b = bubble; bubble = null; if (b && !b.window.isDestroyed()) b.window.destroy(); }
function placeBubble() {
  if (!bubble?.size) return;
  const s = strip.getBounds(), wa = screen.getDisplayMatching(s).workArea, { width, height } = bubble.size;
  const above = s.y - wa.y >= height + 8;
  const want = { x: Math.round(Math.max(wa.x + 8, Math.min(s.x + s.width - width, wa.x + wa.width - width - 8))), y: above ? s.y - height - 8 : s.y + s.height + 8, width, height };
  const b = bubble.window.getBounds();
  if (['x', 'y', 'width', 'height'].some((k) => Math.abs(b[k] - want[k]) > 1)) bubble.window.setBounds(want);
}
// 離開後回來：有事發生才說一句。專心模式中不說，結束時的總結會講
function checkAway() {
  const from = away.poll(now(), powerMonitor.getSystemIdleTime() * 1000 * SPEED);
  if (from !== null) welcomeBack(from);
  if (room?.mini) pushRoom();
}
function welcomeBack(from) {
  if (notifier.focusing) return;
  const text = sentence(now() - from, study.since(from));
  if (!text) return;
  if (TESTING) console.log('welcome ' + text);
  if (!hidden) say(text, WELCOME);
}
// 書房開著就寫在書房裡，否則用窄條旁的泡泡
function say(text, ms) {
  if (room) { room.banner = { id: Date.now(), text, ms, hint: ms === HINT }; pushRoom(); } else { closeCard(); openBubble(text, ms); }
}

/* ---------- 書房 ---------- */
function roomDisplay() {
  return screen.getAllDisplays().find((d) => d.id === config.room?.display) || screen.getDisplayMatching(strip.getBounds());
}
// 小窗整天開著：人離開時停下動畫，用電池時每秒張數減半。被完全蓋住時由視窗自己停
function pace() {
  if (!room.mini) return 1;
  return away.at !== null ? 0 : powerMonitor.isOnBatteryPower() ? .5 : 1;
}
// 靜音時爐子還在，只是熄火
let previewVolume = null;
function roomAudio() {
  const view = settingsView(config), on = !config.muted;
  return { ...Object.fromEntries(SOUNDS.map((name) => [name, view[name] && on])), purr: view.purr && on, volume: previewVolume ?? view.volume, stove: view.fire,
    calm: on && view.calmSound && !SOUNDS.some((name) => view[name]) }; // 沒選環境音的人，自己按放空時才有聲音
}
// 天氣用真實時間交給畫面，畫面自己慢慢過渡
const realTime = (t) => born + (t - born) / SPEED;
function sky() {
  const view = settingsView(config), w = weather.update(now(), { day: study.dayKey(), on: view.weather, decorated: view.holidays });
  store('weather.json', weather.save());
  return { from: w.from, to: w.to, at: realTime(w.at), ms: w.ms === 5e3 ? w.ms : w.ms / SPEED, rainbow: w.rainbow?.map(realTime) ?? null };
}
function chooseWeather(kind) { weather.choose(kind, study.dayKey()); pushRoom(); }
function toggleMute() { config.muted = !config.muted; store('config.json', config); pushRoom(); }
function pushRoom() {
  if (!room?.ready) return;
  const v = study.view(), { unread, failed, lost, trouble } = stripState();
  const state = {
    alerts: { unread, failed, lost, trouble },
    shown: v.shown, more: v.more.length, books: study.shelfBooks(), focus: notifier.focusing,
    motion: config.room?.motion ?? null, displays: screen.getAllDisplays().length,
    audio: roomAudio(),
    usage: quotaLines(), banner: room.banner, nicknames: nicknamesOf(config),
    cheer: room.window.isVisible() && away.at === null ? study.cheer() : null,
    mini: room.mini, pace: pace(), holidays: settingsView(config).holidays,
    autoCalm: !room.mini && settingsView(config).autoCalm, calmAfter: MIN / SPEED, busy: Boolean(card || settingsWindow), weather: sky(),
  };
  const data = JSON.stringify(state);
  if (data === room.sent) return;
  room.sent = data;
  room.window.webContents.send('state', state);
}
function releaseRoom(current) {
  if (room !== current) return;
  room = null;
  if (current.blocker !== null) powerSaveBlocker.stop(current.blocker);
  if (quitting) return;
  hidden = fullscreenOver(strip.getNativeWindowHandle());
  if (!hidden) showStrip();
  refresh();
}
function closeRoom() {
  if (!room) return;
  closeCard();
  const current = room;
  current.window.destroy();
  releaseRoom(current);
}
function miniDisplay() { const p = config.room?.mini; return p ? screen.getDisplayMatching({ ...p, height: Math.round(p.width * 9 / 16) }) : screen.getDisplayMatching(strip.getBounds()); }
function openRoom(small = config.room?.mode === 'mini', display = small ? miniDisplay() : roomDisplay()) {
  if (room) return;
  closeCard(); closeBubble(); drag = null; hidden = false;
  config.room = { ...config.room, mode: small ? 'mini' : 'full', ...(small ? {} : { display: display.id }) };
  store('config.json', config);
  const window = makeWindow({
    ...(small ? mini.place(config.room.mini, display) : display.bounds), focusable: true, movable: false,
    thickFrame: false, backgroundColor: '#231910',
  }, 'room.html');
  const current = room = { window, mini: small, display: display.id, ready: false, blocker: null, openedAt: Date.now(), sent: '', banner: null };
  window.on('closed', () => releaseRoom(current));
  window.on('blur', () => setTimeout(() => {
    if (room !== current || quitting || small || window.isFocused()) return;
    current.left = true;
    checkRoomLeft();
  }, 200));
  window.on('focus', () => { current.left = false; });
  window.webContents.on('render-process-gone', () => { if (room === current) closeRoom(); });
  window.once('ready-to-show', () => {
    if (room !== current) return;
    // Windows 的原生全螢幕在部分 DPI 設定會套用 workArea。無邊框視窗直接貼齊螢幕尺寸。
    if (!small) window.setBounds(display.bounds);
    strip.hide();
    window.show();
    window.focus();
    current.openedAt = Date.now();
    if (!small) current.blocker = powerSaveBlocker.start('prevent-display-sleep');
  });
}
function switchRoom(small) {
  const display = !small && room?.mini ? screen.getDisplayMatching(room.window.getBounds()) : undefined;
  closeRoom(); openRoom(small, display);
}
function keepMini(b) {
  room.window.setBounds(b);
  config.room.mini = { x: b.x, y: b.y, width: b.width };
  store('config.json', config);
}
// 切到同一個螢幕的程式就收回窄條，免得一直置頂蓋住它。焦點換到書房自己的設定頁或小卡時不收。
// 在別的螢幕工作時留著，之後每秒再看一次有沒有切回書房這個螢幕
function checkRoomLeft() {
  if (!room?.left || BrowserWindow.getFocusedWindow()) return;
  if (leaves(placeOf(frontWindow(room.window.getNativeWindowHandle())), screen.getAllDisplays().length)) closeRoom();
}
function toggleRoom() { if (room) closeRoom(); else openRoom(); }
function nextRoomDisplay() {
  const all = screen.getAllDisplays();
  if (!room || room.mini || all.length < 2) return;
  const next = all[(all.findIndex((d) => d.id === room.display) + 1) % all.length];
  closeRoom();
  openRoom(false, next);
}
function checkRoomIdle() {
  if (!room || room.mini) return;
  const limit = (powerMonitor.isOnBatteryPower() ? 10 : 30) * 60;
  if (Date.now() - room.openedAt >= limit * 1000 && powerMonitor.getSystemIdleTime() >= limit) closeRoom();
}
function roomAnchor(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return screen.getCursorScreenPoint();
  const b = room.window.getBounds();
  return { x: b.x + x, y: b.y + y };
}

/* ---------- 設定 ---------- */
const loginItem = loginEntry();
const onShortcut = { shortcut: () => toggleRoom(), jumpShortcut: () => jumpLongest() };
const currentShortcuts = () => { const { shortcut, jumpShortcut } = settingsView(config); return { shortcut, jumpShortcut }; };
// 重新註冊兩組快捷鍵，回報各自能不能用；被別的程式占用時不搶
function registerShortcuts(keys) {
  globalShortcut.unregisterAll();
  const ready = {};
  for (const [name, run] of Object.entries(onShortcut)) {
    try { ready[name] = globalShortcut.register(keys[name], () => { if (!settingsWindow?.isFocused()) run(); }); } catch { ready[name] = false; }
  }
  return ready;
}
function pushSettings(error) {
  if (!settingsWindow) return;
  if (error) { settingsWindow.webContents.send('state', { error }); return; }
  const current = settingsView(config, shortcutsReady);
  if (!TESTING) current.launchAtLogin = app.getLoginItemSettings(loginItem).openAtLogin;
  current.audible = Boolean(room && !config.muted && SOUNDS.some((name) => current[name] && (name !== 'rain' || ['rain', 'heavy'].includes(weather.shown?.to))));
  settingsWindow.webContents.send('state', { current, defaults: settingsView({}) });
}
function openSettings() {
  if (settingsWindow) { settingsWindow.focus(); return; }
  closeCard();
  const d = room ? screen.getDisplayMatching(room.window.getBounds()) : screen.getDisplayMatching(strip.getBounds());
  const area = d.workArea, width = Math.min(660, area.width), height = Math.min(780, area.height);
  const w = settingsWindow = makeWindow({
    x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2),
    width, height, parent: room?.window, backgroundColor: '#241a15', title: 'AI 書房設定',
  }, 'settings.html');
  w.once('ready-to-show', () => { w.show(); w.focus(); });
  w.on('closed', () => { if (settingsWindow === w) settingsWindow = null; previewVolume = null; pushRoom(); });
}
function saveSettings(values) {
  let next;
  try { next = validateSettings(values); } catch (e) { pushSettings(e.message); return; }
  const oldKeys = currentShortcuts(), ready = registerShortcuts(next.preferences);
  const taken = Object.keys(ready).find((name) => !ready[name] && next.preferences[name] !== oldKeys[name]);
  if (taken) {
    shortcutsReady = registerShortcuts(oldKeys);
    pushSettings(`${next.preferences[taken]} 無法註冊，可能已被其他程式使用。請換一組快捷鍵。`);
    return;
  }
  // 改了聲音的設定就是想聽，順便解除靜音
  const before = settingsView(config), changedSound = before.volume !== next.preferences.volume || SOUNDS.some((name) => before[name] !== next.preferences[name]);
  const updated = { ...config, muted: changedSound ? false : config.muted, preferences: next.preferences, times: next.times,
    room: { ...config.room, motion: next.motion } };
  let loginChanged = false, oldLogin = false;
  try {
    if (!TESTING) {
      oldLogin = app.getLoginItemSettings(loginItem).openAtLogin;
      if (oldLogin !== next.preferences.launchAtLogin) {
        app.setLoginItemSettings({ ...loginItem, openAtLogin: next.preferences.launchAtLogin });
        loginChanged = true;
        if (app.getLoginItemSettings(loginItem).openAtLogin !== next.preferences.launchAtLogin) throw Error('Windows 未能更新登入時啟動。');
      }
    }
    if (!store('config.json', updated)) throw Error('無法儲存設定，請再試一次。');
  } catch (e) {
    shortcutsReady = registerShortcuts(oldKeys);
    if (loginChanged) {
      try { app.setLoginItemSettings({ ...loginItem, openAtLogin: oldLogin }); } catch (err) { console.error(err.message); }
    }
    pushSettings(e.message);
    return;
  }
  shortcutsReady = ready;
  Object.assign(config, updated);
  Object.assign(study.cfg, next.times);
  notifier.remind = next.times.recheck;
  settingsWindow.close();
  changed();
}

/* ---------- 設定引導 ---------- */
let guide = null;
function openGuide() {
  if (guide) { guide.window.focus(); return; }
  closeCard(); if (room && !room.mini) closeRoom();
  const area = screen.getDisplayMatching(strip.getBounds()).workArea, width = Math.min(560, area.width), height = Math.min(620, area.height);
  const w = makeWindow({ x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2), width, height,
    skipTaskbar: false, backgroundColor: '#241a15', title: 'AI 書房設定引導' }, 'guide.html');
  guide = { window: w, step: 'hello', picked: [], since: 0, error: null, timer: setInterval(pushGuide, 1500), sent: '' };
  w.once('ready-to-show', () => { w.show(); w.focus(); });
  // 直接關掉等於「之後再說」，下次不會自己跳出來
  w.on('closed', () => { clearInterval(guide.timer); guide = null; if (!config.guide) { config.guide = 'later'; store('config.json', config); } });
}
function pushGuide() {
  if (!guide?.ready) return;
  let agents;
  try { agents = hooks.status(HOME); } catch (e) { guide.error = e.message; agents = {}; }
  const heard = Object.fromEntries(guide.picked.map((a) => [a, (study.lastEvent[a] || 0) >= guide.since]));
  const state = { step: guide.step, agents, picked: guide.picked, heard, plugin: pluginNote, pluginReady: quotaPlugin.installed(HOME), autoStart: startsAtLogin(), error: guide.error, backup: path.join(BASE, 'backup') }, s = JSON.stringify(state);
  if (s !== guide.sent) { guide.sent = s; guide.window.webContents.send('state', state); }
}
const startsAtLogin = () => (TESTING ? settingsView(config).launchAtLogin : app.getLoginItemSettings(loginItem).openAtLogin);
function launchAtLogin() {
  try { if (!TESTING) app.setLoginItemSettings({ ...loginItem, openAtLogin: true }); config.preferences = { ...config.preferences, launchAtLogin: true }; } catch (e) { console.error('登入時啟動：' + e.message); }
}
const onGuide = {
  ready: () => { guide.ready = true; guide.sent = ''; pushGuide(); },
  go: (step) => {
    if (!['hello', 'connect', 'trust', 'try'].includes(step)) return;
    if (step === 'try') guide.since = now();
    guide.step = step; guide.error = null; pushGuide();
  },
  connect: (picked, wantsQuota) => {
    const list = ['claude', 'codex'].filter((a) => Array.isArray(picked) && picked.includes(a)), state = hooks.status(HOME);
    if (!list.length) return;
    guide.error = null; guide.picked = list; guide.sent = '';
    for (const a of list) if (state[a].state === 'missing') {
      try { hooks.install(a, HOME); } catch (e) { guide.error = `${a === 'claude' ? 'Claude Code' : 'Codex'} 沒有接上，它的設定沒有改：${e.message}`; }
    }
    checkHealth();
    if (!guide.error && wantsQuota === true && list.includes('claude') && !quotaPlugin.installed(HOME)) setupQuota();
    if (guide.error) pushGuide(); else onGuide.go(list.includes('codex') && hooks.status(HOME).codex.state === 'untrusted' ? 'trust' : 'try');
  },
  'codex-settings': () => { if (TESTING) console.log('open codex settings'); else shell.openExternal('codex://settings/hooks').catch((e) => console.error(e.message)); },
  later: () => guide.window.close(),
  done: (autoStart) => {
    if (autoStart === true) launchAtLogin();
    config.guide = 'done'; store('config.json', config); guide.window.close(); checkHealth(); openRoom(false);
  },
};
// 第一次打開、兩邊都還沒接上才自動出現；已經接好的電腦不打擾
function firstGuide() {
  if (config.guide || (TESTING && !process.env.AISTUDY_GUIDE)) return;
  const states = Object.values(hooks.status(HOME)).map((x) => x.state);
  if (states.some((s) => s === 'ok' || s === 'untrusted')) { config.guide = 'done'; store('config.json', config); } else openGuide();
}

/* ---------- 小卡 ---------- */
const listAll = () => { const v = study.view(); return [...v.shown, ...v.more]; };
const find = (id) => listAll().find((x) => x.id === id);
function cardPayload() {
  if (cardData.kind === 'agent') {
    const a = find(cardData.id);
    return a && { kind: 'agent', a, colors: COLORS, tasks: study.taskDetails(a.id), nick: room ? nicknamesOf(config)[a.agent] : '' };
  }
  if (cardData.kind === 'rename') return { kind: 'rename', role: cardData.role, value: nicknamesOf(config)[cardData.role], error: cardData.error };
  if (cardData.kind === 'more') { const items = study.view().more; return items.length ? { kind: 'more', items } : null; }
  if (cardData.kind === 'unread') return { kind: 'unread', items: cardData.items };
  if (cardData.kind === 'usage') {
    const all = quota(), used = Object.fromEntries(Object.entries(all).filter(([a, q]) => q.at || fs.existsSync(path.join(HOME, '.' + a))));
    return { kind: 'usage', providers: used, plugin: !used.claude || all.claude.automatic ? null : quotaPlugin.installed(HOME) ? 'done' : pluginNote ?? 'offer' };
  }
  if (cardData.kind === 'claude-usage') return { kind: 'claude-usage', current: usageView(claudeUsage), error: cardData.error };
  if (cardData.kind === 'legend') return { kind: 'legend' };
  if (cardData.kind === 'recap') return { kind: 'recap', ...study.recap() };
  if (cardData.kind === 'about') return { kind: 'about', version: app.getVersion(), copied: cardData.copied === true };
  return { kind: 'health', items: healthItems() };
}
function openCard(data) {
  cardData = { ...data, sent: '' };
  closeBubble();
  if (card) return pushCard();
  cardReady = false;
  const w = card = makeWindow({ width: CARD_W, height: 200, parent: room?.window }, 'card.html');
  w.on('blur', () => { if (card === w) closeCard(); });
  w.on('closed', () => { if (card === w) { card = null; cardData = null; } });
}
function closeCard() { const w = card; card = null; cardData = null; if (w && !w.isDestroyed()) w.destroy(); }
function pushCard() {
  if (!card || !cardReady) return;
  const p = cardPayload(); if (!p) return closeCard();
  const s = JSON.stringify(p); if (s === cardData.sent) return;
  cardData.sent = s; card.webContents.send('state', p);
}
function sizeCard(h) {
  if (!Number.isFinite(h) || h <= 0) return;
  const s = room?.window.getBounds() ?? strip.getBounds(), display = screen.getDisplayMatching(s);
  if (room?.mini) {
    const height = Math.min(h, display.workArea.height - 16);
    card.setBounds({ ...mini.beside(s, display, CARD_W, height), width: CARD_W, height });
    if (!card.isVisible()) { card.show(); card.focus(); }
    return;
  }
  if (room) {
    const b = display.bounds, anchor = cardData.anchor || { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const width = Math.min(CARD_W, b.width - 32), height = Math.min(h, b.height - 32);
    const right = anchor.x + width + 24 <= b.x + b.width;
    const x = right ? anchor.x + 12 : anchor.x - width - 12;
    card.setBounds({ x: Math.round(Math.max(b.x + 16, Math.min(x, b.x + b.width - width - 16))),
      y: Math.round(Math.max(b.y + 16, Math.min(anchor.y - height / 3, b.y + b.height - height - 16))), width, height });
    if (!card.isVisible()) { card.show(); card.focus(); }
    return;
  }
  const wa = display.workArea, above = s.y - wa.y, below = wa.y + wa.height - s.y - s.height;
  const height = Math.min(h, Math.max(above, below) - 16), y = above >= below ? s.y - height - 8 : s.y + s.height + 8, cx = cardData?.x ?? s.x + s.width / 2;
  card.setBounds({ x: Math.round(Math.max(wa.x + 8, Math.min(cx - CARD_W / 2, wa.x + wa.width - CARD_W - 8))), y, width: CARD_W, height });
  if (!card.isVisible()) { card.show(); card.focus(); }
}

/* ---------- 動作 ---------- */
async function jump(id) {
  const cut = id.indexOf(':'), agent = id.slice(0, cut), sid = id.slice(cut + 1);
  study.markSeen(id); closeCard();
  if (!room?.mini) closeRoom(); // 小窗是邊工作邊看的，跳過去也留著
  const url = agent === 'codex' ? (/^[\w-]+$/.test(sid) ? `codex://threads/${sid}` : 'codex://launch') : null;
  changed();
  const target = url ?? await claudeLink(sid);
  if (TESTING) console.log('jump ' + target); else shell.openExternal(target).catch((e) => console.error(e.message));
}
// 快捷鍵：跳到等最久的，10 秒內連按依序換下一個
function jumpLongest() {
  const all = listAll(), next = nextWait.pick(all.filter((a) => a.waits.length), Date.now());
  if (!next) { say(calmText(all.filter((a) => a.status === 'working' || a.status === 'stuck').length), HINT); return; }
  const text = jumpText(next, now());
  jump(next.item.id);
  say(text, HINT);
}
function open(id, anchor) {
  const a = find(id); if (!a) return;
  if (a.status === 'waiting' || a.status === 'seen') return jump(id);
  study.markSeen(id); // 打開小卡就算看過結果了
  openCard({ kind: 'agent', id, x: screen.getCursorScreenPoint().x, anchor: anchor ?? cardData?.anchor });
}
function dismissWaits(id) {
  try {
    journal?.dismiss(study.sessions.get(id)?.waits.map((w) => w.key) || []);
    study.markHandled(id, Boolean(journal));
    changed();
  } catch (e) {
    journalError = e.message;
    refresh();
  }
}
function saveNickname(value) {
  if (cardData?.kind !== 'rename') return;
  try {
    const preferences = { ...config.preferences, nicknames: { ...nicknamesOf(config), [cardData.role]: validateNickname(value) } };
    if (!store('config.json', { ...config, preferences })) throw Error('無法儲存暱稱，請再試一次。');
    config.preferences = preferences;
  } catch (e) { cardData.error = e.message; pushCard(); return; }
  closeCard();
  settingsWindow?.webContents.send('state', { nicknames: nicknamesOf(config) });
  refresh();
}
function badge(act, anchor) {
  const x = screen.getCursorScreenPoint().x;
  if (act === 'more') openCard({ kind: 'more', x, anchor });
  else if (act === 'usage') { openCard({ kind: 'usage', x, anchor }); refreshUsage(); }
  else if (act === 'unread') { openCard({ kind: 'unread', items: study.view().unread, x, anchor }); study.clearUnread(); changed(); }
  else if (act === 'health') { checkHealth(); openCard({ kind: 'health', x, anchor }); } else openRoom(); // 點貓
}
function menu(id, critter) {
  const a = id && find(id), f = notifier.focusing, left = f && Number.isFinite(notifier.focusUntil) ? Math.max(1, Math.ceil((notifier.focusUntil - now()) / MIN)) : null;
  const focus = (label, ms) => ({ label, click: () => { notifier.startFocus(ms); changed(); } }), hid = study.view().hidden;
  const role = room && (a ? a.agent : Object.hasOwn(NICKNAMES, critter ?? '') ? critter : null), spot = role && screen.getCursorScreenPoint();
  return Menu.buildFromTemplate([
    ...(a ? [{ label: `前往 ${a.name}`, click: () => jump(id) }, { label: '已處理', enabled: a.status === 'waiting' || a.status === 'seen', click: () => dismissWaits(id) }] : []),
    ...(role ? [{ label: '改暱稱', click: () => openCard({ kind: 'rename', role, anchor: spot }) }] : []),
    ...(a || role ? [{ type: 'separator' }] : []),
    ...(room ? [{ label: '回到窄條', click: closeRoom }, { label: room.mini ? '放大成全螢幕' : '縮成小窗', click: () => switchRoom(!room?.mini) }]
      : [{ label: '打開書房', click: () => openRoom(false) }, { label: '打開小窗', click: () => openRoom(true) }]),
    ...Object.entries(currentShortcuts()).filter(([name]) => !shortcutsReady[name]).map(([, key]) => ({ label: `${key} 無法使用，可在設定更換`, enabled: false })),
    f ? { label: `結束專心模式${left ? `（剩 ${left} 分）` : ''}`, click: () => { notifier.stopFocus(); changed(); } }
      : { label: '專心模式', submenu: [focus('1 小時（預設）', 60 * MIN), focus('30 分鐘', 30 * MIN), focus('2 小時', 120 * MIN), focus('到我關掉為止', null)] },
    ...(hid ? [{ label: `恢復顯示隱藏的資料夾（${hid}）`, click: () => { study.showAllFolders(); changed(); } }] : []),
    SOUNDS.some((name) => settingsView(config)[name]) ? { label: '環境音', type: 'checkbox', checked: !config.muted, click: toggleMute } : { label: '環境音（到設定選擇）', click: openSettings },
    { label: '窗外天氣', submenu: [[null, '自動'], ...Object.entries(WEATHER)].map(([kind, label]) => (
      { label, type: 'radio', checked: (weather.pick?.day === study.dayKey() ? weather.pick.kind : null) === kind, click: () => chooseWeather(kind) })) },
    { label: '今日回顧', click: () => openCard({ kind: 'recap', x: screen.getCursorScreenPoint().x, anchor: room ? screen.getCursorScreenPoint() : null }) },
    { label: '使用額度', click: () => badge('usage', room ? screen.getCursorScreenPoint() : null) },
    { label: '設定', click: openSettings },
    { label: '更多', submenu: [
      { label: '圖示說明', click: () => openCard({ kind: 'legend', x: screen.getCursorScreenPoint().x, anchor: room ? screen.getCursorScreenPoint() : null }) },
      { label: '檢查連線', click: () => badge('health', room ? screen.getCursorScreenPoint() : null) },
      { label: '設定引導', click: openGuide },
      { label: '關於', click: () => openCard({ kind: 'about', x: screen.getCursorScreenPoint().x, anchor: room ? screen.getCursorScreenPoint() : null }) },
    ] },
    { type: 'separator' },
    { label: '結束程式', click: () => app.quit() },
  ]);
}
// 窄條不能取得焦點，直接從它彈出的選單點外面不會關；借用系統匣圖示來彈就正常
// 書房能取得焦點，選單要從它自己彈出；借用圖示會讓書房失去焦點而收回
function popMenu(id, critter) {
  drag = null;
  if (room) menu(id, critter).popup({ window: room.window });
  else tray.popUpContextMenu(menu(id, critter), screen.getCursorScreenPoint());
}

const onStrip = {
  ready: () => { lastSent = ''; refresh(); },
  open, badge, menu: popMenu,
  'drag-start': () => { const c = screen.getCursorScreenPoint(), b = strip.getBounds(); drag = { dx: c.x - b.x, dy: c.y - b.y, w: b.width }; },
  'drag-move': () => { if (!drag) return; const c = screen.getCursorScreenPoint(); strip.setBounds({ x: c.x - drag.dx, y: c.y - drag.dy, width: drag.w, height: H }); placeBubble(); },
  'drag-end': (moved) => { if (!drag) return; drag = null; if (moved) remember(); refresh(); },
};
const onCard = {
  ready: () => { cardReady = true; pushCard(); }, 'card-size': sizeCard, 'card-close': closeCard,
  escape: () => { if (room && !room.mini) closeRoom(); else closeCard(); }, jump, open, fix,
  color: (id, i) => { const x = find(id); if (x) { study.setColor(x.folder, i); changed(); } },
  'hide-folder': (id) => { const x = find(id); if (x) study.hideFolder(x.folder); closeCard(); changed(); },
  'save-nickname': saveNickname,
  recheck: () => { checkHealth(); pushCard(); },
  'show-usage': () => openCard({ kind: 'usage', x: cardData.x, anchor: cardData.anchor }),
  'setup-quota': setupQuota,
  'open-releases': () => { if (!TESTING) shell.openExternal(RELEASES).catch((e) => console.error(e.message)); },
  'copy-report': () => { clipboard.writeText(diagnosis()); cardData.copied = true; pushCard(); },
  'edit-claude-usage': () => openCard({ kind: 'claude-usage', x: cardData.x, anchor: cardData.anchor }),
  'open-claude-usage': () => { if (!TESTING) shell.openExternal('https://claude.ai/settings/usage').catch((e) => console.error(e.message)); },
  'save-claude-usage': (values) => {
    if (cardData?.kind !== 'claude-usage') return;
    try {
      const next = manualClaude(values);
      if (!store('usage.json', next)) throw Error('無法儲存額度。');
      claudeUsage = next;
    } catch (e) {
      cardData.error = e.message;
      pushCard();
      return;
    }
    openCard({ kind: 'usage', x: cardData.x, anchor: cardData.anchor });
    refresh();
  },
};
const onBubble = {
  ready: () => bubble.window.webContents.send('state', { text: bubble.text, ms: bubble.ms }),
  'bubble-size': (width, height) => {
    if (!(width > 0 && width <= BUBBLE_W && height > 0 && height < 400)) return;
    bubble.size = { width: Math.ceil(width), height: Math.ceil(height) };
    placeBubble(); bubble.window.showInactive();
  },
  open: () => openRoom(),
  close: closeBubble,
};
const onRoom = {
  ready: () => { room.ready = true; pushRoom(); },
  open: (id, x, y) => open(id, roomAnchor(x, y)),
  more: (x, y) => badge('more', roomAnchor(x, y)),
  usage: (x, y) => badge('usage', roomAnchor(x, y)),
  alert: (act, x, y) => { if (act === 'unread' || act === 'health') badge(act, roomAnchor(x, y)); },
  recap: (x, y) => openCard({ kind: 'recap', anchor: roomAnchor(x, y) }),
  menu: popMenu,
  close: closeRoom,
  cheered: (n) => { if (n === 1 || n === 10) { study.markCheered(n); changed(); } },
  display: nextRoomDisplay,
  settings: openSettings,
  size: () => switchRoom(!room.mini),
  // 小窗自己處理拖曳：corner 是空的就移動，否則拉那個角落
  'mini-start': (corner) => {
    if (!room.mini || !['', 'nw', 'ne', 'sw', 'se'].includes(corner)) return;
    closeCard(); room.drag = { corner, from: screen.getCursorScreenPoint(), start: room.window.getBounds() };
  },
  'mini-move': () => {
    const d = room.drag; if (!d) return;
    const c = screen.getCursorScreenPoint(), dx = c.x - d.from.x, dy = c.y - d.from.y;
    room.window.setBounds(d.corner ? mini.resize(d.start, d.corner, dx, dy, screen.getDisplayMatching(d.start)) : { ...d.start, x: d.start.x + dx, y: d.start.y + dy });
  },
  'mini-end': () => {
    const d = room.drag; if (!d) return;
    room.drag = null;
    const b = room.window.getBounds(), at = screen.getDisplayMatching(b);
    // 系統縮放可能讓讀回來的寬度差 1，移動時用原本的大小
    keepMini(d.corner ? b : mini.place(mini.settle({ ...b, width: d.start.width, height: d.start.height }, at), at));
  },
  motion: (reduce) => {
    if (typeof reduce !== 'boolean') return;
    config.room.motion = reduce;
    store('config.json', config);
    pushRoom();
  },
};
const onSettings = {
  ready: () => pushSettings(),
  save: saveSettings,
  close: () => settingsWindow.close(),
  volume: (value) => { if (validVolume(value)) { previewVolume = value; pushRoom(); } },
};
ipcMain.on('msg', (e, type, ...a) => {
  const table = strip && e.sender === strip.webContents ? onStrip
    : card && e.sender === card.webContents ? onCard
    : bubble && e.sender === bubble.window.webContents ? onBubble
    : room && e.sender === room.window.webContents ? onRoom
    : guide && e.sender === guide.window.webContents ? onGuide
    : settingsWindow && e.sender === settingsWindow.webContents ? onSettings : {};
  if (Object.hasOwn(table, type)) table[type](...a);
});

/* ---------- 通知 ---------- */
const notifyItems = () => listAll().flatMap((a) => (a.waits.length ? a.waits.map((w) => ({ ...w, id: a.id, kind: 'wait', name: a.name }))
  : a.status === 'error' ? [{ key: `${a.id}!${a.since}`, id: a.id, kind: 'error', name: a.name, warm: !a.seen, reason: a.reason }] : []));
function closeToast(notification) {
  notification.close();
  activeToasts.delete(notification);
  if (notification === toast) toast = null;
}
function notify({ title, body, ids, keys, hasWait, replace }) {
  if (!Notification.isSupported()) return;
  try { journal?.markNotified(keys); } catch (e) { journalError = e.message; return false; }
  if (TESTING) console.log('notify ' + JSON.stringify({ title, body, replace }));
  if (replace && toast) closeToast(toast);
  toast = new Notification({ title, body, silent: config.preferences?.notificationSound !== true, icon: ICON });
  activeToasts.set(toast, { keys, hasWait });
  toast.on('click', () => { const id = ids.find(find); if (id) jump(id); });
  toast.on('failed', (_e, err) => console.error('通知失敗：' + err));
  if (TESTING) toast.on('show', () => console.log('toast shown'));
  toast.show();
}

/* ---------- 連線檢查 ---------- */
// 給使用者自己複製、貼給別人看的資訊。不含資料夾名稱、路徑和對話編號
function diagnosis() {
  const ago = (t) => (t ? `${Math.max(0, Math.round((now() - t) / MIN))} 分鐘前` : '還沒收到');
  let states;
  try { states = Object.entries(hooks.status(HOME)).map(([a, s]) => `${a}：${s.state}，最近事件 ${ago(study.lastEvent[a])}`); } catch (e) { states = [scrub(e.message)]; }
  return [`AI 書房 ${app.getVersion()}（Electron ${process.versions.electron}，Windows ${os.release()}）`, ...states,
    `紀錄檔：${journalError ? scrub(journalError) : journal ? '正常' : '還沒建立'}`, `額度外掛：${quotaPlugin.installed(HOME) ? '已安裝' : '沒有安裝'}`,
    `螢幕：${screen.getAllDisplays().map((d) => `${d.size.width}x${d.size.height}@${d.scaleFactor}`).join('、')}`, '最近的錯誤：', readErrors(DATA) || '沒有'].join('\n');
}
function healthItems() {
  const l = [...(journalError ? [{ title: '暫時讀不到補抓紀錄', detail: journalError }] : []), ...health, ...quiet];
  return l.length ? l : [{ title: '一切正常', detail: study.lastEvent.claude || study.lastEvent.codex ? '最近有收到事件。' : '設定沒問題，只是還沒收到事件。在 Claude 或 Codex 傳一則訊息就會出現。' }];
}
function checkHealth() { try { health = hooks.check(HOME); } catch (e) { health = [{ title: '無法檢查設定', detail: e.message }]; } refresh(); }
function fix(agent) {
  if (agent !== 'claude' && agent !== 'codex') return;
  let note;
  try { note = { title: '已修復', detail: `原本的設定備份在 ${hooks.install(agent, HOME)}` }; } catch (e) { note = { title: '掛鉤更新失敗', detail: e.message }; }
  checkHealth(); health = [...health, note]; pushCard(); setTimeout(checkHealth, 20e3);
}
// App 開著卻很久沒事件：只給淡淡的提示，可能只是沒在用
function checkQuiet() {
  if (TESTING) return;
  execFile('tasklist', ['/fo', 'csv', '/nh'], { windowsHide: true }, (err, out) => {
    if (err) return;
    const long = (a) => now() - (study.lastEvent[a] || born) > 4 * 60 * MIN;
    quiet = [['claude', /^"claude\.exe"/im, 'Claude'], ['codex', /^"codex\.exe"/im, 'Codex']].filter(([a, re]) => re.test(out) && long(a) && !health.some((h) => h.agent === a))
      .map(([, , n]) => ({ title: `${n} 開著，但超過 4 小時沒有事件`, detail: '如果你這段時間沒有用它，這是正常的。' }));
    refresh();
  });
}

/* ---------- 系統匣 ---------- */
function catImage(phones, k = 1) {
  const n = 24, px = Sprites.raster(Sprites.cat(phones), n, n, 1, 3), b = Buffer.alloc(n * n * 4 * k * k);
  for (let y = 0; y < n * k; y++) for (let x = 0; x < n * k; x++) { const s = (Math.floor(y / k) * n + Math.floor(x / k)) * 4, d = (y * n * k + x) * 4; b[d] = px[s + 2]; b[d + 1] = px[s + 1]; b[d + 2] = px[s]; b[d + 3] = px[s + 3]; }
  return nativeImage.createFromBitmap(b, { width: n * k, height: n * k });
}
let trayKey = '';
function updateTray() {
  if (!tray) return;
  const n = listAll().filter((a) => a.status === 'waiting').length, tip = 'AI 書房' + (n ? `：${n} 個在等你` : '') + (notifier.focusing ? '（專心模式）' : '');
  if (tip === trayKey) return;
  trayKey = tip; tray.setToolTip(tip); tray.setImage(catImage(notifier.focusing));
}

/* ---------- 主流程 ---------- */
function step() {
  checkApprovals();
  study.tick();
  const items = notifyItems();
  notifier.update(items);
  const warmKeys = new Set(items.filter((i) => i.warm).map((i) => i.key));
  for (const [notification, { keys }] of activeToasts) {
    if (!keys.some((key) => warmKeys.has(key))) closeToast(notification);
  }
  refresh();
  checkRoomIdle();
}
function changed() { step(); store('state.json', study.save()); }
// 新的 Codex 核准請求，先查它是不是交給「代我核准」。讀不到就當成在等人
let checkingApproval = false;
async function checkApprovals() {
  const ids = study.uncheckedWaits();
  if (checkingApproval || !ids.length) return;
  checkingApproval = true;
  try {
    for (const id of ids) study.markAuto(id, Boolean((await readApproval(codexSessions, id.slice(6)))?.auto));
  } catch (e) { console.error('無法讀取 Codex 核准設定：' + e.message); }
  finally { checkingApproval = false; }
  changed();
}
function syncJournal() {
  try {
    if (!journal && fs.existsSync(path.join(BASE, JOURNAL_FILE))) journal = openJournal(BASE);
    if (!journal) return false;
    const first = journalCursor === null;
    if (first) journal.dismiss([...study.waitMarks].filter(([, mark]) => mark?.handled).map(([key]) => key));
    const batch = journal.read(journalCursor ?? 0, Date.now(), first);
    journal.prune();
    journalError = null;
    if (first) study.recover(batch.events, batch.waits);
    else for (const event of batch.events) study.handle(SPEED === 1 ? event : { ...event, at: now() }); // 示範時的時間是加速的
    journalCursor = batch.next;
    if (!batch.events.length && !batch.waits?.length) return false;
    changed();
    return true;
  } catch (e) {
    if (e.code === 'ERR_SQLITE_ERROR' && /locked|busy/i.test(e.message)) return false;
    if (broken(e)) { // 紀錄檔壞了：關掉重建，下一秒重新打開。畫面上的角色都還在
      try { journal?.close(); } catch { /* 已經關不掉 */ }
      journal = null; journalCursor = null;
      try { resetJournal(BASE); console.error('紀錄檔損壞，已重建'); return false; } catch (x) { console.error(x.message); }
    }
    journalError = e.message;
    return false;
  }
}
// Codex 額度用完時不送任何 hook，要對照它自己的紀錄才知道
let checkingTurns = false;
async function checkCodexTurns() {
  if (checkingTurns) return;
  checkingTurns = true;
  try {
    let any = false;
    const record = journal ? (e) => journal.append(e, e.at) : undefined;
    for (const s of study.unsure()) if (study.confirm(s.id, await readTurnEnd(codexSessions, s.id.slice(6)), record)) any = true;
    if (any && !syncJournal()) changed();
  } catch (e) { console.error('無法核對 Codex 紀錄：' + e.message); }
  finally { checkingTurns = false; }
}
function start() {
  // 讓 Windows 通知顯示「AI 書房」這個名字和圖示
  if (!TESTING) {
    for (const [n, v] of [['DisplayName', 'AI 書房'], ['IconUri', ICON]]) {
      execFile('reg', ['add', 'HKCU\\Software\\Classes\\AppUserModelId\\AIStudy.Library', '/v', n, '/t', 'REG_SZ', '/d', v, '/f'], { windowsHide: true }, () => {});
    }
  }
  strip = makeWindow({ width: PART.cat, height: H, focusable: false, thickFrame: false }, 'strip.html');
  strip.once('ready-to-show', () => { refresh(); showStrip(); });
  strip.on('close', (e) => { if (!quitting) e.preventDefault(); });
  strip.webContents.on('render-process-gone', () => strip.webContents.reload());
  tray = new Tray(catImage(false)); updateTray();
  shortcutsReady = registerShortcuts(currentShortcuts());
  if (!shortcutsReady.shortcut && !TESTING) new Notification({ title: 'AI 書房', body: `無法使用 ${currentShortcuts().shortcut}。請從貓圖示的選單開啟設定。`, silent: true, icon: ICON }).show();
  for (const ev of ['click', 'right-click']) tray.on(ev, () => tray.popUpContextMenu(menu(null)));
  try { hooks.syncRecorder(HOME); } catch (e) { console.error(e.message); }
  syncJournal(); checkCodexTurns();
  setInterval(checkCodexTurns, 5000);
  checkHealth();
  try { firstGuide(); } catch (e) { console.error(e.message); }
  refreshUsage();
  setInterval(refreshUsage, 30e3);
  setInterval(() => { if (!syncJournal()) step(); if (screen.getAllDisplays().length > 1) checkRoomLeft(); checkFullscreen(); checkAway(); }, SPEED > 1 ? 200 : 1000);
  setInterval(() => store('state.json', study.save()), MIN);
  setInterval(checkHealth, 5 * MIN); setInterval(checkQuiet, 30 * MIN);
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, () => {
    drag = null;
    if (room?.mini) { room.drag = null; room.window.setBounds(mini.place(config.room.mini, miniDisplay())); }
    else if (room) {
      const display = screen.getAllDisplays().find((d) => d.id === room.display);
      if (display) room.window.setBounds(display.bounds);
      else { closeRoom(); openRoom(); }
    }
    refresh();
  });
  powerMonitor.on('resume', () => { away.wake(); refreshUsage(); });
  powerMonitor.on('suspend', () => away.sleep(now()));
  powerMonitor.on('lock-screen', () => away.lock(now()));
  powerMonitor.on('unlock-screen', () => away.unlock());
}
app.on('before-quit', () => {
  // Windows 會保留通知。趁原本的物件還在時收掉等待通知，重開只補回窄條。
  for (const [notification, { hasWait }] of activeToasts) if (hasWait) closeToast(notification);
  quitting = true; globalShortcut.unregisterAll(); closeRoom(); store('state.json', study.save());
  journal?.close();
});
app.on('window-all-closed', () => {});
// 已經在執行時又點了一次捷徑：就是想看書房
app.on('second-instance', () => { if (guide) guide.window.focus(); else if (room) room.window.focus(); else openRoom(); });
app.whenReady().then(start);

module.exports = { openGuide, onGuide, get guide() { return guide; }, study, notifier, catImage, menu, open, badge, closeCard, openCard, remember, toggleRoom, openRoom, switchRoom, onRoom, weather, chooseWeather, away, welcomeBack, jumpLongest, saveSettings, openSettings,
  get strip() { return strip; }, get card() { return card; }, get settingsWindow() { return settingsWindow; }, get shortcutsReady() { return shortcutsReady; }, get bubble() { return bubble?.window; }, get room() { return room?.window; } };
