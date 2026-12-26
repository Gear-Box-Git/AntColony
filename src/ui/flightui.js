// Words, cards and buttons for the ending. The pictures behind them are drawn by render/flight.js, which calls this.
import './flight.css';
import '@fontsource/bagel-fat-one/latin.css';
import '@fontsource/figtree/latin-500.css';
import '@fontsource/figtree/latin-600.css';
import '@fontsource/figtree/latin-700.css';
import { MAPS } from '../sim/maps.js';
import { LEVELS } from '../sim/sim.js';
import { SKILLS, DAYS } from '../sim/constants.js';
import { icon, ant } from './icons.js';
import { calm } from './dom.js';

export const PLACES = ['oak', 'lawn', 'greenhouse', 'house'];     // same order as they stand on the horizon
const TINT = { oak: '#35cdbb', lawn: '#8fdc63', greenhouse: '#ffcf1f', house: '#ff5d8f', stay: '#c3b2ff' };
const THE = { oak: 'the old oak', lawn: 'the back lawn', greenhouse: 'the greenhouse', house: 'the house' };
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const many = (n, a, b = a + 's') => `${n.toLocaleString('en')} ${n === 1 ? a : b}`, girls = (n) => many(n, 'princess', 'princesses');
const SEASON = ['Spring', 'Summer', 'Autumn'];

// ---------------------------------------------------------------- rules
export const WINTER_NEED = .35;                                    // food one sleeping ant uses up before spring
/** How many ants wake up. One in ten manages on nothing, the food decides the rest, and the queen's six closest always make it. */
export function countWinter(sim, lost) {
  const asleep = sim.workers, food = Math.floor(sim.food), need = WINTER_NEED * (sim.skills.thrift ? .8 : 1), warm = !sim.map.winter;
  if (lost) return { asleep: 0, food: 0, awake: 0, need, warm, eatShare: 0, left: 0 };
  const awake = warm ? asleep : Math.min(asleep, Math.max(6, Math.floor(asleep * .1 + food / need))), eaten = warm ? 0 : Math.min(food, Math.ceil(asleep * need));
  return { asleep, food, awake, need, warm, eatShare: food ? eaten / food : 0, left: food - eaten };
}
/** Three things the new queen can remember, the ones this colony did most of first. Skills the line already has are left out. */
export function offerSkills(sim) {
  const s = sim.stats, far = sim.year > 1 ? 'so far' : 'this year', w = (sim.stats.beaten || 0) + (sim.stats.sealed || 0);
  const all = [
    ['scent', s.painted / 100, `You painted ${many(s.painted, 'trail')} ${far}.`],
    ['feet', s.brought / 2500, `Your ants carried ${many(s.brought, 'load')} of food home.`],
    ['jaws', w / 11, w ? `Your guards won ${many(w, 'fight')} ${far}.` : 'For the next time somebody rude comes by.'],
    ['warm', s.born / 220, `${many(s.born, 'young ant')} grew up in your nurseries.`],
    ['claws', s.dug / 500, `Your diggers took ${many(s.dug, 'bite')} out of the soil.`],
    ['memory', s.painted / 100 * .72 + .22, `${many(s.painted, 'trail')} is a lot to keep in mind.`],
    ['thrift', .3 + Math.min(1.2, sim.food / 160), sim.food > 40 ? `You still had ${many(Math.floor(sim.food), 'bite')} in the larder.` : 'So the larder never runs this low again.'],
  ];
  return all.filter(([k]) => !sim.skills[k]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, , why]) => ({ k, ...SKILLS[k], why }));
}
/** A kind look back: one to five leaves, and the moments worth remembering. */
export function yearStory(sim, n, c, lost) {
  const s = sim.stats, share = c.asleep ? c.awake / c.asleep : 0;
  const leaves = Math.min(5, 1 + (lost ? 0 : 1) + (n >= 2 ? 1 : 0) + (n >= 6 ? 1 : 0) + (share >= .7 && !lost ? 1 : 0) + (s.born >= 250 && n < 6 ? 1 : 0));
  const title = ['', 'A brave little year', 'A steady year', 'A good year', 'A great year', 'A golden year'][leaves], m = [];
  if (n) m.push(['crown', n === 1 ? 'A princess flew from your nest.' : `${NUM[n]} princesses flew from your nest.`]);
  if (s.beaten >= 1) m.push(['shield', s.beaten === 1 ? 'You saw off somebody much bigger than you.' : `You saw off ${s.beaten} unwelcome visitors.`]);
  if (s.sealed) m.push(['shield', s.sealed === 1 ? 'You closed a rival tunnel before it could spread.' : `You closed ${s.sealed} rival tunnels.`]);
  if (!lost && !s.brood) m.push(['egg', 'Not one of the young was lost to the water.']);
  if (s.brought >= 1000) m.push(['food', 'So much food went home that the trails wore smooth.']);
  if (s.lost <= s.born * .05 && s.born > 20 && !lost) m.push(['star', 'Almost everybody who hatched stayed safe.']);
  if (s.dug >= 500) m.push(['dig', 'You dug a nest big enough to get lost in.']);
  if (m.length < 3) m.push(['star', `You looked after them for ${many(sim.day, 'day')}.`]); if (m.length < 3) m.push(['ant', 'They followed you, and nobody made them.']);
  return { leaves, title, moments: m.slice(0, 3), stats: [['egg', s.born, 'ants born'], ['food', s.brought, 'loads carried home'], ['dig', s.dug, 'bites of soil dug'], ['shield', s.beaten, 'fights won']] };
}
/** What went wrong, in plain words, with one thing to try. */
export function whyLost(sim) {
  const q = sim.queen, n = sim.nest, t = sim.threats || {}, foes = (t.foes || []).some((f) => f.zone === 1), gentler = sim.level === 'wild' ? 'normal' : sim.level === 'normal' ? 'gentle' : null;
  let why = 'The queen was hurt, and nobody could get to her in time.', tip = 'Keep a pink trail near her room, so the guards are never far away.';
  if (n && n.waterY > q.y - .5) { why = 'The rain came in, and the water reached the queen.'; tip = 'When clouds gather, plug the door. Rooms close to the surface stay dry the longest.'; if (sim.map.up) tip = 'When clouds gather, plug the door and keep the young up high.'; }
  else if (sim.food < 1) { why = 'The larder was empty for too long, and the queen went hungry.'; tip = 'Paint a yellow trail to the nearest food first thing every morning. A second larder keeps more for quiet days.'; }
  else if (foes) { why = 'Raiders from next door found their way to the queen.'; tip = 'Paint a pink trail to the gap as soon as you hear digging, and turn a few more ants into guards.'; }
  return { why, tip, gentler };
}

