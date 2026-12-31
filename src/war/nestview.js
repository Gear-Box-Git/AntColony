// Inside an anthill: the cutaway of the normal game, given the five rooms of the war and the ants that are in them.
import * as THREE from 'three';
import { near } from '../input.js';
import { MILD } from '../sim/constants.js';
import { hill, flag, inside, wayOver } from './mapview.js';
import { Sim } from '../sim/sim.js';
import { Trails } from '../sim/trails.js';
import { COLONY, PATCH, NP, hillAt, ROOMS, TUNNELS, NR, DOOR, LARDER, NURSERY, QUEEN, room, isRoom, hillOf, roomOf, ekey, EDGE, floorOf } from './places.js';
import { Cast, Paths, WAR_COL } from './fake.js';

/** What lies about on the ground to be carried home. The rest of the places have seeds, berries or crumbs. */
const FOOD = { Picnic: 'cookie', Greenhouse: 'tomato', Kitchen: 'cheese', Pantry: 'cheese', 'Veg patch': 'strawberry', 'Old oak': 'acorn' };
const TINT = [0, 1, 2, 3], WIDE = 2.1, DOORG = 1.6, FRONT = .7; // the ground above is the map, this much larger, with the anthill's own door at the cut edge
export class NestView {
  constructor(stage) { this.stage = stage; this.p = -1; this.cast = new Cast(1); this.over = new Cast(0); this.hills = new Map(); }
  /** From the map to the grass above this anthill, and back. */
  toLawn(x, y) { const d = this.hy - y; return [(x - this.hx) * WIDE, Math.max(.5, DOORG + d * (d > 0 ? WIDE : FRONT))]; }
  toMap(x, g) { const d = g - DOORG; return [this.hx + x / WIDE, this.hy - d / (d > 0 ? WIDE : FRONT)]; }
  /** Can this patch be seen from here? Everything beside and behind the anthill, and the house and the yard each by themselves. */
  sees(p) { return p === this.p % NP || (PATCH[p].house === PATCH[this.p % NP].house && PATCH[p].y < this.hy + 1); }
  /** Build the cutaway of anthill p. Call behind the curtain. */
  open(war, p) {
    const N = war.S.nests[p], sim = (this.sim = new Sim({ map: 'lawn', seed: 3 + p })), n = sim.nest, c = N.c; [this.hx, this.hy] = hillAt(p); this.p = p; this.c = c; this.short = !!war.S.open[ekey(room(p, DOOR), room(p, QUEEN))];
    for (const [k, v] of [['tod', .3], ['day', 12], ['season', 1]]) Object.defineProperty(sim, k, { value: v, configurable: true }); sim.ants.length = sim.sources.length = sim.brood.length = 0; sim.threats.foes.length = sim.threats.big.length = sim.threats.gaps.length = sim.threats.soon.length = 0; sim.trails = new Trails(sim); sim.spoil = 150;
    n.D.fill(0); n.T.fill(0); n.open.fill(0); n.rooms.length = 0; n.area = 0; n.tunnelNow([[0, 0], [0, -4.8]]);
    this.rooms = ROOMS.map((r, i) => (i === DOOR ? null : n.addRoom(r.kind, r.cx, r.cy, r.rx, r.ry, true))); for (const [, , way, wall] of TUNNELS) if (!wall || this.short) n.tunnelNow(way); this.tint(c);
    sim.queen = { hp: N.hp, max: N.max, x: N.x, y: floorOf(QUEEN), lay: 0, rival: c - 1 }; const nur = this.rooms[NURSERY]; for (let i = 0; i < 12; i++) { const q = sim.egg(false, i % 3 === 2 ? 2 : 1, (i * .37) % 1); sim.brood.push({ ...q, x: nur.cx - 3 + i * .5, y: n.floorY(nur) + (i % 3) * .06, room: nur.id }); }
    this.paths = new Paths(sim, 1); this.stock(war); this.fill(war, 0); this.stage.load(sim); this.stage.rig.jump(0, -7.9, innerWidth < innerHeight ? 54 : 51); this.nests(war, 0);
  }
  /** Tunnels show the colour of whoever built them. The player's are plain earth. */
  tint(c) { const n = this.sim.nest; for (let i = 0; i < n.D.length; i++) if (n.D[i]) n.T[i] = TINT[c]; }
  stock(war) { const r = this.rooms[LARDER], N = war.S.nests[this.p], f = N.loot[LARDER] ? .06 : Math.min(1, war.S.food[this.c] / 300); r.stock = r.cap * f; r.mix = [20, 14, 12, 10, 8].map((v) => v * r.stock / 64); if (N.loot[NURSERY]) this.sim.brood.length = 0; }
  fill(war, acc) { const s = this.sim, p = this.p; this.cast.fill(s, war.S.ants, war.S.t, (a) => isRoom(a.p) && hillOf(a.p) === p); s.acc = acc;
    this.over.fill(s, war.S.ants, war.S.t, (a) => !isRoom(a.p) && this.sees(a.p) && a.y < this.hy + 1.6, (q) => { [q.x, q.y] = this.toLawn(q.x, q.y); q.h = -q.h; q.v *= 1.5; });
    if (!s.sources.length) for (let i = 0; i < NP; i++) if (this.sees(i) && PATCH[i].food) { const P = PATCH[i], home = i === p % NP, [x, g] = this.toLawn(P.x + (home ? -2.6 : 1.3), P.y - (home ? 1.8 : 1.4)), o = s.addSource(FOOD[P.n] || (P.house ? 'crumbs' : ['seeds', 'blueberry', 'raspberry'][i % 3]), x, g); o.at = i; }
    for (const o of s.sources) o.amt = o.max * Math.min(1, .12 + war.S.stock[o.at] / (PATCH[o.at].food * 6));
    const big = s.threats.big; big.length = 0; for (const k in war.S.wild) if (this.sees(+k)) { const w = war.S.wild[k], [x, y] = this.toLawn(w.x, w.y); big.push({ id: w.id, k: 'beetle', zone: 0, x, y, h: -w.h, v: w.v, st: 'go', nerve: .35 + .65 * w.hp / w.max, bite: w.bite, n: 0 }); }
  }
  /** The other anthills that stand on the grass, each with the flag and the ring of its colony. */
  nests(war, dt) {
    const st = this.stage, S = war.S; if (this.scn !== st.scene) { this.scn = st.scene; this.hills.clear(); st.renderer.localClippingEnabled = true; const c = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)]; this.soil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide, clippingPlanes: c }); this.cut = c; this.geo ||= [hill(), flag(), new THREE.TorusGeometry(2.02, .17, 10, 40).rotateX(Math.PI / 2), new THREE.CylinderGeometry(.07, .07, 2.6, 6)]; }
    for (const k in S.nests) {
      const h = +k, own = h === this.p, c = S.nests[k].c; if (!own && !this.sees(h % NP)) continue; let o = this.hills.get(h);
      if (!o) {
        const [x, g] = own ? [2.3, 3] : this.toLawn(...hillAt(h)), m = new THREE.MeshStandardMaterial({ color: COLONY[c].css, roughness: .5, side: THREE.DoubleSide, clippingPlanes: this.cut }), f = new THREE.Mesh(this.geo[1], m); o = new THREE.Group(); o.c = c; o.m = m; o.f = f; o.k = dt ? 0 : 1; o.s = own ? 1.5 : S.nests[k].small ? 1.45 : 1.7;
        if (own) { const q = new THREE.Mesh(this.geo[3], new THREE.MeshStandardMaterial({ color: 0xfff0d8, roughness: .6 })); q.position.y = 1.1; f.position.y = 1.95; q.castShadow = f.castShadow = true; o.add(q, f); } else { const a = new THREE.Mesh(this.geo[0], this.soil), r = new THREE.Mesh(this.geo[2], m); r.position.y = .14; f.position.set(.95, 2.05, -.5); a.castShadow = a.receiveShadow = f.castShadow = r.castShadow = r.receiveShadow = true; o.add(a, f, r); }
        const w = st.worldOf(0, x, own ? g : g + .9); o.position.copy(w); o.position.y -= .1; this.scn.add(o); this.hills.set(h, o);
      }
      if (o.c !== c) { o.c = c; o.m.color.set(COLONY[c].css); } o.k = Math.min(1, o.k + dt * 2); o.scale.setScalar(Math.max(.01, o.s * o.k)); o.f.rotation.y = Math.sin(st.view.time * 1.7 + h) * .16;
    }
    for (const [h, o] of this.hills) if (!S.nests[h]) { this.scn.remove(o); o.m.dispose(); this.hills.delete(h); }
  }
  /** Where the sign of another anthill hangs, or null when it cannot be seen. */
  hillTag(h) { if (h === this.p || !this.hills.has(h)) return null; const [x, g] = this.toLawn(...hillAt(h)); return this.stage.project(0, x, g + .9, 5.4); }
  /** Another anthill as it stands on the screen, from its foot to its flag: middle, foot, half its width and top. */
  moundAt(h) { if (h === this.p || !this.hills.has(h)) return null; const [x, g] = this.toLawn(...hillAt(h)), P = (dx, up) => this.stage.project(0, x + dx, g + .9, up), a = P(0, 0), b = P(2.9, 0), c = P(0, 3.6); return { x: a.x, y: a.y + (b.x - a.x) * .25, r: b.x - a.x, top: c.y }; }
  update(war, dt, acc, stroke) {
    const N = war.S.nests[this.p], s = this.sim; if (!N) return false; this.fill(war, acc); if ((this.slow = (this.slow || 0) - dt) <= 0) { this.slow = .5; this.stock(war); if (!this.short && war.S.open[ekey(room(this.p, DOOR), room(this.p, QUEEN))]) { this.short = true; s.nest.tunnelNow(TUNNELS[5][2]); this.tint(this.c); } }
    if (N.hp < s.queen.hp - .5) s.queen.lay = 0; s.queen.hp = N.hp; this.paths.set(this.trails(war, stroke)); this.nests(war, dt); this.stage.update(dt); return true;
  }
  trails(war, stroke) {
    const L = [], S = war.S, p = this.p, mine = (a) => isRoom(a) && hillOf(a) === p, lawn = (l) => l.map((v) => this.toLawn(v[0], v[1])), seen = (a) => !isRoom(a) && this.sees(a);
    for (const k in S.trails) {
      const t = S.trails[k], look = { t: t.mild ? MILD : t.k, s: t.s, c: t.c ? WAR_COL[t.c] : null }, A = mine(t.a), B = mine(t.b), size = t.line ? t.line[0].length + ':' + t.line[1].length : '';
      if (A && B) { if (!t.c || t.c !== this.c) L.push({ ...look, key: k + size, pts: t.line ? [...t.line[0], ...t.line[1]] : this.way(t.a, t.b) }); continue; }
      if (A || B) { // in or out by the door: one half on the grass and one in the shaft
        const [up, down] = t.line ? (A ? [t.line[1], t.line[0]] : t.line) : [[[PATCH[p % NP].x, PATCH[p % NP].y], [this.hx, this.hy]], this.way(t.a, t.b)]; L.push({ ...look, key: 'u' + k + size, z: 0, pts: lawn(up) }); if (!t.c || t.c !== this.c) L.push({ ...look, key: k + size, pts: down }); continue;
      }
      if (seen(t.a) && seen(t.b)) L.push({ ...look, key: 'l' + k + size, z: 0, pts: lawn(t.line ? [...t.line[0], ...t.line[1]] : wayOver(t.a, t.b, t.c ? .95 : t.mild ? 1 : .3)) });
    }
    for (const m of S.marks || []) if (mine(m.p)) L.push({ key: 'm' + m.p + m.k + m.line.length, t: m.k, s: m.s, pts: m.line }); else if (seen(m.p)) L.push({ key: 'm' + m.p + m.k + m.line.length, z: 0, t: m.k, s: m.s, pts: lawn(m.line) });
    for (const k in S.dig) { const d = S.dig[k]; if (mine(d.a) && !d.c) L.push({ key: 'dig' + k, t: 2, s: .5, pts: TUNNELS[5][2] }); }
    if (stroke) stroke.wet().forEach((w, i) => L.push({ key: 'wet' + i, z: w.z, t: stroke.k, s: 1, fresh: 1, pts: w.z ? w.pts : lawn(w.pts) }));
    for (const q in S.keep) { const [c, r] = q.split(':').map(Number); if (!c && mine(r)) L.push({ key: 'k' + q, t: 3, s: .35 + .65 * S.keep[q] / 40, pts: bar(roomOf(r)) }); } if (stroke && stroke.k === 3) for (const r of stroke.list) if (mine(r)) L.push({ key: 'kn' + r, t: 3, s: 1, pts: bar(roomOf(r)) }); return L;
  }
  /** Points between two places of this anthill, or null for places elsewhere. */
  way(a, b) {
    const p = this.p; if (!((isRoom(a) && hillOf(a) === p) || (isRoom(b) && hillOf(b) === p))) return null; if (!isRoom(a)) return [[0, -.6], [0, -4.4]]; if (!isRoom(b)) return [[0, -4.4], [0, -.6]];
    const e = EDGE[a].get(b), out = [...e.out.slice(0, -1), ...e.into], r = ROOMS[roomOf(b)]; if (roomOf(b) !== DOOR) out.push([r.cx, floorOf(roomOf(b)) + .5]); return out;
  }
  /** What the brush touches: {p: place, or -1 in a tunnel, z, x, y}, or null in solid soil. */
  spotAt(nx, ny) {
    const q = this.stage.rig.pick(nx, ny), top = this.p % NP; if (!q) return null;
    if (q.zone === 0) { const [x, y] = this.toMap(q.x, q.y); for (let i = 0; i < NP; i++) if (this.sees(i) && inside(PATCH[i].poly, x, y)) return { p: i, z: 0, x, y };
      let best = -1, bd = 7; for (let i = 0; i < NP; i++) if (this.sees(i)) { const d = Math.hypot(PATCH[i].x - x, PATCH[i].y - y); if (d < bd) { bd = d; best = i; } } return best < 0 ? null : { p: best, z: 0, x, y }; } // the gaps between squares belong to the nearest
    if (Math.abs(q.x) < 1.8 && q.y > -2) return { p: top, z: 0, x: this.hx, y: this.hy };
    if (q.y > -1.3 && Math.abs(q.x) < 14) { const [x, y] = this.toMap(q.x, .6); if (inside(PATCH[top].poly, x, Math.min(y, PATCH[top].y + 3))) return { p: top, z: 0, x, y }; } // the lip of soil under the grass is as good as the grass
    if (!this.sim.nest.isOpen(q.x, q.y)) { const o = near(this.sim, q.x, q.y); if (!o) return null; q.x = o[0]; q.y = o[1]; }
    for (let r = 1; r < NR; r++) { const R = ROOMS[r]; if (Math.hypot((q.x - R.cx) / R.rx, (q.y - R.cy) / R.ry) < 1.02) return { p: room(this.p, r), z: 1, x: q.x, y: q.y }; } return { p: Math.abs(q.x) < 1.7 && q.y > -5.6 ? room(this.p, DOOR) : -1, z: 1, x: q.x, y: q.y };
  }
  /** Room, or the patch above, under a point of the screen (-1..1). */
  placeAt(nx, ny) { const q = this.stage.rig.pick(nx, ny); if (!q) return -1; if (q.zone === 0 || (Math.abs(q.x) < 1.8 && q.y > -2)) return this.p % NP; if (Math.abs(q.x) < 1.7 && q.y > -5) return room(this.p, DOOR); let best = -1, bd = 1.35; for (let r = 0; r < NR; r++) { const R = ROOMS[r], d = Math.hypot((q.x - R.cx) / R.rx, (q.y - R.cy) / R.ry); if (d < bd) { bd = d; best = room(this.p, r); } } return best; }
  /** The way out, for the sign that counts who stands on the ground above. */
  get topAt() { return this.stage.project(1, 0, -1.7, 1); }
  /** Where the sign of a room hangs. */
  tagAt(r) { const R = ROOMS[r]; return this.stage.project(1, R.cx, R.cy + R.ry + .55, 1); }
}
const bar = (r) => { const R = ROOMS[r]; return r === DOOR ? [[-1.1, -2.4], [1.1, -2.4]] : [[R.cx - R.rx * .7, R.cy], [R.cx + R.rx * .7, R.cy]]; };
