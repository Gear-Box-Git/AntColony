// The cut face of the nest: soil, tunnels, flood water, buried things, dig plans.
// One displaced plane reads a small distance field that is recomputed only where ants dug.
import * as THREE from 'three';
import { NW, NH, CELL, CW, CH, CCELL, WX } from '../sim/constants.js';
import { inRoom, resample, FLOOR, INF } from '../sim/nest.js';
import { NEST_D, SHAFT, moundH } from './space.js';
import { lin, hash, clamp, sm, getNoise, freeNoise, Pool, tint, merge, lump, ball, tube, toy } from './nestkit.js';

const FAR = 2.1, R = 17;                    // distances are kept up to FAR units (R cells)
const GRID_H = NH * CELL, half = THREE.DataUtils.toHalfFloat;
const MINT = 0x8ff5e6, NOPE = 0xff5a5a, DOT = 0x9fe6ff;
const SOILS = { lawn: 0, compost: 1, wood: 2, wall: 3 };
// glow colour inside each kind of room, tunnels, and rival tunnels (tint 1..3)
const ROOM_GLOW = { queen: 0xffa850, nursery: 0xff9a68, larder: 0xffac58, dew: 0xf79a3c, farm: 0x9db98a, post: 0xf59a55 };
const TUNNEL = [0xb8703f, 0x8d7aa0, 0xa368a8, 0x84935a];

const COMMON = /* glsl */`
uniform sampler2D tF, tG, tN; uniform float uTime, uNight, uStorm, uSpoil, uWater;
#define ND ${NEST_D.toFixed(2)}
vec4 fieldAt(vec2 p){
  vec4 f = texture2D(tF, vec2((p.x+${WX.toFixed(1)})/${(WX * 2).toFixed(1)}, (p.y-(Y0))/${GRID_H.toFixed(1)}));
  #if UP
  f.x = min(f.x, p.y-.2);                   // a doorstep: the hole does not go on below the ground
  #endif
  return f;
}
vec2 slopeAt(vec2 p){ float e=.16; return vec2(fieldAt(p+vec2(e,0.)).x-fieldAt(p-vec2(e,0.)).x, fieldAt(p+vec2(0.,e)).x-fieldAt(p-vec2(0.,e)).x)/(2.*e); }
// Openings are drawn a little wider than they were dug, and floors wider still, which makes a ledge to stand on.
float wide(float s, vec2 g){ return s + .2 + .32*clamp(g.y,0.,1.); }
// Roofs and sides turn in quickly, floors slope gently.
float runOf(vec2 g){ return mix(1.,1.36,smoothstep(-.1,.7,g.y)); }
float depthAt(float t, vec2 g){ float u=clamp(t/runOf(g),0.,1.); u=1.-(1.-u)*(1.-u); return ND*u*u*(3.-2.*u); }
`;
const LAWN_H = /* glsl */`
float ss(float a,float b,float v){ float t=clamp((v-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
float landH(float x,float g){               // the same as moundH in space.js
  float h=sin(x*.3)*.05, k=min(1.,uSpoil/260.), d=length(vec2(x,g-DOORG)), Rr=2.9+k*.9, H=.75+k*.75;
  h += (sin(x*.21+1.3)*cos(g*.24)*.22+sin(x*.53+g*.37)*.08)*ss(1.,6.,g);
  float m=exp(-(d*d)/(Rr*Rr*.42))*H*1.25;
  return h*ss(2.,5.,d)+m;
}
`;

// ---- what each soil looks like where nobody has dug ----
const FACE = [/* lawn */`
  float d = -p.y + (n2.a-.5)*1.5 + sin(p.x*.21)*.5;
  col = mix(${lin(0xde7552)}, ${lin(0xd06650)}, smoothstep(0.,6.5,d));
  col = mix(col, ${lin(0xbe5558)}, smoothstep(6.6,7.5,d));
  col = mix(col, ${lin(0xa84c5e)}, smoothstep(8.,13.5,d));
  col = mix(col, ${lin(0x884864)}, smoothstep(13.8,14.9,d));
  col = mix(col, ${lin(0x70405e)}, smoothstep(16.,24.,d));
  col = mix(col, ${lin(0x573450)}, smoothstep(24.6,26.,d));
  lip = mix(${lin(0xffbc88)}, ${lin(0xf0a684)}, smoothstep(6.,20.,d)); bump = .62;`,
/* compost */`
  float d = -p.y + (n2.a-.5)*2. + sin(p.x*.17+1.)*.6;
  col = mix(${lin(0x7d4a30)}, ${lin(0x6b3a30)}, smoothstep(0.,6.,d));
  col = mix(col, ${lin(0x5d2f36)}, smoothstep(6.5,7.6,d));
  col = mix(col, ${lin(0x4c2740)}, smoothstep(9.,17.,d));
  col = mix(col, ${lin(0x44233f)}, smoothstep(18.,20.,d));
  col *= (.86+.4*n2.b)*(.84+.4*smoothstep(.42,.75,n1.b)*smoothstep(.3,.6,n2.a));                       // crumbly, with paler bits of fibre
  col = mix(col, ${lin(0x9a6440)}, smoothstep(.6,.9,n3.b)*.26*smoothstep(.42,.7,n2.a));
  lip = mix(${lin(0xe0a566)}, ${lin(0xc98a68)}, smoothstep(6.,20.,d)); bump = 1.;`,
/* wood */`
  float wob = (n2.a-.5)*1.5, hw = halfW(p.y), edge = hw-abs(p.x);
  vec2 q = vec2(p.x*1.02+wob+sin(p.y*.16)*.8, (p.y-15.)*.2);
  vec2 k1 = p-vec2(-7.6,20.5), k2 = p-vec2(8.8,11.2);          // two knots bend the grain round them
  float r = length(q)*1.1+2.6*exp(-dot(k1,k1*vec2(.6,.14)))+2.2*exp(-dot(k2,k2*vec2(.7,.17))), w = fract(r), line = smoothstep(.35,.86,w)*(1.-smoothstep(.86,1.,w));
  float fine = texture2D(tN, vec2(p.x*.42+wob*.1, p.y*.018)).b;
  col = mix(${lin(0xf0b670)}, ${lin(0xd98e4b)}, smoothstep(.1,.9,w)*.75);
  col = mix(col, ${lin(0xb8683a)}, line*.6);
  col *= .84+.32*fine;
  float kn = min(length(k1*vec2(1.,.62)), length(k2*vec2(1.05,.66)));
  col = mix(col, ${lin(0x8c4228)}, (1.-smoothstep(.45,.85,kn))*.85); col = mix(col, ${lin(0x5e2a24)}, 1.-smoothstep(.12,.3,kn));
  col = mix(col, ${lin(0xb8693f)}, smoothstep(8.,0.,p.y)*.5);
  col = mix(col, ${lin(0x8a4530)}, smoothstep(1.7,.3,edge)*.8); // darker towards the bark
  relief = -line*.022 + fine*.02;
  lip = ${lin(0xffdc9c)}; bump = .16;`,
/* wall */`
  float bay = 9.6, bi = floor((p.x+4.8)/bay), bx = p.x+4.8-bi*bay-bay*.5, stud = smoothstep(.86,.8,abs(abs(bx)-4.8)), kind = step(.5,fract(sin(bi*12.7+3.1)*43.7));
  // bricks
  float row = floor(p.y/1.24); vec2 b = vec2(p.x/3.1+mod(row,2.)*.5+bi*.3, p.y/1.24), f = fract(b); float id = fract(sin(dot(vec2(floor(b.x),row),vec2(12.9,78.2)))*437.5);
  vec2 e = min(f,1.-f)*vec2(3.1,1.24); float ed = min(e.x,e.y)+(n1.b-.5)*.1, br = smoothstep(.045,.17,ed);
  vec3 bc = mix(${lin(0xb8485a)}, ${lin(0xd97068)}, id); bc = mix(bc, ${lin(0x8e3a5c)}, step(.78,id)*.8);
  vec3 bricks = mix(${lin(0xe7a99a)}, bc*(.86+.28*n1.b), br); float bh = br*.09;
  // lath with plaster keys squeezed between
  float lr = p.y/.82, lf = fract(lr), li = floor(lr), le = min(lf,1.-lf)*.82, lb = smoothstep(.05,.13,le);
  float wg = texture2D(tN, vec2(p.x*.03+li*.37, p.y*.5)).b;
  vec3 lc = mix(${lin(0xd99a62)}, ${lin(0xb97048)}, fract(sin(li*7.7+bi)*91.3))*(.8+.4*wg);
  vec3 laths = mix(${lin(0xf0c2b0)}*(.8+.3*n1.b), lc, lb); float lh = lb*.07;
  col = mix(bricks, laths, kind); relief = mix(bh, lh, kind); bump = mix(.3,.12,kind);
  // big sheets of old plaster still hang on
  float pl = smoothstep(.0,.03, n2.a+ (n1.a-.5)*.16 -.585+.12*sin(p.x*.4+p.y*.23)); vec3 pc = mix(${lin(0xf0a596)}, ${lin(0xdc8390)}, n2.b);
  float crack = smoothstep(.035,.0,abs(n3.a-.5))*.5; pc *= 1.-crack*.5;
  col = mix(col, pc, pl); relief = mix(relief, .13-crack*.03, pl); bump = mix(bump,.16,pl);
  // studs
  float sg = texture2D(tN, vec2(p.x*.36+bi*.2, p.y*.02)).b; vec3 sc = mix(${lin(0xe09a55)}, ${lin(0xb5683c)}, smoothstep(.3,.75,sg));
  float se = smoothstep(.0,.1,.86-abs(abs(bx)-4.8)); sc *= .7+.3*se;
  col = mix(col, sc, stud); relief = mix(relief, .1+.08*se+sg*.02, stud); bump = mix(bump,.1,stud);
  // wallpaper above the torn edge
  float tear = 34.75+(n1.a-.5)*1.4+(n2.b-.5)*.5, wp = smoothstep(tear,tear+.04,p.y); vec2 wc = vec2(fract(p.x/2.4)-.5, fract(p.y/2.4+floor(p.x/2.4)*.5)-.5)*2.4;
  float stripe = step(.5,fract(p.x/2.4)); vec3 wcCol = mix(${lin(0x9a3a63)}, ${lin(0xb04a70)}, stripe); float dt = length(wc), pet = .36+.1*cos(atan(wc.y,wc.x)*5.);
  wcCol = mix(wcCol, ${lin(0xffc59a)}, 1.-smoothstep(pet-.02,pet+.02,dt)); wcCol = mix(wcCol, ${lin(0xffe9b8)}, 1.-smoothstep(.13,.16,dt));
  wcCol = mix(wcCol, ${lin(0xffe8d4)}, 1.-smoothstep(tear+.1,tear+.22,p.y));
  col = mix(col, wcCol, wp); relief = mix(relief, .2, wp); bump = mix(bump,.05,wp);
  // skirting board, painted, with a bead along the top
  float sk = smoothstep(2.98,2.92,p.y); vec3 kc = mix(${lin(0xffe6cf)}, ${lin(0xf3b9a6)}, smoothstep(1.2,0.,p.y)*.7);
  float bead = smoothstep(.0,.07,abs(p.y-2.42)); kc *= .72+.28*bead; kc *= .95+.1*n1.a;
  col = mix(col, kc, sk); relief = mix(relief, .02*bead, sk); bump = mix(bump,.04,sk); smoothy = sk;
  lip = mix(${lin(0xffc79c)}, ${lin(0xfff0dc)}, sk*.8);`];

