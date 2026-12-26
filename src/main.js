// Glue: game states, the loop, saving, and passing what happens in the sim on to picture, sound and interface.
import { Sim } from './sim/sim.js';
import { Bot } from './sim/bot.js';
import { DAY } from './sim/constants.js';
import { Stage } from './render/stage.js';
import { FlightShow } from './render/flight.js';
import { UI, DEFAULT_SETTINGS } from './ui/ui.js';
import { AudioKit } from './audio/audio.js';
import { Input } from './input.js';

const KEY = 'antcolony.', load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v ?? d; } catch { return d; } };
const store = (k, v) => { try { if (v === null) localStorage.removeItem(KEY + k); else localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } };
const freshProfile = () => ({ unlocked: ['lawn'], skills: [], best: {}, tutorialDone: false, years: 0, seen: {} });
const Q = new URLSearchParams(location.search);

class Game {
  constructor() {
    this.settings = { ...DEFAULT_SETTINGS, ...load('settings', {}) }; this.profile = { ...freshProfile(), ...load('profile', {}) }; this.desktop = !!window.desktop; if (Q.has('shots')) this.settings.shots = true;
    this.state = 'title'; this.sim = null; this.brush = 0; this.speed = 1; this.last = 1; this.uiRoot = document.getElementById('ui'); this.saveT = 0; this.endT = 0; this.homeRate = []; this.level = 'normal';
    this.canvas = document.getElementById('view'); this.stage = new Stage(this.canvas, this.settings); this.q0 = this.settings.quality;
    this.audio = null; try { this.audio = new AudioKit({ music: this.settings.music, sfx: this.settings.effects }); } catch (e) { console.warn('No sound', e); }
    this.ui = new UI(this.uiRoot, this); this.input = new Input(this, this.canvas);
    addEventListener('resize', () => { this.stage.resize(); this.show?.resize(innerWidth, innerHeight); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.saveNow(); this.audio?.suspend(); } else if (this.woke) this.audio?.resume(); }); addEventListener('pagehide', () => this.saveNow()); addEventListener('pointerdown', () => this.wake(), true); addEventListener('keydown', () => this.wake(), true);
  }
  async boot() { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]); await this.titleScene(); this.t0 = performance.now(); if (!Q.has('manual')) requestAnimationFrame(this.frame); window.__ready = true; }
  wake() { this.woke = true; this.audio?.resume(); }

  // ---- states ----
  async titleScene() {
    const o = (this.titleSave ||= (await import('./title-colony.json')).default), s = Sim.load(structuredClone(o)); this.state = 'title'; this.demo = s; this.demoBot = new Bot(s, 1); this.sim = null; this.stage.load(s); this.stage.rig.jump(3, 1.5, 27); this.speed = 1;
  }
  startGame({ map = 'lawn', level = 'normal', skills, tutorial, bonus = 0 } = {}) {
    this.closeShow(); if (tutorial) this.ui.tut.arm = true; const s = new Sim({ map, level, skills: skills || this.profile.skills, bonus, seed: (Math.random() * 1e9) | 0 }); this.enter(s); this.saveNow();
  }
  enter(s) { this.sim = s; this.demo = null; this.state = 'play'; this.speed = 1; this.brush = 0; this.endT = 0; this.stage.load(s); s.findOptions(); this.home(true); }
  continueGame() { const o = load('save', null); if (!o) return false; try { this.enter(Sim.load(o)); if (this.sim.phase !== 'play') this.endT = .5; return true; } catch (e) { console.error(e); this.ui.toast('That save could not be opened', 'bad'); return false; } }
  hasSave() { const o = load('meta', null); return o && localStorage.getItem(KEY + 'save') ? o : null; }
  saveNow() { const s = this.sim; if (!s || this.state !== 'play' || this.input?.mode === 'paint') return false; const ok = store('save', s.save()); if (ok) store('meta', { map: s.map.id, day: s.day, ants: s.workers, year: s.year }); return ok; }
  toTitle() { this.saveNow(); this.closeShow(); this.titleScene(); }
  retry() { const s = this.sim; this.startGame({ map: s ? s.map.id : 'lawn', level: s ? s.level : 'normal' }); }
  beginFlight(lost) {
    this.saveNow(); const s = this.sim; this.state = 'flight'; this.ui.setCursor({ x: 0, y: 0, brush: 0, visible: false }); this.show = new FlightShow(this.stage.renderer, this); this.show.onDone = (r) => this.endYear(r); this.show.start({ sim: s, lost }); this.show.resize(innerWidth, innerHeight);
  }
  endYear(r) {
    const s = this.sim, P = this.profile; for (const k of Object.keys(r.landings || {})) if (r.landings[k] > 0 && !P.unlocked.includes(k)) P.unlocked.push(k);
    if (!P.unlocked.includes(r.next) && r.next) P.unlocked.push(r.next); P.years++; const n = s.princesses, b = P.best[s.map.id]; if (!b || n > (b.queens ?? b)) P.best[s.map.id] = { queens: n, ants: s.workers }; if (r.skill && !P.skills.includes(r.skill)) P.skills.push(r.skill); this.saveProfile(); this.closeShow();
    if (r.stay) { s.nextYear(r.awake); this.enter(s); this.saveNow(); } else this.startGame({ map: r.next || s.map.id, level: r.level || s.level, skills: P.skills, bonus: r.bonus || 0 });
  }
  closeShow() { if (this.show) { this.show.dispose(); this.show = null; } this.stage.resize(); }

  // ---- controls used by the interface ----
  setBrush(i) { if (this.input?.mode) return; this.brush = i; }
  setSpeed(n) { if (n) this.last = n; this.speed = n; }
  togglePause() { this.setSpeed(this.speed ? 0 : this.last || 1); }
  flyTo(at) { this.stage.rig.flyTo(at, at.zone === 0 ? 24 : 19); }
  home(now) { const r = this.stage.rig, u = this.sim && this.sim.map.up; if (now) r.jump(0, u ? .5 : .5, 27); else { r.tx = 0; r.tt = .5; r.td = 27; } }
  saveSettings() { store('settings', this.settings); this.audio?.setVolumes(this.settings.music, this.settings.effects); if (this.settings.quality !== this.q0) { this.q0 = this.settings.quality; this.stage.setQuality(this.q0); this.stage.resize(); } this.ui?.layout(); }
  saveProfile() { store('profile', this.profile); }
  resetProgress() { for (const k of ['save', 'meta', 'profile']) store(k, null); this.profile = freshProfile(); }
  togglePlug() { return this.sim.togglePlug(); }
  sealGap(g) { g.want = true; }
  cancelSite(id) { this.sim.cancelSite(id); }
  toggleFullscreen() { if (window.desktop) window.desktop.fullscreen(); else if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
  quit() { this.saveNow(); window.desktop?.quit(); }

  // ---- the loop ----
  frame = (t) => { requestAnimationFrame(this.frame); const raw = t - this.t0; this.t0 = t; this.tick(Math.min(.1, Math.max(0, raw / 1000))); if (!document.hidden && this.state !== 'flight') this.stage.govern(raw); };
  tick(dt) {
    const s = this.sim || this.demo, playing = this.state === 'play'; if (!s) return;
    this.input.update(dt);
    if (this.state === 'title' && this.demo) { this.demoBot.step(dt); s.update(dt); if (s.phase !== 'play' || s.day > 26) { this.titleScene(); return; } const r = this.stage.rig, k = performance.now() / 1000; r.tx = 3 + Math.sin(k * .05) * 6; r.tt = 1.5 + Math.sin(k * .037 + 1) * 5; r.td = 27 + Math.sin(k * .06) * 4; }
    if (playing && s.phase === 'play') s.update(dt * this.speed);
    const ev = s.events; s.events = [];
    if (playing) { if (ev.length) this.ui.events(ev); for (const e of ev) { this.stage.m.fx.event(e); this.audio?.event(e, this.ear(e)); if (e.type === 'store') this.homeRate.push(s.t); if (e.type === 'day') this.saveNow(); } }
    else if (this.demo) for (const e of ev) this.stage.m.fx.event(e);
    if (playing && s.phase !== 'play') { this.endT += dt; if (this.endT > 2.2) this.beginFlight(s.phase === 'lost'); }
    if (this.state === 'flight' && this.show) { this.show.update(dt); this.show?.render(); } else { this.stage.update(dt); this.stage.render(); }
    this.ui.update(dt); this.sound(dt, s);
    if (playing && (this.saveT += dt) > 25) { this.saveT = 0; this.saveNow(); }
  }
  /** Where a sound comes from, as heard from the camera. */
  ear(e) {
    if (e.x === undefined) return { pan: 0, gain: 1 }; const outside = ['pick', 'dump', 'flip', 'chomp', 'gone', 'beetle', 'spider', 'beaten', 'party', 'picnic', 'feast', 'lost?'].includes(e.type), zone = e.zone ?? (outside ? 0 : 1), p = this.stage.project(zone, e.x, e.y), w = innerWidth, h = innerHeight, dx = p.x / w * 2 - 1, dy = p.y / h * 2 - 1, off = Math.max(0, Math.hypot(dx * .8, dy * .8) - .7), big = ['breach', 'spider', 'beetle', 'beaten', 'sealed', 'roomdone', 'knock', 'beak', 'picnic', 'hatch'].includes(e.type);
    return { pan: Math.max(-1, Math.min(1, dx * .8)), gain: Math.max(big ? .5 : 0, (1 - off * 1.4)) * Math.min(1, 24 / this.stage.rig.d + .15) };
  }
  sound(dt, s) {
    const A = this.audio; if (!A) return; const v = this.stage.view, T = s.threats, raid = T.gaps.some((g) => g.open && !g.shut && (g.out || T.foes.some((f) => f.gap === g.id))), spider = T.big.some((b) => b.k === 'spider' && b.st !== 'leave'), H = this.homeRate; while (H.length && H[0] < s.t - DAY * 1.5) H.shift();
    const st = (this.as ||= {}); st.screen = this.state === 'flight' ? (this.show?.stage === 'winter' || this.show?.stage === 'sorry' ? 'result' : 'flight') : this.state; st.season = s.season; st.map = s.map.id; st.night = v.night; st.storm = s.wx.t === 'storm' ? v.storm : 0; st.rain = s.wx.t !== 'dry'; st.spider = spider; st.raid = raid; st.tension = spider || raid ? 1 : T.big.length || s.wx.t === 'storm' ? .4 : 0; st.lawnness = v.lawnness; st.day = s.day; st.tod = s.tod; st.speed = this.speed; st.ants = s.ants.length; st.busy = H.length; st.mowerSoon = T.soon.some((w) => w.k === 'mower' || w.k === 'vac'); st.mower = !!T.mower; st.won = s.phase !== 'lost'; A.update(dt, st);
  }
}
const game = (window.game = new Game()); game.boot().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;inset:40% 10% auto;color:#fff6ec;font:20px sans-serif;text-align:center">Ant Colony could not start its 3D picture. Please update your graphics driver, then try again.</p>'); });
