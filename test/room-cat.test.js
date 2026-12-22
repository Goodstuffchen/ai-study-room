const test = require('node:test');
const assert = require('node:assert/strict');
const { RoomCat, companion, REACTIONS } = require('../src/ui/room-cat');
const { available } = require('../src/ui/room-activities');
const { settingsView } = require('../src/preferences');
const MIN = 60e3, HOME = 401;
const p = (slot, urge, since, place = 'bell') => ({ slot, place, x: 0, y: 0, a: { id: 'x' + slot, urge, since, status: 'waiting' } });
const at = (slot, place, status = 'working') => ({ slot, place, x: 333, y: 146, a: { id: 'x' + slot, agent: 'claude', status, urge: 0 } });
const dice = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const busy = [at(0, 'desk'), at(1, 'desk')];

test('等超過 5 分鐘才去陪，兩個都在等就陪等最久的；處理完回窗台', () => {
  assert.equal(companion([p(0, 1, 0)]), null);
  assert.equal(companion([p(0, 2, 50), p(1, 3, 10)]).slot, 1);
  const cat = new RoomCat(), home = cat.update(0, [], null, true);
  cat.update(1000, [p(0, 2, 0)], null, true); const mid = cat.update(1700, [p(0, 2, 0)], null, true);
  assert.ok(mid.x < home.x && mid.x > 262); assert.equal(mid.pose, 'walk'); assert.equal(cat.update(2500, [p(0, 2, 0)], null, true).x, 262);
  cat.update(3000, [p(0, 0, 0)], null, true); const back = cat.update(4500, [], null, true); assert.deepEqual([back.x, back.y], [home.x, home.y]);
});
test('減少動態時直接出現在位置上', () => {
  const cat = new RoomCat(); cat.update(0, [], null, false);
  assert.equal(cat.update(1, [p(1, 3, 0)], null, false).x, 414);
});
test('點貓：不連續重複，反應中和走路中再點不理會，時間到就結束', () => {
  const cat = new RoomCat(() => 0); cat.update(0, [], null, true); const seen = [];
  for (let t = 0; t < 20000; t += 2000) {
    assert.equal(cat.react(t), true); assert.equal(cat.react(t + 100), false);
    seen.push(cat.update(t + 200, [], null, true).pose); assert.ok(!REACTIONS.includes(cat.update(t + 1900, [], null, true).pose));
  }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
  cat.update(30000, [p(0, 2, 0)], null, true); assert.equal(cat.react(30100), false); assert.equal(cat.press(30100), false);
});
test('貓窩在休息的角色旁邊時，不泡茶也不下棋', () => {
  assert.deepEqual(available([at(0, 'sofa', 'rest')], false).map((o) => o.kind), ['tea']);
  assert.deepEqual(available([at(0, 'sofa', 'rest')], true), []);
});
test('按住摸貓：放鬆、呼嚕、趴下、睡著；來回滑比較快', () => {
  const still = new RoomCat(() => 0), slide = new RoomCat(() => 0);
  for (const c of [still, slide]) { c.update(0, [], null, true); assert.equal(c.press(1000), true); }
  for (let i = 0; i < 100; i++) slide.stroke(30);
  const pose = (c, s) => c.update(1000 + s * 1000, [], null, true).pose;
  assert.deepEqual([pose(still, 1), pose(still, 4), pose(still, 11), pose(still, 31)], ['squint', 'purr', 'melt', 'sleep']);
  assert.deepEqual([pose(slide, 2), pose(slide, 6), pose(slide, 17)], ['purr', 'melt', 'sleep']);
});
test('很快放開算點一下；睡著後再睡 5 分鐘，點牠只睜眼看一下', () => {
  const cat = new RoomCat(() => 0); cat.update(0, [], null, true);
  cat.press(1000); assert.equal(cat.release(1300), true);
  cat.press(2000); assert.equal(cat.release(6000), false); assert.equal(cat.update(6100, [], null, true).pose, 'squint');
  cat.press(10000); assert.equal(cat.release(45000), false);
  assert.equal(cat.update(46000, [], null, true).pose, 'sleep'); assert.equal(cat.react(47000), true); assert.equal(cat.update(47100, [], null, true).pose, 'peek');
  assert.equal(cat.update(49000, [], null, true).pose, 'sleep'); assert.notEqual(cat.update(45000 + 5 * MIN, [], null, true).pose, 'sleep');
});
test('呼嚕聲：摸到第 2 步才有，睡著後慢慢變小，放開就停', () => {
  const cat = new RoomCat(() => 0); cat.update(0, [], null, true); assert.equal(cat.purr(0), 0); cat.press(0);
  assert.equal(cat.purr(2000), 0); assert.ok(cat.purr(4000) > .3); assert.equal(cat.purr(12000), 1); assert.equal(cat.purr(30000), 1);
  assert.ok(cat.purr(38000) < .6); assert.equal(cat.purr(46000), 0);
  cat.release(46000); cat.press(47000); assert.equal(cat.purr(48000), 0);
  assert.equal(settingsView({}).purr, true); assert.equal(settingsView({ preferences: { purr: false } }).purr, false);
});
test('正在摸牠時不去陪，放開後伸懶腰再過去；睡著了照樣醒來過去', () => {
  const cat = new RoomCat(() => 0), wait = [p(0, 2, 0)]; cat.update(0, [], null, true);
  cat.press(1000); assert.equal(cat.update(40000, wait, null, true).x, HOME);
  cat.release(41000, true); assert.equal(cat.update(41500, wait, null, true).pose, 'stretch');
  cat.update(43000, wait, null, true); assert.equal(cat.update(46000, wait, null, true).x, 262);
  const nap = new RoomCat(() => 0); nap.update(0, [], null, true); nap.press(0); nap.release(35000);
  nap.update(36000, wait, null, true); assert.equal(nap.update(39000, wait, null, true).x, 262);
});
test('已經在陪人時被摸，事情處理完也等放開才回窗台', () => {
  const cat = new RoomCat(() => 0); cat.update(0, [p(0, 2, 0)], null, true); cat.update(3000, [p(0, 2, 0)], null, true);
  assert.equal(cat.press(4000), true); assert.equal(cat.update(8000, [], null, true).x, 262);
  cat.release(9000); cat.update(10500, [], null, true); assert.equal(cat.update(13000, [], null, true).x, HOME);
});
test('大約 10 到 20 分鐘換一次地方，每次待幾分鐘；太陽和火爐都沒有時不去', () => {
  const visit = (env, positions = busy) => {
    const cat = new RoomCat(dice()), keys = {}, starts = []; let last = 'home';
    for (let t = 0; t < 12 * 60 * MIN; t += 1000) {
      cat.update(t, positions, null, true, env); keys[cat.key] = (keys[cat.key] || 0) + 1;
      if (last === 'home' && cat.key !== 'home') starts.push(t);
      last = cat.key;
    }
    return { keys, starts };
  };
  assert.deepEqual(Object.keys(visit({}).keys), ['home']);
  const { keys, starts } = visit({ sunny: true, fire: true });
  assert.deepEqual(Object.keys(keys).sort(), ['fire', 'home', 'sun']); assert.ok(keys.home > keys.sun + keys.fire);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] > 10 * MIN && starts[i] - starts[i - 1] < 30 * MIN);
  assert.ok(visit({}, [at(0, 'sofa', 'rest')]).keys.curl > 0);
});
test('角色要用書桌時馬上讓開；火熄了、天黑了就離開', () => {
  for (const [env, before, after] of [[{}, [], [at(0, 'walk')]], [{ fire: true }, busy, busy], [{ sunny: true }, busy, busy]]) {
    const cat = new RoomCat(() => 0); let t = 0;
    while (cat.key === 'home') cat.update(t += 1000, before, null, true, env);
    cat.update(t += 4000, before, null, true, env); assert.notEqual(cat.key, 'home');
    cat.update(t += 1000, after, null, true, {}); assert.equal(cat.key, 'home');
  }
});
test('平常做自己的事時看得到名字，摸牠或牠在反應時才收起來', () => {
  const cat = new RoomCat(dice()); for (let t = 0; t < 60 * MIN; t += 5000) assert.equal(cat.update(t, busy, null, true, {}).touched, false);
  cat.react(61 * MIN); assert.equal(cat.update(61 * MIN + 100, busy, null, true, {}).touched, true);
  cat.press(62 * MIN); assert.equal(cat.update(62 * MIN + 1000, busy, null, true, {}).touched, true);
});
test('下雨時多看窗外，晚上多打盹', () => {
  const share = (env, kind) => {
    const cat = new RoomCat(dice(5)); let n = 0;
    for (let t = 0; t < 600 * MIN; t += 5000) if (cat.update(t, busy, null, true, env).pose === kind) n++;
    return n;
  };
  assert.ok(share({ rain: 1 }, 'watch') > share({}, 'watch') * 1.5); assert.ok(share({ dark: true }, 'nap') > share({}, 'nap') * 1.5);
});
