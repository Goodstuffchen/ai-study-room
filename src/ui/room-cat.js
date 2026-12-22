/* 書房裡的貓在哪裡、在做什麼。只算位置和姿勢，不碰畫布。 */
(() => {
  const HOME = { x: 401, y: 94 }, SEAT = [{ x: 262, y: 205 }, { x: 414, y: 194 }], DESK = [92, 213];
  const REACTIONS = ['love', 'stretch', 'tilt', 'belly'], REACT = 1800, WALK = 1400;

  // 有人等超過 5 分鐘（第二段）才去陪；兩個都在等就陪等最久的
  function companion(positions) {
    return positions.filter((p) => p.place === 'bell' && p.a.urge >= 2).sort((a, b) => a.a.since - b.a.since)[0] || null;
  }
  class RoomCat {
    constructor(random = Math.random) {
      this.random = random;
      this.key = 'home'; this.at = { ...HOME }; this.from = null; this.start = -Infinity;
      this.reaction = null; this.last = null;
    }
    goal(activity, positions, friend) {
      if (friend) return { key: 'seat' + friend.slot, ...SEAT[friend.slot] };
      if (activity?.kind === 'catJump') {
        const jump = Math.min(1, activity.progress / .22, (1 - activity.progress) / .22);
        return { key: 'jump', x: HOME.x + (DESK[activity.target] - HOME.x) * jump, y: HOME.y + 66 * jump - 29 * Math.sin(Math.PI * jump), air: jump < 1 };
      }
      const sofa = activity?.kind === 'catCurl' && positions.find((p) => p.a.id === activity.target);
      if (sofa) return { key: 'curl', x: sofa.x + 16, y: sofa.y - 15, curled: true };
      return { key: 'home', ...HOME };
    }
    update(now, positions, activity, moving) {
      const goal = this.goal(activity, positions, companion(positions));
      if (goal.key !== this.key) {
        this.key = goal.key;
        const far = Math.hypot(goal.x - this.at.x, goal.y - this.at.y) > 3;
        this.from = far ? this.at : null; this.start = now;
        if (far) this.reaction = null;
      }
      const t = this.from && moving ? Math.min(1, (now - this.start) / WALK) : 1;
      if (t === 1) this.from = null;
      let { x, y } = goal;
      if (this.from) {
        const eased = t * t * (3 - 2 * t);
        x = this.from.x + (x - this.from.x) * eased;
        y = this.from.y + (y - this.from.y) * eased - 24 * Math.sin(Math.PI * t);
      }
      this.at = { x, y };
      this.busy = !!this.from || goal.air === true;
      if (this.reaction && now - this.reaction.start >= REACT) this.reaction = null;
      return { x, y, curled: goal.curled === true && !this.from, floor: goal.key !== 'home' || !!this.from,
        pose: this.reaction?.kind || null, progress: this.reaction ? (moving ? (now - this.reaction.start) / REACT : .5) : 0 };
    }
    // 走路或正在反應時再點，不打斷。回傳有沒有開始反應
    react(now) {
      if (this.busy || this.reaction) return false;
      const options = REACTIONS.filter((k) => k !== this.last);
      this.last = options[Math.floor(this.random() * options.length)];
      this.reaction = { kind: this.last, start: now };
      return true;
    }
  }
  const api = { RoomCat, companion, REACT };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(window, api);
})();
