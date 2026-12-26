import test from 'node:test';
import assert from 'node:assert/strict';
import { colony, run, Sim, Bot, STEP, DAY } from './helpers.mjs';

const print = (s) => JSON.stringify([s.t, s.rng.s, s.scent, s.food, s.dew, s.queen, s.plug, s.wx, s.stats, s.nest.water, s.nest.area, s.brood, s.ants.map((a) => [a.id, a.job, a.st, a.x, a.y, a.hp, a.carry]), s.threats.foes.length, s.threats.big, s.trails.nodes.size]);
/** Save, send it through text, load, and play both on side by side with the same player. */
function same(s, secs, what) {
  const q = Sim.load(JSON.parse(JSON.stringify(s.save()))); q.events.length = s.events.length = 0; assert.equal(print(q), print(s), what + ': at the moment of loading');
  const a = new Bot(s, 1), b = new Bot(q, 1);
  for (let k = 0; k < secs / STEP && s.phase === 'play'; k++) { a.step(STEP); s.step(STEP); b.step(STEP); q.step(STEP); s.events.length = q.events.length = 0; }
  assert.equal(print(q), print(s), what + `: ${secs} seconds later`);
}

test('a loaded game carries on exactly like the live one, at any moment of the year', () => {
  for (const [map, seed] of [['lawn', 1], ['greenhouse', 2]]) {
    const s = new Sim({ map, seed }), b = new Bot(s, 1), at = map === 'lawn' ? [1.2, 7.4, 8.5, 13.4, 18.4] : [9.5, 16.5, 21.5]; let raid = 0;
    for (const d of at) { while (s.t < (d - 1) * DAY) { b.step(STEP); s.step(STEP); s.events.length = 0; } if (s.threats.foes.length) raid++; same(s, 14, `${map} day ${d}`); }
  }
});
test('saving in the middle of a raid, a storm, a spider night and on the eve of the flight', () => {
  let s = colony('lawn', { jobs: [10, 10, 30, 16] }); s.threats.openRaid({ k: 'raid', a: 14, b: 1, t: s.t + 8 }); run(s, 14); assert.ok(s.threats.foes.length > 2); same(s, 30, 'raid');
  s = colony('lawn'); s.threats.events = [{ k: 'storm', t: s.t + 1, a: 1, b: 0, told: 0 }]; run(s, 25); assert.ok(s.nest.water > 1); same(s, 45, 'storm');
  s = colony('house', { tod: .6 }); s.threats.addSpider(); run(s, 9); same(s, 20, 'spider');
  s = colony('oak', { day: 59, tod: .9, jobs: [10, 10, 50, 10] }); for (let i = 0; i < 6; i++) s.spawnAnt(4, 0, s.nest.floorY(s.nest.rooms[0])); same(s, 40, 'flight eve'); assert.equal(s.phase, 'flight'); assert.equal(s.princesses, 6);
});
test('another year begins in the same nest', () => {
  const s = colony('lawn', { day: 59, tod: .9, jobs: [20, 20, 60, 20] }); s.threats.openRaid({ k: 'raid', a: 9, b: 0, t: s.t + 4 }); run(s, 35); assert.equal(s.phase, 'flight'); const rooms = s.nest.rooms.length;
  s.nextYear(24); assert.equal(s.year, 2); assert.equal(s.day, 1); assert.equal(s.phase, 'play'); assert.equal(s.ants.length, 24); assert.equal(s.nest.rooms.length, rooms); assert.ok(s.threats.events.length > 15); assert.equal(s.threats.foes.length, 0);
  const b = new Bot(s, 1); for (let k = 0; k < 12 * DAY / STEP; k++) { b.step(STEP); s.step(STEP); s.events.length = 0; } assert.equal(s.phase, 'play'); assert.ok(s.workers > 35, `${s.workers} ants`); same(s, 10, 'second year');
});
