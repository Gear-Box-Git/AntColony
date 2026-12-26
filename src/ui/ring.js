// The job ring: a donut with four arcs and four white handles. Dragging a handle moves ants between the two jobs beside it.
import { el, btn, txt, cls, attr, css } from './dom.js';
import { JOBC } from './icons.js';
import { JOBS } from '../sim/constants.js';

const R = 54.5, NS = 'http://www.w3.org/2000/svg', TAU = Math.PI * 2;
const WHAT = ['Feed the young, and move them when it floods.', 'Dig rooms, plug the door and mend holes.', 'Follow yellow trails and bring things home.', 'Follow pink trails and stand up to trouble.'];
const svg = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

export class Ring {
  constructor(ui) {
    this.ui = ui; this.f = [.25, .25, .5, 0]; this.rot = 0; this.drag = null; this.changed = 0;
    const e = (this.el = el('div', 'card ring', '', { role: 'group', 'aria-label': 'Job ring' }));
    const s = (this.svg = svg('svg', { viewBox: '-75.5 -75.5 151 151' })); e.append(s);
    s.append(svg('circle', { r: R, fill: 'none', stroke: '#eee0d5', 'stroke-width': 23 }));
    this.arcs = JOBC.map((c) => { const p = svg('path', { fill: 'none', stroke: c, 'stroke-width': 23 }); s.append(p); return p; });
    this.now = JOBC.map((c) => { const p = svg('path', { fill: 'none', stroke: c, 'stroke-width': 3.5 }); s.append(p); return p; });
    const hit = svg('circle', { r: R, class: 'hit' }); s.append(hit); hit.addEventListener('pointerdown', (ev) => this.down(ev));
    this.hd = [0, 1, 2, 3].map((i) => {
      const g = svg('g', { class: 'hd', tabindex: 0, role: 'slider', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': `${JOBS[(i + 3) % 4]} and ${JOBS[i].toLowerCase()}` });
      g.append(svg('circle', { r: 22, fill: 'transparent' }), svg('circle', { r: 9.6, class: 'v' })); s.append(g);
      g.addEventListener('pointerdown', (ev) => this.down(ev, i));
      g.addEventListener('keydown', (ev) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (d) { ev.preventDefault(); ev.stopPropagation(); this.nudge(i, d); } });
      return g;
    });
    this.tot = btn('tot', '<span class="n"></span><small>ants</small>', '', () => this.toggleJobs()); e.append(this.tot); this.totN = this.tot.firstChild;
    const l = el('div', 'list'); e.append(l);
    this.rows = JOBS.map((n, i) => {
      const b = btn('', `<i style="background:${JOBC[i]}"></i><span>${n}</span><span class="n"></span><em></em>`, '', null); l.append(b);
      this.scrub(b, i); return { b, n: b.children[2], e: b.children[3] };
    });
    addEventListener('pointermove', (ev) => this.move(ev)); addEventListener('pointerup', (ev) => this.up(ev)); addEventListener('pointercancel', (ev) => this.up(ev));
    // the larger list with plus and minus buttons
    const j = (this.jobs = el('div', 'card jobs hide', '<h3>Who does what</h3>', { role: 'group', 'aria-label': 'Change jobs' }));
    this.big = JOBS.map((n, i) => {
      const r = el('div', 'r', `<div><b>${n}</b><p>${WHAT[i]}</p></div>`); r.style.setProperty('--c', JOBC[i]);
      const m = btn('round', ui.icon('minus'), 'Fewer ' + n.toLowerCase(), () => this.step(i, -1)), c = el('span', 'n'), p = btn('round', ui.icon('plus'), 'More ' + n.toLowerCase(), () => this.step(i, 1));
      r.append(m, c, p); j.append(r); return c;
    });
  }
  toggleJobs(on = this.jobs.classList.contains('hide')) { this.jobs.classList.toggle('hide', !on); if (on) this.ui.closePop(); this.ui.sound(on ? 'open' : 'close'); attr(this.tot, 'aria-expanded', String(on)); }
  get open() { return !this.jobs.classList.contains('hide'); }
  sim() { return this.ui.game.sim; }
  push() { this.changed++; this.sim()?.setSplit(this.f); }
  scale() { return this.svg.getBoundingClientRect(); }
  ang(ev) { const r = this.scale(); return Math.atan2(ev.clientX - r.left - r.width / 2, -(ev.clientY - r.top - r.height / 2)); }
  bound(i) { let a = this.rot; for (let k = 0; k < i; k++) a += this.f[k] * TAU; return a; }

  down(ev, i) {
    if (!this.sim() || this.drag) return; ev.preventDefault(); ev.stopPropagation(); const a = this.ang(ev);
    // handles can sit on top of each other: remember all that are close, and choose once we know which way she pulls
    let c = [0, 1, 2, 3].map((k) => [k, Math.abs(wrap(this.bound(k) - a))]).sort((p, q) => p[1] - q[1]);
    const near = i === undefined ? c[0][0] : i, b = this.bound(near); c = c.filter(([k]) => Math.abs(wrap(this.bound(k) - b)) < .16).map((q) => q[0]).sort((p, q) => (q === near) - (p === near));
    this.drag = { id: ev.pointerId, last: a, c, i: c.length === 1 ? c[0] : -1, sum: 0 }; this.ui.sound('tap');
  }
  move(ev) {
    const d = this.drag; if (!d || ev.pointerId !== d.id) return; const a = this.ang(ev); let q = wrap(a - d.last); d.last = a;
    if (d.i < 0) { d.sum += q; if (Math.abs(d.sum) < .03) return; q = d.sum; const f = this.f; d.i = d.c.find((k) => (q > 0 ? f[k] : f[(k + 3) % 4]) > .001) ?? d.c[0]; }
    this.shift(d.i, q / TAU);
  }
  /** Move boundary i clockwise by q of the whole ring. */
  shift(i, q) {
    const f = this.f, p = (i + 3) % 4; q = Math.max(-f[p], Math.min(f[i], q)); f[p] += q; f[i] -= q; if (i === 0) this.rot += q * TAU; this.push();
  }
  up(ev) { if (this.drag && ev.pointerId === this.drag.id) { this.drag = null; this.ui.sound('tap'); } }
  nudge(i, d) { const n = this.sim()?.workers || 1; this.shift(i, d / n); this.snap(); }
  /** After a key press or a tap, line the split up with whole ants. */
  snap() { const s = this.sim(); if (!s) return; this.f = s.targets().map((v) => v / Math.max(1, s.workers)); this.push(); }
  step(i, d) {
    const s = this.sim(); if (!s) return; const t = s.targets(); if (d < 0 && !t[i]) return;
    let o = -1; for (let k = 0; k < 4; k++) if (k !== i && (d > 0 ? t[k] > 0 : 1) && (o < 0 || (d > 0 ? t[k] > t[o] : k === 2))) o = k;
    if (o < 0) return; t[i] += d; t[o] -= d; const n = s.workers || 1; this.f = t.map((v) => v / n); this.push(); this.ui.sound('tap');
  }
  scrub(b, i) { // drag a row sideways to change it, tap it for the big buttons
    let id = null, x = 0, used = 0;
    b.addEventListener('pointerdown', (e) => { id = e.pointerId; x = e.clientX; used = 0; });
    addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const s = 13 * this.ui.k; while (Math.abs(e.clientX - x) > s) { const d = Math.sign(e.clientX - x); x += d * s; used++; this.step(i, d); } });
    const end = (e) => { if (e.pointerId === id) id = null; }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
    b.addEventListener('click', () => { if (!used) this.toggleJobs(); used = 0; });
    b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, '+': 1, '-': -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); this.step(i, d); } });
  }
  arc(p, a, b, r) {
    a = Math.round(a * 400) / 400; b = Math.round(b * 400) / 400; if (p._a0 === a && p._b0 === b) return; p._a0 = a; p._b0 = b;
    if (b - a < .004) { p.setAttribute('d', ''); return; } b = Math.min(b, a + TAU - .0005);
    p.setAttribute('d', `M${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${(Math.sin(b) * r).toFixed(2)} ${(-Math.cos(b) * r).toFixed(2)}`);
  }
  update(dt) {
    const s = this.sim(); if (!s) return;
    if (!this.drag) { const o = s.split; for (let i = 0; i < 4; i++) this.f[i] = o[i]; if (this.rot) { this.rot = wrap(this.rot) * Math.exp(-dt * 9); if (Math.abs(this.rot) < .004) this.rot = 0; } }
    let a = this.rot; for (let i = 0; i < 4; i++) { const b = a + this.f[i] * TAU; this.arc(this.arcs[i], a, b, R); a = b; }
    // when handles share a spot, fan them out a little so each can be seen and grabbed
    const Q = this.q || (this.q = [0, 0, 0, 0]), G = .36; let c0 = 0; for (let i = 1; i < 4; i++) { c0 += this.f[i - 1] * TAU; Q[i] = c0; }
    Q[3] = Math.min(Q[3], TAU - G); Q[2] = Math.min(Q[2], Q[3] - G); Q[1] = Math.min(Q[1], Q[2] - G); for (let i = 1; i < 4; i++) Q[i] = Math.max(Q[i], Q[i - 1] + G);
    for (let i = 0; i < 4; i++) { const q = Q[i] + this.rot; attr(this.hd[i], 'transform', `translate(${(Math.sin(q) * R).toFixed(1)} ${(-Math.cos(q) * R).toFixed(1)})`); cls(this.hd[i], 'on', this.drag && this.drag.i === i); }
    this.t = (this.t || 0) - dt; if (this.t > 0 && !this.drag && this.seen === this.changed) return; this.t = .2; this.seen = this.changed;
    const c = [0, 0, 0, 0]; for (const q of s.ants) if (q.job < 4) c[q.job]++; const n = c[0] + c[1] + c[2] + c[3], t = s.targets();
    txt(this.totN, String(n)); attr(this.tot, 'aria-label', `${n} ants. Change jobs`); css(this.totN, 'font-size', n > 199 ? 'calc(var(--k)*30px)' : '');
    let off = 0; for (let i = 0; i < 4; i++) off += Math.abs(c[i] - t[i]);
    let q = this.rot; for (let i = 0; i < 4; i++) {
      const r = this.rows[i], b = q + (n ? c[i] / n : 0) * TAU; this.arc(this.now[i], q, off > 0 ? b : q, 39.5); q = b;
      txt(r.n, String(c[i])); cls(r.e, 'on', c[i] !== t[i]); if (c[i] !== t[i]) txt(r.e, '\u2192 ' + t[i]); txt(this.big[i], String(t[i]));
      attr(r.b, 'aria-label', `${JOBS[i]}: ${c[i]}${c[i] !== t[i] ? ', changing to ' + t[i] : ''}. Arrow keys change it`);
      attr(this.hd[i], 'aria-valuenow', String(Math.round(this.f[i] * 100))); attr(this.hd[i], 'aria-valuetext', `${t[(i + 3) % 4]} ${JOBS[(i + 3) % 4].toLowerCase()}, ${t[i]} ${JOBS[i].toLowerCase()}`);
    }
  }
}
