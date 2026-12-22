// 書房窗外的天氣：自己安排，或照使用者挑的。純裝飾，不上網，也不看實際天氣。時間由外面傳入
const { season, holiday } = require('./ui/room-seasons');
const MIN = 60e3, HOUR = 60 * MIN;
const NAMES = { clear: '晴', cloudy: '多雲', rain: '小雨', heavy: '大雨', fog: '霧', snow: '雪' };
// 每種維持多久。這組時間和 next 的機率合起來，約六成晴或多雲、三成雨、一成霧
const LAST = { clear: [2 * HOUR, 3 * HOUR], cloudy: [HOUR, 1.5 * HOUR], rain: [HOUR, 3 * HOUR], heavy: [30 * MIN, HOUR], fog: [HOUR, 3 * HOUR], snow: [HOUR, 3 * HOUR] };
const SLOW = 2 * MIN, QUICK = 5e3, RAINBOW = 5 * MIN;

// 滿月和煙火只有幾個晚上，那時不讓壞天氣擋住
function showNight(date) {
  const h = date.getHours();
  return (h >= 17 || h < 6) && ['midAutumn', 'newYear'].includes(holiday(date));
}
// 接著是哪一種。先多雲才下雨，大雨先變小雨再停
function next(kind, date, random) {
  if (kind === 'clear') return 'cloudy';
  if (kind === 'heavy') return 'rain';
  if (kind === 'rain' && random() < .25) return 'heavy';
  if (kind !== 'cloudy') return random() < .5 ? 'clear' : 'cloudy';
  const r = random();
  if (r < .275) return 'clear';
  if (r < .512) return 'fog';
  if (season(date) !== 'winter') return 'rain';
  return random() < (['christmas', 'birthday'].includes(holiday(date)) ? .75 : .4) ? 'snow' : 'rain';
}
class Weather {
  constructor(saved, random = Math.random) {
    this.random = random;
    const known = (k) => Object.hasOwn(NAMES, k ?? ''), s = saved || {};
    this.auto = known(s.auto?.kind) && Number.isFinite(s.auto.at) && Number.isFinite(s.auto.until) ? s.auto : null;
    this.pick = known(s.pick?.kind) ? s.pick : null;
    this.shown = known(s.shown?.to) && known(s.shown.from) && Number.isFinite(s.shown.at) ? s.shown : null;
    this.rainbow = Array.isArray(s.rainbow) ? s.rainbow : null;
  }
  begin(kind, at) {
    const [min, max] = LAST[kind];
    this.auto = { kind, at, until: at + min + this.random() * (max - min) };
  }
  // 關著的時候也照時間推算，隔太久或電腦時間被改過才重新開始
  advance(now, decorated) {
    const a = this.auto;
    if (!a || now - a.until > 12 * HOUR || a.at > now + MIN) this.begin(this.random() < .6 ? 'clear' : 'cloudy', now);
    while (now >= this.auto.until) {
      const { kind, until } = this.auto, date = new Date(until), to = next(kind, date, this.random), h = date.getHours();
      this.begin(to, until);
      this.rainbow = kind === 'rain' && to !== 'heavy' && h >= 9 && h < 16 && this.random() < 1 / 3 ? [until + SLOW, until + SLOW + RAINBOW] : null;
    }
    if (decorated && showNight(new Date(now)) && this.auto.kind !== 'clear') this.begin('clear', now);
  }
  update(now, { day, on = true, decorated = true }) {
    if (this.pick && this.pick.day !== day) this.pick = null;
    this.advance(now, decorated);
    const byAuto = !this.pick && on, to = this.pick?.kind ?? (on ? this.auto.kind : 'clear');
    if (!this.shown) this.shown = { from: to, to, at: now, ms: 0, byAuto };
    else if (this.shown.to !== to) {
      const flowing = byAuto && this.shown.byAuto; // 自然變化才慢慢來
      this.shown = { from: this.shown.to, to, at: flowing ? this.auto.at : now, ms: flowing ? SLOW : QUICK, byAuto };
    } else this.shown.byAuto = byAuto;
    return { ...this.shown, rainbow: byAuto && this.rainbow && now < this.rainbow[1] ? this.rainbow : null };
  }
  choose(kind, day) { this.pick = Object.hasOwn(NAMES, kind ?? '') ? { kind, day } : null; }
  save() { return { auto: this.auto, pick: this.pick, shown: this.shown, rainbow: this.rainbow }; }
}
module.exports = { Weather, NAMES, next };
