// The brush of the long war. It lays scent exactly where it is drawn, as in the normal game, and works out on the way
// which places the line runs through. It never crosses a wall: the line goes through the nearest open door instead.
import { RATE, PAINT } from './rules.js';
import { EDGE, PATCH, NP, DOOR, DIG, KEEP, isRoom, hillOf, roomOf, hillAt, ekey } from './places.js';

const { hypot } = Math, SHAFT = [0, -.2];
export class Stroke {
  /** q = {p: place or -1, z: 0 ground or 1 anthill, x, y}, in the measures of that place. */
  constructor(war, k, q) { this.war = war; this.k = k; this.segs = [{ p: q.p, pts: [[q.x, q.y]] }]; this.pend = []; this.free = [[q.z, q.x, q.y]]; this.tip = q; this.why = ''; this.dry = false; this.len = 0; }
  get list() { return this.segs.map((s) => s.p); }
  get cost() {
    const n = this.segs.length; if (this.k === KEEP) return PAINT[KEEP] * n; if (this.k === DIG) return PAINT[DIG] * (n - 1);
    let l = 0; for (const { pts } of this.segs) for (let i = 1; i < pts.length; i++) l += hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l * RATE[this.k];
  }
  /** Move the brush. Returns false once the scent has run out. */
  to(q) {
    if (this.dry) return false; const f = this.free[this.free.length - 1], d = f[0] === q.z ? hypot(q.x - f[1], q.y - f[2]) : 9; if (d < .3) { this.tip = q; return true; }
    const keep = [this.segs.map((s) => ({ p: s.p, pts: [...s.pts] })), [...this.pend]]; this.enter(q);
    if (this.cost > this.war.S.scent + .01) { [this.segs, this.pend] = keep; this.dry = true; this.why = 'scent'; return false; }
    this.free.push([q.z, q.x, q.y]); this.tip = q; if (d < 9) this.len += d; return true;
  }
  enter(q) {
    const W = this.war, S = this.segs, last = S[S.length - 1], pt = [q.x, q.y], k = this.k; if (q.p < 0) { if (k < 2) this.pend.push(pt); return; }
    if (q.p === last.p) { last.pts.push(...this.pend, pt); this.pend = []; return; }
    if (k === KEEP) { if (!S.some((s) => s.p === q.p)) S.push({ p: q.p, pts: [pt] }); return; }
    const was = S.findIndex((s) => s.p === q.p); if (was >= 0) { S.length = was + 1; S[was].pts.push(pt); this.pend = []; return; }       // back where it has been: that much is taken off again
    if (k === DIG) { const e = EDGE[last.p].get(q.p); if (e && e.wall && !W.S.open[ekey(last.p, q.p)]) S.push({ p: q.p, pts: [pt] }); else if (e) this.why = 'dug'; return; }
    if (W.pass(last.p, q.p)) { this.cross(q.p, pt); return; }
    const e = EDGE[last.p].get(q.p); if (e && e.wall) this.why = 'wall'; const way = W.path(last.p, q.p); if (!way || way.length > 3 || way.slice(1).some((p) => S.some((s) => s.p === p))) return;
    for (const p of way.slice(1)) this.cross(p, p === q.p ? pt : null);
  }
  /** Take the line over the border into place p, and on to pt. */
  cross(p, pt) {
    const S = this.segs, a = S[S.length - 1], l = a.pts[a.pts.length - 1], e = EDGE[a.p].get(p), mid = this.pend; this.pend = []; let next;
    if (isRoom(a.p) !== isRoom(p)) { const h = hillOf(isRoom(p) ? p : a.p); if (isRoom(p)) { a.pts.push(hillAt(h)); next = [SHAFT, ...mid]; } else { a.pts.push(...mid, SHAFT); next = [hillAt(h)]; } }
    else if (isRoom(p)) {                       // along the tunnel as it was drawn, or down the middle of it when the pointer took a short cut through the soil
      const all = [l, ...mid, pt || e.into[e.into.length - 1]]; let gap = 0; for (let i = 1; i < all.length; i++) gap = Math.max(gap, hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
      if (gap < 1.6 && pt) { const m = mid.length >> 1, c = mid[m] || [(l[0] + pt[0]) / 2, (l[1] + pt[1]) / 2]; a.pts.push(...mid.slice(0, m), c); next = [c, ...mid.slice(m + 1)]; } else { a.pts.push(...e.out); next = [...e.into]; }
    } else {
      const g = PATCH[a.p].rect || PATCH[p].rect || !pt ? e.out[e.out.length - 1] : [(l[0] + pt[0]) / 2, (l[1] + pt[1]) / 2]; a.pts.push([...g]); next = [[...g]];
    }
    if (pt) next.push(pt); S.push({ p, pts: next });
  }
  /** Lay it. Returns {n: borders crossed or places kept shut, some: whether anything was laid at all}. */
  done() {
    const W = this.war, k = this.k, S = this.segs; if (k >= 2) { const n = W.stroke(k, this.list); return { n, some: n > 0 }; }
    // a line may be drawn towards home as well as away from it
    const have = (p) => W.base(p, 0, k) + W.here(p, 0, k) > 0 || (p < NP && W.hillOn(p, 0) >= 0); if (S.length > 1 && !have(S[0].p) && have(S[S.length - 1].p)) { S.reverse(); for (const s of S) s.pts.reverse(); }
    if (this.len < .6 && S.length < 2) return { n: 0, some: false }; return { n: W.lay(k, S, this.cost), some: true };
  }
  /** What to draw while it is wet: one line for each stretch, above ground (z 0) and below (z 1). */
  wet() {
    const L = []; const add = (z, pts) => { const o = L[L.length - 1]; if (o && o.z === z) o.pts.push(...pts); else L.push({ z, pts: [...pts] }); };
    if (this.k >= 2) for (const [z, x, y] of this.free) add(z, [[x, y]]); else { for (const s of this.segs) add(isRoom(s.p) ? 1 : 0, s.pts); if (this.pend.length) add(1, this.pend); }
    const t = this.tip, o = L[L.length - 1], e = o.pts[o.pts.length - 1]; if (t && o.z === t.z && !this.dry && hypot(t.x - e[0], t.y - e[1]) > .05) o.pts.push([t.x, t.y]); return L.filter((q) => q.pts.length > 1);
  }
}
