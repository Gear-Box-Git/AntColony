// The world around the nest: weather, birds, insects, machines, and the hush below ground.
const SEASON_BIRDS = [1, .8, .4], clamp = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
class Loop {     // a looping bed that only exists while it can be heard
  constructor(kit, name, out, rate = 1) { this.kit = kit; this.name = name; this.out = out; this.rate = rate; this.g = 0; this.src = null; this.quiet = 0; }
  set(g, tc = .6) {
    const { ctx, bank } = this.kit; if (g < .0015) g = 0;
    if (!this.src) { if (!g || !bank.fx[this.name]) return; const s = this.src = ctx.createBufferSource(); s.buffer = bank.fx[this.name][0]; s.loop = true; s.playbackRate.value = this.rate; this.gain = ctx.createGain(); this.gain.gain.value = 0; s.connect(this.gain).connect(this.out); s.start(0, Math.random() * s.buffer.duration * .5); this.g = 0; }
    if (g === 0) { if (this.g === 0) { if (++this.quiet > 60) { this.src.stop(); this.src.disconnect(); this.gain.disconnect(); this.src = null; this.quiet = 0; } return; } } else this.quiet = 0;
    if (g !== this.g && (Math.abs(g - this.g) > .004 || g === 0)) { this.g = g; this.gain.gain.setTargetAtTime(g, ctx.currentTime, tc); }
  }
}
export class Ambience {
  constructor(kit) {
    this.kit = kit; const c = kit.ctx, f = (type, freq, q = .7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q; return b; };
    this.outside = c.createGain(); this.lp = f('lowpass', 18000, .5); this.outside.connect(this.lp).connect(kit.sfxBus); this.inside = c.createGain(); this.inside.connect(kit.sfxBus);
    this.windF = f('bandpass', 420, .8); this.windF.connect(f('lowpass', 1100)).connect(this.outside); this.beeP = c.createStereoPanner(); this.beeP.connect(this.outside); this.mowP = c.createStereoPanner(); this.mowF = f('lowpass', 900); this.mowP.connect(this.mowF).connect(this.outside);
    const L = (n, o, r) => new Loop(kit, n, o, r);
    this.L = { wind: L('wind', this.windF), cricket: L('cricket', this.outside), rain: L('rain', this.outside), drops: L('drops', this.inside), rumble: L('rumble', this.inside), bee: L('bee', this.beeP), mower: L('mower', this.mowP), vac: L('vac', this.mowP), fridge: L('fridge', this.outside), flutter: L('flutter', this.outside) };
    this.t = 0; this.acc = 0; this.bird = 1.5; this.thunder = 3; this.soon = 0; this.under = 1; this.gust = .5;
  }
  update(dt, s) {
    this.acc += dt; if (this.acc < .1) return; dt = Math.min(.3, this.acc); this.acc = 0; this.t += dt;
    const k = this.kit, now = k.ctx.currentTime, L = this.L, play = s.screen === 'play', house = play && s.map === 'house', green = play && s.map === 'greenhouse', cold = s.screen === 'result', air = s.screen === 'flight', above = play ? clamp(s.lawnness ?? 1) : 1, night = play ? s.night || 0 : air ? .4 : 0, storm = play ? s.storm || 0 : 0, rain = play && s.rain || storm > .3, day = 1 - night;
    const fq = 260 * (18000 / 260) ** above, og = .5 + .5 * above; if (Math.abs(above - this.under) > .01) { this.under = above; this.lp.frequency.setTargetAtTime(fq, now, .12); this.outside.gain.setTargetAtTime(og, now, .15); }
    this.gust = clamp(this.gust + (Math.random() - .5) * .14 + (.35 - this.gust) * .012); const wf = 300 + this.gust * 380 + storm * 260; if (Math.abs(wf - (this.wf || 0)) > 12) { this.wf = wf; this.windF.frequency.setTargetAtTime(wf, now, .5); }
    L.wind.set((.03 + this.gust ** 2 * .32 + (s.season === 2 ? .04 : 0) + storm * .3 + (air ? .16 : 0) + (cold ? .1 : 0)) * (house ? .25 : green ? .5 : 1), 1);
    L.cricket.set(night * (s.season === 2 ? .055 : .085) * (rain ? .15 : 1) * (house ? .25 : 1) * (play ? 1 : 0), 1.4);
    L.rain.set(rain ? (storm > .3 ? .22 : .16) * (house ? .4 : 1) : 0, 1.5); L.drops.set(rain ? .05 * (1 - above) : 0, 1.5); L.rumble.set(play ? (1 - above) * .15 + storm * .12 : 0, .5);
    const hum = !rain && play ? day * (green ? .055 : house ? 0 : s.season < 2 ? .014 : 0) * (.4 + .6 * clamp(Math.sin(this.t * .23) + .4)) : 0; L.bee.set(hum, .8); if (hum) this.beeP.pan.setTargetAtTime(Math.sin(this.t * .31) * .8, now, .4);
    this.soon = s.mowerSoon && !s.mower ? this.soon + dt * Math.max(1, s.speed || 0) : 0;
    const m = s.mower ? .5 : this.soon ? .02 + Math.min(1, this.soon / 40) ** 1.6 * .13 : 0; (house ? L.vac : L.mower).set(m, s.mower ? .7 : 1.5); (house ? L.mower : L.vac).set(0);
    if (m) { this.mowF.frequency.setTargetAtTime(s.mower ? 5200 : 420 + 500 * Math.min(1, this.soon / 40), now, .8); this.mowP.pan.setTargetAtTime(Math.sin(this.t * (s.mower ? .8 : .2)) * .6, now, .3); }
    L.fridge.set(house && (this.t % 95) < 52 ? .05 : 0, 1.2); L.flutter.set(air ? .13 : 0, .8);
    if ((this.bird -= dt) < 0) { this.bird = 2.2 + Math.random() * 7 + night * 14 + (house ? 6 : 0); if (day > .5 && !rain && !cold && Math.random() < SEASON_BIRDS[s.season | 0] + .1) this.sing(house ? .3 : 1); }
    if (storm > .3) { if ((this.thunder -= dt) < 0) { this.thunder = 5 + Math.random() * 9; this.boom(.35 + Math.random() * .6); } } else this.thunder = Math.min(this.thunder, 2.5);
  }
  sing(g = 1, when = 0) { const d = .25 + Math.random() * .75; this.kit.play('bird' + (Math.random() * 4 | 0), { v: .11 * d * g, rate: .84 + Math.random() * .3, pan: Math.random() * 1.6 - .8, send: .5 * (1.3 - d), when, prio: 0, bus: this.outside, pool: 'amb' }); }
  // The kitchen clock ticks on the beat, so it never fights the band.
  tick(when, n, g) { this.kit.play('clock', { n, v: g, when, pan: -.35, prio: 0, bus: this.outside, pool: 'amb', send: .3, exact: 1 }); }
  dawn() { for (let i = 0; i < 4; i++) this.sing(1.2, i * .45 + Math.random() * .3); }
  boom(v) { this.kit.play('thunder', { v: v * 1.05, rate: .8 + Math.random() * .35, pan: Math.random() * 1.2 - .6, prio: 2, bus: this.outside, pool: 'amb', send: .3 }); this.kit.duck(.75, 1.6); }
}
