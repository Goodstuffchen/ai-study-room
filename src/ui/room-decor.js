/* 四季飄動的東西和節日裝飾，全部用小方塊畫。 */
(() => {
  const INK = '#302019', GOLD = '#f2c14e', CREAM = '#fff3dd';
  const HILLS = { spring: ['#a5bb96', '#8bb06a'], summer: ['#7c9c86', '#3f714c'], autumn: ['#b98d6a', '#bd7440'], winter: ['#c2ced6', '#dfe7ea'] };
  // 只畫在玻璃上，避開窗框和窗簾
  const glass = (R, c, x, y, w = 1, h = 1) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 314 || x + w > 420 || y < 36 || y + h > 108 || (x + w > 344 && x < 348) || (x + w > 382 && x < 386) || (y + h > 72 && y < 75)) return;
    R(c, x, y, w, h);
  };
  const FALL = {
    spring: { n: 4, every: 38, fall: 11, colors: ['#f6c3cf', '#efa7b8'], w: 2, h: 1, sway: 5, drift: 20 },
    autumn: { n: 4, every: 40, fall: 9, colors: ['#e09a45', '#c25a34'], w: 2, h: 2, sway: 7, drift: 14 },
    winter: { n: 14, every: 26, fall: 13, colors: ['#ffffff', '#f3f7fa'], w: 1, h: 1, sway: 2, drift: 7 },
  };
  function drift(R, season, frame, dark) {
    const time = frame / 12, f = FALL[season];
    if (f) {
      for (let i = 0; i < f.n; i++) {
        const t = ((time + i * f.every * .618) % f.every) / f.fall, turn = Math.floor((time + i * f.every * .618) / f.every);
        if (t >= 1) continue;
        const x = 312 + (i * 37 + turn * 53) % 100 + t * f.drift + Math.sin(t * 9 + i) * f.sway;
        const big = season === 'winter' && i % 4 === 0 ? 2 : 0;
        glass(R, f.colors[i % 2], x, 36 + t * 72, big || f.w, big || f.h);
      }
    } else if (dark > .2) {
      for (let i = 0; i < 5; i++) {
        if (Math.sin(time * 1.3 + i * 2.1) < .1) continue;
        glass(R, '#f7ee93', 325 + i * 20 + Math.sin(time * .35 + i * 3) * 9, 97 + Math.sin(time * .5 + i) * 7);
      }
    }
  }
  function firework(R, frame, moving) {
    for (let i = 0; i < 2; i++) {
      const cycle = 96, at = frame + i * 41, t = moving ? (at % cycle) / 18 : i ? 2 : .7, turn = moving ? Math.floor(at / cycle) : 0;
      if (t > 1) continue;
      const cx = [330, 401, 364][(turn + i) % 3], cy = 50 + (turn * 7 + i * 5) % 12, r = 4 + t * 13;
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        glass(R, ['#ffd36b', '#ff9a8a', '#a9e0ff'][(turn + i) % 3], cx + Math.cos(a) * r, cy + Math.sin(a) * r + t * t * 4, 2, 2);
        if (t < .8) glass(R, CREAM, cx + Math.cos(a) * r * .55, cy + Math.sin(a) * r * .55);
      }
    }
  }
  function redLantern(R, x, lit) {
    R(GOLD, x, 26, 1, 17);
    R(INK, x - 7, 44, 15, 13); R(INK, x - 5, 42, 11, 17);
    R('#d5352c', x - 6, 45, 13, 11); R('#d5352c', x - 4, 43, 9, 15);
    R(lit ? '#ff7a4f' : '#ec5a3e', x - 2, 45, 5, 11);
    R(GOLD, x - 4, 43, 9, 1); R(GOLD, x - 4, 57, 9, 1); R(GOLD, x, 59, 1, 5); R('#d5352c', x - 1, 62, 3, 3);
  }
  function couplet(R, x) {
    R('#7a1f1c', x + 1, 69, 10, 44); R('#c92f2a', x, 68, 10, 44); R(GOLD, x, 68, 10, 1); R(GOLD, x, 111, 10, 1);
    for (let i = 0; i < 5; i++) {
      const y = 72 + i * 8;
      R(GOLD, x + 3, y, 4, 1); R(GOLD, x + 2, y + 2, 6, 1); R(GOLD, x + 4, y, 1, 5); R(GOLD, x + (i % 2 ? 2 : 6), y + 4, 2, 1);
    }
  }
  function flower(R, x, lit) { // 花燈
    R(GOLD, x, 26, 1, 15);
    R(INK, x - 9, 47, 19, 8); R(INK, x - 6, 41, 13, 16);
    R('#e8799a', x - 8, 48, 17, 6); R('#f3a3b7', x - 5, 42, 11, 13); R(lit ? '#ffe9a0' : '#ffd77a', x - 2, 44, 5, 9);
    R('#e8799a', x - 5, 42, 2, 5); R('#e8799a', x + 4, 42, 2, 5); R('#7fae72', x - 6, 55, 13, 2);
    for (const a of [-4, 0, 4]) R('#e8799a', x + a, 58, 1, 5);
  }
  function pumpkin(R, lit, x) {
    const y = 150;
    R(INK, x - 1, y + 1, 19, 13); R(INK, x + 6, y - 3, 5, 4); R('#6d8a4a', x + 7, y - 2, 3, 4);
    R('#de7b2c', x, y + 2, 17, 11); R('#f0943f', x + 5, y + 1, 7, 12); R('#c2641f', x + 4, y + 2, 1, 11); R('#c2641f', x + 12, y + 2, 1, 11);
    const c = lit ? '#ffe27a' : '#ffc94f';
    R(c, x + 3, y + 4, 3, 2); R(c, x + 4, y + 3, 1, 1); R(c, x + 11, y + 4, 3, 2); R(c, x + 12, y + 3, 1, 1);
    R(c, x + 3, y + 8, 11, 2); R(c, x + 5, y + 10, 7, 1); R('#de7b2c', x + 6, y + 8, 2, 1); R('#de7b2c', x + 10, y + 9, 2, 1);
  }
  function plate(R) { R(INK, 281, 146, 19, 3); R('#e9dcc4', 282, 146, 17, 2); }
  // 不會動的部分也在這裡畫，數量少，每張重畫不影響負擔
  function holiday(R, name, frame, moving, dark, stoveOn) {
    const lit = moving && Math.floor(frame / 9) % 2 === 0, flame = moving ? Math.floor(frame / 4) % 2 : 0;
    if (name === 'newYear' && dark > .2) firework(R, frame, moving);
    if (name === 'lunarNewYear') { redLantern(R, 303, lit); redLantern(R, 431, !lit); couplet(R, 159); couplet(R, 249); }
    if (name === 'lantern') {
      flower(R, 303, lit);
      R(INK, 282, 140, 17, 9); R('#5f8fa3', 283, 143, 15, 5); R('#86b3c2', 283, 143, 15, 1);
      for (const [x, y] of [[285, 140], [289, 139], [293, 140]]) { R(CREAM, x, y, 4, 4); R('#ffffff', x + 1, y, 2, 1); }
      R('#f0b3bf', 289, 139, 4, 3);
    }
    if (name === 'midAutumn') {
      plate(R);
      for (const [x, y] of [[283, 141], [291, 141], [287, 137]]) { R(INK, x - 1, y - 1, 9, 6); R('#c98438', x, y, 7, 4); R('#e6a955', x, y, 7, 2); R('#a9642a', x + 2, y, 3, 1); }
    }
    if (name === 'halloween') pumpkin(R, lit, stoveOn ? 246 : 155);
    if (name === 'christmas') {
      R(GOLD, 453, 115, 3, 7); R(GOLD, 451, 117, 7, 2); R(CREAM, 454, 117, 1, 2);
      [[454, 125], [445, 131], [461, 134], [446, 138], [455, 138], [460, 141], [451, 144]].forEach(([x, y], i) => {
        const on = !moving || (i + Math.floor(frame / 10)) % 3 !== 0, c = ['#f05d4e', '#ffd45c', '#6fc3e8'][i % 3];
        if (on) R(c + '55', x - 1, y - 1, 4, 4);
        R(on ? c : '#7d6a4f', x, y, 2, 2);
      });
    }
    if (name === 'birthday') {
      plate(R);
      R(INK, 283, 137, 15, 10); R('#e9a0a8', 284, 138, 13, 8); R(CREAM, 284, 138, 13, 3);
      for (const x of [285, 289, 293]) R(CREAM, x, 141, 2, 2);
      R('#d9474a', 286, 137, 2, 2); R('#d9474a', 293, 137, 2, 2);
      R('#7fb6d1', 290, 131, 1, 6); R('#ffb84d', 290 - flame, 128, 2, 3); R('#fff0a8', 290, 129, 1, 1);
    }
  }
  // 小火爐，打開柴火聲才有；靜音時熄火
  function stove(g, R, frame, moving, lit, dark) {
    const x = 152, y = 134;
    R(INK, x + 7, y - 12, 9, 13); R('#565055', x + 8, y - 11, 7, 12); R('#716a6f', x + 8, y - 11, 2, 12); R(INK, x + 6, y - 14, 11, 3); R('#565055', x + 7, y - 13, 9, 1);
    R(INK, x - 1, y, 25, 27); R('#4b464b', x, y + 1, 23, 24); R('#6b646a', x, y + 1, 23, 2); R('#5a5459', x, y + 3, 2, 22);
    R(INK, x + 1, y + 26, 3, 3); R(INK, x + 19, y + 26, 3, 3);
    R(INK, x + 3, y + 6, 17, 14); R(lit ? '#5a1f12' : '#231d1f', x + 4, y + 7, 15, 12);
    R('#6b4630', x + 6, y + 16, 11, 2); R('#4f3222', x + 8, y + 15, 9, 1);
    if (lit) {
      for (let i = 0; i < 6; i++) {
        const h = 3 + Math.round((moving ? Math.abs(Math.sin(frame * .31 + i * 1.7) + Math.sin(frame * .17 + i * 2.9)) : 1) * 2.6);
        R('#e8622c', x + 5 + i * 2, y + 16 - h, 3, h); R('#ffb347', x + 6 + i * 2, y + 16 - Math.max(1, h - 3), 1, Math.max(1, h - 3));
      }
      g.save(); g.globalAlpha *= Math.min(1, .55 + dark * 1.4); g.fillStyle = '#ff9a4712';
      for (let r = 34; r >= 14; r -= 5) { g.beginPath(); g.arc(x + 11, y + 14, r + (moving ? Math.floor(frame / 5) % 2 : 0), 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    R(GOLD, x + 9, y + 22, 5, 1);
  }
  // 小慶祝。t 從 0 到 1
  function glow(R, { x, y, w, h }, t) {
    const strong = Math.sin(Math.PI * t);
    for (let r = 4; r >= 1; r--) R(`rgba(255,214,107,${strong * .22})`, x - r, y - r, w + r * 2, h + r * 2);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 + t * 1.5, d = 7 + t * 9;
      R(`rgba(255,240,180,${strong})`, x + w / 2 + Math.cos(a) * d, y + h / 2 + Math.sin(a) * d, 1 + i % 2, 1 + i % 2);
    }
  }
  function confetti(R, t) {
    for (let i = 0; i < 46; i++) {
      const start = i % 9 * .045, p = (t - start) / .6;
      if (p < 0 || p > 1) continue;
      const x = 210 + ((i * 37) % 80 - 40) * (.35 + .65 * Math.min(1, p * 2)) + Math.sin(p * 9 + i) * 2;
      const y = 72 - Math.sin(Math.min(1, p * 2.2) * Math.PI / 2) * (10 + i % 5 * 4) + p * p * 112;
      const flat = Math.floor(p * 14 + i) % 2;
      R(['#f05d4e', '#ffd45c', '#6fc3e8', '#8fce7a', '#e88ac0'][i % 5], x, y, flat ? 3 : 2, flat ? 1 : 3);
    }
  }
  window.RoomDecor = { glow, confetti, HILLS, drift, holiday, stove };
})();
