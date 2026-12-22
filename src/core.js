// 狀態規則。不碰畫面和檔案，時間由外面傳入，方便測試。
const crypto = require('crypto');
const { trackWait, closeTool } = require('./waits');
const { duration } = require('./words');
const SEC = 1000, MIN = 60 * SEC, DAY = 24 * 60 * MIN;

const DEFAULTS = {
  waitDelay: 3 * SEC,       // 等待超過多久才算急
  recheck: 5 * MIN,         // 已查看後多久再變暖色一次
  rest: 5 * MIN,            // 做完多久去沙發
  leave: 30 * MIN,          // 做完多久離開
  stuck: 10 * MIN,          // 工作中多久沒動靜算可能卡住
  stuckLeave: 60 * MIN,     // 工作中多久沒動靜就離開
  subSilent: 10 * MIN,      // 子任務多久沒動靜就不再等它
  bookMin: 1 * MIN,         // 一輪多久才算一本書
  lateEvent: 1500,          // 停下後這段時間內到的工具事件，視為晚到的舊事件
  dayStartHour: 4,
  slots: 2,
};
const WAVE = 5 * MIN, SIGN = 15 * MIN; // 等多久開始揮手、舉牌子
const COLORS = ['#4a78b0', '#5a9150', '#8662a8', '#c25a80', '#2fa39b', '#c3ccd1'];
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);

class Study {
  constructor({ now = Date.now, settings = {}, saved = {} } = {}) {
    this.now = now;
    this.cfg = { ...DEFAULTS, ...settings };
    this.sessions = new Map();
    this.order = 0;
    this.lastEvent = {};
    this.folderColors = { ...(saved.folderColors || {}) };
    this.waitMarks = new Map(Array.isArray(saved.waitMarks) ? saved.waitMarks.filter((x) => Array.isArray(x) && /^receipt:\d+$/.test(x[0])) : []);
    const d = saved.day && saved.day.key === this.dayKey() ? saved.day : {};
    // seen：已經看過的結果（對話雜湊 -> 停下的時間），重開後才不會又冒出來
    this.day = { key: this.dayKey(), books: d.books || [], unread: d.unread || [], hidden: d.hidden || [], seen: d.seen || {}, asked: d.asked || [], cheered: d.cheered || 0 };
  }

