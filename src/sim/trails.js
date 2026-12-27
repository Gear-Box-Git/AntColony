// Scent trails. Each trail is a chain of small nodes that ants smell their way along.
// Nodes fade by themselves, and every ant that comes home loaded tops up the ones she walks over.
import { GATHER, GUARD, DIG, KEEP, MILD, MILD_LAY, FAINT, NODE_GAP, KEEP_R, LAWN_X, LAWN_G, SCENT_COST } from './constants.js';

export class Trails {
  constructor(sim) {
    this.sim = sim;
    this.nodes = new Map(); this.nextId = 1; this.ver = 1;
    this.rallies = [];               // where guard strokes lead: {id node, zone}
    this.stroke = null; this.routeT = 0;
  }
  // ---- painting ----
  begin(type, zone, x, y) {
    const s = (this.stroke = { type, zone, last: null, recent: [], px: x, py: y, hx: x, hy: y, first: null, made: 0, len: 0, rooted: false, extends: null, mine: [], cost: 0 });
    if (zone === 0) {
      const g = this.sim.map.doorG;
      if (Math.hypot(x, y - g) < 2.6) { x = 0; y = g; s.px = x; s.py = y; }
    }
    this.place(x, y);
    return s;
  }
  extend(x, y) {
    const s = this.stroke; if (!s) return 'none'; s.hx = x; s.hy = y;   // where the brush is, ahead of the last node (for drawing)
    let d = Math.hypot(x - s.px, y - s.py), res = 'ok';
    while (d >= NODE_GAP) {
      const t = NODE_GAP / d; s.px += (x - s.px) * t; s.py += (y - s.py) * t;
      if (!this.place(s.px, s.py)) return 'empty';
      d = Math.hypot(x - s.px, y - s.py);
    }
    return res;
  }
  end() {
    const s = this.stroke; if (!s) return null;
    // a stroke let go beside the door runs on to it, and one let go between two nodes gets its last bit
    if (s.last && s.zone === 0 && s.type !== KEEP && s.len > 2.4) {
      const g = this.sim.map.doorG, d = Math.hypot(s.hx - s.px, s.hy - s.py);
      if (!s.last.door && Math.hypot(s.last.x, s.last.y - g) < 2.6) this.extend(0, g); else if (d > .3) this.place(s.hx, s.hy);
    }
    this.stroke = null;
    const l = s.last;
    if (l && s.zone === 0 && s.type !== KEEP) {
      if (Math.hypot(l.x, l.y - this.sim.map.doorG) < 2.6) l.door = 1;
      const near = this.near(s.type, 0, l.x, l.y, 1.5, s.recent);
      if (near) this.link(l, near);
    }
    if (s.type === GUARD && l) {
      const end = l.door && !s.first.door ? s.first : l;
      this.rallies = this.rallies.filter((r) => { const n = this.nodes.get(r.id); return n && (n.z !== end.z || Math.hypot(n.x - end.x, n.y - end.y) > (n.z ? 7 : 4)) && r.id !== (s.extends && s.extends.id); });
      this.rallies.push({ id: end.id });
    }
    this.ver++; this.route();
    return s;
  }
  /** Take back the stroke that is being painted, scent and all. */
  undo() {
    const s = this.stroke; if (!s) return; this.stroke = null; for (const i of s.mine) { const n = this.nodes.get(i); if (n) this.remove(n); }
    this.sim.scent = Math.min(this.sim.scentMax, this.sim.scent + s.cost); this.ver++; this.route();
  }
  near(type, zone, x, y, r, skip) {
    let best = null, bd = r * r;
    for (const n of this.nodes.values()) {
      if (n.t !== type || n.z !== zone) continue;
      const d = (n.x - x) ** 2 + (n.y - y) ** 2;
      if (d < bd && !(skip && skip.includes(n.id))) { bd = d; best = n; }
    }
    return best;
  }
  place(x, y) {
    const s = this.stroke, sim = this.sim;
    if (s.zone === 0) { x = Math.max(-LAWN_X, Math.min(LAWN_X, x)); y = Math.max(.5, Math.min(LAWN_G, y)); }
    const cost = SCENT_COST[s.type] * NODE_GAP;
    let n = this.near(s.type, s.zone, x, y, s.last ? .72 : 1.4, s.recent.slice(-3));
    if (n) {
      const want = Math.max(0, Math.min(1, n.s + .45) - n.s);
      if (sim.scent < cost * want) return false;
      sim.scent -= cost * want; n.s += want; n.fresh = 1; n.o = this.nextId++;
      if (!s.last) s.extends = n;
      if (s.last && s.last !== n) this.link(s.last, n);
    } else {
      if (sim.scent < cost) return false;
      sim.scent -= cost; s.made++;
      s.mine.push(this.nextId); s.cost += cost; n = { id: this.nextId++, t: s.type, z: s.zone, x, y, s: .78, l: [], d: 1e9, p: 0, m: 0, fresh: 1 };
      if (s.zone === 0 && s.type !== KEEP && Math.hypot(x, y - sim.map.doorG) < 1.2) n.door = 1;
      this.nodes.set(n.id, n);
      if (s.last) this.link(s.last, n);
    }
    if (!s.first) { s.first = n; s.k = this.nextId; } n.k = s.k; // which stroke went over it last, and in what order
    s.last = n; s.recent.push(n.id); if (s.recent.length > 14) s.recent.shift();
    s.len += NODE_GAP; this.ver++;
    if (s.type === KEEP) sim.keepChanged = true;
    return true;
  }
  link(a, b) { if (a === b) return; if (!a.l.includes(b.id)) a.l.push(b.id); if (!b.l.includes(a.id)) b.l.push(a.id); }
  remove(n) {
    for (const i of n.l) { const o = this.nodes.get(i); if (o) o.l = o.l.filter((q) => q !== n.id); }
    this.nodes.delete(n.id); if (n.t !== MILD) this.ver++; // mild scent comes and goes all the time: the drawing picks that up on its own beat
    if (n.t === KEEP) this.sim.keepChanged = true;
  }
  /** Wipe out a circle (mower, eraser). */
  wipe(x, y, r, zone = 0, keepCloth = false) {
    let c = 0;
    for (const n of [...this.nodes.values()]) if (n.z === zone && (n.x - x) ** 2 + (n.y - y) ** 2 < r * r && !(keepCloth && this.sim.onCloth(n.x, n.y))) { this.remove(n); c++; }
    if (c) this.route();
    return c;
  }

