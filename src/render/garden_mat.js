// Shared materials of the garden. One set of uniforms drives wind, mowing, seasons and night, so
// nothing here is ever recompiled while the game runs.
import * as THREE from 'three';
import { rnd } from './garden_geo.js';
import { HOLE_GLSL } from './space.js';

export function makeUniforms(map) {
  return {
    uTime: { value: 0 }, uWind: { value: 1 }, uZ: { value: map.up ? 1 : -1 }, uFront: { value: 1 }, uTall: { value: 1 }, uCloth: { value: 0 }, uCut: { value: 99 }, uOld: { value: 99 },
    uLane: { value: [new THREE.Vector4(0, -1, 0, 0), new THREE.Vector4(0, -1, 0, 0), new THREE.Vector4(0, -1, 0, 0)] }, uMow: { value: new THREE.Vector4(0, 0, 0, 0) },
    uTint: { value: new THREE.Color(1, 1, 1) }, uAutumn: { value: 0 }, uAutCol: { value: new THREE.Color(0xffbc38) }, uGlow: { value: 0 }, uWet: { value: 0 }, uMask: { value: null }, uNoise: { value: clayNoise() },
  };
}

/** Tileable clay surface: rg = slope, b = height, a = broad mottling. Built once per page. */
let noiseTex = null;
export function clayNoise() {
  if (noiseTex) return noiseTex;
  const N = 256, r = rnd(77), H = new Float32Array(N * N), M = new Float32Array(N * N);
  const layer = (f, amp, out, warp) => {
    const L = new Float32Array(f * f); for (let i = 0; i < L.length; i++) L[i] = r() * 2 - 1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let u = x / N * f, v = y / N * f; if (warp) { u += warp[y * N + x] * f * .03; v += warp[((y + 91) % N) * N + x] * f * .03; }
      const i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const q = (p, s) => L[((s % f + f) % f) * f + ((p % f + f) % f)];
      out[y * N + x] += amp * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b);
    }
  };
  layer(4, .6, M); layer(9, .35, M); layer(19, .15, M);
  layer(6, .9, H, M); layer(13, .6, H, M); layer(27, .34, H, M); layer(55, .15, H, M); layer(90, .06, H);
  const D = new Uint8Array(N * N * 4), b = (v) => Math.max(0, Math.min(255, Math.round(128 + v * 127)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, s = (a, c) => H[((c + N) % N) * N + ((a + N) % N)]; D[i * 4] = b((s(x + 1, y) - s(x - 1, y)) * 3); D[i * 4 + 1] = b((s(x, y + 1) - s(x, y - 1)) * 3); D[i * 4 + 2] = b(H[i] * .6); D[i * 4 + 3] = b(M[i] * 1.1); }
  noiseTex = new THREE.DataTexture(D, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true; return noiseTex;
}

const VPARS = /* glsl */`
uniform float uTime, uWind, uZ, uFront, uCloth, uCut, uOld; uniform vec4 uLane[3]; uniform vec4 uMow;
float h1(vec2 p){ return fract(sin(dot(p, vec2(12.71, 31.17))) * 4375.85); }
vec3 windy(vec3 p, vec3 o, float k){
  float h = max(p.y - o.y, 0.), a = sin(uTime * 1.5 + o.x * .22 + o.z * .31) + .5 * sin(uTime * 3.1 + o.x * .9 - o.z * .4), g = .5 + .5 * sin(uTime * .37 + o.x * .05);
  float d = k * uWind * h * h * (.011 * a + .012 * g); p.x += d; p.z += d * .35; p.y -= abs(d) * .25; return p; }
// plants lie down when something huge rolls over them, then spring back
float duck(vec3 o){ float g = o.z * uZ; return uMow.w * (1. - smoothstep(5.5, 9., abs(o.x - uMow.x))) * (1. - smoothstep(uMow.z, uMow.z + 1., abs(g - uMow.y))); }
float cutAt(vec3 o){ float L = 99., g = o.z * uZ; for (int i = 0; i < 3; i++) { vec4 l = uLane[i]; if (abs(g - l.x) < l.y) L = abs(l.w) > 1.5 || (abs(l.w) > .5 && (o.x - l.z) * l.w < 0.) ? uCut : uOld; } return L * (.85 + .3 * h1(o.xz)); }
`;
const PROJ = /* glsl */`
vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`;
const WORLD = /* glsl */`vec4 worldPosition = wp;`;
const NOISE = /* glsl */`uniform sampler2D uNoise;`;

function patch(mat, uniforms, key, fn) {
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS); fn(s); s.vertexShader = s.vertexShader.replace('#include <worldpos_vertex>', WORLD); };
  mat.customProgramCacheKey = () => 'garden-' + key; return mat;
}

