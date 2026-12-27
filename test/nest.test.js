import test from 'node:test';
import assert from 'node:assert/strict';
import { colony, dug, run, until, paint, count, Sim, Bot, STEP, DAY, GATHER } from './helpers.mjs';
import { inRoom, INF, resample } from '../src/sim/nest.js';

const joined = (s, r) => s.nest.doorField(s.t)[s.nest.nearestOpen(r.cx, r.cy)] !== INF;

test('a founding colony digs its first nursery in about a minute', () => {
  for (const map of ['lawn', 'oak']) {
    const s = new Sim({ map, seed: 2 }), u = s.map.up ? 1 : -1; run(s, 3); assert.equal(typeof s.buildRoom('nursery', u > 0 ? -2 : -10, u > 0 ? 16.5 : -6.5, 4, 1.9), 'object');
    const t = until(s, () => s.nest.rooms.some((r) => r.kind === 'nursery' && r.done), 150); assert.ok(t > 30 && t < 95, `${map} took ${t}`);
  }
});

test('soil is carved outward from the tunnel: every bite touches a dug place', () => {
  const s = colony(); const r = s.buildRoom('farm', 18, -25, 4.5, 2); const site = s.nest.sites[0], bite = s.nest.digBite.bind(s.nest); let n = 0, loose = 0;
  s.nest.digBite = (q, b) => { n++; if (!s.nest.exposed(b)) loose++; return bite(q, b); };
  assert.ok(until(s, () => r.done, 200) < 200); assert.ok(n >= site.bites.length); assert.equal(loose, 0);
});

test('automatic tunnels join the nest and never cut through another room', () => {
  for (const map of ['lawn', 'oak', 'greenhouse', 'house']) for (let seed = 1; seed <= 6; seed++) {
    const s = new Sim({ map, seed }), n = s.nest, u = s.map.up ? 1 : -1; let made = 0;
    for (let k = 0; k < 400 && made < 11; k++) {
      const x = s.rng.range(-26, 26), y = u * s.rng.range(4, 31), rx = s.rng.range(3.2, 5.4), ry = s.rng.range(1.6, 2.4); if (n.canPlace(x, y, rx, ry)) continue; s.t++; n.now = s.t;
      const others = [...n.rooms], r = n.planRoom('larder', x, y, rx, ry, s.t), site = n.sites[0], line = resample(site.link, .3), first = others.find((o) => inRoom(o, line[0][0], line[0][1], 1.3)); made++;
      for (const o of others) if (o !== first) for (const [a, b] of line) assert.ok(!inRoom(o, a, b, 1), `${map} ${seed}: tunnel to ${r.id} cuts room ${o.id}`);
      for (const b of site.bites) n.digBite(site, b); s.t++; assert.ok(r.done); assert.ok(joined(s, r), `${map} ${seed}: room ${r.id} is not joined`);
    }
    assert.ok(made >= 5);
  }
});

test('a hand drawn tunnel is dug whichever way it was drawn, and joined up if it starts in plain soil', () => {
  for (const pts of [[[0, -5], [-8, -12]], [[-8, -12], [0, -5]], [[-12, -20], [-18, -22]]]) {
    const s = new Sim({ seed: 4 }); run(s, 2); assert.equal(typeof s.buildTunnel(pts), 'object'); assert.ok(until(s, () => !s.nest.sites.length, 240) < 240);
    for (const [x, y] of pts) assert.ok(s.nest.doorField(s.t)[s.nest.nearestOpen(x, y, null, 3)] !== INF, `${x},${y}`);
  }
});