  dayStart() {
    const d = new Date(this.now());
    d.setHours(d.getHours() - this.cfg.dayStartHour);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), this.cfg.dayStartHour).getTime();
  }

  dayKey() {
    const d = new Date(this.now());
    d.setHours(d.getHours() - this.cfg.dayStartHour);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  save() {
    const waitMarks = [];
    for (const s of this.sessions.values()) {
      for (const w of s.waits) {
        if (w.key.startsWith('receipt:') && (w.seenAt || w.handled)) {
          waitMarks.push([w.key, { seenAt: w.seenAt, handled: w.handled, rewarmSeen: w.rewarmSeen }]);
        }
      }
    }
    return { folderColors: this.folderColors, day: this.day, waitMarks };
  }

  recover(events, pending) {
    let time = this.now();
    const replay = new Study({ now: () => time, settings: this.cfg });
    replay.day.seen = this.day.seen; replay.day.hidden = this.day.hidden;
    const start = this.dayStart(), known = new Set(events.map((e) => hash(e.session)));
    const receipts = new Set(events.map((e) => e.receipt));
    const carried = (pending || []).filter((w) => !receipts.has(w.receipt) && !this.waitMarks.get(`receipt:${w.receipt}`)?.handled)
      .map((w) => ({ ...w, type: 'wait', toolKind: w.run ? 'run' : null }));
    const history = [...carried, ...events].sort((a, b) => a.at - b.at || a.receipt - b.receipt);
    for (const event of history) { time = event.at; replay.handle(event); }
    time = this.now();
    if (pending) {
      // 以同一個 SQLite 快照裡仍未結案的項目為準，包含已手動移除和超過 24 小時的情況。
      for (const s of replay.sessions.values()) s.waits = [];
      for (const w of pending) {
        const key = `receipt:${w.receipt}`;
        if (this.waitMarks.get(key)?.handled) continue;
        const s = replay.sessionFor(w, w.at);
        s.waits.push({ key, at: w.at, sub: w.sub, tool: w.tool, toolId: w.toolId, run: w.run, silent: w.notified });
        s.gone = false;
      }
    }
    replay.tick();
    // 書房關著時做完、出錯的也要補回來
    for (const b of replay.day.books) if (b.at >= start && !this.day.books.some((x) => x.k === b.k)) this.day.books.push(b);
    for (const x of replay.day.asked) if (!this.day.asked.some((y) => y.k === x.k)) this.day.asked.push(x);
    this.day.unread = [...this.day.unread.filter((u) => !known.has(u.id)), ...replay.day.unread.filter((u) => u.at >= start)];
    for (const s of replay.sessions.values()) {
      if (this.sessions.has(s.id)) continue;
      if (s.book) s.book = this.day.books.find((b) => b.k === s.book.k) || null;
      s.order = ++this.order;
      for (const w of s.waits) Object.assign(w, this.waitMarks.get(w.key));
      this.sessions.set(s.id, s);
      this.colorOf(s.folder);
    }
    this.waitMarks.clear();
    for (const [agent, last] of Object.entries(replay.lastEvent)) {
      this.lastEvent[agent] = Math.max(this.lastEvent[agent] || 0, last);
    }
  }

  colorOf(folder) {
    if (this.folderColors[folder] === undefined) {
      const used = COLORS.map((_, i) => Object.values(this.folderColors).filter((c) => c === i).length);
      this.folderColors[folder] = used.indexOf(Math.min(...used));
    }
    return this.folderColors[folder];
  }
  setColor(folder, i) { if (i >= 0 && i < COLORS.length) this.folderColors[folder] = i; }

  /* ---------- 收事件 ---------- */
  sessionFor(e, t) {
    let s = this.sessions.get(e.session);
    if (!s) {
      s = { id: e.session, agent: e.agent, folder: e.folder, order: ++this.order, state: 'working', turnStart: t, stoppedAt: null,
        lastAt: t, subs: new Map(), waits: [], open: new Map(), hadSub: false, interrupted: false, seen: false, gone: false, tool: null, book: null, idle: 0, reason: null, did: new Set() };
      this.sessions.set(e.session, s);
      this.colorOf(e.folder);
    }
    return s;
  }
  handle(e) {
    const t = e.at ?? this.now();
    this.lastEvent[e.agent] = Math.max(this.lastEvent[e.agent] || 0, t);
    if ((e.type === 'end' || e.type === 'subStop') && !this.sessions.has(e.session)) return;
    const s = this.sessionFor(e, t);

    if (s.gone) this.day.unread = this.day.unread.filter((u) => !(u.lost && u.id === hash(s.id))); // 又有消息了

    if (e.type === 'toolEnd' && e.toolKind) { s.did.add(e.toolKind); if (s.book) s.book.kind = this.workKind(s); }
    // hooks 是非同步送出的，停下後可能還有晚到的工具事件
    const stopped = s.state !== 'working';
    if (stopped && !e.sub && (e.type === 'toolStart' || e.type === 'toolEnd') && t - s.stoppedAt < this.cfg.lateEvent) {
      if (e.type === 'toolEnd') closeTool(s, { ...e, at: t });
      return;
    }
    if (e.type === 'subStop' && !s.subs.has(e.sub)) return; // 沒有開始過的子任務結束，不算動靜

    const sub = e.sub && e.type !== 'subStop' ? this.touchSub(s, e.sub, t) : null;
    s.lastAt = Math.max(s.lastAt, t);

    const previousWaits = s.waits.length;
    const before = [...s.waits];
    trackWait(s, { ...e, at: t }, () => this.waitKey(e));
    for (const w of before) if (!s.waits.includes(w)) this.countWait(s, w, t);
    switch (e.type) {
      case 'prompt':
        // 子任務的核准請求不會因為我傳新訊息而消失
        Object.assign(s, { turnStart: t, hadSub: false, book: null, tool: null, doneAt: null, idle: 0, did: new Set() });
        for (const [k, v] of s.subs) if (v.done) s.subs.delete(k);
        this.day.unread = this.day.unread.filter((u) => u.id !== hash(s.id));
        this.work(s, t);
        break;
      case 'autoPrompt': this.work(s, t); break;
      case 'toolStart': {
        if (sub) sub.tool = e.toolKind; else { s.tool = e.toolKind; this.work(s, t); }
        this.wake(s, t);
        break;
      }
      case 'toolEnd':
        if (!sub) this.work(s, t);
        this.wake(s, t);
        break;
      case 'wait':
        if (!sub) this.work(s, t); else this.wake(s, t);
        break;
      case 'waitNotice': // 通常跟在權限請求後面；已經知道在等就不重複
        if (s.waits.length > previousWaits) this.work(s, t);
        break;
      case 'subStart': s.hadSub = true; this.wake(s, t); break;
      case 'subStop': {
        const x = s.subs.get(e.sub);
        x.done = true; x.lastAt = t;
        this.settle(s, t);
        break;
      }
      case 'stop': this.halt(s, 'done', t); break;
      case 'interrupt': s.interrupted = true; s.subs.clear(); this.halt(s, 'done', t); s.interrupted = true; break;
      case 'error':
        s.reason = e.reason || null;
        if (s.book) { this.day.books = this.day.books.filter((b) => b !== s.book); s.book = null; }
        this.halt(s, 'error', t);
        break;
      case 'end':
        if (stopped && !this.running(s)) this.leave(s);
        this.sessions.delete(s.id);
        break;
    }
  }

  // 今天等了我幾次。每次等待只算一次；很快就過的、Codex 自動核准的、昨天留下來的不算
  countWait(s, w, t) {
    if (w.counted || w.auto || (s.agent === 'codex' && w.auto === undefined) || t - w.at < this.cfg.waitDelay) return;
    w.counted = true;
    const k = hash(w.key);
    if (w.at >= this.dayStart() && !this.day.asked.some((x) => x.k === k)) this.day.asked.push({ k, folder: s.folder });
  }
  waitKey(e) { return e.receipt ? `receipt:${e.receipt}` : `${e.session}#${++this.order}`; }
  touchSub(s, id, t) {
    let x = s.subs.get(id);
    if (!x) s.subs.set(id, x = { tool: null });
    x.lastAt = t; x.done = false; s.hadSub = true;
    return x;
  }
  // 做完後又被叫醒：中間閒著的時間不算工作
  resume(s, t) { if (s.doneAt) { s.idle += Math.max(0, t - s.endAt); s.doneAt = null; } }
  wake(s, t = this.now()) { s.gone = false; if (s.doneAt && this.running(s, t)) this.resume(s, t); }
  work(s, t) { this.resume(s, t); Object.assign(s, { state: 'working', stoppedAt: null, doneAt: null, interrupted: false, seen: false, gone: false }); }
  halt(s, state, t) {
    s.state = state; s.stoppedAt = t; s.doneAt = null; s.gone = false; s.tool = null;
    s.seen = this.day.seen[hash(s.id)] === t;
    this.settle(s, t);
  }

  running(s, t = this.now()) { return [...s.subs.values()].some((x) => !x.done && t - x.lastAt < this.cfg.subSilent); }
  // 主 Agent 停下，而且子任務都結束，才算真的做完
  settle(s, t = this.now()) {
    if (s.state === 'working' || s.doneAt || s.waits.length || this.running(s, t)) return;
    // 等子任務等到逾時的，以逾時那一刻為準，重開後算出來才會一樣
    s.doneAt = Math.min(t, Math.max(s.stoppedAt, ...[...s.subs.values()].map((x) => (x.done ? x.lastAt : x.lastAt + this.cfg.subSilent))));
    s.endAt = Math.max(s.stoppedAt, ...[...s.subs.values()].map((x) => x.lastAt));
    if (s.state === 'done' && !s.interrupted) this.addBook(s);
  }
  // 這一輪算哪種工作：有改檔案就算改檔案，再來是跑指令，只查資料才算查資料
  workKind(s) { return ['edit', 'run', 'search'].find((k) => s.did.has(k)) || 'other'; }
  addBook(s) {
    const ms = s.endAt - s.turnStart - s.idle;
    if (ms < this.cfg.bookMin && !s.hadSub) return;
    const minutes = Math.max(1, Math.round(ms / MIN));
    if (s.book && this.day.books.includes(s.book)) { Object.assign(s.book, { minutes, at: s.doneAt, kind: this.workKind(s) }); return; }
    s.book = { k: hash(`${s.id}@${s.turnStart}`), agent: s.agent, folder: s.folder, minutes, at: s.doneAt, kind: this.workKind(s) };
    this.day.books.push(s.book);
  }
  // 離開書房；還沒看過的結果留在窄條
  leave(s) {
    s.gone = true;
    if (s.doneAt && !s.seen && !s.interrupted) this.note(s, { at: s.doneAt, stop: s.stoppedAt, error: s.state === 'error', reason: s.reason });
  }
  // 工作到一半就沒消息：離開時也留個記號，不能無聲消失
  lose(s) { s.gone = true; this.note(s, { at: s.lastAt, stop: s.lastAt, lost: true }); }
  note(s, what) {
    const id = hash(s.id);
    if (this.day.hidden.includes(s.folder) || this.day.seen[id] === what.stop) return;
    this.day.unread = this.day.unread.filter((u) => u.id !== id);
    this.day.unread.push({ id, agent: s.agent, folder: s.folder, ...what });
  }

  /* ---------- 時間到了要做的事 ---------- */
  tick() {
    const t = this.now(), c = this.cfg;
    if (this.day.key !== this.dayKey()) this.day = { key: this.dayKey(), books: [], unread: [], hidden: [], seen: {}, asked: [], cheered: 0 };
    for (const s of this.sessions.values()) {
      for (const w of s.waits) this.countWait(s, w, t);
      // 子任務太久沒動靜，或它後來又動起來
      if (s.state !== 'working') { if (s.doneAt && this.running(s)) this.resume(s, t); else this.settle(s); }
      if (s.gone) { if (t - s.lastAt > DAY) this.sessions.delete(s.id); continue; }
      if (s.waits.some((w) => !w.handled && !w.auto)) continue; // 等我時不離開
      if (s.doneAt) { if (t - s.doneAt >= c.leave) this.leave(s); } else if (t - s.lastAt >= c.stuckLeave) this.lose(s);
    }
  }

  /* ---------- 給畫面看的資料 ---------- */
  waitOf(s) {
    const t = this.now();
    const ws = s.waits.filter((w) => !w.handled && !w.auto && t - w.at >= this.cfg.waitDelay);
    if (!ws.length) return null;
    const warm = ws.filter((w) => !w.seenAt || (!w.rewarmSeen && t - w.seenAt >= this.cfg.recheck));
    return { warm: warm.length > 0, at: Math.min(...ws.map((w) => w.at)), keys: warm.map((w) => w.key), run: ws.every((w) => w.run),
      all: ws.map((w) => ({ key: w.key, warm: warm.includes(w), ...(w.silent ? { silent: true } : {}) })) };
  }
  describe(s) {
    const t = this.now(), w = this.waitOf(s), mins = (a) => Math.max(0, Math.floor((t - a) / MIN));
    let status, text;
    if (w) {
      status = w.warm ? 'waiting' : 'seen';
      const m = mins(w.at);
      // 核准之後沒有事件，指令跑完才知道，所以久了要說明有兩種可能
      const maybe = w.run && t - w.at >= this.cfg.recheck;
      const label = !w.warm ? '已查看' : t - w.at >= DAY ? '等待未結案' : maybe ? '等你或仍在跑' : '等你回應';
      text = label + '・' + (m ? `等了 ${duration(t - w.at)}` : '剛剛');
    } else if (s.doneAt) {
      const m = mins(s.doneAt), ago = m ? `${duration(t - s.doneAt)}前` : '剛剛';
      if (s.state === 'error') { status = 'error'; text = (s.reason === 'limit' ? '額度用完・' : '出錯停下・') + ago; }
      else if (t - s.doneAt >= this.cfg.rest) { status = 'rest'; text = '做完休息・' + ago; }
      else { status = 'done'; text = (s.interrupted ? '已中斷・' : '做完了・') + ago; }
    } else if (t - s.lastAt >= this.cfg.stuck) { status = 'stuck'; text = `可能卡住・${duration(t - s.lastAt)}沒動靜`; }
    else { status = 'working'; const spent = t - s.turnStart - s.idle; text = '工作中・' + (spent >= MIN ? duration(spent) : '剛開始'); }
    const subs = [...s.subs.values()];
    const active = subs.filter((x) => !x.done && t - x.lastAt < this.cfg.subSilent);
    const showSubs = subs.length && !s.doneAt;
    const elapsedMinutes = Math.max(0, Math.floor(((s.doneAt ? s.endAt : t) - s.turnStart - s.idle) / MIN));
    return { id: s.id, agent: s.agent, folder: s.folder, name: s.folder, status, text, tool: s.state === 'working' ? s.tool : null, interrupted: s.interrupted,
      subs: showSubs ? { done: subs.filter((x) => x.done).length, total: subs.filter((x) => x.done).length + active.length, active: active.map((x) => x.tool || 'other') } : null,
      elapsedMinutes, order: s.order, waitKeys: w ? w.keys : [], waits: w ? w.all : [], seen: s.seen, reason: s.reason, since: w ? w.at : s.doneAt,
      urge: status !== 'waiting' ? 0 : t - w.at >= SIGN ? 3 : t - w.at >= WAVE ? 2 : 1 };
  }
  taskDetails(id) {
    const s = this.sessions.get(id);
    if (!s) return [];
    const t = this.now();
    return [...s.subs.values()].map((task, i) => ({
      number: i + 1, tool: task.tool,
      status: task.done ? 'done' : t - task.lastAt >= this.cfg.subSilent ? 'quiet' : 'active',
    }));
  }
  shelfBooks() {
    return this.day.books.map(({ agent, minutes, kind, folder }) => ({ agent, minutes, kind, folder: this.day.hidden.includes(folder) ? null : folder }));
  }
  // 小慶祝：今天第 1 本和第 10 本各一次。有人在等時先不慶祝；一次累積兩個就只慶祝大的
  cheer() {
    const v = this.view();
    if ([...v.shown, ...v.more].some((x) => x.waits.length)) return null;
    return [10, 1].find((n) => this.day.books.length >= n && this.day.cheered < n) || null;
  }
  markCheered(n) { this.day.cheered = Math.max(this.day.cheered, n); }
  // 今日回顧。時間只算已經完成、放上書架的工作
  recap() {
    const books = this.shelfBooks(), minutes = new Map(), asked = new Map(), sum = (l) => l.reduce((n, b) => n + b.minutes, 0);
    const add = (map, folder, n) => map.set(folder, (map.get(folder) || 0) + n);
    for (const b of books) add(minutes, b.folder, b.minutes);
    for (const x of this.day.asked) add(asked, this.day.hidden.includes(x.folder) ? null : x.folder, 1);
    // 最多列 5 個，其餘和隱藏的資料夾合成「其他」
    const top = (map) => {
      const named = [...map].filter(([f]) => f !== null).sort((a, b) => b[1] - a[1]), shown = named.slice(0, 5);
      const rest = (map.get(null) || 0) + named.slice(5).reduce((n, [, v]) => n + v, 0);
      return [...shown.map(([name, value]) => ({ name, value, color: COLORS[this.folderColors[name]] })), ...(rest ? [{ name: '其他', value: rest }] : [])];
    };
    const kind = (k) => books.filter((b) => (b.kind || 'other') === k).length;
    return { total: books.length, kinds: { edit: kind('edit'), run: kind('run'), search: kind('search'), other: kind('other') }, folders: top(minutes),
      agents: { claude: sum(books.filter((b) => b.agent === 'claude')), codex: sum(books.filter((b) => b.agent === 'codex')) },
      asked: { total: this.day.asked.length, folders: top(asked) }, hour: this.cfg.dayStartHour };
  }
  view() {
    const rank = { waiting: 0, seen: 1, working: 2, stuck: 2, error: 3, done: 4, rest: 5 };
    const list = [...this.sessions.values()].filter((s) => !s.gone).map((s) => this.describe(s))
      .filter((x) => x.status === 'waiting' || x.status === 'seen' || !this.day.hidden.includes(x.folder)); // 隱藏的資料夾，等我時還是要出現
    // 名牌編號和撞色：先來的優先，不受狀態排序影響
    const byOrder = [...list].sort((a, b) => a.order - b.order), taken = new Set();
    for (const x of byOrder) {
      const same = byOrder.filter((y) => y.folder === x.folder);
      if (same.length > 1) x.name = `${x.folder} ${same.indexOf(x) + 1}`;
      let c = this.colorOf(x.folder);
      for (let i = 0; taken.has(c) && i < COLORS.length; i++) c = (c + 1) % COLORS.length;
      taken.add(c); x.color = COLORS[c];
    }
    list.sort((a, b) => rank[a.status] - rank[b.status] || a.order - b.order);
    return {
      shown: list.slice(0, this.cfg.slots), more: list.slice(this.cfg.slots),
      urgent: list.some((x) => x.status === 'waiting'),
      unread: this.day.unread.map((u) => ({ ...u })), books: this.day.books.length, hidden: this.day.hidden.length,
    };
  }

  // 從某個時間到現在，哪些 Agent 開始等我、出錯或做完。只列名稱，子任務算在主 Agent 身上
  since(from) {
    const out = { waiting: [], failed: [], done: [] }, v = this.view(), known = new Set();
    const names = new Map([...v.shown, ...v.more].map((x) => [x.id, x.name]));
    for (const s of [...this.sessions.values()].sort((a, b) => a.order - b.order)) {
      known.add(hash(s.id));
      const name = names.get(s.id) || s.folder;
      if (this.waitOf(s)) { if (s.waits.some((w) => !w.handled && !w.auto && w.at >= from)) out.waiting.push(name); continue; }
      if (this.day.hidden.includes(s.folder)) continue;
      if (s.state === 'error') { if (s.stoppedAt >= from) out.failed.push(name); }
      else if (s.doneAt >= from && !s.interrupted) out.done.push(name);
    }
    // 對話已經關掉的，只剩窄條上的記號
    for (const u of this.day.unread) if (!known.has(u.id) && !u.lost && u.at >= from) out[u.error ? 'failed' : 'done'].push(u.folder);
    return out;
  }

  /* ---------- 我做的動作 ---------- */
  // 看過了：等待中的退掉暖色；做完的不再留「✓」
  markSeen(id) {
    const s = this.sessions.get(id); if (!s) return;
    const t = this.now();
    if (s.doneAt) { s.seen = true; this.day.seen[hash(s.id)] = s.stoppedAt; }
    for (const w of s.waits) { if (w.seenAt) { if (t - w.seenAt >= this.cfg.recheck) w.rewarmSeen = true; } else if (t - w.at >= this.cfg.waitDelay) w.seenAt = t; }
  }
  markHandled(id, discard = false) {
    const s = this.sessions.get(id);
    if (!s) return [];
    const keys = s.waits.map((w) => w.key);
    if (discard) s.waits = [];
    else for (const w of s.waits) w.handled = true;
    return keys;
  }
  // Codex 的核准請求要先查它的核准設定；開「代我核准」時不算在等人
  uncheckedWaits() {
    return [...this.sessions.values()].filter((s) => s.agent === 'codex' && s.waits.some((w) => !w.handled && w.auto === undefined)).map((s) => s.id);
  }
  markAuto(id, auto) { const s = this.sessions.get(id); if (s) for (const w of s.waits) if (w.auto === undefined) w.auto = auto; }
  clearUnread() { for (const u of this.day.unread) this.day.seen[u.id] = u.stop; this.day.unread = []; }
  // 還不知道結果的 Codex 對話，拿去和它自己的紀錄核對
  unsure() {
    const t = this.now();
    return [...this.sessions.values()].filter((s) => s.agent === 'codex' && (s.state === 'working' || (s.state === 'done' && !s.interrupted && t - s.stoppedAt < MIN)));
  }
  confirm(id, end, apply = (e) => this.handle(e)) {
    const s = this.sessions.get(id);
    if (!s || !end || end.at < s.turnStart || end.at < s.lastAt - 5 * SEC || this.now() - end.at < 5 * SEC) return false;
    if (s.state === 'error' || (s.state === 'done' && end.type !== 'error')) return false;
    apply({ agent: s.agent, session: s.id, folder: s.folder, type: end.type, at: end.at, reason: end.reason });
    return true;
  }
  hideFolder(f) { if (!this.day.hidden.includes(f)) this.day.hidden.push(f); this.day.unread = this.day.unread.filter((u) => u.folder !== f); }
  showAllFolders() { this.day.hidden = []; }
}

module.exports = { Study, DEFAULTS, COLORS };
