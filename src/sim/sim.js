// The colony simulation. No drawing in here: it runs the same in the game and in the balance tests.
import * as C from './constants.js';
import { DAY, NIGHT_FROM, STEP, GATHER, GUARD, DIG, KEEP, MILD, NURSE, DIGGER, FORAGER, SOLDIER, PRINCESS, ITEMS, FAINT } from './constants.js';
import { RNG } from './rng.js';
import { MAPS, propGap } from './maps.js';
import { Nest, inRoom, resample, INF } from './nest.js';
import { Trails } from './trails.js';
import { Threats } from './threats.js';
import { foragerThink, guardThink, diggerThink, nurseThink, princessThink } from './jobs.js';
import { computeAlerts } from './alerts.js';

export const WINTER_NEED = .35; // food one ant sleeps through in a winter; the ending screen counts with the same number
const V = [0, 0, 0], S = [0, 0];
const KEPT = ['skills', 'year', 't', 'acc', 'over', 'phase', 'ants', 'brood', 'sources', 'fresh', 'nextId', 'scentMax', 'scent', 'split', 'dewBase', 'spoil', 'eggT', 'reassignT', 'queen', 'plug', 'wx',
  'drops', 'optT', 'stats', 'starve', 'royalT', 'picnic', 'picnicEnd', 'dry', 'eatRate', 'tut'];
export const LEVELS = {
  gentle: { name: 'Gentle', foes: .6, eat: .8, text: 'Smaller raids and smaller appetites.' },
  normal: { name: 'Normal', foes: 1, eat: 1, text: 'The year as it was planned.' },
  wild: { name: 'Wild', foes: 1.4, eat: 1.15, text: 'For colonies that have done this before.' },
};

export class Sim {
  constructor(o = {}) {
    const map = (this.map = MAPS[o.map || 'lawn']);
    this.seed = o.seed || 1; this.rng = new RNG(this.seed);
    this.level = o.level || 'normal'; this.lv = LEVELS[this.level];
    this.skills = {}; for (const k of o.skills || []) this.skills[k] = 1;
    this.year = o.year || 1;
    this.t = DAY * .08; this.acc = 0; this.over = null; this.phase = 'play';
    this.nest = new Nest(map); this.trails = new Trails(this); this.threats = new Threats(this);
    this.ants = []; this.brood = []; this.sources = []; this.events = []; this.fresh = [];
    this.nextId = 1; this.scentMax = this.skills.scent ? 130 : 100; this.scent = this.scentMax;
    this.split = [.25, .25, .5, 0]; this.dewBase = 10; this.spoil = 0; this.eggT = 6; this.reassignT = 0;
    this.queen = { hp: 40, max: 40, x: 0, y: 0, lay: 0 };
    this.plug = { want: false, p: 0, auto: false };
    this.wx = { t: 'dry', left: 0, k: 1 };
    this.drops = []; this.optT = 0; this.options = []; this.tips = []; this.alerts = [];
    this.stats = { eaten: 0, brought: 0, born: 0, lost: 0, dug: 0, beaten: 0, looted: 0, stolen: 0, painted: 0, days: 0 };
    this.recall = false; this.keepChanged = false; this.starve = 0; this.royalT = 10; this.leafT = 0;
    this.grid = null; this.shut = new Set(); this.hauls = [];
    this.cnt = { scout: 0, fora: 0, plug: 0, seal: new Map(), patch: new Map(), site: new Map(), rally: new Map(), crowd: new Map(), brood: new Map() };
    if (!o.blank) this.found(o);
  }
  get day() { return Math.min(C.DAYS, Math.floor(this.t / DAY) + 1); }
  get tod() { return (this.t / DAY) % 1; }
  get night() { return this.tod > NIGHT_FROM; }
  /** Good weather for looking about: daylight, dry, no mower and no spider. */
  get fair() { return !this.night && this.wx.t === 'dry' && !this.threats.mower && !this.threats.big.some((b) => b.k === 'spider'); }
  get season() { return this.day <= 20 ? 0 : this.day <= 40 ? 1 : 2; }
  get food() { let s = 0; for (const r of this.nest.rooms) if (r.kind === 'larder') s += r.stock; return s; }
  get foodCap() { let s = 0; for (const r of this.nest.rooms) if (r.kind === 'larder' && r.done) s += r.cap; return s; }
  get dew() { let s = this.dewBase; for (const r of this.nest.rooms) if (r.kind === 'dew') s += r.stock; return s; }
  get dewCap() { let s = 14; for (const r of this.nest.rooms) if (r.kind === 'dew' && r.done) s += r.cap; return s; }
  get shrooms() { let s = 0; for (const r of this.nest.rooms) if (r.kind === 'farm') s += r.stock; return s; }
  get workers() { let n = 0; for (const a of this.ants) if (a.job !== PRINCESS) n++; return n; }
  get princesses() { let n = 0; for (const a of this.ants) if (a.job === PRINCESS) n++; return n; }
  get broodCap() { let s = 8; for (const r of this.nest.rooms) if (r.kind === 'nursery' && r.done) s += r.cap; return s; }
  jobCounts() { const c = [0, 0, 0, 0]; for (const a of this.ants) if (a.job < 4) c[a.want >= 0 ? a.want : a.job]++; return c; }
  emit(type, o = {}) { this.events.push({ type, ...o }); if (this.events.length > 400) this.events.splice(0, 200); }

  // ---- founding a nest ----
  found(o) {
    const n = this.nest, u = this.map.up ? 1 : -1;
    n.tunnelNow([[0, 0], ...this.shaft()], .95);
    const q = n.addRoom('queen', 0, u * 9, 5.2, 2.5, true);
    this.queen.x = q.cx - .3; this.queen.y = n.floorY(q);
    const lx = this.map.id === 'oak' ? 9.5 : 12.4; // the trunk is narrow
    n.tunnelNow([[4, u * 8.6], [lx - 5, u * 7.4], [lx - 2.8, u * 7]], .95);
    const l = n.addRoom('larder', lx, u * 6.9, 3.4, 1.7, true);
    l.stock = 34; l.mix = [14, 8, 12, 0, 0];
    const start = 9 + (o.bonus || 0);
    const jobs = [NURSE, DIGGER, FORAGER, FORAGER, NURSE, DIGGER, FORAGER, FORAGER, DIGGER];
    for (let i = 0; i < start; i++) this.spawnAnt(jobs[i % 9], q.cx + this.rng.range(-3, 3), n.floorY(q) + .1);
    this.split = [2 / 9, 3 / 9, 4 / 9, 0];
    for (let i = 0; i < 6; i++) this.brood.push(this.egg(false, i < 1 ? 2 : i < 3 ? 1 : 0, i < 1 ? .15 : this.rng.range(.1, .8), i));
    this.threats.schedule();
    // a first easy meal within sight of the door
    const s = this.map.up ? this.addSource('crumbs', -5.5, 6.9, 34) : this.map.id === 'greenhouse' ? this.addSource('crumbs', -7, 5, 34) : this.addSource('crumbs', -5.5, 8, 34); s.first = 1;
    this.addSource('dew', this.map.id === 'house' ? 9.5 : 6.5, this.map.up ? 7 : 6.5);
    for (const [x, g] of this.map.clover) this.addSource('leaf', x, g).keep = 1;
    this.dailyFood(true); this.assignSlots();
  }
  egg(royal, stage = 0, p = 0, i = 0) {
    const q = this.nest.rooms[0];
    return { id: this.nextId++, stage, p, royal, fed: stage ? 1 : 0, x: q.cx - q.rx * .5 - (i % 5) * .32, y: this.nest.floorY(q) + Math.floor((i % 10) / 5) * .22, room: q.id, by: 0, wet: 0, hunger: 0, claim: 0 };
  }
  spawnAnt(job, x, y) {
    const a = {
      id: this.nextId++, job, want: -1, st: 'idle', zone: 1, x, y, h: this.rng.range(-3, 3), v: 0, hp: job === SOLDIER ? 6 : 2, tm: this.rng.range(0, 1.5),
      lane: this.rng.range(-1, 1), carry: null, path: null, i: 0, src: 0, room: 0, flip: 0, perk: 0, tx: x, ty: y, key: '', wet: 0, cd: 0, born: this.t, face: 0, age: 0, rally: 0, home: 0, at: 0, tm2: 0, stuck: 0,
    };
    this.ants.push(a); return a;
  }

