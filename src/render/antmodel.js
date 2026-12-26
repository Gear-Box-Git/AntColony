// Everything needed to draw an ant: geometry built from balls and tubes, one shared shader that moves
// legs, head, jaws, antennae and wings on the GPU, and small builders for the things ants carry.
//
// PUBLIC API
//   makeAnt({job, rival, detail, carry, scale}) -> THREE.Object3D, one posed character for menus and cutscenes.
//       job: 'nurse'|'digger'|'forager'|'guard'|'princess'|'queen'|'rival'|'none' (or the sim's 0..4), rival: 0..2,
//       detail: 'high'|'low', carry: an itemGeometry look or null.
//       She faces +x, stands on y = 0 (up = +y) and is 1.25 long (queen ~2.9, princess ~1.5) at scale 1.
//     .animate(time, {walk 0..1, fly 0..1, look, nod, jaw 0..1, perk 0..1, blink 0..1, flip 0..1, lay 0..1})
//       time in seconds; look = head yaw and nod = head pitch in radians. All optional. Call it once a frame.
//     .setJob(job)  .setCarry(look|null)  .dispose()
//   itemGeometry(look, detail) -> {geometry, material}: look 0 crumb, 1 raspberry bit, 2 seed, 3 bee bit,
//       4 blueberry, 5 dew drop, 6 leaf piece, 7 mushroom bit, 'grain', 'larva', 'egg', 'pupa'.
//       Centred on the origin, about .3 across, vertex coloured, cached and shared: do not dispose.
//   buildAntGeometry(kind, detail) -> BufferGeometry for the ant shader, kind 'worker'|'queen'.
//   antMaterial(rig), Batch: instanced drawing with that shader (used by ants.js and creatures.js).
import * as THREE from 'three';
import { clay } from './materials.js';
import { RIVALS } from '../sim/maps.js';

// What a surface is made of (picked in the fragment shader) and which part it moves with (vertex shader).
export const KIND = { PLAIN: 0, BODY: 1, GASTER: 2, LIMB: 3, EYE: 4, JAW: 5, GLOW: 6, ACORN: 7, GLOSS: 8, WING: 9 };
export const PART = { BODY: 0, GASTER: 1, HEAD: 2, ANTL: 3, ANTR: 4, JAWL: 5, JAWR: 6, LEG: 7, HAT: 13, ITEM: 14, WING: 15 };
export const STRIDE = .5;                       // distance walked per leg cycle at full swing
export const HEAD = [.375, .475, 0], HEAD_R = .238, ITEM_AT = [.815, .47, 0];
export const SINK = .085;                       // how far the shader lowers the body so the legs sprawl
export const RED = new THREE.Color(0xd4242a);
export const RIVAL_COLORS = RIVALS.map((r) => new THREE.Color(r.color));

const V3 = THREE.Vector3, _v = new V3(), _n = new V3(), _c = new THREE.Color();
const lin = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };

