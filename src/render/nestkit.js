// Small helpers shared by soil.js and rooms.js: colours for shaders, a tiling noise texture, instanced pools, toy shapes.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _c = new THREE.Color();
/** GLSL literal for an sRGB hex colour in linear light. */
export const lin = (hex) => { _c.setHex(hex); return `vec3(${_c.r.toFixed(4)},${_c.g.toFixed(4)},${_c.b.toFixed(4)})`; };
export const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Tiling clay noise: rg = slope, b = bumps, a = slow blotches. */
let noiseTex = null, noiseUse = 0;
export function getNoise() {
  noiseUse++; if (noiseTex) return noiseTex;
  const N = 256, H = new Float32Array(N * N), L = new Float32Array(N * N);
  const layer = (out, P, amp, seed, ridge) => {
    const g = new Float32Array(P * P); for (let i = 0; i < g.length; i++) g[i] = hash(i + 1, seed);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * P, v = y / N * P, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
      const q = (ii, jj) => g[(jj % P) * P + (ii % P)];
      let n = (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t;
      if (ridge) n = 1 - Math.abs(n * 2 - 1);
      out[y * N + x] += (n - .5) * amp;
    }
  };
  [[8, .5, 1], [16, .42, 2], [32, .3, 3], [64, .16, 4], [128, .07, 5]].forEach(([p, a, s]) => layer(H, p, a, s, s === 2));
  [[4, .7, 11], [8, .35, 12], [16, .16, 13]].forEach(([p, a, s]) => layer(L, p, a, s));
  const d = new Uint8Array(N * N * 4), at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4;
    d[k] = clamp((at(x - 1, y) - at(x + 1, y)) * 2.4 + .5) * 255; d[k + 1] = clamp((at(x, y - 1) - at(x, y + 1)) * 2.4 + .5) * 255;
    d[k + 2] = clamp(at(x, y) * .9 + .5) * 255; d[k + 3] = clamp(L[y * N + x] * 1.1 + .5) * 255;
  }
  noiseTex = new THREE.DataTexture(d, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true; return noiseTex;
}
export function freeNoise() { if (--noiseUse <= 0 && noiseTex) { noiseTex.dispose(); noiseTex = null; noiseUse = 0; } }

/** Instanced mesh that is refilled with begin / put / end. No allocation while running. */
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
export class Pool {
  constructor(scene, geo, mat, max, o = {}) {
    const m = (this.mesh = new THREE.InstancedMesh(geo, mat, max)); this.max = max; this.n = 0; m.count = 0; m.visible = false; m.frustumCulled = false;
    m.castShadow = !!o.cast; m.receiveShadow = o.receive !== false; if (o.order) m.renderOrder = o.order; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (o.color) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    scene.add(m);
  }
  begin() { this.n = 0; }
  put(x, y, z, sx = 1, sy = sx, sz = sx, rz = 0, ry = 0, rx = 0, color) {
    if (this.n >= this.max) return -1; const i = this.n++;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'ZYX')), S.set(sx, sy, sz)); M.toArray(this.mesh.instanceMatrix.array, i * 16);
    if (color !== undefined && this.mesh.instanceColor) { if (color.isColor) _c.copy(color); else _c.setHex(color); _c.toArray(this.mesh.instanceColor.array, i * 3); }
    return i;
  }
  end() {
    const m = this.mesh; if (!this.n && !m.count) return; m.count = this.n; m.visible = this.n > 0; if (!this.n) return;
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, this.n * 3); m.instanceColor.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); }
}

