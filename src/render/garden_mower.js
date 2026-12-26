// The two household monsters: a push mower for the lawn and a vacuum head for the kitchen, as giant toys.
import * as THREE from 'three';
import { Builder, mat, rbox, lathe, tube, ball, rnd, mix2 } from './garden_geo.js';
import { propMaterial } from './garden_mat.js';
const T = Math.PI * 2;

function wheel(B, x, z, r, w, col, o = {}) { const g = lathe([[0, -w * .5], [r * .62, -w * .5], [r * .9, -w * .46], [r, -w * .25], [r, w * .25], [r * .9, w * .46], [r * .62, w * .5], [0, w * .5]], 36), h = lathe([[0, .1], [r * .62, .06], [r * .66, -.1], [0, -.1]], 24), s = z > 0 ? 1 : -1, P = o; B.add(g, 0x43303f, mat(x, r, z, Math.PI / 2, 0, 0), { gloss: .55, ...P }); B.add(h, col, mat(x, r, z + s * w * .5, s * Math.PI / 2, 0, 0), { gloss: .18, ...P }); B.add(ball(r * .2, 14, 10), 0xfff0d2, mat(x, r, z + s * (w * .5 + .1)), { gloss: .18, ...P }); for (let i = 0; i < 18; i++) { const a = i / 18 * T; B.add(rbox(.7, .5, w * .9, .15, 2), 0x57404f, mat(x + Math.cos(a) * r, r + Math.sin(a) * r, z, 0, 0, a + Math.PI / 2), { gloss: .55, ...P }); } }

