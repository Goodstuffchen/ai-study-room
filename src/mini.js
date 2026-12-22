// 小窗書房的大小和位置。只算數字，不碰視窗。
const RATIO = 9 / 16, ART = 480, SNAP = 18, GAP = 12;
const clamp = (n, a, b) => Math.max(a, Math.min(n, Math.max(a, b)));

// 寬度限制在名片大小到螢幕一半；接近畫面的整數倍時靠過去，像素最清楚
function sizeFor(want, { bounds, scaleFactor }) {
  const one = ART / scaleFactor, max = Math.floor(bounds.width / 2), width = clamp(want, Math.max(300, one), max);
  const crisp = one * Math.max(1, Math.round(width / one));
  const w = Math.round(crisp <= max && Math.abs(width - crisp) <= crisp * .06 ? crisp : width);
  return { width: w, height: Math.round(w * RATIO) };
}
// 記住的位置不在任何螢幕裡時，會移回看得到的地方；沒記過就放右下角
function place(saved, display) {
  const wa = display.workArea, size = sizeFor(saved?.width ?? ART / display.scaleFactor, display);
  const x = saved ? saved.x : wa.x + wa.width - size.width - GAP, y = saved ? saved.y : wa.y + wa.height - size.height - GAP;
  return { x: Math.round(clamp(x, wa.x, wa.x + wa.width - size.width)), y: Math.round(clamp(y, wa.y, wa.y + wa.height - size.height)), ...size };
}
// 放開時靠近邊緣就貼齊
function settle(b, { workArea: wa }) {
  const edge = (n, low, high) => (Math.abs(n - low) < SNAP ? low : Math.abs(n - high) < SNAP ? high : n);
  return { ...b, x: edge(b.x, wa.x, wa.x + wa.width - b.width), y: edge(b.y, wa.y, wa.y + wa.height - b.height) };
}
// 拉一個角落，對面那個角不動
function resize(start, corner, dx, dy, display) {
  const west = corner.includes('w'), north = corner.includes('n');
  const byX = start.width + (west ? -dx : dx), byY = (start.height + (north ? -dy : dy)) / RATIO;
  const size = sizeFor(Math.abs(byX - start.width) >= Math.abs(byY - start.width) ? byX : byY, display);
  return { x: west ? start.x + start.width - size.width : start.x, y: north ? start.y + start.height - size.height : start.y, ...size };
}
// 小卡放在小窗旁邊：先左右，放不下再上下
function beside(b, { workArea: wa }, width, height) {
  const fit = (n, start, len, own) => Math.round(clamp(n, start + 8, start + len - own - 8));
  const y = fit(b.y + b.height - height, wa.y, wa.height, height), x = fit(b.x + b.width - width, wa.x, wa.width, width);
  if (b.x - width - 8 >= wa.x) return { x: b.x - width - 8, y };
  if (b.x + b.width + width + 8 <= wa.x + wa.width) return { x: b.x + b.width + 8, y };
  if (b.y - height - 8 >= wa.y) return { x, y: b.y - height - 8 };
  return { x, y: fit(b.y + b.height + 8, wa.y, wa.height, height) };
}
module.exports = { sizeFor, place, settle, resize, beside };
