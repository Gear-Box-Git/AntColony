// How each kind of ant decides what to do. Ants are never ordered: they pick from what they can smell.
import { DAY, GATHER, MILD, MILD_LAY, FAINT, SOLDIER, PRINCESS, ITEMS } from './constants.js';
import { INF } from './nest.js';

const rooms = (s, ...k) => s.nest.rooms.filter((r) => k.includes(r.kind) && r.done);
const POSTS = ['post'], NOPOST = ['queen', 'larder'], W = [0, 0, 0], up = (m, k) => m.set(k, (m.get(k) || 0) + 1);
const LOOK = ['crumb', 'berry', 'seed', 'bee', 'blue'];

const SEEKERS = .6; // the most gatherers out searching at once; the rest wait indoors for a trail

/** Which trail to follow: the painted ones, or the mild ones the ants made. Null when none calls for more ants. */
function choose(s, mild) {
  let best = null, bw = 0;
  for (const o of s.options) {
    if (o.mild !== mild || o.m < FAINT || !o.need || o.busy >= o.wants) continue;
    const w = o.need * Math.pow(o.m, 1.3) / (8 + o.d) * (1 - .6 * o.busy / o.wants) * s.rng.range(.6, 1.4);
    if (w > bw) { bw = w; best = o; }
  }
  return best;
}
/** Off to look for something, from wherever she is. */
function seek(s, a) { a.st = 'scout'; a.src = 0; a.mild = false; a.path = null; a.tm = s.rng.range(12, 20); a.sx = null; a.hd = null; a.lay = 0; a.nose = s.rng.range(.1, .5); s.cnt.scout++; }
/** The next leg of a search: further out, bending a little, never through keep-out. False when there is no way on. */
function wander(s, a) {
  if (a.hd == null) a.hd = s.rng.range(.15, Math.PI - .15);
  for (let k = 0; k < 6; k++) {
    const h = a.hd + s.rng.range(-.6, .6) * (1 + k * .7), l = s.rng.range(2.5, 4.5), w = s.beside(a.x + Math.cos(h) * l, a.y + Math.sin(h) * l), x = w[0], y = w[1];
    if (Math.hypot(x - a.x, y - a.y) < 1.5 || y < 1 || s.trails.blocked(x, y, .7) || !s.clear(a.x, a.y, x, y)) continue;
    a.hd = h; a.sx = x; a.sy = y; return true;
  }
  return false;
}
/** An ant with empty jaws who is not on a painted trail drops what she is doing when one calls for more ants. */
function heed(s, a, dt) {
  a.nose = (a.nose || 0) - dt; if (a.nose > 0) return false; a.nose = .5;
  const o = choose(s, false), n = o && s.trails.nodes.get(o.node); if (!n || n.d > 1e8) return false;
  const path = s.trails.path(n); let at = 0, bd = 1e9;
  path.forEach((p, i) => { const d = Math.hypot(p[0] - a.x, p[1] - a.y); if (d < bd) { bd = d; at = i; } });
  const way = s.lawnPath(a.x, a.y, path[at][0], path[at][1]); if (!way) return false;
  a.path = [...way.slice(0, -1).map((p) => [p[0], p[1], 0]), ...path.slice(at)]; a.i = 0; a.home = 0; a.back = 0; a.weak = 0; a.lay = 0;
  o.busy++; a.src = o.src; a.tn = o.node; a.mild = false; a.st = 'trail'; a.perk = 1; return true;
}

