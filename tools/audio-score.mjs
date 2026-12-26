// Prints and checks the written music. node tools/audio-score.mjs [piece] [--play mode]
// Checks: bar lengths, every bar has a chord, strong or long melody notes belong to the chord, leaps, range.
import { PIECES } from '../src/audio/score.js';
import { Band } from '../src/audio/band.js';
const NM = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], nm = (m) => NM[m % 12] + (Math.floor(m / 12) - 1), only = process.argv[2]; let bad = 0;
for (const [k, p] of Object.entries(PIECES)) {
  if (only && only !== k && only !== 'all') continue; const n = p.beats || 8; console.log(`\n== ${k} key ${p.key ?? '(season)'} bpm ${p.bpm ?? '(season)'} form ${p.form.join(' ')}`);
  for (const [sn, s] of Object.entries(p.sec)) {
    if (s.mel && s.mel.length !== s.ch.length) { bad++; console.log(`!! ${sn}: ${s.mel.length} melody bars, ${s.ch.length} chord bars`); } let prev = null;
    s.ch.forEach((c, b) => {
      const M = s.mel ? s.mel[b] : [], f = []; if (s.mel && M.len !== n) f.push(`LENGTH ${M.len}`);
      for (const [qi, q] of (M || []).entries()) { const nx = M[qi + 1], res = nx && q.m > nx.m && q.m - nx.m < 3;
        const c1 = c[Math.min(c.length - 1, Math.floor(q.t / (n / c.length)))], inC = c1.pcs.includes(q.m % 12);
        if (!inC && (q.d >= 3 || (q.t % 4 === 0 && q.d >= 2))) f.push(`${nm(q.m)} not in ${c1.name}${q.d >= 3 && !res ? ' LONG' : res ? ' (leans, resolves down)' : ' (passing)'}`);
        if (prev && Math.abs(q.m - prev) > 9) f.push(`leap ${nm(prev)}-${nm(q.m)}`); prev = q.m;
      }
      if (f.some((x) => /LENGTH|LONG/.test(x))) bad++;
      console.log(`${sn.padEnd(3)} ${String(b + 1).padStart(2)} ${c.map((x) => x.name).join(' ').padEnd(12)} ${(M || []).map((q) => nm(q.m) + (q.d > 1 ? ':' + q.d : '')).join(' ').padEnd(44)} ${f.join('; ')}`);
    });
  }
}
// Arranged output: accompaniment, bass and doublings against the chord, for every map.
const base = { screen: 'play', season: 0, map: 'lawn', night: 0, storm: 0, tension: 0, ants: 160, speed: 1 }; let clash = 0, tot = 0;
for (const map of ['lawn', 'oak', 'greenhouse', 'house']) for (const st of [{ screen: 'title' }, {}, { season: 1 }, { season: 2 }, { night: 1 }, { night: 1, season: 2 }, { storm: 1 }, { spider: 1, tension: .8 }, { raid: 1, tension: .8 }, { screen: 'flight' }, { screen: 'result' }]) {
  const B = new Band(3), lo = {}, hi = {}; let mv = 0, nb = 0, pv = null;
  for (let i = 0; i < 140; i++) {
    const o = B.next({ ...base, map, ...st }); nb++; if (B.vp && pv) mv += B.vp.reduce((a, x, j) => a + Math.abs(x - pv[j]), 0) / 3; pv = B.vp && [...B.vp];
    for (const q of o.notes) { if (q.dr) continue; lo[q.i] = Math.min(lo[q.i] ?? 999, q.m); hi[q.i] = Math.max(hi[q.i] ?? 0, q.m); if (!Number.isFinite(q.m + q.t + q.d + q.v)) throw Error('NaN ' + JSON.stringify(q)); if (/bass|uke|strings/.test(q.i) && !q.lead) { tot++; const pc = ((q.m - o.key) % 12 + 12) % 12; if (!o.ch.some((c) => c.pcs.includes(pc) || c.bass === pc)) clash++; } }
  }
  if (!only || only === 'all') console.log(map.padEnd(10), JSON.stringify(st).padEnd(32), 'voice move/bar', (mv / nb).toFixed(2), Object.keys(lo).map((i) => `${i} ${nm(lo[i])}-${nm(hi[i])}`).join(', '));
}
console.log(`\nbad bars: ${bad}; accompaniment notes outside the chord: ${clash}/${tot} (bass passing tones expected)`);
