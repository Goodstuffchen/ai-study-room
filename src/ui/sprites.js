// 原創像素角色，全部用小方塊畫出來。畫面和系統匣圖示共用。
(function (root) {
  const OUT = '#24140f';
  const shade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
  const eyes = (R, x1, x2, y, c = '#2a1a16') => { R(c, x1, y, 2, 3); R(c, x2, y, 2, 3); R('#ffffff', x1, y, 1, 1); R('#ffffff', x2, y, 1, 1); };
  const claude = (col) => (R) => { // 戴眼鏡的狐狸，外套換色
    const o = '#e8853f', w = '#fff3e0', g = '#ffd98a';
    R(o, 4, -2, 4, 7); R(o, 16, -2, 4, 7); R(o, 3, 0, 2, 5); R(o, 19, 0, 2, 5); R('#5a2f20', 5, 0, 2, 4); R('#5a2f20', 17, 0, 2, 4);
    R(o, 4, 4, 16, 10); R(o, 2, 7, 20, 5); R(w, 2, 10, 6, 3); R(w, 16, 10, 6, 3); R(w, 7, 11, 10, 4); R(w, 9, 15, 6, 1);
    eyes(R, 7, 15, 7); R('#2a1a16', 11, 11, 2, 2);
    for (const q of [5, 13]) { R(g, q + 1, 5, 4, 1); R(g, q + 1, 11, 4, 1); R(g, q, 6, 1, 5); R(g, q + 5, 6, 1, 5); } R(g, 11, 7, 2, 1);
    R(col, 6, 17, 12, 11); R(shade(col, 0.75), 11, 18, 2, 10); R(w, 9, 16, 6, 2); R('#f2c14e', 10, 17, 4, 2); R(col, 3, 18, 3, 6); R(col, 18, 18, 3, 6);
  };
  const codex = (col) => (R) => { // 貓頭鷹，圍巾換色
    const b = '#5f7f92', d = '#466273', l = '#dfe8e2', g = '#f0b63f';
    R(b, 3, -1, 4, 4); R(b, 17, -1, 4, 4); R(b, 4, 1, 16, 16); R(b, 2, 4, 20, 22); R(d, 2, 14, 4, 11); R(l, 7, 16, 10, 11);
    for (const [i, j] of [[8, 18], [12, 18], [10, 21], [14, 21], [8, 24]]) R('#a9bcbc', i, j, 2, 1);
    R(l, 4, 4, 8, 8); R(l, 12, 4, 8, 8); R(g, 5, 5, 6, 6); R(g, 13, 5, 6, 6); R('#1c1512', 7, 6, 3, 4); R('#1c1512', 14, 6, 3, 4); R('#ffffff', 7, 6, 1, 1); R('#ffffff', 14, 6, 1, 1);
    R('#e88a2e', 11, 10, 2, 4); R(col, 4, 14, 16, 3); R(shade(col, 0.75), 15, 17, 3, 5); R(d, 18, 14, 4, 11);
  };
  const cat = (phones, awake) => (R) => { // 貓的臉；專心模式戴耳機
    const c = '#eba55c', d = '#c98343', w = '#fff3dd';
    R(c, 3, 1, 4, 5); R(c, 15, 1, 4, 5); R('#d0705a', 4, 3, 2, 2); R('#d0705a', 16, 3, 2, 2); R(c, 2, 5, 18, 11); R(c, 4, 4, 14, 13);
    R(d, 8, 4, 1, 3); R(d, 10, 4, 2, 4); R(d, 13, 4, 1, 3); R(w, 7, 11, 8, 5); 
    if (awake) eyes(R, 6, 14, 8);
    else { R('#2a1a16', 6, 9, 3, 1); R('#2a1a16', 5, 8, 1, 1); R('#2a1a16', 13, 9, 3, 1); R('#2a1a16', 16, 8, 1, 1); }
    R('#d0705a', 10, 11, 2, 1); R('#2a1a16', 9, 13, 1, 1); R('#2a1a16', 12, 13, 1, 1); R('#2a1a16', 10, 12, 2, 1);
    if (phones) { const p = '#4fa3a8'; R(p, 4, 0, 14, 1); R(p, 3, 0, 1, 3); R(p, 18, 0, 1, 3); R(p, 0, 6, 3, 6); R(p, 19, 6, 3, 6); }
  };
  // 狀態圖示，10x10，每種形狀都不同
  const bang = (R, c) => { R(c, 4, 0, 2, 6); R(c, 4, 8, 2, 2); };
  const icons = {
    working: (R, c) => { R(c, 1, 8, 1, 1); R(c, 1, 7, 2, 1); for (let i = 0; i < 5; i++) R(c, 2 + i, 6 - i, 2, 2); R(c, 8, 1, 1, 2); },
    waiting: bang, seen: bang,
    done: (R, c) => { for (const [a, b] of [[1, 5], [2, 6], [3, 7], [4, 6], [5, 5], [6, 4], [7, 3]]) R(c, a, b - 1, 2, 2); },
    rest: (R, c) => { R(c, 1, 2, 7, 1); R(c, 6, 3, 1, 1); R(c, 5, 4, 1, 1); R(c, 4, 5, 1, 1); R(c, 3, 6, 1, 1); R(c, 2, 7, 1, 1); R(c, 1, 8, 7, 1); },
    error: (R, c) => { R(c, 4, 0, 2, 2); R(c, 3, 2, 4, 2); R(c, 2, 4, 6, 3); R(c, 3, 7, 4, 2); },
    stuck: (R, c) => { R(c, 1, 0, 8, 1); R(c, 1, 9, 8, 1); R(c, 2, 1, 6, 2); R(c, 3, 3, 4, 1); R(c, 4, 4, 2, 2); R(c, 3, 6, 1, 1); R(c, 6, 6, 1, 1); R(c, 2, 7, 6, 2); },
    unplug: (R, c) => { R(c, 0, 5, 2, 1); R(c, 2, 3, 3, 5); R(c, 5, 4, 1, 1); R(c, 5, 6, 1, 1); R(c, 7, 2, 1, 1); R(c, 8, 1, 1, 1); R(c, 7, 8, 1, 1); R(c, 8, 9, 1, 1); },
  };
  // 畫進 w×h 的 RGBA 陣列，並自動加一圈深色描邊
  function raster(fn, w, h, ox, oy, outline = true) {
    const px = new Uint8ClampedArray(w * h * 4);
    const put = (x, y, n) => { if (x >= 0 && y >= 0 && x < w && y < h) px.set([n >> 16, (n >> 8) & 255, n & 255, 255], (y * w + x) * 4); };
    fn((col, a, b, rw, rh) => { const n = parseInt(col.slice(1), 16); for (let y = b; y < b + rh; y++) for (let x = a; x < a + rw; x++) put(x + ox, y + oy, n); });
    if (outline) {
      const src = px.slice(), o = parseInt(OUT.slice(1), 16), on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) put(x, y, o);
    }
    return px;
  }
  const api = { claude, codex, cat, icons, raster };
  if (typeof module !== 'undefined') { module.exports = api; return; }

  // 依螢幕縮放挑整數倍，像素才會清楚
  function canvasOf(fn, w, h, ox, oy, cssH, outline) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').putImageData(new ImageData(raster(fn, w, h, ox, oy, outline), w, h), 0, 0);
    const k = Math.max(1, Math.floor((cssH * devicePixelRatio) / h)) / devicePixelRatio;
    c.style.width = w * k + 'px'; c.style.height = h * k + 'px'; c.setAttribute('aria-hidden', 'true');
    return c;
  }
  api.avatar = (agent, color, cssH) => canvasOf(api[agent](color), 26, 28, 1, 3, cssH);
  api.catFace = (phones, cssH) => canvasOf(cat(phones), 24, 20, 1, 1, cssH);
  api.icon = (name, color, cssH) => canvasOf((R) => icons[name](R, color), 10, 10, 0, 0, cssH, false);
  root.Sprites = api;
})(typeof window !== 'undefined' ? window : globalThis);
