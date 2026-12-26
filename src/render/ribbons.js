// Scent trails drawn as glossy painted ribbons. Width and colour follow each node's strength, small moving
// symbols say which scent it is, and the ribbon ripples while it is wet paint.
import * as THREE from 'three';
import { groundH, zOf, NEST_D } from './space.js';
import { PAL } from './materials.js';

const COL = [PAL.gather, PAL.guard, PAL.dig, PAL.keep], SUB = 3, MAXV = 24000;
const VERT = `attribute vec4 aData; attribute vec3 color; varying vec4 vD; varying vec3 vC; varying vec3 vW; varying vec3 vN2;
#include <fog_pars_vertex>
void main(){ vD=aData; vC=color; vN2=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
// aData: x = along, y = across -1..1, z = strength + 2*type (packed), w = wetness (fresh paint)
const FRAG = `uniform float uT; uniform float uNight; varying vec4 vD; varying vec3 vC; varying vec3 vW; varying vec3 vN2;
#include <fog_pars_fragment>
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
float sym(vec2 p, float t){
  if(t<.5){ return min(seg(p,vec2(-.16,0.),vec2(.16,0.)),min(seg(p,vec2(.16,0.),vec2(.02,.14)),seg(p,vec2(.16,0.),vec2(.02,-.14)))); }
  if(t<1.5){ vec2 q=vec2(p.x+.02,abs(p.y)); return max(max(q.x-.15,q.y-.14),dot(q-vec2(-.06,.14),normalize(vec2(-1.,1.)))) + .03; }
  if(t<2.5){ return min(seg(p,vec2(-.16,0.),vec2(.16,0.)),min(seg(p,vec2(.16,0.),vec2(.02,.14)),seg(p,vec2(.16,0.),vec2(.02,-.14)))); }
  return min(seg(p,vec2(-.13,-.13),vec2(.13,.13)),seg(p,vec2(-.13,.13),vec2(.13,-.13))); }
