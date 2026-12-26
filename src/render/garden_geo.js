// Little modelling kit for everything above ground: rounded shapes with vertex colours that are baked
// into one big geometry per map, so a whole garden of props costs a couple of draw calls.
import * as THREE from 'three';
const { Vector3, Matrix4, Color, Quaternion, Euler } = THREE;

/** Repeatable random numbers for decoration (never touches the simulation's generator). */
export function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Cheap smooth value noise, about -1..1. */
export function noise3(x, y, z) { return Math.sin(x * 1.7 + Math.sin(y * 1.3 + z) * 1.1) * .5 + Math.sin(y * 2.1 + Math.sin(z * 1.9 + x * .7) * 1.2) * .3 + Math.sin(z * 2.3 + x * 1.1 - y * .6) * .2; }

export const mat = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), new Vector3(sx, sy, sz));

/** Push every vertex along its normal by f(x,y,z), then recompute normals. Makes spheres lumpy. */
export function lump(g, f) {
  const p = g.attributes.position, n = g.attributes.normal; const v = new Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = f(v.x, v.y, v.z); p.setXYZ(i, v.x + n.getX(i) * k, v.y + n.getY(i) * k, v.z + n.getZ(i) * k); }
  return smoothNormals(g);
}
/** Normals averaged over coincident vertices, so seams and poles stay invisible. */
export function smoothNormals(g) {
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, m = new Map();
  for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 2e3) + '_' + Math.round(p.getY(i) * 2e3) + '_' + Math.round(p.getZ(i) * 2e3); let a = m.get(k); if (!a) m.set(k, a = [0, 0, 0, []]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); a[3].push(i); }
  for (const a of m.values()) { const l = Math.hypot(a[0], a[1], a[2]) || 1; for (const i of a[3]) n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  return g;
}
/** Scales the smoothness of everything modelled afterwards (quality tiers, distant scenery). */
let DET = 1; export const detail = () => DET, setDetail = (k) => { DET = k; }; const q_ = (n, lo) => Math.max(Math.min(n, lo), Math.round(n * DET));
export const ball = (r = 1, w = 14, h = 10) => new THREE.SphereGeometry(r, q_(w, 7), q_(h, 5));
export const ico = (r = 1, d = 1) => smoothNormals(new THREE.IcosahedronGeometry(r, d));
/** Turned shape from a list of [radius, y]. */
export function lathe(pts, seg = 18) { let v = 0; for (let i = 1; i < pts.length; i++) v += (pts[i][1] - pts[i - 1][1]) * (pts[i][0] ** 2 + pts[i - 1][0] ** 2); if (v < 0) pts = pts.slice().reverse(); return smoothNormals(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), q_(seg, 9))); }
/** Round-ended tube through points. rad is a number or f(0..1). */
export function tube(pts, rad, seg = 10, radial = 7, cap = true) {
  seg = q_(seg, 3); radial = q_(radial, 5);
  const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : new Vector3(...p)))), f = typeof rad === 'function' ? rad : () => rad;
  const fr = c.computeFrenetFrames(seg, false), P = [], I = [], v = new Vector3(), rings = [];
  for (let i = 0; i <= seg; i++) rings.push([i / seg, f(i / seg), 0]);
  if (cap) { const a = f(0), b = f(1); rings.unshift([0, a * .72, -a * .6], [0, .001, -a * .85]); rings.sort((q, w) => q[0] - w[0] || q[2] - w[2]); rings.push([1, b * .72, b * .6], [1, .001, b * .85]); }
  for (const [t, r, o] of rings) {
    c.getPointAt(t, v); const i = Math.round(t * seg), N = fr.normals[i], B = fr.binormals[i], T = fr.tangents[i];
    for (let k = 0; k <= radial; k++) { const a = k / radial * Math.PI * 2, s = Math.sin(a) * r, q = Math.cos(a) * r; P.push(v.x + N.x * q + B.x * s + T.x * o, v.y + N.y * q + B.y * s + T.y * o, v.z + N.z * q + B.z * s + T.z * o); }
  }
  const w = radial + 1; for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < radial; k++) { const a = j * w + k; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return smoothNormals(g);
}
/** Box with generous round corners. */
export function rbox(w, h, d, r = .15, n = 4) {
  const g = new THREE.BoxGeometry(w, h, d, n, n, n), p = g.attributes.position, nn = g.attributes.normal, v = new Vector3(), q = new Vector3(); r = Math.min(r, w / 2, h / 2, d / 2);
  // move the inner grid lines onto the corner radius: all the bend happens there and big faces stay flat
  const e = n >= 6 ? 2 : 1, sn = (c, half) => { const i = Math.round((c / half + 1) / 2 * n), k = Math.min(i, n - i), s = i * 2 < n ? -1 : 1; return k === 0 ? s * half : i * 2 === n ? 0 : k < e ? s * (half - r * .4) : s * (half - r) * (n - 2 * k) / (n - 2 * e); };
  for (let i = 0; i < p.count; i++) {
    v.set(sn(p.getX(i), w / 2), sn(p.getY(i), h / 2), sn(p.getZ(i), d / 2)); q.set(THREE.MathUtils.clamp(v.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(v.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(q); if (v.lengthSq() < 1e-9) { p.setXYZ(i, q.x, q.y, q.z); continue; } v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, q.x + v.x * r, q.y + v.y * r, q.z + v.z * r);
  }
  return g;
}
/** A soft leaf or petal lying along +z from the origin, facing up. shape(t) = half width at t. */
export function leaf(len, shape, { bend = 0, cup = 0, curl = 0, nz = 6, nx = 4, thick = .03, notch = 0, keep = 0 } = {}) {
  nz = keep ? nz : q_(nz, 4); nx = q_(nx, 2); const P = [], I = [], C = [], w = nx + 1;
  for (let s = 0; s < 2; s++) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const t = j / nz, u = i / nx * 2 - 1, hw = shape(t), a = bend * t, x = u * hw, dome = (1 - u * u) * Math.min(1, hw / .1) * thick * (s ? -1 : 1);
    const z = (t - notch * (1 - Math.abs(u)) * smooth(.6, 1, t)) * len; P.push(x, Math.sin(a) * z * .5 + curl * t * t * len + cup * u * u * hw + dome, z * Math.cos(a * .5)); C.push(1 - Math.abs(u));
  }
  const n = w * (nz + 1); for (let s = 0; s < 2; s++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = s * n + j * w + i, b = a + w; s ? I.push(a, a + 1, b, a + 1, b + 1, b) : I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.userData.mid = C; return g;
}
export const petalShape = (w) => (t) => w * Math.pow(Math.sin(Math.PI * Math.min(1, .06 + t * .925)), .6) * (.55 + .45 * t);
export const leafShape = (w) => (t) => w * Math.sin(Math.PI * Math.pow(Math.min(1, t * .985 + .01), .75));
/** Heart shaped clover leaflet. */
export const heartShape = (w) => (t) => w * Math.pow(Math.sin(Math.PI * Math.min(.93, .02 + t * .95) * .92), .8) * (.45 + .75 * t);
/** Lobed oak leaf. */
export const oakShape = (w) => (t) => w * Math.sin(Math.PI * Math.pow(Math.min(1, t * .97 + .015), .8)) * (.72 + .34 * Math.abs(Math.sin(t * Math.PI * 4.5)));

/**
 * Collects coloured parts and bakes them into one geometry.
 * Vertex data: color, aM = (gloss, sway, tall, glow), aO = root the plant bends around.
 */
export class Builder {
  constructor() { this.n = 0; this.parts = []; this.base = new Matrix4(); this.root = [0, 0, 0]; }
  /** Everything added afterwards is placed relative to this matrix and bends around its foot. */
  at(m) { this.base = m; this.root = [m.elements[12], m.elements[13], m.elements[14]]; return this; }
  /** color: hex, or f(x,y,z,i,normalY) -> Color for painting details. */
  add(g, color, m, { gloss = .42, sway = 0, tall = 0, glow = 0, piece = null } = {}) {
    const M = m ? new Matrix4().multiplyMatrices(this.base, m) : this.base; this.parts.push({ g, color, M, m, gloss, sway, tall, glow, root: this.root, piece }); this.n += g.attributes.position.count; return this;
  }
  build() {
    const n = this.n, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n * 4), O = new Float32Array(n * 3), hasP = this.parts.some((p) => p.piece), Q = hasP ? new Float32Array(n * 4) : null, I = [];
    const v = new Vector3(), w = new Vector3(), c = new Color(), nm = new THREE.Matrix3(); let o = 0;
    for (const p of this.parts) {
      const a = p.g.attributes.position, b = p.g.attributes.normal, fn = typeof p.color === 'function'; nm.getNormalMatrix(p.M); if (!fn) c.set(p.color); const flip = p.M.determinant() < 0;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i); w.fromBufferAttribute(b, i); const col = fn ? p.color(v.x, v.y, v.z, i, w.y) : c; v.applyMatrix4(p.M); w.applyMatrix3(nm).normalize(); const j = o + i;
        P[j * 3] = v.x; P[j * 3 + 1] = v.y; P[j * 3 + 2] = v.z; N[j * 3] = w.x; N[j * 3 + 1] = w.y; N[j * 3 + 2] = w.z; C[j * 3] = col.r; C[j * 3 + 1] = col.g; C[j * 3 + 2] = col.b;
        A[j * 4] = p.gloss; A[j * 4 + 1] = p.sway; A[j * 4 + 2] = p.tall; A[j * 4 + 3] = p.glow; O[j * 3] = p.root[0]; O[j * 3 + 1] = p.root[1]; O[j * 3 + 2] = p.root[2]; if (Q && p.piece) { Q[j * 4] = p.piece[0]; Q[j * 4 + 1] = p.piece[1]; Q[j * 4 + 2] = p.piece[2]; Q[j * 4 + 3] = p.piece[3]; }
      }
      const ix = p.g.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const x = o + ix.getX(i), y = o + ix.getX(i + 1), z = o + ix.getX(i + 2); flip ? I.push(x, z, y) : I.push(x, y, z); } else for (let i = 0; i < a.count; i += 3) flip ? I.push(o + i, o + i + 2, o + i + 1) : I.push(o + i, o + i + 1, o + i + 2);
      o += a.count;
    }
    const g = new THREE.BufferGeometry(), S = (k, d, s) => g.setAttribute(k, new THREE.BufferAttribute(d, s)); S('position', P, 3); S('normal', N, 3); S('color', C, 3); S('aM', A, 4); S('aO', O, 3); if (Q) S('aP', Q, 4);
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1)); g.computeBoundingSphere(); this.parts.length = 0; return g;
  }
}
/** Shares parts out over several builders by where they stand, so whole strips of the garden can be skipped when out of view. */
export class Split {
  constructor(list, pick) { this.list = list; this.pick = pick; this.b = list[0]; }
  at(m) { this.b = this.list[this.pick(m.elements[12])]; this.b.at(m); return this; }
  add(...a) { this.b.add(...a); return this; }
}
/** Two-colour painter by a 0..1 function. */
export function mix2(a, b, f) { const A = new Color(a), B = new Color(b), o = new Color(); return (x, y, z, i, ny) => o.copy(A).lerp(B, Math.max(0, Math.min(1, f(x, y, z, i, ny)))); }
