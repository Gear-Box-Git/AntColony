// Inside an anthill: the cutaway of the normal game, given the five rooms of the war and the ants that are in them.
import { Sim } from '../sim/sim.js';
import { Trails } from '../sim/trails.js';
import { ROOMS, TUNNELS, NR, DOOR, LARDER, NURSERY, QUEEN, room, isRoom, patchOf, roomOf, ekey, EDGE, floorOf } from './places.js';
import { Cast, Paths, WAR_COL } from './fake.js';

const TINT = [0, 1, 2, 3];
export class NestView {
  constructor(stage) { this.stage = stage; this.p = -1; this.cast = new Cast(1); }
  /** Build the cutaway of the anthill on patch p. Call behind the curtain. */
  open(war, p) {
    const N = war.S.nests[p], sim = (this.sim = new Sim({ map: 'lawn', seed: 3 + p })), n = sim.nest, c = N.c; this.p = p; this.c = c; this.short = !!war.S.open[ekey(room(p, DOOR), room(p, QUEEN))];
    for (const [k, v] of [['tod', .3], ['day', 12], ['season', 1]]) Object.defineProperty(sim, k, { value: v, configurable: true }); sim.ants.length = sim.sources.length = sim.brood.length = 0; sim.threats.foes.length = sim.threats.big.length = sim.threats.gaps.length = sim.threats.soon.length = 0; sim.trails = new Trails(sim); sim.spoil = 150;
    n.D.fill(0); n.T.fill(0); n.open.fill(0); n.rooms.length = 0; n.area = 0; n.tunnelNow([[0, 0], [0, -4.8]]);
    this.rooms = ROOMS.map((r, i) => (i === DOOR ? null : n.addRoom(r.kind, r.cx, r.cy, r.rx, r.ry, true))); for (const [, , way, wall] of TUNNELS) if (!wall || this.short) n.tunnelNow(way); this.tint(c);
    sim.queen = { hp: N.hp, max: N.max, x: N.x, y: floorOf(QUEEN), lay: 0, rival: c - 1 }; const nur = this.rooms[NURSERY]; for (let i = 0; i < 12; i++) { const q = sim.egg(false, i % 3 === 2 ? 2 : 1, (i * .37) % 1); sim.brood.push({ ...q, x: nur.cx - 3 + i * .5, y: n.floorY(nur) + (i % 3) * .06, room: nur.id }); }
    this.paths = new Paths(sim, 1); this.stock(war); this.fill(war, 0); this.stage.load(sim); this.stage.rig.jump(0, -9.5, innerWidth < innerHeight ? 46 : 39);
  }
  /** Tunnels show the colour of whoever built them. The player's are plain earth. */
  tint(c) { const n = this.sim.nest; for (let i = 0; i < n.D.length; i++) if (n.D[i]) n.T[i] = TINT[c]; }
  stock(war) { const r = this.rooms[LARDER], N = war.S.nests[this.p], f = N.loot[LARDER] ? .06 : Math.min(1, war.S.food[this.c] / 300); r.stock = r.cap * f; r.mix = [20, 14, 12, 10, 8].map((v) => v * r.stock / 64); if (N.loot[NURSERY]) this.sim.brood.length = 0; }
  fill(war, acc) { const s = this.sim, p = this.p; this.cast.fill(s, war.S.ants, war.S.t, (a) => isRoom(a.p) && patchOf(a.p) === p); s.acc = acc; }
  update(war, dt, acc, stroke) {
    const N = war.S.nests[this.p], s = this.sim; if (!N) return false; this.fill(war, acc); if ((this.slow = (this.slow || 0) - dt) <= 0) { this.slow = .5; this.stock(war); if (!this.short && war.S.open[ekey(room(this.p, DOOR), room(this.p, QUEEN))]) { this.short = true; s.nest.tunnelNow(TUNNELS[5][2]); this.tint(this.c); } }
    if (N.hp < s.queen.hp - .5) s.queen.lay = 0; s.queen.hp = N.hp; this.paths.set(this.trails(war, stroke)); this.stage.update(dt); return true;
  }
  trails(war, stroke) {
    const L = [], S = war.S, p = this.p, mine = (a) => isRoom(a) && patchOf(a) === p; for (const k in S.trails) { const t = S.trails[k]; if (t.c && t.c === this.c) continue; const way = this.way(t.a, t.b); if (way) L.push({ key: k, t: t.k, s: t.s, c: t.c ? WAR_COL[t.c] : null, pts: way }); }
    for (const k in S.dig) { const d = S.dig[k]; if (mine(d.a) && !d.c) L.push({ key: 'dig' + k, t: 2, s: .5, pts: TUNNELS[5][2] }); }
    if (stroke) { const l = stroke.list; for (let i = 0; i < l.length - 1; i++) { const w = this.way(l[i], l[i + 1]); if (w) L.push({ key: 'new' + i, t: stroke.k, s: 1, fresh: 1, pts: w }); } }
    for (const q in S.keep) { const [c, r] = q.split(':').map(Number); if (!c && mine(r)) L.push({ key: 'k' + q, t: 3, s: .35 + .65 * S.keep[q] / 40, pts: bar(roomOf(r)) }); } if (stroke && stroke.k === 3) for (const r of stroke.list) if (mine(r)) L.push({ key: 'kn' + r, t: 3, s: 1, pts: bar(roomOf(r)) }); return L;
  }
  /** Points between two places of this anthill, or null for places elsewhere. */
  way(a, b) {
    const p = this.p; if (!((isRoom(a) && patchOf(a) === p) || (isRoom(b) && patchOf(b) === p))) return null; if (!isRoom(a)) return [[0, -.6], [0, -4.4]]; if (!isRoom(b)) return [[0, -4.4], [0, -.6]];
    const e = EDGE[a].get(b), out = [...e.out.slice(0, -1), ...e.into], r = ROOMS[roomOf(b)]; if (roomOf(b) !== DOOR) out.push([r.cx, floorOf(roomOf(b)) + .5]); return out;
  }
  /** Room, or the patch above, under a point of the screen (-1..1). */
  placeAt(nx, ny) { const q = this.stage.rig.pick(nx, ny); if (!q) return -1; if (q.zone === 0 || (Math.abs(q.x) < 1.8 && q.y > -2)) return this.p; if (Math.abs(q.x) < 1.7 && q.y > -5) return room(this.p, DOOR); let best = -1, bd = 1.35; for (let r = 0; r < NR; r++) { const R = ROOMS[r], d = Math.hypot((q.x - R.cx) / R.rx, (q.y - R.cy) / R.ry); if (d < bd) { bd = d; best = room(this.p, r); } } return best; }
  /** The way out, for the sign that counts who stands on the ground above. */
  get topAt() { return this.stage.project(1, 0, -1.7, 1); }
  /** Where the sign of a room hangs. */
  tagAt(r) { const R = ROOMS[r]; return this.stage.project(1, R.cx, R.cy + R.ry + .55, 1); }
}
const bar = (r) => { const R = ROOMS[r]; return r === DOOR ? [[-1.1, -2.4], [1.1, -2.4]] : [[R.cx - R.rx * .7, R.cy], [R.cx + R.rx * .7, R.cy]]; };
