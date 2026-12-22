// 檢查、安裝、移除 hooks。改檔案前一律先備份，只動本程式自己的部分。
// 命令列：node src/hooks.js check|install|uninstall [claude|codex|all] [家目錄]
const fs = require('fs'), os = require('os'), path = require('path');
const { openJournal } = require('./journal');
const slash = (f) => f.replace(/\\/g, '/');
const EVENTS = {
  claude: ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest', 'PermissionDenied', 'Notification', 'SubagentStart', 'SubagentStop', 'Stop', 'StopFailure', 'Interrupt', 'SessionEnd'],
  codex: ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PermissionRequest', 'SubagentStart', 'SubagentStop', 'Stop', 'Interrupt', 'SessionEnd'],
};
const places = (home) => ({
  base: path.join(home, '.ai-study'), claude: path.join(home, '.claude', 'settings.json'), codex: path.join(home, '.codex', 'hooks.json'), codexToml: path.join(home, '.codex', 'config.toml'),
});
const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '') || '{}') : {});
const writeAtomic = (f, text) => { const t = f + '.ai-study-tmp'; fs.writeFileSync(t, text); fs.renameSync(t, f); };
const ours = (h) => JSON.stringify(h).includes('.ai-study/');
const snake = (s) => s.replace(/(?!^)[A-Z]/g, (c) => '_' + c).toLowerCase();
const records = (h) => ours(h) && JSON.stringify(h).includes('/record-hook.js');

