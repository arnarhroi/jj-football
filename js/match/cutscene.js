// Match "director": keeps a rolling recording of play, then stages goal celebrations and replays.
// It only moves players while the engine is paused after a goal; the following kick-off resets them.
import { HW, HL } from './engine.js';

const RATE = 1 / 30;      // recording interval (s)
const KEEP = 8;           // seconds of history
const FIELDS = ['x', 'y', 'vx', 'vy', 'face', 'anim', 'slide', 'dive', 'stun', 'kick'];
const STYLES = ['kneeslide', 'jump', 'plane', 'dance'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
function lerpAngle(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

export class Recorder {
  constructor() { this.frames = []; this.acc = 0; this.time = 0; }

  capture(m) {
    const b = m.ball;
    return {
      t: this.time,
      p: m.all.map((p) => FIELDS.map((f) => +p[f] || 0)),
      b: [b.x, b.y, b.z, b.vx, b.vy],
      owner: b.owner,
    };
  }

  tick(m, dt) {
    this.time += dt; this.acc += dt;
    if (this.acc < RATE) return;
    this.acc %= RATE;
    this.frames.push(this.capture(m));
    while (this.frames.length && this.frames[0].t < this.time - KEEP) this.frames.shift();
  }

  clear() { this.frames = []; }

  /** Put the recorded moment `t` (interpolated) back onto the live players and ball. */
  static apply(m, frames, t) {
    let i = 1;
    while (i < frames.length - 1 && frames[i].t < t) i++;
    const a = frames[i - 1], c = frames[i];
    const k = clamp((t - a.t) / (c.t - a.t || 1), 0, 1);
    m.all.forEach((p, n) => {
      FIELDS.forEach((f, j) => {
        const va = a.p[n][j], vc = c.p[n][j];
        p[f] = f === 'face' ? lerpAngle(va, vc, k) : lerp(va, vc, k);
      });
      p.pose = null;
    });
    const B = m.ball;
    [B.x, B.y, B.z, B.vx, B.vy] = a.b.map((v, j) => lerp(v, c.b[j], k));
    B.owner = k < 0.5 ? a.owner : c.owner;
  }
}

export class GoalShow {
  /**
   * m: the match; rec: Recorder; team: who scored; scorer: player (may be null).
   * hooks: { onCelebrate(), onReplay(n), onEnd() }
   */
  constructor(m, rec, team, scorer, hooks) {
    this.m = m; this.team = team; this.hooks = hooks;
    this.frames = rec.frames.slice();
    this.scorer = scorer && scorer.team === team ? scorer
      : team.players.reduce((a, p) => (!p.isGK && (!a || Math.abs(p.y - m.ball.y) < Math.abs(a.y - m.ball.y)) ? p : a), null);
    this.side = Math.sign(m.oppY(team));           // which end the goal went in
    this.style = STYLES[(Math.random() * STYLES.length) | 0];
    this.saved = rec.capture(m);
    const s = this.scorer;
    const corner = s.x >= 0 ? 1 : -1;
    this.spot = { x: clamp(s.x + corner * 12, -(HW - 9), HW - 9), y: this.side * (HL - 6) };
    this.mates = team.players.filter((p) => p !== s && !p.isGK)
      .sort((a, c) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(c.x - s.x, c.y - s.y));
    this.phase = 'celebrate'; this.t = 0; this.clip = 0; this.done = false;
    this.snap = true;
    hooks.onCelebrate?.();
  }

  run(p, tx, ty, speed, dt) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    const v = d < 0.15 ? 0 : Math.min(speed, d * 3);
    p.vx = d ? dx / d * v : 0; p.vy = d ? dy / d * v : 0;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.anim += v * dt * 1.6;
    if (v > 0.5) p.face = lerpAngle(p.face, Math.atan2(p.vy, p.vx), Math.min(1, dt * 10));
    return d;
  }

  celebrate(dt) {
    const s = this.scorer, t = this.t, m = this.m;
    for (const p of m.all) { p.slide = 0; p.dive = 0; p.stun = 0; p.kick = 0; }
    // scorer: sprint to the corner, then the signature move
    if (!this.arrived) {
      const d = this.run(s, this.spot.x, this.spot.y, this.style === 'kneeslide' ? 9.5 : 8, dt);
      s.pose = { type: this.style === 'plane' ? 'plane' : 'run', t };
      if (d < (this.style === 'kneeslide' ? 3.5 : 0.8) || t > 3) { this.arrived = t; this.slideV = { x: s.vx, y: s.vy }; }
    } else {
      const u = t - this.arrived;
      if (this.style === 'kneeslide') {
        const k = Math.max(0, 1 - u / 1.1);
        s.x = clamp(s.x + this.slideV.x * k * dt, -HW - 2, HW + 2); s.y = clamp(s.y + this.slideV.y * k * dt, -HL - 1.5, HL + 1.5);
      }
      s.vx = s.vy = 0;
      // turn to the crowd
      s.face = lerpAngle(s.face, Math.atan2(-this.spot.y * 0.4, -this.spot.x), Math.min(1, dt * 4));
      s.pose = { type: this.style, t: u };
    }
    // team-mates chase and mob
    this.mates.forEach((p, i) => {
      if (t < 0.25 + i * 0.08) return;
      const near = i < 4;
      const a = i * 1.6 + 0.6;
      const tx = near ? s.x + Math.cos(a) * 1.5 : s.x + Math.cos(a) * (4 + i * 0.4);
      const ty = near ? s.y + Math.sin(a) * 1.5 - this.side * 0.8 : s.y - this.side * (3 + i * 0.6);
      const d = this.run(p, tx, ty, near ? 10.5 : 8, dt);
      p.pose = d < 1.2 ? { type: 'cheer', t: t + i * 0.3 } : null;
      if (d < 1.2) p.face = lerpAngle(p.face, Math.atan2(s.y - p.y, s.x - p.x), Math.min(1, dt * 8));
    });
    this.team.gk.pose = { type: 'cheer', t };
    this.team.gk.vx = this.team.gk.vy = 0;
    for (const p of this.team.opp.players) { p.vx = p.vy = 0; p.pose = { type: 'dejected', t }; }
  }

  update(dt) {
    if (this.done) return;
    this.t += dt;
    if (this.phase === 'celebrate') {
      this.celebrate(dt);
      if (this.t > 6) this.startReplay(1);
    } else {
      // two angles of the build-up, in slow motion around the strike
      const slow = this.playT > this.goalT - 1.4 ? 0.4 : 0.85;
      this.playT += dt * slow;
      Recorder.apply(this.m, this.frames, this.playT);
      if (this.playT >= this.endT) {
        if (this.clip === 1) this.startReplay(2); else this.finish();
      }
    }
  }

  startReplay(n) {
    if (this.frames.length < 10) { this.finish(); return; }
    this.phase = 'replay'; this.clip = n; this.snap = true;
    const last = this.frames[this.frames.length - 1].t;
    this.endT = last;
    this.goalT = last - 0.8;
    this.playT = Math.max(this.frames[0].t, this.goalT - (n === 1 ? 3.6 : 1.6));
    Recorder.apply(this.m, this.frames, this.playT);
    this.hooks.onReplay?.(n);
  }

  /** Tap: celebration -> replay -> back to the match. */
  skip() {
    if (this.done) return;
    if (this.phase === 'celebrate') { if (this.t > 0.6) this.startReplay(1); } else this.finish();
  }

  camera() {
    const b = this.m.ball;
    if (this.phase === 'celebrate') return { type: 'celebrate', x: this.scorer.x, y: this.scorer.y, t: this.t, side: this.side };
    return { type: this.clip === 1 ? 'low' : 'behindGoal', x: b.x, y: clamp(b.y, -HL - 1, HL + 1), side: this.side };
  }

  finish() {
    if (this.done) return;
    this.done = true;
    Recorder.apply(this.m, [this.saved, { ...this.saved, t: this.saved.t + 1 }], this.saved.t);
    for (const p of this.m.all) p.pose = null;
    this.hooks.onEnd?.();
  }
}
