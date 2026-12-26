// The big animals: ground beetles, the garden spider and the woodpecker.
import * as THREE from 'three';
import { groundH, zOf, NEST_D } from './space.js';
import { STEP } from '../sim/constants.js';
import { Build, Batch, KIND, PART, STRIDE, antMaterial, gazer, newPose, blinkAt } from './antmodel.js';

const { min, max, sin, cos, abs, PI, exp, hypot, atan2, floor } = Math, TAU = PI * 2, clamp = (v, a, b) => max(a, min(b, v));
const wrap = (d) => { d %= TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; }, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const V3 = THREE.Vector3, _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _a = new V3(), _b = new V3(), F = new V3(), U = new V3(), R = new V3(), Y = new V3(0, 1, 0), O = new V3();
function rng(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- beetle ----
const BEETLE = 2.05, BRIG = { neck: [.32, .33, 0], ant: [.6, .5, .06], jaw: [.7, .29, .07], waist: [0, .3, 0] };
function beetleGeometry() {
  const b = new Build(), G = KIND.GLOSS, P = PART, VIO = 0x5b35c4, c0 = [-.17, .4, 0], r0 = [.54, .36, .43];
  // shell: one glossy dome with a seam, a rim and raised spots
  b.set(G, P.BODY, 0x2a2478).ball(c0, r0, 30, 20, { bump: (x, y) => (y < -.35 ? -.18 * (-.35 - y) : 0) });
  b.set(G, P.BODY, 0x120f3e); const seam = []; for (let i = 0; i <= 6; i++) { const a = .5 + i / 6 * 2.2; seam.push([c0[0] + cos(a) * r0[0] * 1.004, c0[1] + sin(a) * r0[1] * 1.004, 0]); } b.tube(seam, 18, 5, () => .0085);
  for (const [t, e, q] of [[.95, .62, .085], [.95, 1.12, .07], [2.1, .58, .095], [2.05, 1.1, .078], [1.55, .28, .062]]) for (const s of [1, -1]) {
    const ux = cos(t) * cos(1.35 - e) ** .5, l = hypot(ux, sin(t), sin(1.35 - e) * 1.1), n = new V3(ux / l, sin(t) / l, s * sin(1.35 - e) * 1.1 / l), p = new V3(c0[0] + n.x * r0[0], c0[1] + n.y * r0[1], n.z * r0[2]);
    n.set(n.x / r0[0], n.y / r0[1], n.z / r0[2]).normalize(); b.at(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(Y, n), new V3(1, 1, 1))).set(G, P.BODY, 0xffa51f).ball([0, 0, 0], [q, q * .32, q], 14, 7); b.at(null);
  }
  b.set(G, P.BODY, 0x3a2590).ball([-.1, .26, 0], [.5, .17, .36], 18, 8);
  // collar, head, horns
  b.set(G, P.HEAD, VIO).ball([.37, .36, 0], [.2, .215, .29], 20, 14).ball([.57, .33, 0], [.155, .15, .165], 18, 12);
  for (const s of [1, -1]) {
    b.set(KIND.EYE, P.HEAD).ball([.645, .425, s * .09], [.072, .082, .072], 16, 11, { col: gazer(.86, .1, s * .5) });
    b.set(G, P.HEAD, 0x2a1466).tube([[.665, .515, s * .035], [.655, .545, s * .085], [.63, .525, s * .15]], 5, 6, (t) => .014 + .006 * sin(t * PI));  // brows that slope down at the outside: worried
    b.set(G, s > 0 ? P.JAWL : P.JAWR, VIO).tube([[.67, .28, s * .06], [.78, .265, s * .16], [.92, .265, s * .175], [1.02, .28, s * .1], [1.045, .285, s * .035]], 13, 9, (t) => .04 * (1 - t * .72) + .004);
    b.set(G, s > 0 ? P.ANTL : P.ANTR, 0x4a2fa6).tube([[.6, .47, s * .06], [.63, .58, s * .12], [.7, .66, s * .2], [.8, .68, s * .26]], 7, 6, () => .013, (t) => t); b.w = 1; b.ball([.8, .68, s * .26], .026, 8, 6); b.w = 0;
  }
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? -1 : 1, r = i >> 1, hx = [.27, .02, -.26][r], fx = [.56, .03, -.6][r], kx = [.38, .03, -.4][r];
    b.set(G, P.LEG + i, 0x5534b8).tube([[hx, .3, s * .24], [(hx + kx) / 2, .42, s * .42], [kx, .43, s * .54], [(kx + fx) / 2 + (fx - kx) * .1, .24, s * .63], [fx, .05, s * .68], [fx + (fx - kx) * .3, .018, s * .72]], 13, 8, (t) => .042 * (1 - t * .5), (t) => t);
  }
  return b.done();
}

