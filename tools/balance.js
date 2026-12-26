// Plays whole years without graphics and prints how they went.
// Usage: node tools/balance.js [map|all] [care] [seeds] [level] [-v every event] [-t table only] [-from=1 first seed]
import { Sim } from '../src/sim/sim.js';
import { Bot } from '../src/sim/bot.js';
import { MAP_ORDER } from '../src/sim/maps.js';
import { DAY, STEP } from '../src/sim/constants.js';

const args = process.argv.slice(2), flags = args.filter((a) => a[0] === '-'), [m = 'all', care = '1', seeds = '3', level = 'normal'] = args.filter((a) => a[0] !== '-');
const v = flags.includes('-v'), table = flags.includes('-t'), from = +(flags.find((f) => f.startsWith('-from=')) || '=1').split('=')[1];
const SHOW = ['beetle', 'spider', 'breach', 'sealed', 'storm', 'mower', 'mowed', 'beaten', 'spiderleave', 'peck', 'peckaway', 'mould', 'mouldgone', 'party', 'picnic', 'feast', 'plugged', 'unplugged', 'wave', 'roomdone', 'clear'];
const mean = (a) => a.reduce((p, q) => p + q, 0) / Math.max(1, a.length), f1 = (n) => n.toFixed(1);

export function playYear(o, careN, onEvent) {
  const s = new Sim(o), b = new Bot(s, careN), first = {}, at = {}, dead = {}; let k = 0, d0 = 0, slow = 0, big = 0, worst = 0, food0 = 0, low = 0;
  while (s.phase === 'play' && k++ < 80000) {
    b.step(STEP); const t0 = performance.now(); s.step(STEP); const ms = performance.now() - t0; worst = Math.max(worst, ms);
    if (s.workers >= 200 || (s.workers > 120 && !big)) { if (s.workers >= 200) { slow += ms; big++; } }
    for (const e of s.events) {
      if (e.type === 'death') dead[e.why] = (dead[e.why] || 0) + 1;
      const n = e.type === 'store' ? 'food' : e.type === 'hatch' ? 'ant' : e.type === 'roomdone' ? 'room' : ''; if (n && !first[n]) first[n] = Math.round(s.t - DAY * .08);
      if (onEvent) onEvent(e, s);
    }
    s.events.length = 0; if (s.food < 1) food0 += STEP; if (s.options.some((q) => q.m > .3)) low += STEP;
    if (s.day !== d0) { d0 = s.day; at[d0] = [s.workers, Math.round(s.food), Math.round(s.dew), Math.round(s.shrooms)]; }
    if (!Number.isFinite(s.scent + s.food) || s.ants.some((a) => !Number.isFinite(a.x + a.y))) throw new Error('NaN');
  }
  return { s, b, first, at, dead, ms: big ? slow / big : 0, worst, food0, busy: low / s.t };
}

if (process.argv[1] && process.argv[1].endsWith('balance.js')) for (const map of m === 'all' ? MAP_ORDER : [m]) {
  const rs = [];
  for (let seed = from; seed < from + +seeds; seed++) {
    const r = playYear({ map, seed, level }, +care, v && ((e, s) => { if (SHOW.includes(e.type)) console.log('  day', (s.t / DAY + 1).toFixed(2), e.type, JSON.stringify(e.hits ?? e.hit ?? e.k ?? e.kind ?? '')); })), s = r.s; rs.push(r);
    if (table) continue;
    console.log(`${map} #${seed} care ${care} ${level}: ${s.phase} day ${s.day}, ants ${s.workers}, princesses ${s.princesses}, food ${s.food | 0}/${s.foodCap}, rooms ${s.nest.rooms.length}, beaten ${s.stats.beaten}, stolen ${s.stats.stolen}, looted ${s.stats.looted}, brood lost ${s.stats.brood || 0}, unstuck ${s.stats.unstuck || 0}, hungry ${r.food0 | 0}s, first ${JSON.stringify(r.first)}, dead ${JSON.stringify(r.dead)}, ${f1(r.ms)}/${f1(r.worst)} ms\n   ${Object.keys(r.at).filter((d) => [2, 5, 9, 15, 22, 27, 31, 36, 42, 47, 51, 56, 60].includes(+d)).map((d) => `${d}:${r.at[d].join('/')}`).join('  ')}`);
  }
  const won = rs.filter((r) => r.s.phase === 'flight'), day = (d) => { const a = rs.filter((r) => r.at[d]).map((r) => r.at[d]); return a.length ? `${Math.round(mean(a.map((q) => q[0])))} (${Math.round(mean(a.map((q) => q[1])))})` : '-'; };
  const P = won.map((r) => r.s.princesses);
  console.log(`| ${map} | ${care} | ${level} | ${won.length}/${rs.length} | ${[9, 22, 31, 42, 60].map(day).join(' | ')} | ${P.length ? `${f1(mean(P))} (${Math.min(...P)}-${Math.max(...P)})` : '-'} | ${rs.filter((r) => r.s.phase !== 'flight').map((r) => r.s.day).join(' ') || '-'} |`);
}
