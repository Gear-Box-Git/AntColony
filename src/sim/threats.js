// Everything that goes wrong in a garden: beetles, the spider, rival colonies, storms, mowers, vacuums, woodpeckers.
import { DAY, NIGHT_FROM, SOLDIER, PRINCESS, ITEMS, LAWN_X } from './constants.js';
import { inRoom, resample } from './nest.js';
import { RIVALS } from './maps.js';

const WHEN = { picnic: .1, beetle: .22, mower: .36, vac: .4, spider: NIGHT_FROM - .04, raid: .38, storm: .3, peck: .3, party: .25, feast: .15, rain: .4 };
const LEAD = { mower: DAY, vac: DAY, raid: DAY * 1.3, storm: DAY * .75, peck: 0 };

export class Threats {
  constructor(sim) { this.sim = sim; this.events = []; this.big = []; this.foes = []; this.gaps = []; this.mower = null; this.peck = null; this.soon = []; }
  schedule() {
    const s = this.sim, r = s.rng, y = s.year - 1;
    this.events = s.map.events.map(([k, d, a, b]) => ({ k, t: (d - 1 + WHEN[k]) * DAY + (k === 'spider' || k === 'picnic' ? 0 : r.range(-1, 4)), a: a || 0, b: b || 0, told: 0 }));
    if (y > 0) for (let i = 0; i < y; i++) this.events.push({ k: 'beetle', t: (12 + i * 9 % 40 + .3) * DAY, a: 0, b: 0, told: 0 }, { k: 'raid', t: (33 + i * 5 % 20 + .4) * DAY, a: 10, b: 0, told: 0 });
    if (!s.map.up && s.map.winter) for (let d = 7; d < 58; d += r.int(5, 9)) if (!this.events.some((e) => e.k === 'storm' && Math.abs(e.t / DAY - d) < 2)) this.events.push({ k: 'rain', t: (d + .3) * DAY, a: 0, b: 0, told: 0 });
    this.events.sort((a, b) => a.t - b.t);
  }
  id() { return this.sim.nextId++; }
  scale(n) { return Math.max(2, Math.round(n * this.sim.lv.foes * (1 + .3 * (this.sim.year - 1)))); }

  step(dt) {
    const s = this.sim;
    for (const e of this.events) {
      const lead = LEAD[e.k] || 0;
      if (!e.told && s.t >= e.t - lead) {
        e.told = 1;
        if (e.k === 'raid') this.openRaid(e);
        else if (lead) { this.soon.push({ k: e.k, t: e.t }); s.emit('warn', { k: e.k, t: e.t }); }
      }
      if (s.t >= e.t && !e.done) { e.done = 1; this.soon = this.soon.filter((q) => q.t !== e.t); this.start(e); }
    }
    if (this.events.length && this.events[0].done && this.events[0].told) this.events = this.events.filter((e) => !e.done);
    if (s.picnic && s.t > s.picnicEnd) { s.picnic = false; for (const q of s.sources) if (q.picnic) q.amt = 0; s.sources = s.sources.filter((q) => !q.picnic); s.trails.nodes.size && s.trails.route(); s.grid = null; s.emit('picnicend'); }
    this.weather(dt);
    for (const b of this.big) this.stepBig(b, dt);
    if (this.big.some((b) => b.gone)) this.big = this.big.filter((b) => !b.gone);
    for (const g of this.gaps) this.stepGap(g, dt);
    for (const f of this.foes) this.stepFoe(f, dt);
    if (this.foes.some((f) => f.gone)) this.foes = this.foes.filter((f) => !f.gone);
    if (this.mower) this.stepMower(dt);
    if (this.peck) this.stepPeck(dt);
  }
  start(e) {
    const s = this.sim;
    if (e.k === 'picnic') s.startPicnic();
    else if (e.k === 'feast') s.startFeast();
    else if (e.k === 'beetle') this.addBeetle();
    else if (e.k === 'spider') this.addSpider();
    else if (e.k === 'storm') { s.wx = { t: 'storm', left: 58, k: e.a || 1 }; s.emit('storm'); }
    else if (e.k === 'rain') { if (s.wx.t === 'dry') { s.wx = { t: 'rain', left: s.rng.range(16, 26), k: 1 }; s.emit('rain'); } }
    else if (e.k === 'mower' || e.k === 'vac') { this.mower = { k: e.k, x: -50, dir: 1, pass: 0, lanes: e.k === 'vac' ? [8, 18, 28] : [10, 25], w: e.k === 'vac' ? 9 : 15, v: e.k === 'vac' ? 9 : 14, hit: 0 }; s.emit('mower', { k: e.k }); }
    else if (e.k === 'peck') this.startPeck(e.a);
    else if (e.k === 'party') this.startParty(e.a, e.b);
  }

