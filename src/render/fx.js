// Small sparks of life: puffs, crumbs, hearts and question marks thrown up by things that happen in the sim.
import * as THREE from 'three';
import { toWorld } from './space.js';
const N = 240, H = {};
const SPR = { q: ['?', '#ffcf1f'], heart: ['\u2665', '#ff5d8f'], star: ['\u2605', '#ffcf1f'], bang: ['!', '#ff5d8f'], note: ['\u266a', '#fff6ec'] };

export class Fx {
  constructor(ctx) {
    this.ctx = ctx; this.p = Array.from({ length: N }, () => ({ t: 9, l: 1 })); this.i = 0; this.live = 0;
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: .55 }), N); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); ctx.scene.add(this.mesh);
    this.s = []; this.tex = {}; for (const k in SPR) this.tex[k] = glyph(...SPR[k]);
    for (let i = 0; i < 16; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.q, depthTest: false, transparent: true, toneMapped: false, fog: false })); m.visible = false; m.renderOrder = 9; m.t = 9; ctx.scene.add(m); this.s.push(m); } this.si = 0;
    this.m = new THREE.Matrix4(); this.c = new THREE.Color(); this.v = new THREE.Vector3();
  }
  at(e, lift = .3) { return toWorld(this.ctx.map, e.zone ?? 1, e.x, e.y, this.ctx.sim.spoil, lift, this.v); }
  burst(w, n, color, sp = 1.6, size = .1, up = 1.6, life = .7) {
    for (let k = 0; k < n; k++) { const q = this.p[this.i++ % N], a = Math.random() * 6.283, r = Math.random() * sp; q.x = w.x; q.y = w.y; q.z = w.z; q.vx = Math.cos(a) * r; q.vz = Math.sin(a) * r * .7; q.vy = up * (.5 + Math.random()); q.s = size * (.5 + Math.random()); q.t = 0; q.l = life * (.7 + Math.random() * .6); q.c = color; }
  }
  sprite(k, w, size = 1) { const m = this.s[this.si++ % 16]; m.material.map = this.tex[k]; m.position.copy(w); m.y0 = w.y; m.t = 0; m.k = size; m.visible = true; }
  event(e) {
    const last = H[e.type] || 0, now = performance.now(); if (now - last < 45) return; H[e.type] = now;
    const L = { ...e, zone: 0 }, I = { ...e, zone: 1 };
    switch (e.type) {
      case 'pick': this.burst(this.at(L), 4, 0xe8b46a, .9, .07); break;
      case 'dump': this.burst(this.at(L, .1), 5, 0xc9623a, .8, .1, .9); break;
      case 'store': this.burst(this.at(I, .5), 3, e.k === 'dew' ? 0xffb21a : 0xffd98a, .7, .06, 1); break;
      case 'hatch': this.sprite(e.royal ? 'star' : 'heart', this.at(I, 1), e.royal ? 1.3 : .8); this.burst(this.at(I, .8), 7, 0xfff0dc, 1, .08); break;
      case 'lost?': this.sprite('q', this.at(L, 1.1), .9); break;
      case 'flip': this.sprite('bang', this.at(L, 1.1), .8); this.burst(this.at(L, .1), 5, 0x7bbf6a, 1.2, .08); break;
      case 'death': this.burst(this.at(e, .3), 9, 0xe8dccb, 1.1, .13, 1.1, .9); break;
      case 'chomp': this.burst(this.at(L, .4), 10, 0xc9202c, 1.6, .1); break;
      case 'clash': this.burst(this.at(e, .6), 3, 0xffe08a, 1.6, .06, 1.2, .35); break;
      case 'foedown': this.burst(this.at(e, .5), 10, 0x9db4ff, 1.6, .12); break;
      case 'answer': this.sprite('bang', this.at(e, 1), .7); break;
      case 'loot': this.sprite('star', this.at(I, 1), .8); break;
      case 'breach': this.burst(this.at(I, 1), 26, 0xc4502f, 3.4, .22, 3, 1.1); this.shake(.6); break;
      case 'beak': this.burst(this.at(I, 1.4), 16, 0xd9b27a, 3, .15, 2.4, 1); this.shake(.7); break;
      case 'knock': this.shake(.25); break;
      case 'spider': this.shake(.4); break;
      case 'roomdone': case 'sealed': case 'patched': for (let k = 0; k < 3; k++) { const w = this.at(I, 1.6); w.x += k - 1; this.sprite('star', w, .8); } this.burst(this.at(I, 1.2), 14, 0xffcf1f, 2.4, .09, 2.2, 1); break;
      case 'beaten': this.sprite('star', this.at(L, 3), 1.6); break;
      case 'fed': if (Math.random() < .5) this.sprite('heart', this.at(I, 1), .5); break;
    }
  }
  shake(a) { if (this.ctx.stage.settings.shake !== false) this.ctx.stage.rig.shake = Math.min(1, this.ctx.stage.rig.shake + a); }
  update(sim, view, dt) {
    const mw = sim.threats.mower, rig = this.ctx.stage.rig; if (mw && view.lawnness > .2 && this.ctx.stage.settings.shake !== false) { const q = .34 * Math.max(0, 1 - Math.abs(mw.x - rig.x) / 34); if (rig.shake < q) rig.shake = q; } // the ground hums under a mower
    let n = 0; const m = this.mesh; dt = Math.min(dt, .05);
    for (const q of this.p) { if (q.t >= q.l) continue; q.t += dt; q.vy -= 5.5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const k = Math.max(.001, q.s * (1 - (q.t / q.l) ** 3)); this.m.makeScale(k, k, k).setPosition(q.x, q.y, q.z); m.setMatrixAt(n, this.m); m.setColorAt(n, this.c.setHex(q.c)); n++; }
    m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    for (const s of this.s) if (s.visible) { s.t += dt; const u = s.t / 1.1; if (u >= 1) { s.visible = false; continue; } const p = Math.min(1, u * 6), k = s.k * (p * (1.5 - .5 * p)) * Math.max(.8, 24 / view.px); s.scale.set(k, k, 1); s.position.y = s.y0 + u * .9; s.material.opacity = u > .7 ? (1 - u) / .3 : 1; }
  }
  dispose() { this.ctx.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); for (const s of this.s) { this.ctx.scene.remove(s); s.material.dispose(); } for (const k in this.tex) this.tex[k].dispose(); }
}
function glyph(ch, col) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.font = '68px "Bagel Fat One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 13; g.strokeStyle = '#3b1024'; g.strokeText(ch, 48, 52); g.fillStyle = col; g.fillText(ch, 48, 52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
