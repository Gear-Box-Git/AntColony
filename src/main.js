// Glue: game states, the loop, saving, and passing what happens in the sim on to picture, sound and interface.
import { Sim } from './sim/sim.js';
import { Bot } from './sim/bot.js';
import { DAY } from './sim/constants.js';
import { Stage } from './render/stage.js';
import { FlightShow } from './render/flight.js';
import { UI, DEFAULT_SETTINGS } from './ui/ui.js';
import { AudioKit } from './audio/audio.js';
import { Input } from './input.js';
import { Curtain, paint, screenRate } from './ui/curtain.js';

const KEY = 'antcolony.', load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v ?? d; } catch { return d; } };
const storeText = (k, t) => { try { localStorage.setItem(KEY + k, t); return true; } catch { return false; } };
const store = (k, v) => { try { if (v === null) localStorage.removeItem(KEY + k); else localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } };
const freshProfile = () => ({ unlocked: ['lawn'], skills: [], best: {}, tutorialDone: false, years: 0, seen: {} });
const Q = new URLSearchParams(location.search), MANUAL = Q.has('manual');   // ?manual: a test steps the game itself, so everything loads at once
const FORTNIGHT = 14 * 864e5;
/** Stored data may be damaged or from another version: anything of the wrong kind falls back to how it starts. */
const mend = (o, d) => { const r = { ...d }; if (o && typeof o === 'object' && !Array.isArray(o)) for (const k in o) { const v = o[k], q = d[k]; if (v === null || v === undefined) continue; if (q === undefined || q === null || (typeof v === typeof q && Array.isArray(v) === Array.isArray(q) && !Number.isNaN(v))) r[k] = v; } return r; };

