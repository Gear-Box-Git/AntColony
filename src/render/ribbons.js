// Scent trails drawn as glossy painted ribbons. Width and colour follow each node's strength, small moving
// symbols say which scent it is, and the ribbon ripples while it is wet paint. The mild scent the gatherers lay by
// themselves is a thin line of pale dots that closes up as more of them walk it.
import * as THREE from 'three';
import { moundH, zOf, NEST_D, HOLE_GLSL } from './space.js';
import { PAL } from './materials.js';

const COL = [PAL.gather, PAL.guard, PAL.dig, PAL.keep, 0xfff0b0], SUB = 3, MAXV = 24000, CAP = [.05, .35, .7, 1.1]; // CAP: angles of the round ends
const VERT = `attribute vec4 aData; attribute vec3 color; varying vec4 vD; varying vec3 vC; varying vec3 vW; varying vec3 vN2;
#include <fog_pars_vertex>
void main(){ vD=aData; vC=color; vN2=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
// aData: x = along, y = across -1..1, z = strength + 2*type (packed), w = wetness (fresh paint)
const FRAG = `uniform float uT; uniform float uNight; uniform float uHole; varying vec4 vD; varying vec3 vC; varying vec3 vW; varying vec3 vN2;
#include <fog_pars_fragment>
${HOLE_GLSL}
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
float sym(vec2 p, float t){
  if(t<.5){ return min(seg(p,vec2(-.16,0.),vec2(.16,0.)),min(seg(p,vec2(.16,0.),vec2(.02,.14)),seg(p,vec2(.16,0.),vec2(.02,-.14)))); }
  if(t<1.5){ vec2 q=vec2(p.x+.02,abs(p.y)); return max(max(q.x-.15,q.y-.14),dot(q-vec2(-.06,.14),normalize(vec2(-1.,1.)))) + .03; }
  if(t<2.5){ return min(seg(p,vec2(-.16,0.),vec2(.16,0.)),min(seg(p,vec2(.16,0.),vec2(.02,.14)),seg(p,vec2(.16,0.),vec2(.02,-.14)))); }
  return min(seg(p,vec2(-.13,-.13),vec2(.13,.13)),seg(p,vec2(-.13,.13),vec2(.13,-.13))); }
