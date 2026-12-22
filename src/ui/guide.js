const page = document.getElementById('page'), actions = document.getElementById('actions'), steps = document.getElementById('steps'), S = window.Sprites;
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const btn = (text, cls, run) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
const NAME = { claude: 'Claude Code', codex: 'Codex' }, TITLES = { hello: '歡迎', connect: '接上', trust: '信任', try: '試一下' };
const mark = (yes) => el('span', yes ? 'mark yes' : 'mark');
let picked = null, busy = false, quota = true, autoStart = false;

const pages = {
  hello() {
    page.append(el('h2', '', '歡迎來到 AI 書房'), el('div', 'cast', S.avatar('claude', '#4a78b0', 84), S.avatar('codex', '#5a9150', 84), S.catFace(false, 60)),
      el('p', '', 'Claude Code 和 Codex 在工作時，書房裡會有角色替它們坐在書桌前。做完了、出錯了，或在等你核准，看一眼螢幕角落就知道。'),
      el('p', '', '開始之前，先說明書房會看到什麼：'),
      el('ul', '', el('li', '', '只記錄狀態、時間、工具種類和資料夾名稱。'), el('li', '', '不存對話內容、AI 的回答、指令和檔名。'), el('li', '', '為了顯示剩餘額度和判斷要不要提醒你，會讀 Codex 本機紀錄裡的用量、結束原因和核准設定，其他內容略過。'), el('li', '', '你點一下要跳到 Claude 的對話時，會在它的本機檔案裡找那個對話的編號，不取出標題和內容。'), el('li', '', '資料只留在這台電腦，書房不會連網，也不會用掉你的 AI 額度。')));
    actions.append(btn('開始設定', 'main', () => study.send('go', 'connect')));
  },
  connect({ agents, error, backup, pluginReady }) {
    page.append(el('h2', '', '要接上哪一個？'), el('p', '', '書房要在它們的設定裡加上幾個「掛鉤」，工作狀態才會傳過來。其他設定都不會動。'));
    const usable = (a) => agents[a] && ['missing', 'untrusted', 'ok'].includes(agents[a].state);
    picked ??= new Set(['claude', 'codex'].filter(usable));
    for (const a of ['claude', 'codex']) {
      const info = agents[a] || { state: 'none' }, box = el('input', ''), row = el('label', 'pick', box, S.avatar(a, a === 'claude' ? '#4a78b0' : '#5a9150', 48));
      box.type = 'checkbox'; box.checked = usable(a) && picked.has(a); box.disabled = !usable(a);
      box.onchange = () => { if (box.checked) picked.add(a); else picked.delete(a); next.disabled = !picked.size; };
      const text = { none: '這台電腦沒有找到，裝好後可以從右鍵選單再打開設定引導。', missing: `會修改 ${info.file}`, untrusted: '已經接上，還差信任這一步。', ok: '已經接上了。', blocked: `${info.title}。${info.detail}` }[info.state];
      row.append(el('div', '', el('b', '', NAME[a]), el('div', 'dim small path', text)));
      page.append(row);
    }
    if (usable('claude') && !pluginReady) {
      const box = el('input', ''); box.type = 'checkbox'; box.checked = quota; box.onchange = () => { quota = box.checked; };
      page.append(el('label', 'extra', box, el('span', '', '也顯示 Claude 的剩餘額度（會安裝書房的額度外掛）')));
    }
    page.append(el('p', 'dim small', `修改前會先備份到 ${backup}。解除安裝書房時會自動還原。`));
    if (error) { const note = el('p', 'error', error); note.role = 'alert'; page.append(note); }
    const next = btn('備份並接上', 'main', () => { busy = true; next.disabled = true; study.send('connect', [...picked], quota); });
    next.disabled = busy || !picked.size;
    actions.append(btn('上一步', '', () => study.send('go', 'hello')), next);
  },
  trust({ agents }) {
    const spots = agents.codex?.spots || [], done = spots.length > 0 && spots.every((s) => s.done), others = spots.some((s) => s.count > 1);
    page.append(el('h2', '', done ? 'Codex 信任好了' : '到 Codex 按信任'));
    if (!done) {
      page.append(el('p', '', 'Codex 規定新的掛鉤要由你親自信任才會執行。書房不能代勞，照著做就好：'),
        el('ol', 'how', el('li', '', btn('打開 Codex 設定', '', () => study.send('codex-settings'))),
          el('li', '', '在左上角的搜尋欄輸入「掛鉤」，點進去，再點「使用者設定」。'),
          el('li', '', others ? '你還裝了別的程式的掛鉤。只要在下面列出的那幾個按「信任」，其他的由你決定。' : '裡面都是書房的掛鉤，直接按右上角的「全部信任」。')));
    } else page.append(el('p', '', '10 個掛鉤都信任了，可以繼續。'));
    page.append(el('ul', 'spots', ...spots.map((s) => el('li', '', mark(s.done), `${s.name}${others ? `：掛勾 ${s.number}` : ''}`))));
    if (!done) page.append(el('p', 'dim small', '按完後這裡會自動打勾。清單裡找不到書房的掛鉤，就把 Codex 完全關掉再打開。'));
    const next = btn('下一步', 'main', () => study.send('go', 'try')); next.disabled = !done;
    actions.append(btn('上一步', '', () => study.send('go', 'connect')), next);
  },
  try({ picked: list, heard, plugin, autoStart: already }) {
    const any = list.some((a) => heard[a]);
    page.append(el('h2', '', any ? '接上了！' : '傳一則訊息試試'), el('p', '', any ? '書房收到消息了。以後它們開始工作，你就會在螢幕角落看到。' : `到 ${list.map((a) => NAME[a]).join(' 或 ')} 隨便傳一則訊息，例如「你好」。`));
    for (const a of list) page.append(el('div', heard[a] ? 'big yes' : 'big', S.avatar(a, a === 'claude' ? '#4a78b0' : '#5a9150', 56), el('div', '', el('b', '', NAME[a]), el('div', 'dim', heard[a] ? '收到了' : '等你傳訊息…')), mark(heard[a])));
    if (!any) page.append(el('p', 'dim small', '超過半分鐘沒反應，把那個 App 完全關掉再打開，然後再傳一次。'));
    else page.append(el('p', 'dim small', '小提醒：點角落的貓可以打開書房，在牠身上按右鍵有完整選單。'));
    if (plugin) page.append(el('p', 'dim small', plugin === 'busy' ? '正在安裝 Claude 額度外掛…' : plugin === 'done' ? 'Claude 額度外掛裝好了，重開 Claude 後會開始顯示剩餘額度。' : `額度外掛沒有裝好（${plugin}）。不影響其他功能，之後可以在「使用額度」再試。`));
    if (!already) {
      const box = el('input', ''); box.type = 'checkbox'; box.checked = autoStart; box.onchange = () => { autoStart = box.checked; };
      page.append(el('label', 'extra', box, el('span', '', '以後登入 Windows 時自動打開書房')));
    }
    actions.append(btn('上一步', '', () => study.send('go', 'connect')), btn(any ? '打開書房' : '先不試，打開書房', any ? 'main' : '', () => study.send('done', autoStart)));
  },
};
document.getElementById('later').onclick = () => study.send('later');
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') study.send('later'); });
let last = null;
study.onState((state) => {
  busy = false;
  const order = Object.keys(TITLES).filter((s) => s !== 'trust' || state.step === 'trust' || (state.step === 'try' ? state.picked.includes('codex') : ['missing', 'untrusted'].includes(state.agents.codex?.state))), at = order.indexOf(state.step);
  steps.replaceChildren(...order.map((s, i) => { const li = el('li', i < at ? 'past' : '', TITLES[s]); if (i === at) li.setAttribute('aria-current', 'step'); return li; }));
  const top = last === state.step ? page.scrollTop : 0;
  page.replaceChildren(); actions.replaceChildren();
  pages[state.step](state);
  page.scrollTop = top;
  if (last !== state.step) actions.querySelector('.main')?.focus();
  last = state.step;
});