// ---------------------------------------------------------------- little pictures for the skills
const art = (bg, inner) => `<svg class="fl-art" viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="170" fill="${bg}"/>${inner}</svg>`;
const hill = (c, y = 128) => `<path d="M0 ${y}q80-22 160-8t160-6v60H0z" fill="${c}"/>`, dots = (pts, c, r = 7) => pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${r - i % 2 * 1.5}" fill="${c}"/>`).join('');
const ART = {
  scent: () => art('#5a3b8f', `<circle cx="252" cy="38" r="20" fill="#fff3c4"/>${hill('#35b083')}<path d="M-6 150C60 96 92 158 146 126s60-54 100-30 44 8 84-22" fill="none" stroke="#ffcf1f" stroke-width="30" stroke-linecap="round" opacity=".3"/><path d="M-6 150C60 96 92 158 146 126s60-54 100-30 44 8 84-22" fill="none" stroke="#ffcf1f" stroke-width="15" stroke-linecap="round"/><path d="M-6 147C60 93 92 155 146 123s60-54 100-30 44 8 84-22" fill="none" stroke="#fff3a0" stroke-width="4" stroke-linecap="round"/>${ant(96, 104, 1.150)}<g fill="#ffe98a"><path d="M196 58l4 9 9 4-9 4-4 9-4-9-9-4 9-4zM44 60l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/></g>`),
  feet: () => art('#ff9f5a', `<circle cx="66" cy="52" r="30" fill="#fff3c4"/>${hill('#39a45a', 126)}<g stroke="#fff6ec" stroke-width="7" stroke-linecap="round" opacity=".9"><path d="M28 84h62M14 104h58M40 124h42"/></g>${ant(178, 96, 1.6, { hat: 'leaf' })}<g fill="#fff6ec" opacity=".9"><circle cx="122" cy="134" r="8"/><circle cx="104" cy="138" r="6"/><circle cx="90" cy="134" r="4"/></g>`),
  jaws: () => art('#d8406a', `<g fill="#e9628a"><path d="M160 84L-10 20v44zM160 84L330 14v46zM160 84L60-10h54zM160 84L214-10h50zM160 84L-10 130v50zM160 84L330 126v54z"/></g><path d="M96 104c-34 6-42 40-14 56 22 12 52 4 62-14-26 6-44-6-34-26z" fill="#5c1020"/><path d="M224 104c34 6 42 40 14 56-22 12-52 4-62-14 26 6 44-6 34-26z" fill="#5c1020"/><circle cx="160" cy="86" r="54" fill="#d3222e"/><path d="M108 74c0-34 24-52 52-52s52 18 52 52c-34-10-70-10-104 0z" fill="#a8672a"/><path d="M118 58c28-9 56-9 84 0M128 42c22-6 42-6 64 0" stroke="#7a4517" stroke-width="5" fill="none"/><rect x="154" y="8" width="12" height="18" rx="6" fill="#7a4517"/><circle cx="138" cy="88" r="17" fill="#fff"/><circle cx="182" cy="88" r="17" fill="#fff"/><circle cx="141" cy="91" r="9" fill="#160a10"/><circle cx="179" cy="91" r="9" fill="#160a10"/><circle cx="144" cy="87" r="3" fill="#fff"/><circle cx="182" cy="87" r="3" fill="#fff"/><path d="M118 70l30 7M202 70l-30 7" stroke="#5c1020" stroke-width="7" stroke-linecap="round"/>`),
  warm: () => art('#7a2f4a', `<ellipse cx="160" cy="98" rx="150" ry="70" fill="#f08a4b"/><ellipse cx="160" cy="106" rx="112" ry="48" fill="#ffb35e"/><ellipse cx="160" cy="138" rx="96" ry="17" fill="#3f9a5a"/><g fill="#fff3dd"><ellipse cx="116" cy="118" rx="25" ry="17"/><ellipse cx="160" cy="112" rx="28" ry="20"/><ellipse cx="204" cy="118" rx="25" ry="17"/></g><g stroke="#3b1024" stroke-width="3" fill="none" stroke-linecap="round"><path d="M104 116q5 5 10 0M120 116q5 5 10 0M148 109q5 5 10 0M164 109q5 5 10 0M192 116q5 5 10 0M208 116q5 5 10 0"/></g><g fill="#ff9d8a" opacity=".8"><circle cx="100" cy="123" r="4"/><circle cx="133" cy="123" r="4"/><circle cx="144" cy="117" r="4"/><circle cx="178" cy="117" r="4"/><circle cx="189" cy="123" r="4"/><circle cx="221" cy="123" r="4"/></g><path d="M160 78c-18-13-22-20-18-28 4-7 14-6 18 2 4-8 14-9 18-2 4 8 0 15-18 28z" fill="#ff5d8f"/>${ant(66, 116, .800, { hat: 'daisy' })}`),
  claws: () => art('#a5303f', `<rect width="320" height="44" fill="#39a45a"/><path d="M0 44q80 10 160 0t160 0v26H0z" fill="#d9583a"/><path d="M-10 172V112c40-22 96-30 148-22 48 8 74 26 70 48-3 20-22 30-46 40z" fill="#f08a4b"/><path d="M-10 112c40-22 96-30 148-22 48 8 74 26 70 48" fill="none" stroke="#ffb27a" stroke-width="8" stroke-linecap="round"/>${ant(118, 136, 1.3, { hat: 'helmet' })}<g fill="#7a2f4a"><circle cx="228" cy="92" r="11"/><circle cx="252" cy="116" r="15"/><circle cx="238" cy="146" r="9"/><circle cx="274" cy="86" r="8"/><circle cx="284" cy="140" r="11"/></g><g stroke="#fff6ec" stroke-width="6" stroke-linecap="round"><path d="M208 92l14-18M222 124l22 0M212 152l16 12"/></g>`),
  memory: () => art('#2f6f9a', `${hill('#35b083', 118)}<path d="M36 146C80 96 118 160 168 128s52-60 112-56" fill="none" stroke="#ffcf1f" stroke-width="9" stroke-linecap="round" stroke-dasharray="1 19"/><path d="M276 70V26" stroke="#7a4517" stroke-width="6" stroke-linecap="round"/><path d="M279 27l30 9-30 13z" fill="#ff5d8f"/><path d="M58 20h88a18 18 0 0 1 18 18v20a18 18 0 0 1-18 18h-44l-22 18 3-18H58a18 18 0 0 1-18-18V38a18 18 0 0 1 18-18z" fill="#fff6ec"/><path d="M58 60c16-26 30 6 46-12s20-14 38-12" fill="none" stroke="#ffb21a" stroke-width="7" stroke-linecap="round"/><circle cx="58" cy="60" r="6" fill="#c9202c"/><path d="M142 26l4 7 8 1-6 6 1 8-7-4-7 4 1-8-6-6 8-1z" fill="#ff5d8f"/>${ant(74, 128, 1.1)}`),
  thrift: () => art('#ffcf4a', `<rect y="120" width="320" height="50" fill="#e8395c"/><g fill="#fff6ec"><rect x="20" y="120" width="40" height="50"/><rect x="100" y="120" width="40" height="50"/><rect x="180" y="120" width="40" height="50"/><rect x="260" y="120" width="40" height="50"/></g><ellipse cx="216" cy="122" rx="62" ry="15" fill="#c9b8ff"/><ellipse cx="216" cy="118" rx="62" ry="15" fill="#fff"/><ellipse cx="216" cy="118" rx="40" ry="8.5" fill="#e9e2ff"/><path d="M200 114c-4-14 6-24 18-22s20 14 14 23c-8 6-25 6-32-1z" fill="#d99a4e"/><circle cx="212" cy="104" r="3" fill="#7a4517"/><circle cx="222" cy="109" r="3" fill="#7a4517"/>${ant(104, 100, 1.350, { hat: 'leaf' })}<path d="M196 60c-6-6 6-10 0-18M218 56c-6-6 6-10 0-18M240 60c-6-6 6-10 0-18" stroke="#fff6ec" stroke-width="5" fill="none" stroke-linecap="round"/>`),
};
const LEAF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20C2 9 9 3 21 3c1 12-5 19-14 17 1-5 4-8 8-11-5 2-8 5-10 11z"/></svg>', ZZZ = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10h9L3.5 20H13M14 3h7l-6.5 8H22" fill="none" stroke="#7c66dc" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------------------------------------------------------------- the overlay
export class FlightUI {
  constructor(root, show) {
    this.show = show; this.el = document.createElement('div'); this.el.className = 'flt'; this.el.hidden = true; root.appendChild(this.el); this.pad = {}; this.rep = 0;
    this.onKey = (e) => this.key(e); this.live = false; this.tm = 0;
    this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') this.act(b.dataset.a, b.dataset.v, b); });
  }
  open() { clearTimeout(this.tm); this.el.hidden = false; this.el.classList.remove('bye'); if (!this.live) { this.live = true; addEventListener('keydown', this.onKey, true); } }
  close(fn) { this.live = false; removeEventListener('keydown', this.onKey, true); this.el.classList.add('bye'); this.tm = setTimeout(() => { this.el.hidden = true; this.el.innerHTML = ''; this.el.classList.remove('bye'); fn && fn(); }, calm() ? 0 : 450); }
  dispose() { clearTimeout(this.tm); removeEventListener('keydown', this.onKey, true); this.live = false; this.el.remove(); }
  resize(w, h) { const tall = w < h, k = tall ? Math.min(1.3, Math.max(.78, Math.min(w / 430, h / 860))) : Math.min(1.7, Math.max(.8, Math.min(w / 1600, h / 900), h > 640 ? .87 : 0)); this.el.style.setProperty('--k', k.toFixed(3)); this.el.classList.toggle('tall', tall); this.el.classList.toggle('low', !tall && h < 560); }
  put(stage, html, focus = '[data-main]') {
    this.el.dataset.stage = stage; this.el.innerHTML = html; const f = this.el.querySelector(focus); if (f) f.focus({ preventScroll: true });
  }
  top(s, lost, right) {
    return `<div class="fl-top"><div class="fl-card fl-mini">${icon('moon')}<div><b>${SEASON[s.season] || 'Autumn'}</b><small>Day ${s.day} of ${DAYS}. ${lost ? 'One last evening' : 'Last warm evening'}</small></div></div>${right || ''}</div>`;
  }
  // 1
  takeoff({ n, lost, sim }) {
    const t = lost ? (n ? ['The queen is gone', `But not her daughters. ${n === 1 ? 'One princess climbs' : `${NUM[n]} princesses climb`} out into the evening, and the story goes with ${n === 1 ? 'her' : 'them'}.`] : ['The nest has gone quiet', 'The queen is gone. The last of her ants come up to watch the sun go down.'])
      : n ? ['The last warm evening', `${n === 1 ? 'One princess climbs' : `${NUM[n]} princesses climb`} out to feel the wind. The whole nest comes up to wave.`] : ['The last warm evening', 'No princesses this year. They need mushrooms to grow, from day 38 on. The nest comes up to watch the sun go down all the same.'];
    this.put('takeoff', `${this.top(sim, lost)}<div class="fl-say fl-card"><div><h2>${t[0]}</h2><p>${t[1]}</p></div><button class="fl-btn ${n ? 'soft' : ''}" data-a="${n ? 'skip' : 'next'}" data-main>${n ? 'Skip' : 'Go on'}</button></div>`);
  }
  // 2
  choose({ n, sim, lost }) {
    this.n = n; this.put('choose', `<div class="fl-air"></div>${this.top(sim, lost, `<div class="fl-card fl-mini">${icon('crown')}<div><b>${girls(n)}</b><small class="fl-left" aria-live="polite"></small></div></div>`)}
      <div class="fl-low"><div class="fl-row">${PLACES.map((id, i) => `<div class="fl-card fl-place" data-id="${id}" style="--c:${TINT[id]}"><button class="fl-go" data-a="send" data-v="${id}" ${i ? '' : 'data-main'}><h3>${MAPS[id].short}</h3><p>${MAPS[id].land}</p></button><button class="fl-back" data-a="recall" data-v="${id}"><i>${'<svg viewBox="0 0 12 12"><path d="M2.5 6h7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'}</i><span>0</span></button></div>`).join('')}</div>
      <div class="fl-acts"><button class="fl-btn soft" data-a="evenly" ${n < 2 ? 'hidden' : ''}>Send them evenly</button><button class="fl-btn" data-a="next" aria-disabled="true">${n < 2 ? 'Let her fly' : 'Let them fly'}</button></div></div>`); this.lastDone = false;
    const air = this.el.querySelector('.fl-air'); let hot = null; const mark = (id) => { if (id !== hot) { hot = id; for (const c of this.el.querySelectorAll('.fl-place')) c.classList.toggle('hot', c.dataset.id === id); } };
    const under = (e) => { for (const c of this.el.querySelectorAll('.fl-place')) { const r = c.getBoundingClientRect(); if (e.clientX > r.left - 8 && e.clientX < r.right + 8 && e.clientY > r.top - 8 && e.clientY < r.bottom + 8) return c.dataset.id; } return null; };
    air.addEventListener('pointerdown', (e) => { const g = this.show.grab(e.clientX, e.clientY); air.setPointerCapture(e.pointerId); this.drag = g ? 1 : 0; air.classList.toggle('held', g); if (!g) { const id = this.show.over2(e.clientX, e.clientY); if (id) this.show.send(id); } });
    air.addEventListener('pointermove', (e) => { const id = this.drag ? this.show.drag(e.clientX, e.clientY) || under(e) : this.show.over2(e.clientX, e.clientY); mark(id); air.classList.toggle('can', !!id); });
    const up = (e) => { if (this.drag) this.show.drop(e.type === 'pointerup' ? this.show.over2(e.clientX, e.clientY) || under(e) : null); this.drag = 0; air.classList.remove('held'); mark(null); }; air.addEventListener('pointerup', up); air.addEventListener('pointercancel', up);
  }
  count(c, left, id) {
    if (this.el.dataset.stage !== 'choose') return;
    for (const p of this.el.querySelectorAll('.fl-place')) { const k = p.dataset.id, b = p.querySelector('.fl-back'), v = c[k]; b.querySelector('span').textContent = v; b.disabled = !v; b.setAttribute('aria-label', v ? `Call one back from ${THE[k]}. ${girls(v)} there` : `Nobody at ${THE[k]} yet`); p.querySelector('.fl-go').setAttribute('aria-label', `Send a princess to ${THE[k]}. ${MAPS[k].land} ${v} there now`); p.classList.toggle('some', !!v); if (k === id) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } }
    this.el.querySelector('.fl-left').textContent = left === this.n ? 'Choose where each one lands' : left ? `${left} still ${left === 1 ? 'needs' : 'need'} a place` : 'Everyone has a place';
    const nx = this.el.querySelector('[data-a=next]'); nx.setAttribute('aria-disabled', left ? 'true' : 'false'); this.el.querySelector('[data-a=evenly]').setAttribute('aria-disabled', left ? 'false' : 'true'); if (!left && !this.lastDone) nx.focus({ preventScroll: true }); this.lastDone = !left;
  }
  // 3
  home({ landings, stay, map }) {
    const ids = PLACES.filter((k) => landings[k]), one = (id, h, p, tag) => `<button class="fl-card fl-place fl-pick" role="radio" aria-checked="false" data-a="pick" data-v="${id}" style="--c:${TINT[id]}"><h3>${h}</h3><p>${p}</p><em>${tag}</em></button>`;
    this.put('home', `<div class="fl-head"><h1>Where does your story go next?</h1><p>${ids.length > 1 ? 'Follow one princess. She becomes the new queen.' : 'She becomes the new queen.'}${stay ? ' Or stay, and see another spring here.' : ''}</p></div><div class="fl-low"><div class="fl-row" role="radiogroup" aria-label="Next home">${ids.map((id) => one(id, MAPS[id].short, `${landings[id] === 1 ? 'One princess' : NUM[landings[id]] + ' princesses'} landed here. ${MAPS[id].land}`, `${Math.min(10, landings[id] * 2)} extra workers to start with`)).join('')}${stay ? one('stay', 'Stay here', `Same queen, same tunnels, another year ${map.id === 'oak' ? 'in' : map.id === 'lawn' ? 'under' : 'in'} ${THE[map.id]}.`, 'Year ' + ((this.show.sim.year || 1) + 1)) : ''}</div>
      <div class="fl-acts"><button class="fl-btn soft" data-a="back">Back</button><button class="fl-btn" data-a="next" aria-disabled="true">Choose a home</button></div></div>`, '.fl-pick');
  }
  // 4
  skills(list, home) {
    this.put('skill', `<div class="fl-dim"></div><div class="fl-mid"><div class="fl-head"><h1>What should the new queen remember?</h1><p>She takes one thing with her to ${THE[home]}, and her daughters will know it too.</p></div><div class="fl-skills" role="radiogroup" aria-label="Skill">${list.map((s, i) => `<button class="fl-card fl-skill" role="radio" aria-checked="false" data-a="learn" data-v="${s.k}" style="--i:${i}">${ART[s.k]()}<div><h3>${s.name}</h3><p>${s.text}</p><small>${s.why}</small></div></button>`).join('')}</div>
      <div class="fl-acts"><button class="fl-btn soft" data-a="back">Back</button><button class="fl-btn" data-a="next" aria-disabled="true">Choose one</button></div></div>`, '.fl-skill');
  }
  // 5
  winter({ map, count: c, young, next, bonus, skill, story, sim }) {
    this.c = c; this.shown = -1; const y = (sim.year || 1) + 1, title = young ? (map.winter ? 'A small new nest' : 'A warm new nest') : c.warm ? 'No winter in here' : 'Winter';
    const rule = young ? `The new queen seals herself in, ${map.id === 'lawn' ? 'under' : 'in'} ${THE[map.id]}, with ${bonus ? `${9 + bonus} workers` : 'nine workers'} to keep her company.` : c.warm ? 'Snow taps on the glass, but the greenhouse stays warm. Nobody needs to sleep.' : `Snow covers the door and everyone curls up. Each sleeper needs about ${c.need < .3 ? 'a quarter' : 'a third'} of a bite to last until spring.`;
    const boxes = young ? '' : c.warm ? `<div class="fl-count one"><div>${icon('ant')}<b>${c.awake}</b><small>wide awake</small></div></div>` : `<div class="fl-count"><div>${icon('food')}<b data-n="food">${c.food}</b><small>food left</small></div><div>${ZZZ}<b data-n="sleep">${c.asleep}</b><small>asleep</small></div><div class="on">${icon('sun')}<b data-n="wake">0</b><small>wake in spring</small></div></div>`;
    const some = c.asleep - c.awake, after = young || c.warm ? '' : some <= 0 ? 'There was enough for everyone. Not one bed is empty in spring.' : c.food / c.need > c.asleep * .5 ? `${many(c.awake, 'ant')} wake up. ${some} did not see the spring, and are missed.` : `It was a thin winter. ${many(c.awake, 'ant')} wake up, and the first warm day is a good one.`;
    const go = next ? `<div class="fl-next">${icon('crown')}<p>Your new queen is on her way to ${THE[next.id]}${bonus ? ` with ${bonus} extra workers` : ''}${skill ? `. She remembers <strong>${SKILLS[skill].name.toLowerCase()}</strong>` : ''}.</p></div>` : '';
    this.put('winter', `<section class="fl-card fl-panel"><header><h1>${title}</h1><p>${rule}</p></header>${boxes}<div class="fl-rest"><p class="fl-after">${after}</p><div class="fl-year"><div class="fl-rate" role="img" aria-label="${story.leaves} of 5 leaves">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= story.leaves ? 'on' : ''}" style="--i:${i}">${LEAF}</i>`).join('')}</div><h2>${story.title}</h2>
      <ul class="fl-stats">${story.stats.map(([i, v, l]) => `<li>${icon(i)}<b>${(v || 0).toLocaleString('en')}</b><small>${l}</small></li>`).join('')}</ul><ul class="fl-best">${story.moments.map(([i, t]) => `<li>${icon(i)}<span>${t}</span></li>`).join('')}</ul></div>${go}</div><button class="fl-btn big" data-a="next" data-main>${next ? `Begin in ${THE[next.id]}` : `Begin year ${y}`}</button></section>`);
    this.done = false;
  }
  /** Called every frame in winter: k 0..1 is how much of the counting is done. */
  tick(k, end) {
    if (this.el.dataset.stage !== 'winter') return; const c = this.c, q = Math.round(k * 200); if (q !== this.shown) { this.shown = q; const set = (n, v) => { const e = this.el.querySelector(`[data-n=${n}]`); if (e) e.textContent = Math.round(v); }; set('food', c.food + (c.left - c.food) * k); set('sleep', c.asleep * (1 - k)); set('wake', c.awake * k); }
    if (end && !this.done) { this.done = true; this.el.querySelector('.fl-panel').classList.add('done'); this.show.sound('good'); }
  }
  // a lost year with nobody to fly
  sorry({ why, tip, gentler, sim, map }) {
    this.put('sorry', `<section class="fl-card fl-sorry"><h1>This nest went quiet</h1><p>${why}</p><div class="fl-tip">${icon('leaf')}<p><strong>Next time:</strong> ${tip}</p></div><p class="fl-soft">You kept them going for ${many(sim.day, 'day')}, and ${many(sim.stats.born, 'ant')} hatched because of you. Every garden has room for another try.</p>
      <div class="fl-acts"><button class="fl-btn" data-a="retry" data-v="${sim.level}" data-main>Try ${THE[map.id]} again</button>${gentler ? `<button class="fl-btn soft" data-a="retry" data-v="${gentler}">Try it on ${LEVELS[gentler].name}</button>` : ''}</div>${gentler ? `<small>${LEVELS[gentler].name}: ${LEVELS[gentler].text}</small>` : ''}</section>`);
  }
  act(a, v, b) {
    const s = this.show; if (a === 'send') s.send(v); else if (a === 'recall') s.recall(v); else if (a === 'evenly') s.evenly(); else if (a === 'retry') s.retry(v); else if (a === 'skip') s.skip(); else if (a === 'back') { s.sound('tap'); s.back(); }
    else if (a === 'next') { if (s.stage === 'winter' && !this.done) return s.skip(); s.sound('tap'); s.next(); }
    else if (a === 'pick' || a === 'learn') {
      s[a](v); for (const o of this.el.querySelectorAll('[role=radio]')) o.setAttribute('aria-checked', o === b ? 'true' : 'false'); const n = this.el.querySelector('[data-a=next]'); n.setAttribute('aria-disabled', 'false');
      n.textContent = a === 'learn' ? 'Remember this' : v === 'stay' ? 'Stay for another year' : `Move to ${THE[v]}`;
    }
  }
  // ---- keys and gamepad ----
  key(e) {
    if (!this.live || e.ctrlKey || e.metaKey || e.altKey) return; const s = this.show, k = e.key, dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k]; let used = true;
    if (dir) this.nav(...dir); else if (k === 'Escape' || k === 'Backspace') s.back();
    else if (s.stage === 'choose' && /^Digit[1-4]$/.test(e.code)) { if (!e.repeat) e.shiftKey ? s.recall(PLACES[e.code[5] - 1]) : s.send(PLACES[e.code[5] - 1]); } else if (s.stage === 'choose' && k.toLowerCase() === 'e') s.evenly();
    else if (k === 'Enter' || k === ' ') { if (e.repeat) { e.preventDefault(); e.stopPropagation(); return; } const f = document.activeElement; if (!this.el.contains(f)) this.main()?.click(); else { e.stopPropagation(); return; } } else used = k !== 'Tab' && !/^F\d+$/.test(k) ? null : false;
    if (used) { e.preventDefault(); this.el.classList.add('keys'); } if (used !== false) e.stopPropagation();
  }
  main() { return this.el.querySelector('[data-a=next]:not([aria-disabled=true]),[data-main]'); }
  /** Move the focus to the nearest button in a direction. */
  nav(dx, dy) {
    const all = [...this.el.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent), f = document.activeElement; if (!this.el.contains(f) || f === this.el) return all[0]?.focus({ preventScroll: true });
    const r = f.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; let best = null, bs = 1e9;
    for (const b of all) { if (b === f) continue; const q = b.getBoundingClientRect(), X = q.left + q.width / 2 - x, Y = q.top + q.height / 2 - y, along = X * dx + Y * dy, off = Math.abs(X * dy) + Math.abs(Y * dx); if (along < 4) continue; const s = along + off * 2.2; if (s < bs) { bs = s; best = b; } }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); this.show.sound('hover'); }
  }
  /** Gamepad. Does nothing if the game's own input says it already moves the focus (game.input.padUi). */
  poll(dt) {
    if (!this.live || !navigator.getGamepads || this.show.game.input?.padUi) return; const g = [...navigator.getGamepads()].find((p) => p && p.connected); if (!g) return;
    const b = (i) => !!g.buttons[i]?.pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0, dx = b(14) || ax < -.55 ? -1 : b(15) || ax > .55 ? 1 : 0, dy = b(12) || ay < -.55 ? -1 : b(13) || ay > .55 ? 1 : 0, now = { a: b(0), b: b(1), y: b(3), s: b(9) }, was = this.pad; this.rep -= dt;
    if (dx || dy) { if (!was.d || this.rep <= 0) { this.nav(dx, dx ? 0 : dy); this.rep = was.d ? .16 : .4; this.el.classList.add('keys'); } }
    // a button still held from the game before this opened does not count as a press
    if (was.a === false && now.a) { const f = document.activeElement; (this.el.contains(f) && f.tagName === 'BUTTON' ? f : this.main())?.click(); } if (was.b === false && now.b) this.show.back(); if (was.y === false && now.y && this.show.stage === 'choose') this.show.evenly(); if (was.s === false && now.s) this.main()?.click();
    this.pad = { ...now, d: !!(dx || dy) };
  }
}