// ---- props: one material for every baked prop ----
const PV = /* glsl */`
vec4 wp = modelMatrix * vec4(transformed, 1.); vec3 o_ = (modelMatrix * vec4(aO, 1.)).xyz;
if (aM.y > .45 && aM.y < .95) wp.y = o_.y + (wp.y - o_.y) * (1. - .94 * texture2D(uMask, vec2((o_.x + 32.) / 64., o_.z * uZ / 40.)).r); // moss, ferns and small flowers duck under food and trails
if (aM.y > 0.) wp.xyz = windy(wp.xyz, o_, aM.y);
if (aM.z < .5) { float q = duck(o_); if (aM.y > 0. && uZ > 0.) q = max(q, (1. - uFront) * smoothstep(5., 10., o_.z) * .8); wp.y = o_.y + (wp.y - o_.y) * (1. - .88 * q); }`;
const TALLF = /* glsl */`
if (vM.z > .5) { float f = (vY - mix(1.2, 3.6, uTall)) / mix(1.4, 3.4, uTall); vec2 q = mod(gl_FragCoord.xy, 4.); float d = fract(dot(floor(q), vec2(.5, .3125)) + floor(q.x * .5) * .25 * mod(q.y, 2.)); if (f > d * .96 + .02) discard; }`;
// the picture itself fades smoothly: multisampling does most of the work and a fine grain the rest
const TALLA = /* glsl */`
if (vM.z > .5) { float f = (vY - mix(1.2, 3.6, uTall)) / mix(1.4, 3.4, uTall), g = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); diffuseColor.a = 1. - smoothstep(0., 1., f) + (g - .5) * .24 * step(0., f) ; if (diffuseColor.a < .06) discard; }`;
export function propMaterial(U, o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, envMapIntensity: .6, alphaToCoverage: !o.transparent, ...o });
  return patch(m, U, 'prop' + (o.side || 0) + (o.transparent ? 't' : ''), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; attribute vec3 aO; uniform sampler2D uMask; varying vec4 vM; varying float vY; varying vec3 vWp;').replace('#include <project_vertex>', PV + PROJ + '\nvM = aM; vY = wp.y; vWp = wp.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vM; varying float vY; varying vec3 vWp; uniform float uTall, uGlow, uWet;' + NOISE)
      .replace('#include <color_fragment>', '#include <color_fragment>' + TALLA)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vM.x, vM.x * .55, uWet);')
      .replace('#include <normal_fragment_maps>', 'vec2 nn_ = texture2D(uNoise, vWp.xz * .21 + vWp.yy * .17).rg - .5; normal = normalize(normal + mat3(viewMatrix) * vec3(nn_.x, nn_.y * .6, nn_.y) * .28 * smoothstep(.12, .6, vM.x));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vM.w * uGlow;');
  });
}
export function propDepth(U) {
  return patch(new THREE.MeshDepthMaterial(), U, 'propd', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; attribute vec3 aO; uniform sampler2D uMask; varying vec4 vM; varying float vY;').replace('#include <project_vertex>', PV + PROJ + '\nvM = aM; vY = wp.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vM; varying float vY; uniform float uTall;').replace('#include <clipping_planes_fragment>', TALLF);
  });
}

