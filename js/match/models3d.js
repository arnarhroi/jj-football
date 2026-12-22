// Procedural footballers: jointed body, face, hair styles and kit, built from code (no model files).
// Each body segment is a single mesh with vertex colours, so 23 figures stay cheap to draw on a phone.
import * as THREE from '../vendor/three.module.min.js';

const V = THREE.Vector3;
const SKINS = ['#f3cdb0', '#e5b48c', '#c98f66', '#a06a45', '#7a4a2d', '#573420'];
const HAIRS = ['#1b120b', '#2e1d10', '#4a2e18', '#7a5128', '#b98c4e', '#101010'];
const STYLES = ['short', 'buzz', 'crop', 'curly', 'long', 'bun', 'quiff', 'bald'];

/** Stable pseudo-random numbers per player, so someone looks the same every match. */
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
}

export function lookFor(p) {
  const r = seeded(`${p.name}#${p.num}`);
  const pick = (a) => a[(r() * a.length) | 0];
  const skin = pick(SKINS), style = pick(STYLES);
  return {
    skin, style,
    hair: SKINS.indexOf(skin) > 3 ? HAIRS[r() < 0.5 ? 0 : 5] : pick(HAIRS),
    beard: r() < 0.35,
    height: 0.95 + r() * 0.1,
    build: 0.94 + r() * 0.12,
    boot: pick(['#161616', '#f4f4f4', '#e8ff3a', '#ff4d6d', '#2ec5ff']),
  };
}

// ------------------------------------------------------------------ geometry helpers
/** Collects coloured shapes and merges them into one BufferGeometry. */
class Parts {
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  add(geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const m = new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V(sx, sy, sz));
    g.applyMatrix4(m);
    const c = new THREE.Color(color);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      this.pos.push(p[i], p[i + 1], p[i + 2]);
      this.nor.push(n[i], n[i + 1], n[i + 2]);
      this.col.push(c.r, c.g, c.b);
    }
    g.dispose();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

let SPH, SPH_LO, CAP, BOX;
function shared() {
  if (SPH) return;
  SPH = new THREE.SphereGeometry(1, 16, 12);
  SPH_LO = new THREE.SphereGeometry(1, 8, 6);
  CAP = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  BOX = new THREE.BoxGeometry(1, 1, 1);
}
/** Tapered limb segment hanging down from the joint, with rounded ends. */
function limb(parts, color, y0, len, r0, r1) {
  const cyl = new THREE.CylinderGeometry(r0, r1, len, 10, 1, true);
  parts.add(cyl, color, 0, y0 - len / 2, 0);
  parts.add(SPH_LO, color, 0, y0, 0, r0, r0, r0);
  parts.add(SPH_LO, color, 0, y0 - len, 0, r1, r1, r1);
  cyl.dispose();
}

function headParts(look, keeperCap) {
  const P = new Parts();
  const { skin, hair, style } = look;
  P.add(SPH, skin, 0, 0, 0, 0.112, 0.138, 0.118);                 // skull
  P.add(SPH, skin, 0, -0.055, 0.022, 0.082, 0.07, 0.085);          // jaw
  P.add(new THREE.CylinderGeometry(0.052, 0.062, 0.12, 10), skin, 0, -0.14, -0.005);
  for (const s of [-1, 1]) {
    P.add(SPH_LO, skin, 0.112 * s, -0.005, 0, 0.018, 0.033, 0.022); // ear
    P.add(SPH_LO, '#ffffff', 0.038 * s, 0.012, 0.108, 0.018, 0.011, 0.008);
    P.add(SPH_LO, '#2a1a10', 0.037 * s, 0.012, 0.115, 0.008, 0.008, 0.005);
    P.add(BOX, hair, 0.04 * s, 0.04, 0.111, 0.042, 0.009, 0.01, 0, 0, -0.08 * s);
  }
  P.add(SPH_LO, skin, 0, -0.018, 0.117, 0.017, 0.032, 0.022);      // nose
  P.add(BOX, '#8a3f3a', 0, -0.062, 0.106, 0.045, 0.01, 0.008);     // mouth
  if (look.beard) {
    P.add(SPH, hair, 0, -0.074, 0.022, 0.082, 0.055, 0.084);
    P.add(BOX, '#8a3f3a', 0, -0.062, 0.109, 0.038, 0.009, 0.008);
  }
  const cap = (sx, sy, sz, y, tilt = -0.32) => P.add(CAP, hair, 0, y, -0.008, sx, sy, sz, tilt, 0, 0);
  if (style === 'buzz') cap(0.115, 0.135, 0.122, 0.012);
  else if (style === 'short' || style === 'crop') cap(0.122, 0.152, 0.129, 0.016);
  else if (style === 'quiff') { cap(0.121, 0.15, 0.127, 0.016); P.add(SPH, hair, 0, 0.135, 0.05, 0.075, 0.042, 0.07, -0.3); }
  else if (style === 'curly') {
    cap(0.122, 0.15, 0.128, 0.016);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, u = i / 26, ring = 0.03 + u * 0.085;
      P.add(SPH_LO, hair, Math.cos(a) * ring, 0.155 - u * u * 0.09, Math.sin(a) * ring - 0.02, 0.036, 0.034, 0.036);
    }
  } else if (style === 'long') {
    cap(0.128, 0.155, 0.134, 0.016);
    P.add(SPH, hair, 0, -0.035, -0.055, 0.125, 0.13, 0.085);
  } else if (style === 'bun') {
    cap(0.121, 0.148, 0.127, 0.016);
    P.add(SPH, hair, 0, 0.11, -0.11, 0.05, 0.05, 0.05);
  }
  if (keeperCap) P.add(CAP, keeperCap, 0, 0.02, -0.005, 0.13, 0.155, 0.135, -0.2);
  return P.build();
}