/** Collects balls, tubes and lathes into one indexed geometry. */
export class Build {
  constructor() { this.P = []; this.N = []; this.C = []; this.K = []; this.I = []; this.m = null; this.kind = 0; this.part = 0; this.rgb = [1, 1, 1]; this.w = 0; }
  set(kind, part, hex, w = 0) { this.kind = kind; this.part = part; if (hex !== undefined) this.rgb = lin(hex); this.w = w; return this; }
  at(m) { this.m = m; if (m) this.nm = new THREE.Matrix3().getNormalMatrix(m); return this; }
  vert(x, y, z, nx, ny, nz, c = this.rgb, w = this.w) {
    _v.set(x, y, z); _n.set(nx, ny, nz); if (this.m) { _v.applyMatrix4(this.m); _n.applyMatrix3(this.nm); } _n.normalize();
    this.P.push(_v.x, _v.y, _v.z); this.N.push(_n.x, _n.y, _n.z); this.C.push(c[0], c[1], c[2]); this.K.push(this.kind, this.part, w); return this.P.length / 3 - 1;
  }
  grid(a, nu, nv) { for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = a + j * (nu + 1) + i, q = p + nu + 1; this.I.push(p, q, p + 1, p + 1, q, q + 1); } }
  /** Ellipsoid. `col(ux,uy,uz)` may give a colour (or local pattern coordinates) from the unit-ball position. `bump` pushes the surface in or out. */
  ball(c, r, su = 10, sv = 7, { col, bump, rot } = {}) {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r, a = this.P.length / 3, cs = rot ? Math.cos(rot) : 1, sn = rot ? Math.sin(rot) : 0;
    for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
      const p = j / sv * Math.PI, t = (i % su) / su * Math.PI * 2, ux = Math.sin(p) * Math.cos(t), uy = Math.cos(p), uz = Math.sin(p) * Math.sin(t), b = bump ? 1 + bump(ux, uy, uz) : 1;
      const X = ux * rx * b, Y = uy * ry * b, nx = ux / rx, ny = uy / ry;
      this.vert(c[0] + X * cs - Y * sn, c[1] + X * sn + Y * cs, c[2] + uz * rz * b, nx * cs - ny * sn, nx * sn + ny * cs, uz / rz, col ? col(ux, uy, uz) : this.rgb);
    }
    // clockwise in (theta, phi) is outwards here
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const p = a + j * (su + 1) + i, q = p + su + 1; if (j) this.I.push(p, p + 1, q); if (j < sv - 1) this.I.push(p + 1, q + 1, q); }
    if (bump) this.smooth(a); return this;
  }
  /** Tube along points; radius and weight are functions of 0..1. Round end cap. */
  tube(pts, n, rad, rf, wf = () => this.w, cf = null) {
    const cur = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)), false, 'centripetal'), a = this.P.length / 3, T = new V3(), U = new V3(), W = new V3(), p = new V3();
    const rows = n + 2; cur.getTangent(0, T); U.set(0, 0, 1); if (Math.abs(T.z) > .8) U.set(0, 1, 0);
    for (let j = 0; j <= rows; j++) {
      const t = Math.min(1, j / n), cap = j > n; cur.getPoint(t, p); cur.getTangent(t, T); W.crossVectors(T, U).normalize(); U.crossVectors(W, T).normalize();
      const r = cap ? (j === rows ? .0001 : rf(1) * .7) : rf(t), ex = cap ? rf(1) * (j === rows ? .95 : .7) : 0, tn = cap ? (j === rows ? 1 : .7) : 0;
      for (let i = 0; i <= rad; i++) {
        const g = i / rad * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), nx = U.x * c + W.x * s, ny = U.y * c + W.y * s, nz = U.z * c + W.z * s;
        this.vert(p.x + nx * r + T.x * ex, p.y + ny * r + T.y * ex, p.z + nz * r + T.z * ex, nx * (1 - tn) + T.x * tn, ny * (1 - tn) + T.y * tn, nz * (1 - tn) + T.z * tn, cf ? cf(t) : this.rgb, wf(t));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < rad; i++) { const q = a + j * (rad + 1) + i, s = q + rad + 1; this.I.push(q, q + 1, s); if (j < rows - 1) this.I.push(q + 1, s + 1, s); }
    return this;
  }
  /** Turned shape round the y axis, profile = [[radius, y], ...] from the bottom edge to the top. */
  lathe(prof, seg, { col, bump } = {}) {
    const a = this.P.length / 3, n = prof.length;
    for (let j = 0; j < n; j++) for (let i = 0; i <= seg; i++) {
      const g = (i % seg) / seg * Math.PI * 2, [r, y] = prof[j], p = prof[Math.max(0, j - 1)], q = prof[Math.min(n - 1, j + 1)], dy = q[1] - p[1], dr = q[0] - p[0], b = bump ? bump(i % seg, j) : 0, l = Math.hypot(dy, dr) || 1;
      this.vert(Math.cos(g) * (r + b * dy / l), y - b * dr / l, Math.sin(g) * (r + b * dy / l), Math.cos(g) * dy, -dr, Math.sin(g) * dy, col ? col(g, j / (n - 1)) : this.rgb);
    }
    this.grid(a, seg, n - 1); if (bump) this.smooth(a); return this;
  }
  /** Recompute normals for the vertices from index a on, welding equal positions so seams stay smooth. */
  smooth(a) {
    const key = new Map(), acc = [], A = new V3(), B = new V3(), C = new V3(), P = this.P, id = (i) => { const k = P[i * 3].toFixed(4) + P[i * 3 + 1].toFixed(4) + P[i * 3 + 2].toFixed(4); let v = key.get(k); if (!v) { v = new V3(); key.set(k, v); } return v; };
    for (let i = a; i < P.length / 3; i++) acc[i] = id(i);
    for (let t = 0; t < this.I.length; t += 3) { const [i, j, k] = [this.I[t], this.I[t + 1], this.I[t + 2]]; if (i < a || j < a || k < a) continue; A.fromArray(P, i * 3); B.fromArray(P, j * 3).sub(A); C.fromArray(P, k * 3).sub(A); B.cross(C); acc[i].add(B); acc[j].add(B); acc[k].add(B); }
    for (let i = a; i < P.length / 3; i++) { A.copy(acc[i]).normalize(); this.N[i * 3] = A.x; this.N[i * 3 + 1] = A.y; this.N[i * 3 + 2] = A.z; }
  }
  /** Geometry for the ant shader (aC, aK) or, with plain = true, for ordinary vertex coloured materials. */
  done(plain) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute(plain ? 'color' : 'aC', f(this.C, 3)); if (!plain) g.setAttribute('aK', f(this.K, 3));
    g.setIndex(this.P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.I), 1) : new THREE.BufferAttribute(new Uint16Array(this.I), 1)); g.computeBoundingSphere(); return g;
  }
}
/** Pattern coordinates for an eye: how far each point of the ball is to the side, up and along the gaze. */
export function gazer(gx, gy, gz) {
  const g = new V3(gx, gy, gz).normalize(), r = new V3(0, 1, 0).cross(g).normalize(), u = new V3().crossVectors(g, r);
  return (x, y, z) => [x * r.x + y * r.y + z * r.z, x * u.x + y * u.y + z * u.z, x * g.x + y * g.y + z * g.z];
}

