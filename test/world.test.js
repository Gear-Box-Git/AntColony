import test from 'node:test';
import assert from 'node:assert/strict';
import { colony, run, Sim, Bot, STEP, DAY } from './helpers.mjs';
import { MAPS, propGap } from '../src/sim/maps.js';

test('food never lies inside a prop, on a leaf, under a tool or on the picnic cloth', () => {
  for (const map of Object.keys(MAPS)) for (let seed = 1; seed <= 12; seed++) {
    const s = new Sim({ map, seed }); for (let d = 0; d < 4; d++) { s.t += DAY * 8; s.dailyFood(); }
    for (const q of s.sources) if (!q.keep) for (const p of s.map.props) assert.ok(propGap(s.map, p, q.x, q.y) > q.r, `${map} ${seed}: ${q.type} on ${p.k}`);
    s.startPicnic && s.map.id === 'lawn' && s.startPicnic(); if (s.picnic) for (const q of s.sources) assert.ok(q.picnic || q.keep || !s.onCloth(q.x, q.y), `${q.type} under the cloth`);
  }
});
test('rooms of a new nest lie inside the trunk, the wall and the soil', () => {
  for (const map of Object.keys(MAPS)) { const s = new Sim({ map }); for (const r of s.nest.rooms) for (let a = 0; a < 6.3; a += .4) assert.ok(s.map.inside(r.cx + Math.cos(a) * r.rx, r.cy + Math.sin(a) * r.ry), `${map} ${r.kind}`); }
});
test('winter: the larder feeds the sleepers, and nobody sleeps in the greenhouse', () => {
  const s = colony('lawn', { jobs: [20, 20, 40, 20], food: 0 }), l = s.nest.rooms.filter((r) => r.kind === 'larder'); l[1].stock = l[1].cap; const had = s.food; s.nextYear(100); assert.ok(Math.abs(had - s.food - 35) < 3, `ate ${had - s.food}`); assert.equal(s.workers, 100);
  const g = colony('greenhouse', { food: 50 }), f = g.food; g.nextYear(40); assert.ok(g.food >= f - 1);
});
test('a careless player struggles but lasts well past day 15', () => {
  for (const map of ['lawn', 'house']) { const s = new Sim({ map, seed: 5 }), b = new Bot(s, 0); while (s.phase === 'play' && s.day < 18) { b.step(STEP); s.step(STEP); s.events.length = 0; } assert.equal(s.day, 18); assert.ok(s.workers < 60); }
});
test('a player who does nothing at all still has a queen on day 10', () => { const s = new Sim({ map: 'lawn', seed: 6 }); run(s, DAY * 9.5); assert.equal(s.phase, 'play'); });
test('alerts speak to people', () => {
  const s = colony('lawn', { jobs: [8, 8, 20, 12] }); s.threats.addBeetle(); run(s, 14); const t = s.alerts.map((a) => a.text).join(' '); assert.match(t, /beetle|Keep out/); assert.doesNotMatch(t, /\b0\b/);
});
