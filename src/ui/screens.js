// Full screens: title, garden choice, pause menu, settings, how to play and small questions.
import { el, btn, esc } from './dom.js';
import { icon } from './icons.js';
import { GARDEN, PAGES } from './art.js';
import { MAPS, MAP_ORDER } from '../sim/maps.js';
import { LEVELS } from '../sim/sim.js';
import { SKILLS, DAYS } from '../sim/constants.js';
import { LEVELS as WARS } from '../war/levels.js';

const SKI = { scent: 'arrow', feet: 'next', jaws: 'guard', warm: 'egg', claws: 'dig', memory: 'clock', thrift: 'food' };

export class Screens {
  constructor(ui) { this.ui = ui; this.root = el('div'); this.stack = []; }
  get top() { return this.stack[this.stack.length - 1] || null; }
  get open() { return this.stack.length > 0; }
  push(name, node, o = {}) {
    if (this.top) this.top.node.style.display = 'none'; const back = document.activeElement;
    this.stack.push({ name, node, back, ...o }); this.root.append(node); node.setAttribute('role', 'dialog'); node.setAttribute('aria-label', o.label || name);
    if (name !== 'title') this.ui.sound('open'); this.ui.closePop(); requestAnimationFrame(() => { const f = node.querySelector('[data-first]') || node.querySelector('button'); f && f.focus({ preventScroll: true }); });
    return node;
  }
  pop(quiet) {
    const s = this.stack.pop(); if (!s) return; s.node.remove(); s.done && s.done(); if (this.top) this.top.node.style.display = ''; if (!quiet) this.ui.sound('close');
    if (s.back && s.back.isConnected) s.back.focus({ preventScroll: true }); else if (document.activeElement && !this.top) document.activeElement.blur?.(); this.ui.closed && this.ui.closed();
  }
  clear() { while (this.stack.length) this.pop(true); }
  sheet(title, cls = '') {
    const s = el('div', 'scr dim'), b = el('div', 'sheet ' + cls), t = el('div', 'top', `<h2>${title}</h2>`); t.append(btn('round', icon('cross'), 'Close', () => this.pop()));
    b.append(t); s.append(b); s.addEventListener('pointerdown', (e) => { if (e.target === s && !s.dataset.stay) this.pop(); }); return [s, b, t];
  }
  big(ic, text, fn, c = '', small = '') { const b = btn('big ' + c, `${icon(ic)}<span>${text}</span>${small ? `<small>${small}</small>` : ''}`, '', () => { this.ui.sound('tap'); fn(); }); return b; }

  title() {
    this.clear(); const g = this.ui.game, s = el('div', 'scr title'), sv = g.hasSave && g.hasSave();
    s.append(el('h1', '', '<span>Ant</span><span>Colony</span>'), el('p', 'tl', 'Paint the trail. Let the ants decide.')); const b = el('div', 'stackb'); s.append(b);
    if (sv) b.append(this.big('play', 'Continue', () => g.continueGame(), 'y', `Day ${sv.day}, ${sv.ants} ants`));
    b.append(this.big('leaf', 'New colony', () => this.gardens(), sv ? '' : 'y'), this.big('guard', 'The long war', () => this.wars(), '', g.hasWar && g.hasWar() ? 'In progress' : 'New'), this.big('book', 'How to play', () => this.how()), this.big('gear', 'Settings', () => this.settings()));
    if (g.desktop) b.append(this.big('back', 'Quit', () => g.quit()));
    b.firstChild.dataset.first = 1; s.append(el('p', 'cr', 'Every picture, model and sound here is made in code. Built with three.js. Lettering: Bagel Fat One and Figtree, both under the SIL Open Font Licence.'));
    this.push('title', s, { root: 1, label: 'Ant Colony' });
  }