// ---- things in the jaws ----
const wob = (s, k) => (x, y, z) => (Math.sin(x * 5.1 + s) * Math.sin(y * 4.3 + s * 2.1) + Math.sin(z * 6.3 + s * 1.3) * .7 + Math.sin((x + y + z) * 9 + s) * .4) * k;
const ITEM = {
  0: (b, h) => { b.set(0, 0, 0xf0c069); b.ball([0, 0, 0], .15, h ? 12 : 6, h ? 9 : 4, { bump: wob(1, .11), col: (x, y, z) => lin(Math.sin(x * 9) * Math.sin(y * 8 + z * 7) > .35 ? 0xd9a04b : 0xf2c977) }); if (h) b.ball([.1, .08, .06], .07, 7, 5, { bump: wob(4, .1) }).ball([-.05, -.09, -.1], .07, 7, 5, { bump: wob(7, .1) }); },
  1: (b, h) => { b.set(8, 0, 0xe81f43); if (!h) { b.ball([0, 0, 0], [.15, .17, .15], 7, 5, { bump: wob(3, .12) }); return; } for (let j = 0; j < 4; j++) { const n = [1, 6, 7, 5][j], y = [-.13, -.065, .02, .095][j], r = [0, .088, .108, .076][j]; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + j * .5; b.ball([Math.cos(a) * r, y, Math.sin(a) * r], .05, 6, 5); } } b.set(8, 0, 0x2fa84a); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; b.ball([Math.cos(a) * .06, .148, Math.sin(a) * .06], [.055, .014, .055], 5, 3); } },
  2: (b, h) => { b.set(8, 0, 0xe9d437); b.ball([0, 0, 0], [.1, .16, .1], h ? 10 : 6, h ? 8 : 4, { col: (x, y) => lin(y > .8 ? 0xb98a2a : Math.abs(x) < .16 ? 0xf4e673 : 0xe4c92e) }); },
  3: (b, h) => { b.set(8, 0); b.ball([0, 0, 0], [.18, .13, .13], h ? 14 : 8, h ? 12 : 8, { rot: .1, col: (x) => lin(Math.abs(Math.abs(x) - .42) < .14 ? 0x5a2f17 : 0xffb421) }); },
  4: (b, h) => { b.set(8, 0, 0x2f49b8); b.ball([0, 0, 0], .15, h ? 14 : 7, h ? 10 : 5, { col: (x, y) => lin(y > .93 ? 0x1b2a72 : 0x3350c4) }); if (h) b.at(new THREE.Matrix4().makeTranslation(0, .135, 0)).lathe([[.055, 0], [.075, .035], [.05, .02], [.03, 0]], 10).at(null); },
  5: (b, h) => { b.set(6, 0, 0xffae1a); b.ball([0, 0, 0], .15, h ? 14 : 7, h ? 10 : 5, { bump: (x, y) => (y > 0 ? y * y * y * .22 : 0) }); },
  6: (b, h) => { b.set(8, 0, 0x37b54a); leaf(b, .4, .13, h ? 6 : 3, .1, 0x37b54a, 0x9be27a); },
  7: (b, h) => { b.set(8, 0, 0x4fe0dc); b.lathe([[.155, -.01], [.15, .05], [.105, .115], [.045, .14], [.0001, .145]], h ? 12 : 6); b.set(0, 0, 0xdffbf5); b.lathe([[.0001, .012], [.155, -.01]].reverse(), h ? 12 : 6); b.lathe([[.04, -.15], [.032, 0]], h ? 8 : 4); },
  grain: (b, h) => { b.set(0, 0, 0xc4583a); b.ball([0, 0, 0], .15, h ? 8 : 6, h ? 6 : 4, { bump: wob(5, .13) }); if (h) b.set(0, 0, 0xd86f49).ball([.09, .08, -.05], .065, 6, 4, { bump: wob(2, .12) }); },
  egg: (b, h) => { b.set(8, 0, 0xfff3dd); b.ball([0, 0, 0], [.13, .1, .1], h ? 10 : 6, h ? 8 : 4); },
  larva: (b, h) => { b.set(8, 0, 0xfff0d2); for (let i = 0; i < 5; i++) { const x = -.15 + i * .072, r = [.07, .088, .097, .093, .085][i]; b.ball([x, -.01 + Math.sin(i / 4 * 3.1) * .028, 0], [.056, r, r], h ? 9 : 5, h ? 7 : 4); } b.set(8, 0, 0x2a1420); if (h) for (const s of [1, -1]) { b.set(8, 0, 0x2a1420).ball([.175, .035, s * .045], .017, 6, 4); b.set(8, 0, 0xffa9a0).ball([.182, .0, s * .062], .014, 5, 4); } },
  pupa: (b, h) => { b.set(8, 0, 0xffe2ae); b.ball([0, 0, 0], [.19, .115, .115], h ? 12 : 6, h ? 8 : 5, { col: (x) => lin(Math.abs(Math.sin(x * 9)) < .22 ? 0xf0c488 : 0xffe6ba) }); },
};
/** A curved leaf lying along x with a pale rib; two sided. */
function leaf(b, len, wid, n, curl, col, rib) {
  const A = lin(col), R = lin(rib);
  for (const sd of [1, -1]) {
    const a = b.P.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= 4; i++) {
      const t = j / n, u = i / 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.min(1, .05 + t * .95)), .75) * wid * (1 - t * .25), y = Math.sin(t * Math.PI) * curl + u * u * w * .35 + (sd < 0 ? -.012 : 0);
      b.vert((t - .5) * len, y, u * w, Math.cos(t * Math.PI) * -curl * 3 * sd, sd, -u * .5 * sd, i === 2 ? R : A);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) { const p = a + j * 5 + i, q = p + 5; if (sd > 0) b.I.push(p, p + 1, q, p + 1, q + 1, q); else b.I.push(p, q, p + 1, p + 1, q, q + 1); }
  }
}
const items = new Map();
export function itemGeometry(look, detail = 'high') {
  const k = look + detail; let r = items.get(k); if (r) return r;
  const b = new Build(); (ITEM[look] || ITEM[0])(b, detail === 'high');
  const glow = look === 5;
  r = { geometry: b.done(true), material: clay(0xffffff, { vertexColors: true, roughness: look === 0 || look === 'grain' ? .8 : .3, ...(glow ? { emissive: 0xff9a10, emissiveIntensity: .45, roughness: .12 } : null) }), build: b };
  items.set(k, r); return r;
}
const M4 = (x, y, z, s = 1, rz = 0, ry = 0) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new V3(s, s, s));
/** The same item placed in an ant's jaws, for the ant shader. */
export function jawItem(look, detail) {
  const b = new Build(), m = look === 'larva' || look === 'egg' || look === 'pupa' ? M4(ITEM_AT[0], ITEM_AT[1], 0, 1.05, 0, Math.PI / 2) : look === 6 ? M4(ITEM_AT[0] - .06, ITEM_AT[1] + .06, 0, 1.25, .7, 0) : M4(ITEM_AT[0], ITEM_AT[1], 0, 1.12, .2);
  b.at(m); (ITEM[look] || ITEM[0])(b, detail === 'high'); for (let i = 1; i < b.K.length; i += 3) b.K[i] = PART.ITEM; return b.done();
}

