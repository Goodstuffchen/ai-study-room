/* 書房裡的貓在哪裡、在做什麼、摸牠會怎樣。只算位置和姿勢，不碰畫布。 */
(() => {
  const MIN = 60e3, HOME = { x: 401, y: 94 }, SEAT = [{ x: 262, y: 205 }, { x: 414, y: 194 }];
  const DESK = [{ x: 92, y: 160 }, { x: 213, y: 160 }], SUN = { x: 338, y: 176 }, FIRE = { x: 131, y: 150 };
  const REACTIONS = ['love', 'stretch', 'tilt', 'belly'], REACT = 1800;
  // 按住超過半秒才算摸，之後依序放鬆、呼嚕、趴下、睡著
  const HOLD = 500, STAGES = [[30e3, 'sleep'], [10e3, 'melt'], [3000, 'purr'], [HOLD, 'squint']], SLEEP = 5 * MIN, CHASE = 12e3;
  // 每個地方和每件事待多久
  const STAY = { desk: [1.5 * MIN, 3 * MIN], curl: [3 * MIN, 6 * MIN], sun: [3 * MIN, 6 * MIN], fire: [4 * MIN, 8 * MIN] };
  const IDLE = { sit: [30e3, 80e3], watch: [60e3, 150e3], nap: [3 * MIN, 8 * MIN], groom: [10e3, 18e3] };

  // 有人等超過 5 分鐘（第二段）才去陪；兩個都在等就陪等最久的
  function companion(positions) {
    return positions.filter((p) => p.place === 'bell' && p.a.urge >= 2).sort((a, b) => a.a.since - b.a.since)[0] || null;
  }
  // 過場中的角色也可能正要回桌子，先讓出來
  const freeDesk = (positions, slot) => !positions.some((p) => p.slot === slot && (p.place === 'desk' || p.place === 'walk'));

  class RoomCat {
    constructor(random = Math.random) {
      this.random = random;
      this.key = 'home'; this.spot = { ...HOME }; this.at = { ...HOME }; this.from = null; this.start = -Infinity; this.took = 1400;
      this.reaction = null; this.last = null;
      this.idle = null; this.trip = null; this.nextTrip = null;
      this.pet = null; this.sleepUntil = -1; this.lingerUntil = -1; this.stayUntil = -1; this.sleptAt = null;
    }
    between([min, max]) { return min + this.random() * (max - min); }
    choose(options) {
      let r = this.random() * options.reduce((n, [, w]) => n + w, 0);
      return (options.find(([, w]) => (r -= w) < 0) || options[options.length - 1])[0];
    }
    /* ---------- 作息 ---------- */
    trips(positions, activity, env) {
      const list = [], wet = env.rain > .05 || env.snow > .05;
      if (env.sunny) list.push([{ kind: 'sun', key: 'sun', ...SUN }, 3]);
      if (env.fire) list.push([{ kind: 'fire', key: 'fire', ...FIRE }, wet ? 5 : 2]);
      const slot = [0, 1].find((s) => freeDesk(positions, s));
      if (slot !== undefined) list.push([{ kind: 'desk', key: 'desk' + slot, slot, ...DESK[slot] }, 1]);
      const friend = positions.find((p) => p.place === 'sofa' && p.a.status === 'rest');
      if (friend && !['tea', 'chess'].includes(activity?.kind)) list.push([{ kind: 'curl', key: 'curl', who: friend.a.id, x: friend.x + 16, y: friend.y - 15 }, 2]);
      return list;
    }
    canStay(trip, positions, env) {
      if (trip.kind === 'sun') return env.sunny === true;
      if (trip.kind === 'fire') return env.fire === true;
      if (trip.kind === 'desk') return freeDesk(positions, trip.slot);
      return positions.some((p) => p.a.id === trip.who && p.place === 'sofa' && p.a.status === 'rest');
    }
    plan(now, positions, activity, env, held) {
      // 剛打開書房時，當作牠本來就過了一陣子
      this.nextTrip ??= now + this.between([MIN, 15 * MIN]);
      const ended = this.trip && !this.canStay(this.trip, positions, env), crowded = ended && this.trip.kind === 'desk';
      if (this.trip && (crowded || (!held && (ended || now >= this.trip.until)))) {
        this.trip = null; this.nextTrip = now + this.between([10 * MIN, 20 * MIN]);
        if (crowded) { this.pet = null; this.sleepUntil = -1; }
      }
      if (held || this.trip || this.reaction || now < this.nextTrip) return;
      const list = this.trips(positions, activity, env);
      if (!list.length) { this.nextTrip = now + MIN; return; }
      const trip = this.choose(list);
      this.trip = { ...trip, start: now, until: now + this.between(STAY[trip.kind]) };
    }
    idlePose(now, env) {
      if (!this.idle || now >= this.idle.until) {
        const wet = env.rain > .05 || env.snow > .05;
        const list = [['sit', 2], ['watch', wet ? 6 : env.falling ? 2 : 1], ['nap', env.dark ? 2 : .5], ['groom', 2]].filter(([k]) => k !== this.idle?.kind);
        const kind = this.choose(list);
        this.idle = { kind, until: now + this.between(IDLE[kind]) };
      }
      return this.idle.kind;
    }
    placePose(now, env, age) {
      if (this.key === 'home') return this.idlePose(now, env);
      if (this.key === 'sun') return age < CHASE && !env.still ? 'chase' : 'melt';
      if (this.key === 'fire') return age < 40e3 ? 'melt' : 'nap';
      if (this.key === 'curl') return 'nap';
      return this.key.startsWith('desk') && Math.floor(age / 20e3) % 3 === 1 ? 'groom' : 'sit';
    }
    /* ---------- 摸貓 ---------- */
    depth(now) {
      if (!this.pet) return 0;
      const held = now - this.pet.start;
      return this.pet.base + held + Math.min(this.pet.bonus, held * .8); // 來回滑最多快到 1.8 倍
    }
    stage(now) { const d = this.depth(now); return STAGES.find(([ms]) => d >= ms)?.[1] || null; }
    press(now) {
      if (this.busy) return false;
      this.pet = { start: now, bonus: 0, base: now < this.sleepUntil ? STAGES[0][0] : 0 };
      return true;
    }
    stroke(distance) { if (this.pet) this.pet.bonus += Math.max(0, distance) * 12; }
    // waiting：有人等著牠去陪。回傳 true 代表只是點一下
    release(now, waiting = false) {
      if (!this.pet) return false;
      const tap = now - this.pet.start < HOLD, stage = this.stage(now);
      this.pet = null;
      if (tap) return true;
      if (waiting && !this.key.startsWith('seat')) { this.sleepUntil = -1; this.reaction = { kind: 'stretch', start: now }; this.stayUntil = now + REACT; }
      else if (stage === 'sleep') this.sleepUntil = now + SLEEP;
      else this.lingerUntil = now + 1200;
      return false;
    }
    // 呼嚕聲多大。睡著後 15 秒內慢慢變小
    purr(now) {
      const stage = this.stage(now);
      if (stage !== 'sleep') this.sleptAt = null;
      if (stage === 'purr' || stage === 'melt') return Math.min(1, .35 + (this.depth(now) - 3000) / 6000);
      if (stage !== 'sleep' || this.pet.base) return 0;
      this.sleptAt ??= now;
      return Math.max(0, 1 - (now - this.sleptAt) / 15e3);
    }
    update(now, positions, activity, moving, env = {}) {
      const friend = companion(positions);
      if (this.pet && this.stage(now)) this.reaction = null;
      if (this.reaction && now - this.reaction.start >= (this.reaction.ms || REACT)) this.reaction = null;
      const pinned = !!this.pet || now < this.stayUntil; // 正在摸牠時，等放開才去陪
      const going = friend && !pinned;
      if (going) {
        if (this.key !== 'seat' + friend.slot) this.sleepUntil = this.lingerUntil = -1;
        this.trip = null; this.nextTrip = Math.max(this.nextTrip ?? 0, now + 3 * MIN);
      } else this.plan(now, positions, activity, env, pinned || now < this.sleepUntil || !!friend);
      let goal = going ? { key: 'seat' + friend.slot, ...SEAT[friend.slot] } : this.trip || { key: 'home', ...HOME };
      // 陽光先亮起來，牠才過去；陪人陪到一半被摸或睡著，也先留在原地
      const early = this.trip?.kind === 'sun' && this.key !== 'sun' && now - this.trip.start < 2500 && moving;
      if (early || (!going && this.key.startsWith('seat') && (pinned || now < this.sleepUntil))) goal = { key: this.key, ...this.spot };
      if (goal.key !== this.key) {
        this.key = goal.key; this.spot = { x: goal.x, y: goal.y };
        const far = Math.hypot(goal.x - this.at.x, goal.y - this.at.y);
        this.from = far > 3 ? this.at : null; this.start = now;
        this.took = Math.max(1400, Math.min(2600, far / .13));
        if (far > 3) { this.reaction = null; this.idle = null; this.lingerUntil = -1; }
      }
      const t = this.from && moving ? Math.min(1, (now - this.start) / this.took) : 1;
      if (t === 1) this.from = null;
      let { x, y } = this.spot;
      if (this.from) {
        const eased = t * t * (3 - 2 * t);
        x = this.from.x + (x - this.from.x) * eased;
        y = this.from.y + (y - this.from.y) * eased - 24 * Math.sin(Math.PI * t);
      }
      this.at = { x, y };
      this.busy = !!this.from;
      const age = Math.max(0, now - this.start - this.took), stage = this.stage(now);
      const pose = this.busy ? 'walk' : this.reaction?.kind || stage
        || (now < this.sleepUntil ? 'sleep' : now < this.lingerUntil ? 'squint' : this.placePose(now, env, age));
      return { x, y, pose, age, idle: pose === 'sit', touched: !!this.reaction || !!stage, left: this.busy && this.spot.x < x, hearts: stage === 'melt', tap: env.rain > .05,
        floor: this.busy || !['home', 'fire'].includes(this.key), // 火爐在書桌後面，要先畫
        sun: this.trip?.kind === 'sun',
        progress: this.reaction ? (moving ? (now - this.reaction.start) / (this.reaction.ms || REACT) : .5) : 0 };
    }
    get onSofa() { return this.trip?.kind === 'curl'; }
    // 點一下。走路或正在反應時再點，不打斷；睡著時只睜眼看一下。回傳有沒有開始反應
    react(now) {
      if (this.busy || this.reaction) return false;
      if (now < this.sleepUntil) { this.reaction = { kind: 'peek', start: now, ms: 1500 }; return true; }
      const options = REACTIONS.filter((k) => k !== this.last);
      this.last = options[Math.floor(this.random() * options.length)];
      this.reaction = { kind: this.last, start: now };
      return true;
    }
  }
  const api = { RoomCat, companion, REACT, REACTIONS };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(window, api);
})();