/** Paint a geometry with one colour, or colour by position: fn(x,y,z) -> hex or THREE.Color. */
export function tint(geo, c) {
  const p = geo.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = typeof c === 'function' ? c(p.getX(i), p.getY(i), p.getZ(i)) : c; if (v.isColor) v.toArray(a, i * 3); else _c.setHex(v).toArray(a, i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
export function merge(list) { const g = mergeGeometries(list.map((q) => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); if (n !== q) q.dispose(); return n; })); return mergeVertices(g, 1e-4); }
/** Everything modelled while this is below 1 gets fewer triangles: used for the far away and shadow twins. */
let DET = 1; export const setDet = (k) => { DET = k; }; export const few = (n, lo) => (DET === 1 ? n : Math.max(Math.min(n, lo), Math.round(n * DET)));
/** A ball pushed in and out by smooth noise: pebbles, clods, crumbs. */
export function lump(r, detail, amt, seed, freq = 1.7) {
  if (DET < .7) detail = Math.max(0, detail - 1);
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = freq;
    const n = Math.sin(x * f * 1.9 + seed) * Math.cos(y * f * 1.7 + seed * 2.1) + Math.sin(z * f * 2.3 + seed * 1.3 + x * f) * .7, k = r * (1 + n * amt); p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals(); return g;
}
export const ball = (r, x = 0, y = 0, z = 0, w = 12, h = 9, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, few(w, 5), few(h, 3)).scale(sx, sy, sz).translate(x, y, z);
/** Tapering tube through points [x,y,z,r]. */
export function tube(pts, sides = 7, cap = true) {
  const pos = [], idx = [], a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), k = new THREE.Vector3(0, 0, 1);
  const n0 = pts.length;
  pts.forEach((p, i) => {
    a.fromArray(pts[Math.max(0, i - 1)]); b.fromArray(pts[Math.min(n0 - 1, i + 1)]); t.subVectors(b, a).normalize(); n.crossVectors(k, t).normalize(); const w = new THREE.Vector3().crossVectors(t, n);
    for (let s = 0; s < sides; s++) { const q = s / sides * 6.2832, c = Math.cos(q) * p[3], d = Math.sin(q) * p[3]; pos.push(p[0] + n.x * c + w.x * d, p[1] + n.y * c + w.y * d, p[2] + n.z * c + w.z * d); }
    if (i) for (let s = 0; s < sides; s++) { const A = (i - 1) * sides + s, B = (i - 1) * sides + (s + 1) % sides; idx.push(A, B, A + sides, B, B + sides, A + sides); }
  });
  if (cap) for (const [i, f] of [[0, 1], [n0 - 1, 0]]) { const c = pos.length / 3; pos.push(pts[i][0], pts[i][1], pts[i][2]); for (let s = 0; s < sides; s++) { const A = i * sides + s, B = i * sides + (s + 1) % sides; f ? idx.push(c, B, A) : idx.push(c, A, B); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Vertex coloured clay with an optional inner glow and pale fuzzy rim. Each call is one shader program at most. */
export function toy(o = {}) {
  const { glow = 0, rim = 0, rimColor = 0xffffff, wriggle = false, grain = 0, ...r } = o;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: 0, envMapIntensity: .55, ...r });
  m.userData.glow = { value: glow }; m.userData.time = { value: 0 };
  m.customProgramCacheKey = () => `toy${rim ? 1 : 0}${wriggle ? 1 : 0}${grain}`; const rc = new THREE.Color(rimColor), ru = { value: rim };
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = m.userData.glow; s.uniforms.uTime = m.userData.time; s.uniforms.uRim = ru; s.uniforms.uRimC = { value: rc };
    if (wriggle) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph = instanceMatrix[3].x*7.3+instanceMatrix[3].y*3.1; float w = sin(uTime*3.2+ph+position.x*5.); transformed.y += w*.035*(1.+abs(position.x)*2.); transformed.x *= 1.+.05*sin(uTime*3.2+ph); }`);
    if (grain) {   // clay bumps laid on by world position
      s.uniforms.tN = { value: noiseTex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 q = vec4(transformed,1.); #ifdef USE_INSTANCING
        q = instanceMatrix*q; #endif
        vW = (modelMatrix*q).xyz; }`.replace(/(#\w+[^\n]*?)(?=\n)/g, '\n$1').replace('#endif', '\n#endif'));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D tN;').replace('#include <color_fragment>', `#include <color_fragment>
        vec4 gn = texture2D(tN, vec2(vW.x+vW.z*.8, vW.y*.45-vW.z*.3)*.22); diffuseColor.rgb *= .72+.56*gn.b;`)
        .replace('#include <normal_fragment_maps>', `normal = normalize(normal + (viewMatrix*vec4((gn.rg-.5)*${(grain * 2).toFixed(2)},0.,0.)).xyz);`);
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow,uRim; uniform vec3 uRimC;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb*uGlow; ${rim ? 'float fr=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.2)*uRim; totalEmissiveRadiance += uRimC*fr;' : ''}`);
  };
  return m;
}
