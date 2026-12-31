// The ground the long war is fought over: 25 places in the house and yard, and the five rooms of an anthill.
// Patches are places 0..24 on flat ground, (x, y) with y towards the viewer. Every patch has room for two anthills, so two
// colonies can live side by side in one square. Hills are numbered 0..49: hill h stands on patch h % 25. An
// anthill's rooms are places too, so walking, trails, fighting and claiming work the same above and below ground.
export const GATHER = 0, GUARD = 1, DIG = 2, KEEP = 3, NONE = -1;
export const COLONY = [
  { name: 'Your colony', tag: 'Your', css: '#d4242a', home: 'Back lawn' }, { name: 'The blue colony', tag: 'Blue', css: '#2f55e8', home: 'Kitchen' },
  { name: 'The violet colony', tag: 'Violet', css: '#9040d8', home: 'Greenhouse' }, { name: 'The green colony', tag: 'Green', css: '#3f9a3a', home: 'Old oak' },
];
const R = (n, x0, y0, x1, y1, food, floor) => ({ n, rect: [x0, y0, x1, y1], food, floor, house: y0 < 0 && x1 < 13.5 });
const V = (n, x, y, food, floor) => ({ n, x, y, food, floor, house: false });
export const PATCH = [
  R('Bedroom', -21, -15, -12, -9.5, 1, 'carpet'), R('Bathroom', -12, -15, -5, -9.5, 2, 'tile'), R('Playroom', -5, -15, 5, -9.5, 3, 'carpet'), R('Study', 5, -15, 13, -9.5, 1, 'wood'),
  R('Living room', -21, -9.5, -11, -4, 3, 'carpet'), R('Hall', -11, -9.5, -5, -4, 1, 'wood'), R('Kitchen', -5, -9.5, 5, -4, 4, 'tile'), R('Pantry', 5, -9.5, 13, -4, 4, 'wood'),
  R('Bins', 13.6, -15, 22, -9.5, 4, 'path'), R('Side path', 13.6, -9.5, 22, -3.6, 1, 'path'),
  V('Deck', -17, -.6, 2, 'deck'), V('Herb pots', -9.3, 0, 2, 'soil'), V('Patio', -.5, -.8, 3, 'path'), V('Flower bed', 8.3, 0, 2, 'soil'), V('Rain barrel', 17.3, -.2, 1, 'grass'),
  V('Old oak', -17.6, 6, 3, 'moss'), V('Swing', -9, 6.4, 1, 'lawn'), V('Picnic', .2, 5.8, 4, 'lawn'), V('Sandpit', 9, 6.5, 2, 'sand'), V('Greenhouse', 17.8, 6.3, 4, 'soil'),
  V('Log pile', -17, 12.3, 2, 'moss'), V('Pond', -8, 12.6, 1, 'moss'), V('Back lawn', 1, 12.3, 3, 'lawn'), V('Veg patch', 10, 12.6, 4, 'soil'), V('Compost', 18.4, 12.5, 3, 'soil'),
];
export const NP = PATCH.length, patchId = (n) => PATCH.findIndex((p) => p.n === n);

// ---- the rooms of an anthill. Same coordinates as the nest of the normal game, so its renderer can draw them.
export const DOOR = 0, POST = 1, LARDER = 2, NURSERY = 3, QUEEN = 4;
export const ROOMS = [
  { n: 'Way in', kind: 'door', cx: 0, cy: -4.4, rx: 1.5, ry: 1.4 }, { n: 'Guard post', kind: 'post', cx: -10, cy: -6.4, rx: 4.6, ry: 2.3 }, { n: 'Larder', kind: 'larder', cx: 10.4, cy: -7, rx: 4.4, ry: 2.2 },
  { n: 'Nursery', kind: 'nursery', cx: -9, cy: -14, rx: 5, ry: 2.3 }, { n: 'Queen', kind: 'queen', cx: 4.6, cy: -14.6, rx: 5.4, ry: 2.6 },
];
export const NR = ROOMS.length, NH = NP * 2, PLACES = NP + NH * NR;
/** Tunnels: from, to, the way between them, and whether soil is still in the way. */
export const TUNNELS = [
  [DOOR, POST, [[0, -4.6], [-3, -5.3], [-6.6, -7.1]]], [DOOR, LARDER, [[0, -4.6], [3.2, -5.5], [6.9, -7.7]]], [POST, NURSERY, [[-12.4, -7.3], [-14.6, -9.4], [-14.2, -12], [-12, -14.8]]],
  [NURSERY, QUEEN, [[-5, -14.9], [-2.2, -15.3], [.6, -15.7]]], [LARDER, QUEEN, [[12.6, -7.8], [14.2, -10], [12.6, -13], [8.4, -15.6]]], [DOOR, QUEEN, [[0, -4.6], [1.1, -8], [2.4, -11.4], [3.6, -15]], true],
];
/** Floor of a room, as the nest of the normal game has it. */
export const floorOf = (r) => ROOMS[r].cy - ROOMS[r].ry * .62 + .06;
export const room = (hill, r) => NP + hill * NR + r, isRoom = (p) => p >= NP, hillOf = (p) => ((p - NP) / NR) | 0, patchOf = (p) => (p < NP ? p : hillOf(p) % NP), roomOf = (p) => (p < NP ? -1 : (p - NP) % NR);
export const nameOf = (p) => (isRoom(p) ? ROOMS[roomOf(p)].n : PATCH[p].n);
export const ekey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Where hill h stands, near the front of its patch: the first on the left, the second on the right. */
export const hillAt = (h) => { const P = PATCH[h % NP], d = P.rect ? Math.min(2.2, (P.rect[2] - P.rect[0]) * .25) : 2.2; return [P.x + (h < NP ? -d : d), P.y + 1.2]; };