  /** The first way down from the door. In a tree or a wall it comes up beside the queen, not under her leaf. */
  shaft() { return this.map.up ? [[0, 2], [1.4, 3.8], [3.4, 5.4], [3.7, 7.6]] : [[0, -2], [.9, -4.2], [.4, -7]]; }
  /** The way to the door is worn wider as more ants use it. */
  wear() {
    const r = Math.min(1.4, .95 + (this.workers - 40) / 220), u = this.map.up ? 1 : -1; if (r <= 1) return;
    for (const [x, y] of resample([[0, u * 1.2], ...this.shaft()], .4)) if (this.nest.isOpen(x, y)) this.nest.carve(x, y, Math.min(r, .75 + Math.abs(y) * .25));
  }

  // ---- things to eat ----
  addSource(type, x, g, amt = 0) {
    const it = ITEMS[type];
    const s = { id: this.nextId++, type, x, y: g, amt: amt || it.amt, max: amt || it.amt, r: it.r, store: it.store, look: it.look, until: 0, keep: 0, rot: this.rng.range(0, 6.28) };
    this.sources.push(s); this.grid = null; return s;
  }
  freeSpot(r, gMin, gMax, xMax = 25) {
    for (let k = 0; k < 40; k++) {
      const x = this.rng.range(-xMax, xMax), g = this.rng.range(gMin, gMax);
      if (Math.hypot(x, g) < 6) continue;
      if (this.map.cloth && this.onCloth(x, g, 1.5)) continue;
      if (this.map.props.some((p) => propGap(this.map, p, x, g) < r + (p.r ? .9 : .3))) continue;
      if (this.sources.some((s) => Math.hypot(s.x - x, s.y - g) < r + s.r + 1.6)) continue;
      return [x, g];
    }
    return null;
  }
  onCloth(x, g, pad = 0) {
    const c = this.map.cloth; if (!c || (!c.rug && !this.picnic)) return false;
    const dx = x - c.x, dg = g - c.g, u = dx * Math.cos(c.a) + dg * Math.sin(c.a), v = -dx * Math.sin(c.a) + dg * Math.cos(c.a);
    return Math.abs(u) < c.w / 2 + pad && Math.abs(v) < c.d / 2 + pad;
  }
  dailyFood(first = false) {
    const m = this.map, d = this.day;
    if (!first) { this.sources = this.sources.filter((s) => s.amt > 2 || s.keep || s.store !== 'food'); this.grid = null; } // last crumbs blow away
    let have = 0, dews = 0;
    for (const s of this.sources) { if (s.store === 'food') have += s.amt; if (s.store === 'dew') dews += s.amt; }
    const want = (66 + d * 5 + this.workers * .5) * m.foodScale * (d > 40 && m.winter ? .85 : 1);
    let guard = 0;
    while (have < want && guard++ < 6) {
      const k = this.rng.pick(m.foods), far = m.far || 6;
      const p = this.freeSpot(ITEMS[k].r, first ? far : far + Math.min(6, d * .15), first ? 18 : Math.min(33, 16 + d * .7));
      if (!p) break;
      const big = 1 + d / 45; const s = this.addSource(k, p[0], p[1], Math.round(ITEMS[k].amt * big * this.rng.range(.8, 1.25)));
      have += s.amt; if (!first) this.fresh.push(s.id);
    }
    guard = 0;
    const wd = 26 + this.workers * .28;
    while (dews < wd && guard++ < 4) {
      const p = this.freeSpot(.9, 6, 24); if (!p) break;
      dews += this.addSource('dew', p[0], p[1], Math.round(18 + this.workers * .12)).amt;
    }
    for (const s of this.sources) if (s.type === 'leaf') s.amt = Math.min(s.max, s.amt + 22);
  }
  startPicnic() {
    this.picnic = true; const c = this.map.cloth || { x: 8, g: 22, a: 0 };
    const at = (u, v) => [c.x + u * Math.cos(c.a) - v * Math.sin(c.a), c.g + u * Math.sin(c.a) + v * Math.cos(c.a)];
    const until = Math.ceil(this.t / DAY) * DAY - DAY * (1 - .72) + DAY * (this.tod > .5 ? 1 : 0) + DAY;
    this.picnicEnd = until;
    this.sources = this.sources.filter((s) => s.keep || !this.onCloth(s.x, s.y, s.r)); this.grid = null; // the cloth goes down on clear grass
    const k = 1 + this.day / 60;
    for (const [type, u, v] of [['cookie', -1, -2.2], ['strawberry', -6.4, 2.6], ['strawberry', -3, 4.8], ['juice', 6, 2.5]]) {
      const [x, g] = at(u, v); const s = this.addSource(type, x, g, Math.round(ITEMS[type].amt * (type === 'cookie' ? k : 1))); s.until = until; s.picnic = 1;
    }
    this.emit('picnic', { x: c.x, y: c.g });
  }
  startFeast() {
    const kinds = this.map.id === 'house' ? ['cake', 'cheese'] : ['acorn', 'acorn', 'acorn'];
    let at = null;
    for (const k of kinds) { const p = this.freeSpot(ITEMS[k].r, 14, 30, 20); if (p) { const s = this.addSource(k, p[0], p[1], Math.round(ITEMS[k].amt * (this.map.id === 'oak' ? 1.6 : 1))); this.fresh.push(s.id); at = at || p; } }
    if (at) this.emit('feast', { x: at[0], y: at[1] });
  }