export class Mower {
  constructor(ctx, U) {
    this.ctx = ctx; this.U = U; this.g = new THREE.Group(); this.g.visible = false; this.g.name = 'mower'; ctx.scene.add(this.g); this.vac = ctx.map.id === 'house'; this.built = false; this.p = new THREE.Vector4();
  }
  build() {
    // facing +x. Only made the first time one is due, because most of the year there is none.
    this.built = true; const B = new Builder(), W = [], add = (r, f) => { const b = new Builder(); f(b); W.push([b.build(), r]); };
    if (this.vac) {
      B.at(new THREE.Matrix4()); B.add(rbox(5.4, 2.7, 9.2, 1.2, 9), mix2(0x5b2d8a, 0x8b4fd0, (x, y) => .5 + y * .4), mat(0, 1.85, 0), { gloss: .14 }); B.add(rbox(5.8, .8, 9.6, .38, 6), 0xffcf3a, mat(0, .85, 0), { gloss: .2 }); B.add(rbox(.6, .9, 6.8, .28, 4), 0xfff4d8, mat(2.72, 1.9, 0), { gloss: .08, glow: 2 }); B.add(rbox(.5, .8, 8.8, .2, 3), 0x3a2634, mat(2.5, .35, 0), { gloss: .8 });
      B.add(ball(1.7, 22, 16), 0xf5663c, mat(-1.2, 3.2, 0, 0, 0, 0, 1.05, .8, 1.05), { gloss: .18 }); B.add(tube([[-1.2, 3.4, 0], [-3.4, 5.4, 0], [-7, 9.5, 0], [-12, 16, 0], [-17, 24, 0]], 1, 20, 14), 0xd7dde6, null, { gloss: .14 }); for (let i = 0; i < 9; i++) B.add(new THREE.TorusGeometry(1.02, .2, 8, 22), 0x4a3a52, mat(-3.9 - i * .47, 5.98 + i * .535, 0, 0, Math.PI / 2, 0).multiply(mat(0, 0, 0, -.85, 0, 0)), { gloss: .4 });
      add(1, (b) => { b.at(new THREE.Matrix4()); for (const z of [-3.6, 3.6]) wheel(b, 0, z, 1, .8, 0xffcf3a); }); this.wx = [[-2.2, 0]];
      B.add(tube([[-17, 24, 0], [-22, 33, 0]], 1.5, 4, 12), 0xf5663c, null, { gloss: .2 });
    } else {
      const red = mix2(0xb41627, 0xf23a3a, (x, y) => .55 + y * .3); B.at(new THREE.Matrix4()); B.add(rbox(12, 3.1, 12.6, 1.4, 10), red, mat(0, 3.7, 0), { gloss: .13 }); B.add(rbox(12.8, .8, 13.4, .38, 6), 0xffcf3a, mat(0, 2.35, 0), { gloss: .2 }); B.add(rbox(7.6, 1.4, 7.6, .6, 6), 0xfff0d2, mat(-.3, 5.6, 0), { gloss: .2 });
      B.add(lathe([[0, 0], [2.9, 0], [3.1, .3], [3.1, 2.4], [2.7, 3], [1.4, 3.3], [0, 3.35]], 32), 0x4a3550, mat(-.3, 6.2, 0), { gloss: .22 }); for (let i = 0; i < 12; i++) B.add(rbox(.35, 1.7, .5, .12, 2), 0x6d5276, mat(-.3 + Math.cos(i / 12 * T) * 3.1, 7.5, Math.sin(i / 12 * T) * 3.1, 0, -i / 12 * T, 0), { gloss: .3 }); B.add(lathe([[0, .5], [.9, .45], [1.1, 0], [0, 0]], 20), 0xffcf3a, mat(-.3, 9.5, 0), { gloss: .15 }); B.add(tube([[2.6, 6.8, 2.4], [4.2, 7, 3], [4.6, 8.2, 3.2]], .5, 8, 10), 0xd7dde6, null, { gloss: .12 });
      for (const z of [-4.6, 4.6]) B.add(tube([[-5, 4.6, z], [-9, 9, z], [-17, 18, z * .8], [-23, 25, z * .75]], .5, 14, 10), 0xd7dde6, null, { gloss: .13 }); B.add(tube([[-23, 25, -3.6], [-23.4, 25.4, 0], [-23, 25, 3.6]], .85, 8, 10), 0x3a2634, null, { gloss: .5 });
      // face plate at the front so it reads as a toy, not a machine
      for (const z of [-3, 3]) { B.add(ball(1.05, 18, 12), 0xfff6e6, mat(5.75, 4.3, z, 0, 0, 0, .5, 1, 1), { gloss: .1, glow: .5 }); B.add(lathe([[1.05, 0], [1.3, .1], [1.3, .35], [1.05, .45]], 24), 0xffcf3a, mat(5.7, 4.3, z, 0, 0, -Math.PI / 2), { gloss: .2 }); }
      add(1, (b) => { b.at(new THREE.Matrix4()); for (const z of [-7.1, 7.1]) wheel(b, 0, z, 1, .48, 0xffcf3a); }); this.wx = [[4.4, 2.3], [-4.4, 3]];
    }
    const mt = (this.mt = propMaterial({ ...this.U, uMow: { value: new THREE.Vector4() } })); this.body = new THREE.Mesh(B.build(), mt); this.body.castShadow = this.body.receiveShadow = true; this.tilt = new THREE.Group(); this.tilt.add(this.body); this.g.add(this.tilt); this.wheels = [];
    for (const [x, r] of this.wx) { const m = new THREE.Mesh(W[0][0], mt); const R = this.vac ? 1 : r; m.position.set(x, R, 0); m.scale.set(R, R, 1); m.geometry.boundingSphere.radius = 20; if (!this.wheels.length) W[0][0].translate(0, -1, 0); m.castShadow = true; this.wheels.push(m); this.g.add(m); }
    // clippings or dust: each bit's start is worked out from the machine's steady speed, so no history is kept
    const n = this.ctx.quality === 'low' ? 60 : 170, R = rnd(4), geo = new THREE.InstancedBufferGeometry(), q = this.vac ? new THREE.IcosahedronGeometry(.32, 1) : new THREE.CircleGeometry(.5, 4).scale(.28, 1.1, 1); if (q.index) geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('normal', q.attributes.normal); geo.instanceCount = n; const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = R(); geo.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4));
    this.bits = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { uT: this.U.uTime, uX: { value: new THREE.Vector4() }, uV: { value: this.vac ? 1 : 0 }, uC: { value: new THREE.Color(this.vac ? 0xe8dccb : 0x5fd050) }, uC2: { value: new THREE.Color(this.vac ? 0xcdb9ad : 0x1f8f45) } },
      vertexShader: `uniform float uT, uV; uniform vec4 uX; attribute vec4 aR; varying float s, a, l; void main(){ float L = 1.1 + aR.w * .9, f = fract(uT / L + aR.x), t = f * L; float side = aR.y < .5 ? -1. : 1.; float x0 = uX.x - uX.y * uX.z * t - uX.y * (aR.z * 8. - 2.); vec3 v = vec3(-uX.y * (2. + aR.z * 6.) + (aR.w - .5) * 6., 9. + aR.w * 8., side * (3. + aR.z * 9.)); v = mix(v, vec3(-uX.y * 3., 3. + aR.z * 3., side * (1. + aR.w * 3.)), uV);
        vec3 p = vec3(x0, 1.2, uX.w + side * (2. + aR.y * 4.)) + v * t - vec3(0., mix(9., 1.6, uV) * t * t, 0.); float b = uT * (5. + aR.z * 7.) + aR.x * 40.; mat3 M = mat3(cos(b), sin(b), 0., -sin(b), cos(b), 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cos(b * .7), sin(b * .7), 0., -sin(b * .7), cos(b * .7)); vec3 q = M * position * mix(1., 1. + t * 2.5, uV); l = .65 + .4 * abs((M * normal).y); s = aR.w; a = p.y < 0. ? 0. : mix(1., (1. - f) * .55, uV); gl_Position = projectionMatrix * viewMatrix * vec4(p + q, 1.); }`,
      fragmentShader: 'uniform vec3 uC, uC2; varying float s, a, l; void main(){ if (a < .02) discard; gl_FragColor = vec4(mix(uC, uC2, s) * l, a);\n#include <colorspace_fragment>\n}' })); this.bits.frustumCulled = false; this.g.parent.add(this.bits); this.bits.visible = false;
  }
  /** Moves the machine and fills the shared mowing uniforms. */
  update(sim, view, dt) {
    const m = sim.threats.mower, U = this.U, k = U.uMow.value; if (!m) { if (this.g.visible) { this.g.visible = this.bits.visible = false; } k.w = Math.max(0, k.w - dt * 1.5); return; }
    if (!this.built) this.build(); const g = m.lanes[m.pass], z = U.uZ.value * g, T0 = view.time; this.g.visible = this.bits.visible = true;
    k.set(m.x, g, m.w / 2, 1); this.g.position.set(m.x, 0, z); this.g.rotation.y = m.dir > 0 ? 0 : Math.PI; this.tilt.rotation.z = Math.sin(T0 * 31) * .006 + Math.sin(T0 * 7) * .008; this.tilt.position.y = Math.abs(Math.sin(T0 * 26)) * .07;
    for (const w of this.wheels) w.rotation.z -= dt * m.v / w.scale.x; this.bits.material.uniforms.uX.value.set(m.x, m.dir, m.v, z);
  }
  dispose() { this.ctx.scene.remove(this.g); if (!this.built) return; this.ctx.scene.remove(this.bits); this.bits.geometry.dispose(); this.bits.material.dispose(); this.body.geometry.dispose(); this.wheels[0].geometry.dispose(); this.mt.dispose(); }
}
