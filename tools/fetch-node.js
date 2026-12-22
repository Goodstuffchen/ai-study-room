// 下載要附在安裝檔裡的官方 Node.js，核對檢查碼後放進 vendor/。換版本時三個值要一起改，
// 檢查碼取自 https://nodejs.org/dist/<版本>/SHASUMS256.txt。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const VERSION = 'v24.19.0';
const FILES = [
  ['node.exe', `https://nodejs.org/dist/${VERSION}/win-x64/node.exe`, '3602f2bb1a10f2cbab4c36886218a33c1ab3db87290e73b033c46c77147d0237'],
  ['LICENSE', `https://raw.githubusercontent.com/nodejs/node/${VERSION}/LICENSE`, '148eacf7863ef4329224a29398623077200a27194aa075569faf4a0a85566ca5'],
];
const dir = path.join(__dirname, '..', 'vendor'), sum = (b) => crypto.createHash('sha256').update(b).digest('hex');
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, url, want] of FILES) {
    const file = path.join(dir, name);
    if (fs.existsSync(file) && sum(fs.readFileSync(file)) === want) { console.log(`${name} 已經是正確的版本`); continue; }
    const r = await fetch(url);
    if (!r.ok) throw Error(`下載 ${name} 失敗：${r.status}`);
    const body = Buffer.from(await r.arrayBuffer());
    if (sum(body) !== want) throw Error(`${name} 的檢查碼不對，沒有存檔`);
    fs.writeFileSync(file, body); console.log(`${name} 下載完成，檢查碼正確`);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
