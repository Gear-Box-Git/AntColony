// Turns the score into notes, one bar at a time: chooses what to play from the game state, orchestrates it, varies repeats.
// Pure (no WebAudio), so tools can print and check it.
import { PIECES, SEASONS } from './score.js';
import { chord, jazz, voice, near, rng } from './theory.js';
// Loudness trim per piece, so the score sits at one level and storms and raids do not shout.
const TRIM = { storm: .74, raid: .84, night: 1.12, flight: .94, sneak: .9, result: 1.25, lament: 1.3 };
const DANGER = { storm: 1, sneak: 1, raid: 1 };
// [step, voice 0-2 or 9 = strum all, velocity], one bar of eighths
const COMP = {
  chick: [[[2, 9, .8], [6, 9, .8]], [[2, 9, .8], [6, 9, .75], [7, 9, .4]]],
  strum: [[[0, 9, .5], [2, 9, .85], [3, 9, .4], [6, 9, .85], [7, 9, .45]], [[1, 9, .4], [2, 9, .85], [5, 9, .4], [6, 9, .8]]],
  roll: [[[0, 0, .7], [1, 1, .5], [2, 2, .65], [3, 1, .5], [4, 0, .65], [5, 1, .5], [6, 2, .65], [7, 1, .45]], [[1, 0, .55], [2, 1, .6], [3, 2, .65], [5, 2, .5], [6, 1, .6], [7, 0, .5]]],
  bossa: [[[0, 9, .7], [3, 9, .75], [6, 9, .6]], [[1, 9, .55], [4, 9, .7], [7, 9, .6]]],
  drift: [[[0, 0, .6], [3, 1, .45], [5, 2, .5]], [[1, 1, .5], [4, 2, .5]]],
  run: [[[0, 0, .9], [.5, 1, .5], [1, 2, .6], [1.5, 1, .5], [2, 0, .7], [2.5, 1, .5], [3, 2, .6], [3.5, 1, .5], [4, 0, .85], [4.5, 1, .5], [5, 2, .6], [5.5, 1, .5], [6, 0, .7], [6.5, 1, .5], [7, 2, .6], [7.5, 1, .5]]],
  chug: [[[0, 9, .9], [1, 0, .5], [2, 0, .6], [3, 9, .75], [4, 0, .55], [5, 0, .5], [6, 9, .75], [7, 0, .5]]],
  waltz: [[[2, 9, .8], [4, 9, .7]]], warp: [[[0, 0, .6], [1, 1, .5], [2, 2, .6], [3, 1, .5], [4, 2, .6], [5, 1, .45]]],
  jazz: [[[3, 9, .7], [6, 9, .55]], [[1, 9, .55], [5, 9, .6]], [[0, 9, .5], [3, 9, .65]], [[2, 9, .55], [7, 9, .6]]],
};
const RELEASE = { sneak: 1 };
export class Band {
  constructor(seed) { this.r = rng(seed); this.mode = null; this.pos = {}; this.plays = {}; this.vp = null; this.hold = 0; this.warm = 0; this.season = 'spring'; this.key = 0; this.bpm = 100; }
  want(s) {
    if (s.screen === 'title') return 'title'; if (s.screen === 'flight') return 'flight'; if (s.screen === 'result') return s.lost ? 'lament' : 'result';
    this.season = SEASONS[s.season | 0] || 'spring';
    if (s.storm > .3) return 'storm';
    // Fresh danger takes over the music; a long siege falls back to the season with a pulse underneath.
    const hot = s.tension > .55 || (this.warm < 48 && (s.spider || s.raid)) || (DANGER[this.mode] && s.tension > .4);
    if (hot) return s.raid || (this.mode === 'raid' && !s.spider) ? 'raid' : 'sneak';
    return s.night > .55 && s.speed < 2 ? 'night' : this.season;
  }
  next(s) {
    this.warm = s.spider || s.raid ? this.warm + 240 / this.bpm : 0;
    const w = this.want(s), urgent = DANGER[w] || s.screen !== this.screen; this.screen = s.screen; this.hold--;
    if (w !== this.mode && (urgent || (!this.sec || this.bar >= this.sec.ch.length || (this.hold <= 0 && this.bar % 2 === 0)))) {
      const was = this.mode, oldKey = this.key, turn = SEASONS.includes(w) && this.sun && this.sun !== w, soft = !turn && (w === 'night' || was === 'night') || DANGER[w]; if (SEASONS.includes(w)) this.sun = w; this.mode = w; this.sec = null; this.hold = DANGER[w] ? 4 : 0;
      const p = this.tune(s); if (was && !soft && (turn || this.key !== oldKey)) return this.bridge(p, s); this.hit = DANGER[w] || (was && w === 'flight');
    }
    const p = this.tune(s);
    if (!this.sec || this.bar >= this.sec.ch.length) {
      const i = this.pos[this.mode] || 0; this.pos[this.mode] = i + 1; const F = p.form, L = F.length, skip = L > 2 && (F[0] === 'in' || F[0] === 'v') ? 1 : 0; this.name = F[i < L ? i : skip + (i - skip) % (L - skip)];
      this.sec = p.sec[this.name]; this.bar = 0; const k = this.name[0], n = this.plays[this.mode + k] = (this.plays[this.mode + k] || 0) + 1;
      let o = p.orch[(i - 1 + p.orch.length + Math.floor(i / p.form.length)) % p.orch.length]; if (this.sec.soft && this.r() < .6) o = p.orch.find((q) => q.lead === 'reed') || o;
      this.o = this.colour({ ...o }, s); this.tag = p.orch.indexOf(o);
    }
    return this.play(p, s);
  }
  tune(s) {
    const p = PIECES[this.mode], base = PIECES[this.season]; this.key = p.key ?? base.key;
    this.bpm = (p.bpm || base.bpm * (this.mode === 'sneak' ? 1.06 : 1)) * (s.screen === 'play' && s.speed >= 2 ? (s.speed >= 4 ? 1.08 : 1.04) : 1);
    this.house = s.map === 'house' && s.screen === 'play' && !DANGER[this.mode]; this.swing = this.house ? .63 : p.swing || (this.mode === 'night' ? base.swing : .5);
    return p;
  }
  colour(o, s) {
    if (s.screen !== 'play' || DANGER[this.mode]) return o;
    const sw = (a, b) => { for (const k of ['lead', 'comp', 'dbl', 'ctr']) if (o[k] === a) o[k] = b; };
    if (s.map === 'oak') { sw('kalimba', 'log'); if (o.comp === 'uke') o.comp = 'pizz'; o.wood = 1; if (o.dbl === undefined && o.lead === 'pizz') o.dbl = 'marimba'; }
    if (s.map === 'greenhouse') { sw('marimba', 'kalimba'); if (o.lead !== 'glass' && !o.dbl) o.dbl = o.lead === 'kalimba' ? 'glass' : 'celesta'; o.bright = 1; }
    if (s.map === 'house') { sw('marimba', 'vibes'); sw('kalimba', 'vibes'); if (o.cp !== 'drift') { o.cp = 'jazz'; if (o.bass !== 'long') o.bass = 'walk'; } o.brush = 1; if (o.dbl === o.lead) o.dbl = null; }
    if (o.dbl === o.lead) o.dbl = null;
    return o;
  }
  bridge(p, s) {      // one bar on the new key's dominant, with a little run up into the tune
    const n = p.beats || 8, c = chord(p.minor ? 'E7' : 'Gsus'), k = this.key; this.bar = 0; this.vp = voice(c, this.vp, 55, 72, k); const N = [];
    N.push({ t: 0, i: 'bass', m: near((c.root + k + 12) % 12, 40), v: .8, d: n });
    this.vp.forEach((m, i) => N.push({ t: i, i: 'uke', m, v: .5, d: 5 }));
    (p.minor ? [64, 68, 71, 74] : [67, 69, 71, 74]).forEach((m, i) => N.push({ t: n - 4 + i, i: s.screen === 'result' ? 'box' : 'kalimba', m: m + k + (k < 0 ? 12 : 0), v: .45 + i * .06, d: 2 }));
    return this.out(N, n, [c], 'bridge', 0, p);
  }
  play(p, s) {
    const n = p.beats || 8, sec = this.sec, b = this.bar++, r = this.r, o = this.o, k = this.key, N = [], dgr = DANGER[this.mode], play = s.screen === 'play';
    let ch = sec.ch[b]; if (this.house) ch = ch.map(jazz); const nx = sec.ch[(b + 1) % sec.ch.length][0], half = n / ch.length;
    const rest = sec.rest, night = this.mode === 'night', big = play && !dgr ? Math.min(1, (s.ants || 0) / 160) : .7, energy = play && !dgr ? (.35 + big * .65) * (s.rain ? .6 : 1) * (s.night > .5 ? .5 : 1) : 1;
    const last = b === sec.ch.length - 1, mel = sec.mel && sec.mel[b], inst = o.lead;
    // Melody, with accents on the beat, small ornaments on repeats and an echo after long notes.
    if (mel) {
      const up = o.oct || ((inst === 'celesta' || inst === 'glass' || inst === 'box') && k < 0 || inst === 'kalimba' && k < -3 ? 12 : 0), again = (this.plays[this.mode + this.name[0]] || 0) > 1;
      for (const q of mel) {
        const v = (.72 + (q.t % 4 === 0 ? .12 : q.t % 2 === 0 ? .05 : 0) + Math.min(.08, q.d * .02)) * (rest ? .55 : 1) * (night ? 1.05 : 1), m = q.m + k + up;
        N.push({ t: q.t, i: rest && inst !== 'box' ? (this.house ? 'vibes' : 'kalimba') : inst, m, v, d: q.d, lead: 1 });
        if (o.dbl && !rest) N.push({ t: q.t, i: o.dbl, m: q.m + k + (o.dbl === 'reed' || o.dbl === 'marimba' || o.dbl === 'pizz' || o.dbl === 'log' ? (q.m + k > 74 ? -12 : 0) : q.m + k > 81 ? 0 : 12), v: v * .42, d: q.d });
        if (again && !dgr && q.d >= 2 && q.t % 4 === 0 && r() < .16) N.push({ t: q.t - .22, i: inst, m: m - (ch[0].pcs.includes((q.m + 11) % 12) ? 1 : 2), v: v * .4, d: .3 });
        if (!dgr && !rest && q.d >= 4 && q.t + q.d >= n && r() < (night ? .5 : .45)) { const c = ch[ch.length - 1], e = night ? 'celesta' : this.house ? 'vibes' : inst === 'kalimba' ? 'celesta' : 'kalimba'; [1, 2].forEach((j, x) => N.push({ t: n - 2 + x, i: e, m: near((c.pcs[j] + k + 12) % 12, 79), v: .3 - x * .06, d: 2 })); }
      }
    }
    // Accompaniment: voices glide to the nearest chord tones.
    const pats = COMP[n === 6 && !/w/.test(o.cp) ? 'waltz' : o.cp], pat = pats[(b + (last ? 1 : 0)) % pats.length], lvl = (rest ? .55 : night ? .6 : .62 + .2 * energy) * (dgr ? .9 : 1);
    for (let c = 0; c < ch.length; c++) {
      this.vp = voice(ch[c], this.vp, o.comp === 'strings' ? 48 : 53, o.comp === 'strings' ? 68 : 74, k); const t0 = c * half;
      if (o.comp !== 'none' && !(rest && b % 2 && r() < .7)) for (const [st, vi, v] of pat) {
        if (st < t0 || st >= t0 + half) continue; if (rest && st > 3) continue;
        const cv = v * lvl * (.92 + r() * .16); if (vi === 9) this.vp.forEach((m, i) => N.push({ t: st, off: (st % 4 ? 2 - i : i) * .011, i: o.comp, m, v: cv * .72, d: o.comp === 'strings' ? .8 : 1.6 })); else N.push({ t: st, i: o.comp, m: this.vp[vi], v: cv, d: o.cp === 'drift' ? 5 : 1.8 });
      }
      if (o.pad && (big > .25 || dgr || night) && !(rest && r() < .5)) this.vp.forEach((m, i) => N.push({ t: t0, i: 'strings', m: m - (i === 0 ? 12 : 0), v: .28 + o.pad * (dgr ? .3 : night ? .1 : .22), d: half * .98, slow: 1 }));
      if (o.ctr && !rest && !(play && big < .3)) { const g = [ch[c].pcs[1], ch[c].pcs[3] ?? ch[c].pcs[2]], a = g.map((x) => near((x + k + 12) % 12, this.gt || 62)).sort((x, y) => Math.abs(x - (this.gt || 62)) - Math.abs(y - (this.gt || 62)))[0]; this.gt = Math.max(57, Math.min(69, a)) === a ? a : near(((g[0] + k) % 12 + 12) % 12, 62); N.push({ t: t0, i: o.ctr, m: this.gt, v: .44, d: half * .92 }); }
      this.bass(N, o, ch[c], ch[c + 1] || nx, t0, half, k, rest, energy);
    }
    this.drums(N, o, n, b, last, rest, energy, s, sec);
    if (play && !dgr && (s.tension > .15 || s.raid || s.spider)) {      // danger underneath the ordinary music
      const g = Math.min(1, .45 + s.tension); N.push({ t: 0, i: 'strings', m: near((ch[0].bass + k + 12) % 12, 41), v: .5 * g, d: n, slow: 1 });
      for (let t = 0; t < n; t += 4) N.push({ t, i: 'tom', m: 45, v: .5 * g, d: 1 }, { t: t + .75, i: 'tom', m: 43, v: .32 * g, d: 1 });
    }
    if (this.hit) { N.push({ t: 0, i: 'tom', m: 38, v: 1, d: 4 }, { t: 0, i: this.mode === 'flight' ? 'ting' : 'gong', m: 60, v: .7, d: 8 }); this.hit = 0; }
    return this.out(N, n, ch, this.mode + '.' + this.name, b, p);
  }
  bass(N, o, c, nx, t0, len, k, rest, en) {
    const at = 41, R = near((c.bass + k + 12) % 12, at), F = near((c.root + (c.iv[2] || 7) + k) % 12, R > 41 ? R - 4 : R + 6), B = (t, m, v, d) => N.push({ t: t0 + t, i: 'bass', m, v, d }), nR = near((nx.bass + k + 12) % 12, R);
    if (o.bass === 'none') return; if (rest || o.bass === 'long') return B(0, R, .7, len * .95);
    if (o.bass === 'waltz') return B(0, R, .9, 2.6);
    if (o.bass === 'pulse') { for (let t = 0; t < len; t++) B(t, t % 4 === 3 && t === len - 1 ? near((c.pcs[2] + k + 12) % 12, R + 5) : R, t % 4 === 0 ? .9 : .5, .8); return; }
    if (o.bass === 'creep') { B(0, R, .85, 1); if (len > 4) B(4, R, .5, 1); return; }
    if (o.bass === 'walk') { const w = [R, near((c.pcs[1] + k + 12) % 12, R + 3), F, nR + (nR > F ? -1 : 1)]; const q = len / 2; for (let i = 0; i < q; i++) B(i * 2, q > 2 ? w[i] : i ? w[3] : R, i % 2 ? .7 : .82, 1.8); return; }
    if (o.bass === 'bossa') { B(0, R, .85, 2.7); if (len > 4) { B(3, F, .5, 1); B(4, F, .75, 2.7); if (this.r() < .5) B(7, nR, .5, .9); } else B(3, F, .45, .9); return; }
    B(0, R, .85, o.bass === 'skip' ? 1.6 : 2.4);
    if (len > 4) { B(4, F, .72, o.bass === 'skip' ? 1.6 : 2.4); if (o.bass === 'skip') B(3, R, .4, .8); if (this.r() < .22 + en * .2) B(7, nR + (nR > F ? -2 : 2) === F ? nR : near((c.pcs[1] + k + 12) % 12, R), .42, .8); }
  }
  drums(N, o, n, b, last, rest, en, s) {
    const D = (t, i, v) => N.push({ t, i, m: 60, v, d: 1, dr: 1 }), r = this.r, p = o.perc * (.4 + en * .6);
    if (o.drum === 'heart') { D(0, 'tom', .8); D(.75, 'tom', .5); if (s.tension > .5) { D(4, 'tom', .6); D(4.75, 'tom', .4); D(6, 'shaker', .3); } if (b % 2) D(7, 'wood', .22); return; }
    if (o.drum === 'march') { for (const [t, v] of [[0, 1], [1.5, .4], [2, .6], [3, .75], [4, .9], [5.5, .45], [6, .75], [7, .5]]) D(t, 'tom', v * .8); for (const t of [2, 6]) D(t, 'brush', .8); for (const t of [3, 3.5, 7, 7.5]) D(t, 'wood', .28); return; }
    if (o.drum === 'storm') { D(0, 'tom', .9); D(3, 'tom', .55); D(4, 'tom', .7); if (b % 2) for (let i = 0; i < 4; i++) D(6 + i / 2, 'tom', .3 + i * .13); for (let t = 0; t < 8; t++) D(t, 'shaker', t % 2 ? .25 : .5); return; }
    if (rest || p < .12) return;
    if (n === 6) { D(0, 'kick', p * .7); D(2, 'brush', p * .6); D(4, 'brush', p * .5); if (p > .5) { D(5, 'shaker', p * .3); if (b % 4 === 0) D(0, 'ting', .3); } return; }
    if (o.brush) { D(0, 'swish', p); D(4, 'swish', p); for (const t of [0, 2, 3, 4, 6, 7]) D(t, 'hat', p * (t % 4 === 2 ? .6 : .32)); if (r() < .4) D(r() < .5 ? 5 : 7, 'brush', p * .4); D(0, 'kick', p * .4); return; }
    for (let t = 0; t < 8; t++) if (p > .3 || t % 2 === 0) D(t, 'shaker', p * (t % 4 === 2 ? .8 : t % 2 ? .35 : .5));
    if (p > .28) { D(0, 'kick', p * .8); if (p > .45) D(4 - (b % 2), 'kick', p * .5); D(2, 'brush', p * .55); D(6, 'brush', p * .6); }
    if (o.wood) { D(3, 'wood', p * .5); D(6, 'wood', p * .35); if (b % 2) D(7, 'wood', p * .4); } if (o.bright && b % 2 === 0) D(b % 4 ? 6 : 4, 'ting', .25);
    if (last && p > .35) for (let i = 0; i < 3; i++) D(6.5 + i / 2, 'wood', .22 + i * .07);
  }
  out(N, n, ch, name, bar, p) {
    const sw = (this.swing - .5) * 2, f = (t) => { if (t < 0) return t; const a = Math.floor(t / 2) * 2, q = t - a; return a + (q < 1 ? q * (1 + sw) : 1 + sw + (q - 1) * (1 - sw)); };
    for (const q of N) { const e = f(q.t + q.d); q.d = e - f(q.t); q.t = f(q.t); }
    N.sort((a, b) => a.t - b.t);
    return { notes: N, n, bpm: this.bpm, key: this.key, ch, name, bar, gain: TRIM[this.mode] || 1, minor: !!p.minor, mode: this.mode, orch: this.o && this.o.lead, short: RELEASE[this.mode] };
  }
}
