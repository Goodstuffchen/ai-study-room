// 安裝 Claude 的額度外掛。用 Claude 自己的指令安裝，不直接改它的設定檔；不呼叫模型，不耗額度。
const fs = require('fs'), os = require('os'), path = require('path');
const { execFile } = require('child_process');
const MARKET = 'ai-study-local', PLUGIN = 'ai-study-usage@' + MARKET;

const list = (d) => { try { return fs.readdirSync(d).map((n) => path.join(d, n)); } catch { return []; } };
// 桌面版把 Claude Code 放在自己的資料夾裡，可能有好幾版，用最新的
function findClaude(env = process.env) {
  const found = list(path.join(env.LOCALAPPDATA || '', 'Claude-Data')).flatMap((d) => list(path.join(d, 'claude-code'))).flatMap(list).map((d) => path.join(d, 'claude.exe'));
  const single = [path.join(env.USERPROFILE || os.homedir(), '.local', 'bin', 'claude.exe'), ...String(env.Path || env.PATH || '').split(';').filter(Boolean).map((d) => path.join(d, 'claude.exe'))];
  const age = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return -1; } };
  // WindowsApps 裡的 claude.exe 是桌面程式本身，不是指令
  return [...found.sort((a, b) => age(b) - age(a)), ...single].find((f) => age(f) >= 0 && !/[\\/]WindowsApps[\\/]/i.test(f)) || null;
}
function installed(home) {
  try { return Object.hasOwn(JSON.parse(fs.readFileSync(path.join(home, '.claude', 'plugins', 'installed_plugins.json'), 'utf8')).plugins, PLUGIN); } catch { return false; }
}
// source：安裝檔裡的外掛。先複製到 ~/.ai-study，書房搬家或更新時 Claude 才找得到
async function installQuota(home, source, { claude = findClaude(), env = process.env } = {}) {
  if (installed(home)) return;
  if (!claude) throw Error('找不到 Claude Code 的指令。請先打開 Claude 用過一次，再試一次。');
  const local = path.join(home, '.ai-study', 'quota-plugin');
  fs.cpSync(source, local, { recursive: true, force: true });
  const clean = { ...env }; delete clean.ELECTRON_RUN_AS_NODE;
  const run = (...args) => new Promise((resolve, reject) => {
    const child = execFile(claude, args, { env: clean, windowsHide: true, timeout: 60e3 }, (e, out, err) => (e ? reject(Error((err || out || e.message).trim().split('\n').at(-1))) : resolve()));
    child.stdin.end();
  });
  await run('plugin', 'marketplace', 'add', local);
  await run('plugin', 'install', PLUGIN);
  if (!installed(home)) throw Error('Claude 沒有完成安裝，請再試一次。');
}
module.exports = { findClaude, installed, installQuota };
