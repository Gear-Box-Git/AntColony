// The ending: the last warm evening, where each princess lands, what the new queen remembers, and the winter after.
// Stands alone: its own scenes, camera and lights, drawn instead of the garden. Words and buttons are in ui/flightui.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, RIG, antMaterial, blinkAt, buildAntGeometry, hatGeometry, makeAnt, newPose, uTime as antTime, wingGeometry } from './antmodel.js';
import { MAPS } from '../sim/maps.js';
import { LEVELS } from '../sim/sim.js';
import { DAYS } from '../sim/constants.js';
import { FlightUI, PLACES, countWinter, offerSkills, yearStory, whyLost } from '../ui/flightui.js';

const { lerp, clamp, smoothstep: smooth } = THREE.MathUtils, V3 = THREE.Vector3, TAU = Math.PI * 2;
const ease = (t) => t * t * (3 - 2 * t);
const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const tmpC = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new V3(), P = new V3(), W = new V3();

// ---------------------------------------------------------------- shapes
/** Give a geometry one colour (or a colour per vertex) so many parts can share one draw call. */
function paint(g, color) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3), p = g.attributes.position;
  if (typeof color !== 'function') tmpC.set(color);
  for (let i = 0; i < n; i++) { if (typeof color === 'function') color(p.getX(i), p.getY(i), p.getZ(i), tmpC); a[i * 3] = tmpC.r; a[i * 3 + 1] = tmpC.g; a[i * 3 + 2] = tmpC.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g;
}
function merge(list) { const g = mergeGeometries(list); for (const q of list) q.dispose(); g.computeBoundingSphere(); return g; }
const ball = (r, x, y, z, c, sx = 1, sy = 1, sz = 1, w = 24, h = 16) => paint(new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z), c);
const tube = (pts, r, c, n = 10, k = 7) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), n, r, k), c);
const box = (w, h, d, x, y, z, c) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
function rod(a, b, r, c, k = 8) {
  const d = new V3().subVectors(b, a), g = new THREE.CylinderGeometry(r, r, d.length(), k, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return paint(g, c);
}

const time = { value: 0 };
/** Add a few lines to a standard material's vertex shader. */
function hook(mat, key, head, body) {
  mat.onBeforeCompile = (s) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\n' + head).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + body); };
  mat.customProgramCacheKey = () => key; return mat;
}
const clayMat = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, envMapIntensity: .6, ...o });

function bladeGeo() {
  const n = 7, pos = [], nor = [], idx = [], col = [];
  for (let i = 0; i <= n; i++) for (let j = -1; j <= 1; j++) {
    const t = i / n, w = .085 * Math.pow(1 - t, .75) * (1 + .5 * Math.sin(t * 3)); pos.push(t * t * .32 + j * w, t, j ? 0 : -.025); nor.push(j * .55, .25, .85); const k = .28 + .72 * Math.pow(t, .85); col.push(k * .86, k, k * .98);
    if (i < n && j < 1) { const q = i * 3 + j + 1; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
const grassMat = () => hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide, envMapIntensity: .5 }), 'fl-grass', '', `
  { float p = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .5; transformed.x += position.y * position.y * .07 * (sin(uTime * 1.3 + p) + .5 * sin(uTime * 2.9 + p * 2.)); }`);
function grass(list, colors, seed) {
  const m = new THREE.InstancedMesh(bladeGeo(), grassMat(), list.length), r = rnd(seed); m.frustumCulled = false; m.receiveShadow = true;
  list.forEach((b, i) => { E.set((r() - .5) * .2, b.a ?? (r() * 1.6 - .8 + (r() < .5 ? Math.PI : 0)), (r() - .5) * .3); M.compose(P.set(b.x, b.y || 0, b.z), Q.setFromEuler(E), S.set(b.w || 2.4, b.h, 1.6)); m.setMatrixAt(i, M); m.setColorAt(i, tmpC.set(colors[Math.floor(r() * colors.length)]).multiplyScalar(b.k || 1)); });
  return m;
}
/** A daisy facing +z, standing at the origin. */
function daisy(R, stem, tint, lean, n = 15) {
  const L = [tube([[0, 0, -.2], [lean * .3, stem * .5, -.12], [0, stem, 0]], .09, 0x2c7a52, 10, 7)];
  for (let i = 0; i < n; i++) {                                 // soft folded petals with a blunt tip, every other one a little behind
    const g = new THREE.PlaneGeometry(2, 1, 6, 9).translate(0, .5, 0), p = g.attributes.position, long = 1 - (i % 3) * .035;
    for (let k = 0; k < p.count; k++) { const u = p.getX(k), t = p.getY(k), w = .2 * Math.pow(Math.sin(Math.PI * (.13 + t * .7)), .8) * (t > .99 ? .62 : 1), y = (.16 + t * .84 * (1 - u * u * .06 * t)) * long; p.setXYZ(k, u * w, y, y * y * .15 - Math.abs(u) * .035 + Math.cos(u * 6) * .008 - (i % 2) * .035); }
    g.computeVertexNormals(); L.push(paint(g.rotateZ(i / n * TAU + .1).scale(R, R, R).rotateX(-.22).translate(0, stem, .05), (x, y, z, c) => { const d = Math.hypot(x, y - stem) / R; c.set(tint[0]).lerp(W2.set(tint[1]), smooth(d, .2, .8)); }));
  }
  const g = new THREE.SphereGeometry(.31 * R, 40, 26), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { W.fromBufferAttribute(p, k); const b = 1 + .035 * (Math.sin(W.x * 34 / R) * Math.sin(W.y * 34 / R) + Math.sin(W.z * 30 / R)); p.setXYZ(k, W.x * b, W.y * b, W.z * b * .62); } g.computeVertexNormals();
  L.push(paint(g.rotateX(-.22).translate(0, stem, .16 * R), 0xf09a12)); return merge(L);
}
const W2 = new THREE.Color();

