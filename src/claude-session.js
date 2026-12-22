// hook 給的是 Claude Code 的對話編號，打開對話要用桌面版自己的編號（local_…）。
// 從桌面版的對話檔找出對照，只取編號，不讀標題和內容。
const fs = require('node:fs/promises'), path = require('node:path');
const known = new Map();

const list = async (d) => (await fs.readdir(d).catch(() => [])).map((n) => path.join(d, n));
async function files(env) {
  const roots = [...(await list(path.join(env.LOCALAPPDATA || '', 'Claude-Data'))), path.join(env.APPDATA || '', 'Claude')];
  const deeper = async (dirs) => (await Promise.all(dirs.map(list))).flat();
  const all = (await deeper(await deeper(await deeper(roots.map((d) => path.join(d, 'claude-code-sessions')))))).filter((f) => /^local_[\w-]+\.json$/.test(path.basename(f)));
  const aged = await Promise.all(all.map(async (f) => [f, (await fs.stat(f).catch(() => null))?.mtimeMs ?? 0]));
  return aged.sort((a, b) => b[1] - a[1]).map(([f]) => f);
}
async function claudeLink(sid, env = process.env) {
  const main = 'claude://code/main-window?source=desktop_action';
  if (!/^[0-9a-f-]{36}$/i.test(sid)) return main;
  if (!known.has(sid)) {
    for (const f of await files(env)) {
      const text = await fs.readFile(f, 'utf8').catch(() => '');
      if (new RegExp(`"cliSessionId"\\s*:\\s*"${sid}"`, 'i').test(text)) { known.set(sid, path.basename(f, '.json')); break; }
    }
  }
  return known.has(sid) ? `claude://code/continue?session=${known.get(sid)}&source=desktop_action` : main;
}
module.exports = { claudeLink };
