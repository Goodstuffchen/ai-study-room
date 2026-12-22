(() => {
  const PROVIDERS = { claude: 'Claude', codex: 'Codex' };
  const PERIODS = { fiveHour: '5 小時', weekly: '每週' };
  const stamp = (time) => new Intl.DateTimeFormat('zh-TW', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(time));
  const percent = (w) => !w || w.expired ? '—' : w.remaining + '%';
  function compact(container, providers, narrow) {
    container.replaceChildren();
    for (const [key, provider] of Object.entries(PROVIDERS)) {
      if (!providers?.[key]) continue;
      const row = document.createElement('span'), name = document.createElement('b');
      row.className = 'quota-line';
      name.textContent = provider;
      row.append(name);
      for (const [period, label] of Object.entries(PERIODS)) {
        const data = providers?.[key]?.windows?.[period], value = document.createElement('span');
        value.textContent = (narrow ? period === 'weekly' ? '週 ' : '5h ' : label + ' ') + percent(data);
        value.title = data?.expired ? '已重置，等下一輪更新' : !data ? '目前沒有額度資料' : `剩餘 ${data.remaining}%`;
        if (data?.remaining <= 10 && !data.expired) value.className = 'quota-low';
        row.append(value);
      }
      container.append(row);
    }
  }
  window.UsageUI = { PROVIDERS, PERIODS, stamp, percent, compact };
})();
