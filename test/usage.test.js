const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { parseCodexTail, readCodexUsage, readClaudeUsage, manualClaude, usageView } = require('../src/usage');

const at = new Date(2026, 11, 20, 10);
const sample = (rates, time = at) => JSON.stringify({
  type: 'event_msg', timestamp: time.toISOString(),
  payload: { type: 'token_count', rate_limits: rates, info: { internal: '不傳到畫面' } },
});
const weekly = { used_percent: 28.4, window_minutes: 10080, resets_at: 1800000000 };
const short = { used_percent: 100, window_minutes: 299, resets_at: 1798000000 };

test('Codex 從視窗長度辨認每週和 5 小時，略過其他產品額度與半行', () => {
  const lines = [
    '{"type":"event_msg","payload":{"type":"user_message","message":"private"}}',
    sample({ limit_id: 'codex', primary: weekly, secondary: short }),
    sample({ limit_id: 'review', primary: { ...weekly, used_percent: 3 } }),
    '{"timestamp":"incomplete","type":"token_count","rate_limits":',
  ];
  assert.deepEqual(parseCodexTail(lines.join('\n')), { at: at.getTime(), windows: {
    weekly: { remaining: 71.6, resetAt: 1800000000000 },
    fiveHour: { remaining: 0, resetAt: 1798000000000 },
  } });
  assert.equal(parseCodexTail(sample({ primary: weekly })).windows.fiveHour, undefined);
  assert.equal(parseCodexTail(sample({ primary: { ...weekly, used_percent: '5' } })), null);
});

test('找到近期已完成的 Codex 用量事件，即使最新檔案只有對話', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-study-quota-test-'));
  // 只清理由本測試建立、且位於暫存目錄下的單一目錄。
  const root = await fs.realpath(os.tmpdir());
  const temporary = await fs.realpath(dir);
  assert.equal(path.dirname(temporary), root);
  assert.ok(path.basename(temporary).startsWith('ai-study-quota-test-'));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const day = path.join(temporary, '2026', '12', '20');
  await fs.mkdir(day, { recursive: true });
  await fs.writeFile(path.join(day, 'rollout-checked.jsonl'), sample({ primary: weekly }) + '\n');
  await fs.writeFile(path.join(day, 'rollout-new.jsonl'), '{"type":"event_msg","payload":{"type":"user_message"}}\n');
  assert.deepEqual((await readCodexUsage(temporary, at)).windows.weekly, { remaining: 71.6, resetAt: 1800000000000 });
});

test('Claude 手動額度驗證數字，超過重置時間不顯示成仍可用', () => {
  const time = at.getTime(), resetAt = time + 60_000;
  const saved = manualClaude({ fiveHour: { used: 15.5, resetAt }, weekly: { used: null, resetAt: null } }, time);
  assert.equal(usageView(saved, time).windows.fiveHour.remaining, 84.5);
  assert.equal(usageView(saved, time).windows.weekly, null);
  assert.equal(usageView(saved, resetAt).windows.fiveHour.expired, true);
  assert.throws(() => manualClaude({ weekly: { used: 102, resetAt } }, time), /百分比/);
  assert.throws(() => manualClaude({ weekly: { used: 10, resetAt: time } }, time), /晚於/);
});

test('Claude Code Mod 只寫入兩個方案額度，書房讀取重置時間', async (t) => {
  const file = path.join(__dirname, '../claude-usage-plugin/plugins/ai-study-usage/hooks/register.js');
  const source = await fs.readFile(file);
  const { register } = await import('data:text/javascript;base64,' + source.toString('base64'));
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-study-claude-test-'));
  const root = await fs.realpath(os.tmpdir());
  const temporary = await fs.realpath(dir);
  assert.equal(path.dirname(temporary), root);
  assert.ok(path.basename(temporary).startsWith('ai-study-claude-test-'));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, '.ai-study', 'data'), { recursive: true });
  const hooks = new Map();
  register((kind, ...args) => hooks.set(kind, args.at(-1)));
  const report = path.join(dir, '.ai-study', 'data', 'claude-usage.json');
  const reset = '2026-12-22T08:00:00.000Z';
  const fake = {
    env: { get: async (name) => { assert.equal(name, 'USERPROFILE'); return dir; } },
    session: { usage: async () => ({ rateLimits: [
      { kind: 'five_hour', percentUsed: 22, resetsAt: reset, internal: '不用的欄位' },
      { kind: 'seven_day', percentUsed: 41, resetsAt: null },
      { kind: 'spend_limit', percentUsed: 50 },
    ], context: { tokens: 120 } }) },
    fs: { write: async (target, text) => { assert.equal(path.resolve(target), report); await fs.writeFile(target, text); } },
  };
  const stop = { isAborted: true };
  const turn = hooks.get('turn.complete');
  assert.equal(await turn(fake, stop, (e) => e), stop);
  assert.equal(await readClaudeUsage(report), null);
  const eventData = { isAborted: false };
  assert.equal(await turn(fake, eventData, (e) => e), eventData);
  const text = await fs.readFile(report, 'utf8');
  assert.doesNotMatch(text, /spend_limit|context|internal/);
  const seen = await readClaudeUsage(report);
  assert.deepEqual(seen.windows, {
    fiveHour: { remaining: 78, resetAt: Date.parse(reset) },
    weekly: { remaining: 59, resetAt: null },
  });
  // 工作途中：額度變動才寫，用事件帶來的數字
  const measure = hooks.get('session.measure'), limits = [{ kind: 'five_hour', percentUsed: 30, resetsAt: reset }];
  const cost = { changed: ['cost'], rateLimits: limits }; assert.equal(await measure(fake, cost, (e) => e), cost);
  assert.equal((await readClaudeUsage(report)).windows.fiveHour.remaining, 78);
  await measure(fake, { changed: ['rateLimits', 'cost'], rateLimits: limits }, (e) => e);
  assert.equal((await readClaudeUsage(report)).windows.fiveHour.remaining, 70);
  assert.doesNotThrow(() => register((kind) => { if (kind === 'session.measure') throw Error('舊版沒有'); }));
  await fs.writeFile(report, '{"at":');
  assert.equal(await readClaudeUsage(report), null);
  assert.deepEqual(await hooks.get('command.run')(fake), { text: '已同步到 AI 書房。' });
  assert.ok(await readClaudeUsage(report));
});
