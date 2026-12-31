// The whole interface: the two fixed controls (job ring, scent brush), the small cards round the edge, tags in the world,
// menus and lessons. It reads the sim and calls `game`; it never changes the sim itself except through the ring.
import { installStyle } from './style.js';
import { el, btn, txt, html, cls, attr, css, fill, esc, clock, calm } from './dom.js';
import { icon, BRUSH, COL } from './icons.js';
import { Ring } from './ring.js';
import { Tags, ROOM_LOOK } from './tags.js';
import { Screens } from './screens.js';
import { Tutorial } from './tutorial.js';
import { DAY, NIGHT_FROM, DAYS, KEEP_R, ROOM } from '../sim/constants.js';
import { RIVALS } from '../sim/maps.js';
export { DEFAULT_SETTINGS } from './settings.js';

const SEASON = ['Spring', 'Summer', 'Autumn'], SOUND = { tap: 1, open: 1, close: 1, hover: 1, alert: 1, good: 1, bad: 1 };

export class UI {
  constructor(root, game) {
    installStyle(); this.game = game; this.host = root; this.k = 1; this.icon = icon; this.held = 0; this.ptr = { x: -999, y: -999, on: false, kind: 'mouse' }; this.rects = []; this.state = ''; this.rate = 0; this.calmT = 0; this.toasts = []; this.still = calm(); this.known = {};
    const R = (this.root = el('div', '', '', { id: 'acui' })); root.append(R);
    this.cur = el('div', 'cur', `<div class="o"></div><svg class="a" viewBox="0 0 54 64"><path d="M5 4 45 33.500 27.500 36 37 54.500 27 59.500 18 41 6 53z" fill="#fff6ec" stroke="#3b1024" stroke-width="5" stroke-linejoin="round"/></svg><div class="s"></div>`); this.curO = this.cur.children[0]; this.curS = this.cur.children[2];
    this.hud = el('div', 'hud off'); this.screens = new Screens(this); this.tags = new Tags(this); this.ring = new Ring(this); this.tut = new Tutorial(this);
    this.buildHud(); this.live = el('div', 'sr', '', { 'aria-live': 'polite' }); this.toastBox = el('div', 'toasts');
    R.append(this.hud, this.cur, this.toastBox, this.screens.root, this.live);
    document.addEventListener('pointerover', (e) => { this.over = this.root.contains(e.target); });
    for (const t of ['pointermove', 'pointerdown']) document.addEventListener(t, (e) => { this.ptr.kind = e.pointerType || 'mouse'; }, { capture: true, passive: true });
    document.addEventListener('pointerdown', (e) => { if (this.pop && !this.pop.contains(e.target) && !(this.popFor && this.popFor.contains(e.target))) this.closePop(); if (this.ring.open && !this.ring.jobs.contains(e.target) && !this.ring.el.contains(e.target)) this.ring.toggleJobs(false); }, true);
    // after a mouse or finger press the HUD lets go of the focus, so Space still means pause
    this.hud.addEventListener('click', (e) => { if (e.detail > 0) document.activeElement?.blur?.(); });
    addEventListener('resize', () => this.layout()); document.fonts?.ready.then(() => this.layout()); this.layout();
  }
  sound(n) { const a = this.game.audio; if (a && a.ui && SOUND[n]) a.ui(n); }

