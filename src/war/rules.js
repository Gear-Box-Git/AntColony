// The rules of the long war. No drawing in here, so whole wars can be played in seconds to test them.
// All state that must survive a save is in `this.S`, which is plain JSON. Everything else is worked out again each step.
import { GATHER, GUARD, KEEP, NONE, PATCH, NP, NR, PLACES, ROOMS, EDGE, DOOR, POST, LARDER, NURSERY, QUEEN, floorOf, room, isRoom, hillOf, patchOf, roomOf, patchId, hillAt, ekey } from './places.js';
import { LEVELS } from './levels.js';
import { MILD_LAY } from '../sim/constants.js';

export { LEVELS };
export const RATE = [.75, 1];                       // scent for one unit of a line drawn by hand
export const PAINT = [7, 9, 18, 8];                 // scent for one step of a trail, one wall, one place kept shut
const FADE = [70, 55], RIVAL_SHARE = [.4, .44, .4, .38], HP = [2, 6], BITE = [.7, 2], FAINT = .06, HAUL = 2, EGG = 1.2;
const MILD = MILD_LAY.load, MILD_MOST = MILD_LAY.max, MILD_AGAIN = MILD_LAY.loadUp, MILD_WALK = MILD_LAY.walkUp, MILD_FADE = 102; // the scent foragers lay by themselves is the same as in the year
const LAWN = new Set(['lawn', 'sand']), CARPET = ['Living room', 'Playroom', 'Bedroom'].map(patchId), OUT = (p) => p < NP && !PATCH[p].house;
export const EVENT = { mower: 'mower', vac: 'vac', rain: 'rain' };
const tkey = (c, a, b, k) => `${c}:${a}>${b}:${k}`, slot = (p, c, k) => p * 8 + c * 2 + k;

/** The same line with fewer points, for walking and saving. */
function thin(l, gap = .7) { const o = [l[0]]; for (let i = 1; i < l.length - 1; i++) { const q = o[o.length - 1]; if (Math.hypot(l[i][0] - q[0], l[i][1] - q[1]) >= gap) o.push(l[i]); } if (l.length > 1) o.push(l[l.length - 1]); return o; }