// ---- spider ----
const SEG = 14, REACH = [[.8, 3.8], [1.36, 3.35], [1.98, 3.4], [2.58, 3.8]], HIP = [[.5, .86], [.2, .95], [-.15, .92], [-.5, .75]];
/** Dark ball bristling with fur: thousands of thin three-sided spikes baked into one mesh. */
function furGeometry(c, r, n, len, seed, pal, back) {
  const b = new Build(), rand = rng(seed), P = new V3(), N = new V3(), T = new V3(), B = new V3(), D = new V3(), col = new THREE.Color(), base = new THREE.Color(pal.core);
  b.set(0, 0, pal.core).ball(c, r, 24, 16);
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + rand() * .5, q = Math.sqrt(1 - y * y); P.set(cos(a) * q, y, sin(a) * q); N.set(P.x / r[0], P.y / r[1], P.z / r[2]).normalize(); P.set(c[0] + P.x * r[0], c[1] + P.y * r[1], c[2] + P.z * r[2]);
    D.copy(N).multiplyScalar(1).add(T.set(-back + (rand() - .5) * .75, (rand() - .5) * .7 - .12, (rand() - .5) * .75)).normalize(); T.crossVectors(D, Math.abs(D.y) > .9 ? F.set(1, 0, 0) : Y).normalize(); B.crossVectors(T, D);
    const L = len * (.65 + rand() * .75), w = .027 + rand() * .02, pale = rand() < .1 && y > -.25; col.set(pale ? pal.pale : pal.fur[floor(rand() * pal.fur.length)]);
    const k = .45 + .55 * clamp(y * .8 + .75, 0, 1), rgb = [col.r * k, col.g * k, col.b * k], root = [base.r * .8, base.g * .8, base.b * .8], o = b.P.length / 3;
    for (let j = 0; j < 3; j++) { const g = j / 3 * TAU, x = cos(g), z = sin(g); b.vert(P.x + (T.x * x + B.x * z) * w, P.y + (T.y * x + B.y * z) * w, P.z + (T.z * x + B.z * z) * w, N.x + (T.x * x + B.x * z) * .8, N.y + (T.y * x + B.y * z) * .8, N.z + (T.z * x + B.z * z) * .8, pale ? rgb : [(rgb[0] + root[0]) / 2, (rgb[1] + root[1]) / 2, (rgb[2] + root[2]) / 2]); }
    b.vert(P.x + D.x * L, P.y + D.y * L, P.z + D.z * L, N.x + D.x, N.y + D.y, N.z + D.z, rgb); b.I.push(o, o + 3, o + 1, o + 1, o + 3, o + 2, o + 2, o + 3, o);
  }
  return b.done(true);
}
/** One ring of a leg, unit length along y, radius 1 at the bulge, with a few bristles. */
function ringGeometry(hex, spike, n, seed) {
  const b = new Build(), rand = rng(seed); b.set(0, 0, hex).lathe(n ? [[.0001, -.56], [.74, -.54], [.93, -.38], [1, -.1], [1, .12], [.93, .38], [.74, .54], [.0001, .56]] : [[.7, -.56], [1, 0], [.7, .56]], n ? 12 : 6);
  b.set(0, 0, spike); for (let i = 0; i < n; i++) { const g = (i + rand() * .7) / n * TAU, y = (rand() - .5) * .8, c = cos(g), s = sin(g), up = (rand() - .3) * .5, L = .85 + rand() * .6, o = b.P.length / 3; for (let j = 0; j < 3; j++) { const h = j / 3 * TAU; b.vert(c * .9 - s * cos(h) * .11, y + sin(h) * .13, s * .9 + c * cos(h) * .11, c - s * cos(h), sin(h), s + c * cos(h)); } b.vert(c * (1 + L), y + up, s * (1 + L), c, 0, s); b.I.push(o, o + 1, o + 3, o + 1, o + 2, o + 3, o + 2, o, o + 3); }
  return b.done(true);
}
function faceGeometry(pal) {
  const b = new Build();
  for (const s of [1, -1]) {
    b.set(0, 0, 0x08060e).ball([1.06, .45, s * .37], [.36, .43, .37], 22, 15);
    b.ball([.72, .82, s * .2], .15, 12, 8).ball([.72, .62, s * .62], .13, 12, 8).ball([.98, .8, s * .14], .11, 12, 8);
    // painted glints, so the eyes sparkle at night too
    b.set(0, 0, 0xffffff).ball([1.32, .66, s * .37 - .12], [.05, .065, .075], 9, 6).ball([.84, .91, s * .2 - .05], .035, 7, 5); b.set(0, 0, 0x35e0c0).ball([1.36, .26, s * .37 + .1], [.03, .035, .05], 7, 5);
    b.set(0, 0, pal.cheek).ball([1.17, -.2, s * .235], [.3, .5, .25], 20, 14, { rot: .12, col: (x, y) => { const c = _c1.set(pal.cheek), k = .72 + .28 * clamp(y + .8, 0, 1); return [c.r * k, c.g * k, c.b * k]; } });
  }
  return b.done(true);
}
const _c1 = new THREE.Color();
function fangGeometry() { const b = new Build(); for (const s of [1, -1]) b.set(0, 0, 0x0b0812).tube([[0, .08, s * .22], [.09, -.18, s * .23], [.07, -.42, s * .2], [-.04, -.62, s * .15]], 9, 9, (t) => .115 * (1 - t * .86)); return b.done(true); }
const PALS = {
  garden: { core: 0x2b1a58, fur: [0x5c3ba6, 0x4c3092, 0x7350bf, 0x3e2880], pale: 0xf0b3b8, leg: 0x6b47b4, spike: 0x7f5cce, band: 0xf3bdb6, cheek: 0x25c9ab },
  house: { core: 0x3a3050, fur: [0x6d6088, 0x5c5078, 0x857a9c, 0x4c4266], pale: 0xd9c6bd, leg: 0x776a96, spike: 0x8f83ac, band: 0xd8c3bb, cheek: 0x49a596 },
};
class Spider {
  constructor(ctx) {
    const q = { high: 1, medium: .65, low: .4 }[ctx.quality] || 1, pal = PALS[ctx.map.id === 'house' ? 'house' : 'garden']; this.ctx = ctx; this.root = new THREE.Group(); this.root.name = 'spider'; this.root.visible = false; ctx.scene.add(this.root);
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .6, ...o }); this.furM = std({ roughness: .75 }); this.gloss = std({ roughness: .14 });
    const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    this.body = new THREE.Group(); this.root.add(this.body); this.belly = new THREE.Group(); this.belly.position.set(-.55, .1, 0); this.body.add(this.belly); this.head = new THREE.Group(); this.body.add(this.head);
    mesh(furGeometry([-1.55, .28, 0], [1.7, 1.32, 1.5], floor(4200 * q), .56, 3, pal, .55), this.furM, this.belly); mesh(furGeometry([.12, 0, 0], [.98, .76, .92], floor(1500 * q), .33, 5, pal, .4), this.furM, this.head); mesh(faceGeometry(pal), this.gloss, this.head);
    this.fangs = mesh(fangGeometry(), this.gloss, this.head); this.fangs.position.set(1.3, -.58, 0);
    this.legs = [[pal.leg, pal.spike], [pal.band, pal.spike]].map(([a, b], i) => { const m = new THREE.InstancedMesh(ringGeometry(a, b, 7, 9 + i), this.furM, 8 * SEG); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(m); return m; });
    // her fur throws no shadow of its own: a plain ball the size of the tuft does
    const cast = (o, g) => { if (ctx.stage?.casts) { this.plain.push(g); ctx.stage.casts(o, g); } }, egg = (c, r) => new Build().set(0, 0, 0).ball(c, r, 14, 9).done(true); this.plain = []; cast(this.belly.children[0], egg([-1.55, .28, 0], [2.0, 1.6, 1.8])); cast(this.head.children[0], egg([.12, 0, 0], [1.16, .92, 1.1])); for (const m of this.legs) cast(m, ringGeometry(0, 0, 0, 1));
    this.feet = []; for (let i = 0; i < 8; i++) this.feet.push({ p: new V3(), a: new V3(), b: new V3(), t: 1, dur: .2, hip: new V3(), lift: 0, wave: 0, o: new V3() });
    this.tr = new Track(); this.id = 0; this.rear = 0; this.crouch = 0; this.bob = 0; this.waveT = 2; this.waveLeg = 0; this.wave = 0; this.lunge = 0; this.y = 0;
  }
  home(i, x, z, yaw, out) { const s = i % 2 ? -1 : 1, [a, d] = REACH[i >> 1], g = yaw + s * a; out.set(x + cos(g) * d, 0, z - sin(g) * d); return this.ground(out); }
  ground(v) { const m = this.ctx.map, g = m.up ? v.z : -v.z; v.y = g < 0 ? 0 : groundH(m, v.x, g, this.spoil); return v; }
  update(b, ani) {
    if (!b) { this.root.visible = false; this.id = 0; return; }
    const { dt, rate, t, sim } = ani, m = this.ctx.map, fresh = this.id !== b.id; this.spoil = sim.spoil; if (fresh) { this.id = b.id; this.tr.first = true; } this.root.visible = true;
    const T = this.tr; T.take(b, ani); const yaw = m.up ? -T.h : T.h, x = T.x, z = zOf(m, T.y), fast = max(1, rate), sit = b.st === 'sit';
    const near = 1 - b.nerve, scared = b.st === 'leave' ? 0 : ease(near * 1.25);
    // she gathers herself just before a strike, then throws her whole body forwards
    const wind = sit && b.bite <= 0 && b.cd < .8 && b.cd > -.5 && b.cd < 90 ? ease((.8 - b.cd) / .8) : 0, strike = b.bite > 0 ? sin(clamp((.5 - b.bite) / .42, 0, 1) * PI * .92 + .25) : 0;
    const k = 1 - exp(-dt * 14 * fast); this.rear += (wind - strike * .55 + (sit ? .16 * (1 - scared) : 0) - this.rear) * k; this.lunge += (strike * 1.35 - wind * .45 - scared * .7 - this.lunge) * (1 - exp(-dt * 24 * fast)); this.crouch += (scared * .55 + (b.st === 'leave' ? .3 : 0) - this.crouch) * (1 - exp(-dt * 3));
    this.y += (groundH(m, x, max(0, T.y), sim.spoil) * .7 - this.y) * (fresh ? 1 : 1 - exp(-dt * 6 * fast));
    const jit = scared * .06, H = 2.05 - this.crouch + sin(t * 1.7) * .06 + this.rear * .35 - max(0, strike) * .25, fx = cos(yaw), fz = -sin(yaw), by = this.y + H;
    const bx = x + fx * this.lunge + sin(t * 71) * jit, bz = z + fz * this.lunge + sin(t * 83) * jit;
    this.body.position.set(bx, by + sin(t * 67) * jit * .6, bz); this.body.rotation.set(0, yaw, 0); this.body.rotateZ(this.rear * .5 - max(0, strike) * .3 + this.crouch * .1); this.body.rotateX(sin(t * 1.1) * .02 + sin(T.dist * 1.6) * .03);
    this.belly.rotation.set(0, sin(t * .9) * .05, sin(t * 1.7 + 1) * .025 - this.rear * .2 + sin(T.dist * 3) * .02); this.head.rotation.set(0, sin(t * .63) * .12 * (1 - strike), sin(t * 1.3) * .03); this.fangs.rotation.z = max(0, strike) * .75 + wind * .5 + sin(t * 2.6) * .05; this.body.updateMatrixWorld(true);
    // one front leg feels the air now and then
    this.waveT -= dt * fast; if (this.waveT < 0) { this.waveT = 2.5 + Math.random() * 3; this.waveLeg = Math.random() < .5 ? 0 : 1; this.wave = 1.7; } this.wave = max(0, this.wave - dt);
    let moving = [0, 0]; for (let i = 0; i < 8; i++) if (this.feet[i].t < 1) moving[(i + (i >> 1)) % 2]++;
    const V = T.v; let na = 0, nb = 0; _m2.copy(this.body.matrixWorld);
    for (let i = 0; i < 8; i++) {
      const f = this.feet[i], s = i % 2 ? -1 : 1, r = i >> 1, grp = (i + r) % 2;
      this.home(i, x + fx * this.lunge * .25, z + fz * this.lunge * .25, yaw, _a); if (fresh) f.p.copy(_a);
      if (f.t >= 1) { const d = hypot(f.p.x - _a.x, f.p.z - _a.z); if ((d > .62 && moving[1 - grp] === 0) || d > 1.9) { f.t = 0; f.dur = clamp(.95 / max(V * fast, 1), .05, .26); f.a.copy(f.p); moving[grp]++; } }
      if (f.t < 1) { f.t = min(1, f.t + dt / f.dur); f.b.copy(_a); f.b.x += T.dx * f.dur * .5 * fast; f.b.z += T.dz * f.dur * .5 * fast; this.ground(f.b); const e = ease(f.t); f.p.lerpVectors(f.a, f.b, e); f.p.y += sin(f.t * PI) * .75; }
      // raised front legs: threat pose and feeling about
      let up = r === 0 ? clamp(this.rear * 1.25 - .1, 0, 1) : r === 1 ? clamp(this.rear * .5 - .15, 0, .3) : 0; if (r === 0 && i === this.waveLeg && this.wave > 0) up = max(up, ease(min(this.wave, 1.7 - this.wave) * 2.5) * .75); f.lift += (up - f.lift) * (1 - exp(-dt * 12 * fast));
      _b.copy(f.p); if (f.lift > .002) { const g = yaw + s * (.72 + .1 * sin(t * 3 + i)); _a.set(bx + cos(g) * (3.1 + strike), by + 2.7 + sin(t * 4.2 + i * 2) * .22 - max(0, strike) * 2.4, bz - sin(g) * (3.1 + strike)); _b.lerp(_a, f.lift); }
      f.hip.set(HIP[r][0], -.05, s * HIP[r][1]).applyMatrix4(_m2);
      // a high smooth arch from hip to foot, made of rings
      const p0 = f.hip, p3 = _b, ox = p3.x - p0.x, oz = p3.z - p0.z, hi = 3.35 - this.crouch * 1.1 + (r === 1 || r === 2 ? .3 : 0) - f.lift * 1.2; let px = p0.x, py = p0.y, pz = p0.z;
      for (let j = 1; j <= SEG; j++) {
        const u = j / SEG, v = 1 - u, c1 = 3 * v * v * u, c2 = 3 * v * u * u, c0 = v * v * v, c3 = u * u * u;
        const qx = c0 * p0.x + c1 * (p0.x + ox * .34) + c2 * (p0.x + ox * .88) + c3 * p3.x, qz = c0 * p0.z + c1 * (p0.z + oz * .34) + c2 * (p0.z + oz * .88) + c3 * p3.z, qy = c0 * p0.y + c1 * (p0.y + hi) + c2 * (max(p0.y, p3.y) + hi * (1 - f.lift * .35)) + c3 * p3.y;
        U.set(qx - px, qy - py, qz - pz); const l = U.length(); U.multiplyScalar(1 / (l || 1)); _q.setFromUnitVectors(Y, U); const rad = (.335 - .185 * Math.pow(u, .8)) * (j === 1 ? .9 : 1);
        _m.compose(_a.set((px + qx) / 2, (py + qy) / 2, (pz + qz) / 2), _q, _s.set(rad, l * 1.02, rad)); const pale = j === 4 || j === 9 || j === 13; if (pale) this.legs[1].setMatrixAt(nb++, _m); else this.legs[0].setMatrixAt(na++, _m); px = qx; py = qy; pz = qz;
      }
    }
    this.legs[0].count = na; this.legs[1].count = nb; this.legs[0].instanceMatrix.needsUpdate = this.legs[1].instanceMatrix.needsUpdate = true;
  }
  tris() { let n = 0; this.root.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3 * (o.isInstancedMesh ? o.count : 1); }); return n; }
  dispose() { for (const g of this.plain) g.dispose(); this.root.removeFromParent(); this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.dispose && o.dispose(); } }); this.furM.dispose(); this.gloss.dispose(); }
}

