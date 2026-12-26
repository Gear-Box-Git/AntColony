// Small tags that live in the world: rooms, plans, food, dangers, trail ends, the door, the water.
// What to show is decided five times a second; where it sits is worked out every frame.
import { el, btn, html, cls, css, fill, esc, clock } from './dom.js';
import { icon, COL } from './icons.js';
import { ROOM, ITEMS, FAINT } from '../sim/constants.js';
import { RIVALS } from '../sim/maps.js';

export const ROOM_LOOK = { queen: ['crown', COL.dew], nursery: ['egg', '#f8a072'], larder: ['food', '#d3174f'], dew: ['dew', COL.dew], farm: ['shroom', '#2fc4b4'], post: ['guard', COL.guard] };
const NTH = ['', '', 'Second ', 'Third ', 'Fourth ', 'Fifth ', 'Sixth ', 'Seventh ', 'Eighth ', 'Ninth '];
const STORE = { food: 'food', dew: 'dew', leaf: 'leaf' };
export const nthName = (n, r) => { let k = 0; for (const q of n.rooms) if (q.kind === r.kind) { k++; if (q === r) break; } const m = ROOM[r.kind].name; return k > 1 && NTH[k] ? NTH[k] + m.toLowerCase() : m; };

export class Tags {
  constructor(ui) { this.ui = ui; this.root = el('div', 'tags'); this.map = new Map(); this.list = []; this.t = 0; this.boxes = []; this.openKey = ''; this.say = null; this.free = []; }
  clear() { for (const t of this.map.values()) t.el.remove(); this.map.clear(); this.list = []; this.say = null; this.openKey = ''; }
  /** Ask for a tag. o: {pri, zone, x, y, lift, icon, text, bar, color, dx, dy, tap, cut (cancel button), small, say} */
  want(key, o) {
    let t = this.map.get(key);
    if (!t) { t = { key, el: el('div', 'tag'), w: 0, h: 0, oy: 0, a: 0, sx: 0, sy: 0, new: 1 }; t.el.addEventListener('click', (e) => { if (e.target.closest('.x')) t.o.cut && t.o.cut(); else if (t.o.tap) t.o.tap(); }); this.root.append(t.el); this.map.set(key, t); }
    t.o = o; t.live = this.gen; const bar = o.bar !== undefined;
    const h = o.html || `${o.chip ? `<span class="chip" style="--c:${o.chip}">${icon(o.icon)}</span>` : icon(o.icon)}<div class="tx">${esc(o.text)}${bar ? '<div class="bar"><b></b></div>' : ''}</div>${o.cut ? `<button class="x" type="button">${icon('cross')}${esc(o.xt || 'Stop')}</button>` : ''}${o.down ? '<i class="dn"></i>' : ''}${o.left ? '<i class="lf"></i>' : ''}`;
    if (html(t.el, h)) { t.w = 0; t.b = t.el.querySelector('.bar b'); t.dn = t.el.querySelector('.dn'); }
    cls(t.el, 'b', bar); cls(t.el, 'sm', o.small); cls(t.el, 'tap', o.tap || o.cut); cls(t.el, 'say', o.say); const op = this.openKey === key; if (op !== t.op) { t.op = op; t.w = 0; cls(t.el, 'open', op); }
    if (t.b) { css(t.b, '--c', o.color || COL.dig); fill(t.b, o.bar); }
    if (o.tap && !t.role) { t.role = 1; t.el.tabIndex = 0; t.el.setAttribute('role', 'button'); t.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && t.o.tap && e.target === t.el) { e.preventDefault(); t.o.tap(); } }); }
    return t;
  }
  inspect(o) { this.say = { ...o, left: 3.2 }; this.t = 0; }

  gather() {
    this.gen = (this.gen || 0) + 1; const { game } = this.ui, s = game.sim, v = game.stage.view, n = s.nest, T = s.threats, wide = v.dist > 44, low = v.lawnness < .62;
    const water = n.waterY, up = s.map.up;
    if (low && !(wide && this.ui.k < 1 && this.ui.stack)) for (const r of n.rooms) {
      if (!r.done) continue; const [ic, c] = ROOM_LOOK[r.kind]; let text = nthName(n, r), bar, i = ic, col = c;
      if (r.kind === 'queen') { if (s.queen.hp < s.queen.max * .98) { bar = s.queen.hp / s.queen.max; col = COL.guard; } }
      else if (r.kind === 'nursery') { let k = 0; for (const b of s.brood) if (b.room === r.id) k++; bar = k / Math.max(1, r.cap); }
      else if (r.kind !== 'post') bar = r.stock / r.cap;
      if (r.kind === 'farm' && (r.leaf || 0) < .5 && r.stock < r.cap * .9) text += ', needs clover';
      if (r.mould > 0) { i = 'mould'; text += ', mouldy'; col = '#7d9c68'; }
      if (r.hole > 0) { i = 'warn'; text += ', hole in the wall'; }
      if (s.roomShut(r)) { i = 'cross'; text += ', keep out'; }
      if (water > -1e8) { if (n.floorY(r) < water) { i = 'rain'; text += ', flooding'; bar = undefined; } else if (r.kind === 'nursery' && s.wx.t === 'storm') { text += ', safe'; bar = undefined; } }
      this.want('r' + r.id, { pri: r.kind === 'queen' ? 40 : 38, zone: 1, x: r.cx, y: r.cy + r.ry, icon: i, text, bar, color: col });
    }
    if (low) for (const q of n.sites) {
      const r = q.room && n.room(q.room), key = 's' + q.id, m = q.link[(q.link.length / 2) | 0], p = q.done / q.bites.length; if (!r && q.room) continue;
      this.want(key, { pri: 60, zone: 1, x: r ? r.cx : m[0], y: r ? r.cy : m[1], icon: r ? ROOM_LOOK[r.kind][0] : 'dig', text: r ? nthName(n, r) : 'New tunnel', bar: p, color: COL.dig,
        tap: () => { this.openKey = this.openKey === key ? '' : key; this.t = 0; this.ui.sound('tap'); }, cut: () => { game.cancelSite(q.id); this.openKey = ''; this.t = 0; this.ui.sound('close'); }, xt: 'Stop digging' });
    }
    // food: under the pointer, near the brush, or being gathered
    const L = s.sources, pt = this.ui.ptr, opt = s.options, brush = this.ui.stroke && game.brush === 0 && v.lawnness > .3;
    if (v.lawnness > .3) for (const o of L) {
      if (o.amt < 1) continue; const p = game.stage.project(0, o.x, o.y, 0); if (!p.ok) continue;
      const over = pt.on && Math.hypot(p.x - pt.x, p.y - pt.y) < Math.max(34 * this.ui.k, (o.r + .8) * v.px), used = opt.some((q) => q.src === o.id && q.m > FAINT); if (!over && !used && !brush) continue;
      if (!over && wide && !brush) continue;
      const it = ITEMS[o.type], amt = Math.floor(o.amt); this.want('f' + o.id, { pri: over ? 58 : used ? 34 : 26, zone: 0, x: o.x, y: o.y, lift: o.r * 1.5, dy: -.9, icon: STORE[o.store], text: `${it.name.toLowerCase() === it.unit ? '' : it.name + ', '}${amt} ${amt === 1 ? it.unit.replace(/s$/, '') : it.unit}` });
    }
    // where trails end
    for (const p of s.tips) {
      if ((!p.msg && !p.n) || (p.msg && (s.recall || s.plug.want) && /called in|is plugged/.test(p.msg))) continue; // the tag on the door says so already
      if (p.zone === 1 ? !low : v.lawnness < .25) continue;
      this.want('t' + p.id, { pri: p.msg ? 50 : 24, zone: p.zone, x: p.x, y: p.y, lift: .3, dx: p.msg ? 0 : -.7, dy: p.msg ? -.9 : .9, small: 1, icon: p.t === 1 ? 'shield' : 'arrow', chip: p.t === 1 ? COL.guard : COL.gather, text: p.msg || `${p.n} ${p.t === 1 ? (p.n === 1 ? 'guard' : 'guards') : p.n === 1 ? 'ant' : 'ants'}` });
    }
    // dangers
    for (const b of T.big) {
      if (b.st === 'leave') continue; const nd = T.need(b), sp = b.k === 'spider';
      this.want('b' + b.id, { pri: 80, zone: 0, x: b.x, y: b.y, lift: sp ? 6.2 : 3.1, icon: 'warn', text: sp ? (b.n > 0 ? `${b.n} of ${nd} guards` : 'Garden spider') : 'Beetle' + (b.n > 0 ? `, ${b.n} of ${nd} guards` : ''), bar: !sp && b.nerve < .98 ? b.nerve : undefined, color: COL.purple });
    }
    for (const g of T.gaps) {
      if (g.shut) continue; const R = RIVALS[g.rival], tip = g.open ? g : { x: g.pts[Math.max(0, g.dug - 1)][0], y: g.pts[Math.max(0, g.dug - 1)][1] }; if (!low) continue;
      if (g.want) this.want('g' + g.id, { pri: 82, zone: 1, x: tip.x, y: tip.y + 1.6, dy: -1.6, down: 1, icon: 'dig', text: 'Sealing the gap', bar: g.seal, color: COL.dig });
      else this.want('g' + g.id, { pri: 82, zone: 1, x: tip.x, y: tip.y + 1.6, dy: -1.6, down: 1, icon: 'warn', text: g.open ? (T.foes.some((f) => f.gap === g.id) ? R.name + ' broke through' : 'Open gap. Tap to seal it') : 'Scratching sounds', tap: g.open ? () => { game.sealGap(g); this.t = 0; this.ui.sound('good'); } : null });
    }
    if (T.peck && T.peck.st !== 'away' && low) this.want('peck', { pri: 84, zone: 1, x: T.peck.x, y: T.peck.y + 2, dx: -T.peck.side * .5, icon: 'bird', text: 'Woodpecker' });
    const P = T.foes.find((f) => f.kind === 'party'); if (P && v.lawnness > .3) this.want('party', { pri: 70, zone: 0, x: P.x, y: P.y, lift: 1.5, icon: 'warn', text: RIVALS[P.rival].tag + ' ants' });
    // the door
    const k = s.plug, spider = T.big.some((b) => b.k === 'spider' && b.st !== 'leave'), wet = !up && (s.wx.t === 'storm' || T.soon.some((w) => w.k === 'storm')), tap = () => { game.togglePlug(); this.t = 0; this.ui.sound('tap'); };
    const D = { pri: 78, zone: 1, x: 1.5, y: up ? 1.5 : 1.2, dx: .5, dy: -.7, tap };
    if (k.want || k.p > .02 || spider || wet) this.want('door', k.want ? (k.p >= 1 ? { ...D, icon: 'check', text: 'Door plugged. Tap to open' } : { ...D, icon: 'dig', text: 'Plugging the door', bar: k.p }) : k.p > .02 ? { ...D, icon: 'dig', text: 'Opening the door', bar: k.p } : { ...D, icon: 'warn', text: 'Plug the door' });
    else if (s.recall) this.want('door', { ...D, tap: () => { s.trails.wipe(0, s.map.doorG, 3); this.t = 0; this.ui.sound('tap'); }, icon: 'cross', text: 'Everyone is called in. Tap to let them out' });
    // water
    if (water > -1e8 && low) { let q = null; for (const r of n.rooms) if (r.done && n.floorY(r) < water && (!q || r.cy < q.cy)) q = r; const x = q ? Math.min(26, q.cx + q.rx + 4.5) : 5; const up2 = water > (this.lastW ?? water) + 1e-4, dn = water < (this.lastW ?? water) - 1e-4; if (up2) this.wt = 'Water, rising'; else if (dn) this.wt = 'Water, going down'; this.want('water', { pri: 66, zone: 1, x, y: water, dy: -.75, left: 1, icon: 'rain', text: this.wt || 'Water' }); }
    this.lastW = water;
    if (this.say) { const o = this.say; this.want('say', { pri: 95, zone: o.zone, x: o.x, y: o.y, lift: o.zone ? .4 : 1.2, dy: -.75, say: 1, html: `<b>${esc(o.title || '')}</b>${esc(o.text || '')}` }); }
    for (const [key, t] of this.map) if (t.live !== this.gen) { t.dead = 1; if (t.a < .03 || this.ui.still) { t.el.remove(); this.map.delete(key); } } else t.dead = 0;
    this.list = [...this.map.values()].sort((a, b) => b.o.pri - a.o.pri || (a.key < b.key ? -1 : 1));
  }

  update(dt, hud) {
    if (this.say && (this.say.left -= dt) <= 0) { this.say = null; this.t = 0; }
    this.t -= dt; if (this.t <= 0) { this.t = .2; this.gather(); }
    const { stage } = this.ui.game, W = innerWidth, H = innerHeight, k = this.ui.k, box = this.boxes; let nb = 0, shown = 0;
    const put = (x, y, w, h) => { const b = box[nb] || (box[nb] = [0, 0, 0, 0]); nb++; b[0] = x; b[1] = y; b[2] = w; b[3] = h; };
    for (const r of hud) put(r[0], r[1], r[2], r[3]);
    const base = nb, max = W < 700 ? 7 : 16;
    for (const t of this.list) {
      const o = t.o; if (!t.w) { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; }
      const p = stage.project(o.zone, o.x, o.y, o.lift || 0); let x = p.x - t.w / 2 + (o.dx || 0) * t.w, y = p.y - t.h / 2 + (o.dy || 0) * t.h, vis = p.ok && !t.dead && shown < max;
      if (p.ok) x = Math.max(8 * k, Math.min(W - t.w - 8 * k, x));   // never cut off by the edge
      let oy = 0, ox = 0;
      if (vis) {
        // slide up or down (never far) until nothing is underneath
        for (let g = 0; g < 9; g++) {
          let hit = null, i = 0; for (; i < nb; i++) { const b = box[i]; if (x + ox < b[0] + b[2] + 4 && x + ox + t.w + 4 > b[0] && y + oy < b[1] + b[3] + 4 && y + oy + t.h + 4 > b[1]) { hit = b; break; } }
          if (!hit) break; const u = hit[1] - 5 - t.h - y, d = hit[1] + hit[3] + 5 - y;
          if (!t.dir) t.dir = Math.abs(u) < Math.abs(d) ? -1 : 1; if (i < base) t.dir = hit[1] > H / 2 ? -1 : 1; oy = t.dir < 0 ? u : d;
          if (g === 8) vis = false;
        }
        if (!oy) t.dir = 0; if (Math.abs(oy) > t.h * (o.pri >= 60 ? 3.6 : 2.4) || y + oy < 2 || y + oy + t.h > H) vis = false;
      }
      if (vis) { put(x, y + oy, t.w, t.h); shown++; }
      t.oy += (oy - t.oy) * (t.new || this.ui.still ? 1 : Math.min(1, dt * 12)); t.new = 0; t.a = vis ? 1 : Math.max(0, t.a - dt * 5);
      css(t.el, 'opacity', vis ? '1' : '0'); css(t.el, 'visibility', vis || t.a > 0 ? 'visible' : 'hidden'); t.vis = vis;
      if (t.a > 0) css(t.el, 'transform', `translate(${Math.round((x) * 2) / 2}px,${Math.round((y + t.oy) * 2) / 2}px)`);
      if (t.dn) css(t.dn, 'height', Math.max(0, Math.min(140 * k, stage.project(o.zone, o.x, o.y - 1, 0).y - (y + t.oy + t.h) - 4 * k)).toFixed(0) + 'px');
    }
  }
  visible(key) { const t = this.map.get(key); return !!(t && t.vis); }
}
