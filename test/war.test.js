// The rules of the long war, without any drawing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { War, LEVELS } from '../src/war/rules.js';
import { Stroke } from '../src/war/brush.js';
import { PATCH, NP, PLACES, EDGE, GATHER, GUARD, DIG, KEEP, DOOR, POST, LARDER, QUEEN, NURSERY, room, hillOf, patchId, ekey } from '../src/war/places.js';

const P = patchId, HOME = P('Back lawn'), run = (w, s, dt = 1 / 30) => { for (let i = 0; i < s / dt; i++) w.step(dt); };
/** A war in which nobody but the player does anything. */
const quiet = (o = {}) => { const w = new War({ seed: 5, ...o }); w.S.bot = [0, 0, 0, 0]; w.scout = () => false; const o2 = w.hillOn(HOME, 1); if (o2 >= 0) { w.fall(o2, -1); w.S.ants = w.S.ants.filter((a) => a.c !== 1 || a.p !== HOME); w.S.prin = [1, 0, 0, 0]; } w.S.ev.at = 1e9; return w; };
const army = (w, p, c, n) => { for (let i = 0; i < n; i++) { const a = w.birth(w.nestsOf(c)[0], c, 1); a.p = a.b = p; [a.x, a.y] = w.spot(p); a.st = 'idle'; a.w = []; } w.count(); };