  // ---- life ----
  step(dt) {
    const sim = this.sim, wet = sim.wx.t !== 'dry' ? (sim.wx.t === 'storm' ? 3 : 1.8) : 1;
    const k = (sim.skills.memory ? .65 : 1) * dt;
    for (const n of this.nodes.values()) {
      const base = n.t === GATHER ? .0098 : n.t === GUARD ? .0125 : n.t === DIG ? .05 : .0115;
      n.s -= base * k * (n.z === 0 ? wet : 1);
      if (n.fresh > 0) n.fresh = Math.max(0, n.fresh - dt * 1.4);
      if (n.s < .035) this.remove(n);
    }
    this.rallies = this.rallies.filter((r) => { const n = this.nodes.get(r.id); return n && n.s > FAINT; });
    this.routeT -= dt;
    if (this.routeT <= 0) { this.routeT = .6; this.route(); }
  }
  boost(id, a) { const n = this.nodes.get(id); if (n) n.s = n.t === MILD ? Math.max(n.s, Math.min(MILD_LAY.max, n.s + a)) : Math.min(1, n.s + a); }
  /** An ant leaves a little scent where she walks, or adds to what is there. Returns the spot, which is `last` until she has got far enough from it. */
  mild(x, y, last, loaded, force = false) {
    const M = MILD_LAY, p = last ? this.nodes.get(last) : null;
    if (p && !force && (p.x - x) ** 2 + (p.y - y) ** 2 < M.gap ** 2) return last;
    let n = this.near(MILD, 0, x, y, .8);
    if (n && n === p) { if (!force) return last; }
    else if (n) { const top = loaded ? M.max : M.seekMax; n.s = Math.max(n.s, loaded ? M.load : 0, Math.min(top, n.s + (loaded ? M.loadUp : M.seekUp))); }
    else { n = { id: this.nextId++, t: MILD, z: 0, x, y, s: loaded ? M.load : M.seek, l: [], d: 1e9, p: 0, m: 0, fresh: 0 }; this.nodes.set(n.id, n); }
    if (Math.hypot(n.x, n.y - this.sim.map.doorG) < 1.2) n.door = 1;
    if (p) this.link(p, n);
    return n.id;
  }

