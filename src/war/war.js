// The long war as something to play: pointer and keys, lessons, warnings, sound, and which of the two views is on.
import { War, PAINT } from './rules.js';
import { LEVELS } from './levels.js';
import { MapView } from './mapview.js';
import { NestView } from './nestview.js';
import { Hud } from './hud.js';
import { STEP } from './fake.js';
import { Stroke } from './brush.js';
import { COLONY, PATCH, NP, NR, EDGE, GATHER, GUARD, DIG, KEEP, DOOR, NURSERY, LARDER, room, hillAt, isRoom, hillOf, patchOf, roomOf, nameOf, patchId, ekey } from './places.js';

export { War };
const P = (n) => patchId(n), START = P('Back lawn'), low = (s) => s[0].toLowerCase() + s.slice(1), SOON = { mower: ['The mower is coming', 'It rolls over the lawn and flattens whoever is there. Keep out scent holds your ants still in the grass, where the blades miss them.'], vac: ['Vacuum cleaner coming', 'It eats ants on the carpet. Keep out scent makes yours hide under the edge.'], rain: ['Rain is coming', 'Rain washes trails away in the yard. Trails in the house stay.'] };
const LESSONS = [
  { id: 'gather', icon: 'arrow', title: 'Take the Picnic', text: 'Your queen makes scent for you to paint with. Pick Gather and draw a line from your anthill to the Picnic. Foragers walk the line you draw.', hint: [START, P('Picnic'), GATHER], done: (w) => w.own('Picnic') || w.painted(GATHER) },
  { id: 'claim', icon: 'leaf', title: 'Hold it a moment', text: 'A few foragers alone on a place make it yours. Land brings food, and room for more ants.', done: (w) => w.war.land[0] > 1 },
  { id: 'scout', icon: 'ant', title: 'They look around too', text: 'Idle foragers scout by themselves and leave a faint trail, which grows as others use it. Your own scent always comes first.', ok: 'Got it' },
  { id: 'guard', icon: 'shield', title: 'Move your guards', text: 'Pick Guard and draw a line from your anthill to the Sandpit. A beetle lives there, and it takes a good few guards to beat it.', hint: [START, P('Sandpit'), GUARD], done: (w) => w.painted(GUARD) },
  { id: 'inside', icon: 'dig', title: 'Look inside', text: 'Tap your lawn, then Look inside. Every anthill has the same five rooms, also those of your enemies.', done: (w) => !!w.nest },
  { id: 'share', icon: 'shield', title: 'You have a neighbour', text: 'Every square has room for two anthills. A small blue one shares your lawn. It sleeps now, and it will not for long: go down and take its queen.', ok: 'Got it' },
  { id: 'win', icon: 'crown', title: 'How to win', text: 'Take the ground round an enemy anthill, go inside, and lead your guards down to the queen. Beat all three.', ok: 'Got it' },
  { id: 'princess', icon: 'crown', title: 'Land your princess', text: 'You have one princess. Tap a place you hold, away from home, and land her. She can even land next to an enemy anthill, if guards cover her.', done: (w) => w.war.nestsOf(0).length > 1 || !w.war.S.prin[0] },
];

