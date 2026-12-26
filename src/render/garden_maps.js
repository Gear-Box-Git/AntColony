// What surrounds each playing area: hedges, forest, glass or kitchen, right out to the horizon.
import * as THREE from 'three';
import { mat, lump, noise3, ball, lathe, tube, rbox, leaf, leafShape, mix2, smooth, rnd } from './garden_geo.js';
import * as P from './garden_props.js';
const C = (h) => new THREE.Color(h), T = Math.PI * 2;

/** Far scenery. B = builder for the static mesh, puffs = list of [x,y,z,r,colour,squash] round bushes. */
export function backdrop(map, B, puffs, h) {
  const R = rnd(map.id.length * 91 + 7), I = new THREE.Matrix4(), g = map.up ? 1 : -1;
  if (map.id === 'lawn' || map.id === 'greenhouse') {
    const glass = map.id === 'greenhouse', back = glass ? -62 : -52, side = glass ? 60 : 50, front = [0x2aa572, 0x23946b, 0x34b072, 0x1f8a68];
    // three rows, each further, taller and hazier
    for (let i = 0; i < 17; i++) { const x = (i - 8) * 9.5 + (R() - .5) * 5; puffs.push([x, 1 + R() * 1.5, back - R() * 5, 6.4 + R() * 2.9, front[i % 4], 1]); }
    for (let i = 0; i < 15; i++) puffs.push([(i - 7) * 14 + (R() - .5) * 8, 3, back - 17 - R() * 6, 10.6 + R() * 4, i % 2 ? 0x2b9c80 : 0x239078, 1]);
    for (let i = 0; i < 13; i++) puffs.push([(i - 6) * 22 + (R() - .5) * 10, 2, back - 42, 15.5 + R() * 7, i % 2 ? 0x46ad97 : 0x3aa390, 1]);
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { puffs.push([s * (side + 5 + R() * 5), 1, 4 - i * 9.5, 7.5 + R() * 3, front[(i + 1) % 4], 1]); puffs.push([s * (side + 20 + R() * 6), 2, 8 - i * 14, 12 + R() * 5, 0x239078, 1]); }
    if (!glass) house(B, 46, -112, 1.25), greenhouse(B, -4, -100, 1.1), tree(B, puffs, -52, -108, 1.5);
  }
  if (map.id === 'lawn') { B.at(I); for (let i = 0; i < 26; i++) { const x = (i - 12.5) * 4.2; if (R() < .55) P.daisy(B, mat(x + R() * 3, 0, -38 - R() * 8, 0, R() * T, 0, 1.2 + R() * .5), R, { h: 5 + R() * 1.5, color: R() < .5 ? 0xffffff : 0xffc9dd, tilt: .75 }); } for (const [x, z, s, c] of [[-33, -7, 2, 0xea2a44], [34, -13, 2.3, 0xf59a23], [-36, -30, 2.6, 0xea2a44], [22, -41, 2.4, 0xea2a44], [-14, -40, 2, 0xf59a23]]) P.toadstool(B, mat(x, 0, z, 0, 0, 0, s), R, c); }
  if (map.id === 'oak') oak(map, B, puffs, R);
  if (map.id === 'greenhouse') glasshouse(B, R);
  if (map.id === 'house') kitchen(B, R);
}

