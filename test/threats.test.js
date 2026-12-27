import test from 'node:test';
import assert from 'node:assert/strict';
import { colony, dug, put, run, until, paint, door, count, meal, trailTo, types, GATHER, GUARD, DIG, KEEP, DAY } from './helpers.mjs';

const guards = (n) => [10, 8, 30, n], RAID = 18;
const sitting = (b) => (s) => s.threats.big.some((q) => q.k === b && q.st === 'sit');
/** The same scene played with and without the answer. */
const beetle = (jobs, answer) => {
  const s = colony('lawn', { jobs }); meal(s, 2, 20, 400); trailTo(s, GATHER, 2, 20); run(s, 4); s.threats.addBeetle(); until(s, sitting('beetle'), 40);
  const b = s.threats.big[0], b0 = s.stats.brought; if (answer) answer(s, b); const t0 = s.t; let gone = 0; const log = run(s, 38, (q) => { if (!gone && (!q.threats.big.length || q.threats.big[0].st === 'leave')) gone = q.t - t0; });
  return { s, b, flips: types(log, 'flip'), lost: types(log, 'death'), got: s.stats.brought - b0, gone, beaten: types(log, 'beaten') };
};

test('beetle: ignored he flips ants, keep-out takes them round, eight guards drive him off, four do not', () => {
  const none = beetle(guards(0)), keep = beetle(guards(0), (s, b) => paint(s, KEEP, 0, [b.px - 1.5, b.py], [b.px + 1.5, b.py]));
  assert.ok(none.flips >= 8, `flips ${none.flips}`); assert.ok(keep.flips <= none.flips * .3, `${keep.flips} flips behind keep-out, ${none.flips} without`); assert.ok(keep.got > none.got, `${keep.got} / ${none.got}`);
  const g = beetle(guards(12), (s, b) => trailTo(s, GUARD, b.px, b.py)); assert.equal(g.beaten, 1); assert.ok(g.gone < 30, `took ${g.gone}`); assert.ok(g.lost <= 2);
  const few = beetle(guards(4), (s, b) => trailTo(s, GUARD, b.px, b.py)); assert.equal(few.beaten, 0);
});

const spider = (jobs, answer, seed = 1) => {
  const s = colony('lawn', { jobs, tod: .5, seed }); meal(s, -8, 12, 300); trailTo(s, GATHER, -8, 12); run(s, 2); const n = s.ants.length; s.threats.addSpider(); if (answer) answer(s, s.threats.big[0]);
  let gone = 0, atNight = false; const log = run(s, 30, (q) => { if (!gone && (!q.threats.big.length || q.threats.big[0].st === 'leave')) { gone = q.t; atNight = q.night; } }); return { s, eaten: n - s.ants.length, gone, atNight, beaten: types(log, 'beaten'), left: types(log, 'spiderleave') };
};
test('spider: she eats her fill at an open door, a plugged door outlasts her, twelve guards see her off', () => {
  const none = spider(guards(0)), plug = spider(guards(0), (s) => s.togglePlug()), fights = [1, 2, 3, 4, 5, 6].map((seed) => spider(guards(20), (s, b) => trailTo(s, GUARD, b.px, b.py + 1), seed)), won = fights.filter((g) => g.beaten); // one fight can go badly, so judge a few
  assert.ok(none.eaten >= 5, `eaten ${none.eaten}`); assert.ok(plug.eaten <= 2, `eaten behind the plug ${plug.eaten}`); assert.equal(plug.left, 1); assert.equal(plug.s.plug.want, false, 'the door opens again at sunrise');
  assert.ok(won.length >= 4, `beaten ${won.length} times in six`); for (const g of won) { assert.ok(g.atNight, 'driven off before sunrise'); assert.ok(g.eaten <= 4, `guards lost ${g.eaten}`); }
});