  // ---------------------------------------------------------------- building
  buildHud() {
    const H = this.hud, g = this.game; this.vign = el('div', 'paused');
    const s = (this.season = btn('card season', `<span class="dial"><svg class="arc" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21.500" fill="none" stroke="#f1e2d5" stroke-width="3.500"/><circle class="v" cx="24" cy="24" r="21.500" fill="none" stroke="${COL.dew}" stroke-width="3.500" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100"/></svg><span class="i"></span></span><span><span class="n"></span><small></small></span>`, '', () => this.yearPop()));
    this.sArc = s.querySelector('.v'); this.sIcon = s.querySelector('.i'); this.sName = s.querySelector('.n'); this.sText = s.querySelector('small');
    const c = (this.clock = el('div', 'card clock', '', { role: 'group', 'aria-label': 'Clock' })), add = (k, h, l, f) => { const b = btn(k, h, l, () => { f(); this.sound('tap'); }); c.append(b); return b; };
    add('m', icon('menu'), 'Menu', () => this.openMenu()); c.append(el('i')); this.bPause = add('p', icon('pause'), 'Pause', () => g.togglePause()); this.bSpeed = [1, 2, 4].map((v) => add('', `<span class="n">${v}x</span>`, `Speed ${v}`, () => g.setSpeed(v)));
    const st = (this.stores = el('div', 'card stores')); this.sN = ['food', 'dew', 'shroom'].map((k, i) => { const b = btn('', icon(k) + '<span class="n">0</span>', '', () => this.storePop(i, b)); st.append(b); return { b, n: b.lastChild, v: -1 }; });
    const b = (this.boss = el('button', 'card boss off', `${icon('warn')}<div class="row"><span class="n"></span><span class="w"></span></div><div class="bar"><b></b></div>`, { type: 'button' })); this.boN = b.querySelector('.n'); this.boW = b.querySelector('.w'); this.boB = b.querySelector('.bar b'); b.addEventListener('click', () => this.bossAt && g.flyTo(this.bossAt));
    const br = (this.brush = el('div', 'card brush', '<div class="bs" role="group" aria-label="Scent brush"></div><div class="sc"><span>Scent</span><div class="bar" role="meter" aria-label="Scent left" aria-valuemin="0" aria-valuemax="100"><b class="g"></b><b class="f"></b><b class="pv"></b></div></div>'));
    this.brushes = BRUSH.map((q, i) => { const e = btn('', `<span style="--c:${q.color}">${icon(q.icon)}</span><em>${q.name}</em>`, q.name, () => { g.setBrush(i); this.sound('tap'); }); br.firstChild.append(e); return e; });
    [this.scG, this.scF, this.scP] = br.querySelectorAll('.bar b'); this.scBar = br.querySelector('.bar');
    this.alert = el('div', 'card alert off', '', { role: 'status' }); this.alert.addEventListener('click', (e) => { if (e.target.closest('button')) return; const c = this.card; if (c && c.at) { g.flyTo(c.at); this.chase = 1.8; this.chaseK = c.key; this.sound('tap'); } });
    this.alert.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === this.alert && this.card && this.card.at) g.flyTo(this.card.at); });
    H.append(this.vign, this.tags.root, this.tut.root, this.season, c, st, b, this.ring.el, this.ring.jobs, br, this.alert);
  }
  layout() {
    const w = innerWidth, h = innerHeight, s = this.game.settings || {}, small = w < 900 || h < 560;
    let k = small ? Math.max(.8, Math.min(1, Math.min(w / 700, h / 560))) : Math.max(.88, Math.min(w / 1600, h / 900)); k *= s.uiScale || 1;
    k = Math.min(k, (w - 20) / 424, h / 440, small ? 9 : w / 975); this.k = k; const W = w / k, H = h / k, stack = W < 800, compact = W < 1135 || stack, short = H < 620 && !stack, R = this.root;
    css(R, '--k', k.toFixed(4)); cls(R, 'stack', stack); cls(R, 'compact', compact); cls(R, 'short', short); cls(R, 'mid', W < 1080 && !stack); cls(R, 'tight', H < 800 && !short && !stack); this.stack = stack; this.compact = compact; this.short = short;
    const m = short ? 14 : 25; css(R, '--aw', Math.round(stack ? Math.min(310, W - 24 - 179 - 9) : Math.min(290, (W - 420) / 2 - m - 14)) * k + 'px'); this.rectT = 0; for (const t of this.tags.map.values()) t.w = 0;
  }
  measure() { // where the fixed cards are, so tags can keep clear of them
    css(this.root, '--sw', `calc(var(--k)*${(this.season.offsetWidth / this.k).toFixed(1)}px)`);
    const L = this.rects; L.length = 0; for (const e of [this.season, this.clock, this.stores, this.brush, this.ring.el, this.ring.open && this.ring.jobs, !this.boss.classList.contains('off') && this.boss, this.card && this.alert]) if (e) { const r = e.getBoundingClientRect(); if (r.width) L.push([r.left, r.top, r.width, r.height]); }
  }

  // ---------------------------------------------------------------- pausing on the player's behalf
  hold() { if (!this.held) this.was = this.game.speed; this.held = (this.held || 0) + 1; this.game.setSpeed(0); }
  release() { if (!this.held) return; if (--this.held === 0 && this.game.speed === 0 && this.was) this.game.setSpeed(this.was); }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.game, st = g.state; dt = Math.min(dt || 0, .1);
    if (st !== this.state) {
      this.state = st; this.over = false; this.cancelPick(); this.screens.clear(); this.held = 0; cls(this.hud, 'off', st !== 'play'); if (st === 'title') this.screens.title(); else this.closePop(); if (st !== 'play') { this.ring.toggleJobs && this.ring.open && this.ring.toggleJobs(false); this.tags.clear(); this.cursorOff(); }
    }
    this.stepToasts(dt); const s = g.sim; if (st !== 'play' || !s) return;
    if (s !== this.sim) { this.sim = s; this.tags.clear(); this.card = this.al = this.calm = null; this.cardKey = ''; this.lastScent = s.scent; this.spent = 0; this.known = {}; this.calmT = 0; this.shown = 0; this.tut.begin(s); this.rectT = 0; for (const q of this.sN) q.v = -1; }
    this.stroke = !!(s.trails && s.trails.stroke); this.ring.update(dt); this.tut.update(dt); this.stepBrush(s, dt);
    this.slow = (this.slow || 0) - dt; if (this.slow <= 0) { this.slow = .12; this.stepTop(s); this.stepBoss(s); }
    this.stepCard(s, dt); this.rectT -= dt; if (this.rectT <= 0) { this.rectT = .5; this.measure(); } this.tags.update(dt, this.rects);
  }
  stepTop(s) {
    const g = this.game, wx = s.wx, tod = s.tod, soon = s.threats.soon.find((w) => w.t - s.t < DAY * .5);
    let ic = 'sun', t = 'Dry'; if (s.night) { ic = 'moon'; t = 'Night'; } else if (s.picnic) t = 'Picnic until dusk'; else if (s.map.up || !s.map.winter) t = 'Clear'; else if (s.season === 2) t = 'Clear';
    if (s.picnic && (s.picnicEnd - s.t) > DAY) t = s.night ? 'Night, picnic tomorrow' : 'Picnic until tomorrow';
    if (soon && soon.k === 'storm') { ic = s.night ? ic : 'cloud'; t = s.map.id === 'greenhouse' ? 'Watering soon' : 'Clouds gathering'; }
    if (wx.t === 'rain') { ic = 'rain'; t = s.map.up ? 'Rain' : 'Light rain'; } if (wx.t === 'storm') { ic = 'rain'; t = `${s.map.id === 'greenhouse' ? 'Watering' : 'Storm'}, ${clock(wx.left)} left`; }
    if (s.day >= DAYS) t = 'The big evening';
    html(this.sIcon, icon(ic)); txt(this.sName, s.map.winter === false ? (s.season === 0 ? 'Early days' : s.season === 1 ? 'High summer' : 'Late days') : SEASON[s.season]); if (this.sText._t !== (t = `Day ${s.day} of ${DAYS}. ${t}`)) { txt(this.sText, t); this.rectT = 0; }
    attr(this.sArc, 'stroke-dasharray', `${Math.round(tod * 100)} 100`); attr(this.sArc, 'stroke', s.night ? '#7c66dc' : COL.dew);
    const v = g.speed; html(this.bPause, icon(v ? 'pause' : 'play')); attr(this.bPause, 'aria-pressed', String(v === 0)); attr(this.bPause, 'aria-label', v ? 'Pause' : 'Play'); this.bSpeed.forEach((b, i) => attr(b, 'aria-pressed', String(v === [1, 2, 4][i]))); cls(this.vign, 'on', v === 0 && !this.screens.open);
    const days = s.food / Math.max(1, s.eatRate || 1), low = [days < 1 && s.day > 1, s.dew < 3, false]; [s.food, s.dew, s.shrooms].forEach((q, i) => {
      const o = this.sN[i], n = Math.floor(q + 1e-6); cls(o.b, 'low', low[i]); if (n === o.v) return; if (n > o.v && o.v >= 0 && !this.still && !(o.t > performance.now())) { o.t = performance.now() + 260; o.b.firstChild.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }], 240); } o.v = n; txt(o.n, String(n)); attr(o.b, 'aria-label', `${['Food', 'Dew', 'Mushrooms'][i]}: ${n}`);
    });
    this.brushes.forEach((b, i) => attr(b, 'aria-pressed', String(g.brush === i)));
  }
  stepBoss(s) {
    const T = s.threats; let b = null, sp = T.big.find((q) => q.k === 'spider' && q.st !== 'leave'), be = T.big.find((q) => q.k === 'beetle' && q.st !== 'leave' && q.n > 0), ga = T.gaps.find((q) => q.open && !q.shut && T.foes.some((f) => f.gap === q.id));
    if (sp) b = sp.nerve < .97 ? ['warn', 'Garden spider', sp.n >= T.need(sp) ? 'Losing her nerve' : 'Wary', sp.nerve, COL.purple] : ['warn', 'Garden spider', sp.st === 'come' ? 'Coming closer' : 'Hungry', sp.st === 'come' ? 1 : sp.hunger, COL.purple]; if (sp) this.bossAt = { zone: 0, x: sp.x, y: sp.y };
    else if (ga) { const n = T.foes.filter((f) => f.gap === ga.id).length + ga.out; b = ['warn', RIVALS[ga.rival].name, n === 1 ? 'One left' : n + ' left', n / Math.max(1, ga.n), '#' + RIVALS[ga.rival].color.toString(16).padStart(6, '0')]; this.bossAt = { zone: 1, x: ga.x, y: ga.y }; }
    else if (s.plug.want && s.plug.p < 1 && !this.tags.visible('door')) { b = ['dig', 'Plug the door', s.wx.t === 'storm' ? clock(s.wx.left) + ' of rain left' : '', s.plug.p, COL.dig]; this.bossAt = { zone: 1, x: 0, y: s.map.up ? 1 : -1 }; }
    else if (be) { b = ['warn', 'Beetle', `${be.n} of ${T.need(be)} guards`, be.nerve, COL.purple]; this.bossAt = { zone: 0, x: be.x, y: be.y }; }
    const off = !b; if (this.boss._off !== off) { this.boss._off = off; this.rectT = .4; } cls(this.boss, 'off', off); this.boss.tabIndex = off ? -1 : 0; if (!b) return; html(this.boss.firstChild, icon(b[0]).replace(/^<svg[^>]*>|<\/svg>$/g, '')); txt(this.boN, b[1]); txt(this.boW, b[2]); fill(this.boB, b[3]); css(this.boB, '--c', b[4]);
  }
  stepBrush(s, dt) {
    const g = this.game, c = BRUSH[g.brush] ? BRUSH[g.brush].color : COL.dig, f = s.scent / s.scentMax;
    if (s.scent < this.lastScent - .01) { this.spent = (this.spent || 0) + this.lastScent - s.scent; this.spT = 1.1; } this.lastScent = s.scent;
    if (!this.stroke) { this.spT = (this.spT || 0) - dt; if (this.spT <= 0) this.spent = Math.max(0, (this.spent || 0) - dt * 40); }
    if (this.pre > 0 && (this.preT -= dt) <= 0) this.pre = 0;
    fill(this.scF, f); css(this.scF, '--c', c); fill(this.scG, f + (this.spent || 0) / s.scentMax); css(this.scF, 'opacity', '1');
    const p = Math.min(this.pre || 0, s.scent); css(this.scP, 'display', p > 0 ? 'block' : 'none'); if (p > 0) css(this.scP, 'transform', `translateX(${((f - p / s.scentMax) * 100).toFixed(1)}%) scaleX(${(p / s.scentMax).toFixed(3)})`);
    cls(this.brush, 'over', (this.pre || 0) > s.scent); attr(this.scBar, 'aria-valuenow', String(Math.round(f * 100)));
    if (this.stroke && s.scent < 1.2) this.empty(); if (this.emT > 0) { this.emT -= dt; if (this.emT <= 0) cls(this.brush, 'empty', false); }
  }
  /** The scent ran out: shake the bar and say so once. */
  empty() { if (this.emT > 0) return; this.emT = 1.2; cls(this.brush, 'empty', true); this.sound('bad'); this.toast('Out of scent. It comes back by itself', 'bad'); }
  /** Show what the thing being drawn would cost (a dig plan). Call while dragging; it goes away by itself. */
  brushSpend(n) { this.pre = Math.max(0, n || 0); this.preT = .25; }

  // ---------------------------------------------------------------- the one card in the corner
  stepCard(s, dt) {
    const T = this.tut, g = this.game, now = (this.now = (this.now || 0) + dt); let c = null, L = T.lesson(), al = this.pickAlert(s, dt);
    if (T.card && !T.hush) c = { ...T.card, key: 'F' + T.card.key, ok: 'Got it', first: 1, hot: T.card.stop, note: T.card.stop ? 'The clock is stopped while you read.' : '' };
    else if (al && (al.pri >= 80 || !L) && !(L && al.pri < 60)) c = { key: al.id, icon: al.icon, title: al.title, text: esc(al.text), at: al.at, hot: al.pri >= 85, note: this.stopFor === al.id && g.speed === 0 ? 'Stopped so you can think. You can paint now.' : '' };
    else if (L) c = L; else c = this.calmCard(s, dt);
    if (this.chase > 0) { this.chase -= dt; if (c && c.at && c.key === this.chaseK && !g.input?.mode && !g.input?.keys.size) { const r = g.stage.rig; r.flyTo(c.at, r.td); } else this.chase = 0; } // trouble walks: keep it in view until the camera has caught up
    if (c && this.cardKey === c.key && !c.first && !c.skip) { /* same card, only the words may change */ }
    this.card = c; const A = this.alert; if (!c) { if (this.cardKey) { this.cardKey = ''; this.rectT = 0; } cls(A, 'off', true); attr(A, 'aria-hidden', 'true'); A.tabIndex = -1; return; }
    if (this.cardKey !== c.key) {
      const fresh = this.cardKey === ''; this.cardKey = c.key; this.rectT = 0; const b = c.bar !== undefined, w = c.first || c.of;
      A.innerHTML = `${icon(c.icon)}<h3></h3><p></p>${c.note !== undefined ? '<div class="note hide"></div>' : ''}${b ? '<div class="bar pb"><b></b></div>' : ''}${c.of ? `<div class="dots">${Array.from({ length: c.of }, (_, i) => `<i class="${i < c.n ? 'd' : i === c.n ? 'c' : ''}"></i>`).join('')}</div>` : ''}`;
      if (w && (c.ok || c.skip)) { const q = el('div', 'acts'); if (c.ok) q.append(btn('pill', c.ok, '', () => (c.first ? T.dismiss() : (this.sound('tap'), T.next())))); if (c.first && c.at) q.append(btn('pill quiet', 'Show me', '', () => { g.flyTo(c.at); this.sound('tap'); })); if (c.skip && !c.ok) q.append(btn('pill quiet', 'Skip', 'Skip this step', () => { this.sound('tap'); T.next(); }), btn('pill quiet', 'No lessons', 'End the lessons', () => { this.sound('close'); T.finish(); })); A.append(q); }
      if (c.chip) A.firstChild.style.cssText = `background:${c.chip};border-radius:50%;padding:calc(var(--k)*5px);box-sizing:border-box;width:calc(var(--k)*36px);height:calc(var(--k)*36px)`;
      this.aH = A.querySelector('h3'); this.aP = A.querySelector('p'); this.aN = A.querySelector('.note'); this.aB = A.querySelector('.pb b'); cls(A, 'lesson', w); cls(A, 'click', c.at); A.tabIndex = c.at ? 0 : -1; if (!fresh && !this.still) A.animate([{ transform: 'scale(.95)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' });
    }
    txt(this.aH, c.title); html(this.aP, c.text); if (this.aN) { if (html(this.aN, c.note || '')) this.rectT = 0; cls(this.aN, 'hide', !c.note); } if (this.aB) fill(this.aB, c.bar); cls(A, 'hot', c.hot); cls(A, 'off', false); attr(A, 'aria-hidden', 'false');
  }
  /** The most pressing alert, without flicker: a card stays at least three seconds unless something worse turns up. */
  pickAlert(s, dt) {
    const L = s.alerts, top = L[0], h = this.al, cur = h && L.find((a) => a.id === h.id), t = this.now; if (h) h.age += dt;
    if (cur) { h.a = cur; h.gone = 0; } else if (h && (h.gone += dt) > .9) this.al = null;
    const H = this.al; if (top && (!H || (top.id !== H.id && (top.pri >= H.a.pri + 10 || (H.age > 3 && (H.gone || top.pri > H.a.pri)))))) {
      if (!H && top.pri < 60 && this.known[top.id] && t - this.known[top.id] < 12) return null;    // do not nag about small things
      this.al = { id: top.id, a: top, age: 0, gone: 0 }; const seen = this.known[top.id]; if (top.pri >= 45 && (!this.tut.card || this.tut.hush) && (seen === undefined || t - seen > 25)) this.sound('alert');
      if (top.pri >= 88 && this.game.settings.autoPause !== false && this.game.speed > 0 && (seen === undefined || t - seen > DAY) && !this.tut.forAlert(top) && (!this.tut.card || this.tut.hush)) { this.game.setSpeed(0); this.stopFor = top.id; }
    }
    if (this.al) { this.known[this.al.id] = t; const a = this.al; if (a.a.pri >= 45) a.quiet = 0; else if (a.age > 14) a.quiet = 1; if (a.quiet && a.age < 60) return null; if (a.quiet) { a.quiet = 0; a.age = 0; } return a.a; } return null;
  }
  calmCard(s, dt) {
    const S = this.game.settings; if (S.hints === false) return null; this.calmT += dt;
    if (this.calm) { if (this.calmT > 10) { this.calm = null; this.calmT = 0; return null; } if (this.calm.rate) this.calm.title = this.rateText(s); return this.calm; }
    if (this.calmT < (this.shown ? 46 : 5)) return null; this.shown = (this.shown || 0) + 1; this.calmT = 0; const r = this.perMin(s), days = s.food / Math.max(1, s.eatRate || 1), N = [];
    if (r > 0) N.push({ icon: 'food', title: this.rateText(s), text: 'Busy trails get stronger on their own. Quiet ones fade.', rate: 1 });
    N.push(days > 1.5 ? { icon: 'food', title: `Food for ${Math.floor(days)} ${days < 2 ? 'day' : 'days'}`, text: 'If the larder fills up, dig another one lower down.' } : { icon: 'arrow', title: 'Food is running low', text: 'Paint a yellow trail to the closest food.' });
    if (s.brood.length) N.push({ icon: 'egg', title: `${s.brood.length} young growing`, text: 'They grow faster in a warm nursery with plenty of nurses.' });
    const f = s.nest.rooms.find((q) => q.kind === 'farm' && q.done); if (f && f.leaf < 2) N.push({ icon: 'leaf', title: 'The mushrooms are hungry', text: 'Paint a yellow trail to some clover.' });
    const c = N[(this.shown - 1) % N.length]; return (this.calm = { ...c, key: 'C' + this.shown });
  }
  perMin(s) { let n = 0; for (let i = s.drops.length - 1; i >= 0 && s.drops[i] > s.t - 60; i--) n++; return s.t < 60 ? Math.round(n * 60 / Math.max(20, s.t)) : n; }
  rateText(s) { const n = this.perMin(s); return `${n} ${n === 1 ? 'crumb' : 'crumbs'} a minute`; }

  /** Things that happened this frame. Most are drawn by the effects module; these ones deserve a word. */
  events(list) {
    this.tut.events(list); for (const e of list) {
      const at = e.x !== undefined ? { zone: e.zone ?? 1, x: e.x, y: e.y } : null;
      if (e.type === 'hatch' && e.royal) this.toast('A princess!', 'good', at); else if (e.type === 'sealed') this.toast('Gap sealed', 'good', at); else if (e.type === 'beaten') this.toast(e.k === 'beetle' ? 'The beetle wanders off' : 'She has had enough', 'good', { zone: 0, x: e.x, y: e.y });
      else if (e.type === 'spiderleave') this.toast(e.fed ? 'The spider is full and leaves' : 'The spider goes home hungry', e.fed ? 'info' : 'good'); else if (e.type === 'clear' && e.was === 'storm') this.toast('The storm is over', 'good'); else if (e.type === 'mowed') this.toast(e.hit ? 'It has gone. Time for new trails' : 'It has gone, and everyone is safe', e.hit ? 'info' : 'good');
      else if (e.type === 'mouldgone') this.toast('The mould is gone', 'good', at); else if (e.type === 'peckaway') this.toast(e.hits ? 'The woodpecker flies off' : 'She found nothing', e.hits ? 'info' : 'good'); else if (e.type === 'picnic') this.toast('Picnic! Food on the cloth', 'good'); else if (e.type === 'feast') this.toast('Something big has landed', 'good', { zone: 0, x: e.x, y: e.y });
    }
  }

  // ---------------------------------------------------------------- short messages
  toast(text, kind = 'info', at = null) {
    if (!text || this.toasts.some((t) => t.text === text && t.age < 1.4)) return; const e = el('div', 'toast ' + kind); e.textContent = text; this.toastBox.append(e); txt(this.live, text);
    const same = this.toasts.filter((t) => !t.at).length; this.toasts.push({ e, text, at, age: 0, w: 0, slot: at ? 0 : same }); if (this.toasts.length > 5) this.toasts[0].age = 9;
  }
  stepToasts(dt) {
    if (!this.toasts.length) return; const g = this.game; for (const t of this.toasts) {
      t.age += dt; if (!t.w) { t.w = t.e.offsetWidth; t.h = t.e.offsetHeight; } let x, y;
      if (t.at && t.at.zone !== undefined) { const p = g.stage.project(t.at.zone, t.at.x, t.at.y, 1); x = p.x; y = p.y - t.h; if (!p.ok) t.at = null; } else if (t.at) { x = t.at.x; y = t.at.y - t.h * 1.4; }
      if (!t.at) { x = innerWidth / 2; y = innerHeight - (this.stack ? 345 : 185) * this.k - t.slot * t.h * 1.2; }
      const r = Math.min(1, t.age / .18), o = Math.min(r, Math.max(0, (2.6 - t.age) / .4)); x = Math.max(8, Math.min(innerWidth - t.w - 8, x - t.w / 2)); y = Math.max(8, Math.min(innerHeight - t.h - 8, y - (this.still ? 0 : t.age * 7 * this.k)));
      css(t.e, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(.7 + .3 * r).toFixed(2)})`); css(t.e, 'opacity', o.toFixed(2)); if (t.age > 2.6) { t.e.remove(); t.dead = 1; }
    } if (this.toasts.some((t) => t.dead)) this.toasts = this.toasts.filter((t) => !t.dead);
  }
  inspect(o) { this.tags.inspect(o); txt(this.live, `${o.title || ''}. ${o.text || ''}`); }

  // ---------------------------------------------------------------- pointer
  setCursor({ x, y, brush, active, visible = true, view = this.game.stage.view }) {
    const p = this.ptr; p.x = x; p.y = y; p.on = visible && !this.over; const on = visible && !this.over && !this.screens.open && !this.picking && (this.state === 'play' || this.state === 'war') && (p.kind !== 'touch' || active);
    cls(this.cur, 'on', on); if (document.body.classList.contains('acnocur') !== (on && p.kind !== 'touch')) document.body.classList.toggle('acnocur', on && p.kind !== 'touch'); if (!on) return;
    const v = view, B = BRUSH[brush] || BRUSH[0], r = Math.max(20 * this.k, Math.min(150 * this.k, (brush === 3 ? KEEP_R : 1.15) * (v.px || 40))), sy = 1 - .28 * (v.lawnness || 0);
    css(this.cur, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`); css(this.cur, '--c', B.color); const d = Math.round(r * 2); css(this.curO, 'width', d + 'px'); css(this.curO, 'height', d + 'px'); css(this.curO, 'transform', `translate(-50%,-50%) scale(${active ? 1 : .92},${((active ? 1 : .92) * sy).toFixed(3)})`); html(this.curS, icon(B.icon)); cls(this.cur, 'act', active); cls(this.cur, 'touch', p.kind === 'touch');
  }
  cursorOff() { cls(this.cur, 'on', false); document.body.classList.remove('acnocur'); }

  // ---------------------------------------------------------------- little windows
  showPop(node, near, key) {
    if (this.pop && this.popKey === key) return this.closePop(); this.closePop(); node.className = 'card pop'; this.hud.append(node); const r = near.getBoundingClientRect(), w = node.offsetWidth; node.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; node.style.top = r.bottom + 10 * this.k + 'px'; this.pop = node; this.popKey = key; this.popFor = near; this.sound('open');
  }
  closePop() { if (this.pop) { this.pop.remove(); this.pop = null; this.popKey = ''; } }
  storePop(i, b) {
    const s = this.game.sim, n = el('div'), eat = s.eatRate || 1, d = s.food / Math.max(.5, eat), bar = (v, c) => `<div class="bar" style="--c:${c}"><b style="transform:scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})"></b></div>`;
    n.innerHTML = i === 0 ? `<h3>Food</h3>${Math.floor(s.food)} of ${s.foodCap} in the larders.${bar(s.food / Math.max(1, s.foodCap), COL.berry)}The colony eats about ${Math.max(1, Math.round(eat))} a day, so this lasts <b>${d >= 1.5 ? Math.floor(d) + ' days' : d >= .8 ? 'about a day' : 'less than a day'}</b>.`
      : i === 1 ? `<h3>Dew</h3>${Math.floor(s.dew)} of ${Math.floor(s.dewCap)} stored.${bar(s.dew / Math.max(1, s.dewCap), COL.dew)}The queen drinks it to make scent for you to paint with. Without dew, scent comes back at half speed.` : `<h3>Mushrooms</h3>${Math.floor(s.shrooms)} grown.${bar(s.shrooms / Math.max(1, s.nest.rooms.reduce((q, r) => q + (r.kind === 'farm' && r.done ? r.cap : 0), 0)), COL.mush)}They grow on clover in a mushroom farm. From day 38 the queen needs them to raise princesses.`;
    this.showPop(n, b, 'store' + i);
  }
  yearPop() { const s = this.game.sim, n = el('div'); n.innerHTML = `<h3>${s.map.name}, year ${s.year}</h3><div class="bar" style="background:linear-gradient(90deg,#7ed957 33.3%,#ffcf1f 33.3% 66.6%,#f08a4b 66.6%)"><b style="background:#3b1024;width:calc(var(--k)*5px);transform:none;margin-left:${(Math.min(.985, s.t / DAY / DAYS) * 100).toFixed(1)}%"></b></div>${s.map.winter === false ? 'There are no seasons under glass, and no winter.' : 'Spring to day 20, summer to day 40, autumn to day 60.'} On the last evening the princesses fly.${s.princesses ? ` You have <b>${s.princesses}</b>.` : ''}`; this.showPop(n, this.season, 'year'); }

  /** Ask what a new room is for. Resolves to a kind, or null. */
  pickRoom({ cx, cy, rx, ry, x, y }) {
    this.cancelPick(); this.closePop(); const s = this.game.sim, w = s.nest.warmth(cy), dp = Math.abs(cy), up = s.map.up, wet = !up && dp > 17, cost = s.roomCost(rx, ry), have = (k) => s.nest.rooms.filter((r) => r.kind === k).length, enough = s.scent >= cost;
    const note = { nursery: w > .68 ? ['Warm. Eggs hatch fast', 1] : w > .42 ? ['Mild. Eggs hatch slowly', 0] : ['Cold. Eggs take ages', -1], larder: wet ? ['Cool, but floods first', 0] : w < .62 ? ['Cool. Food stays fresh', 1] : ['Warm. Food may go off', -1], dew: wet ? ['Low. Floods first', 0] : ['Any depth will do', 1], farm: wet ? ['Damp, but floods first', 0] : w < .7 ? ['Cool. They grow well', 1] : ['Warm. They grow slower', 0], post: dp < 11 ? ['Close to the door', 1] : ['Far from the door', 0] };
    return new Promise((done) => {
      const n = el('div', 'card pick', `<div class="hd"><div><h3>What goes in here?</h3><p>${enough ? `Digging it costs ${cost} scent.` : `It costs ${cost} scent and you have ${Math.floor(s.scent)}.`}</p></div></div><div class="g"></div>`, { role: 'dialog', 'aria-label': 'Choose a room' }), g = n.querySelector('.g'), end = (v) => { if (this.picking !== end) return; this.picking = null; n.remove(); removeEventListener('pointerdown', out, true); this.sound(v ? 'good' : 'close'); done(v); }, out = (e) => { if (!n.contains(e.target)) { e.stopPropagation(); e.preventDefault(); end(null); } };
      n.querySelector('.hd').append(btn('round', icon('cross'), 'Cancel', () => end(null)));
      for (const k of ['nursery', 'larder', 'dew', 'farm', 'post']) { const [ic] = ROOM_LOOK[k], c = { nursery: '#ffd9bd', larder: '#ffd0d6', dew: '#ffe7b3', farm: '#c9f4ee', post: '#ffd3e1' }[k], [t, q] = note[k], h = have(k), b = btn('', `<span class="o" style="--c:${c}">${icon(ic)}${q ? `<u>${icon(q > 0 ? 'star' : 'warn')}</u>` : ''}</span><b>${ROOM[k].name}</b><small>${t}${h ? `. You have ${h}` : ''}</small>`, '', () => end(k)); g.append(b); }
      this.root.append(n); const W = n.offsetWidth, H = n.offsetHeight, m = 8 * this.k, [px, py] = this.placeBy(W, H, x, y, rx, ry, m); n.style.left = px + 'px'; n.style.top = py + 'px';
      this.picking = end; this.pickEl = n; this.sound('open'); setTimeout(() => this.picking === end && addEventListener('pointerdown', out, true), 60); const f = g.children[have('nursery') ? 1 : 0]; f.focus({ preventScroll: true });
    });
  }
  /** The best spot for a window beside something in the world: off the fixed cards, off the thing itself, and close to it. */
  placeBy(W, H, x, y, rx, ry, m) {
    this.measure(); const p = this.game.stage.view.px, me = [x - rx * p, y - ry * p, rx * p * 2, ry * p * 2], X = Math.max(m, innerWidth - W - m), Y = Math.max(m, innerHeight - H - m); let best = [m, m], bc = 1e18;
    const hit = (a, b, r) => Math.max(0, Math.min(a + W + m, r[0] + r[2]) - Math.max(a - m, r[0])) * Math.max(0, Math.min(b + H + m, r[1] + r[3]) - Math.max(b - m, r[1]));
    for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) { const a = m + (X - m) * i / 24, b = m + (Y - m) * j / 24; let c = hit(a, b, me) * 2 + Math.hypot(a + W / 2 - x, b + H / 2 - y) * 12; for (const r of this.rects) c += hit(a, b, r) * 5; if (c < bc) { bc = c; best = [a, b]; } }
    return best;
  }
  cancelPick() { if (this.picking) this.picking(null); }
  openMenu() { if (this.state === 'play' && !this.screens.open) { this.cancelPick(); this.screens.pause(); } }
  /** True while a menu or question has the screen, so the game should ignore painting. */
  get blocking() { return this.screens.open || !!this.picking; }

  // ---------------------------------------------------------------- keys and gamepad
  key(e) {
    const k = e.key, S = this.screens, A = document.activeElement, inUI = A && this.root.contains(A) && A !== document.body, stop = () => { e.preventDefault && e.preventDefault(); return true; };
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (k === 'Escape') { if (this.picking) this.cancelPick(); else if (S.open) { if (!S.top.root) S.pop(); } else if (this.pop) this.closePop(); else if (this.ring.open) this.ring.toggleJobs(false); else if (this.state === 'play') this.openMenu(); else return false; return stop(); }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (this.blocking) { if (d) { if (A && A.type === 'range' && d[0]) return true; if (S.top && S.top.arrows && d[0] && !this.picking) S.top.arrows(d[0]); else this.nav(d[0], d[1]); return stop(); }
      if (k === 'Tab') { const w = this.picking ? this.pickEl : S.top.node, L = [...w.querySelectorAll('button,input')].filter((q) => q.offsetParent && getComputedStyle(q).visibility !== 'hidden'), i = L.indexOf(A); if (L.length) { const n = L[(i + (e.shiftKey ? L.length - (i < 0 ? 0 : 1) : 1)) % L.length]; n.focus(); n.scrollIntoView({ block: 'nearest' }); } return stop(); }   // stay inside the window
      return k !== 'F11' && k !== 'F12'; }
    if (k === 'Tab') { if (this.state !== 'play') return true; const L = [...this.hud.querySelectorAll('button,[tabindex="0"]')].filter((q) => { const s = getComputedStyle(q); return (q.offsetParent || q.closest('svg')) && s.visibility !== 'hidden' && s.pointerEvents !== 'none' && s.opacity !== '0'; }), i = inUI ? L.indexOf(A) : -1; (i < 0 ? this.brushes[this.game.brush] : L[(i + (e.shiftKey ? L.length - 1 : 1)) % L.length]).focus(); return stop(); }
    if (this.state !== 'play') return false;
    if (inUI && A.matches(':focus-visible') && (k === ' ' || k === 'Enter' || (d && A.closest('.ring')))) return true;   // the focused control deals with it
    if (e.repeat && !d) return k === ' '; const i = '1234'.indexOf(k); if (k.length === 1 && i >= 0) { this.game.setBrush(i); this.sound('tap'); return stop(); }
    if (k === ' ') { this.game.togglePause(); this.sound('tap'); return stop(); } return false;
  }
  /** Move the focus to the nearest control in a direction (arrow keys in menus, gamepad anywhere). */
  nav(dx, dy) {
    const w = this.picking ? this.pickEl : this.screens.top ? this.screens.top.node : this.hud, L = [...w.querySelectorAll('button,input,[tabindex="0"]')].filter((q) => q.offsetParent !== null || q.closest('svg')).filter((q) => { const s = getComputedStyle(q); return s.visibility !== 'hidden' && s.opacity !== '0'; }), A = document.activeElement; if (!L.length) return; if (!w.contains(A)) { L[0].focus(); return; }
    if (A.type === 'range' && dx) { A.value = +A.value + dx * 5; A.dispatchEvent(new Event('input')); A.dispatchEvent(new Event('change')); return; }
    const a = A.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let b = null, bd = 1e9; for (const q of L) { if (q === A) continue; const r = q.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, f = x * dx + y * dy, o = Math.abs(x * dy) + Math.abs(y * dx); if (f < 4) continue; const v = f + o * 2.2; if (v < bd) { bd = v; b = q; } } if (b) { b.focus(); b.scrollIntoView({ block: 'nearest' }); this.sound('hover'); }
  }
  /** Gamepad A and B. */
  press() { const A = document.activeElement; if (A && this.root.contains(A) && A !== document.body) { A.click?.(); return true; } return false; }
  back() { return this.key({ key: 'Escape' }); }
  dispose() { this.root.remove(); this.cursorOff(); }
}
