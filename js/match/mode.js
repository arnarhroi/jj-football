// Runs a match on screen: input (tap / swipe / hold), HUD, sound, banners.
import { Match } from './engine.js';
import { MatchRenderer } from './render.js';
import { sfx, crowdLevel } from '../audio.js';
import { Commentator } from './commentary.js';
import { Recorder, GoalShow } from './cutscene.js';
import { calledName } from './lines.js';
import { Controls } from './controls.js';

const $ = (id) => document.getElementById(id);

export class MatchScreen {
  constructor() {
    this.cv = $('matchCanvas');       // 2D pitch, or the transparent overlay in 3D
    this.cv3d = $('match3d');         // WebGL canvas for the 3D view
    this.r2d = new MatchRenderer(this.cv);
    this.r3d = null;
    this.r = this.r2d;
    this.active = false;
    this.paused = false;
    this.ptr = null;
    this.uiState = { swipe: null, steer: null, tapMark: null };
    window.addEventListener('resize', () => this.r.resize());
    this.cv.addEventListener('pointerdown', (e) => this.down(e));
    this.cv.addEventListener('pointermove', (e) => this.move(e));
    this.cv.addEventListener('pointerup', (e) => this.up(e));
    this.cv.addEventListener('pointercancel', () => this.cancel());
    this.com = new Commentator((t) => { $('mCaption').textContent = t; });
    $('mSkip').onclick = () => this.skip();
    const live = () => this.active && !this.paused && !this.uiState.cinematic;
    this.pad = new Controls({
      pass: () => live() && this.m.userPass(),
      through: (down) => {
        if (!this.m) return;
        this.m.input.press = down;                      // when defending: send a second man
        if (down && live()) this.m.userThrough();
      },
      shoot: (power) => live() && this.m.userShoot(power),
      sprint: (down) => { if (this.m) this.m.input.sprint = down; },
      skill: () => live() && this.m.userSkill(),
    });
    $('matchPauseBtn').onclick = () => this.pause(true);
    $('mResume').onclick = () => { sfx('click'); this.pause(false); };
    $('mQuit').onclick = () => { sfx('click'); this.stop(); this.onQuit?.(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.active) this.pause(true); });
  }

  /** Load the 3D renderer on first use. Returns null if WebGL isn't available. */
  async get3D() {
    if (this.r3d) return this.r3d;
    if (this.no3d) return null;
    try {
      const mod = await import('./render3d.js');
      this.r3d = new mod.Match3DRenderer(this.cv3d, this.cv);
    } catch (err) {
      console.warn('3D view unavailable, using 2D', err);
      this.no3d = true;
    }
    return this.r3d;
  }

  /** opts: match options (see Match) + { settings, view: '2d' | '3d', onEnd(result), onQuit() } */
  async start(opts) {
    // must happen before the first await, while still inside the tap that started the match
    this.com.enabled = opts.settings.commentary !== false;
    this.com.voice = !!opts.settings.sound;
    this.r = (opts.view !== '2d' && await this.get3D()) || this.r2d;
    const is3d = this.r !== this.r2d;
    if (is3d) this.r.camMode = opts.view === 'behind' ? 'behind' : 'side';
    this.buttons = opts.controls !== 'touch';
    this.cv3d.classList.toggle('hidden', !is3d);
    this.cv.classList.toggle('overlay', is3d);
    this.settings = opts.settings;
    this.onEnd = opts.onEnd; this.onQuit = opts.onQuit;
    this.m = new Match({ ...opts, buttons: this.buttons, onEvent: (t, d) => this.event(t, d) });
    this.uiState.miniTop = this.buttons;
    $('matchHud').classList.toggle('padded', this.buttons);
    this.r.resize();
    this.r.follow(this.m, 0, true);
    this.active = true; this.paused = false; this.ended = false;
    this.cv.classList.remove('hidden');
    $('matchHud').classList.remove('hidden');
    $('matchPause').classList.add('hidden');
    const [h, a] = this.m.teams;
    $('mhHome').textContent = h.short; $('mhAway').textContent = a.short;
    $('mhHomeKit').style.background = h.kit[0]; $('mhAwayKit').style.background = a.kit[0];
    this.updateHud();
    this.rec = new Recorder();
    this.show = null; this.pending = null; this.prevOwner = null; this.quiet = 0; this.goals = new Map();
    this.cinema(false);
    crowdLevel(0.09);
    const match = this.m;
    const squads = [...h.players, ...a.players].map((p) => calledName(p.name));
    this.com.prepare([h.name, a.name], squads).then(() => {
      if (this.m === match && this.active && this.intro !== null) this.com.say('intro', {}, 2, ['introCo']);
    });
    this.intro = 0;
    this.banner(`${h.short} v ${a.short}`, `${h.name} · ${a.name}`, 'meh', 3.2);
    $('mHint').textContent = '';
    if (this.r.cinematic) { this.cinema(true); this.r.cinematic({ type: 'intro', t: 0 }, 0, true); }
    else this.intro = 3.4;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  stop() {
    this.active = false;
    this.com.stop();
    this.r3d?.calm();
    this.cinema(false);
    this.pad.show(false);
    this.cv.classList.add('hidden');
    this.cv3d.classList.add('hidden');
    $('matchHud').classList.add('hidden');
    $('matchPause').classList.add('hidden');
    crowdLevel(0.05);
  }

  pause(p) {
    if (!this.active || this.ended) return;
    this.paused = p;
    $('matchPause').classList.toggle('hidden', !p);
    if (p) { this.cancel(); this.pad.reset(); this.com.stop(); }
    else this.last = performance.now();
  }

  frame(now) {
    if (!this.active) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused) {
      if (this.intro !== null) this.playIntro(dt);
      else if (this.show) this.playShow(dt);
      else this.playMatch(now, dt);
      if (this.uiState.tapMark) this.uiState.tapMark.t -= dt * 2;
      this.updateHud();
      if (this.m.state === 'full' && !this.ended) this.finish();
    }
    this.r.draw(this.m, this.uiState);
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Pre-match fly-over of the stadium (tap to skip). */
  playIntro(dt) {
    this.intro += dt;
    if (this.r.cinematic) this.r.cinematic({ type: 'intro', t: this.intro }, dt);
    if (this.intro < 4) return;
    this.intro = null;
    this.cinema(false);
    this.r.follow(this.m, 0, true);
    this.banner('KICK OFF', '', 'meh', 1.2);
    this.showPad();
    this.hint(this.buttons ? 'Stick to move · Hold SHOOT for power · Double-tap SPRINT for a skill' : 'Tap a team-mate to pass · Swipe to shoot · Hold to run', 7);
    sfx('whistle'); crowdLevel(0.07);
    this.com.say('kickoff', {}, 2);
  }

  playShow(dt) {
    const show = this.show;
    show.update(dt);
    if (show.done) return;
    if (this.r.cinematic) { this.r.cinematic(show.camera(), dt, show.snap); show.snap = false; }
    else {
      // top-down view: stay with the scorer, then with the ball in the replay
      const c = show.camera();
      this.r.follow({ ball: { x: c.x, y: c.y, vx: 0, vy: 0 }, poss: null }, dt);
    }
  }

  playMatch(now, dt) {
      // holding a finger still (or dragging slowly) steers the controlled player
      const p = this.ptr;
      if (p && !p.steering && now - p.t0 > 200) {
        const recent = p.pts.filter((q) => now - q.t < 120);
        const moved = recent.length > 1 ? Math.hypot(recent[recent.length - 1].x - recent[0].x, recent[recent.length - 1].y - recent[0].y) : 0;
        if (moved < 30) p.steering = true;
      }
      if (p && p.steering) {
        const w = this.r.toWorld(p.cx, p.cy);
        this.m.userSteer(w); this.uiState.steer = w; this.uiState.swipe = null;
      }
      const m = this.m;
      if (this.buttons) this.drivePad();
      m.update(dt);
      for (const p of m.all) p.kick = p === m.ball.last && p.kickCD > 0.12 ? 1 : 0;
      this.r.follow(m, dt);
      if (m.state === 'play' || m.state === 'goal') this.rec.tick(m, dt);
      this.narrate(dt);
      // let the ball hit the net, then start the celebrations
      if (this.pending && m.state === 'goal' && m.stateT > 0.8) this.startShow();
  }

  startShow() {
    const m = this.m, { team, scorer, info } = this.pending;
    this.pending = null;
    this.cancel();
    this.cinema(true);
    $('mHint').textContent = '';
    const user = team === m.teams[0];
    this.show = new GoalShow(m, this.rec, team, scorer, {
      onCelebrate: () => {
        this.r3d && this.r === this.r3d && this.r3d.celebrate(m.oppY(team), [team.kit[0], team.kit[1] || team.kit[2], '#ffffff', '#ffd23f']);
        this.banner(user ? 'GOAL!' : `${team.short} SCORE`, info, user ? 'good' : 'bad', 3.4);
      },
      onReplay: (n) => {
        $('mReplay').classList.remove('hidden');
        if (n === 1) this.com.say('replay', {}, 4, ['replayCo']); // cuts over any goal chatter
      },
      onEnd: () => {
        this.show = null;
        this.cinema(false);
        this.r3d?.calm();
        this.rec.clear();
        this.prevOwner = null;
        m.stateT = 10;          // the engine now restarts from the centre
        m.acc = 0;
        this.r.follow(m, 0, true);
        this.com.say('restart', { team: team.opp.name, score: this.scoreVars() }, 1);
      },
    });
  }

  /** Turn the stick's screen direction into a direction on the pitch, whatever the camera. */
  drivePad() {
    const m = this.m, s = this.pad.stick, len = Math.hypot(s.x, s.y);
    if (len < 0.15) m.input.move = null;
    else {
      const cx = this.r.W / 2, cy = this.r.H * 0.6;
      const a = this.r.toWorld(cx, cy), b = this.r.toWorld(cx + (s.x / len) * 40, cy + (s.y / len) * 40);
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      m.input.move = { x: (b.x - a.x) / l * Math.min(1, len), y: (b.y - a.y) / l * Math.min(1, len) };
    }
    this.pad.update(m.ball.owner ? m.ball.owner.team === m.teams[0] : m.poss === m.teams[0], m.ctrl?.stamina ?? 1);
  }

  showPad() { this.pad.show(this.buttons && !this.uiState.cinematic); }

  /** Letterboxed "TV" mode for the intro, celebrations and replays. */
  cinema(on) {
    this.uiState.cinematic = on;
    $('matchHud').classList.toggle('cinema', on);
    if (!on) $('mReplay').classList.add('hidden');
    if (this.pad && this.m) this.showPad();
  }

  skip() {
    if (this.paused || !this.active) return;
    if (this.intro !== null) this.intro = 99;
    else this.show?.skip();
  }

  scoreVars() { const [h, a] = this.m.teams; return { home: h.name, hg: h.score, away: a.name, ag: a.score }; }

  /** Running commentary on who has the ball, with the odd bit of colour in quiet spells. */
  narrate(dt) {
    const m = this.m, o = m.ball.owner;
    this.quiet = this.com.busy ? 0 : this.quiet + dt;
    if (m.state !== 'play') return;
    if (o && o !== this.prevOwner) {
      this.prevOwner = o;
      const vars = { player: calledName(o.name), team: o.team.name };
      if (this.quiet > 0.8) {
        if (m.prog(o.team, o.y) > 0.72) this.com.say('attack', vars, 1);
        else if (Math.random() < 0.6) this.com.say('touch', vars, 0);
      }
    } else if (this.quiet > 9) this.com.say('colour', { team: m.poss.name }, 0);
  }

  updateHud() {
    const m = this.m;
    $('mhScore').textContent = `${m.teams[0].score} – ${m.teams[1].score}`;
    const min = m.minute();
    $('mhClock').textContent = m.state === 'half' ? 'HT' : m.state === 'full' ? 'FT' : `${min}'`;
  }

  finish() {
    this.ended = true;
    const m = this.m;
    setTimeout(() => {
      this.stop();
      this.onEnd?.({ hg: m.teams[0].score, ag: m.teams[1].score, events: m.events.map((e) => ({ side: e.team === m.teams[0] ? 0 : 1, scorer: e.scorer, minute: e.minute })) });
    }, 2200);
  }

  // ------------------------------------------------------------------ events
  event(type, d) {
    const user = this.m.teams[0];
    this.commentate(type, d);
    switch (type) {
      case 'kick': sfx('kick', d.power ?? 0.5); break;
      case 'goal': {
        sfx('net');
        const mine = d.team === user;
        if (mine) {
          sfx('cheer'); crowdLevel(0.14); setTimeout(() => crowdLevel(0.07), 2500);
          if (this.settings?.vibrate && navigator.vibrate) navigator.vibrate([30, 40, 80]);
        } else sfx('groan');
        this.pending = { team: d.team, scorer: this.m.ball.last, info: `${d.scorer} ${d.minute}'` };
        break;
      }
      case 'save': sfx('save'); this.banner(d.parry ? 'PARRIED!' : 'SAVED!', '', d.team === user ? 'good' : 'bad', 1); break;
      case 'post': sfx('post'); this.banner('OFF THE WOODWORK!', '', 'meh', 1); break;
      case 'tackle': sfx('save'); break;
      case 'half': sfx('whistle'); this.banner('HALF TIME', `${user.short} ${user.score} – ${user.opp.score} ${user.opp.short}`, 'meh', 2.5); break;
      case 'full': sfx('whistle'); this.banner('FULL TIME', `${user.short} ${user.score} – ${user.opp.score} ${user.opp.short}`, 'meh', 3); break;
      case 'whistle': sfx('whistle'); break;
      case 'corner': this.banner('CORNER', d.team.name, 'meh', 0.9); if (d.team === user) this.hint('Tap a team-mate in the box to cross it in', 4); break;
      case 'throwin': this.banner('THROW-IN', '', 'meh', 0.7); if (d.team === user) this.hint('Tap a team-mate to throw it to them', 3); break;
      case 'goalkick': this.banner('GOAL KICK', '', 'meh', 0.7); break;
      case 'miss': if (d.team === user) sfx('groan'); break;
    }
  }

  commentate(type, d) {
    const m = this.m, b = m.ball;
    const name = (p) => (p ? calledName(p.name) : 'the defender');
    switch (type) {
      case 'kick': if (b.shot) this.com.say('shot', { player: name(b.shot.by), team: b.shot.team.name }, 2); break;
      case 'goal': {
        const T = d.team, O = T.opp, og = d.scorer.includes('(OG)');
        const player = calledName(d.scorer);
        const n = og ? 0 : (this.goals.get(d.scorer) || 0) + 1;
        if (!og) this.goals.set(d.scorer, n);
        let key = 'goal';
        if (og) key = 'owngoal';
        else if (n >= 3) key = 'hattrick';
        else if (d.minute >= 85 && T.score - O.score >= 0 && T.score - O.score <= 1) key = T.score > O.score ? 'late' : 'equaliser';
        else if (n === 2) key = 'brace';
        else if (T.score + O.score === 1) key = 'opener';
        else if (T.score === O.score) key = 'equaliser';
        else if (T.score === O.score + 1) key = 'ahead';
        this.com.say(key, { player, team: T.name }, 3, og ? null : ['goalCo']);
        break;
      }
      // the keeper is the team's own, whichever way the event was raised
      case 'save': this.com.say(d.parry ? 'parry' : 'save', { player: name(d.team.gk) }, 2); break;
      case 'post': this.com.say('post', {}, 2); break;
      case 'miss': this.com.say('miss', { player: name(b.last) }, 2); break;
      case 'block': this.com.say('block', { team: d.team.name }, 1); break;
      case 'tackle': if (Math.random() < 0.3) this.com.say('tackle', { team: d.team.name }, 1); break;
      case 'corner': this.com.say('corner', { team: d.team.name }, 1); break;
      case 'half': this.com.say('half', { score: this.scoreVars() }, 3); break;
      case 'full': this.com.say('full', { score: this.scoreVars() }, 3); break;
    }
  }

  banner(main, sub, cls, dur) {
    const b = $('mBanner');
    b.querySelector('.banner-main').textContent = main;
    b.querySelector('.banner-sub').textContent = sub;
    b.className = `banner ${cls} show`;
    clearTimeout(this.bt);
    this.bt = setTimeout(() => b.classList.remove('show'), dur * 1000);
  }

  hint(t, dur) {
    $('mHint').textContent = t;
    clearTimeout(this.ht);
    if (dur) this.ht = setTimeout(() => { $('mHint').textContent = ''; }, dur * 1000);
  }

  // ------------------------------------------------------------------ input
  pt(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; }

  down(e) {
    if (this.paused || this.ptr) return;
    if (this.uiState.cinematic) { this.skip(); return; }
    if (this.buttons) return;
    const p = this.pt(e);
    this.ptr = { id: e.pointerId, t0: p.t, x0: p.x, y0: p.y, cx: p.x, cy: p.y, pts: [p], steering: false };
    this.cv.setPointerCapture?.(e.pointerId);
  }

  move(e) {
    const P = this.ptr;
    if (!P || e.pointerId !== P.id) return;
    const p = this.pt(e);
    P.cx = p.x; P.cy = p.y; P.pts.push(p);
    if (P.pts.length > 40) P.pts.shift();
    if (!P.steering) this.uiState.swipe = P.pts;
  }

  up(e) {
    const P = this.ptr;
    if (!P || e.pointerId !== P.id) return;
    this.ptr = null;
    this.uiState.swipe = null;
    if (P.steering) { this.m.userSteer(null); this.uiState.steer = null; return; }
    const p = this.pt(e);
    const dx = p.x - P.x0, dy = p.y - P.y0, d = Math.hypot(dx, dy), dur = Math.max(0.04, (p.t - P.t0) / 1000);
    if (d < 16 && dur < 0.35) {
      const w = this.r.tapPoint ? this.r.tapPoint(p.x, p.y, this.m) : this.r.toWorld(p.x, p.y);
      this.m.userTap(w);
      this.uiState.tapMark = { x: w.x, y: w.y, t: 1 };
      return;
    }
    if (d >= 30) {
      const sp = (d / Math.min(this.r.W, this.r.H)) / dur; // screen widths per second
      const power = Math.max(0, Math.min(1, (sp - 0.5) / 3.2));
      // turn the screen swipe into a direction on the pitch (matters when the camera is in 3D)
      const a = this.r.toWorld(P.x0, P.y0), c = this.r.toWorld(p.x, p.y);
      const wl = Math.hypot(c.x - a.x, c.y - a.y);
      if (wl > 1e-3) this.m.userSwipe((c.x - a.x) / wl, (c.y - a.y) / wl, power);
    }
  }

  cancel() {
    if (this.ptr?.steering) this.m.userSteer(null);
    this.ptr = null; this.uiState.swipe = null; this.uiState.steer = null;
  }
}
