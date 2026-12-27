// An automatic player for the balance tests. It only does what a person can do with the four scents, the dig tool, the
// ring and the door, one thing at a time and at a person's pace.
// care 1 = pays attention, 0.5 = slow and forgets things, 0 = looks up now and then to paint one trail.
import { DAY, GATHER, GUARD, DIG, KEEP } from './constants.js';

export class Bot {
  constructor(sim, care = 1) { this.s = sim; this.care = care; this.t = care >= 1 ? 1 : 3; this.did = {}; this.known = {}; }
  /** A forgetful player misses some of the trouble completely. */
  sees(key) { if (this.care >= 1) return true; if (this.known[key] === undefined) this.known[key] = this.s.rng.chance(.35 + this.care * .5); return this.known[key]; }
  step(dt) {
    this.t -= dt; if (this.t > 0) return;
    this.t = this.care >= 1 ? 2.4 : this.care > 0 ? 2.4 + (1 - this.care) * 11 : 22;
    if (this.care > 0) this.ring();
    if (this.care > 0 && this.care < 1 && this.s.rng.chance((1 - this.care) * .5)) return; // looking elsewhere
    if (this.care > 0 ? this.danger() || this.build() || this.gather() : this.gather()) return;
  }
  line(type, pts, zone = 0) {
    const s = this.s; s.paintBegin(type, zone, pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) if (s.paintMove(pts[i][0], pts[i][1]) !== 'ok') break;
    s.paintEnd(); this.did[type] = (this.did[type] || 0) + 1; return true;
  }
  /** Walkway over the ground from the door, with its length. */
  way(x, y) {
    const s = this.s, g = s.map.doorG, p = s.lawnPath(0, g, x, y); if (!p) return null;
    let l = 0, a = [0, g]; for (const w of p) { l += Math.hypot(w[0] - a[0], w[1] - a[1]); a = w; } return { pts: [[0, g], ...p], l };
  }
  rally(test) { const tr = this.s.trails; return tr.rallies.some((r) => { const n = tr.nodes.get(r.id); return n && n.s > .35 && test(n); }); }

  // ---- the ring ----
  ring() {
    const s = this.s, T = s.threats, day = s.day, pop = Math.max(1, s.workers), building = s.nest.sites.length;
    const raid = T.gaps.find((g) => !g.shut), stormy = !s.map.up && (s.wx.t === 'storm' || T.soon.some((w) => w.k === 'storm')), hungry = s.food < (s.eatRate || 1) * 1.2;
    let guards = day < 6 ? 0 : day < 12 ? .16 : day < 25 ? .2 : .23, dig = day < 5 ? .3 : building ? .16 : .07, nurse = day < 5 ? .2 : Math.max(.12, Math.min(.24, .06 + s.brood.length / pop * .4));
    if (stormy) dig = .3; if (raid) { guards += .1; dig = Math.max(dig, .14); }
    if (T.big.some((b) => b.k === 'beetle' && b.st !== 'leave') && day >= 6) guards = Math.max(guards, Math.min(.35, 9.5 / pop));
    if (hungry) { guards *= .5; dig *= .5; }
    s.setSplit([nurse, dig, Math.max(.2, 1 - guards - dig - nurse), guards]);
  }

