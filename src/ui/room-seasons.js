/* 今天是哪一季、什麼節日。只看電腦的日期，農曆查內建的表，不上網。 */
(() => {
  // 2026 到 2070 年的農曆新年和中秋節（月日月日），取自 Windows 的農曆表。
  // 不用瀏覽器內建的農曆：它把 2027 和 2030 年的新年算晚或算早一天。
  const LUNAR = (''
    + '02170925 02060915 01261003 02130922 02030912 01231001 02110919 01310908 02190927 '
    + '02080916 01281004 02150924 02040913 01241002 02120920 02010910 01220928 02100917 '
    + '01301005 02170925 02060915 01261004 02140922 02020911 01230930 02110919 02010907 '
    + '02190926 02080916 01281005 02150924 02040913 01241002 02120921 02020909 01210928 '
    + '02090917 01291006 02170925 02050915 01261003 02140923 02030911 01230929 02110919 ').trim().split(' ');
  // 離某個月日差幾天
  const since = (date, year, md) => Math.round((Date.UTC(year, date.getMonth(), date.getDate()) - Date.UTC(year, Number(md.slice(0, 2)) - 1, Number(md.slice(2)))) / 864e5);
  const season = (date) => ['winter', 'spring', 'summer', 'autumn'][Math.floor((date.getMonth() + 1) % 12 / 3)];
  function holiday(date) {
    const day = (date.getMonth() + 1) * 100 + date.getDate();
    if (day === 1220) return 'birthday'; // 書房生日
    if (day >= 1218 && day <= 1225) return 'christmas';
    if (day === 1231 || day === 101) return 'newYear';
    if (day >= 1025 && day <= 1031) return 'halloween';
    const year = date.getFullYear(), row = LUNAR[year - 2026];
    if (!row) return null;
    const fromNewYear = since(date, year, row.slice(0, 4)), fromMoon = since(date, year, row.slice(4));
    if (fromNewYear >= -1 && fromNewYear <= 4) return 'lunarNewYear'; // 除夕到初五
    if (fromNewYear === 14) return 'lantern';
    if (fromMoon >= -3 && fromMoon <= 0) return 'midAutumn';
    return null;
  }
  const api = { season, holiday };
  if (typeof module !== 'undefined') module.exports = api; else window.Seasons = api;
})();