/** Smooth position between simulation steps, plus the distance walked. */
class Track {
  constructor() { this.first = true; this.dist = 0; this.v = 0; this.dx = 0; this.dz = 0; }
  take(b, { stepped, k, sd, dt, rate, map }) {
    if (this.first) { this.x0 = this.x1 = this.x = b.x; this.y0 = this.y1 = this.y = b.y; this.h1 = this.h = b.h; this.first = false; this.px = b.x; this.py = b.y; this.v = 0; this.dx = this.dz = 0; }
    else if (stepped) { this.x0 = this.x1; this.y0 = this.y1; this.x1 = b.x; this.y1 = b.y; this.h1 = b.h; }
    this.x = this.x0 + (this.x1 - this.x0) * k; this.y = this.y0 + (this.y1 - this.y0) * k; this.h += wrap(this.h1 - this.h) * (1 - exp(-dt * 9 * max(1, rate)));
    const dx = this.x - this.px, dy = this.y - this.py, d = hypot(dx, dy); this.px = this.x; this.py = this.y; this.dist += d; this.step = d;
    if (sd > 1e-5) { const e = 1 - exp(-dt * 12); this.v += (d / sd - this.v) * e; this.dx += (dx / sd - this.dx) * e; this.dz += (dy / sd * (map.up ? 1 : -1) - this.dz) * e; }
  }
}

