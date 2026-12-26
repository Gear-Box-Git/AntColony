// The four gardens. `up` maps have the ground in front and the nest rising behind it
// (a trunk or a wall); the others have the lawn behind and the nest going down.
// Ground positions are (x, g): g is the distance from the cut face.
import { WX, DEPTH } from './constants.js';

const P = (k, x, g, s = 1, r = 0) => ({ k, x, g, s, r });

export const MAPS = {
  lawn: {
    id: 'lawn', name: 'The back lawn', short: 'Back lawn', up: false, doorG: 1.6, winter: true,
    blurb: 'The gentle first garden. Picnics, beetles and one spider.',
    land: 'Soft soil and picnics. A kind place to start.',
    soil: 'lawn', stuff: 'soil',
    inside: (x, y) => Math.abs(x) < WX - 1.5 && y > -DEPTH + 1.5,
    props: [
      P('toadstool', -9.5, 4.5, 1.25, .5), P('toadstool', -8, 5.6, .7, .3), P('toadstool', 12, 4.8, 1.35, .5), P('toadstool', -20, 16, 1.1, .5),
      P('daisy', -12, 9, 1.1, .2), P('daisy', -15, 11.5, 1.3, .2), P('daisy', 18, 6.5, 1.1, .2), P('daisy', -24, 7, 1.2, .2), P('daisy', 25, 11, 1.2, .2), P('daisy', -6, 29, 1.3, .2),
      P('stone', 5.5, 9.5, 1, 1.1), P('stone', -17, 23, 1.6, 1.7), P('stone', 28, 20, .9, 1),
      P('stick', -4, 18, 1, 0),
    ],
    clover: [[-6, 12], [16, 11], [-21, 26], [10, 8.2]],
    cloth: { x: 12, g: 23, w: 24, d: 17, a: -0.32 },
    foods: ['crumbs', 'raspberry', 'blueberry', 'seeds', 'bee'],
    foodScale: 1.1,
    events: [
      ['picnic', 6], ['beetle', 8], ['mower', 13], ['picnic', 14], ['storm', 18, .7],
      ['picnic', 22], ['beetle', 23], ['mower', 26], ['spider', 31], ['picnic', 32], ['beetle', 34], ['mower', 36], ['picnic', 38],
      ['raid', 42, 17], ['beetle', 45], ['picnic', 46], ['mower', 48], ['storm', 51, 1.15], ['raid', 55, 29],
    ],
  },
  oak: {
    id: 'oak', name: 'The old oak', short: 'Old oak', up: true, doorG: .7, winter: true,
    blurb: 'The nest climbs a trunk instead of going down, and woodpeckers knock from outside.',
    land: 'Safe and dry. Food is far away.',
    soil: 'wood', stuff: 'wood',
    inside: (x, y) => {
      const w = 13.2 + 8 * Math.exp(-y / 3.2) + Math.sin(y * .35) * .7 + Math.max(0, y - 27) * .5;
      return Math.abs(x) < w - .9 && y < DEPTH - 1.5;
    },
    halfWidth: (y) => 13.2 + 8 * Math.exp(-Math.max(0, y) / 3.2) + Math.sin(y * .35) * .7 + Math.max(0, y - 27) * .5,
    props: [
      P('toadstool', -14, 6, 1.3, .5), P('toadstool', -15.6, 7.4, .8, .3), P('toadstool', 17, 9, 1.2, .5), P('toadstool', 10, 21, .9, .4),
      P('stone', 7, 12, 1.2, 1.3), P('stone', -20, 20, 1.6, 1.8), P('fern', -23, 9, 1.2, .3), P('fern', 24, 14, 1.3, .3), P('fern', -9, 28, 1.1, .3),
      P('oakleaf', -5, 10, 1.2, 0), P('oakleaf', 13, 16, 1.4, 0), P('oakleaf', -14, 15, 1.1, 0), P('oakleaf', 3, 24, 1.3, 0), P('oakleaf', 21, 25, 1.2, 0),
      P('stick', 4, 19, 1.4, 0), P('stick', -17, 27, 1.2, 0),
    ],
    clover: [[-8, 17], [15, 24], [22, 6], [-24, 28]],
    foods: ['acorn', 'seeds', 'bee', 'blueberry', 'acorn'],
    foodScale: 1.05, far: 13,
    events: [
      ['beetle', 7], ['peck', 11, 1], ['beetle', 17], ['peck', 20, 2], ['feast', 22],
      ['spider', 26], ['peck', 29, 2], ['beetle', 32], ['feast', 34], ['spider', 38],
      ['raid', 41, 19], ['peck', 44, 3], ['feast', 46], ['beetle', 49], ['peck', 52, 3], ['raid', 56, 30],
    ],
  },
  greenhouse: {
    id: 'greenhouse', name: 'The greenhouse', short: 'Greenhouse', up: false, doorG: 1.6, winter: false,
    blurb: 'No winter and endless food, shared with three other colonies.',
    land: 'Food all year. Full of rivals.',
    soil: 'compost', stuff: 'compost',
    inside: (x, y) => Math.abs(x) < WX - 1.5 && y > -DEPTH + 1.5,
    props: [
      P('pot', -16, 14, 1.5, 3), P('pot', 19, 19, 1.7, 3.3), P('pot', -22, 27, 1.2, 2.5), P('tomatoplant', -9, 24, 1.2, .5), P('tomatoplant', 8, 12, 1.1, .5), P('tomatoplant', 14, 28, 1.2, .5),
      P('trowel', -4, 10, 1, 0), P('stone', 23, 7, 1, 1.1), P('label', -11, 6, 1, .2), P('label', 13, 5, 1, .2),
      P('toadstool', -20, 5, .9, .4), P('daisy', 25, 12, 1.1, .2),
    ],
    clover: [[-6, 16], [16, 9], [2, 27], [-25, 12]],
    foods: ['tomato', 'seeds', 'raspberry', 'blueberry', 'crumbs'],
    foodScale: 1.7,
    events: [
      ['party', 9, 6, 0], ['beetle', 12], ['raid', 16, 9, 0], ['party', 19, 8, 1], ['storm', 21, .9], ['raid', 26, 14, 1], ['party', 28, 10, 2],
      ['beetle', 30], ['spider', 33], ['raid', 36, 23, 2], ['party', 39, 11, 0], ['storm', 41, 1.05], ['raid', 45, 27, 0], ['party', 47, 13, 1], ['raid', 51, 30, 1], ['beetle', 53], ['raid', 57, 36, 2],
    ],
  },
  house: {
    id: 'house', name: 'The house', short: 'The house', up: true, doorG: .7, winter: true,
    blurb: 'Tunnels run through walls and floorboards. The kitchen is rich, and somebody owns a vacuum cleaner.',
    land: 'Endless crumbs. But people live there.',
    soil: 'wall', stuff: 'wall',
    inside: (x, y) => Math.abs(x) < WX - 1.5 && y < DEPTH - 1.5,
    props: [
      P('chairleg', -19.6, 11, 1, 1), P('chairleg', -19, 23, 1, 1), P('chairleg', -9, 24, 1, 1), P('chairleg', -9.8, 12.5, 1, 1),
      P('bowl', 19, 9, 1.1, 3.4), P('button', 6, 8, 1, 0), P('toy', 22, 25, 1, 2.1), P('button', -22, 18, 1.2, 0), P('cork', 9, 22, 1, .9),
    ],
    clover: [[-23, 7], [14, 19], [2, 29]],
    cloth: { x: 5, g: 21, w: 26, d: 18, a: 0.12, rug: true },
    foods: ['crumbs', 'cheese', 'crumbs', 'seeds', 'raspberry'],
    foodScale: 1.2,
    events: [
      ['vac', 8], ['beetle', 11], ['feast', 12], ['vac', 17], ['feast', 20], ['spider', 22], ['vac', 25], ['beetle', 28], ['feast', 30],
      ['vac', 32], ['raid', 35, 22], ['spider', 38], ['vac', 40], ['feast', 42], ['raid', 45, 32], ['vac', 48], ['beetle', 50], ['feast', 52], ['spider', 54], ['vac', 57],
    ],
  },
};
/** Props that ants can walk over or under (r = 0) still need room: [from, to] along the prop, half its width, and its turn. */
const LONG = { stick: [-3.3, 3.4, .5, -.35], trowel: [-4.4, 4.6, 1.1, .5], oakleaf: [0, 0, 1.75, 0], fern: [0, 0, .9, 0], label: [0, 0, .7, 0], button: [0, 0, 1.1, 0], daisy: [0, 0, .5, 0], tomatoplant: [0, 0, .8, 0] };
/** Distance from a ground point to the edge of a prop. */
export function propGap(map, p, x, g) {
  const l = LONG[p.k]; if (!l) return Math.hypot(p.x - x, p.g - g) - p.r;
  const c = Math.cos(l[3]), s = Math.sin(l[3]) * (map.up ? -1 : 1), u = (x - p.x) * c + (g - p.g) * s, k = Math.max(l[0] * p.s, Math.min(l[1] * p.s, u));
  return Math.hypot(x - p.x - c * k, g - p.g - s * k) - Math.max(p.r, l[2] * p.s);
}
export const MAP_ORDER = ['lawn', 'oak', 'greenhouse', 'house'];
export const RIVALS = [
  { name: 'Blue colony', color: 0x2f55e8, tag: 'Blue' },
  { name: 'Violet colony', color: 0x9040d8, tag: 'Violet' },
  { name: 'Green colony', color: 0x3f9a3a, tag: 'Green' },
];
