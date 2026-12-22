const test = require('node:test');
const assert = require('node:assert/strict');
const { season, holiday } = require('../src/ui/room-seasons');
const on = (s) => holiday(new Date(s + 'T21:00'));

test('四季依月份', () => {
  const m = Array.from({ length: 12 }, (_, i) => season(new Date(2026, i, 15)));
  assert.deepEqual(m, ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter']);
});
test('固定日期的節日，生日優先於聖誕節', () => {
  assert.deepEqual(['2026-12-17', '2026-12-18', '2026-12-20', '2026-12-25', '2026-12-26', '2026-12-31', '2027-01-01', '2027-01-02', '2026-10-24', '2026-10-25', '2026-10-31', '2026-11-01'].map(on),
    [null, 'christmas', 'birthday', 'christmas', null, 'newYear', 'newYear', null, null, 'halloween', 'halloween', null]);
});
test('農曆節日每年都有，天數正確', () => {
  assert.deepEqual(['2027-02-04', '2027-02-05', '2027-02-06', '2027-02-10', '2027-02-11', '2027-02-20', '2027-02-21'].map(on),
    [null, 'lunarNewYear', 'lunarNewYear', 'lunarNewYear', null, 'lantern', null]);
  assert.deepEqual(['2026-09-21', '2026-09-22', '2026-09-25', '2026-09-26'].map(on), [null, 'midAutumn', 'midAutumn', null]);
  assert.deepEqual([on('2030-02-02'), on('2030-02-03'), on('2030-02-07'), on('2030-02-08'), on('2071-01-31')], ['lunarNewYear', 'lunarNewYear', 'lunarNewYear', null, null]);
  for (let y = 2026; y <= 2070; y++) {
    const n = {}; for (let d = new Date(y, 0, 1, 12); d.getFullYear() === y; d.setDate(d.getDate() + 1)) { const h = holiday(d); if (h) n[h] = (n[h] || 0) + 1; }
    assert.deepEqual([n.lunarNewYear, n.lantern, n.midAutumn], [6, 1, 4], String(y));
  }
});
