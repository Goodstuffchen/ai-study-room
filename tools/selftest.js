// 自動檢查畫面：electron tools/selftest.js <截圖資料夾>
const fs = require('fs'), os = require('os'), path = require('path');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
process.env.AISTUDY_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-study-test-'));
const { app, screen } = require('electron');
const { fakeAgent } = require('./fake'), { translate } = require('../src/adapters');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const m = require('../src/main');
  try {
    await sleep(2500);
    const s = m.study, real = s.now; let skew = 0; s.now = () => real() + skew;
    const go = async (min) => { skew += min * 60e3; s.tick(); await sleep(1200); };
    const feed = (...l) => l.forEach(({ agent, raw }) => s.handle(translate(agent, raw)));
    const shot = async (name, w = m.strip) => { await sleep(1300); fs.writeFileSync(path.join(out, name + '.png'), (await w.webContents.capturePage()).toPNG()); console.log(name, JSON.stringify(w.getBounds())); };
    const card = async (name) => { await sleep(700); await shot(name, m.card); m.closeCard(); await sleep(100); };
    console.log('workArea', JSON.stringify(screen.getPrimaryDisplay().workArea), 'scale', screen.getPrimaryDisplay().scaleFactor);
    await shot('01-cat');
    const c = fakeAgent('claude', 'a', 'AI書房'), x = fakeAgent('codex', 'b', 'thesis'), d = fakeAgent('claude', 'c', 'AI書房'), e = fakeAgent('codex', 'e', '一個名字非常非常長的專案資料夾用來測試截斷');
    feed(c.prompt(), c.pre('Edit', '1'), c.subStart('s1'), c.subStart('s2'), c.pre('Grep', '2', 's1'), c.pre('Bash', '3', 's2')); await shot('02-one');
    m.open(c.id); await card('03-card');
    feed(x.prompt()); await go(5); feed(c.subStop('s1'), x.stop()); await shot('04-two');
    feed(c.pre('Bash', '9'), c.ask('Bash')); await sleep(3200); await shot('05-urgent');
    m.open(c.id); await shot('06-seen');
    feed(d.prompt(), d.ask('Bash'), e.prompt()); await sleep(3200); await shot('07-many'); m.badge('more'); await card('08-more');
    feed(c.post('Bash', '9'), d.post('Bash', 'zz'), d.interrupt(), x.prompt(), x.error()); await shot('09-mixed');
    await go(11); await shot('10-stuck'); feed(c.subStop('s2'), c.stop(), e.prompt(), e.stop()); await go(6); await shot('11-rest');
    const lim = fakeAgent('codex', 'lim', '額度測試'), slow = fakeAgent('claude', 'slow', '長指令測試'); feed(slow.prompt(), slow.subStart('q'), slow.pre('Bash', 'L'), slow.ask('Bash'), lim.prompt()); s.handle({ agent: 'codex', session: lim.id, type: 'error', reason: 'limit', folder: '額度測試' });
    await go(20); await shot('11b-long-limit'); feed(slow.interrupt()); s.markSeen(lim.id);
    await go(30); await shot('12-unread'); m.badge('unread'); await card('13-unread-card');
    m.notifier.startFocus(60e3 * 60); await shot('14-focus'); m.badge('health'); await card('15-health');
    console.log('menu', m.menu(null).items.map((i) => i.label || '---').join(' | '));
    m.strip.setBounds({ x: 10, y: 8, width: 60, height: 48 }); m.remember(); feed(c.prompt()); await shot('16-topleft'); m.open(c.id); await card('17-card-below');
  } catch (err) { console.error('FAIL', err); }
  app.quit();
});
require('../src/main');
