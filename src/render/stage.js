// Owns the renderer, camera and the drawing modules, and feeds them the simulation every frame.
import * as THREE from 'three';
import { Rig } from './camera.js';
import { toWorld } from './space.js';
import { Garden } from './garden.js';
import { Soil } from './soil.js';
import { Rooms } from './rooms.js';
import { Ants } from './ants.js';
import { Creatures } from './creatures.js';
import { Sources } from './sources.js';
import { Ribbons } from './ribbons.js';
import { Fx } from './fx.js';
import { Governor, TIERS, guessTier } from './govern.js';

// Sharpness and the most pixels drawn per frame for each quality. Big or very dense screens are scaled up a little instead.
const SHARP = { low: [1, 2.1e6], medium: [1.25, 2.6e6], high: [1.75, 3.9e6] };
const MODS = [['garden', Garden], ['soil', Soil], ['rooms', Rooms], ['sources', Sources], ['ribbons', Ribbons], ['ants', Ants], ['creatures', Creatures], ['fx', Fx]];

export class Stage {
  constructor(canvas, settings = {}) {
    this.canvas = canvas; this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!settings.shots });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1;
    this.rig = new Rig(); this.scene = null; this.m = {}; this.scale = 1; this.quality = 'high'; this.ready = true; this.casters = []; this.old = null; this.gov = new Governor(); this.gpu = 0; this.simpleShadows();
    this.view = { time: 0, dt: 0, camera: this.rig.cam, rig: this.rig, lawnness: 0, night: 0, storm: 0, dist: 26, px: 40, quality: 'high', brush: null };
    this.setQuality(settings.quality || 'auto'); this.resize();
  }
  /** 'auto' starts from what this machine managed last time, or from a guess by the name of its card. */
  setQuality(q) {
    this.auto = q === 'auto'; this.quality = q === 'auto' ? this.settings.tier || (this.settings.guess ? guessTier(this.renderer.getContext()) : 'high') : q; if (!SHARP[this.quality]) this.quality = 'high';
    this.view.quality = this.quality; this.gov.scale = this.scale = 1; this.gov.from = 0; this.gov.pause(2500); if (this.sim) this.load(this.sim, true);
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.w = w; this.h = h;
    const [cap, most] = SHARP[this.quality]; this.dirty = false;
    this.renderer.setPixelRatio(Math.max(.4, Math.min(devicePixelRatio || 1, cap, Math.sqrt(most / Math.max(1, w * h))) * this.scale)); this.renderer.setSize(w, h); this.renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;touch-action:none';
    this.rig.cam.aspect = w / h; this.rig.cam.fov = w / h < 1 ? 46 : 32; this.rig.cam.updateProjectionMatrix(); this.gov.pause(1200);
  }
  load(sim, keepCam) {
    this.sweep(); this.old = this.m; this.casters.length = 0; this.gov.pause(3000);   // the old garden goes once the new one is drawn, so both share their shaders
    this.sim = sim; this.scene = new THREE.Scene(); if (!keepCam) this.rig.setMap(sim.map);
    const ctx = { scene: this.scene, map: sim.map, sim, renderer: this.renderer, quality: this.quality, stage: this };
    this.m = {}; for (const [k, C] of MODS) this.m[k] = new C(ctx);
  }
  sweep() { const o = this.old; this.old = null; for (const k in o) o[k].dispose && o[k].dispose(); }
  /** Let the card build every shader this scene can need, also for things that are not there yet (rain, a spider), so nothing stutters later. */
  async warm(other) {
    if (other) { await Promise.race([this.renderer.compileAsync(other.scene, other.cam), new Promise((f) => setTimeout(f, 12000))]); return; }
    const s = this.scene, r = this.renderer, hid = []; this.update(0); await Promise.race([r.compileAsync(s, this.rig.cam), new Promise((f) => setTimeout(f, 12000))]); if (s !== this.scene) return;
    s.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } }); const all = s.children.length; if (all) r.render(s, this.rig.cam); for (const o of hid) o.visible = false; this.sweep(); this.gov.pause(2500);
  }
  /** In the shadow pass `mesh` is swapped for the plainer `geo`, and only the first `part` of its instances is drawn. */
  casts(mesh, geo, part = 1) { this.casters.push({ mesh, geo, part, full: null, n: 0 }); }
  /** The card was reset: three has made itself a new shadow pass, and our timer belongs to the old one. */
  revive() { this.simpleShadows(); this.gl = this.ask = null; this.tq = undefined; this.gpu = 0; this.old = null; }
  simpleShadows() {
    const m = this.renderer.shadowMap, draw = m.render; m.render = (lights, scene, cam) => {
      const L = scene.userData.casters || (scene === this.scene ? this.casters : []); for (const o of L) { const q = o.mesh; o.full = q.geometry; o.n = q.count; q.geometry = o.geo; if (o.part < 1) q.count = Math.ceil(o.n * o.part); }
      draw.call(m, lights, scene, cam); for (const o of L) { o.mesh.geometry = o.full; o.mesh.count = o.n; }
    };
  }
  /** Which halves of the world the camera can see: what lies behind the cut soil or under the grass is not drawn at all. */
  halves() {
    const v = this.view, c = this.rig.cam, o = c.position, e = c.matrixWorld.elements, t = Math.tan(c.fov * .00872665), hit = (s) => { const dz = -e[10] + s * t * e[6], dy = -e[9] + s * t * e[5]; return dz > -1e-3 ? (dy > 0 ? 99 : -99) : o.y - dy * o.z / dz; };
    const top = o.z > .6 ? hit(1) : 99, low = o.z > .6 ? hit(-1) : 99; if (this.sim.map.up) { v.ground = low < 9.5; v.nest = top > -.6; } else { v.ground = top > -1.4; v.nest = low < 3.4; }
  }
  update(dt) {
    const s = this.sim, v = this.view; if (!s) return;
    this.rig.spoil = s.spoil; this.rig.update(dt); v.time += dt; v.dt = dt; v.lawnness = this.rig.lawnness; v.dist = this.rig.d;
    v.px = this.h / (2 * Math.tan(this.rig.cam.fov * .00873) * this.rig.d);   // screen pixels per world unit at the focus
    const td = s.tod, n = THREE.MathUtils.smoothstep(td, .62, .74) * (1 - THREE.MathUtils.smoothstep(td, .95, 1)) + (td < .05 ? 1 - THREE.MathUtils.smoothstep(td, -.05, .05) : 0);
    v.night += (Math.min(1, n) - v.night) * Math.min(1, dt * 2); const wet = s.wx.t === 'storm' ? 1 : s.wx.t === 'rain' ? .5 : s.threats.soon.some((w) => w.k === 'storm') ? .25 : 0; v.storm += (wet - v.storm) * Math.min(1, dt * .8);
    this.halves(); for (const k in this.m) this.m[k].update(s, v, dt);
  }
  render() { if (!this.scene) return; if (this.dirty) this.resize(); const q = this.auto && this.clock(); this.renderer.render(this.scene, this.rig.cam); if (q) this.gl.endQuery(this.tq.TIME_ELAPSED_EXT); if (this.old) this.sweep(); }
  /** Now and then, ask the card how long a picture really takes. Returns true when a measurement has begun. */
  clock() {
    const gl = (this.gl ||= this.renderer.getContext()); if (this.tq === undefined) this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); const x = this.tq; if (!x) return false;
    if (this.ask) { if (!gl.getQueryParameter(this.ask, gl.QUERY_RESULT_AVAILABLE)) return false; if (!gl.getParameter(x.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(this.ask, gl.QUERY_RESULT) / 1e6; if (ms > .05 && ms < 1000) this.gpu += (ms - this.gpu) * (this.gpu ? .25 : 1); } gl.deleteQuery(this.ask); this.ask = null; this.skip = 12; }
    if (this.skip-- > 0) return false; this.ask = gl.createQuery(); if (!this.ask) return false; gl.beginQuery(x.TIME_ELAPSED_EXT, this.ask); return true;
  }
  /** Called once a frame with the time since the last one. A new resolution waits for the next picture; a lower tier is handed to onTier, which may show a curtain. */
  govern(ms) {
    if (!this.auto || !this.ready) return; const a = this.gov.frame(ms, this.gpu, TIERS.indexOf(this.quality)); if (!a) return;
    if (a === 'tier') { this.quality = this.view.quality = TIERS[TIERS.indexOf(this.quality) - 1]; this.settings.tier = this.quality; if (this.onTier) this.onTier(this.quality); else this.load(this.sim, true); }
    this.scale = this.gov.scale; this.dirty = true;
  }
  worldOf(zone, x, y, lift = 0) { return toWorld(this.sim.map, zone, x, y, this.sim.spoil, lift); }
  project(zone, x, y, lift = 0) { return this.rig.project(this.worldOf(zone, x, y, lift), this.w, this.h); }
}
