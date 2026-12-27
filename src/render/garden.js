// The world above ground: light, sky, weather, ground, plants, props and the machines that cross them.
// Garden owns every light in the game. See garden_*.js for the parts.
import * as THREE from 'three';
import { DAY } from '../sim/constants.js';
import { groundH, moundH, zOf } from './space.js';
import { Builder, Split, mat, ball, ico, rnd, lerp, smooth, lump, noise3, setDetail } from './garden_geo.js';
import { makeUniforms, propMaterial, propDepth, grassMaterial, grassDepth, groundMaterial, makeEnvironment, clothTexture } from './garden_mat.js';
import { MAKERS, oakleaf } from './garden_props.js';
import { backdrop, litter } from './garden_maps.js';
import { Weather } from './garden_weather.js';
import { Mower } from './garden_mower.js';

const TIER = { high: { blades: 1, shadow: 2048, det: .9 }, medium: { blades: .62, shadow: 1536, det: .7 }, low: { blades: .38, shadow: 1024, det: .5 } };
const SUN = new THREE.Vector3(-.52, .8, .62).normalize(), SX = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), SY = SUN.clone().cross(SX);
// One row per kind of light. Everything in between is blended.
const H = (o) => { const r = {}; for (const k in o) r[k] = typeof o[k] === 'number' && !/^(si|hi|ei|hk)$/.test(k) ? new THREE.Color(o[k]) : o[k]; return r; };
const LOOK = {
  day: H({ sun: 0xfff0d2, si: 2.45, sky: 0xcdeaff, gnd: 0x5a9a62, hi: .72, ei: .7, top: 0x55bfe8, hor: 0xd6f5ea, fog: 0x8fd8bf, tint: 0xffffff, hedge: 0xffffff, hk: 0, hc: 0x1d2150, cloud: 0xffffff }),
  gold: H({ sun: 0xffc27a, si: 2.8, sky: 0xffe0c4, gnd: 0x7a9058, hi: .7, ei: .65, top: 0x7fb4d8, hor: 0xffd9a0, fog: 0xe0c89a, tint: 0xfff0d0, hedge: 0xffe6c0, hk: 0, hc: 0x1d2150, hc: 0x1d2150, cloud: 0xffe0b8 }),
  night: H({ sun: 0xffd2c4, si: 1.12, sky: 0x7f9df0, gnd: 0x2f7f90, hi: 1.25, ei: .45, top: 0x7a4a78, hor: 0xd2694c, fog: 0x2a3560, tint: 0x94bccb, hedge: 0x506080, hk: 1, hc: 0x1d2150, cloud: 0xe88a68 }),
  storm: H({ sun: 0xcfe0d2, si: .85, sky: 0x9dbcb8, gnd: 0x466a5a, hi: 1.0, ei: .45, top: 0x4e6a74, hor: 0x9ab5a4, fog: 0x6b9384, tint: 0x9dbfa8, hedge: 0x7fa49a, hk: 0, hc: 0x1d2150, hc: 0x1d2150, cloud: 0x7d949a }),
  last: H({ sun: 0xffb070, si: 2.1, sky: 0xc09ac8, gnd: 0x7a6a78, hi: .95, ei: .6, top: 0x80609c, hor: 0xf2a468, fog: 0x5a4a78, tint: 0xd8c4b0, hedge: 0x7060a0, hk: 1, hc: 0x3f2d7c, cloud: 0xf5a878 }),
};
const HOUSE = {   // indoor light keeps the kitchen warm by day and dim blue by night
  day: H({ sun: 0xffeccf, si: 2.15, sky: 0xf4eee8, gnd: 0xa88a78, hi: .72, ei: .6, top: 0xf0dcb8, hor: 0xf0dcb8, fog: 0xe8cfa8, tint: 0xffffff, hedge: 0xffffff, hk: 0, hc: 0x1d2150, cloud: 0xffffff }),
  gold: H({ sun: 0xffcb94, si: 2.2, sky: 0xffe2c4, gnd: 0xa07a68, hi: .7, ei: .55, top: 0xe8c08c, hor: 0xe8c08c, fog: 0xdcb488, tint: 0xfff0dc, hedge: 0xffffff, hk: 0, hc: 0x1d2150, cloud: 0xffffff }),
  night: H({ sun: 0xb8c4ff, si: .78, sky: 0x6a7ed0, gnd: 0x4a4a78, hi: .85, ei: .34, top: 0x1c2450, hor: 0x1c2450, fog: 0x232b5c, tint: 0x98a4d8, hedge: 0xffffff, hk: 0, hc: 0x1d2150, cloud: 0xffffff }),
};
const OAK = { ...LOOK, day: { ...LOOK.day, ...H({ sun: 0xffecc0, top: 0x8fd4c4, hor: 0xeaf4bc, fog: 0xaed394, gnd: 0x8a8a4a, cloud: 0xffffff }) } };
HOUSE.storm = HOUSE.day; HOUSE.last = HOUSE.gold;

