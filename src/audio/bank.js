// Every sound is synthesised once into small mono buffers, a slice at a time while the title screen is up.
// Generators yield often so a slice never holds up a frame for more than a few milliseconds.
import { mtof, rng } from './theory.js';
const TAU = Math.PI * 2, R = rng(4242), rnd = (a = -1, b = 1) => a + (b - a) * R();
const buf = (sec, sr) => new Float32Array(Math.ceil(sec * sr));
// A decaying sine by recursion: two multiplies a sample. t60 = seconds to fall 60 dB.
function ring(o, sr, f, amp, t60, at = 0, atk = .001) {
  if (f > sr * .45 || amp === 0) return; const w = TAU * f / sr, r = 10 ** (-3 / (t60 * sr)), k = 2 * r * Math.cos(w), r2 = r * r, i0 = Math.floor(at * sr), n = Math.min(o.length, i0 + Math.floor(t60 * 1.25 * sr)), na = Math.max(1, atk * sr);
  let a = 0, b = -amp * Math.sin(w) / r; for (let i = i0; i < n; i++) { const y = k * a - r2 * b; b = a; a = y; const j = i - i0; o[i] += j < na ? y * (j / na) : y; }
}
// Noise burst through a two pole band pass, with an attack and an exponential fall.
function puff(o, sr, f, q, amp, dec, at = 0, atk = .001, f2 = f) {
  const i0 = Math.floor(at * sr), n = Math.min(o.length, i0 + Math.floor((dec * 5 + atk) * sr)); let lp = 0, bp = 0, F = 0, e = amp; const nn = n - i0, na = Math.max(1, atk * sr), k = Math.exp(-1 / (dec * sr));
  for (let i = 0; i < nn; i++) { if ((i & 63) === 0) F = Math.min(1.2, 2 * Math.sin(Math.PI * Math.min(.24, (f + (f2 - f) * i / nn) / sr))); const hp = rnd() - lp - bp / q; bp += F * hp; lp += F * bp; if (i >= na) e *= k; o[i0 + i] += bp * (i < na ? amp * i / na : e); }
}
// A sine whose pitch glides from f0 to f1; for chirps, pops and boings.
function glide(o, sr, f0, f1, amp, len, at = 0, curve = 1, atk = .004, vib = 0, vf = 0, h2 = 0) {
  const i0 = Math.floor(at * sr), n = Math.floor(len * sr); let p = 0, f = f0;
  for (let i = 0; i < n && i0 + i < o.length; i++) { const u = i / n; if ((i & 7) === 0) f = TAU / sr * f0 * (f1 / f0) ** (u ** curve) * (1 + vib * Math.sin(TAU * vf * i / sr)); p += f; const w = 1 - u; o[i0 + i] += (Math.sin(p) + (h2 && h2 * Math.sin(2 * p))) * amp * Math.min(1, i / (atk * sr)) * w * Math.sqrt(Math.sqrt(w)); }
}
function lowpass(o, sr, f, n = 1) { const a = 1 - Math.exp(-TAU * f / sr); for (; n--;) { let y = 0; for (let i = 0; i < o.length; i++) { y += a * (o[i] - y); o[i] = y; } } return o; }
function highpass(o, sr, f) { const a = Math.exp(-TAU * f / sr); let y = 0, x = 0; for (let i = 0; i < o.length; i++) { y = a * (y + o[i] - x); x = o[i]; o[i] = y; } return o; }
function finish(o, sr, peak = .9, fade = .02) {
  let m = 1e-9; for (let i = 0; i < o.length; i++) { const a = Math.abs(o[i]); if (a > m) m = a; } const g = peak / m, n = Math.floor(fade * sr);
  for (let i = 0; i < o.length; i++) o[i] *= i >= o.length - n ? g * (o.length - i) / n : g; return o;
}
// Notes of one instrument are matched by loudness rather than peak.
function even(o, sr) { let e = 0; const n = Math.min(o.length, Math.floor(sr * .25)); for (let i = 0; i < n; i++) e += o[i] * o[i]; const g = Math.min(1, .22 / Math.sqrt(e / n)); for (let i = 0; i < o.length; i++) o[i] *= g; return o; }
// Seamless loop: the tail is cross faded into the head (equal power, because the material is noise).
function looped(o, sr, x = .4) { const n = Math.floor(x * sr), L = o.length - n, r = o.slice(0, L); for (let i = 0; i < n; i++) { const u = i / n; r[i] = o[i] * Math.sqrt(u) + o[L + i] * Math.sqrt(1 - u); } return r; }
function pink(o) { let a = 0, b = 0, c = 0; for (let i = 0; i < o.length; i++) { const w = rnd(); a = .99765 * a + w * .099046; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; o[i] = (a + b + c + w * .1848) * .2; } return o; }

