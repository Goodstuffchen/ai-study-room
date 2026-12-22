const test = require('node:test');
const assert = require('node:assert/strict');
const { Study } = require('../src/core');
const { translate, folderOf } = require('../src/adapters');
const { fakeAgent } = require('../tools/fake');
const MIN = 60e3;

function world(saved) {
  const w = { t: new Date(2026, 11, 20, 14, 0).getTime() };
  w.study = new Study({ now: () => w.t, saved });
  w.go = (ms) => { for (let end = w.t + ms; w.t < end;) { w.t = Math.min(end, w.t + 1000); w.study.tick(); } return w; };
  w.send = (...l) => { for (const { agent, raw } of l) { const e = translate(agent, raw); if (e) w.study.handle(e); } w.study.tick(); return w; };
  w.all = () => { const v = w.study.view(); return [...v.shown, ...v.more]; };
  w.st = (i = 0) => w.all()[i]?.status;
  return w;
}
const C = (id = 'c1', f = 'proj') => fakeAgent('claude', id, f);
const X = (id = 'x1', f = 'thesis') => fakeAgent('codex', id, f);

test('只打開對話不出現，傳訊息才出現', () => {
  const w = world(), c = C();
  w.send(c.ev('SessionStart', { source: 'startup' })); assert.equal(w.all().length, 0);
  w.send(c.prompt()); assert.equal(w.st(), 'working');
});
test('等待超過 3 秒才算急；很快通過的不閃', () => {
  const w = world(), c = C();
  w.send(c.prompt(), c.pre('Bash', 'a'), c.ask('Bash')); assert.equal(w.st(), 'working');
  w.go(2000); w.send(c.post('Bash', 'a')); w.go(5000); assert.equal(w.st(), 'working');
  w.send(c.pre('Bash', 'b'), c.ask('Bash')); w.go(3000); assert.equal(w.st(), 'waiting');
  w.send(c.post('Bash', 'b')); assert.equal(w.st(), 'working');
});
test('Codex 權限請求後馬上到的 PreToolUse 不解除等我', () => {
  const w = world(), x = X();
  w.send(x.prompt(), x.ask('Bash')); w.t += 20; w.send(x.pre('Bash', 'q')); w.go(4000); assert.equal(w.st(), 'waiting');
  w.send(x.post('Bash', 'q')); assert.equal(w.st(), 'working');
});
test('同時執行的另一個同類工具結束，不會誤消等待', () => {
  const w = world(), c = C();
  w.send(c.prompt(), c.pre('Bash', 'run'), c.pre('Bash', 'need'), c.ask('Bash')); // 等待對應到較晚的 need
  w.go(4000); w.send(c.post('Bash', 'run')); assert.equal(w.st(), 'waiting');
  w.send(c.post('Bash', 'need')); assert.equal(w.st(), 'working');
});
test('權限請求、Notification 同一次等待只算一個；其他 Notification 不算', () => {
  const w = world(), c = C();
  w.send(c.prompt(), c.notice('idle_prompt')); w.go(4000); assert.equal(w.st(), 'working');
  w.send(c.pre('Bash', 'a'), c.ask('Bash')); w.go(6000); w.send(c.notice()); assert.equal(w.all()[0].waitKeys.length, 1);
});
test('跳出選項問我也算等我', () => {
  const w = world(), c = C();
  w.send(c.prompt(), c.pre('AskUserQuestion', 'a'), c.ask('AskUserQuestion')); w.go(4000);
  assert.equal(w.st(), 'waiting'); assert.equal(w.all()[0].waitKeys.length, 1);
  w.send(c.post('AskUserQuestion', 'a')); assert.equal(w.st(), 'working');
});
test('等我時不管多久都不離開', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.ask()); w.go(5 * 60 * MIN); assert.equal(w.st(), 'waiting'); assert.match(w.all()[0].text, /等了 5 小時/);
});
test('已查看退掉暖色，5 分鐘後只再提醒一次；已處理回到工作中', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.ask()); w.go(4000);
  w.study.markSeen(c.id); assert.equal(w.st(), 'seen');
  w.go(5 * MIN); assert.equal(w.st(), 'waiting');
  w.study.markSeen(c.id); w.go(20 * MIN); assert.equal(w.st(), 'seen');
  w.study.markHandled(c.id); assert.notEqual(w.st(), 'seen');
  w.send(c.notice()); w.go(4000); assert.notEqual(w.st(), 'waiting');
});
test('做完 → 5 分鐘休息 → 30 分鐘離開並留下 ✓，傳新訊息就清掉', () => {
  const w = world(), c = C(); w.send(c.prompt()); w.go(2 * MIN); w.send(c.stop()); assert.equal(w.st(), 'done');
  w.go(5 * MIN); assert.equal(w.st(), 'rest'); w.go(25 * MIN); assert.equal(w.all().length, 0);
  assert.equal(w.study.view().unread.length, 1); w.send(c.prompt()); assert.equal(w.study.view().unread.length, 0); assert.equal(w.st(), 'working');
});
test('看過的、中斷的，離開後不留 ✓', () => {
  const w = world(), c = C(), d = C('c2', 'b'); w.send(c.prompt(), d.prompt()); w.go(MIN); w.send(c.stop(), d.interrupt()); w.study.markSeen(c.id);
  w.go(31 * MIN); assert.equal(w.all().length, 0); assert.equal(w.study.view().unread.length, 0);
});
test('書：1 分鐘以上或有子任務才算，中斷和出錯不算', () => {
  const run = (ms, how, sub) => { const w = world(), c = C(); w.send(c.prompt()); if (sub) w.send(c.subStart('s'), c.subStop('s')); w.go(ms); w.send(c[how]()); return w.study.view().books; };
  assert.equal(run(30e3, 'stop'), 0); assert.equal(run(61e3, 'stop'), 1); assert.equal(run(10e3, 'stop', true), 1);
  assert.equal(run(5 * MIN, 'interrupt'), 0); assert.equal(run(5 * MIN, 'error'), 0);
});
test('主 Agent 停了但子任務還在跑，算工作中；全部結束才做完，只算一本', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.subStart('a'), c.subStart('b')); w.go(MIN); w.send(c.stop()); w.go(5000);
  assert.equal(w.st(), 'working'); w.send(c.subStop('a')); assert.deepEqual([w.all()[0].subs.done, w.all()[0].subs.total], [1, 2]);
  w.send(c.subStop('b')); assert.equal(w.st(), 'done'); assert.equal(w.study.view().books, 1);
  w.go(3000); w.send(c.auto()); assert.equal(w.st(), 'working'); w.go(MIN); w.send(c.stop()); assert.equal(w.study.view().books, 1);
});
test('子任務結束事件沒到，10 分鐘後不再等；又有動靜就回到工作中', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.subStart('a')); w.go(MIN); w.send(c.stop()); w.go(8 * MIN); assert.equal(w.st(), 'working'); w.go(MIN + 2000); assert.equal(w.st(), 'done');
  w.send(c.pre('Read', 'r', 'a')); assert.equal(w.st(), 'working'); w.send(c.subStop('a')); assert.equal(w.st(), 'done');
});
test('沒有開始過的子任務結束會被忽略', () => {
  const w = world(), c = C(); w.send(c.subStop('ghost')); assert.equal(w.all().length, 0);
  w.send(c.prompt()); w.go(MIN); w.send(c.stop()); w.go(1000); w.send(c.subStop('ghost')); assert.equal(w.st(), 'done'); assert.equal(w.all()[0].subs, null);
});
test('子任務要求權限也算等我；主 Agent 停下後仍在等', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.subStart('a'), c.pre('Bash', 'p', 'a'), c.ask('Bash', 'a'), c.stop()); w.go(4000); assert.equal(w.st(), 'waiting');
  w.send(c.post('Bash', 'p', 'a')); assert.equal(w.st(), 'working');
});
test('停下後晚到的舊工具事件不會讓它變回工作中', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.pre('Bash', 'a')); w.go(MIN); w.send(c.stop()); w.t += 100; w.send(c.post('Bash', 'a')); assert.equal(w.st(), 'done');
  w.go(5000); w.send(c.pre('Bash', 'b')); assert.equal(w.st(), 'working');
});
test('10 分鐘沒動靜可能卡住，60 分鐘離開，有新事件就回來', () => {
  const w = world(), x = X(); w.send(x.prompt()); w.go(10 * MIN); assert.equal(w.st(), 'stuck'); w.go(50 * MIN); assert.equal(w.all().length, 0);
  w.send(x.post('Bash', 'k')); assert.equal(w.st(), 'working');
});
test('單一工具失敗不算出錯；StopFailure 才算', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.pre(), c.fail()); assert.equal(w.st(), 'working'); w.send(c.error()); assert.equal(w.st(), 'error');
});
test('背景工作通知不重設經過時間', () => {
  const w = world(), c = C(); w.send(c.prompt()); w.go(12 * MIN); w.send(c.auto()); assert.match(w.all()[0].text, /12 分/);
});
test('超過 2 個收進更多，等我的排最前面；同名加編號', () => {
  const w = world(), a = C('a', 'p'), b = C('b', 'p'), x = X(); w.send(a.prompt(), b.prompt(), x.prompt(), x.ask()); w.go(4000);
  const v = w.study.view(); assert.equal(v.shown[0].name, 'thesis'); assert.equal(v.shown[1].name, 'p 1'); assert.equal(v.more.length, 1); assert.equal(v.more[0].name, 'p 2');
  assert.equal(new Set(w.all().map((i) => i.color)).size, 3);
});
test('顏色跟著資料夾，重開後一樣', () => {
  const w = world(); w.send(C('a', 'one').prompt(), C('b', 'two').prompt()); const col = w.all()[1].color;
  const w2 = world(JSON.parse(JSON.stringify(w.study.save()))); w2.send(C('z', 'two').prompt()); assert.equal(w2.all()[0].color, col);
});
test('凌晨 4 點換日，清空成果但不影響正在工作的', () => {
  const w = world(), c = C(); w.t = new Date(2026, 11, 20, 23, 50).getTime(); w.study.tick(); w.send(c.prompt()); w.go(2 * MIN); w.send(c.stop()); assert.equal(w.study.view().books, 1);
  w.go(60 * MIN); assert.equal(w.study.view().books, 1); w.t = new Date(2026, 11, 21, 3, 59).getTime(); w.send(c.prompt()); w.go(2 * MIN); assert.equal(w.study.view().books, 0); assert.equal(w.st(), 'working');
});
test('隱藏資料夾今天不顯示', () => {
  const w = world(), c = C(); w.send(c.prompt()); w.study.hideFolder('proj'); assert.equal(w.all().length, 0); w.study.showAllFolders(); assert.equal(w.all().length, 1);
});
test('轉接器：濾掉 Codex 背景對話；資料夾名稱；不帶出內容', () => {
  assert.equal(translate('codex', { session_id: 'a', hook_event_name: 'Stop', transcript_path: null, cwd: 'C:\\a' }), null);
  assert.equal(folderOf('C:\\Users\\user\\桌面\\AI書房\\草圖', 'C:\\h\\projects\\C--Users-user----AI--\\a.jsonl'), 'AI書房');
  assert.equal(folderOf('C:\\r\\app\\.claude\\worktrees\\x1\\src'), 'app');
  assert.equal(folderOf('C:\\r\\app\\'), 'app');
  const e = translate('claude', { session_id: 'a', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'SECRET' }, cwd: 'C:\\SECRETDIR\\app', transcript_path: 'C:\\x\\y.jsonl' });
  assert.ok(!JSON.stringify(e).includes('SECRET'));
});
test('等越久動作越明顯；已查看時安靜，再變暖色時接上總等待時間', () => {
  const w = world(), c = C(), urge = () => w.all()[0].urge; w.send(c.prompt(), c.pre('Bash', 'a'), c.ask('Bash')); assert.equal(urge(), 0);
  w.go(4000); assert.equal(urge(), 1); w.go(5 * MIN); assert.equal(urge(), 2);
  w.go(7 * MIN); w.study.markSeen(w.all()[0].id); assert.equal(urge(), 0); w.go(4 * MIN); assert.equal(urge(), 0);
  w.go(MIN); assert.equal(urge(), 3); w.send(c.post('Bash', 'a')); assert.equal(urge(), 0);
});
test('書的種類：改檔案優先，再來跑指令；子任務算進來，被拒絕或失敗的不算', () => {
  const kind = (...evs) => { const w = world(), c = C(); w.send(c.prompt()); w.send(...evs.map((f) => f(c))); w.go(2 * MIN); w.send(c.stop()); return w.study.shelfBooks()[0].kind; };
  const did = (tool, id) => (c) => c.post(tool, id);
  assert.equal(kind(did('Read', 1)), 'search'); assert.equal(kind(did('Read', 1), did('Bash', 2)), 'run');
  assert.equal(kind(did('Bash', 1), did('Edit', 2), did('Read', 3)), 'edit'); assert.equal(kind(), 'other');
  const no = (name) => (c) => c.ev(name, { tool_name: 'Edit', tool_use_id: '9' });
  assert.equal(kind(did('Read', 1), no('PermissionDenied')), 'search'); assert.equal(kind(did('Read', 1), no('PostToolUseFailure')), 'search');
  assert.equal(kind((c) => c.ev('PostToolUse', { tool_name: 'Write', tool_use_id: '5', agent_id: 's1' }), (c) => c.subStop('s1')), 'edit');
});
test('新的一輪重新算種類；停下後才到的工具事件也算進那本書', () => {
  const w = world(), c = C(); w.send(c.prompt(), c.post('Edit', 1)); w.go(2 * MIN); w.send(c.stop());
  w.go(MIN); w.send(c.prompt()); w.go(2 * MIN); w.send(c.stop()); w.go(1000); w.send(c.post('Bash', 2));
  assert.deepEqual(w.study.shelfBooks().map((b) => b.kind), ['edit', 'run']);
});
test('存檔只有資料夾名稱、時間和狀態，沒有對話編號', () => {
  const w = world(), c = C('secret-id'); w.send(c.prompt('SECRET')); w.go(2 * MIN); w.send(c.stop()); w.go(31 * MIN);
  const s = JSON.stringify(w.study.save()); assert.ok(!s.includes('secret-id') && !s.includes('SECRET') && s.includes('proj'));
});
