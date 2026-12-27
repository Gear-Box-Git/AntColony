// Teaches by doing. Lessons look at the state of the colony, never at clicks, so any order works and nothing can get stuck.
// After the lessons, each new danger or idea gets one friendly card the first time it turns up.
import { el, attr, css, cls } from './dom.js';
import { icon, COL } from './icons.js';
import { groundH, moundH } from '../render/space.js';
import { FAINT, DAY, GATHER } from '../sim/constants.js';

const NS = 'http://www.w3.org/2000/svg', sv = (c) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); return p; };
const food = (s) => s.sources.filter((q) => q.store === 'food' && q.amt > 4).sort((a, b) => (b.first || 0) - (a.first || 0) || Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
const dewd = (s) => s.sources.filter((q) => q.store === 'dew' && q.amt > 2).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
const trailTo = (s, k) => s.options.some((o) => !o.mild && o.s.store === k && o.m > FAINT);
const curve = (s, o) => { const a = [0, s.map.doorG], n = 22, out = [], dx = o.x - a[0], dy = o.y - a[1], l = Math.hypot(dx, dy) || 1, e = Math.max(.5, (l - o.r * .7) / l), w = s.lawnPath(a[0], a[1], o.x, o.y); if (w && w.length > 1) { const p = [a, ...w]; return p; } for (let i = 0; i <= n; i++) { const t = i / n * e, b = Math.sin(t * Math.PI) * l * .09; out.push([a[0] + dx * t - dy / l * b, a[1] + dy * t + dx / l * b]); } return out; };
const touch = (u) => u.ptr.kind === 'touch';
const wrongEnd = (s) => s.tips.some((t) => t.t === GATHER && t.msg === 'Not joined to the nest');

const STEPS = [
  { id: 'look', icon: 'hand', title: 'Have a look around',
    text: (s, u) => touch(u) ? 'Drag with two fingers to move, and pinch to zoom. Your nest is under the ground, the food is up on the grass.' : 'Roll the mouse wheel to zoom. Hold the right mouse button and drag to move, or use the arrow keys. The nest is under the ground, food is up on the grass.',
    enter(s, u, m) { const r = u.game.stage.rig; m.x = r.x; m.t = r.t; m.d = r.d; m.p = 0; },
    bar(s, u, m) { const r = u.game.stage.rig; m.p += Math.abs(r.x - m.x) / 7 + Math.abs(r.t - m.t) / 9 + Math.abs(r.d - m.d) / 9; m.x = r.x; m.t = r.t; m.d = r.d; return m.p; },
    done(s, u, m) { return m.p >= 1 || trailTo(s, 'food'); } },
  { id: 'paint', icon: 'arrow', chip: COL.gather, title: 'Paint a yellow trail', brush: 0, fly: (s) => { const f = food(s); return f && { zone: 0, x: f.x * .5, y: f.y * .55 + .5 }; },
    text: (s, u) => u.game.brush !== 0 ? 'Pick <b>Gather</b>, the yellow button at the bottom.' : wrongEnd(s) ? 'Nearly. The trail has to touch the door, or no ant will ever find it. Start on the hole in the mound.' : 'Press on the door of the nest and draw a line to the crumbs, just like the white hand.',
    ghost(s) { const f = food(s); return f && { zone: 0, pts: curve(s, f), color: COL.gather }; }, done: (s) => trailTo(s, 'food') },
  { id: 'watch', icon: 'ant', title: 'Now let them choose', text: () => 'You cannot order an ant about. They smell the trail and decide. Each one who brings food home makes the trail stronger, so busy trails last and quiet ones fade. Ants with nothing to do search by themselves and leave a mild scent, but your trail always comes first.',
    enter(s, u, m) { m.b = s.stats.brought; }, bar: (s, u, m) => (s.stats.brought - m.b) / 3, done: (s, u, m) => s.stats.brought - m.b >= 3 || s.stats.brought > 14 },
  { id: 'dig', icon: 'egg', title: 'Dig a nursery', brush: 2, fly: (s, m) => m.spot && { zone: 1, x: m.spot[0] * (innerWidth < innerHeight ? .92 : .6), y: m.spot[1] },
    enter(s, u, m) { m.spot = null; const n = s.nest, v = s.map.up ? 1 : -1; let b = 1e9; for (let d = 4; d < 13; d += .5) for (let x = -14; x <= 14; x += .5) if (!n.canPlace(x, v * d, 3.7, 1.8)) { const q = Math.abs(d - 5.5) + Math.abs(Math.abs(x) - 8.5) * .6 + (x > 0 ? 1 : 0); if (q < b) { b = q; m.spot = [x, v * d]; } } },
    text: (s, u) => u.game.brush !== 2 ? 'The queen needs somewhere warm for her eggs. Pick <b>Dig</b>, the teal button.' : 'Drag across the soil to draw a room, then choose <b>Nursery</b>. Near the grass it is warm, and eggs hatch faster.',
    ghost: (s, m) => m.spot && { zone: 1, oval: [m.spot[0], m.spot[1], 3.7, 1.8], color: COL.dig }, done: (s) => s.nest.rooms.some((r) => r.kind === 'nursery') },
  { id: 'ring', icon: 'dig', title: 'Change some hats', glow: 'ring', text: (s, u, m) => s.split[1] < m.d - .005 ? 'That makes fewer diggers. Pull the other way, so the <b>teal</b> part gets longer.' : `Digging needs diggers. ${u.compact ? 'Drag' : 'In the ring at the bottom left, drag'} a white handle to make the <b>teal</b> part longer. Ants take a few seconds to swap hats.`,
    enter(s, u, m) { m.c = u.ring.changed; m.d = s.split[1]; }, done: (s, u, m) => u.ring.changed > m.c && !u.ring.drag && s.split[1] > m.d + .02 },
  { id: 'dew', icon: 'dew', title: 'Fetch some dew', brush: 0, fly: (s) => { const f = dewd(s); return f && { zone: 0, x: f.x * .5, y: f.y * .55 + .5 }; },
    text: (s, u) => u.game.brush !== 0 ? 'The queen turns dew into scent for you to paint with. Pick <b>Gather</b> again.' : 'The queen turns dew into scent for you to paint with. Draw a yellow trail from the door to a dewdrop.',
    ghost(s) { const f = dewd(s); return f && { zone: 0, pts: curve(s, f), color: COL.gather }; }, done: (s) => trailTo(s, 'dew') },
  { id: 'speed', icon: 'clock', title: 'Stop the clock', glow: 'clock', text: (s, u, m) => u.game.speed === 0 ? 'The clock has stopped, and you can still paint. Press play when you are ready.' : touch(u) ? 'Press pause at the top left. You can still paint while everything stands still. The other buttons make time go faster.' : 'Press pause, or the space bar. You can still paint while everything stands still. The other buttons make time go faster.',
    bar: null, enter(s, u, m) { m.p = u.game.speed === 0; }, done(s, u, m) { const v = u.game.speed; if (v === 0) m.p = 1; return (m.p && v > 0) || v > 1; } },
  { id: 'end', icon: 'star', title: 'You are ready', text: () => 'Keep food and dew coming in, and give the queen room for her eggs. If something goes wrong, a card in this corner says what it is and how to fix it.', ok: 'Off we go', done: (s, u, m) => m.age > 22 },
];

// key: [alert it belongs to, icon, title, text, stop the clock?]
const FIRST = {
  beetle: ['beetle', 'warn', 'A beetle!', 'He is not after you, but he flips any ant who comes too close. Paint <b>Keep out</b> round him and everyone walks around. Or paint a pink <b>Guard</b> trail to him: eight guards will send him off.', 1],
  spider: ['spider', 'warn', 'The garden spider', 'She hunts by the door at night and goes home at sunrise. Two good answers: tap <b>Plug the door</b> and wait, or call twelve guards with a pink trail. Bring everyone else inside.', 1],
  storm: ['storm', 'rain', 'A storm is on its way', 'Rain runs in at the door and fills the lowest rooms first. Paint <b>Dig</b> on the door, or tap its tag, and diggers will plug it. More diggers work faster. Nurses carry the young upstairs.', 1],
  mower: ['mowsoon', 'mower', 'Listen, a lawnmower', 'It wipes out trails and anyone in its way. Before it comes, paint <b>Keep out</b> on the door and everyone comes home. When it has gone, paint new trails. Ants under the picnic cloth are safe.', 1],
  vac: ['mowsoon', 'mower', 'The vacuum cleaner', 'It sweeps up trails, crumbs and ants. Before it starts, paint <b>Keep out</b> on the door and everyone comes home. When it is quiet again, paint new trails.', 1],
  raid: ['raid|scratch', 'warn', 'Someone is digging', 'Another colony is tunnelling to your larder to carry off food. Get guards ready in the ring and paint a pink trail to the spot. When they break in, paint <b>Dig</b> on the gap to seal it.', 1],
  peck: ['peck', 'bird', 'Knock, knock', 'A woodpecker has heard something tasty. You have a few seconds before her beak comes through. Paint <b>Keep out</b> in that room so everyone leaves.', 1],
  party: ['party', 'warn', 'Visitors at your food', 'Ants from another colony are helping themselves. A pink trail to the food sends guards to chase them away.'],
  mould: ['mould', 'mould', 'Mould in the larder', 'Food goes off when a larder is packed full or too warm. Dig another larder where it is cooler, then paint <b>Gather</b> inside the nest, from the old one to the new one.'],
  full: ['full', 'food', 'A full larder', 'Well done, that is a lot of food! There is no space for more. Pick <b>Dig</b> and make a second larder. Cool rooms keep food fresh for longer.'],
  night: ['', 'moon', 'The sun goes down', 'Night-time is quieter. Ants still follow strong trails, but scouts stay in. Later in the year a spider may come at night, so a guard post near the door is a good idea.'],
  farm: ['', 'leaf', 'Mushrooms eat leaves', 'Clover is not for ants to eat, but mushrooms love it. Dig a <b>Mushroom farm</b> and gather clover for it. You will need mushrooms to raise princesses from day 38.'],
  summer: ['', 'sun', 'Summer is here', 'The queen lays faster now, so make space for eggs. More food turns up outside, further from the door, and so does more trouble.'],
  autumn: ['', 'leaf', (s) => s.map.winter ? 'Autumn begins' : 'Late days', (s) => s.map.winter ? 'Less food turns up from here on. Fill the larders, and keep the mushroom farm fed. The big evening is on day 60.' : 'It never gets cold in here, so food keeps coming. The other colonies are growing too. Keep the mushroom farm fed. The big evening is on day 60.'],
  princess: ['', 'crown', 'Time for princesses', 'If there are mushrooms and food to spare, the queen now lays royal eggs. Princesses grow up in the nursery and wait for the last evening. Keep them safe until then.'],
  guard: ['', 'shield', 'The pink trail', 'It calls guards to wherever it ends, and they stay as long as it smells. Start at the door for a spot outside. Inside the nest, one short line is enough.'],
  oak: ['', 'leaf', 'A nest that goes up', 'This colony lives inside a tree. It is warm high up, which suits eggs, and cool near the ground, where food keeps best. Rain cannot get in, but the good food lies far from the door.'],
  greenhouse: ['', 'sun', 'Life under glass', 'Food grows here all year round, and winter never comes. Three other colonies want it too, so keep some guards. On watering days, plug the door.'],
  house: ['', 'food', 'Inside the kitchen wall', 'Rooms high in the wall are warm, which suits eggs. Rooms near the floor are cool, where food keeps best. There are crumbs every day, but listen for the vacuum cleaner.'],
  keep: ['', 'cross', 'Keep out', 'Ants will not cross this scent. Paint it round danger and trails bend around it. Paint it in a room to empty the room, or on the door to call everyone home.'],
};
const COLOR = { guard: COL.guard, keep: COL.keep };

export class Tutorial {
  constructor(ui) {
    this.ui = ui; this.root = el('div', 'ghosts'); this.root.innerHTML = `<svg class="ghost"></svg><div class="hand">${icon('hand')}</div>`; const g = this.root.firstChild; this.gl = sv('t'); this.gd = sv('l'); g.append(this.gl, this.gd); this.hand = this.root.lastChild; this.root.classList.add('hide');
    this.m = {}; this.queue = []; this.card = null; this.glow = null; this.t = 0; this.arm = false; this.ph = 0;
  }
  get seen() { const p = this.ui.game.profile || {}; return p.seen || (p.seen = {}); }
  get step() { const t = this.sim && this.sim.tut; return t && t.i < STEPS.length ? STEPS[t.i] : null; }
  begin(sim) { this.sim = sim; this.queue = []; this.card = null; this.cur = null; this.b0 = undefined; if (this.arm && !sim.tut) sim.tut = { i: 0 }; this.arm = false; if (sim.day > 1) this.b0 = this.ui.game.brush; else if (!sim.tut && sim.map.id !== 'lawn') this.first(sim.map.id); }
  save() { const g = this.ui.game; g.saveProfile ? g.saveProfile() : g.saveSettings && g.saveSettings(); }
  finish() { if (this.sim.tut) this.sim.tut.i = 99; this.cur = null; const p = this.ui.game.profile; if (p) p.tutorialDone = true; this.save(); this.show(null); }
  next() { const t = this.sim.tut; if (!t) return; t.i++; this.cur = null; this.won = 0; if (t.i >= STEPS.length) this.finish(); }
  first(k) { const S = this.ui.game.settings; if (this.seen[k] || S.hints === false || this.queue.includes(k) || (this.card && this.card.key === k) || !FIRST[k]) return; this.queue.push(k); }
  /** The card belonging to an alert, if this is the first time it happens. */
  forAlert(a) { for (const k in FIRST) { const p = FIRST[k][0]; if (p && p.split('|').some((q) => a.id.startsWith(q))) { if ((k === 'vac') !== (this.sim.map.id === 'house') && (k === 'vac' || k === 'mower')) continue; if (k === 'mould' || k === 'full' || !this.seen[k]) return k; } } return null; }
  events(list) {
    for (const e of list) { if (e.type === 'dusk' && !this.step) this.first('night'); else if (e.type === 'season') this.first(e.s === 1 ? 'summer' : 'autumn'); else if (e.type === 'day') { if (e.day >= 13 && e.day < 36 && !this.sim.nest.rooms.some((r) => r.kind === 'farm')) this.first('farm'); if (e.day >= 38) this.first('princess'); } }
  }
  dismiss() { const c = this.card; if (!c) return; this.card = null; if (c.stop) this.ui.release(); this.gap = 1.2; this.ui.sound('tap'); }

  update(dt) {
    const u = this.ui, s = this.sim, g = u.game; if (!s) return; this.gap = Math.max(0, (this.gap || 0) - dt);
    this.t -= dt; if (this.t <= 0) {
      this.t = .25; for (const a of s.alerts) { const k = this.forAlert(a); if (k) this.first(k); }
      if (this.b0 === undefined) this.b0 = g.brush; if (g.brush !== this.b0) { this.b0 = g.brush; if (!this.step) this.first(['', 'guard', '', 'keep'][g.brush]); }
    }
    // danger goes first: a card that stops the clock pushes a chatty one aside, and small talk waits until the danger is over
    const top = s.alerts[0], hot = !!top && top.pri >= 80, big = this.queue.findIndex((k) => FIRST[k][4]); if (big > 0) this.queue.unshift(...this.queue.splice(big, 1));
    if (big >= 0 && this.card && !this.card.stop) { const c = this.card; this.card = null; if (c.age < 8) { this.queue.push(c.key); delete this.seen[c.key]; } this.gap = 0; }
    this.hush = hot && !!this.card && !this.card.stop && !(this.card.covers || '').split('|').some((q) => q && top.id.startsWith(q));
    if (!this.card && !this.gap && this.queue.length && !(hot && !FIRST[this.queue[0]][4] && !FIRST[this.queue[0]][0])) {
      const k = this.queue.shift(), F = FIRST[k], al = F[0] && s.alerts.find((a) => F[0].split('|').some((q) => a.id.startsWith(q)));
      if (F[0] && !al) return;                              // it went away by itself before we could explain it
      if (k === 'night' && !s.night) return;
      this.seen[k] = 1; this.save(); const stop = !!F[4] && g.settings.autoPause !== false; this.card = { key: k, icon: F[1], title: typeof F[2] === 'function' ? F[2](s) : F[2], text: typeof F[3] === 'function' ? F[3](s) : F[3], chip: COLOR[k], at: al && al.at, stop, age: 0, covers: F[0] }; if (stop) u.hold(); u.sound(stop ? 'alert' : 'open');
    }
    if (this.card && !this.hush) { this.card.age += dt; if (this.card.stop && g.speed > 0) { this.card.stop = false; u.held = 0; } if (!this.card.stop && this.card.age > (this.card.covers ? 16 : 24)) this.dismiss(); }
    // lessons
    const st = this.step; if (!st) return this.show(null);
    const m = this.m; if (this.cur !== st) {
      this.cur = st; for (const k in m) delete m[k]; m.age = 0; this.won = 0; st.enter && st.enter(s, u, m);
      if (st.id !== 'look' && st.id !== 'end' && st.done(s, u, m)) return this.next();       // already did it: move on
      const f = st.fly && st.fly(s, m); if (f) g.flyTo(f); this.gt = 0; if (st.id !== 'look') u.sound('open');
    }
    m.age += dt; m.bar = st.bar ? st.bar(s, u, m) : undefined;
    if (this.won) { this.won += dt; if (this.won > 1.7) this.next(); return this.show(null); }
    if (m.age > .5 && st.done(s, u, m)) { if (st.id === 'end') return this.next(); this.won = .001; u.sound('good'); return this.show(null); }
    this.show(st.brush !== undefined && g.brush !== st.brush ? { btn: st.brush } : st.glow ? { glow: st.glow } : st.ghost && !u.stroke && !u.picking ? { ghost: st } : null, dt);
  }
  /** What the card in the corner should say for the current lesson. */
  lesson() {
    const st = this.step; if (!st || this.cur !== st) return null; const s = this.sim, u = this.ui, m = this.m, n = this.sim.tut.i;
    if (this.won) return { key: 'L' + st.id + '!', icon: 'check', title: 'Well done', text: { paint: 'There they go.', dig: 'Diggers will get to work.', dew: 'Off they trot.' }[st.id] || 'That is it.', n, of: STEPS.length };
    return { key: 'L' + st.id, icon: st.icon, chip: st.chip, title: st.title, text: st.text(s, u, m), bar: m.bar, n, of: STEPS.length, ok: st.ok, at: st.fly && st.fly(s, m), skip: 1 };
  }
  show(o, dt = 0) {
    const u = this.ui, b = o && o.btn !== undefined ? u.brushes[o.btn] : null, gl = b || (o && o.glow === 'ring' ? u.ring.el : o && o.glow === 'clock' ? u.clock : null);
    if (this.glow !== gl) { this.glow && this.glow.classList.remove('glow'); gl && gl.classList.add('glow'); this.glow = gl; }
    const G = o && o.ghost ? (this.gt -= dt) <= 0 || !this.gh ? (this.gt = 1, this.gh = o.ghost.ghost(this.sim, this.m)) : this.gh : (this.gh = null); if (!G) { cls(this.root, 'hide', true); this.ph = 0; return; }
    cls(this.root, 'hide', false); const st = u.game.stage, k = u.k; this.ph = (this.ph + dt * .36) % 1.25; const t = Math.min(1, this.ph / .82), e = u.still ? 1 : t * t * (3 - 2 * t); let hx, hy, d = '', d2 = '', ok = true;
    const P = (x, y) => { const p = st.project(G.zone, x, y, G.zone ? 1 : .15 + moundH(this.sim.map, x, y, this.sim.spoil) - groundH(this.sim.map, x, y, this.sim.spoil)); if (!p.ok) ok = false; return p; };
    if (G.oval) {
      const [cx, cy, rx, ry] = G.oval, x0 = cx - rx, y0 = cy + ry, q = Math.max(.06, e), ex = x0 + 2 * rx * q, ey = y0 - 2 * ry * q, ox = (x0 + ex) / 2, oy = (y0 + ey) / 2, ux = (ex - x0) / 2, uy = (y0 - ey) / 2;
      for (let i = 0; i <= 28; i++) { const a = i / 28 * 6.2832, p = P(ox + Math.cos(a) * ux, oy + Math.sin(a) * uy); d += (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); } d2 = d; const p = P(ex, ey); hx = p.x; hy = p.y;
    } else {
      const L = G.pts, seg = L.length - 1, at = e * seg; for (let i = 0; i <= seg; i++) { const p = P(L[i][0], L[i][1]), c = (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); d2 += c; if (i <= at) { d += c; hx = p.x; hy = p.y; } else if (i - 1 < at) { const a = P(L[i - 1][0], L[i - 1][1]), f = at - i + 1; hx = a.x + (p.x - a.x) * f; hy = a.y + (p.y - a.y) * f; d += 'L' + hx.toFixed(1) + ' ' + hy.toFixed(1); } }
    }
    attr(this.gl, 'd', d); attr(this.gd, 'd', d2); attr(this.gl, 'stroke', G.color); attr(this.gl, 'stroke-width', (G.oval ? 6 : 24) * k); css(this.hand, 'transform', `translate(${hx.toFixed(1)}px,${hy.toFixed(1)}px)`); css(this.hand, 'opacity', this.ph > 1 ? '0' : '1'); css(this.gl, 'opacity', this.ph > 1.08 ? '0' : '.62'); // the hand is off the screen or under a card and she is not looking for it: bring it back into view
    const under = u.rects.some((r) => hx > r[0] && hx < r[0] + r[2] && hy > r[1] && hy < r[1] + r[3]), r = u.game.stage.rig, still = Math.abs(r.tx - (this.rx ?? r.tx)) + Math.abs(r.tt - (this.rt ?? r.tt)) < .01; this.rx = r.tx; this.rt = r.tt; this.off = !ok || under || hy < 0 || hy > innerHeight || hx < 0 || hx > innerWidth;
    if (this.off) this.lost = (this.lost || 0) + dt; else if (still) this.lost = Math.max(0, (this.lost || 0) - dt * .4); if (!still) this.lost = 0; if (this.lost > 3.5) { this.lost = 0; const f = this.cur.fly && this.cur.fly(this.sim, this.m); if (f) u.game.flyTo(f); }
  }
}
