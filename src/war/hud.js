// The interface of the long war. It wears the clothes of the normal game: same cards, brushes, tags and buttons.
import { el, btn, txt, html, cls, attr, css, fill, esc } from '../ui/dom.js';
import { icon, BRUSH, COL } from '../ui/icons.js';
import { units } from '../ui/style.js';
import { COLONY, PATCH, NP, NR, ROOMS, DOOR, QUEEN, room, hillAt, isRoom, hillOf, EDGE } from './places.js';

const CSS = units(`
#acui .war{position:absolute;inset:0}
#acui .war .tags{z-index:0;isolation:isolate}#acui .war .land{left:50%;top:var(--mt);width:500u;margin-left:-250u;height:67u;padding:10u 20u 0;border-radius:22u}
#acui .war .land .row{display:flex;justify-content:space-between;align-items:baseline;gap:12u;white-space:nowrap;font-size:15.500u}#acui .war .land .row .n{font-size:21u;line-height:1.3}
#acui .war .land .parts{display:flex;gap:3u;height:12u;border-radius:9u;overflow:hidden;background:var(--track);margin-top:2u}#acui .war .land .parts i{display:block;height:100%;transition:flex-grow .5s;flex:0 0 0}
#acui .war .army{left:var(--ml);bottom:var(--mb);width:292u;padding:14u 16u 14u 18u;border-radius:26u}
#acui .war .army h3{font-size:21u;display:flex;justify-content:space-between;align-items:baseline}#acui .war .army h3 small{font:500 14u Figtree;color:var(--soft)}
#acui .war .army .r{display:grid;grid-template-columns:14u 1fr auto;gap:9u;align-items:center;font-size:16u;margin-top:5u}#acui .war .army .r i{width:14u;height:14u;border-radius:50%}#acui .war .army .r .n{font-size:18u;font-variant-numeric:tabular-nums}
#acui .war .army .sh{display:grid;grid-template-columns:46u 1fr 46u;align-items:center;gap:8u;margin-top:9u;text-align:center;font-size:14.500u;font-weight:600;line-height:1.2}
#acui .war .dots i{display:inline-block}#acui .war .o{width:13u;height:13u;border-radius:50%;background:var(--c);display:inline-block;flex:none}
#acui .war .tag b{font:400 17u 'Bagel Fat One'}#acui .war .tag.hot{box-shadow:0 0 0 3.500u #ff5d8f,var(--sh)}#acui .war .tag .bar{min-width:64u;margin:0}#acui .war .tag.sm{padding:0 12u}#acui .war .tag button{height:100%;margin:0 -10u 0 0;padding:0 14u;border-radius:20u;background:#ffcf1f;font-weight:700;font-size:15u}#acui .war .tag.on{opacity:1}
#acui .war .spot{width:300u;padding:15u 18u 16u;border-radius:24u;z-index:3}#acui .war .spot h3{font-size:22u;display:flex;align-items:center;gap:9u;margin-right:42u}#acui .war .spot .round{position:absolute;right:8u;top:8u;width:44u;height:44u;font-size:18u!important}#acui .war .spot p{font-size:15u;font-weight:500;line-height:1.42;color:#4c2536;margin-top:4u}
#acui .war .spot .pill{width:100%;margin-top:9u}#acui .war .spot .pill[disabled]{opacity:.55;cursor:default}
#acui .war .back{right:var(--mr);top:calc(var(--mt) + 66u);position:absolute;box-shadow:var(--sh)}
#acui.stack .war .land{top:calc(var(--mt) + 138u);width:calc(100vw - 24u);left:12u;margin-left:0}#acui.short .war .land{top:var(--mt);left:auto;right:calc(var(--mr) + 210u);margin:0;width:330u;height:60u;padding-top:7u}#acui.short .war .land .goal{display:none}
#acui.stack .war .army{bottom:calc(var(--mb) + 149u);width:179u;padding:12u}#acui.stack .war .army h3 small,#acui.short .war .army h3 small{display:none}#acui.stack .war .army .sh{grid-template-columns:46u 1fr 46u;font-size:13.500u;gap:3u}
#acui.compact:not(.stack) .war .army{width:min(230u,calc(50vw - 210u - var(--ml) - 10u))}#acui.short .war .army{padding:10u 12u}#acui.short .war .army .r{margin-top:2u}
#acui.stack .war .back{top:calc(var(--mt) + 215u)}
#acui .warend{width:820u}#acui .warend svg.h{width:100%;height:170u;display:block;border-radius:20u;background:var(--track)}#acui .warend .key{display:flex;gap:18u;flex-wrap:wrap;margin:10u 2u 16u;font-size:15u}#acui .warend .key span{display:flex;gap:7u;align-items:center}#acui .warend .o{width:13u;height:13u;border-radius:50%;background:var(--c);display:inline-block}
#acui .warend .st{display:grid;grid-template-columns:repeat(4,1fr);gap:10u;margin-bottom:18u}#acui .warend .st div{background:#f9e6d5;border-radius:18u;padding:10u 14u;font-size:14.500u;font-weight:500}#acui .warend .st .n{display:block;font-size:27u}#acui.stack .warend .st{grid-template-columns:1fr 1fr}
#acui .warhow li{font-size:16.500u;font-weight:500;line-height:1.45;margin:0 0 9u}#acui .warhow ul{padding:0 0 0 22u;margin:0 0 18u}
`);
const dot = (c) => `<i class="o" style="--c:${c < 0 ? '#e4d6cf' : COLONY[c].css}"></i>`, LAND = ['poor', 'poor', 'fair', 'good', 'rich'];
export const TITLE = (c) => COLONY[c].name;