export class War {
  constructor({ level = 'normal', seed = 7, skills = [] } = {}) {
    const S = this.S = {
      v: 1, t: 0, level, seed: (seed % 2147483646) + 1, skills, owner: Array(PLACES).fill(NONE), claim: {}, ants: [], id: 1, trails: {}, open: {}, dig: {}, nests: {}, keep: {}, stock: PATCH.map((p) => p.food * 3), wild: {},
      food: [70, 60, 60, 60], scent: 100, share: [...RIVAL_SHARE], prin: [1, 0, 0, 0], born: [0, 0, 0, 0], alive: [1, 1, 1, 1], next: [0, 0, 0, 0], look: [0, 0, 0, 0], aim: [0, 0, 0, 0], bot: [0, 1, 1, 1], ev: { k: 'mower', at: 95, n: 0, on: 0, told: 0 }, house: NONE, over: 0, hist: [], stats: { beaten: 0, lost: 0, queens: 0, born: 0, painted: 0 },
    };
    this.boot(); [['Back lawn', 0], ['Kitchen', 1], ['Greenhouse', 2], ['Old oak', 3]].forEach(([n, c]) => { const p = patchId(n); S.owner[p] = c; const h = this.hillFor(p); this.settleNest(h, c); for (let i = 0; i < 22; i++) this.birth(h, c, i % 5 < 2 ? 1 : 0, true); });
    this.neighbour();
    for (const [n, k, hp] of [['Sandpit', 'beetle', 46], ['Herb pots', 'beetle', 46], ['Bins', 'beetle', 60], ['Log pile', 'beetle', 46], ['Bathroom', 'beetle', 60], ['Bedroom', 'beetle', 60]]) { const p = patchId(n); S.wild[p] = { id: S.id++, k, hp, max: hp, x: PATCH[p].x, y: PATCH[p].y, h: 0, cd: 0, bite: 0, v: 0 }; }
    this.count(); this.routes();
  }
  static load(o) { const w = Object.create(War.prototype); w.S = { look: [0, 0, 0, 0], aim: [0, 0, 0, 0], ...o }; w.boot(); w.count(); w.routes(); return w; }
  boot() { this.events = []; this.home = [[], [], [], []]; this.tick = 0; this.n = new Int16Array(PLACES * 8); this.based = new Int16Array(PLACES * 8); this.at = Array.from({ length: PLACES }, () => []); this.out = {}; }
  save() { return JSON.stringify(this.S, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v)); }
  get t() { return this.S.t; }
  has(k) { return this.S.skills.includes(k); }
  rnd() { const S = this.S; S.seed = (S.seed * 16807) % 2147483647; return S.seed / 2147483647; }
  say(type, o = {}) { if (this.events.length < 400) this.events.push({ type, ...o }); }

  // ---------------------------------------------------------------- ants and ways
  /** An anthill whose ground somebody else holds gets no food and lays no eggs, and in the end its guards starve too. */
  sieged(h) { const N = this.S.nests[h], p = h % NP, o = this.S.owner[p]; return !!N && o >= 0 && o !== N.c && this.here(p, N.c, 1) < 1; }
  /** The anthills on patch p, at most two, and the number of a free spot for another (or NONE). */
  hillsOn(p) { return [p, p + NP].filter((h) => this.S.nests[h]); }
  hillFor(p) { return this.S.nests[p] ? (this.S.nests[p + NP] ? NONE : p + NP) : p; }
  hillOn(p, c) { return this.hillsOn(p).find((h) => this.S.nests[h].c === c) ?? NONE; }
  /** The back lawn starts with two anthills: yours, and a small blue one that keeps to itself for the first minutes. */
  neighbour() { const h = this.hillFor(patchId('Back lawn')); this.settleNest(h, 1); Object.assign(this.S.nests[h], { hp: 55, max: 55, siege: -300, small: 1 }); for (let i = 0; i < 8; i++) this.birth(h, 1, i < 4 ? 1 : 0, true); }
  settleNest(p, c) { this.S.nests[p] = { c, hp: 90, max: 90, x: ROOMS[QUEEN].cx + 1.2, y: floorOf(QUEEN), cd: 0, acc: 0, hat: 0, by: NONE, loot: {} }; for (let r = 0; r < NR; r++) this.S.owner[room(p, r)] = c; }
  /** Somewhere to stand. */
  spot(p) {
    const u = this.rnd(), v = this.rnd();
    if (isRoom(p)) { const r = roomOf(p), q = ROOMS[r]; return r === DOOR ? [(u - .5) * .9, -3.7 - v * 1.2] : [q.cx + (u * 2 - 1) * q.rx * .78, floorOf(r) + v * .3]; }
    const P = PATCH[p], a = u * 6.283, s = .2 + v * .2, w = P.rect ? Math.min(P.rect[2] - P.rect[0], 9) : 7.6; return [P.x + Math.cos(a) * w * s, P.y + Math.sin(a) * (P.rect ? 4.4 : 5) * s + .25];
  }
  birth(p, c, k, ready) {
    const S = this.S, at = room(p, S.owner[room(p, NURSERY)] === c ? NURSERY : QUEEN), [x, y] = this.spot(at), a = { id: S.id++, c, k, x, y, h: 0, p: at, b: at, st: 'go', w: [], hp: HP[k], cd: 0, t: 1 + this.rnd() * 3, f: 0, bite: 0, v: 0 };
    // a few stay below: guards at the post, workers with the young. The rest go up and wait for a trail.
    let n = 0; for (const o of S.ants) if (o.c === c && o.k === k && isRoom(o.b) && hillOf(o.b) === p) n++;
    a.b = n < (k ? (this.nestsOf(c).length > 1 ? 3 : 5) : 3) ? room(p, k ? POST : NURSERY) : p % NP; S.ants.push(a);
    if (ready) { a.p = a.b; [a.x, a.y] = this.spot(a.b); a.st = 'idle'; } else if (a.b === at) a.st = 'idle'; else this.walk(a, a.b);
    return a;
  }
  /** Can anybody walk from place a to its neighbour b? */
  pass(a, b) { const e = EDGE[a].get(b); if (!e || ((isRoom(a) || isRoom(b)) && !this.S.nests[hillOf(isRoom(a) ? a : b)])) return false; return !e.wall || !!this.S.open[ekey(a, b)]; }
  /** Shortest list of places from a to b. ok(p) says which places may be crossed on the way. */
  path(a, b, ok = () => true) {
    if (a === b) return [a]; const prev = new Map([[a, -1]]), q = [a];
    for (let i = 0; i < q.length; i++) for (const n of EDGE[q[i]].keys()) if (!prev.has(n) && this.pass(q[i], n) && (n === b || ok(n))) { prev.set(n, q[i]); if (n === b) { const o = [b]; let p = b; while ((p = prev.get(p)) >= 0) o.unshift(p); return o; } q.push(n); }
    return null;
  }
  /** Turn a list of places into points to walk: [x, y] or, on a border, [x, y, place entered, x there, y there]. */
  steps(a, list) {
    a.w = [];
    for (let i = 0; i < list.length - 1; i++) {
      const p = list[i], q = list[i + 1], { out, into } = this.line(a, p, q) || EDGE[p].get(q), j = (this.rnd() - .5) * (isRoom(q) ? .5 : .9); for (let k = 0; k < out.length - 1; k++) a.w.push([out[k][0] + j, out[k][1]]);
      const g = out[out.length - 1], e = into[0]; a.w.push([g[0] + j, g[1] + (isRoom(p) ? j * .5 : 0), q, e[0] + j, e[1] + (isRoom(p) ? j * .5 : 0)]); for (let k = 1; k < into.length; k++) a.w.push([into[k][0] + j, into[k][1]]);
    }
    a.w.push(this.stand(a, list[list.length - 1]));
  }
  /** The line the player drew between two places, if there is one. Ants walk it the way it was drawn, there and back. */
  line(a, p, q) {
    if (a.c) return null; const T = this.S.trails, t = T[tkey(0, p, q, a.k)], u = T[tkey(0, q, p, a.k)]; if (t?.line) return { out: t.line[0], into: t.line[1] };
    return u?.line ? { out: [...u.line[1]].reverse(), into: [...u.line[0]].reverse() } : null;
  }
  /** Where an ant waits: guards gather at the end of the player's last pink line, everybody else where they like. */
  stand(a, p) { const q = !a.c && a.k ? this.S.post?.[p] : null; return q ? [q[0] + (this.rnd() - .5) * 2, q[1] + (isRoom(p) ? 0 : (this.rnd() - .5) * 1.4)] : this.spot(p); }
  walk(a, to) { const l = this.path(a.p, to, (p) => this.S.owner[p] === a.c || isRoom(p)) || this.path(a.p, to); if (!l) { a.b = a.p; a.st = 'idle'; a.w = []; return false; } a.st = 'go'; this.steps(a, l); return true; }

  // ---------------------------------------------------------------- counting
  count() {
    const S = this.S, { n, based, at } = this; n.fill(0); based.fill(0); for (const l of at) l.length = 0; this.pop = [0, 0, 0, 0]; this.guards = [0, 0, 0, 0]; this.land = [0, 0, 0, 0];
    for (const a of S.ants) { at[a.p].push(a); n[slot(a.p, a.c, a.k)]++; based[slot(a.b, a.c, a.k)]++; this.pop[a.c]++; if (a.k) this.guards[a.c]++; }
    for (let p = 0; p < NP; p++) if (S.owner[p] >= 0) this.land[S.owner[p]]++;
  }
  here(p, c, k) { return k === undefined ? this.n[slot(p, c, 0)] + this.n[slot(p, c, 1)] : this.n[slot(p, c, k)]; }
  base(p, c, k) { return this.based[slot(p, c, k)]; }
  /** How dangerous a place is for colony c, in guards. */
  foes(p, c) { let s = 0; for (let o = 0; o < 4; o++) if (o !== c) s += this.here(p, o, 1) + this.here(p, o, 0) * .25; return s; }
  nestsOf(c) { const l = []; for (const p in this.S.nests) if (this.S.nests[p].c === c) l.push(+p); return l; }
  most(c) { return Math.round(Math.min(120, 28 + this.land[c] * 5.5) * (c && this.S.bot[c] ? LEVELS[this.S.level].most : 1)); }
  /** Foragers a patch can keep busy. */
  need(p) { return isRoom(p) ? 0 : 2 + PATCH[p].food; }
  /** Foragers wanted at p and wherever yellow trails lead from there. */
  want(p, c, seen = new Set()) { if (seen.has(p)) return 0; seen.add(p); let s = Math.max(0, this.need(p) - this.base(p, c, 0)); for (const t of this.out[p] || []) if (t.c === c && t.k === GATHER) s += this.want(t.b, c, seen); return s; }
  /** For every colony: which way is home from each patch it holds. Patches cut off from every anthill have no way. */
  routes() {
    for (let c = 0; c < 4; c++) { const m = (this.home[c] = []), q = [...new Set(this.nestsOf(c).map((h) => h % NP))]; for (const p of q) m[p] = -1; for (let i = 0; i < q.length; i++) for (const b of EDGE[q[i]].keys()) if (b < NP && m[b] === undefined && this.S.owner[b] === c && this.pass(q[i], b)) { m[b] = q[i]; q.push(b); } }
  }
  homeward(p, c) { const m = this.home[c]; if (m[p] === undefined) return null; const l = [p]; while (m[p] >= 0) l.push((p = m[p])); return l; }

  // ---------------------------------------------------------------- what a colony can do: the player and the rivals use the same calls
  /** Lay scent along a list of places. */
  paint(c, k, list, s = 1) { for (let i = 0; i < list.length - 1; i++) { const a = list[i], b = list[i + 1]; if (!this.pass(a, b)) return; delete this.S.trails[tkey(c, b, a, k)]; const q = tkey(c, a, b, k), o = this.S.trails[q]; if (o) o.s = Math.max(o.s, s); else this.S.trails[q] = { c, a, b, k, s, acc: .9, n: 0, why: '' }; if (o) o.mild = 0; } }
  erase(c, p) { let n = 0; for (const k in this.S.trails) { const t = this.S.trails[k]; if (t.c === c && (t.a === p || t.b === p)) { delete this.S.trails[k]; n++; } } const q = `${c}:${p}`; if (this.S.keep[q]) { delete this.S.keep[q]; n++; } return n; }
  shut(c, p) { this.S.keep[`${c}:${p}`] = 40; }
  kept(c, p) { return !!this.S.keep[`${c}:${p}`]; }
  digWall(c, a, b) { const e = EDGE[a].get(b), k = ekey(a, b); if (!e || !e.wall || this.S.open[k] || ((isRoom(a) || isRoom(b)) && !this.S.nests[hillOf(a)])) return false; this.S.dig[k] ||= { a, b, c, p: 0 }; return true; }
  /** A princess can land on ground of her own colony, or beside somebody else's anthill if enough of her guards are there to cover her. */
  canSettle(c, p) { const S = this.S; return !isRoom(p) && S.prin[c] > 0 && !S.wild[p] && this.hillFor(p) >= 0 && this.hillOn(p, c) < 0 && (S.owner[p] === c ? this.foes(p, c) <= this.here(p, c, 1) : this.here(p, c, 1) >= 4 && this.foes(p, c) < this.here(p, c, 1) * .7); }
  settle(c, p) { if (!this.canSettle(c, p)) return false; this.S.prin[c]--; const h = this.hillFor(p); this.settleNest(h, c); for (let i = 0; i < 6; i++) this.birth(h, c, i % 3 === 2 ? 1 : 0); this.routes(); this.say('settle', { c, p, h }); return true; }
  /** One whole stroke of the player's. Returns how many steps were paid for. */
  stroke(k, list) {
    const S = this.S; let n = 0;
    if (k === KEEP) { for (const p of list) { if (S.scent < PAINT[KEEP]) break; S.scent -= PAINT[KEEP]; this.shut(0, p); n++; } } else for (let i = 0; i < list.length - 1; i++) {
      if (S.scent < PAINT[k]) break; if (k < 2 ? !this.pass(list[i], list[i + 1]) : !this.digWall(0, list[i], list[i + 1])) { if (k < 2) break; continue; } S.scent -= PAINT[k]; if (k < 2) this.paint(0, k, [list[i], list[i + 1]]); n++;
    }
    if (n) S.stats.painted++; return n;
  }

  /**
   * A line drawn by hand: segs = [{p: place, pts: [[x, y], ...]}, ...], in the order it was drawn. Ants will walk exactly there.
   * Returns how many borders it crosses, or 0 for a line inside one place, which only stirs the ants that are there.
   */
  lay(k, segs, cost) {
    const S = this.S, n = segs.length - 1, r = (v) => Math.round(v * 100) / 100; S.scent = Math.max(0, S.scent - cost); S.stats.painted++; S.marks ||= []; S.post ||= {}; let cut = 0;
    if (n < 1) S.marks = [...S.marks.filter((m) => m.p !== segs[0].p || m.k !== k), { p: segs[0].p, k, s: 1, line: thin(segs[0].pts).map((v) => v.map(r)) }];
    const parts = segs.map(({ pts }, i) => { const l = thin(pts).map((v) => v.map(r)), m = !i ? l.length : i === n ? 0 : l.length >> 1; return [l.slice(0, m + 1), l.slice(m)]; });
    for (let i = 0; i < n; i++) { const a = segs[i].p, b = segs[i + 1].p; if (!this.pass(a, b)) break; this.paint(0, k, [a, b]); this.S.trails[tkey(0, a, b, k)].line = [i ? parts[i][1] : parts[i][0], i + 1 === n ? parts[n][1] : parts[i + 1][0]]; cut++; }
    if (k === GUARD) { const e = segs[n].pts[segs[n].pts.length - 1]; S.post[segs[n].p] = [r(e[0]), r(e[1])]; for (let i = 0; i < n; i++) delete S.post[segs[i].p]; }
    return cut;
  }
  /** Rub out what the player's scent there is within reach of (x, y) in place p. */
  rub(p, x, y, reach = 1.2) {
    const S = this.S, near = (l) => l.some((v, i) => { const w = l[i + 1] || v, dx = w[0] - v[0], dy = w[1] - v[1], t = Math.max(0, Math.min(1, ((x - v[0]) * dx + (y - v[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(v[0] + dx * t - x, v[1] + dy * t - y) < reach; }); let n = 0;
    for (const k in S.trails) { const t = S.trails[k]; if (t.c || (t.a !== p && t.b !== p)) continue; const e = EDGE[t.a].get(t.b), [A, B] = t.line || [e.out, e.into]; if (near(t.a === p ? A : B)) { delete S.trails[k]; n++; } }
    const m = (S.marks || []).filter((q) => q.p === p && near(q.line)); if (m.length) { S.marks = S.marks.filter((q) => !m.includes(q)); n += m.length; } if (S.keep[`0:${p}`]) { delete S.keep[`0:${p}`]; n++; } return n;
  }

  // ---------------------------------------------------------------- time
  step(dt) {
    const S = this.S; if (S.over) return; S.t += dt; this.tick++; this.count(); if (S.t >= (this.nextRoute || 0) || this.nextRoute > S.t + 1) { this.nextRoute = S.t + .5; this.routes(); }
    for (const k in S.keep) if ((S.keep[k] -= dt) <= 0) delete S.keep[k];
    for (let c = 0; c < 4; c++) if (S.alive[c] && S.t > (S.look[c] ||= 6 + c)) { S.look[c] = S.t + 5 + this.rnd() * 3; this.scout(c); }
    this.stepTrails(dt); for (const a of S.ants) this.stepAnt(a, dt); for (const p in S.wild) this.stepWild(S.wild[p], +p, dt); for (const p in S.nests) this.stepNest(S.nests[p], +p, dt);
    this.stepLand(dt); this.stepEvents(dt);
    for (const k in S.dig) { const d = S.dig[k]; if (this.base(d.a, d.c, 0) + this.base(d.a, d.c, 1) > 0) d.p += dt / (isRoom(d.a) ? 9 : 12) * (d.c === 0 && this.has('claws') ? 2 : d.c === 2 ? 1.5 : 1); if (d.p >= 1) { S.open[k] = 1; delete S.dig[k]; this.say('dug', { c: d.c, a: d.a, b: d.b, p: d.a }); } }
    if (S.ants.some((a) => a.dead)) S.ants = S.ants.filter((a) => !a.dead);
    S.scent = Math.min(this.has('scent') ? 130 : 100, S.scent + dt * 3.2);
    for (let c = 0; c < 4; c++) if (S.bot[c] && S.alive[c] && S.t > (S.next[c] ||= 3 + c * 1.1)) { S.next[c] = S.t + LEVELS[S.level].think * (.8 + this.rnd() * .4); this.think(c); }
    if (S.t >= S.hist.length * 10) S.hist.push([...this.land]);
    if (!S.alive[0]) S.over = -1; else if (!S.alive[1] && !S.alive[2] && !S.alive[3]) S.over = 1; if (S.over) this.say('over', { won: S.over > 0 });
  }
  stepTrails(dt) {
    const S = this.S; if (S.marks?.length) S.marks = S.marks.filter((m) => (m.s -= dt / FADE[m.k]) > FAINT);
    const out = (this.out = {}); for (const k in S.trails) { const t = S.trails[k]; (out[t.a] ||= []).push(t); } let any = false; for (const _ in out) { any = true; break; } if (!any) return;
    const idle = new Map(); for (const a of S.ants) if (a.st === 'idle' && a.p === a.b && out[a.b]) { const k = slot(a.b, a.c, a.k); if (!idle.has(k)) idle.set(k, []); idle.get(k).push(a); }
    const rain = S.ev.k === 'rain' && S.ev.on;
    // painted scent is answered first: what scouts lay only gets the foragers that are left over
    const keys = Object.keys(S.trails); for (const k of [...keys.filter((q) => !S.trails[q].mild), ...keys.filter((q) => S.trails[q].mild)]) {
      const t = S.trails[k], kind = t.k === GUARD ? 1 : 0; t.s -= dt * (rain && OUT(t.a) ? 5 : 1) * (t.c === 0 && this.has('memory') ? .65 : 1) / (t.mild ? MILD_FADE : FADE[kind]);
      if (t.s < FAINT || !this.pass(t.a, t.b)) { delete S.trails[k]; continue; }
      t.why = ''; if (this.kept(t.c, t.a)) { t.why = 'Held by Keep out'; continue; } if (!kind && this.want(t.b, t.c) <= 0) { t.why = 'Enough foragers there'; continue; }
      const pool = idle.get(slot(t.a, t.c, kind)), spare = pool ? pool.length : 0, stay = kind || this.hillOn(t.a, t.c) >= 0 ? 0 : Math.max(0, this.need(t.a) - (this.base(t.a, t.c, 0) - spare));
      if (spare <= stay) { t.why = kind ? 'No spare guards' : 'No spare foragers'; t.acc = Math.min(t.acc, .9); continue; }
      t.acc += dt * (t.mild ? t.s * .9 : .7 + 2.6 * t.s); if (t.acc < 1) continue; t.acc -= 1; const a = pool.pop();
      // the trail goes on from there: so does she, unless she is wanted where she is or something is in the way
      const way = [t.a, t.b]; let to = t.b; for (let u; (u = (out[to] || []).find((q) => q.c === t.c && q.k === t.k && !q.mild === !t.mild && !way.includes(q.b) && this.pass(to, q.b))) && !this.foes(to, t.c) && !S.wild[to] && !this.kept(t.c, to) && (kind || (this.base(to, t.c, 0) >= this.need(to) && this.want(u.b, t.c) > 0));) way.push((to = u.b));
      this.based[slot(t.a, a.c, a.k)]--; this.based[slot(to, a.c, a.k)]++; a.b = to; a.st = 'go'; this.steps(a, way); t.n++; t.last = S.t; if (!t.c) this.say('answer', { p: t.a, x: a.x, y: a.y });
    }
  }
  /** Foragers with nothing to do go and look for food, one at a time, and leave a mild trail behind them for others to follow. */
  scout(c) {
    const S = this.S, homes = this.nestsOf(c).map((h) => h % NP).filter((p) => S.owner[p] === c && this.base(p, c, 0) > this.need(p) + 2 && !this.kept(c, p)); if (!homes.length) return false;
    const from = homes[(this.rnd() * homes.length) | 0], a = this.at[from].find((x) => x.c === c && !x.k && x.b === from && x.st === 'idle' && !x.dead); if (!a) return false;
    const seen = new Map([[from, [from]]]), q = [from]; let best = null, bv = 0;
    for (let i = 0; i < q.length; i++) { const l = seen.get(q[i]); if (l.length > 4) break; for (const n of EDGE[q[i]].keys()) { if (n >= NP || seen.has(n) || !this.pass(q[i], n) || S.wild[n] || this.foes(n, c) > 0) continue; const w = [...l, n]; seen.set(n, w); const free = S.owner[n] < 0; if (S.owner[n] === c) q.push(n); else if (!free) continue; if (this.base(n, c, 0) >= this.need(n)) continue; const v = (PATCH[n].food + 2 + (free ? 2 : 0)) / w.length * (.5 + this.rnd()); if (v > bv) { bv = v; best = w; } } }
    if (!best) return false; for (let i = 0; i < best.length - 1; i++) { const k = tkey(c, best[i], best[i + 1], GATHER), o = S.trails[k]; if (!o) S.trails[k] = { c, a: best[i], b: best[i + 1], k: GATHER, s: MILD, acc: 0, n: 0, why: '', mild: 1 }; else if (o.mild) o.s = Math.min(MILD_MOST, o.s + MILD_AGAIN); }
    a.b = best[best.length - 1]; a.st = 'go'; this.steps(a, best); if (!c) this.say('scout', { p: from, x: a.x, y: a.y }); return true;
  }
  hurt(a, d) { const S = this.S; a.hp -= d * (this.kept(a.c, a.p) ? .6 : S.owner[a.p] === a.c ? .85 : 1); a.hit = S.t; if (a.hp <= 0 && !a.dead) { a.dead = 1; this.say('death', { c: a.c, p: a.p, x: a.x, y: a.y }); if (a.c) S.stats.beaten++; else S.stats.lost++; } }
  stepAnt(a, dt) {
    const S = this.S; if (a.dead) return; a.cd -= dt; if (a.bite > 0) a.bite -= dt; const all = this.at[a.p], wild = S.wild[a.p], nest = isRoom(a.p) && roomOf(a.p) === QUEEN ? S.nests[hillOf(a.p)] : null, wet = S.ev.k === 'rain' && S.ev.on && OUT(a.p);
    let v = (a.k ? 2.9 : 3.5) * (a.f ? .85 : 1) * (wet ? .65 : 1) * (a.c === 0 && this.has('feet') ? 1.15 : 1) * dt; a.v = 0;
    if (this.here(a.p, a.c) < all.length || wild || (nest && nest.c !== a.c)) {
      let near = null, d = a.k ? (a.st === 'idle' || isRoom(a.p) ? 12 : 3.2) : 1, r = .85, px = 0; for (const o of all) { if (o.dead || o === a) continue; const q = Math.hypot(o.x - a.x, o.y - a.y); if (o.c !== a.c) { if (q < d) { d = q; near = o; } } else if (q < .55 && a.k) px += (a.x - o.x || (a.id > o.id ? .1 : -.1)) > 0 ? 1 : -1; }
      let kind = 0; if (!near && wild) { const q = Math.hypot(wild.x - a.x, wild.y - a.y); if (q < (a.k ? 12 : 1.6)) { near = wild; d = q; r = 1.7; kind = 1; } } if (!near && nest && nest.c !== a.c) { near = nest; d = Math.hypot(nest.x - a.x, nest.y - a.y); r = 1.9; kind = 2; }
      if (near) {
        if (d < r) {
          a.h = Math.atan2(near.y - a.y, near.x - a.x); if (px) a.x += Math.sign(px) * dt * .5;
          if (a.cd <= 0) { a.cd = .65 + this.rnd() * .2; a.bite = .3; const bite = BITE[a.k] * (a.k && a.c === 0 && this.has('jaws') ? 1.35 : 1); if (kind) { near.hp -= bite; near.by = a.c; near.hit = S.t; } else this.hurt(near, bite); this.say('clash', { p: a.p, x: a.x, y: a.y }); }
          if (a.k || a.st === 'idle') return;
        } else if (a.k) { const q = Math.min(1, v / d); a.h = Math.atan2(near.y - a.y, near.x - a.x); a.x += (near.x - a.x) * q; a.y += (near.y - a.y) * q; a.v = v / dt; return; }
      }
    }
    if (!a.w.length) return this.rest(a, dt);
    const w = a.w[0], dx = w[0] - a.x, dy = w[1] - a.y, d = Math.hypot(dx, dy); if (a.st === 'idle') v *= .4; a.v = v / dt; if (d > .01) a.h = Math.atan2(dy, dx);
    if (d > v) { a.x += dx / d * v; a.y += dy / d * v; return; }
    a.x = w[0]; a.y = w[1]; a.w.shift(); if (w[2] === undefined) return;
    if (!this.pass(a.p, w[2])) { a.w = []; a.b = a.p; a.st = 'idle'; a.f = 0; return; }
    if (a.f) { const t = S.trails[tkey(a.c, w[2], a.p, GATHER)]; if (t) t.s = Math.min(Math.max(t.s, t.mild ? MILD_MOST : 1), t.s + (t.mild ? MILD_AGAIN : .035)); } else if (!a.k) { const t = S.trails[tkey(a.c, a.p, w[2], GATHER)]; if (t && t.mild) t.s = Math.max(t.s, Math.min(MILD_MOST, t.s + MILD_WALK)); } a.p = w[2]; a.x = w[3]; a.y = w[4];
  }
  /** Arrived, or standing about: decide what is next. */
  rest(a, dt) {
    const S = this.S;
    if (a.st === 'go') { a.st = 'idle'; if (a.p !== a.b) this.walk(a, a.b); return; }
    if (a.st === 'haul') { S.food[a.c] += HAUL; a.f = 0; this.say('store', { c: a.c, p: a.p, x: a.x, y: a.y, k: 'food' }); if (!isRoom(a.b) && S.owner[a.b] !== a.c && this.hillOn(a.b, a.c) < 0) a.b = patchOf(a.p); this.walk(a, a.b); return; }
    if (a.p !== a.b) { this.walk(a, a.b); return; } if ((a.t -= dt) > 0) return; a.t = 1 + this.rnd() * 2.6;
    if (!a.k && a.b < NP && (S.owner[a.b] === a.c || this.hillOn(a.b, a.c) >= 0) && S.stock[a.b] >= HAUL && !this.kept(a.c, a.p)) { const l = this.homeward(a.b, a.c); if (l) { const g = this.hillOn(l[l.length - 1], a.c); if (g < 0) return; S.stock[a.b] -= HAUL; a.f = 1; a.st = 'haul'; this.steps(a, [...l, room(g, DOOR), room(g, LARDER)]); if (!a.c) this.say('pick', { p: a.p, x: a.x, y: a.y }); return; } }
    const m = a.c || a.k ? null : S.marks?.find((q) => q.p === a.p && q.k === a.k); if (m && this.rnd() < .75) { const j = (this.rnd() - .5) * .6; a.w = m.line.map((v) => [v[0] + j, v[1] + (isRoom(a.p) ? 0 : j)]); if (this.rnd() < .5) a.w.reverse(); return; }
    a.w = [this.stand(a, a.p)];
  }
  stepWild(w, p, dt) {
    const S = this.S; w.cd -= dt; w.v = 0; if (w.bite > 0) w.bite -= dt; if (w.hp <= 0) { delete S.wild[p]; this.say('beaten', { p, k: w.k, c: w.by, x: w.x, y: w.y }); return; }
    let n = null, d = 12; for (const a of this.at[p]) if (!a.dead) { const q = Math.hypot(a.x - w.x, a.y - w.y); if (q < d) { d = q; n = a; } } let tx, ty, v = 0;
    if (n) { tx = n.x; ty = n.y; if (d > 1.5) v = 1.6; else if (w.cd <= 0) { w.cd = .95; w.bite = .35; this.hurt(n, 3); this.say('chomp', { p, x: w.x, y: w.y }); } } else { w.hp = Math.min(w.max, w.hp + dt * 1.5); tx = PATCH[p].x + Math.cos(S.t * .23 + p) * 1.4; ty = PATCH[p].y + Math.sin(S.t * .31 + p) * .9; if (Math.hypot(tx - w.x, ty - w.y) > .25) v = .6; }
    if (n || v) w.h = Math.atan2(ty - w.y, tx - w.x); w.x += Math.cos(w.h) * v * dt; w.y += Math.sin(w.h) * v * dt; w.v = v;
  }
  stepNest(o, p, dt) {
    const S = this.S, c = o.c, q = room(p, QUEEN), rival = c && S.bot[c]; o.cd -= dt; if (o.hp <= 0) { this.fall(p, o.by); return; }
    if (this.foes(q, c)) { if (o.cd <= 0) { let n = null, d = 2.6; for (const a of this.at[q]) if (a.c !== c && !a.dead) { const e = Math.hypot(a.x - o.x, a.y - o.y); if (e < d) { d = e; n = a; } } if (n) { o.cd = .8; this.hurt(n, 3); } } } else if (o.hp < o.max && ![DOOR, POST, LARDER, NURSERY].some((r) => this.foes(room(p, r), c) > 0)) o.hp = Math.min(o.max, o.hp + dt * 2); // she heals once her tunnels are clear
    if (this.sieged(p)) { o.siege = (o.siege || 0) + dt; if (o.siege > 45 && this.rnd() < dt * .35) { const a = S.ants.find((x) => x.c === c && isRoom(x.p) && hillOf(x.p) === p && !x.dead); if (a) { a.dead = 1; this.say('hungry', { c, p: a.p, x: a.x, y: a.y }); } } return; } o.siege = 0;
    if (S.food[c] > EGG && this.pop[c] < this.most(c)) o.acc += dt * .62 * Math.min(1, .3 + this.land[c] * .12) * (rival ? LEVELS[S.level].grow * (c === 3 ? 1.2 : 1) : 1) * (PATCH[p % NP].n === 'Compost' ? 1.5 : 1) * (S.owner[room(p, NURSERY)] === c ? 1 : .4) * (c === 0 && this.has('warm') ? 1.3 : 1);
    if (o.acc >= 1) {
      o.acc = 0; const k = this.guards[c] < S.share[c] * (this.pop[c] + 1) ? 1 : 0; S.food[c] = Math.max(0, S.food[c] - EGG * (k ? 2.5 : 1)); this.birth(p, c, k); this.pop[c]++; this.guards[c] += k; if (!c) { S.stats.born++; this.say('hatch', { p: room(p, NURSERY), x: ROOMS[NURSERY].cx, y: ROOMS[NURSERY].cy }); }
      if (++S.born[c] % 60 === 0 && S.prin[c] < 3) { S.prin[c]++; this.say('princess', { c }); }
    }
    // hats are swapped at home, a few at a time
    const diff = S.share[c] * this.pop[c] - this.guards[c]; if ((o.hat -= dt) <= 0 && Math.abs(diff) > 2) { o.hat = .7; const k = diff > 0 ? 0 : 1, a = this.at[p % NP].find((x) => x.c === c && x.k === k && x.st === 'idle' && !x.dead); if (a) { a.k = 1 - k; a.hp = HP[a.k]; this.guards[c] += k ? -1 : 1; } }
  }
  /** A queen has fallen. Her anthill is gone, and without another one so is her colony. */
  fall(h, by) {
    const S = this.S, p = h % NP, [hx, hy] = hillAt(h), c = S.nests[h].c, inside = (q) => isRoom(q) && hillOf(q) === h; delete S.nests[h]; for (let r = 0; r < NR; r++) { S.owner[room(h, r)] = NONE; delete S.claim[room(h, r)]; }
    for (const L of [S.trails, S.dig]) for (const k in L) if (inside(L[k].a) || inside(L[k].b)) delete L[k]; delete S.open[ekey(room(h, DOOR), room(h, QUEEN))]; for (const k in S.keep) if (inside(+k.split(':')[1])) delete S.keep[k]; for (const k in S.post) if (inside(+k)) delete S.post[k]; if (S.marks) S.marks = S.marks.filter((m) => !inside(m.p));
    for (const a of S.ants) {
      if (inside(a.p)) { a.p = p; a.x = hx + this.rnd() - .5; a.y = hy + this.rnd() - .5; a.b = p; a.st = 'go'; a.f = 0; a.w = [this.spot(p)]; }
      else if (inside(a.b) || a.w.some((w) => inside(w[2]))) { a.b = a.p; a.st = 'idle'; a.f = 0; a.w = []; }
    }
    const last = !this.nestsOf(c).length; if (by >= 0 && by !== c) { S.prin[by] = Math.min(4, S.prin[by] + 1); if (!by) S.stats.queens++; } this.say('fall', { p, h, c, by, last });
    if (last) { S.alive[c] = 0; for (let i = 0; i < NP; i++) if (S.owner[i] === c) S.owner[i] = NONE; for (const k in S.trails) if (S.trails[k].c === c) delete S.trails[k]; for (const a of S.ants) if (a.c === c) a.dead = 1; S.ants = S.ants.filter((a) => !a.dead); }
    this.count(); this.routes();
  }
  stepLand(dt) {
    const S = this.S; for (let p = 0; p < NP; p++) S.stock[p] = Math.min(PATCH[p].food * 6, S.stock[p] + dt * PATCH[p].food * .1 * (S.house >= 0 && PATCH[p].house ? 1.5 : 1));
    for (let p = 0; p < PLACES; p++) {
      if (!this.at[p].length) { if (S.claim[p]) delete S.claim[p]; continue; } let c = NONE, many = 0; for (let k = 0; k < 4; k++) if (this.here(p, k)) { c = k; many++; }
      const n = this.here(p, c, 0) + this.here(p, c, 1) * 1.5; if (many !== 1 || S.owner[p] === c) { delete S.claim[p]; continue; } if (n < 2 || S.wild[p]) continue;
      let q = S.claim[p]; if (!q || q.c !== c) q = S.claim[p] = { c, p: 0 }; q.p += dt * (.1 + .02 * Math.min(12, n)); if (q.p < 1) continue; const old = S.owner[p]; S.owner[p] = c; delete S.claim[p]; this.say('claim', { p, c, old }); if (isRoom(p)) this.loot(p, c); else this.routes();
    }
    for (let c = 0; c < 4; c++) if (S.alive[c]) {
      // a colony that has lost its land cannot keep its numbers
      if (this.pop[c] > this.most(c) + 5 && this.rnd() < dt * .25) { const a = S.ants.find((x) => x.c === c && x.st === 'idle' && !x.dead); if (a) a.dead = 1; }
      S.food[c] = Math.min(400, S.food[c] - dt * .0055 * this.pop[c] * (c === 0 && this.has('thrift') ? .8 : 1)); if (S.food[c] <= 0) { S.food[c] = 0; if (this.rnd() < dt * .25) { const a = S.ants.find((x) => x.c === c && !x.k && x.st === 'idle'); if (a) { a.dead = 1; if (!c) this.say('hungry', { c, p: a.p, x: a.x, y: a.y }); } } } }
    let h = S.owner[0]; for (let i = 1; i < NP; i++) if (PATCH[i].house && S.owner[i] !== h) h = NONE; if (h !== S.house) { S.house = h; if (h >= 0) this.say('house', { c: h }); }
  }
  /** What a captured room is worth, once per anthill. */
  loot(p, c) {
    const S = this.S, g = hillOf(p), N = S.nests[g], r = roomOf(p); if (!N || N.c === c || N.loot[r]) return;
    if (r === LARDER) { N.loot[r] = 1; const f = Math.min(60, S.food[N.c]); S.food[N.c] -= f; S.food[c] += f; this.say('loot', { p, c, f: Math.round(f) }); }
    if (r === NURSERY) { N.loot[r] = 1; for (let i = 0; i < 8; i++) { const a = this.birth(g, c, i % 3 ? 0 : 1); a.p = a.b = p; [a.x, a.y] = this.spot(p); a.st = 'idle'; a.w = []; } this.say('young', { p, c }); }
  }
  /** The people and the weather: one thing at a time, told ahead. */
  stepEvents(dt) {
    const S = this.S, e = S.ev; if (!e.on) { if (!e.told && S.t > e.at - 12) { if (e.k === 'vac') { e.p = CARPET[((e.n / 3) | 0) % 3]; if (S.house >= 0) return this.nextEvent(); } e.told = 1; this.say('soon', { k: e.k, p: e.p }); } if (S.t >= e.at) { e.on = S.t; this.say('start', { k: e.k, p: e.p }); } return; }
    const u = S.t - e.on; if (e.k === 'rain') { if (u > 16) this.nextEvent(); return; } let r = 1.9;
    if (e.k === 'mower') { const row = Math.floor(u / 9), f = (u % 9) / 9; if (row > 1) return this.nextEvent(); e.dir = row ? -1 : 1; e.x = e.dir * (f * 31 - 15.5); e.y = row ? 11.2 : 5.2; }
    else { if (u > 9) return this.nextEvent(); const q = PATCH[e.p].rect, x = q[0] + 1.8 + (q[2] - q[0] - 3.6) * (.5 - .5 * Math.cos(u * 1.4)); e.dir = Math.sin(u * 1.4) >= 0 ? 1 : -1; e.x = x; e.y = q[1] + 1.4 + (q[3] - q[1] - 2.6) * u / 9; r = 1.4; }
    for (const a of S.ants) if (a.p < NP && !this.kept(a.c, a.p) && Math.hypot(a.x - e.x, a.y - e.y) < r && (e.k === 'vac' || LAWN.has(PATCH[a.p].floor)) && this.rnd() < dt * 3) this.hurt(a, 99);
    for (const k in S.trails) { const t = S.trails[k]; if ([t.a, t.b].some((p) => p < NP && Math.hypot(PATCH[p].x - e.x, PATCH[p].y - e.y) < 3.2 && (e.k === 'vac' || LAWN.has(PATCH[p].floor)))) delete S.trails[k]; }
  }
  nextEvent() { const S = this.S, n = S.ev.n + 1; this.say('done', { k: S.ev.k }); S.ev = { k: ['mower', 'vac', 'rain'][n % 3], n, at: S.t + 62 + this.rnd() * 20, on: 0, told: 0 }; }

  // ---------------------------------------------------------------- how a rival decides. It has only what a player has.
  think(c) {
    // the longer the war, the worse the odds a rival will take, so that wars come to an end
    const S = this.S, rush = Math.max(0, Math.min(1, (S.t - 360) / 720)), mine = (p) => S.owner[p] === c, own = []; for (let p = 0; p < NP; p++) if (mine(p)) own.push(p); const nests = this.nestsOf(c); if (!nests.length) return;
    const calm = (o) => o === 0 && !S.bot[0] && S.t < LEVELS[S.level].peace, camps = []; for (let p = 0; p < PLACES; p++) { const g = this.base(p, c, 1); if (g > 1) camps.push([p, g]); } camps.sort((a, b) => b[1] - a[1]);
    const send = (to, from, most = 3) => { let n = 0; for (const [p] of from) { if (n >= most || p === to) continue; const l = this.path(p, to, (q) => mine(q) || this.here(q, c) > 2); if (l && l.length < 10) { this.paint(c, GUARD, l, .8); n++; } } return n; };
    // 1. somebody is inside an anthill: everybody home. Then trouble on our ground.
    for (const p of nests) for (let r = NR - 1; r >= 0; r--) if (this.foes(room(p, r), c) > .5 && send(room(p, r), camps, 4)) return;
    const field = camps.filter(([p]) => !(isRoom(p) && mine(p))), total = field.reduce((s, x) => s + x[1], 0); let hot = NONE, hv = 0;
    for (const p of own) { const f = this.foes(p, c); if (f > 1.5 && (f < total * (1.3 + rush) || this.hillOn(p, c) >= 0)) { const v = PATCH[p].food + (this.hillOn(p, c) >= 0 ? 9 : 3); if (v > hv) { hv = v; hot = p; } } } if (hot >= 0 && this.rnd() < .85 && send(hot, field)) return;
    // 2. a princess settles on rich ground away from home. Late in a war the rivals found nothing new, or it would never end.
    if ((!c || rush < 1) && S.prin[c] && nests.length < 3 && own.length > 4) { let b = NONE, bv = 0; for (let p = 0; p < NP; p++) if (this.canSettle(c, p) && !(calm(0) && this.hillOn(p, 0) >= 0)) { const v = PATCH[p].food + (mine(p) ? 1.5 * Math.min(3, (this.homeward(p, c) || [1]).length) : 5); if (v > bv) { bv = v; b = p; } } if (b >= 0 && this.settle(c, b)) return; }
    // 3. foragers: spread to free ground, fill thin patches again
    const spare = [...new Set(nests.map((h) => h % NP))].reduce((s, p) => s + this.base(p, c, 0), 0); let job = null, jv = 0;
    for (const p of own) {
      const h = this.homeward(p, c); if (!h) continue; if (this.base(p, c, 0) < this.need(p) * .6 && 3 + PATCH[p].food > jv) { jv = 3 + PATCH[p].food; job = h; }
      for (const q of EDGE[p].keys()) if (q < NP && S.owner[q] < 0 && !S.wild[q] && this.foes(q, c) < 1) { if (this.pass(p, q)) { const v = 6 + PATCH[q].food - h.length; if (v > jv) { jv = v; job = [q, ...h]; } } else if (own.length > 3 && this.rnd() < (c === 2 ? .12 : .03)) this.digWall(c, p, q); }
    }
    if (job && spare > 4 && this.rnd() < .75) { this.paint(c, GATHER, [...job].reverse(), .8); return; }
    // 4. go down into an anthill whose ground we hold
    for (const h in S.nests) { const p = h % NP; if (S.nests[h].c !== c && !calm(S.nests[h].c) && (mine(p) || this.here(p, c, 1) > 5) && this.foes(p, c) < 4) { let def = 6; for (let r = 0; r < NR; r++) def += this.foes(room(+h, r), c); if (total > def * (1.15 - .6 * rush)) { const way = this.rnd() < .5 ? [DOOR, LARDER, QUEEN] : [DOOR, POST, NURSERY, QUEEN], l = field.length && this.path(field[0][0], p, (q) => mine(q) || this.here(q, c) > 1); if (l) { send(p, field, 5); this.paint(c, GUARD, [...l, ...way.map((r) => room(+h, r))], .9); return; } } } }
    // 5. attack the weakest neighbour worth having. Whoever holds the most land is everybody's favourite.
    const top = Math.max(...this.land); let best = NONE, bv = 0;
    for (const p of own) for (const q of EDGE[p].keys()) if (q < NP && !mine(q)) {
      const o = S.owner[q], w = S.wild[q]; if (calm(o)) continue; if (!this.pass(p, q)) { if (own.length > 5 && o >= 0 && this.rnd() < (c === 2 ? .03 : .006)) this.digWall(c, p, q); continue; }
      const def = this.foes(q, c) + (w ? w.hp / 6 : 0) + 8 * this.hillsOn(q).filter((h) => S.nests[h].c !== c).length; if (S.aim[c] && S.aim[c].p === q && S.t < S.aim[c].t && total > def * .6) { send(q, field, 5); return; } if (total < def * (1.3 - .7 * rush) + 4 * (1 - rush)) continue; const v = (PATCH[q].food + 3 + (o >= 0 && this.land[o] === top && top > 6 ? 3 * (1 - rush) : 0) + (this.hillsOn(q).length && total > def * 1.2 ? 7 : 0)) / (def + 6) * (.7 + this.rnd() * .6) * (o === 0 && this.land[0] < top ? LEVELS[S.level].spite : 1); if (v > bv) { bv = v; best = q; }
    }
    if (best >= 0) { S.aim[c] = { p: best, t: S.t + 45 }; send(best, field, 5); }
  }
}
