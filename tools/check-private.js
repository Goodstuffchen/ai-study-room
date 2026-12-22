// 提交和上傳前檢查有沒有私人內容。用法：node tools/check-private.js [--staged | --history]
// 自己的名字、帳號等字樣放在 .private-words（不進版本紀錄），一行一個規則運算式。
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 256 * 1024 * 1024 });
const text = (...a) => git('-c', 'core.quotepath=false', ...a).toString('utf8');
const mode = process.argv[2] || '--all';

// 只有這些可以公開；多出來的最上層項目要先想清楚再加進來
const PUBLIC = new Set(['.gitattributes', '.githooks', '.github', '.gitignore', 'CHANGELOG.md', 'CONTRIBUTING.md', 'LICENSE', 'README.md', 'SECURITY.md',
  'assets', 'build', 'claude-usage-plugin', 'docs', 'electron-builder.yml', 'package-lock.json', 'package.json', 'src', 'test', 'tools']);
const RULES = [
  ['電子信箱', /[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com|example\.(?:com|org))[a-z0-9-]+\.(?:com|org|net|edu|tw|io|me)\b/i],
  ['Windows 使用者路徑', /[A-Za-z]:[\\/]{1,4}Users[\\/]{1,4}(?!user\b|x\b|Public\b|John Smith\b|王小明|<)[^\\/\s'"`<>|]+/i],
  ['金鑰', /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{20,}|\bsk-[\w-]{20,}|\bAKIA[0-9A-Z]{16}\b/],
];
const words = path.join(root, '.private-words');
if (fs.existsSync(words)) for (const w of fs.readFileSync(words, 'utf8').split(/\r?\n/).filter(Boolean)) RULES.push(['私人字樣', new RegExp(w, 'i')]);

const problems = [];
function scan(name, body) {
  if (!PUBLIC.has(name.split('/')[0])) problems.push(`${name}：不在公開清單裡`);
  for (const [what, re] of RULES) if (re.test(name)) problems.push(`${name}：檔名有${what}`);
  if (body.includes(0) || name === 'package-lock.json') return; // 圖檔；套件清單由 npm 產生
  body.toString('utf8').split('\n').forEach((line, i) => { for (const [what, re] of RULES) if (re.test(line)) problems.push(`${name}:${i + 1}：${what}`); });
}
if (mode === '--history') {
  for (const row of text('log', '--all', '--format=%h%x09%ae%x09%ce').split('\n').filter(Boolean)) {
    const [id, ...mails] = row.split('\t');
    for (const m of mails) if (!/@users\.noreply\.github\.com$|^noreply@github\.com$/.test(m)) problems.push(`版本 ${id}：作者信箱不是 GitHub 的隱藏信箱`);
  }
  text('log', '--all', '--format=%B').split('\n').forEach((line) => { for (const [what, re] of RULES) if (re.test(line)) problems.push(`版本說明：${what}`); });
  for (const row of text('rev-list', '--objects', '--all').split('\n').filter((r) => r.includes(' '))) {
    const cut = row.indexOf(' '), id = row.slice(0, cut);
    if (text('cat-file', '-t', id).trim() === 'blob') scan(row.slice(cut + 1), git('cat-file', 'blob', id));
  }
} else {
  const names = text(...(mode === '--staged' ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'] : ['ls-files', '-z'])).split('\0').filter(Boolean);
  for (const n of names) scan(n, git('show', ':' + n));
  if (mode === '--staged') {
    const mail = text('var', 'GIT_AUTHOR_IDENT').match(/<([^>]*)>/)[1];
    if (!mail.endsWith('@users.noreply.github.com')) problems.push('作者信箱不是 GitHub 的隱藏信箱，請先設定 git config user.email');
  }
}
if (problems.length) { console.error('發現不該公開的內容：\n- ' + [...new Set(problems)].join('\n- ')); process.exit(1); }
console.log('沒有發現私人內容');
