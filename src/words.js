// 一段時間怎麼寫，各處共用。例：12 分、1 小時 30 分、1 天 3 小時
function duration(ms) {
  const m = Math.max(0, Math.floor(ms / 60e3)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (m < 60) return `${m} 分`;
  return h < 24 ? `${h} 小時${m % 60 ? ` ${m % 60} 分` : ''}` : `${d} 天${h % 24 ? ` ${h % 24} 小時` : ''}`;
}
module.exports = { duration };
