// The whole sound of the game. All music and effects are written and synthesised here; there are no audio files.
//   const audio = new AudioKit(settings)      settings.music and settings.sfx are 0..1
//   audio.resume() on the first click, audio.update(dt, state) every frame, audio.event(e, at) for sim events.
// Signal: instruments -> music bus -+-> glue compressor -> limiter -> soft ceiling -> speakers
//         voices, ambience -> sfx bus +       (both also feed one small wooden room reverb)
import { Bank, roomIR } from './bank.js';
import { Band } from './band.js';
import { Ambience } from './ambience.js';
import { EVENTS, UI } from './sfx.js';
import { near } from './theory.js';

// Mix of the ensemble: level, stereo place, room, release, attack.
const MIX = {
  marimba: [.62, -.14, .20, .12], kalimba: [.50, .24, .26, .15], vibes: [.46, .12, .28, .2], celesta: [.34, .32, .36, .25], box: [.50, -.05, .42, .3], glass: [.36, -.28, .45, .3], log: [.80, -.18, .16, .1],
  pizz: [.72, -.34, .22, .08], uke: [.62, .38, .16, .12], bass: [.56, 0, .05, .07], reed: [.52, .1, .26, .07, .02], strings: [.48, -.12, .34, .16, .05],
  shaker: [.62, .44, .08], brush: [.62, -.26, .12], swish: [.26, -.3, .1], hat: [.22, .4, .06], wood: [.2, .34, .2], kick: [.34, 0, .04], tom: [.42, -.08, .2], ting: [.07, .5, .4], gong: [.4, 0, .4],
};
const PENTA = [0, 2, 4, 7, 9], AHEAD = .28, MAX_MUSIC = 40;
const BRUSH = [
  { i: 'marimba', two: 'kalimba', at: 60, v: .7, gap: 1.15, hiss: 1500, q: .8, air: .045 },     // gather: warm marimba
  { i: 'pizz', drum: 'skin', at: 48, v: .7, gap: 1.35, hiss: 600, q: .7, air: .05 },             // guard: low string and rounded drum
  { i: 'log', drum: 'scrape', at: 53, v: .85, gap: 1.05, hiss: 900, q: .6, air: .075 },          // dig: tuned wood and crumbs
  { i: 'glass', two: 'celesta', at: 72, v: .56, gap: 1.3, hiss: 3600, q: 1.4, air: .05 },        // keep: glass and air
];
class Pool {     // a fixed set of voices, so nothing piles up however busy the garden is
  constructor(kit, n) { this.kit = kit; this.v = []; for (let i = 0; i < n; i++) { const g = kit.ctx.createGain(), p = kit.ctx.createStereoPanner(), s = kit.ctx.createGain(); g.connect(p); p.connect(s).connect(kit.verb); this.v.push({ g, p, s, src: null, end: 0, prio: 0, bus: null }); } }
  get(now, prio) { let b = null, bs = 1e9; for (const v of this.v) { if (v.end <= now) return v; const s = v.prio * 10 + (v.end - now); if (s < bs) { bs = s; b = v; } } return b.prio <= prio ? b : null; }
}
export class AudioKit {
  constructor(settings = {}, opts = {}) {
    this.volM = settings.music ?? .8; this.volS = settings.sfx ?? .8; if (settings.muted) this.volM = this.volS = 0;
    this.bank = new Bank(); this.given = opts.ctx || null; this.ctx = null; this.band = new Band(opts.seed || (Date.now() & 0xffff)); this.last = {}; this.heat = {}; this.state = { screen: 'title' }; this.lost = false;
    this.cur = { key: 5, ch: null, spe: .3, t0: 0, n: 8 }; this.bars = []; this.nextBar = 0; this.live = 0; this.hauls = 0; this.grid = 0; this.step = 0; this.lift = 0; this.log = opts.log ? [] : null; this.br = null; this.hold = false; this.front = false;    // front: event and interface sounds sit above the band
    if (!opts.manual) this.bank.start();
  }
  // Call from a user gesture. Safe to call again and again; also wakes a suspended context.
  resume() {
    if (this.dead) return; this.hold = false;
    if (!this.ctx) { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!this.given && !C) return; try { this.ctx = this.given || new C({ latencyHint: 'interactive' }); } catch { return; } this.build(); }
    if (!this.given && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  suspend() { this.hold = true; if (this.ctx && !this.given) this.ctx.suspend().catch(() => {}); }
  build() {
    const c = this.ctx, G = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; }, comp = (th, ra, at, re, kn) => { const d = c.createDynamicsCompressor(); d.threshold.value = th; d.ratio.value = ra; d.attack.value = at; d.release.value = re; d.knee.value = kn; return d; };
    this.musicBus = G(); this.musLP = c.createBiquadFilter(); this.musLP.type = 'lowpass'; this.musLP.frequency.value = 18000; this.musLP.Q.value = .3; this.duckG = G(); this.musVol = G(0); this.sfxBus = G(); this.sfxVol = G(0); this.master = G(1);
    this.verb = c.createConvolver(); this.verb.buffer = roomIR(c); this.verb.normalize = true; this.mVerb = c.createConvolver(); this.mVerb.buffer = this.verb.buffer;
    const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 1900; air.gain.value = 3.5; this.musicBus.connect(air).connect(this.musLP); this.mVerb.connect(this.musLP); this.musLP.connect(this.duckG).connect(this.musVol).connect(this.master); this.verb.connect(this.sfxBus); this.sfxBus.connect(this.sfxVol).connect(this.master);
    // Chrome's compressor adds make-up gain, so the trims after each stage take it away again.
    const glue = comp(-16, 2.2, .012, .22, 12), lim = comp(-5, 20, .002, .12, 2), t1 = G(.62), t2 = G(.8), shape = c.createWaveShaper(), N = 2049, cv = new Float32Array(N), top = .8, kn = .5;
    for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < kn ? a : kn + (top - kn) * Math.tanh((a - kn) / (top - kn))); } shape.curve = cv; shape.oversample = '2x';
    const dc = c.createBiquadFilter(); dc.type = 'highpass'; dc.frequency.value = 28; this.master.connect(dc).connect(glue).connect(t1).connect(lim).connect(t2).connect(G2(c, .5)).connect(shape); shape.connect(c.destination); this.out = shape;
    this.ins = {}; for (const [n, [g, p, s]] of Object.entries(MIX)) { const a = G(g), b = c.createStereoPanner(), d = G(s); b.pan.value = p; a.connect(b).connect(this.musicBus); a.connect(d).connect(this.mVerb); this.ins[n] = a; }
    this.sfx = new Pool(this, 20); this.amb = new Pool(this, 6); this.ambience = new Ambience(this);
    this.setVolumes(this.volM, this.volS, .6); this.nextBar = 0; this.grid = 0;
  }
  // 0..1 sliders. 0.8 is the reference mix; the curve is squared so the slider feels even.
  setVolumes(music, sfx, tc = .05) { this.volM = music; this.volS = sfx; if (!this.ctx) return; const t = this.ctx.currentTime, f = (v) => v * v * 1.5625; this.musVol.gain.setTargetAtTime(f(music), t, tc); this.sfxVol.gain.setTargetAtTime(f(sfx), t, tc); }
  lean(to, tc) { const t = this.ctx.currentTime, g = this.musicBus.gain; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, tc); }     // the band steps back while you paint
  duck(to, sec) { const t = this.ctx.currentTime, g = this.duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, .04); g.setTargetAtTime(1, t + sec * .4, sec * .4); }

  update(dt, state) {
    if (state) this.state = state; const s = this.state, c = this.ctx; if (!c || this.hold) return; const now = c.currentTime;
    if (s.screen === 'title' || s.screen === 'flight') this.lost = false; if (s.screen === 'result') this.seen = true; else if (this.seen) { this.seen = false; this.lost = false; } s.lost = s.won === false || this.lost;
    const dim = s.screen === 'play' && s.speed === 0 ? 1 : 0; if (dim !== this.dim) { this.dim = dim; this.musLP.frequency.setTargetAtTime(dim ? 1300 : 18000, now, .15); }
    this.score(now, s); this.haul(now, s); this.ambience.update(dt, s); this.brushing(now);
  }
  // ---- music clock: compose a bar shortly before it is due, hand its notes to the audio clock a little ahead ----
  score(now, s) {
    if (!this.bank.inst.pizz) return; if (this.nextBar < now - .3) { this.nextBar = now + .12; this.bars.length = 0; }
    while (this.nextBar < now + .45) {
      const b = this.band.next(s), spe = 30 / b.bpm; b.t0 = this.nextBar; b.spe = spe; b.i = 0; this.nextBar += b.n * spe; this.bars.push(b);
      if (s.map === 'house' && s.screen === 'play' && !s.storm) for (let i = 0; i < 2; i++) this.ambience.tick(b.t0 - now + i * 4 * spe, i, .035 + .03 * (s.night || 0)); if (this.log) this.log.push({ t: b.t0, name: b.name, bar: b.bar, bpm: b.bpm, orch: b.orch, notes: b.notes.length });
    }
    while (this.bars.length) {
      const b = this.bars[0]; if (now >= b.t0) this.cur = b;
      while (b.i < b.notes.length) { const q = b.notes[b.i], t = b.t0 + q.t * b.spe + (q.off || 0); if (t > now + AHEAD) return; b.i++; if (t > now - .12) this.note(q, Math.max(now, t), q.d * b.spe, b); }
      if (now < b.t0 + b.n * b.spe) return; this.bars.shift();
    }
  }
  note(q, t, d, b) {
    if (this.volM <= 0 || this.live >= MAX_MUSIC) return; const c = this.ctx, M = MIX[q.i]; let buf, rate = 1;
    if (q.dr || !this.bank.inst[q.i]) { const a = this.bank.fx[q.i]; if (!a) return; buf = a[Math.random() * a.length | 0]; rate = q.dr ? .97 + Math.random() * .06 : 1; if (q.i === 'tom' && q.m !== 60) rate = 2 ** ((q.m - 45) / 24); } else { const p = this.bank.pick(q.i, q.m); if (!p) return; buf = p.b; rate = 2 ** ((q.m - p.m) / 12); }
    if (!q.dr && !q.off) t += Math.random() * .007; const s = c.createBufferSource(), g = c.createGain(), v = (q.v * q.v * 1.15 + q.v * .12) * b.gain, len = buf.duration / rate, rel = M[3] || .1, sus = M[4] || 0; s.buffer = buf; s.playbackRate.value = rate; let end = t + len;
    if (sus) { const at = q.slow ? .16 : sus, off = Math.max(t + at, t + d - rel * .3); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + at); if (q.d > 3 && !q.slow) g.gain.linearRampToValueAtTime(v * .82, off); else g.gain.setValueAtTime(v, off); g.gain.setTargetAtTime(0, off, rel * .6); end = Math.min(end, off + rel * 4); }
    else { g.gain.setValueAtTime(v, t); const ring = q.i === 'bass' ? 0 : q.i === 'pizz' ? .1 : b.short ? .1 : q.lead ? .5 : .35; if (!q.dr && t + d + ring < end) { g.gain.setTargetAtTime(0, t + d + ring, rel); end = Math.min(end, t + d + ring + rel * 6); } }
    s.connect(g).connect(this.ins[q.i]); s.start(t); s.stop(end); this.live++; s.onended = () => { this.live--; g.disconnect(); s.disconnect(); };
  }
  chordNow(t = this.ctx.currentTime) { let b = this.cur; for (const x of this.bars) if (t >= x.t0) b = x; const k = this.band.mode ? b.key : 5; if (!b.ch) return { root: 5, pcs: [5, 9, 0], key: 5 }; const e = (t - b.t0) / b.spe / b.n, c = b.ch[Math.max(0, Math.min(b.ch.length - 1, e * b.ch.length | 0))]; return { root: (c.root + k + 12) % 12, pcs: c.pcs.map((p) => (p + k + 12) % 12), key: (k + 12) % 12 }; }
  beat(div = 1) { const b = this.cur, now = this.ctx.currentTime; if (!b.t0) return now; const st = b.spe * div; return b.t0 + Math.ceil((now + .01 - b.t0) / st) * st; }     // next slot on the musical grid
  // Food coming home: each load is a tiny pluck on the next free slot of the grid, following the harmony.
  haul(now) {
    const b = this.cur; if (!b.t0) return; const st = b.spe / 2; if (this.grid < now) this.grid = b.t0 + Math.ceil((now - b.t0) / st) * st;
    while (this.grid < now + .07) {
      const t = this.grid, k = Math.round((t - b.t0) / st); this.grid += st; if (this.hauls < 1) continue; const odd = k % 2; if (odd && this.hauls < 3) continue;
      const busy = Math.min(1, this.hauls / 8), c = this.chordNow(t), i = this.step++, w = [0, 2, 1, 3, 2, 4, 3, 1][i % 8] + (busy > .5 && i % 16 > 7 ? 1 : 0), T = c.pcs, oct = Math.floor(w / 3), kind = this.haulKind; this.hauls = Math.max(0, this.hauls - 1 - this.hauls * .3);
      let m = near(T[w % 3], 77) + oct * 12; if (m > 93) m -= 12; if (odd) { const p = PENTA.map((x) => (x + c.key) % 12); m = near(p[i % 5], m); }
      const oak = this.state.map === 'oak'; this.tone(kind === 'dew' ? 'celesta' : kind === 'leaf' ? 'pizz' : oak ? 'log' : 'kalimba', m - (kind === 'leaf' || oak ? 12 : 0), { v: (.17 + busy * .06) * (odd ? .7 : 1) * this.haulG, pan: this.haulP * .6 + (i % 3 - 1) * .15, when: t - now, dur: .12, prio: 0, send: .2 });
    }
  }
  // ---- voices ----
  // v level, rate pitch, pan, when seconds from now, prio 0..3 (who may steal), dur cuts the sound short.
  start(buf, o, rate) {
    const c = this.ctx, now = c.currentTime; if (this.volS <= 0) return null; const P = o.pool === 'amb' ? this.amb : this.sfx, V = P.get(now, o.prio || 0); if (!V) return null; const t = now + Math.max(0, o.when || 0), bus = o.bus || this.sfxBus;
    if (V.src) { V.src.onended = null; try { V.src.stop(); } catch {} V.src.disconnect(); } if (V.bus !== bus) { if (V.bus) V.p.disconnect(V.bus); V.p.connect(bus); V.bus = bus; }
    const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; let len = buf.duration / rate; V.g.gain.cancelScheduledValues(0); V.g.gain.setValueAtTime((o.v ?? .5) * (P === this.amb || !this.front ? 1 : (o.prio || 0) >= 2 ? 2.1 : 1.6), t);
    if (o.dur && o.dur < len) { V.g.gain.setTargetAtTime(0, t + o.dur, .05); len = o.dur + .3; } V.p.pan.setValueAtTime(Math.max(-1, Math.min(1, o.pan || 0)), t); V.s.gain.setValueAtTime(o.send ?? .15, t); s.connect(V.g); s.start(t); s.stop(t + len); V.src = s; V.end = t + len; V.prio = o.prio || 0; s.onended = () => { if (V.src === s) V.src = null; s.disconnect(); }; return V;
  }
  play(name, o = {}) { const a = this.bank.fx[name]; if (!a) return null; return this.start(a[o.n ?? Math.random() * a.length | 0], o, (o.rate || 1) * (o.exact ? 1 : .96 + Math.random() * .08)); }
  tone(inst, m, o = {}) { const p = this.bank.pick(inst, m); return p && this.start(p.b, o, 2 ** ((m - p.m) / 12)); }
  // True if this kind may sound now. Crowds get quieter instead of louder: this.crowd scales the level.
  gate(name, gap) { const t = this.ctx.currentTime, l = this.last[name] ?? -9, h = (this.heat[name] || 0) * Math.exp(-(t - (this.heatT?.[name] ?? t)) / .8) + 1; (this.heatT ||= {})[name] = t; this.heat[name] = h; if (t - l < gap) return false; this.last[name] = t; this.crowd = 1 / Math.sqrt(1 + Math.max(0, h - 3) / 5); return true; }
  // Short tune made of scale steps against the current harmony, starting on the next eighth.
  jingle(steps, o = {}) { const b = this.cur, sp = b.t0 ? b.spe : .3, w = o.now ? 0 : this.beat(1) - this.ctx.currentTime, c = this.chordNow(this.ctx.currentTime + w), r = near(o.tonic ? c.key : c.root, o.at || 72), T = o.tonic ? [0, 4, 7] : [0, (c.pcs[1] - c.root + 12) % 12, (c.pcs[2] - c.root + 12) % 12]; for (const [t, s, v = 1] of steps) this.tone(o.inst || 'kalimba', r + T[((s % 3) + 3) % 3] + 12 * Math.floor(s / 3), { v: (o.v || .4) * v, when: w + t * sp * (o.pace || 1), pan: o.pan || 0, prio: 2, send: .35 }); }

  event(e, at) { if (!this.ctx || this.hold) return; const type = typeof e === 'string' ? e : e.type, f = EVENTS[type]; if (type === 'lost') this.lost = true; if (!f) return; this.front = true; f(this, typeof e === 'string' ? {} : e, at ? at.gain ?? 1 : 1, at ? at.pan || 0 : 0); this.front = false; }
  ui(name) { if (!this.ctx || this.hold) return; const f = UI[name] || UI.click; if (this.gate('ui' + name, .03)) { this.front = true; f(this); this.front = false; } }

  // ---- the scent brush ----
  brush(phase, info = {}) {
    if (!this.ctx || this.hold) return; const now = this.ctx.currentTime, B = BRUSH[info.type | 0] || BRUSH[0];
    if (phase === 'empty') { if (this.gate('empty', .28)) { this.play('thud', { v: .46, prio: 3, send: .05 }); this.play('tick', { v: .1, rate: .6, prio: 1 }); } if (this.br) this.br.speed = 0; return; }
    if (phase === 'start') { this.hush(now); this.br = { type: info.type | 0, len: info.len || 0, at: info.len || 0, i: -1, last: 0, t: now, speed: 0, m: B.at }; this.lean(.78, .08); this.air(B, now); this.stroke(B, now, .8); return; }
    const b = this.br; if (!b) return;
    if (phase === 'move') {
      b.speed = info.speed ?? 0; b.t = now; b.len = info.len ?? b.len; const d = b.len - b.at;
      if (d >= B.gap && now - b.last > .062) { if (d > B.gap * 3) { b.i++; b.at = b.len; } else b.at += B.gap; this.stroke(B, now, Math.min(1, .62 + b.speed * .02)); } return;
    }
    if (phase === 'end') { this.hush(now); this.lean(1, .5); this.br = null; if (b.i >= 1) this.resolve(B, b, now); }
  }
  // Climb two octaves of the key's pentatonic, then rock up and down near the top like a held breath.
  stroke(B, now, v) {
    const b = this.br; b.i++; b.last = now; const i = b.i < 11 ? b.i : 6 + Math.abs(3 - (b.i - 11) % 8), k = this.chordNow().key, base = near(k, B.at); const m = b.m = base + PENTA[i % 5] + 12 * Math.floor(i / 5), pan = Math.sin(b.i * .7) * .15;
    this.tone(B.i, m, { v: B.v * v * (b.i % 4 ? .85 : 1), prio: 3, pan, send: .3, dur: .7 }); if (B.two && b.i % 2 === 0) this.tone(B.two, m + 12, { v: B.v * v * .26, prio: 2, pan: -pan, send: .4 }); if (B.drum && (b.i % 2 === 0 || B.drum === 'scrape')) this.play(B.drum, { v: B.drum === 'skin' ? .34 * v : .13 * v, rate: B.drum === 'skin' ? 1 + (b.i % 4) * .04 : 1, prio: 2, send: .15 });
  }
  // Ends on the chord the band is playing, rolled upward to its root, so every stroke sounds finished.
  resolve(B, b, now) {
    const c = this.chordNow(), top = b.m + (((c.root - b.m) % 12) + 12) % 12, N = []; let m = top; while (N.length < (b.len > 6 ? 4 : 3)) { if (c.pcs.slice(0, 3).includes(((m % 12) + 12) % 12)) N.unshift(m); m--; } const big = Math.min(1, .7 + b.len / 60);
    N.forEach((n, i) => { this.tone(B.i, n, { v: B.v * .72 * big, when: .03 + i * .05, prio: 3, pan: (i - 1.5) * .12, send: .45 }); if (i > 0) this.tone(B.two || (b.type === 2 ? 'marimba' : 'uke'), n + (b.type === 1 ? 0 : 12), { v: B.v * .22 * big, when: .05 + i * .05, prio: 2, pan: (1.5 - i) * .15, send: .5 }); });
    if (b.type === 1) this.play('skin', { v: .4, rate: .8, prio: 2, when: .18, send: .3 }); if (b.type === 2) this.play('tap', { v: .2, prio: 2, when: .22, send: .3 });
  }
  air(B, now) { const a = this.bank.fx.hush; if (!a || this.volS <= 0) return; const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = a[0]; s.loop = true; f.type = 'bandpass'; f.frequency.value = B.hiss; f.Q.value = B.q; g.gain.value = 0; s.connect(f).connect(g).connect(this.sfxBus); s.start(now, Math.random()); this.wash = { s, f, g, B, v: 0 }; }
  brushing(now) { const w = this.wash, b = this.br; if (!w || !b) return; const v = now - b.t > .09 ? 0 : Math.min(1, b.speed / 22); if (Math.abs(v - w.v) < .03) return; w.v = v; w.g.gain.setTargetAtTime(v * w.B.air * 6, now, v ? .05 : .09); w.f.frequency.setTargetAtTime(w.B.hiss * (.8 + v * .7 + Math.min(.5, b.len * .012)), now, .08); }
  hush(now) { const w = this.wash; if (!w) return; w.g.gain.setTargetAtTime(0, now, .06); w.s.stop(now + .5); w.s.onended = () => { w.g.disconnect(); w.f.disconnect(); }; this.wash = null; }

  dispose() { this.dead = this.bank.dead = true; if (this.ctx && !this.given) this.ctx.close().catch(() => {}); this.ctx = null; }
}
const G2 = (c, v) => { const g = c.createGain(); g.gain.value = v; return g; };
