// Everything that lies about inside the rooms: food, dew, mushrooms, the queen's cushion, the young, guard racks,
// mould and woodpecker holes. All instanced; still life is rebuilt only when a store changes.
import * as THREE from 'three';
import { FLOOR } from '../sim/nest.js';
import { hash, clamp, sm, Pool, tint, merge, lump, ball, tube, toy, setDet, few } from './nestkit.js';

const C = (h) => new THREE.Color(h), GOLD = C(0xffc83a);
/** Height of the roof of a room at x. */
const roof = (r, x) => r.cy + r.ry * Math.max(0, 1 - (Math.abs(x - r.cx) / r.rx) ** 2.5) ** (1 / 2.2);

// ---- toy shapes, all about one unit across ----
function crumbs() { const l = []; for (let i = 0; i < 6; i++) l.push(lump(.3 - (i % 3) * .05, 1, .11, i * 1.7, 2.6).translate(Math.cos(i * 2.4) * .22, (i % 3) * .14 - .14, Math.sin(i * 2.4) * .2)); return tint(merge(l), (x, y, z) => C(0xf7d27a).lerp(C(0xffecb0), sm(-.2, .5, y)).lerp(C(0xdba04e), hash(Math.round(x * 9), Math.round(z * 9 + y * 5)) * .35)); }
function raspberry() {
  const l = []; for (let k = 0; k < 5; k++) { const a = k / 4, y = .42 - a * .84, R = .5 * Math.sqrt(Math.max(.05, 1 - (a - .38) ** 2 * 2.1)), n = Math.max(3, Math.round(R * few(14, 9))), b = few(16, 21) / 100; for (let i = 0; i < n; i++) { const h = i / n * 6.283 + k * .5; l.push(tint(ball(b, Math.cos(h) * R * .82, y, Math.sin(h) * R * .82, 7, 5), (x, yy) => C(0xe5203f).lerp(C(0xff5a68), sm(-.1, .15, yy - y)))); } }
  l.push(tint(ball(.42, 0, 0, 0, 10, 8), 0xb0142e)); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; l.push(tint(new THREE.ConeGeometry(.1, .42, 5).scale(1, 1, .4).rotateZ(1.25).translate(-.2, .5, 0).rotateY(a), 0x43b545)); } return merge(l);
}
const seed = () => tint(ball(.5, 0, 0, 0, 14, 10, 1, .62, .62), (x) => C(0xf4c83a).lerp(C(0xffee8e), sm(-.5, .5, x)));
function beeBit() { return tint(ball(.5, 0, 0, 0, 20, 12, 1, .74, .74), (x) => (Math.abs(((x + 5.06) * 4.4) % 1 - .5) < .24 ? 0x7a3c18 : 0xffb52a)); }
function blueberry() { const g = ball(.5, 0, 0, 0, 18, 14), l = [tint(g, (x, y) => C(0x2f45c8).lerp(C(0x5a78f0), sm(.1, .5, y)))]; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; l.push(tint(new THREE.ConeGeometry(.09, .2, 5).translate(Math.cos(a) * .15, .53, Math.sin(a) * .15), 0x24308e)); } return merge(l); }
function mushroom() {
  const cap = new THREE.LatheGeometry([[0, .98], [.16, .97], [.32, .91], [.45, .8], [.52, .66], [.52, .59], [.46, .56], [.3, .6], [.08, .62]].reverse().map((p) => new THREE.Vector2(...p)), few(18, 9));
  const st = new THREE.LatheGeometry([[.13, 0], [.1, .12], [.085, .4], [.1, .64]].map((p) => new THREE.Vector2(...p)), 10); const l = [tint(cap, (x, y) => (y < .61 ? 0xcff8f0 : C(0x1fc3c8).lerp(C(0x62ebe4), sm(.6, 1, y)))), tint(st, 0xd8f3e4)];
  for (let i = 0; i < 6; i++) { const a = i * 1.1 + .3, R = .2 + (i % 2) * .15, y = .955 - R * R * .75; l.push(tint(ball(.05, Math.cos(a) * R, y, Math.sin(a) * R, 7, 5, 1, .5, 1), 0xd6fffb)); } return merge(l);
}
function globe() { return tint(ball(1, 0, 0, 0, 22, 16), 0xffffff); }
function holder() { const l = [tint(ball(.2, 0, .02, 0, 10, 8), 0xb82230)]; for (const s of [-1, 1]) for (const k of [0, 1]) l.push(tint(tube([[0, .05, 0, .035], [s * (.2 + k * .1), .13 - k * .06, .08, .03], [s * (.28 + k * .14), .3, .02, .022]], 5), 0x4a1a22)); return merge(l); }
function egg() { return tint(ball(.5, 0, 0, 0, 14, 10, 1, .7, .7), (x, y) => C(0xffffff).lerp(C(0xf5dcc4), sm(.1, -.4, y))); }
function larva() {
  const l = [], sizes = [[-.4, .16], [-.25, .225], [-.08, .26], [.1, .262], [.26, .24]], base = (y, cy) => C(0xfff4e0).lerp(C(0xf3c9a4), sm(.02, -.2, y - cy));
  sizes.forEach(([x, r], i) => { const cy = r * .92 + (i === 0 ? .02 : 0); l.push(tint(ball(r, x, cy, 0, 11, 8, .74, 1, 1), (a, y) => base(y, cy))); });
  const hx = .44, hy = .31; l.push(tint(ball(.245, hx, hy, 0, 14, 11), (a, y) => base(y, hy)));
  for (const s of [-1, 1]) { l.push(tint(ball(.062, hx + .15, hy + .06, s * .15, 9, 7), 0x2a1018), tint(ball(.055, hx + .11, hy - .06, s * .185, 8, 6, .8, .6, .5), 0xff9a94)); }
  l.push(tint(ball(.026, hx + .238, hy - .035, 0, 6, 5, .5, 1, 1.5), 0xb0505a)); return merge(l);
}
function pupa() { const g = ball(.5, 0, .34, 0, 22, 14, 1, .66, .66), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = 1 + .045 * Math.cos((x + .5) * 34); p.setY(i, .34 + (p.getY(i) - .34) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return merge([tint(g, (x, y) => C(0xf2dcb4).lerp(C(0xfff6e0), sm(.1, .55, y)).lerp(C(0xd8a874), .5 * sm(.35, .48, Math.abs(x)))), tint(ball(.035, .3, .5, .24, 6, 5), 0x4a1a22), tint(ball(.035, .2, .56, .26, 6, 5), 0x4a1a22)]); }
function crown() { const l = [tint(new THREE.CylinderGeometry(.17, .15, .1, 12, 1, true), 0xffc21e)]; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; l.push(tint(new THREE.CylinderGeometry(.012, .035, .17, 5).translate(Math.cos(a) * .16, .11, Math.sin(a) * .16), 0xffc21e), tint(ball(.045, Math.cos(a) * .17, .2, Math.sin(a) * .17, 7, 6), 0xffe066)); } return merge(l); }
function cushion() { let g = new THREE.IcosahedronGeometry(1, few(5, 3)); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 17 + z * 5) * Math.cos(z * 19 - x * 4) * .035 + Math.sin(x * 37) * Math.cos(z * 41 + y * 13) * .02; p.setXYZ(i, x * (1 + n), Math.sign(y) * Math.abs(y) ** 1.25 * (1 + n * 2.5), z * (1 + n)); } g = merge([g]); g.computeVertexNormals(); return tint(g, (x, y, z) => C(0x2f9a3c).lerp(C(0x7ad24e), clamp(.45 + y * .3 + Math.sin(x * 17 + z * 5) * Math.cos(z * 19 - x * 4) * .5))); }
function acornCap() { const g = new THREE.SphereGeometry(.5, 18, 9, 0, 6.2832, 0, 1.6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + .05 * Math.sin(a * 9 + y * 16) * Math.sin(a * 9 - y * 16); p.setXYZ(i, x * k, y * .8 * k, z * k); } g.computeVertexNormals(); return merge([tint(g, (x, y) => C(0x9a5a24).lerp(C(0xc98440), sm(0, .4, y))), tint(new THREE.CylinderGeometry(.045, .07, .2, 7).translate(0, .46, 0), 0x7a4420), tint(new THREE.CircleGeometry(.49, 18).rotateX(Math.PI / 2), 0x6a3a1c), tint(new THREE.TorusGeometry(.48, .05, 6, 18).rotateX(Math.PI / 2), 0xb87434)]); }
function rack() {   // a twig rail with thorn spears leaning on it, and two pegs above
  const l = [tint(tube([[-1.15, .52, .1, .06], [0, .56, .14, .055], [1.15, .5, .1, .05]], 7), 0xc07f4a)]; for (const s of [-1, 1]) l.push(tint(tube([[s * 1, 0, .12, .07], [s * .98, .4, .12, .06], [s * 1.02, .72, .1, .045]], 7), 0xb06e3e));
  for (let i = 0; i < 5; i++) { const x = -.72 + i * .36; l.push(tint(new THREE.ConeGeometry(.085, 1.05 + (i % 2) * .16, 8).rotateX(-.16).translate(x, .54, .24), (a, y) => C(0xc8684a).lerp(C(0xffe2b8), sm(.55, 1, y)))); }
  return merge(l);
}
const peg = () => tint(tube([[0, 0, -.1, .06], [0, .03, .22, .05], [0, .12, .34, .045]], 7), 0x8a5230);
function fuzz() {   // a soft tuft: many little puffs, pale outside
  const l = [lump(.34, 1, .1, 5)]; for (let i = 0; i < 24; i++) { const y = 1 - (i + .5) / 24 * 1.8, a = i * 2.4, R = Math.sqrt(Math.max(0, 1 - y * y)), h = .3 + hash(i, 2) * .13; l.push(ball(.09 + hash(i, 4) * .075, Math.cos(a) * R * h, y * h * .85, Math.sin(a) * R * h, 6, 5)); }
  return tint(merge(l), (x, y, z) => C(0x5f7f68).lerp(C(0xa9c49a), sm(.3, .5, Math.hypot(x, y, z))));
}
function dayHole() { const N = 22, p = [0, 0, 0], ix = [], c = [1, 1, 1]; for (let i = 0; i < N; i++) { const a = i / N * 6.2832, r = i % 2 ? .72 + hash(i, 1) * .1 : .98 + hash(i, 2) * .14; p.push(Math.cos(a) * r, Math.sin(a) * r, 0); c.push(.62, .9, 1); ix.push(0, i + 1, (i + 1) % N + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g; }
function splinters() { const l = []; for (let i = 0; i < 17; i++) { const a = i / 17 * 6.2832, h = .3 + hash(i, 4) * .4; l.push(tint(new THREE.ConeGeometry(.1, h, 4).scale(1, 1, .6).translate(0, -h * .28, 0).rotateX(.6 + hash(i, 6) * .5).rotateZ(a + Math.PI / 2 + (hash(i, 5) - .5) * .5 + Math.PI).translate(Math.cos(a) * 1.02, Math.sin(a) * 1.02, .1), i % 3 ? 0xffd694 : 0xc07a40)); } return merge(l); }

export class Rooms {
  constructor(ctx) {
    this.ctx = ctx; const g = (this.group = new THREE.Group()); g.name = 'rooms'; ctx.scene.add(g); const hi = ctx.quality !== 'low';
    const clayM = (this.mat = toy()), P = (make, max, mat = clayM, o) => { setDet(ctx.quality === 'high' ? 1 : .8); const p = new Pool(g, make(), mat, max, { cast: hi, ...o }); setDet({ high: .5, medium: .42, low: .34 }[ctx.quality] || .5); p.near = p.mesh.geometry; p.mesh.pool = p; p.cast = p.mesh.castShadow; p.far = make(); setDet(1); if (p.mesh.castShadow) ctx.stage?.casts?.(p.mesh, p.far); return p; };
    const glowM = (this.glowM = toy({ glow: .2, roughness: .3 })), soft = toy({ roughness: .85, rim: .35, rimColor: 0xcfe88a });
    const dew = (this.dewM = toy({ roughness: .12, envMapIntensity: 1 })), base = dew.onBeforeCompile; dew.customProgramCacheKey = () => 'dewglobe';
    dew.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance += vColor.rgb*uGlow;', /* glsl */`
      float nv = abs(dot(normal, normalize(vViewPosition))); float low = clamp(.5-normal.y*.6,0.,1.);      // light gathers low in a drop of honey
      diffuseColor.rgb = mix(vec3(.42,.07,.0), vec3(.6,.22,.0), nv); totalEmissiveRadiance += mix(vec3(.75,.13,0.), vec3(1.5,.86,.03), pow(nv,1.5)*(.25+.75*low))*uGlow;`); }; dew.userData.glow.value = .6;
    const young = (this.youngM = toy({ roughness: .5, wriggle: true, glow: .1 }));
    this.p = {
      item: [P(crumbs, 150), P(raspberry, 60), P(seed, 200), P(beeBit, 110), P(blueberry, 90)],
      globe: P(globe, 90, dew), hold: P(holder, 90), mush: P(mushroom, 170, glowM), pad: P(cushion, 14, soft),
      egg: P(egg, 160, young, { color: 1 }), larva: P(larva, 160, young, { color: 1 }), pupa: P(pupa, 120, young, { color: 1 }), crown: P(crown, 24),
      cap: P(acornCap, 50), rack: P(rack, 12), peg: P(peg, 50), fuzz: P(fuzz, 170, toy({ roughness: .95, rim: .55, rimColor: 0xe8f8dc })),
      hole: P(dayHole, 6, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), { cast: false, receive: false }), splint: P(splinters, 6),
    };
    this.box = [0, 0, 0, 0]; this.v = new THREE.Vector3(); this.sig = NaN; this.piles = new Map(); this.shown = new Map(); this.t = 0;
  }
  sees(r) { const b = this.box; return r.cx + r.rx > b[0] && r.cx - r.rx < b[1] && r.cy + r.ry > b[2] && r.cy - r.ry < b[3]; }
  /** Part of the cut face the camera can see, so far away rooms cost nothing. */
  look(cam) {
    const b = this.box, v = this.v, o = cam.position; b[0] = b[2] = 1e9; b[1] = b[3] = -1e9;
    for (let c = 0; c < 4; c++) { v.set(c & 1 ? 1 : -1, c & 2 ? 1 : -1, .5).unproject(cam).sub(o); let k = v.z < -1e-4 ? (-2 - o.z) / v.z : 400; if (k < 0 || k > 400) k = 400; const x = o.x + v.x * k, y = o.y + v.y * k; b[0] = Math.min(b[0], x - .7); b[1] = Math.max(b[1], x + .7); b[2] = Math.min(b[2], y - .7); b[3] = Math.max(b[3], y + .7); }
  }
  /** Places for food in a larder, lowest first: a heap in two rows against the back wall. */
  spots(r, y) {
    const k = r.id + ':' + r.rx + ':' + r.ry; let s = this.piles.get(k); if (s) return s; s = []; const gap = .56;
    for (let row = 0; row < 5; row++) for (let d = 0; d < 2; d++) { const w = r.rx * (.8 - row * .13) - d * .1; for (let x = -w; x <= w; x += gap) { const i = s.length, X = r.cx + x + (row % 2) * gap * .5 + (hash(i, r.id) - .5) * .16, Y = y + .24 + row * .4; if (Math.abs(X - r.cx) > r.rx * .86 || Y > roof(r, X) - .5) continue; s.push({ x: X, y: Y, z: -1.72 + d * .5 + (hash(i, 3) - .5) * .12, o: row * 1.3 + Math.abs(x) / r.rx * 1.9 + d * .35 + hash(i, 8) * .5, h: hash(i, r.id + 2), a: hash(i, 7) * 6.28 }); } }
    s.sort((a, b) => a.o - b.o); this.piles.set(k, s); return s;
  }
  /** The longest stretch of whole floor in a room as [middle, half width], so a mat never hangs over a tunnel mouth. */
  ledge(n, r, y, w) {
    let b = 0, m = r.cx, a = NaN; const lo = r.cx - w, hi = r.cx + w;
    for (let x = lo; ; x += .15) { const gone = x > hi || n.isOpen(x, y - .4); if (gone) { if (x - a > b) { b = x - a; m = (x + a) / 2; } a = NaN; } else if (a !== a) a = x; if (x > hi) break; }
    return [m, Math.max(.01, b / 2)];
  }
  still(sim, n) {
    const { item, globe, hold, mush, pad, cap, rack, peg, fuzz: fz, hole, splint } = this.p, all = [...item, globe, hold, mush, pad, cap, rack, peg, fz, hole, splint]; for (const p of all) p.begin();
    for (const r of n.rooms) {
      if (!this.sees(r)) continue;
      const y = n.floorY(r), ready = r.done || r.dug > .85, f = clamp(r.stock / (r.cap || 1), 0, 1.1);
      if (r.kind === 'larder' && r.stock >= .5) {
        const s = this.spots(r, y), N = Math.min(s.length, Math.ceil(s.length * Math.min(1, f) ** .85 * .98)), W = [1, .4, 1, .8, .65], sum = r.mix.reduce((a, b, i) => a + b * W[i], 0) || 1;   // big things need fewer
        for (let k = 0; k < N; k++) {
          const q = s[k]; let h = ((k * .618 + q.h * .22) % 1) * sum, t = 0; while (t < 4 && (h -= r.mix[t] * W[t]) > 0) t++;
          if (r.mix[t] <= 0) t = Math.max(0, r.mix.findIndex((v) => v > 0)); const S = [.72, .95, .5, .62, .68][t] * (.9 + q.h * .22), up = t === 1 ? .2 : t === 2 ? -.05 : 0;
          item[t].put(q.x, q.y + up - .02, q.z, S, S, S, t === 1 || t === 4 ? (q.h - .5) * .5 : (q.h - .5) * 1.4, q.a, 0);
          if (r.mould > 0 && q.h * .95 + k / N * .25 < r.mould) { const m = .35 + r.mould * .65 * (.6 + q.a * .1); fz.put(q.x + .05, q.y + .16, q.z + .24, m, m * .8, m, q.a, q.a, 0); }
        }
        if (r.mould > .15) for (let k = 0; k < 6 + r.mould * 16; k++) { const x = r.cx + (hash(k, 5) - .5) * r.rx * 1.5 * (.4 + r.mould * .6), m = .16 + hash(k, 6) * .32 * r.mould; fz.put(x, y + .02, -.55 - hash(k, 7) * 1.1, m, m * .7, m, k, k * 2, 0); }
      } else if (r.kind === 'dew' && ready) {
        const c = Math.max(3, Math.round(r.rx * 1.45)), w = r.rx * .74; for (let k = 0; k < c; k++) { const x = r.cx + (c > 1 ? (k / (c - 1) * 2 - 1) * w : 0) + (hash(k, r.id) - .5) * .12, top = roof(r, x) - .02, z = -1.05 - (k % 2) * .42 - hash(k, 3) * .15, v = clamp(f * 1.15 + (hash(k, r.id + 4) - .5) * .3 * (f > .02 ? 1 : 0)), R = Math.min(.12 + .47 * Math.cbrt(Math.max(0, v)) * (.85 + hash(k, 9) * .25), r.ry * .4); hold.put(x, top - .1, z, 1.05); globe.put(x, top - .16 - R * .92, z, R, R * 1.05, R); }
      } else if (r.kind === 'farm' && ready) {
        const leaf = clamp((r.leaf || 0) / (r.cap || 1)); const L = this.ledge(n, r, y, r.rx * .8); if (L[1] > .5) pad.put(L[0], y - .06, -1.15, L[1], .2 + leaf * .14, .85);
        const c = Math.round(5 + clamp(f) * Math.min(26, r.rx * 4.6)); for (let k = 0; k < c; k++) { const a = (k * .618 + r.id * .1) % 1, x = L[0] + (a * 2 - 1) * L[1] * .92, e = 1 - Math.abs(a * 2 - 1) ** 3, big = (k % 3 === 0 ? 1.15 : k % 3 === 1 ? .8 : .55) * (.35 + .65 * Math.min(1, f * 1.7 + .12)) * (.85 + hash(k, 2) * .3), z = k % 3 === 0 ? -1.55 - hash(k, 4) * .2 : k % 3 === 1 ? -1.15 : -.75 - hash(k, 4) * .2; const H = Math.min(big, (roof(r, x) - y) * .7); mush.put(x, y + .02 + .1 * e, z, H, H, H, (hash(k, 5) - .5) * .25, k, 0); }
      } else if (r.kind === 'queen' && ready) pad.put(sim.queen.x + .1, y - .08, -.98, 2.3, .32, .92);
      else if (r.kind === 'nursery' && ready) { const L = this.ledge(n, r, y, r.rx * .7); if (L[1] > .5) pad.put(L[0], y - .1, -1.3, L[1], .17, .7); }
      else if (r.kind === 'post' && ready) {
        const s = Math.min(1.25, r.rx * .36); rack.put(r.cx - r.rx * .36, y, -1.85, s, s, s); const c = Math.max(3, Math.floor(r.rx * 1.15)); for (let k = 0; k < c; k++) { const x = r.cx + ((k + .5) / c * 2 - 1) * r.rx * .66, Y = Math.min(roof(r, x) - .5, r.cy + r.ry * (.44 - (k % 2) * .26)); peg.put(x, Y - .06, -2.05, 1); cap.put(x, Y + .02, -1.68, .85, .85, .85, (hash(k, 1) - .5) * .3, (hash(k, 2) - .5) * .5, .95); }
      }
      if (r.hole > 0) { const sd = Math.sign(r.cx) || 1, x = r.cx + sd * r.rx * .62, Y = r.cy + r.ry * .14, R = r.ry * .52 * (.25 + .75 * clamp(r.hole)); hole.put(x, Y, -1.98, R * 1.1, R, 1); splint.put(x, Y, -1.95, R * 1.1, R, R); }
    }
    for (const p of all) p.end();
  }
  young(sim, n, t) {
    const { egg: e, larva: l, pupa: u, crown: c } = this.p; e.begin(); l.begin(); u.begin(); c.begin(); const W = 0xffffff;
    const B = this.box; for (const b of sim.brood) { if (b.by > 0) continue;
      if (b.x < B[0] || b.x > B[1] || b.y < B[2] || b.y > B[3]) continue;
      const h = hash(b.id, 1), roy = b.royal, held = b.by > 0, z = held ? -.62 : -.55 - h * .55, bob = b.y < n.waterY ? Math.sin(t * 2 + h * 9) * .06 : 0, lift = held ? .5 : -.05, sd = h > .5 ? 0 : Math.PI, x = b.x, y = b.y + bob + lift, k = roy ? 1.45 : 1; let top = 0, s;
      if (b.stage === 0) { s = (.34 + b.p * .05) * k; e.put(x, y + s * .34, z, s, s, s, .35 + (h - .5) * .7, h * 2, 0, roy ? 0xffdf8a : W); top = s * .66; }
      else if (b.stage === 1) { s = (.6 + b.p * .34) * k; const q = 1 + Math.sin(t * 2.6 + h * 20) * .035; l.put(x, y, z, s * q, s / q, s, 0, sd + (sd ? 1 : -1) * (.3 + h * .5), 0, roy ? 0xffdc8c : W); top = s * .47; }
      else { s = .8 * k; const j = b.p > .75 ? Math.sin(t * 16 + h * 9) * .07 * (b.p - .75) * 4 : 0; u.put(x, y - .02, z, s, s, s, j, sd + (sd ? 1 : -1) * h * .4, 0, roy ? 0xffdc8c : W); top = s * .66; }
      if (roy) { const o = b.stage === 1 ? s * .4 * (sd ? -1 : 1) * .8 : 0, q = b.stage === 0 ? .8 : 1.15; c.put(x + o, y + top + .05, z, q, q, q, Math.sin(t * 2.6 + h * 20) * .06); }
    }
    e.end(); l.end(); u.end(); c.end();
  }
  update(sim, view, dt) {
    this.group.visible = view.nest !== false; const px = view.px * (this.ctx.renderer?.getPixelRatio?.() || 1), far = px < (this.isFar ? 66 : 60) * { high: 1, medium: 1.45, low: 9 }[this.ctx.quality]; const cast = this.ctx.quality !== 'low' && px > (this.casting ? 43 : 47); if (cast !== this.casting) { this.casting = cast; this.group.traverse((o) => { if (o.pool && o.pool.cast) o.castShadow = cast; }); }   // from high up the shadow of a berry is a pixel or two
    if (far !== this.isFar) { this.isFar = far; this.group.traverse((o) => { if (o.pool) o.geometry = far ? o.pool.far : o.pool.near; }); }
    const n = sim.nest; this.t = view.time; this.youngM.userData.time.value = view.time % 1000;
    this.look(view.camera); const nt = view.night, dim = Math.max(nt, view.storm * .5); this.glowM.userData.glow.value = .17 + dim * .3; this.dewM.userData.glow.value = .78 + dim * .2 + Math.sin(view.time * 1.3) * .03; this.mat.userData.glow.value = dim * .16; this.youngM.userData.glow.value = .08 + dim * .12;
    // numbers only, so nothing is allocated just to find that nothing changed
    let s = Math.round(sim.queen.x * 50) + Math.round(n.area * 2); for (const r of n.rooms) { s = (s * 31 + (this.sees(r) ? 1 : 0) + r.id * 7 + Math.round(r.stock * (r.kind === 'dew' ? 3 : 1)) * 3 + Math.round(r.mould * 40) * 11 + (r.done ? 5 : r.dug > .85 ? 3 : 1) + Math.round((r.hole || 0) * 40) * 13 + Math.round(r.leaf || 0)) % 2147483; if (r.kind === 'larder') for (let i = 0; i < 5; i++) s = (s * 17 + Math.round(r.mix[i])) % 2147483; }
    if (s !== this.sig) { this.sig = s; this.still(sim, n); }
    this.young(sim, n, view.time);
  }
  dispose() { const ms = new Set(); this.group.traverse((o) => { if (o.isInstancedMesh) { o.pool.near.dispose(); o.pool.far.dispose(); ms.add(o.material); o.dispose(); } }); for (const m of ms) m.dispose(); this.group.removeFromParent(); }
}