  // ---- things that go wrong ----
  danger() {
    const s = this.s, T = s.threats, n = s.nest, c = s.jobCounts(), dg = s.map.doorG;
    const spider = T.big.find((b) => b.k === 'spider' && b.st !== 'leave' && this.sees(b.id)), beetle = T.big.find((b) => b.k === 'beetle' && b.st !== 'leave' && this.sees(b.id));
    const storm = !s.map.up && ((s.wx.t === 'storm' && (s.wx.left < 40 || this.sees('st' + s.season))) || T.soon.some((w) => w.k === 'storm' && w.t - s.t < 14 && this.sees('st' + s.season)));
    const strong = c[3] >= 15, hold = storm || (spider && !strong);
    if (hold && !s.plug.want) { s.togglePlug(); return true; }
    if (!hold && s.plug.want) { s.togglePlug(); return true; }
    const mow = T.soon.find((w) => (w.k === 'mower' || w.k === 'vac') && w.t - s.t < 9 && this.sees('m' + w.t)) || T.mower;
    if (mow && !s.recall) return this.line(KEEP, [[-1.4, dg], [1.4, dg]]);
    if (!mow && s.recall) { s.trails.wipe(0, dg, 3); return true; } // rub it out again
    for (const g of T.gaps) {
      if (g.shut || !g.open || (!this.sees(g.id) && s.t - g.t1 < DAY)) continue;
      const held = this.rally((r) => r.z === 1 && Math.hypot(r.x - g.x, r.y - g.y) < 8), quiet = !g.out && !T.foes.some((f) => f.gap === g.id), rob = quiet && c[3] > 18 && g.loot > 25 && s.food < s.foodCap * .8 && g.wave - s.t > 12;
      if (rob) { if (!this.rally((r) => r.z === 1 && Math.abs(r.x) > Math.abs(g.x) + 1)) return this.line(GUARD, [[g.x - g.side * 2, g.y], [g.x, g.y], ...[...g.pts].reverse().slice(1, 9)], 1); continue; }
      if (!g.want) { g.want = true; s.emit('sealing', { x: g.x, y: g.y }); return true; }
      if (!held && !quiet) return this.line(GUARD, [[g.x - g.side * 2.5, g.y - .3], [g.x - g.side * .8, g.y]], 1);
    }
    if (T.peck && T.peck.st === 'knock' && this.sees('p' + s.day)) { const r = n.room(T.peck.room); if (r && !s.roomShut(r)) return this.line(KEEP, [[r.cx - 1, r.cy], [r.cx + 1, r.cy]], 1); }
    if (s.recall || s.plug.want) return false;
    const party = T.foes.filter((f) => f.kind === 'party'), at = party[0] && s.sources.find((q) => q.id === party[0].src);
    const goal = spider && strong ? [spider.px, spider.py] : beetle && beetle.st === 'sit' && c[3] >= 9 ? [beetle.px, beetle.py] : at && c[3] >= party.length ? [at.x, at.y] : null;
    if (goal && !this.rally((r) => r.z === 0 && Math.hypot(r.x - goal[0], r.y - goal[1]) < 5)) { const w = this.way(goal[0], goal[1]); if (w && s.scent > w.l * 1.6 + 3) return this.line(GUARD, w.pts); }
    if (beetle && beetle.st === 'sit' && c[3] < 9 && s.scent > 6 && !s.trails.keeps.some((k) => Math.hypot(k.x - beetle.px, k.y - beetle.py) < 3)) return this.line(KEEP, [[beetle.px - 1.2, beetle.py], [beetle.px + 1.2, beetle.py]]);
    const bad = n.rooms.find((r) => r.mould > 0 && r.stock > r.cap * .5);
    if (bad) {
      const to = n.rooms.filter((r) => r.kind === 'larder' && r.done && r !== bad && r.stock < r.cap * .7).sort((a, b) => n.warmth(a.cy) - n.warmth(b.cy))[0];
      if (to && !s.hauls.some((h) => h[0] === bad.id)) { // along the tunnels, as a player would draw it
        const n = s.nest, f = n.roomField(to, s.t), v = [0, 0, 0], p = [bad.cx, bad.cy], pts = [[...p]]; for (let i = 0; i < 400; i++) { n.flow(f, p[0], p[1], v); if (v[2] <= 0 || v[2] >= 65535) break; p[0] += v[0] * .35; p[1] += v[1] * .35; if (i % 2) pts.push([...p]); }
        pts.push([to.cx, to.cy]); return this.line(GATHER, pts, 1);
      }
    }
    return false;
  }