// ------------------------------------------------------------------ textures
function shirtTexture(kit, num, gloveless) {
  const [shirt, stripe] = kit;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = shirt; g.fillRect(0, 0, 256, 128);
  if (stripe) { g.fillStyle = stripe; for (let x = 8; x < 256; x += 32) g.fillRect(x, 0, 15, 128); }
  // soft fabric shading
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  const light = parseInt(shirt.slice(1, 3), 16) + parseInt(shirt.slice(3, 5), 16) + parseInt(shirt.slice(5, 7), 16) > 500;
  const ink = light ? '#111111' : '#ffffff', edge = light ? '#ffffff' : '#000000';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = edge; g.fillStyle = ink;
  // The lathe seam is at the front: u = 0.5 is the back, u = 0 / 1 the chest.
  g.font = '900 56px system-ui, sans-serif';
  g.strokeText(num, 128, 60); g.fillText(num, 128, 60);
  if (!gloveless) { g.font = '900 24px system-ui, sans-serif'; g.fillText(num, 36, 40); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ figure
/**
 * Build one footballer. Returns joints for posing:
 *  root > body > [hips > legs{leg,knee}], torso, head, arms{arm,elbow}
 * Forward is +z, feet at y = 0.
 */
export function buildFigure({ look, kit, num, keeper = false, mat, disposables }) {
  shared();
  const [shirt, , shorts, socks] = kit;
  const mesh = (geo) => { disposables.push(geo); return new THREE.Mesh(geo, mat); };
  const root = new THREE.Group();
  root.scale.setScalar(1.08 * look.height);
  const body = new THREE.Group(); root.add(body);

  const hips = new THREE.Group(); hips.position.y = 0.94; body.add(hips);
  hips.add(mesh(new Parts()
    .add(SPH, shorts, 0, 0.0, 0, 0.17 * look.build, 0.13, 0.125)
    .build()));

  const legs = [];
  for (const s of [1, -1]) {
    const leg = new THREE.Group(); leg.position.set(0.098 * s, -0.01, 0); hips.add(leg);
    const t = new Parts();
    limb(t, look.skin, 0, 0.44, 0.083, 0.057);
    limb(t, shorts, 0.01, 0.23, 0.1, 0.086);                       // shorts leg
    leg.add(mesh(t.build()));
    const knee = new THREE.Group(); knee.position.y = -0.45; leg.add(knee);
    const k = new Parts();
    limb(k, socks, 0, 0.16, 0.058, 0.066);                          // calf
    limb(k, socks, -0.16, 0.25, 0.066, 0.04);
    k.add(BOX, '#ffffff', 0, -0.05, 0, 0.122, 0.025, 0.122);        // sock band
    k.add(SPH, look.boot, 0, -0.44, 0.05, 0.062, 0.05, 0.135);       // boot
    k.add(BOX, '#222222', 0, -0.478, 0.05, 0.1, 0.018, 0.22);        // sole
    knee.add(mesh(k.build()));
    legs.push({ leg, knee });
  }

  // torso: smooth tapered shape carrying the shirt texture
  const prof = [[0.138, 0], [0.142, 0.1], [0.158, 0.22], [0.19, 0.36], [0.205, 0.45], [0.175, 0.53], [0.075, 0.575], [0.05, 0.58]];
  const torsoGeo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const tex = shirtTexture(kit, String(num), keeper);
  const torsoMat = new THREE.MeshLambertMaterial({ map: tex });
  const torso = new THREE.Mesh(torsoGeo, torsoMat);
  torso.position.y = 0.95; torso.scale.set(1.08 * look.build, 1, 0.68);
  body.add(torso);
  disposables.push(torsoGeo, torsoMat, tex);

  const head = mesh(headParts(look, null));
  head.position.y = 1.655;
  body.add(head);

  const arms = [];
  const sleeve = shirt;
  for (const s of [1, -1]) {
    const arm = new THREE.Group(); arm.position.set(0.222 * s * look.build, 1.43, 0); arm.rotation.z = 0.14 * s; body.add(arm);
    const u = new Parts();
    limb(u, look.skin, -0.04, 0.24, 0.052, 0.04);
    limb(u, sleeve, 0, keeper ? 0.29 : 0.16, 0.067, 0.052);
    arm.add(mesh(u.build()));
    const elbow = new THREE.Group(); elbow.position.y = -0.29; arm.add(elbow);
    const f = new Parts();
    limb(f, keeper ? sleeve : look.skin, 0, 0.24, 0.042, 0.03);
    if (keeper) f.add(SPH, '#f5f5f5', 0, -0.29, 0, 0.065, 0.085, 0.045);
    else f.add(SPH, look.skin, 0, -0.275, 0, 0.033, 0.055, 0.024);
    elbow.add(mesh(f.build()));
    arms.push({ arm, elbow, side: s });
  }
  return { root, body, hips, legs, torso, head, arms };
}