  blocked(x, y, pad = 0) {
    for (const n of this.keeps) if ((n.x - x) ** 2 + (n.y - y) ** 2 < (KEEP_R + pad) ** 2) return true;
    return false;
  }
  /** Work out, for every lawn node, the way home and its weakest link. */
  route() {
    this.keeps = []; for (const n of this.nodes.values()) if (n.t === KEEP && n.z === 0) this.keeps.push(n);
    for (const t of [GATHER, GUARD, MILD]) {
      const heap = [];
      for (const n of this.nodes.values()) if (n.t === t && n.z === 0) {
        n.d = 1e9; n.p = 0; n.m = 0; n.via = null; n.b = this.keeps.length ? this.blocked(n.x, n.y, .7) : false;
        if (n.door) { n.d = 0; n.m = n.s; n.b = false; heap.push(n); }
      }
      while (heap.length) {
        let bi = 0; for (let i = 1; i < heap.length; i++) if (heap[i].d < heap[bi].d) bi = i;
        const n = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
        for (const i of n.l) {
          const o = this.nodes.get(i); if (!o || o.z !== 0 || (t === MILD && o.s < FAINT)) continue; // the lines of ants still searching are no way to anywhere
          if (o.b) { // jump over the forbidden stretch and look for a way round
            const far = this.across(o, n);
            for (const f of far) {
              if (f.d < 1e8) continue;
              const way = this.sim.lawnPath(n.x, n.y, f.x, f.y);
              if (!way) continue;
              let len = 0, px = n.x, py = n.y; for (const w of way) { len += Math.hypot(w[0] - px, w[1] - py); px = w[0]; py = w[1]; }
              f.d = n.d + len; f.p = n.id; f.via = way; f.m = Math.min(n.m, f.s); heap.push(f);
            }
            continue;
          }
          const d = n.d + Math.hypot(o.x - n.x, o.y - n.y);
          if (d < o.d - 1e-6) { o.d = d; o.p = n.id; o.via = null; o.m = Math.min(n.m, o.s); if (!heap.includes(o)) heap.push(o); }
        }
      }
    }
  }
  across(b, from) {
    const seen = new Set([b.id, from.id]), q = [b], out = [];
    while (q.length) {
      const n = q.pop();
      for (const i of n.l) {
        if (seen.has(i)) continue; seen.add(i);
        const o = this.nodes.get(i); if (!o) continue;
        if (o.b) q.push(o); else out.push(o);
      }
    }
    return out;
  }
  /** Points from the door out to a node: [x, g, nodeId]. */
  path(n) {
    const out = []; let guard = 0;
    while (n && guard++ < 600) {
      out.push([n.x, n.y, n.id]);
      if (n.via) for (let i = n.via.length - 2; i >= 0; i--) out.push([n.via[i][0], n.via[i][1], 0]);
      if (n.door && n.d === 0) break;
      n = this.nodes.get(n.p);
    }
    return out.reverse();
  }
  components(type) {
    const seen = new Set(), out = [];
    for (const n of this.nodes.values()) {
      if (n.t !== type || seen.has(n.id)) continue;
      const c = []; const q = [n]; seen.add(n.id);
      while (q.length) { const a = q.pop(); c.push(a); for (const i of a.l) if (!seen.has(i)) { const o = this.nodes.get(i); if (o) { seen.add(i); q.push(o); } } }
      out.push(c);
    }
    return out;
  }
  /** Nodes in the order the brush last went over them. */
  painted(c) { return c.sort((a, b) => (a.o || a.id) - (b.o || b.id)); }
  save() { return { n: [...this.nodes.values()].map((n) => ({ id: n.id, t: n.t, z: n.z, x: n.x, y: n.y, s: n.s, l: n.l, o: n.o, k: n.k, door: n.door, fresh: n.fresh })), next: this.nextId, r: this.rallies, rt: this.routeT }; }
  load(o) {
    this.nodes = new Map(o.n.map((n) => [n.id, { ...n, d: 1e9, p: 0, m: 0 }]));
    this.nextId = o.next; this.rallies = o.r; this.routeT = o.rt || 0; this.ver++; this.route();
  }
}
