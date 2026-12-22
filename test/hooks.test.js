const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const H = require('../src/hooks');
process.env.AISTUDY_NODE_SOURCE = ''; // 預設當作沒有附帶 Node.js，不受這台電腦影響
test('hooks：安裝、檢查、移除都在副本上，保留別人的設定', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-')), p = H.places(home);
  assert.deepEqual(H.check(home), []); // 兩個 App 都沒裝就不吵
  fs.mkdirSync(path.join(home, '.claude')); fs.mkdirSync(path.join(home, '.codex'));
  const mine = { theme: 'x', hooks: { Stop: [{ matcher: 'a', hooks: [{ type: 'command', command: 'other' }] }] } };
  fs.writeFileSync(p.claude, '\uFEFF' + JSON.stringify(mine));
  const toml = 'model = "a"\n\n[projects.x]\ntrust = 1\n'; fs.writeFileSync(p.codexToml, toml);
  assert.deepEqual(H.check(home).map((x) => x.fix), ['claude', 'codex']);
  const dir = H.install('claude', home); H.install('codex', home); H.install('claude', home);
  assert.ok(fs.existsSync(path.join(dir, '.claude-settings.json')));
  const c = JSON.parse(fs.readFileSync(p.claude, 'utf8')); assert.equal(c.hooks.Stop.length, 2); assert.equal(c.theme, 'x');
  assert.match(H.check(home)[0].title, /信任/);
  const ev = ['session_start', 'user_prompt_submit', 'pre_tool_use', 'post_tool_use', 'permission_request', 'subagent_start', 'subagent_stop', 'stop', 'interrupt', 'session_end'];
  fs.writeFileSync(p.codexToml, toml + ev.map((e) => `\n[hooks.state.'${p.codex}:${e}:0:0']\ntrusted_hash = "z"\n`).join('') + '\n[tail]\nb = 2\n');
  assert.deepEqual(H.check(home), []);
  H.uninstall('claude', home); H.uninstall('codex', home);
  assert.deepEqual(JSON.parse(fs.readFileSync(p.claude, 'utf8')), mine); assert.ok(!fs.existsSync(p.codex));
  const t = fs.readFileSync(p.codexToml, 'utf8'); assert.ok(!t.includes('hooks.state') && t.includes('[tail]\nb = 2') && t.startsWith(toml));
  fs.writeFileSync(p.claude, '{bad'); assert.throws(() => H.install('claude', home)); assert.equal(fs.readFileSync(p.claude, 'utf8'), '{bad');
  fs.rmSync(home, { recursive: true });
});

test('hooks：Codex 信任紀錄有兩種路徑寫法時，任一種是新的就算已信任', (t) => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), hooks = require('../src/hooks');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-trust-')), p = hooks.places(home);
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const names = ['session_start', 'user_prompt_submit', 'pre_tool_use', 'post_tool_use', 'permission_request', 'subagent_start', 'subagent_stop', 'stop', 'interrupt', 'session_end'];
  const toml = (a, b) => names.map((n) => `[hooks.state.'${p.codex}:${n}:0:0']\ntrusted_hash = "sha256:${a}"\n[hooks.state.'${p.codex.replaceAll('\\', '/')}:${n}:0:0']\ntrusted_hash = "sha256:${b}"\n`).join('');
  fs.mkdirSync(path.dirname(p.codex), { recursive: true }); fs.writeFileSync(p.codexToml, toml('old', 'old')); hooks.install('codex', home);
  assert.match(hooks.check(home)[0].title, /還沒信任/);
  fs.writeFileSync(p.codexToml, toml('new', 'old')); assert.deepEqual(hooks.check(home), []);
  fs.writeFileSync(p.codexToml, toml('old', 'new')); assert.deepEqual(hooks.check(home), []);
});

const { spawnSync } = require('node:child_process');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
function fakeHome(t, name = 'home') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-stage5-')), home = path.join(root, name), p = H.places(home);
  t.after(() => { process.env.AISTUDY_NODE_SOURCE = ''; fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); });
  fs.mkdirSync(path.join(home, '.claude', 'plugins'), { recursive: true }); fs.mkdirSync(path.join(home, '.codex'));
  return { root, home, p };
}
const other = (n) => ({ hooks: [{ type: 'command', command: `other-${n}` }] });