// ---- hats ----
const HAT = {
  // white petals round a yellow button
  nurse: (b, h) => {
    b.at(M4(HEAD[0] - .035, HEAD[1] + .215, 0, 1.12, .16)); const n = h ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), W = h === 1 ? 4 : 2, L = h === 1 ? 4 : h ? 3 : 2; b.set(0, PART.HAT, 0xfffaf0);
      for (const sd of [1, -1]) { const o = b.P.length / 3; for (let j = 0; j <= L; j++) for (let k = 0; k <= W; k++) { const t = j / L, u = k / W * 2 - 1, r = .03 + t * .2, w = (h ? .082 : .115) * Math.pow(Math.sin(Math.PI * (.12 + t * .8)), .6), y = .03 - t * t * .06 + (i % 2) * .008 - u * u * .012 + (sd < 0 ? -.01 : 0); b.vert(c * r - s * u * w, y, s * r + c * u * w, c * t * .7 * sd, sd, s * t * .7 * sd, t > .85 ? lin(0xffe9e4) : b.rgb); } for (let j = 0; j < L; j++) for (let k = 0; k < W; k++) { const p = o + j * (W + 1) + k, q = p + W + 1; if (sd > 0) b.I.push(p, p + 1, q, p + 1, q + 1, q); else b.I.push(p, q, p + 1, p + 1, q, q + 1); } }
    }
    b.set(8, PART.HAT, 0xffc21a).ball([0, .05, 0], [.074, .06, .074], h ? 12 : 6, h ? 7 : 3);
  },
  // half a seed husk worn as a hard hat, with a brim and a ridge
  digger: (b, h) => {
    b.at(M4(HEAD[0] - .02, HEAD[1] + .115, 0, 1, .12)); b.set(8, PART.HAT, 0xffc71f);
    const p = h ? [[.16, -.012], [.262, -.02], [.275, -.006], [.262, .01], [.2, .03], [.192, .075], [.168, .125], [.122, .165], [.06, .186], [.0001, .19]] : [[.17, -.01], [.272, -.008], [.195, .035], [.16, .13], [.0001, .19]];
    b.lathe(p, h ? 22 : 8, h ? { bump: (i, j) => (j > 4 && j < 9 && i % 11 === 0 ? .014 : 0) } : {});
  },
  forager: (b, h) => { b.at(M4(HEAD[0] - .075, HEAD[1] + .225, .01, 1, .1, .12)); b.set(8, PART.HAT); leaf(b, .5, .15, h ? 9 : 4, .055, 0x22b04b, 0x8fe07a); if (h) { b.set(8, PART.HAT, 0x2a8f3f).tube([[.24, .0, 0], [.28, .02, 0], [.3, .055, 0]], 3, 5, () => .012); } },
  // knobbly acorn cap with its stalk
  guard: (b, h) => {
    b.at(M4(HEAD[0] - .035, HEAD[1] + .075, 0, 1, .14)); b.set(KIND.ACORN, PART.HAT);
    const n = h === 1 ? 11 : h ? 7 : 5, prof = [[.2, .0], [.255, -.012]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; prof.push([Math.max(.0001, Math.cos(a) * .265), .025 + Math.sin(a) * .225]); }
    b.lathe(prof, h === 1 ? 26 : h ? 16 : 8, { col: (g, t) => [g, t, 0], bump: h ? (i, j) => (j > 1 && j < n ? Math.sin(i * 7.7 + j * 3.1) * .005 : 0) : null });
    b.set(0, PART.HAT, 0x9c6228).tube([[0, .22, 0], [.004, .285, 0], [-.012, .345, .004]], h ? 4 : 1, h ? 7 : 3, (t) => .032 - t * .008);
  },
  // the queen's crown: a ring of yellow stamens with ball tips
  crown: (b, h) => {
    b.at(M4(HEAD[0] - .055, HEAD[1] + .17, 0, 1, .16)); b.set(8, PART.HAT, 0xffc81e); const n = h ? 7 : 5;
    b.lathe(h ? [[.135, .0], [.155, .012], [.158, .045], [.14, .06], [.13, .05]] : [[.145, .0], [.155, .05]], h ? 18 : 6);
    for (let i = 0; i < n; i++) { const a = (i + .35) / n * 6.283, c = Math.cos(a), s = Math.sin(a), H = .2 + (i % 3) * .025; b.tube([[c * .142, .03, s * .142], [c * .165, H * .6, s * .165], [c * .2, H, s * .2]], h ? 4 : 1, h ? 6 : 3, () => (h ? .017 : .02)); b.ball([c * .205, H + .02, s * .205], .046, h ? 9 : 5, h ? 7 : 3); }
  },
};
export const HAT_KEYS = ['nurse', 'digger', 'forager', 'guard', 'crown'];
export function hatGeometry(name, detail = 'high') { const b = new Build(); HAT[name](b, detail === 'high' ? 1 : detail === 'mid' ? .5 : 0); return b.done(); }

/** Folded or beating wings, two pairs. They hinge at rig.wing. */
export function wingGeometry() {
  const b = new Build(), n = 8, W = 4;
  for (let q = 0; q < 4; q++) {
    const sd = q % 2 ? -1 : 1, hind = q > 1, L = hind ? .66 : .98, D = hind ? .15 : .2; b.set(KIND.WING, PART.WING + q); const a = b.P.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= W; i++) { const t = j / n, u = i / W * 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.pow(.02 + t * .95, .8)), .62) * D; b.vert(-t * L, .02 * Math.sin(t * 3), sd * (u * w + t * .05), 0, 1, 0, [t, u, 0], t); }
    b.grid(a, W, n);
  }
  return b.done();
}

