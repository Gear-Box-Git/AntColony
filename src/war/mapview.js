// The map of the long war: the house with its roof off and the yard in front of it, built once and then only recoloured.
// Ants, beetles, trails and sparks are drawn by the same modules as in the normal game.
import * as THREE from 'three';
import { makeEnvironment } from '../render/garden_mat.js';
import { Builder, mat, rbox, lathe, ball, tube, rnd, mix2, lump } from '../render/garden_geo.js';
import { MAKERS, lettuce } from '../render/garden_props.js';
import { Ants } from '../render/ants.js';
import { Creatures } from '../render/creatures.js';
import { Ribbons } from '../render/ribbons.js';
import { Fx } from '../render/fx.js';
import { PATCH, NP, EDGE, COLONY, GATHER, isRoom, hillAt } from './places.js';
import { MILD } from '../sim/constants.js';
import { flatSim, Cast, Paths, WAR_COL } from './fake.js';

const TOP = .28, FLOOR = { carpet: 0xe9a27c, tile: 0xf3e6d4, wood: 0xc98348, path: 0xcdb6a6, deck: 0xb9794a, soil: 0x8a4a34, grass: 0x55b04e, moss: 0x3f8f55, lawn: 0x66c254, sand: 0xf2d28a };
const EYE = new THREE.Vector3(0, 63.5, 48.6), SIDE = [0, .55, -.55, 0], { max, min, sin, cos, PI, hypot } = Math, clamp = (v, a, b) => max(a, min(b, v));

/** Shapes in the ground: corners pulled in by k, then rounded off. */
const inset = (poly, k) => { const cx = poly.reduce((a, v) => a + v[0], 0) / poly.length, cy = poly.reduce((a, v) => a + v[1], 0) / poly.length; return poly.map(([x, y]) => { const d = hypot(x - cx, y - cy); return [x + (cx - x) / d * k, y + (cy - y) / d * k]; }); };
const rounded = (p, soft) => { let a = p; for (let k = 0; k < 3; k++) { const o = []; a.forEach((v, i) => { const w = a[(i + 1) % a.length], t = k ? .25 : soft; o.push([v[0] + (w[0] - v[0]) * t, v[1] + (w[1] - v[1]) * t], [w[0] + (v[0] - w[0]) * t, w[1] + (v[1] - w[1]) * t]); }); a = o; } return a; };
export const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if (b > y !== e > y && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };

/** The usual way over the border from patch a to patch b, for trails nobody drew by hand. */
export function wayOver(a, b, off) { const p = PATCH[a], q = PATCH[b], e = EDGE[a].get(b), g = e.out[e.out.length - 1], dx = q.x - p.x, dy = q.y - p.y, l = hypot(dx, dy) || 1, ox = -dy / l * off, oy = dx / l * off, d = (u, v, k) => { const x = v[0] - u[0], y = v[1] - u[1], m = hypot(x, y) || 1; return [u[0] + x / m * k, u[1] + y / m * k]; }, s = d([p.x, p.y], g, .5), t = d([q.x, q.y], g, .5); return [[s[0] + ox, s[1] + oy], [g[0] + ox * .5, g[1] + oy * .5], [t[0] + ox, t[1] + oy]]; }

