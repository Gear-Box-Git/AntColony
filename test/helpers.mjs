// Little scenes for the tests: a grown colony with a few rooms, a calm calendar, and shortcuts for painting.
import { Sim } from '../src/sim/sim.js';
import { Bot } from '../src/sim/bot.js';
import { DAY, STEP, GATHER, GUARD, DIG, KEEP } from '../src/sim/constants.js';
export { Sim, Bot, DAY, STEP, GATHER, GUARD, DIG, KEEP };

/** A colony of [nurses, diggers, foragers, guards] on a given day, with nothing planned to go wrong. */
export function colony(map = 'lawn', { seed = 1, jobs = [8, 8, 24, 0], day = 20, tod = .1, food = 60, rooms = true, level, skills } = {}) {
  const s = new Sim({ map, seed, level, skills }), q = s.nest.rooms[0], u = s.map.up ? 1 : -1;
  s.threats.events = []; s.t = (day - 1 + tod) * DAY; s.nest.now = s.t; s.ants = []; s.brood = [];
  jobs.forEach((n, j) => { for (let i = 0; i < n; i++) s.spawnAnt(j, q.cx + s.rng.range(-3, 3), s.nest.floorY(q) + .1).age = 9; });
  const all = jobs.reduce((a, b) => a + b, 0); s.split = jobs.map((n) => n / all);
  if (rooms) { dug(s, 'nursery', -11, u * 6, 4, 1.9); dug(s, 'larder', 9, u * 16, 5, 2.2); dug(s, 'dew', -9, u * 14, 3.6, 1.8); }
  const l = s.nest.rooms.find((r) => r.kind === 'larder'); l.stock = 0; l.mix = [0, 0, 0, 0, 0]; put(l, Math.min(food, l.cap));
  s.dewBase = 14; run(s, 3); s.events.length = 0; return s;
}
export function dug(s, kind, x, y, rx, ry) {
  const r = s.nest.planRoom(kind, x, y, rx, ry), site = s.nest.sites.find((q) => q.room === r.id);
  for (const b of site.bites) s.nest.digBite(site, b); return r;
}
export function put(r, n) { r.stock += n; r.mix[0] += n; }
export function run(s, secs, each) {
  const log = []; for (let k = Math.round(secs / STEP); k > 0 && s.phase === 'play'; k--) { s.step(STEP); if (each && each(s) === true) return log; for (const e of s.events) log.push(e); s.events.length = 0; } return log;
}
/** Steps until the test is true. Returns the seconds it took, or Infinity. */
export function until(s, test, most = 60) { const t0 = s.t; run(s, most, () => test(s) === true); return test(s) ? s.t - t0 : Infinity; }
export function paint(s, type, zone, ...pts) { s.paintBegin(type, zone, pts[0][0], pts[0][1]); for (const p of pts.slice(1)) if (s.paintMove(p[0], p[1]) !== 'ok') break; return s.paintEnd(); }
export function door(s) { return [0, s.map.doorG]; }
export const count = (s, f) => s.ants.filter(f).length;
export const types = (log, t) => log.filter((e) => e.type === t).length;
/** Only this one meal on the ground. */
export function meal(s, x, y, amt = 80, type = 'crumbs') { s.sources = []; s.grid = null; return s.addSource(type, x, y, amt); }
/** Paint a gather trail the way ants would walk it. */
export function trailTo(s, type, x, y) { return paint(s, type, 0, door(s), ...s.lawnPath(0, s.map.doorG, x, y)); }
