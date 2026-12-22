const Art = window.RoomArt, S = window.Sprites;
const scene = document.getElementById('scene'), g = scene.getContext('2d', { alpha: false });
const buttons = document.getElementById('characters'), critters = document.getElementById('critters');
const more = document.getElementById('more'), motion = document.getElementById('motion');
const banner = document.getElementById('banner');
let lastBanner = null;
const quota = document.getElementById('quota');
const displayButton = document.getElementById('display');
const sizeButton = document.getElementById('size'), room = document.getElementById('room');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const backdrop = document.createElement('canvas');
backdrop.width = Art.W;
backdrop.height = Art.H;
const backgroundContext = backdrop.getContext('2d', { alpha: false });
const activities = new window.RoomActivities(), cat = new window.RoomCat(), calm = new window.RoomCalm(performance.now());
let lamp = 0, hearth = false, paintedAt = 0, catAt = 0, purring = 0;
const audio = window.RoomAudio;

const places = {
  desk: [[82, 179], [203, 179]],
  bell: [[319, 227], [369, 227]],
  shelf: [[161, 158], [259, 156]],
  sofa: [[333, 146], [382, 146]],
};
const tints = { working: '#f0c987', waiting: '#382216', seen: '#f3e6cf', done: '#a6cc91', rest: '#b9c3e0', error: '#b3a6ee', stuck: '#e0b25c' };
const actors = new Map();
let state = { shown: [], books: [], focus: false, motion: null, audio: {} };
let timer = null, light, clockMinute = '', today = { weather: window.RoomWeather.LOOK.clear, pile: 0, arch: 0 }, sky = { ...window.RoomWeather.LOOK.clear }, skyStart = null, skyKey = '', nextPageAt = 0, painted = false, lastQuota = '';
const reduced = () => state.motion ?? systemMotion.matches;
// pace：1 正常、0.5 用電池的小窗、0 人不在，停在當下的狀態
const paused = () => state.pace === 0, still = () => reduced() || paused();

