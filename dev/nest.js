// Dev page for the nest. ?map=lawn|oak|greenhouse|house &state=hero|dig|flood|breach|start &night=1 &storm=1 &x= &t= &d= &q=high &ants=1
import * as THREE from 'three';
import { Sim } from '/src/sim/sim.js'; import { Bot } from '/src/sim/bot.js'; import { Rig } from '/src/render/camera.js'; import { Soil } from '/src/render/soil.js'; import { Rooms } from '/src/render/rooms.js'; import { groundH } from '/src/render/space.js';
const q = new URLSearchParams(location.search), g = (k, d) => (q.has(k) ? +q.get(k) : d), W = innerWidth, H = innerHeight;
let sim = new Sim({ map: q.get('map') || 'lawn', seed: 3 }), n = sim.nest, u = sim.map.up ? 1 : -1, state = q.get('state') || 'hero'; window.sim = sim;
const room = (k, x, y, rx, ry, s = .7) => { const r = n.addRoom(k, x, u * y, rx, ry, true); r.stock = r.cap * s; return r; };
if (sim.map.id === 'oak' && state !== 'start' && state !== 'bot') { n.tunnelNow([[.4, 5], [-4, 6], [-6, 7]]); room('nursery', -8, 6.6, 3.6, 1.9); n.tunnelNow([[1, 10], [-1, 14], [-3, 16]]); room('farm', -5.5, 16.5, 4, 2); n.tunnelNow([[1, 11], [4, 13.6]]); room('dew', 6.6, 14, 3.8, 2.1); room('post', 5.4, 3.3, 2.6, 1.5); n.tunnelNow([[.6, 3], [4, 3]]); const l = n.rooms[1]; l.stock = l.cap * .8; for (let i = 0; i < 10; i++) sim.brood.push({ ...sim.egg(false, i % 3 === 2 ? 2 : 1, (i * .37) % 1), x: -10 + i * .5, y: n.floorY(n.rooms[2]) + (i % 3) * .06 }); }
else if (state !== 'start' && state !== 'bot') {
  n.tunnelNow([[.4, u * 5], [-4, u * 4.6], [-8, u * 5]]); room('nursery', -11.5, 5, 4.6, 2.2); n.tunnelNow([[1, u * 4.6], [5, u * 3.9]]); room('post', 6.6, 3.6, 2.8, 1.7);
  n.tunnelNow([[-13, u * 6], [-13.6, u * 9], [-12.5, u * 12]]); room('farm', -12.2, 13, 5, 2.1); n.tunnelNow([[-8, u * 12.8], [-4, u * 10]]);
  n.tunnelNow([[1, u * 10], [1.6, u * 14], [4, u * 16]]); room('dew', 7.5, 15.4, 4.8, 2.3); n.tunnelNow([[11, u * 16], [14, u * 13], [14, u * 8]]);
  const l = n.rooms.find((r) => r.kind === 'larder'); l.stock = l.cap * .85; l.mix = [20, 14, 12, 10, 8].map((v) => v * l.stock / 64); const qn = n.rooms[0];
  for (let i = 0; i < 16; i++) sim.brood.push({ ...sim.egg(false, i % 3 === 2 ? 2 : 1, (i * .37) % 1), x: -14.8 + i * .5, y: n.floorY(n.rooms[2]) + (i % 3) * .06, room: 3 });
  sim.brood.push({ ...sim.egg(true, 1, .8), x: -9, y: n.floorY(n.rooms[2]) }, { ...sim.egg(true, 2, .8), x: -8, y: n.floorY(n.rooms[2]) });
}
if (state === 'bot') { const b = new Bot(sim); for (let i = 0; i < g('days', 20) * 40 * 30; i++) { sim.step(1 / 30); b.step(1 / 30); sim.events.length = 0; if (sim.phase !== 'play') break; } }
if (q.has('stage')) {   // the real stage with everybody's modules
  const { Stage } = await import('/src/render/stage.js'); const st = new Stage(document.getElementById('c'), { shots: true, quality: q.get('q') || 'high' }); st.load(sim);
  if (state === 'flood') { sim.wx = { t: 'storm', left: 99, k: 1 }; n.setWater(g('water', 22)); } if (q.has('tod')) sim.t = (Math.floor(sim.t / 40) + g('tod', .4)) * 40;
  st.rig.jump(g('x', 0), u * g('t', 7), g('d', 27)); for (let i = 0; i < 14; i++) st.update(.12);
  const t0 = performance.now(); for (let i = 0; i < 40; i++) { const x = (i * 7.3) % 40 - 20; n.carve(x, u * (28 + i % 5), .85); st.m.soil.update(sim, st.view, .016); } console.warn('dig ms', (performance.now() - t0) / 40);
  const S = st.m.soil, tm = (k, f) => { const a = performance.now(); for (let i = 0; i < 10; i++) f(); console.warn(k, ((performance.now() - a) / 10).toFixed(2), 'ms'); }; tm('measure bite', () => S.measure(200, 100, 216, 116)); tm('glow', () => S.glow()); tm('ease bite', () => S.ease([180, 80, 236, 136], .001)); tm('rooms', () => st.m.rooms.update(sim, st.view, .016)); tm('soil idle', () => S.update(sim, st.view, .016));
  if (q.has('reload')) { st.load(sim, true); for (let i = 0; i < 3; i++) st.update(.1); }
  st.render(); console.warn('info', JSON.stringify(st.renderer.info.render)); window.st = st; window.__ready = true; await new Promise(() => {});
}
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2f9e78);
const ren = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }); ren.setSize(W, H); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.toneMapping = THREE.NeutralToneMapping;
const night = g('night', 0), storm = g('storm', state === 'flood' ? 1 : 0);
const sun = new THREE.DirectionalLight(night ? 0x8fa8ff : storm ? 0xc8d8f0 : 0xfff0d8, night ? .7 : storm ? 1.3 : 2.5); sun.position.set(-12, 14, 20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 80 }); scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(night ? 0x5a70c8 : 0xcfeaff, night ? 0x502848 : 0xe08868, night ? .8 : storm ? 1 : 1.35));
{ const geo = new THREE.PlaneGeometry(100, 40, 200, 100).rotateX(-Math.PI / 2).translate(0, 0, sim.map.up ? 20 : -20), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundH(sim.map, p.getX(i), Math.abs(p.getZ(i)), sim.spoil)); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3fae6b })); m.receiveShadow = true; scene.add(m); }
const rig = new Rig(); rig.cam.aspect = W / H; rig.cam.updateProjectionMatrix(); rig.setMap(sim.map); rig.jump(g('x', 0), u * g('t', 7), g('d', 27)); rig.shake = 0;
const ctx = { scene, map: sim.map, sim, renderer: ren, quality: q.get('q') || 'high' }, soil = new Soil(ctx), rooms = new Rooms(ctx); window.soil = soil; window.rooms = rooms;
const view = { time: 3, dt: 0, camera: rig.cam, rig, lawnness: 0, night, storm, dist: rig.d, px: 40, quality: ctx.quality };
if (state === 'dig') { const r = n.planRoom('dew', 15.2, u * 17.6, 4.2, 2.2); const s = n.sites[0]; for (let i = 0; i < Math.min(g('bites', s.tn + 5), s.bites.length - 1); i++) n.digBite(s, s.bites[i]); n.planTunnel([[-13, u * 15], [-10, u * 19], [-5, u * 19.5]]); }
if (state === 'breach') { const T = sim.threats; T.openRaid({ a: 6, b: g('rival', 0), t: sim.t + 1 }); for (let i = 0; i < 80; i++) { sim.t += .05; for (const k of T.gaps) T.stepGap(k, .01); } if (g('shut', 0)) T.shutGap(T.gaps[0]); }
if (state === 'flood') { sim.wx = { t: 'storm', left: 30, k: 1 }; n.setWater(g('water', 22)); sim.plug.p = g('plug', 0); }
if (g('plug', 0)) sim.plug.p = g('plug', 0); if (g('mould', 0)) n.rooms.find((r) => r.kind === 'larder').mould = g('mould', 0); if (q.has('hole')) n.rooms.find((r) => r.kind === q.get('hole')).hole = 1;
window.simcost = 0; if (g('ants', 1)) { const c = new THREE.CapsuleGeometry(.22, .75, 4, 10).rotateZ(Math.PI / 2), m = new THREE.InstancedMesh(c, new THREE.MeshStandardMaterial({ color: 0xc9202c, roughness: .35 }), 40), M = new THREE.Matrix4(); let i = 0; for (const r of n.rooms) for (let k = 0; k < 3; k++) m.setMatrixAt(i++, M.makeTranslation(r.cx + (k - 1) * r.rx * .45 + .6, n.floorY(r) + .3, -.6 - k * .4)); m.count = i; m.castShadow = true; scene.add(m); }
window.frame = (dt = .05, k = 1) => { for (let i = 0; i < k; i++) { view.time += dt; rig.update(dt); view.lawnness = rig.lawnness; soil.update(sim, view, dt); rooms.update(sim, view, dt); } ren.render(scene, rig.cam); return ren.info.render; };
window.frame(.05); const N = g('frames', 12); const t0 = performance.now(); for (let i = 0; i < N; i++) { view.time += .05; soil.update(sim, view, .05); rooms.update(sim, view, .05); } if (q.get('pre')) soil.preview(q.get('pre') === 'room' ? { kind: 'room', cx: -4, cy: u * 18, rx: 4, ry: 2, ok: !g('bad', 0) } : { kind: 'tunnel', pts: [[-4, u * 14], [-2, u * 17], [3, u * 19]], ok: !g('bad', 0) }), soil.update(sim, view, .05);
console.warn('upd ms', (performance.now() - t0) / N); window.frame(.05); document.title = JSON.stringify(ren.info.render); console.warn('info', JSON.stringify(ren.info.render)); requestAnimationFrame(() => requestAnimationFrame(() => (window.__ready = true)));