test('nobody gets stuck in a crowded, tangled nest', () => {
  const s = colony('lawn', { jobs: [30, 40, 90, 40] }); let k = 0, made = 0;
  while (k++ < 300 && made < 12) { const x = s.rng.range(-26, 26), y = -s.rng.range(5, 31); if (!s.nest.canPlace(x, y, 4, 1.9)) { dug(s, ['larder', 'nursery', 'farm', 'dew'][made++ % 4], x, y, 4, 1.9); } }
  for (let i = 0; i < 6; i++) s.nest.tunnelNow([[s.rng.range(-20, 20), -s.rng.range(4, 28)], [s.rng.range(-20, 20), -s.rng.range(4, 28)]]);
  const P = new Map(); let stuck = 0, worst = '';
  run(s, DAY * 2, () => { for (const a of s.ants) { if (a.v <= 0 || a.st === 'swap') { P.delete(a.id); continue; } const p = P.get(a.id); if (!p || p.st !== a.st || p.tx !== a.tx) P.set(a.id, { st: a.st, tx: a.tx, x: a.x, y: a.y, t: s.t }); else if (s.t - p.t > 4) { if (Math.hypot(a.x - p.x, a.y - p.y) < .8) { stuck++; worst = `${a.st} at ${a.x.toFixed(1)},${a.y.toFixed(1)}`; } P.delete(a.id); } } });
  assert.ok(stuck <= 1, `${stuck} stuck, last ${worst}`); assert.ok((s.stats.unstuck || 0) <= 2, `safety net used ${s.stats.unstuck}`);
});

test('ants cut off by a filled tunnel dig themselves back in', () => {
  const s = colony(), a = s.ants[20]; s.nest.carve(24, -28, 1.2); a.x = 24; a.y = -28; a.st = 'idle'; a.room = 0; a.zone = 1;
  assert.ok(until(s, () => { const c = s.nest.cellAt(a.x, a.y); return s.nest.doorField(s.t)[c] !== INF; }, 40) < 40);
});

test('idle ants spread out instead of piling up', () => {
  const s = colony('lawn', { jobs: [10, 10, 60, 20] }); s.sources = []; run(s, 45); const idle = s.ants.filter((a) => a.st === 'idle' && a.v === 0); let close = 0;
  for (const a of idle) if (idle.some((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < .08)) close++;
  assert.ok(idle.length > 30 && close < idle.length * .25, `${close} of ${idle.length} share a spot`);
});

test('changing hats never loses food', () => {
  const s = colony('lawn', { jobs: [6, 6, 40, 6], food: 50, tod: .03 }); s.sources = []; s.addSource('crumbs', -6, 10, 200); paint(s, GATHER, 0, [0, 1.6], [-6, 10]); run(s, 9);
  const eaten0 = s.stats.eaten, total = () => s.food + s.sources.reduce((q, r) => q + (r.store === 'food' ? r.amt : 0), 0) + s.ants.filter((a) => a.carry && a.carry.k === 'food').length + s.stats.eaten - eaten0, t0 = total();
  assert.ok(count(s, (a) => a.carry) > 3); s.setSplit([.4, .3, 0, .3]); run(s, 24); assert.ok(Math.abs(total() - t0) < 1.01, `${t0} became ${total()}`); assert.equal(s.jobCounts()[2], 0);
});

test('a big nest is cheap to run', () => {
  const s = colony('lawn', { jobs: [50, 30, 150, 70], food: 60 }), b = new Bot(s, 1); for (const [x, y] of [[-20, -10], [20, -10], [-18, -22], [20, -24], [0, -26]]) dug(s, 'larder', x, y, 4.5, 2);
  for (let i = 0; i < 40; i++) { const e = s.egg(false, i % 2, .1, i); s.brood.push(e); } s.threats.openRaid({ k: 'raid', a: 20, b: 0, t: s.t + 15 });
  // processor time, and the middle one of fifteen stretches: other programs on the machine must not decide this
  const part = []; for (let j = 0; j < 15; j++) { const c0 = process.cpuUsage(); for (let k = 0; k < 100; k++) { b.step(STEP); s.step(STEP); s.events.length = 0; } const c = process.cpuUsage(c0); part.push((c.user + c.system) / 1e5); }
  const ms = part.sort((p, q) => p - q)[7]; assert.ok(s.ants.length > 270); assert.ok(ms < 3, `${ms.toFixed(2)} ms a step`);
});