  // ---- weather and flood ----
  weather(dt) {
    const s = this.sim, n = s.nest, w = s.wx;
    if (w.t !== 'dry') { w.left -= dt; if (w.left <= 0) { const was = w.t; s.wx = { t: 'dry', left: 0, k: 1 }; s.emit('clear', { was }); if (s.plug.want && was === 'storm' && !this.big.some((b) => b.k === 'spider' && b.st !== 'leave')) s.plug.want = false; } }
    if (!s.map.up) {
      let inn = w.t === 'storm' ? (.46 + n.area * .0024) * w.k : w.t === 'rain' ? .02 : 0; inn *= 1 - s.plug.p * .95;
      const out = w.t === 'storm' ? .02 : .9;
      if (inn > 0 || n.water > 0) n.setWater(Math.min(n.area * .8, n.water + (inn - (n.water > 0 ? out : 0)) * dt));
      const q = n.rooms[0]; if (n.floorY(q) + .9 < n.waterY) { s.queen.hp -= dt * .55; s.queen.wet = 1; } else s.queen.wet = 0;
    }
  }

  // ---- big animals ----
  need(b) { return b.k === 'beetle' ? 8 : 12; }
  around(b) { const s = this.sim; let c = 0; for (const a of s.ants) if (a.job === SOLDIER && a.zone === 0 && !a.flip && Math.hypot(a.x - b.x, a.y - b.y) < b.r + 2.9) c += s.skills.jaws ? 1.5 : 1; return Math.floor(c); }
  bigNear(x, y, r) { let o = null, d = r; for (const b of this.big) if (b.st !== 'leave') { const q = Math.hypot(b.x - x, b.y - y); if (q < d) { d = q; o = b; } } return o; }
  addBeetle() {
    const s = this.sim; let p = null;
    const o = s.options.filter((q) => q.d > 9).sort((a, b) => b.busy - a.busy)[0];
    if (o) { const path = s.trails.path(s.trails.nodes.get(o.node)); const q = path[Math.floor(path.length * s.rng.range(.5, .72))]; if (q) p = [q[0], q[1]]; }
    if (!p) { const q = s.sources.filter((f) => f.store === 'food' && f.y > 7)[0]; p = q ? [q.x * .75, q.y * .75 + 1] : [s.rng.range(-9, 9), 13]; }
    p[1] = Math.max(6.5, p[1]);
    const sd = p[0] > 0 ? 1 : -1;
    const b = { id: this.id(), k: 'beetle', x: sd * 33, y: p[1] + 5, h: sd > 0 ? Math.PI : 0, v: 0, r: 1.25, nerve: 1, st: 'come', px: p[0], py: p[1], tx: p[0], ty: p[1], cd: 0, left: DAY * 1.5, n: 0, bite: 0 };
    this.big.push(b); s.emit('beetle', { x: p[0], y: p[1], id: b.id });
  }
  addSpider() {
    const s = this.sim, sd = s.rng.chance(.5) ? 1 : -1, g = s.map.doorG;
    const b = { id: this.id(), k: 'spider', x: sd * 34, y: 14, h: sd > 0 ? Math.PI : 0, v: 0, r: 1.9, nerve: 1, hunger: 1, ate: 0, st: 'come', px: sd * 3.6, py: g + 3.4, tx: sd * 3.6, ty: g + 3.4, cd: 2, left: 0, n: 0, bite: 0 };
    this.big.push(b); s.emit('spider', { x: b.px, y: b.py, id: b.id });
  }
  stepBig(b, dt) {
    const s = this.sim; b.cd -= dt; b.bite = Math.max(0, b.bite - dt); b.n = this.around(b);
    const go = (x, y, v) => { const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy); if (d < .2) { b.v = 0; return true; } s.turn({ get h() { return b.h; }, set h(q) { b.h = q; } }, dx, dy, dt * .5); b.v = v; b.x += dx / d * Math.min(v * dt, d); b.y += dy / d * Math.min(v * dt, d); return false; };
    if (b.st === 'leave') { const sd = b.x > 0 ? 1 : -1; go(sd * 39, b.y + 3, b.k === 'spider' ? 7 : 4); if (Math.abs(b.x) > 36) b.gone = 1; return; }
    if (b.st === 'come') { if (go(b.tx, b.ty, b.k === 'spider' ? 5 : 2.6)) { b.st = 'sit'; b.left = b.left || 1e9; } if (b.k === 'beetle' && b.y > 34) b.y = 34; }
    const need = this.need(b);
    if (b.n >= need) b.nerve -= dt * .15; else if (b.k === 'beetle' && b.n >= 4) b.nerve -= dt * .02; else b.nerve = Math.min(1, b.nerve + dt * .04);
    if (b.nerve <= 0) { b.st = 'leave'; s.stats.beaten++; s.emit('beaten', { k: b.k, x: b.x, y: b.y }); return; }
    if (b.k === 'beetle') {
      b.left -= dt; if (b.left <= 0) { b.st = 'leave'; return; }
      if (b.st === 'sit') { if (b.wait > 0) b.wait -= dt; else if (go(b.tx, b.ty, 1)) { b.wait = s.rng.range(1, 3.5); const w = s.trails.keeps && s.trails.blocked(b.px, b.py, .5) ? .3 : 1.2; b.tx = b.px + s.rng.range(-w, w); b.ty = b.py + s.rng.range(-w, w); } }
      if (b.cd <= 0) for (const a of s.ants) if (a.zone === 0 && !a.flip && Math.hypot(a.x - b.x, a.y - b.y) < b.r + (a.job === SOLDIER ? 1.1 : .75)) {
        a.flip = a.job === SOLDIER ? 1.6 : 3.4; a.carry = null; const d = Math.hypot(a.x - b.x, a.y - b.y) || 1; a.x += (a.x - b.x) / d * .9; a.y = Math.max(.5, a.y + (a.y - b.y) / d * .9);
        s.hurt(a, a.job === SOLDIER ? .6 : .75, 'beetle'); s.emit('flip', { x: a.x, y: a.y }); b.bite = .35; b.cd = b.n >= need ? 1.5 : .8; b.h = Math.atan2(a.y - b.y, a.x - b.x); break;
      }
      return;
    }
    // the spider
    if (b.st === 'sit' && (!s.night || b.hunger <= 0)) { b.st = 'leave'; s.emit('spiderleave', { fed: b.hunger <= 0 }); if (s.plug.want && s.wx.t !== 'storm') s.plug.want = false; if (b.hunger > 0) s.stats.beaten++; return; }
    if (b.st === 'sit' && b.cd > 0 && b.bite <= 0) { let d = Math.atan2(s.map.doorG - b.y, -b.x) - b.h; d = Math.atan2(Math.sin(d), Math.cos(d)); b.h += Math.max(-dt * 2.4, Math.min(dt * 2.4, d)); } // back to watching the door
    if (b.st === 'sit' && b.cd <= 0) {
      // she watches the door, and snaps at what is in front of her before she turns round for anybody behind
      const face = Math.atan2(s.map.doorG - b.y, -b.x); let best = null, bd = 6.5; for (const a of s.ants) if (a.zone === 0) { const dx = a.x - b.x, dy = a.y - b.y, r = Math.hypot(dx, dy); if (r > 5.5) continue; const d = r - (a.job === SOLDIER ? 0 : 1) + (1 - (dx * Math.cos(face) + dy * Math.sin(face)) / (r || 1)) * 1.6; if (d < bd) { bd = d; best = a; } }
      if (best) {
        b.h = Math.atan2(best.y - b.y, best.x - b.x); b.bite = .5; b.cd = b.n >= need ? 3.4 : 1.7;
        if (best.job === SOLDIER && s.rng.chance(.6)) { best.flip = 1.2; s.hurt(best, 1.5, 'spider'); s.emit('flip', { x: best.x, y: best.y }); }
        else { s.kill(best, 'spider'); b.ate++; b.hunger -= .1; s.emit('chomp', { x: best.x, y: best.y }); }
      } else {
        b.h = Math.atan2(s.map.doorG - b.y, -b.x); b.cd = 3;
        if (s.plug.p < .5) { const v = s.ants.filter((a) => a.zone === 1 && Math.abs(a.x) < 2.2 && Math.abs(a.y) < 4.5)[0]; if (v) { b.bite = .5; s.kill(v, 'spider'); b.ate++; b.hunger -= .1; s.emit('chomp', { x: 0, y: s.map.doorG }); } }
      }
    }
  }

  // ---- rival colonies ----
  openRaid(e) {
    const s = this.sim, n = s.nest, ls = n.rooms.filter((r) => r.kind === 'larder' && r.done).sort((a, b) => b.stock - a.stock); if (!ls.length) return;
    const r = ls[0], old = this.gaps.find((g) => g.rival === e.b && !g.shut && g.open);
    if (old) { old.n = this.scale(e.a); old.wave = e.t; return; }
    let sd = Math.sign(r.cx) || 1; if (this.gaps.some((g) => g.side === sd && !g.shut)) sd = -sd;
    const y0 = r.cy + s.rng.range(-3, 3), pts = []; let edge = 31;
    while (edge > 4 && !s.map.inside(sd * edge, y0)) edge -= .25;
    const ex = r.cx + sd * r.rx * .96, ey = r.cy - r.ry * .15;
    for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([sd * edge + (ex - sd * edge) * t, y0 + (ey - y0) * (t * t * (3 - 2 * t)) + Math.sin(t * 7) * .8 * (1 - t) * t * 4]); }
    let line = resample(pts, .5), cut = line.length;
    for (let i = 0; i < line.length; i++) if (n.isOpen(line[i][0] - sd * 1.1, line[i][1]) || n.isOpen(line[i][0], line[i][1])) { cut = i + 1; break; }
    line = line.slice(0, Math.max(2, cut)); const g = line[line.length - 1];
    this.gaps.push({ id: this.id(), side: sd, x: g[0], y: g[1], pts: line, dug: 0, t0: s.t, t1: e.t, open: false, shut: false, want: false, seal: 0, loot: 50, rival: e.b, n: this.scale(e.a), out: 0, cd: 0, wave: 0 });
    s.emit('scratch', { x: line[0][0], y: line[0][1], rival: e.b });
  }
  stepGap(g, dt) {
    const s = this.sim, n = s.nest;
    if (g.shut) return;
    if (!g.open) {
      const k = Math.floor((s.t - g.t0) / (g.t1 - g.t0) * g.pts.length), end = g.pts.length;
      while (g.dug < Math.min(k, end - 2)) { const p = g.pts[g.dug++]; n.carve(p[0], p[1], .95, null, false, g.rival + 1); }
      if (k >= end) { for (; g.dug < end; g.dug++) n.carve(g.pts[g.dug][0], g.pts[g.dug][1], 1, null, false, g.rival + 1); n.carve(g.x - g.side * .6, g.y, 1.05); g.open = true; g.out = g.n; s.emit('breach', { x: g.x, y: g.y, rival: g.rival, id: g.id }); g.wave = s.t + DAY * 1.2; }
      return;
    }
    if (g.out > 0) { g.cd -= dt; if (g.cd <= 0) { g.cd = .55; g.out--; const e = g.pts[0]; this.addFoe('raid', g.rival, 1, e[0], e[1], { gap: g.id }); } }
    else if (s.t > g.wave) { g.wave = s.t + DAY * 1.1; g.out = Math.ceil(g.n * .6); if (g.out) s.emit('wave', { x: g.x, y: g.y, rival: g.rival }); }
  }
  shutGap(g) {
    const s = this.sim, n = s.nest; g.shut = true; g.want = false; g.seal = 1;
    const k = Math.max(0, g.pts.length - 5);
    for (let i = k; i < g.pts.length; i++) n.carve(g.pts[i][0], g.pts[i][1], 1.25, (x, y) => !n.rooms.some((r) => inRoom(r, x, y, 1.01)), true);
    for (const f of this.foes) if (f.gap === g.id && f.st !== 'gone') f.trapped = 1;
    s.stats.sealed = (s.stats.sealed || 0) + 1; s.emit('sealed', { x: g.x, y: g.y });
  }
  startParty(n, rival) {
    const s = this.sim, src = s.sources.filter((q) => q.store === 'food' && q.amt > 5).sort((a, b) => b.amt - a.amt)[0]; if (!src) return;
    const sd = src.x > 0 ? 1 : -1; for (let i = 0; i < this.scale(n); i++) this.addFoe('party', rival, 0, sd * (31 + i * .7), Math.max(4, src.y + s.rng.range(-3, 3)), { src: src.id, trips: 3 });
    s.emit('party', { x: src.x, y: src.y, rival });
  }
  addFoe(kind, rival, zone, x, y, o) {
    const s = this.sim; this.foes.push({ id: this.id(), kind, rival, zone, x, y, h: x > 0 ? Math.PI : 0, v: 0, hp: 4, job: -1, st: 'go', carry: null, cd: 0, lane: s.rng.range(-1, 1), tx: 0, ty: 0, tm: 0, face: 0, room: 0, ...o });
  }
  foeNear(a, r) { let o = null, d = r; for (const f of this.foes) { if (f.zone !== a.zone || Math.abs(f.y - a.y) > 3.4) continue; const q = Math.hypot(f.x - a.x, f.y - a.y); if (q < d) { d = q; o = f; } } return o; }
  hit(f, d) { f.hp -= d; f.hurt = .3; if (f.hp <= 0 && !f.gone) { f.gone = 1; this.sim.stats.beaten++; this.sim.emit('foedown', { x: f.x, y: f.y, zone: f.zone, rival: f.rival }); } }
  stepFoe(f, dt) {
    const s = this.sim, n = s.nest; f.cd -= dt; f.hurt = Math.max(0, (f.hurt || 0) - dt); f.face = Math.max(0, f.face - dt); f.age = (f.age || 0) + dt;
    let e = null, ed = 1.05; for (const a of s.ants) { if (a.zone !== f.zone || a.dead) continue; const d = Math.hypot(a.x - f.x, a.y - f.y) - (a.job === SOLDIER ? .15 : 0); if (d < ed && (a.job === SOLDIER || (!f.carry && f.st !== 'back'))) { ed = d; e = a; } }
    if (e && (e.job === SOLDIER || s.t % 3 < 1.2)) { f.v = 0; s.turn(f, e.x - f.x, e.y - f.y, dt); if (f.cd <= 0) { f.cd = 1.15; f.face = .25; s.hurt(e, 1, 'rivals'); s.emit('clash', { x: (f.x + e.x) / 2, y: (f.y + e.y) / 2, zone: f.zone }); } return; }
    if (f.zone === 1) {
      const g = this.gaps.find((q) => q.id === f.gap), out = g ? g.pts[0] : [31, f.y];
      if (f.st === 'go') {
        let r = f.room && n.room(f.room);
        if (!r || r.stock < 1) { r = n.rooms.filter((q) => q.kind === 'larder' && q.stock >= 1).sort((p, q) => Math.hypot(p.cx - f.x, p.cy - f.y) - Math.hypot(q.cx - f.x, q.cy - f.y))[0]; if (!r) { f.st = 'back'; return; } f.room = r.id; s.spot(f, r); }
        const q = s.walkNest(f, n.roomField(r, s.t), f.tx, f.ty, dt);
        if (q < 0) { f.st = 'back'; return; }
        if (q) { f.tm += dt; if (f.tm > 1.1) { f.tm = 0; let k = 0; for (let i = 1; i < 5; i++) if (r.mix[i] > r.mix[k]) k = i; s.takeFood(1, r); f.carry = { k: 'food', look: k }; f.st = 'back'; s.stats.stolen++; s.emit('steal', { x: f.x, y: f.y }); } }
      } else {
        const q = s.walkNest(f, n.pointField(out[0], out[1], s.t), out[0], out[1], dt, .8);
        if (q > 0) f.gone = 1; else if (q < 0) { f.lost = (f.lost || 0) + dt; if (f.lost > 14) this.hit(f, 99); }
      }
      return;
    }
    if (f.kind === 'party') {
      const src = s.sources.find((q) => q.id === f.src), sd = f.x > 0 ? 1 : -1;
      if (f.st === 'go') { if (!src || src.amt <= 0 || f.age > DAY * 1.2) { f.st = 'back'; f.trips = 0; return; } if (Math.hypot(src.x - f.x, src.y - f.y) < src.r + .6) { f.v = 0; f.tm += dt; if (f.tm > 1.2) { f.tm = 0; src.amt--; if (src.amt <= 0 && !src.keep) { s.sources = s.sources.filter((q) => q !== src); s.emit('gone', { x: src.x, y: src.y }); } f.carry = { k: 'food', look: src.look }; f.st = 'back'; } } else s.walkLawn(f, src.x, src.y, dt, .3); }
      else if (s.walkLawn(f, sd * 30.6, f.y, dt, .5)) { if (--f.trips > 0) { f.carry = null; f.st = 'go'; } else f.gone = 1; }
    }
  }

  // ---- machines ----
  stepMower(dt) {
    const s = this.sim, m = this.mower; m.x += m.dir * m.v * dt; const g = m.lanes[m.pass], vac = m.k === 'vac', dg = s.map.doorG;
    for (const n of [...s.trails.nodes.values()]) if (n.z === 0 && Math.abs(n.x - m.x) < 2.4 && Math.abs(n.y - g) < m.w / 2 && Math.hypot(n.x, n.y - dg) > 2.6 && (vac || !s.onCloth(n.x, n.y))) s.trails.remove(n);
    for (const a of s.ants) if (a.zone === 0 && !a.mown && Math.abs(a.x - m.x) < 2 && Math.abs(a.y - g) < m.w / 2 && Math.hypot(a.x, a.y - dg) > 3 && !(!vac && s.onCloth(a.x, a.y))) { a.mown = 1; if (s.rng.chance(vac ? .7 : .5)) { s.kill(a, vac ? 'vac' : 'mower'); m.hit++; } else { a.flip = 2.5; a.carry = null; } }
    if (vac) for (const q of s.sources) if (!q.keep && !q.sucked && Math.abs(q.x - m.x) < 2 && Math.abs(q.y - g) < m.w / 2 && (q.type === 'crumbs' || q.type === 'seeds')) { q.sucked = 1; q.amt = Math.floor(q.amt * .4); if (q.amt < 1) q.amt = 1; }
    for (const f of this.foes) if (f.zone === 0 && Math.abs(f.x - m.x) < 2 && Math.abs(f.y - g) < m.w / 2) this.hit(f, 99);
    if (m.x * m.dir > 50) { m.pass++; m.dir = -m.dir; if (m.pass >= m.lanes.length) { this.mower = null; if (s.recall) s.trails.wipe(0, s.map.doorG, 3); for (const a of s.ants) a.mown = 0; for (const q of s.sources) q.sucked = 0; if (!m.hit) s.stats.beaten++; s.emit('mowed', { hit: m.hit, k: m.k }); s.trails.route(); } }
  }
  startPeck(k) {
    const s = this.sim, c = s.nest.rooms.filter((r) => r.done && r.kind !== 'queen').sort((a, b) => Math.abs(b.cx) + b.rx - Math.abs(a.cx) - a.rx).slice(0, 3); if (!c.length) return;
    const busy = c.filter((r) => s.brood.some((b) => b.room === r.id) || s.ants.filter((a) => a.zone === 1 && inRoom(r, a.x, a.y)).length > 2), r = s.rng.pick(busy.length ? busy : c), sd = Math.sign(r.cx) || 1; // she hears where it is busy
    this.peck = { room: r.id, side: sd, x: sd * ((s.map.halfWidth ? s.map.halfWidth(r.cy) : 30) + .2), y: r.cy, t: 11, n: 1 + k, hits: 0, beat: 0, st: 'knock' }; s.emit('peck', { x: r.cx, y: r.cy, id: r.id });
  }
  stepPeck(dt) {
    const s = this.sim, p = this.peck, r = s.nest.room(p.room); p.t -= dt; p.beat = Math.max(0, p.beat - dt);
    if (!r) { this.peck = null; return; }
    if (p.st === 'knock') { if (Math.floor((p.t + dt) / .9) !== Math.floor(p.t / .9)) { p.beat = .3; s.emit('knock', { x: p.x, y: p.y }); } if (p.t <= 0) { p.st = 'in'; p.t = .1; } return; }
    if (p.st === 'in') {
      if (p.t > 0) return; p.t = 2.6; p.n--; p.beat = .5; r.hole = 1; s.emit('beak', { x: r.cx + p.side * r.rx * .6, y: r.cy });
      const near = (q) => inRoom(r, q.x, q.y, 1.15) && (q.x - r.cx) * p.side > -r.rx * .35; let got = 0;
      for (const a of s.ants) if (a.zone === 1 && near(a) && got < 2) { s.kill(a, 'woodpecker'); got++; }
      if (got < 2) { const b = s.brood.find((q) => !q.by && near(q)); if (b) { b.dead = 1; got++; } }
      p.hits += got; if (!got || p.n <= 0) { p.st = 'away'; p.t = 1.5; if (!p.hits) s.stats.beaten++; s.emit('peckaway', { hits: p.hits }); }
      return;
    }
    if (p.t <= 0) this.peck = null;
  }
  save() { const o = {}; for (const k of ['events', 'big', 'foes', 'gaps', 'mower', 'peck', 'soon']) o[k] = this[k]; return o; }
  load(o) { Object.assign(this, o); }
}
export { RIVALS };