// Plucked string: a tuned delay line with a soft loss filter, plus a wooden body.
function pluck(sec, sr, f, { t60, bright, pos, body, soft = 0 }) {
  const o = buf(sec, sr), per = sr / f, dlp = (1 - bright) * .5, N = Math.floor(per - dlp - .2), fr = per - dlp - N, C = (1 - fr) / (1 + fr), d = new Float32Array(N), s = dlp, g = 10 ** (-3 / (t60 * f));
  // One period of string shape: harmonics weighted by where it is plucked, phases spread to keep the peak low. Even loudness from note to note.
  const fc = 700 + 5200 * (1 - soft) ** 2, K = Math.min(48, Math.floor(N / 2.2)); for (let h = 1; h <= K; h++) { const a = Math.abs(Math.sin(h * Math.PI * pos)) / h ** .7 / (1 + (h * f / fc) ** 2), p = Math.PI * h * h / K; for (let i = 0; i < N; i++) d[i] += a * Math.sin(TAU * h * i / N + p); }
  let j = 0, x1 = 0, ax = 0, ay = 0; for (let i = 0; i < o.length; i++) { const x = d[j], y = ((1 - s) * x + s * x1) * g; x1 = x; const a = C * y + ax - C * ay; ax = y; ay = a; d[j] = a; o[i] = x; if (++j === N) j = 0; }
  const w = o.slice(); for (const [bf, bq, ba] of body) { const W = TAU * bf / sr, r = Math.exp(-W / (2 * bq)), k1 = 2 * r * Math.cos(W), r2 = r * r, g0 = (1 - r) * ba; let a = 0, b = 0; for (let i = 0; i < o.length; i++) { const y = w[i] * g0 + k1 * a - r2 * b; b = a; a = y; o[i] += y; } }
  for (let i = 0; i < Math.min(o.length, sr * .0015); i++) o[i] *= i / (sr * .0015); return o;
}
const INST = {
  marimba: { lo: 45, hi: 90, st: 4, sr: 32000, *f(m, f, sr) { const k = (m - 45) / 45, o = buf(1.5 - k * .7, sr); ring(o, sr, f, 1, 1.5 - k * .85, 0, .0025); ring(o, sr, f * 3.93, .2 - k * .08, .32 - k * .14, 0, .001); ring(o, sr, f * 9.4, .05, .09); puff(o, sr, 500 + f, 1.1, .16, .008, 0, .001); return o; } },
  kalimba: { lo: 52, hi: 98, st: 5, sr: 44100, *f(m, f, sr) { const k = (m - 52) / 46, o = buf(1.6 - k * .7, sr); ring(o, sr, f, 1, 1.6 - k * .8, 0, .0015); ring(o, sr, f * 2.004, .1, .7); ring(o, sr, f * 5.42, .13 - k * .06, .22); ring(o, sr, f * 6.3, .05, .12); puff(o, sr, 1900, 1.4, .14, .006); ring(o, sr, 190, .1, .09); return o; } },
  vibes: { lo: 50, hi: 90, st: 5, sr: 32000, *f(m, f, sr) { const o = buf(2.1, sr); ring(o, sr, f, 1, 2.6, 0, .003); ring(o, sr, f * 3.99, .16, .8); ring(o, sr, f * 10, .03, .12); puff(o, sr, 700, 1, .06, .01); yield; for (let i = 0; i < o.length; i++) o[i] *= 1 - .16 * (1 + Math.sin(TAU * 4.6 * i / sr - 1.5)); return o; } },
  celesta: { lo: 60, hi: 96, st: 5, sr: 44100, *f(m, f, sr) { const k = (m - 60) / 36, o = buf(1.7 - k * .5, sr); ring(o, sr, f, 1, 1.8 - k * .5, 0, .002); ring(o, sr, f * 2.002, .22, 1.1); ring(o, sr, f * 4.02, .16 - k * .1, .5); ring(o, sr, f * 7.1, .03, .1); puff(o, sr, 2600, 1, .04, .004); return o; } },
  box: { lo: 56, hi: 92, st: 5, sr: 44100, *f(m, f, sr) { const o = buf(1.9, sr); ring(o, sr, f, .9, 2, 0, .0008); ring(o, sr, f * 1.0025, .3, 1.6); ring(o, sr, f * 3.01, .2, .8); ring(o, sr, f * 5.98, .09, .35); ring(o, sr, f * 9.1, .03, .12); puff(o, sr, 4200, 1.6, .12, .003); return o; } },
  glass: { lo: 60, hi: 98, st: 5, sr: 44100, *f(m, f, sr) { const o = buf(1.5, sr), n = o.length; for (const [h, a, t] of [[1, 1, .5], [2.003, .2, .34], [2.76, .1, .2], [4.07, .05, .14]]) { ring(o, sr, f * h, a * .6, t * 4, 0, .03); yield; } const w = buf(1.5, sr); puff(w, sr, f * 2, 9, .35, .16, 0, .05); for (let i = 0; i < n; i++) o[i] += w[i]; return o; } },
  log: { lo: 45, hi: 90, st: 5, sr: 32000, *f(m, f, sr) { const o = buf(.55, sr); ring(o, sr, f, 1, .42, 0, .0012); ring(o, sr, f * 2.62, .3, .16); ring(o, sr, f * 4.9, .12, .07); puff(o, sr, 900, 1.2, .35, .011); return o; } },
  pizz: { lo: 38, hi: 86, st: 4, sr: 32000, *f(m, f, sr) { const k = (m - 38) / 48; const o = pluck(1.1 - k * .4, sr, f, { t60: .8 - k * .42, bright: .32 + k * .3, pos: .24, soft: .45 - k * .3, body: [[210, 3, .9], [430, 3, .7], [880, 3, .5]] }); return lowpass(o, sr, 3400 + 1500 * k); } },
  uke: { lo: 50, hi: 82, st: 4, sr: 32000, *f(m, f, sr) { const k = (m - 50) / 32; const o = pluck(1.5 - k * .4, sr, f, { t60: 1.5 - k * .5, bright: .55 + k * .2, pos: .17, soft: .3, body: [[330, 4, 1], [540, 4, .7], [1150, 4, .5]] }); return lowpass(o, sr, 5200); } },
  bass: { lo: 28, hi: 55, st: 4, sr: 22050, *f(m, f, sr) { const o = pluck(2, sr, f, { t60: 2.6, bright: .28, pos: .3, soft: .72, body: [[95, 5, 2.4], [190, 6, 2], [360, 6, .9]] }); yield; ring(o, sr, f, .25, 1.2, 0, .01); puff(o, sr, 420, 1.2, .1, .014); return lowpass(o, sr, 2100); } },
  reed: { lo: 48, hi: 90, st: 4, sr: 32000, *f(m, f, sr) { const o = buf(3, sr), n = o.length, k = (m - 48) / 42; for (const [h, a] of [[1, 1], [2, .06], [3, .42 - k * .2], [4, .05], [5, .22 - k * .16], [6, .03], [7, .1 - k * .08], [9, .04 - k * .04]]) { if (f * h > 9000 || a <= 0) continue; let p = 0; const up = .03 + h * .012; for (let i = 0; i < n; i++) { const t = i / sr, v = Math.min(1, Math.max(0, (t - .35) / .5)) * .0035; p += TAU * f * h * (1 + v * Math.sin(TAU * 4.9 * t) - .006 * Math.exp(-t * 45)) / sr; const e = Math.min(1, t / up); o[i] += Math.sin(p) * a * e * e * (h > 1 ? .85 + .15 * Math.sin(t * 2.1 + h) : 1); } yield; } const w = buf(3, sr); puff(w, sr, f * 2.5, 1.2, .02, 1.6, 0, .05); yield; puff(w, sr, 1800, 1, .07, .02); for (let i = 0; i < n; i++) o[i] += w[i]; return lowpass(o, sr, 5000); } },
  strings: { lo: 33, hi: 90, st: 5, sr: 24000, *f(m, f, sr) { const o = buf(4.2, sr), n = o.length, K = Math.min(14, Math.floor(6000 / f)), T = SIN; for (let v = 0; v < 3; v++) { const dt = 1 + [-.0032, .0004, .0036][v], sp = 4.6 + v * .5; for (let h = 1; h <= K; h++) { const a = 1 / (h * (1 + (f * h / 1500) ** 1.6)); if (a < .004) break; let p = R() * 4096; const inc = 4096 * f * h * dt / sr; for (let i = 0; i < n; i++) { p += inc * (1 + .0028 * T[(i * sp * 4096 / sr + v * 1300) & 4095]); if (p > 4096) p -= 4096; o[i] += T[p | 0] * a; } if (h % 3 === 0) yield; } yield; } const w = buf(4.2, sr); puff(w, sr, 2400, .8, .03, 3, 0, .1); yield; for (let i = 0; i < n; i++) o[i] = (o[i] + w[i]) * Math.min(1, i / (sr * .05)); return lowpass(o, sr, 3600); } },
};
const SIN = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(TAU * i / 4096));
const grains = (o, sr, n, t0, t1, f0, f1, a, q = 3) => { for (let i = 0; i < n; i++) { const u = R(); puff(o, sr, rnd(f0, f1), q, a * rnd(.3, 1), rnd(.002, .009), t0 + (t1 - t0) * u, .0005); } };
const chirps = (o, sr, list) => { for (const [at, f0, f1, len, a = 1, vib = 0, vf = 0, c = 1] of list) glide(o, sr, f0, f1, a, len, at, c, .008, vib, vf, .05); };

