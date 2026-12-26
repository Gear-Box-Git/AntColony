// The things standing about in each garden. Every maker adds parts to a Builder at a world matrix.
import * as THREE from 'three';
import { mat, lump, noise3, ball, ico, lathe, tube, rbox, leaf, petalShape, leafShape, heartShape, oakShape, mix2, smooth, smoothNormals, detail } from './garden_geo.js';
const T = Math.PI * 2, C = (h) => new THREE.Color(h);
const memo = new Map(), once = (k, f) => { k += detail(); if (!memo.has(k)) memo.set(k, f()); return memo.get(k); }, plain = () => detail() < .34;   // plain: only the shadow is made of this copy, small ornaments are left out   // geometry templates are shared by all maps

const capGeo = () => once('cap', () => lathe([[0, 1.02], [.3, .99], [.62, .84], [.88, .56], [1.04, .2], [1.06, .06], [.98, -.03], [.8, -.02], [.5, .06], [.2, .1], [0, .1]], 26));
export function toadstool(B, M, R, color = 0xe8283c) {
  B.at(M); const h = 1.65, lean = (R() - .5) * .35, m = mat(lean, h, 0, 0, 0, -lean * .5, 1.12, 1, 1.12);
  B.add(once('stem', () => lathe([[0, -.3], [.36, -.3], [.38, .02], [.3, .35], [.25, .9], [.27, 1.5], [.34, 1.8], [0, 1.82]], 14)), mix2(0xe9d3b4, 0xfff4e0, (x, y) => y / 1.2), mat(0, 0, 0, 0, 0, -lean * .5), { gloss: .5, sway: .25 });
  B.add(capGeo(), (x, y, z, i, ny) => (ny < -.2 ? C(0xf6ddc4) : C(color)), m, { gloss: .24, sway: .25 });
  const dot = once('dot', () => ball(1, 9, 6)), o = { gloss: .4, sway: .25 }, P = [[0, .06], [.42, 0], [.45, .22], [.5, .42], [.4, .63], [.46, .83], [.8, .1], [.84, .3], [.8, .52], [.86, .72], [.8, .92]];
  for (const [q, a] of P) { const an = a * T + lean * 9, r = Math.sin(q * 1.35) * 1.03, y = Math.cos(q * 1.42) * 1.0 + .02; const s = .085 + R() * .055; if (!plain()) B.add(dot, 0xfff7ea, new THREE.Matrix4().multiplyMatrices(m, mat(Math.cos(an) * r, y, Math.sin(an) * r, 0, 0, 0, 1).multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(an) * q, .9 - q * .5, Math.sin(an) * q).normalize())))).multiply(mat(0, 0, 0, 0, 0, 0, s, s * .5, s)), o); }
}
export function daisy(B, M, R, o = {}) {
  B.at(M); const h = o.h || 4.1, lx = (R() - .5) * .9, col = o.color || 0xffffff, sw = 1, tilt = o.tilt ?? .55, yaw = (R() - .5) * .8;
  B.add(tube([[0, -.2, 0], [lx * .2, h * .4, .05], [lx, h, .1]], (t) => .13 - t * .035, 8, 7), mix2(0x1c7a40, 0x4caf4b, (x, y) => y / h), null, { sway: sw });
  const H = mat(lx, h, .12, tilt, yaw, 0, o.s || 1), n = 15, pg = once('petal', () => leaf(1, petalShape(.17), { bend: .12, cup: .25, thick: .035, nz: 6, nx: 4 }));
  for (let i = 0; i < n; i++) B.add(pg, mix2(new THREE.Color(col).multiply(C(0xd8b9cc)), new THREE.Color(col).multiplyScalar(.9), (x, y, z) => z * 1.25), new THREE.Matrix4().multiplyMatrices(H, mat(0, .02 + (i % 2) * .03, 0, -.1 - R() * .1, i / n * T, 0, 1.12, 1, 1.12 + (i % 3) * .06)), { gloss: .5, sway: sw });
  B.add(once('daisyeye', () => lump(ball(.36, 18, 12), (x, y, z) => noise3(x * 26, y * 26, z * 26) * .018)), mix2(0xe08a10, 0xffc21c, (x, y) => .3 + y * 2), new THREE.Matrix4().multiplyMatrices(H, mat(0, .1, 0, 0, 0, 0, 1, .66, 1)), { gloss: .55, sway: sw });
  const lg = once('stemleaf', () => leaf(1.5, leafShape(.24), { bend: .9, cup: .3 })); for (let i = 0; i < 2; i++) B.add(lg, 0x2f9a48, mat(lx * .1, .4 + i * .5, 0, -.8, R() * T, 0), { sway: .4 });
}
export function stone(B, M, R, col = 0x9a8ea8) {
  B.at(M); const v = Math.floor(R() * 3), g = once('stone' + v, () => { const k = v * 3.1 + 1.3; return lump(ball(1, 20, 14), (x, y, z) => noise3(x * 1.5 + k, y * 1.6, z * 1.5) * .16); });
  B.add(g, mix2(new THREE.Color(col).multiplyScalar(.72), col, (x, y) => .5 + y), mat(0, .3, 0, 0, R() * T, 0, 1.12, .78, .95), { gloss: .5 }); B.add(g, mix2(0x8b7690, 0xb9a8b5, (x, y) => .5 + y), mat(1.02, .1, .55, .3, R() * T, 0, .42, .34, .4), { gloss: .5 });
}
export function stick(B, M, R, col = 0x9a5f38) {
  B.at(M); const g = tube([[-3.2, .2, .3], [-1.4, .28, -.12], [.6, .24, .14], [3.3, .3, -.2]], (t) => .24 - .08 * t + .025 * Math.sin(t * 40), 22, 8), p = mix2(0x6b3b2a, col, (x, y, z, i, ny) => .6 + ny * .5);
  B.add(g, p, null, { gloss: .7 }); B.add(tube([[.4, .3, .1], [1.1, .55, .9], [1.7, .8, 1.3]], (t) => .13 - t * .05, 8, 7), p, null, { gloss: .7 }); B.add(ball(.16, 8, 6), 0xe8c08a, mat(3.38, .3, -.2, 0, 0, 0, .3, 1, 1), { gloss: .6 }); B.add(once('stemleaf2', () => leaf(1, leafShape(.28), { bend: .4, cup: .2 })), 0x58b84a, mat(1.7, .8, 1.3, -.5, .8, 0), { sway: .4 });
}
export function cloverLeaf(B, m, s, col, sway = 1, piece) {
  const g = once('heart', () => leaf(1, heartShape(.6), { bend: -.12, cup: .22, thick: .05, nz: 9, nx: 6, notch: .2 })); const mid = g.userData.mid, A = C(col), D = C(col).multiplyScalar(.72), L = C(0xb4ecc0), o = new THREE.Color();
  // the pale chevron that makes clover read as clover
  const paint = (x, y, z, i) => { const v = (z - .52 + Math.abs(x) * .6) / .12; return o.copy(D).lerp(A, Math.min(1, z * 1.6)).lerp(L, Math.exp(-v * v) * .55); };
  for (let i = 0; i < 3; i++) B.add(g, paint, new THREE.Matrix4().multiplyMatrices(m, mat(0, 0, 0, -.12, i / 3 * T, 0, s)), { gloss: .42, sway, piece });
}
export function clover(B, M, R, h = 1.6, s = .8) { B.at(M); const lx = (R() - .5) * .5; B.add(tube([[0, -.1, 0], [lx * .3, h * .5, 0], [lx, h, 0]], .055, 6, 6), 0x2c8f52, null, { sway: 1 }); cloverLeaf(B, mat(lx, h, 0, .28, R() * T, 0), s, 0x2fae72); }
export function fern(B, M, R) {
  B.at(M); const lf = once('fernleaf', () => leaf(1, leafShape(.17), { bend: .25, cup: .2, nz: 4, nx: 2 })), n = 7;
  for (let k = 0; k < n; k++) {
    const a = k / n * T + R() * .5, L = 3.4 + R() * 1.2, pts = [], up = 2.4 + R() * 1.1; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new THREE.Vector3(Math.sin(a) * L * t, Math.sin(t * 2.25) * up, Math.cos(a) * L * t)); }
    B.add(tube(pts, (t) => .075 * (1 - t * .8), 10, 5), 0x3b7d34, null, { sway: .5 }); const c = new THREE.CatmullRomCurve3(pts), q = new THREE.Vector3();
    const st = plain() ? 3 : detail() < .55 ? 2 : 1;   // seen from afar, and in the shadow, half as many wider leaflets read the same
    for (let i = 1; i < 13; i += st) for (const sd of [-1, 1]) { const t = .08 + i / 13 * .9; c.getPoint(t, q); const s = [1.05, 1.35, 1.6][st - 1] * Math.sin(Math.PI * Math.min(1, .2 + t * .82)); B.add(lf, mix2(0x2d7a35, 0x7cc04a, (x, y, z) => .2 + t * .7), mat(q.x, q.y, q.z, .25 - t * .3, a + sd * 1.15, 0, s), { gloss: .5, sway: .5 }); }
  }
}
export function oakleaf(B, M, R, col = 0xd9822e, lite) { B.at(M); const g = once('oakleaf' + !!lite, () => leaf(3.2, oakShape(.95), { bend: .35, cup: .28, thick: .05, nz: detail() < .4 ? 10 : lite ? 13 : 20, nx: lite || detail() < .4 ? 2 : 4, keep: 1 })), dark = C(col).multiplyScalar(.6); B.add(g, mix2(dark, col, (x, y, z, i) => (g.userData.mid[i] > .9 ? .2 : .75 + Math.sin(z * 5) * .2)), mat(0, .1, -1.6, -.06, 0, .06), { gloss: .5 }); B.add(tube([[0, .15, -1.6], [0, .12, -2.1], [.12, .3, -2.6]], .06, lite ? 2 : 5, lite ? 4 : 6), dark, null, { gloss: .5 }); }
export function acornCap(B, M) { B.at(M); B.add(once('acorncap', () => lump(lathe([[0, .5], [.3, .46], [.6, .25], [.72, -.05], [.62, -.08], [.4, .12], [0, .2]], 20), (x, y, z) => Math.sin(Math.atan2(z, x) * 14 + y * 14) * .025 + Math.sin(Math.atan2(z, x) * 14 - y * 14) * .025)), mix2(0x6e3b1e, 0xb97a3a, (x, y) => .4 + y), null, { gloss: .6 }); B.add(tube([[0, .45, 0], [.05, .7, 0], [.16, .86, 0]], .07, 5, 6), 0x7a4a26, null, { gloss: .6 }); }
export function pot(B, M, R, plant = true) {
  B.at(M); const c = 0xd9683c; B.add(lathe([[0, 0], [1.35, 0], [1.42, .1], [1.95, 2.9], [2.16, 2.92], [2.24, 3.02], [2.28, 3.75], [2.2, 3.86], [2.02, 3.84], [1.96, 3.7], [1.92, 3.3], [0, 3.3]], 30), (x, y, z) => (y > 3.25 && Math.hypot(x, z) < 1.95 ? C(0x4c2a2c) : C(c).multiplyScalar(.82 + .18 * smooth(0, 2, y))), null, { gloss: .55 });
  if (!plant) return; const lf = once('potleaf', () => leaf(2.6, leafShape(.62), { bend: .9, cup: .25, nz: 9, nx: 4 }));
  for (let i = 0; i < 11; i++) B.add(lf, mix2(0x1f7f4a, i % 3 ? 0x43b356 : 0x82cf54, (x, y, z) => z / 2), mat(Math.sin(i * 2.4) * .3, 3.35 + (i % 3) * .2, Math.cos(i * 2.4) * .3, -.95 + (i % 3) * .28 + R() * .2, i * 2.4, 0, .8 + R() * .4), { gloss: .38, sway: .12 });
}
const tomatoGeo = () => once('tomato', () => lump(ball(1, 24, 16), (x, y, z) => Math.cos(Math.atan2(z, x) * 5) * .05 * (1 - Math.abs(y) * .6) - .22 * Math.exp(-((x * x + z * z) * 9)) * (y > 0 ? 1 : .3)));
export function tomatoPlant(B, M, R) {
  B.at(M); const h = 7.5, S = { sway: .1 }; B.add(tube([[.5, -.2, .1], [.52, 8.4, 0]], .11, 4, 7), 0xcf9d5e, null, { gloss: .6 }); B.add(tube([[0, -.2, 0], [.25, 2, .1], [-.1, 4.4, -.1], [.3, h, 0]], (t) => .24 - t * .12, 14, 8), 0x3f9145, null, S);
  const lf = once('tomleaf', () => leaf(1.5, (t) => leafShape(.5)(t) * (.8 + .28 * Math.abs(Math.sin(t * 11))), { bend: .6, cup: .2, nz: 12, nx: 4 }));
  for (let i = 0; i < 9; i++) { const y = 1.3 + i * .72, a = i * 2.4 + R(), L = 2.3 - i * .13, ex = Math.sin(a) * L, ez = Math.cos(a) * L; B.add(tube([[0, y, 0], [ex * .5, y + .35, ez * .5], [ex, y - .05, ez]], .07, 6, 5), 0x4d9c44, null, S); for (const [k, da] of [[1, 0], [.62, 1.1], [.62, -1.1], [.35, 1.2], [.35, -1.2]]) B.add(lf, mix2(0x1e7a3e, 0x56b448, (x, yy, z) => z / 1.3), mat(ex * k, y + Math.sin(k * 3) * .33, ez * k, .1, a + da, 0, .75 + R() * .3), { gloss: .45, sway: .1 }); }
  const cal = once('calyx', () => leaf(.6, leafShape(.12), { bend: -.5, nz: 4, nx: 2 }));
  for (const [y, a, s, c] of [[1.75, .5, .85, 0xe42b26], [2.9, 2.9, .72, 0xe8391f], [3.9, 5, .6, 0xf28a22], [5, 1.2, .48, 0x8fc23c]]) { const x = Math.sin(a) * 1.05, z = Math.cos(a) * 1.05; B.add(tube([[0, y + s + .5, 0], [x * .7, y + s + .45, z * .7], [x, y + s * .8, z]], .05, 6, 5), 0x4d9c44, null, S); B.add(tomatoGeo(), c, mat(x, y, z, 0, 0, 0, s, s * .86, s), { gloss: .16, sway: .1 }); for (let i = 0; i < 5; i++) B.add(cal, 0x3f9a3f, mat(x, y + s * .7, z, 0, i / 5 * T, 0, s * 1.2), { sway: .1 }); }
}
export function trowel(B, M) {
  B.at(M); const bl = new THREE.SphereGeometry(1, 24, 16); { const p = bl.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = (x + 1) / 2, w = .95 * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), .55); p.setXYZ(i, x * 2.4, y * .1 + z * z * .42 * w, z * w * 1.15); } smoothNormals(bl); }
  B.add(bl, 0xc6d3e2, mat(2.2, .35, 0, 0, 0, -.08), { gloss: .12 }); B.add(tube([[.2, .45, 0], [-.7, .95, 0], [-1.6, .85, 0]], .17, 8, 8), 0xaebccc, null, { gloss: .15 }); B.add(tube([[-1.5, .82, 0], [-2.6, .8, 0], [-4.2, .7, 0]], (t) => .4 + .12 * Math.sin(t * 5.2), 12, 12), mix2(0xd8342e, 0xff6a3c, (x, y) => y), null, { gloss: .22 }); B.add(tube([[-1.55, .83, 0], [-1.85, .82, 0]], .46, 2, 12), 0xffc93a, null, { gloss: .25 });
}
export function label(B, M, R) { B.at(M); B.add(rbox(.5, 4.6, .16, .08), mix2(0xd8ae74, 0xf5dcae, (x, y) => .5 + y * .3), mat(0, 1.4, 0, -.1, 0, .06), { gloss: .6 }); B.add(rbox(3, 1.9, .2, .2), 0xfff4dc, mat(.13, 4, -.2, -.1, 0, .06), { gloss: .45 }); const red = R() < .5; if (red) B.add(tomatoGeo(), 0xe42b26, mat(-.6, 4, -.05, 0, 0, 0, .48, .44, .12), { gloss: .3 }); else B.add(tube([[-.95, 3.75, 0], [-.3, 4.3, 0]], (t) => .28 - .2 * t, 6, 8), 0xf58a2a, null, { gloss: .3 }); for (let i = 0; i < 3; i++) B.add(rbox(1.2 - i * .25, .13, .05, .02, 2), 0x7c5a6a, mat(.75 - i * .1, 4.4 - i * .38, -.06, -.1, 0, .06)); }
/** Turned chair leg. The upper part dithers away so it never blocks the view (tall = 1). */
export function chairLeg(B, M) { B.at(M); const o = { gloss: .3, tall: 1 }; B.add(lathe([[0, 0], [.85, 0], [.95, .12], [.95, .5], [.8, .7]], 24), 0x4d3a48, null, { gloss: .5 }); B.add(lathe([[.7, .5], [.78, .9], [1.0, 1.5], [1.08, 2.1], [.86, 2.7], [.8, 2.9], [1.02, 3.05], [1.02, 3.3], [.8, 3.45], [.82, 5], [.98, 7.5], [1.05, 9.5], [1.05, 13]], 24), mix2(0xc4763a, 0xe59a4e, (x, y) => .5 + Math.sin(y * 5 + x * 3) * .3), null, o); }
export function bowl(B, M, R) {
  B.at(M); B.add(lathe([[0, .25], [1.6, .3], [2.35, .7], [2.6, 1.6], [2.72, 1.78], [2.9, 1.7], [3.3, .3], [3.36, .06], [3.2, 0], [0, 0]], 44), (x, y, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x); return r > 2.7 && y > .5 && y < 1.3 && Math.cos(a * 7) > .3 ? C(0xfff2dc) : r < 2.6 && y < 1.6 ? C(0x1c7fa8) : C(0x2fa3c4); }, null, { gloss: .14 });
  const k = once('kib', () => lump(ball(.34, 10, 8), (x, y, z) => noise3(x * 6, y * 6, z * 6) * .04)); for (let i = 0; i < 40; i++) { const r = Math.sqrt(R()) * 2.05, a = R() * T; B.add(k, i % 4 ? 0xb5652f : 0xd98a45, mat(Math.cos(a) * r, .62 + (1 - r / 2.2) * .7 + R() * .15, Math.sin(a) * r, R() * 3, R() * 3, 0, .9 + R() * .3, .7, .9), { gloss: .6 }); }
}
export function button(B, M, R, col = 0xf2b52e) { B.at(M); const ring = lathe([[0, .1], [.62, .1], [.72, .26], [.95, .3], [1.05, .2], [1.05, .08], [.98, 0], [0, 0]], 32); B.add(ring, col, null, { gloss: .16 }); for (let i = 0; i < 4; i++) B.add(ball(.13, 10, 6), 0x5a2a3a, mat(Math.cos(i * T / 4 + .78) * .27, .1, Math.sin(i * T / 4 + .78) * .27, 0, 0, 0, 1, .25, 1), { gloss: .6 }); }
export function cork(B, M) { B.at(M); B.add(lump(lathe([[0, -1.2], [.62, -1.2], [.72, -1.1], [.82, 1.1], [.74, 1.2], [0, 1.2]], 22), (x, y, z) => noise3(x * 6, y * 6, z * 6) * .025), mix2(0xb8793f, 0xe6b377, (x, y, z) => .6 + noise3(x * 7, y * 7, z * 7) * .7), mat(0, .72, 0, 0, .5, Math.PI / 2), { gloss: .8 }); B.add(lathe([[0, 0], [.6, 0], [.62, .1], [0, .1]], 20), 0xb02846, mat(.95, .72, -.52, 0, .5, -Math.PI / 2), { gloss: .5 }); }
export function toyCar(B, M) {
  B.at(M); const red = 0xf0c02a, G = { gloss: .14 }; B.add(rbox(4.6, 1.15, 2.3, .5, 6), red, mat(0, 1.15, 0), G); B.add(rbox(2.4, 1.2, 1.95, .5, 6), 0xfff0d2, mat(-.25, 2.1, 0), G); B.add(rbox(2.46, .62, 1.5, .25, 5), 0x3d8fc4, mat(-.25, 2.15, 0), { gloss: .08 }); B.add(rbox(1.6, .62, 2.0, .25, 5), 0x3d8fc4, mat(-.25, 2.15, 0), { gloss: .08 });
  const w = lathe([[0, -.26], [.5, -.26], [.68, -.2], [.74, 0], [.68, .2], [.5, .26], [0, .26]], 24), h = lathe([[0, .2], [.36, .2], [.3, .32], [0, .36]], 16); for (const x of [-1.4, 1.4]) for (const s of [-1, 1]) { B.add(w, 0x3a2634, mat(x, .74, s * 1.12, s * Math.PI / 2, 0, 0), { gloss: .5 }); B.add(h, 0xfff0d2, mat(x, .74, s * 1.12, s * Math.PI / 2, 0, 0), G); }
  for (const s of [-1, 1]) B.add(ball(.24, 12, 8), 0xfff8e6, mat(2.28, 1.3, s * .72, 0, 0, 0, .5, 1, 1), { gloss: .1, glow: .4 }); B.add(rbox(.3, .28, 2.2, .12), 0xd7dde6, mat(2.35, .75, 0), { gloss: .15 }); B.add(tube([[-1.5, 2.1, 0], [-2.2, 1.8, 0]], .1, 3, 6), red, null, G);
}
export function sprout(B, M, R) { B.at(M); const h = .5 + R() * .5; B.add(tube([[0, -.1, 0], [.04, h, 0]], .05, 4, 6), 0x7bbf52, null, { sway: 1 }); const g = once('cot', () => leaf(.6, heartShape(.24), { bend: .4, cup: .2, nz: 5, nx: 4 })); const a = R() * 6; for (const s of [0, Math.PI]) B.add(g, 0x74cc55, mat(.04, h, 0, -.35, a + s, 0, .8 + R() * .5), { sway: 1, gloss: .35 }); }
export function shellChips(B, M, R, col) { B.at(M); for (let i = 0; i < 5; i++) B.add(once('chip', () => lump(ico(.3, 1), (x, y, z) => noise3(x * 8, y * 8, z * 8) * .06)), col, mat((R() - .5) * 2, .08, (R() - .5) * 2, R(), R() * 6, 0, .5 + R() * .8, .35 + R() * .3, .5 + R() * .6), { gloss: .6 }); }