// ---- grass ----
// Instances carry aB = (1 for blades only shown when looking at the nest, under-the-cloth, colour jitter). Blades turn their broad side to the light.
const GV = /* glsl */`
vec4 wp = instanceMatrix * vec4(transformed, 1.); vec3 o_ = instanceMatrix[3].xyz; float hh = max(wp.y - o_.y, 0.);
float lim = cutAt(o_); hh = min(hh, lim) * (1. - aB.x * smoothstep(.05, .75, uFront)); hh *= 1. - .92 * texture2D(uMask, vec2((o_.x + 32.) / 64., o_.z * uZ / 40.)).r; hh *= (1. - uCloth * aB.y) * (1. - .85 * duck(o_)); if (uZ > 0.) hh *= mix(1., mix(.3, 1., uFront), smoothstep(6., 11., o_.z)); wp.y = o_.y + hh; wp.xyz = windy(wp.xyz, o_, 1.);`;
export function grassMaterial(U, cheap) {
  const m = cheap ? new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ roughness: .5, envMapIntensity: .35, side: THREE.DoubleSide });
  return patch(m, U, 'grass' + (cheap ? 'l' : ''), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aB; varying vec3 vB; uniform sampler2D uMask;')
      .replace('#include <defaultnormal_vertex>', `mat3 im_ = mat3(instanceMatrix); vec3 nw_ = normalize(im_ * (objectNormal / vec3(dot(im_[0], im_[0]), dot(im_[1], im_[1]), dot(im_[2], im_[2]))));
        vec3 tc_ = cameraPosition - instanceMatrix[3].xyz; if (dot(nw_.xz, tc_.xz) < 0.) nw_ = -nw_; nw_ = normalize(nw_ + vec3(0., .45, 0.)); vec3 transformedNormal = mat3(viewMatrix) * nw_;`)
      .replace('#include <project_vertex>', GV + PROJ + '\nvB = vec3(uv.y, aB.z, uv.x);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; uniform vec3 uTint, uAutCol; uniform float uAutumn;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float l_ = dot(diffuseColor.rgb, vec3(.35, .6, .05)); diffuseColor.rgb = mix(diffuseColor.rgb, uAutCol * (l_ * 2.7), uAutumn * (.35 + .65 * vB.y));
        diffuseColor.rgb *= uTint * mix(.34, 1.12, smoothstep(0., .75, vB.x)) * (1. - .14 * smoothstep(.25, .0, abs(vB.z - .5)));`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  });
}
export function grassDepth(U) { return patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), U, 'grassd', (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aB; uniform sampler2D uMask;').replace('#include <project_vertex>', GV + PROJ); }); }

// ---- ground ----
// aK = (soil mound amount, unused, far amount); hole = the pale rim round the way in
export const GROUNDS = {
  lawn: { a: 0x32985f, b: 0x1d774b, c: 0x4aad60, soil: 0xe57f42, soil2: 0xb14a2c, hole: 0xffbc88, far: 0x1f8450, rough: .72 },
  wood: { a: 0x8a6b3a, b: 0x5a4430, c: 0x4f8c3c, soil: 0xe0a45e, soil2: 0xa3683a, hole: 0xffdc9c, far: 0x4c5a2c, rough: .8 },
  compost: { a: 0x7a4c3a, b: 0x54303a, c: 0x94603f, soil: 0xe07d42, soil2: 0xa8492e, hole: 0xe0a566, far: 0x5a3a34, rough: .78 },
  wall: { a: 0xeedcc0, b: 0x5f9fb4, c: 0xffffff, soil: 0xf2dcc0, soil2: 0xcfae90, hole: 0xffe0c8, far: 0x9aa8a0, rough: .2 },
};
const COLS = {
  lawn: 'vec3 c_ = mix(uCa, uCb, smoothstep(.45, .72, n2_.a)); c_ = mix(c_, uCc, smoothstep(.56, .82, n1_.a) * .55);',
  // moss cushions over a carpet of fallen leaves: one oval leaf a cell, each with its own turn, colour, vein and shadow
  wood: `float ms_ = smoothstep(.45, .56, n2_.a + (n1_.b - .5) * .42 + (texture2D(uNoise, vG * .31).b - .5) * .16);
    vec3 lf_ = mix(uCb, uCa, n1_.b) * .72; float top_ = 0.; vec2 pc_ = vG * 1.15 + (n2_.rg - .5), pi_ = floor(pc_); if (ms_ < .98) for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
      vec2 q_ = pi_ + vec2(i, j), r_ = fract(sin(vec2(dot(q_, vec2(12.7, 31.1)), dot(q_, vec2(26.9, 18.3)))) * 4375.5); float h_ = fract(r_.x * 7.3 + r_.y * 3.1), a_ = r_.y * 6.28; if (h_ < top_) continue;
      vec2 d_ = pc_ - q_ - .15 - r_ * .7, u_ = vec2(d_.x * cos(a_) + d_.y * sin(a_), d_.y * cos(a_) - d_.x * sin(a_)); float w_ = .36 * (1. - u_.x * u_.x * 2.) * (1. + .16 * sin(u_.x * 26. + r_.x * 6.)), e_ = w_ - abs(u_.y) , s_ = smoothstep(-.1, .0, e_) * step(abs(u_.x), .75);
      if (e_ > 0. && abs(u_.x) < .7) { top_ = h_; vec3 lc_ = mix(mix(vec3(.42, .17, .05), vec3(.62, .30, .07), r_.x), vec3(.50, .36, .12), step(.7, r_.y)); lf_ = lc_ * (.62 + .5 * h_) * mix(.72, 1., smoothstep(0., .035, abs(u_.y))) * mix(.7, 1., smoothstep(0., .09, e_)); } else if (s_ > 0. && h_ > top_) lf_ *= 1. - .3 * s_; }
    vec3 mo_ = uCc * (.62 + .85 * texture2D(uNoise, vG * .47).b) * mix(vec3(1.), vec3(1.25, 1.12, .7), smoothstep(.5, .75, n1_.a)); vec3 c_ = mix(lf_, mo_, ms_); c_ *= .82 + .18 * smoothstep(.0, .3, abs(ms_ - .35)); nk_ = mix(.35, 1.15, ms_);`,
  // dark compost beds with a pale gravel path wandering across
  compost: 'float pd_ = abs(vG.y - 20. - sin(vG.x * .11) * 3.) - 2.6 + (n1_.b - .5) * 1.6; float pt_ = 1. - smoothstep(-.35, .35, pd_); vec3 c_ = mix(uCb, uCa, smoothstep(.3, .75, n1_.b)); c_ = mix(c_, uCc, smoothstep(.5, .8, n2_.a) * .7); vec2 pc_ = vG * 1.45 + n2_.rg; vec2 pi_ = floor(pc_); float pb_ = 9., ph_ = 0.; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 q_ = pi_ + vec2(i, j); vec2 r_ = fract(sin(vec2(dot(q_, vec2(12.7, 31.1)), dot(q_, vec2(26.9, 18.3)))) * 4375.5); float d_ = length(pc_ - q_ - .2 - r_ * .6); if (d_ < pb_) { pb_ = d_; ph_ = r_.x; } } vec3 pv_ = mix(vec3(.62, .43, .32), vec3(.45, .37, .42), ph_) * mix(1.1, .42, smoothstep(.22, .62, pb_)); c_ = mix(c_, pv_, pt_); rg_ = mix(1., .75, pt_);',
  wall: `vec2 t_ = vG / 6.5 + vec2(.5, .02), f_ = fract(t_) - .5, w_ = fwidth(t_) * .75 + .003; vec2 e_ = smoothstep(vec2(.476) - w_, vec2(.476) + w_, abs(f_)); float gr_ = max(e_.x, e_.y), ck_ = mod(floor(t_.x) + floor(t_.y), 2.);
    vec3 c_ = mix(uCa, uCb, ck_) * (.94 + .12 * n2_.a); c_ = mix(c_, vec3(.45, .38, .36), gr_ * .8); rg_ = mix(1., 3.2, gr_); nk_ = .1 + gr_ * .3;`,
};
export function groundMaterial(U, soil) {
  const G = GROUNDS[soil], u = { ...U, uCa: { value: new THREE.Color(G.a) }, uCb: { value: new THREE.Color(G.b) }, uCc: { value: new THREE.Color(G.c) }, uS1: { value: new THREE.Color(G.soil) }, uS2: { value: new THREE.Color(G.soil2) }, uSh: { value: new THREE.Color(G.hole) }, uFar: { value: new THREE.Color(G.far) } };
  const m = new THREE.MeshStandardMaterial({ roughness: G.rough, envMapIntensity: soil === 'wall' ? .55 : .3 }), leafy = soil === 'lawn' || soil === 'wood';
  return patch(m, u, 'ground' + soil, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aK; varying vec3 vK; varying vec3 vP; varying vec2 vG;').replace('#include <project_vertex>', 'vec4 wp = vec4(transformed, 1.); wp.y += min(aK.z, 0.) * .13 * uCloth;' + PROJ + '\nvK = aK; vP = wp.xyz; vG = vec2(wp.x, wp.z * uZ);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; varying vec3 vP; varying vec2 vG; uniform vec3 uCa, uCb, uCc, uS1, uS2, uSh, uFar, uTint, uAutCol; uniform float uAutumn, uWet, uTime, uZ;' + HOLE_GLSL + NOISE)
      .replace('#include <color_fragment>', `// the shaft of the nest is cut open: nothing covers it, and a pale crumbly rim runs round it like round every tunnel
        float rim_ = 0.; if (uZ < 0. && vG.y < 3.6 && abs(vG.x) < 2.) { if (vG.y < hole_(vG.x) - .05) discard; float e_ = 9.; for (int i = 0; i < 15; i++) { float x_ = 1.16 - pow(float(i) / 14., 1.4) * 1.16; e_ = min(e_, distance(vec2(abs(vG.x), vG.y), vec2(x_, hole_(x_)))); } rim_ = e_; }
        vec4 n1_ = texture2D(uNoise, vG * .083), n2_ = texture2D(uNoise, vG * .021 + .37); float rg_ = 1., nk_ = .62; ${COLS[soil]}
        c_ *= .8 + .4 * n1_.b; ${leafy ? 'c_ = mix(c_, uAutCol * dot(c_, vec3(.6, .9, .1)) * 1.45, uAutumn * (.3 + .5 * smoothstep(.4, .7, n2_.a)));' : ''}
        c_ = mix(c_, uFar, max(vK.z, 0.) * .85); c_ *= mix(vec3(1.), uTint, ${leafy ? '1.' : '.6'});
        float k_ = smoothstep(.22, .62, vK.x + (n1_.b - .5) * .3 + (n2_.a - .5) * .2); vec3 s_ = mix(uS2, uS1, smoothstep(.25, .8, vK.x + (n1_.b - .5) * .4)); c_ = mix(c_, s_ * (.86 + .28 * n1_.b), k_); if (rim_ > 0.) c_ = mix(c_, uSh * (.8 + .4 * n1_.b), .9 * smoothstep(.62, .2, rim_ + (n1_.b - .5) * .3));
        rg_ = mix(rg_, 1.1, k_); nk_ = mix(nk_, .75, k_); diffuseColor.rgb = c_ * (1. - .22 * uWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = min(1., roughness * rg_ * (1. - .5 * uWet));')
      .replace('#include <normal_fragment_maps>', 'vec2 q_ = (texture2D(uNoise, vG * .083).rg - .5) + (texture2D(uNoise, vG * .031 + .2).rg - .5) * 1.1; normal = normalize(normal - mat3(viewMatrix) * vec3(q_.x, 0., q_.y * uZ) * nk_);');
  });
}

