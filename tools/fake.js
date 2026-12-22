// 假事件產生器：產生和真的 hooks 一樣格式的事件，不用開 Agent 也能測試。
const ROOT = 'C:\\Users\\user\\';
function fakeAgent(agent, id, folder) {
  const cwd = ROOT + folder;
  const base = { session_id: id, cwd, transcript_path: agent === 'claude' ? `C:\\x\\projects\\${cwd.replace(/[^a-zA-Z0-9]/g, '-')}\\${id}.jsonl` : `C:\\x\\rollout-${id}.jsonl` };
  let n = 0;
  const ev = (hook_event_name, more = {}) => ({ agent, raw: { ...base, hook_event_name, ...more } });
  const sub = (s) => (s ? { agent_id: s, agent_type: 'default' } : {});
  return {
    id: `${agent}:${id}`, agent, ev,
    prompt: (text = '假訊息') => ev('UserPromptSubmit', { prompt: text }),
    auto: () => ev('UserPromptSubmit', { prompt: '<task-notification>x</task-notification>' }),
    pre: (tool = 'Bash', tid = `t${++n}`, s) => ev('PreToolUse', { tool_name: tool, tool_use_id: tid, tool_input: {}, ...sub(s) }),
    post: (tool = 'Bash', tid = `t${n}`, s) => ev('PostToolUse', { tool_name: tool, tool_use_id: tid, ...sub(s) }),
    fail: (tool = 'Bash', tid = `t${n}`, s) => ev('PostToolUseFailure', { tool_name: tool, tool_use_id: tid, ...sub(s) }),
    ask: (tool = 'Bash', s) => ev('PermissionRequest', { tool_name: tool, tool_input: {}, ...sub(s) }),
    notice: (notification_type = 'permission_prompt') => ev('Notification', { notification_type }),
    subStart: (s) => ev('SubagentStart', sub(s)), subStop: (s) => ev('SubagentStop', sub(s)),
    stop: () => ev('Stop'), interrupt: () => ev('Interrupt'), error: () => ev('StopFailure'), end: () => ev('SessionEnd', { reason: 'other' }),
  };
}

// 示範劇本。at 是「書房時間」的秒數；示範程式會加快時間。
function scenarios() {
  const c = fakeAgent('claude', 'demo-1', 'AI書房'), x = fakeAgent('codex', 'demo-2', 'thesis'), c2 = fakeAgent('claude', 'demo-3', 'AI書房');
  const S = (title, ...steps) => ({ title, steps });
  return {
    work: S('工作中與子任務', [0, c.prompt()], [1, c.pre('Edit', 'a')], [60, c.subStart('s1')], [61, c.subStart('s2')], [62, c.pre('Grep', 'b', 's1')], [63, c.pre('Bash', 'c', 's2')], [300, c.subStop('s1')]),
    wait: S('兩個同時等你', [0, c.prompt()], [0, x.prompt()], [60, x.ask('Bash')], [61, c.pre('Bash', 'w')], [61, c.ask('Bash')]),
    done: S('做完、休息、離開、留下 ✓', [0, c.prompt()], [180, c.stop()]),
    error: S('出錯', [0, c.prompt()], [90, c.error()]),
    stuck: S('可能卡住', [0, x.prompt()], [5, x.pre('Bash', 'z')]),
    many: S('三個以上在忙', [0, c.prompt()], [1, x.prompt()], [2, c2.prompt()], [120, c2.pre('Bash', 'm')], [120, c2.ask('Bash')]),
  };
}
module.exports = { fakeAgent, scenarios };