export class Hud {
  constructor(game, war) {
    if (!document.getElementById('acwar')) { const s = document.createElement('style'); s.id = 'acwar'; s.textContent = CSS; document.head.append(s); }
    this.g = game; this.w = war; this.ui = game.ui; const R = (this.root = el('div', 'war')), tap = (f) => () => { f(); this.ui.sound('tap'); }; this.tagBox = el('div', 'tags'); this.tags = new Map(); this.vign = el('div', 'paused'); this.last = {}; this.slow = 0;
    const s = (this.season = el('div', 'card season', `<span class="dial"></span><span><span class="n">The long war</span><small></small></span>`)); this.sText = s.querySelector('small'); this.sIcon = s.firstChild;
    const c = (this.clock = el('div', 'card clock', '', { role: 'group', 'aria-label': 'Clock' })), add = (k, h, l, f) => { const b = btn(k, h, l, tap(f)); c.append(b); return b; }; add('m', icon('menu'), 'Menu', () => war.menu()); c.append(el('i')); this.bPause = add('p', icon('pause'), 'Pause', () => game.togglePause()); this.bSpeed = [1, 2, 4].map((v) => add('', `<span class="n">${v}x</span>`, `Speed ${v}`, () => game.setSpeed(v)));
    const st = (this.stores = el('div', 'card stores')); this.sN = [['food', 'Food in your larders. New ants and hungry mouths use it up.'], ['crown', 'Princesses ready to land. Tap a place you hold to land one.']].map(([k, t]) => { const b = btn('', icon(k) + '<span class="n">0</span>', '', () => this.ui.toast(t)); st.append(b); return b; });
    this.land = el('div', 'card land', '<div class="row"><span class="n"></span><span class="goal"></span></div><div class="parts"></div>'); this.lN = this.land.querySelector('.n'); this.lG = this.land.querySelector('.goal'); this.parts = COLONY.map((q) => { const i = el('i'); i.style.background = q.css; this.land.lastChild.append(i); return i; }); this.parts.push(this.land.lastChild.appendChild(el('i')));
    const A = (this.army = el('div', 'card army', `<h3><span></span><small></small></h3><div class="r"><i style="background:${COL.gather}"></i>Foragers<span class="n"></span></div><div class="r"><i style="background:${COL.guard}"></i>Guards<span class="n"></span></div>`)); this.aT = A.querySelector('h3 span'); this.aM = A.querySelector('h3 small'); [this.aF, this.aG] = A.querySelectorAll('.r .n'); const sh = el('div', 'sh'); this.aS = el('span'); sh.append(btn('round', '<span class="n">-</span>', 'Fewer guards', tap(() => war.share(-.05))), this.aS, btn('round', '<span class="n">+</span>', 'More guards', tap(() => war.share(.05)))); A.append(sh);
    const br = (this.brush = el('div', 'card brush', '<div class="bs" role="group" aria-label="Scent brush"></div><div class="sc"><span>Scent</span><div class="bar"><b class="f"></b><b class="pv"></b></div></div>')); this.brushes = BRUSH.map((q, i) => { const e = btn('', `<span style="--c:${q.color}">${icon(q.icon)}</span><em>${q.name}</em>`, q.name, tap(() => game.setBrush(i))); br.firstChild.append(e); return e; }); this.scF = br.querySelector('.f'); this.scP = br.querySelector('.pv');
    this.alert = el('div', 'card alert off', '', { role: 'status' }); this.alert.addEventListener('click', (e) => { if (!e.target.closest('button') && this.card && this.card.p !== undefined) { war.look(this.card.p); this.ui.sound('tap'); } });
    this.back = btn('pill back hide', `${icon('back')}Back to the map`, '', tap(() => war.leaveNest())); this.spot = el('div', 'card spot hide');
    R.append(this.vign, this.tagBox, s, c, st, this.land, A, br, this.back, this.spot, this.alert); this.ui.root.insertBefore(R, this.ui.toastBox); R.addEventListener('click', (e) => { if (e.detail > 0) document.activeElement?.blur?.(); });
  }
  dispose() { this.root.remove(); }
  empty() { cls(this.brush, 'empty', false); void this.brush.offsetWidth; cls(this.brush, 'empty', true); clearTimeout(this.eT); this.eT = setTimeout(() => cls(this.brush, 'empty', false), 900); this.ui.sound('bad'); this.ui.toast('Out of scent. It comes back by itself', 'bad'); }

