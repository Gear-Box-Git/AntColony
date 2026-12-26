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

const MODS = [['garden', Garden], ['soil', Soil], ['rooms', Rooms], ['sources', Sources], ['ribbons', Ribbons], ['ants', Ants], ['creatures', Creatures], ['fx', Fx]];

export class Stage {
  constructor(canvas, settings = {}) {
    this.canvas = canvas; this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!settings.shots });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1;
    this.rig = new Rig(); this.scene = null; this.m = {}; this.scale = 1; this.slow = 0; this.quality = 'high';
    this.view = { time: 0, dt: 0, camera: this.rig.cam, rig: this.rig, lawnness: 0, night: 0, storm: 0, dist: 26, px: 40, quality: 'high', brush: null };
    this.setQuality(settings.quality || 'auto'); this.resize();
  }
  setQuality(q) { this.auto = q === 'auto'; this.quality = q === 'auto' ? 'high' : q; this.view.quality = this.quality; this.scale = 1; if (this.sim) this.load(this.sim, true); }
  resize() {
    const w = innerWidth, h = innerHeight; this.w = w; this.h = h;
    const cap = this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.25 : 1.75;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap) * this.scale); this.renderer.setSize(w, h); this.renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;touch-action:none';
    this.rig.cam.aspect = w / h; this.rig.cam.fov = w / h < 1 ? 46 : 32; this.rig.cam.updateProjectionMatrix();
  }
  load(sim, keepCam) {
    for (const k in this.m) this.m[k].dispose && this.m[k].dispose();
    this.sim = sim; this.scene = new THREE.Scene(); if (!keepCam) this.rig.setMap(sim.map);
    const ctx = { scene: this.scene, map: sim.map, sim, renderer: this.renderer, quality: this.quality, stage: this };
    this.m = {}; for (const [k, C] of MODS) this.m[k] = new C(ctx);
  }
  update(dt) {
    const s = this.sim, v = this.view; if (!s) return;
    this.rig.update(dt); v.time += dt; v.dt = dt; v.lawnness = this.rig.lawnness; v.dist = this.rig.d;
    v.px = this.h / (2 * Math.tan(this.rig.cam.fov * .00873) * this.rig.d);   // screen pixels per world unit at the focus
    const td = s.tod, n = THREE.MathUtils.smoothstep(td, .62, .74) * (1 - THREE.MathUtils.smoothstep(td, .95, 1)) + (td < .05 ? 1 - THREE.MathUtils.smoothstep(td, -.05, .05) : 0);
    v.night += (Math.min(1, n) - v.night) * Math.min(1, dt * 2); const wet = s.wx.t === 'storm' ? 1 : s.wx.t === 'rain' ? .5 : s.threats.soon.some((w) => w.k === 'storm') ? .25 : 0; v.storm += (wet - v.storm) * Math.min(1, dt * .8);
    for (const k in this.m) this.m[k].update(s, v, dt);
  }
  render() { if (this.scene) this.renderer.render(this.scene, this.rig.cam); }
  /** Lower the resolution a little when frames take too long, raise it again when there is room. */
  govern(ms) {
    if (!this.auto) return; this.slow += ((ms > 21 ? 1 : ms < 14 ? -.5 : 0) - this.slow * .02);
    if (this.slow > 25) { this.slow = 0; if (this.scale > .62) { this.scale *= .88; this.resize(); } else if (this.quality !== 'low') { this.quality = this.quality === 'high' ? 'medium' : 'low'; this.view.quality = this.quality; this.scale = .85; this.resize(); this.load(this.sim, true); } }
    else if (this.slow < -22) { this.slow = 0; if (this.scale < 1) { this.scale = Math.min(1, this.scale * 1.08); this.resize(); } }
  }
  worldOf(zone, x, y, lift = 0) { return toWorld(this.sim.map, zone, x, y, this.sim.spoil, lift); }
  project(zone, x, y, lift = 0) { return this.rig.project(this.worldOf(zone, x, y, lift), this.w, this.h); }
}