const raid = (jobs, answer, secs = 75, seed = 1) => {
  const s = colony('lawn', { jobs, food: 120, seed }); s.threats.openRaid({ k: 'raid', a: RAID, b: 0, t: s.t + 12 }); const g = s.threats.gaps[0]; until(s, () => g.open, 30);
  if (answer) answer(s, g); const log = run(s, secs, (q) => answer && answer.each && answer.each(q, g)); return { s, g, stolen: s.stats.stolen, killed: types(log, 'foedown'), lost: types(log, 'death'), log };
};
const hold = (s, g) => paint(s, GUARD, 1, [g.x - g.side * 3, g.y], [g.x - g.side * .8, g.y]);
test('rival raid: guards at the gap stop thieves, dig scent seals it for good', () => {
  const none = raid(guards(0)), seal = raid(guards(20), (s, g) => { hold(s, g); s.digAt(1, g.x, g.y); }), only = raid(guards(0), (s, g) => s.digAt(1, g.x, g.y));
  assert.ok(none.stolen >= RAID, `stolen ${none.stolen}`); assert.ok(!none.g.shut);
  assert.ok(seal.g.shut); assert.ok(seal.stolen <= RAID * .4, `stolen from guards ${seal.stolen}`); assert.ok(seal.killed >= 3);
  let lost = seal.lost; for (const seed of [2, 3, 4, 5, 6, 7, 8]) lost += raid(guards(20), (s, g) => { hold(s, g); s.digAt(1, g.x, g.y); }, 75, seed).lost; assert.ok(lost / 8 < 6, `lost ${lost} in eight raids`); // one fight can go badly, so judge a few
  assert.ok(only.g.shut && only.stolen < none.stolen, `sealing alone ${only.stolen}`); assert.equal(seal.s.threats.foes.length, 0, 'nobody left inside');
});
test('rival raid: a guard trail through the quiet gap brings loot home', () => {
  const f = (s, g) => hold(s, g); let painted = 0;
  f.each = (s, g) => { if (!g.out && !s.threats.foes.length && s.t - painted > 25 && s.t < g.wave - 8) { painted = s.t; s.scent = 100; paint(s, GUARD, 1, [g.x - g.side * 2, g.y], [g.x, g.y], ...[...g.pts].reverse().slice(1, 9)); } };
  let got = 0, lost = 0; for (const seed of [1, 2, 3, 4]) { painted = 0; const r = raid(guards(26), f, 70, seed); got += r.s.stats.looted; lost += r.log.filter((e) => e.type === 'death' && e.why === 'raid').length; } // luck decides a single raid, so judge a few
  assert.ok(got >= 40, `looted ${got}`); assert.ok(lost < got * .4, `lost ${lost} for ${got}`);
});
test('rival party: guards chase thieves off a meal on the ground', () => {
  const f = (g) => { const s = colony('greenhouse', { jobs: guards(16) }); meal(s, 9, 14, 90); s.threats.startParty(8, 0); if (g) trailTo(s, GUARD, 9, 13); run(s, 45); return s.sources.length ? s.sources[0].amt : 0; };
  const a = f(false), b = f(true); assert.ok(b > a + 4, `${b} left with guards, ${a} without`);
});

const storm = (when) => {
  const s = colony('lawn', { jobs: [16, 20, 20, 4], food: 60 }), low = dug(s, 'nursery', 14, -24, 4, 1.9); for (let i = 0; i < 8; i++) { const b = s.egg(false, 0, .1, i); b.room = low.id; b.x = low.cx - 2 + i * .5; b.y = s.nest.floorY(low) + .1; s.brood.push(b); }
  for (const r of s.nest.rooms) if (r.kind === 'nursery' && r !== low) r.cap = 40; const cellar = s.nest.rooms.filter((r) => r.kind === 'larder')[1]; put(cellar, 60);
  s.threats.events = [{ k: 'storm', t: s.t + 32, a: 1, b: 0, told: 0 }]; run(s, 12); if (when < 0) s.togglePlug(); run(s, 21); if (when > 0) { run(s, when); s.togglePlug(); } let top = -99, hp = 40, wet = 0;
  const log = run(s, 70, () => { top = Math.max(top, s.nest.waterY); hp = Math.min(hp, s.queen.hp); wet = Math.max(wet, count(s, (a) => a.wet > .5)); }); return { s, low, top, hp, wet, brood: types(log, 'brooddeath'), drowned: log.filter((e) => e.type === 'death').length, cellar: cellar.stock };
};
test('storm: plug early and the nest stays dry; too late and nurses carry the young up while ants float', () => {
  const early = storm(-1), late = storm(30), none = storm(0);
  assert.ok(early.top < early.s.nest.floorY(early.low) + 1, `water rose to ${early.top}`); assert.equal(early.brood, 0); assert.equal(early.s.plug.want, false, 'the door opens after the storm');
  assert.ok(late.top > early.top + 1.5 && late.top < none.top, `${early.top} ${late.top} ${none.top}`); assert.ok(late.brood <= 3, `late lost ${late.brood}`); assert.equal(late.hp, 40);
  assert.ok(late.s.brood.filter((b) => b.room === late.low.id).length <= 1, 'the young were moved upstairs');
  assert.ok(none.cellar < early.cellar - 10, `the flood spoils food in the cellar: ${none.cellar} against ${early.cellar}`); assert.ok(none.wet > 2, 'some of them float'); for (const r of [early, late, none]) assert.equal(r.drowned, 0, 'ants never drown');
  run(none.s, DAY * 1.2); assert.ok(none.s.nest.waterY < -30 || none.s.phase === 'lost', 'the water drains away');
});
test('the oak and the house cannot flood', () => { const s = colony('oak'); s.threats.events = [{ k: 'storm', t: s.t, a: 1, b: 0, told: 1 }]; run(s, 40); assert.equal(s.nest.water, 0); });

