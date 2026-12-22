// 觀察 hook，不輸出任何核准指令。書房沒啟動時，也只寫入整理過的狀態。
const fs = require('node:fs');
const { translate } = require('./adapters');
const { openJournal, resetJournal, broken } = require('./journal');

const at = Date.now();
try {
  const agent = process.argv[2];
  const raw = fs.readFileSync(0);
  if (raw.length <= 32 * 1024 * 1024 && (agent === 'claude' || agent === 'codex')) {
    const event = translate(agent, JSON.parse(raw.toString('utf8')));
    if (event) {
      const write = () => {
        const journal = openJournal(__dirname, 1200);
        try { journal.append(event, at); } finally { journal.close(); }
      };
      try { write(); } catch (e) { if (!broken(e)) throw e; resetJournal(__dirname); write(); }
    }
  }
} catch { /* 略過無效資料或暫時無法寫入的紀錄，讓 Agent 繼續。 */ }