// config.toml 裡屬於這份 hooks.json 的信任紀錄。同一個檔案可能有 C:\\ 和 C:/ 兩種寫法，都要收
function trustSection(line, p) {
  const m = /^\s*\[hooks\.state\.(['"])(.*):(\w+:\d+:\d+)\1\]/.exec(line);
  if (!m) return null;
  const same = (f) => slash(f).replace(/\/{2,}/g, '/').replace(/^\/\?\//, '').toLowerCase();
  return same(m[2]) === same(p.codex) ? m[3] : null;
}
function trustHashes(p) {
  const hashes = new Map();
  if (!fs.existsSync(p.codexToml)) return hashes;
  let key = null;
  for (const line of fs.readFileSync(p.codexToml, 'utf8').split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) key = trustSection(line, p);
    const hash = /^\s*trusted_hash\s*=\s*['"]([^'"]+)/.exec(line)?.[1];
    if (key && hash) hashes.set(key, [...(hashes.get(key) || []), hash]);
  }
  return hashes;
}
// 移除書房的 hooks 後，排在後面的別人會往前移。信任紀錄跟著改編號，別人才不用重新信任
function moveTrust(p, before) {
  if (!fs.existsSync(p.codexToml)) return;
  const moved = new Map();
  for (const [ev, groups] of Object.entries(before.hooks || {})) {
    if (!Array.isArray(groups)) continue;
    let g2 = 0;
    groups.forEach((g, i) => {
      let h2 = 0; const keep = (g.hooks || []).filter((h) => !ours(h));
      (g.hooks || []).forEach((h, k) => { if (!ours(h)) moved.set(`${snake(ev)}:${i}:${k}`, `${snake(ev)}:${g2}:${h2++}`); });
      if (keep.length || !g.hooks?.length) g2++;
    });
  }
  let skip = false;
  const text = fs.readFileSync(p.codexToml, 'utf8'), lines = text.split(/(?<=\n)/).flatMap((line) => {
    if (/^\s*\[/.test(line)) {
      const key = trustSection(line, p);
      skip = key !== null && !moved.has(key);
      if (key !== null && !skip) line = line.replace(new RegExp(`:${key}(['"]\\])`), `:${moved.get(key)}$1`);
    }
    return skip ? [] : [line];
  });
  const next = lines.join('');
  if (next !== text) writeAtomic(p.codexToml, next);
}

function trustKey(cfg, ev) {
  const groups = cfg.hooks?.[ev] || [];
  const group = groups.findIndex((g) => (g.hooks || []).some(records));
  return `${snake(ev)}:${group}:${groups[group]?.hooks.findIndex(records)}`;
}

function without(cfg) {
  for (const ev of Object.keys(cfg.hooks || {})) {
    if (!Array.isArray(cfg.hooks[ev])) continue;
    cfg.hooks[ev] = cfg.hooks[ev].map((g) => (g.hooks && g.hooks.some(ours) ? { ...g, hooks: g.hooks.filter((h) => !ours(h)) } : g)).filter((g) => !g.hooks || g.hooks.length);
    if (!cfg.hooks[ev].length) delete cfg.hooks[ev];
  }
  if (cfg.hooks && !Object.keys(cfg.hooks).length) delete cfg.hooks;
  return cfg;
}
function backup(p, files) {
  const dir = path.join(p.base, 'backup', new Date().toISOString().replace(/[:.]/g, '-'));
  for (const f of files) if (fs.existsSync(f)) { fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(f, path.join(dir, path.basename(path.dirname(f)) + '-' + path.basename(f))); }
  return dir;
}

const RECORDER = ['waits.js', 'adapters.js', 'journal.js', 'record-hook.js'];
// 程式更新後，把已安裝的紀錄程式換成同一版。不動 Claude 和 Codex 的設定，所以不必重新信任
function syncRecorder(home) {
  const { base } = places(home);
  if (!fs.existsSync(path.join(base, 'record-hook.js'))) return;
  for (const name of RECORDER) {
    const want = fs.readFileSync(path.join(__dirname, name), 'utf8'), f = path.join(base, name);
    if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== want) writeAtomic(f, want);
  }
  if (fs.existsSync(path.join(base, 'node.exe'))) syncRuntime(base);
  for (const old of ['token.header', 'codex.curl']) fs.rmSync(path.join(base, old), { force: true }); // 早期接收方式留下的
}

// 書房附帶的 Node.js：打包後在 resources/node，開發時放在 vendor。沒有就用電腦上裝的 node
function nodeSource() {
  const test = process.env.AISTUDY_NODE_SOURCE; // 測試時指定來源，空字串代表沒有附帶
  if (test !== undefined) return test && fs.existsSync(test) ? test : null;
  const spots = [process.resourcesPath && path.join(process.resourcesPath, 'node', 'node.exe'), path.join(__dirname, '..', 'vendor', 'node.exe')];
  return spots.find((f) => f && fs.existsSync(f)) || null;
}
// 複製到 ~/.ai-study，路徑固定，書房搬家或更新時 hooks 都不用改。正在執行的舊檔可以改名，不能覆蓋
function syncRuntime(base) {
  const source = nodeSource(), target = path.join(base, 'node.exe'), mark = path.join(base, 'node.version');
  if (!source) return;
  const { size, mtimeMs } = fs.statSync(source), want = `${size} ${Math.floor(mtimeMs)}`;
  if (!fs.existsSync(target) || !fs.existsSync(mark) || fs.readFileSync(mark, 'utf8') !== want) {
    fs.copyFileSync(source, target + '.new');
    if (fs.existsSync(target)) fs.renameSync(target, path.join(base, `node-old-${Date.now()}.exe`));
    fs.renameSync(target + '.new', target);
    fs.writeFileSync(mark, want);
  }
  for (const f of fs.readdirSync(base)) if (/^node-old-\d+\.exe$/.test(f)) try { fs.rmSync(path.join(base, f)); } catch { /* 還在執行，下次再刪 */ }
}
// 家目錄有空白時改用 Windows 的短路徑：指令加引號後，在 cmd 和 PowerShell 裡不一定都能跑
function plainHome(home) {
  if (!/[^\p{L}\p{N}\\/:._~-]/u.test(home)) return home;
  try {
    const f = require('koffi').load('kernel32.dll').func('uint32 __stdcall GetShortPathNameW(str16 l, void *s, uint32 n)'), buf = Buffer.alloc(2048);
    const short = buf.toString('utf16le', 0, f(home, buf, 1024) * 2);
    return short && !/\s/.test(short) ? short : home;
  } catch { return home; }
}
function hookFor(agent, ev, base) {
  // 等待狀態要在顯示核准提示前落地，以免序列反轉。命令只記錄狀態，沒有決策輸出。
  const sync = ev === 'PermissionRequest' || (agent === 'codex' && (ev === 'SessionEnd' || ev === 'Interrupt')), own = fs.existsSync(path.join(base, 'node.exe'));
  const recorder = slash(path.join(base, 'record-hook.js')), node = own ? slash(path.join(base, 'node.exe')) : 'node', quiet = '--disable-warning=ExperimentalWarning';
  let how = { command: node, args: [quiet, recorder, agent] };
  if (agent === 'codex') {
    const plain = slash(path.join(plainHome(path.dirname(base)), '.ai-study'));
    how = { command: own && !/\s/.test(plain) ? `${plain}/node.exe ${quiet} ${plain}/record-hook.js codex` : own ? `"${node}" ${quiet} "${recorder}" codex` : `node ${quiet} "${recorder}" codex` };
  }
  return { type: 'command', ...how, timeout: 2, ...(sync ? {} : { async: true }) };
}
// 已經有的就在原位換掉，不改變別的程式的順序
function putHook(cfg, ev, hook) {
  const groups = cfg.hooks[ev] = cfg.hooks[ev] || [];
  let done = false;
  for (const g of groups) if (g.hooks) g.hooks = g.hooks.flatMap((h) => (!ours(h) ? [h] : done ? [] : (done = true, [hook])));
  if (!done) groups.push({ hooks: [hook] });
  cfg.hooks[ev] = groups.filter((g) => !g.hooks || g.hooks.length);
}

function install(agent, home) {
  if (!Object.hasOwn(EVENTS, agent)) throw Error('不支援的 Agent');
  const p = places(home), cfg = readJson(p[agent]); // 讀不懂就丟錯，不覆蓋
  fs.mkdirSync(p.base, { recursive: true });
  const before = JSON.stringify(cfg.hooks);
  const dir = backup(p, agent === 'codex' ? [p.codex, p.codexToml] : [p.claude]);
  for (const name of RECORDER) {
    writeAtomic(path.join(p.base, name), fs.readFileSync(path.join(__dirname, name), 'utf8'));
  }
  openJournal(p.base).close();
  syncRuntime(p.base);
  cfg.hooks = cfg.hooks || {};
  for (const ev of EVENTS[agent]) putHook(cfg, ev, hookFor(agent, ev, p.base));
  fs.mkdirSync(path.dirname(p[agent]), { recursive: true });
  if (agent === 'codex' && before !== JSON.stringify(cfg.hooks)) {
    const previous = trustHashes(p);
    const oldHashes = Object.fromEntries(EVENTS.codex.map((ev) => {
      const key = trustKey(cfg, ev);
      return [key, previous.get(key) ?? null];
    }));
    writeAtomic(path.join(p.base, 'codex-prior-trust.json'), JSON.stringify(oldHashes));
  }
  writeAtomic(p[agent], JSON.stringify(cfg, null, 2) + '\n');
  return dir;
}
function uninstall(agent, home) {
  const p = places(home);
  if (!fs.existsSync(p[agent])) return null;
  const cfg = readJson(p[agent]), before = JSON.parse(JSON.stringify(cfg));
  if (!Object.values(cfg.hooks || {}).some((groups) => Array.isArray(groups) && groups.some((g) => (g.hooks || []).some(ours)))) return null;
  const dir = backup(p, agent === 'codex' ? [p.codex, p.codexToml] : [p.claude]);
  without(cfg);
  if (agent === 'claude' || Object.keys(cfg).length) writeAtomic(p[agent], JSON.stringify(cfg, null, 2) + '\n');
  else fs.rmSync(p.codex);
  if (agent === 'codex') moveTrust(p, before);
  return dir;
}
// Claude 的額度外掛：設定、外掛清單和快取裡屬於書房的部分
const PLUGIN = 'ai-study-usage@ai-study-local', MARKET = 'ai-study-local';
function removePlugin(home) {
  const p = places(home), dir = path.join(home, '.claude', 'plugins');
  const edits = [[p.claude, [['enabledPlugins', PLUGIN], ['extraKnownMarketplaces', MARKET]]], [path.join(dir, 'installed_plugins.json'), [['plugins', PLUGIN]]], [path.join(dir, 'known_marketplaces.json'), [[null, MARKET]]]];
  const todo = edits.flatMap(([f, keys]) => {
    const cfg = readJson(f); let changed = false;
    for (const [parent, key] of keys) {
      const o = parent ? cfg[parent] : cfg;
      if (!o || !Object.hasOwn(o, key)) continue;
      delete o[key]; changed = true;
      if (parent && parent !== 'plugins' && !Object.keys(o).length) delete cfg[parent];
    }
    return changed ? [[f, cfg]] : [];
  });
  if (todo.length) backup(p, todo.map(([f]) => f));
  for (const [f, cfg] of todo) writeAtomic(f, JSON.stringify(cfg, null, 2) + '\n');
  fs.rmSync(path.join(dir, 'cache', MARKET), { recursive: true, force: true });
}
// 整個解除安裝。哪一步失敗就記下來，其他照做；還有人在用紀錄程式時就先不刪它
function removeAll(home, { purge = false } = {}) {
  const { base } = places(home), problems = [];
  for (const [name, run] of [['Claude 的掛鉤', () => uninstall('claude', home)], ['Codex 的掛鉤', () => uninstall('codex', home)], ['Claude 的額度外掛', () => removePlugin(home)]]) {
    try { run(); } catch (e) { problems.push(`${name}：${e.message}`); }
  }
  const drop = (f) => {
    try { fs.rmSync(f, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); return; } catch (e) {
      // 剛好有掛鉤在執行的 node.exe 刪不掉，但可以搬到暫存資料夾
      try { fs.renameSync(f, path.join(os.tmpdir(), `ai-study-old-${Date.now()}-${path.basename(f)}`)); } catch { problems.push(`${path.basename(f)}：${e.message}`); }
    }
  };
  if (!problems.length && fs.existsSync(base)) {
    // 事件紀錄平常靠書房每天清，書房不在了就不留
    for (const f of fs.readdirSync(base)) if (f !== 'data' && f !== 'backup') drop(path.join(base, f));
    if (purge) drop(path.join(base, 'data'));
    if (!fs.readdirSync(base).length) drop(base);
  }
  return problems;
}
// 回傳有問題的項目；沒裝那個 App 就不檢查
// 有附帶 Node.js 時，掛鉤要真的用它；指令寫了它，檔案就要在
function runs(cfg, base) {
  const exists = fs.existsSync(path.join(base, 'node.exe')), uses = JSON.stringify(cfg.hooks).includes('.ai-study/node.exe');
  return uses ? exists : !nodeSource();
}
// 書房的每個掛鉤在 Codex 設定頁的哪一類、第幾個，信任了沒。順序和名稱照 Codex 的畫面
const CODEX_NAMES = { PreToolUse: '工具使用前', PermissionRequest: '權限請求', PostToolUse: 'PostToolUse', SessionStart: 'SessionStart', SessionEnd: '工作階段結束', UserPromptSubmit: '提交使用者提示', SubagentStart: '子智慧體啟動', SubagentStop: '子代理停止', Stop: '停止', Interrupt: '中斷' };
function trustSpots(p, cfg) {
  const hashes = trustHashes(p), previous = readJson(path.join(p.base, 'codex-prior-trust.json'));
  return Object.entries(CODEX_NAMES).map(([ev, name]) => {
    const key = trustKey(cfg, ev), old = [].concat(previous[key] ?? []), all = (cfg.hooks?.[ev] || []).flatMap((g) => g.hooks || []);
    return { name, number: all.findIndex(records) + 1, count: all.length, done: (hashes.get(key) || []).some((h) => !old.includes(h)) };
  });
}
// 給設定引導看的：兩邊各是什麼狀況。none 沒裝、missing 還沒接、untrusted 等信任、blocked 要先手動處理、ok 接好了
function status(home) {
  const p = places(home), problems = check(home);
  return Object.fromEntries(['claude', 'codex'].map((agent) => {
    const file = p[agent], problem = problems.find((x) => x.agent === agent);
    if (!fs.existsSync(path.dirname(file))) return [agent, { state: 'none', file }];
    const state = !problem ? 'ok' : problem.fix ? 'missing' : problem.waitTrust ? 'untrusted' : 'blocked';
    return [agent, { state, file, ...(state === 'blocked' ? { title: problem.title, detail: problem.detail } : {}), ...(agent === 'codex' && (state === 'ok' || state === 'untrusted') ? { spots: trustSpots(p, readJson(file)) } : {}) }];
  }));
}
function check(home) {
  const p = places(home), out = [];
  for (const agent of ['claude', 'codex']) {
    const name = agent === 'claude' ? 'Claude' : 'Codex';
    if (!fs.existsSync(path.dirname(p[agent]))) continue;
    let cfg;
    try { cfg = readJson(p[agent]); } catch { out.push({ agent, title: `${name} 的設定檔讀不懂`, detail: `${p[agent]} 的格式有誤。請先修好它，程式不會覆蓋。` }); continue; }
    if (cfg.disableAllHooks) { out.push({ agent, title: `${name} 的 hooks 被關閉了`, detail: `${p[agent]} 裡的 disableAllHooks 是開啟的。` }); continue; }
    if (EVENTS[agent].some((ev) => !(cfg.hooks?.[ev] || []).some((g) => (g.hooks || []).some(ours)))) {
      out.push({ agent, fix: agent, title: `${name} 還沒接上書房`, detail: `按「修復」會備份並修改 ${p[agent]}。${agent === 'codex' ? '之後要到 Codex 的「設定 > 掛鉤」按信任。' : ''}` });
      continue;
    }
    if (EVENTS[agent].some((ev) => !(cfg.hooks?.[ev] || []).some((g) => (g.hooks || []).some(records)))
        || !RECORDER.every((name) => fs.existsSync(path.join(p.base, name))) || !runs(cfg, p.base)) {
      out.push({ agent, fix: agent, title: `${name} 的掛鉤可以更新`, detail: `更新後，書房晚開也能補回工作和等待中的對話。${agent === 'codex' ? ' 更新後請到 Codex 重新信任掛鉤。' : ''}` });
      continue;
    }
    if (agent === 'codex') {
      if (trustSpots(p, cfg).some((spot) => !spot.done)) {
        out.push({ agent, waitTrust: true, title: 'Codex 的掛鉤還沒信任', detail: '請到 Codex 的「設定 > 掛鉤」信任新版掛鉤。' });
      }
    }
  }
  return out;
}
module.exports = { places, syncRecorder, install, uninstall, removeAll, check, status };

if (require.main === module) {
  const [, , cmd, who = 'all', home = os.homedir()] = process.argv, list = who === 'all' ? ['claude', 'codex'] : [who];
  if (cmd === 'check') console.log(check(home).length ? check(home) : '沒有問題');
  else if (cmd === 'install' || cmd === 'uninstall') for (const a of list) console.log(`${a} ${cmd} 完成，備份：${(cmd === 'install' ? install : uninstall)(a, home) || '不需要'}`);
  else { console.error('用法：node src/hooks.js check|install|uninstall [claude|codex|all] [家目錄]'); process.exit(1); }
}
