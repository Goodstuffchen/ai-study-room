const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { findClaude, installed, installQuota } = require('../src/quota-plugin');
const temp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-plugin-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const put = (f, age = 0) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, ''); const s = Date.now() / 1000 - age; fs.utimesSync(f, s, s); return f; };

test('找 Claude 的指令：用最新一版，不把桌面程式當成指令', (t) => {
  const d = temp(t), env = { LOCALAPPDATA: path.join(d, 'l'), USERPROFILE: path.join(d, 'u'), Path: `${path.join(d, 'WindowsApps')};${path.join(d, 'bin')}` };
  assert.equal(findClaude(env), null);
  put(path.join(d, 'WindowsApps', 'claude.exe')); assert.equal(findClaude(env), null);
  const bin = put(path.join(d, 'bin', 'claude.exe')); assert.equal(findClaude(env), bin);
  put(path.join(d, 'l', 'Claude-Data', 'x', 'claude-code', '2.1.9', 'aa', 'claude.exe'), 900); const now = put(path.join(d, 'l', 'Claude-Data', 'x', 'claude-code', '2.1.10', 'bb', 'claude.exe'));
  assert.equal(findClaude(env), now);
});
test('已經裝好就不再動；找不到指令時說清楚', async (t) => {
  const d = temp(t); await assert.rejects(installQuota(d, d, { claude: null }), /找不到 Claude Code/);
  put(path.join(d, '.claude', 'plugins', 'x')); fs.writeFileSync(path.join(d, '.claude', 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: { 'ai-study-usage@ai-study-local': [] } }));
  assert.equal(installed(d), true); await installQuota(d, path.join(d, '沒有'), { claude: null });
});