export class WarGame {
  constructor(game, war) {
    this.g = game; this.war = war; this.stage = game.stage; this.map = null; this.nest = null; this.nv = new NestView(game.stage); this.acc = 0; this.mode = null; this.stroke = null; this.picked = this.hover = -1; this.touches = new Map(); this.keys = new Set(); this.p = { x: 0, y: 0, sx: 0, sy: 0 }; this.first = war.S.nests[START]?.c === 0 ? START : (war.nestsOf(0)[0] ?? START); this.saveT = 0; this.endT = 0; this.seen = {}; this.audio = { heat: 0, homes: [] }; this.stopped = 0; this.levelName = LEVELS[war.S.level].name;
    this.step = war.S.t < 2 && !game.profile.warTaught ? 0 : -1; const C = game.canvas; this.off = new AbortController(); const o = { signal: this.off.signal }, on = (t, e, f, x) => t.addEventListener(e, f, { ...o, ...x });
    on(C, 'pointerdown', (e) => this.down(e)); on(window, 'pointermove', (e) => this.move(e)); on(window, 'pointerup', (e) => this.up(e)); on(window, 'pointercancel', (e) => this.up(e, true)); on(window, 'keydown', (e) => this.key(e)); on(window, 'keyup', (e) => this.keys.delete(e.code)); on(window, 'blur', () => { this.keys.clear(); this.cancel(); });
    on(C, 'wheel', (e) => { e.preventDefault(); if (this.can()) this.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * .0017), e.clientX, e.clientY); }, { passive: false });
  }
  build() { this.map = new MapView(this.stage.renderer, this.stage.quality, this.g.settings); this.map.resize(innerWidth, innerHeight); if (this.map.wide > 1.05) this.map.flyTo(PATCH[this.first % NP].x, PATCH[this.first % NP].y - 2, this.map.most * .62); this.hud ||= new Hud(this.g, this); }
  /** The graphics card was reset, or the quality changed: both views are made again from the rules, which never stopped. */
  rebuild() { const m = this.map; m?.dispose(); this.build(); if (m) for (const k of ['tx', 'tz', 'tk', 'x', 'z', 'k']) this.map[k] = m[k]; if (this.nest) this.nest.open(this.war, this.nest.p); }
  resize() { this.map?.resize(innerWidth, innerHeight); }
  get warm() { return this.nest ? null : this.map; }
  save() { return !this.war.S.over && this.mode !== 'paint' ? this.g.saveWar(this.war) : false; }
  dispose() { this.off.abort(); this.map?.dispose(); this.hud?.dispose(); this.nest = null; }

  // ---------------------------------------------------------------- pointer
  can() { return !this.g.ui.blocking && !this.war.S.over; }
  ndc(x, y) { return [x / innerWidth * 2 - 1, 1 - y / innerHeight * 2]; }
  placeAt(x, y) { const n = this.ndc(x, y); return (this.nest || this.map).placeAt(n[0], n[1]); }
  zoom(f, x, y) { const n = this.ndc(x, y); if (this.nest) this.stage.rig.zoom(f, n[0], n[1]); else this.map.zoom(f, n[0], n[1]); }
  panPx(dx, dy) { if (this.nest) { const v = this.stage.view; this.stage.rig.pan(-dx / v.px, dy / v.px); } else this.map.pan(dx, dy); }
  down(e) {
    this.g.wake(); if (!this.can()) return; const p = this.p; p.x = p.sx = e.clientX; p.y = p.sy = e.clientY;
    if (e.pointerType === 'touch') { this.touches.set(e.pointerId, [e.clientX, e.clientY]); if (this.touches.size === 2) { this.cancel(); this.mode = 'pinch'; this.pin = this.pinch(); return; } if (this.touches.size > 2) return; }
    this.id = e.pointerId; if (e.button === 1 || e.button === 2) { this.mode = 'pan'; return; } if (e.button) return; this.mode = 'press'; this.wiping = e.shiftKey; try { this.g.canvas.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
  }
  pinch() { const [a, b] = [...this.touches.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; }
  move(e) {
    const p = this.p, dx = e.clientX - p.x, dy = e.clientY - p.y; if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (this.mode === 'pinch') { if (this.touches.size === 2) { const q = this.pinch(); this.panPx(q[0] - this.pin[0], q[1] - this.pin[1]); if (q[2] > 10) this.zoom(this.pin[2] / q[2], q[0], q[1]); this.pin = q; } return; }
    p.x = e.clientX; p.y = e.clientY; if (this.mode && e.pointerId !== this.id) return; if (this.mode === 'pan') { this.panPx(dx, dy); return; } if (this.mode === 'press' && Math.hypot(p.x - p.sx, p.y - p.sy) > 7) this.begin(); if (this.mode === 'paint') { const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of L.length ? L : [e]) this.fed.push([c.clientX, c.clientY]); if (this.fed.length > 60) this.fed.splice(0, this.fed.length - 60); } else if (this.mode === 'wipe') this.wipeAt(); else this.hover = e.target === this.g.canvas && e.pointerType !== 'touch' && !this.nest ? this.placeAt(p.x, p.y) : -1;
  }
  up(e, lost) {
    this.touches.delete(e.pointerId); if (this.mode === 'pinch') { if (!this.touches.size) this.mode = null; return; } if (!this.mode || e.pointerId !== this.id) return; const m = this.mode; this.mode = null; if (m === 'press' && !lost) this.tap(this.placeAt(this.p.sx, this.p.sy)); if (m === 'paint') lost ? this.drop() : this.commit();
  }
  cancel() { if (this.mode === 'paint') this.drop(); this.mode = null; this.touches.clear(); }
  drop() { this.stroke = null; this.g.audio?.brush('end', { type: this.g.brush, len: 0, speed: 0 }); }
  spotAt(x, y) { const n = this.ndc(x, y); return (this.nest || this.map).spotAt(n[0], n[1]); }
  begin() {
    const p = this.p, k = this.g.brush; if (this.wiping) { this.mode = 'wipe'; this.wipeAt(); return; } let q = this.spotAt(p.sx, p.sy); if (!q && this.nest && k < 2) { this.mode = null; this.g.ui.toast('Paint inside the tunnels, or out on the ground', 'info', { x: p.x, y: p.y }); return; } if (!q) { this.mode = 'pan'; return; }
    if (q.p < 0) { const r = this.placeAt(p.sx, p.sy); if (r < 0) { this.mode = null; return; } q = { ...q, p: r }; }
    this.picked = -1; this.mode = 'paint'; this.fed = []; this.bx = p.sx; this.by = p.sy; this.fast = 0; this.dry = false; const top = this.nest && q.z && roomOf(q.p) === DOOR ? hillAt(hillOf(q.p)) : null;
    this.stroke = new Stroke(this.war, k, top ? { p: patchOf(q.p), z: 0, x: top[0], y: top[1] } : q); if (top) this.stroke.to(q); this.g.audio?.brush('start', { type: k, len: 0, speed: 0 });
  }
  /** Bring the brush to a point of the screen, touching everything on the way. */
  brushTo(x, y) {
    const s = this.stroke, n = Math.min(80, Math.ceil(Math.hypot(x - this.bx, y - this.by) / 6)), ox = this.bx, oy = this.by; for (let i = 1; i <= n && !this.dry; i++) { const q = this.spotAt(ox + (x - ox) * i / n, oy + (y - oy) * i / n); if (q && !s.to(q)) { this.dry = true; this.g.audio?.brush('empty', { type: s.k }); this.hud.empty(); } } this.bx = x; this.by = y;
  }
  /** Every frame of a stroke. The brush glides after the pointer, and the view glides along at the edge of the screen. */
  glide(dt) {
    const x = this.p.x, y = this.p.y, L = this.fed, k = Math.max(1, L.length), sm = 1 - Math.exp(-dt / k * (this.g.settings.smooth > .01 ? 40 - 26 * this.g.settings.smooth : 400)), ex = x < 46 ? 1 : x > innerWidth - 46 ? -1 : 0, ey = y < 40 ? 1 : y > innerHeight - 26 ? -1 : 0;
    if (ex || ey) this.panPx(ex * dt * 320, ey * dt * 320); const ox = this.bx, oy = this.by; for (let i = 0; i < k; i++) { const c = i < k - 1 ? L[i] : [x, y]; this.brushTo(this.bx + (c[0] - this.bx) * sm, this.by + (c[1] - this.by) * sm); } L.length = 0;
    this.fast += (Math.hypot(this.bx - ox, this.by - oy) / 34 / Math.max(dt, .004) - this.fast) * .2; if (!this.dry) this.g.audio?.brush('move', { type: this.stroke.k, len: this.stroke.len, speed: this.fast });
  }
  commit() {
    const s = this.stroke, W = this.war, U = this.g.ui, at = { x: this.p.x, y: this.p.y }; if (!this.dry) this.brushTo(this.p.x, this.p.y); this.stroke = null; const first = s.segs[0].p, len = s.len, { n, some } = s.done(); this.g.audio?.brush('end', { type: s.k, len: some ? len : 0, speed: 0 });
    if (!some) { if (s.why === 'scent' || W.S.scent < PAINT[s.k]) this.hud.empty(); else if (s.k === DIG) U.toast(s.why === 'dug' ? 'There is already a way through here' : 'Drag Dig across a wall, from your side to the other', 'bad', at); return; }
    if (s.why === 'wall' && !n) U.toast('There is a wall. Dig scent makes a hole in it', 'bad', at);
    this.laid = { ...this.laid, [s.k]: 1 }; if (s.k < 2 && n) { const a = s.segs[0].p, have = W.base(a, 0, s.k) || W.here(a, 0, s.k), fed = Object.values(W.S.trails).some((t) => !t.c && t.k === s.k && t.b === a); if (!have && !fed) U.toast(`No ${s.k ? 'guards' : 'foragers'} at ${isRoom(a) ? low(nameOf(a)) : nameOf(a)}. Join the line to your anthill, or to where they are`, 'bad'); }
    if (s.k === DIG && !W.base(first, 0, 0) && !W.base(first, 0, 1)) U.toast('Nobody is there to dig yet. Lead some ants to this side of the wall', 'bad');
  }
  wipeAt() { const q = this.spotAt(this.p.x, this.p.y); if (!q) return; let n = 0; if (q.p >= 0) n = this.war.rub(q.p, q.x, q.y); else for (let r = 0; r < NR; r++) n += this.war.rub(room(this.nest.p, r), q.x, q.y); if (n) this.g.ui.sound('close'); }
  tap(p) {
    const { sx, sy } = this.p; if (this.nest ? !this.tapHill(sx, sy) && this.ask(sx, sy) : this.map.view.px > 34 && this.ask(sx, sy)) return; if (this.nest) return;
    this.picked = p === this.picked ? -1 : p; if (p >= 0) this.g.ui.sound('tap');
  }
  /** Another anthill on the grass above: go and look inside, if somebody is there to show the way. */
  tapHill(x, y) {
    const W = this.war; for (const k in W.S.nests) {
      const h = +k, m = this.nest.moundAt(h), p = h % NP; if (!m || Math.abs(m.x - x) > m.r || y > m.y + 6 || y < m.top) continue;
      if (!W.S.nests[k].c || W.here(p, 0) > 0 || W.S.owner[p] === 0) this.enterNest(h); else this.g.ui.toast(`Get some ants to ${PATCH[p].n} first`, 'bad', { x, y }); return true;
    } return false;
  }
  /** Tap an ant, or your queen, to hear what she is doing. */
  ask(x, y) {
    const v = this.nest || this.map, S = this.war.S, U = this.g.ui, say = (t) => { U.sound('tap'); U.toast(t, 'info', { x, y: y - 24 }); return true; }; let best = null, bd = 26;
    for (const a of S.ants) { let q; if (!this.nest) { if (isRoom(a.p)) continue; q = this.map.project(a.x, a.y, .6); } else if (isRoom(a.p)) { if (hillOf(a.p) !== v.p) continue; q = this.stage.project(1, a.x, a.y, 1); } else { if (!v.sees(a.p)) continue; const [X, G] = v.toLawn(a.x, a.y); q = this.stage.project(0, X, G, .3); } const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = a; } }
    if (this.nest) { const N = S.nests[v.p], q = N && this.stage.project(1, N.x, N.y + 1, 1); if (q && Math.hypot(q.x - x, q.y - y) < 60) return say(N.c ? `The ${COLONY[N.c].tag.toLowerCase()} queen: She bites. Bring plenty of guards` : 'The queen: Making scent for you to paint with'); } if (!best) return false;
    const a = best, who = a.c ? `${COLONY[a.c].tag} ${a.k ? 'guard' : 'forager'}` : a.k ? 'Guard' : 'Forager', does = a.bite > 0 ? 'Fighting' : a.f ? 'Hauling food home' : a.st === 'go' ? (a.k ? 'Answering the pink trail' : 'Following her nose') : a.k ? 'Holding this spot' : a.p < NP && this.war.homeward(a.p, a.c) ? 'Looking for something to carry' : 'Looking round'; return say(`${who}: ${a.c && !a.bite ? 'Up to no good' : does}`);
  }
  settle(p) { if (this.war.settle(0, p)) { this.map.sprite('star', PATCH[p].x, PATCH[p].y, 1.6); this.map.burst(PATCH[p].x, PATCH[p].y, 22, 0xc96b45, 3, .16, 3, 1); this.picked = -1; } }
  share(d) { const S = this.war.S; S.share[0] = Math.round(Math.max(.1, Math.min(.8, S.share[0] + d)) * 100) / 100; }

  // ---------------------------------------------------------------- the two views
  enterNest(p) { if (!this.war.S.nests[p]) return; this.cancel(); this.picked = -1; const c = this.war.S.nests[p].c; this.g.raise(() => { this.nv.open(this.war, p); this.nest = this.nv; }, c ? `The ${COLONY[c].tag.toLowerCase()} anthill` : 'Your anthill', `Under the ${low(PATCH[p % NP].n)}`); }
  leaveNest() { if (!this.nest) return; const p = this.nest.p % NP; this.cancel(); this.nest = null; this.map.flyTo(PATCH[p].x, PATCH[p].y, this.map.tk); if (!this.g.ui.still) this.g.canvas.animate([{ opacity: .2 }, { opacity: 1 }], 260); }
  look(p) { const g = patchOf(p); if (isRoom(p) && this.war.S.nests[hillOf(p)]) { const h = hillOf(p); if (!this.nest || this.nest.p !== h) this.enterNest(h); return; } this.leaveNest(); this.map.flyTo(PATCH[g].x, PATCH[g].y); }
  menu() { this.cancel(); this.hud.menu(); }
  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const U = this.g.ui, k = e.key; if (e.code === 'F11') { e.preventDefault(); this.g.toggleFullscreen(); return; } if (U.blocking) { U.key(e); return; } const A = document.activeElement, focus = A && A !== document.body && U.root.contains(A) && A.matches(':focus-visible');
    if (k === 'Escape') { if (this.mode) this.cancel(); else if (this.picked >= 0) this.picked = -1; else if (this.nest) this.leaveNest(); else this.menu(); e.preventDefault(); return; } if (focus && (k === ' ' || k === 'Enter')) return; if (k === ' ') { this.g.togglePause(); U.sound('tap'); e.preventDefault(); return; } const i = '1234'.indexOf(k); if (k.length === 1 && i >= 0 && !this.mode) { this.g.setBrush(i); U.sound('tap'); return; } if (/^Arrow/.test(k)) e.preventDefault(); this.keys.add(e.code);
  }

  // ---------------------------------------------------------------- time
  tick(dt) {
    const W = this.war, S = W.S, g = this.g; if (!this.map || !this.hud) return; const K = this.keys, sp = dt * 620, X = (K.has('ArrowRight') || K.has('KeyD') ? 1 : 0) - (K.has('ArrowLeft') || K.has('KeyA') ? 1 : 0), Y = (K.has('ArrowDown') || K.has('KeyS') ? 1 : 0) - (K.has('ArrowUp') || K.has('KeyW') ? 1 : 0); if (X || Y) this.panPx(-X * sp, -Y * sp); if (K.has('Equal') || K.has('NumpadAdd')) this.zoom(1 - dt, innerWidth / 2, innerHeight / 2); if (K.has('Minus') || K.has('NumpadSubtract')) this.zoom(1 + dt, innerWidth / 2, innerHeight / 2);
    this.acc += dt * g.speed; let n = 0; while (this.acc >= STEP && n++ < 24) { this.acc -= STEP; W.step(STEP); } if (this.acc > STEP) this.acc = 0; const ev = W.events; W.events = []; for (const e of ev) this.event(e); this.teach();
    if (this.mode === 'paint') this.glide(dt);
    if (this.nest) { if (!this.nest.update(W, dt, this.acc, this.stroke)) this.leaveNest(); else this.stage.render(); } if (!this.nest) { this.map.update(W, dt, this.acc, this.stroke || this.hint()); this.map.render(); }
    g.ui.setCursor({ x: this.p.x, y: this.p.y, brush: g.brush, active: this.mode === 'paint' || this.mode === 'wipe', visible: !g.ui.blocking && this.mode !== 'pan', view: this.nest ? this.stage.view : this.map.view });
    this.hud.update(dt); g.ui.update(dt); this.sound(dt); if (S.over && this.endT >= 0 && (this.endT += dt) > 2.4) { this.endT = -1; this.finish(); } if (!S.over && (this.saveT += dt) > 20 && !this.mode) { this.saveT = 0; this.save(); }
  }
  finish() { const won = this.war.S.over > 0, Pr = this.g.profile, L = this.war.S.level; this.g.dropWar(); if (won) { Pr.wars = { ...Pr.wars, [L]: (Pr.wars?.[L] || 0) + 1 }; this.g.saveProfile(); } this.endLessons(true); if (this.nest) this.leaveNest(); this.hud.end(won); }

  // ---------------------------------------------------------------- what happened, for eye and ear
  event(e) {
    const W = this.war, U = this.g.ui, M = this.map, p = e.p, inNest = p !== undefined && isRoom(p), here = inNest ? this.nest && this.nest.p === hillOf(p) : !this.nest && p !== undefined, FX = this.nest ? this.stage.m.fx : null, C = (c) => low(COLONY[c].name), up = (s) => s[0].toUpperCase() + s.slice(1); let snd = e.type, gain = here ? 1 : 0;
    if (inNest && here && ['clash', 'death', 'answer', 'store', 'hatch'].includes(e.type)) FX.event({ type: e.type, x: e.x, y: e.y, zone: 1 });
    switch (e.type) {
      case 'clash': case 'chomp': this.audio.heat = Math.min(1, this.audio.heat + (here ? .06 : 0)); if (here && !inNest && Math.random() < .35) M.burst(e.x, e.y, 3, 0xffe08a, 1.6, .07, 1.4, .35); break;
      case 'death': if (here && !inNest) M.burst(e.x, e.y, 7, [0xf26a5c, 0x8ea6ff, 0xcf9bff, 0x8fd687][e.c], 1.3, .13, 1.3, .8); break;
      case 'answer': case 'scout': if (here && !inNest && Math.random() < .25) M.sprite(e.type === 'scout' ? 'q' : 'bang', e.x, e.y, .7); gain *= .6; break;
      case 'store': if (e.c) return; this.audio.homes.push(W.t); gain = here ? .8 : .12; break; case 'pick': gain *= .4; break; case 'hatch': gain = here ? .8 : .1; break;
      case 'beaten': M.sprite('star', e.x, e.y, 1.6); if (e.c === 0) U.toast(`The beetle has left ${PATCH[p].n}`, 'good'); break;
      case 'claim': { snd = null; if (inNest) { if (!e.c && here) { this.stage.m.fx.event({ type: 'roomdone', x: 0, y: -8, zone: 1 }); snd = 'sealed'; } else if (e.old === 0) { snd = 'breach'; U.toast(`They hold your ${low(nameOf(p))}`, 'bad'); } if (!e.c) U.toast(`${nameOf(p)} taken`, 'good'); gain = .8; break; } const q = PATCH[p]; if (!e.c) { M.sprite('star', q.x, q.y, 1.1); M.burst(q.x, q.y, 12, 0xffcf1f, 2.2, .1, 2.2, .9); snd = 'roomdone'; gain = .7; U.toast(`${q.n} is yours`, 'good'); } else if (e.old === 0) { snd = 'warn'; gain = .8; U.toast(`${up(C(e.c))} took ${q.n}`, 'bad'); } break; }
      case 'loot': if (!e.c) U.toast(`Their larder is yours: ${e.f} food`, 'good'); snd = 'store'; break; case 'young': if (!e.c) U.toast('Their young will grow up as your ants', 'good'); snd = 'hatch'; gain = 1; break;
      case 'dug': if (!e.c) { U.toast(inNest ? 'The short cut to the queen is open' : `A hole from ${PATCH[e.a].n} to ${PATCH[e.b].n}`, 'good'); snd = 'roomdone'; gain = .8; } else snd = null; break;
      case 'settle': M.burst(...hillAt(e.h), 18, 0xc96b45, 3, .16, 3, 1); snd = e.c ? null : 'roomdone'; gain = 1; U.toast(e.c ? W.hillOn(p, 0) >= 0 ? `${up(C(e.c))} has dug in next to you: ${PATCH[p].n}` : `${up(C(e.c))} has a new anthill: ${PATCH[p].n}` : 'Your princess has a home of her own', e.c ? 'info' : 'good'); break; case 'princess': if (e.c) return; U.toast('A princess is ready to land', 'good'); snd = 'hatch'; gain = 1; break;
      case 'fall': M.shake = .7; M.burst(...hillAt(e.h), 40, 0xc96b45, 4, .2, 4, 1.2); snd = e.c ? 'beaten' : 'breach'; gain = 1; U.toast(e.c ? (e.last ? `${up(C(e.c))} is beaten` : `An anthill of ${low(C(e.c))} has fallen`) : 'One of your anthills has fallen', e.c ? 'good' : 'bad'); if (e.h === this.first && !e.c) this.first = W.nestsOf(0)[0] ?? -1; break;
      case 'house': U.toast(e.c ? `${up(C(e.c))} holds the whole house` : 'The whole house is yours: more food, and no more vacuum cleaner', e.c ? 'bad' : 'good'); snd = e.c ? 'warn' : 'roomdone'; gain = 1; break;
      case 'soon': this.soon = e.k; snd = 'warn'; gain = .7; break; case 'start': snd = e.k === 'rain' ? 'storm' : 'mower'; gain = .9; this.soon = e.k; break; case 'done': this.soon = null; snd = null; break; case 'over': snd = e.won ? 'flight' : 'lost'; gain = 1; break;
    }
    if (snd && gain > .02) this.g.audio?.event({ ...e, type: snd, zone: inNest ? 1 : 0 }, this.ear(e, gain));
  }
  ear(e, gain) { if (e.x === undefined || (e.p !== undefined && isRoom(e.p) !== !!this.nest)) return { pan: 0, gain }; const q = this.nest ? this.stage.project(1, e.x, e.y) : this.map.project(e.x, e.y); return { pan: Math.max(-1, Math.min(1, (q.x / innerWidth * 2 - 1) * .8)), gain: gain * (this.nest ? 1 : Math.min(1, .75 / this.map.k)) }; }
  sound(dt) {
    const A = this.g.audio; if (!A) return; const a = this.audio, S = this.war.S, st = (this.as ||= {}); a.heat = Math.max(0, a.heat - dt * .35); while (a.homes.length && a.homes[0] < S.t - 60) a.homes.shift(); const deep = this.inside(), e = S.ev;
    Object.assign(st, { screen: this.g.ui.screens.top?.name === 'warend' ? 'result' : 'play', season: 1, map: 'lawn', night: 0, storm: 0, rain: !!(e.on && e.k === 'rain'), spider: false, raid: deep >= 0, tension: deep >= 0 ? 1 : a.heat > .25 ? .7 : 0, lawnness: this.nest ? .1 : 1, day: Math.min(59, 20 + S.t / 60), tod: .3, speed: this.g.speed, ants: this.war.pop[0], busy: a.homes.length, mowerSoon: !!this.soon && this.soon !== 'rain', mower: !!(e.on && e.k !== 'rain'), won: S.over >= 0 }); A.update(dt, st);
  }
  /** The room of one of the player's anthills that has enemies in it, the deepest first. */
  inside() { for (const p of this.war.nestsOf(0)) for (let r = 4; r >= 0; r--) if (this.war.foes(room(p, r), 0) > .9) return room(p, r); return -1; }

  /** The most pressing trouble. */
  alarm() {
    const W = this.war, S = W.S, t = performance.now(); if (this.alT > t) return this.al; this.alT = t + 250; const was = this.al, set = (o) => { if (was && was.key === o.key) { this.al = { ...was, ...o }; } else this.al = o; return this.al; };
    if (S.over) return set({ key: 'over', pri: 90, icon: S.over > 0 ? 'crown' : 'warn', title: S.over > 0 ? 'The war is won' : 'The war is lost', text: S.over > 0 ? 'The last enemy queen has fallen.' : 'Your last queen has fallen.' });
    const q = this.inside(); if (q >= 0) { const g = patchOf(q); if (!(this.seen[g] > S.t - 60) && this.g.settings.autoPause !== false && this.g.speed && !this.mode) { this.g.setSpeed(0); this.halted = S.t; } this.seen[g] = S.t; return set({ key: 'in' + g, pri: 92, icon: 'warn', p: q, title: 'They are inside', text: `Enemies are in your ${PATCH[g].n} anthill, at the ${low(nameOf(q))}. Bring guards home, and lead them down.${this.halted === S.t ? ' The clock is stopped so you can think.' : ''}` }); }
    for (const h of W.nestsOf(0)) if (W.sieged(h)) { const p = h % NP; return set({ key: 'cut' + h, pri: 86, icon: 'warn', p, title: 'You are cut off', text: `Enemies hold the ground over your ${PATCH[p].n} anthill. Lead the guards inside back up before they starve.` }); }
    if (this.soon && SOON[this.soon]) { const s = SOON[this.soon]; return set({ key: 's' + this.soon, pri: 82, icon: this.soon === 'rain' ? 'rain' : 'warn', p: this.soon === 'vac' ? S.ev.p : undefined, title: S.ev.on ? { mower: 'The mower is here', vac: 'The vacuum is here', rain: 'It is raining' }[this.soon] : s[0], text: s[1] }); }
    let hot = -1, hv = 0; for (let p = 0; p < NP; p++) if (S.owner[p] === 0) { const f = S.nests[p + NP]?.small && S.t < 240 ? 0 : W.foes(p, 0), v = f - W.here(p, 0, 1) * .5; if (f > 1.5 && v > hv) { hv = v; hot = p; } } if (hot >= 0) { let c = 1, m = 0; for (let k = 1; k < 4; k++) if (W.here(hot, k) > m) { m = W.here(hot, k); c = k; } return set({ key: 'hit' + hot, pri: 70, icon: 'shield', p: hot, title: `Attack on ${PATCH[hot].n}`, text: `${m} ants of ${low(COLONY[c].name)} are there against ${W.here(hot, 0, 1)} of your guards. Lead more in, or let it go.` }); }
    if (S.food[0] < 12) return set({ key: 'food', pri: 60, icon: 'food', title: 'The larder is empty', text: 'Lead foragers to rich ground and keep the way home open. Ants starve when nothing comes in.' });
    if (this.lesson) { this.al = null; return null; } if (this.nest) { const N = S.nests[this.nest.p]; if (N && N.c) { const r = [LARDER, NURSERY].find((r) => !N.loot[r]), G = this.nest.p; let raid = 0; for (let k = 0; k < NR; k++) raid += W.here(room(G, k), 0, 1); return set({ key: 'raid', pri: 40, icon: 'crown', title: raid ? 'On to the queen' : 'Two ways to the queen', text: raid ? 'Keep the pink trail strong as far as her room. She bites, so do not send them one by one.' : W.base(G, 0, 1) < 6 ? 'Gather guards on the ground above first. Then drag Guard from the top down through the rooms.' : r ? 'The larder side is short. The nursery side has their guards, and young you can raise as yours.' : 'Dig straight down from the way in, or go on through the rooms.' }); } }
    else { for (const h in S.nests) { const N = S.nests[h], g = h % NP; if (N.c && S.owner[g] === 0) return set({ key: 'go' + h, pri: 42, icon: 'crown', p: g, title: W.hillOn(g, 0) >= 0 ? 'You share this square' : 'Their door is yours', text: W.hillOn(g, 0) >= 0 ? `A ${COLONY[N.c].tag.toLowerCase()} anthill stands next to yours at ${PATCH[g].n}. Gather guards there, tap the square and go inside before it grows.` : `You hold the ground over ${low(COLONY[N.c].name)}'s anthill at ${PATCH[g].n}. Tap it to go inside.` }); } if (S.prin[0] && W.land[0] > 3 && W.nestsOf(0).length < 4) return set({ key: 'prin', pri: 41, icon: 'crown', title: 'A princess is waiting', text: 'Tap a place you hold to land her there. With four guards to cover her she can also land beside an enemy anthill.' }); }
    this.al = null; return null;
  }

  // ---------------------------------------------------------------- lessons
  get lesson() { return this.step >= 0 && this.step < LESSONS.length ? { ...LESSONS[this.step], n: this.step, of: LESSONS.length } : null; }
  own(n) { return this.war.S.owner[P(n)] === 0; }
  painted(k) { return !!this.laid?.[k]; }
  teach() { const L = this.lesson; if (!L) return; if (L.done && L.done(this)) { this.g.ui.sound('good'); this.nextLesson(); } }
  nextLesson() { this.step++; if (this.step >= LESSONS.length) this.endLessons(); }
  endLessons(quiet) { this.step = -1; if (!quiet && !this.g.profile.warTaught) { this.g.profile.warTaught = true; this.g.saveProfile(); } }
  /** A ghost of the stroke the lesson asks for. */
  hint() { const h = this.lesson?.hint; if (!h || this.mode) return null; return { k: h[2], list: [h[0], h[1]] }; }
}