// ---------------------------------------------------------------- the four places, as seen from home
function oakGeo(snow) {
  const L = [rod(new V3(0, 0, 0), new V3(0, 5, 0), .95, 0x3a2438, 12), rod(new V3(0, 3, 0), new V3(-2.6, 6, 0), .4, 0x3a2438), rod(new V3(0, 3, 0), new V3(2.6, 6, 0), .4, 0x3a2438)];
  for (const [x, y, z, r] of [[-3.6, 6.2, 0, 2.1], [-1.5, 5.4, 1, 2.9], [2, 5.7, .8, 2.9], [3.7, 6.4, -.4, 2.3], [.9, 8.1, -.2, 2.9], [-1.4, 8.4, -.8, 2.4], [-1.6, 10.6, -.4, 1.7], [0, 3.9, .6, 1.9]])
    L.push(ball(r, x, y, z, (px, py, pz, c) => { c.set(0x0f3f38).lerp(W2.set(0x2f7a50), smooth(py, y - r * .8, y + r)); if (snow && py > y + r * .42) c.set(0xdfe8ff); }, 1, 1, 1, 30, 22));
  return merge(L);
}
function houseGeo(snow) {
  const L = [box(9, 6.2, 6, 0, 3.1, 0, 0xd18f7c), box(9.3, .5, 6.2, 0, .25, 0, 0x8f5a62)], roof = new THREE.Shape(); roof.moveTo(-5.2, 0); roof.lineTo(-4.4, 3.5); roof.lineTo(4.4, 3.5); roof.lineTo(5.2, 0); roof.closePath();
  L.push(paint(new THREE.ExtrudeGeometry(roof, { depth: 6.4, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 2 }).translate(0, 6.2, -3.2), snow ? 0xdfe8ff : 0x9a1f47), box(1.1, 3, 1.1, 1.6, 9.9, 0, 0x9a1f47), box(1.35, .3, 1.35, 1.6, 11.3, 0, snow ? 0xdfe8ff : 0x7c1838));
  for (const x of [-2.75, 0, 2.75]) for (const [w, h, X, Y] of [[1.75, .16, 0, .88], [1.9, .2, 0, -.9], [.14, 1.7, -.8, 0], [.14, 1.7, .8, 0]]) L.push(box(w, h, .2, x + X, 4.1 + Y, 3.06, 0xb87468));
  return merge(L);
}
const windowsGeo = () => merge([-2.75, 0, 2.75].map((x) => box(1.46, 1.6, .1, x, 4.1, 3.05, 0xffffff)));
function greenhouseGeo() {
  const L = [], c = 0xe6b9cf, R = 3.5, n = 8, len = 11.4, at = (a) => [Math.cos(a) * R, Math.max(0, Math.sin(a)) * R + 1];
  for (let i = 0; i < n; i++) {                                 // hoops
    const x = -len / 2 + len * i / (n - 1), pts = [[x, 0, R]]; for (let k = 0; k <= 12; k++) { const [z, y] = at(k / 12 * Math.PI); pts.push([x, y, z]); } pts.push([x, 0, -R]); L.push(tube(pts, .1, c, 34, 7));
  }
  for (const a of [0, .24, .5, .76, 1]) { const [z, y] = at(a * Math.PI); L.push(rod(new V3(-len / 2, y, z), new V3(len / 2, y, z), .085, c)); } L.push(rod(new V3(-len / 2, .1, R), new V3(len / 2, .1, R), .12, c));
  return merge(L);
}
const glassGeo = () => new THREE.CylinderGeometry(3.44, 3.44, 11.3, 28, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(0).translate(0, 1, 0);
function lawnGeo() {                                             // a small sunny rise with a picnic parasol and a fence
  const L = [ball(1, 0, 0, 0, (x, y, z, c) => c.set(0x1d6a52).lerp(W2.set(0x55b06a), smooth(y, .1, 1.6)), 6.4, 1.7, 3.4, 40, 24)];
  for (let i = 0; i < 9; i++) { const x = -5.4 + i * 1.35, y = Math.sqrt(Math.max(0, 1 - (x / 6.4) ** 2)) * 1.5 - .15; if (i !== 4) L.push(box(.42, 1.5, .16, x, y + .7, -.6, 0xf6d3c4), paint(new THREE.ConeGeometry(.3, .34, 4).rotateY(Math.PI / 4).scale(1, 1, .4).translate(x, y + 1.6, -.6), 0xf6d3c4)); }
  L.push(rod(new V3(.1, 1.4, .8), new V3(.5, 5.4, .8), .09, 0xfff0dc));
  for (let i = 0; i < 10; i++) L.push(paint(new THREE.SphereGeometry(2.5, 5, 10, i / 10 * TAU, TAU / 10, 0, Math.PI / 2).scale(1, .62, 1).rotateZ(-.1).translate(.42, 4.2, .8), i % 2 ? 0xfff0e0 : 0xe8395c));
  L.push(ball(.15, .56, 5.86, .8, 0xffcf1f), box(2.6, .1, 1.5, -1.6, 1.75, 1.6, 0xe8395c), box(.9, .12, 1.52, -1.6, 1.76, 1.6, 0xfff0e0)); return merge(L);
}

// ---------------------------------------------------------------- sky
const SKY = `
  vec3 skyAt(float h) { vec3 a = vec3(.957,.655,.424), b = vec3(.878,.557,.463), c = vec3(.722,.478,.557), d = vec3(.545,.408,.620), e = vec3(.33,.25,.52);
    vec3 s = mix(a, b, smoothstep(.02, .13, h)); s = mix(s, c, smoothstep(.1, .24, h)); s = mix(s, d, smoothstep(.2, .37, h)); return mix(s, e, smoothstep(.4, .85, h)); }
  vec3 nightAt(float h) { vec3 s = mix(vec3(.36,.36,.68), vec3(.17,.16,.42), smoothstep(-.02, .2, h)); return mix(s, vec3(.07,.06,.22), smoothstep(.15, .6, h)); }`;
const flat = (vs, fs, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs + '', toneMapped: false, ...o });
const DIRV = 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const sky = (night) => new THREE.Mesh(new THREE.SphereGeometry(210, 32, 24), flat(DIRV, `varying vec3 vW; uniform vec3 uSun; ${SKY}
  void main(){ vec3 d = normalize(vW - cameraPosition); vec3 c = ${night ? 'nightAt' : 'skyAt'}(d.y); float g = max(0., dot(d, normalize(uSun))); c += ${night ? 'vec3(.3,.34,.55) * pow(g, 60.) * .5' : 'vec3(1.,.62,.3) * (pow(g, 26.) * .22 + pow(g, 260.) * .22)'};
  gl_FragColor = vec4(c, 1.); }`, { side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: new V3(0, .1, -1) } } }));
/** Puffy see-through clouds. Drawn solid but tinted with the sky behind them, so there is no blending to sort. */
function clouds() {
  const L = [], r = rnd(5);
  for (const [x, y, s] of CLOUDS) for (let i = 0; i < 9; i++) { const u = i / 8 * 2 - 1, R = (1.5 + (1 - u * u) * 2.1 * (.75 + r() * .4)) * s; const g = new THREE.SphereGeometry(R, 22, 16).scale(1.25, .8, .8).translate(x + u * 8.6 * s, y + (r() - .3) * .9 * s, -r() * 2); g.deleteAttribute('uv'); L.push(g); }
  return new THREE.Mesh(merge(L), flat(DIRV, `varying vec3 vW; varying vec3 vN; ${SKY}
    void main(){ vec3 d = normalize(vW - cameraPosition); float f = 1. - abs(dot(vN, d)); vec3 o = mix(vec3(.93,.49,.36), vec3(1.,.66,.42), smoothstep(-.4,.9,vN.y)); gl_FragColor = vec4(mix(skyAt(d.y), o, .5 + .3 * f * f), 1.); }`));
}
const CLOUDS = [[-33, 37, 1.02], [-15, 44, .72], [34, 39.5, 1.25]];
function sprite(color, size) {                                   // soft round glow
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), flat('varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', 'varying vec2 u; uniform vec3 c; uniform float a; void main(){ float d = 1. - length(u); if(d<0.) discard; gl_FragColor = vec4(c, a * d * d); }', { transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(color) }, a: { value: .5 } } }));
}
/** A tiny made-up room of soft lamps gives every glossy thing its highlights. */
function makeEnv(renderer, top, low, lamps) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(20, 24, 16), a = new THREE.Color(top), b = new THREE.Color(low); paint(g, 0);
  const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { tmpC.copy(b).lerp(a, smooth(p.getY(i), -8, 12)); tmpC.toArray(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, col, k] of lamps) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, .03); pm.dispose(); s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); return rt;
}
function wipe(scene) { scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.shadow) o.shadow.dispose(); }); scene.clear(); }

/** A princess is ready to start a nest: her tail is longer and fuller than a worker's. */
function royal(g) { const p = g.attributes.position, k = g.attributes.aK, [wx, wy] = RIG.worker.waist; for (let i = 0; i < p.count; i++) if (k.getY(i) === 1) p.setXYZ(i, wx + (p.getX(i) - wx) * 1.42, wy + (p.getY(i) - wy) * 1.1, p.getZ(i) * 1.1); return g; }
/** Many ants drawn with the shared ant model: one draw call each for bodies, crowns and wings. `mid` puts the origin at her waist. */
class Troop {
  constructor(scene, cap, { crown = false, wings = false, hats = false, mid = 0, detail = 'high' } = {}) {
    const m = (this.mat = antMaterial(RIG.worker)), add = (g, mat, sh = true) => { const b = new Batch(g, mat, cap, { shadow: sh }); scene.add(b.mesh); return b; }; this.mid = mid; this.pose = newPose();
    const bg = buildAntGeometry('worker', detail); if (wings) royal(bg); this.body = add(bg, m); this.parts = [this.body]; if (crown) this.parts.push((this.crown = add(hatGeometry('crown', detail), m)));
    if (wings) { this.wmat = antMaterial(RIG.worker, { wings: true }); this.wing = add(wingGeometry().scale(1.22, 1, 1.22), this.wmat, false); this.wing.mesh.renderOrder = 5; this.parts.push(this.wing); }
    this.hats = hats ? ['nurse', 'digger', 'forager', 'guard'].map((h) => { const b = add(hatGeometry(h, detail), m); this.parts.push(b); return b; }) : null;
  }
  begin() { for (const p of this.parts) p.begin(); }
  /** One ant. yaw 0 looks along +x. o: {fly, blink, perk, walk, seed, hat, jaw, nod} */
  add(p, yaw, pitch, roll, s, o) {
    const q = this.pose; E.set(roll, yaw, pitch, 'YZX'); Q.setFromEuler(E); W3.set(0, -this.mid * s, 0).applyQuaternion(Q).add(p); M.compose(W3, Q, S.set(s, s, s)); for (let i = 0; i < 16; i++) q.e[i] = M.elements[i];
    q.a[0] = o.walk ? time.value * 14 % TAU : 0; q.a[1] = o.walk || 0; q.a[2] = o.seed || 0; q.a[3] = o.perk || 0; q.b[0] = o.jaw || 0; q.b[1] = o.look || 0; q.b[2] = o.nod || 0; q.b[3] = o.blink ?? blinkAt(time.value, q.a[2]); q.d[3] = o.fly || 0;
    this.body.add(q); if (this.crown) this.crown.add(q); if (this.wing) this.wing.add(q); if (this.hats && o.hat >= 0) this.hats[o.hat].add(q);
  }
  end() { for (const p of this.parts) p.end(); }
  dispose() { for (const p of this.parts) p.dispose(); this.mat.dispose(); this.mat.userData.depth.dispose(); if (this.wmat) { this.wmat.dispose(); this.wmat.userData.depth.dispose(); } }
}
const W3 = new V3(), LONG = 1.25;