// ---- the ant ----
/** Pivots used by the shader; a queen (or beetle) gives her own. */
export const RIG = {
  worker: { neck: [.17, .39, 0], ant: [.5, .655, .085], jaw: [.565, .40, .075], hat: [.33, .7, 0], wing: [.03, .5, .05], waist: [-.17, .36, 0] },
  queen: { neck: [.17, .49, 0], ant: [.5, .755, .085], jaw: [.565, .50, .075], hat: [.33, .8, 0], wing: [.03, .6, .05], waist: [-.17, .46, 0] },
};
export function buildAntGeometry(kind = 'worker', detail = 'high') {
  const b = new Build(), h = detail === 'high', q = kind === 'queen', dy = q ? .1 : 0, H = [HEAD[0], HEAD[1] + dy, 0], K = KIND, P = PART;
  if (detail === 'mid' || detail === 'tiny' || detail === 'shadow' || detail === 'blob') return leanAnt(b, detail, H);
  // head and eyes
  b.set(K.BODY, P.HEAD).ball(H, [HEAD_R, HEAD_R * .97, HEAD_R], h ? 22 : 9, h ? 15 : 6);
  for (const s of [1, -1]) {
    const e = [H[0] + .142, H[1] + .062, s * .13], g = gazer(.9, -.04, s * .46);
    b.set(K.EYE, P.HEAD).ball(e, [.106, .118, .106], h ? 14 : 7, h ? 10 : 5, { col: g });
  }
  // antennae: up out of the brow, then elbowed forwards to a ball tip
  for (const s of [1, -1]) {
    b.set(K.LIMB, s > 0 ? P.ANTL : P.ANTR); const x = H[0] + .13, y = H[1] + .18, z = s * .085, tip = [x + .3, y + .2, z + s * .13];
    b.tube([[x, y - .02, z], [x + .02, y + .09, z + s * .025], [x + .045, y + .16, z + s * .05], [x + .12, y + .195, z + s * .085], tip], h ? 9 : 3, h ? 6 : 3, (t) => .0215 - t * .005, (t) => t);
    b.w = 1; b.ball(tip, h ? .034 : .04, h ? 9 : 4, h ? 6 : 3); b.w = 0;
  }
  // jaws: two stout hooks that meet in front of her
  for (const s of [1, -1]) {
    b.set(K.JAW, s > 0 ? P.JAWL : P.JAWR); const x = H[0] + .19, y = H[1] - .08;
    b.tube([[x - .03, y, s * .085], [x + .055, y - .012, s * .125], [x + .13, y - .012, s * .118], [x + .18, y + .008, s * .055]], h ? 7 : 2, h ? 8 : 4, (t) => .042 * (1 - t * .45) + .006 * Math.sin(t * 6));
  }
  // chest and waist
  b.set(K.BODY, P.BODY);
  if (h) b.ball([.115, .385 + dy, 0], [.12, .1, .098], 12, 8).ball([-.02, .365 + dy, 0], [.115, .09, .088], 12, 8).ball([-.155, .35 + dy, 0], [.07, .062, .06], 9, 6);
  else b.ball([.05, .375 + dy, 0], [.2, .092, .09], 6, 4);
  // gaster, stripes are painted in the shader from the unit-ball x
  b.set(K.GASTER, P.GASTER);
  if (q) b.ball([-.68, .575, 0], [.56, .4, .41], h ? 30 : 14, h ? 22 : 10, { rot: -.2, col: (x, y, z) => [x, y, z] });
  else b.ball([-.45, .385, 0], [.305, .228, .232], h ? 22 : 10, h ? 15 : 7, { rot: -.09, col: (x, y, z) => [x, y, z] });
  // six bent legs
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? -1 : 1, r = i >> 1, hx = [.13, .035, -.06][r], kx = [.27, .045, -.21][r], fx = [.44, .05, -.42][r], kz = [.25, .3, .27][r], fz = [.42, .5, .45][r], ky = .5 + dy * 1.5;
    b.set(K.LIMB, P.LEG + i); const z = q ? 1.12 : 1, X = q ? 1.12 : 1;
    const pts = [[hx, .36 + dy, s * .06], [hx + (kx - hx) * .55, ky - .035, s * kz * .62 * z], [kx * X, ky, s * kz * z], [kx * X + (fx - kx) * .3, ky - .13, s * (kz + (fz - kz) * .33) * z], [kx * X + (fx * X - kx * X) * .7, .16, s * (kz + (fz - kz) * .72) * z], [fx * X, .017, s * fz * z]];
    b.tube(h ? pts : [pts[0], pts[2], pts[5]], h ? 11 : 4, h ? 6 : 3, (t) => (q ? .026 : .031) * (1 - t * .38), (t) => t * t * (3 - 2 * t) * .35 + t * .65);
  }
  return b.done();
}

/** The same worker with fewer triangles: 'mid' for a normal close view, 'tiny' for the whole nest at once, 'shadow' for what the sun sees, 'blob' the same without legs. */
function leanAnt(b, detail, H) {
  const m = detail === 'mid', sh = detail === 'shadow' || detail === 'blob', K = KIND, P = PART;
  b.set(K.BODY, P.HEAD).ball(H, [HEAD_R, HEAD_R * .97, HEAD_R], m ? 14 : 6, m ? 10 : 4);
  if (!sh) for (const s of [1, -1]) b.set(K.EYE, P.HEAD).ball([H[0] + .142, H[1] + .062, s * .13], [.106, .118, .106], m ? 10 : 6, m ? 8 : 3, { col: gazer(.9, -.04, s * .46) });
  if (!sh) for (const s of [1, -1]) {
    b.set(K.LIMB, s > 0 ? P.ANTL : P.ANTR); const x = H[0] + .13, y = H[1] + .18, z = s * .085, tip = [x + .3, y + .2, z + s * .13];
    b.tube([[x, y - .02, z], [x + .02, y + .09, z + s * .025], [x + .045, y + .16, z + s * .05], [x + .12, y + .195, z + s * .085], tip], m ? 6 : 2, m ? 5 : 3, (t) => (m ? .0215 - t * .005 : .024 + t * .008), (t) => t); if (m) { b.w = 1; b.ball(tip, .035, 6, 4); b.w = 0; }
  }
  if (m) for (const s of [1, -1]) { b.set(K.JAW, s > 0 ? P.JAWL : P.JAWR); const x = H[0] + .19, y = H[1] - .08; b.tube([[x - .03, y, s * .085], [x + .055, y - .012, s * .125], [x + .13, y - .012, s * .118], [x + .18, y + .008, s * .055]], 4, 5, (t) => .042 * (1 - t * .45) + .006 * Math.sin(t * 6)); }
  b.set(K.BODY, P.BODY); if (m) b.ball([.115, .385, 0], [.12, .1, .098], 9, 6).ball([-.02, .365, 0], [.115, .09, .088], 9, 6).ball([-.155, .35, 0], [.07, .062, .06], 7, 4); else b.ball([.02, .37, 0], [.23, .092, .09], 5, 3);
  b.set(K.GASTER, P.GASTER).ball([-.45, .385, 0], [.305, .228, .232], m ? 15 : 7, m ? 10 : 5, { rot: -.09, col: (x, y, z) => [x, y, z] });
  if (detail !== 'blob') for (let i = 0; i < 6; i++) {
    const s = i % 2 ? -1 : 1, r = i >> 1, hx = [.13, .035, -.06][r], kx = [.27, .045, -.21][r], fx = [.44, .05, -.42][r], kz = [.25, .3, .27][r], fz = [.42, .5, .45][r], ky = .5; b.set(K.LIMB, P.LEG + i);
    const pts = [[hx, .36, s * .06], [hx + (kx - hx) * .55, ky - .035, s * kz * .62], [kx, ky, s * kz], [kx + (fx - kx) * .3, ky - .13, s * (kz + (fz - kz) * .33)], [kx + (fx - kx) * .7, .16, s * (kz + (fz - kz) * .72)], [fx, .017, s * fz]];
    b.tube(m ? pts : [pts[0], pts[2], pts[5]], m ? 7 : 2, m ? 5 : 3, (t) => (m ? .031 : .035) * (1 - t * .38), (t) => t * t * (3 - 2 * t) * .35 + t * .65);
  }
  return b.done();
}

