// Air: rain or sprinkler water, splashes, fireflies, drifting petals and leaves. All motion happens in
// vertex shaders, wrapped around the camera focus, so nothing is updated per particle.
import * as THREE from 'three';
import { rnd, leaf, oakShape, petalShape } from './garden_geo.js';

const BOX = /* glsl */`
uniform float uT, uZ, uK, uIn; uniform vec3 uF; attribute vec4 aR;
float wrap(float v, float c, float s){ return c + mod(v - c + s * .5, s) - s * .5; }`;
export class Weather {
  constructor(ctx) {
    this.ctx = ctx; const q = ctx.quality, k = q === 'high' ? 1 : q === 'medium' ? .7 : .4, up = ctx.map.up, R = rnd(9); this.g = new THREE.Group(); this.g.name = 'weather'; ctx.scene.add(this.g); this.all = [];
    const F = new THREE.Vector3(), U = (this.U = { uT: { value: 0 }, uZ: { value: up ? 1 : -1 }, uF: { value: F } });
    const make = (n, geo, vert, frag, extra, blend) => {
      const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position); if (geo.attributes.normal) g.setAttribute('normal', geo.attributes.normal); g.instanceCount = n; const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = R(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4));
      const m = new THREE.ShaderMaterial({ uniforms: { ...U, uK: { value: 0 }, uIn: { value: 1 }, ...extra }, vertexShader: BOX + vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: blend || THREE.NormalBlending }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = 6; this.g.add(o); this.all.push(o); return o;
    };
    const quad = new THREE.PlaneGeometry(1, 1), FADE = 'float side = uZ > 0. ? smoothstep(.0, .6, wz) : smoothstep(.0, .4, -wz);';
    this.rain = make(Math.round(620 * k), quad, `varying vec2 p; varying float a; void main(){ p = position.xy; float S = 24. + uF.y * .9; float wx = wrap(aR.x * 97. , uF.x, S * 1.9), wz = wrap(aR.y * 83., uF.z - S * .15, S * 1.5); float sp = 26. + aR.w * 8.; float y = 23. - mod(aR.z * 23. + uT * sp, 24.);
      vec3 c = vec3(wx + y * .07, y, wz); vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); float len = .9 + aR.w * .7; c += r * position.x * (.045 + uF.y * .0006); c += vec3(.07, 1., 0.) * position.y * len; ${FADE} a = side * step(aR.w, uK) * smoothstep(-.6, .1, y); gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }`,
      'varying vec2 p; varying float a; void main(){ float d = 1. - smoothstep(.2, .5, abs(p.x)); gl_FragColor = vec4(.86, .95, 1., a * d * smoothstep(-.5, .3, p.y) * .78); }');
    const ring = new THREE.PlaneGeometry(1, 1); ring.rotateX(-Math.PI / 2);
    this.splash = make(Math.round(150 * k), ring, `varying vec2 p; varying float a; void main(){ p = position.xz * 2.; float S = 20. + uF.y * .7, t = uT * 1.7 + aR.z, c = floor(t), f = fract(t); vec2 h = fract(sin(vec2(aR.x * 91. + c * 7.3, aR.y * 57. + c * 3.1)) * 437.5); float wx = wrap(h.x * 97., uF.x, S * 1.7), wz = wrap(h.y * 83., uF.z, S * 1.2); ${FADE} a = side * (1. - f) * step(aR.w, uK); vec3 q = vec3(wx, .12 + .05 * sin(wx * .5), wz) + position * (.25 + f * 1.1); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
      'varying vec2 p; varying float a; void main(){ float r = length(p), d = smoothstep(.55, .78, r) * (1. - smoothstep(.82, 1., r)); gl_FragColor = vec4(.88, .97, 1., (d + (1. - smoothstep(.0, .22, r)) * .8) * a * .75); }');
    this.flies = make(Math.round((ctx.map.id === 'house' ? 0 : 90) * Math.max(.6, k)), quad, `varying vec2 p; varying float a; void main(){ p = position.xy * 2.; float S = 40.; float wx = wrap(aR.x * 97. + sin(uT * .5 + aR.z * 40.) * 2.2, uF.x, S * 1.9), wz = wrap(aR.y * 83. + cos(uT * .37 + aR.w * 30.) * 2., uF.z + (uZ > 0. ? -6. : -8.), S * 1.1); float y = 1.2 + aR.z * aR.z * 11. + sin(uT * .8 + aR.x * 50.) * .7; ${FADE} float b = .35 + .65 * smoothstep(-.3, .5, sin(uT * (1. + aR.w) + aR.z * 60.)); a = side * b * uK; vec4 v = viewMatrix * vec4(wx, y, wz, 1.); v.xy += position.xy * (.34 + aR.w * .34) * (1. + uF.y * .014); gl_Position = projectionMatrix * v; }`,
      'varying vec2 p; varying float a; void main(){ float r = length(p); float c = 1. - smoothstep(.26, .34, r), h = exp(-r * r * 5.) * .45 * (1. - smoothstep(.7, 1., r)); gl_FragColor = vec4(mix(vec3(1., .62, .08), vec3(1., .95, .25), c), max(c, h) * a); }');
    const lf = up ? leaf(1, oakShape(.3), { bend: .5, cup: .3, nz: 8, nx: 2 }) : leaf(.8, petalShape(.24), { bend: .6, cup: .3, nz: 4, nx: 2 });
    this.leaves = make(Math.round((ctx.map.winter && ctx.map.id !== 'house' ? 44 : 0) * k) || 0, lf, `uniform float uSize; varying vec3 n; varying float a, s; void main(){ float S = 46.; s = aR.w; float y = 21. - mod(aR.z * 22. + uT * (1.1 + aR.w), 22.); float wx = wrap(aR.x * 97. + uT * (1.2 + aR.y) + sin(uT + aR.z * 30.) * 1.3, uF.x, S * 1.8), wz = wrap(aR.y * 83. + sin(uT * .7 + aR.x * 30.) * 1.6, uF.z - 4., S); float b = uT * (1. + aR.w * 1.5) + aR.x * 40., e = uT * .8 + aR.y * 40.; mat3 Rx = mat3(1., 0., 0., 0., cos(b), sin(b), 0., -sin(b), cos(b)), Ry = mat3(cos(e), 0., -sin(e), 0., 1., 0., sin(e), 0., cos(e)); mat3 M = Ry * Rx; n = M * normal; ${FADE} a = side * step(aR.w, uK) * smoothstep(0., .6, y); gl_Position = projectionMatrix * viewMatrix * vec4(M * position * uSize + vec3(wx, y, wz), 1.); }`,
      'uniform vec3 uC1, uC2, uL; varying vec3 n; varying float a, s; void main(){ if (a < .02) discard; float l = .62 + .4 * abs(dot(normalize(n), normalize(vec3(-.5, .75, .6)))); gl_FragColor = vec4(mix(uC1, uC2, s) * l * uL, a);\n#include <colorspace_fragment>\n}', { uSize: { value: 1 }, uC1: { value: new THREE.Color(0xffb0d0) }, uC2: { value: new THREE.Color(0xfff0f4) }, uL: { value: new THREE.Color(1, 1, 1) } });
  }
  set(o, k) { o.material.uniforms.uK.value = k; o.visible = k > .02 && o.geometry.instanceCount > 0; }
  update(sim, view, night, light) {
    const U = this.U, f = view.rig.focus; U.uT.value = view.time % 1000; U.uF.value.set(f.x, view.dist, f.z);
    const st = view.storm > .3 || sim.wx.t !== 'dry' ? view.storm : 0; this.set(this.rain, this.ctx.map.up ? 0 : Math.min(1, st * 1.05)); this.set(this.splash, this.ctx.map.up ? 0 : st); this.set(this.flies, sim.season === 2 ? night * .4 * (1 - view.storm) : night * (1 - view.storm));
    const s = sim.season, L = this.leaves.material.uniforms; this.set(this.leaves, s === 2 ? .95 : s === 0 && !this.ctx.map.up ? .4 : 0); L.uSize.value = s === 2 ? .95 : .55; L.uL.value.copy(light);
    if (this.was !== s) { this.was = s; if (s === 2 || this.ctx.map.up) { L.uC1.value.set(0xf08a22); L.uC2.value.set(0xd8442a); } else { L.uC1.value.set(0xffa6cc); L.uC2.value.set(0xfff2f6); } }
  }
  dispose() { this.ctx.scene.remove(this.g); for (const o of this.all) { o.geometry.dispose(); o.material.dispose(); } }
}