void main(){
  float ty=floor(vD.z*.5+.001), s=vD.z-ty*2., e=abs(vD.y);
  float edge=1.-smoothstep(.86,1.,e); if(edge<.02) discard;
  if(uHole>.5 && (ty<2.5 || ty>3.5) && vW.y>.2 && (-vW.z<hole_(vW.x)-.02 || (-vW.z<1.2 && abs(vW.x)<1.5))) discard;   // no paint on thin air: the way in is open, unless keep-out closes it
  if(ty>3.5){ // mild scent: soft dots, joining into a line
    float q=(fract(vD.x/.62)-.5)*.62, dot_=1.-smoothstep(.10,.19,length(vec2(q,vD.y*.17))), line=1.-smoothstep(.35,1.,e);
    gl_FragColor=vec4(vC*mix(1.,.62,uNight), mix(dot_,max(dot_,line*.75),smoothstep(.2,.5,s))*smoothstep(.02,.4,s)*.85);
    #include <colorspace_fragment>
    #include <fog_fragment>
    return;
  }
  vec3 c=mix(vC*.93,vC*1.04,smoothstep(1.,.7,e)); c+=.05*smoothstep(.3,.1,abs(vD.y+.45))*s;
  float gap=2.8, k=vD.x-(ty<2.5?uT*.9:0.), cell=floor(k/gap), u=k-(cell+.5)*gap;
  float d=sym(vec2(u,vD.y*.46),ty), m=1.-smoothstep(.028,.05,d);
  c=mix(c,vC*.52,m*(.30+.45*s));
  // wet paint: a bright bead along the ridge and a glint that runs up the stroke, never a washed-out colour
  float wt=clamp(vD.w,0.,1.), g=pow(.5+.5*sin(vD.x*1.7-uT*8.),6.); c*=1.+.07*wt; c+=vec3(1.,1.,.92)*wt*(.34*smoothstep(.2,.0,abs(vD.y+.42))+.3*g*smoothstep(.85,.1,e));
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
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: 0 }, uNight: { value: 0 }, uHole: { value: this.map.up ? 0 : 1 } } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; ctx.scene.add(this.mesh);
    this.cols = COL.map((c) => new THREE.Color(c)); this.t = 0; this.ver = -1; this.done = new Map(); this.gen = 0; for (let i = 1; i < this.N.length; i += 3) this.N[i] = 1;
  }
  pos(n) { return n; }
  update(sim, view, dt) {
    this.mat.uniforms.uT.value = view.time % 1000; this.mat.uniforms.uNight.value = view.night;
    this.t -= dt; const live = sim.trails.stroke; if (this.t > 0 && this.ver === sim.trails.ver && !live) return;
    this.t = .1; this.ver = sim.trails.ver; this.build(sim, Math.max(dt, .016));
  }
  /** Walk the node graph as chains between ends and junctions, and lay a smooth strip along each. */
  build(sim, dt) {
    const T = sim.trails.nodes, seen = new Set(); this.v = 0; this.i = 0; this.gen++; this.lo = this.li = 1e9; this.hi = this.hix = 0; const key = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
    const walk = (a, b) => {
      const c = [a, b]; seen.add(key(a.id, b.id)); let p = a, q = b, guard = 0;
      while (q.l.length === 2 && !q.door && guard++ < 900) { const o = T.get(q.l[0] === p.id ? q.l[1] : q.l[0]); if (!o || seen.has(key(q.id, o.id))) break; seen.add(key(q.id, o.id)); c.push(o); p = q; q = o; }
      this.strip(c, sim);
    };
    for (const n of T.values()) if (n.l.length !== 2 || n.door) { if (!n.l.length) this.strip([n], sim); for (const i of n.l) { const o = T.get(i); if (o && !seen.has(key(n.id, i))) walk(n, o); } }
    for (const n of T.values()) if (n.l.length === 2) for (const i of n.l) { const o = T.get(i); if (o && !seen.has(key(n.id, i))) walk(n, o); }
    for (const [k, e] of this.done) if (e.gen !== this.gen) this.done.delete(k);
    const g = this.g; g.setDrawRange(0, this.i); const send = (a, lo, hi) => { if (hi <= lo) return; a.addUpdateRange(lo * a.itemSize, (hi - lo) * a.itemSize); a.needsUpdate = true; };   // only what changed travels to the card; three clears the ranges once they are sent
    for (const k of ['position', 'color', 'aData']) send(g.attributes[k], this.lo, this.hi); send(g.index, this.li, this.hix);
  }
  strip(c, sim) {
    const type = c[0].t, zone = c[0].z, col = c[0].c || this.cols[type];
    // arrows point the way the ants are called: away from the nest
    if (c.length > 1 && zone === 0 && type < 2 && c[0].d > c[c.length - 1].d && c[0].d < 1e8) c.reverse();
    if (c.length > 1 && zone === 1 && type < 2 && (c[0].o || c[0].id) > (c[c.length - 1].o || c[c.length - 1].id)) c.reverse(); // inside, the way it was painted
    const S = sim.trails.stroke, tip = S && S.last && Math.hypot(S.hx - S.last.x, S.hy - S.last.y); // while painting, the ribbon reaches right to the brush
    if (tip > .12 && tip < 9) { const v = { x: S.hx, y: S.hy, s: S.last.s, fresh: 1 }; if (c[c.length - 1] === S.last) c = [...c, v]; else if (c[0] === S.last) c = [v, ...c]; }
    const key = c[0].id === undefined || c[c.length - 1].id === undefined ? '' : c[0].id + ':' + c[c.length >> 1].id + ':' + c[c.length - 1].id, old = key && this.done.get(key), sig = key && this.sig(c, sim, old); if (old && !sig) return this.again(old);
    const ids = c; if (c.length === 1) { const n = c[0]; c = [{ ...n, x: n.x - .22, l: null }, { ...n, x: n.x + .22, l: null }]; }
    let along = 0, px = c[0].x, py = c[0].y, start = this.v, is = this.i; const n = c.length, q = this.calm(c), G = this.map.doorG, up = this.map.up;
    for (let i = 0; i < n - 1; i++) {
      const p1 = c[i], p2 = c[i + 1], last = i === n - 2 ? SUB : SUB - 1;
      for (let k = 0; k <= last; k++) {
        if (this.v + 24 > MAXV) return; const t = k / SUB, t2 = t * t, t3 = t2 * t;
        const cr = (a, b, d, e) => .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (3 * b - a - 3 * d + e) * t3), dr = (a, b, d, e) => .5 * ((d - a) + 2 * (2 * a - 5 * b + 4 * d - e) * t + 3 * (3 * b - a - 3 * d + e) * t2);
        const a0 = Math.max(0, i - 1) * 2, a1 = i * 2, a2 = a1 + 2, a3 = Math.min(n - 1, i + 2) * 2; let x = cr(q[a0], q[a1], q[a2], q[a3]), y = cr(q[a0 + 1], q[a1 + 1], q[a2 + 1], q[a3 + 1]); let dx = dr(q[a0], q[a1], q[a2], q[a3]), dy = dr(q[a0 + 1], q[a1 + 1], q[a2 + 1], q[a3 + 1]); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        let atRim = false; // whatever would hang over the hole is folded back to its rim, which leaves a clean edge there
        if (zone === 0 && type !== 3) { const v = y - G, ax = up ? .5 : .98, ay = up ? .5 : v > 0 ? 1.18 : 1.67, r = Math.hypot(x / ax, v / ay); if (r < 1) { const o = c[0].door ? 1 : -1, ux = x + dx * o * (1 - r), uy = v + dy * o * (1 - r), m = Math.hypot(ux / ax, uy / ay) || 1, d = Math.hypot(ux, uy) || 1; x = ux / m; y = G + uy / m; dx = ux / d * o; dy = uy / d * o; atRim = true; } }
        along += Math.hypot(x - px, y - py); px = x; py = y;
        const s = p1.s + (p2.s - p1.s) * t, f = (p1.fresh || 0) + ((p2.fresh || 0) - (p1.fresh || 0)) * t;
        const w = (type === 3 ? .62 : type === 4 ? .2 : .26 + .3 * Math.sqrt(s)) * (1 + f * .16), first = !i && !k, final = i === n - 2 && k === SUB, cap = (first || final) && !((first ? c[0] : c[n - 1]).l?.length > 1) && !atRim;
        const row = (o, wd) => { for (const e of [-1, 1]) this.vert(sim, zone, x + dx * o - dy * wd * e, y + dy * o + dx * wd * e, along + o, e, s + type * 2, f, col); };
        if (cap && first) for (const a of CAP) row(-w * Math.cos(a), w * Math.sin(a));
        row(0, w); if (cap && final) for (let a = CAP.length; a--;) row(w * Math.cos(CAP[a]), w * Math.sin(CAP[a]));
      }
    }
    this.join(start);
    this.wrote(start, is); if (!key) return; const n3 = this.v - start; this.done.set(key, { ...sig, n: ids.length, gen: this.gen, at: start, ix: is, v: n3, P: this.P.slice(start * 3, this.v * 3), A: this.A.slice(start * 4, this.v * 4), col });
  }
  /** What a finished strip was made from. Null when it still looks the same, so it need not be made again: strength fades slowly, a few hundredths at a time are enough. */
  sig(c, sim, old) {
    const n = c.length, z = c[0].z, ants = this.ctx.stage.m.ants, wall = z === 1 && ants && ants.wallZ, cloth = sim.picnic ? 1 : 0; let same = old && old.n === n && (z === 1 || (Math.abs(old.spoil - sim.spoil) < 3 && old.cloth === cloth));
    if (same) { const d = old.d; for (let i = 0; i < n; i++) { const q = c[i], k = i * 4, f = q.fresh || 0; if (d[k] !== q.id || Math.abs(d[k + 1] - q.s) > .025 || Math.abs(d[k + 2] - f) > .05 || (d[k + 2] > 0 && !f) || d[k + 3] !== q.l.length + (q.door ? 9 : 0)) { same = false; break; } } }
    const S = this.ctx.stage.m.soil, dug = !wall || !S ? 0 : S.act.length ? -1 : S.dugVer;   // -1: earth is still moving somewhere
    if (same && wall && (old.dug !== dug || dug < 0)) { const P = old.P; for (let k = 0; k < P.length; k += 3) if (Math.abs(P[k + 2] - ants.wallZ(P[k], P[k + 1]) - .22) > .02) { same = false; break; } if (same) old.dug = dug; }
    if (same) return null; const d = new Float64Array(n * 4); for (let i = 0; i < n; i++) { const q = c[i], k = i * 4; d[k] = q.id; d[k + 1] = q.s; d[k + 2] = q.fresh || 0; d[k + 3] = q.l.length + (q.door ? 9 : 0); } return { d, spoil: sim.spoil, cloth, dug };
  }
  /** Lay a finished strip down again. Mostly it is already where it belongs. */
  again(e) {
    const v = this.v, i = this.i, kept = e.gen === this.gen - 1 && e.at === v && e.ix === i; if (v + e.v > MAXV) return; e.gen = this.gen; e.at = v; e.ix = i; this.v = v + e.v; if (kept) { this.i = i + Math.max(0, e.v / 2 - 1) * 6; return; }
    this.P.set(e.P, v * 3); this.A.set(e.A, v * 4); const C = this.C, c = e.col; for (let k = v * 3, z = this.v * 3; k < z; k += 3) { C[k] = c.r; C[k + 1] = c.g; C[k + 2] = c.b; } this.join(v); this.wrote(v, i);
  }
  join(v) { const I = this.I; for (let q = v; q + 3 < this.v; q += 2) { I[this.i++] = q; I[this.i++] = q + 1; I[this.i++] = q + 2; I[this.i++] = q + 1; I[this.i++] = q + 3; I[this.i++] = q + 2; } }
  wrote(v, i) { this.lo = Math.min(this.lo, v); this.hi = Math.max(this.hi, this.v); this.li = Math.min(this.li, i); this.hix = Math.max(this.hix, this.i); }
  /** Node positions with small jitters and hard corners eased out; the two ends stay where they are. */
  calm(c) {
    const n = c.length, q = (this.q ||= new Float32Array(4096)); for (let i = 0; i < n; i++) { q[i * 2] = c[i].x; q[i * 2 + 1] = c[i].y; }
    for (let k = 0; k < 3; k++) { let ax = q[0], ay = q[1]; for (let i = 1; i < n - 1; i++) { const x = q[i * 2], y = q[i * 2 + 1]; q[i * 2] = x * .5 + (ax + q[i * 2 + 2]) * .25; q[i * 2 + 1] = y * .5 + (ay + q[i * 2 + 3]) * .25; ax = x; ay = y; } }
    return q;
  }
  vert(sim, zone, x, y, along, e, s, f, col) {
    const v = this.v++, P = this.P, A = this.A, C = this.C; let X = x, Y, Z;
    if (zone === 0) { const h = moundH(this.map, x, y, sim.spoil); Y = h + .07 + (this.map.up ? 0 : .13 * Math.exp(-(x * x + (y - this.map.doorG) ** 2) / 5)) + (sim.onCloth(x, y) ? .07 : 0); Z = zOf(this.map, y); if (y < .3 && !this.map.up) Z = -.3; } else { Y = y; Z = this.wall(sim, x, y); }
    P[v * 3] = X; P[v * 3 + 1] = Y; P[v * 3 + 2] = Z; C[v * 3] = col.r; C[v * 3 + 1] = col.g; C[v * 3 + 2] = col.b; A[v * 4] = along; A[v * 4 + 1] = e; A[v * 4 + 2] = Math.min(1.99, s % 2) + Math.floor(s / 2) * 2; A[v * 4 + 3] = f;
  }
  wall(sim, x, y) { const a = this.ctx.stage.m.ants; if (a && a.wallZ) { const z = a.wallZ(x, y); if (Number.isFinite(z)) return z + .22; } return sim.nest.isOpen(x, y) ? -NEST_D + .35 : .06; }
  dispose() { this.ctx.scene.remove(this.mesh); this.g.dispose(); this.mat.dispose(); }
}