  update(dt) {
    const { war, nest } = this.w, S = war.S, g = this.g, v = g.speed; this.stepCard(); this.stepTags(); this.stepSpot();
    const m = war.has('scent') ? 130 : 100, q = this.w.stroke; fill(this.scF, Math.max(0, S.scent - (q ? q.cost : 0)) / m); css(this.scF, '--c', BRUSH[g.brush].color); css(this.scP, 'display', 'none');
    this.brushes.forEach((b, i) => attr(b, 'aria-pressed', String(g.brush === i))); html(this.bPause, icon(v ? 'pause' : 'play')); attr(this.bPause, 'aria-pressed', String(v === 0)); this.bSpeed.forEach((b, i) => attr(b, 'aria-pressed', String(v === [1, 2, 4][i]))); cls(this.vign, 'on', v === 0 && !this.ui.screens.open);
    if ((this.slow -= dt) > 0) return; this.slow = .15; const L = war.land, t = Math.floor(S.t / 60), left = [1, 2, 3].filter((c) => S.alive[c]).length;
    html(this.sIcon, icon(S.ev.on && S.ev.k === 'rain' ? 'rain' : S.ev.told && !S.ev.on ? 'warn' : 'sun')); txt(this.sText, `${t < 1 ? 'Just begun' : t + ' min'}, ${this.w.levelName.toLowerCase()}`); css(this.ui.root, '--sw', `calc(var(--k)*${(this.season.offsetWidth / this.ui.k).toFixed(0)}px)`);
    if (nest) { const p = nest.p, N = S.nests[p]; if (N) { const mine = !N.c, n = [0, 1, 2, 3, 4].filter((r) => S.owner[room(p, r)] === 0).length; txt(this.lN, mine ? `Your anthill, ${PATCH[p % NP].n}` : `Inside the ${COLONY[N.c].tag.toLowerCase()} anthill`); txt(this.lG, mine ? (war.sieged(p) ? 'Cut off' : 'All well') : `${n} of ${NR} rooms yours`); this.bar(mine ? [NR - this.lostRooms(p), 0, 0, 0, this.lostRooms(p)] : [n, 0, 0, 0, NR - n]); } }
    else { txt(this.lN, `You hold ${L[0]} of ${NP}`); txt(this.lG, left === 1 ? 'One enemy colony left' : `${left} enemy colonies left`); this.bar([...L, NP - L.reduce((a, b) => a + b, 0)]); }
    const F = Math.floor(S.food[0]); txt(this.sN[0].lastChild, String(F)); cls(this.sN[0], 'low', F < 15); attr(this.sN[0], 'aria-label', `Food: ${F}`); txt(this.sN[1].lastChild, String(S.prin[0])); attr(this.sN[1], 'aria-label', `Princesses: ${S.prin[0]}`); cls(this.sN[1], 'glow', S.prin[0] > 0 && this.w.lesson?.id === 'princess');
    txt(this.aT, `${war.pop[0]} ants`); txt(this.aM, `room for ${war.most(0)}`); txt(this.aF, String(war.pop[0] - war.guards[0])); txt(this.aG, String(war.guards[0])); txt(this.aS, `${Math.round(S.share[0] * 100)}% guards`); cls(this.back, 'hide', !nest);
  }
  lostRooms(p) { let n = 0; for (let r = 0; r < NR; r++) if (this.w.war.S.owner[room(p, r)] !== 0) n++; return n; }
  bar(l) { this.parts.forEach((e, i) => css(e, 'flex-grow', String(l[i]))); }

