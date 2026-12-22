/* 本機產生環境聲，沒有錄音檔。只在書房打開且選項開啟時建立音訊。 */
(() => {
  const fill = (ctx, seconds, channels, make) => {
    const buffer = ctx.createBuffer(channels, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    for (let c = 0; c < channels; c++) make(buffer.getChannelData(c), ctx.sampleRate);
    return buffer;
  };
  const edge = (i, n) => Math.min(1, i / 480, (n - i - 1) / 480); // 接回開頭時不會喀一聲
  // 每種連續的聲音：一段可以循環的雜訊、濾波和音量
  const LOOPS = {
    rain: { seconds: 4, cut: 1700, level: .22, make(data) {
      let bed = 0, drip = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        bed = .95 * bed + .05 * white;
        drip = drip * .994 + (Math.random() < .0004 ? Math.random() * .55 : 0);
        data[i] = (bed * .55 + white * (.055 + drip * .34)) * edge(i, data.length);
      }
    } },
    fire: { seconds: 11, cut: 5200, level: .3, make(data, rate) {
      let low = 0, pop = 0, decay = .99, flick = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        low = .985 * low + .015 * white;
        // 劈啪聲一陣一陣的，大多很小，偶爾一聲比較明顯
        const busy = .5 + .5 * Math.sin(i / data.length * Math.PI * 6) * Math.sin(i / data.length * Math.PI * 14);
        if (Math.random() < 9 * busy / rate) { pop = .12 + Math.random() ** 4 * .85; decay = Math.exp(-1 / (rate * (.001 + Math.random() * .005))); }
        pop *= decay; flick = .6 * flick + .4 * white;
        data[i] = (low * 1.5 + (white - flick) * pop) * edge(i, data.length);
      }
    } },
    crickets: { seconds: 9, cut: 7000, level: .05, make(data, rate) {
      const pitch = 4150 + Math.random() * 250, pace = .62 + Math.random() * .1;
      for (let i = 0; i < data.length; i++) {
        const t = i / rate, inside = (t % pace) / .034, note = Math.floor(inside), at = inside - note;
        const near = note < 4 ? Math.sin(Math.PI * at) ** 2 : 0, swell = .55 + .45 * Math.sin(t / 9 * Math.PI * 2);
        data[i] = Math.sin(2 * Math.PI * pitch * t) * near * swell * edge(i, data.length);
      }
    } },
    purr: { seconds: 3.2, cut: 520, level: .5, make(data, rate) { // 一秒約 25 下的低震動，吸氣和吐氣輕重不同
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / rate, breath = (t % 1.6) / 1.6, out = breath > .5;
        const beat = t * (out ? 23.75 : 26.25) % 1, swell = Math.sin(Math.PI * (breath * 2 % 1)) ** .6 * (out ? 1 : .7);
        low = .9 * low + .1 * (Math.random() * 2 - 1);
        const hum = Math.sin(2 * Math.PI * 95 * t) * .3 + Math.sin(2 * Math.PI * 190 * t) * .16;
        data[i] = (low * 1.5 + hum) * Math.exp(-beat * 4.5) * swell * edge(i, data.length);
      }
    } },
    wind: { seconds: 14, cut: 520, level: .34, make(data) {
      let slow = 0;
      for (let i = 0; i < data.length; i++) {
        slow = .97 * slow + .03 * (Math.random() * 2 - 1);
        const p = i / data.length * Math.PI * 2;
        data[i] = slow * (.55 + .3 * Math.sin(p) + .15 * Math.sin(p * 3 + 1)) * 1.6 * edge(i, data.length);
      }
    } },
  };
  function startLoop(ctx, out, name, fade = .45, loud = 1) {
    const { seconds, cut, level, make } = LOOPS[name];
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = fill(ctx, seconds, 2, make); source.loop = true;
    filter.type = 'lowpass'; filter.frequency.value = cut; filter.Q.value = .45;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(level * loud, ctx.currentTime + fade);
    source.connect(filter).connect(gain).connect(out);
    source.start();
    return { source, filter, gain, loud };
  }
  function rustle(ctx, out) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = fill(ctx, .48, 1, (data) => {
      let previous = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length, noise = Math.random() * 2 - 1;
        const sweep = Math.pow(Math.sin(Math.PI * t), 2);
        const flutter = (.48 + .52 * Math.sin(t * 32) ** 2) * sweep;
        data[i] = (noise - previous * .75) * flutter * .085;
        previous = noise;
      }
    });
    filter.type = 'bandpass'; filter.frequency.value = 2150; filter.Q.value = .55;
    source.connect(filter).connect(out);
    source.start();
    return { source, filter };
  }
  // 一隻鳥叫幾聲：每聲音高先升後降
  function chirp(ctx, out, at = ctx.currentTime + .05) {
    const base = 2300 + Math.random() * 1300, notes = 2 + Math.floor(Math.random() * 4), loud = .035 + Math.random() * .035;
    const pan = ctx.createStereoPanner(); pan.pan.value = .15 + Math.random() * .6; pan.connect(out);
    let last;
    for (let i = 0; i < notes; i++) {
      const start = at + i * (.13 + Math.random() * .05), osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.linearRampToValueAtTime(base * (1.15 + Math.random() * .25), start + .04);
      osc.frequency.linearRampToValueAtTime(base * .92, start + .1);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(loud, start + .02);
      gain.gain.linearRampToValueAtTime(0, start + .1);
      osc.connect(gain).connect(pan);
      osc.start(start); osc.stop(start + .11);
      last = osc;
    }
    last.onended = () => pan.disconnect();
  }

  let context, master, page1, birds = null, pagesWanted = false, sleep = null;
  const playing = new Map(), loudness = (volume) => (Math.max(0, Math.min(100, volume)) / 60) ** 1.6;
  function audio() {
    if (!context) { context = new AudioContext(); master = context.createGain(); master.connect(context.destination); }
    clearTimeout(sleep); sleep = null;
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  function stopLoop(name, fade) {
    const { source, filter, gain } = playing.get(name), now = context.currentTime;
    playing.delete(name);
    gain.gain.cancelAndHoldAtTime(now);
    gain.gain.linearRampToValueAtTime(0, now + fade);
    source.stop(now + fade + .01);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  }
  function nextBird(first) {
    birds = setTimeout(() => { chirp(audio(), master); nextBird(); }, first ? 1200 : 7000 + Math.random() * 17000);
  }
  // sky：day 鳥叫、night 蟲鳴、cold 冬夜、霧和雪的風、rain 下雨時鳥和蟲都安靜。rain 是雨勢 0 到 1。fade 是淡入或淡出幾秒，沒給就很快
  function update({ rain, pages, fire, outside, purr, volume = 60 } = {}, sky = 'day', fade) {
    const on = !document.hidden && volume > 0;
    const wanted = new Set(on ? [purr && 'purr', rain && 'rain', fire && 'fire', outside && sky === 'night' && 'crickets', outside && sky === 'cold' && 'wind'].filter(Boolean) : []);
    const wantsBirds = on && outside === true && sky === 'day';
    pagesWanted = on && pages === true;
    for (const name of [...playing.keys()]) if (!wanted.has(name)) stopLoop(name, fade ?? .25);
    const pour = Math.min(1, rain * 4) * (.25 + rain); // 小雨輕、大雨重
    for (const name of wanted) {
      const loud = name === 'rain' ? pour : name === 'purr' ? purr : 1, now = playing.get(name);
      if (!now) playing.set(name, startLoop(audio(), (audio(), master), name, fade, loud));
      else if (now.loud !== loud) { now.loud = loud; now.gain.gain.cancelAndHoldAtTime(context.currentTime); now.gain.gain.linearRampToValueAtTime(LOOPS[name].level * loud, context.currentTime + 1.5); }
    }
    if (wantsBirds && birds === null) { audio(); nextBird(true); }
    if (!wantsBirds && birds !== null) { clearTimeout(birds); birds = null; }
    if (!pagesWanted && page1) { page1.source.stop(); page1 = null; }
    if (context) {
      if (on) master.gain.setTargetAtTime(loudness(volume), context.currentTime, .04);
      // 都沒聲音時讓音訊裝置休息
      if (!playing.size && !wantsBirds && !pagesWanted) sleep ??= setTimeout(() => context.suspend().catch(() => {}), 1500 + (fade ?? 0) * 1000);
    }
  }
  function page() {
    if (!pagesWanted) return;
    const ctx = audio(), sound = rustle(ctx, master);
    if (page1) page1.source.stop();
    page1 = sound;
    sound.source.onended = () => { sound.source.disconnect(); sound.filter.disconnect(); if (page1 === sound) page1 = null; };
  }
  // 設定頁試聽音量用
  function sample(volume) {
    const ctx = audio();
    master.gain.setValueAtTime(loudness(volume) * 2, ctx.currentTime);
    rustle(ctx, master);
  }
  window.RoomAudio = { update, page, sample, parts: { startLoop, chirp, rustle, LOOPS, playing, get context() { return context; }, get master() { return master; }, birds: () => birds !== null } };
})();
