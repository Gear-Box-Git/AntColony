// Plays whole long wars without graphics. node tools/war-balance.js [level|all] [wars] [player|idle] [-v]
// "player" gives your side the same head as the rivals, but at your own full speed of growth. "idle" does nothing at all.
import { War, LEVELS } from '../src/war/rules.js';
const args = process.argv.slice(2), [lv = 'all', n = '6', who = 'player'] = args.filter((a) => a[0] !== '-'), v = args.includes('-v');
export function playWar(level, seed, who = 'player', dt = .1, most = 5400) {
  const w = new War({ level, seed }), log = {}; w.S.bot[0] = who === 'player' ? 1 : 0; let worst = 0;
  while (!w.S.over && w.S.t < most) { const t0 = performance.now(); w.step(dt); worst = Math.max(worst, performance.now() - t0); for (const e of w.events) { log[e.type] = (log[e.type] || 0) + 1; if (v && ['fall', 'settle', 'house', 'over', 'princess'].includes(e.type)) console.log('   ', Math.round(w.S.t), e.type, JSON.stringify(e)); } w.events.length = 0; }
  return { w, log, worst };
}
if (process.argv[1].endsWith('war-balance.js')) for (const level of lv === 'all' ? Object.keys(LEVELS) : [lv]) {
  const t0 = Date.now(), R = []; for (let s = 1; s <= +n; s++) { const r = playWar(level, s * 7919, who); R.push(r); const S = r.w.S; if (v || args.includes('-l')) console.log(level, s, S.over, 'min', (S.t / 60).toFixed(1), 'alive', S.alive.join(''), 'land', S.hist.filter((_, i) => i % 24 === 0).map((h) => h.join('/')).join(' '), 'pop', r.w.pop.join('/'), 'food', S.food.map(Math.round).join('/')); }
  const won = R.filter((r) => r.w.S.over > 0), lost = R.filter((r) => r.w.S.over < 0), mins = (l) => l.map((r) => Math.round(r.w.S.t / 60)).sort((a, b) => a - b).join(' ');
  console.log(`${level} ${who}: won ${won.length}/${R.length} (minutes ${mins(won)}), lost ${lost.length} (${mins(lost)}), unfinished ${R.length - won.length - lost.length}, slowest step ${Math.max(...R.map((r) => r.worst)).toFixed(1)} ms, took ${Date.now() - t0} ms`);
}
