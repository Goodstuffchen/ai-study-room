// 紀錄程式與畫面共用核准請求的配對規則。
const sameScope = (w, e) => w.sub === e.sub && w.tool === e.tool;

function closeTool({ waits, open }, e) {
  if (e.toolId) open.delete(e.toolId);
  const matches = waits.filter((w) => w.sub === e.sub && w.at <= e.at);
  const exact = e.toolId && matches.find((w) => w.toolId === e.toolId);
  const possible = matches.filter((w) => (!w.toolId || !e.toolId) && (!w.tool || w.tool === e.tool));
  const ended = exact || (possible.length === 1 && possible[0]);
  if (ended) waits.splice(waits.indexOf(ended), 1);
}

function trackWait(state, e, key) {
  const { waits, open } = state;
  const { at, sub, tool, toolId, type } = e;
  switch (type) {
    case 'toolStart':
      if (toolId) {
        // Codex 可能先送 PermissionRequest，再送帶工具編號的 PreToolUse。
        const waiting = waits.find((w) => !w.toolId && sameScope(w, e) && Math.abs(at - w.at) < 2000);
        if (waiting) waiting.toolId = toolId;
        open.set(toolId, { sub, tool });
      }
      break;
    case 'toolEnd':
      closeTool(state, e);
      break;
    case 'wait': {
      const id = toolId || [...open].findLast(([id, v]) => sameScope(v, e) && !waits.some((w) => w.toolId === id))?.[0];
      const existing = waits.find((w) => (id && w.toolId === id) ||
        ((!id || !w.toolId) && w.sub === sub && (!w.tool || w.tool === tool) && Math.abs(at - w.at) < 2000));
      if (existing) Object.assign(existing, { tool, toolId: id || existing.toolId, run: e.toolKind === 'run' });
      else waits.push({ key: key(), at, sub, tool, toolId: id ?? null, run: e.toolKind === 'run' });
      break;
    }
    case 'waitNotice':
      if (!waits.some((w) => w.sub === sub)) waits.push({ key: key(), at, sub, tool: null, toolId: null, run: false });
      break;
    case 'prompt':
    case 'stop':
    case 'error':
    case 'subStop': {
      const ended = (value) => type === 'subStop' ? value.sub === sub : !value.sub;
      state.waits = waits.filter((w) => !ended(w) || w.at > at);
      for (const [id, value] of open) if (ended(value) || type === 'prompt') open.delete(id);
      break;
    }
    case 'interrupt':
    case 'end':
      state.waits = waits.filter((w) => w.at > at);
      open.clear();
      break;
  }
}

module.exports = { trackWait, closeTool };
