// 顯示一段時間就收起來；滑鼠停在上面時暫停計時
window.linger = (el, ms, done) => {
  el.stopLinger?.();
  let left = ms, since = 0, timer = null;
  const pause = () => { if (timer === null) return; clearTimeout(timer); timer = null; left -= Date.now() - since; };
  const go = () => { if (timer !== null) return; since = Date.now(); timer = setTimeout(() => { el.stopLinger(); done(); }, Math.max(0, left)); };
  el.stopLinger = () => { clearTimeout(timer); el.removeEventListener('pointerenter', pause); el.removeEventListener('pointerleave', go); el.stopLinger = null; };
  el.addEventListener('pointerenter', pause); el.addEventListener('pointerleave', go);
  if (!el.matches(':hover')) go();
};