test('every place can be reached, and every border works both ways', () => {
  const seen = new Set([0]), q = [0]; for (const p of q) for (const n of EDGE[p].keys()) if (!seen.has(n)) { seen.add(n); q.push(n); } assert.equal(seen.size, PLACES);
  for (let a = 0; a < PLACES; a++) for (const [b, e] of EDGE[a]) { assert.ok(EDGE[b].has(a), `${a} and ${b}`); assert.ok(e.out.length && e.into.length); assert.equal(EDGE[b].get(a).wall, e.wall); }
  const w = quiet(); for (const n of ['Kitchen', 'Greenhouse', 'Old oak']) assert.ok(w.path(HOME, P(n)), `${n} can be walked to without digging`);
});
test('foragers follow a painted trail, claim the place and bring food home', () => {
  const w = quiet(), food = w.S.food[0]; assert.equal(w.stroke(GATHER, [HOME, P('Picnic')]), 1); run(w, 30); assert.equal(w.S.owner[P('Picnic')], 0); w.S.scent = 100; run(w, 60); assert.ok(w.S.food[0] > food - 30); assert.ok(w.base(P('Picnic'), 0, 0) >= 2);
});
test('nobody walks through a wall until it has been dug', () => {
  const w = quiet(), a = P('Pantry'), k = P('Flower bed'); assert.ok(!w.pass(a, k)); assert.equal(w.stroke(GATHER, [a, k]), 0); army(w, a, 0, 3); for (const x of w.S.ants) if (x.c === 1) x.dead = 1; assert.equal(w.stroke(DIG, [a, k]), 1); run(w, 14); assert.ok(w.pass(a, k));
});
test('idle foragers scout, and their trail is mild and grows with use', () => {
  const w = new War({ seed: 5 }); w.S.bot = [0, 0, 0, 0]; w.S.ev.at = 1e9; run(w, 9); const mild = Object.values(w.S.trails).filter((t) => t.c === 0 && t.mild); assert.ok(mild.length, 'a scout has left a trail'); assert.ok(mild[0].s < .35, 'it starts faint'); let top = 0, land = 1;
  for (let i = 0; i < 60; i++) { run(w, 2); for (const t of Object.values(w.S.trails)) if (t.c === 0 && t.mild) top = Math.max(top, t.s); land = Math.max(land, w.land[0]); } assert.ok(top > .4, `it grows with use, to ${top}`); assert.ok(top <= .6001, 'but never as strong as paint'); assert.ok(land > 1, 'and it leads to new ground');
});
test('painted scent is served before mild scent', () => {
  const w = quiet(), a = P('Picnic'), b = P('Veg patch'); w.S.trails[`0:${HOME}>${a}:0`] = { c: 0, a: HOME, b: a, k: GATHER, s: .6, acc: 0, n: 0, why: '', mild: 1 }; w.S.nests[HOME].acc = -1e9; w.S.nests[HOME].hat = 1e9; w.stroke(GATHER, [HOME, b]); let spare = 0; w.S.ants = w.S.ants.filter((x) => x.c || x.k || x.b !== HOME || spare++ < 3); w.count(); run(w, 8); assert.equal(w.base(b, 0, 0), 3); assert.equal(w.base(a, 0, 0), 0);
  w.stroke(GATHER, [HOME, a]); assert.ok(!w.S.trails[`0:${HOME}>${a}:0`].mild, 'painting over a mild trail makes it a painted one'); assert.equal(w.S.trails[`0:${HOME}>${a}:0`].s, 1);
});
test('keep out holds ants back', () => {
  const w = quiet(); w.stroke(KEEP, [HOME]); w.stroke(GATHER, [HOME, P('Picnic')]); run(w, 10); assert.equal(w.base(P('Picnic'), 0, 0), 0); run(w, 40); assert.ok(!w.kept(0, HOME));
});
test('guards drive a beetle away', () => { const w = quiet(), p = P('Sandpit'); army(w, p, 0, 14); run(w, 25); assert.ok(!w.S.wild[p]); assert.ok(w.here(p, 0, 1) > 0); run(w, 10); assert.equal(w.S.owner[p], 0); });
test('an anthill can be invaded room by room, down to the queen', () => {
  const w = quiet(), g = P('Greenhouse'); for (const a of w.S.ants) if (a.c === 2 && a.p < NP) a.dead = 1; army(w, g, 0, 26); w.S.scent = 100; const list = [g, room(g, DOOR), room(g, LARDER), room(g, QUEEN)], prin = w.S.prin[0]; w.S.food[2] = 50; assert.equal(w.stroke(GUARD, list), 3); run(w, 45);
  assert.equal(w.S.alive[2], 0, 'violet is out'); assert.ok(!w.S.nests[g]); assert.equal(w.S.prin[0], prin + 1); assert.ok(w.S.ants.every((a) => a.c !== 2)); assert.ok(w.S.ants.every((a) => a.p < NP || w.S.nests[hillOf(a.p)]), 'nobody is left in an anthill that is gone'); assert.equal(w.S.stats.queens, 1);
});
test('the player can lose, and win', () => {
  const lose = quiet(); lose.fall(HOME, 1); lose.step(.1); assert.equal(lose.S.over, -1); const win = quiet(); for (const n of ['Kitchen', 'Greenhouse', 'Old oak']) win.fall(P(n), 0); win.step(.1); assert.equal(win.S.over, 1);
});
test('a princess makes a second anthill, but only on held ground', () => {
  const w = quiet(), p = P('Picnic'); assert.ok(!w.settle(0, p)); w.S.owner[p] = 0; assert.ok(w.settle(0, p)); assert.equal(w.nestsOf(0).length, 2); assert.equal(w.S.owner[room(p, NURSERY)], 0); w.fall(HOME, 1); run(w, 2); assert.equal(w.S.over, 0, 'one anthill left is enough to go on');
});
test('two colonies can live in one square, and both find food there', () => {
  const w = new War({ seed: 5 }); assert.equal(w.hillsOn(HOME).length, 2, 'the back lawn starts with two anthills'); assert.deepEqual(w.hillsOn(HOME).map((h) => w.S.nests[h].c), [0, 1]); assert.equal(w.hillFor(HOME), -1);
  const q = quiet(), g = P('Greenhouse'); assert.ok(!q.canSettle(0, g), 'not without guards to cover her'); for (const a of q.S.ants) if (a.c === 2 && a.p < NP) a.dead = 1; army(q, g, 0, 12); for (const a of q.S.ants) if (a.dead) a.p = a.b = HOME; q.count(); assert.ok(q.settle(0, g)); assert.equal(q.hillsOn(g).length, 2); assert.equal(q.S.nests[q.hillOn(g, 2)].c, 2);
  run(q, 40, .1); assert.equal(q.S.owner[g], 0, 'the ground goes to whoever is stronger on it'); assert.ok(q.S.nests[q.hillOn(g, 2)], 'the other anthill is still there'); q.fall(q.hillOn(g, 2), 0); assert.equal(q.hillsOn(g).length, 1);
});
test('an anthill that is cut off starves', () => { const w = quiet(), g = P('Old oak'); w.S.owner[g] = 0; army(w, g, 0, 1); for (const a of w.S.ants) if (a.c === 3 && a.p < NP) a.dead = 1; run(w, 2, .1); const n = w.pop[3]; run(w, 70, .1); assert.ok(w.pop[3] < n - 2, `${n} to ${w.pop[3]}`); });
test('a saved war goes on exactly as it would have', () => {
  const a = new War({ seed: 11 }); a.S.bot[0] = 1; run(a, 240, .1); const b = War.load(JSON.parse(a.save())), c = War.load(JSON.parse(a.save())); run(b, 60, .1); run(c, 60, .1); assert.equal(b.save(), c.save()); for (const [k, v] of Object.entries(b.S)) assert.ok(v !== undefined && !Number.isNaN(v), k); assert.ok(b.land.reduce((x, y) => x + y) > 6);
});
test('old saves and odd keys do no harm', () => { const w = new War({ seed: 3 }), o = JSON.parse(w.save()); delete o.aim; delete o.look; const q = War.load(o); assert.doesNotThrow(() => run(q, 20, .1)); assert.ok(ekey(3, 1) === '1-3'); });
for (const level of Object.keys(LEVELS)) test(`whole wars on ${level} stay sound to the end`, () => {
  for (const seed of [2, 9]) { const w = new War({ level, seed }); w.S.bot[0] = 1; while (!w.S.over && w.S.t < 1500) { w.step(.1); w.events.length = 0; if (w.tick % 500) continue; assert.ok(w.S.ants.length < 520); for (const a of w.S.ants) { assert.ok(Number.isFinite(a.x + a.y), 'an ant is somewhere'); assert.ok(a.p >= 0 && a.p < PLACES); if (a.p < NP) assert.ok(Math.abs(a.x) < 24 && Math.abs(a.y) < 17, `${PATCH[a.p].n} ${a.x} ${a.y}`); } assert.ok(w.S.food.every((f) => f >= 0 && f <= 400)); assert.ok(w.S.scent >= 0); } }
});
test('a hurt queen does not heal while enemies are in her tunnels', () => {
  const w = quiet(), h = HOME + NP; w.settleNest(h, 1); const N = w.S.nests[h]; w.S.ants = w.S.ants.filter((a) => a.c === 0 && a.k); const a = w.S.ants[0]; a.p = a.b = room(h, POST); a.st = 'idle'; a.w = []; N.hp = 20; w.S.ants = [a]; w.S.nests[h].acc = -1e9; run(w, 5);
  assert.ok(N.hp <= 20, 'she stays hurt'); a.dead = 1; run(w, 5); assert.ok(N.hp > 20, 'then she heals');
});

