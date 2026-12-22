/* 放空模式：什麼時候進入、離開，以及現在淡到幾分。不碰畫面，時間由外面傳入。 */
(() => {
  const FADE_IN = 3000, FADE_OUT = 500, NUDGE = 4; // 滑鼠移動超過 4 點才算動了，桌子震一下不算
  class RoomCalm {
    constructor(now = 0) {
      this.mode = null; // auto：停 1 分鐘自己進入；manual：使用者按的
      this.touched = now; this.spot = null;
      this.from = 0; this.changed = -Infinity;
    }
    level(now, still = false) {
      const goal = this.mode ? 1 : 0;
      const t = still ? 1 : Math.max(0, Math.min(1, (now - this.changed) / (goal ? FADE_IN : FADE_OUT)));
      return this.from + (goal - this.from) * t * t * (3 - 2 * t);
    }
    set(mode, now) {
      if (mode === this.mode) return false;
      this.from = this.level(now); this.changed = now;
      this.mode = mode; this.touched = now;
      return true;
    }
    // 點擊、按鍵、滾輪。回傳是不是因此離開了放空
    touch(now) { this.touched = now; return this.mode === 'auto' && this.set(null, now); }
    // 畫面變動時瀏覽器會補送座標相同的滑鼠事件，所以要比對位置
    move(now, x, y) {
      if (this.spot && Math.hypot(x - this.spot.x, y - this.spot.y) < NUDGE) return false;
      const first = !this.spot;
      this.spot = { x, y };
      return first ? false : this.touch(now);
    }
    // 該不該自動進入。條件不符時重新計時
    rest(now, allowed, after) {
      if (this.mode) return false;
      if (!allowed) { this.touched = now; return false; }
      return now - this.touched >= after && this.set('auto', now);
    }
  }
  if (typeof module !== 'undefined') module.exports = { RoomCalm, FADE_IN, FADE_OUT }; else window.RoomCalm = RoomCalm;
})();