// Where they hover, as (x, y) on the screen (-1..1) and length as a share of the screen height. First ones get the best places.
const WIDE = [[-.2, .11, .45], [.375, .29, .31], [-.42, .33, .26], [.71, .0, .25], [-.62, -.03, .22], [.1, .4, .175], [-.79, .22, .15], [.56, .42, .125], [-.11, .47, .11], [-.8, .55, .12], [.87, .37, .14], [.29, .62, .15]];
const TALL = [[-.08, .32, .155], [.5, .5, .1], [-.5, .5, .095], [.62, .25, .085], [-.66, .27, .08], [.02, .62, .07], [-.72, .64, .055], [.72, .64, .055], [-.1, .49, .05], [.4, .68, .05], [-.36, .7, .05], [.78, .4, .05]];
const LOOK = {
  wide: { fov: 30, hz: -.31, slots: WIDE, d: 62, sun: [.02, .02, .235], marks: { oak: [-.69, 1], lawn: [-.265, .72], greenhouse: [.2, .84], house: [.68, 1] }, daisies: [[-.79, -.42, .82], [-.6, -.3, 1.02], [.9, -.33, .88]] },
  tall: { fov: 40, hz: .0, slots: TALL, d: 62, sun: [.02, .2, .13], marks: { oak: [-.7, .74], lawn: [-.2, .44], greenhouse: [.26, .46], house: [.76, .74] }, daisies: [[-.98, -.19, .55], [-.72, -.17, .6], [.95, -.2, .6]] },
};