/** A round lettuce with frilly leaves. */
export function lettuce(B, M, R) {
  B.at(M); const lf = once('lettuce', () => leaf(1.25, (t) => .62 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + t * .8)), .6) * (1 + .1 * Math.sin(t * 34)), { bend: -.95, cup: .35, nz: 14, nx: 5, thick: .035 })), red = R() < .35;
  for (let k = 0; k < 3; k++) for (let i = 0, n = 7 - k * 2; i < n; i++) B.add(lf, mix2(red ? 0xb8d06a : 0xc9e88a, red ? 0x9a3a62 : [0x4cae48, 0x6fc452, 0x93d862][k], (x, y, z) => z * 1.1 - .15), mat(0, .08 + k * .1, 0, -.45 - k * .38, i / n * T + k * .5 + R() * .2, 0, (1 - k * .17) * (.92 + R() * .15)), { gloss: .5, sway: .1 });
}
/** A soft heap of moss. */
export function moss(B, M, R) { B.at(M); const g = once('moss' + Math.floor(R() * 3), () => { const k = R() * 9; return lump(ball(1, 14, 9), (x, y, z) => noise3(x * 3 + k, y * 3, z * 3) * .16 + noise3(x * 9, y * 9 + k, z * 9) * .06); }), c = [0x4f9a3a, 0x6fb244, 0x3f8a42][Math.floor(R() * 3)], n = 2 + Math.floor(R() * 3); for (let i = 0; i < n; i++) { const s = (.75 - i * .13) * (.8 + R() * .5); B.add(g, mix2(C(c).multiplyScalar(.5), c, (x, y) => .25 + y * 1.1), mat(i ? Math.sin(i * 2.3 + s) * .85 : 0, 0, i ? Math.cos(i * 2.3 + s) * .7 : 0, 0, R() * T, 0, s, s * .55, s), { gloss: .85, sway: .9 }); } }
/** Woodland bells: one arched stem with a row of hanging flowers. */
export function bells(B, M, R) {
  B.at(M); const col = [0x7a6cf0, 0x9a78f2, 0x5f86ee][Math.floor(R() * 3)], few = detail() < .55, bell = once('bell', () => (few ? lathe([[0, .3], [.17, .2], [.25, -.05], [0, .1]], 6) : lathe([[0, .3], [.1, .29], [.17, .2], [.18, .06], [.25, -.04], [.22, -.05], [.12, .06], [0, .12]], 10))), lf = once('bellleaf', () => leaf(1.7, leafShape(.13), { bend: .8, cup: .3, nz: 6, nx: 2 }));
  for (let k = 0, n = 2 + Math.floor(R() * 2); k < n; k++) { const x0 = (R() - .5) * .9, z0 = (R() - .5) * .7, h = 1.7 + R() * .9, d = R() < .5 ? 1 : -1, P = [[x0, -.1, z0], [x0 + d * .08, h * .6, z0], [x0 + d * .35, h, z0], [x0 + d * .8, h * .93, z0 + .05]]; B.add(tube(P, (t) => .055 - t * .025, 9, 5), 0x4a9a4a, null, { sway: .9 }); const cu = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p))), q = new THREE.Vector3(); for (let i = 0; i < 5; i++) { cu.getPoint(.55 + i * .11, q); B.add(bell, mix2(C(col).multiplyScalar(.75), col, (x, y) => .3 + y * 3), mat(q.x, q.y - .34, q.z + (i % 2 ? .1 : -.06), .12, i * 1.3, d * .15, 1.05 - i * .1), { gloss: .4, sway: .9 }); } }
  for (let i = 0; i < 4; i++) { const at = mat(0, 0, 0, -.9 + R() * .3, i * 1.6 + R(), 0, .8 + R() * .3); if (!plain()) B.add(lf, 0x3a9048, at, { sway: .4 }); }
}

export const MAKERS = {
  toadstool: (B, m, R, map, i) => toadstool(B, m, R, i % 3 === 2 ? 0xf59a23 : 0xea2a44), daisy, stone: (B, m, R, map) => stone(B, m, R, map.id === 'greenhouse' ? 0xb87a62 : 0x9a8794), stick: (B, m, R) => stick(B, m, R), fern, oakleaf: (B, m, R) => oakleaf(B, m, R, [0xe08a2c, 0xc9562a, 0xe8b03a, 0xb8702f][Math.floor(R() * 4)]),
  pot: (B, m, R) => pot(B, m, R), tomatoplant: tomatoPlant, trowel, label, chairleg: chairLeg, bowl, button: (B, m, R) => button(B, m, R, R() < .5 ? 0xf2b52e : 0xe8456a), toy: toyCar, cork,
};