test('重裝在原位更換；移除後別人的順序和信任紀錄都對得上', (t) => {
  const { home, p } = fakeHome(t); fs.writeFileSync(p.codex, JSON.stringify({ hooks: { Stop: [other('a')] } }));
  H.install('codex', home); const cfg = read(p.codex); cfg.hooks.Stop.push(other('b'), other('c')); cfg.hooks.PreToolUse.push(other('d')); fs.writeFileSync(p.codex, JSON.stringify(cfg));
  H.install('codex', home); assert.deepEqual(read(p.codex).hooks.Stop.map((g) => g.hooks[0].command.slice(0, 7)), ['other-a', 'node --', 'other-b', 'other-c']);
  const s = (k, v, f = p.codex) => `[hooks.state.'${f}:${k}']\ntrusted_hash = "${v}"\n`, dq = `[hooks.state."${p.codex.replaceAll('\\', '\\\\')}:stop:3:0"]\ntrusted_hash = "c2"\n`;
  const project = s('stop:1:0', 'project', 'D:\\work\\.codex\\hooks.json');
  fs.writeFileSync(p.codexToml, 'model = "m"\n' + s('stop:0:0', 'a') + s('stop:1:0', 'ours') + s('stop:2:0', 'b') + s('stop:3:0', 'c') + dq + s('stop:9:0', 'stale') + s('pre_tool_use:0:0', 'ours') + s('pre_tool_use:1:0', 'd') + project + '[tail]\nx = 1\n');
  assert.ok(H.uninstall('codex', home));
  assert.equal(fs.readFileSync(p.codexToml, 'utf8'), 'model = "m"\n' + s('stop:0:0', 'a') + s('stop:1:0', 'b') + s('stop:2:0', 'c') + dq.replace(':3:0', ':2:0') + s('pre_tool_use:0:0', 'd') + project + '[tail]\nx = 1\n');
  assert.deepEqual(read(p.codex).hooks, { Stop: [other('a'), other('b'), other('c')], PreToolUse: [other('d')] });
  const now = fs.readFileSync(p.codexToml, 'utf8'); assert.equal(H.uninstall('codex', home), null); assert.equal(fs.readFileSync(p.codexToml, 'utf8'), now); // 再按一次不會壞
});

test('附帶的 Node.js：複製過去、指令固定、正在執行時也能換新版', (t) => {
  const { root, home, p } = fakeHome(t), source = path.join(root, 'node.exe'), target = path.join(p.base, 'node.exe');
  H.install('claude', home); H.install('codex', home); assert.equal(read(p.claude).hooks.Stop[0].hooks[0].command, 'node');
  fs.copyFileSync(process.execPath, source); process.env.AISTUDY_NODE_SOURCE = source;
  assert.deepEqual(H.check(home).map((x) => x.title), ['Claude 的掛鉤可以更新', 'Codex 的掛鉤可以更新']);
  H.install('claude', home); H.install('codex', home); assert.equal(H.check(home).length, 1); // 只剩等 Codex 信任
  const before = fs.readFileSync(p.codex, 'utf8'); assert.ok(!before.includes('\\"'));
  const busy = require('node:child_process').spawn(target, ['-e', 'setTimeout(() => {}, 20000)']); t.after(() => busy.kill());
  fs.utimesSync(source, 1, 1); H.syncRecorder(home); assert.equal(fs.readFileSync(path.join(p.base, 'node.version'), 'utf8').split(' ')[1], '1000');
  H.install('codex', home); assert.equal(fs.readFileSync(p.codex, 'utf8'), before);
  fs.renameSync(target, target + '.x'); assert.equal(H.check(home).length, 2); fs.renameSync(target + '.x', target);
  const again = require('node:child_process').spawn(target, ['-e', 'setTimeout(() => {}, 20000)']); assert.deepEqual(H.removeAll(home, { purge: true }), []); again.kill(); busy.kill();
  assert.deepEqual(fs.readdirSync(p.base), ['backup']);
});

