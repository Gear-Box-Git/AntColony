// Where simulation positions sit in the 3D world.
// Nest: x stays x, y stays y, z = 0 is the cut face and rooms go back to z = -NEST_D.
// Ground: (x, g) sits on the plane y = groundH, at z = -g (lawn maps) or z = +g (`up` maps: trunk, wall).
import { Vector3 } from 'three';
export const NEST_D = 2.1;                 // how deep rooms and tunnels are carved into the cut face
export const zOf = (map, g) => (map.up ? g : -g);
export const gOf = (map, z) => (map.up ? z : -z);
const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** On the lawn maps the shaft is cut open: it bites a round notch out of the mound, from the cut face (g = 0) back to this distance. */
export const SHAFT = 1.3;                  // near the grass the shaft is this much deeper than the tunnels below
export function holeG(x) {
  const u = Math.max(0, Math.min(1, (.2 + Math.min(.68, .9 * (.94 - Math.abs(x)))) / 1.02)), w = u * (2 - u); return NEST_D * SHAFT * w * w * (3 - 2 * w);
}
export const HOLE_GLSL = `float hole_(float x) { float u = clamp((.2 + min(.68, .9 * (.94 - abs(x)))) / 1.02, 0., 1.), w = u * (2. - u); return ${(NEST_D * SHAFT).toFixed(3)} * w * w * (3. - 2. * w); }\n`;
/** Height of the ground with the nest mound (which grows with dug soil), as if the hole were not there. */
export function moundH(map, x, g, spoil = 0) {
  if (map.flat) return map.flat;               // the map of the long war is a table top
  let h = 0;
  if (map.soil !== 'wall') h += (Math.sin(x * .21 + 1.3) * Math.cos(g * .24) * .22 + Math.sin(x * .53 + g * .37) * .08) * sm(1, 6, g) + Math.sin(x * .3) * .05;
  if (!map.up) {
    const k = Math.min(1, spoil / 260), d = Math.hypot(x, g - map.doorG), R = 2.9 + k * .9, H = .75 + k * .75;
    h = h * sm(2, 5, d) + Math.exp(-(d * d) / (R * R * .42)) * H * 1.25;
  } else {
    const k = Math.min(1, spoil / 260), d = Math.hypot(Math.abs(x) - 2.3, (g - .9) * 1.1);
    h += Math.exp(-(d * d) / 1.6) * (.15 + k * .75);        // spoil heaps either side of the hole
  }
  return h;
}
/** Where somebody standing at (x, g) has her feet: like moundH, but dipping into the hole. */
export function groundH(map, x, g, spoil = 0) {
  const h = moundH(map, x, g, spoil); if (map.up) return h;
  const v = g - map.doorG, d = Math.hypot(x / .84, v > 0 ? v / 1.1 : v * .6); return d >= 1 ? h : h - sm(1, .15, d) * ((.75 + Math.min(1, spoil / 260) * .75) * 1.25 + 1.1);
}
/** World position for a sim position. `lift` raises it off the ground / brings it towards the viewer. */
export function toWorld(map, zone, x, y, spoil = 0, lift = 0, out = new Vector3()) {
  if (zone === 0) return out.set(x, groundH(map, x, y, spoil) + lift, zOf(map, y));
  return out.set(x, y, -NEST_D * .5 + lift);
}
