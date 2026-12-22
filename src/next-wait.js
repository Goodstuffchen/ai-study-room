// 跳到等最久那個的快捷鍵：連按時輪到誰，以及泡泡怎麼寫。不碰畫面。
const { duration } = require('./words');
const MIN = 60e3, KEEP = 10e3;

class NextWait {
  constructor() { this.last = -Infinity; this.visited = new Set(); }
  // items：在等的 { id, since }；t 是真正的時間。10 秒內連按換下一個，全部看過就再從頭
  pick(items, t) {
    const list = [...items].sort((a, b) => a.since - b.since);
    if (t - this.last > KEEP) this.visited.clear();
    this.last = t;
    if (!list.length) return null;
    let i = list.findIndex((x) => !this.visited.has(x.id));
    if (i < 0) { this.visited.clear(); i = 0; }
    this.visited.add(list[i].id);
    return { item: list[i], number: i + 1, total: list.length };
  }
}

const waited = (ms) => (ms < MIN ? '剛剛開始' : `等了 ${duration(ms)}`);
const jumpText = ({ item, number, total }, now) => `${item.name} 在等你（${waited(now - item.since)}）${total > 1 ? ` ${number}/${total}` : ''}`;
const calmText = (busy) => (busy ? `沒人在等你，${busy} 位正在忙` : '書房很安靜，沒人在等你');

module.exports = { NextWait, jumpText, calmText };
