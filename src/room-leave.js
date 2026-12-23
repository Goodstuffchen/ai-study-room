// 全螢幕書房什麼時候收回窄條：只有書房所在的螢幕被切走才收，在別的螢幕工作時留著。
const DESKTOP = new Set(['Progman', 'WorkerW']); // 橫跨所有螢幕；書房蓋滿自己的螢幕，點得到的一定是別的螢幕
const PASSING = new Set(['XamlExplorerHostIslandWindow', 'ForegroundStaging', 'MultitaskingViewFrame']); // Alt + Tab 之類的切換畫面

// front：最前面的視窗 { cls, same }；null 是正在切換，undefined 是問不到
function placeOf(front) {
  if (front === undefined) return 'unknown';
  if (front === null || PASSING.has(front.cls)) return 'passing';
  return front.same && !DESKTOP.has(front.cls) ? 'same' : 'other';
}
function leaves(place, displays) { return displays < 2 || place === 'same' || place === 'unknown'; }
module.exports = { placeOf, leaves };