export function foragerThink(s, a, dt) {
  const tr = s.trails;
  switch (a.st) {
    case 'idle': {
      a.tm -= dt; s.loiter(a, dt, ['larder', 'queen', 'dew']);
      if (a.tm > 0 || a.zone === 0) return;
      a.tm = s.rng.range(.3, .9);
      if (s.shutIn) return;
      // move food out of a room when a yellow trail inside the nest says so
      const mv = nestMove(s, a); if (mv) return;
      // painted scent first, then the mild scent of the others, and with neither she goes to look for herself
      const best = choose(s, false) || (s.fair && choose(s, true));
      if (best) { best.busy++; a.src = best.src; a.tn = best.node; a.mild = best.mild; a.st = 'out'; a.path = null; a.at = 0; return; }
      const hungry = s.food < s.eatRate;
      if (s.fair && s.cnt.scout < s.cnt.fora * SEEKERS && (s.space('food') > 0 || s.space('dew') > 0) && s.rng.chance(hungry ? .3 : .15)) seek(s, a);
      return;
    }
    case 'out': {
      if (!s.goOut(a, dt)) return;
      const n = tr.nodes.get(a.tn), src = s.sources.find((q) => q.id === a.src);
      if (!n || !src || n.d > 1e8) { a.st = 'home'; a.path = null; return; }
      a.path = tr.path(n); a.home = 0; a.i = 0; a.st = 'trail'; a.weak = 0; return;
    }
    case 'trail': {
      if (s.shutIn) { a.st = 'home'; a.path = null; a.src = 0; return; }
      if (a.mild && heed(s, a, dt)) return;
      const src = s.sources.find((q) => q.id === a.src);
      if (!src || src.amt <= 0) return repick(s, a);
      if (Math.hypot(src.x - a.x, src.y - a.y) < src.r + 1.5 || a.i >= a.path.length) { a.st = 'reach'; aim(s, a, src); return; }
      const p = a.path[a.i], n = p[2] ? tr.nodes.get(p[2]) : null;
      if (p[2] && (!n || n.s < FAINT)) { a.weak++; if (a.weak > 2) { if (a.mild) { seek(s, a); return; } a.st = 'lost'; a.tm = 2.6; a.sx = a.x; a.sy = a.y; s.emit('lost?', { x: a.x, y: a.y }); return; } }
      if (n && n.b) { // someone painted keep-out across the trail: go round it, or give up
        const o = s.optionTo(a.src), m = o && tr.nodes.get(o.node);
        if (!m) { a.st = 'home'; a.path = null; return; }
        const w = s.lawnPath(a.x, a.y, m.x, m.y); if (!w || m.b) { a.st = 'home'; a.path = null; return; }
        a.path = w.map((q) => [q[0], q[1], 0]); a.i = 0; return;
      }
      if (follow(s, a, p, dt, 1) && a.mild && p[2]) tr.boost(p[2], MILD_LAY.walkUp); return;
    }
    case 'reach': {
      const src = s.sources.find((q) => q.id === a.src);
      if (!src || src.amt <= 0) return repick(s, a);
      if (s.walkLawn(a, a.tx, a.ty, dt, .3)) { a.st = 'pick'; a.tm = 1; a.h = Math.atan2(src.y - a.y, src.x - a.x); } return;
    }
    case 'pick': {
      a.v = 0; a.tm -= dt; if (a.tm > 0) return;
      const src = s.sources.find((q) => q.id === a.src);
      if (!src || src.amt <= 0) return repick(s, a);
      src.amt -= 1; if (src.amt <= 0) { s.emit('gone', { x: src.x, y: src.y, kind: src.type }); if (!src.keep) s.sources = s.sources.filter((q) => q !== src); s.grid = null; }
      a.carry = { k: src.store, look: src.look }; a.st = 'home'; s.emit('pick', { x: a.x, y: a.y });
      const o = s.optionTo(a.src), n = tr.nodes.get(o ? o.node : a.tn); a.lay = 0;
      if (n && n.d < 1e8 && a.i > 0) { a.path = tr.path(n); a.i = a.path.length - 1; a.back = 1; } else { a.path = null; a.back = 0; }
      return;
    }
    case 'home': {
      if (a.zone === 1) { a.st = a.carry ? 'in' : 'idle'; a.tm = .3; a.lay = 0; a.mild = false; if (!a.carry) a.src = 0; a.room = 0; a.go = 0; return; }
      if (a.back && a.path && a.i >= 0) {
        const p = a.path[a.i], n = p[2] ? tr.nodes.get(p[2]) : null;
        if (n && n.b) { a.back = 0; a.path = null; return; }
        if (follow(s, a, p, dt, -1) && n && a.carry) { tr.boost(p[2], n.t === MILD ? MILD_LAY.loadUp : .021); }
        if (a.i < 0) { a.back = 0; a.path = null; }
        return;
      }
      // food nobody has painted a way to: she marks her own way home, for the others to find
      const mark = a.carry && !s.painted(a.src), [x, y] = [a.x, a.y]; if (mark) a.lay = tr.mild(x, y, a.lay, true);
      if (s.goHome(a, dt) && mark) { tr.mild(0, s.map.doorG, a.lay, true, true); a.lay = 0; } return;
    }
    case 'in': {
      if (!a.carry) { a.st = 'idle'; a.src = 0; return; }
      let r = a.room ? s.nest.room(a.room) : null;
      if (!r || s.roomShut(r) || !a.go) {
        r = s.storeFor(a.carry.k, a);
        if (!r) { // nowhere to put it: wait a while in case someone makes room
          a.full = (a.full || 0) + dt; s.loiter(a, dt, ['queen', 'larder']);
          if (a.full > 12) { a.carry = null; a.src = 0; a.full = 0; a.st = 'idle'; a.room = 0; } return;
        }
        a.room = r.id; a.go = 1; s.spot(a, r); a.full = 0;
      }
      const q = s.walkNest(a, s.nest.roomField(r, s.t), a.tx, a.ty, dt);
      if (q < 0) { a.go = 0; return; }
      if (q) {
        const c = a.carry; a.src = 0; a.go = 0; a.at = 1; a.tm2 = 1; a.carry = null; a.st = 'idle'; a.tm = s.rng.range(.2, .8);
        if (c.k === 'food') { if (r.stock < r.cap * 1.1 + 2) { r.stock += 1; r.mix[c.look] += 1; } s.stats.brought++; s.drops.push(s.t); }
        else if (c.k === 'dew') { if (r.kind === 'dew') r.stock = Math.min(r.cap, r.stock + 1); else s.dewBase = Math.min(14, s.dewBase + 1); }
        else r.leaf = Math.min(r.cap, (r.leaf || 0) + 1);
        s.emit('store', { x: a.x, y: a.y, k: c.k });
      }
      return;
    }
    case 'lost': {
      a.tm -= dt; a.v = 1;
      a.h += Math.sin(s.t * 5 + a.id) * 5 * dt; a.x += Math.cos(a.h) * 1.4 * dt; a.y = Math.max(.6, a.y + Math.sin(a.h) * 1.4 * dt);
      if (a.tm <= 0) { a.st = 'home'; a.path = null; a.src = 0; } return;
    }
    case 'scout': {
      if (a.zone === 1 && !s.fair) { a.st = 'idle'; a.tm = 1; a.room = 0; return; }
      if (!s.goOut(a, dt)) return;
      if (heed(s, a, dt)) return;
      a.tm -= dt;
      const f = s.sources.find((q) => q.amt > 0 && Math.hypot(q.x - a.x, q.y - a.y) < q.r + 1.6 && s.space(q.store) > 0 && (q.store !== 'leaf' || s.food > s.eatRate) && !tr.blocked(q.x, q.y) && !s.options.some((o) => o.src === q.id && o.busy >= o.wants)); // enough of them there already: look further
      if (f) { a.src = f.id; a.mild = true; aim(s, a, f); a.st = 'reach'; a.path = null; return; }
      if (a.tm <= 0 || !s.fair || s.shutIn) { a.st = 'home'; a.path = null; return; }
      a.lay = tr.mild(a.x, a.y, a.lay, false);
      if ((a.sx === null || s.walkLawn(a, a.sx, a.sy, dt, .5)) && !wander(s, a)) { a.st = 'home'; a.path = null; }
      return;
    }
    case 'haul': { // moving food between larders
      const from = s.nest.room(a.from), to = s.nest.room(a.to);
      if (a.carry && (!to || to.stock >= to.cap)) { a.st = 'in'; a.go = 0; a.room = 0; return; } // changed plans: any larder will do
      if (!to || (!a.carry && (!from || from.stock < 1))) { a.st = 'idle'; a.room = 0; return; }
      const r = a.carry ? to : from, q = s.walkNest(a, s.nest.roomField(r, s.t), a.tx, a.ty, dt);
      if (q < 0) { a.st = a.carry ? 'in' : 'idle'; a.go = 0; a.room = 0; return; }
      if (q) {
        if (!a.carry) { let k = 0; for (let i = 1; i < 5; i++) if (from.mix[i] > from.mix[k]) k = i; s.takeFood(1, from); a.carry = { k: 'food', look: k }; s.spot(a, to); }
        else { if (to.stock < to.cap) { to.stock++; to.mix[a.carry.look]++; } a.carry = null; a.st = 'idle'; a.tm = .1; a.room = 0; }
      }
      return;
    }
    default: a.st = a.zone === 0 ? 'home' : 'idle'; a.path = null;
  }
}
function follow(s, a, p, dt, dir) {
  // keep to her own side of the ribbon so two lanes can pass
  const q = a.path[Math.max(0, Math.min(a.path.length - 1, a.i + dir))], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
  const off = (.24 + a.lane * .16) + Math.sin(s.t * 1.7 + a.id) * .07;
  const w = s.beside(p[0] + dy / l * off, p[1] - dx / l * off);
  // a stop counts once she is there, or already past it
  if (s.walkLawn(a, w[0], w[1], dt, .45) || (l > .05 && l < 3 && ((a.x - p[0]) * dx + (a.y - p[1]) * dy) / l > .1)) { a.i += dir; return true; }
  return false;
}
function aim(s, a, src) {
  const g = Math.atan2(a.y - src.y, a.x - src.x) + s.rng.range(-.9, .9);
  const p = s.beside(src.x + Math.cos(g) * (src.r + .35), src.y + Math.sin(g) * (src.r + .35)); a.tx = p[0]; a.ty = p[1];
}
function repick(s, a) {
  // the food ran out: try another piece close by, else go home
  let b = null, bd = 6; for (const q of s.sources) if (q.amt > 0 && s.space(q.store) > 0) { const d = Math.hypot(q.x - a.x, q.y - a.y) - q.r; if (d < bd) { bd = d; b = q; } }
  if (b) { a.src = b.id; aim(s, a, b); a.st = 'reach'; } else { a.st = 'home'; a.path = null; a.src = 0; }
}
function nestMove(s, a) {
  for (const [f, t] of s.hauls) {
    const F = s.nest.room(f), T = s.nest.room(t);
    if (F && T && F.stock > 2 && T.stock < T.cap - 1 && s.rng.chance(.8)) { a.st = 'haul'; a.from = f; a.to = t; s.spot(a, F); return true; }
  }
  return false;
}