for (const name of ['plain', '王小明', 'John Smith']) {
  test(`指令在 cmd、PowerShell 和直接執行時都寫得進紀錄：${name}`, (t) => {
    const { root, home, p } = fakeHome(t, name), source = path.join(root, 'node.exe'); fs.copyFileSync(process.execPath, source); process.env.AISTUDY_NODE_SOURCE = source;
    H.install('claude', home); H.install('codex', home);
    const codex = read(p.codex).hooks.Stop[0].hooks[0].command, claude = read(p.claude).hooks.Stop[0].hooks[0];
    const input = JSON.stringify({ session_id: 's', hook_event_name: 'UserPromptSubmit', cwd: 'C:\\x', transcript_path: 'C:\\x\\y.jsonl' }), env = { ...process.env, Path: process.env.SystemRoot + '\\System32', PATH: undefined }; // 找不到電腦上的 node
    const runs = [spawnSync('cmd.exe', ['/C', codex], { input, env }), spawnSync('cmd.exe', ['/d', '/s', '/c', `"${codex}"`], { input, env, windowsVerbatimArguments: true }),
      spawnSync(process.env.SystemRoot + '\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', ['-NoProfile', '-Command', codex], { input, env }), spawnSync(claude.command, claude.args, { input, env })];
    assert.deepEqual(runs.map((r) => [r.status, String(r.stdout), String(r.stderr)]), runs.map(() => [0, '', '']));
    const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(path.join(p.base, 'task-events.sqlite')); assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, 4); db.close();
  });
}

test('整個解除安裝：設定還原、外掛清掉、紀錄預設保留，勾了才刪', (t) => {
  const { home, p } = fakeHome(t), dir = path.join(home, '.claude', 'plugins'), mine = { theme: 'x', enabledPlugins: { 'other@m': true } };
  const setup = () => {
    fs.writeFileSync(p.claude, JSON.stringify({ ...mine, enabledPlugins: { ...mine.enabledPlugins, 'ai-study-usage@ai-study-local': true }, extraKnownMarketplaces: { 'ai-study-local': {} } }));
    fs.writeFileSync(path.join(dir, 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'other@m': [], 'ai-study-usage@ai-study-local': [] } }));
    fs.writeFileSync(path.join(dir, 'known_marketplaces.json'), JSON.stringify({ m: {}, 'ai-study-local': {} })); fs.mkdirSync(path.join(dir, 'cache', 'ai-study-local', 'x'), { recursive: true });
    H.install('claude', home); H.install('codex', home); fs.mkdirSync(path.join(p.base, 'data'), { recursive: true }); fs.writeFileSync(path.join(p.base, 'data', 'config.json'), '{}');
  };
  setup(); assert.deepEqual(H.removeAll(home), []);
  assert.deepEqual(read(p.claude), mine); assert.ok(!fs.existsSync(p.codex)); assert.deepEqual(read(path.join(dir, 'installed_plugins.json')), { version: 2, plugins: { 'other@m': [] } });
  assert.deepEqual(read(path.join(dir, 'known_marketplaces.json')), { m: {} }); assert.ok(!fs.existsSync(path.join(dir, 'cache', 'ai-study-local')));
  assert.deepEqual(fs.readdirSync(p.base).sort(), ['backup', 'data']);
  setup(); assert.deepEqual(H.removeAll(home, { purge: true }), []); assert.deepEqual(fs.readdirSync(p.base), ['backup']);
});

test('設定檔壞掉時不覆蓋，也先不刪紀錄程式，免得掛鉤找不到檔案', (t) => {
  const { home, p } = fakeHome(t); H.install('claude', home); H.install('codex', home); fs.writeFileSync(p.claude, '{bad');
  const problems = H.removeAll(home, { purge: true }); assert.ok(problems.length && problems[0].startsWith('Claude'));
  assert.equal(fs.readFileSync(p.claude, 'utf8'), '{bad'); assert.ok(!fs.existsSync(p.codex)); assert.ok(fs.existsSync(path.join(p.base, 'record-hook.js')));
});
