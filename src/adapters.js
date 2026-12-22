// 轉接器：把 Claude 和 Codex 的 hook 事件翻成統一格式。
// 只取出需要的欄位；對話內容、指令、檔名和完整路徑在這裡就丟掉。
const path = require('path').win32;

const SEARCH = /^(Read|Grep|Glob|LS|WebFetch|WebSearch|ToolSearch|web_search|web\.?run|read_file|view_image)$/i;
const EDIT = /^(Edit|Write|MultiEdit|NotebookEdit|apply_patch)$/i;
const RUN = /^(Bash|PowerShell|shell|local_shell|exec_command|unified_exec|write_stdin)$/i;
const ASK = /^(AskUserQuestion|ExitPlanMode|request_user_input)$/i;
const NEEDS_ME = new Set(['permission_prompt', 'elicitation_dialog']);

function toolKind(name) {
  if (!name) return null;
  if (SEARCH.test(name)) return 'search';
  if (EDIT.test(name)) return 'edit';
  if (RUN.test(name)) return 'run';
  return 'other';
}

// 專案資料夾的最後一層名稱。工作中 cwd 可能會換到子資料夾，
// Claude 的紀錄檔所在資料夾是用專案路徑命名的，可以拿來找回原本的專案。
function folderOf(cwd, transcript) {
  if (!cwd) return '未命名';
  let dir = path.normalize(cwd).replace(/[\\/]+$/, '');
  const wt = dir.search(/[\\/]\.claude[\\/]worktrees[\\/]/i);
  if (wt > 0) dir = dir.slice(0, wt);
  else if (transcript) {
    const key = path.basename(path.dirname(path.normalize(transcript)));
    for (let d = dir; ; d = path.dirname(d)) {
      if (d.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase() === key.toLowerCase()) { dir = d; break; }
      if (path.dirname(d) === d) break;
    }
  }
  return path.basename(dir) || dir.replace(/[\\/:]+/g, '') || '未命名';
}

const TYPES = {
  UserPromptSubmit: 'prompt', PreToolUse: 'toolStart', PostToolUse: 'toolEnd', PostToolUseFailure: 'toolEnd',
  PermissionRequest: 'wait', PermissionDenied: 'toolEnd', SubagentStart: 'subStart', SubagentStop: 'subStop',
  Stop: 'stop', StopFailure: 'error', Interrupt: 'interrupt', SessionEnd: 'end',
};

function translate(agent, raw) {
  if (!raw || typeof raw !== 'object' || !raw.session_id) return null;
  // Codex 自己在背景開的對話（產生建議）沒有紀錄檔路徑
  if (agent === 'codex' && !raw.transcript_path) return null;
  let type = TYPES[raw.hook_event_name];
  if (raw.hook_event_name === 'Notification') {
    if (!NEEDS_ME.has(raw.notification_type)) return null;
    type = 'waitNotice';
  }
  if (!type) return null;
  // Claude 背景工作結束也會觸發 UserPromptSubmit，那不是我傳的訊息
  if (type === 'prompt' && typeof raw.prompt === 'string' && /^\s*<(task-notification|system-reminder|agent-message)/.test(raw.prompt)) type = 'autoPrompt';
  if (type === 'toolStart' && ASK.test(raw.tool_name || '')) type = 'wait';
  // 被拒絕的動作、沒改成功的檔案，不算做過
  const kind = toolKind(raw.tool_name), undone = raw.hook_event_name === 'PermissionDenied' || (raw.hook_event_name === 'PostToolUseFailure' && kind === 'edit');
  return {
    agent, type,
    session: agent + ':' + raw.session_id,
    sub: raw.agent_id || null,
    tool: raw.tool_name || null,
    toolKind: undone ? null : kind,
    toolId: raw.tool_use_id || null,
    ...(type === 'error' && raw.error === 'rate_limit' ? { reason: 'limit' } : {}),
    folder: folderOf(raw.cwd, agent === 'claude' ? raw.transcript_path : null),
  };
}

module.exports = { translate, folderOf, toolKind };