// One shots and loops. V = number of variants. loop = seconds of cross fade.
const FX = {
  shaker: { V: 3, *f(sr) { const o = buf(.14, sr); puff(o, sr, 6200, 1.2, 1, .022, 0, .012); return highpass(o, sr, 3000); } },
  brush: { V: 3, *f(sr) { const o = buf(.3, sr); puff(o, sr, 2600, .7, 1, .045, 0, .003); puff(o, sr, 5200, .8, .6, .06, .004, .01); ring(o, sr, 210, .12, .09); return highpass(o, sr, 250); } },
  swish: { V: 2, *f(sr) { const o = buf(.6, sr); puff(o, sr, 3000, .8, 1, .13, 0, .16, 4600); return highpass(o, sr, 900); } },
  hat: { V: 2, *f(sr) { const o = buf(.12, sr); puff(o, sr, 8200, 1.5, 1, .016); for (const f of [6120, 7340, 8890]) ring(o, sr, f, .08, .09); return highpass(o, sr, 4500); } },
  wood: { V: 2, *f(sr, v) { const o = buf(.2, sr), f = 820 + v * 160; ring(o, sr, f, 1, .1); ring(o, sr, f * 1.52, .5, .06); puff(o, sr, 1800, 1.5, .3, .004); return o; } },
  kick: { V: 1, *f(sr) { const o = buf(.4, sr); glide(o, sr, 118, 58, 1, .32, 0, .35, .003); puff(o, sr, 400, 1, .22, .01); return o; } },
  tom: { V: 2, *f(sr, v) { const o = buf(.8, sr); glide(o, sr, 132 - v * 9, 84 - v * 6, 1, .6, 0, .3, .003); ring(o, sr, 158, .3, .3); ring(o, sr, 236, .16, .2); puff(o, sr, 500, .9, .3, .014); return lowpass(o, sr, 1500); } },
  ting: { V: 1, *f(sr) { const o = buf(1.4, sr); for (const [f, a, t] of [[2790, .5, 1.4], [4130, .6, 1.1], [5570, .45, .9], [7210, .3, .6]]) ring(o, sr, f, a, t); return o; } },
  gong: { V: 1, *f(sr) { const o = buf(3, sr); for (const [f, a, t] of [[82, 1, 3], [123, .6, 2.6], [171, .5, 2.2], [233, .35, 1.6], [316, .25, 1.1], [402, .15, .8]]) ring(o, sr, f, a, t, 0, .012); puff(o, sr, 300, .8, .3, .5, 0, .05); return lowpass(o, sr, 1200); } },
  // play sounds
  tick: { V: 3, *f(sr, v) { const o = buf(.06, sr); ring(o, sr, 1900 + v * 260, .6, .025); puff(o, sr, 3000, 1.5, .6, .004); return o; } },
  tap: { V: 3, *f(sr, v) { const o = buf(.16, sr); ring(o, sr, 560 + v * 70, 1, .07, 0, .001); ring(o, sr, 1290 + v * 60, .25, .03); puff(o, sr, 1200, 1, .25, .005); return o; } },
  skin: { V: 2, *f(sr, v) { const o = buf(.35, sr); glide(o, sr, 190 + v * 14, 132, 1, .26, 0, .4, .002); puff(o, sr, 700, .9, .3, .008); return lowpass(o, sr, 2400); } },
  thud: { V: 1, *f(sr) { const o = buf(.25, sr); glide(o, sr, 128, 74, 1, .16, 0, .5, .003); puff(o, sr, 300, .8, .5, .018); return lowpass(o, sr, 900); } },
  scrape: { V: 5, *f(sr) { const o = buf(.16, sr); puff(o, sr, rnd(900, 1500), 1, .5, .02, 0, .012, 700); grains(o, sr, 16, 0, .11, 700, 3200, .8); ring(o, sr, rnd(120, 170), .3, .06); return lowpass(o, sr, 3800); } },
  patter: { V: 3, *f(sr) { const o = buf(.34, sr); for (let i = 0; i < 14; i++) puff(o, sr, rnd(1200, 3800), 4, rnd(.3, 1), .004, .26 * (i / 14) ** .8 + rnd(0, .012)); return lowpass(o, sr, 4200); } },
  pop: { V: 3, *f(sr, v) { const o = buf(.12, sr); glide(o, sr, 340 + v * 60, 1050 + v * 120, 1, .06, 0, .7, .002); puff(o, sr, 1500, 1, .2, .003); return o; } },
  boing: { V: 1, *f(sr) { const o = buf(.4, sr); glide(o, sr, 300, 620, .8, .34, 0, .5, .004, .09, 21, .15); return o; } },
  tumble: { V: 3, *f(sr, v) { const o = buf(.34, sr); glide(o, sr, 520 + v * 50, 1050 + v * 70, .8, .11, 0, .8, .006, .02, 40, .1); glide(o, sr, 900, 330 - v * 20, .7, .2, .1, 1.2, .006, .04, 28, .1); return o; } },
  poof: { V: 2, *f(sr) { const o = buf(.55, sr); puff(o, sr, 900, .7, .7, .09, 0, .012, 300); glide(o, sr, 392, 247, .45, .42, .02, .9, .02); return lowpass(o, sr, 2600); } },
  crunch: { V: 3, *f(sr) { const o = buf(.3, sr); for (const t of [0, .075, .15]) { grains(o, sr, 9, t, t + .035, 600, 3000, 1, 2); puff(o, sr, 480, 1, .6, .012, t); } ring(o, sr, 105, .5, .12); return lowpass(o, sr, 4500); } },
  clash: { V: 4, *f(sr, v) { const o = buf(.2, sr), f = rnd(1300, 1900); ring(o, sr, f, .6, .05); ring(o, sr, f * 1.47, .35, .035, .018); ring(o, sr, 420 + v * 50, .7, .07); puff(o, sr, 2600, 1.4, .6, .005); puff(o, sr, 3300, 1.4, .4, .005, .03); return o; } },
  knock: { V: 2, *f(sr, v) { const o = buf(.6, sr); for (const [f, a, t] of [[172 - v * 8, 1, .3], [318, .6, .2], [545, .4, .13], [910, .25, .07]]) ring(o, sr, f, a, t); puff(o, sr, 1300, 1, .5, .006); return o; } },
  crack: { V: 2, *f(sr) { const o = buf(.7, sr); puff(o, sr, 1700, .8, 1, .012); puff(o, sr, 1100, .8, .8, .02, .035); grains(o, sr, 26, .02, .4, 600, 3600, .6); ring(o, sr, 140, 1, .3); ring(o, sr, 261, .5, .2); return o; } },
  crumble: { V: 2, *f(sr) { const o = buf(1.7, sr); puff(o, sr, 160, .8, 1.2, .35, 0, .05, 90); yield; for (let i = 0; i < 110; i++) { const u = R() ** 1.7; puff(o, sr, rnd(250, 1900), 2, .7 * (1 - u), rnd(.004, .02), u * 1.4); if (i % 40 === 0) yield; } glide(o, sr, 95, 42, .9, .8, 0, .5, .01); return lowpass(o, sr, 2600); } },
  whoosh: { V: 2, *f(sr) { const o = buf(.8, sr); puff(o, sr, 500, .9, 1, .16, 0, .28, 1700); return o; } },
  drip: { V: 4, *f(sr, v) { const o = buf(.18, sr); glide(o, sr, 620 + v * 130, 1500 + v * 210, 1, .07, 0, 1.6, .002); glide(o, sr, 900 + v * 90, 1700, .35, .05, .06, 1.4, .002); return o; } },
  scratch: { V: 2, *f(sr) { const o = buf(.75, sr); for (let i = 0; i < 6; i++) puff(o, sr, 1100 + (i % 2) * 500, 1.3, .7, .022, i * .11 + rnd(0, .02), .03, 700); return lowpass(o, sr, 2600); } },
  chitter: { V: 3, *f(sr, v) { const o = buf(.3, sr); for (let i = 0; i < 6; i++) glide(o, sr, 1500 + v * 180 - i * 70, 900, .8, .028, i * .042, 1, .002, 0, 0, .4); return lowpass(o, sr, 3500); } },
  hiss: { V: 1, *f(sr) { const o = buf(1.3, sr); puff(o, sr, 3400, .7, 1, .3, 0, .22, 2100); yield; for (let i = 0; i < o.length; i++) o[i] *= .55 + .45 * Math.sin(TAU * 26 * i / sr); glide(o, sr, 92, 61, .5, 1.1, 0, 1, .1, .06, 11, .3); return o; } },
  growl: { V: 1, *f(sr) { const o = buf(1.1, sr); for (const [f, a] of [[74, 1], [111, .5], [148, .5], [223, .3], [297, .18]]) glide(o, sr, f, f * .78, a, 1, 0, 1, .12, .05, 17); return lowpass(o, sr, 900); } },
  thunder: { V: 3, *f(sr, v) { const o = buf(4.5, sr); pink(o); yield; lowpass(o, sr, 190 + v * 40, 2); yield; const ev = []; for (let i = 0; i < 9; i++) ev.push([rnd(0, 2.4) * (.3 + i / 9), rnd(.4, 1) * (1 - i / 14), rnd(.15, .7)]); for (let i = 0; i < o.length; i++) { const t = i / sr; let e = 0; for (let j = 0; j < 9; j++) { const q = t - ev[j][0]; if (q > 0) e += ev[j][1] * Math.min(1, q / .05) * Math.exp(-q / ev[j][2]); } o[i] *= e; } yield; finish(o, sr, .8); if (v === 0) { puff(o, sr, 900, .6, .5, .05, .02, .004, 300); grains(o, sr, 24, .02, .35, 300, 1600, .3); } return o; } },
  // garden life
  bird0: { V: 1, *f(sr) { const o = buf(1, sr); chirps(o, sr, [[0, 2700, 3500, .11], [.17, 2700, 3500, .11], [.36, 3700, 2500, .2, .9], [.62, 2500, 2700, .22, .6, .02, 30]]); return o; } },
  bird1: { V: 1, *f(sr) { const o = buf(1.2, sr); for (let i = 0; i < 9; i++) glide(o, sr, 4300 - i * 60, 3500, .7 - i * .05, .055, i * .085, 1, .004); return o; } },
  bird2: { V: 1, *f(sr) { const o = buf(1.3, sr); chirps(o, sr, [[0, 2100, 2150, .3, .8], [.4, 1690, 1660, .5, .8, .006, 8]]); return o; } },
  bird3: { V: 1, *f(sr) { const o = buf(1.1, sr); chirps(o, sr, [[0, 3100, 4100, .06], [.1, 3900, 2900, .09], [.24, 3000, 4300, .08], [.36, 3300, 3300, .35, .8, .05, 27], [.78, 4300, 3300, .1, .6]]); return o; } },
  cricket: { V: 1, loop: 0, *f(sr) { const o = buf(4, sr); for (let c = 0; c < 6; c++) for (let j = 0; j < 3; j++) { const t0 = c * .64 + .03 + j * .043; for (let i = 0; i < .032 * sr; i++) o[Math.floor(t0 * sr) + i] += Math.sin(TAU * 4310 * i / sr) * Math.sin(Math.PI * i / (.032 * sr)) * .8; } yield; for (let c = 0; c < 4; c++) for (let j = 0; j < 4; j++) { const t0 = c * .97 + .33 + j * .036; for (let i = 0; i < .026 * sr; i++) { const x = Math.floor(t0 * sr) + i; if (x < o.length) o[x] += Math.sin(TAU * 3720 * i / sr) * Math.sin(Math.PI * i / (.026 * sr)) * .35; } } return o; } },
  wind: { V: 1, loop: 1, sr: 22050, *f(sr) { const o = pink(buf(7, sr)); yield; return highpass(o, sr, 90); } },
  hush: { V: 1, loop: .3, *f(sr) { const o = buf(2.3, sr); for (let i = 0; i < o.length; i++) o[i] = rnd(); yield; return lowpass(o, sr, 9000); } },
  rain: { V: 1, loop: .5, *f(sr) { const o = pink(buf(4.5, sr)); yield; highpass(o, sr, 900); yield; for (let i = 0; i < o.length; i++) o[i] *= .5; yield; for (let i = 0; i < 420; i++) { puff(o, sr, rnd(1500, 6500), 5, rnd(.1, .8) ** 2, .003, rnd(0, 4.45)); if (i % 30 === 0) yield; } return o; } },
  drops: { V: 1, loop: .2, *f(sr) { const o = buf(4.2, sr); for (let i = 0; i < 46; i++) { const f = rnd(700, 1700); glide(o, sr, f, f * 1.7, rnd(.15, .7), .05, rnd(0, 4), 1.5, .002); } return o; } },
  rumble: { V: 1, loop: 1, sr: 11025, *f(sr) { const o = pink(buf(8, sr)); yield; highpass(lowpass(o, sr, 210, 2), sr, 45); yield; for (let i = 0; i < o.length; i++) o[i] *= 1 + .35 * Math.sin(TAU * i / sr / 3.5); return o; } },
  bee: { V: 1, loop: .4, *f(sr) { const o = buf(4.4, sr); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / sr, f = 188 * (1 + .05 * Math.sin(t * 5.7) + .03 * Math.sin(t * 13.1)); p += f / sr; p -= p | 0; o[i] = (2 * p - 1) * (.6 + .4 * Math.sin(t * 3.14)); } yield; lowpass(o, sr, 1500, 2); return highpass(o, sr, 160); } },
  mower: { V: 1, loop: .4, sr: 22050, *f(sr) { const o = buf(3.4, sr); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / sr; p += 47 * (1 + .012 * Math.sin(t * 6.1) + .006 * rnd()) / sr; const q = p % 1; o[i] = Math.exp(-q * 7) * 1.3 - .2 + .35 * Math.sin(TAU * p * 3) * (1 - q) + .3 * Math.sin(TAU * p * 7.02) + rnd() * .28 * (.5 + .5 * Math.sin(TAU * p * 2)); } yield; lowpass(o, sr, 1700); return highpass(o, sr, 55); } },
  vac: { V: 1, loop: .4, *f(sr) { const o = pink(buf(3.4, sr)); yield; let p = 0; for (let i = 0; i < o.length; i++) { p += 214 / sr; const a = TAU * p; o[i] = o[i] * .9 + .22 * Math.sin(a) + .14 * Math.sin(a * 2) + .1 * Math.sin(a * 5.01) + .07 * Math.sin(a * 11.02); } yield; return lowpass(o, sr, 4200); } },
  fridge: { V: 1, loop: 0, sr: 11025, *f(sr) { const o = buf(4, sr); for (const [f, a] of [[50, .5], [100, 1], [150, .3], [200, .35], [300, .12], [400, .06]]) for (let i = 0; i < o.length; i++) o[i] += a * Math.sin(TAU * f * i / sr + f) * (1 + .15 * Math.sin(TAU * i / sr * .5)); return o; } },
  clock: { V: 2, *f(sr, v) { const o = buf(.09, sr), f = v ? 1450 : 1820; ring(o, sr, f, .7, .035); ring(o, sr, f * 2.3, .3, .02); puff(o, sr, 3600, 2, .5, .003); ring(o, sr, 240, .3, .05); return o; } },
  flutter: { V: 1, loop: .2, sr: 22050, *f(sr) { const o = pink(buf(2.2, sr)); yield; lowpass(highpass(o, sr, 180), sr, 1300); let p = 0; for (let i = 0; i < o.length; i++) { p += 31 / sr; o[i] *= .25 + .75 * Math.abs(Math.sin(Math.PI * p)) ** 2; } return o; } },
};
export class Bank {
  constructor() { this.inst = {}; this.fx = {}; this.ready = false; this.progress = 0; this.bytes = 0; this.ms = 0; this.max = 0; this.jobs = this.work(); }
  add(o, sr) { const b = new AudioBuffer({ length: o.length, sampleRate: sr }); b.copyToChannel(o, 0); this.bytes += o.length * 4; return b; }
  *work() {
    // The title theme's instruments first, so music can start within a moment of the first click.
    const first = ['marimba', 'uke', 'bass', 'kalimba', 'reed', 'pizz'], order = [...first, 'celesta', 'strings', 'log', 'glass', 'vibes', 'box'], kit = Object.keys(FX), all = order.length + 1; let done = 0;
    const inst = function* (n) { this.now = n; const d = INST[n], a = []; for (let m = d.lo; m <= d.hi; m += d.st) { const o = yield* d.f(m, mtof(m), d.sr); yield; a.push({ m, b: this.add(even(finish(o, d.sr, .95, .04), d.sr), d.sr) }); yield; } this.inst[n] = a; this.progress = ++done / all; }.bind(this);
    const fx = function* (n) { this.now = n; const d = FX[n], sr = d.sr || (/thunder|crumble|knock|kick|tom|gong|growl|thud/.test(n) ? 22050 : 44100), a = []; for (let v = 0; v < d.V; v++) { let o = yield* d.f(sr, v); if (d.loop) o = looped(o, sr, d.loop); yield; a.push(this.add(finish(o, sr, .9, d.loop === undefined ? .01 : 0), sr)); yield; } this.fx[n] = a; }.bind(this);
    for (const n of kit.slice(0, 15)) yield* fx(n); for (const n of first) yield* inst(n); for (const n of kit.slice(15)) yield* fx(n); for (const n of order.slice(6)) yield* inst(n);
    this.ready = true; this.progress = 1;
  }
  // Works for up to `ms` milliseconds. Returns true when everything is made.
  slice(ms) { if (this.ready) return true; const t0 = performance.now(); let t = t0; do { const a = t; if (this.jobs.next().done) break; t = performance.now(); if (t - a > this.max) { this.max = t - a; this.slow = this.now; } } while (t - t0 < ms); this.ms += performance.now() - t0; return this.ready; }
  start() { const go = () => { if (!this.dead && !this.slice(4)) setTimeout(go, 8); }; setTimeout(go, 30); }
  finishNow() { while (!this.slice(1000)); }
  pick(name, m) { const a = this.inst[name]; if (!a) return null; let i = 0; while (i < a.length - 1 && Math.abs(a[i + 1].m - m) < Math.abs(a[i].m - m)) i++; return a[i]; }
}
// A small wooden room: early taps, then darkening noise.
export function roomIR(ctx, sec = 1.5) {
  const sr = ctx.sampleRate, n = Math.floor(sec * sr), b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / sr, a = .75 * Math.exp(-t * 2.2) + .04; y += a * (rnd() - y); d[i] = t < .012 ? 0 : y * Math.exp(-t * 4.6) * .5; } for (const [t, g] of [[.011, .5], [.019, .38], [.027, .3], [.041, .2]]) d[Math.floor((t + c * .0017) * sr)] += g * (c ? -1 : 1); }
  return b;
}
