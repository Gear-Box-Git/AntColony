// All the ants: the colony, the queen, princesses and rivals, plus what they carry and the leaf rafts.
// Each ant gets a small record that turns the 30 Hz simulation into smooth movement; the GPU does the rest.
import * as THREE from 'three';
import { NEST_D, groundH, zOf } from './space.js';
import { STEP, NW, NH, CELL, WX } from '../sim/constants.js';
import { Build, Batch, KIND, PART, RIG, STRIDE, RED, RIVAL_COLORS, QUEEN_SCALE, HAT_KEYS, SINK, antMaterial, buildAntGeometry, hatGeometry, wingGeometry, jawItem, newPose, blinkAt, uTime } from './antmodel.js';

const { min, max, sin, cos, abs, sqrt, atan2, PI, exp, sign } = Math, clamp = (v, a, b) => max(a, min(b, v)), TAU = PI * 2;
const wrap = (d) => { d %= TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; };
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const SCALE = [1, 1, 1, 1.14, 1.2], LOOKS = [0, 1, 2, 3, 4, 5, 6, 7, 'grain', 'larva', 'egg', 'pupa'];
const LOD = { high: [165, 74, 42], medium: [215, 105, 82], low: [1e9, 165, 95] };   // screen pixels per unit where the next simpler ant takes over: high, mid, low, tiny
const HAT_LV = [0, 1, 2, 2], ITEM_LV = [0, 0, 1, 1];
const MAX = 460, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere(), _P = new THREE.Vector3();
const F = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3();
const hash = (id, k) => { const v = sin(id * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
/** Rotation whose x axis is `F` and y axis is close to `U`. */
function basis(out) { R.crossVectors(F, U).normalize(); U.crossVectors(R, F).normalize(); F.normalize(); _m.makeBasis(F, U, R); return out.setFromRotationMatrix(_m); }

class Rec {
  constructor(id) {
    this.id = id; this.seed = hash(id, 1); this.x0 = this.y0 = this.h0 = this.x1 = this.y1 = this.h1 = 0; this.z0 = this.z1 = 1; this.p = new THREE.Vector3(); this.off = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.pose = newPose();
    this.stand = 0; this.face = 0; this.amt = 0; this.ph = this.seed * TAU; this.jaw = 0; this.flip = 0; this.raft = 0; this.grow = 0; this.hat = -1; this.hatT = 1; this.look = 0; this.nod = 0; this.lookTo = 0; this.nodTo = 0; this.lookT = 0; this.lo = 0; this.seen = 0; this.dead = 0; this.first = true; this.item = null; this.itemT = 0; this.job = 0; this.rival = -1; this.px = 0; this.vis = false; this.perk = 0;
  }
}

export class Ants {
  constructor(ctx) {
    this.ctx = ctx; this.recs = new Map(); this.frame = 0; this.t0 = -1; this.t1 = -1; this.pt = -1; this.rafts = []; const cap = ctx.many || MAX; this.group = new THREE.Group(); ctx.scene.add(this.group);
    const mat = (this.mat = antMaterial(RIG.worker)), qmat = (this.qmat = antMaterial(RIG.queen)), wmat = (this.wmat = antMaterial(RIG.worker, { wings: true }));
    const mk = (g, m, cap, name, o) => { const b = new Batch(g, m, cap, { name, ...o }); this.group.add(b.mesh); return b; };
    const cast = (b, g) => ctx.stage?.casts?.(b.mesh, b.shade(g)), sg = (this.sg = buildAntGeometry('worker', ctx.quality === 'low' ? 'blob' : 'shadow'));   // nobody can tell from a shadow how round an ant is
    this.body = ['high', 'mid', 'low', 'tiny'].map((d) => mk(buildAntGeometry('worker', d), mat, cap, 'ants-' + d)); for (const b of this.body) cast(b, sg);
    this.hats = HAT_KEYS.map((k) => ['high', 'mid', 'low'].map((d) => mk(hatGeometry(k, d), mat, k === 'crown' ? 24 : cap, k + d))); for (const h of this.hats) { cast(h[0], h[2].src); cast(h[1], h[2].src); }
    this.items = LOOKS.map((l) => ['high', 'low'].map((d) => mk(jawItem(l, d), mat, 200, 'item' + l + d))); for (const i of this.items) cast(i[0], i[1].src);
    this.wings = mk(wingGeometry(), wmat, 24, 'wings', { shadow: false });
    this.queenB = mk(buildAntGeometry('queen', 'high'), qmat, 1, 'queen'); const cg = hatGeometry('crown'); cg.translate(0, .1, 0); this.queenC = mk(cg, qmat, 1, 'queencrown'); this.qg = buildAntGeometry('queen', 'low'); cast(this.queenB, this.qg);
    const rb = new Build().set(KIND.GLOSS, PART.BODY); raft(rb); this.raftB = mk(rb.done(), mat, 80, 'rafts');
    this.all = [...this.body, ...this.hats.flat(), ...this.items.flat(), this.wings, this.queenB, this.queenC, this.raftB];
    this.queen = new Rec(0); this.queen.seed = .31; this.stats = { near: 0, far: 0, tris: 0, calls: 0 };
  }

  /** Remember the last two simulation states, so ants can be drawn in between them. */
  sample(r, a) {
    if (r.first) { r.x0 = r.x1 = a.x; r.y0 = r.y1 = a.y; r.h0 = r.h1 = a.h; r.z0 = r.z1 = a.zone; return; }
    r.x0 = r.x1; r.y0 = r.y1; r.h0 = r.h1; r.z0 = r.z1; r.x1 = a.x; r.y1 = a.y; r.h1 = a.h; r.z1 = a.zone;
  }

  update(sim, view, dt) {
    const rt = view.dt ?? dt; this.frame++; uTime.value = view.time; this.view = view; this.sim = sim; const so = this.ctx.stage?.m?.soil; this.soil = so && so.cur ? so : null;
    const stepped = sim.t !== this.t1; if (stepped) { this.t0 = this.t1 < 0 || sim.t < this.t1 ? sim.t - STEP : this.t1; this.t1 = sim.t; }
    const now = sim.t + min(sim.acc || 0, STEP) - STEP, k = clamp((now - this.t0) / max(1e-6, this.t1 - this.t0), 0, 1);
    const sd = this.pt < 0 ? 0 : clamp(now - this.pt, 0, .5); this.pt = now;                 // simulation seconds since the last frame
    this.rate = rt > 0 ? clamp(sd / rt, 0, 6) : 1; this.sd = sd; this.rt = rt; this.k = k;
    const cam = view.camera; cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_m); this.pxk = view.px * view.dist * clamp(this.ctx.renderer?.getPixelRatio?.() || 1, .8, 1.4); this.lod = LOD[view.quality] || LOD.high; this.under = view.nest === false; const far = this.pxk / view.dist > this.lod[2]; for (const h of this.hats) h[2].mesh.castShadow = far; for (const i of this.items) i[1].mesh.castShadow = far;
    for (const b of this.all) b.begin(); this.stats.near = this.stats.far = 0;
    for (const a of sim.ants) this.one(a, stepped, a.job, -1);
    for (const f of sim.threats.foes) this.one(f, stepped, -1, f.rival);
    for (const r of this.recs.values()) if (r.seen !== this.frame) { r.dead += rt; if (r.dead > .45) this.recs.delete(r.id); else this.draw(r); }
    this.drawQueen(sim, view);
    let tris = 0, calls = 0; for (const b of this.all) { b.end(); if (b.n) { calls++; tris += b.n * b.tris; } } this.stats.tris = tris; this.stats.calls = calls;
  }

  one(a, stepped, job, rival) {
    let r = this.recs.get(a.id); if (!r) { r = new Rec(a.id); r.grow = this.frame < 3 ? 1 : 0; this.recs.set(a.id, r); }
    if (stepped || r.first) this.sample(r, a); r.seen = this.frame; r.dead = 0; r.job = job; r.rival = rival;
    const { map, spoil } = this.sim, n = this.sim.nest, { k, rt } = this, P = this.target(r, r.z1 === r.z0 ? k : 1, map, n, spoil, a), damp = (s) => 1 - exp(-rt * s * max(1, this.rate));
    // changing zones or being knocked aside: slide there instead of jumping
    if (r.first) { r.p.copy(P); r.q.copy(_q); r.off.set(0, 0, 0); } else {
      if (r.z1 !== r.zone || (r.last && P.distanceTo(r.last) > .035 + 6 * this.sd)) r.off.add(r.last).sub(P);
      r.off.multiplyScalar(exp(-rt * 6.5 * clamp(this.rate, 1, 2.2)));
    }
    r.zone = r.z1; (r.last || (r.last = new THREE.Vector3())).copy(P); P.add(r.off);
    const dist = r.first ? 0 : P.distanceTo(r.p); r.p.copy(P); r.q.slerp(_q, 1 - exp(-rt * 11 * clamp(this.rate, 1, 2.2))); r.first = false; r.grow = min(1, r.grow + rt * 2.6);
    // legs follow the distance really walked; faster means longer steps
    const v = this.sd > 1e-5 ? dist / this.sd : a.v > 0 && this.rate > 0 ? a.v : 0, walk = a.flip > 0 || this.rate === 0 ? 0 : clamp(v / 2.6, 0, 1.45);
    if (this.rate > 0) r.amt += (walk - r.amt) * damp(9); if (r.amt > .02) r.ph = (r.ph + min(dist / (STRIDE * max(.35, r.amt) * SCALE[max(0, job)]), rt * 11) * TAU) % TAU;
    r.jaw += ((a.face > 0 ? .5 + .5 * sin(this.view.time * 26 + r.seed * 9) : 0) - r.jaw) * min(1, rt * 25); r.flip += ((a.flip > 0 ? 1 : 0) - r.flip) * damp(10); r.perk += ((a.perk > 0 ? 1 : 0) - r.perk) * min(1, rt * 9);
    // look about while waiting, straight ahead while walking
    r.lookT -= rt; if (r.lookT < 0) { r.lookT = .8 + Math.random() * 2.4; const idle = r.amt < .15; r.lookTo = idle ? (Math.random() - .5) * 1.1 : (Math.random() - .5) * .2; r.nodTo = idle ? (Math.random() - .35) * .3 : 0; if (a.perk > 0) r.nodTo = .3; }
    r.look += (r.lookTo - r.look) * min(1, rt * 7); r.nod += (r.nodTo + (a.face > 0 ? .12 * sin(this.view.time * 13) : 0) - r.nod) * min(1, rt * 8);
    // hats: pop off when she starts changing jobs, pop on when she has decided
    const hat = rival >= 0 ? a.hat ?? -1 : a.st === 'swap' ? -1 : job;   // rivals go bareheaded, except in the long war
    if (hat !== r.hat) { r.hatT += rt * 3.2; if (r.hatT >= 1 || r.hat < 0) { r.hat = hat; r.hatT = hat < 0 ? 1 : .999; } } else if (r.hatT > 0) r.hatT = max(0, r.hatT - rt * (r.grow < 1 && this.frame < 5 ? 99 : 3)); if (this.frame < 3) { r.hat = hat; r.hatT = 0; }
    // the load stays visible for a moment while it shrinks away
    const it = a.carry ? (a.carry.k === 'brood' ? this.broodLook(a.carry.id) : a.carry.k === 'dew' ? 5 : a.carry.k === 'leaf' ? 6 : a.carry.k === 'grain' ? 8 : a.carry.look || 0) : -1;
    if (it >= 0) { if (r.item !== it) r.item = it; r.itemT = min(1, r.itemT + rt * 6); } else r.itemT = max(0, r.itemT - rt * 7);
    this.draw(r);
  }
  /** How far back the wall of a tunnel is at (x, y): the same bowl the soil shader draws, read from its distance field. */
  wallZ(x, y) {
    const S = this.soil || (this.soil = this.ctx.stage.m.soil), at = (u, v) => { const i = clamp(((u + WX) / CELL) | 0, 1, NW - 2), j = clamp(((v - S.y0) / CELL) | 0, 1, NH - 2); return S.cur[j * NW + i]; };
    const e = .19, gy = (at(x, y + e) - at(x, y - e)) / (2 * e), a = clamp((gy + .1) / .8, 0, 1), run = .66 + .36 * a * a * (3 - 2 * a), u = clamp((at(x, y) + .2 + .32 * clamp(gy, 0, 1)) / run, 0, 1); return -NEST_D * u * u * (3 - 2 * u);
  }
  broodLook(id) { for (const b of this.sim.brood) if (b.id === id) return b.stage === 0 ? 10 : b.stage === 1 ? 9 : 11; return 9; }

  /** Where the ant should be and how she should be turned: into the shared _P and _q. */
  target(r, k, map, n, spoil, a) {
    const x = r.x0 + (r.x1 - r.x0) * k, y = r.y0 + (r.y1 - r.y0) * k, h = r.h0 + wrap(r.h1 - r.h0) * k, id = r.id;
    if (r.z1 === 0) {
      const s = map.up ? 1 : -1, e = .3, gy = groundH(map, x, y, spoil); _P.set(x, gy, zOf(map, y));
      U.set((groundH(map, x - e, y, spoil) - groundH(map, x + e, y, spoil)) / (2 * e), 1, (groundH(map, x, y - e, spoil) - groundH(map, x, y + e, spoil)) / (2 * e) * s).normalize();
      F.set(cos(h), 0, sin(h) * s); F.addScaledVector(U, -F.dot(U)); basis(_q); r.stand = 0; r.raft = 0; r.face = 0; return _P;
    }
    const dt = this.rt, D = 1 - exp(-dt * 5 * max(1, this.rate)), wet = a.wet > .3 && y < n.waterY + .5; r.raft += ((wet ? 1 : 0) - r.raft) * D;
    // near a room's floor she stands up in side view, in tunnels she clings to the back wall
    let room = null; for (const q of n.rooms) { const ex = (x - q.cx) / (q.rx * 1.02), ey = (y - q.cy) / (q.ry * 1.05); if (ex * ex + ey * ey < 1) { room = q; break; } }
    const fy = room ? n.floorY(room) : 0, want = wet ? 1 : room && room.done && y - fy < .62 ? 1 : 0; r.stand += (want - r.stand) * (r.first ? 1 : D * .9); const s = ease(r.stand);
    let cz = -NEST_D, nx = 0, ny = 0; if (s < 1 && this.soil) { const e = .28, a = this.wallZ(x - e, y), b = this.wallZ(x + e, y), c = this.wallZ(x, y - e), d = this.wallZ(x, y + e); cz = max(this.wallZ(x, y), (a + b + c + d) * .25); nx = clamp((a - b) / (2 * e), -1.1, 1.1) * .75; ny = clamp((c - d) / (2 * e), -1.1, 1.1) * .75; }
    cz += .04 + hash(id, 3) * .1; const sz = -.48 - hash(id, 5) * .92; if (room) r.fy = fy;
    // standing height: the floor itself; the small random sim height only spreads her a little
    let lip = -.04; if (this.soil) lip = -.57 + 1.02 * (.5 - sin(Math.asin(1 - 2 * clamp(-sz / NEST_D, 0, 1)) / 3));   // floors slope up towards the back
    let sy = r.fy !== undefined ? r.fy + lip + max(0, y - r.fy - .16) : y; if (wet || r.raft > .01) { let top = y; while (top < n.waterY && n.isOpen(x, top + .25)) top += .25; top = min(top, n.waterY); sy += (top + .13 + sin(this.view.time * 1.9 + id) * .05 - sy) * ease(r.raft); }
    _P.set(x, y + (sy - y) * s, cz + (sz - cz) * s);
    // turning round on the floor swings her past the viewer, so her face is never hidden
    const c = cos(h); if (r.face === 0 || abs(c) > .25) r.side = c >= 0 ? 1 : -1; r.face = 1; const th = (r.side > 0 ? .16 + hash(id, 7) * .4 : PI - .16 - hash(id, 7) * .4); r.th = r.th === undefined || r.first ? th : r.th + (th - r.th) * (1 - exp(-dt * 7 * max(1, this.rate)));
    F.set(cos(r.th), wet ? sin(this.view.time * 1.6 + id) * .06 : 0, sin(r.th)); U.set(0, 1, 0); basis(_q2);
    F.set(cos(h), sin(h), 0); U.set(nx, ny, 1).normalize(); F.addScaledVector(U, -F.dot(U)); basis(_q); _q.slerp(_q2, s); return _P;
  }

  draw(r) {
    if (this.under && r.p.y < -1.6) return;   // looking at the grass: those below are behind it
    const job = max(0, r.job), g = r.dead ? 1 - ease(r.dead / .45) : r.grow < 1 ? ease(r.grow) * (1 + .25 * sin(r.grow * PI)) : 1, sc = SCALE[job] * g * (r.rival >= 0 ? 1.04 : 1), { p, pose } = r, { a, b, c, d } = pose;
    _sp.center.copy(p); _sp.radius = 1.3; if (!_fr.intersectsSphere(_sp)) return;
    const fl = ease(r.flip), q = _q.copy(r.q); U.set(0, 1, 0).applyQuaternion(q); _P.copy(p);
    if (fl > .001) { _q2.setFromAxisAngle(F.set(1, 0, 0), fl * PI * (r.seed > .5 ? 1 : -1)); q.multiply(_q2); _P.addScaledVector(U, (.56 * fl + sin(fl * PI) * .45) * sc); }
    _s.set(sc, sc, sc); _m.compose(_P, q, _s); const M = _m.elements; for (let i = 0; i < 16; i++) pose.e[i] = M[i];
    const col = r.rival >= 0 ? RIVAL_COLORS[r.rival] : RED, t = this.view.time;
    a[0] = r.ph; a[1] = r.amt; a[2] = r.seed; a[3] = r.perk; b[0] = r.jaw; b[1] = r.look; b[2] = r.nod; b[3] = r.flip > .5 ? .05 : max(blinkAt(t, r.seed), job === 3 ? .13 : 0, r.dead ? 1 : 0);
    c[0] = col.r; c[1] = col.g; c[2] = col.b; c[3] = job === 3 ? 1.5 : 1; d[0] = r.flip; d[1] = 0; d[2] = 0; d[3] = 0;
    const px = this.pxk / max(1, p.distanceTo(this.view.camera.position)), T = this.lod; let lo = r.lo; while (lo > 0 && px > T[lo - 1] * 1.05) lo--; while (lo < 3 && px < T[lo] * .96) lo++; r.lo = lo; this.stats[lo > 1 ? 'far' : 'near']++;
    this.body[lo].add(pose);
    if (r.itemT > .01 && r.item !== null) { const s = ease(r.itemT); d[1] = 1 - s; this.items[r.item][ITEM_LV[lo]].add(pose); }
    if (r.hat >= 0 && r.hatT < 1) { d[1] = r.hatT; this.hats[r.hat][HAT_LV[lo]].add(pose); }
    if (job === 4) { d[1] = 0; this.wings.add(pose); }
    if (r.raft > .02) { const s = ease(r.raft) * sc; _P.set(p.x, p.y - .03, p.z); _q.setFromAxisAngle(U.set(0, 1, 0), r.seed * .8 - .4 + (r.side < 0 ? PI : 0)); _m.compose(_P, _q, _s.set(s, s, s)); for (let i = 0; i < 16; i++) pose.e[i] = _m.elements[i]; this.raftB.add(pose); }
  }

  drawQueen(sim, view) {
    const r = this.queen, q = sim.queen, t = view.time, rt = this.rt, { a, b, c, d, e } = r.pose; if (q.hp <= 0) { r.dead = min(1, r.dead + rt); if (r.dead >= 1) return; } else r.dead = 0;
    r.lookT -= rt; if (r.lookT < 0) { r.lookT = 1.4 + Math.random() * 2.6; r.lookTo = (Math.random() - .62) * .95; r.nodTo = (Math.random() - .5) * .2; } r.look += (r.lookTo - r.look) * min(1, rt * 3.5); r.nod += (r.nodTo - r.nod) * min(1, rt * 3.5); r.jaw += ((q.lay > 0 ? 1 : 0) - r.jaw) * min(1, rt * 5);
    const s = QUEEN_SCALE * (1 - ease(r.dead)); _P.set(q.x, q.y + .1 + sin(t * 1.6) * .012, -1.12); _sp.center.copy(_P); _sp.radius = 3; if (!_fr.intersectsSphere(_sp)) return;
    _q.setFromAxisAngle(U.set(0, 1, 0), -.2); _m.compose(_P, _q, _s.set(s, s, s)); for (let i = 0; i < 16; i++) e[i] = _m.elements[i];
    a[0] = 0; a[1] = 0; a[2] = r.seed; a[3] = r.jaw * .4; b[0] = 0; b[1] = r.look; b[2] = r.nod; b[3] = max(blinkAt(t * .8, .3), r.jaw * .35, q.hp < q.max * .4 ? .3 : 0); c[3] = 1; const col = q.rival >= 0 ? RIVAL_COLORS[q.rival] : RED; c[0] = col.r; c[1] = col.g; c[2] = col.b; d[2] = r.jaw; this.queenB.add(r.pose); this.queenC.add(r.pose);
  }

  /** Smoothed world position of an ant, for tags that follow her. Returns null if she is not known. */
  posOf(id, out = new THREE.Vector3()) { const r = this.recs.get(id); return r ? out.copy(r.p) : null; }

  dispose() { this.group.removeFromParent(); for (const b of this.all) b.dispose(); this.sg.dispose(); this.qg.dispose(); for (const m of [this.mat, this.qmat, this.wmat]) { m.userData.depth.dispose(); m.dispose(); } this.recs.clear(); }
}

/** A long curled blade of grass to float on. */
function raft(b) {
  const n = 10, a = new THREE.Color(0x2fae4e), k = new THREE.Color(0x8ede6a);
  for (const sd of [1, -1]) {
    const o = b.P.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= 4; i++) { const t = j / n * 2 - 1, u = i / 2 - 1, w = .34 * Math.pow(max(0, 1 - t * t), .55); b.vert(t * .95, abs(t) ** 3 * .22 + u * u * .06 * (1 - t * t) - (sd < 0 ? .02 : 0), u * w, -t * abs(t) * .6 * sd, sd, -u * .3 * sd, i === 2 ? [k.r, k.g, k.b] : [a.r, a.g, a.b]); }
    for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) { const p = o + j * 5 + i, q = p + 5; if (sd > 0) b.I.push(p, p + 1, q, p + 1, q + 1, q); else b.I.push(p, q, p + 1, p + 1, q, q + 1); }
  }
}