// ---- woodpecker ----
// Built with the beak tip at the origin, looking along +x. The torso hangs on the bark below and behind.
const BARK = 1.25, BEAK = 3.3, NECK = [-4.25, -1.75, 0];
function birdHead() {
  const b = new Build(), G = KIND.GLOSS, W = 0xfff4e2, K = 0x1d1b33;
  b.at(new THREE.Matrix4().makeTranslation(-BEAK - 1.15, .1, 0));
  b.set(KIND.PLAIN, 0, W).ball([0, 0, 0], [1.45, 1.36, 1.32], 40, 44, { rot: .12, col: (x, y) => { const mask = abs(y - .02) < .17, cap = y > .46; const c = _c1.set(cap ? 0xe22a34 : mask ? K : W); return [c.r, c.g, c.b]; } });
  // crest: soft red plumes swept up and back
  b.set(KIND.PLAIN, 0, 0xe8222f); for (let i = 0; i < 7; i++) { const a = .95 + i * .25, l = 1.25 + sin(i / 6 * PI) * .7, z = ((i * 37) % 5 - 2) * .11; b.tube([[cos(a) * .95, sin(a) * 1.05, z], [cos(a + .1) * 1.35, sin(a + .05) * 1.55, z * 1.3], [cos(a + .42) * (1.2 + l * .75), sin(a + .3) * (1.2 + l * .72), z * 1.9]], 7, 10, (t) => .36 * Math.pow(1 - t, .6) + .02); }
  for (const s of [1, -1]) { b.set(KIND.EYE, 0).ball([.72, .34, s * .94], [.4, .44, .34], 22, 15, { col: gazer(.78, -.06, s * .75) }); b.set(KIND.PLAIN, 0, K).tube([[.95, .86, s * .8], [.6, .95, s * .98], [.2, .82, s * 1.12]], 5, 7, (t) => .085 * sin(.5 + t * 2.2)); b.set(KIND.PLAIN, 0, 0xffa48f).ball([.75, -.32, s * .98], [.27, .2, .12], 12, 8); }
  b.set(KIND.PLAIN, 0, 0x5a4a3a).ball([1.22, -.02, 0], [.32, .5, .52], 14, 10);
  b.at(null).set(KIND.PLAIN, 0, W).tube([[-BEAK - 1.45, -.4, 0], [-BEAK - 1.15, -1.5, 0], [-BEAK - .45, -2.7, 0], [-BEAK - .15, -3.6, 0]], 10, 22, (t) => 1.02 + sin(t * PI) * .08); return b.done();
}
function birdBeak() { const b = new Build(); b.set(KIND.GLOSS, 0, 0xf2b84a).tube([[-BEAK - .1, .12, 0], [-BEAK * .5, .09, 0], [0, .01, 0]], 10, 14, (t) => .47 * (1 - t) ** .6 + .05).set(KIND.GLOSS, 0, 0xc98a2c).tube([[-BEAK - .1, -.2, 0], [-BEAK * .5, -.13, 0], [-.25, -.02, 0]], 8, 12, (t) => .37 * (1 - t) ** .6 + .03); return b.done(); }
function birdBody() {
  const b = new Build(), W = 0xfff1dc, K = 0x26233f, B = 0x3a3560;
  b.set(KIND.PLAIN, 0, W).ball([-3.85, -4.2, 0], [1.75, 2.55, 1.5], 36, 30, { rot: -.12, col: (x, y) => { const c = _c1.set(x < -.12 ? K : y < -.55 ? 0xe8323a : W); return [c.r, c.g, c.b]; } });
  for (const s of [1, -1]) {
    b.set(KIND.PLAIN, 0, B).ball([-4.6, -4.4, s * 1.2], [.85, 2.1, .42], 18, 40, { rot: -.16, col: (x, y) => { const c = _c1.set(Math.sin(y * 13) > .45 ? W : B); return [c.r, c.g, c.b]; } });
    for (const [y, x] of [[-3.7, -2.3], [-5.3, -2.5]]) { b.set(KIND.GLOSS, 0, 0xf0a83c).tube([[x, y, s * .6], [-1.6, y - .12, s * .72], [-BARK - .12, y - .1, s * .74]], 6, 8, () => .15); for (const q of [.42, 0, -.42]) b.tube([[-BARK - .3, y - .1, s * .74], [-BARK + .02, y + q * .7, s * .74 + q * .25], [-BARK + .16, y + q, s * .74 + q * .5]], 5, 7, (t) => .12 * (1 - t * .5)); }
  }
  b.set(KIND.PLAIN, 0, K); for (const z of [-.45, 0, .45]) b.tube([[-3.3, -6.4, z * .6], [-2.6, -7.5, z], [-1.3, -8.7, z * 1.4]], 7, 9, (t) => .36 - t * .16); return b.done();
}