// ---- shader ----
const PARS = /* glsl */`
attribute vec3 aC; attribute vec3 aK; attribute vec4 iA, iB, iC, iD;
uniform float uT; uniform vec3 uNeck, uAnt, uJaw, uHat, uWing, uWaist;
varying vec3 vC, vTint; varying vec4 vK;
#define SINK ${SINK}
void ry(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x); }
void rz(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void rx(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); }
// iA: gait phase, gait amount, seed, perk   iB: jaw snap, head yaw, head pitch, blink
// iC: colour, jaw size                      iD: flailing, hat off, laying, flying
void antPose(inout vec3 p, inout vec3 n) {
  float part = floor(aK.y + .5), w = aK.z, ph = iA.x, amt = iA.y, t = uT + iA.z * 37., idle = max(0., 1. - amt * 2.);
  float bob = sin(ph * 2.) * .013 * min(1., amt) + sin(t * 2.3) * .007 * idle - iD.x * .02;
  if (part > 6.5 && part < 12.5) {
    float i = part - 7., row = floor(i * .5), side = mod(i, 2.) < .5 ? 1. : -1.;
    float q = fract(ph / 6.28318 + mod(i + row, 2.) * .5 + row * .04), s, lift = 0.;
    if (q < .55) s = 1. - 2. * q / .55; else { float u = (q - .55) / .45; s = -1. + 2. * u * u * (3. - 2. * u); lift = sin(u * 3.14159); }
    vec3 d = vec3(s * .55 * ${STRIDE.toFixed(2)} * .5 * amt, lift * .13 * min(1., amt), 0.);
    float f = iD.x; d += f * vec3(sin(t * 13. + i * 2.1) * .13, cos(t * 11. + i * 1.7) * .09 - .05, side * sin(t * 9. + i) * .08);
    float fl = iD.w; d += fl * vec3(-.1 + sin(t * 5. + i) * .015, -.02 + sin(t * 4. + i * 2.) * .02, -side * .1);
    p += d * w; p.y += (bob - SINK) * (1. - w);
  } else if (part > 14.5) {
    float i = part - 15., side = mod(i, 2.) < .5 ? 1. : -1., hind = step(1.5, i), f = iD.w;
    float a = mix(.13 + hind * .1, .62 + hind * .3, f), up = mix(.2 - hind * .08, .78 - hind * .3 + sin(uT * 46. + iA.z * 9. + hind * .5) * .5, f);
    p.y += w * w * f * -.05 * cos(uT * 46.);
    rz(p, mix(-.12, -.34, f)); rz(n, mix(-.12, -.34, f)); ry(p, side * a); ry(n, side * a); rx(p, -side * up); rx(n, -side * up);
    p += vec3(uWing.xy, uWing.z * side); p.y += bob - SINK;
  } else {
    if (part > 12.5 && part < 13.5) {
      float o = iD.y, e = o * o; p -= uHat; p *= 1. - e * .98; rz(p, o * 2.4); rz(n, o * 2.4); ry(p, o * 3.); ry(n, o * 3.); p += uHat; p.y += sin(min(1., o * 1.2) * 2.2) * .42; p.x -= o * .12;
    } else if (part > 2.5 && part < 4.5) {
      float side = part < 3.5 ? 1. : -1., pk = iA.w; vec3 b = vec3(uAnt.xy, uAnt.z * side); p -= b;
      float a = w * (sin(t * 2.7 + side * 1.1) * .13 + sin(t * 6.1 + side * 2.) * .05 - sin(ph + side) * .1 * amt + pk * (.3 + sin(t * 17. + side) * .13));
      float g = w * side * (sin(t * 1.9 + side) * .12 + pk * .18); rz(p, a); rz(n, a); rx(p, g); rx(n, g); p += b;
    } else if (part > 4.5 && part < 6.5) {
      float side = part < 5.5 ? 1. : -1.; vec3 b = vec3(uJaw.xy, uJaw.z * side); p = (p - b) * iC.w;
      float a = -side * (iB.x * .62 + .03 + .04 * sin(t * 3.1)); ry(p, a); ry(n, a); p += b;
    } else if (part > .5 && part < 1.5) {
      p -= uWaist; float s = 1. + iD.z * .045 * sin(uT * 9. + p.x * 5.) + .012 * sin(t * 1.7); p *= vec3(1. + iD.z * .03, s, s);
      float a = sin(t * 1.3) * .02 + cos(ph) * .035 * amt - iD.w * .32 * step(.01, iD.w), y = sin(ph) * .06 * amt; rz(p, -a); rz(n, -a); ry(p, y); ry(n, y); p += uWaist;
    }
    if (part > 1.5) { // everything on the head turns with it
      float hy = iB.y + sin(ph) * .05 * amt, hp = iB.z + sin(ph * 2. + .8) * .035 * amt + sin(t * 1.9) * .015;
      p -= uNeck; rz(p, hp); rz(n, hp); ry(p, hy); ry(n, hy); p += uNeck;
    }
    p.y += bob - SINK;
  }
}`;
const FPARS = /* glsl */`varying vec3 vC, vTint; varying vec4 vK;
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
// knobbly scales: distance to the nearest jittered cell centre
float acorn(vec2 a) { vec2 g = vec2(a.x * 3.8197, a.y * 11.), c = floor(g), f = g - c; float d = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(i, j), k = c + o; k.x = mod(k.x, 24.); vec2 r = o + hash2(k) - f; d = min(d, dot(r, r)); } return clamp(1.05 - d * 1.5, 0., 1.); }`;
const COLOR = /* glsl */`
float kd = floor(vK.x + .5), rough = .34, glow = 0.;
vec3 limb = vTint * .1 + vec3(.0035, .0055, .008);
if (kd < .5) { diffuseColor.rgb = vC; rough = .7; }
else if (kd < 1.5) { diffuseColor.rgb = vTint; rough = .27; }
else if (kd < 2.5) {
  float x = vC.x, e = max(fwidth(x), .012), s = 0.;
  s = max(s, 1. - smoothstep(.095 - e, .095 + e, abs(x + .5))); s = max(s, 1. - smoothstep(.1 - e, .1 + e, abs(x + .02))); s = max(s, 1. - smoothstep(.085 - e, .085 + e, abs(x - .45)));
  diffuseColor.rgb = mix(vTint, vTint * .3 + vec3(.004, .001, .003), s * .88); rough = .25;
}
else if (kd < 3.5) { diffuseColor.rgb = limb; rough = .36; }
else if (kd < 4.5) {
  vec3 l = normalize(vC); vec2 g = vec2(vK.z * -.5, vK.y * .5); l.xy -= g * step(0., l.z); // eyes lead the head when it turns
  float d = length(l.xy * vec2(1., .86)) + (l.z < 0. ? 2. : 0.), e = max(fwidth(vC.x) + fwidth(vC.y), .02);
  vec3 c = mix(vec3(1., .9, .76), vec3(1., .965, .89), smoothstep(-.7, .5, vC.y));
  float pu = 1. - smoothstep(.6 - e, .6 + e, d); c = mix(c, vec3(.16, .075, .03), (1. - smoothstep(.65 - e, .65 + e, d)) * .75); c = mix(c, vec3(.0035, .002, .004), pu);
  float hi = 1. - smoothstep(.17 - e, .17 + e, length(l.xy - vec2(.2, .25))); hi = max(hi, (1. - smoothstep(.07 - e, .07 + e, length(l.xy - vec2(-.2, -.22)))) * .8); hi *= step(0., l.z);
  c = mix(c, vec3(1.), hi); glow = hi * .55 + .06 * (1. - pu);
  float lid = 1.02 - vK.w * 2.1, le = max(fwidth(vC.y), .02); float ld = smoothstep(lid - le, lid + le, vC.y); c = mix(c, vTint * .82, ld); glow *= 1. - ld;
  diffuseColor.rgb = c; rough = .12;
}
else if (kd < 5.5) { diffuseColor.rgb = vTint * .3 + vec3(.012, .004, .012); rough = .26; }
else if (kd < 6.5) { diffuseColor.rgb = vC; rough = .1; glow = .5; }
else if (kd < 7.5) { float a = acorn(vC.xy); diffuseColor.rgb = mix(vec3(.25, .092, .018), vec3(.55, .235, .05), a * .8 + .2 * vC.y); rough = .72; }
else if (kd < 8.5) { diffuseColor.rgb = vC; rough = .24; }
else { diffuseColor.rgb = vec3(.86, .93, 1.); float v = abs(vC.y); float rib = 1. - smoothstep(.0, .08, abs(abs(vC.y) - .38 * (1. - vC.x * .7))); diffuseColor.a = .36 + .3 * smoothstep(.7, 1., v) + rib * .16; rough = .18; glow = .16; }
`;
const DEF = new THREE.Color();
export const uTime = { value: 0 };
function uniforms(rig) { const u = { uT: uTime }; for (const k in RIG.worker) u['u' + k[0].toUpperCase() + k.slice(1)] = { value: new V3(...(rig[k] || RIG.worker[k])) }; return u; }
function patchVertex(sh, u, colour) {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS);
  if (colour) {
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 aP = position; antPose(aP, objectNormal); vC = aC; vTint = iC.xyz; vK = vec4(aK.x, iB.z, iB.y, iB.w);').replace('#include <begin_vertex>', 'vec3 transformed = aP;');
  } else sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 aN = vec3(0., 1., 0.); vec3 transformed = position; antPose(transformed, aN);');
}
/** Material + matching shadow material for one rig. Programs are shared between rigs. */
export function antMaterial(rig = RIG.worker, { wings = false } = {}) {
  const u = uniforms(rig), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3, metalness: 0, envMapIntensity: .75, ...(wings ? { transparent: true, depthWrite: false, side: THREE.DoubleSide } : null) });
  m.onBeforeCompile = (sh) => {
    patchVertex(sh, u, true);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS).replace('#include <color_fragment>', COLOR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', `if (kd > 6.5 && kd < 7.5) { float h = acorn(vC.xy); vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec2 dh = vec2(dFdx(h), dFdy(h)) * .016; dh = clamp(dh, -length(dx), length(dx)); normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`)
      // a little light seeps through soft clay at the edges
      .replace('#include <emissivemap_fragment>', 'float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.5); totalEmissiveRadiance += diffuseColor.rgb * (glow + rim * .16);');
  };
  m.customProgramCacheKey = () => 'ant1';
  const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = (sh) => patchVertex(sh, u, false); d.customProgramCacheKey = () => 'antd1'; m.userData.depth = d; return m;
}

