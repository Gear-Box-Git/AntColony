// Everything that can be eaten. One instanced mesh per kind of food; each instance knows how full it is
// and the vertex shader takes bites or pieces away. See garden_food.js for the shapes.
import * as THREE from 'three';
import { ITEMS } from '../sim/constants.js';
import { groundH, zOf } from './space.js';
import { FOODS } from './garden_food.js';
import { clayNoise } from './garden_mat.js';
import { setDetail, Builder, ball, mat } from './garden_geo.js';
const MAX = 24, NB = 20;

const PARS = /* glsl */`
attribute vec4 aM; attribute vec3 aO; attribute vec4 aP; attribute float aFill; varying vec4 vM; varying float vFl; varying vec3 vLp; uniform vec4 uB[${NB}]; uniform int uN; uniform vec3 uCore; uniform float uTime, uWind;
// pushes p out of every eaten ball, towards the core. w of the result is how deep in a bite this point is.
vec4 bite(vec3 p, float eaten, out vec3 nrm){ float n = eaten * float(uN), k = 0.; nrm = vec3(0.);
  for (int i = 0; i < ${NB}; i++) { if (i >= uN || float(i) >= n) break; vec4 b = uB[i]; float r = b.w * smoothstep(0., 1., n - float(i)); vec3 q = p - b.xyz; float d2 = dot(q, q); if (d2 < r * r) { vec3 e = normalize(uCore - p + vec3(1e-4)); float h = dot(q, e); float t = -h + sqrt(max(h * h - d2 + r * r, 0.)); t = min(t, length(uCore - p)); p += e * t; p.y = max(p.y, .01); nrm = normalize(b.xyz - p); k = 1.; } } return vec4(p, k); }`;
const BEGIN = /* glsl */`
vec3 transformed = position; vec3 bn_ = objectNormal; float fl_ = 0.;
if (aP.w > -.5 && aP.w != 0.) { float s_ = smoothstep(aP.w - .001, aP.w + .06, aFill); transformed = aP.xyz + (position - aP.xyz) * s_; }
else if (aP.w < -2.5) { float s_ = sqrt(clamp(aFill, 0.03, 1.)); transformed.xz = aP.xz + (position.xz - aP.xz) * s_; }
else if (uN > 0 && aP.w > -1.5) { vec3 n_; vec3 c_ = aP.w < -.5 ? aP.xyz : position; vec4 b_ = bite(c_, 1. - aFill, n_); if (aP.w < -.5) { if (b_.w > .5) transformed = vec3(aP.x, -.5, aP.z); } else { transformed = b_.xyz; if (b_.w > .5) { bn_ = n_; fl_ = 1.; } } }
if (aM.y > 0.) { vec3 o_ = instanceMatrix[3].xyz; float h_ = max(transformed.y, 0.); transformed.x += aM.y * uWind * h_ * h_ * .02 * sin(uTime * 1.6 + o_.x + position.x * .6); transformed.z += aM.y * uWind * h_ * h_ * .012 * cos(uTime * 1.3 + position.z); }
vM = aM; vFl = fl_; vLp = transformed;`;