function house(B, x, z, s) {
  B.at(mat(x, 0, z, 0, -.25, 0, s)); B.add(rbox(26, 24, 16, .5, 2), 0xf0b48c, mat(0, 12, 0)); const r = new THREE.CylinderGeometry(.1, 17.5, 13, 4, 1); r.rotateY(Math.PI / 4); B.add(r.toNonIndexed(), 0xa02848, mat(0, 30, 0, 0, 0, 0, 1.2, 1, .85)); B.add(rbox(3.4, 11, 3.4, .3, 2), 0xb8485a, mat(8, 32, 0));
  for (const wx of [-8, 0, 8]) for (const wy of [18.5]) { B.add(rbox(5, 6, .8, .2, 2), 0xfff0da, mat(wx, wy, 8)); B.add(rbox(4, 5, .9, .1, 2), 0xffe37a, mat(wx, wy, 8.1), { glow: 1.6, gloss: .1 }); }
}
function tree(B, puffs, x, z, s) { B.at(mat(x, 0, z, 0, 0, 0, s)); B.add(tube([[0, -1, 0], [.5, 10, 0], [0, 20, 0]], (t) => 3 - t, 6, 10), 0x7a4a3a); for (const [a, b, r] of [[0, 28, 11], [-10, 24, 8], [10, 25, 9], [-5, 36, 8], [6, 37, 7], [15, 19, 6], [-14, 18, 5.5]]) puffs.push([x + a * s, b * s, z + (a % 3), r * s, 0x2f9160, 1]); }
function greenhouse(B, x, z, s) { B.at(mat(x, 0, z, 0, .1, 0, s)); const hoop = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; hoop.push([0, Math.sin(a) * 12 + 6 * Math.min(1, Math.sin(a) * 2), Math.cos(a) * 8]); } for (let i = -3; i <= 3; i++) B.add(tube(hoop, .35, 12, 5), 0xf0dfe6, mat(i * 6, 0, 0)); for (const y of [6, 13, 17.5]) B.add(tube([[-18, y, y > 14 ? 3 : 7], [18, y, y > 14 ? 3 : 7]], .3, 2, 5), 0xf0dfe6); B.add(rbox(35, 15, 12, 5, 6), 0xa8e2e4, mat(0, 7.4, 0), { gloss: .1, glow: .25 }); }

// ---- forest around the old oak ----
function oak(map, B, puffs, R) {
  const bark = (a, b) => mix2(a, b, (x, y, z) => .5 + Math.sin(Math.atan2(z, x) * 15 + Math.sin(y * .35) * 1.6) * .45 + noise3(x, y * .3, z) * .2);
  // the dark back of our own trunk, just behind the carved face
  const hw = map.halfWidth, n = 40, pos = [], idx = []; for (let i = 0; i <= n; i++) { const y = -1 + i / n * 62, w = hw(Math.min(44, y)) - .1; for (const [q, z] of [[-1, -2.3], [-.93, -6], [.93, -6], [1, -2.3]]) pos.push(q * w, y, z); } for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); } for (let i = 0; i < n; i++) { const a = i * 4; idx.push(a, a + 3, a + 4, a + 3, a + 7, a + 4); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(idx); bg.computeVertexNormals(); B.at(new THREE.Matrix4()).add(bg, 0x7a4836, null, { gloss: .8 });
  // root flares sweep out from the foot on both sides
  for (const s of [-1, 1]) for (const [x0, y0, x1, z1, r] of [[17.5, 3.4, 33, -1.5, 2.1], [18.5, 2.2, 31, -9, 2.4], [19.5, 1.4, 36, 3.5, 1.35], [16, 5, 27, -16, 2.2]]) { const pts = [[s * (x0 - 3), y0 + 2.6, -3], [s * (x0 + 1), y0 * .72, -2.4 + z1 * .1], [s * (x0 + x1) * .5, y0 * .2 + .25, z1 * .45 - 1], [s * x1, -r * .45, z1], [s * (x1 + 5), -r * 1.2, z1 * 1.25]]; const t = tube(pts, (k) => r * (1.15 - k * .75), 26, 14); lump(t, (x, y, z) => Math.sin(Math.atan2(y - .5, z) * 9 + x * .5) * .1); B.add(t, bark(0x5b3226, 0xa8683e), null, { gloss: .75 }); }
  // other trunks standing in the haze
  for (const [x, z, r] of [[-35, -13, 4.2], [37, -19, 5], [-26, -34, 4], [27, -42, 4.6], [-50, -30, 6], [54, -34, 6.5], [-42, -58, 5], [42, -66, 6], [-14, -52, 4], [10, -60, 5], [66, -14, 6], [-66, -12, 6]]) { const g = lathe([[r * 1.9, -1], [r * 1.35, 1.6], [r * 1.05, 5], [r * .95, 14], [r * .9, 40], [r, 70]], z > -45 ? 44 : 24); lump(g, (a, y, b) => Math.sin(Math.atan2(b, a) * 11 + Math.sin(y * .2) * 2) * r * .05); B.at(mat(x, 0, z, 0, R() * 6, 0)); B.add(g, bark(z < -30 ? 0x5a4a44 : 0x57332a, z < -30 ? 0x8c7258 : 0x9a5f3c), null, { gloss: .8 }); }
  const gr = [0x4f8f34, 0x3f7f35, 0x76a53a, 0x2f6e38];
  for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1; puffs.push([s * (27 + R() * 42), .5, -14 - R() * 40, 4 + R() * 5, gr[i % 4], .8]); } for (let i = 0; i < 15; i++) puffs.push([(i - 7) * 13 + (R() - .5) * 8, 4, -78 - R() * 8, 14 + R() * 8, i % 2 ? 0x6d9a4c : 0x5b8c4a, 1]);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) puffs.push([s * (48 + R() * 12), 0, 6 + i * 9, 6 + R() * 4, gr[i % 4], .85]);
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; puffs.push([s * (20 + R() * 46), 41 + R() * 12, -9 - R() * 34, 7 + R() * 6, [0x6bab3a, 0x4d9438, 0x8fc04a, 0x3c8038][i % 4], .8]); }
  for (let i = 0; i < 9; i++) P.fern(B, mat((i % 2 ? 1 : -1) * (30 + R() * 14), 0, -4 + (i - 3) * 6, 0, R() * 6, 0, 1.5 + R() * .7), R);
}