// ---------------------------------------------------------------- the last warm evening
class Dusk {
  constructor(renderer, n, quality) {
    const s = (this.scene = new THREE.Scene()), hi = quality !== 'low'; this.n = n; this.env = makeEnv(renderer, 0xb58fc0, 0x5a3550, [[-7, 11, 9, 7, 5, 0xfff0e6, 9], [9, 8, 8, 4, 4, 0xffd9c9, 4], [0, 3, -16, 16, 6, 0xffa050, 3]]);
    s.environment = this.env.texture; s.fog = new THREE.Fog(0x8f5f7c, 60, 220);
    s.add(new THREE.HemisphereLight(0xe0b8e0, 0x4a3a5c, 1.15)); const key = new THREE.DirectionalLight(0xffeae0, 2.3); key.position.set(-9, 17, 17); s.add(key);
    const rim = new THREE.DirectionalLight(0xff9a50, 1.5); rim.position.set(4, 7, -20); s.add(rim);
    if (hi) { key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const c = key.shadow.camera; c.left = -13; c.right = 13; c.top = 11; c.bottom = -9; c.far = 60; key.shadow.normalBias = .04; key.shadow.radius = 4; }
    this.sky = sky(false); s.add(this.sky); this.sun = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: 0xfffdc4, toneMapped: false, fog: false })); s.add(this.sun); this.clouds = clouds(); s.add(this.clouds);
    // hills
    const r = rnd(11), L = []; for (let i = 0; i < 34; i++) { const R = 6 + r() * 5, x = -92 + i * 5.6 + r() * 2; L.push(ball(1, x, -1.5, -84 - (i % 3) * 5, (px, py, pz, c) => c.set(0x1c0c3c).lerp(W2.set(0x3c2680), smooth(py, 1, 9)), R * 1.25, R * (.7 + r() * .42), R, 24, 16)); }
    s.add(new THREE.Mesh(merge(L), clayMat({ roughness: .9, fog: false, envMapIntensity: .35 })));
    // ground, dark and mossy up close, dusty and warm further off
    const g = new THREE.PlaneGeometry(260, 130, 90, 60).rotateX(-Math.PI / 2).translate(0, 0, -45); paint(g, 0); this.ground = new THREE.Mesh(paint(g, (x, y, z, c) => { const k = Math.sin(x * .9 + z * .3) * Math.sin(z * .7 - x * .2); c.set(0x1c4a48).lerp(W2.set(0x7a5a62), smooth(-z, 2, 26)).multiplyScalar(.92 + k * .1); }), clayMat({ roughness: .95 })); this.ground.receiveShadow = true; s.add(this.ground);
    // landmarks
    this.marks = {}; const land = (id, ...ms) => { const o = new THREE.Group(); o.add(...ms); s.add(o); this.marks[id] = o; };
    const far = () => clayMat({ roughness: .75, envMapIntensity: .5 });
    land('oak', new THREE.Mesh(oakGeo(), far())); land('lawn', new THREE.Mesh(lawnGeo(), far()));
    land('house', new THREE.Mesh(houseGeo(), far()), new THREE.Mesh(windowsGeo(), new THREE.MeshBasicMaterial({ color: 0xfff25a, toneMapped: false })));
    const glass = new THREE.Mesh(glassGeo(), new THREE.MeshStandardMaterial({ color: 0x6fd6d2, transparent: true, opacity: .5, roughness: .12, emissive: 0x2f8f96, emissiveIntensity: .5, side: THREE.DoubleSide, depthWrite: false })); land('greenhouse', new THREE.Mesh(greenhouseGeo(), far()), glass);
    this.perch = { oak: [0, 11.3, 1.6, 2.6], lawn: [.4, 6.3, 1, 2], house: [-1, 10.2, 1, 3], greenhouse: [0, 4.9, .4, 4.4] };
    // the mound with its open door
    const mg = new THREE.PlaneGeometry(11, 11, 54, 54).rotateX(-Math.PI / 2), mp = mg.attributes.position;
    for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), z = mp.getZ(i); mp.setY(i, moundH(x, z) - .04 + Math.sin(x * 9) * Math.sin(z * 8) * .02); } mg.computeVertexNormals();
    this.mound = new THREE.Mesh(paint(mg, (x, y, z, c) => { const d = Math.hypot(x, z); c.set(d < .82 ? 0x2a0f1e : d < 1.15 ? 0xf39a5c : 0xc95a3e).lerp(W2.set(0x3a4a48), smooth(d, 2.9, 4.3)); if (d >= 1.15) c.multiplyScalar(.9 + .16 * Math.sin(x * 7 + z * 3) * Math.sin(z * 6)); }), clayMat({ roughness: .8 })); this.mound.receiveShadow = true; s.add(this.mound);
    // grass: a sparse meadow, and a near row that rises into view when the camera pulls back
    const back = [], front = [], q = rnd(77), N = hi ? 1 : .6;
    for (let i = 0; i < 430 * N; i++) { const z = 1.5 - Math.pow(q(), 1.25) * 25, x = (q() - .5) * (34 + -z * 1.7), d = Math.hypot(x, z); if (d < 4.6 || (z > -9 && Math.abs(x) < 3)) continue; back.push({ x, z, h: 1.5 + q() * 1.7, k: .75 + smooth(-z, 0, -16) * .4 }); }
    for (let i = 0; i < 270 * N; i++) { const z = 2.8 + q() * 6.8, x = (q() - .5) * 21; front.push({ x, z, h: (1.35 + q() * 1.35) * (1 - (z - 2.8) * .035), k: .8 + (z - 2.8) * .09, w: 2.6 }); }
    s.add(grass(back, [0x1f7a68, 0x23665e, 0x2f8a6c, 0x1b5a5a, 0x277a72], 3)); this.front = grass(front, [0x35b083, 0x2a8f74, 0x4cc88c, 0x23786c, 0x2d9c86], 9); s.add(this.front);
    this.near = grass([-6.6, -5.4, -4.6, 4.2, 5.3, 6.4, -3.9, 3.7, -7.2, 7.2].map((x, i) => ({ x, z: 3.6 + (i % 3) * .8, h: 2.1 + (i % 4) * .5, k: 1.15 })), [0x35b083, 0x2a8f74, 0x4cc88c], 21); s.add(this.near);
    // daisies
    this.dm = clayMat({ roughness: .5, side: THREE.DoubleSide, emissive: 0xffe6e6, emissiveIntensity: .17 }); this.flowers = [['#ffc4d0', '#ffeae8', .3], ['#ffd3da', '#ffffff', -.2], ['#f7a4dc', '#ffd2f3', .2]].map(([a, b, l]) => { const m = new THREE.Mesh(daisy(1, 3, [a, b], l), this.dm); m.castShadow = true; s.add(m); return m; });
    this.wild = new THREE.Mesh(merge([[-3.9, -2.2, 2.7, .95], [4.3, -1.6, 3.2, 1.1], [5.6, .5, 2.1, .8], [-5.5, .4, 2, .85]].map(([x, z, h, R], i) => daisy(R, h, i % 2 ? ['#ffb9e6', '#ffdcf6'] : ['#ffd3da', '#fffdf8'], .2).rotateY(-x * .06).translate(x, 0, z))), this.dm); this.wild.castShadow = true; s.add(this.wild);
    // the workers who came to wave
    this.crowd = []; const wq = rnd(31); for (let i = 0; i < 13; i++) { const a = -.35 + i / 12 * (Math.PI + .7), R = 2.35 + wq() * 1.1; if (Math.abs(a - 1.45) < .3) continue; this.crowd.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, yaw: a + Math.PI + (wq() - .5) * .5, s: 1.02 + wq() * .12, p: wq() * 6, seed: wq(), hat: i % 4 }); }
    this.workers = new Troop(s, this.crowd.length, { hats: true, detail: hi ? 'high' : 'low' });
    this.fleet = n ? new Troop(s, n, { crown: true, wings: true, mid: .4 }) : null; this.gleam = []; for (let i = 0; i < 6; i++) { const m = sprite(0xffe9a0, 6); m.visible = false; m.life = 0; s.add(m); this.gleam.push(m); }
    this.cam = new THREE.PerspectiveCamera(30, 1.6, .3, 400); this.pull = 0; this.lean = new V3(); this.to = new V3(); this.look = LOOK.wide;
    this.girls = Array.from({ length: n }, (_, i) => ({ i, mode: 'wait', t: 0, pos: new V3(0, -1.2, 0), a: new V3(), b: new V3(), c: new V3(), slot: new V3(), yaw: 0, pitch: 0, roll: 0, s: 1, dest: null, k: (i * 2.7) % 6, seed: (i * .37) % 1, fly: 0 }));
  }
  /** Direction from the choosing camera through a point on the screen, d in front of it. */
  at(nx, ny, d, out) { const t = Math.tan(this.look.fov * .00873), y = ny * t, p = this.pitch; return out.set(nx * t * this.aspect * d, y * Math.cos(p) * d + Math.sin(p) * d, (y * Math.sin(p) - Math.cos(p)) * d).add(EYE); }
  resize(w, h) {
    this.aspect = w / h; const K = (this.look = this.aspect < 1 ? LOOK.tall : LOOK.wide), t = Math.tan(K.fov * .00873); this.cam.aspect = this.aspect; this.pitch = Math.atan(-K.hz * t); this.cam.fov = K.fov; this.cam.updateProjectionMatrix();
    const wide = Math.min(1, this.aspect / 1.6);                  // squarer windows squeeze the scenery together a little
    for (const id in K.marks) { const [x, s] = K.marks[id], o = this.marks[id]; o.position.set(x * t * this.aspect * K.d, 0, EYE.z - K.d); o.scale.setScalar(s * (K === LOOK.wide ? lerp(.6, 1, wide) : 1)); o.rotation.y = id === 'greenhouse' || id === 'lawn' ? 0 : -Math.sign(x) * .16; }
    this.at(K.sun[0], K.sun[1], 150, this.sun.position); this.sun.scale.setScalar(K.sun[2] * t * 150 / Math.cos(this.pitch)); this.sun.lookAt(EYE); this.sky.material.uniforms.uSun.value.copy(this.sun.position).sub(EYE).normalize();
    this.clouds.position.set(0, K === LOOK.wide ? 0 : 6, -112); this.clouds.scale.setScalar(K === LOOK.wide ? 1 : .55); this.clouds.scale.x *= K === LOOK.wide ? this.aspect / 1.78 : 1;
    K.daisies.forEach(([x, y, r], i) => { const d = 13.5 + i % 2, m = this.flowers[i]; this.at(x, y, d, P); m.position.set(P.x, P.y - 3 * r, P.z); m.scale.setScalar(r); m.rotation.y = -x * .35; });
    for (const g of this.girls) { const [x, y, l] = K.slots[g.i % 12], D = LONG * GIRL * 1.2 / (l * 2 * t); this.at(x, y, Math.min(D, 46), g.slot); g.face = x < .05 ? 1 : -1; }
  }
  perchOf(id, k, out) { const o = this.marks[id], [x, y, z, w] = this.perch[id]; const u = (k % 6) / 5 - .5; out.set(x + u * w, y - u * u * (id === 'oak' ? 2 : id === 'lawn' ? 1.6 : 0) - Math.floor(k / 6) * .9, z + Math.floor(k / 6)); o.updateMatrixWorld(); return o.localToWorld(out); }
  climb(g, wait) { g.mode = 'climb'; g.t = -wait; }
  hover(g) { g.mode = 'hover'; g.walk = 0; g.fly = 1; g.pos.copy(g.slot); g.s = 1; g.dest = null; }
  fly(g, id, k) {
    g.a.copy(g.pos); g.from = g.s; g.t = 0; g.dest = id; g.mode = id ? 'go' : 'back'; g.s1 = id ? .34 : 1; if (id) this.perchOf(id, k, g.b); else g.b.copy(g.slot);
    g.c.lerpVectors(g.a, g.b, .42); g.c.y += id ? 5.5 : 3; g.dur = id ? 2.5 : 1.7;
  }
  shine(p, size = 6) { const m = this.gleam.reduce((a, b) => (a.life < b.life ? a : b)); m.life = 1; m.visible = true; m.position.copy(p); m.scale.setScalar(size / 6); }
  update(dt, T, cb) {
    // camera: from beside the mound up to the open sky, then a slow drift
    const k = ease(clamp(this.pull, 0, 1)); this.lean.lerp(this.to, 1 - Math.exp(-dt * 2));
    P.lerpVectors(this.aspect < 1 ? NEAR_T : NEAR, EYE, k); P.x += Math.sin(T * .21) * .12 + this.lean.x; P.y += Math.sin(T * .17) * .06 + this.lean.y + Math.sin(k * Math.PI) * .8; P.z += this.lean.z; this.cam.position.copy(P);
    this.cam.rotation.set(lerp(this.aspect < 1 ? .02 : -.045, this.pitch, k), 0, 0); this.cam.updateMatrixWorld();
    this.front.position.y = lerp(-3.4, 0, smooth(k, .1, .75)); this.near.visible = k < .98; this.near.position.y = this.wild.position.y = -k * 4.5; this.mound.position.y = -3 * smooth(k, .8, 1);
    this.joy = Math.max(0, (this.joy || 0) - dt * .8);
    this.workers.begin(); for (let i = 0; i < this.crowd.length; i++) { const c = this.crowd[i], hop = Math.abs(Math.sin(T * 5 + c.p)) * (.05 + this.joy * .28), up = .12 + this.joy * .2 + Math.sin(T * 2.3 + c.p) * .06; c.perk = .5 + .5 * Math.sin(T * 2 + c.p) + this.joy; c.nod = .25; this.workers.add(P.set(c.x, moundH(c.x, c.z) + hop + this.mound.position.y, c.z), -c.yaw + Math.sin(T * 1.3 + c.p) * .12, up, 0, c.s, c); } this.workers.end();
    for (const m of this.gleam) if (m.life > 0) { m.life -= dt * 1.1; m.visible = m.life > 0; m.material.uniforms.a.value = Math.max(0, m.life) * .9; m.quaternion.copy(this.cam.quaternion); }
    if (this.fleet) this.fleet.begin(); for (const g of this.girls) { this.move(g, dt, T, cb); this.fleet.add(W.copy(g.pos).setY(g.pos.y + g.bob), g.yaw, g.pitch, g.roll, g.s * GIRL, g); } if (this.fleet) this.fleet.end();
  }
  move(g, dt, T, cb) {
    g.t += dt; const fl = g.mode === 'landed' ? 0 : g.mode === 'climb' ? (g.t > 1.15 ? 1 : 0) : 1; g.fly += (fl - g.fly) * Math.min(1, dt * 7); const turn = (yaw, r = 4) => { let d = yaw - g.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); g.yaw += d * Math.min(1, dt * r); return d; };
    const home = g.face > 0 ? -.5 : Math.PI + .5; g.bob = 0;
    if (g.mode === 'climb') {
      const up = clamp(g.t / 1.1, 0, 1), R = .9, a = 1.45 + ((g.i * 2.4) % 1.5) - .75; g.s = .62; g.walk = up < 1 ? 1 : 0; if (g.t < 0) { g.pos.set(0, -1.4, 0); g.yaw = -a; return; }
      g.pos.set(Math.cos(a) * R * up, lerp(-1.1, moundH(Math.cos(a) * R, Math.sin(a) * R) + .46, ease(up)), Math.sin(a) * R * up); g.yaw = -a; g.pitch = (1 - up) * .9; g.bob = Math.sin(g.t * 16) * .02 * (up < 1 ? 1 : 0);
      if (g.t > 1.55) { g.mode = 'rise'; g.t = 0; g.walk = 0; g.a.copy(g.pos); g.b.copy(g.slot); g.c.set(lerp(g.a.x, g.b.x, .15), Math.max(g.a.y + 3.4, g.b.y * .75), lerp(g.a.z, g.b.z, .2)); this.joy = 1; cb && cb('takeoff', g); }
    } else if (g.mode === 'rise' || g.mode === 'go' || g.mode === 'back') {
      const dur = g.mode === 'rise' ? 2.9 : g.dur, u = clamp(g.t / dur, 0, 1), e = g.mode === 'rise' ? 1 - Math.pow(1 - u, 2.2) * (1 - u * .3) : ease(u), i = 1 - e; W.copy(g.pos);
      g.pos.set(0, 0, 0).addScaledVector(g.a, i * i).addScaledVector(g.c, 2 * i * e).addScaledVector(g.b, e * e); g.s = g.mode === 'rise' ? lerp(.62, 1, e) : lerp(g.from, g.s1, g.mode === 'go' ? e * e : e);
      W.subVectors(g.pos, W); if (u < .86 && W.lengthSq() > 1e-7) { const d = turn(Math.atan2(-W.z, W.x), 6); g.pitch += (clamp(W.y / (Math.hypot(W.x, W.z) + .001), -.5, .75) * .7 - g.pitch) * Math.min(1, dt * 4); g.roll = clamp(d, -.4, .4); } else { turn(home, 5); g.pitch *= 1 - Math.min(1, dt * 4); g.roll *= 1 - Math.min(1, dt * 4); }
      if (u >= 1) { if (g.mode === 'go') { g.mode = 'landed'; this.shine(g.pos, 7); cb && cb('land', g); } else { g.mode = 'hover'; g.t = 0; } }
    } else if (g.mode === 'hover') {
      const x = g.slot.x + Math.sin(T * .53 + g.k) * .16, y = g.slot.y + Math.sin(T * 1.25 + g.k * 1.7) * .15; g.pos.x += (x - g.pos.x) * Math.min(1, dt * 3); g.pos.y += (y - g.pos.y) * Math.min(1, dt * 3); g.pos.z += (g.slot.z - g.pos.z) * Math.min(1, dt * 3);
      g.s += (1 - g.s) * Math.min(1, dt * 4); turn(home + Math.sin(T * .4 + g.k) * .13); g.pitch += (.1 + Math.sin(T * 1.25 + g.k * 1.7 + 1) * .05 - g.pitch) * Math.min(1, dt * 4); g.roll += (Math.sin(T * .53 + g.k) * .07 - g.roll) * Math.min(1, dt * 4);
    } else if (g.mode === 'landed') { g.pitch = .05; g.roll = 0; turn(home, 3); g.bob = Math.abs(Math.sin(T * 1.7 + g.k)) * .05; }
    else if (g.mode === 'drag') { g.pos.lerp(g.b, Math.min(1, dt * 14)); g.roll = Math.sin(T * 9) * .12; g.pitch = .25; }
  }
  screen(p, w, h, out) { W.copy(p).project(this.cam); out.x = (W.x * .5 + .5) * w; out.y = (-W.y * .5 + .5) * h; out.ok = W.z < 1; return out; }
  dispose() { this.env.dispose(); this.dm.dispose(); this.workers.dispose(); this.fleet?.dispose(); wipe(this.scene); }
}
const GIRL = 1.95, EYE = new V3(0, 3.4, 16), NEAR = new V3(-.6, 2.05, 10.4), NEAR_T = new V3(0, 2.4, 13.5);
function moundH(x, z) { const d = Math.hypot(x, z); return 1.75 * Math.exp(-(d * d) / 4.6) + .05 - smooth(1.05 - d, 0, .75) * 2.6; }