  // ---------------------------------------------------------------- the card in the corner: a lesson, or the most pressing trouble
  stepCard() {
    const w = this.w, L = w.lesson, a = w.alarm(), c = a && (a.pri >= 80 || !L) ? a : L ? { ...L, key: 'L' + L.id } : null, A = this.alert; this.card = c; cls(A, 'off', !c); if (!c) { this.cardKey = ''; return; }
    if (this.cardKey !== c.key) {
      const fresh = !this.cardKey; this.cardKey = c.key; A.innerHTML = `${icon(c.icon)}<h3></h3><p></p>`; this.aH = A.children[1]; this.aP = A.children[2]; cls(A, 'lesson', c.of); cls(A, 'click', c.p !== undefined); cls(A, 'hot', c.pri >= 85);
      if (c.of) { A.insertAdjacentHTML('beforeend', `<div class="dots">${Array.from({ length: c.of }, (_, i) => `<i class="${i < c.n ? 'd' : i === c.n ? 'c' : ''}"></i>`).join('')}</div>`); const q = el('div', 'acts'); if (c.ok) q.append(btn('pill', c.ok, '', () => { this.ui.sound('tap'); w.nextLesson(); })); else q.append(btn('pill quiet', 'Skip', 'Skip this step', () => { this.ui.sound('tap'); w.nextLesson(); }), btn('pill quiet', 'No lessons', 'End the lessons', () => { this.ui.sound('close'); w.endLessons(); })); A.append(q); }
      if (!fresh && !this.ui.still) A.animate([{ transform: 'scale(.95)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' }); if (c.pri >= 45) this.ui.sound('alert');
    }
    txt(this.aH, c.title); txt(this.aP, c.text);
  }

  // ---------------------------------------------------------------- signs in the world
  put(k, x, y, h, o = {}) {
    let t = this.tags.get(k); if (!t) { t = el('div', 'tag sm on ' + (o.cls || '')); this.tagBox.append(t); this.tags.set(k, t); } t.seen = this.n; if (html(t, h)) t.w = 0; cls(t, 'hot', o.hot); if (!t.w) { t.w = t.offsetWidth; t.h = t.offsetHeight; if (o.fn) { const b = t.querySelector('button'); if (b) b.onclick = (e) => { e.stopPropagation(); this.ui.sound('tap'); o.fn(); }; } }
    css(t, 'transform', `translate(${(x - t.w / 2).toFixed(1)}px,${(y - t.h).toFixed(1)}px)`); css(t, 'z-index', o.hot ? '2' : '1'); return t;
  }
  crowd(p) { const w = this.w.war; let s = ''; for (let c = 0; c < 4; c++) { const n = w.here(p, c); if (n) s += `${dot(c)}<b>${n}</b>`; } return s; }
  stepTags() {
    this.n = (this.n || 0) + 1; const { war, nest, map, hover, stroke } = this.w, S = war.S, bar = (v, c) => `<span class="bar"><b style="transform:scaleX(${Math.round(v * 30) / 30});--c:${c}"></b></span>`;
    if (nest) {
      for (const h in S.nests) { const q = nest.hillTag(+h), c = S.nests[h].c; if (q?.ok && (q.y > 150 * this.ui.k || +h % NP === nest.p % NP)) this.put('n' + h, q.x, Math.max(q.y, 128 * this.ui.k), `${dot(c)}${c ? `${COLONY[c].tag} anthill` : `Your ${PATCH[h % NP].n} anthill`}`); }
      const p = nest.p, N = S.nests[p]; if (N) for (let r = 0; r < NR; r++) { const q = nest.tagAt(r); if (!q.ok) continue; const here = room(p, r), c = S.owner[here], n = war.here(here, 0), f = war.foes(here, 0) > 0, fight = n > 0 && f, cl = S.claim[here]; if (r === DOOR && !fight && !cl) continue; this.put('r' + r, q.x, q.y, `${dot(c)}${ROOMS[r].n}${n || (f && !N.c) ? this.crowd(here) : ''}${cl && !fight ? bar(cl.p, COLONY[cl.c].css) : ''}${r === QUEEN && N.hp < N.max ? bar(N.hp / N.max, COL.guard) : ''}`, { hot: fight }); }
      const u = nest.topAt; if (u.ok) this.put('up', u.x + 70 * this.ui.k, u.y, `Above ${this.crowd(p % NP) || 'nobody'}`, { hot: war.foes(p % NP, 0) > 0 && war.here(p % NP, 0) > 0 });
      for (const k in S.dig) { const d = S.dig[k]; if (isRoom(d.a) && hillOf(d.a) === p && !d.c) { const q = this.g.stage.project(1, 2, -9, 1); this.put('dig', q.x, q.y, `Digging${bar(d.p, COL.dig)}`); } }
    } else {
      for (const h in S.nests) { const c = S.nests[h].c, p = h % NP, two = war.hillsOn(p).length > 1, [x, y] = hillAt(+h), q = map.project(x, y - .5, 2.7); if (q.ok) this.put('h' + h, q.x, q.y, `${dot(c)}${two ? (c ? COLONY[c].tag : 'You') : c ? `${COLONY[c].tag} anthill` : +h === this.w.first ? 'Your anthill' : `Your ${PATCH[p].n} anthill`}`); }
      for (let p = 0; p < NP; p++) {
        const P = PATCH[p], cl = S.claim[p], mine = war.here(p, 0), W = S.wild[p]; let many = 0; for (let c = 0; c < 4; c++) if (war.here(p, c, 1) > 0 || war.here(p, c, 0) > 2) many++;
        const fight = many > 1, show = fight || hover === p || (stroke && stroke.list.includes(p)) || (cl && !cl.c) || (W && (W.hp < W.max || mine > 1)); if (!show) continue; const N = war.hillsOn(p).length, q = map.project(P.x, P.y + (N ? 2.6 : -.2), N ? .3 : 1.6); if (!q.ok) continue;
        this.put(p, q.x, q.y, `${P.n}${fight ? this.crowd(p) : ''}${W ? bar(W.hp / W.max, COL.purple) : ''}${cl && !fight ? bar(cl.p, COLONY[cl.c].css) : ''}`, { hot: fight && (mine > 0 || S.owner[p] === 0) });
      }
      for (const k in S.dig) { const d = S.dig[k]; if (isRoom(d.a) || d.c) continue; const e = EDGE[d.a].get(d.b), [x, y] = e.out[e.out.length - 1], q = map.project(x, y, 1.6); if (q.ok) this.put('d' + k, q.x, q.y, `Digging${bar(d.p, COL.dig)}`); }
    }
    for (const [k, t] of this.tags) if (t.seen !== this.n) { t.remove(); this.tags.delete(k); }
  }

  // ---------------------------------------------------------------- what is here? opened by a tap
  stepSpot() {
    const w = this.w, p = w.picked, E = this.spot; if (p < 0 || w.nest) { cls(E, 'hide', true); this.spotKey = ''; return; } const { war } = w, S = war.S, P = PATCH[p], L = war.hillsOn(p), own = war.hillOn(p, 0), foe = L.find((h) => S.nests[h].c) ?? -1, o = S.owner[p], W = S.wild[p], mine = o === 0, guards = war.here(p, 0, 1);
    let t = ''; if (W) t = 'A beetle lives here. Send eight guards or more to drive it off.'; else if (mine) { const n = war.need(p), b = Math.min(n, war.base(p, 0, 0)), home = war.homeward(p, 0); t = `${b} of ${n} foragers at work, ${guards} ${guards === 1 ? 'guard' : 'guards'}. The food is ${LAND[P.food]}.${home ? '' : ' It is cut off from your anthills, so nothing gets home.'}`; } else if (o >= 0) t = `Held by the ${COLONY[o].tag.toLowerCase()} colony, with ${war.here(p, o, 1) || 'no'} guard${war.here(p, o, 1) === 1 ? '' : 's'}. The food is ${LAND[P.food]}.`; else t = `Nobody holds this. The food is ${LAND[P.food]}. Two or three foragers are enough to claim it.`;
    if (foe >= 0 && mine) t = 'You hold the ground above their anthill. No food gets in, so the longer you stay the weaker they are.'; if (own >= 0 && foe >= 0) t = `Two anthills share this square, yours and a ${COLONY[S.nests[foe].c].tag.toLowerCase()} one. ${mine ? 'You are the stronger above ground, so theirs gets no food.' : 'They are the stronger above ground.'}`; if (own >= 0 && war.sieged(own)) t = 'Enemies hold the ground above. Nothing gets in, and after a while the ants inside will starve.';
    const acts = []; for (const h of L) { const c = S.nests[h].c, can = !c || war.here(p, 0) > 0 || mine; acts.push([c ? (can ? `Go into the ${COLONY[c].tag.toLowerCase()} anthill` : 'Get some ants here first') : 'Look inside yours', c && own >= 0 ? 'bad' : 'y', can, () => w.enterNest(h)]); } if (own < 0 && !W && S.prin[0] > 0 && (mine || foe >= 0 || o > 0)) { const ok = war.canSettle(0, p), full = L.length > 1; acts.push([ok ? (foe >= 0 ? 'Land a princess beside them' : 'Land a princess here') : full ? 'No room for a third anthill' : 'Your guards must hold the ground first', '', ok, () => w.settle(p)]); } if (Object.values(S.trails).some((q) => !q.c && (q.a === p || q.b === p) && !isRoom(q.b))) acts.push(['Wipe trails here', 'quiet', true, () => w.wipe(p)]);
    const key = p + '|' + acts.map((a) => a[0] + a[2]).join(); if (this.spotKey !== key) { this.spotKey = key; E.innerHTML = `<h3><span class="q"></span>${esc(P.n)}</h3><p></p>`; E.append(btn('round', icon('cross'), 'Close', () => { w.picked = -1; this.ui.sound('close'); })); for (const [a, c, ok, fn] of acts) { const b = btn('pill ' + (c === 'y' ? '' : c), a, '', () => { this.ui.sound('tap'); fn(); }); b.disabled = !ok; E.append(b); } this.spotP = E.querySelector('p'); this.spotO = E.querySelector('.q'); }
    html(this.spotO, dot(o)); txt(this.spotP, t); cls(E, 'hide', false); const q = w.map.project(P.x, P.y, 1), W2 = E.offsetWidth, H = E.offsetHeight, k = this.ui.k, right = q.x + 60 * k + W2 < innerWidth - 10; css(E, 'left', Math.round(Math.max(8, Math.min(innerWidth - W2 - 8, right ? q.x + 60 * k : q.x - 60 * k - W2))) + 'px'); css(E, 'top', Math.round(Math.max(this.land.getBoundingClientRect().bottom + 8, Math.min((innerWidth < 700 ? this.aT.closest('.card').getBoundingClientRect().top - 8 : innerHeight - 170 * k) - H, q.y - H / 2))) + 'px');
  }

  // ---------------------------------------------------------------- sheets
  how() {
    const X = this.ui.screens, [s, b] = X.sheet('How the war works', 'warhow'); b.append(el('ul', '', ['Your queen makes the scent you paint with. <b>Gather</b> leads foragers from place to place. A few of them alone on a place claim it. More land means more ants and more food.', 'Ants walk the exact line you draw. Draw it round danger, or lay it straight to the food. Hold Shift and drag to rub scent out.', 'Idle foragers scout by themselves and leave a faint trail that grows as others use it. Trails you paint always come first.', '<b>Guard</b> moves your fighters the same way. They drive off beetles and enemies.', '<b>Dig</b> opens a hole through a wall of the house, or a short cut to the queen inside an anthill.', '<b>Keep out</b> holds ants back from a place for a while, and those already there dig in and are harder to hurt.', 'Every square has room for two anthills, so colonies can live side by side. Whoever is stronger on the ground feeds, the other goes hungry.', 'To beat a colony, hold the ground round its anthill, go inside, and lead your guards down to the queen. Taking the larder and the nursery on the way pays.', 'Every fallen queen wins you a princess, and so does every sixtieth ant born. Land her on ground you hold, or beside an enemy anthill with four guards to cover her.', 'Drag with the right mouse button, or two fingers, to move the map. Hold Shift and drag to wipe trails.'].map((t) => `<li>${t}</li>`).join(''))); const q = X.big('check', 'Got it', () => X.pop(), 'y'); q.dataset.first = 1; b.append(q); X.push('warhow', s, { label: 'How the war works' });
  }
  menu() {
    const X = this.ui.screens, g = this.g, w = this.w, [s, b] = X.sheet('Paused'); this.ui.hold(); b.append(el('p', 'lead', `The long war, ${w.levelName.toLowerCase()}. You hold ${w.war.land[0]} of ${NP} places after ${Math.floor(w.war.S.t / 60)} minutes. The war is saved for you as you play.`)); const q = el('div', 'stackb'), t = el('div', 'two'), u = el('div', 'two'), go = X.big('play', 'Keep playing', () => X.pop(), 'y'); go.dataset.first = 1;
    t.append(X.big('book', 'How it works', () => this.how()), X.big('gear', 'Settings', () => X.settings())); u.append(X.big('guard', 'Start again', () => X.confirm('Start this war again?', 'All four colonies go back to where they began. The war you have now will be gone.', 'Start again', () => { X.clear(); g.startWar({ level: w.war.S.level }); })), X.big('back', 'Save and leave', () => { X.clear(); g.toTitle(); })); q.append(go, t, u); if (g.desktop) q.append(X.big('cross', 'Save and quit', () => g.quit())); b.append(q); X.push('pause', s, { label: 'Paused', done: () => this.ui.release() });
  }
  end(won) {
    const X = this.ui.screens, S = this.w.war.S, g = this.g, [s, b, t] = X.sheet(won ? 'The house and yard are yours' : 'Your last queen has fallen', 'warend'); t.lastChild.remove(); s.dataset.stay = 1; const H = S.hist, n = Math.max(2, H.length), W = 800, h = 170, lines = []; let base = new Array(n).fill(0);
    for (let c = 0; c < 4; c++) { const top = base.map((v, i) => v + (H[Math.min(i, H.length - 1)] || [0, 0, 0, 0])[c]), at = (v, i) => `${(i / (n - 1) * W).toFixed(1)} ${(h - v / NP * h).toFixed(1)}`; lines.push(`<path fill="${COLONY[c].css}" stroke="#fff6ec" stroke-width="1.500" d="M${top.map(at).join('L')}L${base.map(at).reverse().join('L')}Z"/>`); base = top; }
    b.append(el('p', 'lead', won ? 'Every anthill from the bedroom to the compost flies your flag. The ants are already asking who gets the picnic.' : 'She held out as long as she could. A few of your ants got away, and somewhere there is always another lawn.')); b.insertAdjacentHTML('beforeend', `<span class="lab">Land held over ${Math.max(1, Math.round(S.t / 60))} minutes</span><svg class="h" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" role="img" aria-label="Land held by each colony over the war">${lines.join('')}</svg><div class="key">${COLONY.map((q, c) => `<span>${dot(c)}${q.name}</span>`).join('')}</div><div class="st">${[[S.stats.queens, 'queens beaten'], [S.stats.beaten, 'enemies beaten'], [S.stats.lost, 'ants lost'], [S.stats.born, 'ants born']].map(([v, k]) => `<div><span class="n">${v}</span>${k}</div>`).join('')}</div>`);
    const q = el('div', 'two'), a = X.big('guard', 'Another war', () => { X.clear(); g.startWar({ level: S.level }); }, 'y'); a.dataset.first = 1; q.append(X.big('back', 'Back to the title', () => { X.clear(); g.toTitle(); }), a); b.append(q); X.push('warend', s, { root: 1, label: won ? 'You won' : 'You lost' });
  }
}
