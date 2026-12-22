// 滑鼠檢查：electron tools/mouse-test.js <輸出資料夾>
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
process.env.AISTUDY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-test-'));
const { app } = require('electron'), { fakeAgent } = require('./fake'), { translate } = require('../src/adapters');
const m = require('../src/main');
app.whenReady().then(() => setTimeout(() => {
  const c = fakeAgent('claude', 'a', 'AI書房'); for (const { agent, raw } of [c.prompt(), c.ask('Bash')]) m.study.handle(translate(agent, raw));
  fs.writeFileSync(path.join(out, 'pid.txt'), String(process.pid));
  // 觀察期間一直切換狀態，確認系統匣、通知和寬度變化都不會搶焦點
  let on = true; const flip = setInterval(() => { on = !on; for (const { agent, raw } of on ? [c.ask('Bash')] : [c.post('Bash')]) m.study.handle(translate(agent, raw)); }, 5000);
  setTimeout(() => { clearInterval(flip); if (!on) { const e = c.ask('Bash'); m.study.handle(translate(e.agent, e.raw)); } }, 5000 * 3 + 500);
  setTimeout(() => { const p = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'mouse-test.ps1'), '-Out', out], { stdio: 'inherit' }); p.on('exit', () => app.quit()); }, 4500);
}, 1500));
