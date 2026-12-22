const root = document.getElementById('card'), S = window.Sprites;
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const btn = (text, cls, ...msg) => { const b = el('button', cls, text); b.onclick = () => study.send(...msg); return b; };
const DOING = { search: '正在查資料', edit: '正在編輯檔案', run: '正在執行指令', other: '正在使用其他工具' };
const TASK_STATUS = { active: '進行中', done: '已完成', quiet: '暫無動靜' };
const clock = (t) => new Date(t).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
const WHO = { claude: 'Claude', codex: 'Codex' };
const Q = window.UsageUI;
const ROLE = { claude: '狐狸（Claude）', codex: '貓頭鷹（Codex）', mouse: '老鼠（小助理）', cat: '貓' };
let quotaDraft = null, nickDraft = null;

function localInputValue(at) {
  if (!at) return '';
  const d = new Date(at);
  return new Date(at - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const views = {
  agent({ a, colors, tasks, nick }) {
    const done = tasks.filter((task) => task.status === 'done').length;
    const elapsed = a.elapsedMinutes >= 60
      ? `${Math.floor(a.elapsedMinutes / 60)} 小時 ${a.elapsedMinutes % 60} 分`
      : a.elapsedMinutes ? `${a.elapsedMinutes} 分鐘` : '不到 1 分鐘';
    const list = tasks.map((task) => el('li', '', el('div', 'grow', el('b', '', `子任務 ${task.number}`),
      ...(task.tool && task.status === 'active' ? [el('div', 'dim', DOING[task.tool])] : [])),
      el('span', 'dim', TASK_STATUS[task.status])));
    const sw = colors.map((c, i) => { const b = btn('', 'sw', 'color', a.id, i); b.style.background = c; b.setAttribute('aria-label', `代表色 ${i + 1}`); b.setAttribute('aria-pressed', c === a.color); return b; });
    root.append(el('div', 'head', S.avatar(a.agent, a.color, 60), el('div', '', el('h1', '', (nick ? nick + '．' : '') + a.name), el('div', 'dim', WHO[a.agent]))),
      el('div', 'card-status', S.icon(a.status, '#f0c987', 16), el('strong', '', a.text)),
      el('p', 'dim', `本輪歷時 ${elapsed}`),
      ...(a.tool && a.status === 'working' ? [el('p', 'dim', DOING[a.tool])] : []),
      el('div', 'row', btn('前往', 'main', 'jump', a.id), btn('今天不顯示這個資料夾', '', 'hide-folder', a.id)),
      el('div', 'row', el('span', 'dim', '代表色'), ...sw),
      el('h2', 'task-heading', list.length ? `子任務　${done}／${list.length} 已完成` : '子任務'),
      list.length ? el('ul', 'task-list', ...list) : el('p', 'dim', '這一輪沒有子任務'));
  },
  rename({ role, value, error }) {
    const input = el('input', ''), form = el('form', 'quota-form');
    input.type = 'text'; input.maxLength = 12; input.value = nickDraft ?? value; input.spellcheck = false;
    input.setAttribute('aria-label', '暱稱');
    const back = btn('取消', '', 'card-close'); back.type = 'button';
    form.append(input);
    if (error) { const note = el('p', 'quota-error', error); note.role = 'alert'; form.append(note); }
    form.append(el('div', 'row', el('button', 'main', '儲存'), back));
    form.onsubmit = (e) => { e.preventDefault(); nickDraft = input.value; study.send('save-nickname', input.value); };
    root.append(el('h1', '', `幫${ROLE[role]}取暱稱`), el('p', 'dim', '最多 12 個字。清空就不顯示暱稱。'), form);
    input.focus(); input.select();
  },
  recap({ total, kinds, folders, agents, asked, hour }) {
    const time = (m) => (m < 60 ? `${m} 分鐘` : `${Math.floor(m / 60)} 小時${m % 60 ? ` ${m % 60} 分` : ''}`);
    const join = (l) => l.filter(([, n]) => n).map(([name, n, unit]) => `${name} ${unit ? `${n} ${unit}` : time(n)}`).join('、');
    root.append(el('h1', '', '今日回顧'));
    if (!total) root.append(el('p', 'dim', '今天還沒有完成的工作。'));
    else {
      const max = folders.reduce((n, f) => Math.max(n, f.value), 1);
      root.append(el('p', 'recap-total', `完成 ${total} 本書`),
        el('p', 'dim', join([['改檔案', kinds.edit, '本'], ['跑指令', kinds.run, '本'], ['查資料', kinds.search, '本'], ['其他', kinds.other, '本']])),
        el('h2', 'task-heading', '各資料夾花的時間'),
        el('div', 'bars', ...folders.map((f) => {
          const bar = el('i', ''); bar.style.width = f.value / max * 100 + '%'; bar.style.background = f.color || '#8f7c66';
          return el('div', 'bar', el('div', 'bar-text', el('b', '', f.name), el('span', 'dim', time(f.value))), el('div', 'track', bar));
        })),
        el('p', '', join([['Claude', agents.claude], ['Codex', agents.codex]])));
    }
    root.append(el('h2', 'task-heading', '等你回應'),
      el('p', '', asked.total ? `今天等了你 ${asked.total} 次` : '今天沒有等過你'),
      ...(asked.folders.length > 1 || asked.folders[0]?.name ? [el('p', 'dim', join(asked.folders.map((f) => [f.name, f.value, '次'])))] : []),
      el('p', 'dim small', `時間只算已完成的工作，同時進行的會加在一起。每天 ${hour} 點重新開始。`));
  },
  legend() {
    const rows = [['working', '#f0c987', '工作中'], ['waiting', '#ffcf5a', '在等你回應，整條變橘色，會通知'], ['seen', '#f3e6cf', '你看過了，還沒處理'], ['done', '#9fce8e', '做完了；加數字是做完還沒看的件數'], ['rest', '#b9c3e0', '做完超過 5 分鐘，在休息'],
      ['error', '#b3a6ee', '出錯或額度用完而停下，會通知'], ['stuck', '#e0b25c', '很久沒動靜，可能卡住；加數字是做到一半沒消息的件數'], ['unplug', '#f08a6a', '連線有問題，點開看原因']];
    root.append(el('h1', '', '圖示說明'), el('ul', '', ...rows.map(([icon, color, text]) => el('li', '', S.icon(icon, color, 16), el('div', 'grow', text))), el('li', '', S.catFace(true, 20), el('div', 'grow', '貓戴耳機：專心模式，不跳通知'))),
      el('p', 'dim small', '書背的花紋：圓點是查資料、兩條橫線是改檔案、箭頭是跑指令。橘色是 Claude，青色是 Codex。'));
  },
  about({ version, copied }) {
    root.append(el('div', 'head', S.catFace(false, 60), el('div', '', el('h1', '', 'AI 書房'), el('div', 'dim', `版本 ${version}`))),
      el('p', '', '書房不會連網，也不會自動更新。下載新版後直接裝在舊的上面就好，設定和紀錄都會留著。'),
      el('div', 'row', btn('開啟下載頁', '', 'open-releases'), btn(copied ? '已複製' : '複製診斷資訊', '', 'copy-report')),
      el('p', 'dim small', '遇到問題時，把診斷資訊貼到 GitHub 的問題回報。裡面有版本、連線狀態和最近的錯誤，沒有資料夾名稱和對話內容。'),
      el('p', 'dim small', '以 MIT 授權開放原始碼。附帶的其他軟體寫在安裝資料夾的「第三方授權.txt」。本程式與 Anthropic、OpenAI 沒有關係。'));
  },
  more({ items }) {
    root.append(el('h1', '', '其他對話'), el('ul', '', ...items.map((a) => el('li', '', S.avatar(a.agent, a.color, 45), el('div', 'grow', el('b', '', a.name), el('div', 'dim', a.text)), btn('查看', '', 'open', a.id)))));
  },
  unread({ items }) {
    root.append(el('h1', '', '你不在時的結果'), el('ul', '', ...items.map((u) => el('li', '', S.icon(u.error ? 'error' : u.lost ? 'stuck' : 'done', u.error ? '#b3a6ee' : u.lost ? '#e0b25c' : '#9fce8e', 16), el('div', 'grow', el('b', '', u.folder), el('div', 'dim', `${WHO[u.agent]}・${clock(u.at)} ${u.lost ? '之後沒有消息，可能停住了' : u.reason === 'limit' ? '額度用完停下' : u.error ? '出錯停下' : '完成'}`))))));
  },
  health({ items }) {
    root.append(el('h1', '', '連線狀況'), el('ul', '', ...items.map((h) => el('li', '', el('div', 'grow', el('b', '', h.title), el('div', 'dim', h.detail)), ...(h.fix ? [btn('修復', 'main', 'fix', h.fix)] : [])))),
      el('div', 'row', btn('重新檢查', '', 'recheck')));
  },
  usage({ providers, plugin }) {
    quotaDraft = null;
    root.append(el('h1', '', '使用額度'));
    for (const [key, title] of Object.entries(Q.PROVIDERS)) {
      const data = providers[key];
      if (!data) continue;
      const source = key === 'claude' ? data.automatic ? 'Claude Code 自動同步 ' : '手動更新 ' : '本機紀錄 ';
      const description = data.at ? source + Q.stamp(data.at) : '目前沒有用量資料';
      const rows = Object.entries(Q.PERIODS).map(([period, label]) => {
        const w = data.windows[period];
        const info = !w ? '未提供' : w.expired ? '已重置，等下一輪更新' : w.resetAt ? '重置 ' + Q.stamp(w.resetAt) : '';
        return el('li', '', el('div', 'grow', el('b', '', label), ...(info ? [el('div', 'dim', info)] : [])),
          el('strong', '', w && !w.expired ? '剩餘 ' + Q.percent(w) : Q.percent(w)));
      });
      root.append(el('h2', 'task-heading', title), el('p', 'dim', description), el('ul', '', ...rows));
      if (key === 'claude' && data.automatic) root.append(el('p', 'dim small', 'Claude 工作時會自動更新。想馬上更新，在 Claude Code 輸入 /study-quota。'));
    }
    if (!providers.claude) return;
    const offer = plugin && plugin !== 'done';
    if (plugin === 'done') root.append(el('p', 'dim small', '額度外掛裝好了。重開 Claude，做完一輪後就會自動更新。'));
    if (offer) {
      const b = btn(plugin === 'busy' ? '安裝中…' : '安裝額度外掛', 'main', 'setup-quota'); b.disabled = plugin === 'busy';
      root.append(el('p', '', '裝了書房的額度外掛，Claude 的額度就會自動更新。不會用掉額度。'), ...(plugin !== 'offer' && plugin !== 'busy' ? [el('p', 'quota-error', `沒有裝好：${plugin}`)] : []), el('div', 'row', b));
    }
    root.append(el('div', 'row', btn('手動填寫 Claude 額度', '', 'edit-claude-usage'), btn('開啟 Claude 用量頁', '', 'open-claude-usage')));
  },
  'claude-usage'({ current, error }) {
    const form = el('form', 'quota-form'), fields = {};
    for (const [period, title] of Object.entries(Q.PERIODS)) {
      const item = current?.windows[period], w = item?.expired ? null : item;
      const used = el('input', ''), reset = el('input', '');
      used.type = 'number';
      used.min = 0; used.max = 100; used.step = .1;
      used.value = quotaDraft?.[period]?.used ?? (w ? String(Math.round((100 - w.remaining) * 10) / 10) : '');
      reset.type = 'datetime-local';
      reset.value = quotaDraft?.[period]?.reset ?? localInputValue(w?.resetAt);
      fields[period] = { used, reset };
      form.append(el('h2', 'task-heading', title), el('label', '', '已使用（%）', used), el('label', '', '重置時間（可留空）', reset));
    }
    const submit = el('button', 'main', '儲存'), back = btn('返回', '', 'show-usage');
    back.type = 'button';
    if (error) { const note = el('p', 'quota-error', error); note.role = 'alert'; form.append(note); }
    form.append(el('div', 'row', submit, back));
    form.onsubmit = (e) => {
      e.preventDefault();
      quotaDraft = Object.fromEntries(Object.entries(fields).map(([key, f]) => [key, { used: f.used.value, reset: f.reset.value }]));
      const draft = Object.fromEntries(Object.entries(quotaDraft).map(([key, f]) => [key, {
        used: f.used === '' ? null : Number(f.used), resetAt: f.reset ? new Date(f.reset).getTime() : null,
      }]));
      study.send('save-claude-usage', draft);
    };
    root.append(el('h1', '', '手動填寫 Claude 額度'), el('p', 'dim', '填入 Claude 用量頁顯示的已使用比例。每週請填「所有模型」的數字。'), form);
  },
};
study.onState((d) => { root.replaceChildren(); views[d.kind](d); study.send('card-size', Math.ceil(root.getBoundingClientRect().height) + 2); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') study.send('escape'); });
