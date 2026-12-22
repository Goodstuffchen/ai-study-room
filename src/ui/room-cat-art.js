/* 貓的各種姿勢和地上的陽光。x、y 是身體的位置，臉在身體右邊。 */
(() => {
  const INK = '#302019', FUR = '#d38b52', DARK = '#a66b43', BACK = '#a86847', TAIL = '#c78953', CREAM = '#fff3dd';
  // 先畫一圈深色邊，再畫本體
  function sprite(R, make, x, y) {
    make((color, a, b, w, h) => { R(INK, x + a - 1, y + b, w + 2, h); R(INK, x + a, y + b - 1, w, h + 2); });
    make((color, a, b, w, h) => R(color, x + a, y + b, w, h));
  }
  function sit(R, x, y, frame, focus) {
    R('#a86847', x - 8, y + 10, 22, 7); R('#d38b52', x - 6, y + 9, 21, 8);
    R('#a66b43', x - 3, y + 11, 2, 5); R('#a66b43', x + 2, y + 11, 2, 5);
    R('#c78953', x - 12 - Math.floor(frame / 12) % 3, y + 14, 8, 2);
    sprite(R, window.Sprites.cat(focus), x + 4, y);
  }
  // 重畫貓的臉，用來歪頭和翻身。from 說明每一點要取原圖的哪裡，才不會有破洞
  function warpedFace(R, x, y, focus, from) {
    const S = window.Sprites, w = 24, h = 20, px = S.raster(S.cat(focus, true), w, h, 1, 2);
    for (let b = -4; b < h + 4; b++) for (let a = -4; a < w + 4; a++) {
      const [sa, sb] = from(a, b).map(Math.round);
      if (sa < 0 || sb < 0 || sa >= w || sb >= h) continue;
      const i = (sb * w + sa) * 4;
      if (px[i + 3]) R(`rgb(${px[i]},${px[i + 1]},${px[i + 2]})`, x + a, y + b, 1, 1);
    }
  }
  const HEART = [[1, 0, 2], [5, 0, 2], [0, 1, 8], [0, 2, 8], [1, 3, 6], [2, 4, 4], [3, 5, 2]];
  function catPose(R, { x, y, pose, progress }, frame, focus) {
    const face = window.Sprites.cat(focus), k = Math.min(1, progress / .2, (1 - progress) / .2);
    const fur = '#d38b52', dark = '#a66b43', cream = '#fff3dd';
    if (pose === 'love') {
      sit(R, x, y, 0, focus);
      const rise = Math.floor(progress * 9);
      for (const [a, b, w] of HEART) R(INK, x + 25 + a, y - 2 - rise + b - 1, w + 2, 3);
      for (const [a, b, w] of HEART) R('#e8695f', x + 26 + a, y - 2 - rise + b, w, 1);
      R('#ffc2b5', x + 27, y - 1 - rise, 1, 1);
    } else if (pose === 'look') { // 抬頭看一眼
      R('#a86847', x - 8, y + 10, 22, 7); R(fur, x - 6, y + 9, 21, 8); R(dark, x - 3, y + 11, 2, 5); R(dark, x + 2, y + 11, 2, 5);
      R('#c78953', x - 12, y + 14, 8, 2);
      sprite(R, window.Sprites.cat(focus, true), x + 4, y - Math.round(2 * k));
    } else if (pose === 'tilt') {
      R('#a86847', x - 8, y + 10, 22, 7); R(fur, x - 6, y + 9, 21, 8); R(dark, x - 3, y + 11, 2, 5); R(dark, x + 2, y + 11, 2, 5);
      R('#c78953', x - 12, y + 14, 8, 2);
      const turn = .12 * k, cos = Math.cos(turn), sin = Math.sin(turn);
      warpedFace(R, x + 3, y - 3, focus, (a, b) => [12 + (a - 12) * cos + (b - 10) * sin, 10 - (a - 12) * sin + (b - 10) * cos]);
    } else if (pose === 'stretch') {
      const reach = Math.round(9 * k), low = Math.round(3 * k);
      R('#c78953', x - 13 - low, y + 5 - low * 2, 3, 9); // 尾巴翹起來
      R('#a86847', x - 11 - low, y + 9 - low, 28 + low, 8 + low); R(fur, x - 9 - low, y + 8 - low, 26 + low, 7 + low);
      for (const a of [-5, 0, 5]) R(dark, x + a - low, y + 9 - low, 2, 5);
      R(dark, x + 20, y + 14, 5 + reach, 3); R(cream, x + 23 + reach, y + 14, 4, 3);
      sprite(R, face, x + 4 + low, y);
    } else if (pose === 'belly') {
      const kick = Math.floor(frame / 3) % 2;
      R('#c78953', x - 15, y + 14, 9, 2);
      R(INK, x - 11, y + 7, 27, 11); R(fur, x - 10, y + 8, 25, 9); R(cream, x - 7, y + 8, 19, 5);
      [[-9, 0], [-4, 1], [4, 0], [9, 1]].forEach(([a, odd]) => {
        const up = (odd ? kick : 1 - kick);
        R(INK, x + a - 1, y + 1 - up, 5, 8); R(fur, x + a, y + 4 - up, 3, 5); R(cream, x + a, y + 2 - up, 3, 2);
      });
      warpedFace(R, x + 10, y - 1, focus, (a, b) => [a, 19 - b]);
    }
  }
  // 放鬆的臉：耳朵壓低、嘴角上揚、臉頰紅紅的。dozing 是睡著，眼睛只剩一條線
  const soft = (focus, dozing) => (draw) => {
    window.Sprites.cat(focus)((c, a, b, w, h) => {
      if (dozing && c === '#2a1a16' && b === 8) return;
      if (c === '#2a1a16' && b >= 12) { draw(c, a, b === 12 ? 13 : 12, w, h); return; }
      if ((b === 1 || b === 3) && w <= 4 && h <= 5) draw(c, a + (a < 10 ? -1 : 1), b + 1, w, h);
      else draw(c, a, b, w, h);
    });
    if (!dozing) { draw('#f0a08a', 4, 11, 2, 2); draw('#f0a08a', 16, 11, 2, 2); }
  };
  // 背對著看窗外
  const behind = (focus) => (draw) => {
    const c = '#eba55c', d = '#c98343';
    draw(c, 3, 1, 4, 5); draw(c, 15, 1, 4, 5); draw(c, 2, 5, 18, 11); draw(c, 4, 4, 14, 13);
    draw(d, 4, 3, 2, 3); draw(d, 16, 3, 2, 3);
    draw(d, 7, 6, 8, 1); draw(d, 6, 9, 10, 1); draw(d, 8, 12, 6, 1);
    if (focus) { draw('#4fa3a8', 4, 0, 14, 1); draw('#4fa3a8', 0, 6, 3, 6); draw('#4fa3a8', 19, 6, 3, 6); }
  };
  // 每 3 秒一次的呼吸，胸口高低差一點
  const breath = (frame) => (Math.sin(frame / 36 * Math.PI * 2) > 0 ? 1 : 0);
  function loaf(R, x, y, up) { // 趴著的身體
    R(INK, x - 10, y + 7 - up, 24, 11 + up); R(BACK, x - 9, y + 9 - up, 23, 8 + up); R(FUR, x - 8, y + 8 - up, 21, 8 + up);
    for (const a of [-5, 0]) R(DARK, x + a, y + 8 - up, 2, 5);
  }
  function body(R, x, y, up = 0) { // 坐著的身體
    R(BACK, x - 8, y + 10 - up, 22, 7 + up); R(FUR, x - 6, y + 9 - up, 21, 8 + up);
    for (const a of [-3, 2]) R(DARK, x + a, y + 11 - up, 2, 5);
  }
  function heart(R, x, y) {
    for (const [a, b, w] of HEART) R(INK, x + a - 1, y + b - 1, w + 2, 3);
    for (const [a, b, w] of HEART) R('#e8695f', x + a, y + b, w, 1);
  }
  const POSES = {
    sit: (R, c, frame, focus) => sit(R, c.x, c.y, frame, focus),
    walk(R, { x, y }, frame, focus) {
      const step = Math.floor(frame / 2) % 2;
      R(TAIL, x - 13, y + 4, 2, 7); R(TAIL, x - 12, y + 9, 5, 2);
      R(BACK, x - 9, y + 8, 24, 7); R(FUR, x - 8, y + 7, 23, 7);
      for (const a of [-4, 1]) R(DARK, x + a, y + 7, 2, 4);
      for (const [a, odd] of [[-7, 0], [-2, 1], [6, 0], [11, 1]]) R(DARK, x + a + (odd ? step : -step), y + 14, 3, 4);
      sprite(R, window.Sprites.cat(focus, true), x + 6, y - 2);
    },
    watch(R, { x, y, tap }, frame, focus, moving) {
      const sway = moving ? Math.round(Math.sin(frame / 14) * 3) : 0;
      R(BACK, x - 1, y + 10, 21, 8); R(FUR, x, y + 9, 19, 8);
      R(TAIL, x - 9 - sway, y + 15, 10 + sway, 2); R(TAIL, x - 10 - sway, y + 13, 2, 3);
      sprite(R, behind(focus), x - 1, y - 1);
      const beat = frame % 84; // 下雨時約 7 秒拍一次玻璃上的水珠
      if (tap && moving && beat < 18) {
        const up = Math.floor(beat / 3) % 2;
        R(INK, x - 6, y - 4 - up, 6, 14 + up); R('#eba55c', x - 5, y - 1 - up, 4, 11 + up); R(CREAM, x - 5, y - 3 - up, 4, 3);
      }
    },
    nap(R, { x, y }, frame, focus) {
      loaf(R, x, y, breath(frame)); R(TAIL, x - 13, y + 14, 14, 3); R(DARK, x - 13, y + 14, 3, 3);
      sprite(R, soft(focus, true), x + 1, y + 2);
    },
    groom(R, { x, y }, frame, focus, moving) {
      const lick = moving ? Math.floor(frame / 4) % 2 : 0;
      body(R, x, y); R(TAIL, x - 12, y + 14, 8, 2);
      sprite(R, soft(focus, false), x + 4, y + lick);
      R(INK, x + 5, y + 11 - lick, 7, 7 + lick); R('#eba55c', x + 6, y + 13 - lick, 5, 5 + lick); R(CREAM, x + 6, y + 12 - lick, 5, 3); // 前腳舉到嘴邊
      if (lick) R('#e8798a', x + 12, y + 14, 3, 2);
    },
    chase(R, c, frame, focus) {
      const hop = Math.floor(frame / 5) % 4, x = c.x + [0, 7, 3, -6][hop], y = c.y, low = hop % 2, reach = low ? 5 : 0;
      R(TAIL, x - 14, y + 3 + low, 3, 8); R(BACK, x - 9, y + 8, 24, 9); R(FUR, x - 8, y + 6 + low, 22, 9);
      for (const a of [-4, 1]) R(DARK, x + a, y + 7, 2, 4);
      sprite(R, window.Sprites.cat(focus, true), x + 5, y + low * 2);
      if (reach) { R(INK, x + 26, y + 13, 8, 5); R('#eba55c', x + 25, y + 14, 5, 3); R(CREAM, x + 30, y + 14, 3, 3); }
    },
    squint(R, { x, y }, frame, focus) {
      body(R, x, y); R(TAIL, x - 12, y + 14, 8, 2);
      sprite(R, soft(focus, false), x + 4, y);
    },
    purr(R, { x, y }, frame, focus, moving) {
      const up = breath(frame), sway = moving ? Math.round(Math.sin(frame / 12) * 3) : 0;
      body(R, x, y, up);
      R(TAIL, x - 11, y + 9, 3, 7); R(TAIL, x - 12 + sway, y + 5, 3, 5);
      sprite(R, soft(focus, false), x + 4, y + 1 - up);
    },
    melt(R, { x, y, hearts }, frame, focus, moving) {
      const sway = moving ? Math.round(Math.sin(frame / 16) * 2) : 0;
      loaf(R, x, y, breath(frame)); R(TAIL, x - 16, y + 14 + Math.min(0, sway), 8, 3);
      sprite(R, soft(focus, false), x + 3, y + 1);
      for (const a of [6, 15]) { R(INK, x + a - 1, y + 17, 7, 3); R('#eba55c', x + a, y + 17, 5, 2); R(CREAM, x + a + 1, y + 17, 3, 2); } // 前腳墊著下巴
      const t = frame % 60;
      if (hearts && (!moving || t < 26)) heart(R, x + 25, y - 2 - Math.floor(t / 4));
    },
    peek(R, { x, y }, frame, focus) {
      loaf(R, x, y, 0); R(TAIL, x - 13, y + 14, 14, 3);
      sprite(R, window.Sprites.cat(focus, true), x + 1, y + 1);
    },
  };
  POSES.sleep = POSES.nap;
  function draw(R, cat, frame, moving, focus) {
    const side = cat.left ? (c, a, b, w, h) => R(c, 2 * cat.x + 18 - a - w, b, w, h) : R; // 往左走時整隻左右相反
    if (POSES[cat.pose]) POSES[cat.pose](side, cat, frame, focus, moving); else catPose(R, cat, frame, focus);
  }
  // 地板上一塊窗戶形狀的陽光。chasing 時光點會跑來跑去
  function sunlight(R, level, frame, chasing) {
    for (let row = 0; row < 26; row++) {
      if (row === 12 || row === 13) continue;
      for (const pane of [0, 33]) {
        const x = 322 + pane - Math.floor(row * .5);
        R(`rgba(255,221,140,${.3 * level})`, x, 172 + row, 30, 1); R(`rgba(255,240,190,${.12 * level})`, x + 3, 172 + row, 22, 1);
      }
    }
    if (!chasing) return;
    const hop = Math.floor(frame / 5) % 4, x = 338 + [28, 37, 33, 22][hop], y = 191 - (hop % 2) * 2, glow = `rgba(255,248,214,${.9 * level})`;
    R(glow, x, y, 5, 3); R(glow, x + 1, y - 1, 3, 5);
  }
  window.CatArt = { draw, sunlight };
})();