const WAY = [0, 0, 0];
/** Is there an open way through the nest from this ant to a scent node? */
function canReach(s, a, n) {
  const nest = s.nest, [x, y] = nest.snap(n.x, n.y), room = nest.roomAt(x, y);
  nest.flow(room ? nest.roomField(room, s.t) : nest.pointField(x, y, s.t), a.x, a.y, WAY); return WAY[2] < INF;
}

export function guardThink(s, a, dt) {
  const tr = s.trails; let foe = a.flip ? null : s.threats.foeNear(a, 5.5);
  if (foe) {
    const d = Math.hypot(foe.x - a.x, foe.y - a.y);
    if (d > .95) {
      if (a.zone === 0) s.walkLawn(a, foe.x, foe.y, dt, .8);
      else if (s.nest.sees(a.x, a.y, foe.x, foe.y)) s.walkNest(a, s.nest.doorField(s.t), foe.x, foe.y, dt, .8, true);
      else { // near, but through a wall: only worth it when the way round is short
        const f = s.nest.pointField(foe.x, foe.y, s.t), c = s.nest.cellAt(a.x, a.y);
        if (c < 0 || f[c] > 260 || s.walkNest(a, f, foe.x, foe.y, dt, .8) < 0) foe = null;
      }
    } else { a.v = 0; s.turn(a, foe.x - a.x, foe.y - a.y, dt); if (a.cd <= 0) { a.cd = .7; a.face = .25; s.threats.hit(foe, s.skills.jaws ? 1.5 : 1); } }
    if (foe) { a.st = 'fight'; a.foe = foe.id; a.at = 0; return; }
  }
  if (a.st === 'fight') { a.st = a.rally ? 'hold' : a.zone === 0 ? 'home' : 'idle'; a.path = null; a.tm = .3; }
  const R = a.rally ? tr.nodes.get(a.rally) : null;
  if (a.rally && (!R || !tr.rallies.some((r) => r.id === a.rally) || ((s.recall || (s.plug.want && a.zone === 1)) && R.z === 0))) { a.rally = 0; a.st = a.zone === 0 ? 'home' : 'idle'; a.path = null; a.tm = .2; }
  switch (a.st) {
    case 'idle': {
      a.tm -= dt; s.loiter(a, dt, rooms(s, 'post').length ? POSTS : NOPOST);
      if (a.tm > 0) return; a.tm = s.rng.range(.25, .7);
      let best = null, bw = 0;
      for (const r of tr.rallies) {
        const n = tr.nodes.get(r.id); if (!n || n.s < FAINT) continue;
        if (n.z === 0 && (n.d > 1e8 || n.m < FAINT || s.shutIn || s.recall || s.plug.want)) continue;
        if (n.z === 1 && !canReach(s, a, n)) continue; // the tunnel to it was sealed or filled in
        const k = s.cnt.rally.get(r.id) || 0, want = 4 + Math.round(30 * (n.z === 0 ? n.m : n.s));
        const w = (want - k) / want; if (w > bw) { bw = w; best = n; }
      }
      if (best) { a.rally = best.id; up(s.cnt.rally, best.id); a.room = 0; a.st = best.z === 0 ? 'out' : 'hold'; a.path = null; a.slot = s.rng.next(); a.at = 0; s.emit('answer', { x: a.x, y: a.y, zone: a.zone }); }
      return;
    }
    case 'out': if (!s.goOut(a, dt)) { if (a.st === 'idle') a.rally = 0; return; } a.path = tr.path(R); a.home = 0; a.i = 0; a.st = 'trail'; return;
    case 'trail': {
      if (!a.path || a.i >= a.path.length) { a.st = 'hold'; return; }
      const big = s.threats.bigNear(a.x, a.y, 5.5); if (big && Math.hypot(R.x - big.x, R.y - big.y) < 9) { a.st = 'hold'; return; }
      follow(s, a, a.path[a.i], dt, 1); return;
    }
    case 'hold': {
      if ((a.tm -= dt) < 0) { // nothing going on here and another call is much shorter of guards: answer that one
        a.tm = s.rng.range(1.2, 2.4); const need = (id, n) => 1 - (s.cnt.rally.get(id) || 0) / (4 + Math.round(30 * (n.z === 0 ? n.m : n.s))), mine = need(R.id, R);
        if (!s.threats.bigNear(R.x, R.y, 9)) for (const r of tr.rallies) { const n = tr.nodes.get(r.id); if (n && r.id !== R.id && !(n.z === 0 && (n.d > 1e8 || s.shutIn || s.recall || (s.plug.want && a.zone === 1))) && need(r.id, n) > mine + .4) { s.cnt.rally.set(R.id, s.cnt.rally.get(R.id) - 1); a.rally = 0; a.st = a.zone === 0 ? 'home' : 'idle'; a.path = null; a.tm = .1; return; } }
      }
      if (R.z === 1) {
        if (a.zone === 0) { s.goHome(a, dt); return; }
        const gap = s.threats.gaps.find((g) => !g.shut && Math.hypot(g.x - R.x, g.y - R.y) < 6);
        if (gap && raidAway(s, a, gap, R, dt)) return;
        const [rx, ry] = s.nest.snap(R.x, R.y), room = s.nest.roomAt(rx, ry), wide = room ? Math.min(room.rx * 1.3, 6) : 1.3;
        let tx = rx + (a.slot - .5) * wide, ty = room ? s.nest.floorY(room) + .1 + Math.abs(a.lane) * .3 : ry + a.lane * .5;
        if (!s.nest.isOpen(tx, ty)) { tx = rx; ty = ry; }
        const q = s.walkNest(a, room ? s.nest.roomField(room, s.t) : s.nest.pointField(rx, ry, s.t), tx, ty, dt, .4); if (q) a.v = 0; if (q < 0) { a.st = 'idle'; a.rally = 0; a.tm = 2; } return;
      }
      if (a.zone === 1) { a.st = 'out'; return; }
      const big = s.threats.bigNear(R.x, R.y, 9);
      let tx, ty, fx, fy;
      if (big) { const g = a.slot * 6.283 + s.t * .05, r = big.r + .9 + (a.id % 3) * .55; tx = big.x + Math.cos(g) * r; ty = Math.max(.8, big.y + Math.sin(g) * r); fx = big.x; fy = big.y; }
      else { const g = a.slot * 6.283, r = .8 + (a.id % 4) * .55; tx = R.x + Math.cos(g) * r; ty = Math.max(.8, R.y + Math.sin(g) * r); fx = a.x + (R.x - 0) * .1 + Math.cos(g); fy = a.y + Math.sin(g) + .2; }
      [tx, ty] = s.beside(tx, ty);
      if (s.walkLawn(a, tx, ty, dt, .35)) s.turn(a, fx - a.x, fy - a.y, dt); return;
    }
    case 'home': if (a.zone === 1) { a.st = 'idle'; a.tm = .3; a.room = 0; if (a.carry) a.st = 'loot'; return; } s.goHome(a, dt); return;
    case 'loot': {
      const r = s.storeFor('food', a); if (!r || !a.carry) { a.carry = null; a.st = 'idle'; return; }
      if (a.room !== r.id) { a.room = r.id; s.spot(a, r); }
      const q = s.walkNest(a, s.nest.roomField(r, s.t), a.tx, a.ty, dt);
      if (q) { if (q > 0) { r.stock += 1; r.mix[a.carry.look]++; s.stats.looted++; } a.carry = null; a.st = 'idle'; a.tm = .3; } return;
    }
    default: a.st = a.zone === 0 ? 'home' : 'idle'; a.path = null;
  }
}
/** Guards told to hold inside a rival tunnel carry on through it and raid the other nest. */
function raidAway(s, a, gap, R, dt) {
  if (Math.abs(R.x) < Math.abs(gap.x) + 1 || s.threats.foes.some((f) => f.gap === gap.id)) return false;
  if (gap.loot <= 0) return false;
  const e = gap.pts[0], q = s.walkNest(a, s.nest.pointField(e[0], e[1], s.t), e[0], e[1], dt, .9);
  if (q < 0) return false;
  if (q) { a.away = (a.away || 0) + dt; a.v = 0; if (a.away > 3) { a.away = 0; if (s.rng.chance(.12)) s.kill(a, 'raid'); else { gap.loot--; a.carry = { k: 'food', look: s.rng.int(0, 4) }; a.st = 'loot'; a.room = 0; s.emit('loot', { x: a.x, y: a.y }); } } }
  return true;
}