const _tint = new THREE.Color();
/** Instances of one geometry drawn with the ant shader. begin(), add(...) for each one, end(). */
export class Batch {
  constructor(geometry, material, cap, { shadow = true, name = '' } = {}) {
    const g = new THREE.BufferGeometry(); g.setIndex(geometry.index); for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]); g.boundingSphere = geometry.boundingSphere;
    this.src = geometry; this.cap = cap; this.tris = geometry.index.count / 3; this.at = [];
    for (const k of ['iA', 'iB', 'iC', 'iD']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.at.push(a); }
    [this.A, this.B, this.C, this.D] = this.at.map((a) => a.array);
    this.mesh = new THREE.InstancedMesh(g, material, cap); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = shadow; this.mesh.customDepthMaterial = material.userData.depth; this.mesh.name = name; this.mesh.count = 0; this.mesh.visible = false;
    this.M = this.mesh.instanceMatrix.array; this.n = 0;
  }
  /** A simpler shape for the shadow pass, driven by the same per ant numbers. Hand it to Stage.casts(). */
  shade(geometry) {
    const g = (this.sg = new THREE.BufferGeometry()); g.setIndex(geometry.index); for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, this.at[i])); g.boundingSphere = this.mesh.geometry.boundingSphere; return g;
  }
  begin() { this.n = 0; }
  /** p is a pose: {e: 16 matrix numbers, a, b, c, d: 4 numbers each}. */
  add(p) {
    if (this.n >= this.cap) return; const i = this.n++, j = i * 4, k = i * 16, { e, a, b, c, d } = p, { M, A, B, C, D } = this;
    for (let q = 0; q < 16; q++) M[k + q] = e[q];
    for (let q = 0; q < 4; q++) { A[j + q] = a[q]; B[j + q] = b[q]; C[j + q] = c[q]; D[j + q] = d[q]; }
  }
  end() {
    const n = this.n, m = this.mesh; m.count = n; m.visible = n > 0; if (!n) return;
    const up = (a, s) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * s); a.needsUpdate = true; }; up(m.instanceMatrix, 16); for (const a of this.at) up(a, 4);
  }
  dispose() { this.mesh.geometry.dispose(); this.src.dispose(); this.sg?.dispose(); this.mesh.dispose(); }
}
export const newPose = () => ({ e: new THREE.Matrix4().elements.slice(), a: [0, 0, 0, 0], b: [0, 0, 0, 0], c: [RED.r, RED.g, RED.b, 1], d: [0, 0, 0, 0] });

