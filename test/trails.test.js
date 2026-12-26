import test from 'node:test';
import assert from 'node:assert/strict';
import { colony, run, until, paint, door, count, meal, trailTo, GATHER, GUARD, KEEP, Sim, DAY } from './helpers.mjs';

const out = (s) => count(s, (a) => a.job === 2 && ['out', 'trail', 'reach', 'pick'].includes(a.st));
const tip = (s) => { run(s, .6); return s.tips.map((t) => t.msg); };

test('idle foragers answer a fresh trail within a second', () => {
  const s = colony(); meal(s, -6, 10); run(s, 1); trailTo(s, GATHER, -6, 10);
  assert.ok(until(s, () => out(s) >= 5, 5) <= 1, 'five should have set off');
});

test('the very first trail brings crumbs home inside 25 seconds', () => {
  for (const map of ['lawn', 'oak', 'greenhouse', 'house']) {
    const s = new Sim({ map, seed: 3 }), f = s.sources.find((q) => q.first); run(s, 3); trailTo(s, GATHER, f.x, f.y);
    assert.ok(until(s, () => s.stats.brought > 0, 40) < 22, map);
  }
});

test('a good trail carries roughly 30 crumbs a minute at 86 ants', () => {
  const s = colony('lawn', { jobs: [14, 6, 48, 18] }); meal(s, -8, 15, 400); trailTo(s, GATHER, -8, 15); run(s, 20);
  const b = s.stats.brought; run(s, 60); const rate = s.stats.brought - b;
  assert.ok(rate >= 24 && rate <= 50, `rate ${rate}`);
});

test('busy trails keep themselves up, quiet ones fade in about a minute', () => {
  const s = colony('lawn', { jobs: [10, 6, 44, 6] }); meal(s, -8, 14, 900); s.addSource('crumbs', 12, 16, 1);
  trailTo(s, GATHER, -8, 14); run(s, 100); assert.ok(s.options.some((o) => o.s.x === -8 && o.m > .3), 'the busy one is still strong');
  const q = colony(); q.sources = []; paint(q, GATHER, 0, door(q), [6, 12]);
  const t = until(q, () => [...q.trails.nodes.values()].every((n) => n.s < .12), 200); assert.ok(t > 45 && t < 90, `quiet for ${t}`);
});

test('strokes from the food to the nest work, and so do branches, crossings and joins', () => {
  let s = colony(); meal(s, -7, 11); paint(s, GATHER, 0, [-7, 11], [-3, 6], door(s)); run(s, 1); assert.equal(s.options.length, 1, 'reversed');
  s = colony(); meal(s, -8, 14); s.addSource('crumbs', 6, 14, 50); paint(s, GATHER, 0, door(s), [-1, 8], [-8, 14]); paint(s, GATHER, 0, [-1, 8], [6, 14]); run(s, 1); assert.equal(s.options.length, 2, 'branch');
  s = colony(); meal(s, -8, 14); paint(s, GATHER, 0, [-8, 14], [-4, 9]); run(s, .6); assert.equal(s.options.length, 0);
  assert.ok(tip(s).includes('Not joined to the nest')); paint(s, GATHER, 0, door(s), [-4, 9]); run(s, 1); assert.equal(s.options.length, 1, 'joined');
  s = colony(); meal(s, 9, 9); paint(s, GATHER, 0, door(s), [0, 12]); paint(s, GATHER, 0, [-8, 7], [9, 8.4]); run(s, 1); assert.equal(s.options.length, 1, 'crossing');
});

test('stronger and shorter trails are chosen more often', () => {
  const s = colony('lawn', { jobs: [4, 4, 40, 0] }); meal(s, -5, 8, 300); s.addSource('crumbs', 9, 22, 300);
  trailTo(s, GATHER, -5, 8); trailTo(s, GATHER, 9, 22); run(s, 40); const [a, b] = s.sources; assert.ok(300 - a.amt > (300 - b.amt) * 1.3 && b.amt < 298, `${300 - a.amt} against ${300 - b.amt}`);
});

test('ants get lost when a trail is too faint', () => {
  const s = colony('lawn', { jobs: [4, 4, 12, 0] }); meal(s, -14, 24, 200); trailTo(s, GATHER, -14, 24); run(s, 5.5);
  for (const n of s.trails.nodes.values()) if (Math.hypot(n.x, n.y) > 9) n.s = .06;
  assert.ok(run(s, 8).some((e) => e.type === 'lost?')); assert.ok(until(s, () => count(s, (a) => a.zone === 0 && a.st !== 'scout') === 0, 40) < 40, 'and find their way home again');
});

test('keep-out on a trail sends everybody round it', () => {
  const s = colony(); meal(s, 0, 20, 300); trailTo(s, GATHER, 0, 20); paint(s, KEEP, 0, [-1, 10], [1, 10]); run(s, 3);
  let near = 9; run(s, 40, () => { for (const a of s.ants) if (a.zone === 0 && a.st !== 'scout') near = Math.min(near, Math.hypot(a.x, a.y - 10)); });
  assert.ok(s.stats.brought > 10, `brought ${s.stats.brought}`); assert.ok(near > 1.6, `someone came within ${near}`);
});

test('every trail that does not work says why in plain words', () => {
  let s = colony(); s.sources = []; paint(s, GATHER, 0, door(s), [4, 9]); assert.deepEqual(tip(s), ['Nothing here to gather']);
  s = colony(); meal(s, -6, 10); trailTo(s, GATHER, -6, 10); for (const r of s.nest.rooms) if (r.kind === 'larder') r.stock = r.cap; assert.deepEqual(tip(s), ['Larder is full']);
  s = colony('lawn', { jobs: [5, 5, 0, 5] }); meal(s, -6, 10); trailTo(s, GATHER, -6, 10); assert.deepEqual(tip(s), ['No foragers']);
  s = colony(); meal(s, -6, 10, 20, 'leaf'); trailTo(s, GATHER, -6, 10); assert.deepEqual(tip(s), ['Needs a mushroom farm']);
  s = colony(); meal(s, -6, 10); trailTo(s, GATHER, -6, 10); s.plug = { want: true, p: 1 }; assert.deepEqual(tip(s), ['The door is plugged']);
  s = colony(); meal(s, -6, 10); trailTo(s, GATHER, -6, 10); paint(s, KEEP, 0, [-1, 1.6], [1, 1.6]); assert.ok(tip(s).includes('Everyone is called in'));
  s = colony(); meal(s, -6, 10); trailTo(s, GATHER, -6, 10); for (const n of s.trails.nodes.values()) n.s = .08; assert.ok(tip(s).includes('Too faint'));
  s = colony(); paint(s, GUARD, 0, door(s), [5, 8]); assert.deepEqual(tip(s), ['No guards yet']);
  s = colony(); const [a, b] = s.nest.rooms.filter((r) => r.kind === 'larder'); paint(s, GATHER, 1, [a.cx, a.cy], [a.cx - 4, a.cy]); assert.deepEqual(tip(s), ['Join two larders to move food']); assert.ok(b);
});

test('a long trail to the cookie leaves clearly less for guards', () => {
  const s = colony(); s.scent = 100; trailTo(s, GATHER, 11, 24); assert.ok(s.scent < 76 && s.scent > 50, `left ${s.scent}`); run(s, DAY); assert.ok(s.scent > 95, 'but a day brings it back');
});
