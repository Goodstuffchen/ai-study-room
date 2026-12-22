async function publishUsage($, limits) {
  const home = await $.env.get('USERPROFILE');
  if (!home) return '找不到 Windows 使用者資料夾。';
  limits ??= (await $.session.usage())?.rateLimits;
  const windows = [];
  for (const limit of limits ?? []) {
    if (limit.kind !== 'five_hour' && limit.kind !== 'seven_day') continue;
    if (!Number.isFinite(limit.percentUsed) || limit.percentUsed < 0 || limit.percentUsed > 100) continue;
    windows.push({ kind: limit.kind, percentUsed: limit.percentUsed, resetsAt: limit.resetsAt ?? null });
  }
  if (!windows.length) return 'Claude 這個對話目前沒有可同步的訂閱額度。';
  await $.fs.write(home + '/.ai-study/data/claude-usage.json', JSON.stringify({ at: Date.now(), windows }));
  return '已同步到 AI 書房。';
}

export function register(on) {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'study-quota', description: '將目前的訂閱額度同步到 AI 書房' }).catch(() => {});
    const result = await next(e);
    await publishUsage($).catch(() => {});
    return result;
  });
  on('turn.complete', async ($, e, next) => {
    const result = await next(e);
    if (e.agentId === undefined && !e.isAborted) {
      await publishUsage($).catch(() => {});
    }
    return result;
  });
  on('command.run', { command: 'study-quota' }, async ($) => {
    const text = await publishUsage($).catch(() => '無法寫入額度。請確認 AI 書房已啟動。');
    return { text };
  });
  // 工作途中額度每變動 1% 就寫一次。舊版 Claude 沒有這個時機，就只在做完一輪時更新
  try {
    on('session.measure', async ($, e, next) => {
      const result = await next(e);
      if (e.changed?.includes('rateLimits')) await publishUsage($, e.rateLimits).catch(() => {});
      return result;
    });
  } catch { /* 沿用原本的更新時機 */ }
}
