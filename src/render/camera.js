// One camera for the whole garden. `t` is how far up the screen-world we look: for lawn maps t < 0 is
// soil depth and t > 0 is distance across the grass; for trunks and walls it is the other way round.
import { PerspectiveCamera, Vector3, Vector2, Raycaster, Plane, MathUtils as M } from 'three';
import { moundH } from './space.js';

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
  /** Zoom towards whatever is under the pointer. */
  zoom(k, nx = 0, ny = 0) {
    const old = this.td, j = this.shake; this.shake = 0; this.aim(this.tx, this.tt, old); const q = this.pick(nx, ny); this.td = M.clamp(old * k, 6.5, 58);
    if (q && this.td !== old) {
      const half = this.td * Math.tan(this.cam.fov * .00873) * this.cam.aspect, h = q.zone ? 0 : Math.max(0, moundH(this.map, q.x, q.y, this.spoil || 0)), z = q.zone ? 0 : q.y * (this.up ? 1 : -1);
      const at = (t) => { this.aim(this.tx, t, this.td); return this.v.set(q.x, q.zone ? q.y : h, z).project(this.cam); };
      // the view tips over between soil and grass, so start from the plain answer and feel both ways for the height that fits
      const g = this.tt + (this.tOf(q.zone, q.y) - this.tt) * (1 - this.td / old); let best = g, up = at(g).y - ny, dn = up; const side = this.up ? -1 : 1, ok = (t) => q.zone || this.td > old || t * side >= this.tt * side; // never lie down flat to keep far grass in place
      if (Math.abs(up) > .004) for (let i = 1; i <= 60; i++) { const e = i * .3, u = at(g + e).y - ny, d = at(g - e).y - ny; if (u * up <= 0 && ok(g + e)) { best = g + e - .3 * u / (u - up || 1); break; } if (d * dn <= 0 && ok(g - e)) { best = g - e + .3 * d / (d - dn || 1); break; } up = u; dn = d; }
      this.tt = best; for (let i = 0; i < 3; i++) this.tx += (at(best).x - nx) * half;
      this.fence();
    }
    this.shake = j; this.aim(this.x, this.t, this.d);
  }
  fence() { const lim = 25 - Math.min(16, this.td * .22); this.tx = M.clamp(this.tx, -lim - 4, lim + 4); this.tt = M.clamp(this.tt, this.up ? -29 : -31, this.up ? 31 : 29); }
  update(dt) {
    this.fence();
    const k = 1 - Math.exp(-dt * 7); this.x += (this.tx - this.x) * k; this.t += (this.tt - this.t) * k; this.d += (this.td - this.d) * k; this.shake = Math.max(0, this.shake - dt * 1.6); this.aim(this.x, this.t, this.d);
  }
  /** Put the camera where it belongs for looking at (x, t) from a distance d. */
  aim(x, t, d) {
    const s = this.up ? -t : t, L = (this.lawnness = M.smoothstep(s, -4 - d * .03, 6)), p = M.lerp(.035, .8, L);
    const f = this.focus; if (s > 0) f.set(x, 0, this.up ? s : -s); else f.set(x, t, 0);
    const y = Math.sin(p) * d, z = Math.cos(p) * d;
    const j = this.shake * this.shake * .5, T = performance.now() * .04;
    this.cam.position.set(f.x + Math.sin(T * 1.3) * j, f.y + y + Math.cos(T * 1.7) * j, f.z + z); this.cam.lookAt(f); this.cam.updateMatrixWorld();
  }
  /** What is under the pointer? ndc in -1..1. Returns {zone, x, y} or null. */
  pick(nx, ny) {
    this.ray.setFromCamera(new Vector2(nx, ny), this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction;
    const tz = -o.z / d.z, X = o.x + d.x * tz, Y = o.y + d.y * tz, ty = d.y < 0 ? -o.y / d.y : -1, gx = o.x + d.x * ty, gz = o.z + d.z * ty;
    const lawn = () => {
      if (ty <= 0) return null; let g = this.up ? gz : -gz, x = gx; if (g <= 0) return null;
      if (this.map && d.y < -.05) for (let i = 0; i < 4; i++) { const h = Math.max(0, moundH(this.map, x, g, this.spoil || 0)), t = (h - o.y) / d.y; x = o.x + d.x * t; g = (o.z + d.z * t) * (this.up ? 1 : -1); } // the mound is in the way of the flat ground behind it
      return { zone: 0, x, y: Math.max(.05, Math.min(g, 40)) };
    };
    if (this.up) return lawn() || (tz > 0 && Y > 0 ? { zone: 1, x: X, y: Y } : null);
    if (tz > 0 && Y < 0) return { zone: 1, x: X, y: Y };
    return lawn();
  }
  project(p, w, h) { this.v.copy(p).project(this.cam); return { x: (this.v.x * .5 + .5) * w, y: (-this.v.y * .5 + .5) * h, ok: this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1 }; }
}
