// The drawing modules of the normal game read a Sim. These are the few things of it they need to draw the long war instead.
import { STEP } from '../sim/constants.js';
import { RIVAL_COLORS, RED } from '../render/antmodel.js';

/** Colours of the four colonies, the player first. */
export const WAR_COL = [RED, ...RIVAL_COLORS];
const JOB = [2, 3];

/** Everything the ant, creature, ribbon and effect modules ask of a Sim, for a flat table top with no nest. */
export function flatSim(height) {
  const map = { id: 'war', flat: height, up: true, soil: 'wall', doorG: 999, events: [] };
  return { map, t: 0, acc: 0, spoil: 0, day: 12, season: 1, tod: .3, nest: { rooms: [], waterY: -1e9, isOpen: () => false }, ants: [], brood: [], threats: { foes: [], big: [] }, queen: { hp: 0, max: 1, x: 0, y: -900, lay: 0 }, trails: { nodes: new Map(), ver: 0, stroke: null }, onCloth: () => false };
}
/** The clock the drawing uses. It never gets old, so the garden never turns to autumn. */
export const clockOf = (t) => 140 + (t % 900);
/** Copies of the war's ants for the drawing, made once per ant and then only updated. */
export class Cast {
  constructor(zone) { this.zone = zone; this.pool = new Map(); this.n = 0; }
  /** Fill sim.ants and sim.threats.foes with those of `list` for which ok(a) holds. With `at` they are added to who is there, after at(q) has moved them. */
  fill(sim, list, t, ok, at = null) {
    const A = sim.ants, B = sim.threats.foes, fine = this.zone === 1; if (!at) A.length = B.length = 0; this.n++;
    for (const a of list) {
      if (a.dead || !ok(a)) continue; let q = this.pool.get(a.id); if (!q) this.pool.set(a.id, (q = { id: a.id, zone: this.zone, st: 'go', flip: 0, perk: 0, wet: 0, carry: null }));
      q.seen = this.n; q.x = a.x; q.y = a.y; q.h = a.h; q.v = a.v; if (at) at(q); q.face = a.bite > 0 ? 1 : 0; q.perk = fine && a.k && a.bite > 0 ? 1 : 0; q.carry = a.f ? (q.look ||= { k: 'food', look: a.id % 5 }) : null; q.job = JOB[a.k]; q.hat = JOB[a.k];
      if (a.c) { q.rival = a.c - 1; B.push(q); } else A.push(q);
    }
    if (this.n % 200 === 0) for (const [id, q] of this.pool) if (q.seen !== this.n) this.pool.delete(id);
    sim.t = clockOf(t);
  }
}
/** Trails as chains of nodes for the ribbon module. */
export class Paths {
  constructor(sim, zone) { this.T = sim.trails; this.zone = zone; this.sig = ''; this.ids = new Map(); this.next = 1; }
  /** list: [{key, t: scent, s: strength, c: colour or null, pts: [[x, y], ...], fresh}] */
  set(list) {
    let sig = ''; for (const q of list) sig += q.key + (q.fresh ? '!' : '') + Math.round(q.s * 24) + (q.fresh ? q.pts.map((p) => p[0].toFixed(1) + p[1].toFixed(1)).join() : '') + ';'; if (sig === this.sig) return; this.sig = sig; const N = this.T.nodes; N.clear();
    for (const q of list) {
      const P = even(q.pts, .8), key = q.key + ':' + P.length; let id = this.ids.get(key); if (!id) { this.ids.set(key, (id = this.next)); this.next += P.length + 1; } let last = null;
      P.forEach(([x, y], i) => { const o = { id: id + i, o: id + i, t: q.t, z: q.z ?? this.zone, x, y, s: q.s, l: [], fresh: q.fresh ? 1 : 0, d: i, door: false, c: q.c || null }; if (last) { last.l.push(o.id); o.l.push(last.id); } N.set(o.id, o); last = o; });
    }
    this.T.ver++;
  }
}
/** The same line with a point about every `gap`. */
function even(p, gap) {
  const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / gap)); for (let k = 1; k <= n; k++) o.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); }
  return o;
}
export { STEP };