export class MapView {
  constructor(renderer, quality = 'high', settings = {}) {
    this.r = renderer; const s = (this.scene = new THREE.Scene()), low = quality === 'low'; s.background = new THREE.Color(0x2c8a63); this.env = makeEnvironment(renderer, { id: 'lawn' }); s.environment = this.env.texture; s.environmentIntensity = .55; s.userData.casters = [];
    const L = (this.sun = new THREE.DirectionalLight(0xffeccb, 2.7)), m = low ? 1024 : quality === 'medium' ? 2048 : 4096; L.position.set(-22, 34, 16); L.castShadow = true; L.shadow.mapSize.set(m, m); L.shadow.normalBias = .04; L.shadow.bias = -.0005; L.shadow.radius = 4; Object.assign(L.shadow.camera, { left: -32, right: 32, top: 28, bottom: -28, far: 90 }); s.add(L, (this.sky = new THREE.HemisphereLight(0xd8f0ff, 0x88a070, 1)));
    this.cam = new THREE.PerspectiveCamera(25.5, 1, 1, 300); this.x = this.z = this.tx = this.tz = 0; this.k = this.tk = 1; this.shake = 0; this.v = new THREE.Vector3(); this.ray = new THREE.Raycaster(); this.wet = 0;
    this.std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, envMapIntensity: .6 }); this.ground(); this.props(low); this.hills = new Map(); this.gaps = new Map(); this.hillGeo = hill(); this.flagGeo = flag();
    const sim = (this.sim = flatSim(TOP)), stage = { settings, rig: this, m: {}, casts: (mesh, geo, part = 1) => s.userData.casters.push({ mesh, geo, part, full: null, n: 0 }) }, ctx = { scene: s, map: sim.map, sim, renderer, quality, stage, many: 640 };
    this.ribbons = new Ribbons(ctx); this.ants = new Ants(ctx); this.beasts = new Creatures(ctx); this.fx = new Fx(ctx); this.cast = new Cast(0); this.paths = new Paths(sim, 0); this.machine(); this.rain();
    this.view = { time: 0, dt: 0, camera: this.cam, rig: this, lawnness: 1, night: 0, storm: 0, dist: 73, px: 20, quality, brush: null };
  }

  // ---------------------------------------------------------------- building
  slab(poly, h, y, color, rough) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 3 }).rotateX(-PI / 2).translate(0, y, 0);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: rough })); m.castShadow = m.receiveShadow = true; this.scene.add(m); return m;
  }
  /** Every patch is a tile of its own floor on a rim that shows whose it is. */
  ground() {
    const base = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ color: 0x24784f, roughness: .9 })); base.rotation.x = -PI / 2; base.position.y = -.5; base.receiveShadow = true; this.scene.add(base);
    this.tiles = PATCH.map((p) => { const soft = p.rect ? .05 : .2, f = new THREE.Color(FLOOR[p.floor]); return { own: -2, f, rim: this.slab(rounded(inset(p.poly, .28), soft), .34, -.35, f, .4), top: this.slab(rounded(inset(p.poly, .95), soft), .1, .02, f, .8), a: f.clone(), b: f.clone(), k: 1 }; });
  }
  props(low) {
    const B = new Builder(), R = rnd(11), at = (x, z, s = 1, a = 0, y = .2) => mat(x, y, z, 0, a, 0, s), P = (k, x, z, s = 1, a = R() * 6) => MAKERS[k](B, at(x, z, s, a), R, { id: 'lawn' }, Math.floor(R() * 9));
    const box = (w, h, d, x, y, z, col, a = 0, r = .15) => { B.at(mat(x, y + h / 2 + .2, z, 0, a, 0)); B.add(rbox(w, h, d, r), col); };
    // walls with a gap at every open door
    const wall = (x0, z0, x1, z1, gaps, h) => {
      const len = hypot(x1 - x0, z1 - z0), hz = z0 === z1, t = .34, cut = gaps.sort((p, q) => p - q).map((g) => g - (hz ? x0 : z0)); let a = 0;
      for (const g of [...cut, len + 1]) { const b = min(len, g - .95), w = b - a; if (w > .1) box(hz ? w + .1 : t, h, hz ? t : w + .1, hz ? x0 + a + w / 2 : x0, 0, hz ? z0 : z0 + a + w / 2, mix2(0xf7c9ae, 0xfff0df, (x, y) => (y > h / 2 - .2 ? 1 : 0)), 0, .08); a = g + .95; }
    };
    const doors = []; for (let i = 0; i < NP; i++) for (const [j, e] of EDGE[i]) if (j > i && !isRoom(j) && !e.wall && (PATCH[i].house || PATCH[j].house)) doors.push(e.out[e.out.length - 1]);
    const on = (z, x) => doors.filter((g) => (z !== null ? Math.abs(g[1] - z) < .6 : Math.abs(g[0] - x) < .6)).map((g) => (z !== null ? g[0] : g[1])), side = (x, z0, z1) => on(null, x).filter((z) => z > z0 && z < z1);
    wall(-21, -15, 13, -15, [], 2.4); wall(-21, -9.5, 13, -9.5, on(-9.5, null), 1.3); wall(-21, -3.85, 13, -3.85, on(-3.8, null), .9);
    for (const [x, h] of [[-21, 1.9], [-12, 1.3], [-5, 1.3], [5, 1.3], [13.1, 1.9]]) wall(x, -15, x, -9.5, side(x, -15, -9.5), h); for (const [x, h] of [[-21, 1.5], [-11, 1.1], [-5, 1.1], [5, 1.1], [13.1, 1.5]]) wall(x, -9.5, x, -3.85, side(x, -9.5, -3.85), h);
    // the rooms: bed, bath, toys, desk, sofa, stove and shelves
    box(4.6, .8, 2.7, -17.8, 0, -13.2, 0xb06a3c); box(4.3, .5, 2.4, -17.6, .7, -13.2, 0x6d8fe0); box(1.1, .4, 1.8, -19.3, 1.15, -13.2, 0xfff6ec); box(1.3, 1.4, 1.1, -13.3, 0, -14.1, 0xc98348);
    box(4, 1.1, 1.6, -8.6, 0, -14, 0xffffff, 0, .4); box(3.4, .2, 1, -8.6, .98, -14, 0x7fd6ee, 0, .09); box(1, 1, 1, -6, 0, -10.6, 0xffffff, 0, .3);
    for (const [x, z, k, y] of [[-3.7, -14, 0xe5203f, 0], [-2.5, -14.1, 0xffcf1f, 0], [-3.1, -14.1, 0x35cdbb, 1.1]]) box(1.1, 1.1, 1.1, x, y, z, k, R() * .5, .1); MAKERS.toy(B, at(3.3, -13.7, .8, .6), R, {}, 1);
    box(3.6, 1.5, 1.2, 10.7, 0, -14, 0x9a5a34); box(.8, .3, .9, 9.9, 1.5, -14, 0xe5203f, .2, .06); box(.8, .6, .9, 11.3, 1.5, -14, 0x35cdbb, -.2, .06); box(1.1, 1, 1.1, 6.6, 0, -14, 0x7a55d6, .3, .3);
    box(5, 1, 1.5, -17.2, 0, -8.3, 0xff8a5c, 0, .4); box(5, 1.6, .7, -17.2, 0, -8.9, 0xf0744a, 0, .3); box(2, .6, 1.1, -13, 0, -5, 0xc98348);
    box(3.2, 1.3, 1.1, -3.1, 0, -8.7, 0xfff6ec); box(1.3, 2.2, 1.2, 4, 0, -8.7, 0x9fd8e8, 0, .25); MAKERS.bowl(B, at(-3.6, -5, .36), R, {}, 0);
    box(1, 1.9, 4, 12.2, 0, -6.8, 0xb06a3c); for (let i = 0; i < 4; i++) { B.at(mat(12.1, 2.45, -8.2 + i)); B.add(lathe([[0, -.4], [.36, -.4], [.36, .4], [0, .4]], 16), [0xe5203f, 0x35cdbb, 0xffcf1f, 0xff8a5c][i]); } box(1.3, 1, 1.2, 6.2, 0, -8.6, 0xd9a65a, .2);
    // the yard
    for (const [x, k] of [[15.3, 0x2f7a5a], [17.4, 0x3a6fb5]]) { B.at(mat(x, 1.2, -13.8)); B.add(lathe([[0, -1], [.75, -1], [.9, .8], [0, .8]], 20), k); B.add(lathe([[0, .82], [1, .82], [.95, 1], [.3, 1.15], [0, 1.15]], 20), 0x3b3a4c); } P('stone', 20.8, -7.6, .55); P('daisy', 21, -5, .5, 0);
    for (let i = 0; i < 6; i++) box(7.6, .1, .8, -17.4, -.02, -2.3 + i * .92, i % 2 ? 0xc98a56 : 0xb9763f, 0, .04); box(1.5, .7, 1.5, -20.4, .1, -2.2, 0xf2b52e);
    for (const [x, z] of [[-12, -2], [-6.7, -2], [-12.1, 1.8]]) MAKERS.pot(B, at(x, z, .5), R, {}, 0); for (const x of [-4, 3.2]) MAKERS.pot(B, at(x, -2.6, .55), R, {}, 0);
    for (let i = 0; i < 9; i++) P('daisy', 5.6 + R() * 6, -2.7 + (i % 3) * .45, .4 + R() * .2, R() * .5); P('toadstool', 11.4, 1.9, .55);
    B.at(mat(20.3, 1.5, -1.9)); B.add(lathe([[0, -1.3], [1, -1.3], [1.25, 0], [1, 1.3], [0, 1.3]], 22), 0xa8642f); for (const y of [-.8, .8]) B.add(lathe([[1.1, y - .12], [1.24, y - .12], [1.24, y + .12], [1.1, y + .12]], 22), 0x4a3a44); B.add(lathe([[0, 1.31], [.95, 1.31], [0, 1.33]], 20), 0x64c8ee);
    B.at(mat(-20.6, .2, 4.2)); B.add(lathe([[0, 0], [1.9, 0], [1.2, .6], [1, 2.4], [0, 2.6]], 14), 0x9a5f38); for (const [x, y, z, k] of [[0, 4.1, -.2, 2.1], [-1.6, 3.4, .6, 1.5], [1.5, 3.5, .1, 1.45], [.2, 3.7, 1.1, 1.4]]) B.add(lump(ball(k, 18, 12), (x, y, z) => sin(x * 4) * sin(y * 4 + z * 3) * .1), mix2(0x1f7f4c, 0x4fc06a, (a, b) => .5 + b / k / 2), mat(x, y, z));
    P('oakleaf', -14.4, 8.5, .55); P('toadstool', -13.9, 4, .5); for (const x of [-11.6, -6.9]) { B.at(at(x, 4.3)); B.add(tube([[0, 0, .8], [0, 3, 0]], .13, 6, 8), 0xe5203f); B.add(tube([[0, 0, -.8], [0, 3, 0]], .13, 6, 8), 0xe5203f); } B.at(at(0, 0)); B.add(tube([[-11.6, 3, 4.3], [-6.9, 3, 4.3]], .13, 6, 8), 0xe5203f); for (const x of [-10, -8.8]) B.add(tube([[x, 3, 4.3], [x, .8, 4.3]], .05, 4, 5), 0xf3e2c8); box(1.7, .16, .7, -9.4, .6, 4.3, 0xffcf1f, 0, .06);
    B.at(mat(3.4, .5, 3.9)); B.add(lump(lathe([[0, -.25], [1, -.25], [1.1, 0], [1, .22], [0, .28]], 24), (x, y, z) => sin(x * 9) * sin(z * 8) * .03), 0xd99a4e); for (let i = 0; i < 8; i++) B.add(ball(.14, 8, 6), 0x5a2f1c, mat(cos(i * 2.3) * (.2 + i * .08), .24, sin(i * 2.3) * (.2 + i * .08))); B.at(mat(-2.6, .5, 3.7)); B.add(ball(.6, 16, 12), 0xe5203f);
    box(6, .3, .4, 9.2, 0, 3.9, 0xffcf1f); B.at(mat(11.8, .6, 5)); B.add(lathe([[0, -.4], [.42, -.4], [.6, .45], [.5, .45], [0, .3]], 16), 0xe5203f); MAKERS.trowel(B, at(5.9, 5.3, .3, 1), R, {}, 0);
    for (const x of [-3, -1, 1, 3]) for (const z of [3.3, 7.6]) box(.14, 2.2, .14, 18.2 + x, 0, z, 0xffb7cf, 0, .05); for (const z of [3.3, 7.6]) box(6.2, .14, .14, 18.2, 2.2, z, 0xffb7cf, 0, .05); for (const x of [-3, -1, 1, 3]) box(.14, .14, 4.4, 18.2 + x, 2.2, 5.45, 0xffb7cf, 0, .05); MAKERS.tomatoplant(B, at(15.9, 4, .45), R, {}, 0); MAKERS.tomatoplant(B, at(20.4, 4, .45), R, {}, 0);
    for (const [x, y, z] of [[-19.9, .6, 10.9], [-19.9, .6, 12], [-19.9, 1.5, 11.4]]) { B.at(mat(x, y + .1, z, 0, 0, PI / 2)); B.add(lathe([[0, -1.3], [.5, -1.3], [.55, 0], [.5, 1.3], [0, 1.3]], 14), mix2(0xe9b878, 0x8a5432, (a, y) => (Math.abs(y) > 1.25 ? 0 : 1))); } P('toadstool', -14.2, 14, .55);
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.28; P('stone', -10 + cos(a) * 2, 14 + sin(a) * .95, .16 + R() * .07); } B.at(mat(-10.4, .33, 13.9)); B.add(lathe([[0, 0], [.45, .02], [.45, .06], [0, .07]], 16), 0x57c263);
    for (let i = 0; i < 4; i++) for (const z of [10.6, 14.4]) lettuce(B, at(7.2 + i * 1.9, z, .36), R); for (const [x, z, k] of [[20.8, 14, 1.1], [19.2, 14.4, .75]]) { B.at(mat(x, .2, z)); B.add(lump(ball(k, 16, 10), (x, y, z) => sin(x * 5 + z * 4) * .12), 0x6b3a30); } P('oakleaf', 20.6, 11, .45);
    for (const [x, z] of [[-3.4, 14.2], [5, 14], [4.8, 10.2], [-2.8, 9.8]]) P('daisy', x, z, .4, .2);
    this.solid(B); { const G = new Builder(); // the wild green round the edge of the map
      for (let i = 0; i < (low ? 450 : 900); i++) { const x = (R() * 2 - 1) * 48, z = -32 + R() * 60; if (Math.abs(x) < 23.4 && z > -16.4 && z < 16.6) continue; G.at(mat(x, -.5, z, 0, R() * 6, 0, .7 + R() * .8)); for (let k = 0; k < 3; k++) G.add(tube([[k * .25, 0, 0], [k * .3 + .1, .7, .1], [k * .4 + .3, 1.2, .3]], .09, 4, 4), [0x2f9a5e, 0x3cae62, 0x57c263][k]); }
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28, x = cos(a) * 34, z = sin(a) * 25 - 1; if (z > 12) continue; G.at(mat(x, .6, z)); G.add(lump(ball(2.6 + R() * 1.4, 16, 10), (x, y, z) => sin(x * 3) * sin(y * 3 + z * 2) * .2), mix2(0x17603f, 0x36a45c, (x, y) => .4 + y * .2)); } this.solid(G); }
    const put = (g, m, x, y, z, a = 0) => { const q = new THREE.Mesh(g, m); q.rotation.set(-PI / 2, 0, a); q.position.set(x, y, z); q.receiveShadow = true; this.scene.add(q); return q; };
    put(new THREE.PlaneGeometry(6.4, 2.6), new THREE.MeshStandardMaterial({ map: checks(), roughness: .9 }), .3, .27, 4, .06); put(new THREE.CircleGeometry(1.8, 40).scale(1, .48, 1), new THREE.MeshStandardMaterial({ color: 0x3fb7dc, roughness: .08, envMapIntensity: 1.4 }), -10, .29, 14);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(6, 2.1, 4.2), new THREE.MeshPhysicalMaterial({ color: 0xc8f4ff, transparent: true, opacity: .16, roughness: .1, depthWrite: false })); glass.position.set(18.2, 1.3, 5.45); this.scene.add(glass);
  }
  solid(B) { const m = new THREE.Mesh(B.build(), this.std); m.castShadow = m.receiveShadow = true; this.scene.add(m); return m; }
  /** Mower and vacuum cleaner, small enough for this map. */
  machine() {
    const mk = (f) => { const B = new Builder(); f(B); const m = new THREE.Mesh(B.build(), this.std); m.castShadow = true; m.visible = false; this.scene.add(m); return m; }, wheel = (B, x, z, r) => { B.at(mat(x, r, z, PI / 2, 0, 0)); B.add(lathe([[0, -.2], [r, -.2], [r, .2], [0, .2]], 20), 0x43303f); B.add(lathe([[0, -.24], [r * .5, -.24], [r * .5, .24], [0, .24]], 16), 0xffcf3a); };
    this.mower = mk((B) => { B.at(mat(0, 1.05, 0)); B.add(rbox(3.1, .8, 3.1, .35), 0xe5203f); B.at(mat(0, .7, 0)); B.add(rbox(3.4, .25, 3.4, .12), 0xffcf3a); B.at(mat(0, 1.4, 0)); B.add(lathe([[0, 0], [.8, 0], [.85, .6], [.4, .85], [0, .9]], 24), 0x4a3550); for (const x of [-1.1, 1.1]) for (const z of [-1.7, 1.7]) wheel(B, x, z, .55); B.at(mat(0, 0, 0)); for (const z of [-1, 1]) B.add(tube([[-1.4, 1.2, z], [-3.6, 3.2, z]], .11, 6, 8), 0xd7dde6); B.add(tube([[-3.6, 3.2, -1.1], [-3.6, 3.2, 1.1]], .14, 6, 8), 0x3b1024); });
    this.vac = mk((B) => { B.at(mat(0, .75, 0)); B.add(rbox(1.5, .8, 2.5, .35), 0x7a45be); B.at(mat(0, .45, 0)); B.add(rbox(1.7, .25, 2.7, .12), 0xffcf3a); B.at(mat(-.3, 1.2, 0)); B.add(ball(.5, 18, 12), 0xf5663c); B.at(mat(0, 0, 0)); B.add(tube([[-.3, 1.3, 0], [-1.3, 2.7, 0], [-2.6, 5, 0]], .28, 12, 10), 0xd7dde6); });
  }
  rain() {
    const n = 420, P = new Float32Array(n * 6), g = new THREE.BufferGeometry(), R = rnd(5); this.drops = Array.from({ length: n }, () => [(R() * 2 - 1) * 27, R() * 18, -4 + R() * 22]); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); this.rainM = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0 })); this.rainM.frustumCulled = false; this.rainM.visible = false; this.scene.add(this.rainM);
  }

  // ---------------------------------------------------------------- camera
  resize(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; const fit = min(1, w / h / 1.62); this.cam.fov = 25.5; this.wide = 1 / max(.36, fit); this.cam.updateProjectionMatrix(); this.k = this.tk = clamp(this.tk, .3, this.most); }
  /** Zoomed out as far as the whole map needs, but on a tall screen no further than the ants can still be seen. */
  get most() { return min(1.75, this.wide * 1.03); }
  aim() { const j = this.shake * this.shake * .5, T = performance.now() * .04; this.cam.position.set(this.x + sin(T * 1.3) * j, EYE.y * this.k + cos(T * 1.7) * j, this.z + EYE.z * this.k + 2.6); this.cam.lookAt(this.x, 0, this.z + 2.6); this.cam.updateMatrixWorld(); }
  fence() { const s = max(0, 1.02 - this.tk / this.most), m = this.wide > 1.05 ? 20 - 9 * (this.tk / this.most) : 0; this.tx = clamp(this.tx, -max(19 * s, m), max(19 * s, m)); this.tz = clamp(this.tz, -13 * s, 12 * s); }
  zoom(f, nx = 0, ny = 0) { const a = this.at(nx, ny, true), o = [this.x, this.z, this.k]; this.tk = clamp(this.tk * f, .3, this.most); [this.x, this.z, this.k] = [this.tx, this.tz, this.tk]; this.aim(); const b = this.at(nx, ny, true); if (a && b) { this.tx += a[0] - b[0]; this.tz += a[1] - b[1]; } [this.x, this.z, this.k] = o; this.aim(); this.fence(); }
  pan(dx, dy) { const u = 1 / this.view.px; this.tx -= dx * u; this.tz -= dy * u * 1.27; this.fence(); this.x = this.tx; this.z = this.tz; }
  flyTo(x, y, k = .62) { this.tk = min(this.tk, k); this.tx = x; this.tz = y - 2; this.fence(); }
  /** The spot on the table top under a point of the screen (-1..1). */
  at(nx, ny) { this.ray.setFromCamera(this.v2 ||= new THREE.Vector2(), this.cam); this.v2.set(nx, ny); this.ray.setFromCamera(this.v2, this.cam); const { origin: o, direction: d } = this.ray.ray, t = (TOP - o.y) / d.y; return t > 0 ? [o.x + d.x * t, o.z + d.z * t] : null; }
  /** What the brush touches there: {p, z, x, y}, or null off the map. */
  spotAt(nx, ny) { const q = this.at(nx, ny), p = q ? this.placeAt(nx, ny) : -1; return p < 0 ? null : { p, z: 0, x: q[0], y: q[1] }; }
  placeAt(nx, ny) { const q = this.at(nx, ny); if (!q) return -1; for (let i = 0; i < NP; i++) if (inside(PATCH[i].poly, q[0], q[1])) return i; return -1; }
  project(x, y, h = TOP) { const v = this.v.set(x, h, y).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, ok: Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 }; }

  // ---------------------------------------------------------------- every frame
  update(war, dt, acc, stroke, still) {
    const v = this.view, S = war.S, q = 1 - Math.exp(-dt * 9); v.time += dt; v.dt = dt; this.shake = max(0, this.shake - dt * 1.6); this.x += (this.tx - this.x) * q; this.z += (this.tz - this.z) * q; this.k += (this.tk - this.k) * q; this.aim(); v.dist = hypot(EYE.y, EYE.z) * this.k; v.px = this.h / (2 * Math.tan(this.cam.fov * .00873) * v.dist);
    this.colours(S, dt); this.mounds(S, v.time); this.tools(S, dt, v.time);
    const s = this.sim; this.cast.fill(s, S.ants, S.t, (a) => !isRoom(a.p)); s.acc = acc; const big = s.threats.big; big.length = 0; for (const p in S.wild) { const w = S.wild[p]; big.push({ id: w.id, k: 'beetle', zone: 0, x: w.x, y: w.y, h: w.h, v: w.v, st: 'go', nerve: .35 + .65 * w.hp / w.max, bite: w.bite, n: 0 }); }
    this.paths.set(this.trailList(war, stroke, still)); this.ribbons.update(s, v, dt); this.ants.update(s, v, dt); this.beasts.update(s, v, dt); this.fx.update(s, v, dt);
  }
  /** The player's trails in the colours of the brushes, rivals' in their own, and the stroke in hand. */
  trailList(war, stroke) {
    const S = war.S, L = []; for (const k in S.trails) {
      const t = S.trails[k], A = !isRoom(t.a), B = !isRoom(t.b), look = { key: k, t: t.mild ? MILD : t.k, s: t.s, c: t.c ? WAR_COL[t.c] : null }; if (!A && !B) continue;
      if (t.line) L.push({ ...look, key: k + (t.line[0].length + t.line[1].length), pts: [...(A ? t.line[0] : []), ...(B ? t.line[1] : [])] }); else if (A && B) L.push({ ...look, pts: this.way(t.a, t.b, t.c ? .95 : t.mild ? 1 : t.k === GATHER ? .3 : -.3) });
    }
    for (const m of S.marks || []) if (!isRoom(m.p)) L.push({ key: 'm' + m.p + m.k + m.line.length, t: m.k, s: m.s, pts: m.line });
    if (stroke?.wet) stroke.wet().forEach((w, i) => { if (!w.z) L.push({ key: 'wet' + i, t: stroke.k, s: 1, fresh: 1, pts: w.pts }); });
    else if (stroke) { const l = stroke.list; for (let i = 0; i < l.length - 1; i++) L.push({ key: 'new' + i, t: stroke.k, s: 1, fresh: 1, pts: this.way(l[i], l[i + 1], SIDE[stroke.k] / 2) }); }
    for (const q in S.keep) { const [c, p] = q.split(':').map(Number); if (c || p >= NP) continue; L.push({ key: 'k' + q, t: 3, s: .35 + .65 * S.keep[q] / 40, pts: ring(PATCH[p]) }); } if (stroke && stroke.k === 3) for (const p of stroke.list) if (p < NP) L.push({ key: 'kn' + p, t: 3, s: 1, pts: ring(PATCH[p]) });
    return L;
  }
  way(a, b, off) { return wayOver(a, b, off); }
  colours(S, dt) {
    this.tiles.forEach((t, i) => {
      const o = S.owner[i]; if (o !== t.own) { const first = t.own === -2; t.own = o; t.a.copy(t.rim.material.color); t.b.copy(o >= 0 ? WAR_COL[o] : t.f); t.k = first ? .999 : 0; } if (t.k >= 1) return; t.k = min(1, t.k + dt * 1.8); const e = t.k * t.k * (3 - 2 * t.k); t.rim.material.color.lerpColors(t.a, t.b, e); t.top.material.color.copy(t.f).lerp(t.rim.material.color, .2); t.rim.position.y = t.top.position.y = sin(t.k * PI) * .22;
    });
  }
  /** An anthill on every patch that has one, with its flag, and a hole through every wall that has been dug. */
  mounds(S, time) {
    for (const p in S.nests) { let h = this.hills.get(p); const c = S.nests[p].c; if (!h) { h = new THREE.Group(); const a = new THREE.Mesh(this.hillGeo, this.std), f = new THREE.Mesh(this.flagGeo, new THREE.MeshStandardMaterial({ color: COLONY[c].css, roughness: .5, side: THREE.DoubleSide })); a.castShadow = a.receiveShadow = f.castShadow = true; f.position.set(.95, 2.05, -.5); const r = new THREE.Mesh(this.ringGeo ||= new THREE.TorusGeometry(2.02, .17, 10, 40).rotateX(PI / 2).translate(0, .16, 0), f.material); r.castShadow = r.receiveShadow = true; h.add(a, f, r); h.f = f; const [x, y] = hillAt(+p); h.position.set(x, .13, y); h.s = S.nests[p].small ? .86 : 1; h.k = 0; this.scene.add(h); this.hills.set(p, h); } h.f.material.color.set(COLONY[c].css); h.k = min(1, h.k + .04); h.scale.setScalar(max(.01, h.s * h.k * (1 + .2 * sin(h.k * PI)))); h.f.rotation.y = sin(time * 1.7 + +p) * .16; }
    for (const [p, h] of this.hills) if (!S.nests[p]) { h.k -= .05; h.scale.set(h.s, max(.01, h.k) * h.s, h.s); if (h.k <= 0) { this.scene.remove(h); h.f.material.dispose(); this.hills.delete(p); } }
    for (const k in S.open) if (!this.gaps.has(k)) { const [a, b] = k.split('-').map(Number); if (isRoom(a) || isRoom(b)) continue; const e = EDGE[a].get(b), [x, z] = e.out[e.out.length - 1], hz = Math.abs(PATCH[a].x - PATCH[b].x) < Math.abs(PATCH[a].y - PATCH[b].y), B = new Builder(), R = rnd(+a * 31 + +b); B.at(mat(x, .62, hz ? (z < -9 ? -9.5 : -3.85) : z)); B.add(rbox(hz ? 1.5 : .6, .95, hz ? .6 : 1.5, .28), 0x33141f); for (let i = 0; i < 9; i++) B.add(ball(.13 + R() * .15, 7, 5), 0xc96b45, mat((R() - .5) * (hz ? 2.4 : 1.6), -.3, (R() - .5) * (hz ? 1.6 : 2.4))); this.gaps.set(k, this.solid(B)); }
  }
  tools(S, dt, time) {
    const e = S.ev, on = !!e.on, M = this.mower, V = this.vac; M.visible = on && e.k === 'mower' && e.x !== undefined; V.visible = on && e.k === 'vac' && e.x !== undefined; const m = M.visible ? M : V.visible ? V : null; if (m) { m.position.set(e.x, .25 + sin(time * 47) * .03, e.y); m.rotation.y = e.dir < 0 ? PI : 0; }
    const w = on && e.k === 'rain' ? 1 : 0; this.wet += (w - this.wet) * min(1, dt * 1.5); this.sun.intensity = 2.7 - 1.5 * this.wet; this.sky.intensity = 1 - .15 * this.wet; this.rainM.visible = this.wet > .03; if (!this.rainM.visible) return;
    this.rainM.material.opacity = .55 * this.wet; const P = this.rainM.geometry.attributes.position; this.drops.forEach((d, i) => { d[1] -= dt * 26; if (d[1] < 0) d[1] += 18; P.setXYZ(i * 2, d[0], d[1], d[2]); P.setXYZ(i * 2 + 1, d[0] + .12, d[1] + .9, d[2]); }); P.needsUpdate = true;
  }
  burst(x, y, n, color, sp, size, up, life) { this.fx.burst(this.v.set(x, TOP + .3, y), n, color, sp, size, up, life); }
  sprite(k, x, y, size) { this.fx.sprite(k, new THREE.Vector3(x, TOP + 1, y), size); }
  render() { this.r.render(this.scene, this.cam); }
  dispose() {
    for (const m of [this.ribbons, this.ants, this.beasts, this.fx]) m.dispose?.(); this.scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } }); this.env.dispose?.(); this.sun.shadow.map?.dispose(); this.scene.userData.casters.length = 0;
  }
}
const ring = (p) => { const L = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI * 2; L.push([p.x + cos(a) * 2.3, p.y + sin(a) * 1.75]); } return L; };
export function hill() { const B = new Builder(); B.at(mat(0, 0, 0, 0, 0, 0, .82)); B.add(lump(lathe([[2, 0], [1.7, .35], [1.1, .95], [.72, 1.25], [.5, 1.2], [.42, .8], [0, .7]].reverse(), 26), (x, y, z) => (hypot(x, z) > .5 ? sin(x * 6) * sin(z * 6 + y * 4) * .07 : 0)), mix2(0x2a1018, 0xc96b45, (x, y, z) => (hypot(x, z) < .58 && y < 1.2 ? 0 : 1))); B.add(tube([[1, .6, -.6], [1.12, 2.9, -.62]], .06, 4, 6), 0xfff0d8); return B.build(); }
export function flag() { const g = new THREE.PlaneGeometry(1.25, .75, 8, 1).translate(.625, 0, 0), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, sin(P.getX(i) * 4) * .08); g.computeVertexNormals(); return g; }
function checks() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fffaf2'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#58cdf0b8'; x.fillRect(0, 0, 32, 64); x.fillRect(0, 0, 64, 32); x.fillStyle = '#2f9ddb'; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 3); t.colorSpace = THREE.SRGBColorSpace; return t; }