function destination(a, slot) {
  const place = a.status === 'rest' ? 'sofa'
    : (a.status === 'waiting' || a.status === 'seen') ? 'bell'
    : a.status === 'done' && !a.interrupted ? 'shelf' : 'desk';
  const [x, y] = places[place][slot];
  return { x, y, place, slot };
}
function center(el) {
  const r = el.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
}
function createActor(id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'character';
  button.addEventListener('click', () => study.send('open', id, ...center(button)));
  button.addEventListener('contextmenu', (e) => { e.preventDefault(); study.send('menu', id); });
  buttons.append(button);
  return { button, status: null, name: null };
}
function label(entry, a) {
  const nick = state.nicknames?.[a.agent] || '';
  entry.button.setAttribute('aria-label', `${nick && nick + '．'}${a.name}，${a.text}`);
  const loud = a.urge >= 2; // 等滿 5 分鐘，放空時也看得到
  entry.button.title = calm.mode && !loud ? '' : a.text;
  entry.button.classList.toggle('loud', loud);
  const waited = a.text.slice(a.text.indexOf('・') + 1);
  if (entry.since && entry.since.textContent !== waited) entry.since.textContent = waited;
  if (entry.status === a.status && entry.name === a.name && entry.nick === nick) return;
  const plate = document.createElement('span'), name = document.createElement('span');
  plate.className = 'nameplate';
  name.textContent = a.name;
  plate.append(S.icon(a.status, tints[a.status], 13));
  if (nick) {
    // 位置不夠時先縮暱稱，資料夾名稱盡量完整
    const own = document.createElement('span');
    own.className = 'nick'; own.textContent = nick + '．';
    name.style.marginLeft = '-6px';
    plate.append(own);
  }
  entry.since = document.createElement('span');
  entry.since.className = 'since'; entry.since.textContent = waited;
  plate.append(name, entry.since);
  entry.button.dataset.status = a.status;
  entry.button.replaceChildren(plate);
  entry.status = a.status;
  entry.name = a.name;
  entry.nick = nick;
}
function point(entry, now) {
  const { target, from, started } = entry;
  const age = Math.max(0, now - started), t = still() ? 1 : Math.min(1, age / 800);
  if (t === 1 || !from || (from.x === target.x && from.y === target.y)) return { ...target, age };
  const eased = t * t * (3 - 2 * t);
  return {
    ...target, age, place: 'walk',
    x: from.x + (target.x - from.x) * eased,
    y: from.y + (target.y - from.y) * eased + Math.sin(Math.PI * t) * 15,
  };
}
// 窗外的聲音跟著天色：白天鳥叫，晚上蟲鳴，冬天晚上只有風
function soundscape(fade) {
  const extra = calm.mode === 'manual' && state.audio?.calm ? { fire: true, outside: true, rain: true } : {};
  const all = { ...state.audio, ...extra };
  audio.update(paused() ? {} : { ...all, rain: all.rain ? sky.rain : 0, purr: all.purr ? purring : 0 },
    sky.rain > .05 ? 'rain' : sky.fog > .3 || sky.snow > .3 ? 'cold' : !light || light.night < .2 ? 'day' : today.season === 'winter' ? 'cold' : 'night', fade);
}
// 放空模式。mode：manual 自己按的、auto 停 1 分鐘進入的、null 離開
function setCalm(mode) { if (calm.set(mode, performance.now())) calmChanged(); }
function calmChanged() {
  const on = calm.mode !== null;
  document.body.classList.toggle('calm', on);
  if (on) { hearth = calm.mode === 'manual' && state.audio?.calm === true; document.activeElement?.blur(); }
  soundscape(on ? 3 : 1.5);
  for (const a of state.shown) label(actors.get(a.id), a);
  if (!on) { showBanner(); startCheer(); }
  paint();
}
function calmTick(now) {
  const waits = state.shown.some((a) => a.status === 'waiting' || a.status === 'seen');
  if (calm.rest(now, state.autoCalm === true && !state.busy && !waits && !document.hidden && !cat.pet, state.calmAfter)) calmChanged();
  const level = calm.level(now, still()), urge = Math.max(0, ...state.shown.map((a) => a.urge || 0));
  if (!level) hearth = false;
  // 提燈約 8 秒慢慢亮起來，等滿 5 分鐘再亮一點
  const goal = !calm.mode || !urge ? 0 : urge >= 2 ? 1 : .65, reach = Math.min(1, (now - paintedAt) / 1000) / (calm.mode ? 8 : .5);
  paintedAt = now;
  lamp = still() ? goal : lamp + Math.max(-reach, Math.min(reach, goal - lamp));
  return { level, lamp, hearth };
}
// 小慶祝：第 1 本 2 秒、第 10 本 4 秒。減少動態時只讓牌子變金色
let cheering = null;
function startCheer() {
  if (!state.cheer || cheering || calm.mode || document.hidden || paused()) return;
  const n = state.cheer, ms = n === 1 ? 2000 : 4000;
  cheering = { n, ms, start: performance.now() };
  study.send('cheered', n);
  const sign = document.getElementById('recap');
  if (reduced()) sign.classList.add('gold');
  setTimeout(() => { cheering = null; sign.classList.remove('gold'); paint(); }, ms);
}
// 現在的天氣走到幾分。變化途中又換了，就從眼前的樣子接下去
function weatherNow(t) {
  const { LOOK, blend } = window.RoomWeather, w = state.weather;
  if (!w) return;
  const key = w.to + w.at;
  if (key !== skyKey) { skyStart = skyKey ? { ...sky } : LOOK[w.from]; skyKey = key; }
  sky = blend(skyStart, LOOK[w.to], w.ms ? (t - w.at) / w.ms : 1);
  today.weather = sky;
  // 雪慢慢積，5 分鐘積滿
  today.pile = .25 + .75 * Math.max(0, Math.min(1, w.to === 'snow' ? (t - w.at) / 300e3 : 1));
  const [start, end] = w.rainbow || [0, 0];
  today.arch = Math.max(0, Math.min(1, (t - start) / 20e3, (end - t) / 20e3));
}
function paint() {
  const now = performance.now(), quiet = calmTick(now);
  const realNow = new Date(), minute = Math.floor(realNow.getTime() / 60000) + (state.holidays ? '+' : '') + (weatherNow(realNow.getTime()), Object.values(sky).map((n) => Math.round(n * 20)));
  if (minute !== clockMinute) {
    clockMinute = minute;
    today = { ...today, season: window.Seasons.season(realNow), holiday: state.holidays ? window.Seasons.holiday(realNow) : null };
    light = Art.background(backgroundContext, realNow, today.holiday, sky);
    soundscape();
  }
  const positions = state.shown.map((a) => {
    const entry = actors.get(a.id), p = point(entry, now);
    entry.button.style.left = p.x / Art.W * 100 + '%';
    entry.button.style.top = (p.y + 1) / Art.H * 100 + '%';
    // 沙發和服務鈴的位置很近，兩個都在時，右邊的名牌抬高一行
    const { place, slot } = entry.target;
    entry.button.classList.toggle('raised', slot === 1 && ['sofa', 'bell'].includes(place)
      && [...actors.values()].some((other) => other !== entry && other.target.place === place));
    return { a, ...p };
  });
  const moving = !still() && !document.hidden, activity = activities.update(now, positions, moving, cat.onSofa);
  const reading = positions.some((p) => p.place === 'sofa' && p.a.agent === 'claude')
    && !['tea', 'chess'].includes(activity?.kind);
  if (!reading) nextPageAt = 0;
  else if (state.audio?.pages && !document.hidden) {
    if (!nextPageAt) nextPageAt = now + 6000;
    if (now >= nextPageAt) { audio.page(); nextPageAt = now + 18000 + Math.random() * 18000; }
  }
  const lit = (state.audio?.stove && state.audio.fire) || quiet.hearth, hour = realNow.getHours();
  const seat = cat.update(now, positions, activity, moving, { rain: sky.rain, snow: sky.snow, fire: lit === true, dark: light.night > .2, still: still(),
    sunny: light.night < .05 && hour >= 8 && hour < 17 && sky.cloud + sky.fog < .3, falling: today.season !== 'winter' });
  const step = still() ? 1 : Math.min(1, (now - catAt) / 2500); // 陽光慢慢亮起、慢慢退掉
  catAt = now;
  today.sun = Math.max(0, Math.min(1, (today.sun || 0) + (seat.sun ? step : -step)));
  const purr = Math.round(cat.purr(now) * 10) / 10;
  if (purr !== purring) { purring = purr; soundscape(purr ? 1 : 1.5); }
  const cheer = cheering && moving ? { n: cheering.n, t: Math.min(1, (now - cheering.start) / cheering.ms) } : null;
  if (cheer && seat.idle) {
    if (cheer.n === 1) { seat.pose = 'look'; seat.progress = cheer.t; }
    else if (cheer.t < .5) seat.y -= Math.abs(Math.sin(cheer.t * Math.PI * 4)) * 9;
  }
  const spots = Art.render(g, backdrop, state, positions, Math.floor(now * 12 / 1000), moving, light, activity,
    seat, today, cheer, quiet);
  placeCritters(spots);
}
// 貓和老鼠畫在畫布上，這裡放看不見的感應區：滑鼠移上去看名字，右鍵改暱稱
function placeCritters(spots) {
  while (critters.children.length > spots.length) critters.lastChild.remove();
  spots.forEach(({ role, x, y, w, h, busy }, i) => {
    let el = critters.children[i];
    if (!el) {
      el = document.createElement('div');
      el.className = 'critter';
      const plate = document.createElement('span');
      plate.className = 'nameplate';
      el.append(plate);
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); study.send('menu', null, el.dataset.role); });
      // 按住是摸貓，很快放開是點一下
      let hand = null;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || el.dataset.role !== 'cat') return;
        hand = [e.screenX, e.screenY]; el.setPointerCapture(e.pointerId); cat.press(performance.now());
      });
      el.addEventListener('pointermove', (e) => {
        if (!hand) return;
        cat.stroke(Math.hypot(e.screenX - hand[0], e.screenY - hand[1])); hand = [e.screenX, e.screenY];
      });
      const lift = (e) => {
        if (!hand) return;
        hand = null;
        if (cat.release(performance.now(), state.shown.some((a) => a.urge >= 2)) && e.type === 'pointerup') pet();
        for (const ms of [0, 1250, window.REACT + 20]) setTimeout(paint, ms); // 動畫停著時也要換姿勢
      };
      el.addEventListener('pointerup', lift); el.addEventListener('lostpointercapture', lift);
      critters.append(el);
    }
    const nick = state.nicknames?.[role] || '';
    el.dataset.role = role;
    el.classList.toggle('busy', busy === true);
    if (el.firstChild.textContent !== nick) el.firstChild.textContent = nick;
    el.firstChild.hidden = !nick;
    el.style.left = x / Art.W * 100 + '%'; el.style.top = y / Art.H * 100 + '%';
    el.style.width = w / Art.W * 100 + '%'; el.style.height = h / Art.H * 100 + '%';
  });
}
// 窄條上的提示，書房開著時也要看得到：做完沒看、出錯、沒消息、斷線
const ALERTS = [['unread', 'done', '#a6cc91', '件做完了，還沒看', 'unread'], ['failed', 'error', '#b3a6ee', '件出錯停下', 'unread'], ['lost', 'stuck', '#e0b25c', '件做到一半沒消息', 'unread']];
let lastAlerts = '';
function showAlerts() {
  const key = JSON.stringify(state.alerts);
  if (key === lastAlerts) return;
  lastAlerts = key;
  const make = (icon, color, text, title, act, cls = '') => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'alert' + cls; b.title = title; b.setAttribute('aria-label', title);
    b.append(S.icon(icon, color, 14), text);
    b.addEventListener('click', () => study.send('alert', act, ...center(b)));
    return b;
  };
  const list = ALERTS.filter(([k]) => state.alerts?.[k]).map(([k, icon, color, what, act]) => make(icon, color, String(state.alerts[k]), `${state.alerts[k]} ${what}`, act));
  if (state.alerts?.trouble) list.push(state.alerts.trouble === 'bad' ? make('unplug', '#f08a6a', '', '連線有問題，點開看原因', 'health', ' bad') : make('unplug', '#a38e76', '', '很久沒收到消息，點開看說明', 'health'));
  document.getElementById('alerts').replaceChildren(...list);
}
const WORK = { edit: '改檔案', run: '跑指令', search: '查資料', other: '其他工作' };
let lastBooks = '';
function placeBooks() {
  const key = JSON.stringify(state.books);
  if (key === lastBooks) return;
  lastBooks = key;
  document.getElementById('books').replaceChildren(...Art.layoutBooks(state.books).map(({ x, y, w, h }, i) => {
    const { folder, kind, minutes } = state.books[i], el = document.createElement('div'), plate = document.createElement('span');
    const time = minutes < 60 ? `${minutes} 分鐘` : `${Math.floor(minutes / 60)} 小時${minutes % 60 ? ` ${minutes % 60} 分` : ''}`;
    el.className = 'book';
    plate.className = 'nameplate';
    plate.textContent = [folder, WORK[kind], time].filter(Boolean).join('・');
    el.append(plate);
    Object.assign(el.style, { left: x / Art.W * 100 + '%', top: y / Art.H * 100 + '%', width: w / Art.W * 100 + '%', height: h / Art.H * 100 + '%' });
    return el;
  }));
}
// 放空時只回應剛按的快捷鍵（hint），其他的等離開放空再說
function showBanner() {
  if (!state.banner || state.banner.id === lastBanner || (calm.mode && !state.banner.hint)) return;
  lastBanner = state.banner.id;
  banner.textContent = state.banner.text;
  banner.classList.toggle('hint', state.banner.hint);
  banner.hidden = false;
  window.linger(banner, state.banner.ms, () => { banner.hidden = true; });
}
function pet() {
  if (!cat.react(performance.now())) return;
  paint();
  setTimeout(paint, window.REACT + 20); // 動畫停著時也要收回來
}
function updateMotion() {
  document.body.classList.toggle('still', reduced());
  motion.setAttribute('aria-pressed', String(reduced()));
  clearInterval(timer);
  timer = document.hidden || paused() ? null : setInterval(paint, reduced() ? 1000 : 1000 / 12 / (state.pace ?? 1));
  paint();
}
study.onState((next) => {
  const now = performance.now(), wasReduced = reduced(), oldPace = state.pace;
  const oldBooks = state.books.length, opened = next.busy && !state.busy;
  state = next;
  document.body.classList.toggle('mini', state.mini === true);
  document.body.classList.toggle('urgent', state.shown.some((a) => a.status === 'waiting'));
  document.body.classList.toggle('loud', state.shown.some((a) => a.urge >= 2));
  sizeButton.textContent = state.mini ? '放大' : '縮成小窗';
  soundscape();
  if (painted && state.books.length > oldBooks) audio.page();
  painted = true;
  const wanted = new Set(state.shown.map((a) => a.id));
  for (const [id, entry] of actors) {
    if (!wanted.has(id)) { entry.button.remove(); actors.delete(id); }
  }
  // 同一個角色留在原來的一側，急件排序變動時也不交換兩張桌子。
  const occupied = new Set([...actors.values()].map((entry) => entry.target.slot));
  for (const a of state.shown) {
    let entry = actors.get(a.id);
    if (!entry) {
      entry = createActor(a.id);
      const slot = occupied.has(0) ? 1 : 0;
      occupied.add(slot);
      entry.target = destination(a, slot);
      entry.started = now;
      actors.set(a.id, entry);
    } else if (entry.status !== a.status) {
      entry.from = point(entry, now);
      entry.target = destination(a, entry.target.slot);
      entry.started = now;
    }
    label(entry, a);
  }
  document.getElementById('book-count').textContent = state.books.length;
  placeBooks();
  startCheer();
  const usageKey = JSON.stringify(state.usage);
  if (usageKey !== lastQuota) { window.UsageUI.compact(quota, state.usage, false); lastQuota = usageKey; }
  quota.hidden = !Object.keys(state.usage || {}).length;
  showAlerts();
  more.hidden = !state.more;
  more.textContent = '+' + state.more + ' 個對話';
  displayButton.hidden = state.displays < 2 || state.mini;
  if (opened) setCalm(null); // 從選單打開設定或小卡，就是要看資訊了
  showBanner();
  if (oldPace !== state.pace || (timer === null && !paused()) || wasReduced !== reduced()) updateMotion(); else paint();
});
more.addEventListener('click', () => study.send('more', ...center(more)));
document.getElementById('recap').addEventListener('click', (e) => study.send('recap', ...center(e.currentTarget)));
quota.addEventListener('click', () => study.send('usage', ...center(quota)));
motion.addEventListener('click', () => study.send('motion', !reduced()));
displayButton.addEventListener('click', () => study.send('display'));
sizeButton.addEventListener('click', () => study.send('size'));
room.addEventListener('contextmenu', (e) => { if (!e.defaultPrevented) { e.preventDefault(); study.send('menu', null); } });
// 小窗：拖空白處移動，拉角落調大小
let dragging = null;
room.addEventListener('pointerdown', (e) => {
  if (!state.mini || e.button !== 0 || e.target.closest('button, [data-role="cat"]')) return;
  dragging = e.pointerId;
  room.setPointerCapture(e.pointerId);
  study.send('mini-start', e.target.dataset.corner || '');
});
room.addEventListener('pointermove', () => { if (dragging !== null) study.send('mini-move'); });
for (const type of ['pointerup', 'pointercancel']) room.addEventListener(type, () => { if (dragging !== null) { dragging = null; study.send('mini-end'); } });
document.getElementById('settings').addEventListener('click', () => study.send('settings'));
document.getElementById('close').addEventListener('click', () => study.send('close'));
document.getElementById('calm').addEventListener('click', () => setCalm('manual'));
// 自己按的放空：點空白處離開。摸貓、點正在等我的角色、拖動小窗都不算
let pressed = { x: 0, y: 0 };
window.addEventListener('pointerdown', (e) => {
  pressed = { x: e.screenX, y: e.screenY };
  if (calm.touch(performance.now())) calmChanged();
}, true);
room.addEventListener('click', (e) => {
  if (!calm.mode || e.target.closest('#calm, [data-role="cat"], [data-status="waiting"], [data-status="seen"]')) return;
  if (Math.hypot(e.screenX - pressed.x, e.screenY - pressed.y) < 4 || e.detail === 0) setCalm(null);
});
window.addEventListener('pointermove', (e) => { if (calm.move(performance.now(), e.screenX, e.screenY)) calmChanged(); });
window.addEventListener('wheel', () => { if (calm.touch(performance.now())) calmChanged(); }, { passive: true });
window.addEventListener('keydown', (e) => {
  const was = calm.mode;
  if (calm.touch(performance.now())) calmChanged();
  if (e.key !== 'Escape') return;
  if (was) setCalm(null); else study.send('close');
});
systemMotion.addEventListener('change', updateMotion);
document.addEventListener('visibilitychange', () => { soundscape(); updateMotion(); startCheer(); });
paint();