  // ---- rooms ----
  place(kind, rx, ry, wantDepth) {
    const s = this.s, u = s.map.up ? 1 : -1; let best = null, bs = 1e9; if (s.scent < s.roomCost(rx, ry) + 4) return false;
    for (let i = 0; i < 90; i++) {
      const x = s.rng.range(-24, 24), d = s.rng.range(4.5, 31), q = Math.abs(d - wantDepth) * 1.2 + Math.abs(x) * .5;
      if (q < bs && !s.nest.canPlace(x, u * d, rx, ry)) { bs = q; best = [x, u * d]; }
    }
    return !!best && typeof s.buildRoom(kind, best[0], best[1], rx, ry) === 'object';
  }
  build() {
    const s = this.s, n = s.nest, day = s.day, has = (k) => n.rooms.filter((r) => r.kind === k).length, u = s.map.up;
    if (n.sites.length >= (day > 12 ? 2 : 1) || s.wx.t === 'storm' || s.food < s.eatRate * .8) return false;
    const cool = u ? 6 : 17, warm = u ? 17 : 6, big = day > 12;
    if (!has('nursery')) return this.place('nursery', 4, 1.9, warm);
    if (s.brood.length > s.broodCap - 4 && has('nursery') < 5) return this.place('nursery', big ? 5 : 4, big ? 2.2 : 1.9, warm);
    if (!has('dew')) return this.place('dew', 3.6, 1.8, 13);
    if ((s.food > s.foodCap * .72 || n.rooms.some((r) => r.mould > 0 && r.done) && has('larder') < 3) && has('larder') < 8) return this.place('larder', big ? 5.2 : 4, big ? 2.3 : 1.9, cool);
    if (!has('farm') && day > 5) return this.place('farm', 4.2, 1.9, 13);
    if (!has('post') && day > 8) return this.place('post', 3.6, 1.8, 6);
    if (s.dew > s.dewCap * .85 && has('dew') < 4) return this.place('dew', 4.6, 2.1, 15);
    if (day > 24 && has('farm') < 2) return this.place('farm', 5, 2.2, 15);
    return false;
  }

  // ---- food ----
  gather() {
    const s = this.s, T = s.threats, c = s.jobCounts();
    if (s.recall || s.plug.want || T.mower || s.wx.t === 'storm' || !c[2]) return false;
    const eat = Math.max(1, s.eatRate || 1), days = s.food / eat, live = s.options.filter((o) => !o.mild && o.m > .3 && o.s.amt > 5 && o.need), beetle = T.big.find((b) => b.st === 'sit');
    const worth = (q) => (q.store === 'food' ? (days < 2 ? 3 : days < 6 ? 1.4 : .5) * Math.min(q.amt, 90) / 30 : q.store === 'dew' ? (s.dew < 8 ? 3 : s.dew < s.dewCap * .5 ? .9 : .2) : s.shrooms < 40 ? .9 : 0) / (6 + Math.hypot(q.x, q.y));
    const cap = this.care === 0 ? 1 : Math.max(1, Math.min(7, Math.round(c[2] / 12))), dry = s.dew < 6 && !live.some((o) => o.s.store === 'dew');
    if (live.length >= cap + (dry ? 1 : 0) || (s.scent < 25 && live.length && !dry)) return false;
    const list = s.sources.filter((q) => q.amt > 4 && s.space(q.store) > 3 && !live.some((o) => o.src === q.id)).map((q) => ({ q, v: worth(q) * (dry && q.store === 'dew' ? 4 : 1) })).filter((q) => q.v > 0).sort((a, b) => b.v - a.v);
    for (const { q } of list.slice(0, 5)) {
      if (beetle && beetle.k === 'spider') return false;
      const w = this.way(q.x, q.y); if (w && s.scent >= Math.min(90, w.l * 1.2 + 3)) return this.line(GATHER, w.pts);
    }
    return false;
  }
}
