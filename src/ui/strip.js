const root = document.getElementById('strip'), S = window.Sprites;
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const TINT = { working: '#f0c987', seen: '#f3e6cf', done: '#9fce8e', rest: '#b9c3e0', error: '#b3a6ee', stuck: '#e0b25c' };

study.onState((st) => {
  root.className = st.urgent ? 'urgent' : '';
  root.replaceChildren();
  for (const a of st.shown) {
    const c = el('div', 'cell'); c.dataset.id = a.id;
    const info = el('div', 'info'), line = el('div', 'line'), warm = a.status === 'waiting';
    const ic = S.icon(a.status, warm ? '#ffcf5a' : st.urgent ? '#2a1806' : TINT[a.status], 16);
    if (warm) { const b = el('div', 'bang'); b.append(ic); line.append(b); } else line.append(ic);
    line.append(el('span', '', a.text + (a.subs && a.status !== 'stuck' ? `・子任務 ${a.subs.done}/${a.subs.total}` : '')));
    info.append(el('div', 'name', a.name), line);
    c.append(S.avatar(a.agent, a.color, 45), info); root.append(c);
  }
  const badge = (act, w, ...kids) => { const b = el('div', 'badge'); b.dataset.act = act; b.style.width = w + 'px'; b.append(...kids); root.append(b); };
  const dark = st.urgent ? '#2a1806' : null;
  if (st.more) badge('more', st.parts.more, el('span', '', `+${st.more}`));
  if (st.unread) badge('unread', st.parts.unread, S.icon('done', dark || TINT.done, 16), el('span', '', String(st.unread)));
  if (st.failed) badge('unread', st.parts.failed, S.icon('error', dark || TINT.error, 16), el('span', '', String(st.failed)));
  if (st.lost) badge('unread', st.parts.lost, S.icon('stuck', dark || TINT.stuck, 16), el('span', '', String(st.lost)));
  if (st.trouble) badge('health', st.parts.trouble, S.icon('unplug', dark || (st.trouble === 'soft' ? '#8f7c66' : '#f08a6a'), 16));
  if (st.parts.usage) {
    const panel = el('span', 'compact-quota');
    window.UsageUI.compact(panel, st.usage, true);
    badge('usage', st.parts.usage, panel);
  }
  if (st.parts.cat) badge('cat', st.parts.cat, S.catFace(st.focus, 40));
});

// 自己處理拖曳：移動超過幾個像素才算拖，否則算點擊
let down = null;
root.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const t = e.target.closest('[data-id],[data-act]');
  down = { x: e.screenX, y: e.screenY, id: t?.dataset.id, act: t?.dataset.act, moved: false };
  root.setPointerCapture(e.pointerId); study.send('drag-start');
});
root.addEventListener('pointermove', (e) => {
  if (!down) return;
  if (!down.moved && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 5) down.moved = true;
  if (down.moved) study.send('drag-move');
});
const up = (e) => {
  if (!down) return; const d = down; down = null;
  study.send('drag-end', d.moved);
  if (!d.moved && e.type === 'pointerup') { if (d.id) study.send('open', d.id); else if (d.act) study.send('badge', d.act); }
};
root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
window.addEventListener('contextmenu', (e) => { e.preventDefault(); study.send('menu', e.target.closest('[data-id]')?.dataset.id || null); });
