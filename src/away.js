// 離開回來時的一句摘要：判斷什麼時候離開、回來，以及那句話怎麼寫。不碰畫面。
const { duration } = require('./words');
const MIN = 60e3;
const BACK = 5e3; // 幾秒內動過鍵盤滑鼠才算回來

class Away {
  constructor({ idle = 10 * MIN } = {}) { this.idle = idle; this.at = null; this.locked = false; this.asleep = false; }
  lock(t) { this.locked = true; this.at ??= t; }
  unlock() { this.locked = false; }
  sleep(t) { this.asleep = true; this.at ??= t; }
  wake() { this.asleep = false; }
  // 每秒問一次。剛回來時回傳離開的時間，其他時候回傳 null
  poll(t, idleMs) {
    if (this.at === null) { if (idleMs >= this.idle) this.at = t - idleMs; return null; }
    if (this.locked || this.asleep || idleMs >= BACK) return null;
    const at = this.at; this.at = null;
    return at;
  }
}

const span = (ms) => duration(ms) + (ms < 60 * MIN ? '鐘' : '');

// 在等你和出錯的排前面，全部最多寫 3 個名稱；沒有事發生就回傳 null
function sentence(ms, { waiting, failed, done }) {
  let room = 3;
  const parts = [[waiting, '在等你'], [failed, '出錯停下了'], [done, '做完了']].filter(([l]) => l.length).map(([l, what]) => {
    const some = l.slice(0, room); room -= some.length;
    return some.length === l.length ? `${some.join('、')} ${what}` : some.length ? `${some.join('、')}等 ${l.length} 個 ${what}` : `${l.length} 個${what}`;
  });
  return parts.length ? `${ms < MIN ? '你不在的時候' : `你不在的 ${span(ms)}`}：${parts.join('，')}` : null;
}

module.exports = { Away, sentence };