// ---- the brush
const draw = (w, k, ...pts) => { const s = new Stroke(w, k, pts[0]); for (const q of pts.slice(1)) { const [a, b] = [s.tip, q]; for (let i = 1; i <= 30; i++) { const x = a.x + (b.x - a.x) * i / 30, y = a.y + (b.y - a.y) * i / 30, p = PATCH.findIndex((r) => inPoly(r.poly, x, y)); if (p >= 0) s.to({ p, z: 0, x, y }); } } return s; };
const inPoly = (l, x, y) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [d, e] = l[j]; if (b > y !== e > y && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
const at = (n, dx = 0, dy = 0) => ({ p: P(n), z: 0, x: PATCH[P(n)].x + dx, y: PATCH[P(n)].y + dy });

test('ants walk the very line that was drawn, bends and all', () => {
  const w = quiet(), s = draw(w, GATHER, at('Back lawn'), at('Back lawn', 3, -1), at('Picnic', 3, 1), at('Picnic', -2, 0)); assert.deepEqual(s.list, [HOME, P('Picnic')]); const cost = s.cost; assert.ok(cost > 5 && cost < 20); const had = w.S.scent; s.done(); assert.ok(Math.abs(had - cost - w.S.scent) < .01, 'and it costs what the bar said');
  const t = w.S.trails[`0:${HOME}>${P('Picnic')}:0`], line = [...t.line[0], ...t.line[1]]; assert.ok(line.some(([x]) => x > PATCH[HOME].x + 2.4)); let far = 0, seen = 0;
  for (let i = 0; i < 400; i++) { w.step(1 / 30); for (const a of w.S.ants) if (!a.c && !a.k && a.st === 'go' && a.w.length > 2 && a.p === P('Picnic') && a.y > PATCH[a.p].y + .6) { seen++; far = Math.max(far, Math.min(...line.map((v) => Math.hypot(v[0] - a.x, v[1] - a.y)))); } } assert.ok(seen > 5, 'somebody walked it'); assert.ok(far < 1.3, `they stay on it (${far.toFixed(2)})`);
});
test('a line drawn towards home works too, and the brush runs dry when the scent does', () => {
  const w = quiet(); draw(w, GATHER, at('Picnic'), at('Back lawn')).done(); assert.ok(w.S.trails[`0:${HOME}>${P('Picnic')}:0`], 'it leads out from the anthill');
  w.S.scent = 3; const s = draw(w, GUARD, at('Back lawn'), at('Picnic')); assert.ok(s.dry); assert.ok(s.cost <= 3.01); s.done(); assert.ok(w.S.scent >= 0);
});
test('a line never goes through a wall, only through the door', () => {
  const w = quiet(), s = draw(w, GUARD, at('Patio'), at('Kitchen', 3)); assert.deepEqual(s.list, [P('Patio'), P('Kitchen')]); const g = EDGE[P('Patio')].get(P('Kitchen')).out[0]; assert.ok(s.segs[0].pts.some((v) => v[0] === g[0] && v[1] === g[1]), 'by way of the gap');
  const u = draw(w, GUARD, at('Pantry'), at('Flower bed')); assert.ok(!u.list.includes(P('Flower bed')) || u.list.length > 2);
});
test('a pink line inside one square brings the guards to its end, and it can be rubbed out', () => {
  const w = quiet(); army(w, HOME, 0, 6); const e = at('Back lawn', -2.4, -1.5); draw(w, GUARD, at('Back lawn', 2, 0), e).done(); run(w, 14); const g = w.S.ants.filter((a) => !a.c && a.k && a.p === HOME); assert.ok(g.filter((a) => Math.hypot(a.x - e.x, a.y - e.y) < 2.6).length > g.length * .5, 'most stand there');
  assert.equal(w.S.marks.length, 1); assert.equal(w.rub(HOME, e.x, e.y), 1); assert.equal(w.S.marks.length, 0); const o = War.load(JSON.parse(w.save())); run(o, 1);
});