/** A plain rounded lump as big as the food, for its shadow. It shrinks as the food is eaten. */
function heap(g, fill) { g.computeBoundingBox(); const { min: a, max: b } = g.boundingBox, q = new Builder().add(ball(1, 10, 6), 0, mat((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0, 0, 0, (b.x - a.x) * .44, (b.y - a.y) * .46, (b.z - a.z) * .44), { piece: [(a.x + b.x) / 2, 0, (a.z + b.z) / 2, -3] }).build(); q.setAttribute('aFill', fill); return q; }

export class Sources {
  constructor(ctx) {
    this.ctx = ctx; this.kinds = {}; this.g = new THREE.Group(); this.g.name = 'sources'; ctx.scene.add(this.g); this.live = new Map(); this.first = true; this.M = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.time = { value: 0 }; this.wind = { value: 1 }; this.tick = 0;
  }
  kind(type) {
    if (this.kinds[type]) return this.kinds[type];
    setDetail({ high: .9, medium: .7, low: .5 }[this.ctx.quality] || 1); const house = this.ctx.map.id === 'house', f = FOODS[type](house), n = f.g.attributes.position.count, g = f.g; if (!g.attributes.aP) g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    const b = (f.bites || []).slice(0, NB), B = []; for (let i = 0; i < NB; i++) B.push(new THREE.Vector4(...(b[i] || [0, 0, 0, 0]))); const u = { uB: { value: B }, uN: { value: b.length }, uCore: { value: new THREE.Vector3(...(f.core || [0, 0, 0])) }, uFlesh: { value: new THREE.Color(f.flesh || 0xffffff) }, uTime: this.time, uWind: this.wind, uNoise: { value: clayNoise() } };
    const clear = type === 'dew' || type === 'juice', m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, envMapIntensity: clear ? 1.1 : .8 }), d = new THREE.MeshDepthMaterial();
    const vs = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS); };
    m.onBeforeCompile = (s) => { vs(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + BEGIN + '\nobjectNormal = bn_;').replace('#include <begin_vertex>', '');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vM; varying float vFl; varying vec3 vLp; uniform vec3 uFlesh; uniform sampler2D uNoise;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat cr_ = texture2D(uNoise, vLp.xz * .3 + vLp.y * vec2(.21, .17)).b; diffuseColor.rgb = mix(diffuseColor.rgb, uFlesh * (.78 + .44 * cr_), smoothstep(.45, .75, vFl));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vM.x, .75, vFl);' + (clear ? '\n// light gathers on the far side of a drop, away from the sun\nfloat th_ = vM.w > 0. ? pow(clamp(.5 - .5 * dot(normalize(vNormal), normalize(mat3(viewMatrix) * vec3(-.52, .55, .25))), 0., 1.), 1.4) : 0.; if (vM.w > 0.) diffuseColor.rgb = mix(vec3(.9, .3, .008), vec3(1., .58, .03), th_);' : '')).replace('#include <normal_fragment_maps>', 'vec2 nn_ = texture2D(uNoise, vLp.xz * .17 + vLp.y * vec2(.13, .19)).rg + texture2D(uNoise, vLp.zx * .43 + vLp.y * vec2(.31, .37)).rg * .7 - .85; normal = normalize(normal + mat3(viewMatrix) * vec3(nn_.x, nn_.y * .5, nn_.y) * (.5 * smoothstep(.45, .65, vM.x) + .22 * vFl + (vM.w > 0. && vM.w < .4 ? .35 : 0.)));').replace('#include <emissivemap_fragment>', clear ? 'totalEmissiveRadiance += vec3(1., .6, .06) * vM.w * th_ * .55;' : ''); };
    m.customProgramCacheKey = () => 'food' + clear; d.onBeforeCompile = (s) => { vs(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);\n' + BEGIN); }; d.customProgramCacheKey = () => 'foodd';
    const o = new THREE.InstancedMesh(g, m, MAX), a = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); a.setUsage(THREE.DynamicDrawUsage); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aFill', a); let f3 = null; setDetail(this.ctx.quality === 'high' ? .4 : .3); const f2 = FOODS[type](house).g; if (!f2.attributes.aP) f2.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(f2.attributes.position.count * 4), 4)); f2.setAttribute('aFill', a); this.ctx.stage?.casts?.(o, this.ctx.quality === 'high' ? f2 : (f3 = heap(f2, a))); o.castShadow = o.receiveShadow = true; o.customDepthMaterial = d; o.frustumCulled = false; o.count = 0; o.name = 'food-' + type; this.g.add(o); return (this.kinds[type] = { o, a, m, d, n: 0, near: g, far: f2, f3 });
  }
  update(sim, view, dt) {
    const map = this.ctx.map, live = this.live, first = this.first; this.time.value = view.time % 3600; this.wind.value = map.id === 'greenhouse' || map.id === 'house' ? .3 : 1 + view.storm; this.tick++;
    this.g.visible = view.ground !== false; const px = view.px * (this.ctx.renderer?.getPixelRatio?.() || 1), far = (this.isFar = px < (this.isFar ? 66 : 60) * { high: 1.3, medium: 1.6, low: 3 }[this.ctx.quality]);
    for (const k in this.kinds) { const K = this.kinds[k]; K.n = 0; K.o.geometry = far ? K.far : K.near; }
    for (const s of sim.sources) {
      let e = live.get(s.id); if (!e) live.set(s.id, (e = { type: s.type, x: s.x, y: s.y, max: s.max, rot: s.rot || 0, fill: s.amt / s.max, age: first ? 9 : s.picnic ? -.9 : 0, out: 0, tick: 0 })); e.tick = this.tick; e.fill += (Math.max(0, s.amt / s.max) - e.fill) * Math.min(1, dt * 5 + (first ? 1 : 0)); e.age += dt; e.x = s.x; e.y = s.y;
    }
    for (const [id, e] of live) {
      if (e.tick !== this.tick) { e.out += dt * 2.6; if (e.out >= 1) { live.delete(id); continue; } }
      const K = this.kind(e.type); if (K.n >= MAX) continue; const t = Math.max(0, e.age), pop = e.age > 1.6 ? 1 : 1 + Math.sin(t * 11) * Math.exp(-t * 4.2) * .5 - Math.exp(-t * 9), big = Math.min(1.22, Math.max(.86, Math.cbrt(e.max / ITEMS[e.type].amt)));
      const bites = K.m.userData.bites, k = Math.max(.001, pop * (1 - e.out)) * big, left = e.type === 'dew' || e.type === 'leaf' || e.type === 'juice' ? 1 : .7 + .3 * Math.min(1, e.fill * 3);
      // Bites always start on the side that faces the player, so solid food only turns a little.
      const turn = /crumbs|seeds|leaf|blueberry/.test(e.type) ? e.rot : ((e.rot / 6.283) - .5) * .9; this.q.setFromAxisAngle(this.up, turn); this.p.set(e.x, groundH(map, e.x, e.y, sim.spoil) + (e.type === 'juice' ? .05 : .02), zOf(map, e.y)); this.s.set(k * left, k * left * (1 + (1 - pop) * .5), k * left); this.M.compose(this.p, this.q, this.s);
      K.o.setMatrixAt(K.n, this.M); K.a.array[K.n] = Math.max(0, Math.min(1, e.fill)); K.n++;
    }
    for (const k in this.kinds) { const K = this.kinds[k]; K.o.count = K.n; K.o.visible = K.n > 0; if (K.n) { K.o.instanceMatrix.needsUpdate = true; K.a.needsUpdate = true; } } this.first = false;
  }
  dispose() { this.ctx.scene.remove(this.g); for (const k in this.kinds) { const { o, m, d, near, far, f3 } = this.kinds[k]; near.dispose(); far.dispose(); f3?.dispose(); m.dispose(); d.dispose(); o.dispose(); } this.kinds = {}; this.live.clear(); }
}