/** EDGE[a] = Map b -> {out: points walked before the border, into: points after it, wall}. The last point of `out` is on the border. */
export const EDGE = Array.from({ length: PLACES }, () => new Map());
const join = (a, b, out, into, wall = false) => { EDGE[a].set(b, { out, into, wall }); EDGE[b].set(a, { out: [...into].reverse(), into: [...out].reverse(), wall }); };
{
  const YARD = [-22, -3.5, 22, 15], front = {}, sites = PATCH.map((p, i) => i).filter((i) => !PATCH[i].rect), gate = (i, j, g, wall) => join(i, j, [g], [g], wall);
  for (const i of sites) {             // garden patches: the ground nearest to each spot
    let poly = [[YARD[0], YARD[1], -1], [YARD[2], YARD[1], -1], [YARD[2], YARD[3], -1], [YARD[0], YARD[3], -1]];
    for (const j of sites) if (j !== i) {
      const p = PATCH[i], q = PATCH[j], mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, nx = q.x - p.x, ny = q.y - p.y, side = (v) => (v[0] - mx) * nx + (v[1] - my) * ny, out = [];
      poly.forEach((v, k) => { const w = poly[(k + 1) % poly.length], a = side(v), b = side(w), t = a / (a - b), c = [v[0] + (w[0] - v[0]) * t, v[1] + (w[1] - v[1]) * t]; if (a <= 0) out.push(v); if (a <= 0 && b > 0) out.push([...c, j]); if (a > 0 && b <= 0) out.push([...c, v[2]]); });
      poly = out;
    }
    PATCH[i].poly = poly.map((v) => [v[0], v[1]]);
    poly.forEach((v, k) => {
      const w = poly[(k + 1) % poly.length]; if (v[2] > i && Math.hypot(v[0] - w[0], v[1] - w[1]) > 1.6) gate(i, v[2], [(v[0] + w[0]) / 2, (v[1] + w[1]) / 2]);
      if (v[2] < 0 && Math.abs(v[1] - YARD[1]) < .01 && Math.abs(w[1] - YARD[1]) < .01) front[i] = [Math.min(v[0], w[0]), Math.max(v[0], w[0])];
    });
  }
  for (const p of PATCH) if (p.rect) { const [a, b, c, d] = p.rect; p.poly = [[a, b], [c, b], [c, d], [a, d]]; p.x = (a + c) / 2; p.y = (b + d) / 2; }
  const open = new Set([['Bedroom', 'Living room'], ['Bathroom', 'Hall'], ['Living room', 'Hall'], ['Hall', 'Kitchen'], ['Kitchen', 'Pantry'], ['Playroom', 'Kitchen'], ['Playroom', 'Study'], ['Bins', 'Side path'], ['Kitchen', 'Patio'], ['Side path', 'Rain barrel']].map(([a, b]) => ekey(patchId(a), patchId(b))));
  for (let i = 0; i < 10; i++) {
    const a = PATCH[i].rect;
    for (let j = i + 1; j < 10; j++) {
      const b = PATCH[j].rect, x0 = Math.max(a[0], b[0]), x1 = Math.min(a[2], b[2]), y0 = Math.max(a[1], b[1]), y1 = Math.min(a[3], b[3]);
      if (x1 - x0 > 2 && Math.abs(y0 - y1) < .8) gate(i, j, [(x0 + x1) / 2, (y0 + y1) / 2], !open.has(ekey(i, j))); else if (y1 - y0 > 2 && Math.abs(x0 - x1) < .8) gate(i, j, [(x0 + x1) / 2, (y0 + y1) / 2 + .6], !open.has(ekey(i, j)));
    }
    if (a[3] > -5) for (const k in front) { const x0 = Math.max(a[0], front[k][0]), x1 = Math.min(a[2], front[k][1]); if (x1 - x0 > 2.2) gate(i, +k, [(x0 + x1) / 2, -3.8], !open.has(ekey(i, +k))); }
  }
  for (let h = 0; h < NH; h++) {
    join(h % NP, room(h, DOOR), [hillAt(h)], [[0, -.2], [0, -3.2]]);
    for (const [a, b, way, wall] of TUNNELS) { const m = way.length >> 1; join(room(h, a), room(h, b), way.slice(0, m + 1), way.slice(m), !!wall); }
  }
}