class Game {
  constructor() {
    this.settings = mend(load('settings', {}), DEFAULT_SETTINGS); this.profile = mend(load('profile', {}), freshProfile()); if (!(Date.now() - this.settings.tierAt < FORTNIGHT)) delete this.settings.tier; this.settings.guess = !MANUAL; this.desktop = !!window.desktop; if (Q.has('shots')) this.settings.shots = true;
    this.state = 'title'; this.sim = null; this.brush = 0; this.speed = 1; this.last = 1; this.uiRoot = document.getElementById('ui'); this.saveT = 0; this.endT = 0; this.homeRate = []; this.level = 'normal';
    this.canvas = document.getElementById('view'); this.curtain = new Curtain(); this.stage = new Stage(this.canvas, this.settings); this.stage.onTier = MANUAL ? null : () => { this.lighter = true; }; this.q0 = this.settings.quality;
    this.audio = null; try { this.audio = new AudioKit({ music: this.settings.music, sfx: this.settings.effects }); } catch (e) { console.warn('No sound', e); }
    this.ui = new UI(this.uiRoot, this); this.input = new Input(this, this.canvas);
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost3d(); }); this.canvas.addEventListener('webglcontextrestored', () => this.back3d());
    addEventListener('resize', () => { this.stage.resize(); this.show?.resize(innerWidth, innerHeight); this.war?.resize(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.saveNow(); this.audio?.suspend(); } else if (this.woke) this.audio?.resume(); }); addEventListener('pagehide', () => this.saveNow()); addEventListener('pointerdown', () => this.wake(), true); addEventListener('keydown', () => this.wake(), true);
  }
  async boot() {
    if (!MANUAL) await this.curtain.show('Ant Colony', 'Growing the garden'); const [ms] = await Promise.all([MANUAL ? 0 : screenRate(), Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))])]); if (ms > 3 && ms < 60) this.stage.gov.setRefresh(ms); await this.titleScene(); this.t0 = performance.now(); if (!MANUAL) requestAnimationFrame(this.frame); window.__ready = true;
  }
  wake() { this.woke = true; this.audio?.resume(); }

  /** Runs `build` behind the curtain, lets the card get ready, and lifts the curtain when the first picture stands. */
  raise(...a) { if (!MANUAL) return this.lift(...a); a[0](); return Promise.resolve(); }
  async lift(build, title, text) {
    const n = this.raised = (this.raised || 0) + 1, st = this.stage; st.ready = false; this.lighter = false;
    try {
      await this.curtain.show(title, text); if (n !== this.raised) return; build(); await st.warm(this.war ? this.war.warm : this.show && (this.show.winter || this.show.dusk)); if (n !== this.raised || this.dark) return;
      st.ready = true; this.tick(0); await paint(); if (n !== this.raised || this.dark) return; this.t0 = performance.now(); st.gov.pause(2500); this.curtain.hide();
    } catch (e) { console.error(e); if (n !== this.raised || this.dark) return; if (this.state === 'title') { this.curtain.show('That did not work', 'The garden could not be drawn.', ['Try again', () => location.reload()]); return; } this.state = 'title'; this.sim = null; await this.titleScene(); this.ui.toast('That garden could not be opened', 'bad'); }
  }
  /** The graphics card was reset or taken away: keep the colony safe, say so, and build the picture again when it is back. */
  lost3d() {
    if (this.dark) return; this.saveNow(); this.dark = true; this.stage.ready = false; this.raised = (this.raised || 0) + 1; this.audio?.suspend(); this.curtain.show('One moment', 'The graphics card took a break. Your colony is safe.');
    this.darkT = setTimeout(() => { if (this.dark) this.curtain.show('The picture is gone', 'The graphics card has not come back. Your colony is safe, start again to carry on.', ['Start again', () => location.reload()]); }, 6000);
  }
  back3d() {
    clearTimeout(this.darkT); this.dark = false; const st = this.stage; st.revive(); if (this.woke) this.audio?.resume(); if (this.state === 'flight' && this.show && this.sim) { const lost = this.show.lost; this.show.dispose(); this.show = null; this.beginFlight(lost); } else this.raise(() => (this.war ? this.war.rebuild() : st.load(st.sim, true)), 'One moment', 'Painting the garden again');
  }

  // ---- states ----
  async titleScene(quiet) {
    const o = (this.titleSave ||= (await import('./title-colony.json')).default), s = Sim.load(structuredClone(o)); this.war?.dispose(); this.war = null; this.state = 'title'; this.demo = s; this.demoBot = new Bot(s, 1); this.sim = null; this.speed = 1; const build = () => { this.stage.load(s); this.stage.rig.jump(3, 1.5, 27); }; if (quiet) build(); else await this.raise(build, 'Ant Colony', 'Growing the garden');
  }
  startGame({ map = 'lawn', level = 'normal', skills, tutorial, bonus = 0 } = {}) {
    this.closeShow(); if (tutorial) this.ui.tut.arm = true; const s = new Sim({ map, level, skills: skills || this.profile.skills, bonus, seed: (Math.random() * 1e9) | 0 }); this.enter(s); this.saveNow();
  }
  enter(s) { this.sim = s; this.demo = null; this.state = 'play'; this.speed = 1; this.brush = 0; this.endT = 0; const day = s.day > 1 ? `Year ${s.year}, day ${s.day}` : 'A new year begins'; return this.raise(() => { this.stage.load(s); s.findOptions(); this.home(true); }, s.map.name, day); }
  continueGame() { const o = load('save', null); if (!o) { this.ui.toast('That save could not be opened', 'bad'); return false; } try { this.enter(Sim.load(o)); if (this.sim.phase !== 'play') this.endT = .5; return true; } catch (e) { console.error(e); this.ui.toast('That save could not be opened', 'bad'); return false; } }
  // ---- the long war ----
  hasWar() { const o = load('warmeta', null); return o && localStorage.getItem(KEY + 'war') ? o : null; }
  dropWar() { store('war', null); store('warmeta', null); }
  /** Start a new war, or go on with the one that was saved. Its code is only fetched when somebody plays it. */
  async startWar({ level = 'normal', resume = false } = {}) {
    if (this.calling) return false; this.calling = true;
    try {
      const { WarGame, War } = await import('./war/war.js'), old = resume ? load('war', null) : null; if (resume && !old) { this.ui.toast('That war could not be opened', 'bad'); return false; }
      const w = old ? War.load(old) : new War({ level, skills: this.profile.skills, seed: (Math.random() * 1e9) | 0 }); this.closeShow(); this.war?.dispose(); this.sim = this.demo = null; this.speed = 1; this.brush = 0; this.war = new WarGame(this, w); this.state = 'war';
      await this.raise(() => this.war.build(), 'The long war', old ? 'Your ants have held their ground' : 'Four colonies, one house, one yard'); if (!old) this.saveNow(); return true;
    } catch (e) { console.error(e); this.ui.toast('That war could not be opened', 'bad'); if (this.state === 'war' || !(this.sim || this.demo)) await this.titleScene(); return false; } finally { this.calling = false; }
  }
  saveWar(w) { const ok = storeText('war', w.save()); if (ok) store('warmeta', { level: w.S.level, land: w.land[0], min: Math.floor(w.S.t / 60) }); return ok; }
  hasSave() { const o = load('meta', null); return o && localStorage.getItem(KEY + 'save') ? o : null; }
  saveNow() { if (this.state === 'war') return this.war ? this.war.save() : false; const s = this.sim; if (!s || this.state !== 'play' || this.input?.mode === 'paint') return false; const ok = storeText('save', s.save(true)); if (!ok && !this.full) { this.full = true; this.ui.toast('This game cannot be saved here. There is no room, or saving is turned off', 'bad'); } else if (ok) this.full = false; if (ok) store('meta', { map: s.map.id, day: s.day, ants: s.workers, year: s.year }); return ok; }
  toTitle() { this.saveNow(); this.closeShow(); this.titleScene(); }
  retry() { const s = this.sim; this.startGame({ map: s ? s.map.id : 'lawn', level: s ? s.level : 'normal' }); }
  beginFlight(lost) {
    if (this.input.mode) this.input.cancel(); // a stroke still in hand would keep the last day from being saved
    this.saveNow(); const s = this.sim; this.state = 'flight'; this.ui.setCursor({ x: 0, y: 0, brush: 0, visible: false }); this.show = new FlightShow(this.stage.renderer, this); this.show.onDone = (r) => this.endYear(r); return this.raise(() => { this.show.start({ sim: s, lost }); this.show.resize(innerWidth, innerHeight); }, lost ? 'The year is over' : 'The princesses fly', lost ? '' : 'It is a warm, still evening');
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
  flyTo(at) { this.stage.rig.flyTo(at, (at.zone === 0 ? 24 : 19) * (innerWidth < innerHeight ? 1.32 : 1)); }
  home(now) { const r = this.stage.rig, u = this.sim && this.sim.map.up, t = u ? 1.4 : .5, d = u ? 32 : 27; if (now) r.jump(0, t, d); else { r.tx = 0; r.tt = t; r.td = d; } }
  saveSettings() { store('settings', this.settings); this.audio?.setVolumes(this.settings.music, this.settings.effects); if (this.settings.quality !== this.q0) { this.q0 = this.settings.quality; const x = this.settings; delete x.tier; store('settings', x); this.raise(() => { if (this.war) this.stage.sim = null; this.stage.setQuality(this.q0); this.stage.resize(); this.war?.rebuild(); }, 'One moment', 'Painting the garden again'); } this.ui?.layout(); }
  saveProfile() { store('profile', this.profile); }
  resetProgress() { for (const k of ['save', 'meta', 'profile', 'war', 'warmeta']) store(k, null); this.profile = freshProfile(); }
  togglePlug() { return this.sim.togglePlug(); }
  sealGap(g) { g.want = true; }
  cancelSite(id) { this.sim.cancelSite(id); }
  toggleFullscreen() { if (window.desktop) window.desktop.fullscreen(); else if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
  quit() { this.saveNow(); window.desktop?.quit(); }

  // ---- the loop ----
  frame = (t) => { requestAnimationFrame(this.frame); const raw = t - this.t0; this.t0 = t; if (!this.stage.ready) return; if (this.lighter && !this.input.mode && !this.war?.mode && this.state !== 'flight') { this.settings.tierAt = Date.now(); store('settings', this.settings); this.raise(() => { if (this.war) this.war.rebuild(); else this.stage.load(this.stage.sim, true); this.stage.resize(); }, 'One moment', 'Making the picture lighter so the game runs smoothly'); return; } this.tick(Math.min(.1, Math.max(0, raw / 1000))); if (!document.hidden && this.state !== 'flight') this.stage.govern(raw); };
  tick(dt) {
    if (this.state === 'war') { this.war?.tick(dt); return; }
    const s = this.sim || this.demo, playing = this.state === 'play'; if (!s) return;
    this.input.update(dt);
    if (this.state === 'title' && this.demo) { this.demoBot.step(dt); s.update(dt); if (s.phase !== 'play' || s.day > 26) { this.titleScene(true); return; } const r = this.stage.rig, k = performance.now() / 1000; r.tx = 3 + Math.sin(k * .05) * 6; r.tt = 1.5 + Math.sin(k * .037 + 1) * 5; r.td = 27 + Math.sin(k * .06) * 4; }
    if (playing && s.phase === 'play') s.update(dt * this.speed);
    const ev = s.events; s.events = [];
    if (playing) { if (ev.length) this.ui.events(ev); for (const e of ev) { this.stage.m.fx.event(e); this.audio?.event(e, this.ear(e)); if (e.type === 'store') this.homeRate.push(s.t); if (e.type === 'day') this.saveT = Math.max(this.saveT, 24.9); } }
    else if (this.demo) for (const e of ev) this.stage.m.fx.event(e);
    if (playing && s.phase !== 'play') { this.endT += dt; if (this.endT > 2.2) this.beginFlight(s.phase === 'lost'); }
    if (this.state === 'flight' && this.show) { this.show.update(dt); this.show?.render(); } else { this.stage.update(dt); this.stage.render(); }
    this.ui.update(dt); this.sound(dt, s);
    if (playing && (this.saveT += dt) > 25 && this.input.mode !== 'paint') { this.saveT = 0; this.saveNow(); }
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
