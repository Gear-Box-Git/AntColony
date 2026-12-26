// Plays the colony that lives behind the title screen and stores it.
import { writeFileSync } from 'node:fs';
import { Sim } from '../src/sim/sim.js';
import { Bot } from '../src/sim/bot.js';
const s = new Sim({ map: 'lawn', seed: 4 }), b = new Bot(s, 1); while (s.t < 40 * 21.12) { b.step(1 / 30); s.step(1 / 30); s.events.length = 0; }
writeFileSync(new URL('../src/title-colony.json', import.meta.url), JSON.stringify(s.save())); console.log('ants', s.workers, 'day', s.day, s.trails.nodes.size);