// ---- inside of the glasshouse ----
function glasshouse(B, R) {
  const fr = 0xeef2e6, o = { gloss: .35 }, X = 48, Z = -46, H = 30; B.at(new THREE.Matrix4());
  const brk = rbox(4.2, 1.2, 1.4, .3, 1), brick = (w, m) => { for (let r = 0; r < 4; r++) for (let i = 0, n = Math.ceil(w / 4.4); i < n; i++) { const x = -w / 2 + (i + .5 + (r % 2) * .5) * 4.4; if (x < w / 2) B.add(brk, [0xb9583f, 0xc8694a, 0xa84b3c][Math.floor(R() * 3)], new THREE.Matrix4().multiplyMatrices(m, mat(x, .5 + r * 1.32, 0)), { gloss: .7 }); } B.add(rbox(w + 1, .7, 2.2, .2, 2), 0xf0dcc0, new THREE.Matrix4().multiplyMatrices(m, mat(0, 5.7, .2)), { gloss: .5 }); };
  brick(X * 2, mat(0, 0, Z)); for (const s of [-1, 1]) brick(58, mat(s * X, 0, Z + 29, 0, -s * Math.PI / 2, 0));
  const bar = (a, b, r) => B.add(tube([a, b], r, 1, 6), fr, null, o);
  for (let i = -6; i <= 6; i++) bar([i * 8, 5.5, Z], [i * 8, H, Z], i % 3 ? .32 : .6); for (const y of [14, 22, H]) bar([-X, y, Z], [X, y, Z], y === H ? .6 : .32);
  for (const s of [-1, 1]) { for (let i = 0; i <= 7; i++) bar([s * X, 5.5, Z + i * 8], [s * X, H, Z + i * 8], i % 3 ? .32 : .6); for (const y of [14, 22, H]) bar([s * X, y, Z], [s * X, y, 12], y === H ? .6 : .32); }
  // watering pipe with roses along the back
  B.add(tube([[-X, 18, Z + 3], [X, 18, Z + 3]], .55, 2, 8), 0x4fa7b8, null, { gloss: .2 }); for (let i = -5; i <= 5; i++) B.add(lathe([[0, .9], [.4, .9], [.45, .2], [1.1, -.3], [1.1, -.55], [0, -.6]], 14), 0x3b8ea5, mat(i * 8.6, 17.4, Z + 3), { gloss: .2 });
  // a plank edge keeps the beds in, then staging with pots and more tomatoes behind it
  for (let i = -5; i <= 5; i++) B.add(rbox(8.6, 1.7, .7, .18, 3), i % 2 ? 0xb8794c : 0xc98a58, mat(i * 8.8, .55, -37.4, 0, (R() - .5) * .03, 0), { gloss: .7 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) B.add(rbox(8.6, 1.7, .7, .18, 3), i % 2 ? 0xb8794c : 0xc98a58, mat(s * 34, .55, -2 - i * 8.8 - 4, 0, Math.PI / 2, 0), { gloss: .7 });
  for (const [x, z, s, t] of [[-38, -8, 1.9, 0], [40, -14, 2.1, 0], [-40, -26, 2.2, 1], [39, -30, 1.8, 1], [-28, -41, 1.6, 0], [-18, -41.5, 1.5, 1], [-7, -41, 1.8, 0], [4, -41.5, 1.4, 1], [17, -41, 1.8, 0], [28, -41.5, 1.6, 1], [40, -41, 2, 0], [-41, -41, 1.9, 0], [40, -3, 1.6, 1], [-40, -16, 1.5, 1]]) t ? P.tomatoPlant(B, mat(x, 0, z, 0, R() * 6, 0, s), R) : P.pot(B, mat(x, 0, z, 0, R() * 6, 0, s), R);
}

// ---- kitchen ----
function kitchen(B, R) {
  B.at(new THREE.Matrix4()); const wall = 0xf4dcae; B.add(new THREE.PlaneGeometry(240, 90, 1, 1), wall, mat(0, 44, -2.6), { gloss: .8 });
  // worktop running along above the nest
  B.add(rbox(68, 2.2, 6, .6, 3), 0xd99256, mat(0, 38.6, .4), { gloss: .25 }); B.add(rbox(68, .9, 5, .3, 3), 0xfff2dc, mat(0, 37.2, .2), { gloss: .4 });
  const knob = lathe([[0, 1.1], [.5, 1.05], [.75, .75], [.5, .35], [.35, 0], [0, 0]], 18);
  const door = (x, w, y, h, z, c) => { B.add(rbox(w - .5, h - .5, 1.2, .4, 5), c, mat(x, y + h / 2, z), { gloss: .3 }); B.add(rbox(w - 4.5, h - 4.5, .7, .3, 5), C(c).multiplyScalar(1.12), mat(x, y + h / 2, z + .55), { gloss: .3 }); };
  // left: cream fridge foot with a grille, then painted cupboards
  B.add(rbox(20, 62, 11, 2.2, 7), 0xfff1da, mat(-43.6, 34, 1), { gloss: .15 }); B.add(rbox(18.6, 3, 10, .5, 3), 0x5d5668, mat(-43.6, 1.5, .8), { gloss: .5 }); for (let i = 0; i < 9; i++) B.add(rbox(1.2, 1.7, .4, .15, 2), 0x8f8a9c, mat(-51.2 + i * 1.9, 1.5, 6), { gloss: .3 }); B.add(tube([[-35.5, 16, 7.3], [-35.3, 21, 8], [-35.5, 27, 7.3]], .55, 10, 14), 0xd9dfe8, null, { gloss: .12 }); for (const y of [16, 27]) B.add(ball(.56, 20, 14), 0xd9dfe8, mat(-35.5, y, 7.3), { gloss: .12 }); B.add(rbox(3.6, 2.6, .3, .2, 3), 0xe8456a, mat(-46, 24, 6.7, 0, 0, .15), { gloss: .3 }); B.add(ball(1.4, 40, 24), 0xffc83a, mat(-41.5, 30, 6.6, 0, 0, 0, 1, 1, .25), { gloss: .25 });
  B.add(rbox(60, 3.4, 5, .3, 2), 0x3b5f6a, mat(-85, 1.7, .5)); for (let i = 0; i < 3; i++) { door(-63 - i * 18, 18, 3.4, 40, 3, 0x4fa39a); B.add(knob, 0xffd36a, mat(-56 - i * 18, 30, 4.4, Math.PI / 2, 0, 0, 1.3), { gloss: .15 }); }
  // right: a door left ajar, with a warm line of light around it at night
  B.add(rbox(3.4, 80, 4.4, .6, 3), 0xfff4e2, mat(35, 39, .8), { gloss: .35 }); B.add(rbox(3.4, 80, 4.4, .6, 3), 0xfff4e2, mat(66, 39, .8), { gloss: .35 }); B.add(new THREE.PlaneGeometry(28, 78), 0xffc25a, mat(50.5, 39, .35), { glow: 2.4, gloss: .9 }); B.add(rbox(26.4, 76, 1.6, .3, 3), 0xe8b98a, mat(51.1, 39.8, 1.2), { gloss: .4 }); for (const y of [16, 48]) { B.add(rbox(18, 24, .9, .4, 4), 0xf3cda2, mat(51.1, y, 2), { gloss: .4 }); }
  B.add(ball(1.7, 18, 12), 0xffd36a, mat(40.8, 31, 3.6), { gloss: .1 }); B.add(rbox(60, 3.4, 1.6, .5, 3), 0xfff4e2, mat(98, 1.7, -1.4), { gloss: .35 });
}

/** Small loose decoration on the ground, away from the door and the food. */
export function litter(map, B, spot, high) {
  const R = rnd(map.id.length * 17 + 3), put = (n, f, gm = 3) => { for (let i = 0; i < n; i++) { const p = spot(R, gm); if (p) f(mat(p[0], p[1], p[2], 0, R() * T, 0, 1), p); } };
  if (map.id === 'lawn') { put(high ? 26 : 12, (m) => P.sprout(B, m, R)); put(12, (m) => { m.scale(new THREE.Vector3(.36, .42, .36)); P.daisy(B, m, R, { h: 1.6, s: 1.15, color: R() < .5 ? 0xffb3cf : 0xfff3b8, tilt: .3 }); }); put(5, (m) => { m.scale(new THREE.Vector3(.3, .3, .3)); P.stone(B, m, R, 0xb9a5a8); }); }
  if (map.id === 'oak') {
    put(high ? 26 : 14, (m) => P.moss(B, m, R)); put(high ? 15 : 8, (m) => P.bells(B, m, R)); put(6, (m) => { m.scale(new THREE.Vector3(.34, .4, .34)); P.toadstool(B, m, R, 0xf2c89a); }); put(4, (m) => { m.scale(new THREE.Vector3(.42, .42, .42)); P.fern(B, m, R); });
    // a skirt of moss, bells and little toadstools where the trunk meets the ground, clear of the door
    for (let i = 0; i < 20; i++) { const s = i % 2 ? 1 : -1, x = s * (5.2 + (i >> 1) * 1.35 + R() * .7), g = .35 + R() * .5, at = (q) => mat(x + q, .02, g + Math.abs(q) * .5, 0, R() * T, 0, 1); P.moss(B, at(0), R); if (i % 3 === 0) P.bells(B, at(.8), R); if (i % 4 === 1) { const m = at(-.7); m.scale(new THREE.Vector3(.4, .45, .4)); P.toadstool(B, m, R, 0xf59a23); } }
    put(20, (m) => { m.scale(new THREE.Vector3(.5, .5, .5)); P.oakleaf(B, m, R, [0xd98a34, 0xb9562c, 0xd8aa40, 0x9a6a38][Math.floor(R() * 4)], true); }, 5); put(6, (m) => P.acornCap(B, m.multiply(mat(0, .05, 0, R() < .5 ? 2.6 : .2, 0, .2, .75)))); put(9, (m) => { m.scale(new THREE.Vector3(.36, .36, .36)); P.stone(B, m, R, 0x96909a); }); put(high ? 14 : 7, (m) => P.sprout(B, m, R)); }
  if (map.id === 'greenhouse') {
    put(high ? 9 : 6, (m) => P.lettuce(B, m, R), 7); put(high ? 16 : 9, (m) => { m.scale(new THREE.Vector3(.4, .5, .4)); P.daisy(B, m, R, { h: 2 + R(), s: 1.3, color: [0xff9d2e, 0xffc53d, 0xff7a3c][Math.floor(R() * 3)], tilt: .4 }); });
    put(18, (m) => P.sprout(B, m, R)); put(10, (m) => P.shellChips(B, m, R, R() < .5 ? 0xd9683c : 0xf2ead8)); put(6, (m) => { m.scale(new THREE.Vector3(.35, .35, .35)); P.stone(B, m, R, 0xc0836a); }); }
  if (map.id === 'house') {
    // what rolls under a kitchen table: marbles, stubs of pencil, a domino, all near the edges where no trail runs
    for (const [x, g, a, c] of [[-26, 28, .5, 0xf2b12e], [15, 32.5, -.35, 0xe8456a], [27, 5.5, 1.2, 0x35a8b8]]) { B.at(mat(x, .42, g, 0, a, 0, 1)); const L = 5.5, H = Math.PI / 2; B.add(lathe([[0, 0], [.42, 0], [.42, L], [0, L]], 6), c, mat(-L / 2, 0, 0, 0, 0, -H), { gloss: .25 }); B.add(lathe([[0, 0], [.42, 0], [.13, .95], [0, .95]], 18), 0xf3cf9a, mat(L / 2, 0, 0, 0, 0, -H), { gloss: .6 }); B.add(lathe([[0, 0], [.14, 0], [0, .36]], 12), 0x4a3340, mat(L / 2 + .93, 0, 0, 0, 0, -H), { gloss: .4 }); B.add(lathe([[0, -.5], [.44, -.5], [.44, 0], [0, 0]], 18), 0xd7dde6, mat(-L / 2, 0, 0, 0, 0, -H), { gloss: .15 }); B.add(ball(.42, 16, 12), 0xf08a9c, mat(-L / 2 - .5, 0, 0), { gloss: .6 }); }
    for (const [x, g, c, r] of [[-27, 11, 0x3fc0b0, .62], [-25.4, 12.6, 0xe8456a, .5], [27.5, 16, 0x6a78e0, .66], [25.6, 33, 0xf2b12e, .55], [-12, 33.5, 0x8a5ad0, .6]]) { B.at(mat(x, r, g, .5, x, .3, 1)); B.add(ball(r, 26, 18), (u, y, z) => C(Math.abs(Math.sin(y * 5 / r + Math.sin(u * 3 / r) * .8)) < .4 ? 0xfff4e2 : c), null, { gloss: .06 }); }
    B.at(mat(24, .3, 27.5, 0, .7, 0, 1)); B.add(rbox(3.6, .6, 1.8, .16, 3), 0xfff4e2, null, { gloss: .2 }); B.add(rbox(.1, .04, 1.5, .02, 1), 0x4a3340, mat(0, .31, 0)); for (const [x, z] of [[-1.3, -.45], [-.9, 0], [-.5, .45], [.5, -.45], [1.3, .45]]) B.add(ball(.14, 12, 8), 0x4a3340, mat(x, .3, z, 0, 0, 0, 1, .25, 1), { gloss: .4 });
    put(3, (m) => { m.scale(new THREE.Vector3(.7, .7, .7)); P.button(B, m, R, [0xe8456a, 0x35b8a8, 0xfff0d2][Math.floor(R() * 3)]); }); put(6, (m) => { const a = R() * 3; B.at(m); B.add(tube([[0, .1, 0], [.8, .12, .4], [1.4, .1, -.3], [2.2, .1, .1], [2.6, .12, 1]], .05, 18, 5), [0xe8456a, 0x5a78d8, 0xf2b12e][Math.floor(a)], null, { gloss: .8 }); }); }
}
