// One camera for the whole garden. `t` is how far up the screen-world we look: for lawn maps t < 0 is
// soil depth and t > 0 is distance across the grass; for trunks and walls it is the other way round.
import { PerspectiveCamera, Vector3, Vector2, Raycaster, Plane, MathUtils as M } from 'three';
import { groundH } from './space.js';

export class Rig {
  constructor() {
    this.cam = new PerspectiveCamera(32, 16 / 9, .5, 260);
    this.x = 0; this.t = 0; this.d = 26; this.tx = 0; this.tt = 0; this.td = 26; this.shake = 0; this.up = false;
    this.ray = new Raycaster(); this.v = new Vector3(); this.lawnness = 0; this.focus = new Vector3();
  }
  setMap(map) { this.map = map; this.up = map.up; this.jump(0, map.up ? 5 : -5, 27); }
  jump(x, t, d) { this.x = this.tx = x; this.t = this.tt = t; this.d = this.td = d; }
  tOf(zone, y) { return zone === 1 ? y : this.up ? -y : y; }
  flyTo(at, d) { this.tx = at.x; this.tt = this.tOf(at.zone, at.y); this.td = d || Math.min(this.td, 20); }
  pan(dx, dy) { this.tx += dx; this.tt += dy; }
  zoom(k, nx = 0, ny = 0) {
    const old = this.td; this.td = M.clamp(this.td * k, 6.5, 58);
    const q = (old - this.td) * Math.tan(this.cam.fov * .00873); this.tx += nx * q * this.cam.aspect; this.tt += ny * q;
  }
  update(dt) {
    const lim = 25 - Math.min(16, this.td * .22); this.tx = M.clamp(this.tx, -lim - 4, lim + 4);
    this.tt = M.clamp(this.tt, this.up ? -29 : -31, this.up ? 31 : 29);
    const k = 1 - Math.exp(-dt * 7); this.x += (this.tx - this.x) * k; this.t += (this.tt - this.t) * k; this.d += (this.td - this.d) * k;
    const s = this.up ? -this.t : this.t, L = (this.lawnness = M.smoothstep(s, -4 - this.d * .03, 6)), p = M.lerp(.035, .8, L);
    const f = this.focus; if (s > 0) f.set(this.x, 0, this.up ? s : -s); else f.set(this.x, this.t, 0);
    const y = Math.sin(p) * this.d, z = Math.cos(p) * this.d; this.shake = Math.max(0, this.shake - dt * 1.6);
    const j = this.shake * this.shake * .5, T = performance.now() * .04;
    this.cam.position.set(f.x + Math.sin(T * 1.3) * j, f.y + y + Math.cos(T * 1.7) * j, f.z + z); this.cam.lookAt(f); this.cam.updateMatrixWorld();
  }
  /** What is under the pointer? ndc in -1..1. Returns {zone, x, y} or null. */
  pick(nx, ny) {
    this.ray.setFromCamera(new Vector2(nx, ny), this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction;
    const tz = -o.z / d.z, X = o.x + d.x * tz, Y = o.y + d.y * tz, ty = d.y < 0 ? -o.y / d.y : -1, gx = o.x + d.x * ty, gz = o.z + d.z * ty;
    const lawn = () => { if (ty <= 0) return null; const g = this.up ? gz : -gz; return g > 0 ? { zone: 0, x: gx, y: Math.min(g, 40) } : null; };
    if (this.up) return lawn() || (tz > 0 && Y > 0 ? { zone: 1, x: X, y: Y } : null);
    if (tz > 0 && Y < 0) return { zone: 1, x: X, y: Y };
    return lawn();
  }
  project(p, w, h) { this.v.copy(p).project(this.cam); return { x: (this.v.x * .5 + .5) * w, y: (-this.v.y * .5 + .5) * h, ok: this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1 }; }
}