// ---------------------------------------------------------------- winter
const NIGHT = { lawn: [0x9a4a48, 0x7a2f4a, 0x43204a], greenhouse: [0x8a4a3a, 0x6b3040, 0x3e2046], oak: [0x8a5a44, 0x6e4038, 0x4c2a34], house: [0xa9756e, 0x93606a, 0x7a4c62] };
/** The nest cut open: sleepers in a warm room, the food that is left beside them, and the weather above. */
class Winter {
  constructor(renderer, { map, sleepers, food, awake, queen }, quality) {
    const s = (this.scene = new THREE.Scene()), up = map.up, snow = map.winter, r = rnd(19), hi = quality !== 'low'; this.up = up; this.snow = snow;
    this.env = makeEnv(renderer, 0x7f8fd0, 0x4a2f50, [[-6, 10, 10, 7, 5, 0xe8efff, 6], [8, 3, 10, 5, 4, 0xffc890, 3.5]]); s.environment = this.env.texture;
    s.add(new THREE.HemisphereLight(snow ? 0xa9b8ff : 0xb8c8e8, 0x4a2a48, 1)); const moonL = new THREE.DirectionalLight(0xcfdcff, 1.7); moonL.position.set(-8, 16, 14); s.add(moonL);
    if (hi) { moonL.castShadow = true; moonL.shadow.mapSize.set(1024, 1024); const c = moonL.shadow.camera; c.left = c.bottom = -14; c.right = c.top = 14; c.far = 50; moonL.shadow.normalBias = .05; }
    this.lamp = new THREE.PointLight(0xffb45e, 46, 13, 1.6); this.lamp.position.set(-.5, 1.1, .9); s.add(this.lamp);
    this.sky = sky(true); s.add(this.sky); const top = up ? -3.7 : 4.3; this.top = top;
    const moon = new THREE.Mesh(new THREE.CircleGeometry(4.4, 48), new THREE.MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false })); s.add(moon); const halo = sprite(0xcfd8ff, 34); s.add(halo); this.moon = [moon, halo];
    { const p = []; for (let i = 0; i < 170; i++) { const a = -Math.PI / 2 + (r() - .5) * 2.4, h = .08 + r() * .8; p.push(Math.cos(a) * 180, h * 180, Math.sin(a) * 180); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); s.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff3dd, size: 2, sizeAttenuation: false, transparent: true, opacity: .8 }))); }
    this.face(map, top, r, snow, up);
    // sleepers on the floor of the room
    const SPOTS = [[-3.5, -.55, 0], [-2.05, -.45, 1], [-.65, -.4, 0], [.8, -.45, 1], [2.05, -.7, 1], [-4.15, -1.3, 0], [-2.75, -1.35, 0], [1.75, -1.6, 1], [-3.6, -2.05, 1], [3.1, -2, 1], [-2.2, -2.2, 0], [4.3, -1.6, 1]];
    const shown = Math.min(12, sleepers), W0 = Math.min(1, awake / Math.max(1, sleepers)); this.shown = shown; this.woken = Math.round(shown * W0); this.beds = [];
    const floor = (x) => Math.max(-2.33, -2.62 * Math.sqrt(Math.max(0, 1 - (x / 5.7) ** 2)));
    for (let i = 0; i < shown; i++) { const [x, z, left] = SPOTS[i]; this.beds.push({ x: x + (r() - .5) * .16, y: floor(x) + .04 - z * .05, z, yaw: left ? Math.PI + .5 + r() * .35 : -.5 - r() * .35, p: r() * 6, s: 1.12 + r() * .12, seed: r(), hat: -1, up: 0 }); }
    const order = this.beds.map((b, i) => [r(), i]).sort((a, b) => a[0] - b[0]); order.forEach(([, i], k) => { this.beds[i].rank = k; });
    this.troop = new Troop(s, shown, { detail: hi ? 'high' : 'low' });
    if (queen) { this.queen = makeAnt({ job: 'queen', seed: .3 }); this.queen.position.set(-.3, -2.05, -1.75); this.queen.scale.setScalar(1.12); this.queen.rotation.y = -.42; const bed = new THREE.Mesh(ball(1, -.45, -2.24, -1.6, 0x3f9a5a, 2.4, .28, .95), clayMat()); bed.receiveShadow = true; s.add(this.queen, bed); }
    // food pile
    this.full = Math.min(46, Math.ceil(food / 4)); this.food = new THREE.InstancedMesh(new THREE.SphereGeometry(.25, 18, 13), new THREE.MeshStandardMaterial({ roughness: .3, envMapIntensity: .8 }), 46); this.food.castShadow = true; this.food.frustumCulled = false; s.add(this.food); this.pile = [];
    const cols = [0xe5203f, 0xffcf4a, 0x2f55e8, 0xd99a4e, 0xe5203f, 0xf3b63a]; let n = 0;
    for (let lay = 0; lay < 5 && n < 46; lay++) for (let j = 0; j < 4 - (lay >> 1); j++) for (let i = 0; i < 5 - lay && n < 46; i++) { const x = 3.62 + (i - (4 - lay) / 2) * .46 + (r() - .5) * .08; this.pile.push([x, Math.max(floor(x), -1.98 + lay * .38) + .2, -.42 - j * .46 - lay * .16 + (r() - .5) * .08, .9 + r() * .3]); this.food.setColorAt(n++, tmpC.set(cols[Math.floor(r() * 6)])); } this.food.count = 0; this.full = Math.min(this.full, n);
    // little z z z
    const zs = new THREE.Shape(); [[0, 0], [1, 0], [1, .24], [.42, .24], [1, .8], [1, 1], [0, 1], [0, .76], [.56, .76], [0, .22]].forEach(([x, y], i) => (i ? zs.lineTo(x, y) : zs.moveTo(x, y)));
    this.zed = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(zs, { depth: .2, bevelEnabled: false }).translate(-.5, -.5, 0), new THREE.MeshBasicMaterial({ color: 0xfff0d0, toneMapped: false }), 9); this.zed.frustumCulled = false; this.zed.visible = snow; s.add(this.zed);
    if (snow) {
      const N = hi ? 520 : 260, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { p[i * 3] = (r() - .5) * 46; p[i * 3 + 1] = r() * 24; p[i * 3 + 2] = up ? 7 - r() * 26 : -.8 - r() * 24; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.flakes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { uTime: time, uTop: { value: top }, uPx: { value: 1 } }, vertexShader: 'uniform float uTime, uTop, uPx; varying float a; void main(){ vec3 p = position; float k = fract(sin(p.x * 91.7) * 437.5); p.y = uTop + mod(p.y - uTime * (.9 + k), 24.); p.x += sin(uTime * .7 + k * 20.) * .7; a = min(1., (p.y - uTop) * 1.5) * (.55 + .45 * k); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = uPx * (.1 + .12 * k) / -v.z; }', fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(1., 1., 1., a * (1. - d * d)); }' })); this.flakes.frustumCulled = false; s.add(this.flakes);
    }
    this.cam = new THREE.PerspectiveCamera(28, 1.6, .5, 400); this.fed = 0; this.wake = 0;
  }
  face(map, top, r, snow, up) {
    const s = this.scene, C = NIGHT[map.id], u = up ? -1 : 1, R = [];   // R: the room's outline, one closed loop with its tunnel
    for (let i = 0; i <= 60; i++) { const a = (up ? -Math.PI / 2 : Math.PI / 2) + (.13 + i / 60 * (TAU - .26)) , w = 1 + .025 * Math.sin(a * 5 + 1) + .02 * Math.sin(a * 9); R.push(new THREE.Vector2(Math.cos(a) * 5.7 * w, Math.sin(a) * 2.7 * w)); }
    const n0 = R[0], n1 = R[60]; R.push(new THREE.Vector2(n1.x * .8, u * 3.2), new THREE.Vector2(n1.x * .86, u * 3.62), new THREE.Vector2(0, u * 3.8), new THREE.Vector2(n0.x * .86, u * 3.62), new THREE.Vector2(n0.x * .8, u * 3.2));
    const loop = new THREE.CatmullRomCurve3(R.map((p) => new V3(p.x, p.y, 0)), true, 'catmullrom', .5), pts = loop.getPoints(150).slice(0, -1), sh = new THREE.Shape();
    if (up && map.id === 'oak') { const e = (y) => 6.9 + 2.6 * Math.exp(-(y + 3.8) / 1.6) + Math.sin(y * .7) * .25; sh.moveTo(-e(-3.8), -5); for (let y = -3.8; y < 21; y += .6) sh.lineTo(-e(y), y); for (let y = 21; y >= -3.8; y -= .6) sh.lineTo(e(y), y); sh.lineTo(e(-3.8), -5); }
    else { const y0 = up ? -5 : -16, y1 = up ? 13 : top; sh.moveTo(-26, y0); sh.lineTo(26, y0); for (let x = 26; x >= -26; x -= .4) { const d = up ? 0 : Math.exp(-x * x / 5) * .9; sh.lineTo(x, y1 + d + (up ? 0 : Math.sin(x * .7) * .08)); } }
    sh.holes.push(new THREE.Path(pts.map((p) => new THREE.Vector2(p.x, p.y)).reverse()));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: true, bevelSize: .16, bevelThickness: .2, bevelSegments: 4, curveSegments: 1 }).translate(0, 0, -3.2); g.deleteAttribute('uv');
    const wood = map.id === 'oak', wall = map.id === 'house', m = new THREE.MeshStandardMaterial({ roughness: .85, envMapIntensity: .4 });
    m.onBeforeCompile = (q) => { q.uniforms.c0 = { value: new THREE.Color(C[0]) }; q.uniforms.c1 = { value: new THREE.Color(C[1]) }; q.uniforms.c2 = { value: new THREE.Color(C[2]) };
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vO; uniform vec3 c0, c1, c2; float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4371.5); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `float n = n2(vO.xy * ${wood ? 'vec2(3.2, .5)' : 'vec2(2.4)'}) * .6 + n2(vO.xy * ${wood ? 'vec2(9., 1.4)' : 'vec2(7.)'}) * .4;
        ${wall ? 'float ly = vO.y * .62 + 20., row = fract(ly); vec3 k = mix(c1, c0, smoothstep(.0, .12, row) * (.75 + .25 * row)); k = mix(k, c2, smoothstep(.06, .0, row));' : wood ? 'vec3 k = mix(c2, c0, smoothstep(.25, .75, n)); k = mix(k, c1, .35);' : 'float y = vO.y + sin(vO.x * .5) * .25 + n * .3; vec3 k = mix(c0, c1, smoothstep(1.4, 1.1, y)); k = mix(k, c2, smoothstep(-3.6, -4., y));'}
        k = mix(k, vec3(.80, .27, .12), smoothstep(-.12, -.5, vO.z)); diffuseColor.rgb *= k * (.86 + .28 * n);`)
        .replace('#include <normal_fragment_maps>', `{ vec2 q = vO.xy * ${wood ? 'vec2(5., .8)' : 'vec2(4.)'}; float e = .06, h = n2(q), hx = n2(q + vec2(e, 0.)), hy = n2(q + vec2(0., e)); normal = normalize(normal - vec3(hx - h, hy - h, 0.) * ${wall ? '.4' : '2.2'}); }`); };
    m.customProgramCacheKey = () => 'fl-face-' + map.id; const face = new THREE.Mesh(g, m); face.receiveShadow = true; face.castShadow = true; s.add(face);
    // back of the room, glowing, and its soft rim
    const bg = new THREE.PlaneGeometry(13, 8, 40, 26).translate(0, 0, -2.75), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const e = Math.hypot(bp.getX(i) / 5.9, bp.getY(i) / 2.9); bp.setZ(i, -3 + smooth(e, .6, 1.05) * .9); } bg.computeVertexNormals();
    s.add(new THREE.Mesh(paint(bg, (x, y, z, c) => c.set(0xf79a52).lerp(W2.set(0xb84a3c), smooth(Math.hypot(x / 5.6, (y + .4) / 2.8), .15, 1.1))), clayMat({ roughness: .9, emissive: 0x7a2c14, emissiveIntensity: .5 })));
    const fl = new THREE.Mesh(ball(1, 0, -2.9, -1.75, 0xe07f48, 5, .62, 1.25, 40, 16), clayMat({ roughness: .9, emissive: 0x5a2010, emissiveIntensity: .4 })); fl.receiveShadow = true; s.add(fl);
    const rim = new THREE.CatmullRomCurve3(pts.map((p) => new V3(p.x, p.y, .02)), true); s.add(new THREE.Mesh(paint(new THREE.TubeGeometry(rim, 170, .17, 8, true), 0xffb27a), clayMat({ roughness: .8, emissive: 0xa04a20, emissiveIntensity: .35 })));
    // the door is shut for the winter, or open in the greenhouse
    const dy = u * 3.55, L = [];
    if (snow) for (let i = 0; i < 9; i++) L.push(ball(.26 + r() * .12, (i % 3 - 1) * .34 + (r() - .5) * .1, dy - u * (Math.floor(i / 3) * .27 - .1), -.3 - r() * .6, [0xe0b08a, 0xc98a72, 0xb87a80][i % 3], 1, .8, 1, 14, 10));
    const white = (x, y, z, c) => c.set(0xf4f7ff).lerp(W2.set(0xb9c6f4), smooth(-y + top, 0, 2.2));
    if (!up) {                                                    // ground going away behind the cut
      const pg = new THREE.PlaneGeometry(120, 70, 80, 46).rotateX(-Math.PI / 2).translate(0, top, -35), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i); pp.setY(i, top + .1 + Math.exp(-(x * x + z * z) / 5) * .95 + Math.sin(x * .4 + z * .2) * Math.sin(z * .3) * .35 * smooth(-z, 0, 5)); } pg.computeVertexNormals();
      const gm = new THREE.Mesh(paint(pg, snow ? white : (x, y, z, c) => c.set(0x4a6a58).lerp(W2.set(0x2a3f5c), smooth(-z, 0, 24))), clayMat({ roughness: .8 })); gm.receiveShadow = true; s.add(gm);
      if (snow) { const cap = []; for (let x = -26; x <= 26; x += .4) cap.push([x, top + Math.exp(-x * x / 5) * .92 + .06 + Math.sin(x * .7) * .08, -.1]); L.push(tube(cap, .42, 0xf4f7ff, 190, 9)); for (let i = 0; i < 26; i++) { const x = -25 + i * 2 + r(); L.push(ball(.3, x, top + Math.exp(-x * x / 5) * .92 - .16, .1, 0xf4f7ff, 1.2, 1 + r() * .8, .8, 14, 10)); } }
      const roots = []; for (const [x, k] of [[-10.5, 1], [-7.6, -1], [8.2, 1], [11.4, -1], [-13.5, 1], [15, 1]]) { roots.push(tube([[x, top - .3, .2], [x - k * .5, top - 1.6, .24], [x + k * .1, top - 2.7, .22], [x - k * .3, top - 4 - r(), .16]], .1, 0xd8bf98, 14, 6), tube([[x - k * .3, top - 1.9, .22], [x + k * .6, top - 2.7, .22], [x + k * 1, top - 3.5, .16]], .06, 0xd8bf98, 8, 6)); }
      for (let i = 0; i < 26; i++) { const x = (r() - .5) * 40, y = 3 - r() * 13; if (Math.hypot(x / 7.4, y / 4) < 1 || Math.abs(x) < 1.6 && y > 0) continue; roots.push(ball(.3 + r() * .3, x, y, .12, [0xd49a8c, 0x6b3f78, 0xc98a72, 0x54356a][i % 4], .8, 1.1, .5, 14, 10)); } L.push(...roots);
    } else {
      const pg = new THREE.PlaneGeometry(120, 60, 90, 50).rotateX(-Math.PI / 2).translate(0, top, -12), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i); pp.setY(i, top + Math.sin(x * .4 + z * .2) * Math.sin(z * .35) * .3 + Math.exp(-((z - .3) ** 2) / 1.5) * (.35 + .5 * Math.exp(-x * x / 3))); } pg.computeVertexNormals();
      const gm = new THREE.Mesh(paint(pg, white), clayMat({ roughness: .8 })); gm.receiveShadow = true; s.add(gm);
      if (wall) { for (const x of [-4.3, 4.3]) { L.push(box(3.4, .3, .6, x, 4.35, .3, 0xfff0e4), box(3.7, .3, .8, x, 4.62, .35, 0xf4f7ff), box(3, .26, .5, x, 8.3, .25, 0xfff0e4)); for (const k of [-1.35, 0, 1.35]) L.push(box(.22, 3.8, .5, x + k, 6.4, .22, 0xfff0e4)); L.push(box(2.8, .2, .45, x, 6.5, .22, 0xfff0e4)); const w = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.7).translate(x, 6.4, .08), new THREE.MeshBasicMaterial({ color: 0xffd860, toneMapped: false })); s.add(w); } L.push(box(54, .8, 1.4, 0, 13.1, .3, 0xf4f7ff)); }
      else for (const [x, y, k] of [[-7.2, 5.2, -1], [7.1, 7, 1]]) { L.push(tube([[x * .9, y, -1.4], [x + k * 2, y + .6, -1.2], [x + k * 5, y + 2.2, -1.4]], .62, 0x6e4038, 14, 10), tube([[x + k * .2, y + .55, -1.35], [x + k * 2, y + 1.1, -1.15], [x + k * 5, y + 2.72, -1.35]], .42, 0xf4f7ff, 14, 9)); for (let i = 0; i < 2; i++) L.push(ball(.7 - i * .2, -k * 6.3 + i * k, 4.6 - i * .9, .1, 0xffa62e, 1.3, .35, 1, 18, 12), ball(.62 - i * .18, -k * 6.3 + i * k, 4.78 - i * .9, .05, 0xf4f7ff, 1.2, .3, .9, 18, 12)); }
    }
    // things on the ground
    const gy = top + .1;
    if (snow) { for (let i = 0; i < 24; i++) { const x = (r() - .5) * 34, z = up ? 1.6 + r() * 3 : -1.2 - r() * 11; if (Math.abs(x) < (up ? 7 : 3)) continue; const h = .6 + r() * 1.3; L.push(paint(new THREE.ConeGeometry(.09, h, 5).rotateZ((r() - .5) * .5).translate(x, gy + h / 2, z), 0x5f8a86)); }
      const o = new THREE.Mesh(oakGeo(true), clayMat({ roughness: .8 })), h = new THREE.Mesh(houseGeo(true), clayMat({ roughness: .8 })), w = new THREE.Mesh(windowsGeo(), new THREE.MeshBasicMaterial({ color: 0xffdf5a, toneMapped: false })); o.position.set(-10.5, gy - .3, -24); o.scale.setScalar(.5); if (map.id === 'house') o.visible = false; h.position.set(6.5, gy - .3, -34); h.scale.setScalar(.5); w.scale.setScalar(.5); w.position.copy(h.position); s.add(o, h, w); h.visible = w.visible = !wall;
    } else {
      for (let i = 0; i < 46; i++) { const h = .5 + r() * 1.1; L.push(paint(new THREE.ConeGeometry(.1, h, 5).rotateZ((r() - .5) * .7).translate((r() - .5) * 40, gy + h / 2 - .1, -.6 - r() * 9), [0x3f9a5a, 0x2f8a6c, 0x56b060][i % 3])); }
      const hoop = new THREE.Mesh(greenhouseGeo(), clayMat({ roughness: .5 })); hoop.rotation.y = Math.PI / 2; hoop.scale.set(3.4, 4.4, 5.4); hoop.position.set(0, gy - 2.4, -16); s.add(hoop);
      for (const [x, z, k] of [[-7, -3.4, 1], [7.4, -4.6, 1.2], [-13, -8, 1.3], [13.5, -7, 1.1]]) { L.push(paint(new THREE.CylinderGeometry(1.15 * k, .85 * k, 1.7 * k, 22).translate(x, gy + .85 * k, z), 0xd9683f), paint(new THREE.CylinderGeometry(1.28 * k, 1.28 * k, .4 * k, 22).translate(x, gy + 1.7 * k, z), 0xe67a4a), tube([[x, gy + 1.7 * k, z], [x + .2, gy + 3.4 * k, z], [x - .1, gy + 5.2 * k, z]], .1 * k, 0x3f9a5a, 10, 6));
        for (let i = 0; i < 7; i++) { const a = i * 2.4, y = gy + (2.3 + i * .42) * k; L.push(ball(.62 * k, x + Math.cos(a) * .72 * k, y, z + Math.sin(a) * .6 * k, i % 2 ? 0x2f8a55 : 0x49a862, 1, .34, .7, 14, 10)); if (i % 2) L.push(ball(.3 * k, x + Math.cos(a + 1) * .6 * k, y - .15, z + .55 * k, 0xe5203f, 1, .9, 1, 16, 12)); } }
    }
    const dm = new THREE.Mesh(merge(L), clayMat({ roughness: .7 })); dm.castShadow = true; dm.receiveShadow = true; s.add(dm);
  }
  resize(w, h) {
    const wide = w / h >= 1, a = w / h, t = Math.tan(14 * Math.PI / 180); this.cam.aspect = a;
    // the panel takes the right side, or the lower part of a phone screen: keep the room in what is left
    const rw = wide ? Math.max(.42, 1 - 500 / w) : 1, rh = wide ? 1 : .4, D = Math.max(((wide ? 13.2 : 12.6) + (this.up ? 2.2 : 0)) / (2 * t * a * rw), (wide ? 12.6 : 9.6) / (2 * t * rh)); this.d = D;
    this.cam.setViewOffset(w, h, wide ? w * (1 - rw) / 2 : 0, wide ? (this.up ? -h * .15 : -h * .165) : h * (1 - rh) / 2 - h * (this.up ? .06 : .05), w, h); this.cam.updateProjectionMatrix(); if (this.flakes) this.flakes.material.uniforms.uPx.value = h * 1.9;
    this.view(0); for (const m of this.moon) { P.set(wide ? -.78 : -.6, wide ? .74 : .82, .5).unproject(this.cam).sub(this.cam.position).normalize(); if (m === this.moon[0]) this.sky.material.uniforms.uSun.value.copy(P); m.position.copy(this.cam.position).addScaledVector(P, m === this.moon[0] ? 130 : 132); m.lookAt(this.cam.position); m.scale.setScalar(wide ? 1.25 : .8); m.visible = this.snow || !this.up; }
  }
  view(T) { const y = this.up ? -.6 : 7; this.cam.position.set(Math.sin(T * .12) * .5, y + Math.sin(T * .1) * .12, this.d); this.cam.rotation.set(-Math.atan(y / this.d), 0, 0); this.cam.updateMatrixWorld(); }
  update(dt, T) {
    this.view(T); this.lamp.intensity = 46 + Math.sin(T * 2.3) * 2.5 + Math.sin(T * 5.1) * 1.2;
    this.troop.begin(); for (const q of this.beds) {
      const on = !this.snow || (q.rank < this.wake * this.woken && this.wake > 0); q.up += ((on ? 1 : 0) - q.up) * Math.min(1, dt * 5); const u = q.up; q.blink = u > .5 ? undefined : 1; q.nod = -.3 * (1 - u); q.perk = u * (.3 + .3 * Math.sin(T * 3 + q.p));
      this.troop.add(P.set(q.x, q.y - .2 * q.s * (1 - u) + Math.sin(T * 1.6 + q.p) * .012 + u * Math.abs(Math.sin(T * 3 + q.p)) * .05, q.z), q.yaw, 0, 0, q.s, q);
    } this.troop.end();
    if (this.queen) this.queen.animate(T, { blink: this.snow && this.wake < .5 ? 1 : undefined, nod: this.snow && this.wake < .5 ? -.12 : 0 });
    const left = Math.ceil(this.full * (1 - this.fed)); this.food.count = left; for (let i = 0; i < left; i++) { const p = this.pile[i]; M.makeScale(p[3], p[3], p[3]).setPosition(p[0], p[1], p[2]); this.food.setMatrixAt(i, M); } this.food.instanceMatrix.needsUpdate = true;
    this.zed.visible = this.snow && this.wake < .55; if (this.zed.visible) for (let i = 0; i < 9; i++) { const k = (T * .22 + i / 3 % 1 + Math.floor(i / 3) * .13) % 1, x = [-3.2, -.2, 1.1][Math.floor(i / 3)], sc = .14 + k * .2; E.set(0, 0, Math.sin(k * 6 + i) * .25); M.compose(P.set(x + .5 + Math.sin(k * 5) * .22, -1 + k * 1.9, -.2), Q.setFromEuler(E), S.setScalar(sc * smooth(k, 0, .15) * (1 - smooth(k, .75, 1)))); this.zed.setMatrixAt(i, M); } this.zed.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.env.dispose(); this.troop.dispose(); this.queen?.dispose(); wipe(this.scene); }
}