export class Creatures {
  constructor(ctx) {
    this.ctx = ctx; this.group = new THREE.Group(); ctx.scene.add(this.group); this.mat = antMaterial(BRIG); this.beetles = new Map(); this.pose = newPose(); this.t0 = this.t1 = this.pt = -1; this.stats = { tris: 0, calls: 0 };
    this.beetleB = new Batch(beetleGeometry(), this.mat, 6, { name: 'beetles' }); this.group.add(this.beetleB.mesh); this.batches = [this.beetleB]; this.spider = null; this.bird = null;
    if (ctx.map.events.some((e) => e[0] === 'spider')) this.spider = new Spider(ctx);     // built up front so she never causes a hitch
    if (ctx.map.events.some((e) => e[0] === 'peck')) { const mk = (g, n) => { const b = new Batch(g, this.mat, 1, { name: n }); this.group.add(b.mesh); this.batches.push(b); return b; }; this.bird = { head: mk(birdHead(), 'bird-head'), beak: mk(birdBeak(), 'bird-beak'), body: mk(birdBody(), 'bird-body'), here: 0, d: 0, x: 0, y: 0, side: 1, deep: 3, on: false }; }
    this.ani = { dt: 0, rate: 1, t: 0, sim: null, stepped: false, k: 1, sd: 0, map: ctx.map };
  }
  update(sim, view, dt) {
    const A = this.ani, stepped = sim.t !== this.t1; if (stepped) { this.t0 = this.t1 < 0 || sim.t < this.t1 ? sim.t - STEP : this.t1; this.t1 = sim.t; }
    const now = sim.t + min(sim.acc || 0, STEP) - STEP; A.k = clamp((now - this.t0) / max(1e-6, this.t1 - this.t0), 0, 1); A.sd = this.pt < 0 ? 0 : clamp(now - this.pt, 0, .5); this.pt = now; A.stepped = stepped; A.dt = dt; A.t = view.time; A.rate = dt > 0 ? clamp(A.sd / dt, 0, 6) : 1; A.sim = sim;
    for (const b of this.batches) b.begin(); let sp = null; for (const b of sim.threats.big) if (b.k === 'spider') sp = b; else this.beetle(b, A);
    for (const [id, r] of this.beetles) if (r.seen !== view.time) this.beetles.delete(id);
    if (this.spider) this.spider.update(sp, A); if (this.bird) this.peck(sim.threats.peck, A);
    let tris = 0, calls = 0; for (const b of this.batches) { b.end(); if (b.n) { calls++; tris += b.tris * b.n; } } if (sp && this.spider) { calls += 6; tris += this.spider.tris(); } this.stats.tris = tris; this.stats.calls = calls;
  }
  beetle(b, A) {
    let r = this.beetles.get(b.id); if (!r) { r = { tr: new Track(), amt: 0, ph: 0, jaw: 0, back: 0, look: 0 }; this.beetles.set(b.id, r); } r.seen = A.t;
    const { map, spoil } = A.sim, T = r.tr, t = A.t, dt = A.dt, s = map.up ? 1 : -1; T.take(b, A); const { x, y, h } = T, e = .8, scared = b.st === 'leave' ? 0 : ease((1 - b.nerve) * 1.2), bite = b.bite > 0 ? b.bite / .35 : 0;
    r.amt += (clamp(T.v / 2.2, 0, 1.5) - r.amt) * (1 - exp(-dt * 8)); r.ph = (r.ph + min(T.step / (STRIDE * BEETLE * max(.35, r.amt)), dt * 9) * TAU) % TAU; r.jaw += ((bite > 0 ? sin(bite * PI) * 1.2 + .2 : scared * .5 * abs(sin(t * 9))) - r.jaw) * min(1, dt * 22); r.back += (sin(bite * PI) * .75 - scared * .55 - r.back) * min(1, dt * 14);
    U.set((groundH(map, x - e, y, spoil) - groundH(map, x + e, y, spoil)) / (2 * e), 1, (groundH(map, x, max(0, y - e), spoil) - groundH(map, x, y + e, spoil)) / (2 * e) * s).normalize(); F.set(cos(h), 0, sin(h) * s); F.addScaledVector(U, -F.dot(U)).normalize(); R.crossVectors(F, U); _m.makeBasis(F, U, R); _q.setFromRotationMatrix(_m);
    _a.set(x + F.x * r.back + sin(t * 74) * scared * .045, groundH(map, x, y, spoil) + abs(sin(t * 61)) * scared * .02, zOf(map, y) + F.z * r.back + sin(t * 87) * scared * .045);
    const sq = 1 - scared * .06; _m.compose(_a, _q, _s.set(BEETLE * (1 - scared * .03), BEETLE * sq, BEETLE)); const p = this.pose; for (let i = 0; i < 16; i++) p.e[i] = _m.elements[i];
    p.a[0] = r.ph; p.a[1] = r.amt; p.a[2] = .23; p.a[3] = scared; p.b[0] = r.jaw; p.b[1] = sin(t * .8) * .18 * (1 - scared) + scared * sin(t * 23) * .06; p.b[2] = -scared * .1 + sin(bite * PI) * .28; p.b[3] = max(0, blinkAt(t, .6) - .02); p.c[0] = .09; p.c[1] = .035; p.c[2] = .5; p.c[3] = 1; p.d[0] = p.d[1] = p.d[2] = p.d[3] = 0; this.beetleB.add(p);
  }
  /** Knock, knock, and then the beak comes through the wall. */
  peck(p, A) {
    const B = this.bird, dt = A.dt, t = A.t; if (p) { if (!B.on) { B.on = true; B.here = 0; } B.x = p.x; B.y = p.y; B.side = p.side; const r = A.sim.nest.room(p.room); if (r) B.deep = clamp(abs(p.x - (r.cx - p.side * r.rx * .3)), 1.5, 10); }
    const stay = p && p.st !== 'away'; B.here = clamp(B.here + (stay ? dt * 1.5 : -dt * .9), 0, 1); if (B.here <= 0 && !stay) { B.on = false; return; }
    let want = -BARK - 1, nod = 0, sharp = 10;
    if (p && p.st === 'knock') { const f = p.t / .9 - floor(p.t / .9); want = p.beat > .2 ? -BARK : -BARK - 1.05 * Math.pow(sin(f * PI), .7); nod = -(want + BARK) * .14; sharp = p.beat > 0 ? 40 : 18; }
    else if (p && p.st === 'in') { const f = p.beat > 0 ? 1 : p.t / 2.6; want = p.beat > 0 ? B.deep : f > .7 ? B.deep * (.55 + .06 * sin(t * 30)) : -BARK - 1 - .3 * sin(t * 5); nod = p.beat > 0 ? 0 : .16; sharp = p.beat > 0 ? 38 : 9; }
    B.d += (want - B.d) * (1 - exp(-dt * sharp * max(1, A.rate))); B.nod = (B.nod || 0) + (nod - (B.nod || 0)) * min(1, dt * 20);
    // the head may only lean so far: past the bark the beak itself grows longer, as in a good cartoon
    const arr = 1 - ease(B.here), sd = B.side, lean = min(B.d, .1), grow = 1 + max(0, B.d - .1) / BEAK, P = this.pose, wob = sin(t * 9) * arr * .6; P.a[0] = P.a[1] = P.a[3] = 0; P.a[2] = .5; P.b[0] = P.b[1] = P.b[2] = 0; P.b[3] = p && p.st === 'knock' && p.beat > .12 ? 1 : max(0, blinkAt(t, .4)); P.c[0] = .5; P.c[1] = .02; P.c[2] = .04; P.c[3] = 1; P.d[0] = P.d[1] = P.d[2] = P.d[3] = 0;
    _m2.makeRotationY(sd > 0 ? PI : 0); _m2.setPosition(B.x + sd * arr * 26, B.y + arr * 9 + wob, -.8);
    const put = (b, dx, rot, sx, dz = 0) => { _m.copy(_m2); _m.elements[14] += dz; if (dx) _m.multiply(_mt.makeTranslation(dx, 0, 0)); if (rot) _m.multiply(_mt.makeTranslation(NECK[0], NECK[1], 0)).multiply(_mt.makeRotationZ(rot)).multiply(_mt.makeTranslation(-NECK[0], -NECK[1], 0)); if (sx !== 1) _m.multiply(_mt.makeTranslation(-BEAK, 0, 0)).multiply(_mt.makeScale(sx, 1, 1)).multiply(_mt.makeTranslation(BEAK, 0, 0)); for (let i = 0; i < 16; i++) P.e[i] = _m.elements[i]; b.add(P); };
    put(B.body, min(0, lean + BARK) * .6, 0, 1, -.75); put(B.head, lean, B.nod, 1); put(B.beak, lean, B.nod, grow);
  }
  /** World position above a big animal, for tags. */
  posOf(id, out = new V3()) { const r = this.beetles.get(id); if (r) return out.set(r.tr.x, 2.1, zOf(this.ctx.map, r.tr.y)); if (this.spider && this.spider.id === id) return out.copy(this.spider.body.position).setY(5.6); return null; }
  dispose() { this.group.removeFromParent(); for (const b of this.batches) b.dispose(); if (this.spider) this.spider.dispose(); this.mat.userData.depth.dispose(); this.mat.dispose(); this.beetles.clear(); }
}
const _mt = new THREE.Matrix4();
