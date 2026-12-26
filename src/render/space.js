// Where simulation positions sit in the 3D world.
// Nest: x stays x, y stays y, z = 0 is the cut face and rooms go back to z = -NEST_D.
// Ground: (x, g) sits on the plane y = groundH, at z = -g (lawn maps) or z = +g (`up` maps: trunk, wall).
import { Vector3 } from 'three';
export const NEST_D = 2.1;                 // how deep rooms and tunnels are carved into the cut face
export const zOf = (map, g) => (map.up ? g : -g);
export const gOf = (map, z) => (map.up ? z : -z);
const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Height of the ground. Includes the nest mound (which grows with dug soil) and its crater. */
export function groundH(map, x, g, spoil = 0) {
  let h = 0;
  if (map.soil !== 'wall') h += (Math.sin(x * .21 + 1.3) * Math.cos(g * .24) * .22 + Math.sin(x * .53 + g * .37) * .08) * sm(1, 6, g) + Math.sin(x * .3) * .05;
  if (!map.up) {
    const k = Math.min(1, spoil / 260), d = Math.hypot(x, g - map.doorG), R = 2.9 + k * .9, H = .75 + k * .75;
    const m = Math.exp(-(d * d) / (R * R * .42)) * H * 1.25;
    h = h * sm(2, 5, d) + m - sm(1.05, .15, d) * (H * 1.25 + 1.5);
  } else {
    const k = Math.min(1, spoil / 260), d = Math.hypot(Math.abs(x) - 2.3, (g - .9) * 1.1);
    h += Math.exp(-(d * d) / 1.6) * (.15 + k * .75);        // spoil heaps either side of the hole
  }
  return h;
}
/** World position for a sim position. `lift` raises it off the ground / brings it towards the viewer. */
export function toWorld(map, zone, x, y, spoil = 0, lift = 0, out = new Vector3()) {
  if (zone === 0) return out.set(x, groundH(map, x, y, spoil) + lift, zOf(map, y));
  return out.set(x, y, -NEST_D * .5 + lift);
}
