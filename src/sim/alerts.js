// One card at a time: what is wrong, why, and what would fix it. Highest priority wins.
import { DAY, SOLDIER, GUARD } from './constants.js';
import { RIVALS } from './maps.js';

export function computeAlerts(s) {
  const out = [], n = s.nest, T = s.threats, c = s.jobCounts();
  const add = (id, pri, icon, title, text, at) => out.push({ id, pri, icon, title, text, at });
  const lawn = (x, y) => ({ zone: 0, x, y }), nest = (x, y) => ({ zone: 1, x, y });
  const until = (t) => Math.max(0, Math.ceil(t - s.t)), clock = (q) => `${Math.floor(q / 60)}:${String(Math.floor(q % 60)).padStart(2, '0')}`;

  if (s.queen.hp < s.queen.max * .75) add('queen', 100, 'crown', 'The queen is in danger', s.queen.wet ? 'Her room is under water. Plug the door with Dig scent.' : s.food < 1 ? 'There is nothing left to feed her. Bring food home now.' : 'If she dies, the year ends.', nest(s.queen.x, s.queen.y));
  for (const g of T.gaps) {
    const foes = T.foes.filter((f) => f.gap === g.id).length, name = RIVALS[g.rival].tag;
    if (g.shut) continue;
    if (g.open && (foes || g.out)) add('raid' + g.id, 92, 'food', 'Larder under attack', g.want ? 'Diggers are on their way to seal the gap. Guard scent will cover them.' : 'They carry off 1 food for every ant that gets past you. Dig scent on the gap will seal it.', nest(g.x, g.y));
    else if (g.open) add('gap' + g.id, 60, 'warn', 'The gap is still open', `They will be back tomorrow. Paint Dig on it to seal it, or run a Guard trail through it to raid the ${name.toLowerCase()} nest.`, nest(g.x, g.y));
    else add('scratch' + g.id, 58, 'warn', `Scratching in the ${s.map.stuff}`, `The ${RIVALS[g.rival].name.toLowerCase()} is digging towards your larder. Have guards ready in about ${clock(until(g.t1))}.`, nest(g.pts[Math.max(0, g.dug - 1)][0], g.pts[Math.max(0, g.dug - 1)][1]));
  }
  for (const b of T.big) {
    if (b.st === 'leave') continue;
    if (b.k === 'spider') add('spider' + b.id, 90, 'guard', 'Hold the door', b.st === 'come' ? 'The garden spider is coming. Plug the door with Dig scent, or call 12 guards.' : s.plug.p >= .5 ? 'The door is plugged. She will give up at sunrise.' : `She leaves at sunrise, or when 12 guards surround her. ${b.n ? `${b.n} ${b.n === 1 ? 'is' : 'are'} there now.` : 'Nobody is there yet.'}`, lawn(b.x, b.y));
    else {
      const path = b.st !== 'come' || Math.hypot(b.x - b.tx, b.y - b.ty) < 9;
      if (path) add('beetle' + b.id, 55, 'warn', 'A beetle is in the way', c[SOLDIER] < 8 ? `He flips anyone who comes close. Paint Keep out around him and the ants will walk round, or bring 8 guards. ${c[SOLDIER] ? `You have ${c[SOLDIER]}.` : 'You have no guards yet.'}` : `Bring 8 guards with a pink trail, or paint Keep out around him. ${b.n ? `${b.n} ${b.n === 1 ? 'is' : 'are'} with him now.` : 'Nobody has gone to him yet.'}`, lawn(b.x, b.y));
    }
  }
  if (s.wx.t === 'storm' && !s.map.up) add('storm', s.plug.p >= 1 ? 62 : s.plug.want ? 84 : 88, 'rain', s.plug.p >= 1 ? 'The door is holding' : 'Water is coming in', s.plug.p >= 1 ? `The storm lasts another ${clock(s.wx.left)}. Low rooms may still be wet.` : s.plug.want ? 'Diggers are plugging the door. More diggers work faster.' : 'Paint Dig on the door to plug it. Nurses will carry the young upstairs.', nest(0, s.map.up ? 1 : -1));
  for (const w of T.soon) {
    if (w.k === 'storm') add('stormsoon', 70, 'rain', s.map.id === 'greenhouse' ? 'Watering day is coming' : 'A storm is coming', s.plug.want ? 'The door is being plugged. Good thinking.' : `Water gets in through the door in ${clock(until(w.t))}. Paint Dig on the door to plug it.`, lawn(0, s.map.doorG));
    if (w.k === 'mower' && w.t - s.t < DAY * .99) add('mowsoon', w.t - s.t < 14 ? 86 : 40, 'mower', w.t - s.t < 14 ? 'Here comes the lawnmower' : 'You can hear the lawnmower', `It cuts the grass in ${clock(until(w.t))} and wipes every trail. Paint Keep out on the door to call everyone in.`, lawn(0, s.map.doorG));
    if (w.k === 'vac' && w.t - s.t < DAY * .99) add('mowsoon', w.t - s.t < 14 ? 86 : 40, 'mower', w.t - s.t < 14 ? 'Here comes the vacuum' : 'Vacuum cleaner tomorrow', `It sweeps the kitchen floor in ${clock(until(w.t))}. Paint Keep out on the door to call everyone in.`, lawn(0, s.map.doorG));
  }
  if (T.mower) add('mower', 87, 'mower', T.mower.k === 'vac' ? 'The vacuum is on' : 'Mind the mower', s.recall ? 'Everyone is called in, and it cannot reach them there. The door opens again when it has gone.' : 'It runs over anyone it meets out there. Paint Keep out on the door to call them in.', lawn(0, s.map.doorG));
  if (T.peck && T.peck.st !== 'away') { const r = n.room(T.peck.room); if (r) add('peck', 91, 'bird', 'A woodpecker is knocking', s.roomShut(r) ? 'The room is empty. She will find nothing.' : `Her beak comes through in ${Math.max(0, Math.ceil(T.peck.st === 'knock' ? T.peck.t : 0))}. Paint Keep out in this room to clear it.`, nest(r.cx, r.cy)); }
  const P = T.foes.filter((f) => f.kind === 'party'); if (P.length) add('party', 50, 'warn', `${RIVALS[P[0].rival].tag} ants ${P.some((f) => f.carry || f.trips < 3) ? 'at' : 'near'} your food`, `${!P.some((f) => f.carry || f.trips < 3) ? 'They are on their way to your food' : P.length > 1 ? P.length + ' of them are helping themselves' : 'One of them is helping itself'}. A pink trail sends guards to chase them off.`, lawn(P[0].x, P[0].y));

  const days = s.food / Math.max(1, s.eatRate || 1);
  if (s.food < 1) add('starve', 85, 'food', 'The larder is empty', 'Ants are going hungry. Paint Gather to any food, and move more ants to foraging.', nest(12, n.rooms[1] ? n.rooms[1].cy : 0));
  else if (days < .8 && s.day > 1) add('low', 45, 'food', 'Food for less than a day', 'Paint a Gather trail to the nearest food, or give foragers a bigger share of the ring.', lawn(0, s.map.doorG));
  for (const r of n.rooms) {
    if (r.mould > 0) {
      const moving = s.hauls.some((h) => h[0] === r.id), spare = n.rooms.some((q) => q.kind === 'larder' && q.done && q !== r && q.stock < q.cap * .6);
      add('mould' + r.id, 52, 'mould', 'Mould in the larder', moving ? 'Ants are carrying the good food out. The mould dries up once this larder is half empty.' : `It is too full or too warm. ${spare ? 'Draw Gather inside the nest, from this larder to one with room.' : 'Dig a second larder lower down, then draw Gather from this one to it.'}`, nest(r.cx, r.cy));
    }
    if (r.hole > 0 && !T.peck) add('hole' + r.id, 48, 'dig', 'A hole in the wall', 'Diggers will patch it, and the young stay cold until they do.', nest(r.cx, r.cy));
  }
  if (s.food > s.foodCap * .93 && !n.sites.some((q) => q.room && n.room(q.room).kind === 'larder')) { const r = n.rooms.find((q) => q.kind === 'larder'); if (r) add('full', 30, 'food', 'The larder is nearly full', 'Pick Dig and drag out a new larder. Lower rooms stay cool, so food keeps longer.', nest(r.cx, r.cy)); }
  if (s.brood.length >= s.broodCap - 1 && !n.sites.some((q) => q.room && n.room(q.room).kind === 'nursery')) add('nursery', s.day < 4 ? 20 : 35, 'egg', 'No room for more eggs', 'The queen waits until there is space. Dig a nursery. High rooms are warm, so eggs hatch faster.', nest(s.queen.x, s.queen.y));
  if (s.plug.want && s.wx.t !== 'storm' && !T.big.some((b) => b.k === 'spider') && !T.soon.some((w) => w.k === 'storm')) add('shut', 34, 'dig', 'The door is still plugged', 'Nobody can go out for food. Paint Dig on the door to open it again.', nest(0, s.map.up ? 1 : -1));
  if (s.recall && !T.mower && !T.big.length && !T.soon.some((w) => w.t - s.t < DAY)) add('recall', 34, 'cross', 'Everyone is still called in', 'Nobody goes out while there is Keep out on the door. Tap the tag on the door to rub it out.', nest(0, s.map.up ? 1 : -1));
  if (s.dry) add('dry', 33, 'dew', 'The nest is thirsty', 'With no dew the queen makes scent at half speed. Paint Gather to a dewdrop.', lawn(0, s.map.doorG));
  if (s.day > 26 && s.shrooms < 5 && !n.rooms.some((r) => r.kind === 'farm')) add('farm', 25, 'shroom', 'Think about princesses', 'They are raised on mushrooms from day 38. Dig a mushroom farm, then gather clover for it.', nest(0, n.rooms[0].cy));
  out.sort((a, b) => b.pri - a.pri); return out;
}
