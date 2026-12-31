// Mouse, touch, pen, keyboard and gamepad. Everything ends up as one pointer that can paint, pan and zoom.
import { GATHER, GUARD, DIG, KEEP } from './sim/constants.js';

export class Input {
  constructor(game, canvas) {
    this.game = game; this.canvas = canvas; this.p = { x: innerWidth / 2, y: innerHeight / 2, sx: 0, sy: 0 }; this.mode = null; this.fed = []; this.touches = new Map(); this.keys = new Set(); this.pad = { x: 0, y: 0, on: false, was: [], nav: 0 }; this.padUi = true;
    canvas.addEventListener('pointerdown', (e) => this.down(e)); addEventListener('pointermove', (e) => this.move(e)); addEventListener('pointerup', (e) => this.up(e)); addEventListener('pointercancel', (e) => this.up(e, true));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!this.can()) return; const n = this.ndc(e.clientX, e.clientY); if (e.ctrlKey || Math.abs(e.deltaX) < 1) this.rig.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * .0017), n[0], n[1]); else this.panPx(-e.deltaX, -e.deltaY); }, { passive: false });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (this.game.state === 'flight' || this.game.state === 'war') return; if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName) && !/^(Escape|Tab|ArrowUp|ArrowDown)$/.test(e.key)) return; if (this.mode && e.key === 'Escape') { this.cancel(); e.preventDefault(); return; } if (this.game.ui.key(e)) return; if (e.key === 'Enter' && !e.repeat && this.can()) { this.pen(); e.preventDefault(); return; } this.keys.add(e.code); if (e.code === 'F11') { e.preventDefault(); this.game.toggleFullscreen(); } if (e.code === 'KeyF') this.game.home(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); if (this.mode) this.finish(true); });
  }
  get rig() { return this.game.stage.rig; }
  can() { return this.game.state === 'play' && !this.game.ui.blocking; }
  ndc(x, y) { return [x / innerWidth * 2 - 1, 1 - y / innerHeight * 2]; }
  at(x, y) { const n = this.ndc(x, y); return this.rig.pick(n[0], n[1]); }
  panPx(dx, dy) { const v = this.game.stage.view; this.rig.pan(-dx / v.px, dy / v.px * (1 + v.lawnness * .45)); }

  down(e) {
    this.game.wake(); if (!this.can()) return; if (this.penned) this.pen(); this.kind = e.pointerType; this.p.x = e.clientX; this.p.y = e.clientY;
    if (e.pointerType === 'touch') {
      this.touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.touches.size === 2) { if (this.mode && this.mode !== 'pinch') this.cancel(); this.mode = 'pinch'; this.pin = this.pinch(); return; }
      if (this.touches.size > 2) return;
    }
    if (e.button === 1 || e.button === 2) { this.mode = 'pan'; this.id = e.pointerId; return; }
    if (e.button !== 0) return; this.id = e.pointerId; this.mode = 'press'; this.p.sx = e.clientX; this.p.sy = e.clientY; this.erase = e.shiftKey; try { this.canvas.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
  }
  /** Enter puts the brush down on the ground, the arrow keys draw with it, and Enter lifts it again. */
  pen() {
    const p = this.p; if (this.penned) { this.penned = false; if (this.mode === 'press') this.tap(p.x, p.y); else if (this.mode) this.finish(); this.mode = null; return; }
    if (this.mode) return; if (this.kind === undefined || this.byKeys) { p.x = innerWidth / 2; p.y = innerHeight / 2; } this.kind = 'mouse'; p.sx = p.x; p.sy = p.y; this.mode = 'press'; this.erase = false; this.penned = true;
  }
  pinch() { const [a, b] = [...this.touches.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; }
  move(e) {
    this.kind = e.pointerType; this.pad.on = this.byKeys = false; const dx = e.clientX - this.p.x, dy = e.clientY - this.p.y;
    if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) this.touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (this.mode === 'pinch') { if (this.touches.size === 2) { const q = this.pinch(), n = this.ndc(q[0], q[1]); this.panPx(q[0] - this.pin[0], q[1] - this.pin[1]); if (q[2] > 10) this.rig.zoom(this.pin[2] / q[2], n[0], n[1]); this.pin = q; } return; }
    this.p.x = e.clientX; this.p.y = e.clientY; if (this.mode === 'paint' && e.pointerId === this.id) { const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of L.length ? L : [e]) this.fed.push([c.clientX, c.clientY]); if (this.fed.length > 60) this.fed.splice(0, this.fed.length - 60); }   // every point counts, or quick curves lose their corners
    if (this.mode === 'pan') this.panPx(dx, dy);
    if (this.mode === 'press' && Math.hypot(e.clientX - this.p.sx, e.clientY - this.p.sy) > 7) this.start();
  }
  up(e, lost) {
    if (e.pointerType === 'touch') this.touches.delete(e.pointerId);
    if (this.mode === 'pinch') { if (!this.touches.size) this.mode = null; return; } if (!this.mode || e.pointerId !== this.id) return;
    if (!lost && (e.clientX || e.clientY)) { this.p.x = e.clientX; this.p.y = e.clientY; }
    if (this.mode === 'press' && !lost) this.tap(this.p.sx, this.p.sy); else this.finish(lost); this.mode = null;
  }

  // ---- drawing ----
  start() {
    const g = this.game, s = g.sim, q = this.at(this.p.sx, this.p.sy), b = g.brush; this.mode = null; if (!q || !s) return; this.w = { x: q.x, y: q.y, zone: q.zone }; this.pts = [[q.x, q.y]];
    if (this.erase) { this.mode = 'erase'; return; }
    if (b === DIG) {
      if (s.doorNear(q.x, q.y, q.zone) || (q.zone === 1 && s.gapNear(q.x, q.y))) { this.mode = 'digat'; return; }
      if (q.zone === 0) { g.ui.toast('Dig scent works inside the nest, or on the door to plug it', 'info', { x: this.p.x, y: this.p.y }); return; }
      this.mode = s.nest.isOpen(q.x, q.y) ? 'tunnel' : 'room'; g.audio?.brush('start', { type: DIG, len: 0, speed: 0 }); return;
    }
    if (q.zone === 1 && !s.nest.isOpen(q.x, q.y)) { const o = near(s, q.x, q.y); if (!o) { g.ui.toast('Paint inside the tunnels, or out on the ground', 'info', { x: this.p.x, y: this.p.y }); return; } this.w.x = o[0]; this.w.y = o[1]; }
    // a stroke that starts in the mouth of the nest may be going either way: wait and see
    if (q.zone === 1 && b < 2 && Math.abs(q.x) < 2.6 && Math.abs(q.y) < 3.2) { this.mode = 'mouth'; return; }
    this.lay(); }
  lay() {
    const g = this.game, s = g.sim, b = g.brush; this.mode = 'paint'; this.fed.length = 0; s.paintBegin(b, this.w.zone, this.w.x, this.w.y); g.audio?.brush('start', { type: b, len: 0, speed: 0 }); this.dry = false; this.fast = 0;
  }
  cancel() { const g = this.game; if (this.mode === 'paint') { g.sim.trails.undo(); g.sim.grid = null; } g.stage.m.soil?.preview?.(null); g.audio?.brush('end', { type: g.brush, len: 0, speed: 0 }); this.mode = null; }
  finish(lost) {
    const g = this.game, s = g.sim, m = this.mode; this.mode = null; if (!s) return; g.stage.m.soil?.preview?.(null);
    if (m === 'paint') { const q = this.at(this.p.x, this.p.y); if (!lost && q && q.zone === this.w.zone && Math.hypot(q.x - this.w.x, q.y - this.w.y) < 9) this.brushTo(q.x, q.y); s.paintEnd(); if (!g.speed) s.findOptions(); g.audio?.brush('end', { type: g.brush, len: 1, speed: 0 }); return; }
    if (m === 'room' || m === 'tunnel') g.audio?.brush('end', { type: DIG, len: 1, speed: 0 }); if (lost) return;
    if (m === 'digat') return this.digAt(this.w);
    if (m === 'tunnel') { const r = s.buildTunnel(this.pts); if (typeof r === 'string') g.ui.toast(r, 'bad', { x: this.p.x, y: this.p.y }); return; }
    if (m === 'room') { const o = this.shape(); if (o.why) { g.ui.toast(o.why, 'bad', { x: this.p.x, y: this.p.y }); return; } this.choose(o); }
  }
  async choose(o) {
    const g = this.game, s = g.sim, at = g.stage.project(1, o.cx, o.cy, 1), cost = s.roomCost(o.rx, o.ry);
    if (s.scent < cost) { g.ui.empty(); g.ui.toast('Not enough scent for a room yet', 'bad', { x: at.x, y: at.y }); return; }
    g.stage.m.soil?.preview?.({ kind: 'room', ...o, ok: true }); g.picking = true; const kind = await g.ui.pickRoom({ ...o, x: at.x, y: at.y }); g.picking = false; g.stage.m.soil?.preview?.(null);
    if (!kind || g.sim !== s) return; const r = s.buildRoom(kind, o.cx, o.cy, o.rx, o.ry); if (typeof r === 'string') g.ui.toast(r, 'bad', at);
  }
  /** Lay scent from where the brush is to (nx, ny), keeping to the tunnels when below ground. */
  brushTo(nx, ny) {
    const g = this.game, s = g.sim, ox = this.w.x, oy = this.w.y, zone = this.w.zone, n = Math.ceil(Math.hypot(nx - ox, ny - oy) / .35);
    for (let i = 1; i <= n && !this.dry; i++) {
      let px = ox + (nx - ox) * i / n, py = oy + (ny - oy) * i / n; if (zone === 1 && !s.nest.isOpen(px, py)) { const o = near(s, px, py); if (!o) continue; px = o[0]; py = o[1]; }
      if (s.paintMove(px, py) === 'empty') { this.dry = true; const c = s.trails.stroke; if (c && c.last) { c.hx = c.last.x; c.hy = c.last.y; } g.audio?.brush('empty', { type: g.brush }); g.ui.empty(); }
    }
    this.w.x = nx; this.w.y = ny;
  }
  digAt(q) {
    const g = this.game, r = g.sim.digAt(q.zone, q.x, q.y); if (!r) return false; g.audio?.brush('end', { type: DIG, len: 6, speed: 0 });
    g.ui.toast({ plug: 'Diggers will plug the door', open: 'Diggers will open the door', seal: 'Diggers will seal the gap' }[r] || r, 'good', { x: this.p.x, y: this.p.y }); return true;
  }
  /** Turn the drag into a room outline that is a sensible size. */
  shape() {
    const a = this.pts[0]; let x0 = a[0], x1 = a[0], y0 = a[1], y1 = a[1]; for (const p of this.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const cl = (v, l, h) => Math.max(l, Math.min(h, v)), rx = cl((x1 - x0) / 2, 2.5, 6.2), ry = cl(Math.max((y1 - y0) / 2, rx * .36), 1.5, 2.8), o = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx, ry };
    o.why = this.game.sim.nest.canPlace(o.cx, o.cy, rx, ry); o.ok = !o.why; return o;
  }
  tap(x, y) {
    const g = this.game, s = g.sim, q = this.at(x, y); if (!q) return;
    if (g.brush === DIG && (s.doorNear(q.x, q.y, q.zone) || (q.zone === 1 && s.gapNear(q.x, q.y))) && this.digAt(q)) return;
    let best = null, bd = Math.max(.9, 26 / g.stage.view.px); for (const a of s.ants) if (a.zone === q.zone) { const p = g.stage.project(a.zone, a.x, a.y, .3), d = Math.hypot(p.x - x, p.y - y) / g.stage.view.px; if (d < bd) { bd = d; best = a; } }
    const say = (title, text, zone, X, Y) => { g.audio?.ui('tap'); g.ui.inspect({ title, text, zone, x: X, y: Y }); };
    if (best) return say(['Nurse', 'Digger', 'Forager', 'Guard', 'Princess'][best.job], s.thought(best), best.zone, best.x, best.y);
    if (q.zone === 1 && Math.hypot(q.x - s.queen.x, q.y - s.queen.y - 1) < 2.6) return say('The queen', s.queen.lay > 0 ? 'Laying an egg' : 'Making scent for you to paint with', 1, s.queen.x, s.queen.y + 1.5);
  }

  // ---- every frame ----
  update(dt) {
    const g = this.game, K = this.keys; if (g.state !== 'play') { this.gamepad(dt); return; }
    if (this.can()) {
      const v = 16 * dt * Math.max(.45, this.rig.td / 26), k = (a, b) => (K.has(a) || K.has(b) ? 1 : 0); const kx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), ky = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); if (this.penned && !this.mode) this.penned = false;
      if (this.penned) { const p = this.p, u = 330 * dt; p.x = Math.max(2, Math.min(innerWidth - 2, p.x + kx * u)); p.y = Math.max(2, Math.min(innerHeight - 2, p.y - ky * u)); if (this.mode === 'press' && Math.hypot(p.x - p.sx, p.y - p.sy) > 7) this.start(); } else if (kx || ky) { this.rig.pan(kx * v, ky * v); this.byKeys = true; }   // panned by keys: the middle of the picture is where she is looking
      if (K.has('Equal') || K.has('KeyE') || K.has('NumpadAdd')) this.rig.zoom(1 - dt * 1.4); if (K.has('Minus') || K.has('KeyQ') || K.has('NumpadSubtract')) this.rig.zoom(1 + dt * 1.4);
    } else if (this.mode && this.mode !== 'pinch' && !g.picking) this.finish(true);
    this.gamepad(dt); const s = g.sim, m = this.mode, x = this.p.x, y = this.p.y; if (!s) return;
    if (m === 'mouth') { const q = this.at(x, y); if (q && q.zone === 0) { this.w = { x: 0, y: s.map.doorG, zone: 0 }; this.lay(); } else if (q && Math.hypot(q.x, q.y) > 3.4) this.lay(); }
    if (m === 'paint' || m === 'room' || m === 'tunnel' || m === 'erase') {
      // glide the view along when a stroke runs into the edge of the screen
      const ex = x < 46 ? -1 : x > innerWidth - 46 ? 1 : 0, ey = y < 40 ? 1 : y > innerHeight - 26 ? -1 : 0; if (ex || ey) this.rig.pan(ex * dt * 9, ey * dt * 9);
      const q = this.at(x, y);
      if (m === 'paint' && q && q.zone !== this.w.zone && g.brush < 2) {
        if (q.zone === 0) { s.paintEnd(); this.w = { x: 0, y: s.map.doorG, zone: 0 }; this.lay(); } else if (Math.abs(q.x) < 3 && !this.dry) { s.paintMove(0, s.map.doorG); this.w.x = 0; this.w.y = s.map.doorG; }
      }
      if (q && q.zone === this.w.zone) {
        if (m === 'paint') {
          // the brush glides after the pointer, through every point the mouse reported since the last frame
          const L = this.fed, k = Math.max(1, L.length), sm = 1 - Math.exp(-dt / k * (g.settings.smooth > .01 ? 40 - 26 * g.settings.smooth : 400)), ox = this.w.x, oy = this.w.y;
          for (let i = 0; i < k; i++) { const c = i < k - 1 ? this.at(L[i][0], L[i][1]) : q; if (c && c.zone === this.w.zone) this.brushTo(this.w.x + (c.x - this.w.x) * sm, this.w.y + (c.y - this.w.y) * sm); } L.length = 0;
          this.fast += (Math.hypot(this.w.x - ox, this.w.y - oy) / Math.max(dt, .004) - this.fast) * .2; const c = s.trails.stroke; if (c && !this.dry) { if (this.w.zone === 0 || s.nest.isOpen(q.x, q.y)) { c.hx = q.x; c.hy = q.y; } // the ribbon is drawn right up to the pointer
            g.audio?.brush('move', { type: g.brush, len: c.len, speed: this.fast }); }
        } else if (m === 'erase') { this.w.x = q.x; this.w.y = q.y; if (s.trails.wipe(q.x, q.y, 1.1, q.zone)) g.audio?.ui('tap'); }
        else {
          const l = this.pts[this.pts.length - 1]; if (Math.hypot(q.x - l[0], q.y - l[1]) > .3) this.pts.push([q.x, q.y]); let len = 0; for (let i = 1; i < this.pts.length; i++) len += Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][1] - this.pts[i - 1][1]);
          if (m === 'room') { const o = this.shape(), c = s.roomCost(o.rx, o.ry); g.ui.brushSpend(c); g.stage.m.soil?.preview?.({ kind: 'room', ...o, ok: o.ok && c <= s.scent }); } else { g.ui.brushSpend(Math.round(2 + len * .6)); g.stage.m.soil?.preview?.({ kind: 'tunnel', pts: this.pts, ok: len > 1.2 }); }
          g.audio?.brush('move', { type: DIG, len, speed: 4 });
        }
      }
    }
    g.ui.setCursor({ x, y, brush: g.brush, active: !!m && m !== 'pan' && m !== 'pinch', visible: true });
  }
  gamepad(dt) {
    const pad = navigator.getGamepads && [...navigator.getGamepads()].find((q) => q && q.connected); if (!pad) return; const g = this.game, P = this.pad, ax = (i) => { const v = pad.axes[i] || 0; return Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84; }, B = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed), hit = (i) => B(i) && !P.was[i], off = (i) => !B(i) && P.was[i];
    if (g.state === 'flight') { P.was = pad.buttons.map((b) => b.pressed); return; }
    const menu = g.state === 'title' || g.ui.blocking; P.nav -= dt;
    if (menu) { const dx = Math.sign(Math.round(ax(0))) + (B(15) ? 1 : 0) - (B(14) ? 1 : 0), dy = Math.sign(Math.round(ax(1))) + (B(13) ? 1 : 0) - (B(12) ? 1 : 0); if ((dx || dy) && P.nav <= 0) { g.ui.nav(dx, dy); P.nav = .22; } if (!dx && !dy) P.nav = 0; if (hit(0)) { g.wake(); g.ui.press(); } if (hit(1)) g.ui.back(); }
    else {
      const mx = ax(0), my = ax(1); if (mx || my) { P.on = true; this.kind = 'mouse'; } const v = 620 * dt * (this.mode ? .75 : 1.2); if (P.on) { this.p.x = Math.max(4, Math.min(innerWidth - 4, this.p.x + mx * Math.abs(mx) * v)); this.p.y = Math.max(4, Math.min(innerHeight - 4, this.p.y + my * Math.abs(my) * v)); }
      const rx = ax(2), ry = ax(3), s = 18 * dt * Math.max(.45, this.rig.td / 26); if (rx || ry) this.rig.pan(rx * s, -ry * s); const z = (pad.buttons[6]?.value || 0) - (pad.buttons[7]?.value || 0); if (Math.abs(z) > .1) this.rig.zoom(1 + z * dt * 1.4);
      if (hit(0)) { g.wake(); const el = document.elementFromPoint(this.p.x, this.p.y), b = el && el.closest && el.closest('button,[role=button],[tabindex]'); if (b && b !== this.canvas) { b.click(); } else { this.mode = 'press'; this.p.sx = this.p.x; this.p.sy = this.p.y; this.erase = B(10); } }
      if (this.mode === 'press' && B(0) && Math.hypot(this.p.x - this.p.sx, this.p.y - this.p.sy) > 7) this.start(); if (off(0) && this.mode) { if (this.mode === 'press') this.tap(this.p.sx, this.p.sy); else this.finish(); this.mode = null; }
      if (hit(1) && this.mode) this.cancel(); if (hit(4)) g.setBrush((g.brush + 3) % 4); if (hit(5)) g.setBrush((g.brush + 1) % 4); if (hit(2)) g.togglePause(); if (hit(3)) g.setSpeed({ 0: 1, 1: 2, 2: 4, 4: 1 }[g.speed]); if (hit(9)) g.ui.openMenu(); if (hit(8)) g.home();
    }
    P.was = pad.buttons.map((b) => b.pressed);
  }
}
/** Closest dug spot, so a slightly wobbly stroke still follows the tunnel. */
export function near(s, x, y) { for (let r = .3; r <= 1.8; r += .3) for (let a = 0; a < 6.28; a += .52) { const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (s.nest.isOpen(X, Y)) return [X, Y]; } return null; }
export { GATHER, GUARD, KEEP };
