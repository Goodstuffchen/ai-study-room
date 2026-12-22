// 還原 Claude 和 Codex 的設定、取消登入時啟動。加 --purge 才連書房的紀錄和設定一起刪。
const { app, dialog } = require('electron');
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const { removeAll } = require('./hooks'), { loginEntry } = require('./login');

const home = process.env.AISTUDY_HOME, temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-uninstall-'));
app.setPath('userData', temp);
app.disableHardwareAcceleration();
app.whenReady().then(() => {
  const problems = removeAll(home || os.homedir(), { purge: process.argv.includes('--purge') });
  if (!home) {
    try { app.setLoginItemSettings({ ...loginEntry(), openAtLogin: false }); } catch (e) { problems.push(`登入時啟動：${e.message}`); }
    try { execFileSync('reg', ['delete', 'HKCU\\Software\\Classes\\AppUserModelId\\AIStudy.Library', '/f'], { windowsHide: true, stdio: 'ignore' }); } catch { /* 沒寫過就沒有 */ }
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    if (!home) dialog.showErrorBox('AI 書房沒有完全移除', `下面這些要手動處理，其他都已還原：\n\n${problems.join('\n')}\n\n修改前的備份在 .ai-study\\backup。`);
  }
  app.exit(problems.length ? 1 : 0);
});
app.on('quit', () => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch { /* 暫存檔，留給系統清 */ } });