  gardens() {
    const g = this.ui.game, P = g.profile || {}, open = P.unlocked && P.unlocked.length ? P.unlocked : ['lawn'], have = P.skills || []; let map = this.pickMap && open.includes(this.pickMap) ? this.pickMap : open[open.length - 1], level = this.level || (P.tutorialDone ? 'normal' : 'gentle');
    const [s, b] = this.sheet('Choose a garden', 'gardens'), G = el('div', 'gs', '', { role: 'radiogroup', 'aria-label': 'Garden' }); b.append(G);
    const on = new Set(have), cards = MAP_ORDER.map((id, i) => {
      const m = MAPS[id], ok = open.includes(id), prev = i && MAPS[MAP_ORDER[i - 1]], best = P.best && P.best[id], q = best && (typeof best === 'object' ? best.queens ?? best.princesses ?? best.score : best);
      const st = ok ? (q ? `${icon('crown')}Best year: ${q} new ${q === 1 ? 'queen' : 'queens'}` : `${icon('leaf')}Not finished yet`) : `Finish a year ${prev.id === 'oak' ? 'in' : prev.id === 'lawn' ? 'on' : 'in'} ${prev.name.toLowerCase()} to open this one.`;
      const c = btn('gc' + (ok ? '' : ' lock'), `${GARDEN[id]}${ok ? '' : `<span class="lk">${icon('lock')}</span>`}<div class="t"><h3>${m.name}</h3><p>${m.blurb}</p><div class="st">${st}</div></div>`, '', () => { if (!ok) { this.ui.sound('bad'); c.animate?.([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 160); return; } map = id; this.ui.sound('tap'); mark(); });
      c.setAttribute('role', 'radio'); if (!ok) c.setAttribute('aria-disabled', 'true'); G.append(c); return [id, c];
    });
    const o = el('div', 'opt'); b.append(o);
    const A = el('div', '', '<span class="lab">How hard should it be?</span>'), hint = el('p', 'hint'); A.append(this.seg('Difficulty', Object.entries(LEVELS).map(([k, v]) => [k, v.name]), () => level, (v) => { level = v; hint.textContent = LEVELS[v].text; }), hint); hint.textContent = LEVELS[level].text;
    const B = el('div', '', `<span class="lab">${have.length ? 'Skills passed down' : 'Skills passed down: none yet'}</span>`), k = el('div', 'sk'), kh = el('p', 'hint', have.length ? 'Tap a skill to leave it at home.' : 'When your princesses fly at the end of a year, new queens bring back a skill for the next colony.'); B.append(k, kh);
    for (const id of have) if (SKILLS[id]) { const c = btn('', icon(SKI[id] || 'star') + SKILLS[id].name, '', () => { on.has(id) ? on.delete(id) : on.add(id); c.setAttribute('aria-pressed', on.has(id)); kh.textContent = SKILLS[id].text; this.ui.sound('tap'); }); c.setAttribute('aria-pressed', 'true'); c.title = SKILLS[id].text; k.append(c); }
    let teach = !P.tutorialDone; const D = el('div'), tl = el('div', '', '<span class="lab">Show me how to play</span>'), sw = this.toggle('Show me how to play', () => teach, (v) => (teach = v)); tl.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px'; tl.append(sw);
    const go = this.big('play', 'Start the year', () => { this.pickMap = map; this.level = level; const f = () => { this.clear(); this.ui.tut.arm = map === 'lawn' && teach; g.startGame({ map, level, skills: [...on], tutorial: map === 'lawn' && teach }); }; const sv = g.hasSave && g.hasSave(); sv ? this.confirm('Start a new colony?', `Your colony on day ${sv.day} with ${sv.ants} ants will be replaced.`, 'Start fresh', f) : f(); }, 'y'); go.dataset.first = 1; D.append(tl, go); go.style.marginTop = 'calc(var(--k)*10px)'; o.append(A, B, D);
    const mark = () => { for (const [id, c] of cards) c.setAttribute('aria-checked', String(id === map)); tl.style.visibility = map === 'lawn' ? '' : 'hidden'; }; mark(); this.push('gardens', s, { label: 'Choose a garden' });
  }

  /** The late game: four colonies, one house and yard. Meant for after the first flight, but nobody is kept out. */
  wars() {
    const g = this.ui.game, P = g.profile || {}, sv = g.hasWar(), early = !(P.years > 0) && !((P.unlocked || []).length > 1), won = P.wars || {}, [s, b] = this.sheet('The long war', 'warsheet'); let level = this.warLevel || (early ? 'gentle' : 'normal');
    b.append(el('p', 'lead', 'Your daughters have settled the back lawn. Blue ants hold the kitchen, violet the greenhouse, green the old oak. Take ground with your trails, go down into their anthills, and beat all three queens.'));
    if (early) b.append(el('p', 'note', `${icon('leaf')}<span>This is the late game. It is easier once you have played a year in the garden, and skills your princesses bring back count here too.</span>`));
    const A = el('div', '', '<span class="lab">How hard should it be?</span>'), hint = el('p', 'hint'), tell = () => { hint.textContent = WARS[level].text + (won[level] ? ` Won ${won[level] === 1 ? 'once' : won[level] + ' times'}.` : ''); }; A.append(this.seg('Difficulty', Object.entries(WARS).map(([k, v]) => [k, v.name]), () => level, (v) => { level = v; tell(); }), hint); tell();
    const go = (o) => { this.warLevel = level; g.startWar(o); }, fresh = this.big('guard', sv ? 'Start a new war' : 'Start the war', () => (sv ? this.confirm('Start a new war?', `The war you are in, with ${sv.land} places held after ${sv.min} minutes, will be replaced.`, 'Start fresh', () => go({ level })) : go({ level })), sv ? '' : 'y'), q = el('div', 'stackb');
    if (sv) { const c = this.big('play', 'Continue', () => go({ resume: true }), 'y', `${sv.land} places, ${sv.min} min`); c.dataset.first = 1; q.append(c); } else fresh.dataset.first = 1; q.append(fresh); b.append(A, q); this.push('wars', s, { label: 'The long war' });
  }

  pause() {
    const g = this.ui.game, [s, b] = this.sheet('Paused'), S = g.sim; this.ui.hold();
    b.append(el('p', 'lead', `${esc(MAPS[S.map.id].name)}, day ${S.day} of ${DAYS}. ${S.workers} ants${S.princesses ? ` and ${S.princesses} ${S.princesses === 1 ? 'princess' : 'princesses'}` : ''}. Your colony is saved for you as you play.`));
    const q = el('div', 'stackb'), t = el('div', 'two'), u = el('div', 'two'); const go = this.big('play', 'Keep playing', () => this.pop(), 'y'); go.dataset.first = 1;
    t.append(this.big('book', 'How to play', () => this.how()), this.big('gear', 'Settings', () => this.settings()));
    u.append(this.big('leaf', 'Start again', () => this.confirm('Start this year again?', 'This garden goes back to day one. The colony you have now will be gone.', 'Start again', () => { this.clear(); g.retry(); })), this.big('back', 'Save and leave', () => { g.saveNow && g.saveNow(); this.clear(); g.toTitle(); }));
    q.append(go, t, u); if (g.desktop) q.append(this.big('cross', 'Save and quit', () => { g.saveNow && g.saveNow(); g.quit(); })); b.append(q); this.push('pause', s, { label: 'Paused', done: () => this.ui.release() });
  }

  confirm(title, text, yes, fn, bad = 'r') {
    const [s, b, t] = this.sheet(title); t.lastChild.remove(); b.append(el('p', 'lead', esc(text))); const q = el('div', 'two'), n = this.big('back', 'Go back', () => this.pop()); n.dataset.first = 1;
    q.append(n, this.big('check', yes, () => { this.pop(true); fn(); }, bad)); b.append(q); this.push('confirm', s, { label: title });
  }

  how() {
    const [s, b] = this.sheet('How to play', 'how'); let i = 0; const a = el('div'), h = el('h3'), x = el('p', 'tx'), n = el('div', 'nav'), d = el('div', 'dd', PAGES.map(() => '<i></i>').join(''));
    const show = (v) => { i = Math.max(0, Math.min(PAGES.length - 1, v)); a.innerHTML = PAGES[i][2]; h.textContent = PAGES[i][0]; x.innerHTML = PAGES[i][1]; [...d.children].forEach((q, k) => (q.className = k === i ? 'c' : '')); p.style.visibility = i ? '' : 'hidden'; m.innerHTML = i === PAGES.length - 1 ? icon('check') + 'Got it' : 'Next' + icon('next'); };
    const p = btn('pill quiet', icon('back') + 'Back', '', () => { this.ui.sound('tap'); show(i - 1); }), m = btn('pill', '', '', () => { if (i === PAGES.length - 1) this.pop(); else { this.ui.sound('tap'); show(i + 1); } }); m.dataset.first = 1; h.setAttribute('aria-live', 'polite');
    n.append(p, d, m); b.append(a, h, x, n); show(0); this.push('how', s, { label: 'How to play', arrows: (dx) => show(i + dx) });
  }

  seg(label, opts, get, set) {
    const e = el('div', 'seg', '', { role: 'radiogroup', 'aria-label': label }), B = opts.map(([v, t]) => { const b = btn('', t, '', () => { set(v); mark(); this.ui.sound('tap'); }); b.setAttribute('role', 'radio'); e.append(b); return [v, b]; }); const mark = () => { for (const [v, b] of B) b.setAttribute('aria-checked', String(get() === v)); }; mark(); return e;
  }
  toggle(label, get, set) { const b = btn('sw', '', label, () => { set(!get()); b.setAttribute('aria-checked', String(!!get())); this.ui.sound('tap'); }); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!get())); return b; }
  slide(label, get, set, end) { const i = el('input', '', '', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': label }); i.value = Math.round(get() * 100); const p = () => i.style.setProperty('--p', `calc(${i.value}% + ${(50 - i.value) * .3}px)`); p(); i.addEventListener('input', () => { set(i.value / 100); p(); }); i.addEventListener('change', () => end && end()); return i; }
  settings() {
    const g = this.ui.game, S = g.settings, [s, b] = this.sheet('Settings'), t = el('div', 'set'); b.append(t); const save = () => { g.saveSettings && g.saveSettings(); this.ui.layout(); };
    const tg = el('div', 'tg'), row = (n, h, c, to = t) => { const r = el('div', to === tg ? 'r h' : 'r', `<span>${n}${h ? `<small>${h}</small>` : ''}</span>`); r.append(c); to.append(r); }, sw = (n, h, k) => row(n, h, this.toggle(n, () => S[k] !== false, (v) => { S[k] = v; save(); }), tg);
    row('Music', '', this.slide('Music', () => S.music ?? .6, (v) => { S.music = v; save(); })); row('Effects', '', this.slide('Effects', () => S.effects ?? .8, (v) => { S.effects = v; save(); }, () => this.ui.sound('good')));
    row('Picture quality', 'Auto keeps the game smooth on your machine.', this.seg('Picture quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], () => S.quality || 'auto', (v) => { S.quality = v; save(); }));
    row('Interface size', '', this.seg('Interface size', [[.85, 'Small'], [1, 'Normal'], [1.15, 'Large'], [1.3, 'Huge']], () => S.uiScale || 1, (v) => { S.uiScale = v; save(); }));
    row('Brush smoothing', 'Steadies a shaky hand.', this.slide('Brush smoothing', () => S.smooth ?? .5, (v) => { S.smooth = v; save(); }));
    t.append(tg); sw('Pause for trouble', 'Stops the clock when it gets serious.', 'autoPause'); sw('Hints', 'Tips and first-time cards.', 'hints'); sw('Screen shake', '', 'shake'); sw('Lightning flashes', '', 'flashes');
    if (g.toggleFullscreen) row('Full screen', '', this.toggle('Full screen', () => this.full ?? !!document.fullscreenElement, (v) => { this.full = v; g.toggleFullscreen(); }), tg);
    this.full = undefined; const r = btn('pill quiet', 'Reset everything', '', () => this.confirm('Reset everything?', 'This forgets your colony, the gardens you opened and the skills you passed down.', 'Reset', () => { g.resetProgress ? g.resetProgress() : Object.assign(g.profile, { unlocked: ['lawn'], skills: [], best: {}, seen: {}, tutorialDone: false, years: 0 }); save(); if (g.state !== 'title') g.toTitle(); else this.title(); })); r.style.justifySelf = 'start'; row('Start over', '', r, tg);
    this.push('settings', s, { label: 'Settings' });
  }
}
