const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { claudeLink } = require('../src/claude-session');
const { duration } = require('../src/words');
const id = (n) => `0190a1b2-c3d4-4abc-8def-0123456789a${n}`;

test('找到對應的 Claude 對話就直接打開，找不到就叫出視窗', async (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-claude-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const env = { LOCALAPPDATA: path.join(d, 'l'), APPDATA: path.join(d, 'r') }, main = 'claude://code/main-window?source=desktop_action';
  assert.equal(await claudeLink(id(1), env), main);
  const put = (root, name, body) => { const dir = path.join(root, 'claude-code-sessions', 'a', 'b'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), body); };
  put(path.join(env.LOCALAPPDATA, 'Claude-Data', 'claude_x'), 'local_one.json', JSON.stringify({ title: '秘密', cliSessionId: id(1) }));
  put(path.join(env.LOCALAPPDATA, 'Claude-Data', 'claude_x'), 'local_bad.json', '{壞掉'); put(path.join(env.LOCALAPPDATA, 'Claude-Data', 'claude_x'), 'other.json', JSON.stringify({ cliSessionId: id(3) }));
  put(path.join(env.APPDATA, 'Claude'), 'local_two.json', JSON.stringify({ lastAssistantCliSessionId: id(1), cliSessionId: id(2) }, null, 2));
  assert.equal(await claudeLink(id(1), env), 'claude://code/continue?session=local_one&source=desktop_action');
  assert.equal(await claudeLink(id(2), env), 'claude://code/continue?session=local_two&source=desktop_action');
  for (const x of [id(3), 'x', '../..', '.*']) assert.equal(await claudeLink(x, env), main);
});
test('時間寫法', () => {
  const M = 60e3; assert.deepEqual([0, 59 * M, 60 * M, 90 * M, 24 * 60 * M, 1666 * M].map(duration), ['0 分', '59 分', '1 小時', '1 小時 30 分', '1 天', '1 天 3 小時']);
});