// ---- single characters ----
const JOB_KEY = ['nurse', 'digger', 'forager', 'guard', 'princess'];
const cap1 = new Map();
function shared(k, f) { let v = cap1.get(k); if (!v) { v = f(); cap1.set(k, v); } return v; }
export function makeAnt(o = {}) {
  const root = new THREE.Object3D(), inner = new THREE.Object3D(), det = o.detail || 'high', pose = newPose(); root.add(inner); let parts = [], job = '', carry = null, kids = {};
  pose.a[2] = o.seed ?? Math.random();
  const put = (slot, geo, mat, shadow = true) => {
    if (kids[slot]) { inner.remove(kids[slot].mesh); kids[slot].mesh.geometry.dispose(); kids[slot].mesh.dispose(); delete kids[slot]; }
    if (geo) { const b = (kids[slot] = new Batch(geo, mat, 1, { shadow })); inner.add(b.mesh); } parts = Object.values(kids);
  };
  root.setJob = (j) => {
    job = typeof j === 'number' ? JOB_KEY[j] : j || 'none'; const queen = job === 'queen', rig = queen ? 'queen' : 'worker', mat = shared('m' + rig, () => antMaterial(RIG[rig]));
    put('body', shared('b' + rig + det, () => buildAntGeometry(rig, det)), mat);
    const hat = queen || job === 'princess' ? 'crown' : HAT[job] ? job : null;
    put('hat', hat && shared('h' + hat + det + rig, () => { const g = hatGeometry(hat, det); if (queen) g.translate(0, .1, 0); return g; }), mat);
    put('wing', job === 'princess' ? shared('w', wingGeometry) : null, shared('mw', () => antMaterial(RIG.worker, { wings: true })), false);
    const c = job === 'rival' || o.rival !== undefined ? RIVAL_COLORS[o.rival || 0] : RED; pose.c[0] = c.r; pose.c[1] = c.g; pose.c[2] = c.b; pose.c[3] = job === 'guard' ? 1.5 : 1;
    inner.scale.setScalar((o.scale || 1) * (queen ? QUEEN_SCALE : job === 'princess' ? 1.2 : job === 'guard' ? 1.12 : 1)); root.setCarry(carry);
  };
  root.setCarry = (l) => { carry = l ?? null; put('item', carry === null ? null : shared('i' + carry + det + (job === 'queen'), () => { const g = jawItem(carry, det); if (job === 'queen') g.translate(0, .1, 0); return g; }), shared('mworker', () => antMaterial(RIG.worker))); };
  root.animate = (t, q = {}) => {
    uTime.value = t; const w = q.walk || 0, { a, b, d } = pose;
    a[0] = (t * 2.5 * w / (STRIDE * Math.max(.3, w)) * 6.28318) % 6.28318; a[1] = w; a[3] = q.perk || 0;
    b[0] = q.jaw || 0; b[1] = q.look || 0; b[2] = q.nod || 0; b[3] = q.blink ?? blinkAt(t, a[2]) + (job === 'guard' ? .13 : 0);
    d[0] = q.flip || 0; d[2] = q.lay || 0; d[3] = q.fly || 0;
    inner.rotation.x = d[0] * Math.PI; inner.position.y = d[0] * .62 * inner.scale.x;
    for (const p of parts) { p.begin(); p.add(pose); p.end(); }
  };
  root.dispose = () => { for (const k in kids) put(k, null); root.removeFromParent(); };
  root.setJob(o.job ?? 'none'); if (o.carry !== undefined) root.setCarry(o.carry); root.animate(0); return root;
}
export const QUEEN_SCALE = 1.62;
/** Two quick blinks now and then, at a different time for each ant. */
export function blinkAt(t, seed) { const p = 3.1 + seed * 2.3, q = (t + seed * 50) % p; return q < .16 ? Math.sin(q / .16 * Math.PI) : 0; }
