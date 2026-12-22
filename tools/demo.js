// 示範模式：開一個獨立的測試窄條（不碰真的資料和設定），用假事件演一遍。
// 用法：node tools/demo.js [work|wait|done|error|stuck|many|all]　1 秒等於 1 分鐘
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const { scenarios } = require('./fake'), { translate } = require('../src/adapters'), { openJournal } = require('../src/journal');
const SPEED = 60, HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-demo-'));
const all = scenarios(), pick = process.argv[2] || 'all', names = pick === 'all' ? Object.keys(all) : [pick];
if (names.some((n) => !all[n])) { console.error('可用的劇本：' + Object.keys(all).join('、') + '、all'); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env, AISTUDY_HOME: HOME, AISTUDY_SPEED: String(SPEED) }; delete env.ELECTRON_RUN_AS_NODE;
const app = spawn(require('electron'), [path.join(__dirname, '..')], { env, stdio: 'inherit' });
let over = false; app.on('exit', () => { over = true; fs.rmSync(HOME, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
(async () => {
  await sleep(2500);
  const journal = openJournal(path.join(HOME, '.ai-study')), post = ({ agent, raw }) => journal.append(translate(agent, raw)); // 和真的掛鉤走同一條路
  app.prependListener('exit', () => journal.close());
  const stay = { work: 8, wait: 14, done: 34, error: 8, stuck: 14, many: 12 };
  for (const n of names) {
    if (over) return;
    console.log('\n▶ ' + all[n].title);
    const t0 = Date.now(), seen = new Set();
    for (const [at, e] of all[n].steps) { await sleep(Math.max(0, at * 1000 / SPEED - (Date.now() - t0))); if (over) return; await post(e); seen.add(JSON.stringify([e.agent, e.raw.session_id, e.raw.cwd, e.raw.transcript_path])); }
    await sleep(stay[n] * 1000); if (over) return;
    if (n !== 'done') for (const s of seen) { const [agent, session_id, cwd, transcript_path] = JSON.parse(s); await post({ agent, raw: { hook_event_name: 'SessionEnd', session_id, cwd, transcript_path } }); }
    await sleep(1500);
  }
  console.log('\n演完了。右鍵點貓，選「結束程式」就會關閉並清掉測試資料。');
})().catch((e) => { if (!over) { console.error(e.message); app.kill(); } });
