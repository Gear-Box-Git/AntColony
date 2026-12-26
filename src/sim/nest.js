// The nest: a fine grid of dug soil, rooms, dig sites, walking fields and flood water.
import { NW, NH, CELL, CW, CH, CCELL, WX, DEPTH, ROOM } from './constants.js';

const INF = 65535;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
const COST = [10, 10, 10, 10, 14, 14, 14, 14];

export class Nest {
  constructor(map) {
    this.map = map;
    this.y0 = map.up ? 0 : -DEPTH;
    this.D = new Uint8Array(NW * NH);      // 1 = dug
    this.T = new Uint8Array(NW * NH);      // 1..3 = rival tunnel tint
    this.hard = new Uint8Array(NW * NH);
    this.open = new Uint8Array(CW * CH);
    this.extra = new Uint16Array(CW * CH); // added walking cost (keep-out, water)
    this.navVer = 1; this.gridVer = 1; this.costVer = 1;
    this.fields = new Map();
    this.rooms = []; this.sites = []; this.nextId = 1;
    this.dirty = null; this.area = 0;
    this.now = 0;                          // sim time, used to limit how often fields are redone
    this.water = 0; this.waterY = -1e9; this.rows = null;
    for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) {
      if (!map.inside(this.fx(i), this.fy(j))) this.hard[j * NW + i] = 1;
    }
  }
  fx(i) { return (i + .5) * CELL - WX; }
  fy(j) { return (j + .5) * CELL + this.y0; }
  cx(i) { return (i + .5) * CCELL - WX; }
  cy(j) { return (j + .5) * CCELL + this.y0; }
  cellAt(x, y) {
    const i = Math.floor((x + WX) / CCELL), j = Math.floor((y - this.y0) / CCELL);
    return i < 0 || j < 0 || i >= CW || j >= CH ? -1 : j * CW + i;
  }
  fineAt(x, y) {
    const i = Math.floor((x + WX) / CELL), j = Math.floor((y - this.y0) / CELL);
    return i < 0 || j < 0 || i >= NW || j >= NH ? -1 : j * NW + i;
  }
  isOpen(x, y) { const c = this.fineAt(x, y); return c >= 0 && this.D[c] === 1; }
  walk(x, y) { const c = this.cellAt(x, y); return c >= 0 && this.open[c] === 1; }
  depthOf(y) { return Math.abs(y); }
  /** 1 = warm, 0 = cold. Warm is near the surface underground, and high up in a trunk. */
  warmth(y) { const d = Math.min(1, Math.abs(y) / 30); return this.map.up ? .25 + .75 * d : 1 - .92 * d; }

  mark(i0, j0, i1, j1) {
    const d = this.dirty;
    if (!d) this.dirty = [i0, j0, i1, j1];
    else { d[0] = Math.min(d[0], i0); d[1] = Math.min(d[1], j0); d[2] = Math.max(d[2], i1); d[3] = Math.max(d[3], j1); }
    this.gridVer++; this.rows = null;
  }
  /** Dig (or refill) a circle. `mask(x,y)` can limit it. Returns the number of cells changed. */
  carve(x, y, r, mask = null, fill = false, tint = 0) {
    const i0 = Math.max(0, Math.floor((x - r + WX) / CELL)), i1 = Math.min(NW - 1, Math.ceil((x + r + WX) / CELL));
    const j0 = Math.max(0, Math.floor((y - r - this.y0) / CELL)), j1 = Math.min(NH - 1, Math.ceil((y + r - this.y0) / CELL));
    let n = 0; const v = fill ? 0 : 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = this.fx(i), Y = this.fy(j), c = j * NW + i;
      if ((X - x) ** 2 + (Y - y) ** 2 > r * r || this.hard[c] || this.D[c] === v) continue;
      if (mask && !mask(X, Y)) continue;
      this.D[c] = v; this.T[c] = fill ? 0 : tint; n++;
    }
    if (n) {
      this.area += (fill ? -n : n) * CELL * CELL;
      this.mark(i0, j0, i1, j1);
      this.refreshNav(i0 >> 2, j0 >> 2, i1 >> 2, j1 >> 2);
      if (fill) for (const f of this.fields.values()) f.t = -9; // a closed way must be noticed at once
    }
    return n;
  }
  refreshNav(a, b, c, d) {
    let ch = false;
    for (let j = Math.max(0, b - 1); j <= Math.min(CH - 1, d + 1); j++) for (let i = Math.max(0, a - 1); i <= Math.min(CW - 1, c + 1); i++) {
      let n = 0;
      for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) n += this.D[(j * 4 + v) * NW + i * 4 + u];
      const o = n >= 8 ? 1 : 0, k = j * CW + i;
      if (this.open[k] !== o) { this.open[k] = o; ch = true; }
    }
    if (ch) this.navVer++;
  }
  /** Nearest walkable coarse cell to a point. `from`: only cells with a finite value in this field. */
  nearestOpen(x, y, from = null, maxR = 60) {
    const ci = Math.floor((x + WX) / CCELL), cj = Math.floor((y - this.y0) / CCELL);
    let best = -1, bd = 1e9;
    for (let r = 0; r <= maxR; r++) {
      if (best >= 0 && r * r > bd) break;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= CW || j >= CH) continue;
        const k = j * CW + i;
        if (!this.open[k] || (from && from[k] === INF)) continue;
        const d = (i - ci) ** 2 + (j - cj) ** 2;
        if (d < bd) { bd = d; best = k; }
      }
    }
    return best;
  }
  /** Forget everything that can be worked out again (after a save or a load, so both carry on alike). */
  settle() { this.fields.clear(); this.rows = null; this.setWater(this.water); }
  /** Distance field towards a set of cells. Cached until the nest changes shape. */
  field(key, seeds, now = this.now) {
    let f = this.fields.get(key);
    if (f) f.u = now;
    if (f && ((f.nav === this.navVer && f.cost === this.costVer) || now - f.t < .35)) return f.d;
    if (!f) {
      if (this.fields.size > 90) { let o = null, u = Infinity; for (const [k, q] of this.fields) if (q.u < u) { u = q.u; o = k; } this.fields.delete(o); }
      f = { d: new Uint16Array(CW * CH), u: now }; this.fields.set(key, f);
    }
    f.nav = this.navVer; f.cost = this.costVer; f.t = now;
    this.flood(f.d, typeof seeds === 'function' ? seeds() : seeds);
    return f.d;
  }
  flood(d, seeds) {
    d.fill(INF);
    const B = this._b || (this._b = Array.from({ length: 1024 }, () => []));
    let left = 0;
    for (const s of seeds) if (s >= 0) { d[s] = 0; B[0].push(s); left++; }
    let cur = 0;
    while (left > 0) {
      const b = B[cur & 1023];
      while (b.length) {
        const c = b.pop(); left--;
        if (d[c] !== cur) continue;
        const ci = c % CW, cj = (c / CW) | 0;
        for (let q = 0; q < 8; q++) {
          const i = ci + DX[q], j = cj + DY[q];
          if (i < 0 || j < 0 || i >= CW || j >= CH) continue;
          const k = j * CW + i;
          if (!this.open[k]) continue;
          if (q > 3 && (!this.open[cj * CW + i] || !this.open[j * CW + ci])) continue;
          const nd = cur + COST[q] + this.extra[k];
          if (nd < d[k] && nd < 60000) { d[k] = nd; B[nd & 1023].push(k); left++; }
        }
      }
      cur++;
      if (cur > 60000) { for (const q of B) q.length = 0; break; }
    }
  }
  doorCell() { return this.cellAt(0, this.map.up ? .3 : -.3); }
  doorField(now) { return this.field('door', () => [this.doorCell()], now); }
  roomField(r, now) { return this.field('r' + r.id, () => this.roomCells(r), now); }
  pointField(x, y, now) {
    const c = this.walk(x, y) ? this.cellAt(x, y) : this.nearestOpen(x, y, null, 12);
    return this.field('p' + c, [c], now);
  }
  /** The point itself when it is dug out, else the middle of the nearest walkable cell. */
  snap(x, y, from = null) {
    if (this.isOpen(x, y) && this.walk(x, y) && !(from && from[this.cellAt(x, y)] === INF)) return [x, y];
    const c = this.nearestOpen(x, y, from, 40); return c < 0 ? [x, y] : [this.cx(c % CW), this.cy((c / CW) | 0)];
  }
  /** Can someone walk straight from a to b without leaving the walkable cells? */
  sees(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / .22);
    for (let k = 1; k <= n; k++) if (!this.walk(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)) return false;
    return true;
  }
  roomCells(r) {
    const out = [];
    for (let y = r.cy - r.ry; y <= r.cy + r.ry; y += .25) for (let x = r.cx - r.rx; x <= r.cx + r.rx; x += .25) {
      if (!inRoom(r, x, y, .95)) continue;
      const c = this.cellAt(x, y);
      if (c >= 0 && this.open[c] && out[out.length - 1] !== c) out.push(c);
    }
    return out.length ? out : [this.nearestOpen(r.cx, r.cy)];
  }
  /**
   * Step direction from (x,y) down a field: [dx, dy, dist]. dist INF = the goal cannot be reached from here.
   * The answer never leads out of the walkable cells and always to a lower value, so nobody can circle or jam.
   */
  flow(d, x, y, out) {
    const c = this.cellAt(x, y), ci = Math.floor((x + WX) / CCELL), cj = Math.floor((y - this.y0) / CCELL);
    if (c < 0 || !this.open[c] || d[c] === INF) {
      // on the rounded edge of a room, or in soil that was opened a moment ago: step to the best cell in reach
      let n = -1, bs = 1e9;
      for (let j = Math.max(0, cj - 2); j <= Math.min(CH - 1, cj + 2); j++) for (let i = Math.max(0, ci - 2); i <= Math.min(CW - 1, ci + 2); i++) {
        const k = j * CW + i; if (!this.open[k] || d[k] === INF) continue;
        const X = this.cx(i), Y = this.cy(j), q = Math.hypot(X - x, Y - y) * 1.4 + d[k] * .05 + (this.isOpen((X + x) / 2, (Y + y) / 2) ? 0 : 1);
        if (q < bs) { bs = q; n = k; }
      }
      if (n < 0) { out[0] = 0; out[1] = 0; out[2] = INF; return out; }
      out[0] = this.cx(n % CW) - x; out[1] = this.cy((n / CW) | 0) - y; out[2] = Math.min(INF - 1, d[n] <= 10 ? 0 : d[n] + 10);
      const l = Math.hypot(out[0], out[1]) || 1; out[0] /= l; out[1] /= l; return out;
    }
    let bd = d[c], bi = ci, bj = cj, ti = ci, tj = cj;
    // look two steps down the field so paths are not blocky
    for (let s = 0; s < 2; s++) {
      let ni = bi, nj = bj, nb = bd;
      for (let q = 0; q < 8; q++) {
        const i = bi + DX[q], j = bj + DY[q];
        if (i < 0 || j < 0 || i >= CW || j >= CH) continue;
        const k = j * CW + i;
        if (!this.open[k] || d[k] >= nb) continue;
        if (q > 3 && (!this.open[bj * CW + i] || !this.open[j * CW + bi])) continue;
        nb = d[k]; ni = i; nj = j;
      }
      if (nb === bd) break;
      if (s && !this.downhill(d, c, ci, cj, ni, nj)) break;
      bd = nb; bi = ni; bj = nj; ti = ni; tj = nj;
    }
    const ax = this.cx(ti) - x, ay = this.cy(tj) - y, l = Math.hypot(ax, ay) || 1;
    out[0] = ax / l; out[1] = ay / l; out[2] = d[c]; return out;
  }
  /** Is the whole block of cells between the two walkable and closer to the goal? Then any straight line inside it is safe. */
  downhill(d, c, i0, j0, i1, j1) {
    for (let j = Math.min(j0, j1); j <= Math.max(j0, j1); j++) for (let i = Math.min(i0, i1); i <= Math.max(i0, i1); i++) { const k = j * CW + i; if (k !== c && (!this.open[k] || d[k] >= d[c])) return false; }
    return true;
  }

  // ---- rooms and digging ----
  addRoom(kind, cx, cy, rx, ry, done = false) {
    const r = { id: this.nextId++, kind, cx, cy, rx, ry, done, stock: 0, mix: [0, 0, 0, 0, 0], mould: 0, over: 0, slots: 0, dug: done ? 1 : 0, hole: 0 };
    r.cap = Math.round(rx * ry * ROOM[kind].cap);
    this.rooms.push(r);
    if (done) for (const [x, y, q] of roomBites(r)) this.carve(x, y, q, (a, b) => inRoom(r, a, b));
    return r;
  }
  tunnelNow(pts, r = .95) { for (const [x, y] of resample(pts, .4)) this.carve(x, y, r); }
  room(id) { return this.rooms.find((r) => r.id === id); }
  roomAt(x, y) { return this.rooms.find((r) => inRoom(r, x, y, 1.05)); }
  floorY(r) { return r.cy - r.ry * FLOOR + .06; }

  /** Would a room here fit? Returns a reason or null. */
  canPlace(cx, cy, rx, ry) {
    for (let a = 0; a < 6.3; a += .5) {
      if (!this.map.inside(cx + Math.cos(a) * rx * 1.02, cy + Math.sin(a) * ry)) return 'Too close to the edge';
    }
    const top = this.map.up ? cy - ry * FLOOR : -(cy + ry);
    if (top < 1.6) return this.map.up ? 'Too close to the ground' : 'Too close to the surface';
    for (const r of this.rooms) {
      const dx = (cx - r.cx) / (rx + r.rx + .5), dy = (cy - r.cy) / ((ry + r.ry) * .86 + .5);
      if (dx * dx + dy * dy < 1) return 'Too close to the ' + ROOM[r.kind].name.toLowerCase();
    }
    return null;
  }
  planRoom(kind, cx, cy, rx, ry, now = 0) {
    const r = this.addRoom(kind, cx, cy, rx, ry, false);
    const reach = this.doorField(now);
    const link = this.linkPath(r, reach);
    const bites = [];
    for (const [x, y] of resample(link, .75)) if (!inRoom(r, x, y, .8)) bites.push([x, y, .98]);
    const e = link[link.length - 1];
    const rb = roomBites(r).sort((a, b) => Math.hypot(a[0] - e[0], a[1] - e[1]) - Math.hypot(b[0] - e[0], b[1] - e[1]));
    const tn = bites.length;
    for (const b of rb) bites.push(b);
    const s = { id: this.nextId++, room: r.id, bites, tn, next: 0, done: 0, link };
    this.sites.push(s); return r;
  }
  planTunnel(pts, now = 0) {
    const reach = this.doorField(now), gap = (p) => { const [x, y] = this.snap(p[0], p[1], reach); return Math.hypot(x - p[0], y - p[1]); };
    // dig from whichever end touches the nest; if neither does, add the missing piece
    const a = gap(pts[0]), b = gap(pts[pts.length - 1]); if (b < a) pts = [...pts].reverse();
    if (Math.min(a, b) > 1.1) { const m = pts.reduce((q, p, i) => { const g = gap(p); return g < q[0] ? [g, i] : q; }, [1e9, 0]); if (m[0] > 1.1) pts = [this.snap(pts[0][0], pts[0][1], reach), ...pts]; }
    const bites = [];
    for (const [x, y] of resample(pts, .75)) if (this.map.inside(x, y) && (this.map.up ? y : -y) > .9) bites.push([x, y, .98]);
    if (!bites.length) return null;
    const s = { id: this.nextId++, room: 0, bites, tn: bites.length, next: 0, done: 0, link: pts };
    this.sites.push(s); return s;
  }
  /** A bite that touches a dug place, so somebody can stand next to it. */
  exposed(b) {
    for (let k = 0; k < 8; k++) if (this.isOpen(b[0] + Math.cos(k * .785) * 1.05, b[1] + Math.sin(k * .785) * 1.05)) return true;
    return this.isOpen(b[0], b[1]);
  }
  /** Walkable cells right beside the soil that can be dug next. */
  faceField(s, now) {
    return this.field('s' + s.id, () => {
      const reach = this.doorField(now), out = []; let near = null;
      for (const b of s.bites) {
        if (b[4]) continue; near = near || b; if (!this.exposed(b)) continue;
        const c = this.nearestOpen(b[0], b[1], reach, 4); if (c >= 0) out.push(c); if (out.length > 11) break;
      }
      return out.length || !near ? out : [this.nearestOpen(near[0], near[1], reach, 60)];
    }, now);
  }
  /** Route for the automatic tunnel: nearest dug spot (as walked from the door) to the room, round all other rooms. */
  linkPath(r, reach) {
    const others = this.rooms.filter((q) => q !== r), cand = [];
    for (let k = 0; k < reach.length; k++) {
      if (reach[k] === INF) continue;
      const x = this.cx(k % CW), y = this.cy((k / CW) | 0);
      if ((this.map.up ? y : -y) < 2) continue;
      const dx = Math.max(0, Math.abs(x - r.cx) - r.rx * .8), dy = Math.max(0, Math.abs(y - r.cy) - r.ry * .5);
      cand.push([Math.hypot(dx, dy) + reach[k] / 10 * CCELL * .12 + (Math.abs(x - r.cx) < r.rx * .5 ? 1.2 : 0), k]);
    }
    if (!cand.length) return [[0, this.map.up ? 1 : -1], [r.cx, r.cy]];
    cand.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(160, cand.length); i += 8) {
      const k = cand[i][1], c = this.curve(r, this.cx(k % CW), this.cy((k / CW) | 0));
      if (this.fits(c, others)) return c;
    }
    return this.maze(r, reach, others) || this.curve(r, this.cx(cand[0][1] % CW), this.cy((cand[0][1] / CW) | 0));
  }
  curve(r, ax, ay) {
    // come in at the side of the room, a little above the floor, with a soft bend
    const side = Math.sign(ax - r.cx) || 1;
    const over = Math.abs(ax - r.cx) < r.rx * .75;
    const ex = over ? r.cx + (ax - r.cx) * .8 : r.cx + side * r.rx * .82;
    const ey = over ? r.cy + Math.sign(ay - r.cy) * r.ry * .4 : r.cy - r.ry * .1;
    const mx = (ax + ex) / 2 + (over ? .8 : 0), my = (ay + ey) / 2 + (over ? 0 : (ay > ey ? -.5 : .5));
    const out = [];
    for (let t = 0; t <= 1.001; t += .1) {
      const u = 1 - t;
      out.push([u * u * ax + 2 * u * t * mx + t * t * ex, u * u * ay + 2 * u * t * my + t * t * ey]);
    }
    return out;
  }
  /** Does a new tunnel stay clear of the other rooms, apart from the one it starts in? */
  fits(line, others) {
    const pts = resample(line, .4), [ax, ay] = pts[0], box = (o, x, y, m) => Math.abs(x - o.cx) < o.rx + m && y - o.cy < o.ry + m && o.cy - y < o.ry * FLOOR + m;
    for (const o of others) {
      const own = box(o, ax, ay, .9); let left = !own;
      for (const [x, y] of pts) {
        const hit = box(o, x, y, own ? .3 : 1.15);
        if (!left) { if (!hit) left = true; else if (Math.hypot(x - ax, y - ay) > 2.2) return false; } else if (hit) return false;
      }
    }
    for (const [x, y] of pts) if (!this.map.inside(x, y)) return false;
    return true;
  }
  /** Fallback: the cheapest way through the soil on the coarse grid. */
  maze(r, reach, others) {
    const W = CW, n = W * CH, D = new Float32Array(n).fill(1e9), P = new Int32Array(n).fill(-1), q = [];
    const cost = (x, y) => {
      if (!this.map.inside(x, y) || (this.map.up ? y : -y) < 1.6) return 1e9;
      let c = 1; for (const o of others) { if (inRoom(o, x, y, 1.02)) return 1e9; if (Math.abs(x - o.cx) < o.rx + 1.1 && Math.abs(y - o.cy) < o.ry + 1.1) c += 5; } return c;
    };
    for (let k = 0; k < n; k++) if (reach[k] !== INF && (this.map.up ? this.cy((k / W) | 0) : -this.cy((k / W) | 0)) >= 2) { D[k] = reach[k] / 10 * .12; q.push(k); }
    let goal = -1;
    while (q.length) {
      let b = 0; for (let i = 1; i < q.length; i++) if (D[q[i]] < D[q[b]]) b = i;
      const c = q[b]; q[b] = q[q.length - 1]; q.pop(); const ci = c % W, cj = (c / W) | 0;
      if (inRoom(r, this.cx(ci), this.cy(cj), .8)) { goal = c; break; }
      for (let e = 0; e < 8; e++) {
        const i = ci + DX[e], j = cj + DY[e]; if (i < 1 || j < 1 || i >= W - 1 || j >= CH - 1) continue;
        const k = j * W + i, w = cost(this.cx(i), this.cy(j)); if (w > 1e8 || this.open[k]) continue;
        const nd = D[c] + w * COST[e] / 10; if (nd < D[k] - 1e-4) { if (D[k] > 1e8) q.push(k); D[k] = nd; P[k] = c; }
      }
    }
    if (goal < 0) return null;
    let pts = []; for (let c = goal; c >= 0; c = P[c]) pts.push([this.cx(c % W), this.cy((c / W) | 0)]);
    pts.reverse();
    for (let k = 0; k < 4; k++) pts = pts.map((p, i) => i === 0 || i === pts.length - 1 ? p : [(pts[i - 1][0] + p[0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + p[1] * 2 + pts[i + 1][1]) / 4]);
    pts.push([r.cx + (pts[pts.length - 1][0] - r.cx) * .7, r.cy + (pts[pts.length - 1][1] - r.cy) * .5]); return pts;
  }
  digBite(s, b) {
    const r = s.room ? this.room(s.room) : null;
    const inTunnel = s.bites.indexOf(b) < s.tn;
    this.carve(b[0], b[1], b[2], inTunnel || !r ? null : (x, y) => inRoom(r, x, y));
    b[4] = 1; s.done++; this.fields.delete('s' + s.id); // the face has moved
    if (r) r.dug = Math.max(0, (s.done - s.tn) / (s.bites.length - s.tn));
    if (s.done >= s.bites.length) {
      if (r) { this.carve(r.cx, r.cy, r.rx + 1, (x, y) => inRoom(r, x, y)); r.done = true; r.dug = 1; }
      this.sites = this.sites.filter((q) => q !== s);
      return true;
    }
    return false;
  }

  // ---- water ----
  rowTable() {
    if (this.rows) return this.rows;
    // only cells joined to the door can flood
    const f = this.doorField(this.now), rows = new Float32Array(NH);
    for (let j = 0; j < NH; j++) {
      let n = 0;
      for (let i = 0; i < NW; i++) if (this.D[j * NW + i] && f[(j >> 2) * CW + (i >> 2)] !== INF) n++;
      rows[j] = n * CELL * CELL;
    }
    return (this.rows = rows);
  }
  setWater(v) {
    this.water = Math.max(0, v);
    if (this.water <= .01) { this.waterY = -1e9; return; }
    const rows = this.rowTable(); let left = this.water;
    for (let j = 0; j < NH; j++) {
      if (rows[j] >= left && rows[j] > 0) { this.waterY = this.y0 + (j + left / rows[j]) * CELL; return; }
      left -= rows[j];
    }
    this.water -= left; this.waterY = this.y0 + NH * CELL - 1;
  }

  // ---- save ----
  save() {
    return { D: rle(this.D), T: rle(this.T), rooms: this.rooms, sites: this.sites, nextId: this.nextId, water: this.water, area: this.area };
  }
  load(o) {
    unrle(o.D, this.D); unrle(o.T, this.T);
    this.rooms = o.rooms; this.sites = o.sites; this.nextId = o.nextId; this.area = o.area;
    this.mark(0, 0, NW - 1, NH - 1); this.refreshNav(0, 0, CW - 1, CH - 1); this.navVer++;
    this.setWater(o.water);
  }
}

