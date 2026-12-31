// On-screen match controls: a joystick on the left and four action buttons on the right.
// Keyboard works too (arrows/WASD, J pass, K through, L shoot, Shift sprint).

const $ = (id) => document.getElementById(id);
const RADIUS = 52;          // joystick travel in pixels
const CHARGE_MS = 650;      // hold SHOOT this long for full power
const KEYS = { KeyJ: 'pass', KeyK: 'through', KeyL: 'shoot', Space: 'shoot', ShiftLeft: 'sprint', ShiftRight: 'sprint' };
const ARROWS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };

export class Controls {
  /** handlers: { pass(), through(down), shoot(power), sprint(down), skill() } */
  constructor(handlers) {
    this.h = handlers;
    this.root = $('pad');
    this.zone = $('stickZone'); this.base = $('stickBase'); this.knob = $('stickKnob');
    this.stick = { x: 0, y: 0 };            // screen direction, length 0..1
    this.id = null; this.keys = new Set();
    this.shootAt = 0; this.lastSprint = 0; this.attacking = null;

    this.zone.addEventListener('pointerdown', (e) => {
      if (this.id !== null) return;
      this.id = e.pointerId; this.zone.setPointerCapture?.(e.pointerId);
      // the stick appears under the thumb
      const r = this.zone.getBoundingClientRect();
      this.origin = { x: e.clientX, y: e.clientY };
      this.base.style.left = `${e.clientX - r.left}px`; this.base.style.top = `${e.clientY - r.top}px`;
      this.base.classList.add('held');
      this.drag(e);
    });
    this.zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.id) this.drag(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.zone.addEventListener(t, (e) => { if (e.pointerId === this.id) this.releaseStick(); });
    }

    for (const btn of this.root.querySelectorAll('.act')) {
      const name = btn.dataset.act;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); this.press(name, true); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, () => this.press(name, false));
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    const key = (e, down) => {
      if (this.root.classList.contains('hidden') || e.repeat) return;
      if (ARROWS[e.code]) {
        down ? this.keys.add(e.code) : this.keys.delete(e.code);
        let x = 0, y = 0;
        for (const k of this.keys) { x += ARROWS[k][0]; y += ARROWS[k][1]; }
        const l = Math.hypot(x, y);
        this.stick = l ? { x: x / l, y: y / l } : { x: 0, y: 0 };
        e.preventDefault();
      } else if (KEYS[e.code]) { this.press(KEYS[e.code], down); e.preventDefault(); }
    };
    window.addEventListener('keydown', (e) => key(e, true));
    window.addEventListener('keyup', (e) => key(e, false));
  }

  drag(e) {
    let dx = e.clientX - this.origin.x, dy = e.clientY - this.origin.y;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) { dx *= RADIUS / d; dy *= RADIUS / d; }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.stick = { x: dx / RADIUS, y: dy / RADIUS };
  }

  releaseStick() {
    this.id = null; this.stick = { x: 0, y: 0 };
    this.knob.style.transform = ''; this.base.style.left = ''; this.base.style.top = '';
    this.base.classList.remove('held');
  }

  press(name, down) {
    const btn = this.root.querySelector(`[data-act="${name}"]`);
    const was = btn.classList.contains('down');
    if (down === was) return;
    btn.classList.toggle('down', down);
    if (name === 'pass' && down) this.h.pass();
    else if (name === 'through') this.h.through(down);
    else if (name === 'shoot') {
      if (down) this.shootAt = performance.now();
      else if (this.shootAt) { this.h.shoot(this.charge()); this.shootAt = 0; btn.style.setProperty('--charge', 0); }
    } else if (name === 'sprint') {
      if (down) {
        const now = performance.now();
        if (now - this.lastSprint < 320) this.h.skill();       // double tap
        this.lastSprint = now;
      }
      this.h.sprint(down);
    }
  }

  charge() { return Math.min(1, 0.3 + (performance.now() - this.shootAt) / CHARGE_MS * 0.7); }

  /** Per frame: charge ring, stamina and attack/defence labels. */
  update(attacking, stamina) {
    if (this.shootAt) this.root.querySelector('[data-act="shoot"]').style.setProperty('--charge', this.charge());
    this.root.querySelector('[data-act="sprint"]').style.setProperty('--stamina', stamina);
    if (attacking === this.attacking) return;
    this.attacking = attacking;
    const label = attacking ? { pass: 'PASS', through: 'THROUGH', shoot: 'SHOOT', sprint: 'SPRINT & SKILLS' }
      : { pass: 'SWITCH', through: 'PRESS', shoot: 'TACKLE', sprint: 'SPRINT' };
    for (const [k, v] of Object.entries(label)) this.root.querySelector(`[data-act="${k}"] span`).textContent = v;
  }

  show(on) {
    this.root.classList.toggle('hidden', !on);
    if (!on) this.reset();
  }

  /** Let go of everything (pause, cutscenes). */
  reset() {
    this.shootAt = 0; this.keys.clear(); this.releaseStick();
    for (const btn of this.root.querySelectorAll('.act')) { btn.classList.remove('down'); btn.style.setProperty('--charge', 0); }
    this.h.through(false); this.h.sprint(false);
  }
}