export function diggerThink(s, a, dt) {
  const n = s.nest, T = s.threats;
  switch (a.st) {
    case 'idle': {
      a.tm -= dt; s.loiter(a, dt, ['queen', 'post', 'dew', 'nursery']);
      if (a.tm > 0 || a.zone === 0) return; a.tm = s.rng.range(.3, .8);
      const gap = T.gaps.find((g) => g.want && !g.shut && (s.cnt.seal.get(g.id) || 0) < 7);
      if (gap) { a.st = 'seal'; a.gap = gap.id; up(s.cnt.seal, gap.id); return; }
      if ((s.plug.want ? s.plug.p < 1 : s.plug.p > 0) && s.cnt.plug < 7) { a.st = 'plug'; s.cnt.plug++; return; }
      const hole = n.rooms.find((r) => r.hole > 0 && !s.roomShut(r) && (s.cnt.patch.get(r.id) || 0) < 4);
      if (hole) { a.st = 'patch'; a.room = hole.id; up(s.cnt.patch, hole.id); return; }
      for (const t of n.sites) {
        const k = s.cnt.site.get(t.id) || 0; if (k >= Math.min(9, 2 + (t.bites.length - t.done) / 2)) continue;
        a.site = t.id; a.bite = -1; a.st = 'bite'; a.tm = 0; a.dig = 0; a.load = 0; a.at = 0; a.room = 0; up(s.cnt.site, t.id); return;
      }
      return;
    }
    case 'bite': { // walk to the face, then nibble the nearest exposed bit; three bits make a load
      const t = n.sites.find((q) => q.id === a.site), b = t && a.bite >= 0 ? t.bites[a.bite] : null;
      if (!t || a.load >= 3) { a.bite = -1; if (a.load) { a.carry = { k: 'grain' }; a.st = 'dump'; } else { a.st = 'idle'; a.tm = .1; } a.dig = 0; return; }
      if (b && !b[4]) {
        const d = Math.hypot(b[0] - a.x, b[1] - a.y); b[3] = s.t + 3;
        if (d > 1.25) { a.tm += dt; const q = s.walkNest(a, n.faceField(t, s.t), b[0], b[1], dt, 1.2); if (q >= 0 && a.tm < 2 && !(q === 0 && a.tm > .8 && d < 2.3)) return; }
        a.v = 0; s.turn(a, b[0] - a.x, b[1] - a.y, dt); a.dig += dt * (s.skills.claws ? 2 : 1); a.face = .2;
        if (a.dig > .85) {
          const done = n.digBite(t, b); s.stats.dug++; a.load++; a.dig = 0; a.bite = -1; a.tm = 0; s.emit('dig', { x: b[0], y: b[1] });
          if (done) { const r = t.room && n.room(t.room); s.emit(r ? 'roomdone' : 'tunneldone', { x: b[0], y: b[1], kind: r && r.kind, id: t.room }); }
        }
        return;
      }
      a.bite = -1; a.dig = 0; a.tm += dt;
      let k = -1, bd = 2.6;
      for (let i = 0; i < t.bites.length; i++) { const q = t.bites[i]; if (q[4] || q[3] > s.t) continue; const d = Math.hypot(q[0] - a.x, q[1] - a.y); if (d < bd && n.exposed(q)) { bd = d; k = i; } }
      if (k >= 0) { a.bite = k; t.bites[k][3] = s.t + 3; a.tm = 0; return; }
      const f = n.faceField(t, s.t), c = n.cellAt(a.x, a.y);
      if (c >= 0 && f[c] === 0) { a.v = 0; if (a.tm > 3) { a.tm = 0; a.load = a.load ? 3 : 0; if (!a.load) { a.st = 'idle'; a.tm = 1; } } return; } // no room at the face: wait a moment
      n.flow(f, a.x, a.y, W); // head for the face
      if (s.walkNest(a, f, a.x + W[0] * 3, a.y + W[1] * 3, dt, .1) < 0 || a.tm > 40) { a.st = a.load ? 'dump' : 'idle'; if (a.load) a.carry = { k: 'grain' }; a.tm = 1.5; }
      return;
    }
    case 'dump': {
      if (s.shutIn || s.wx.t === 'storm') { a.carry = null; a.st = a.zone ? 'idle' : 'home'; a.path = null; a.tm = .1; a.room = 0; return; }
      if (a.zone === 1) { if (!s.goOut(a, dt)) { if (a.st === 'idle') a.carry = null; return; } const g = s.rng.range(.1, Math.PI - .1); a.tx = Math.cos(g) * 2.5; a.ty = s.map.doorG + Math.sin(g) * 2.2; return; }
      if (s.walkLawn(a, a.tx, a.ty, dt, .3)) { a.carry = null; s.spoil++; a.st = 'home'; a.path = null; s.emit('dump', { x: a.x, y: a.y }); } return;
    }
    case 'home': if (a.zone === 1) { a.st = 'idle'; a.tm = .05; a.room = 0; a.carry = null; return; } s.goHome(a, dt); return;
    case 'plug': {
      const w = s.plug.want ? 1 : 0; if (s.plug.p === w) { a.st = 'idle'; a.tm = .2; a.room = 0; return; }
      if (a.zone === 0) { s.goHome(a, dt); return; }
      const u = s.map.up ? 1 : -1;
      if (s.walkNest(a, n.doorField(s.t), a.lane * .55, u * (.7 + (a.id % 4) * .35), dt, .35)) {
        a.v = 0; a.h = u * Math.PI / 2; a.face = .2; s.plug.p += (w ? .034 : -.07) * dt * (s.skills.claws ? 2 : 1);
        if (s.plug.p >= 1) { s.plug.p = 1; s.emit('plugged'); } if (s.plug.p <= 0) { s.plug.p = 0; s.emit('unplugged'); }
      }
      return;
    }
    case 'seal': {
      const g = T.gaps.find((q) => q.id === a.gap); if (!g || g.shut || !g.want) { a.st = 'idle'; a.tm = .2; a.room = 0; return; }
      const sd = Math.sign(g.x) || 1, [tx, ty] = n.snap(g.x - sd * (.9 + (a.id % 3) * .35), g.y + a.lane * .45, n.doorField(s.t));
      const q = s.walkNest(a, n.pointField(tx, ty, s.t), tx, ty, dt, .6);
      if (q < 0) { a.st = 'idle'; a.tm = 2; return; }
      if (q) { a.v = 0; a.h = sd > 0 ? 0 : Math.PI; a.face = .2; g.seal += .04 * dt * (s.skills.claws ? 2 : 1); if (g.seal >= 1) T.shutGap(g); }
      return;
    }
    case 'patch': {
      const r = n.room(a.room); if (!r || !r.hole) { a.st = 'idle'; a.room = 0; return; }
      if (s.roomShut(r)) { a.st = 'idle'; a.room = 0; a.tm = 2; return; }
      const sd = Math.sign(r.cx) || 1; if (s.walkNest(a, n.roomField(r, s.t), r.cx + sd * r.rx * (.55 + a.lane * .15), n.floorY(r), dt, .4)) { a.v = 0; a.h = sd > 0 ? 0 : Math.PI; a.face = .2; r.hole -= dt * .05; if (r.hole <= 0) { r.hole = 0; s.emit('patched', { x: r.cx, y: r.cy }); } }
      return;
    }
    default: a.st = a.zone === 0 ? 'home' : 'idle'; a.path = null;
  }
}