// ---------------------------------------------------------------- the show
/** onDone gets {next, stay, skill, landings, bonus, awake, retry, level}. retry: true means the year is simply started again. */
export class FlightShow {
  constructor(renderer, game = {}) { this.renderer = renderer; this.game = game; this.onDone = null; this.stage = ''; this.T = 0; this.ui = new FlightUI(game.uiRoot || document.body, this); this.w = innerWidth; this.h = innerHeight; this.p = { x: 0, y: 0 }; }
  get quality() { return this.game.stage?.quality || this.game.quality || 'high'; }
  start({ sim, lost = false }) {
    this.sim = sim; this.lost = lost; this.map = sim.map; this.n = clamp(sim.princesses | 0, 0, 12); this.landings = {}; this.home = null; this.skill = null; this.over = false;
    this.wither(); this.dusk = new Dusk(this.renderer, this.n, this.quality); this.resize(this.w, this.h); this.ui.open(); this.go('takeoff');
  }
  wither() { this.dusk?.dispose(); this.winter?.dispose(); this.dusk = this.winter = null; }
  sound(name) { this.game.audio?.ui?.(name); } noise(type) { this.game.audio?.event?.({ type }); }
  get left() { return this.dusk ? this.dusk.girls.filter((g) => !g.dest).length : 0; }
  get counts() { const c = {}; for (const id of PLACES) c[id] = 0; if (this.dusk) for (const g of this.dusk.girls) if (g.dest) c[g.dest]++; return c; }
  get bonus() { return Math.min(10, (this.landings[this.home] || 0) * 2); }
  go(stage) {
    const d = this.dusk; this.stage = stage; this.st = 0;
    if (stage === 'takeoff') { d.pull = 0; const gap = this.n > 6 ? .68 : .85; d.girls.forEach((g, i) => d.climb(g, .9 + i * gap)); this.tEnd = this.n ? .9 + (this.n - 1) * gap + 4.6 : 1e9; this.ui.takeoff({ n: this.n, lost: this.lost, sim: this.sim }); }
    if (stage === 'choose') { d.pull = 1; for (const g of d.girls) if (g.mode === 'climb' || g.mode === 'wait') d.hover(g); this.ui.choose({ n: this.n, sim: this.sim, lost: this.lost }); this.ui.count(this.counts, this.left); }
    if (stage === 'home') { this.landings = {}; for (const [k, v] of Object.entries(this.counts)) if (v) this.landings[k] = v; this.ui.home({ landings: this.landings, stay: !this.lost, map: this.map }); }
    if (stage === 'skill') { const o = offerSkills(this.sim); if (!o.length) return this.go('winter'); this.ui.skills(o, this.home); }
    if (stage === 'sorry') this.ui.sorry({ ...whyLost(this.sim), sim: this.sim, map: this.map });
    if (stage === 'winter') {
      this.count = countWinter(this.sim, this.lost); const c = this.count, away = this.home && this.home !== 'stay', young = this.lost, map = young ? MAPS[this.home] : this.map, b = 9 + this.bonus;
      this.winter = new Winter(this.renderer, young ? { map, sleepers: b, food: 40, awake: b, queen: true } : { map, sleepers: c.asleep, food: c.food, awake: c.awake, queen: true }, this.quality); this.resize(this.w, this.h); this.wt = map.winter ? 0 : 9;
      this.ui.winter({ sim: this.sim, map, count: c, young, away, next: away ? MAPS[this.home] : null, bonus: this.bonus, skill: this.skill, story: yearStory(this.sim, this.n, c, this.lost), n: this.n });
    }
  }
  // what the buttons call
  skip() { if (this.stage === 'takeoff') { for (const g of this.dusk.girls) this.dusk.hover(g); this.next(); } else if (this.stage === 'winter') this.wt = Math.max(this.wt, 5.2); }
  next() {
    if (this.stage === 'takeoff') return this.go(this.n ? 'choose' : this.lost ? 'sorry' : ((this.home = 'stay'), 'winter'));
    if (this.stage === 'choose' && !this.left) return this.go('home');
    if (this.stage === 'home' && this.home) return this.go(this.home === 'stay' ? 'winter' : 'skill');
    if (this.stage === 'skill') return this.go('winter');
    if (this.stage === 'winter') this.finish({ next: this.home === 'stay' ? this.map.id : this.home, stay: this.home === 'stay', skill: this.home === 'stay' ? null : this.skill, landings: this.landings, bonus: this.home === 'stay' ? 0 : this.bonus, awake: this.count.awake, retry: false, level: this.sim.level });
  }
  back() { if (this.stage === 'home') { this.home = null; this.go('choose'); } else if (this.stage === 'skill') { this.skill = null; this.go('home'); } else if (this.stage === 'takeoff') this.skip(); }
  retry(level) { this.finish({ next: this.map.id, stay: false, skill: null, landings: {}, bonus: 0, awake: 0, retry: true, level: LEVELS[level] ? level : this.sim.level }); }
  finish(r) { if (this.over) return; this.over = true; this.sound('good'); this.ui.close(() => this.onDone && this.onDone(r)); }
  send(id, girl) {
    if (this.stage !== 'choose') return false; const d = this.dusk, g = girl || d.girls.findLast((q) => !q.dest); if (!g || (g.dest && g.mode !== 'drag')) { this.sound('no'); return false; }
    d.fly(g, id, this.counts[id]); d.shine(g.pos, 5); this.sound('good'); this.ui.count(this.counts, this.left, id); return true;
  }
  recall(id) { if (this.stage !== 'choose') return; const g = this.dusk.girls.filter((q) => q.dest === id).pop(); if (!g) return; this.dusk.fly(g, null); this.sound('tap'); this.ui.count(this.counts, this.left, id); }
  evenly() { if (!this.left) return; const wait = this.dusk.girls.filter((g) => !g.dest); wait.forEach((g) => { const c = this.counts, id = PLACES.reduce((a, b) => (c[b] < c[a] ? b : a)); this.dusk.fly(g, id, c[id]); g.t = -.12 * wait.indexOf(g); }); this.sound('good'); this.ui.count(this.counts, this.left); }
  pick(id) { this.home = id; this.sound('tap'); if (id === 'stay') this.dusk.to.set(0, 0, -1); else { const m = this.dusk.marks[id].position; this.dusk.to.set(m.x * .1, .5, -4); } }
  learn(k) { this.skill = k; this.sound('tap'); }
  // dragging a princess
  grab(x, y) {
    if (this.stage !== 'choose') return false; let best = null, bd = 1; const o = this.p; for (const g of this.dusk.girls) { if (g.dest || g.mode === 'rise') continue; this.dusk.screen(g.pos, this.w, this.h, o); W.copy(g.pos); const r = Math.max(34, this.h * 1.5 / (W.sub(this.dusk.cam.position).length() * 2 * Math.tan(this.dusk.look.fov * .00873))), q = Math.hypot(o.x - x, o.y - y) / r; if (q < bd) { bd = q; best = g; } }
    if (!best) return false; this.held = best; best.mode = 'drag'; best.far = P.copy(best.pos).sub(EYE).length(); best.b.copy(best.pos); this.sound('tap'); return true;
  }
  drag(x, y) { const g = this.held; if (g) { this.dusk.at(x / this.w * 2 - 1, 1 - y / this.h * 2, Math.min(g.far, 15), g.b); } return this.over2(x, y); }
  /** Which landmark is under this point on the screen? */
  over2(x, y) { if (this.stage !== 'choose' && this.stage !== 'home') return null; for (const id of PLACES) { const m = this.dusk.marks[id], o = this.p, s = m.scale.x; this.dusk.screen(P.copy(m.position).setY(5 * s), this.w, this.h, o); const r = this.h * 5.8 * s / (2 * Math.tan(this.dusk.look.fov * .00873) * this.dusk.look.d); if (Math.hypot(o.x - x, o.y - y) < Math.max(26, r)) return id; } return null; }
  drop(id) { const g = this.held; this.held = null; if (!g) return; if (id) this.send(id, g); else { g.mode = 'hover'; this.sound('tap'); } }
  update(dt) {
    dt = Math.min(dt, .1); this.T += dt; this.st += dt; time.value = antTime.value = this.T; if (!this.dusk) return; this.ui.poll(dt);
    if (this.winter) {
      if (this.wt < 9) this.wt += dt; const k = clamp((this.wt - 1.2) / 3.6, 0, 1), w = this.winter; w.fed = ease(k) * this.count.eatShare; w.wake = this.lost ? 0 : smooth(this.wt, 1.6, 5);
      if (this.wt > 5 && !this.woke && !this.lost) { this.woke = true; this.noise('wake'); } this.ui.tick(ease(k), this.wt > 5); w.update(dt, this.T); return;
    }
    this.woke = false; const d = this.dusk; if (this.stage === 'takeoff') { if (this.n) { d.pull = smooth(this.st, this.tEnd * .3, this.tEnd - .2); if (this.st > this.tEnd) this.next(); } else d.pull = .12 + Math.sin(this.st * .1) * .02; }
    else if (this.stage === 'sorry') d.pull += (.12 - d.pull) * dt; if (this.stage !== 'home' && this.stage !== 'skill') d.to.set(0, 0, 0);
    d.update(dt, this.T, (k) => this.noise(k));
  }
  render() { const s = this.winter || this.dusk; if (s) this.renderer.render(s.scene, s.cam); }
  resize(w, h) { this.w = w; this.h = h; this.dusk?.resize(w, h); this.winter?.resize(w, h); this.ui.resize(w, h); }
  dispose() { this.wither(); this.ui.dispose(); this.onDone = null; }
}
