// Small music theory helpers. Everything is written in C major / A minor and transposed by a key offset.
const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export function note(s) { const o = +s.match(/-?\d+$/)[0]; return 12 * (o + 1) + PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0); }
// 'c5:3 . g4' -> notes with a start and a length in eighths. '.' is a rest, a bare note lasts one eighth.
export function line(str) {
  return str.split('|').map((b) => {
    let t = 0; const out = [];
    for (const w of b.trim().split(/\s+/)) { if (!w) continue; const [n, d] = w.split(':'), l = d ? +d : 1; if (n !== '.') out.push({ t, m: note(n), d: l }); t += l; }
    out.len = t; return out;
  });
}
const Q = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 6: [0, 4, 7, 9], dim: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], 9: [0, 4, 7, 10, 14], sus: [0, 5, 7, 10] };
const memo = new Map();
export function chord(s) {
  let c = memo.get(s); if (c) return c;
  const [, r, q, , b] = s.match(/^([A-G][#b]?)([^/]*)(\/([A-G][#b]?))?$/), root = pcOf(r);
  if (!Q[q]) throw Error('chord ' + s);
  c = { name: s, root, q, iv: Q[q], pcs: Q[q].map((i) => (root + i) % 12), bass: b ? pcOf(b) : root }; memo.set(s, c); return c;
}
const pcOf = (r) => (PC[r[0].toLowerCase()] + (r[1] === '#' ? 1 : r[1] === 'b' ? 11 : 0)) % 12;
export const chords = (str) => str.split('|').map((b) => b.trim().split(/\s+/).map(chord));
// Richer chords for the jazzy house map: the tonic gets a sixth, others a seventh.
export const jazz = (c) => { const r = c.name.match(/^[A-G][#b]?/)[0]; return c.q === '' ? chord(r + (c.root === 0 ? '6' : c.root === 7 || c.root === 4 ? '7' : 'maj7')) : c.q === 'm' ? chord(r + 'm7') : c; };
// Three voices as close as possible to the previous ones, so the accompaniment moves by small steps.
export function voice(c, prev, lo, hi, k = 0) {
  const p = c.pcs.length > 3 ? [c.pcs[1], c.pcs[2], c.pcs[3]] : c.pcs; let best = null, bc = 1e9;
  for (let s = 0; s < 3; s++) for (let base = lo; base < lo + 12; base++) {
    if ((base - k + 1200) % 12 !== p[s]) continue;
    const v = [base]; for (let i = 1; i < 3; i++) { let n = v[i - 1] + 1; while ((n - k + 1200) % 12 !== p[(s + i) % 3]) n++; v.push(n); }
    if (v[2] > hi) continue; let cost = 0; for (let i = 0; i < 3; i++) cost += prev ? Math.abs(v[i] - prev[i]) : Math.abs(v[i] - (lo + hi) / 2);
    if (cost < bc) { bc = cost; best = v; }
  }
  return best || p.map((x) => lo + ((x + k - lo) % 12 + 12) % 12).sort((a, b) => a - b);
}
export const near = (pc, at) => { let m = at - (((at - pc) % 12) + 12) % 12; if (at - m > 6) m += 12; return m; };   // closest note of that name
export function rng(a = 7) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