  // ---- finding a way across the lawn ----
  buildGrid() {
    const g = new Uint8Array(64 * 40), put = (x, y, r, v = 1) => {
      for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(39, Math.ceil(y + r)); j++) for (let i = Math.max(0, Math.floor(x - r + 32)); i <= Math.min(63, Math.ceil(x + r + 32)); i++)
        if (Math.hypot(i + .5 - 32 - x, j + .5 - y) < r && g[j * 64 + i] !== 1) g[j * 64 + i] = v;
    };
    for (const p of this.map.props) if (p.r > .25) put(p.x, p.g, p.r + .3);
    for (const n of this.trails.keeps || []) put(n.x, n.y, C.KEEP_R + .7);
    for (const s of this.sources) if (s.r > 1.5) put(s.x, s.y, s.r * .8, 2); // a big cookie is in the way too, unless it is where she is going
    this.grid = g; return g;
  }
  lawnPath(x0, y0, x1, y1) {
    const g = this.grid || this.buildGrid(), W = 64, H = 40;
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const si = cl(Math.floor(x0 + 32), 0, 63), sj = cl(Math.floor(y0), 0, 39), ei = cl(Math.floor(x1 + 32), 0, 63), ej = cl(Math.floor(y1), 0, 39);
    const D = this._pd || (this._pd = new Float32Array(W * H)), P = this._pp || (this._pp = new Int16Array(W * H));
    D.fill(1e9); const s = sj * W + si, e = ej * W + ei; D[s] = 0; P[s] = -1;
    const K = this._ph || (this._ph = []), Q = this._pq || (this._pq = []); let it = 0; K.length = Q.length = 0; // a small binary heap: key, cell
    const push = (k, v) => { let i = K.length; while (i > 0) { const u = (i - 1) >> 1; if (K[u] <= k) break; K[i] = K[u]; Q[i] = Q[u]; i = u; } K[i] = k; Q[i] = v; };
    const pop = () => { const r = Q[0], k = K.pop(), v = Q.pop(), n = K.length; if (n) { let i = 0; for (;;) { let q = i * 2 + 1; if (q >= n) break; if (q + 1 < n && K[q + 1] < K[q]) q++; if (K[q] >= k) break; K[i] = K[q]; Q[i] = Q[q]; i = q; } K[i] = k; Q[i] = v; } return r; };
    push(0, s);
    while (Q.length && it++ < 9000) {
      const c = pop(); if (c === e) break;
      const ci = c % W, cj = (c / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const k = j * W + i; if (g[k] && k !== e && !(g[c] && D[c] < 4) && !(g[k] === 2 && Math.hypot(i - ei, j - ej) < 4)) continue;
        const nd = D[c] + (di && dj ? 1.414 : 1) * (g[k] === 1 ? 7 : 1); // out of a forbidden spot by the shortest way
        if (nd < D[k] - 1e-4) { D[k] = nd; P[k] = c; push(nd + Math.hypot(i - ei, j - ej), k); }
      }
    }
    if (D[e] > 1e8) return null;
    const pts = [[x1, y1]]; let c = P[e], k = 0;
    while (c >= 0 && c !== s && k++ < 500) { pts.push([(c % W) + .5 - 32, ((c / W) | 0) + .5]); c = P[c]; }
    pts.reverse();
    // straighten
    const out = []; let px = x0, py = y0, i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      for (; j > i; j--) if (this.clear(px, py, pts[j][0], pts[j][1])) break;
      out.push(pts[j]); px = pts[j][0]; py = pts[j][1]; i = j + 1;
    }
    return out;
  }
  clear(x0, y0, x1, y1) {
    const g = this.grid || this.buildGrid(), n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / .4);
    for (let k = 1; k < n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; if (g[Math.max(0, Math.min(39, Math.floor(y))) * 64 + Math.max(0, Math.min(63, Math.floor(x + 32)))]) return false; }
    return true;
  }

  // ---- walking ----
  speed(a) {
    let v = a.job === FORAGER ? 3.7 : a.job === SOLDIER ? 2.5 : a.job === PRINCESS ? 2 : 3.1;
    v *= .94 + a.id * 7 % 13 * .01; // no two walk quite alike, so a queue pulls apart by itself
    if (this.skills.feet) v *= 1.15;
    if (a.carry) v *= .88;
    if (a.zone === 0 && this.wx.t === 'storm') v *= .75;
    if (a.zone === 1 && a.y < this.nest.waterY) v *= .6;
    return v;
  }
  turn(a, dx, dy, dt) {
    let d = Math.atan2(dy, dx) - a.h; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832;
    const m = 9 * dt; a.h += Math.max(-m, Math.min(m, d)); return d;
  }
  /** Walk inside the nest along a field, then straight to (tx,ty). 1 = arrived, 0 = walking, -1 = no way there. */
  walkNest(a, field, tx, ty, dt, near = .22, straight = false) {
    const n = this.nest, dx = tx - a.x, dy = ty - a.y, dist = Math.hypot(dx, dy);
    if (dist < near) { a.v = 0; a.fx = 1e9; return 1; }
    let v = this.speed(a);
    // the last leg, once begun, is walked to its end: changing her mind at the edge of a room would make her dither
    if (a.fx === tx && a.fy === ty && dist < 13) straight = true;
    if (straight) V[2] = 0; else n.flow(field, a.x, a.y, V);
    if (V[2] >= INF) {
      // Either nobody can get there, or she is the one cut off (a tunnel was filled in): then she digs herself back in.
      if (a.rival === undefined) {
        const home = n.doorField(this.t); n.flow(home, a.x, a.y, V);
        if (V[2] >= INF) {
          const k = n.nearestOpen(a.x, a.y, home, 80);
          if (k >= 0) { const ex = n.cx(k % C.CW) - a.x, ey = n.cy((k / C.CW) | 0) - a.y, l = Math.hypot(ex, ey) || 1; v *= .5; a.v = v; a.x += ex / l * v * dt; a.y += ey / l * v * dt; this.turn(a, ex, ey, dt); return 0; }
        }
      }
      a.v = 0; return -1;
    }
    v = Math.min(v, dist / dt * .9); a.v = v;
    let ux = V[0], uy = V[1];
    if (straight || V[2] === 0 || dist < .7 || (V[2] <= 14 && dist < 2.5) || (dist < 1.8 && n.sees(a.x, a.y, tx, ty))) { ux = dx / dist; uy = dy / dist; a.fx = tx; a.fy = ty; }
    else {
      // keep to her own side of the tunnel, unless that would push her into the wall
      // (two streams pass each other, each spread over its half of the full width)
      let w = .1 + Math.sin(this.t * 2.1 + a.id * 1.7) * .14 + a.lane * .2, R = .2, L = .2;
      while (R < 1.6 && n.isOpen(a.x + uy * R, a.y - ux * R)) R += .2; while (L < 1.6 && n.isOpen(a.x - uy * L, a.y + ux * L)) L += .2;
      if (R + L < 3) w = Math.max(-1.1, Math.min(1.1, ((R + L) * (.28 + a.lane * .16) - (L - R) / 2) * 3 + w * .3));
      const ox = ux + uy * w, oy = uy - ux * w, l = Math.hypot(ox, oy);
      const nx = a.x + ox / l * v * dt, ny = a.y + oy / l * v * dt;
      // stepping aside may not take her a whole cell back: at a tight corner she would do that for ever
      if (n.isOpen(nx + ox / l * .2, ny + oy / l * .2) && n.walk(nx, ny) && field[n.cellAt(nx, ny)] < V[2] + 8) { ux = ox / l; uy = oy / l; }
    }
    a.x += ux * v * dt; a.y += uy * v * dt;
    this.turn(a, ux, uy, dt); return 0;
  }
  walkLawn(a, tx, ty, dt, near = .3) {
    const dx = tx - a.x, dy = ty - a.y, dist = Math.hypot(dx, dy);
    if (dist < near) { a.v = 0; return 1; }
    const v = Math.min(this.speed(a), dist / dt); a.v = v;
    this.turn(a, dx, dy, dt);
    // walk where she faces, but not in circles around a close target
    const k = dist < 1 ? 1 : .55; let hx = Math.cos(a.h) * (1 - k) + dx / dist * k, hy = Math.sin(a.h) * (1 - k) + dy / dist * k;
    for (const p of this.map.props) if (p.r > .15) {
      let ex = a.x - p.x, ey = a.y - p.g; const r = p.r + .3; let d = ex * ex + ey * ey; if (d > (r + .15) * (r + .15)) continue;
      d = Math.sqrt(d) || .01; ex /= d; ey /= d; const into = hx * ex + hy * ey;
      if (into < 0) { // slide round it, always keeping to the side she is already on
        hx -= ex * into; hy -= ey * into; const l = Math.hypot(hx, hy); if (l < .8) { const s = (ex * hy - ey * hx || a.lane) >= 0 ? 1 : -1; hx = -ey * s; hy = ex * s; }
      }
      if (d < r) { a.x += ex * (r - d); a.y += ey * (r - d); }
    }
    const l = Math.hypot(hx, hy) || 1;
    a.x += hx / l * v * dt; a.y += hy / l * v * dt;
    a.y = Math.max(.2, Math.min(C.LAWN_G, a.y)); a.x = Math.max(-31, Math.min(31, a.x));
    return 0;
  }
  /** The nearest standing room to a point that may lie inside a stalk or a stone. */
  beside(x, y) {
    for (let k = 0; k < 2; k++) for (const p of this.map.props) if (p.r > .15) {
      const r = p.r + .42; let ex = x - p.x, ey = y - p.g, d = ex * ex + ey * ey;
      if (d < r * r) { d = Math.sqrt(d); if (d < .01) { ex = 0; ey = -1; d = 1; } x = p.x + ex / d * r; y = p.g + ey / d * r; }
    }
    S[0] = Math.max(-30.5, Math.min(30.5, x)); S[1] = Math.max(.3, Math.min(C.LAWN_G - .2, y)); return S;
  }
  /** Head for the door and step outside. Returns true once out. */
  goOut(a, dt) {
    if (a.zone === 0) return true;
    if (this.shutIn) { a.st = 'idle'; a.tm = 1; return false; }
    const u = this.map.up ? .35 : -.35;
    const r = this.walkNest(a, this.nest.doorField(this.t), 0, u, dt, .5);
    if (r === 1) { a.zone = 0; a.x = this.rng.range(-.25, .25); a.y = this.map.up ? .15 : this.map.doorG; a.h = this.rng.range(-.8, .8) + Math.PI / 2; return true; }
    if (r < 0) { a.st = 'idle'; a.tm = 2; }
    return false;
  }
  /** Walk home over the lawn (straight, or round obstacles) and go in. Returns true once inside. */
  goHome(a, dt) {
    if (a.zone === 1) return true;
    const g = this.map.up ? .15 : this.map.doorG;
    if (!a.path || a.home !== 1) {
      a.path = this.lawnPath(a.x, a.y, 0, this.map.doorG) || [[0, this.map.doorG]]; a.home = 1; a.i = 0;
    }
    if (a.i < a.path.length) { const p = a.path[a.i], q = this.beside(p[0], p[1]); if (this.walkLawn(a, q[0], q[1], dt, a.i === a.path.length - 1 ? .6 : .5)) a.i++; return false; }
    if (this.walkLawn(a, 0, g, dt, .35)) { this.enter(a); return true; }
    return false;
  }
  enter(a) { a.zone = 1; a.x = this.rng.range(-.3, .3); a.y = this.map.up ? .4 : -.4; a.path = null; a.h = this.map.up ? Math.PI / 2 : -Math.PI / 2; }

  kill(a, why) {
    if (a.dead) return; a.dead = 1; this.stats.lost++;
    if (a.carry && a.carry.k === 'brood') { const b = this.brood.find((q) => q.id === a.carry.id); if (b) { b.by = 0; } }
    this.emit('death', { x: a.x, y: a.y, zone: a.zone, why, job: a.job });
  }
  hurt(a, d, why) { a.hp -= d; if (a.hp <= 0) this.kill(a, why); }

  // ---- stores ----
  takeFood(n, from = null) {
    const rs = from ? [from] : this.nest.rooms.filter((r) => r.kind === 'larder' && r.stock > 0).sort((a, b) => b.stock / b.cap - a.stock / a.cap);
    let got = 0;
    for (const r of rs) {
      const k = Math.min(r.stock, n - got); if (k <= 0) continue;
      const q = 1 - k / r.stock; for (let i = 0; i < 5; i++) r.mix[i] *= q;
      r.stock -= k; got += k; if (got >= n - 1e-9) break;
    }
    return got;
  }
  takeDew(n) {
    let got = Math.min(this.dewBase, n); this.dewBase -= got;
    for (const r of this.nest.rooms) if (r.kind === 'dew' && got < n) { const k = Math.min(r.stock, n - got); r.stock -= k; got += k; }
    return got;
  }
  storeFor(kind, a) {
    let best = null, bs = 1e9;
    for (const r of this.nest.rooms) {
      if (!r.done || this.roomShut(r)) continue;
      if (kind === 'food' ? r.kind !== 'larder' : kind === 'dew' ? r.kind !== 'dew' : r.kind !== 'farm') continue;
      const full = kind === 'leaf' ? (r.leaf || 0) / r.cap : r.stock / r.cap;
      if (full >= 1) continue;
      const s = full * 14 + Math.hypot(r.cx - a.x, r.cy - a.y) * .3 + r.mould * 20 + (r.cy < this.nest.waterY ? 50 : 0);
      if (s < bs) { bs = s; best = r; }
    }
    if (!best && kind === 'dew' && this.dewBase < 14) best = this.nest.rooms[0];
    return best;
  }
  space(kind) {
    if (kind === 'food') return this.foodCap - this.food;
    if (kind === 'dew') return this.dewCap - this.dew;
    let s = 0; for (const r of this.nest.rooms) if (r.kind === 'farm' && r.done) s += r.cap - (r.leaf || 0); return s;
  }
  /** Keep-out scent painted over a room empties it. */
  roomShut(r) { return this.shut && this.shut.has(r.id); }

  // ---- what the player does ----
  paintBegin(type, zone, x, y) { this.trails.begin(type, zone, x, y); this.perk(zone, x, y); }
  paintMove(x, y) { const r = this.trails.extend(x, y), s = this.trails.stroke; if (s) this.perk(s.zone, x, y); return r; }
  paintEnd() {
    const s = this.trails.end(), job = s && { [GATHER]: FORAGER, [GUARD]: SOLDIER }[s.type];
    // the smell drifts in at the door: ants with nothing to do look up at once
    if (job && s.zone === 0 && s.first && (s.first.door || s.last.door)) for (const a of this.ants) if (a.job === job && a.st === 'idle') { a.perk = 1; a.tm = Math.min(a.tm, .15 + (a.id % 5) * .12); }
    this.optT = 0; this.stats.painted++; if (s) this.emit('painted', { t: s.type, len: s.len, zone: s.zone }); this.grid = null; return s; }
  perk(zone, x, y) {
    for (const a of this.ants) if (a.zone === zone && Math.abs(a.x - x) < 4 && Math.abs(a.y - y) < 4) { a.perk = 1; if (a.st === 'idle') a.tm = Math.min(a.tm, .35); }
  }
  doorNear(x, y, zone) { return zone === 0 ? Math.hypot(x, y - this.map.doorG) < 2 : Math.abs(x) < 1.8 && Math.abs(y) < 2; }
  /** Nobody goes out: keep-out on the door, or the door is being closed. */
  get shutIn() { return this.recall || this.plug.want || this.plug.p > .5; }
  gapNear(x, y) { return this.threats.gaps.find((g) => !g.shut && Math.hypot(g.x - x, g.y - y) < 2.6); }
  togglePlug() { this.plug.want = !this.plug.want; this.plug.auto = false; this.emit('plug', { want: this.plug.want }); return this.plug.want; }
  /** Dig scent on something that needs diggers: the door ('plug' or 'open'), or a rival gap ('seal'). Null = plain soil. */
  digAt(zone, x, y) {
    const g = zone === 1 && this.gapNear(x, y);
    if (g) { if (!g.want) { g.want = true; this.emit('sealing', { x: g.x, y: g.y, id: g.id }); } return 'seal'; }
    if (this.doorNear(x, y, zone)) return this.togglePlug() ? 'plug' : 'open';
    return null;
  }
  roomCost(rx, ry) { return Math.round(4 + rx * ry * .75); }
  buildRoom(kind, cx, cy, rx, ry) {
    const c = this.roomCost(rx, ry); if (this.scent < c) return 'Not enough scent yet';
    const why = this.nest.canPlace(cx, cy, rx, ry); if (why) return why;
    this.scent -= c; const r = this.nest.planRoom(kind, cx, cy, rx, ry, this.t); this.emit('plan', { x: cx, y: cy }); return r;
  }
  buildTunnel(pts) {
    let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const c = Math.round(2 + l * .6); if (l < 1.2) return 'Too short'; if (this.scent < c) return 'Not enough scent yet';
    const s = this.nest.planTunnel(pts); if (!s) return 'Too close to the edge';
    this.scent -= c; this.emit('plan', { x: pts[0][0], y: pts[0][1] }); return s;
  }
  cancelSite(id) {
    const s = this.nest.sites.find((q) => q.id === id || (id && q.room === id)); if (!s) return;
    this.nest.sites = this.nest.sites.filter((q) => q !== s);
    if (s.room) this.nest.rooms = this.nest.rooms.filter((r) => r.id !== s.room);
  }
  setSplit(f) { const s = f.reduce((a, b) => a + b, 0) || 1; this.split = f.map((v) => Math.max(0, v / s)); }

  // ---- running ----
  update(dt) {
    this.acc += dt; let n = 0;
    while (this.acc >= STEP && n < 14) { this.step(STEP); this.acc -= STEP; n++; if (this.phase !== 'play') { this.acc = 0; break; } }
    if (n >= 14) this.acc = 0;
  }
  step(dt) {
    const day0 = this.day, night0 = this.night;
    this.t += dt; this.nest.now = this.t; this.tally();
    if (this.day !== day0) { this.stats.days = this.day; this.dailyFood(); this.wear(); this.emit('day', { day: this.day }); if (this.day === 21 || this.day === 41) this.emit('season', { s: this.season }); }
    if (this.night !== night0) this.emit(this.night ? 'dusk' : 'dawn');
    this.trails.step(dt);
    this.threats.step(dt);
    this.colony(dt);
    if (this.keepChanged) this.nestKeep();
    this.optT -= dt; if (this.optT <= 0) { this.optT = .5; this.findOptions(); this.alerts = computeAlerts(this); }
    this.reassign(dt);
    for (const a of this.ants) this.stepAnt(a, dt);
    this.elbows(dt);
    if (this.ants.some((a) => a.dead)) this.ants = this.ants.filter((a) => !a.dead);
    this.stepBrood(dt);
    if (this.queen.hp <= 0 && this.phase === 'play') { this.phase = 'lost'; this.over = 'lost'; this.emit('lost'); }
    if (this.t >= DAY * (C.DAYS - 1) + DAY * .64 && this.phase === 'play') { this.phase = 'flight'; this.over = 'flight'; this.emit('flight'); }
  }
  /** Who is doing what, counted once a step so that no ant has to look at every other ant. */
  tally() {
    const c = this.cnt, up = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    c.scout = c.fora = c.plug = 0; c.seal.clear(); c.patch.clear(); c.site.clear(); c.rally.clear(); c.crowd.clear(); c.brood.clear();
    for (const a of this.ants) {
      const st = a.st; if (a.job === FORAGER) c.fora++;
      if (st === 'idle') up(c.crowd, a.room); else if (st === 'scout') c.scout++; else if (st === 'plug') c.plug++;
      else if (st === 'seal') up(c.seal, a.gap); else if (st === 'patch') up(c.patch, a.room); else if (st === 'bite') up(c.site, a.site);
      if (a.rally) up(c.rally, a.rally);
    }
    for (const b of this.brood) if (!b.by) up(c.brood, b.room);
  }
  /** Eating, scent, mushrooms, mould, eggs. */
  colony(dt) {
    const d = dt / DAY, pop = this.ants.length; let g = 0; for (const a of this.ants) if (a.job === SOLDIER) g++;
    const eat = (pop * .25 + g * .13 + .4) * this.lv.eat * (this.skills.thrift ? .8 : 1);
    this.eatRate = eat; this.stats.eaten += this.takeFood(eat * d);
    if (this.food < .5) {
      this.starve += dt;
      if (this.starve > 14) { this.starve = 9.5; const v = this.ants.filter((a) => a.job !== PRINCESS); if (v.length > 3) this.kill(this.rng.pick(v), 'hunger'); else this.queen.hp -= 3; }
    } else this.starve = Math.max(0, this.starve - dt * 2);
    const thirst = pop * .055 + 5; this.dry = this.takeDew(thirst * d) < thirst * d * .5;
    this.scent = Math.min(this.scentMax, this.scent + (this.dry ? 42 : 84) * (this.skills.scent ? 1.15 : 1) * d);
    this.queen.hp = Math.min(this.queen.max, this.queen.hp + dt * .1);
    for (const r of this.nest.rooms) {
      if (!r.done) continue;
      if (r.kind === 'farm') {
        const k = Math.min(r.leaf || 0, r.cap * .0075 * dt * (r.cy < this.nest.waterY ? 0 : 1) * (1.25 - this.nest.warmth(r.cy) * .4));
        r.leaf = (r.leaf || 0) - k; r.stock = Math.min(r.cap, r.stock + k * .55);
      }
      if (r.kind === 'larder') {
        const f = r.stock / r.cap, w = this.nest.warmth(r.cy);
        if (this.nest.floorY(r) + .3 < this.nest.waterY) { const s = Math.min(r.stock, dt * .7); if (s > 0) this.takeFood(s, r); }
        if (this.day > 9 && f > .5 && r.stock > 20) r.over += dt * (f > .9 ? 1 : 0) + dt * Math.max(0, w - .62) * 1.6 * f; else r.over = Math.max(0, r.over - dt * 1.5);
        if (r.over > DAY * 1.1 && r.mould <= 0) { r.mould = .08; this.emit('mould', { x: r.cx, y: r.cy, id: r.id }); }
        if (r.mould > 0) {
          r.mould += dt / DAY * (f > .6 ? .45 * (.6 + w) : -.9);
          if (r.stock > 0) this.takeFood(Math.min(r.stock, r.mould * r.cap * .16 * d), r);
          if (r.mould <= 0) { r.mould = 0; r.over = 0; this.emit('mouldgone', { x: r.cx, y: r.cy }); }
          r.mould = Math.min(1, r.mould);
        }
      }
    }
    // eggs
    this.eggT -= dt;
    if (this.eggT <= 0) {
      const days = this.food / Math.max(1, eat), per = (2.6 + pop * .005 + 4.6 * Math.max(0, 1 - this.day / 11.5)) * [1, 1.1, .9][this.season] * (days < 1 ? .4 : days < 2 ? .8 : days < 4 ? 1 : 1.2); // a well fed queen lays faster
      this.eggT = DAY / per;
      if (this.food > 5 && this.brood.length < this.broodCap && pop + this.brood.length < 300) {
        const r = this.wantRoyal(); if (r) this.royalT = 34;
        const b = this.egg(r, 0, 0, this.brood.length); this.brood.push(b); this.queen.lay = 1;
      }
    }
    this.royalT -= dt; this.queen.lay = Math.max(0, this.queen.lay - dt);
  }
  royalCap() { return Math.min(12, Math.floor(this.workers / 22)); }
  wantRoyal() {
    if (this.day < 38 || this.day > 57 || this.royalT > 0) return false;
    let roy = this.princesses; for (const b of this.brood) if (b.royal) roy++;
    return this.shrooms > 5 && this.food > this.eatRate * 1.2 && roy < this.royalCap() && this.nest.rooms.some((r) => r.kind === 'nursery' && r.done);
  }
  stepBrood(dt) {
    const n = this.nest; let hatch = null;
    for (const b of this.brood) {
      if (b.by) { const a = this.ants.find((q) => q.id === b.by); if (!a || !a.carry || a.carry.id !== b.id) { b.by = 0; } else { b.x = a.x; b.y = a.y; b.moved = 1; continue; } }
      if (b.moved) { b.moved = 0; const r = n.roomAt(b.x, b.y); if (r) { b.room = r.id; b.y = Math.max(n.floorY(r) + .05, Math.min(b.y, n.floorY(r) + .3)); } }
      if (b.y < n.waterY - .35) { b.wet += dt; if (b.wet > 16) { b.dead = 1; this.stats.brood = (this.stats.brood || 0) + 1; this.emit('brooddeath', { x: b.x, y: b.y }); } continue; }
      b.wet = Math.max(0, b.wet - dt);
      const r = n.room(b.room), home = r && r.kind === 'nursery';
      let k = (home ? .75 + n.warmth(b.y) * .55 : .6) * (this.skills.warm ? 1.3 : 1) * (r && r.hole ? .4 : 1);
      if (b.stage === 1 && b.fed < b.p * (b.royal ? 4 : 2)) { b.hunger += dt; k = 0; if (b.hunger > DAY * 1.6) { b.dead = 1; this.emit('brooddeath', { x: b.x, y: b.y }); } } else b.hunger = 0;
      if (b.stage === 1 && b.rich) k *= 1.4;
      b.p += dt / DAY * k / (b.stage === 0 ? .7 : b.stage === 1 ? (b.royal ? 2 : 1) : .5);
      if (b.p >= 1) { b.p = 0; b.stage++; if (b.stage > 2) { b.dead = 1; (hatch || (hatch = [])).push(b); } }
    }
    if (hatch) for (const b of hatch) {
      const a = this.spawnAnt(b.royal ? PRINCESS : this.shortJob(), b.x, b.y + .1); a.baby = 1; if (!b.royal) this.stats.born++;
      this.emit('hatch', { x: b.x, y: b.y, royal: b.royal });
    }
    if (this.brood.some((b) => b.dead)) this.brood = this.brood.filter((b) => !b.dead);
  }
  targets() {
    const n = this.workers, t = this.split.map((f) => Math.floor(f * n + 1e-6)); let left = n - t.reduce((a, b) => a + b, 0);
    const fr = this.split.map((f, i) => [f * n - t[i], i]).sort((a, b) => b[0] - a[0]); for (let k = 0; left > 0; k++, left--) t[fr[k % 4][1]]++;
    return t;
  }
  shortJob() { const c = this.jobCounts(), t = this.targets(); let b = FORAGER, d = -1e9; for (let i = 0; i < 4; i++) { const q = this.split[i] * (this.workers + 1) - c[i]; if (q > d) { d = q; b = i; } } return b; }
  reassign(dt) {
    this.reassignT -= dt; if (this.reassignT > 0) return; this.reassignT = .12;
    const c = this.jobCounts(), t = this.targets(); let over = -1, under = -1, o = 0, u = 0;
    for (let i = 0; i < 4; i++) { if (c[i] - t[i] > o) { o = c[i] - t[i]; over = i; } if (t[i] - c[i] > u) { u = t[i] - c[i]; under = i; } }
    if (over < 0 || under < 0) return;
    let best = null, bs = 1e9;
    for (const a of this.ants) {
      if ((a.want >= 0 ? a.want : a.job) !== over || a.flip > 0) continue;
      const s = (a.want >= 0 ? -5 : 0) + (a.st === 'idle' ? 0 : 4) + (a.carry ? 6 : 0) + (a.zone === 0 ? 3 : 0) + (a.st === 'swap' ? 8 : 0);
      if (s < bs) { bs = s; best = a; }
    }
    if (best) { if (best.job === under) best.want = -1; else best.want = under; }
  }
  /** Which food can be reached by smell, and how many ants each trail calls for. */
  findOptions() {
    const tr = this.trails, busy = new Map(), out = []; tr.route();
    this.recall = [...tr.nodes.values()].some((n) => n.t === KEEP && ((n.z === 0 && Math.hypot(n.x, n.y - this.map.doorG) < 2.4) || (n.z === 1 && Math.abs(n.x) < 1.6 && Math.abs(n.y) < 2)));
    for (const a of this.ants) if (a.src && a.job === FORAGER && a.st !== 'idle') busy.set(a.src, (busy.get(a.src) || 0) + 1);
    const days = this.food / Math.max(1, this.eatRate || 1), G = [], M = [];
    for (const n of tr.nodes.values()) if (n.z === 0 && n.d < 1e8) { if (n.t === GATHER) G.push(n); else if (n.t === MILD && n.s >= FAINT) M.push(n); }
    const comp = new Map();
    for (const s of this.sources) {
      if (s.amt <= 0) continue;
      const end = (N) => { let best = null, bd = 1e9; for (const n of N) { const d = Math.hypot(n.x - s.x, n.y - s.y) - s.r; if (d < 2.1 && d * 3 + n.d * .4 < bd) { bd = d * 3 + n.d * .4; best = n; } } return best; };
      const queen = end(G), mild = queen && queen.m >= FAINT ? null : end(M); if (!queen && !mild) continue; // where the player painted, the mild scent does not count
      const room = this.space(s.store), store = s.store;
      const need = room <= .5 ? 0 : store === 'food' ? (days < 1.5 ? 2.4 : 1.25) : store === 'dew' ? (this.dew < 8 ? 2.2 : .9) : .55;
      for (const n of [queen, mild]) if (n) {
        const wants = Math.min(s.amt, Math.round(n === mild ? 2 + n.m * 8 : 3 + n.m * 15), store === 'food' ? 99 : store === 'dew' ? Math.ceil(room) : Math.min(8, Math.ceil(room)));
        out.push({ src: s.id, s, node: n.id, m: n.m, d: n.d, need, wants, busy: busy.get(s.id) || 0, full: room <= .5, mild: n === mild });
      }
    }
    // yellow strokes inside the nest move food from the larder they start in to the one they end in
    this.hauls = [];
    for (const c of tr.components(GATHER)) {
      if (c[0].z !== 1) continue;
      tr.painted(c); let from = null, to = null; const last = c[c.length - 1].k;
      const ends = (l) => { from = to = null; for (const n of l) { const r = this.nest.roomAt(n.x, n.y); if (r && r.kind === 'larder' && r.done) { if (!from) from = r; else if (r !== from) to = r; } } return to; };
      if (!last || !ends(c.filter((n) => n.k === last))) ends(c); // painting back over an old stroke turns it round
      if (from && to) this.hauls.push([from.id, to.id]);
    }
    this.popN = this.workers; this.options = out; this.describe(out, comp);
  }
  /** The trail that leads to a piece of food: the painted one while it still smells, else the mild one. */
  optionTo(src) { let o = null; for (const q of this.options) if (q.src === src && (!o || o.m < FAINT)) o = q; return o; }
  painted(src) { return this.options.some((q) => q.src === src && !q.mild && q.m >= FAINT); }
  /** One short label per trail that says why ants do or do not use it. */
  describe(opts) {
    const tips = [], tr = this.trails, free = this.ants.filter((a) => a.job === FORAGER && a.st === 'idle').length, F = this.jobCounts();
    for (const c of tr.components(GATHER)) {
      if (c[0].z === 1) { if (c.length > 2) tips.push(this.haulTip(c)); continue; }
      let tip = null; const rooted = c.some((n) => n.door);
      for (const n of c) if (!tip || (rooted ? (n.d < 1e8 ? n.d : -1) > (tip.d < 1e8 ? tip.d : -1) : n.id > tip.id)) tip = n;
      const ids = new Set(c.map((n) => n.id)), mine = opts.filter((o) => !o.mild && ids.has(o.node));
      if (tr.stroke && tr.stroke.last && ids.has(tr.stroke.last.id)) continue; // still being painted
      let msg = '', ok = false, busy = 0;
      
      for (const o of mine) busy += o.busy;
      const near = this.sources.some((s) => s.amt > 0 && c.some((n) => Math.hypot(n.x - s.x, n.y - s.y) < s.r + 2.1));
      if (c.length < 3) continue;
      if (!rooted) msg = 'Not joined to the nest';
      else if (this.recall) msg = 'Everyone is called in';
      else if (this.plug.want || this.plug.p > .5) msg = 'The door is plugged';
      else if (!mine.length) msg = near ? 'Trail is broken' : 'Nothing here to gather';
      else if (mine.every((o) => o.m < FAINT)) msg = 'Too faint';
      else if (mine.every((o) => o.full)) msg = { food: 'Larder is full', dew: 'Dew store is full', leaf: this.nest.rooms.some((r) => r.kind === 'farm' && r.done) ? 'Mushroom farm is full' : 'Needs a mushroom farm' }[mine[0].s.store];
      else if (!busy) msg = F[FORAGER] === 0 ? 'No foragers' : free ? '' : 'No free foragers';
      else ok = true;
      tips.push({ id: c[0].id, t: GATHER, zone: 0, x: tip.x, y: tip.y, msg, ok, n: busy });
    }
    for (const r of tr.rallies) {
      const n = tr.nodes.get(r.id); if (!n) continue;
      const k = this.ants.filter((a) => a.job === SOLDIER && a.rally === r.id).length;
      let msg = ''; if (n.z === 0 && n.d > 1e8) msg = 'Not joined to the nest'; else if (n.m < FAINT && n.z === 0) msg = 'Too faint';
      else if (n.z === 0 && this.shutIn && !k) msg = this.recall ? 'Everyone is called in' : 'The door is plugged'; else if (!k) msg = !F[SOLDIER] ? 'No guards yet' : this.ants.some((a) => a.job === SOLDIER && !a.rally) ? '' : 'No free guards';
      tips.push({ id: 'g' + r.id, t: GUARD, zone: n.z, x: n.x, y: n.y, msg, ok: k > 0, n: k });
    }
    this.tips = tips;
  }
  haulTip(c) {
    const end = this.trails.painted(c)[c.length - 1], at = c.map((n) => this.nest.roomAt(n.x, n.y)).filter((r) => r && r.kind === 'larder' && r.done);
    const h = this.hauls.find(([f, t]) => at.some((r) => r.id === f) && at.some((r) => r.id === t)), T = h && this.nest.room(h[1]), F = h && this.nest.room(h[0]);
    const n = h ? this.ants.filter((a) => a.st === 'haul' && a.from === h[0] && a.to === h[1]).length : 0;
    const msg = !h ? 'Join two larders to move food' : T.stock >= T.cap - 1 ? 'That larder is full' : F.stock <= 2 ? 'Nothing left to move' : n || this.ants.some((q) => q.job === FORAGER && q.st === 'idle') ? '' : 'No free foragers';
    return { id: 'h' + c[0].id, t: GATHER, zone: 1, x: end.x, y: end.y, msg, ok: !msg, n };
  }
  nestKeep() {
    this.keepChanged = false; this.grid = null; const n = this.nest; n.extra.fill(0); this.shut = new Set();
    for (const k of this.trails.nodes.values()) if (k.t === KEEP && k.z === 1) {
      const r = n.roomAt(k.x, k.y); if (r && r.kind !== 'queen') this.shut.add(r.id);
      for (let y = k.y - 1.2; y <= k.y + 1.2; y += .5) for (let x = k.x - 1.2; x <= k.x + 1.2; x += .5) { const c = n.cellAt(x, y); if (c >= 0) n.extra[c] = 250; }
    }
    n.costVer++;
  }
  assignSlots() {
    // brood lie in rows along the floor of their room
    for (const r of this.nest.rooms) r.slots = 0;
  }

  // ---- one ant ----
  stepAnt(a, dt) {
    a.cd -= dt; a.perk = Math.max(0, a.perk - dt); a.age += dt; if (a.face) a.face = Math.max(0, a.face - dt);
    if (a.flip > 0) { a.flip -= dt; a.v = 0; if (a.flip <= 0) { a.flip = 0; a.st = a.job === SOLDIER && a.rally ? 'hold' : 'home'; a.path = null; } return; }
    if (a.hp < (a.job === SOLDIER ? 6 : 2)) a.hp += dt * .04;
    const wy = this.nest.waterY;
    if (a.zone === 1 && a.y < wy) {
      a.wet = Math.min(1, a.wet + dt); if (a.st === 'idle' && a.tm > .5) a.tm = .5;
      if (a.v === 0 && this.nest.isOpen(a.x, a.y + .5)) a.y = Math.min(wy, a.y + dt * 2.2); // ants bob up, they never drown
    } else { if (a.wet > 0 && a.y - wy < .3 && a.v === 0 && a.st === 'idle') a.y = Math.max(wy, a.y - dt); else a.wet = Math.max(0, a.wet - dt * .5); }
    if (a.want >= 0 && a.st !== 'swap' && !(a.carry && a.carry.k !== 'grain')) {
      // a new hat is put on indoors, away from the doorway
      if (a.zone === 0) { if (a.st !== 'home') { a.st = 'home'; a.path = null; a.back = 0; a.src = 0; a.rally = 0; a.carry = null; } }
      else if (Math.abs(a.x) > 1.6 || Math.abs(a.y) > 2.5 || a.at) { a.st = 'swap'; a.tm = 2.4; a.carry = null; a.src = 0; a.rally = 0; a.path = null; a.room = 0; }
      else if (a.st !== 'idle') { a.st = 'idle'; a.room = 0; a.at = 0; }
    }
    if (a.st === 'swap') {
      a.v = 0; a.stuck = 0; a.tm -= dt;
      if (a.tm <= 0) { if (a.want >= 0) a.job = a.want; a.want = -1; a.hp = a.job === SOLDIER ? 6 : Math.min(a.hp, 2); a.st = 'idle'; a.tm = .2; this.emit('hat', { x: a.x, y: a.y, zone: a.zone, job: a.job }); }
      return;
    }
    if (a.job === FORAGER) foragerThink(this, a, dt);
    else if (a.job === SOLDIER) guardThink(this, a, dt);
    else if (a.job === DIGGER) diggerThink(this, a, dt);
    else if (a.job === NURSE) nurseThink(this, a, dt);
    else princessThink(this, a, dt);
    this.watch(a, dt);
  }
  /** Two ants in one spot shuffle apart: walkers step aside or hang back, idlers shift along. Neighbours come from a grid of one-unit squares. */
  elbows(dt) {
    const G = this._el || (this._el = { at: new Int32Array(160 * 80 * 2), no: new Uint32Array(160 * 80 * 2), nx: new Int32Array(1024), c: new Float64Array(1024), s: new Float64Array(1024), n: 0 }), up = this.map.up, t = ++G.n, A = this.ants, N = Math.min(1024, A.length);
    const col = (a) => Math.floor(a.x + 40), row = (a) => Math.min(79, Math.floor(Math.abs(a.y)));
    for (let i = 0; i < N; i++) { const a = A[i]; if (a.flip > 0 || a.dead || a.st === 'fight' || a.st === 'plug' || a.st === 'pick') continue; const k = col(a) + row(a) * 160 + a.zone * 12800; if (!(k >= 0 && k < 25600)) continue; G.nx[i] = G.no[k] === t ? G.at[k] : -1; G.no[k] = t; G.at[k] = i; if (a.v > 0) { G.c[i] = Math.cos(a.h); G.s[i] = Math.sin(a.h); } }
    for (let i = 0; i < N; i++) {
      const a = A[i]; if (a.flip > 0 || a.dead || a.st === 'fight' || a.st === 'plug' || a.st === 'pick') continue;
      const X = a.x + 40, Y = Math.abs(a.y), m0 = a.v > 0 ? .9 : .45, c = G.c[i], s = G.s[i]; let ux = 0, uy = 0, slow = 0, hit = 0;
      const u0 = Math.max(0, Math.floor(X - m0)), u1 = Math.min(159, Math.floor(X + m0)), v0 = Math.max(0, Math.floor(Y - m0)), v1 = Math.min(79, Math.floor(Y + m0)); // only the squares within reach
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        const k = u + v * 160 + a.zone * 12800; if (G.no[k] !== t) continue;
        for (let q = G.at[k]; q >= 0; q = G.nx[q]) {
          const b = A[q]; if (b === a) continue; const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy; if (d2 > .8) continue;
          if (a.v > 0) { // walkers step aside, and the one behind in the same stream hangs back a little
            const f = -(dx * c + dy * s), g = dy * c - dx * s, same = b.v > 0 && G.c[q] * c + G.s[q] * s > .5;
            if (same && f > .05 && Math.abs(g) < .3) slow = Math.max(slow, .9 - f);
            if (Math.abs(g) < .4 && d2 < .5) { const w = (g || (a.id & 1) - .5) > 0 ? .8 : -.8; ux -= s * w; uy += c * w; hit++; }
          } else if (b.v === 0 && d2 < .2) { ux += Math.abs(dx) > .01 ? Math.sign(dx) : a.id & 1 ? 1 : -1; hit++; }
        }
      }
      if (!hit && !slow) continue;
      const m = Math.hypot(ux, uy), w = m > 1 ? 1.3 / m : 1.3, back = Math.min(.45, slow * .7) * a.v; ux = ux * w - (back && c * back); uy = uy * w - (back && s * back);
      const nx = a.x + ux * dt, ny = a.y + uy * dt, l = Math.hypot(ux, uy) || 1;
      if (a.zone === 0) { a.x = nx; a.y = Math.max(.2, ny); } else if (this.nest.isOpen(nx + ux / l * .3, ny + uy / l * .3) && this.nest.walk(nx, ny)) { a.x = nx; a.y = ny; }
    }
  }
  /** Safety net: someone who walks without getting anywhere starts her job over. Counted, and the tests want it near zero. */
  watch(a, dt) {
    if (a.v <= 0 || a.st === 'lost' || a.st === 'fight' || a.st === 'swap') { a.stuck = 0; return; }
    if (!a.stuck || a.sst !== a.st) { a.ox = a.x; a.oy = a.y; a.sst = a.st; a.stuck = 0; }
    a.stuck += dt; if (Math.abs(a.x - a.ox) + Math.abs(a.y - a.oy) > .9) { a.stuck = 0; return; } // she is getting somewhere
    if (a.stuck < 3) return;
    this.stats.unstuck = (this.stats.unstuck || 0) + 1; this.lastStuck = { t: this.t, id: a.id, st: a.st, job: a.job, zone: a.zone, x: a.x, y: a.y, tx: a.tx, ty: a.ty };
    a.path = null; a.back = 0; a.lane = 0; a.room = 0; a.at = 0; a.st = a.zone === 0 ? 'home' : a.carry && a.job === FORAGER ? 'in' : 'idle';
    a.stuck = 0;
  }
  /** Potter about in a room until something needs doing. */
  loiter(a, dt, kinds) {
    const n = this.nest;
    if (a.zone === 0) { if (this.goHome(a, dt)) { a.room = 0; } return; }
    if (a.wet > .2 && a.id % 5 < 2) { a.v = 0; return; } // some just ride it out on a leaf
    let r = a.room ? n.room(a.room) : null;
    const bad = (q) => !q || !q.done || this.roomShut(q) || n.floorY(q) < n.waterY;
    if (bad(r) || a.newRoom) {
      a.newRoom = 0;
      const c = n.rooms.filter((q) => kinds.includes(q.kind) && !bad(q)), all = c.length ? c : n.rooms.filter((q) => !bad(q));
      // of two rooms, the one with more elbow room
      const fill = (q) => (this.cnt.crowd.get(q.id) || 0) / (q.rx * q.ry); r = null;
      for (let k = 0; k < 2 && all.length; k++) { const q = all[Math.floor(this.rng.next() * all.length)]; if (!r || fill(q) < fill(r)) r = q; }
      r = r || n.rooms[0];
      a.room = r.id; this.spot(a, r, true);
    }
    if (!a.at) {
      const q = this.walkNest(a, n.roomField(r, this.t), a.tx, a.ty, dt);
      if (q) { a.at = 1; a.tm2 = this.rng.range(1.5, 6); if (q < 0) { a.at = 0; a.room = 0; } }
    } else { a.v = 0; a.tm2 -= dt; if (a.tm2 <= 0) { if (this.rng.chance(.25)) a.newRoom = 1; else this.spot(a, r, true); } }
  }
  /** Choose where to stand in a room: the emptiest of a few places on the floor. */
  /** Pick a free place in a room. `wall`: when the floor is full, those with nothing to do sit on the back wall above it. */
  spot(a, r, wall = false) {
    const y = this.nest.floorY(r), full = wall && (this.cnt.crowd.get(r.id) || 0) > r.rx * 2.4; let bd = -1; a.at = 0;
    for (let k = 0; k < (full ? 7 : 4); k++) {
      const x = r.cx + this.rng.range(-.8, .8) * r.rx, up = full && k > 1 ? this.rng.range(.95, r.ry * 1.45) : this.rng.range(0, .3); let d = 9;
      if (up > .5 && !inRoom(r, x, y + up + .35, .9)) continue;
      for (const q of this.ants) if (q !== a && q.room === r.id && q.zone === 1) d = Math.min(d, Math.max(Math.abs(q.tx - x), Math.abs(q.ty - y - up) * (up > .5 || q.ty - y > .5 ? 1.2 : 0)));
      if (d > bd) { bd = d; a.tx = x; a.ty = y + up; }
    }
  }
  thought(a) {
    const it = a.carry;
    if (a.flip > 0) return 'On her back. A little help?';
    if (a.st === 'swap') return 'Changing hats';
    if (a.wet > .3) return 'Bobbing about on a leaf';
    if (a.job === PRINCESS) return 'Waiting for the last warm evening';
    if (it) return { food: 'Hauling food home', dew: 'Carrying dew home', leaf: 'Taking leaf to the mushrooms', grain: `Taking ${this.map.id === 'house' ? 'crumbled wall' : this.map.id === 'oak' ? 'wood chips' : this.map.stuff} outside`, brood: 'Moving one of the young', feed: 'Bringing dinner to a grub' }[it.k] || 'Busy';
    if (a.job === FORAGER) return { out: a.mild ? 'Off to follow a mild scent' : 'Off to follow the yellow trail', trail: a.mild ? 'Following a mild scent' : 'Following her nose', reach: 'Nearly there', pick: 'Breaking off a piece', lost: 'The trail got too faint', scout: 'Searching for something to eat', home: 'Going home' }[a.st] || 'Waiting for a good trail';
    if (a.job === SOLDIER) return { out: 'Answering the pink trail', trail: 'Answering the pink trail', hold: 'Holding this spot', fight: 'Fighting', home: 'Going home' }[a.st] || 'Waiting for a pink trail';
    if (a.job === DIGGER) return { bite: 'Digging', plug: 'Working on the door', seal: 'Sealing the gap', patch: 'Patching a hole' }[a.st] || 'Waiting for something to dig';
    return { egg: 'Fetching an egg', fetch: 'Fetching food for the young', tend: 'Tending the mushrooms' }[a.st] || 'Keeping the young company';
  }

  // ---- saving ----
  /** Throw away and redo everything that is derived, so the live game and a loaded one continue the same. */
  settle() {
    this.grid = null; this.nest.now = this.t; this.nest.settle(); this.trails.stroke = null; this.nestKeep(); this.trails.route(); this.tally(); this.findOptions(); this.alerts = computeAlerts(this);
  }
  /** `text` gives the finished JSON, which saves copying everything twice. */
  save(text) {
    this.settle();
    const o = { v: 2, map: this.map.id, seed: this.seed, rng: this.rng.s, level: this.level };
    for (const k of KEPT) if (this[k] !== undefined) o[k] = this[k];
    o.nest = this.nest.save(); o.trails = this.trails.save(); o.threats = this.threats.save();
    return text ? JSON.stringify(o) : JSON.parse(JSON.stringify(o));
  }
  static load(o) {
    o = JSON.parse(JSON.stringify(o));
    const s = new Sim({ map: o.map, seed: o.seed, level: o.level, blank: true, year: o.year });
    for (const k of KEPT) if (o[k] !== undefined) s[k] = o[k];
    s.nest.now = s.t; s.nest.load(o.nest); s.trails.load(o.trails); s.threats.load(o.threats); s.settle(); s.rng.s = o.rng;
    return s;
  }
  /** After winter: the same nest wakes up smaller for another year. */
  nextYear(awake) {
    const w = this.ants.filter((a) => a.job !== PRINCESS), slept = w.length; this.ants = w.slice(0, Math.max(6, awake));
    for (const a of this.ants) { a.zone = 1; a.st = 'idle'; a.path = null; a.carry = null; const q = this.nest.rooms[0]; a.x = q.cx + this.rng.range(-3, 3); a.y = this.nest.floorY(q); a.room = 0; a.flip = 0; }
    this.year++; this.t = DAY * .08; this.phase = 'play'; this.over = null; this.sources = this.sources.filter((s) => s.keep); this.brood = [];
    this.trails = new Trails(this); this.wx = { t: 'dry', left: 0, k: 1 }; this.picnic = false; this.nest.setWater(0); this.plug = { want: false, p: 0 };
    this.threats = new Threats(this); this.threats.schedule(); if (this.map.winter) this.takeFood(slept * WINTER_NEED * (this.skills.thrift ? .8 : 1)); this.scent = this.scentMax; this.queen.hp = this.queen.max; this.stats.brood = 0;
    // the clock starts again, so nothing may still wait for a time in the old year
    this.drops = []; for (const q of this.nest.sites) for (const b of q.bites) b[3] = 0;
    this.dailyFood(true); this.optT = 0; this.keepChanged = true; this.nest.now = this.t; this.nest.settle();
  }
}