export const FLOOR = .62;
/** Room shape: a soft box with a rounded roof and a flat floor. */
export function inRoom(r, x, y, k = 1) {
  const dx = Math.abs(x - r.cx) / (r.rx * k), dy = (y - r.cy) / (r.ry * k);
  if (dx > 1 || dy > 1) return false;
  if (dy >= 0) return dx ** 2.5 + dy ** 2.2 < 1;
  const q = -dy / FLOOR;
  return dx ** 3.2 + q ** 6 < 1;
}
export function roomBites(r) {
  const out = [];
  for (let y = r.cy - r.ry * FLOOR; y <= r.cy + r.ry; y += .85) for (let x = r.cx - r.rx; x <= r.cx + r.rx; x += .95) {
    const X = x + ((Math.round((y - r.cy) / .85) & 1) ? .47 : 0);
    if (inRoom(r, X, y, 1.02)) out.push([X, y, .85]);
  }
  return out;
}
export function resample(pts, gap) {
  const out = [[pts[0][0], pts[0][1]]]; let [px, py] = pts[0], acc = 0;
  for (let i = 1; i < pts.length; i++) {
    let [x, y] = pts[i], d = Math.hypot(x - px, y - py);
    while (acc + d >= gap && d > 1e-6) {
      const t = (gap - acc) / d; px += (x - px) * t; py += (y - py) * t;
      out.push([px, py]); acc = 0; d = Math.hypot(x - px, y - py);
    }
    acc += d; px = x; py = y;
  }
  const l = pts[pts.length - 1], e = out[out.length - 1];
  if (Math.hypot(l[0] - e[0], l[1] - e[1]) > gap * .3) out.push([l[0], l[1]]);
  return out;
}
function rle(a) { const o = []; let v = a[0], n = 0; for (let i = 0; i < a.length; i++) { if (a[i] === v) n++; else { o.push(v, n); v = a[i]; n = 1; } } o.push(v, n); return o; }
function unrle(o, a) { let p = 0; for (let i = 0; i < o.length; i += 2) { a.fill(o[i], p, p + o[i + 1]); p += o[i + 1]; } }
export { INF };
