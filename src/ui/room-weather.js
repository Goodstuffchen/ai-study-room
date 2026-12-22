/* 窗外的天氣：雲、雨、霧、雪和彩虹。只畫在玻璃上，數字從 0 到 1。 */
(() => {
  const LOOK = {
    clear: { cloud: 0, rain: 0, fog: 0, snow: 0 }, cloudy: { cloud: 1, rain: 0, fog: 0, snow: 0 },
    rain: { cloud: 1, rain: .45, fog: 0, snow: 0 }, heavy: { cloud: 1, rain: 1, fog: 0, snow: 0 },
    fog: { cloud: .5, rain: 0, fog: 1, snow: 0 }, snow: { cloud: .8, rain: 0, fog: 0, snow: 1 },
  };
  const clamp = (n) => Math.max(0, Math.min(1, n));
  // 雲先來，雨雪才下；停的時候雨雪先停，雲再散
  function blend(from, to, p) {
    const out = {};
    for (const k of Object.keys(to)) {
      const first = (k === 'cloud') === (to[k] > from[k]), t = k === 'fog' ? clamp(p) : clamp(first ? p * 1.6 : (p - .35) / .65);
      out[k] = from[k] + (to[k] - from[k]) * t * t * (3 - 2 * t);
    }
    return out;
  }
  // 天空被遮住幾分、遠山模糊幾分、房間暗幾分
  const cover = (w) => clamp(w.cloud * .55 + w.rain * .45 + w.snow * .3 + w.fog * .5);
  const haze = (w) => clamp(w.fog * .92 + w.rain * .6 + w.snow * .35);
  const dim = (w) => w.rain * .1 + w.fog * .05 + w.snow * .02;
  if (typeof module !== 'undefined') { module.exports = { LOOK, blend, cover, haze, dim }; return; }

  // 窗格之間的木框、窗簾和拱角都不能畫到
  const PANES = [[319, 32, 91, 1], [315, 33, 99, 1], [313, 34, 108, 2], [307, 103, 6, 6], [421, 103, 1, 6]];
  for (const [x, w] of [[313, 31], [348, 34], [386, 35]]) PANES.push([x, 36, w, 36], [x, 75, w, 34]);
  const glass = new Path2D();
  for (const p of PANES) glass.rect(...p);
  const spot = (i, salt) => { const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return v - Math.floor(v); };

  const rainbow = document.createElement('canvas');
  rainbow.width = 480; rainbow.height = 270;
  { const c = rainbow.getContext('2d');
    for (let y = 32; y < 109; y++) for (let x = 307; x < 422; x++) {
      const ring = Math.floor((66 - Math.hypot(x - 352, y - 116)) / 1.7);
      if (ring >= 0 && ring < 6) { c.fillStyle = ['#e8716a', '#f0a75e', '#f2dc7a', '#8fcf8c', '#7fb4e0', '#a58fd6'][ring]; c.fillRect(x, y, 1, 1); }
    } }

  // 一朵雲由幾塊長條疊成
  const PUFF = [[0, 5, 30, 4], [4, 2, 20, 4], [9, 0, 9, 3], [-4, 7, 38, 3]];
  function clouds(g, R, w, time, shade) {
    for (let i = 0; i < 7; i++) {
      const x = 268 + (i * 61 + time * (.7 + spot(i, 1) * .5)) % 180, y = 33 + (i * 5) % 13 + (i % 3) * 5;
      g.globalAlpha = w.cloud * (.5 + spot(i, 2) * .35);
      PUFF.forEach(([a, b, c, d], n) => R(n === 3 ? shade.low : shade.high, x + a, y + b, c, d));
    }
    g.globalAlpha = 1;
  }
  function rain(g, R, w, time) {
    g.globalAlpha = Math.min(1, w.rain * 3);
    const n = Math.round(w.rain * 74);
    for (let i = 0; i < n; i++) {
      const speed = 78 + spot(i, 3) * 40, y = 26 + (spot(i, 4) * 90 + time * speed) % 90, x = 307 + spot(i, 5) * 120 - (y - 26) * .12;
      const long = 2 + Math.round(w.rain * 5);
      R(i % 3 ? '#cfe0ea5c' : '#e6f0f585', x, y, 1, long); R('#cfe0ea40', x + 1, y - 2, 1, 2);
    }
    // 玻璃上的水珠：停一陣子，再慢慢滑下來
    const beads = Math.round(6 + w.rain * 16);
    for (let i = 0; i < beads; i++) {
      const cycle = 11 + spot(i, 6) * 16, at = time + spot(i, 7) * cycle, turn = Math.floor(at / cycle), t = at % cycle / cycle;
      const x = 314 + spot(i + turn * 31, 8) * 106, top = 38 + spot(i + turn * 31, 9) * 46, slide = Math.max(0, t - .72) / .28;
      const y = top + slide * slide * 40;
      if (slide) R('#dcebf242', x, top, 1, y - top);
      R('#eef7fbb0', x, y, 1, 2); R('#eef7fb60', x + 1, y + 1, 1, 1);
    }
    g.globalAlpha = 1;
  }
  function snow(g, R, w, time, night, pile) {
    const white = night > .15 ? '#c9d2e6' : '#ffffff';
    g.globalAlpha = Math.min(1, w.snow * 1.5);
    for (let i = 0; i < Math.round(34 * w.snow); i++) {
      const size = i % 4 === 0 ? 2 : 1, y = 28 + (spot(i, 10) * 84 + time * (6 + spot(i, 11) * 6)) % 84;
      R(white, 306 + spot(i, 12) * 118 + Math.sin(time * .5 + i * 1.7) * 4, y, size, size);
    }
    g.globalAlpha = 1;
    for (let x = 307; x < 422; x++) { // 窗框下緣的積雪
      const high = Math.round(pile * (2.6 + 1.5 * Math.sin(x / 7) + Math.sin(x / 2.7) * .6));
      if (high > 0) R(white, x, 109 - high, 1, high);
      if (pile > .5) R(white, x, 71, 1, 1);
    }
  }
  function fog(g, R, w, time, color) {
    g.globalAlpha = w.fog * .34; R(color, 307, 32, 115, 77);
    for (let i = 0; i < 9; i++) {
      g.globalAlpha = w.fog * (.13 + spot(i, 13) * .14);
      const wide = 60 + spot(i, 14) * 70, x = 220 + (spot(i, 15) * 260 + time * (1.2 + spot(i, 16) * 1.6)) % 260, y = 44 + i * 7;
      R(color, x, y, wide, 7); R(color, x + 8, y - 2, wide - 20, 11);
    }
    g.globalAlpha = 1;
  }
  // extra：pile 積雪、rainbow 彩虹多明顯；shade：雲和霧現在的顏色
  function draw(g, R, w, frame, moving, light, { pile = 0, arch = 0 }) {
    const time = moving ? frame / 12 : 7;
    g.save(); g.clip(glass);
    if (arch > 0) { g.globalAlpha = arch * .42; g.drawImage(rainbow, 0, 0); g.globalAlpha = 1; }
    if (w.cloud > .01) clouds(g, R, w, time, light.shade);
    if (w.fog > .01) fog(g, R, w, time, light.shade.fog);
    if (w.rain > .01) rain(g, R, w, time);
    if (w.snow > .01) snow(g, R, w, time, light.night, pile * w.snow);
    g.restore();
  }
  window.RoomWeather = { LOOK, blend, cover, haze, dim, draw };
})();