void main(){
  float ty=floor(vD.z*.5+.001), s=vD.z-ty*2., e=abs(vD.y);
  float edge=1.-smoothstep(.86,1.,e); if(edge<.02) discard;
  vec3 c=mix(vC*.93,vC*1.04,smoothstep(1.,.7,e)); c+=.05*smoothstep(.3,.1,abs(vD.y+.45))*s;
  float gap=2.8, k=vD.x-(ty<2.5?uT*.9:0.), cell=floor(k/gap), u=k-(cell+.5)*gap;
  float d=sym(vec2(u,vD.y*.46),ty), m=1.-smoothstep(.028,.05,d);
  c=mix(c,vC*.52,m*(.30+.45*s));
  c+=vec3(1.,1.,.9)*vD.w*(.25+.2*sin(vD.x*3.-uT*9.));
  c*=mix(1.,.62,uNight); c+=vC*uNight*.12;
  float a=edge*mix(.34,.96,smoothstep(.05,.6,s));
  if(s<.16) a*=.65+.35*sin(uT*5.+vD.x*2.);
  gl_FragColor=vec4(c,a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Ribbons {
  constructor(ctx) {
    this.ctx = ctx; this.map = ctx.map; const g = (this.g = new THREE.BufferGeometry());
    this.P = new Float32Array(MAXV * 3); this.N = new Float32Array(MAXV * 3); this.C = new Float32Array(MAXV * 3); this.A = new Float32Array(MAXV * 4); this.I = new Uint32Array(MAXV * 6);
    const at = (n, a, k) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); };
    at('position', this.P, 3); at('normal', this.N, 3); at('color', this.C, 3); at('aData', this.A, 4); g.setIndex(new THREE.BufferAttribute(this.I, 1)); g.index.setUsage(THREE.DynamicDrawUsage);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: 0 }, uNight: { value: 0 } } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; ctx.scene.add(this.mesh);
    this.cols = COL.map((c) => new THREE.Color(c)); this.t = 0; this.ver = -1; this.shown = new Map(); this.spoil = -1;
  }
  pos(n) { return n; }
  update(sim, view, dt) {
    this.mat.uniforms.uT.value = view.time % 1000; this.mat.uniforms.uNight.value = view.night;
    this.t -= dt; const live = sim.trails.stroke; if (this.t > 0 && this.ver === sim.trails.ver && !live) return;
    this.t = .1; this.ver = sim.trails.ver; this.build(sim, Math.max(dt, .016));
  }
  /** Walk the node graph as chains between ends and junctions, and lay a smooth strip along each. */
  build(sim, dt) {
    const T = sim.trails.nodes, seen = new Set(); this.v = 0; this.i = 0; const key = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
    const walk = (a, b) => {
      const c = [a, b]; seen.add(key(a.id, b.id)); let p = a, q = b, guard = 0;
      while (q.l.length === 2 && guard++ < 900) { const o = T.get(q.l[0] === p.id ? q.l[1] : q.l[0]); if (!o || seen.has(key(q.id, o.id))) break; seen.add(key(q.id, o.id)); c.push(o); p = q; q = o; }
      this.strip(c, sim);
    };
    for (const n of T.values()) if (n.l.length !== 2) { if (!n.l.length) this.strip([n], sim); for (const i of n.l) { const o = T.get(i); if (o && !seen.has(key(n.id, i))) walk(n, o); } }
    for (const n of T.values()) if (n.l.length === 2) for (const i of n.l) { const o = T.get(i); if (o && !seen.has(key(n.id, i))) walk(n, o); }
    const g = this.g; g.setDrawRange(0, this.i); for (const k of ['position', 'normal', 'color', 'aData']) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.v * a.itemSize); a.needsUpdate = true; } g.index.clearUpdateRanges(); g.index.addUpdateRange(0, this.i); g.index.needsUpdate = true;
  }
  strip(c, sim) {
    const type = c[0].t, zone = c[0].z, col = this.cols[type];
    // arrows point the way the ants are called: away from the nest
    if (c.length > 1 && zone === 0 && type < 2 && c[0].d > c[c.length - 1].d && c[0].d < 1e8) c.reverse();
    if (c.length === 1) { const n = c[0]; c = [{ ...n, x: n.x - .22 }, { ...n, x: n.x + .22 }]; }
    let along = 0, px = c[0].x, py = c[0].y, start = this.v; const n = c.length, at = (i) => c[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) {
      const p0 = at(i - 1), p1 = c[i], p2 = c[i + 1], p3 = at(i + 2), last = i === n - 2 ? SUB : SUB - 1;
      for (let k = 0; k <= last; k++) {
        if (this.v + 4 > MAXV) return; const t = k / SUB, t2 = t * t, t3 = t2 * t;
        const cr = (a, b, d, e) => .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (3 * b - a - 3 * d + e) * t3), dr = (a, b, d, e) => .5 * ((d - a) + 2 * (2 * a - 5 * b + 4 * d - e) * t + 3 * (3 * b - a - 3 * d + e) * t2);
        const x = cr(p0.x, p1.x, p2.x, p3.x), y = cr(p0.y, p1.y, p2.y, p3.y); let dx = dr(p0.x, p1.x, p2.x, p3.x), dy = dr(p0.y, p1.y, p2.y, p3.y); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        along += Math.hypot(x - px, y - py); px = x; py = y;
        const s = p1.s + (p2.s - p1.s) * t, f = (p1.fresh || 0) + ((p2.fresh || 0) - (p1.fresh || 0)) * t;
        const ends = Math.min(1, (i + t + .35) / 1.3, (n - 1 - i - t + .35) / 1.3), w0 = (type === 3 ? .62 : .26 + .3 * Math.sqrt(s)) * Math.sqrt(Math.max(.1, ends)) * (1 + f * .22);
        const near = zone === 0 ? Math.hypot(x, y - this.map.doorG) / (this.map.up ? .7 : 1.15) : 2, w = near < .8 ? 0 : near < 1.3 ? w0 * Math.sqrt((near - .8) / .5) : w0;
        for (const e of [-1, 1]) this.vert(sim, zone, x - dy * w * e, y + dx * w * e, along, e, s + type * 2, f, col);
      }
    }
    for (let q = start; q + 3 < this.v; q += 2) { const I = this.I; I[this.i++] = q; I[this.i++] = q + 1; I[this.i++] = q + 2; I[this.i++] = q + 1; I[this.i++] = q + 3; I[this.i++] = q + 2; }
  }
  vert(sim, zone, x, y, along, e, s, f, col) {
    const v = this.v++, P = this.P, A = this.A, C = this.C; let X = x, Y, Z;
    if (zone === 0) { const h = groundH(this.map, x, y, sim.spoil); Y = h + .07 + (sim.onCloth(x, y) ? .07 : 0); Z = zOf(this.map, y); if (y < .3 && !this.map.up) Z = -.3; } else { Y = y; Z = this.wall(sim, x, y); }
    P[v * 3] = X; P[v * 3 + 1] = Y; P[v * 3 + 2] = Z; this.N[v * 3 + 1] = 1; C[v * 3] = col.r; C[v * 3 + 1] = col.g; C[v * 3 + 2] = col.b; A[v * 4] = along; A[v * 4 + 1] = e; A[v * 4 + 2] = Math.min(1.99, s % 2) + Math.floor(s / 2) * 2; A[v * 4 + 3] = f;
  }
  wall(sim, x, y) { const a = this.ctx.stage.m.ants; if (a && a.wallZ) { const z = a.wallZ(x, y); if (Number.isFinite(z)) return z + .22; } return sim.nest.isOpen(x, y) ? -NEST_D + .35 : .06; }
  dispose() { this.ctx.scene.remove(this.mesh); this.g.dispose(); this.mat.dispose(); }
}