export function nurseThink(s, a, dt) {
  const n = s.nest;
  if (a.carry && a.carry.k === 'brood') {
    const r = n.room(a.room), b = s.brood.find((q) => q.id === a.carry.id);
    if (!b || !r) { a.carry = null; if (b) b.by = 0; a.st = 'idle'; return; }
    const q = s.walkNest(a, n.roomField(r, s.t), a.tx, a.ty, dt);
    if (q) { b.by = 0; b.x = a.x; b.y = a.y; b.moved = 1; b.room = r.id; b.claim = 0; a.carry = null; a.st = 'idle'; a.tm = .15; }
    return;
  }
  switch (a.st) {
    case 'idle': {
      a.tm -= dt; if (a.tm <= 0 && a.zone === 1) { a.tm = s.rng.range(.3, .7); if (nurseJob(s, a)) return; }
      s.loiter(a, dt, ['nursery', 'queen', 'farm']); return;
    }
    case 'egg': {
      const b = s.brood.find((q) => q.id === a.bid); if (!b || b.by) { a.st = 'idle'; return; }
      const r = n.room(b.room) || n.rooms[0], q = s.walkNest(a, n.roomField(r, s.t), b.x + .3, b.y, dt, .4);
      if (q < 0) { a.st = 'idle'; a.tm = 1; b.claim = 0; return; }
      if (q) {
        const to = refuge(s, b); if (!to || to.id === b.room) { a.st = 'idle'; b.claim = 0; return; }
        b.by = a.id; a.carry = { k: 'brood', id: b.id }; a.room = to.id;
        const u = ((b.id * 7) % 13) / 12; a.tx = to.cx + (u - .5) * 1.35 * to.rx; a.ty = n.floorY(to) + ((b.id * 5) % 3) * .13;
      }
      return;
    }
    case 'fetch': {
      const r = n.room(a.room), b = s.brood.find((q) => q.id === a.bid); if (!r || !b) { a.st = 'idle'; a.room = 0; return; }
      const q = s.walkNest(a, n.roomField(r, s.t), a.tx, a.ty, dt);
      if (q < 0) { a.st = 'idle'; a.tm = 1; return; }
      if (q) {
        if (r.stock < .5) { a.st = 'idle'; a.room = 0; return; }
        let look = 0; if (r.kind === 'larder') { for (let i = 1; i < 5; i++) if (r.mix[i] > r.mix[look]) look = i; s.takeFood(.5, r); } else { r.stock -= 1; look = 7; }
        a.carry = { k: 'feed', look }; a.st = 'feed';
      }
      return;
    }
    case 'feed': {
      const b = s.brood.find((q) => q.id === a.bid); if (!b || b.by || b.stage !== 1) { a.carry = null; a.st = 'idle'; a.room = 0; return; }
      const r = n.room(b.room) || n.rooms[0], q = s.walkNest(a, n.roomField(r, s.t), b.x + (a.x > b.x ? .55 : -.55), b.y, dt, .35);
      if (q < 0) { a.carry = null; a.st = 'idle'; return; }
      if (q) { b.fed++; if (a.carry.look === 7) b.rich = 1; b.claim = 0; a.carry = null; a.st = 'idle'; a.tm = .3; a.room = 0; s.emit('fed', { x: b.x, y: b.y }); } return;
    }
    case 'home': if (a.zone === 1) { a.st = 'idle'; a.room = 0; return; } s.goHome(a, dt); return;
    default: a.st = a.zone === 0 ? 'home' : 'idle';
  }
}
/** Where should this one lie? The best dry nursery with space, or any dry room in an emergency. */
function refuge(s, b) {
  const n = s.nest, cnt = s.cnt.brood;
  let best = null, bs = -1e9;
  for (const r of n.rooms) {
    if (!r.done || s.roomShut(r) || n.floorY(r) < n.waterY + 3) continue;
    const nur = r.kind === 'nursery'; if (!nur && !(b.danger)) continue;
    const sc = (nur ? 100 : 0) + n.warmth(r.cy) * 10 - ((cnt.get(r.id) || 0) >= r.cap && r.cap ? 80 : 0) - (r.kind === 'queen' ? -5 : 0) - (r.hole ? 60 : 0) + (r.id === b.room ? 6 : 0);
    if (nur && (cnt.get(r.id) || 0) >= r.cap && r.id !== b.room && !b.danger) continue;
    if (sc > bs) { bs = sc; best = r; }
  }
  return best;
}
function nurseJob(s, a) {
  const n = s.nest; let best = null, bs = -1e9, act = '';
  let farmCap = 0; for (const r of n.rooms) if (r.kind === 'farm' && r.done) farmCap += r.cap;
  const shr = s.shrooms, keep = Math.min(48, farmCap * .6); // ordinary grubs only get mushrooms when there are plenty
  for (const b of s.brood) {
    if (b.by || b.claim > s.t) continue;
    const r = n.room(b.room), wet = b.y < n.waterY + 3, shut = r && (s.roomShut(r) || r.hole > 0);
    b.danger = wet || shut;
    const near = -Math.hypot(b.x - a.x, b.y - a.y) * .2;
    if (b.danger) { const to = refuge(s, b); if (to && to.id !== b.room && near + 100 > bs) { bs = near + 100; best = b; act = 'egg'; } continue; }
    if (b.stage === 1 && b.fed < b.p * (b.royal ? 4 : 2) + .5 && b.fed < (b.royal ? 4 : 2)) { const v = near + 30 + b.hunger * .5 + (b.royal ? 15 : 0); if (v > bs) { bs = v; best = b; act = 'fetch'; } }
    if (r && r.kind !== 'nursery' && near + 20 > bs) { const to = refuge(s, b); if (to && to.kind === 'nursery') { bs = near + 20; best = b; act = 'egg'; } }
  }
  if (!best) return false;
  if (act === 'fetch') {
    const farm = (best.royal || shr > keep) && rooms(s, 'farm').filter((r) => r.stock >= 1 && !s.roomShut(r))[0];
    const src = farm || (best.royal && s.food > 0 && best.hunger < 12 ? null : rooms(s, 'larder').filter((r) => r.stock >= 1 && !s.roomShut(r)).sort((p, q) => Math.hypot(p.cx - a.x, p.cy - a.y) - Math.hypot(q.cx - a.x, q.cy - a.y))[0]);
    if (!src) return false;
    a.room = src.id; s.spot(a, src);
  }
  best.claim = s.t + 18; a.bid = best.id; a.st = act; return true;
}

export function princessThink(s, a, dt) { a.st = 'idle'; s.loiter(a, dt, ['nursery', 'queen']); }
export { LOOK };
