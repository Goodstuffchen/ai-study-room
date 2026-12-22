const test = require('node:test');
const assert = require('node:assert/strict');
const { Weather } = require('../src/weather');
const { LOOK, blend } = require('../src/ui/room-weather');
const HOUR = 3600e3, at = (s) => new Date(s).getTime();
// 固定的亂數，結果每次都一樣
const dice = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function run(from, days, options = {}) {
  const w = new Weather(null, dice()), spent = {}, steps = [];
  let last = null;
  for (let t = at(from), end = t + days * 24 * HOUR; t < end; t += 10 * 60e3) {
    const v = w.update(t, { day: 'x', ...options }); spent[v.to] = (spent[v.to] || 0) + 1;
    if (last && last !== v.to) steps.push([last, v.to, t]);
    last = v.to;
  }
  const all = Object.values(spent).reduce((a, b) => a + b);
  return { share: (...k) => k.reduce((n, x) => n + (spent[x] || 0), 0) / all, steps };
}

test('夏天：約六成晴或多雲、三成雨、一成霧，不下雪', () => {
  const { share } = run('2027-06-01T08:00', 90), near = (n, want) => assert.ok(Math.abs(n - want) < .06, `${n} 應接近 ${want}`);
  near(share('clear', 'cloudy'), .6); near(share('rain', 'heavy'), .3); near(share('fog'), .1); assert.equal(share('snow'), 0);
});
test('冬天會下雪，聖誕節那幾天機會更高', () => {
  assert.ok(run('2027-01-05T08:00', 50).share('snow') > .04);
  const { next } = require('../src/weather'), rolls = (date) => { const r = dice(3); let snow = 0; for (let i = 0; i < 4000; i++) if (next('cloudy', new Date(date), r) === 'snow') snow++; return snow; };
  assert.ok(rolls('2026-12-24T12:00') > rolls('2027-01-10T12:00') * 1.5);
});
test('先多雲才下雨，大雨先變小雨再停', () => {
  const { steps } = run('2027-06-01T08:00', 60);
  for (const [a, b] of steps) { if (b === 'rain') assert.ok(['cloudy', 'heavy'].includes(a)); if (b === 'heavy' || a === 'heavy') assert.ok(a === 'rain' || b === 'rain'); }
});
test('滿月和煙火的晚上只會是晴天；關掉節日裝飾就照常', () => {
  for (const night of ['2026-09-25T19:00', '2026-12-31T22:00', '2027-01-01T03:00']) {
    const w = new Weather({ auto: { kind: 'heavy', at: at(night) - HOUR / 2, until: at(night) + HOUR / 4 } }, dice());
    assert.equal(w.update(at(night), { day: 'x' }).to, 'clear');
  }
  const w = new Weather({ auto: { kind: 'heavy', at: at('2026-12-31T21:50'), until: at('2026-12-31T22:30') } }, dice());
  assert.equal(w.update(at('2026-12-31T22:00'), { day: 'x', decorated: false }).to, 'heavy');
});
test('自己挑的蓋過自動，換日恢復；過渡快慢不同', () => {
  const t = at('2027-06-01T10:00'), w = new Weather({ auto: { kind: 'clear', at: t, until: t + 3 * HOUR } }, dice());
  w.update(t, { day: 'a' }); w.choose('heavy', 'a');
  const picked = w.update(t + 1000, { day: 'a' }); assert.deepEqual([picked.from, picked.to, picked.ms], ['clear', 'heavy', 5000]);
  assert.equal(w.update(t + 2 * HOUR, { day: 'a' }).to, 'heavy');
  assert.equal(w.update(t + 2 * HOUR + 1, { day: 'b' }).to, 'clear'); assert.equal(w.pick, null);
  const flow = w.update(t + 3 * HOUR + 5000, { day: 'b' }); assert.deepEqual([flow.to, flow.at, flow.ms], ['cloudy', t + 3 * HOUR, 120e3]);
});
test('關掉開關就一直晴天，但還是可以自己挑', () => {
  const t = at('2027-06-01T10:00'), w = new Weather({ auto: { kind: 'rain', at: t, until: t + HOUR } }, dice());
  assert.equal(w.update(t, { day: 'a', on: false }).to, 'clear'); w.choose('fog', 'a'); assert.equal(w.update(t, { day: 'a', on: false }).to, 'fog');
});
test('存起來再打開還是同一場雨；隔很久、檔案壞掉或時間被往回調都能接著用', () => {
  const t = at('2027-06-01T10:00'), first = new Weather({ auto: { kind: 'rain', at: t, until: t + 2 * HOUR } }, dice());
  const before = first.update(t + 60e3, { day: 'a' }), again = new Weather(JSON.parse(JSON.stringify(first.save())), dice(99)).update(t + HOUR, { day: 'a' });
  assert.deepEqual([again.to, again.at], [before.to, before.at]);
  for (const [saved, now] of [[first.save(), t + 900 * HOUR], [first.save(), t - 900 * HOUR], [{ auto: { kind: 'x' }, pick: 3, shown: {} }, t]]) assert.ok(new Weather(saved, dice()).update(now, { day: 'z' }).to);
});
test('彩虹只在白天雨停後出現，自己挑天氣時不出現', () => {
  const w = new Weather(null, dice()); let seen = 0, last = null;
  for (let t = at('2027-06-01T00:00'); t < at('2027-08-30T00:00'); t += 120e3) {
    const v = w.update(t, { day: 'x' }); if (v.to === 'rain') last = t;
    if (v.rainbow && t >= v.rainbow[0]) { seen++; const h = new Date(t).getHours(); assert.ok(h >= 9 && h <= 16); assert.ok(t - last < 15 * 60e3); assert.ok(['clear', 'cloudy'].includes(v.to)); }
  }
  assert.ok(seen > 3);
});
test('變化時雲先來雨才下，停的時候雨先停', () => {
  const start = blend(LOOK.clear, LOOK.heavy, .3), stop = blend(LOOK.heavy, LOOK.clear, .3);
  assert.ok(start.cloud > .4 && start.rain === 0); assert.ok(stop.rain < .6 && stop.cloud === 1);
  assert.deepEqual(blend(LOOK.clear, LOOK.snow, 1), LOOK.snow); assert.deepEqual(blend(LOOK.clear, LOOK.snow, 0), LOOK.clear);
});
