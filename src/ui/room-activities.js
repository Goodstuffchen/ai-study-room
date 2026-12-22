/* 裝飾動作只使用正在顯示的角色與狀態。狀態變更時，優先顯示新狀態。 */
(() => {
  const DURATION = { catJump: 5200, tea: 4600, owlTurn: 2800, chess: 6600, mouseBooks: 4600, catCurl: 6200 };
  function available(positions, catBusy = false) {
    const options = [];
    const quiet = positions.filter((p) => p.place === 'sofa' && p.a.status === 'rest');
    const fox = quiet.find((p) => p.a.agent === 'claude'), owlRest = quiet.find((p) => p.a.agent === 'codex');
    const owl = positions.find((p) => p.a.agent === 'codex' && (p.place === 'sofa' || (p.place === 'desk' && p.a.status === 'working')));
    const helper = positions.find((p) => p.a.status === 'working' && p.a.subs?.active.length);
    // 過場中的角色也可能正在前往桌子。先讓出該桌，貓才不會擋住。
    const empty = [0, 1].find((slot) => !positions.some((p) => p.slot === slot && (p.place === 'desk' || p.place === 'walk')));
    if (empty !== undefined) options.push({ kind: 'catJump', target: empty });
    if (fox) options.push({ kind: 'tea', target: fox.a.id });
    if (owl) options.push({ kind: 'owlTurn', target: owl.a.id });
    if (fox && owlRest) options.push({ kind: 'chess', target: fox.a.id, partner: owlRest.a.id });
    if (helper) options.push({ kind: 'mouseBooks', target: helper.a.id });
    if (quiet.length) options.push({ kind: 'catCurl', target: quiet[0].a.id });
    return catBusy ? options.filter((o) => o.kind !== 'catJump' && o.kind !== 'catCurl') : options;
  }

  class RoomActivities {
    constructor(random = Math.random) {
      this.random = random;
      this.nextAt = null;
      this.last = null;
      this.active = null;
    }
    update(now, positions, moving, catBusy) {
      if (!moving) { this.active = null; this.nextAt = null; return null; }
      this.nextAt ??= now + 30000 + this.random() * 25000;
      if (!this.active && now < this.nextAt) return null;
      const options = available(positions, catBusy);
      if (this.active) {
        const { kind, target, partner, start } = this.active;
        const progress = (now - start) / DURATION[kind];
        if (progress < 1 && options.some((o) => o.kind === kind && o.target === target && o.partner === partner)) {
          return { ...this.active, progress };
        }
        this.active = null;
        this.nextAt = now + 35000 + this.random() * 75000;
        return null;
      }
      const different = options.filter((o) => o.kind !== this.last), candidates = different.length ? different : options;
      if (!candidates.length) { this.nextAt = now + 8000; return null; }
      const option = candidates[Math.floor(this.random() * candidates.length)];
      this.last = option.kind;
      this.active = { ...option, start: now };
      return { ...this.active, progress: 0 };
    }
  }
  if (typeof module !== 'undefined') module.exports = { RoomActivities, available };
  else window.RoomActivities = RoomActivities;
})();
