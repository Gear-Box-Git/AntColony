// What each thing sounds like. g = loudness from distance 0..1, p = pan. Common events are gated hard; rare ones speak clearly.
// Anything with a pitch follows the current harmony, so the colony's bustle never argues with the music.
import { near } from './theory.js';
const S = (name, gap, v, o = {}) => (k, e, g, p) => { if (g > .02 && k.gate(o.id || name, gap)) k.play(name, { v: v * g * k.crowd, pan: p, prio: 1, ...o }); };
const all = (...f) => (k, e, g, p) => { for (const x of f) x(k, e, g, p); };
const once = (id, gap, f) => (k, e, g, p) => { if (k.gate(id, gap)) f(k, e, g, p); };
const loud = (g) => .45 + g * .55;       // important things stay audible when far away
export const EVENTS = {
  pick: S('tick', .09, .10, { prio: 0 }),
  store(k, e, g, p) { k.hauls = Math.min(12, k.hauls + 1); k.haulKind = e.k; k.haulG = .55 + .45 * g; k.haulP = p; },
  dig: S('scrape', .085, .2, { prio: 0 }), dump: S('patter', .22, .16, { prio: 0 }), fed: S('drip', .35, .07, { prio: 0, rate: .8 }),
  hat: once('hat', .1, (k, e, g, p) => { k.play('boing', { v: .13 * g, pan: p, prio: 1, rate: 1.15 }); k.play('pop', { v: .16 * g, pan: p, prio: 1, when: .05 }); }),
  hatch: (k, e, g, p) => { if (e.royal) { if (k.gate('royal', .4)) k.jingle([[0, 0], [.5, 1], [1, 2], [1.5, 3], [2.5, 4], [3, 6, 1.1]], { inst: 'celesta', v: .4, at: 72, pan: p * .4 }); } else if (k.gate('hatch', .13)) { k.play('pop', { v: .24 * g * k.crowd, pan: p, prio: 1 }); const c = k.chordNow(), m = near(c.root, 79); k.tone('kalimba', m, { v: .13 * g, pan: p, when: .06, prio: 1, send: .4 }); k.tone('kalimba', near(c.pcs[2], m + 6), { v: .13 * g, pan: p, when: .14, prio: 1, send: .4 }); } },
  death: S('poof', .16, .3, { prio: 1 }), brooddeath: S('poof', .3, .34, { rate: 1.35, id: 'brood' }),
  flip: S('tumble', .16, .2), chomp: all(S('crunch', .14, .5, { prio: 2 }), S('growl', .8, .15)), clash: S('clash', .06, .24), foedown: all(S('chitter', .12, .16), S('poof', .16, .2, { id: 'foe' })),
  breach: once('breach', .8, (k, e, g, p) => { k.duck(.55, 1.6); k.play('crumble', { v: .7 * loud(g), pan: p, prio: 3 }); k.play('gong', { v: .4, prio: 3, when: .12 }); k.play('chitter', { v: .22 * loud(g), pan: p, prio: 2, when: .5 }); }),
  wave: once('wave', 1, (k, e, g, p) => { k.play('chitter', { v: .24 * loud(g), pan: p, prio: 2 }); k.play('chitter', { v: .2 * loud(g), pan: p, prio: 2, when: .2, rate: .9 }); k.play('tom', { v: .5, prio: 2 }); }),
  sealed: once('sealed', .5, (k, e, g, p) => { k.play('crumble', { v: .35 * loud(g), pan: p, prio: 2, rate: 1.4, dur: .5 }); k.play('thud', { v: .5 * loud(g), pan: p, prio: 2, when: .25 }); k.jingle([[1, 0], [2, 2], [2.5, 3]], { inst: 'marimba', v: .42, at: 67 }); }),
  plug: once('plug', .2, (k, e, g) => k.play('tap', { v: .3, prio: 2, rate: e.want ? .8 : 1.1 })), plugged: S('thud', .5, .7, { prio: 2 }), unplugged: all(S('pop', .5, .4, { prio: 2, rate: .7 }), S('patter', .5, .2)),
  storm: once('storm', 3, (k) => { k.ambience.boom(1); k.ambience.thunder = 7; }), rain: S('drip', 1, .16), clear: once('clear', 2, (k) => { k.ambience.sing(1.2, .8); k.jingle([[0, 0], [1, 1], [2, 2]], { inst: 'glass', v: .22 }); }),
  mower: once('mower', 1, (k) => k.play('whoosh', { v: .4, rate: .6, prio: 2 })), mowed: once('mowed', 1, (k, e) => { if (!e.hit) k.jingle([[0, 3], [1, 2], [1.5, 3]], { inst: 'kalimba', v: .32 }); }),
  peck: S('knock', .5, .3, { prio: 2 }), knock: (k, e, g, p) => { if (k.gate('knock', .3)) for (let i = 0; i < 4; i++) k.play('knock', { v: (.62 - i * .07) * loud(g), pan: p, prio: 2, when: i * .085, send: .3 }); },
  beak: once('beak', .4, (k, e, g, p) => { k.duck(.6, 1); k.play('crack', { v: .85 * loud(g), pan: p, prio: 3 }); k.play('knock', { v: .7 * loud(g), pan: p, prio: 3, rate: .7 }); }), peckaway: once('peckaway', 1, (k, e, g, p) => { k.play('whoosh', { v: .4, pan: p, prio: 2 }); if (!e.hits) win(k, p); }), patched: S('tap', .3, .3, { prio: 1 }),
  beetle: once('beetle', 1, (k, e, g, p) => { k.play('growl', { v: .3 * loud(g), pan: p, prio: 2 }); k.play('tom', { v: .4, prio: 2, when: .1 }); }),
  spider: once('spider', 1, (k, e, g, p) => { k.duck(.55, 2); k.play('hiss', { v: .42 * loud(g), pan: p, prio: 3 }); for (let i = 0; i < 6; i++) k.play('tap', { v: .2 * loud(g), pan: p + (i % 2 ? .15 : -.15), prio: 2, rate: .7 + (i % 2) * .12, when: .1 + i * .09 }); }),
  spiderleave: once('spiderleave', 1, (k, e, g, p) => { for (let i = 0; i < 6; i++) k.play('tap', { v: .2 * (1 - i / 7), pan: p + i * .1, prio: 1, rate: .85, when: i * .08 }); if (!e.fed) win(k, 0, .5); }),
  beaten: (k, e, g, p) => { if (k.gate('beaten', .6)) win(k, p * .4); },
  scratch: S('scratch', .8, .34, { prio: 2 }), steal: S('chitter', .3, .16), loot: S('pop', .25, .16), answer: S('tick', .12, .12, { rate: .75, id: 'answer' }), 'lost?': S('tumble', .5, .07, { prio: 0, rate: 1.3, id: 'astray' }), gone: S('pop', .3, .14, { rate: .8, id: 'gone' }),
  party: once('party', 1, (k, e, g, p) => { k.play('chitter', { v: .24 * loud(g), pan: p, prio: 2 }); k.play('tom', { v: .34, prio: 1 }); }),
  picnic: once('picnic', 1, (k, e, g, p) => { k.play('whoosh', { v: .5, pan: p, prio: 2, rate: .8 }); k.play('thud', { v: .5, pan: p, prio: 2, when: .4 }); k.jingle([[1, 0], [1.5, 1], [2, 2], [3, 3], [3.5, 2], [4, 3]], { inst: 'marimba', v: .36, tonic: 0 }); }), picnicend: S('whoosh', 1, .35), feast: once('feast', .5, (k, e, g, p) => k.jingle([[0, 0], [.5, 1], [1, 2], [2, 3]], { inst: 'kalimba', v: .32, pan: p * .5 })),
  roomdone: once('roomdone', .3, (k, e, g, p) => k.jingle([[0, 0], [1, 2], [1.5, 3], [2, 4, .8]], { inst: 'marimba', v: .42, at: 67, pan: p * .5 })), tunneldone: once('tunneldone', .3, (k, e, g, p) => k.jingle([[0, 0], [1, 2]], { inst: 'log', v: .4, at: 65, pan: p * .5 })),
  plan: once('plan', .1, (k, e, g, p) => { k.play('tap', { v: .3, pan: p, prio: 2 }); k.play('patter', { v: .14, pan: p, prio: 1, when: .05 }); }),
  mould: once('mould', 1, (k, e, g, p) => { k.play('drip', { v: .24, pan: p, prio: 1, rate: .5 }); k.play('drip', { v: .2, pan: p, prio: 1, rate: .42, when: .16 }); }), mouldgone: once('mouldgone', .5, (k, e, g, p) => k.jingle([[0, 2], [.5, 3]], { inst: 'glass', v: .26, pan: p * .5 })),
  day: once('day', .5, (k) => { const c = k.chordNow(); k.tone('celesta', near(c.root, 84), { v: .09, prio: 1, send: .6 }); }), dawn: (k) => { if (k.gate('dawn', 5) && k.state.map !== 'house') k.ambience.dawn(); },
  season: once('season', 2, (k) => k.jingle([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4, .8], [5, 6, .7]], { inst: 'celesta', v: .34, at: 72 })),
  warn: once('warn', .8, (k) => { const c = k.chordNow(), m = near(c.pcs[2], 67); k.tone('reed', m, { v: .2, dur: .16, prio: 2, send: .4 }); k.tone('reed', near(c.root, m + 5), { v: .22, when: .22, dur: .34, prio: 2, send: .4 }); }),
  flight: once('flight', 2, (k) => { k.jingle([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6]], { inst: 'celesta', v: .34, tonic: 1, at: 69, pace: .7 }); k.play('whoosh', { v: .4, prio: 2, when: .6 }); }),
  lost: once('fell', 2, (k) => { k.duck(.2, 3); k.play('gong', { v: .5, prio: 3 }); k.jingle([[1, 3], [2.5, 2], [4, 1], [6, 0]], { inst: 'box', v: .4, tonic: 1, at: 67, now: 1 }); }),
  takeoff: S('whoosh', .12, .36, { prio: 2, rate: 1.2 }), land: all(S('patter', .2, .2), S('thud', .2, .3)), wake: S('pop', .15, .2, { rate: 1.2, id: 'wake' }),
};
// Something was seen off: the tiptoe tag on the current chord.
function win(k, p, v = 1) { k.jingle([[0, 3], [1, 2], [1.5, 3], [2.5, 4, .7]], { inst: 'marimba', v: .46 * v, at: 65, pan: p }); k.jingle([[0, 3], [1.5, 3]], { inst: 'kalimba', v: .22 * v, at: 77, pan: p }); }
const T = (i, st, o = {}) => (k) => { const c = k.chordNow(), r = near(c.key, o.at || 72); for (const [t, s, v = 1] of st) k.tone(i, r + s, { v: (o.v || .22) * v, when: t, prio: 2, dur: o.dur || .25, send: .15 }); };
const clickAt = (rate, v = .22) => (k) => k.play('tap', { v, rate, prio: 2, send: .06, exact: 1 });
export const UI = {
  click: clickAt(1.25), hover: (k) => k.play('tick', { v: .07, prio: 1, send: .02, rate: 1.1 }), tab: clickAt(1.45), toggle: clickAt(1.6), slider: (k) => k.play('tick', { v: .1, prio: 1, send: .02 }), type: (k) => k.play('tick', { v: .12, prio: 1 }), select: T('marimba', [[0, 7]], { v: .26 }),
  open: T('marimba', [[0, 0], [.06, 7]], { v: .22 }), close: T('marimba', [[0, 7], [.06, 0]], { v: .2 }), back: T('marimba', [[0, 4], [.06, 0]], { v: .2 }), page: (k) => k.play('swish', { v: .2, prio: 1, rate: 1.4 }),
  confirm: T('kalimba', [[0, 0], [.07, 4], [.14, 7]], { v: .26 }), start: T('kalimba', [[0, 0], [.08, 4], [.16, 7], [.24, 12]], { v: .3, dur: .6 }), save: T('celesta', [[0, 7], [.09, 12]], { v: .18, dur: .6 }), count: T('kalimba', [[0, 12]], { v: .14, dur: .1 }),
  skill: T('celesta', [[0, 0], [.07, 4], [.14, 7], [.21, 12], [.3, 16]], { v: .24, dur: .8 }), star: T('celesta', [[0, 12], [.08, 16], [.16, 19]], { v: .26, dur: .9 }), hint: T('glass', [[0, 7], [.12, 12]], { v: .2, dur: .7 }), step: T('kalimba', [[0, 7], [.1, 12]], { v: .24, dur: .5 }),
  pause: T('marimba', [[0, 7], [.09, 2]], { v: .22, at: 60 }), play: T('marimba', [[0, 2], [.09, 7]], { v: .22, at: 60 }), speed: T('log', [[0, 7], [.05, 9], [.1, 12]], { v: .24 }), deny: (k) => { k.play('thud', { v: .4, prio: 2 }); k.play('thud', { v: .3, prio: 2, when: .1, rate: .9 }); },
};
UI.error = UI.empty = UI.deny; UI.ok = UI.confirm; UI.cancel = UI.back; UI.unlock = UI.skill; UI.achieve = UI.star;