for (const [map, k] of [['lawn', 'mower'], ['house', 'vac']]) test(`${k}: keep-out on the door calls everybody in, trails are wiped`, () => {
  const go = (warned) => {
    const s = colony(map, { jobs: [8, 6, 50, 0] }); meal(s, -14, 11, 400); s.addSource('crumbs', 14, map === 'house' ? 18 : 10, 300); trailTo(s, GATHER, -14, 11); trailTo(s, GATHER, 14, map === 'house' ? 18 : 10); run(s, 9); const n = s.ants.length;
    s.threats.events = [{ k, t: s.t + 13, a: 0, b: 0, told: 0 }]; run(s, 2); if (warned) paint(s, KEEP, 0, [-1.4, s.map.doorG], [1.4, s.map.doorG]); run(s, 11.2); s.t += 0; const outside = count(s, (a) => a.zone === 0); run(s, 26);
    return { s, lost: n - s.ants.length, outside, left: [...s.trails.nodes.values()].filter((q) => q.t === GATHER && Math.hypot(q.x, q.y) > 5 && (map === 'house' || !s.onCloth(q.x, q.y)) && q.y > 4 && q.y < 12).length };
  };
  const a = go(false), b = go(true); assert.ok(a.lost >= 2, `lost ${a.lost} without warning`); assert.equal(b.lost, 0); assert.ok(b.outside <= 1, `${b.outside} still out`); assert.equal(a.left + b.left, 0, 'trails are gone');
});

test('mould: a second, lower larder and a gather stroke from one to the other', () => {
  const s = colony('lawn', { day: 24, food: 0 }), [top, low] = s.nest.rooms.filter((r) => r.kind === 'larder'); s.sources = []; low.stock = 0; low.mix = [0, 0, 0, 0, 0]; put(top, top.cap);
  assert.ok(until(s, () => top.mould > 0, DAY * 3) < DAY * 3, 'a full warm larder goes mouldy'); const had = s.food, t0 = s.t;
  assert.ok(paint(s, GATHER, 1, [top.cx, top.cy], [low.cx, low.cy])); assert.ok(until(s, () => top.stock < top.cap * .5, 60) < 60, `still ${top.stock}`);
  assert.ok(s.food > had - (s.t - t0) / DAY * s.eatRate - 12, 'no food got lost on the way'); s.scent = 100; assert.ok(until(s, () => top.mould === 0, DAY * 2.5) < Infinity, 'then the mould goes'); assert.equal(low.mould, 0);
  s.scent = 100; assert.ok(paint(s, GATHER, 1, [low.cx, low.cy], [top.cx, top.cy])); run(s, 1.5); assert.deepEqual(s.hauls, [[low.id, top.id]], 'painting back over it turns it round');
});

const peck = (clear) => {
  const s = colony('oak', { jobs: [14, 10, 20, 6] }), r = s.nest.rooms.find((q) => q.kind === 'nursery'); for (let i = 0; i < 10; i++) { const b = s.egg(false, 0, 0, i); b.room = r.id; b.x = r.cx - 3 + i * .5; b.y = s.nest.floorY(r) + .1; s.brood.push(b); }
  for (const q of s.nest.rooms) if (q.kind !== 'nursery' && q.kind !== 'queen') q.cx *= .5; const n = s.ants.length; run(s, 6); s.threats.startPeck(2); s.threats.peck.room = r.id; const p = s.threats.peck; if (clear) paint(s, KEEP, 1, [r.cx - 1, r.cy], [r.cx + 1, r.cy]);
  const log = run(s, 24); return { s, r, p, hits: p.hits, dead: n - s.ants.length, log };
};
test('woodpecker: keep-out empties the room, then the hole is patched', () => {
  const a = peck(false), b = peck(true); assert.ok(a.hits >= 2, `hits ${a.hits}`); assert.equal(b.hits, 0); assert.equal(b.dead, 0); assert.ok(b.r.hole > 0); assert.ok(until(b.s, () => b.r.hole === 0, 150) < 150, 'patched');
});