const steps = (a, b, f) => { const o = [a]; let v = a; while (v < b - 1e-3) { v = Math.min(b, v + f(v)); if (b - v < f(v) * .35) v = b; o.push(v); } return o; };
/** Broad curved blade, 1 unit tall. */
function bladeGeo(n, wide = 1) {
  const P = [], U = [], N = [], I = []; for (let j = 0; j <= n; j++) { const t = j / n, w = .105 * wide * (.62 + 1.1 * t) * Math.pow(Math.max(0, 1 - t), .72) * 1.35, bx = .34 * t * t, bz = .3 * t * t; for (let i = 0; i < 3; i++) { const u = i - 1; P.push(bx + u * w, t * (1 - .06 * t), bz + (i === 1 ? w * .28 : 0)); U.push(i / 2, t); const q = new THREE.Vector3(u * .55, -.35 * t, 1).normalize(); N.push(q.x, q.y, q.z); } }
  for (let j = 0; j < n; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; if (j < n - 1) I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); else I.push(a, a + 1, a + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}

export class Garden {
  constructor(ctx) {
    this.ctx = ctx; const { scene, map } = ctx; this.map = map; this.T = TIER[ctx.quality] || TIER.high; this.U = makeUniforms(map); this.trash = []; this.group = new THREE.Group(); this.group.name = 'garden'; scene.add(this.group);
    this.L = map.id === 'house' ? HOUSE : map.id === 'oak' ? OAK : LOOK; this.now = {}; for (const k in this.L.day) this.now[k] = this.L.day[k].isColor ? this.L.day[k].clone() : this.L.day[k];
    this.indoor = map.id === 'house'; this.lawnish = map.id === 'lawn'; this.flash = 0; this.nextFlash = 4; this.S = 0; this.white = new THREE.Color(1, 1, 1); this.tmp = new THREE.Color(); this.leafLight = new THREE.Color(); this.c = new THREE.Vector3();
    this.lights(); this.sky(); this.mask(); this.ground(); this.props(); if (map.id !== 'house') this.grass(); this.cloth(); if (this.indoor) this.windowLight();
    this.near.push(this.clods); if (!map.up) this.near.push(this.groundMesh, this.bushes, this.blossom, this.clouds, this.fallen, this.farMesh, this.skyMesh); this.near = this.near.filter(Boolean).map((o) => ({ o, was: true })); this.seeing = true; this.weather = new Weather(ctx); this.mower = new Mower(ctx, this.U); this.first = true;
  }
  own(...a) { this.trash.push(...a); return a[0]; }
  mesh(g, m, cast, recv, depth) { const o = new THREE.Mesh(g, m); o.castShadow = !!cast; o.receiveShadow = !!recv; if (depth) o.customDepthMaterial = depth; o.matrixAutoUpdate = false; this.group.add(o); this.own(g); return o; }

  // ---- light ----
  lights() {
    const { scene, renderer, map } = this.ctx; const s = (this.sun = new THREE.DirectionalLight(0xffffff, 2.7)), n = this.T.shadow; s.castShadow = true; s.shadow.mapSize.set(n, n); s.shadow.bias = -.0006; s.shadow.normalBias = .035; s.shadow.radius = this.ctx.quality === 'low' ? 1.5 : 2.6; s.shadow.camera.near = 1; s.shadow.camera.far = 190; this.group.add(s, s.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x88aa88, 1); this.group.add(this.hemi); this.env = makeEnvironment(renderer, map); scene.environment = this.env.texture; scene.fog = this.fog = new THREE.Fog(0x9fdcc4, 40, 150); scene.background = new THREE.Color(0x88ccbb);
  }
  /** Aim the one shadow map at what the camera sees, moving in whole texels so edges never crawl. */
  fitShadow(view) {
    const d = view.dist, f = view.rig.focus, a = Math.max(1, view.camera.aspect / 1.78), want = d * .74 * a + 4, n = this.T.shadow, S = Math.pow(1.22, Math.ceil(Math.log(want) / Math.log(1.22)));
    if (Math.abs(S - this.S) > .01) { this.S = S; const c = this.sun.shadow.camera; c.left = c.bottom = -S; c.right = c.top = S; c.updateProjectionMatrix(); this.sun.shadow.normalBias = .018 + S / n * .9; }
    const c = this.c.set(f.x, f.y, f.z - d * .14 * view.lawnness), t = 2 * S / n, u = c.dot(SX), v = c.dot(SY), du = Math.round(u / t) * t - u, dv = Math.round(v / t) * t - v; c.addScaledVector(SX, du).addScaledVector(SY, dv);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(SUN, 95); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
  }
  sky() {
    const m = (this.skyM = this.own(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: 0 }, uFlash: { value: 0 } }, vertexShader: 'varying vec3 p; void main(){ p = position; vec4 q = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = q.xyww; }',
      fragmentShader: 'varying vec3 p; uniform vec3 uTop, uHor; uniform float uSun, uFlash; void main(){ vec3 d = normalize(p); vec3 c = mix(uHor, uTop, smoothstep(-.02, .42, d.y)); vec3 s = normalize(vec3(.03, .2, -1.)); float a = acos(clamp(dot(d, s), -1., 1.)); c = mix(c, vec3(1., .72, .38), uSun * .55 * exp(-a * 3.2)); c = mix(c, vec3(1., .97, .68), uSun * (1. - smoothstep(.118, .124, a))); gl_FragColor = vec4(c + uFlash * .5, 1.);\n#include <colorspace_fragment>\n}' })));
    const o = (this.skyMesh = this.mesh(new THREE.SphereGeometry(10, 24, 16), m)); o.frustumCulled = false; o.renderOrder = -10;
  }

  // ---- ground ----
  ground() {
    const m = this.map, up = m.up, ind = this.indoor, w = { high: 1, medium: 1.2, low: 1.5 }[this.ctx.quality] || 1, fx = (x) => { const a = Math.abs(x); return a < 3.4 ? .16 : a < 8 ? .45 * w : a < 34 ? 1.2 * w : 8; }, fg = (g) => (g < 0 ? 5 : g < 3.6 ? .16 : g < 8 ? .45 * w : g < 38 ? 1.2 * w : 8);
    const half = steps(0, 120, fx), xs = [...half.slice(1).reverse().map((v) => -v), ...half], gs = up ? [...(ind ? [] : steps(-110, -5, () => 6)), ...steps(ind ? -3 : 0, 72, (g) => (g < 0 ? 1.5 : fg(g)))] : [-.03, ...steps(0, 120, fg)];   // the first row is a small lip that hangs over the cut
    const nx = xs.length, ng = gs.length, P = new Float32Array(nx * ng * 3), K = new Float32Array(nx * ng * 3), I = []; this.xs = xs; this.gs = gs;
    for (let j = 0; j < ng; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3, x = xs[i], g = gs[j]; P[k] = x; P[k + 2] = zOf(m, g); K[k + 2] = Math.max(smooth(30, 42, Math.abs(x)), smooth(36, 48, g), g < 0 ? smooth(16, 26, Math.abs(x)) : 0) - (m.cloth && this.inCloth(x, g, -.35) ? 1 : 0); }
    for (let j = 0; j < ng - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + nx; up ? I.push(a, b, a + 1, a + 1, b, b + 1) : I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = (this.gg = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.BufferAttribute(K, 3)); g.setIndex(I); this.shape(this.ctx.sim.spoil || 0);
    this.groundMesh = this.mesh(g, this.own(groundMaterial(this.U, m.soil)), false, true); this.groundMesh.frustumCulled = false;
    // loose clods round the hole grow in number with the mound
    const n = 34, R = rnd(21), cm = (this.clods = new THREE.InstancedMesh(this.own(lump(ico(1, 1), (x, y, z) => noise3(x * 2.4, y * 2.4, z * 2.4) * .2)), this.own(new THREE.MeshStandardMaterial({ color: { lawn: 0xc8683a, wood: 0xd39a5c, compost: 0xd06c40, wall: 0xeed8bc }[m.soil], roughness: .6, envMapIntensity: .4 })), n)); cm.castShadow = cm.receiveShadow = true; cm.frustumCulled = false; this.group.add(cm); this.cl = []; for (let i = 0; i < n; i++) this.cl.push([R() * 6.28, R(), R(), R()]); this.placeClods();
  }
  /** Lay the grid over the mound. Called again whenever diggers have thrown out more soil. */
  shape(spoil) {
    this.spoil = spoil; const m = this.map, { xs, gs } = this, nx = xs.length, p = this.gg.attributes.position, K = this.gg.attributes.aK, k = Math.min(1, spoil / 260), R = 2.9 + k * .9, all = !this.shaped; this.shaped = true;
    for (let j = 0; j < gs.length; j++) { const g = gs[j]; if (!all && (g > 9 || g < -1)) continue; for (let i = 0; i < nx; i++) { const x = xs[i]; if (!all && Math.abs(x) > 9) continue; const o = j * nx + i; p.setY(o, moundH(m, x, Math.max(g, m.up ? g : 0), spoil) - (!m.up && g < 0 ? .16 : 0)); let s; if (!m.up) { const d = Math.hypot(x, g - m.doorG); s = Math.exp(-(d * d) / (R * R * .5)) * 1.15; } else { const d = Math.hypot(Math.abs(x) - 2.3, (g - .9) * 1.1); s = Math.exp(-(d * d) / 2) * Math.min(1, .5 + k * .8); } K.setX(o, Math.min(1, s)); } }
    p.needsUpdate = K.needsUpdate = true; this.gg.computeVertexNormals(); this.gg.computeBoundingSphere();
  }
  placeClods() {
    const m = this.map, k = Math.min(1, this.spoil / 260), M = new THREE.Matrix4(); this.cl.forEach(([a, b, c, d], i) => { let x, g; if (m.up) { x = (i % 2 ? 1 : -1) * (2.3 + Math.cos(a) * (.5 + b)); g = .9 + Math.sin(a) * (.4 + b); } else { const r = 1.7 + b * (1.6 + k); x = Math.cos(a) * r; g = m.doorG + Math.sin(a) * r; } const s = i / 34 < .3 + k * .8 && g > .25 ? .05 + c * c * .13 : 0; M.copy(mat(x, groundH(m, x, g, this.spoil) + s * .3, zOf(m, g), a, d * 6, 0, s, s * .8, s * (.8 + d * .4))); this.clods.setMatrixAt(i, M); }); this.clods.instanceMatrix.needsUpdate = true;
  }

  // ---- props and scenery ----
  props() {
    const m = this.map, F = new Builder(), seed = m.id.charCodeAt(0) * 31 + 5, R = rnd(seed), H = (x, g) => groundH(m, x, g, 0), puffs = []; this.pm = this.own(propMaterial(this.U)); this.pd = this.own(propDepth(this.U));
    const turn = { stick: -.35, trowel: .5, toy: -.7, label: .15, bowl: 0 };
    const all = (B, R) => { m.props.forEach((p, i) => MAKERS[p.k](B, mat(p.x, H(p.x, p.g), zOf(m, p.g), 0, p.k in turn ? turn[p.k] : R() * 6.28 * (p.k === 'daisy' ? .1 : 1), 0, p.s), R, m, i));
      setDetail(DET * .7); litter(m, B, (r, gm) => { for (let k = 0; k < 8; k++) { const x = (r() * 2 - 1) * 29, g = gm + r() * (35 - gm); if (!bad(x, g, .8)) return [x, H(x, g) + .01, zOf(m, g)]; } return null; }, this.ctx.quality === 'high'); };
    const bad = (x, g, q) => m.props.some((p) => Math.hypot(p.x - x, p.g - g) < 1.2 * p.s + q + (p.k === 'trowel' || p.k === 'toy' || p.k === 'bowl' || p.k === 'pot' ? 2.4 : 0)) || m.clover.some((c) => Math.hypot(c[0] - x, c[1] - g) < q + 1.3) || Math.hypot(x, g) < 5.5 || (Math.abs(g - 7) < 2.2 && Math.min(Math.abs(x + 6), Math.abs(x - 6.5)) < 2.2) || (m.cloth && this.inCloth(x, g, .8)); this.bad = bad;
    // the sun sees a plainer copy of the same props, made from the same random numbers
    const half = m.up ? 0 : 1, parts = [new Builder(), new Builder(), new Builder()], plain = [new Builder(), new Builder(), new Builder()], split = (L) => new Split(L, (x) => (x < -9 ? 0 : x > 9 ? 2 : 1)); let DET = this.T.det; setDetail(DET); all(split(parts), rnd(seed)); DET = this.ctx.quality === 'low' ? .2 : .33; setDetail(DET); all(split(plain), rnd(seed)); setDetail(this.T.det * .7);
    this.near = []; parts.forEach((b, i) => { if (!b.n) return; const o = this.mesh(b.build(), this.pm, true, true, this.pd); o.name = 'props' + i; this.near.push(o); if (this.ctx.stage?.casts) this.ctx.stage.casts(o, this.own(plain[i].build())); });
    setDetail({ high: .5, medium: .42, low: .34 }[this.ctx.quality] || .5); backdrop(m, F, puffs, H); const f = this.mesh(F.build(), this.pm, m.up && this.ctx.quality !== 'low', m.up, this.pd); f.name = 'far'; f.frustumCulled = false; this.farMesh = f;
    if (puffs.length) { // round clay bushes, one instanced ball
      const g = this.own(m.id === 'oak' && this.ctx.quality === 'high' ? lump(ico(1, 4), (x, y, z) => noise3(x * 2.6, y * 2.6, z * 2.6) * .13 + noise3(x * 6, y * 6, z * 6) * .05) : ico(1, 2)), hm = (this.hedgeM = this.own(new THREE.MeshLambertMaterial({ color: 0xffffff }))), hk = (this.hk = { value: 0 }), hc = { value: this.now.hc }, o = new THREE.InstancedMesh(g, hm, puffs.length), c = new THREE.Color(); puffs.forEach(([x, y, z, r, col, sq], i) => { o.setMatrixAt(i, mat(x, y, z, 0, i * 1.7, 0, r, r * (sq || 1), r)); o.setColorAt(i, c.set(col)); }); hm.onBeforeCompile = (s) => { s.uniforms.uHk = hk; s.uniforms.uHc = hc; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHk; uniform vec3 uHc;').replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef USE_COLOR\nfloat hl_ = dot(vColor.rgb, vec3(.33)); diffuseColor.rgb = mix(diffuseColor.rgb, uHc * (.6 + hl_ * 3.), uHk);\n#endif'); }; hm.customProgramCacheKey = () => 'puff'; o.frustumCulled = false; this.bushes = o; this.group.add(o);   // at dusk the bushes turn into flat navy shapes
      if (m.id === 'lawn') { const n = 150, bl = (this.blossom = new THREE.InstancedMesh(this.own(ball(.42, 8, 6)), this.own(new THREE.MeshLambertMaterial({ color: 0xffb8d2 })), n)); for (let i = 0; i < n; i++) { const p = puffs[Math.floor(R() * 17)], a = R() * 3.14, b = .15 + R() * 1.1; bl.setMatrixAt(i, mat(p[0] + Math.cos(a) * Math.cos(b) * p[3], p[1] + Math.sin(b) * p[3], p[2] + Math.sin(a) * Math.cos(b) * p[3], 0, 0, 0, .7 + R() * .9)); } bl.frustumCulled = false; this.group.add(bl); bl.position.y = 0; }
    }
    if (m.id === 'lawn') { // clouds, and the leaves that come down in autumn
      const n = 26, cm = (this.cloudM = this.own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .72, fog: false, depthWrite: false }))), o = new THREE.InstancedMesh(this.own(ico(1, 2)), cm, n); for (let i = 0; i < n; i++) { const c = Math.floor(i / 5.2), q = (i % 5) - 2; o.setMatrixAt(i, mat(-110 + c * 52 + q * 7 + R() * 3, 58 + (c * 7) % 17 + (2 - Math.abs(q)) * 2.2, -170 - c * 2, 0, 0, 0, 7 + R() * 3, 4.6 + (2 - Math.abs(q)) * 1.6, 4)); } o.frustumCulled = false; o.renderOrder = -5; this.group.add(o); this.clouds = o;
      const A = new Builder(); for (let i = 0; i < (this.ctx.quality === 'low' ? 30 : 64); i++) { const x = (R() * 2 - 1) * 36, g = 3.5 + R() * 34; if (Math.hypot(x, g) < 6) continue; oakleaf(A, mat(x, H(x, g) + .02, zOf(m, g), 0, R() * 6.28, (R() - .5) * .3, .3 + R() * .22), R, [0xe8932e, 0xd2582c, 0xf0bd3c, 0xc04a34][i % 4], true); } this.fallen = this.mesh(A.build(), this.pm, false, true); this.fallen.visible = false;
    }
  }
  inCloth(x, g, pad = 0) { const c = this.map.cloth; if (!c) return false; const dx = x - c.x, dg = g - c.g, u = dx * Math.cos(c.a) + dg * Math.sin(c.a), v = -dx * Math.sin(c.a) + dg * Math.cos(c.a); return Math.abs(u) < c.w / 2 + pad && Math.abs(v) < c.d / 2 + pad; }

  // ---- grass ----
  grass() {
    const m = this.map, up = m.up, k = this.T.blades, R = rnd(404), low = this.ctx.quality === 'low', near = bladeGeo(low ? 3 : 5), far = bladeGeo(low ? 2 : 3, 1.25), back = bladeGeo(2, 1.3), thin = [bladeGeo(2), bladeGeo(2, 1.6)], H = (x, g) => groundH(m, x, g, 0), sets = [[], [], [], [], []]; const gm = this.own(grassMaterial(this.U, this.ctx.quality === 'low')), gd = this.own(grassDepth(this.U));
    const pal = { lawn: [0x1b8a4c, 0x23994e, 0x35ad4c, 0x4fbf4c, 0x7ed351], oak: [0x4f8a34, 0x6a9c3a, 0x3d7a34, 0x8bb045, 0x5a9a40], greenhouse: [0x2a8f4c, 0x49a84c, 0x7cc24e, 0x2f9a5c, 0x63b84c] }[m.id], pick = () => pal[Math.min(4, Math.floor(Math.pow(R(), 1.25) * 5))];
    const put = (s, x, g, h, w, lean = .35, only = 0) => { sets[s].push([x, H(x, g) - .06, zOf(m, g), (R() < .5 ? 0 : Math.PI) + (R() - .5) * 1.9, h, w * (R() < .5 ? -1 : 1), h * (.5 + R() * .9), (R() - .5) * lean, pick(), m.cloth && !m.cloth.rug && this.inCloth(x, g, .4) ? 1 : 0, R(), only]); };
    const free = (x, g, q) => Math.hypot(x, g) > 5.4 && !m.clover.some((c) => Math.hypot(c[0] - x, c[1] - g) < q + 1) && Math.hypot(x + 5.5, g - 8) > 1.6;
    const tuft = (x, g, n, r, h) => { n = Math.max(3, Math.round(n * (k * .6 + .4))); for (let i = 0; i < n; i++) { const a = R() * 6.28, q = Math.sqrt(R()) * r, X = x + Math.cos(a) * q, G = g + Math.sin(a) * q; if (G < .35 || (G < 3 && Math.abs(X) < 5.6) || Math.abs(X) > 31 || !free(X, G, .5)) continue; put(X < 0 ? 0 : 1, X, G, h * (.55 + R() * .75) * (G < 3 ? .5 : 1), .8 + R() * .7); } };
    // tufts round the props, then loose drifts that leave clear lanes between them
    for (const p of m.props) if (/toad|daisy|stone|fern|pot|label|stick/.test(p.k)) tuft(p.x + (R() - .5), p.g + 1, m.id === 'greenhouse' ? 5 : 12, 1.9 * p.s, m.id === 'lawn' ? 3 : 1.7);
    const dens = m.id === 'lawn' ? 40 : m.id === 'oak' ? 17 : 11; for (let i = 0; i < dens; i++) { const x = (R() * 2 - 1) * 30, g = 4 + R() * 31, edge = smooth(15, 29, Math.abs(x)); if (!edge && R() < .35) continue; tuft(x, g, 7 + edge * 14, 1.3 + R() * 1.3, (m.id === 'lawn' ? 2.3 : 1.3) + edge * 1.6); }
    for (let i = 0, n = (m.id === 'lawn' ? 190 : 80) * k; i < n; i++) { const x = (R() * 2 - 1) * 30, g = 2.6 + R() * 33; if (free(x, g, .6) && Math.abs(x) > (g < 6 ? 6 : 0)) put(x < 0 ? 0 : 1, x, g, .5 + R() * .9, .8 + R() * .6); }
    if (!up) { // a low fringe along the cut, and taller blades starting a few steps behind it
      for (let i = 0, n = 170 * k; i < n; i++) { const x = (R() * 2 - 1) * 32; if (Math.abs(x) < 5.4) continue; put(x < 0 ? 0 : 1, x, .2 + R() * 1.6, .3 + R() * .5, .8 + R() * .5); }
      for (let i = 0, n = (m.id === 'lawn' ? 190 : 60) * k; i < n; i++) { const x = (R() * 2 - 1) * 31, g = 4 + R() * R() * 7; if (Math.abs(x) < 6.5 && g < 7.5 || !free(x, g, .5)) continue; put(x < 0 ? 0 : 1, x, g, 1.8 + R() * 2.3, .9 + R() * .7); }
    }
    // seen from the nest the lawn should be a thick wall of blades; these sink away as the camera rises over it
    if (!up) for (let i = 0, n = (m.id === 'lawn' ? 640 : 110) * k; i < n; i++) { const g = 3.6 + R() * 9; let x = (R() * 2 - 1) * 33; if (g < 4.6 && Math.abs(x) < 5) x += 9; if (this.bad(x, g, -.4) && g < 6) continue; put(x < 0 ? 0 : 1, x, g, (2 + R() * 2.6) * (.8 + g * .05), 1.1 + R() * .9, .3, 1); }
    // the wild edge beyond the playing area
    const tall = m.id === 'lawn' ? 1 : m.id === 'oak' ? .55 : .8, D = (m.id === 'lawn' ? 1 : m.id === 'oak' ? .5 : .32) * (.35 + .65 * k), H2 = (s, x, g) => { const e = Math.max(smooth(29, 38, Math.abs(x)), smooth(35, 42, g)); put(s, x, g, (2.2 + R() * 2 + e * (1.6 + R() * 1.6)) * tall, 1.5 + R() * 1.2 + e * .5); };
    for (let i = 0; i < 1900 * D; i++) { const g = .3 + R() * 46, q = Math.pow(R(), 1.35) * 27; H2(2, -(29 + 2.2 * Math.sin(g * .43 + 1) + Math.sin(g * 1.1) + q), g); H2(3, 29 + 2.2 * Math.sin(g * .37 + 4) + Math.sin(g * 1.3) + q, g); } if (!up) for (let i = 0; i < 1900 * D; i++) { const x = (R() * 2 - 1) * 36; H2(4, x, 35 + 1.6 * Math.sin(x * .31) + Math.sin(x * .83) + Math.pow(R(), 1.3) * 22); } else for (let i = 0; i < 700 * D; i++) { const s = R() < .5 ? -1 : 1; put(4, s * (23 + R() * 32), -1 - R() * 26, 1.4 + R() * 1.6, 1.3 + R()); }
    const M = new THREE.Matrix4(), c = new THREE.Color(); sets.forEach((L, s) => {
      if (!L.length) return; const g = (s < 2 ? near : s < 4 ? far : back).clone(), n = L.length, A = new Float32Array(n * 3), o = new THREE.InstancedMesh(g, gm, n);
      L.forEach((b, i) => { M.copy(mat(b[0], b[1], b[2], 0, b[3], b[7], b[5], b[4], b[6])); o.setMatrixAt(i, M); c.set(b[8]).multiplyScalar(.86 + b[10] * .28); o.setColorAt(i, c); A[i * 3] = b[11] || 0; A[i * 3 + 1] = b[9]; A[i * 3 + 2] = b[10]; });
      g.setAttribute('aB', new THREE.InstancedBufferAttribute(A, 3)); o.computeBoundingSphere(); o.boundingSphere.radius += 3; o.castShadow = s < 2 ? !low : this.ctx.quality === 'high'; o.receiveShadow = true; o.customDepthMaterial = gd; o.name = 'grass' + s; this.group.add(o); this.own(g); if (o.castShadow && this.ctx.stage?.casts) { const q = thin[s < 2 ? 0 : 1].clone(); q.setAttribute('aB', g.attributes.aB); this.ctx.stage.casts(o, this.own(q), s < 2 ? 1 : .55); } if (!up || s < 4) this.near.push(o);
    }); near.dispose(); far.dispose(); back.dispose(); for (const q of thin) q.dispose();
  }
  /** Grass leans out of the way of food and painted trails, through a small map of the lawn read in the vertex shader. */
  mask() { const n = 64; this.mt = new Float32Array(n * n); this.mc = new Float32Array(n * n); this.md = new Uint8Array(n * n * 4); const t = this.own(new THREE.DataTexture(this.md, n, n)); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.U.uMask.value = t; this.maskT = 0; this.maskOn = true; }
  stepMask(sim, dt) {
    if ((this.maskT -= dt) > 0) return; this.maskT = .1; const n = 64, T = this.mt, C = this.mc; let sig = 0; for (const q of sim.trails.nodes.values()) if (q.t !== 4) sig++; for (const s of sim.sources) sig = (sig * 31 + s.id) % 1e9;
    if (sig !== this.sig || (this.slow = (this.slow || 0) + 1) > 15) { this.sig = sig; this.slow = 0; T.fill(0); const dab = (x, g, r, k) => { const a = (x + 32), b = g * 1.6, R = r + 1, i0 = Math.max(0, Math.floor(a - R)), i1 = Math.min(63, Math.ceil(a + R)), j0 = Math.max(0, Math.floor(b - R * 1.6)), j1 = Math.min(63, Math.ceil(b + R * 1.6)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i + .5 - a, (j + .5 - b) / 1.6), v = k * (1 - smooth(r * .8, r + .9, d)); if (v > T[j * n + i]) T[j * n + i] = v; } }; for (const s of sim.sources) if (s.type !== 'leaf') dab(s.x, s.y, s.r + .3, 1); for (const q of sim.trails.nodes.values()) if (q.z === 0 && q.t !== 4) dab(q.x, q.y, .8, .8); this.maskOn = true; }
    if (!this.maskOn) return; let live = false; for (let i = 0; i < n * n; i++) { const d = T[i] - C[i]; if (Math.abs(d) > .004) { live = true; C[i] += this.first ? d : d * .22; } else C[i] = T[i]; this.md[i * 4] = C[i] * 255; } this.U.uMask.value.needsUpdate = true; this.maskOn = live;
  }

  // ---- picnic cloth / kitchen rug ----
  cloth() {
    const c = this.map.cloth; this.clothK = 0; if (!c) return; const m = this.map, rug = !!c.rug, nx = 72, nz = 54, sg = m.up ? 1 : -1, P = [], N = [], UV = [], I = [], cs = Math.cos(c.a), sn = Math.sin(c.a);
    // normals come from exaggerated folds; the real cloth stays within a finger of the ground so ants walk on top of it
    const fold = (u, v) => (rug ? .008 : .024) * (Math.sin(u * .55 + Math.sin(v * .5) * 1.4) + .7 * Math.sin(v * .8 - u * .22 + 1)), corner = (u, v) => { const a = Math.abs(u) / (c.w / 2), b = Math.abs(v) / (c.d / 2), k = smooth(1.72, 2, a + b); return k * (rug ? .1 : .4); };
    const at = (u, v) => { const x = c.x + u * cs - v * sn, g = c.g + u * sn + v * cs; return [x, g, groundH(m, x, g, 0)]; }, U = [-1, -.985], V = [-1, -.98]; for (let i = 0; i <= nx; i++) U.push(-.97 + 1.94 * i / nx); for (let i = 0; i <= nz; i++) V.push(-.965 + 1.93 * i / nz); U.push(.985, 1); V.push(.98, 1);
    const th = rug ? .05 : .055; for (let j = 0; j < V.length; j++) for (let i = 0; i < U.length; i++) { const eu = Math.abs(U[i]), ev = Math.abs(V[j]), rim = eu === 1 || ev === 1, soft = eu > .98 || ev > .975; let u = U[i] * c.w / 2, v = V[j] * c.d / 2; const q = rug ? .05 : .2; u += Math.sin(v * .9) * q * eu; v += Math.sin(u * .8 + 1) * q * ev; const [x, g, h] = at(u, v), y = h + th * (rim ? -.6 : soft ? .7 : 1) + fold(u, v) + corner(u, v); P.push(x, y, zOf(m, g)); UV.push(rug ? v / 9.12 : u / 1.95, rug ? v / 9.12 : v / 1.95); const e = .05, k = rug ? 2 : 5, fu = ((fold(u + e, v) - fold(u - e, v)) * k + corner(u + e, v) - corner(u - e, v)) / (2 * e), fv = ((fold(u, v + e) - fold(u, v - e)) * k + corner(u, v + e) - corner(u, v - e)) / (2 * e), dx = fu * cs - fv * sn, dg = fu * sn + fv * cs; let n = new THREE.Vector3(-dx, 1, -dg * sg); if (rim || soft) { const w = rim ? .8 : .4; n.add(new THREE.Vector3((U[i] * cs * (eu >= ev) - V[j] * sn * (ev > eu)) * w, 0, (U[i] * sn * (eu >= ev) + V[j] * cs * (ev > eu)) * w * sg)); } n.normalize(); N.push(n.x, n.y, n.z); }
    const w = U.length; for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + w; m.up ? I.push(a, b, a + 1, a + 1, b, b + 1) : I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    if (rug) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setXY(i, i % w / w, u); } }
    const tex = this.own(clothTexture(rug ? 'rug' : 'gingham')), mt = this.own(new THREE.MeshStandardMaterial({ map: tex, roughness: .82, envMapIntensity: .3, side: THREE.DoubleSide})), dr = (this.uDrop = { value: 0 }), cc = { value: new THREE.Vector3(c.x, 0, zOf(m, c.g)) };
    const drop = (s) => { s.uniforms.uDrop = dr; s.uniforms.uCc = cc; s.uniforms.uTime = this.U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uDrop, uTime; uniform vec3 uCc;').replace('#include <begin_vertex>', `vec3 transformed = position; if (uDrop > 0.) { vec3 r_ = position - uCc; float e_ = length(r_.xz) / 12.; transformed.xz = uCc.xz + r_.xz * (1. - .35 * uDrop); transformed.y += uDrop * uDrop * 17. + sin(uDrop * 3.14) * (e_ * e_ * 2.2 + sin(r_.x * .7 + uTime * 7.) * .7 + cos(r_.z * .6 + uTime * 5.) * .6); }`); };
    mt.onBeforeCompile = (s) => { drop(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise;').replace('#include <normal_fragment_maps>', `vec2 nn_ = texture2D(uNoise, vMapUv * ${rug ? '2.' : '.23'}).rg - .5; normal = normalize(normal + mat3(viewMatrix) * vec3(nn_.x, 0., nn_.y) * ${rug ? '.35' : '.42'});`); s.uniforms.uNoise = this.U.uNoise; }; mt.customProgramCacheKey = () => 'cloth' + rug;
    const dm = this.own(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })); dm.onBeforeCompile = drop; dm.customProgramCacheKey = () => 'clothd';
    this.clothMesh = this.mesh(g, mt, true, true, dm); this.clothMesh.visible = rug; this.clothMesh.frustumCulled = false; this.clothK = rug || this.ctx.sim.picnic ? 1 : 0; this.U.uCloth.value = this.clothK; this.uDrop.value = 1 - this.clothK;
  }
  /** Pools of window light on the kitchen floor. */
  windowLight() {
    const P = [], I = [], uv = []; for (const [x0, g0] of [[-20, 6], [-13.4, 6], [-24.5, 14.5], [-17.9, 14.5]]) { const n = P.length / 3; for (const [a, b] of [[0, 0], [5.8, 0], [5.8 - 4, 7.6], [-4, 7.6]]) P.push(x0 + a + 12, .02, g0 + b + 5); uv.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(n, n + 2, n + 1, n, n + 3, n + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); this.poolM = this.own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uC: { value: new THREE.Color(0xffd890) }, uK: { value: .25 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; uniform vec3 uC; uniform float uK; void main(){ vec2 e = smoothstep(vec2(0.), vec2(.1), u) * smoothstep(vec2(0.), vec2(.1), 1. - u); gl_FragColor = vec4(uC * e.x * e.y * uK, 1.); }' })); const o = this.mesh(g, this.poolM); o.renderOrder = 3; o.position.y = .12; o.updateMatrix();
  }

  // ---- every frame ----
  /** Deep in the nest nothing above ground can be seen, so none of it is drawn. */
  see(on) { if (on === this.seeing) return; this.seeing = on; for (const q of this.near) { if (on) q.o.visible = q.was; else { q.was = q.o.visible; q.o.visible = false; } } }
  blend(k, a) { if (a <= 0) return; const N = this.now, L = this.L[k]; for (const q in N) if (N[q].isColor) N[q].lerp(L[q], a); else N[q] += (L[q] - N[q]) * a; }
  update(sim, view, dt) {
    const U = this.U, m = this.map, N = this.now, L = this.L, night = view.night, storm = view.storm, day = sim.t / DAY, tod = sim.tod, first = this.first; this.see(true);
    for (const q in N) if (N[q].isColor) N[q].copy(L.day[q]); else N[q] = L.day[q];
    const gold = Math.max(1 - smooth(.04, .16, tod), smooth(.5, .64, tod)) * .75; this.blend('gold', gold); const last = m.winter && !this.indoor && day >= 59 ? smooth(59.25, 59.6, day) : 0, aut = m.winter && !this.indoor ? smooth(39.8, 42.5, day) : 0;
    this.blend('storm', Math.min(1, storm * .95) * (this.indoor ? 0 : 1)); this.blend('night', night * (1 - last)); this.blend('last', last);
    // lightning: two quick blinks
    let fl = 0; if (storm > .7 && !m.up && m.id !== 'greenhouse' && !(this.ctx.stage && this.ctx.stage.settings && this.ctx.stage.settings.flash === false)) { this.nextFlash -= dt; if (this.nextFlash < 0) { this.nextFlash = 5 + Math.random() * 8; this.flash = .5; } } if (this.flash > 0) { this.flash -= dt; const t = .5 - this.flash; fl = Math.max(0, 1 - Math.abs(t - .05) * 14) + Math.max(0, 1 - Math.abs(t - .24) * 7) * .7; } view.flash = fl;
    this.sun.color.copy(N.sun); this.sun.intensity = N.si + fl * 1.5; this.hemi.color.copy(N.sky); this.hemi.groundColor.copy(N.gnd); this.hemi.intensity = N.hi + fl * 2; this.sun.shadow.intensity = lerp(.86, .62, Math.max(night, storm)); this.ctx.scene.environmentIntensity = N.ei; this.fog.color.copy(N.fog); this.fog.near = view.dist + (this.indoor ? 40 : 26); this.fog.far = view.dist + (this.indoor ? 170 : m.id === 'oak' ? 120 : 250); this.ctx.scene.background.copy(N.fog);
    const S = this.skyM.uniforms; S.uTop.value.copy(N.top); S.uHor.value.copy(N.hor); S.uSun.value = last; S.uFlash.value = fl; if (this.hk) this.hk.value = N.hk; if (this.bushes && !m.up) { const y = Math.pow(1 - view.lawnness, 2) * 8 * (1 - .75 * Math.max(night, last)); this.bushes.position.y = y; if (this.blossom) this.blossom.position.y = y; }   // from down in the nest the bushes stand up behind the grass; at dusk they duck so the sky shows if (this.hedgeM) this.hedgeM.color.copy(N.hedge).lerp(this.tmp.set(0xf0a040), aut * .38 * (1 - night) * (1 - last)); if (this.cloudM) this.cloudM.color.copy(N.cloud);
    if (this.blossom) { this.blossom.visible = sim.season === 0; this.blossom.material.color.set(0xffb8d2).multiply(N.hedge); } if (this.fallen) this.fallen.visible = aut > .2;
    U.uTime.value = view.time % 3600; U.uWind.value = m.id === 'greenhouse' ? .35 : 1 + storm * 1.6 + aut * .5; U.uFront.value = view.lawnness; U.uTall.value = view.lawnness; U.uTint.value.copy(N.tint); if (sim.season === 0 && m.id === 'lawn') { U.uTint.value.g *= 1.06; U.uTint.value.r *= 1.04; } U.uAutumn.value = aut * .85; U.uGlow.value = .12 + Math.max(night, last) * 1.1; U.uWet.value = this.indoor || m.id === 'oak' ? 0 : storm;
    this.fitShadow(view); this.mowing(sim, day); this.mower.update(sim, view, dt); if (m.id !== 'house') this.stepMask(sim, dt);
    if (Math.abs(sim.spoil - this.spoil) > 3) { this.shape(sim.spoil); this.placeClods(); }
    if (this.clothMesh && !m.cloth.rug) { const w = sim.picnic ? 1 : 0; this.clothK = first ? w : w > this.clothK ? Math.min(1, this.clothK + dt / 1.3) : Math.max(0, this.clothK - dt / .9); const k = this.clothK; this.clothMesh.visible = k > 0; this.uDrop.value = w ? Math.pow(1 - k, 1.6) : 1 - k; U.uCloth.value = smooth(.5, 1, k); }
    if (this.poolM) { this.poolM.uniforms.uK.value = lerp(.17, .1, night); this.poolM.uniforms.uC.value.set(0xffd890).lerp(this.tmp.set(0x88a8ff), night); }
    this.leafLight.copy(N.sun).multiplyScalar(lerp(1, .62, Math.max(night, storm * .8))); this.weather.update(sim, view, night, this.leafLight); this.first = false; this.see(view.ground !== false);
  }
  /** Which strips of grass are short. Worked out from the calendar, so it is right after loading a save too. */
  mowing(sim, day) {
    if (this.map.id !== 'lawn') return; const U = this.U, M = sim.threats.mower, L = U.uLane.value, len = (t) => { const c = .62 + Math.max(0, t) * .8; return c > 6 ? 99 : c; };
    let last = -99, prev = -99; for (const e of this.map.events) if (e[0] === 'mower' && e[1] - .75 < day) { prev = last; last = e[1] - .64; }
    if (!M && day < last + .12) last = prev;      // due today but not here yet
    if (M) { U.uCut.value = .62; U.uOld.value = len(day - prev - .35); M.lanes.forEach((g, i) => L[i].set(g, M.w / 2 + .3, M.x, i < M.pass ? 2 : i === M.pass ? M.dir : 0)); } else { U.uCut.value = len(day - last - .35); L[0].set(10, 7.8, 0, 2); L[1].set(25, 7.8, 0, 2); }
  }
  dispose() {
    this.weather.dispose(); this.mower.dispose(); this.ctx.scene.remove(this.group); this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); for (const t of this.trash) t.dispose(); this.env.dispose(); this.sun.shadow.map && this.sun.shadow.map.dispose(); this.sun.dispose(); this.hemi.dispose();
  }
}
