/* 胡桃木書房，依構圖草圖繪製。角色沿用窄條的原創像素造型。 */
(() => {
  const W = 480, H = 270;
  const INK = '#302019', WOOD = '#4b2b21', EDGE = '#925b3e', BRASS = '#d7a562', PAPER = '#eddbb6';
  const BOOK = ['#a95345', '#46797a', '#b98953', '#706789', '#738963', '#c5a381', '#45637f'];
  const NIGHT = { sky: ['#18213e', '#334069', '#596482'], far: '#414966', near: '#273c49', cloud: '#67778e', dark: .31, stars: 1 };
  const TWILIGHT = { sky: ['#554e75', '#be7981', '#f0bf8c'], far: '#785b6d', near: '#50535a', cloud: '#efb29e', dark: .14, stars: 0 };
  const MORNING = { sky: ['#758eb4', '#d8afad', '#f6d2a5'], far: '#8893a0', near: '#5f726c', cloud: '#f7dac4', dark: .04, stars: 0 };
  const DAY = { sky: ['#709bc1', '#a7c9d8', '#e1dec0'], far: '#879b94', near: '#567663', cloud: '#e9e8d6', dark: 0, stars: 0 };
  const SUN_PATH = [[0, NIGHT], [4.5, NIGHT], [6, MORNING], [9, DAY], [16, DAY], [18.3, TWILIGHT], [20.4, NIGHT], [24, NIGHT]];
  const drawRect = (g) => (c, x, y, w, h) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  function random(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  }
  function mix(a, b, t) {
    const first = Number.parseInt(a.slice(1), 16), second = Number.parseInt(b.slice(1), 16);
    return '#' + [16, 8, 0].map((shift) => {
      const v = first >> shift & 255, w = second >> shift & 255;
      return Math.round(v + (w - v) * t).toString(16).padStart(2, '0');
    }).join('');
  }
  function lightAt(date) {
    const hour = date.getHours() + date.getMinutes() / 60;
    const right = SUN_PATH.findIndex(([h]) => h > hour);
    const [aHour, a] = SUN_PATH[right - 1], [bHour, b] = SUN_PATH[right], p = (hour - aHour) / (bHour - aHour);
    return { hour, sky: a.sky.map((c, i) => mix(c, b.sky[i], p)), far: mix(a.far, b.far, p), near: mix(a.near, b.near, p),
      cloud: mix(a.cloud, b.cloud, p), darkness: a.dark + (b.dark - a.dark) * p, stars: a.stars + (b.stars - a.stars) * p };
  }
  function spine(R, color, x, y, w, h) {
    R(color, x, y - h, w, h);
    R('#ffffff38', x + 1, y - h + 2, Math.max(1, w - 2), 1);
    R('#24140f50', x + w - 1, y - h, 1, h);
    if (h > 10) R('#f1d6a75c', x + 1, y - 4, Math.max(1, w - 2), 1);
  }
  function shelf(R, x, y, w, h, rows, decoration) {
    R('#39231a', x + 4, y + 7, w, h);
    R(WOOD, x, y, w, h);
    R(EDGE, x - 2, y, w + 4, 3);
    R('#b67b53', x - 2, y, w + 4, 1);
    R('#70462f', x + 1, y + 4, 3, h - 5);
    R('#70462f', x + w - 4, y + 4, 3, h - 5);
    const rh = Math.floor((h - 7) / rows);
    for (let i = 0; i < rows; i++) {
      const base = y + 4 + (i + 1) * rh;
      R('#342019', x + 5, base - rh, w - 10, rh);
      R('#40271f', x + 6, base - rh + 4, w - 12, rh - 5);
      decoration?.(base, rh);
      R(EDGE, x + 3, base, w - 6, 3);
      R('#ab714c', x + 4, base, w - 8, 1);
    }
  }
  function background(g, date = new Date(), holiday = null, weather = window.RoomWeather.LOOK.clear) {
    const R = drawRect(g), rand = random(725), light = lightAt(date), season = window.Seasons.season(date);
    // 遠山換成當季的顏色，天越暗越接近原本的夜色
    const tint = .85 - light.darkness * 1.9;
    [light.far, light.near] = [light.far, light.near].map((c, i) => mix(c, window.RoomDecor.HILLS[season][i], tint));
    // 天氣：天空轉灰、遠山變模糊、房間暗一點
    const Wx = window.RoomWeather, night = Math.min(1, light.darkness * 3.2), covered = Wx.cover(weather), open = 1 - covered;
    light.night = light.darkness; light.open = open;
    light.sky = light.sky.map((c, i) => mix(c, mix(mix(['#8593a0', '#a3adb2', '#bcc1bf'][i], '#56626f', weather.rain ** 2 * .5), ['#1d2334', '#2c3347', '#3d4458'][i], night), covered * .9));
    const hidden = Wx.haze(weather);
    light.far = mix(light.far, light.sky[2], hidden); light.near = mix(light.near, light.sky[2], hidden * .72);
    light.shade = { high: mix(mix('#eef0ea', '#a9b1b8', weather.rain), '#4a536b', night), low: mix(mix('#ccd3d3', '#8d979f', weather.rain), '#39415a', night), fog: mix('#dfe3e0', '#59627a', night) };
    R('#694438', 0, 0, W, 163);
    for (let i = 0; i < W; i += 24) {
      R('#624033', i, 12, 12, 106);
      R('#795040', i + 12, 12, 1, 106);
    }
    R('#39241d', 0, 0, W, 8);
    R('#8f5e47', 0, 8, W, 2);
    R('#39251e', 0, 117, W, 4);
    R('#805441', 0, 117, W, 1);
    R('#4d3028', 0, 121, W, 42);
    for (let i = 0; i < W; i += 32) {
      R('#58382c', i + 2, 125, 28, 31);
      R('#684132', i + 2, 125, 28, 1);
      R('#402820', i + 29, 126, 1, 30);
    }
    R('#342019', 0, 159, W, 5);
    R(EDGE, 0, 159, W, 1);
    for (let y = 164; y < H; y += 12) {
      R(y % 5 ? '#8a563a' : '#805039', 0, y, W, 12);
      R('#6b422e', 0, y, W, 1);
      for (let x = (y * 3) % 65 - 65; x < W; x += 65) {
        R('#734731', x, y + 1, 1, 11);
        const grain = x + 6 + rand() * 24;
        R('#a168453c', grain, y + 4, 12 + rand() * 16, 1);
        R('#603b283c', grain + 10, y + 8, 9, 1);
      }
    }

    // 拱窗的色帶隨本機時間漸變。
    R('#3f2822', 291, 28, 151, 90);
    R(WOOD, 299, 23, 131, 96);
    R(EDGE, 303, 27, 123, 89);
    for (let i = 0; i < 77; i++) {
      const inset = Math.max(0, 12 - Math.floor(Math.sqrt(i * 20)));
      const band = Math.floor(i / 8) / 5;
      R(band <= 1 ? mix(light.sky[0], light.sky[1], band) : mix(light.sky[1], light.sky[2], band - 1),
        307 + inset, 32 + i, 115 - inset * 2, 1);
    }
    g.globalAlpha = open ** 1.5;
    if (light.stars > .12) {
      const skyRandom = random(5063);
      const stars = `rgba(245,237,213,${light.stars * .8})`;
      for (let i = 0; i < 20; i++) R(stars, 317 + skyRandom() * 100, 36 + skyRandom() * 44, 1, 1);
      const moon = `rgba(249,230,192,${light.stars})`;
      if (holiday === 'midAutumn') { for (const [x, y, w, h] of [[392, 42, 8, 16], [388, 46, 16, 8], [390, 44, 12, 12]]) R(moon, x, y, w, h); }
      else for (const [x, y, w, h] of [[401, 44, 2, 2], [399, 46, 2, 3], [397, 49, 3, 5], [398, 54, 8, 2], [400, 56, 4, 1], [405, 52, 2, 2]]) {
        R(moon, x, y, w, h);
      }
    } else {
      const p = Math.max(0, Math.min(1, (light.hour - 6) / 13));
      const x = 320 + p * 88, y = 77 - Math.sin(p * Math.PI) * 34;
      R('#ffe4af', x + 3, y, 10, 16);
      R('#ffe4af', x, y + 3, 16, 10);
    }
    g.globalAlpha = open;
    R(light.cloud, 317, 54, 20, 1);
    R(light.cloud, 345, 62, 21, 1);
    R(light.cloud, 396, 52, 15, 1);
    g.globalAlpha = 1;
    for (let i = 0; i < 115; i++) {
      const h = Math.round(13 + 5 * Math.sin(i / 9) + 3 * Math.sin(i / 19));
      R(light.far, 307 + i, 109 - h, 1, h);
      if (season === 'winter') R(mix(mix('#ffffff', '#7d89a8', light.darkness * 3), light.sky[2], hidden), 307 + i, 109 - h, 1, 1 + (h > 17 ? 2 : h > 13 ? 1 : 0));
      const near = Math.round(6 + 3 * Math.cos(i / 6) + 2 * Math.cos(i / 15));
      R(light.near, 307 + i, 109 - near, 1, near);
    }
    for (const x of [344, 382]) {
      R('#553326', x, 36, 4, 75);
      R('#9e6748', x, 36, 1, 75);
    }
    R('#674131', 307, 72, 115, 3);
    R('#a56b4b', 307, 72, 115, 1);
    R(WOOD, 288, 23, 158, 3);
    for (const x of [293, 421]) {
      R('#743b39', x, 26, 20, 75);
      for (let j = 0; j < 20; j += 5) R(j % 2 ? '#864843' : '#633135', x + j, 27, 2, 68);
      R(BRASS, x, 92, 20, 2);
      R('#a26452', x, 101, 20, 2);
    }
    R(EDGE, 291, 111, 152, 4);
    R('#b78055', 291, 111, 152, 1);
    R('#482c22', 294, 115, 146, 3);

    const fullShelf = (base, rh) => {
      let x = 24;
      while (x < 139) {
        const w = Math.min(139 - x, 3 + Math.floor(rand() * 5));
        if (rand() > .12) spine(R, BOOK[Math.floor(rand() * BOOK.length)], x, base, w, Math.floor(rh * (.49 + rand() * .38)));
        x += w + 1;
      }
    };
    shelf(R, 17, 26, 129, 135, 5, fullShelf);
    shelf(R, 178, 84, 64, 75, 3);
    R('#bd9c6e', 187, 75, 46, 12);
    R(PAPER, 188, 76, 44, 9);
    for (const [x, y, w, h] of [[183, 36, 26, 22], [222, 49, 24, 18]]) {
      R('#4b2f25', x + 2, y + 3, w, h);
      R('#8e5f48', x, y, w, h);
      R(PAPER, x + 2, y + 2, w - 4, h - 4);
      R('#ac8c73', x + 5, y + 5, w - 10, h - 10);
      R('#687465', x + 6, y + h - 9, w - 12, 3);
      R('#ead2a7', x + 10, y + 6, 3, 3);
    }
    for (const x of [121, 135]) {
      R('#3c251d', x + 2, 47, 3, 113);
      R('#956345', x, 47, 3, 118);
      R('#ba8a60', x, 47, 1, 118);
    }
    for (let y = 55; y < 157; y += 12) {
      R('#926244', 121, y, 17, 3);
      R('#bd8a60', 121, y, 17, 1);
    }

    // 地毯、沙發和窗邊盆栽。
    R('#4e3025', 31, 206, 250, 51);
    R('#733c3c', 27, 202, 250, 51);
    R('#874943', 32, 207, 240, 41);
    R('#b58058', 33, 208, 238, 1);
    R('#b58058', 33, 246, 238, 1);
    for (let x = 39; x < 268; x += 13) {
      R('#a76e51', x, 212, 4, 2);
      R('#a76e51', x, 242, 4, 2);
    }
    for (let x = 61; x < 252; x += 35) {
      R('#97584a', x, 224, 8, 8);
      R('#ac6f55', x + 2, 226, 4, 4);
    }
    R('#513324', 303, 157, 131, 7);
    R('#4b2c21', 311, 153, 5, 12);
    R('#4b2c21', 420, 153, 5, 12);
    R('#733a32', 307, 127, 120, 30);
    R('#a45643', 310, 124, 114, 15);
    R('#b66c51', 313, 125, 108, 2);
    R('#955041', 314, 140, 106, 13);
    R('#bc6d50', 314, 140, 106, 4);
    R('#a45843', 302, 137, 12, 18);
    R('#a45843', 421, 137, 12, 18);
    R('#c37856', 302, 137, 12, 3);
    R('#c37856', 421, 137, 12, 3);
    R('#713a30', 367, 126, 1, 14);
    R('#c19a70', 399, 130, 12, 10);
    R('#e0b087', 401, 130, 9, 7);
    R('#96533b', 448, 148, 15, 13);
    R('#cf8860', 446, 146, 19, 3);
    for (const [x, y, w] of [[453, 123, 5], [448, 130, -7], [457, 133, 7], [450, 137, -6], [457, 140, 6]]) {
      R('#526f56', x, y, 2, 146 - y);
      R('#71865d', Math.min(x, x + w), y + 1, Math.abs(w) + 1, 3);
    }
    // 壁鐘、書籤和沙發旁的小茶几。
    R('#38241c', 261, 40, 22, 20); R(EDGE, 263, 39, 18, 22);
    R('#b08057', 263, 40, 18, 1); R(PAPER, 265, 43, 14, 13);
    for (const [x, y] of [[271, 44], [276, 49], [271, 54], [266, 49]]) R('#896344', x, y, 1, 1);
    for (const [angle, length] of [[date.getMinutes() * Math.PI / 30, 4.5], [light.hour * Math.PI / 6, 3]]) {
      for (let i = 1; i <= length; i++) R(INK, 271 + Math.sin(angle) * i, 49 - Math.cos(angle) * i, 1, 1);
    }
    R('#985a4b', 96, 67, 2, 8); R('#a37953', 56, 119, 2, 7); R('#a69863', 115, 140, 2, 8);
    R('#51372a', 283, 151, 15, 13); R('#906044', 279, 148, 23, 4); R('#ba8156', 279, 148, 23, 1);
    R(PAPER, 283, 145, 6, 3); R('#8d6b58', 284, 145, 4, 1); R('#b67a62', 292, 143, 5, 5);
    light.darkness += Wx.dim(weather);
    R(`rgba(20,20,48,${light.darkness})`, 0, 0, W, H);
    return light;
  }

  // 今天的書各放哪裡。畫圖和滑鼠小字共用同一份位置
  function layoutBooks(list) {
    const slots = [110, 132, 154], out = [];
    let x = 185, row = 0;
    for (let i = 0; i < list.length; i++) {
      const w = Math.min(11, 4 + Math.floor(Math.sqrt(list[i].minutes)));
      if (x + w > 235) { row++; x = 185; }
      if (row >= slots.length) {
        // 六本為一疊，避免樓板被大量成果的圖形遮住。
        list.slice(i, i + 18).forEach((_, n) => out.push({ x: 249 + Math.floor(n / 6) * 15, y: 168 - (n % 6) * 3, w: 14, h: 3, flat: true }));
        break;
      }
      const h = 11 + i % 4;
      out.push({ x, y: slots[row] - h, w, h });
      x += w + 1;
    }
    return out;
  }
  function books(R, list) {
    layoutBooks(list).forEach(({ x, y, w, h, flat }, i) => {
      const { agent, kind } = list[i], color = agent === 'claude' ? '#d3814e' : '#64aaac', ink = '#fff3dd';
      R(color, x, y, w, h);
      if (flat) { R(PAPER, x + 2, y + 1, 10, 1); return; }
      R('#ffffff38', x + 1, y + 1, w - 2, 1); R('#24140f50', x + w - 1, y, 1, h);
      // 花紋：查資料是圓點、改檔案是兩條橫線、跑指令是小箭頭
      const cx = x + Math.floor((w - 3) / 2), top = y + 4;
      if (kind === 'search') R(ink, cx, top + 1, 3, 3);
      if (kind === 'edit') { R(ink, x + 1, top + 1, w - 2, 1); R(ink, x + 1, top + 3, w - 2, 1); }
      if (kind === 'run') [0, 1, 2, 1, 0].forEach((a, b) => R(ink, cx + a, top + b, 1, 1));
    });
  }
  function sprite(R, make, x, y) {
    make((color, a, b, w, h) => {
      R(INK, x + a - 1, y + b, w + 2, h);
      R(INK, x + a, y + b - 1, w, h + 2);
    });
    make((color, a, b, w, h) => R(color, x + a, y + b, w, h));
  }
  function desk(g, x, mode, actor, frame, age, darkness) {
    const R = drawRect(g), y = 175;
    const lit = mode === 'working' || mode === 'error' || (mode !== 'stuck' && darkness >= .19);
    if (lit || mode === 'stuck') {
      g.save();
      g.globalAlpha = mode === 'stuck' ? .3 : .70 + darkness * 1.3;
      for (let r = 30; r >= 10; r -= 5) {
        g.fillStyle = '#ffc36c12';
        g.beginPath(); g.arc(x + 36, y - 16, r, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
    R('#593729', x - 18, y - 7, 22, 23);
    R('#805641', x - 16, y - 6, 18, 8);
    if (actor) actor();
    R('#523329', x - 44, y + 6, 93, 24);
    R(EDGE, x - 46, y, 95, 6);
    R('#be8152', x - 46, y, 95, 1);
    R('#5c3929', x - 42, y + 7, 86, 14);
    R('#7c5039', x - 38, y + 9, 33, 1);
    R('#7c5039', x + 8, y + 9, 31, 1);
    R(BRASS, x - 25, y + 13, 3, 1);
    R(BRASS, x + 22, y + 13, 3, 1);
    R('#9c5c45', x - 33, y - 4, 15, 4);
    R('#617e7a', x - 31, y - 7, 12, 3);
    R(PAPER, x - 8, y - 2, 20, 4);
    R('#a68a6e', x + 1, y - 2, 1, 4);
    R(BRASS, x + 31, y - 3, 11, 3);
    R(BRASS, x + 36, y - 17, 2, 15);
    R(lit ? '#ffd991' : '#867554', x + 30, y - 21, 14, 5);
    R('#bd9157', x + 32, y - 22, 10, 1);
    if (mode === 'working') {
      const hand = x - 6 + Math.floor(frame / 2) % 4;
      R('#edc19a', hand, y - 4, 5, 3);
      R('#d7a361', hand + 3, y - 7, 1, 6);
    }
    if (mode === 'error') {
      R('#48355c', x - 15, y - 2, 17, 4);
      R('#48355c', x - 12, y + 1, 5, 4);
      R('#48355c', x - 11, y + 4, 2, 2 + Math.min(4, Math.floor(age / 130)));
      R('#6c7690', x + 1, y - 6, 6, 5);
    }
  }
  function assistant(R, color, x, y, frame, overloaded) {
    R('#d7af94', x + 8, y + 6, 7, 1);
    R('#b59b96', x + 2, y, 9, 8);
    R('#cfafa6', x + 1, y - 2, 3, 4);
    R('#cfafa6', x + 7, y - 2, 3, 4);
    R('#372721', x + 3, y + 2, 1, 2);
    R('#efc0ae', x, y + 4, 2, 1);
    R(color, x + 2, y + 5, 7, 2);
    R('#d7b398', x + 3 + frame % 2, y + 8, 2, 1);
    if (overloaded) {
      for (let i = 0; i < 5; i++) {
        const wobble = Math.round(Math.sin(frame * .65) * i / 2);
        R(BOOK[i], x + 10 + wobble, y + 5 - i * 3, 10, 3);
        R(PAPER, x + 12 + wobble, y + 5 - i * 3, 6, 1);
      }
    } else {
      R(EDGE, x + 13, y + 5, 13, 3);
      R('#362a24', x + 14, y + 8, 3, 2);
      R('#362a24', x + 22, y + 8, 3, 2);
      R('#ae674a', x + 15, y + 1, 4, 4);
      R('#649593', x + 19, y - 1, 4, 6);
    }
  }
  function toolSign(R, x, y, tool) {
    const k = x + 3, top = y - 14;
    R(INK, k - 2, top - 2, 12, 12);
    R(PAPER, k - 1, top - 1, 10, 10);
    if (tool === 'search') {
      R('#4c6472', k, top, 5, 5); R(PAPER, k + 1, top + 1, 3, 3); R('#4c6472', k + 4, top + 4, 3, 2);
    } else if (tool === 'run') {
      R('#5e5147', k + 2, top, 3, 7); R('#5e5147', k, top + 2, 7, 3); R(PAPER, k + 3, top + 3, 1, 1);
    } else if (tool === 'edit') {
      window.Sprites.icons.working((c, a, b, w, h) => R(c, k + a - 1, top + b - 1, w, h), '#89513a');
    } else R('#6b5544', k + 1, top + 3, 5, 1);
  }
  function turnedOwl(S, color) {
    return (R) => {
      S.codex(color)((c, x, y, w, h) => {
        const body = Math.max(y, 14);
        if (body < y + h) R(c, x, body, w, y + h - body);
      });
      R('#5f7f92', 5, 1, 14, 13); R('#5f7f92', 6, -1, 4, 4);
      R('#466273', 4, 5, 5, 9); R('#dfe8e2', 14, 3, 7, 9);
      R('#f0b63f', 16, 4, 4, 6); R(INK, 18, 5, 2, 4); R('#e88a2e', 20, 9, 4, 2);
    };
  }
  function cup(R, x, y, frame) {
    R('#eed9ba', x, y, 8, 6); R('#eed9ba', x + 8, y + 1, 2, 3); R('#976047', x + 1, y, 6, 1);
    R('#e4c9a2', x + 3 + frame % 2, y - 5, 1, 3); R('#dac2a4', x + 6 - frame % 2, y - 7, 1, 3);
  }
  function teapot(R, x, y, pouring) {
    R('#a77866', x + 1, y + 3, 8, 6);
    R('#c89979', x + 2, y + 1, 5, 3);
    R('#a77866', x, y + 4, 2, 3);
    R('#d0a388', x + 8, y + 2, 2, 4);
    if (pouring) {
      R('#e7a65c', x - 1, y + 6, 1, 3);
      R('#e7a65c', x - 2, y + 9, 1, 4);
    }
  }
  function chessboard(R, frame) {
    R('#6a4330', 345, 153, 33, 5); R('#6a4330', 350, 158, 2, 10); R('#6a4330', 370, 158, 2, 10);
    for (let i = 0; i < 8; i++) R(i % 2 ? PAPER : INK, 350 + i * 3, 151, 3, 3);
    R(PAPER, 354, 147, 2, 4); R(INK, 362, 147, 2, 4);
    R(PAPER, 369 - Math.floor(frame / 12) % 2 * 3, 147, 2, 4);
  }
  function catAt(R, x, y, curled, frame, focus) {
    R('#a86847', x - 8, y + 10, 22, 7); R('#d38b52', x - 6, y + 9, 21, 8);
    R('#a66b43', x - 3, y + 11, 2, 5); R('#a66b43', x + 2, y + 11, 2, 5);
    R('#c78953', x - (curled ? 9 : 12 + Math.floor(frame / 12) % 3), y + 14, 8, 2);
    const face = window.Sprites.cat(focus);
    const dozing = (draw) => face((c, a, b, w, h) => {
      if (c === '#2a1a16' && b === 8) return;
      draw(c, a, b, w, h);
    });
    sprite(R, curled ? dozing : face, x + (curled ? 1 : 4), y + (curled ? 2 : 0));
  }
  // 等我的三段：1 偶爾按鈴、2 按鈴之間揮手、3 舉牌子。約 5 秒一輪，兩個角色錯開
  const beat = (frame, p) => (frame + p.slot * 30) % 60;
  function wave(R, p, frame, moving, side = p.slot ? 1 : -1) {
    const up = !moving || Math.floor(frame / 3) % 2 === 0;
    const at = (dx, w) => (side > 0 ? p.x + dx : p.x - dx - w);
    R(INK, at(8, 5), p.y - 15, 5, 7); R(p.a.color, at(8, 4), p.y - 14, 4, 5);
    const tip = up ? 11 : 13;
    R(INK, at(tip - 1, 6), p.y - 22, 6, 8); R(p.a.color, at(tip, 4), p.y - 17, 4, 3); R('#fff1dc', at(tip, 4), p.y - 21, 4, 4);
  }
  function sign(R, p, frame, moving) {
    const side = p.slot ? 1 : -1, sway = moving ? Math.round(Math.sin(frame * Math.PI / 12) * 1.4) : 0;
    const x = p.x + side * 20, top = p.y - 36;
    R('#6a4330', x - 1, p.y - 20, 2, 15);
    R(INK, x - 8 + sway, top, 16, 18); R('#fbeccb', x - 7 + sway, top + 1, 14, 16);
    R('#c9502f', x - 1 + sway, top + 3, 3, 7); R('#c9502f', x - 1 + sway, top + 12, 3, 3);
    const from = Math.min(p.x + side * 8, x), reach = Math.abs(x - (p.x + side * 8));
    R(INK, from, p.y - 13, reach, 5); R(p.a.color, from, p.y - 12, reach, 3);
    R('#fff1dc', x - 2, p.y - 12, 4, 4);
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
      catAt(R, x, y, false, 0, focus);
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
  // 我的座位上的小提燈，平常沒點。放空時有人在等才慢慢亮起來，代替名牌和文字
  function lantern(R, on) {
    const x = 294, y = 211;
    R(BRASS, x + 4, y - 4, 4, 1); R(BRASS, x + 3, y - 3, 1, 3); R(BRASS, x + 8, y - 3, 1, 3);
    R(INK, x, y, 12, 17); R('#b58548', x + 1, y, 10, 2); R('#b58548', x + 1, y + 14, 10, 3);
    R(mix('#6b5a4c', '#ffcf7a', on), x + 2, y + 3, 8, 10); R(mix('#7d6a59', '#fff2bd', on), x + 4, y + 6, 4, 6);
    R('#8f6637', x + 1, y + 2, 1, 12); R('#8f6637', x + 10, y + 2, 1, 12);
  }
  // 放空的光線：整間轉暗偏暖，提燈和等我的角色身邊留著光
  function mood(g, calm, callers) {
    if (calm.level) {
      g.save(); g.globalAlpha = calm.level; g.globalCompositeOperation = 'multiply';
      g.fillStyle = '#c9a78c'; g.fillRect(0, 0, W, H); g.restore();
    }
    if (!calm.lamp) return;
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#ff9d3d'; g.globalAlpha = .038 * calm.lamp;
    for (const [x, y, size] of [[300, 218, 72], ...callers.map((p) => [p.x, p.y - 14, 48])]) {
      for (let r = size; r >= 12; r -= 12) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
  }
  // calm：level 是淡到幾分，lamp 是提燈多亮，hearth 是放空時帶出的柴火
  function render(g, backdrop, state, positions, frame, moving, light, activity, cat, today, cheer, calm = { level: 0, lamp: 0, hearth: false }) {
    g.drawImage(backdrop, 0, 0);
    const R = drawRect(g), S = window.Sprites, spots = [];
    const drawCat = () => {
      if (cat.pose) catPose(R, { ...cat, x: Math.round(cat.x), y: Math.round(cat.y) }, moving ? frame : 0, state.focus);
      else catAt(R, cat.x, cat.y, cat.curled, moving ? frame : 0, state.focus);
      spots.push({ role: 'cat', x: cat.x - 10, y: cat.y, w: 38, h: 19, busy: !!cat.pose });
    };
    const actor = ({ a, x, y, age }) => {
      const bounce = moving && a.status === 'done' ? frame % 4 === 0 : 0;
      const matches = activity?.target === a.id;
      const turning = matches && activity.kind === 'owlTurn' && activity.progress > .16 && activity.progress < .82;
      const chess = activity?.kind === 'chess' && (matches || activity.partner === a.id);
      sprite(R, turning ? turnedOwl(S, a.color) : S[a.agent](a.color), x - 12, y - 27 - bounce);
      if (a.status === 'rest') {
        if (matches && activity.kind === 'tea') {
          const pouring = activity.progress < .52;
          const up = !pouring && activity.progress < .82 ? 4 : 0;
          cup(R, x + 4, y - 10 - up, frame);
          teapot(R, x + 10 + (pouring ? 0 : 5), y - (pouring ? 23 : 13), pouring);
          R(a.color, x + 2, y - 8 - up, 3, 3);
        } else if (a.agent === 'claude' && !chess) {
          R(PAPER, x - 8, y - 8, 16, 6); R('#9b7d60', x, y - 8, 1, 6); R('#a35645', x - 8, y - 3, 16, 1);
        } else if (!chess && !turning) R('#466273', x - 6, y - 21, 12, 1);
      }
      if (a.status === 'done' && age < 1900 && !a.interrupted) {
        R(a.agent === 'claude' ? '#d3814e' : '#64aaac', x - 7, y - 9, 14, 8);
        R(PAPER, x - 5, y - 8, 10, moving && age < 550 ? 4 : 1);
      }
    };
    window.RoomWeather.draw(g, R, today.weather, frame, moving, light, today);
    if (moving && today.weather.rain + today.weather.snow < .05) window.RoomDecor.drift(R, today.season, frame, light.night);
    if (today.holiday === 'newYear') g.globalAlpha = light.open;
    window.RoomDecor.holiday(R, today.holiday, frame, moving, light.night, state.audio?.stove || calm.hearth);
    g.globalAlpha = 1;
    if (state.audio?.stove) window.RoomDecor.stove(g, R, frame, moving, state.audio.fire, light.darkness);
    else if (calm.hearth) { g.save(); g.globalAlpha = calm.level; window.RoomDecor.stove(g, R, frame, moving, true, light.darkness); g.restore(); }
    if (cheer?.n === 1 && state.books.length) window.RoomDecor.glow(R, layoutBooks(state.books)[0], cheer.t);
    books(R, state.books);
    if (!cat.floor) drawCat();
    for (const p of positions.filter((p) => p.place === 'sofa' || p.place === 'shelf')) actor(p);
    for (const [index, x] of [82, 203].entries()) {
      const p = positions.find((p) => p.place === 'desk' && p.slot === index);
      desk(g, x, p?.a.status, p && (() => actor(p)), moving ? frame : 0, moving ? p?.age : 520, light.darkness);
    }
    if (cat.floor) drawCat();
    if (activity?.kind === 'chess') chessboard(R, frame);
    for (const [index, p] of positions.entries()) {
      const active = p.a.subs?.active ?? [], base = 39 + index * 124;
      active.slice(0, 4).forEach((tool, i) => {
        const step = moving ? (Math.floor(frame / 2) + i * 3) % 20 : 0;
        const x = base + (i % 2) * 45 + (step <= 10 ? step : 20 - step);
        const overloaded = i === 0 && activity?.kind === 'mouseBooks' && activity.target === p.a.id;
        spots.push({ role: 'mouse', x, y: 218 + Math.floor(i / 2) * 21, w: 27, h: 14 });
        assistant(R, p.a.color, x, 221 + Math.floor(i / 2) * 21 + (overloaded ? Math.floor(frame / 2) % 2 : 0),
          moving ? frame : 0, overloaded);
        g.globalAlpha = 1 - calm.level;
        toolSign(R, x, 221 + Math.floor(i / 2) * 21, tool);
        g.globalAlpha = 1;
      });
      if (active.length > 4) {
        const label = '+' + (active.length - 4);
        g.globalAlpha = 1 - calm.level;
        R(INK, base + 79, 226, 27, 15);
        R(PAPER, base + 80, 227, 25, 13);
        g.font = 'bold 9px monospace'; g.fillStyle = INK; g.textAlign = 'center'; g.fillText(label, base + 93, 236);
        g.globalAlpha = 1;
      }
    }
    for (const p of positions.filter((p) => p.place === 'bell' || p.place === 'walk')) actor(p);
    if (cheer?.n === 10) {
      for (const p of positions) if (p.place !== 'walk') { wave(R, p, frame, moving, -1); wave(R, p, frame, moving, 1); }
      window.RoomDecor.confetti(R, cheer.t);
    }
    // 前景的座位和服務鈴。
    R('#603c2b', 402, 214, 40, 32);
    R('#8a553e', 404, 214, 36, 11);
    R('#42291e', 294, 237, 186, 33);
    R('#754831', 293, 228, 187, 9);
    R('#b37a51', 293, 228, 187, 2);
    R('#523127', 299, 240, 181, 3);
    R('#5d3929', 307, 248, 165, 17);
    R(PAPER, 392, 224, 24, 5);
    R('#bb9b77', 396, 226, 14, 1);
    R('#f1ddba', 449, 218, 12, 10);
    R('#9e6748', 451, 218, 8, 2);
    R('#f1ddba', 461, 220, 3, 5);
    lantern(R, calm.lamp);
    const callers = positions.filter((p) => p.a.status === 'waiting' && p.place === 'bell');
    for (const p of callers) {
      if (p.a.urge === 3) sign(R, p, frame, moving);
      else if (p.a.urge === 2 && (!moving || (beat(frame, p) >= 20 && beat(frame, p) < 44))) wave(R, p, frame, moving);
    }
    const pressing = callers.find((p) => p.a.urge < 3 && moving && p.age >= 330 && beat(frame, p) < 6);
    R(BRASS, 332, 226, 23, 2);
    R('#edc17a', 335, 222, 17, 4);
    R('#ffd895', 338, 219, 11, 3);
    R('#ffeab4', 343, pressing ? 219 : 216, 2, 3);
    if (pressing) {
      const palm = pressing.x < 344 ? pressing.x + 8 : pressing.x - 8;
      const from = Math.min(palm, 344), reach = Math.max(palm, 344) - from;
      R(pressing.a.color, from, 216, reach, 3);
      R('#ffe2a6', 329, 216, 3, 1); R('#ffe2a6', 355, 216, 3, 1);
      R('#ffe2a6', 343, 210, 2, 3);
    }
    mood(g, calm, callers);
    return spots;
  }
  window.RoomArt = { W, H, lightAt, background, render, layoutBooks };
})();
