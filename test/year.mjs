// One whole year from first egg to flight, played by the careful bot, with checks along the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, Bot, STEP } from './helpers.mjs';
export function year(map, seed, care = 1) {
  test(`${map}: a whole year, seed ${seed}, from first egg to flight`, () => {
    const s = new Sim({ map, seed }), b = new Bot(s, care), at = {}; let ms = 0, n = 0, hungry = 0;
    for (let k = 0; s.phase === 'play'; k++) {
      b.step(STEP); const t0 = performance.now(); s.step(STEP); if (s.workers > 140) { ms += performance.now() - t0; n++; } s.events.length = 0; if (s.food < 1) hungry += STEP; if (!at[s.day]) at[s.day] = s.workers;
      if (k % 150 === 0) {
        assert.ok(Number.isFinite(s.scent + s.food + s.dew + s.queen.hp)); assert.ok(s.scent >= 0 && s.food >= 0 && s.dew >= 0);
        for (const a of s.ants) assert.ok(Math.abs(a.x) < 33 && (a.zone ? Math.abs(a.y) < 36.5 : a.y > 0 && a.y < 37), `${a.st} at ${a.x},${a.y}`);
        for (const r of s.nest.rooms) assert.ok(r.stock <= r.cap * 1.1 + 4);
      }
    }
    assert.equal(s.phase, 'flight'); assert.ok(s.princesses >= 6 && s.princesses <= 12, `${s.princesses} princesses`); assert.ok(hungry < 60, `hungry for ${hungry} s`);
    assert.ok(at[9] >= 34 && at[9] <= 60 && at[22] >= 75 && at[22] <= 115 && at[42] >= 120 && s.workers >= 160, JSON.stringify([at[9], at[22], at[42], s.workers]));
    assert.ok((s.stats.unstuck || 0) <= 6, `safety net used ${s.stats.unstuck}`); assert.ok(ms / n < 3, `${(ms / n).toFixed(2)} ms a step`);
  });
}
