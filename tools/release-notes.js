// 從 CHANGELOG.md 取出某一版的內容，給發佈頁用。用法：node tools/release-notes.js 0.9.4
const fs = require('fs'), path = require('path');
const log = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n'), version = process.argv[2];
const part = log.split(/^## /m).find((s) => s.startsWith(`[${version}]`));
if (!part) { console.error(`CHANGELOG.md 沒有 ${version} 的內容`); process.exit(1); }
console.log(`${part.split('\n').slice(1).join('\n').replace(/^\[[^\]]+\]: .*$/gm, '').trim()}

---
**安裝**：下載 \`AI-Study-Room-Setup-${version}.exe\` 後點兩下。安裝檔沒有購買程式簽章，Windows 會跳出「已保護您的電腦」，按「其他資訊」→「仍要執行」。

**核對檔案**：在 PowerShell 執行 \`Get-FileHash .\\AI-Study-Room-Setup-${version}.exe\`，結果要和 \`SHA256SUMS.txt\` 一樣。`);
