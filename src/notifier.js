// 通知規則：決定什麼時候跳、跳什麼，不負責真的顯示。
const SEC = 1000, MIN = 60 * SEC;
class Notifier {
  constructor({ now = Date.now, send, merge = 5 * SEC, gap = 60 * SEC, remind = 5 * MIN }) {
    Object.assign(this, { now, send, merge, gap, remind });
    this.known = new Map(); // key -> { at: 通知時間, reminded }
    this.last = -Infinity; this.lastItems = []; this.focusUntil = null;
  }
  get focusing() { return this.focusUntil !== null; }
  startFocus(ms) { this.focusUntil = ms === null ? Infinity : this.now() + ms; }
  stopFocus() { if (this.focusing) { this.focusUntil = null; this.summary = true; } }

  // items：目前需要通知的事 { key, id, kind: 'wait' | 'error', name, warm, reason }
  // 看過的也要列進來（warm: false），才記得它已經通知過
  update(items) {
    items = items.filter((i) => !i.silent);
    const t = this.now();
    if (this.focusing && t >= this.focusUntil) this.stopFocus();
    const keys = new Set(items.map((i) => i.key));
    for (const k of this.known.keys()) if (!keys.has(k)) this.known.delete(k);
    if (this.focusing) return;
    if (this.summary) { // 專心結束：整理成一則
      this.summary = false;
      const left = items.filter((i) => i.warm);
      if (left.length && !this.fire(left, t, '專心時間結束，')) { this.summary = true; return; }
      for (const i of items) if (!this.known.has(i.key)) this.known.set(i.key, { at: t });
      return;
    }
    const fresh = items.filter((i) => i.warm && !this.known.has(i.key));
    const again = items.filter((i) => { const k = this.known.get(i.key); return i.kind === 'wait' && i.warm && k && !k.reminded && t - k.at >= this.remind; });
    if (fresh.length && t - this.first < this.merge) { // 剛跳過一則：合併取代，不另外多跳
      const still = this.lastItems.filter((i) => items.some((x) => x.key === i.key && x.warm));
      this.fire([...still, ...fresh], t, '', true);
    } else if ((fresh.length || again.length) && t - this.last >= this.gap) {
      if (this.fire([...fresh, ...again], t, fresh.length ? '' : '還在等：')) {
        for (const i of again) this.known.get(i.key).reminded = true;
      }
    }
  }
  fire(items, t, prefix = '', replace = false) {
    const w = items.filter((i) => i.kind === 'wait'), e = items.filter((i) => i.kind === 'error');
    const names = (l) => [...new Set(l.map((i) => i.name))].join('、');
    const stop = e.length && e.every((i) => i.reason === 'limit') ? '額度用完，停下來了' : '出錯停下來了';
    const title = prefix + (w.length && e.length ? `${new Set(w.map((i) => i.id)).size} 個在等你，${e.length} 個出錯`
      : w.length ? (new Set(w.map((i) => i.id)).size > 1 ? `有 ${new Set(w.map((i) => i.id)).size} 個 Agent 在等你` : `${names(w)} 在等你`)
      : `${names(e)} ${stop}`);
    const body = [w.length ? `等你回應：${names(w)}` : '', e.length ? `${stop}：${names(e)}` : ''].filter(Boolean).join('\n');
    if (this.send({ title, body, ids: [...new Set(items.map((i) => i.id))], keys: items.map((i) => i.key), hasWait: w.length > 0, replace }) === false) return false;
    if (!replace) this.first = t;
    this.last = t; this.lastItems = items;
    for (const i of items) if (!this.known.has(i.key)) this.known.set(i.key, { at: t });
    return true;
  }
}
module.exports = { Notifier };
