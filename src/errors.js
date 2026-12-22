// 錯誤紀錄：只留在本機，給使用者自己複製。路徑只留檔名，對話編號遮掉，最多 64 KB、7 天。
const fs = require('fs'), path = require('path');
const FILE = 'errors.log', MAX = 64 * 1024, KEEP = 7 * 864e5;

const scrub = (text) => String(text)
  .replace(/(?:file:\/{2,3})?(?:\\\\\?\\)?[A-Za-z]:[\\/][^\r\n'"`<>|:*?]*/g, (p) => { // 路徑裡可能有空白；行號前的冒號不吃掉
    const cut = p.trimEnd(); return path.win32.basename(cut.replace(/[)\s]+$/, '')) + (/[)\s]*$/.exec(cut)[0] || '');
  })
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '…');

let last = '', repeat = 0;
function logError(dir, error) {
  try {
    const text = scrub(error?.stack || error?.message || error).split('\n').slice(0, 6).join('\n    ');
    if (text === last && ++repeat < 100) return; // 同一個錯誤每秒重複時不洗版
    last = text; repeat = 0;
    const f = path.join(dir, FILE), line = `${new Date().toISOString()} ${text}\n`;
    let old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    const first = Date.parse(old.slice(0, 24));
    if (old.length + line.length > MAX || Date.now() - first > KEEP) {
      const recent = old.split(/\n(?=\d{4}-)/).filter((x) => Date.now() - Date.parse(x.slice(0, 24)) < KEEP).join('\n');
      old = recent.slice(-MAX / 2).replace(/^[^\n]*\n/, (x) => (recent.length > MAX / 2 ? '' : x));
      fs.writeFileSync(f, old + (old && !old.endsWith('\n') ? '\n' : '') + line);
    } else fs.appendFileSync(f, line);
  } catch { /* 記錄失敗就算了，不能再引發錯誤 */ }
}
function readErrors(dir, lines = 40) {
  try { return fs.readFileSync(path.join(dir, FILE), 'utf8').trimEnd().split('\n').slice(-lines).join('\n'); } catch { return ''; }
}
module.exports = { logError, readErrors, scrub };