const VERT = /* glsl */`
#if SOIL==2
float halfW(float y){ return 13.2+8.*exp(-max(0.,y)/3.2)+sin(y*.35)*.7+max(0.,y-27.)*.5; }
#endif
`;

export class Soil {
  constructor(ctx) {
    this.ctx = ctx; const map = (this.map = ctx.map), sim = ctx.sim; this.up = map.up; this.y0 = sim.nest.y0; this.soil = SOILS[map.soil] ?? 0; this.nest = null;
    this.res = ctx.quality === 'low' ? 14 : ctx.quality === 'medium' ? 20 : 32;
    this.group = new THREE.Group(); this.group.name = 'soil'; ctx.scene.add(this.group);
    // field: signed distance to the edge (+ inside), plan, reachable by water
    const n = NW * NH; this.tgt = new Float32Array(n).fill(-FAR); this.cur = new Float32Array(n).fill(-FAR); this.seen = new Uint8Array(n);
    this.plan = new Uint8Array(n); this.planCur = new Float32Array(n);
    this.buf = new Uint16Array(n * 4); this.tex = new THREE.DataTexture(this.buf, NW, NH, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.live = false; this.full = false; this.tex.onUpdate = () => { this.live = true; this.full = false; };
    this.wa = new Float32Array(n); this.wb = new Float32Array(n);
    this.act = []; this.rects = [];
    // slow, soft map of glow colours on the coarse grid
    const m = CW * CH; this.gT = new Float32Array(m * 4); this.gC = new Float32Array(m * 4); this.gW = new Float32Array(m * 5); this.gV = new Float32Array(m * 5); this.occ = new Uint8Array(m); this.occT = new Uint8Array(m); this.occR = new Uint8Array(m);
    this.gBuf = new Uint8Array(m * 4); this.gTex = new THREE.DataTexture(this.gBuf, CW, CH); this.gTex.colorSpace = THREE.SRGBColorSpace; this.gTex.magFilter = this.gTex.minFilter = THREE.LinearFilter;
    this.glowT = 0; this.glowSig = -1; this.gLive = 0; this.glowDirty = true;
    this.un = { tF: { value: this.tex }, tG: { value: this.gTex }, tN: { value: getNoise() }, uTime: { value: 0 }, uNight: { value: 0 }, uStorm: { value: 0 }, uSpoil: { value: sim.spoil }, uWater: { value: -1e4 } };
    this.defs = { SOIL: this.soil, UP: this.up ? 1 : 0, Y0: this.y0.toFixed(1), DOORG: map.doorG.toFixed(2), SHAFT: SHAFT.toFixed(2) };
    this.makeFace(); this.makeDecor(); this.makePlans(); this.makeWater(); if (this.soil === 2) this.makeBark(); if (this.soil === 3) this.makeCurls();
    this.read(sim.nest, true);
  }

  // ---- the face ----
  makeFace() {
    const patch = (n) => { const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i / n, j / n, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setIndex(ix); return g; };
    const mat = (this.faceMat = new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0, envMapIntensity: .3 })); mat.defines = { ...mat.defines, ...this.defs };
    mat.customProgramCacheKey = () => 'soil' + this.soil;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.un);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iRect; varying vec2 vP; varying float vZ;\n${COMMON}\n#if !UP\n${LAWN_H}\n#endif\n${VERT}`)
        .replace('#include <begin_vertex>', /* glsl */`
        vec2 p = iRect.xy + position.xy*iRect.zw;
        #if SOIL==2
        p.x = clamp(p.x, -halfW(p.y)+.3, halfW(p.y)-.3);
        #endif
        #if !UP
        if (iRect.y > -1.5) p.y = mix(-1., landH(p.x,0.), position.y);
        #endif
        float dz = 0.;
        if (iRect.z < 5.) { vec4 f = fieldAt(p); vec2 g = slopeAt(p); dz = depthAt(wide(f.x, g), g); }
        #if !UP
        dz *= mix(1., SHAFT, smoothstep(-2.4,-.3,p.y));                    // the shaft widens towards the light ...
        if (iRect.y > -1.5) p.y = mix(-1., landH(p.x,dz)-.012, position.y); // ... and its walls run all the way up to the rim of the mound
        #endif
        vP = p; vZ = dz;
        #if SOIL==3
        dz -= .26*smoothstep(3.06,2.94,p.y)*(1.-smoothstep(0.,.3,dz));
        #endif
        vec3 transformed = vec3(p, -dz);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; varying float vZ;\n${COMMON}\n${VERT}`)
        .replace('#include <map_fragment>', /* glsl */`
        vec2 p = vP; vec4 F = fieldAt(p); vec2 g = slopeAt(p); float t = wide(F.x,g), run = runOf(g), u = clamp(t/run,0.,1.), w1 = 1.-(1.-u)*(1.-u), dep = ND*12.*w1*(1.-w1)*(1.-u)/run;
        vec4 n1 = texture2D(tN, p*.15), n2 = texture2D(tN, p.yx*vec2(.021,.027)+.37), n3 = texture2D(tN, p*.31+.2), gl = texture2D(tG, vec2((p.x+${WX.toFixed(1)})/${(WX * 2).toFixed(1)}, (p.y-(Y0))/${GRID_H.toFixed(1)}));
        vec3 col, lip; float bump = .5, relief = 0., smoothy = 0.;
        ${FACE[this.soil]}
        float open = smoothstep(.02,.3,t);                       // 0 on the face, 1 in the hole
        float grain = (n1.b-.5)*.34+(n3.b-.5)*.3;
        // thick pale fuzzy lip round every opening
        float o = -t-grain*.55, lp = exp(-max(0.,o)*max(0.,o)*4.3)*smoothstep(1.25,.6,o), rimd = smoothstep(1.7,.7,o)*(1.-open);
        col *= 1.-.2*rimd;
        col *= mix(1., .78+.44*n1.b, step(.2,bump));
        vec3 face = mix(col, mix(col*1.25, lip, smoothstep(.15,.75,lp))*(.84+.34*n3.b), min(1.,lp*1.15));
        // inside: glowing back wall, coral floor, darker roof
        float room = gl.a, back = smoothstep(.45,.95,t), up = clamp(g.y,0.,1.)*(1.-smoothstep(.75,1.2,t)), dn = clamp(-g.y,0.,1.)*(1.-smoothstep(.35,.9,t));
        vec3 warm = gl.rgb, floorC = mix(warm, ${lin(this.soil === 2 ? 0xd9764a : 0xe06a58)}, .62);
        vec3 inn = warm*(.86+.3*n2.b)*(.93+.16*n1.b);
        inn = mix(inn, floorC*(.86+.28*n1.b), up*.9); inn *= 1.-.2*dn;
        inn *= mix(.8,1.,smoothstep(.3,1.4,t));
        diffuseColor.rgb = mix(face, inn, open);
        // planned digging: a cool veil
        float veil = smoothstep(.2,.8,F.y)*(1.-open); diffuseColor.rgb = mix(diffuseColor.rgb, ${lin(0x7c7f96)}, veil*.62);
        // bad weather and night
        vec3 cold = vec3(dot(diffuseColor.rgb,vec3(.3,.5,.2)))*mix(vec3(.85,.62,.98),vec3(.86,.68,.5),lp); diffuseColor.rgb = mix(diffuseColor.rgb, cold*.78, uStorm*(1.-open*.8)*.5); diffuseColor.rgb *= 1.-.22*uNight*(1.-open);
        float wetl = smoothstep(uWater+.5,uWater-.1,p.y)*open; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.5,.66,.9), wetl);
        float glowing = open*(.62+.38*back)*(.16+.5*room)*(1.-wetl*.7)*(1.-.35*dn);
        `)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.82,.62,open), .35, smoothy*(1.-open));')
        .replace('#include <normal_fragment_maps>', /* glsl */`
        { vec2 b = (n1.rg-.5)*2.; vec2 b2 = (n3.rg-.5)*2.; float a = bump*mix(1.,.34,open)*(1.-.45*lp*(1.-open));
          vec3 N = vec3(dep*g*mix(.36,.55,up) + (b*.8+b2*.35)*a, 1.); N.y = max(N.y, -.42);   // roofs would mirror the green lawn light
          #if SOIL>1
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), vn = vec3(0.,0.,1.); float hx = dFdx(relief), hy = dFdy(relief); vec3 r1 = cross(dpy,vn), r2 = cross(vn,dpx); float det = dot(dpx,r1);
          vec2 rg = (sign(det)*(hx*r1+hy*r2)).xy/max(1e-6,abs(det)); N.xy -= clamp(rg,-1.3,1.3)*(1.-open)*(1.-lp);
          #endif
          normal = normalize((viewMatrix*vec4(normalize(N),0.)).xyz); }`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += warm*warm*glowing*(1.+.35*uNight+.25*uStorm)*(1.-.7*up) + lip*lp*(1.-open)*.06 + warm*dn*open*.07;`);
    };
    // chunks of 4x4 units: fine ones where something is dug, single quads elsewhere
    const max = 700; this.fine = patch(this.res); this.flat = patch(1); this.rim = patch(32); this.meshes = [];   // rim: the mouth of the nest always stays fine, it has to meet the ground exactly
    for (const g of [this.fine, this.flat, this.rim]) { g.setAttribute('iRect', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); this.meshes.push(m); }
    // from further away the same chunks need fewer triangles
    this.fines = [this.fine, ...[.62, .42].map((k) => { const g = patch(Math.max(8, Math.round(this.res * k))); g.setAttribute('iRect', this.fine.attributes.iRect); g.instanceCount = 0; return g; })];
    this.busy = new Uint8Array(16 * 9); this.cullKey = NaN; this.nds = [new THREE.Vector3(), new THREE.Vector3()];
  }
  /** Fill the two instance lists with the chunks the camera can see. */
  cull(view) {
    const cam = view.camera; if (!cam) return; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const v = this.nds[0], o = cam.position;
    for (let c = 0; c < 4; c++) {
      v.set(c & 1 ? 1 : -1, c & 2 ? 1 : -1, .5).unproject(cam).sub(o);
      for (let q = 0; q < 2; q++) { const z = q ? -NEST_D - .2 : .5; let k = v.z < -1e-4 ? (z - o.z) / v.z : 400; k = Math.min(k, 400); if (k < 0) k = 400; const X = o.x + v.x * k, Y = o.y + v.y * k; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    }
    const key = Math.round(x0 * 8) + Math.round(x1 * 8) * 1009 + Math.round(y0 * 8) * 700001 + Math.round(y1 * 8) * 81000001 + this.busyVer * .137; if (key === this.cullKey) return; this.cullKey = key;
    const A = this.fine.attributes.iRect, B = this.flat.attributes.iRect, C = this.rim.attributes.iRect; let a = 0, b = 0, d = 0;
    const hit = (x, y, w, h) => x < x1 && x + w > x0 && y < y1 && y + h > y0;
    const put = (fine, x, y, w, h) => { if (!hit(x, y, w, h + (this.up ? 0 : y === -1 ? 3 : 0))) return; if (fine && x >= -4 && x < 4 && (this.up ? y === 0 : y >= -4)) C.setXYZW(d++, x, y, w, h); else if (fine) A.setXYZW(a++, x, y, w, h); else B.setXYZW(b++, x, y, w, h); };
    const lo = this.up ? -4 : -64, hi = this.up ? 64 : 0;
    for (let y = lo; y < hi; y += 4) for (let x = -64; x < 64; x += 4) {
      const i = (x + 32) >> 2, j = Math.floor((y - this.y0) / 4), f = i >= 0 && i < 16 && j >= 0 && j < 9 && this.busy[j * 16 + i], top = !this.up && y === -4;
      const base = this.soil === 3 && y === 0 && i >= 0 && i < 16;   // the skirting board needs real thickness
      if (this.soil === 2 && Math.abs(x + 2) > this.map.halfWidth(Math.max(0, y)) + 8) continue;
      if (this.soil === 2 && !f) { put(1, x, y, 4, 4); continue; }     // the trunk edge curves
      put(f || base, x, y, f || base ? 4 : 4, top ? 3 : 4); if (top) put(1, x, -1, 4, 1);
    }
    for (const [g, n] of [[this.fine, a], [this.flat, b], [this.rim, d]]) { g.instanceCount = n; g.attributes.iRect.needsUpdate = true; }
    this.meshes[0].visible = a > 0; this.meshes[1].visible = b > 0; this.meshes[2].visible = d > 0; for (const g of this.fines) g.instanceCount = a;
    for (const { m, items, all, tone } of this.decor) {   // pack the buried things that are in view to the front
      const M = m.instanceMatrix.array, T = m.instanceColor && m.instanceColor.array; let n = 0;
      for (let i = 0; i < items.length; i++) { const it = items[i], r = it.root ? 5 : it.r * 1.6 + .2; if (!it.on || it.x + r < x0 || it.x - r > x1 || it.y + r < y0 || it.y - r > y1) continue; for (let q = 0; q < 16; q++) M[n * 16 + q] = all[i * 16 + q]; if (T) for (let q = 0; q < 3; q++) T[n * 3 + q] = tone[i * 3 + q]; n++; }
      m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; if (T) m.instanceColor.needsUpdate = true; }
    }
  }

  // ---- reading what was dug ----
  read(nest, all = false) {
    this.nest = nest; const D = nest.D; let r = nest.dirty; nest.dirty = null; if (all) r = [0, 0, NW - 1, NH - 1]; if (!r) return;
    const i0 = Math.max(0, r[0]), j0 = Math.max(0, r[1]), i1 = Math.min(NW - 1, r[2]), j1 = Math.min(NH - 1, r[3]);
    // the dirty box can span two far away digs, so look for what really changed in blocks of 16
    this.rects.length = 0;
    if (all) { this.seen.set(D); this.rects.push([0, 0, NW - 1, NH - 1]); }
    else for (let bj = j0 >> 4; bj <= j1 >> 4; bj++) for (let bi = i0 >> 4; bi <= i1 >> 4; bi++) {
      let ch = false; for (let j = bj * 16; j < bj * 16 + 16; j++) for (let k = j * NW + bi * 16, e = k + 16; k < e; k++) if (this.seen[k] !== D[k]) { this.seen[k] = D[k]; ch = true; }
      if (!ch) continue; const a = bi * 16, b = bj * 16; let q = this.rects.find((o) => a <= o[2] + 17 && a + 15 >= o[0] - 17 && b <= o[3] + 17 && b + 15 >= o[1] - 17);
      if (q) { q[0] = Math.min(q[0], a); q[1] = Math.min(q[1], b); q[2] = Math.max(q[2], a + 15); q[3] = Math.max(q[3], b + 15); } else this.rects.push([a, b, a + 15, b + 15]);
    }
    for (const q of this.rects) { this.tally(q[0], q[1], q[2], q[3]); this.measure(q[0], q[1], q[2], q[3], all); }
    if (this.rects.length) { this.glowDirty = true; this.dugVer = (this.dugVer || 0) + 1; this.checkDecor(all); }
  }
  /** Signed distance to the edge of the dug area, softened, for everything near a changed box. */
  measure(a, b, c, d, now) {
    const D = this.nest.D, A = this.wa, B = this.wb, m = R + 5;
    const i0 = Math.max(0, a - m), j0 = Math.max(0, b - m), i1 = Math.min(NW - 1, c + m), j1 = Math.min(NH - 1, d + m);
    const I0 = Math.max(0, i0 - R), J0 = Math.max(0, j0 - R), I1 = Math.min(NW - 1, i1 + R), J1 = Math.min(NH - 1, j1 + R);
    for (let j = J0; j <= J1; j++) {          // along rows: how far to a cell of the other kind
      const o = j * NW; let run = R; for (let i = I0; i <= I1; i++) { run = i > I0 && D[o + i] !== D[o + i - 1] ? 1 : Math.min(R, run + 1); A[o + i] = run; }
      run = R; for (let i = I1; i >= I0; i--) { run = i < I1 && D[o + i] !== D[o + i + 1] ? 1 : Math.min(R, run + 1); if (run < A[o + i]) A[o + i] = run; }
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * NW + i, v = D[k]; let best = A[k] * A[k];
      for (let q = 1; q < R && q * q < best; q++) for (let s = -1; s <= 1; s += 2) { const J = j + s * q; if (J < J0 || J > J1) continue; const kk = J * NW + i, h = D[kk] === v ? A[kk] : 0, e = h * h + q * q; if (e < best) best = e; }
      const e = Math.min(FAR, (Math.sqrt(best) - .5) * CELL); B[k] = v ? e : -e;
    }
    // two box blurs take the steps out
    for (let pass = 0; pass < 2; pass++) {
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = j * NW; A[o + i] = (B[o + Math.max(i0, i - 2)] + B[o + Math.max(i0, i - 1)] + B[o + i] + B[o + Math.min(i1, i + 1)] + B[o + Math.min(i1, i + 2)]) * .2; }
      for (let j = j0; j <= j1; j++) { const p = Math.max(j0, j - 2) * NW, q = Math.max(j0, j - 1) * NW, r = Math.min(j1, j + 1) * NW, s = Math.min(j1, j + 2) * NW, o = j * NW; for (let i = i0; i <= i1; i++) B[o + i] = (A[p + i] + A[q + i] + A[o + i] + A[r + i] + A[s + i]) * .2; }
    }
    // the outer ring was only there to feed the blur
    const u0 = i0 ? i0 + 5 : 0, v0 = j0 ? j0 + 5 : 0, u1 = i1 < NW - 1 ? i1 - 5 : i1, v1 = j1 < NH - 1 ? j1 - 5 : j1;
    for (let j = v0; j <= v1; j++) for (let k = j * NW + u0, e = j * NW + u1; k <= e; k++) { this.tgt[k] = B[k]; if (now) { this.cur[k] = B[k]; } }
    this.wake(u0, v0, u1, v1);
    for (let j = v0 >> 5; j <= v1 >> 5; j++) for (let i = u0 >> 5; i <= u1 >> 5; i++) {   // which chunks need fine triangles
      let f = 0; for (let y = j * 32; y < j * 32 + 32 && !f; y += 1) for (let k = y * NW + i * 32, e = k + 32; k < e; k++) if (this.tgt[k] > -.6) { f = 1; break; }
      // neighbours share an edge, so keep a one cell margin
      const k = j * 16 + i; if (f && !this.busy[k]) { this.busy[k] = 1; this.busyVer = (this.busyVer || 0) + 1; }
    }
  }
  /** Remember a box that still has to ease into place. Digs far apart stay separate boxes. */
  wake(a, b, c, d) {
    for (const q of this.act) if (a <= q[2] && c >= q[0] && b <= q[3] && d >= q[1]) { q[0] = Math.min(q[0], a); q[1] = Math.min(q[1], b); q[2] = Math.max(q[2], c); q[3] = Math.max(q[3], d); return; }
    this.act.push([a, b, c, d]);
  }
  /** Ease the drawn field towards the measured one and send the changed rows to the card. */
  flow(dt, now) { if (!this.act.length) return; // a whole-picture upload may wait for many frames while the camera looks away: no part may replace it
    if (this.tex.updateRanges.length > 3000) this.full = true; if (!this.live || this.full) this.tex.clearUpdateRanges(); for (let i = this.act.length - 1; i >= 0; i--) if (this.ease(this.act[i], dt, now)) this.act.splice(i, 1); this.tex.needsUpdate = true; }
  ease(q, dt, now) {
    const k0 = now ? 1 : 1 - Math.exp(-dt * 11), { tgt, cur, plan, planCur, buf } = this; let max = 0; const D = this.nest.D, wet = this.wet;
    for (let j = q[1]; j <= q[3]; j++) for (let k = j * NW + q[0], e = j * NW + q[2]; k <= e; k++) {
      const a = tgt[k] - cur[k], b = plan[k] * (1 - D[k]) - planCur[k]; if (a > max) max = a; else if (-a > max) max = -a; if (b * .5 > max) max = b * .5; else if (-b * .5 > max) max = -b * .5;
      cur[k] += a * k0; planCur[k] += b * k0; buf[k * 4] = half(cur[k]); buf[k * 4 + 1] = half(planCur[k]);
    }
    const t = this.tex; if (this.live && !this.full) for (let j = q[1]; j <= q[3]; j++) t.addUpdateRange((j * NW + q[0]) * 4, (q[2] - q[0] + 1) * 4);
    return max < .004 || now;
  }
  /** Count dug cells and rival tint per coarse cell, only where something changed. */
  tally(a, b, c, d) {
    const { D, T } = this.nest, O = this.occ, R = this.occT, i1 = c >> 2, j1 = d >> 2;
    for (let j = b >> 2; j <= j1; j++) for (let i = a >> 2; i <= i1; i++) { let w = 0, t = 0; for (let v = 0, q = j * 4 * NW + i * 4; v < 4; v++, q += NW) for (let k = q; k < q + 4; k++) if (D[k]) { w++; if (T[k] > t) t = T[k]; } O[j * CW + i] = w; R[j * CW + i] = t; }
  }
  /** Colours of the light inside rooms and tunnels, blurred so they melt into each other. Runs while digging, so it stays lean. */
  glow() {
    const n = this.nest, W = this.gW, V = this.gV, O = this.occ, R = this.occT, own = this.occR, X = CW * 5;
    own.fill(0); for (let r = n.rooms.length - 1; r >= 0; r--) { const o = n.rooms[r], q = 1.04, i0 = Math.max(0, Math.floor((o.cx - o.rx * q + WX) / CCELL) - 1), i1 = Math.min(CW - 1, Math.ceil((o.cx + o.rx * q + WX) / CCELL)), j0 = Math.max(0, Math.floor((o.cy - o.ry * q - this.y0) / CCELL) - 1), j1 = Math.min(CH - 1, Math.ceil((o.cy + o.ry * q - this.y0) / CCELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (O[j * CW + i] && inRoom(o, n.cx(i), n.cy(j), q)) own[j * CW + i] = r + 1; }
    for (let c = 0, k = 0; c < CW * CH; c++, k += 5) { const t = R[c], r = own[c] && !t, h = r ? ROOM_GLOW[n.rooms[own[c] - 1].kind] || 0xf08a4b : TUNNEL[t] ?? TUNNEL[0], w = O[c] / 16 + (r ? .001 : .0004); W[k] = (h >> 16) / 255 * w; W[k + 1] = (h >> 8 & 255) / 255 * w; W[k + 2] = (h & 255) / 255 * w; W[k + 3] = r ? w : .1 * w; W[k + 4] = w; }
    for (let p = 0; p < 2; p++) {
      for (let j = 0; j < CH; j++) { const o = j * X, e = o + X - 5; for (let q = 0; q < 5; q++) { V[o + q] = W[o + q] * 2 + W[o + 5 + q]; V[e + q] = W[e + q] * 2 + W[e - 5 + q]; } for (let k = o + 5; k < e; k++) V[k] = W[k - 5] + W[k] + W[k + 5]; }
      for (let j = 0; j < CH; j++) { const o = j * X, a = j ? -X : 0, d = j < CH - 1 ? X : 0; for (let k = o; k < o + X; k++) W[k] = (V[k + a] + V[k] + V[k + d]) / 9; }
    }
    for (let k = 0, a = 0, b = 0; k < CW * CH; k++, a += 5, b += 4) { const w = 1 / W[a + 4]; this.gT[b] = W[a] * w; this.gT[b + 1] = W[a + 1] * w; this.gT[b + 2] = W[a + 2] * w; this.gT[b + 3] = W[a + 3] * w; }
    this.gLive = 1;
  }

  // ---- things in the soil ----
  makeDecor() {
    const s = this.soil, D = (this.decor = []), low = this.ctx.quality === 'low', dens = low ? .6 : 1, up = this.up; let seed = 3; const rnd = () => hash(seed++, 5.3), used = [];
    const free = (x, y, r) => { for (const u of used) if ((u[0] - x) ** 2 + (u[1] - y) ** 2 < (u[2] + r) ** 2) return false; used.push([x, y, r]); return true; };
    const add = (geo, mat, n, max, make, o = {}) => {
      const items = []; for (let k = 0; k < n * 8 && items.length < n; k++) { const it = make(items.length); if (it && (it.free || free(it.x, it.y, it.r + (o.gap || .3)))) items.push(it); }
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length)); m.castShadow = !!o.cast; m.receiveShadow = true; m.frustumCulled = false;
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
      items.forEach((it, i) => { m.setMatrixAt(i, M.compose(P.set(it.x, it.y, it.z || 0), Q.setFromEuler(E.set(it.rx || 0, it.ry || 0, it.rz || 0)), S.set(it.sx || it.s || 1, it.sy || it.s || 1, it.sz || it.s || 1))); m.setColorAt(i, C.set(it.c ?? 0xffffff)); it.on = 1; });
      this.group.add(m); D.push({ m, items, all: m.instanceMatrix.array.slice(), tone: m.instanceColor ? m.instanceColor.array.slice() : null }); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    };
    const rx = () => (rnd() - .5) * 84, deep = (a, b) => -(a + rnd() * (b - a)), pick = (l) => l[Math.floor(rnd() * l.length)];
    const pebble = (n, cols, sizes, y) => add(tint(lump(1, 2, .09, 2.2), 0xffffff), toy({ roughness: .5 }), n * dens, 0, () => { const r = sizes[0] + rnd() ** 2 * (sizes[1] - sizes[0]), Y = y(); return { x: rx(), y: Y, z: -.02, r, sx: r * .86, sy: r * 1.12, sz: r * .55, rz: (rnd() - .5) * 2.6, ry: (rnd() - .5) * .5, c: pick(typeof cols === 'function' ? cols(Y) : cols) }; });
    if (s === 0 || s === 1) {
      const rootMat = toy({ roughness: .55 }), rc = s ? 0xe8c9a0 : 0xf5e2ae;
      const rootGeo = (v) => { const mk = (x, y, dx, dy, r, k) => { const o = []; for (let i = 0; i <= 9; i++) { const t = i / 9; o.push([x + dx * t + Math.sin(t * 5 + k) * .22 * (1 - t * .3) - Math.sin(k) * .22, y + dy * t, .02 + Math.sin(t * 3.1) * .06, r * (1 - t * .86)]); } return o; }; const m = mk(0, .35, v ? .55 : .25, v ? -2.7 : -4.3, .23, v * 2); const b = [tube(m, 7)]; const br = (i, dx, dy, r) => b.push(tube(mk(m[i][0], m[i][1], dx, dy, r, i), 6)); br(4, v ? -1 : .85, v ? -1.2 : -1.1, .11); br(v ? 3 : 6, v ? 1.2 : -.55, v ? -1 : -1.2, .09); return tint(merge(b), (x, y) => new THREE.Color(rc).multiplyScalar(1 - .12 * sm(0, -4, y))); };
      for (let v = 0; v < 2; v++) add(rootGeo(v), rootMat, 9, 0, (i) => { const x = -42 + (i * 2 + v) * 4.9 + rnd() * 2.6; if (Math.abs(x) < 4.2) return null; const k = .75 + rnd() * .5; return { x, y: -.42, z: 0, ry: rnd() > .5 ? 0 : Math.PI, s: k, r: 1.3, h: v ? 2.4 : 3.8, root: 1, free: 1 }; });
      
      for (const d of D) for (const it of d.items) used.push([it.x, -1.5, 1.6], [it.x + .3, -3.4, 1.2]);
    }
    if (s === 0) {
      pebble(190, (y) => (y > -10 ? [0x775488, 0x8a6096, 0xf4b49a, 0xeca894] : [0x9a6484, 0xa87290, 0x865680, 0xe4aa9c]), [.2, .6], () => deep(1.2, 44));
      const heaps = Array.from({ length: low ? 3 : 9 }, () => [rx(), deep(9, 34)]); add(tint(lump(1, 1, .09, 4), 0xffffff), toy({ roughness: .5 }), heaps.length * 5, 0, (i) => { const [cx, cy] = heaps[(i / 5) | 0], r = .16 + rnd() * .24; return { x: cx + (rnd() - .5) * 2.6, y: cy + (rnd() - .5) * 2, z: -.02, r, sx: r * .85, sy: r * 1.1, sz: r * .55, rz: rnd() * 3, c: pick([0x8a5474, 0x7a4a70]) }; }, { gap: .02 });
    }
    const shell = () => { const o = [], T = 2.35 * 6.2832; for (let i = 0; i <= 46; i++) { const t = i / 46, a = t * T, r = .1 + .74 * t ** 1.05; o.push([Math.cos(a) * r, Math.sin(a) * r, 0, .065 + .105 * t]); } return tint(tube(o, 9), (x, y) => new THREE.Color(0xf7e2ae).multiplyScalar(1 - .1 * (1 - Math.hypot(x, y)))); };
    if (s === 0 || s === 1) { const m = toy({ roughness: .5 }); m.side = THREE.DoubleSide; add(shell(), m, s ? 7 : 20, 0, () => { const k = .85 + rnd() * .75; return { x: rx(), y: deep(6, 42), z: .02, ry: rnd() > .4 ? 0 : Math.PI, s: k, rz: rnd() * 6, r: k * .95, c: s ? 0xd8c0b8 : 0xffffff }; }, { gap: .8 }); }
    if (s === 1) {
      const chip = lump(1, 1, .16, 4, 2.4); add(tint(chip, 0xffffff), toy({ roughness: .75, flatShading: true }), 170 * dens, 0, () => { const r = .3 + rnd() * .5; return { x: rx(), y: deep(.9, 44), z: -.03, sx: r, sy: r * (.3 + rnd() * .2), sz: r * .4, rz: (rnd() - .5) * 2.4, r, c: pick([0xa8673a, 0x8a4c2e, 0xc08048, 0x7a3f35]) }; }, { gap: .05 });
      add(tint(lump(1, 2, .1, 7), 0xffffff), toy({ roughness: .35 }), 320 * dens, 0, () => { const r = .08 + rnd() * .11; return { x: rx(), y: deep(.6, 44), z: .0, s: r, r: r * 1.5, c: pick([0xfff6ec, 0xf3e6ee, 0xffffff]) }; }, { gap: .03 });
      const egg = new THREE.SphereGeometry(1, 9, 5, 0, 6.283, 0, 1.15); { const p = egg.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < .5) p.setY(i, p.getY(i) - (i % 2) * .3); egg.computeVertexNormals(); } egg.rotateX(-1);
      const em = toy({ roughness: .5 }); em.side = THREE.DoubleSide; add(tint(egg, 0xffffff), em, 34 * dens, 0, () => { const k = .4 + rnd() * .35; return { x: rx(), y: deep(1.5, 40), z: .12 * k, s: k, rz: (rnd() - .5) * 2, r: k, c: pick([0xffe4cf, 0xffd2b4, 0xcfe6e2]) }; });
      const cast = []; for (let i = 0; i <= 26; i++) { const t = i / 26; cast.push([Math.sin(t * 13) * .34 * (1 - t * .4), t * .55 - .25, .08 + Math.cos(t * 13) * .1, .1 * (1.1 - t * .5)]); }
      add(tint(tube(cast, 6), 0xffffff), toy({ roughness: .7 }), 34 * dens, 0, () => { const k = .9 + rnd() * .6; return { x: rx(), y: deep(2, 40), s: k, rz: (rnd() - .5) * 2, r: k * .5, c: pick([0x8a5a4a, 0x7a4650]) }; });
      pebble(50, [0x7b5a86, 0x9a7488, 0xc89a88], [.2, .5], () => deep(4, 44));
    }
    if (s === 2) {
      const hw = this.map.halfWidth, ins = (y, m) => (rnd() * 2 - 1) * (hw(y) - m);
      // old beetle tracks, little fungi and pegs of sap
      const trk = []; for (let i = 0; i <= 14; i++) { const t = i / 14; trk.push([Math.sin(t * 6.5) * .32, t * 2.2 - 1.1, -.03, .085 * (1 - .4 * t)]); }
      add(tint(tube(trk, 5), 0xffffff), toy({ roughness: .8 }), 12 * dens, 0, () => { const y = 2.5 + rnd() * 40; return { x: ins(y, 2.5), y, rz: rnd() * 6, s: .8 + rnd() * .7, r: 1, c: 0x9a5230 }; });
      add(tint(lump(1, 2, .05, 3), 0xffffff), toy({ roughness: .12, emissive: 0x5a2400 }), 13 * dens, 0, () => { const y = 2 + rnd() * 42, r = .16 + rnd() * .2; return { x: ins(y, 1.8), y, z: .02, sx: r, sy: r * 1.5, sz: r * .7, r, c: 0xffa82e }; });
      const fun = merge([tint(ball(1, 0, 0, 0, 14, 8, 1, .42, .8), (x, y) => (y > .05 ? 0xf58a4a : 0xffe6c0))]);
      add(fun, toy({ roughness: .4 }), 18 * dens, 0, (i) => { const y = 1.6 + (i % 6) * 1.1 + (i > 5 ? 9 : 0) + (i > 11 ? 13 : 0), sd = i % 12 < 6 ? 1 : -1, k = .75 - (i % 6) * .08; return { x: sd * (hw(y) - .6 + (i % 2) * .3), y, z: .75, s: k, r: .1, free: 1, c: pick([0xffffff, 0xffe0d0]) }; });
    }
    if (s === 3) {
      // a copper pipe, two wires, fluff, nails
      const pipe = merge([tint(new THREE.CylinderGeometry(.42, .42, 1.62, 14, 1), 0xf08a58), tint(new THREE.CylinderGeometry(.52, .52, .28, 14, 1).translate(0, .7, 0), 0xffb27a)]);
      add(pipe, toy({ roughness: .22, metalness: .25 }), 38, 0, (i) => ({ x: -17.6, y: 3.6 + i * 1.6, z: .16, r: .55, free: 1 }));
      const wire = []; for (let i = 0; i <= 10; i++) { const t = i / 10; wire.push([Math.sin(t * 6.2832) * .16, t * 2.05 - 1.02, .1, .075]); }
      for (const [x, c] of [[4.2, 0x35c2b4], [4.75, 0xffcf3a]]) add(tint(tube(wire, 6), c), toy({ roughness: .3 }), 28, 0, (i) => ({ x: x + Math.sin(i * .9) * .05, y: 4 + i * 2, z: .12, r: .3, free: 1, ry: i % 2 ? 0 : Math.PI }));
      add(tint(lump(1, 3, .13, 9, 3), 0xffffff), toy({ roughness: .95, rim: .35, rimColor: 0xffd8e6 }), 30 * dens, 0, () => { const r = .35 + rnd() * .5; return { x: (Math.floor(rnd() * 7) - 3) * 9.6 + (rnd() - .5) * 2.6 + 4.8, y: 4.5 + rnd() * 29, z: -.02, sx: r * 1.25, sy: r, sz: r * .55, rz: rnd() * 6, r: r * 1.2, c: pick([0xff9fb8, 0xffb4c4, 0xf58aa8]) }; }, { gap: .1 });
      add(tint(ball(1, 0, 0, 0, 10, 6, 1, 1, .5), 0xffffff), toy({ roughness: .25, metalness: .3 }), 36, 0, (i) => ({ x: (Math.floor(i / 6) - 3) * 9.6 + 4.8 + (i % 2 ? .4 : -.4), y: 5.2 + (i % 6) * 5.1, z: .1, s: .12, r: .15, free: 1, c: 0xc8b4c8 }));
    }
    // puffs when a buried thing drops out
    this.puff = new Pool(this.group, tint(ball(1, 0, 0, 0, 8, 6), 0xffffff), toy({ roughness: .9 }), 60, { color: 1 }); this.puffs = Array.from({ length: 60 }, () => ({ t: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, s: 0, c: 0 })); this.puffI = 0;
  }
  checkDecor(quiet) {
    const n = this.nest, gone = (x, y) => { const k = n.fineAt(x, y); return k >= 0 && this.tgt[k] > -.5; }; let hit = 0;
    for (const { items } of this.decor) items.forEach((it, i) => {
      if (!it.on) return; let out = false;
      if (it.root) { for (let q = .4; q < it.h && !out; q += .5) out = gone(it.x + .2, -q) || gone(it.x + (it.ry ? -.5 : .5), -q); }
      else { const r = it.r * .95; out = gone(it.x, it.y) || gone(it.x - r, it.y) || gone(it.x + r, it.y) || gone(it.x, it.y - r) || gone(it.x, it.y + r); }
      if (!out) return; it.on = 0; this.cullKey = NaN;
      if (!quiet && hit++ < 4) this.puffAt(it.x, it.y - (it.root ? 1.2 : 0), it.c ?? (it.root ? 0xf3dfa8 : 0xf0c8a0));
    });
  }
  puffAt(x, y, c = 0xe8a878) { for (let i = 0; i < 9; i++) { const p = this.puffs[this.puffI++ % 60], a = i * .7 + x; p.t = 0; p.x = x; p.y = y; p.z = .3; p.vx = Math.cos(a) * (1.4 + hash(i, x)); p.vy = Math.sin(a) * 1.4 + 1; p.s = .1 + hash(i, y) * .16; p.c = i % 3 ? 0xe0a070 : c; } this.puffing = true; }

  // ---- plans, rubble, the plug ----
  makePlans() {
    this.dash = new Pool(this.group, new THREE.CapsuleGeometry(.5, 1, 3, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), 1000, { color: 1, receive: false, order: 6 });
    this.fillGeo = new THREE.BufferGeometry(); this.fillGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(900 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const ix = []; for (let i = 0; i < 448; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.fillGeo.setIndex(ix);
    this.fillMat = new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    this.fill = new THREE.Mesh(this.fillGeo, this.fillMat); this.fill.visible = false; this.fill.frustumCulled = false; this.fill.renderOrder = 5; this.group.add(this.fill);
    this.lines = []; this.pre = []; this.planSig = -1;
    this.clod = new Pool(this.group, tint(lump(1, 1, .1, 1.4, 2.1), 0xffffff), toy({ roughness: .6, grain: .5 }), 260, { color: 1, cast: true });
    const leaf = new THREE.BufferGeometry(); { const p = [], q = []; for (let i = 0; i <= 8; i++) { const t = i / 8, w = Math.sin(Math.PI * Math.min(1, t * 1.06) ** .8) * .42; for (const s of [-1, 0, 1]) p.push(t * 1.8 - .9, s * w, (s ? .1 : 0) + Math.sin(t * 3) * .14); if (i) for (let s = 0; s < 2; s++) { const a = (i - 1) * 3 + s; q.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } } leaf.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); leaf.setIndex(q); leaf.computeVertexNormals(); }
    this.leaf = new Pool(this.group, tint(leaf, (x, y) => (Math.abs(y) < .02 ? 0x9be86a : 0x3fb548)), toy({ roughness: .4, side: THREE.DoubleSide }), 8, { cast: true });
    this.rubSig = '';
  }
  /** Closed outline of a planned shape as evenly spaced points [x, y, angle]. */
  static outline(shape) {
    const p = [];
    if (shape.kind === 'room') {
      const { cx, cy, rx, ry } = shape;
      for (let i = 0; i < 96; i++) { const a = i / 96 * 6.28318, c = Math.cos(a), s = Math.sin(a), e = s >= 0 ? 2.5 : 3.2, f = s >= 0 ? 2.2 : 6; p.push([cx + rx * Math.sign(c) * Math.abs(c) ** (2 / e), cy + ry * (s >= 0 ? 1 : FLOOR) * Math.sign(s) * Math.abs(s) ** (2 / f)]); }
    } else {
      const q = resample(shape.pts, .4), L = [], r = .98, B = [], n = q.length; if (n < 2) return p;
      for (let i = 0; i < n; i++) { const a = q[Math.max(0, i - 2)], b = q[Math.min(n - 1, i + 2)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; L.push([q[i][0] - dy / l * r, q[i][1] + dx / l * r]); B.push([q[i][0] + dy / l * r, q[i][1] - dx / l * r]); }
      const cap = (c, from) => { const o = [], a = Math.atan2(from[1] - c[1], from[0] - c[0]); for (let k = 1; k < 7; k++) o.push([c[0] + Math.cos(a - k / 7 * Math.PI) * r, c[1] + Math.sin(a - k / 7 * Math.PI) * r]); return o; };
      p.push(...L, ...cap(q[n - 1], L[n - 1]), ...B.reverse(), ...cap(q[0], B[B.length - 1]));
    }
    p.push(p[0]); return resample(p, .2);
  }
  /** Live preview while the player drags out a room or tunnel. null hides it. */
  preview(shape) {
    this.pre.length = 0; this.fill.visible = false; if (!shape || (shape.kind === 'tunnel' && (!shape.pts || shape.pts.length < 2))) return;
    const c = shape.ok === false ? NOPE : MINT; this.pre.push({ pts: Soil.outline(shape), c, skip: null });
    const a = this.fillGeo.attributes.position; let k = 0; const put = (x, y) => { if (k < 898) a.setXYZ(k++, x, y, .1); };
    if (shape.kind === 'room') for (let i = 0; i <= 64; i++) { const u = -Math.cos(i / 64 * Math.PI), q = Math.abs(u), x = shape.cx + shape.rx * u; put(x, shape.cy + shape.ry * Math.max(0, 1 - q ** 2.5) ** (1 / 2.2)); put(x, shape.cy - shape.ry * FLOOR * Math.max(0, 1 - q ** 3.2) ** (1 / 6)); }
    else { const q = resample(shape.pts, .4), n = q.length; for (let i = 0; i < n; i++) { const s = q[Math.max(0, i - 2)], e = q[Math.min(n - 1, i + 2)], dx = e[0] - s[0], dy = e[1] - s[1], l = Math.hypot(dx, dy) || 1; const cap = (f) => { for (let v = 1; v < 6; v++) { const h = (f ? 1 - v / 5 : v / 5) * 1.5708, c = Math.cos(h) * .95 * 1, e = Math.sin(h) * .95 * (f ? -1 : 1), X = q[i][0] + dx / l * e, Y = q[i][1] + dy / l * e; put(X - dy / l * c, Y + dx / l * c); put(X + dy / l * c, Y - dx / l * c); } }; if (i === 0) cap(true); put(q[i][0] - dy / l * .95, q[i][1] + dx / l * .95); put(q[i][0] + dy / l * .95, q[i][1] - dx / l * .95); if (i === n - 1) cap(false); } }
    a.needsUpdate = true; this.fillGeo.setDrawRange(0, Math.max(0, k - 2) * 3); this.fill.visible = true; this.fillMat.color.setHex(c);
  }
  readPlans(n) {
    let sig = n.sites.length; for (const s of n.sites) sig = (sig * 31 + s.id * 7) % 1e9; if (sig === this.planSig) return; this.planSig = sig;
    this.lines.length = 0; const P = this.plan; let a = NW, b = NH, c = -1, d = -1;
    for (let k = 0; k < P.length; k++) if (P[k]) { P[k] = 0; const i = k % NW, j = (k / NW) | 0; if (i < a) a = i; if (i > c) c = i; if (j < b) b = j; if (j > d) d = j; }
    for (const s of n.sites) {
      const r = s.room ? n.room(s.room) : null, link = [], inR = r ? (x, y) => inRoom(r, x, y, 1) : null; for (let i = 0; i < s.tn; i++) link.push([s.bites[i][0], s.bites[i][1]]);
      const nearL = (x, y) => link.some((q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 < .9);
      if (r) this.lines.push({ pts: Soil.outline({ kind: 'room', cx: r.cx, cy: r.cy, rx: r.rx, ry: r.ry }), c: MINT, skip: nearL });
      if (link.length > 1) this.lines.push({ pts: Soil.outline({ kind: 'tunnel', pts: link }), c: MINT, skip: inR });
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const grow = (x, y, q) => { x0 = Math.min(x0, x - q); x1 = Math.max(x1, x + q); y0 = Math.min(y0, y - q); y1 = Math.max(y1, y + q); }; for (const q of link) grow(q[0], q[1], 1); if (r) { grow(r.cx - r.rx, r.cy - r.ry, 0); grow(r.cx + r.rx, r.cy + r.ry, 0); }
      const i0 = Math.max(0, Math.floor((x0 + WX) / CELL)), i1 = Math.min(NW - 1, Math.ceil((x1 + WX) / CELL)), j0 = Math.max(0, Math.floor((y0 - this.y0) / CELL)), j1 = Math.min(NH - 1, Math.ceil((y1 - this.y0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = n.fx(i), y = n.fy(j); if ((inR && inR(x, y)) || nearL(x, y)) P[j * NW + i] = 1; }
      a = Math.min(a, i0); b = Math.min(b, j0); c = Math.max(c, i1); d = Math.max(d, j1);
    }
    if (c >= a) this.wake(a, b, c, d);
  }
  dashes(t) {
    const p = this.dash; p.begin(); const n = this.nest, walk = (L, solid) => {
      const N = L.pts.length - 1; if (N < 4) return; const period = 4, slots = Math.max(1, Math.round(N / period)), off = (t * 2.2) % (N / slots);
      for (let i = 0; i < slots; i++) {
        const f = (i * N / slots + off) % N, k = Math.floor(f), a = L.pts[k], b = L.pts[(k + 1) % N], c = L.pts[(k + 2) % N], u = f - k, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
        if (solid && (n.isOpen(x, y) || (L.skip && L.skip(x, y)))) continue; p.put(x, y, .16, .24, .13, .1, Math.atan2(c[1] - a[1], c[0] - a[0]), 0, 0, L.c);
      }
    };
    for (const L of this.lines) walk(L, true); for (const L of this.pre) walk(L, false);
    // dotted level line beside the flood
    if (this.level) for (let i = 0; i < 13; i++) { const x = this.level[0] + i * .42; p.put(x, this.level[1], .14, .07, .1, .08, 0, 0, 0, DOT); }
    p.end();
  }
  floorUnder(x, y) { const n = this.nest; let k = 0; while (n.isOpen(x, y - .12) && k++ < 40) y -= .12; return y; }
  rubble(sim) {
    const n = this.nest, th = sim.threats, pl = this.up || sim.plug.p > 0 ? sim.plug.p : 0; let sig = Math.round(pl * 24) + ':' + Math.round(sim.spoil / 8) + ':'; for (const g of th.gaps) sig += g.id + (g.shut ? 's' : g.open ? 'o' : '-'); for (const s of n.sites) sig += '|' + s.id + '.' + s.done; if (sig === this.rubSig) return; this.rubSig = sig;
    const C = this.clod, L = this.leaf, warm = [0xd0603c, 0xb84a38, 0xe07a4c, 0xc05236], pal = this.soil === 1 ? [0x8a5238, 0x6a3a38, 0xa06a48] : this.soil === 2 ? [0xe0a058, 0xc07a40, 0xf0c080] : this.soil === 3 ? [0xe08a80, 0xf2b8a8, 0xb85868] : warm; C.begin(); L.begin();
    const c = (k) => pal[Math.floor(hash(k, 9) * pal.length)];
    for (const g of th.gaps) {
      if (g.shut) { const m = g.pts.length; for (let i = Math.max(0, m - 6); i < m; i++) for (let k = 0; k < 5; k++) { const h = i * 7 + k, x = g.pts[i][0] + (hash(h, 1) - .5) * .9, y = g.pts[i][1] + (hash(h, 2) - .5) * 2, r = .2 + hash(h, 3) * .26; C.put(x, y, -.06, r, r * .9, r * .8, h, h * 2, 0, c(h)); } }
      else if (g.open) for (let k = 0; k < 30; k++) { const far = hash(k, 4), x = g.x - g.side * (far * 3.1 - .8), r = .14 + hash(k, 5) ** 2 * .36, y = this.floorUnder(x, g.y); if (y < g.y - 5) continue; C.put(x, y + r * .55 + (1 - far) * hash(k, 6) * .3, -.45 - hash(k, 7) * 1.1, r, r * .92, r, k, k * 2, k, c(k)); }
    }
    for (const s of n.sites) { let last = null; for (const b of s.bites) if (b[4]) last = b; if (!last) continue; for (let k = 0; k < 7; k++) { const x = last[0] + (hash(k, s.done) - .5) * 1.5, r = .1 + hash(k, s.id) * .13; if (!n.isOpen(x, last[1])) continue; C.put(x, this.floorUnder(x, last[1]) + r * .5, -.5 - hash(k, 3) * .7, r, r, r, k, k, k, c(k + s.done)); } }
    if (pl > 0) {
      const top = this.up ? .1 : moundH(this.map, 0, 0, sim.spoil) - .95, z0 = this.up ? .05 : -.75, N = 30, m = Math.ceil(pl * N);
      for (let k = 0; k < m; k++) { const row = Math.floor(k / 5), x = ((k % 5) - 2) * .42 + (row % 2) * .2 - .1, grow = Math.min(1, pl * N - k), r = (.2 + hash(k, 2) * .12) * grow; C.put(x * (this.up ? 1 - row * .07 : 1), top + row * .27, z0 - (this.up ? 0 : hash(k, 3) * .9) + .1, r * 1.15, r, r, k, k * 1.3, 0, k % 3 ? [0xb7a2b4, 0xe8c0a8, 0x8a7494][k % 7 % 3] : c(k)); }
      if (pl > .45) for (let k = 0; k < 4; k++) { const q = sm(.45 + k * .1, .65 + k * .1, pl); if (q > 0) L.put((k - 1.5) * .5, top + .6 + (k % 2) * .5, z0 + .42, q * .85, q, q, k * 1.9 - .8, .25, 0); }
    }
    C.end(); L.end();
  }

  // ---- water ----
  makeWater() {
    if (this.up) return;
    const p = [], ix = [], N = 128; for (let i = 0; i <= N; i++) { const x = -WX + i / N * WX * 2; p.push(x, 0, 0, x, 1, 0, x, 0, 1, x, 1, 1); if (i) { const a = i * 4 - 4; ix.push(a + 2, a + 6, a + 3, a + 6, a + 7, a + 3, a, a + 4, a + 1, a + 4, a + 5, a + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);   // z: 0 = front sheet, 1 = top sheet
    const wave = 'float wave(float x){ return sin(x*1.9+uTime*1.7)*.05+sin(x*4.3-uTime*2.3)*.025; }';
    this.waterMat = new THREE.ShaderMaterial({
      uniforms: { ...this.un, uK: { value: 0 } }, defines: { ...this.defs }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `${COMMON} ${wave} varying vec3 vP; varying float vTop; void main(){ vec3 q; vTop=position.z; if(position.z>.5) q=vec3(position.x, uWater+wave(position.x+position.y*1.7), mix(-.1,-ND,position.y)); else q=vec3(position.x, mix(-36.,uWater+wave(position.x),position.y), -.1); vP=q; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragmentShader: `${COMMON} ${wave} varying vec3 vP; varying float vTop; uniform float uK;
        void main(){ vec4 F=fieldAt(vec2(vP.x,min(vP.y,uWater-.08))); if(F.b<.4) discard; float dn=clamp(uWater-vP.y,0.,9.); vec4 n=texture2D(tN,vP.xy*vec2(.1,.16)+vec2(uTime*.03,uTime*.012)); vec3 c; float a;
          float lit = 1.-.35*uNight;
          if(vTop>.5){ float n2=texture2D(tN,vec2(vP.x*.12+uTime*.05,vP.z*.3)).b; c=mix(${lin(0x5fb4ea)},${lin(0xbfeaff)},smoothstep(.5,.75,n2)); a=.86; }
          else { c=mix(${lin(0x3f8fdc)},${lin(0x1c4f9e)},smoothstep(0.,4.5,dn)); c+=.1*smoothstep(.55,.8,n.b)*vec3(.5,.8,1.)*exp(-dn*.5); a=mix(.66,.82,smoothstep(0.,3.,dn));
            float edge=1.-smoothstep(.0,.22,F.x+.12); c=mix(c,${lin(0x9fd8ff)},edge*.45);
            float fo=smoothstep(.17+.1*n.b,.05,dn); c=mix(c,${lin(0xe9fbff)},fo); a=mix(a,.96,fo); }
          gl_FragColor=vec4(c*lit,a); 
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.water = new THREE.Mesh(g, this.waterMat); this.water.frustumCulled = false; this.water.visible = false; this.water.renderOrder = 3; this.group.add(this.water);
    // the stream down from the door
    const RN = (this.rings = 220), SD = 10, sp = new THREE.BufferGeometry(), six = []; for (let i = 1; i < RN; i++) for (let s = 0; s < SD; s++) { const a = (i - 1) * (SD + 1) + s; six.push(a, a + 1, a + SD + 1, a + 1, a + SD + 2, a + SD + 1); }
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) sp.setAttribute(k, new THREE.BufferAttribute(new Float32Array(RN * (SD + 1) * n), n).setUsage(THREE.DynamicDrawUsage)); sp.setIndex(six); this.SD = SD;
    this.streamMat = new THREE.ShaderMaterial({
      uniforms: { ...this.un, uW: { value: 0 }, uLen: { value: 1 } }, transparent: true, defines: { ...this.defs },
      vertexShader: `${COMMON} uniform float uW; varying vec2 vU; varying vec3 vN,vV; void main(){ vU=uv; float r=uW*(1.+.16*sin(uv.y*1.7-uTime*7.)+.08*sin(uv.y*4.1-uTime*11.+uv.x*6.)); vec3 q=position+normal*r; q.x+=sin(uv.y*.8-uTime*3.)*.07; vec4 m=viewMatrix*vec4(q,1.); vN=(viewMatrix*vec4(normal,0.)).xyz; vV=-m.xyz; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `${COMMON} varying vec2 vU; varying vec3 vN,vV; uniform float uLen; void main(){ vec3 N=normalize(vN),V=normalize(vV); float f=pow(1.-abs(dot(N,V)),1.6); float s=texture2D(tN,vec2(vU.x*.5+.03*vU.y,vU.y*.055-uTime*.34)).b; float s2=texture2D(tN,vec2(vU.x*1.+.2,vU.y*.1-uTime*.5)).b;
          vec3 c=mix(${lin(0x54acea)},${lin(0x9adcff)},smoothstep(.35,.7,s)); c=mix(c,${lin(0xf2fdff)},smoothstep(.66,.8,s2)*.8); c=mix(c,${lin(0xd4f3ff)},f*.7); float hi=pow(max(0.,dot(N,normalize(vec3(-.45,.45,.75)))),18.); c+=hi*.6;
          gl_FragColor=vec4(c*(1.-.35*uNight), mix(.84,.97,f)); 
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.stream = new THREE.Mesh(sp, this.streamMat); this.stream.frustumCulled = false; this.stream.visible = false; this.stream.renderOrder = 4; this.group.add(this.stream);
    this.foam = new Pool(this.group, tint(ball(1, 0, 0, 0, 9, 7), 0xffffff), toy({ roughness: .2, emissive: 0x3a6a88 }), 40, { color: 1, order: 5 }); this.streamT = 0; this.reachT = 0; this.reachVer = -1; this.w = 0; this.end = null;
  }
  /** Follow the way in from the door to the first place that is under water (or the lowest spot). */
  trace(sim) {
    const n = this.nest, f = n.doorField(sim.t), wy = n.waterY; let best = -1, bs = 1e9;
    for (let k = 0; k < f.length; k++) { if (f[k] === INF) continue; const y = n.cy((k / CW) | 0), s = wy > -1e8 ? (y < wy && y > wy - 1.6 ? f[k] : 1e8 + Math.abs(y - wy) * 1e3) : y * 100 + f[k] * .01; if (s < bs) { bs = s; best = k; } }
    if (best < 0) return false; const P = []; let c = best, g = 0;
    while (c >= 0 && g++ < 400) { P.push([n.cx(c % CW), n.cy((c / CW) | 0)]); if (f[c] === 0) break; const i = c % CW, j = (c / CW) | 0; let b = -1, bd = f[c]; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const q = c + v * CW + u; if ((u || v) && i + u >= 0 && i + u < CW && j + v >= 0 && j + v < CH && f[q] < bd) { bd = f[q]; b = q; } } c = b; }
    P.reverse(); P.unshift([0, moundH(this.map, 0, 0, sim.spoil) + .25], [0, 0]);
    // run along tunnel floors, fall straight down shafts
    for (let i = 2; i < P.length - 1; i++) { const a = P[Math.max(0, i - 2)], b = P[Math.min(P.length - 1, i + 2)], h = Math.abs(b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), y = this.floorUnder(P[i][0], P[i][1]) + .3; P[i][2] = P[i][1] + (y - P[i][1]) * h * h * (P[i][1] - y < 4 ? 1 : 0); }
    for (const q of P) if (q[2] !== undefined) { q[1] = q[2]; q.length = 2; }
    for (let s = 0; s < 4; s++) for (let i = 1; i < P.length - 1; i++) { P[i][0] = (P[i - 1][0] + P[i][0] * 2 + P[i + 1][0]) / 4; P[i][1] = (P[i - 1][1] + P[i][1] * 2 + P[i + 1][1]) / 4; }
    if (wy > -1e8) P[P.length - 1][1] = Math.min(P[P.length - 1][1], wy - .2);
    const q = resample(P, .3), N = Math.min(this.rings, q.length), at = this.stream.geometry.attributes, SD = this.SD; let k = 0;
    for (let i = 0; i < N; i++) {
      const a = q[Math.max(0, i - 1)], b = q[Math.min(N - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, z = -.85 - .35 * sm(0, 6, i);
      for (let s = 0; s <= SD; s++, k++) { const h = s / SD * 6.28318, cs = Math.cos(h), sn = Math.sin(h); at.position.setXYZ(k, q[i][0], q[i][1], z); at.normal.setXYZ(k, nx * cs, ny * cs, sn); at.uv.setXY(k, s / SD, i * .3); }
    }
    for (const o of ['position', 'normal', 'uv']) at[o].needsUpdate = true; this.stream.geometry.setDrawRange(0, Math.max(0, N - 1) * SD * 6); this.end = q[N - 1]; return true;
  }
  flood(sim, dt) {
    if (this.up) return; const n = this.nest, on = n.waterY > -1e8, storm = sim.wx.t === 'storm' && sim.plug.p < 1, u = this.un.uWater;
    if (on) u.value = u.value < -1e3 ? n.waterY - .05 : u.value + (n.waterY - u.value) * Math.min(1, dt * 4); else u.value = -1e4; this.water.visible = on;
    if (on) {
      this.reachT -= dt; if (this.reachT <= 0 && this.reachVer !== n.gridVer) {   // sealed-off holes stay dry
        this.reachT = .6; this.reachVer = n.gridVer; const f = n.doorField(sim.t), o = half(1), b = this.buf; let ch = false;
        for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
          let r = 0; for (let v = Math.max(0, j - 1); v <= Math.min(CH - 1, j + 1) && !r; v++) for (let h = Math.max(0, i - 1); h <= Math.min(CW - 1, i + 1); h++) if (f[v * CW + h] !== INF) { r = o; break; }
          if (b[(j * 4 * NW + i * 4) * 4 + 2] === r) continue; ch = true; for (let v = 0; v < 4; v++) for (let h = 0; h < 4; h++) b[((j * 4 + v) * NW + i * 4 + h) * 4 + 2] = r;
        }
        if (ch) { this.tex.clearUpdateRanges(); this.tex.needsUpdate = true; this.full = true; }
      }
      const j = clamp(Math.floor((u.value - .1 - this.y0) / CELL), 0, NH - 1); let x = -1; for (let i = NW - 1; i > 0; i--) if (n.D[j * NW + i] && this.buf[(j * NW + i) * 4 + 2]) { x = i; break; }
      if (x > 0) { const X = n.fx(x) + .55; this.level = this.level || [0, 0]; this.level[0] = this.levelled ? this.level[0] + (X - this.level[0]) * Math.min(1, dt * 3) : X; this.level[1] = u.value; this.levelled = true; }
    } else { this.level = null; this.levelled = false; }
    const want = storm ? .52 * (1 - sim.plug.p * .85) * Math.min(1.25, sim.wx.k || 1) : 0; this.w += (want - this.w) * Math.min(1, dt * 2);
    const flows = this.w > .02 && (storm || this.end); this.stream.visible = !!flows; this.streamMat.uniforms.uW.value = this.w;
    if (flows && storm) { this.streamT -= dt; if (this.streamT <= 0) { this.streamT = .7; this.trace(sim); } }
    const F = this.foam; F.begin(); if (flows && this.end && on) for (let i = 0; i < 30; i++) { const T = this.un.uTime.value * (.7 + hash(i, 1) * .5) + hash(i, 2) * 9, a = T % 1, s = hash(i, 3) - .5, r = (.07 + hash(i, 4) * .11) * Math.sin(a * 3.14) * (.4 + this.w * 1.6); F.put(this.end[0] + s * (.6 + a * 1.9), u.value + .06 + Math.sin(a * 3.1) * .3 * (1 - Math.abs(s)), -.3 - hash(i, 5) * 1.2, r, r, r, 0, 0, 0, i % 3 ? 0xd8f4ff : 0x9fdcff); } F.end();
  }

  // ---- the trunk and the wallpaper ----
  makeBark() {
    const hw = this.map.halfWidth, prof = [[-1.15, -.12], [-.9, .1], [-.62, .36], [-.3, .56], [.02, .66], [.32, .6], [.6, .42], [.82, .12], [.98, -.35], [1.02, -1], [.9, -1.8], [.5, -3]], n = prof.length, pos = [], col = [], ix = [], C = new THREE.Color(), G = new THREE.Color();
    const cols = [0x8a5040, 0xa86446, 0xc98a5a, 0x6b3c40].map((h) => new THREE.Color(h)), moss = new THREE.Color(0x4fae3a), moss2 = new THREE.Color(0x8ed04a);
    const no = (a, b) => { const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (hash(i, j) * (1 - s) + hash(i + 1, j) * s) * (1 - t) + (hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s) * t; };
    for (const sd of [-1, 1]) { const base = pos.length / 3; let row = 0; for (let y = -1.5; y < 62; y += .22, row++) for (let i = 0; i < n; i++) {
      const [dx, z] = prof[i], v = i / (n - 1), pl = no(i * .8 + sd * 7, y * .42), fis = no(i * 1.5 + 30, y * .9 + Math.sin(y * .7)), ms = sm(.6, .74, no(i * .5 + sd * 20, y * .34) + (sd < 0 ? .1 : 0) + sm(9, 0, y) * .2) * (i > 0 ? 1 : 0), out = (Math.max(0, pl - .35) * .75 - .12 - (fis < .3 ? .16 : 0)) * (i > 0 && i < n - 1 ? 1 : 0) + ms * (.1 + .12 * no(i * 2, y * 2.4));
      const l = Math.hypot(dx, z + .3) || 1; pos.push(sd * (hw(y) + dx + dx / l * out), y, z + out * .9);
      C.copy(cols[0]).lerp(cols[1], sm(.2, .6, pl)).lerp(cols[2], sm(.55, .9, pl) * .8).lerp(cols[3], fis < .3 ? .7 : 0); if (i === 0) C.set(0x7a4030); C.lerp(G.copy(moss).lerp(moss2, no(i * 1.3, y * 1.9)), ms); col.push(C.r, C.g, C.b);
      if (row && i) { const a = base + (row - 1) * n + i - 1; sd > 0 ? ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n) : ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals();
    const roots = []; for (const sd of [-1, 1]) for (const [x, r, z, l] of [[21, 1.5, .1, 7], [19.6, 1.1, 1, 5.5], [22, 1.4, -1.6, 9]]) { const o = []; for (let i = 0; i <= 26; i++) { const t = i / 26; o.push([sd * (x - 1.5 + t * l), 2.4 * (1 - t) ** 2.4 - .35 * t - .05, z - 1.5 * (1 - t) ** 3 + t * (1.2 + z * .8) + Math.sin(t * 5 + x) * .25, r * (1 - t * .72) * sm(-.06, .16, t)]); } roots.push(tint(tube(o, 16), (a, b, c) => C.copy(cols[0]).lerp(cols[2], no(a * 1.1 + 9, b * 3 + c * 3)).lerp(moss, sm(.55, .75, no(a * .6, c * .8 + b * .5)) * sm(.1, 1, b)).clone())); }
    const rg = merge(roots); const mat = toy({ roughness: .8, grain: .8 }); mat.side = THREE.DoubleSide; this.bark = [new THREE.Mesh(g, mat), new THREE.Mesh(rg, mat)]; for (const m of this.bark) { m.castShadow = m.receiveShadow = true; this.group.add(m); }
  }
  makeCurls() {
    const l = []; for (let k = 0; k < 11; k++) { const x = -32 + k * 6.3 + hash(k, 1) * 2.5, w = 1 + hash(k, 2) * 1.2, r = .34 + hash(k, 3) * .3, g = new THREE.CylinderGeometry(r * .5, r, w * 2, 14, 1, true, 0, 4.6); g.rotateZ(Math.PI / 2 + (hash(k, 4) - .5) * .5).translate(x, 34.55 + (hash(k, 6) - .5) * .7, r * .55); l.push(tint(g, (a, b, z) => (z > r * .6 ? 0xffe8d4 : 0xb04a70))); }
    const m = toy({ roughness: .7 }); m.side = THREE.DoubleSide; const o = new THREE.Mesh(merge(l), m); o.castShadow = true; this.bark = [o]; this.group.add(o);
  }

  // ---- every frame ----
  update(sim, view, dt) {
    const n = sim.nest, u = this.un, first = !this.live; u.uTime.value = view.time % 1000; u.uNight.value = view.night; u.uStorm.value = view.storm; u.uSpoil.value += (sim.spoil - u.uSpoil.value) * Math.min(1, dt * 2 + (first ? 1 : 0));
    let busy = false; if (n !== this.nest) { this.read(n, true); this.planSig = -1; } else if (n.dirty) { this.read(n); busy = true; }
    this.readPlans(n); this.flow(dt, first);
    this.glowT -= dt; let rs = n.rooms.length; for (const r of n.rooms) rs = (rs * 31 + r.id) % 1e6; if (rs !== this.glowSig) { this.glowSig = rs; this.glowDirty = true; }
    if (this.glowDirty && this.glowT <= 0 && !busy) {   // new light can wait for the next picture when this one already had digging to show
      this.glowDirty = false; this.glowT = .35; this.glow(); }
    if (this.gLive) { const k = first ? 1 : Math.min(1, dt * 7), a = this.gT, b = this.gC, c = this.gBuf; let m = 0; for (let i = 0; i < b.length; i++) { const d = a[i] - b[i]; b[i] += d * k; c[i] = b[i] * 255; if (d > m || -d > m) m = Math.abs(d); } this.gTex.needsUpdate = true; if (m < .004) this.gLive = 0; }
    { const px = view.px * (this.ctx.renderer?.getPixelRatio?.() || 1), l = this.lv || 0, at = [78, 46]; if (l < 2 && px < at[l] * .95) this.lv = l + 1; else if (l > 0 && px > at[l - 1] * 1.05) this.lv = l - 1; this.meshes[0].geometry = this.fines[this.lv || 0]; this.group.visible = view.nest !== false; }
    this.cull(view); this.rubble(sim); this.flood(sim, dt); this.dashes(view.time);
    if (this.puffing) { const P = this.puff; let on = false; P.begin(); for (const p of this.puffs) if (p.t < 1) { p.t += dt * 2; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= dt * 3; p.z += dt * .5; const s = p.s * Math.sin(Math.min(1, p.t * .8 + .2) * 3.1416); if (p.t < 1) { on = true; P.put(p.x, p.y, p.z, Math.max(.001, s), undefined, undefined, 0, 0, 0, p.c); } } P.end(); this.puffing = on; }
  }
  dispose() {
    for (const g of this.fines) g.dispose(); this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.group.removeFromParent(); this.tex.dispose(); this.gTex.dispose(); freeNoise();
  }
}