/** A simple studio of coloured cards: this is what gives the clay its soft window highlights. */
export function makeEnvironment(renderer, map) {
  const sc = new THREE.Scene(), indoor = map.id === 'house', card = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(indoor ? 0xffe2b8 : 0xbfe9f5) }, b: { value: new THREE.Color(indoor ? 0xb98a68 : 0x4b9f68) } }, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; uniform vec3 a, b; void main(){ float h = normalize(p).y; gl_FragColor = vec4(mix(b * .55, a * .8, smoothstep(-.25, .35, h)), 1.); }' }));
  sc.add(sky); card(0xfff3dc, 11, -9, 14, 11, 9, 7); card(0xffe9d0, 3, 2, 18, 2, 16, 8); card(0xcfe6ff, 3.2, 17, 7, 6, 4, 12); card(0xfff0e0, 1.6, -16, 3, 8, 3, 9);
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(sc, .025, .1, 100); p.dispose(); sc.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); return rt;
}

/** Woven cloth pictures drawn with canvas: gingham for the picnic, broad stripes for the kitchen rug. */
export function clothTexture(kind) {
  const c = document.createElement('canvas'), S = 256; c.width = c.height = S; const x = c.getContext('2d'), r = rnd(5);
  if (kind === 'gingham') {
    x.fillStyle = '#fffaf2'; x.fillRect(0, 0, S, S); x.fillStyle = 'rgba(88,205,240,.72)'; x.fillRect(0, 0, S / 2, S); x.fillRect(0, 0, S, S / 2); x.fillStyle = '#2f9ddb'; x.fillRect(0, 0, S / 2, S / 2);
  } else {
    const B = [['#1f6f86', 74], ['#fbeacb', 20], ['#e8674a', 26], ['#fbeacb', 20], ['#1f6f86', 74], ['#fbeacb', 12], ['#f2b13c', 18], ['#fbeacb', 12]]; let y = 0; for (const [k, h] of B) { x.fillStyle = k; x.fillRect(0, y, S, h + 1); y += h; }
  }
  for (let i = 0; i < S; i += 4) { x.fillStyle = `rgba(255,255,255,${.03 + r() * .06})`; x.fillRect(i, 0, 2, S); x.fillStyle = `rgba(40,20,60,${.02 + r() * .05})`; x.fillRect(0, i, S, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
