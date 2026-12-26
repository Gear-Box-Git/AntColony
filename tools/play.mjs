// Drives the real game page for playtests. node tools/play.mjs <scenario.mjs> [width] [height]
// The scenario default-exports async ({page, tick, sim, shot, drag, at}) => {...}
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const req = createRequire(process.env.PLAYWRIGHT_HOME || '/opt/node-tools/package.json'); const { chromium } = req('playwright');
const [file, w = '1280', h = '720'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: +w, height: +h } }); let errs = 0;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|AudioContext/.test(m.text()) && errs++ < 20) console.log('[page]', m.text().slice(0, 500)); }); page.on('pageerror', (e) => errs++ < 20 && console.log('[pageerror]', e.stack.slice(0, 700)));
await page.goto((process.env.URL || 'http://127.0.0.1:5173/') + '?manual=1&shots=1', { waitUntil: 'load' }); await page.waitForFunction('window.__ready===true', null, { timeout: 120000 });
const tick = (n = 1, dt = .033) => page.evaluate(([n, dt]) => { for (let i = 0; i < n; i++) game.tick(dt); }, [n, dt]);
/** Run the colony for some seconds without drawing. */
const sim = (sec, bot = false) => page.evaluate(async ([sec, bot]) => { const s = game.sim; if (bot && !game.tbot) { const { Bot } = await import('/src/sim/bot.js'); game.tbot = new Bot(s, 1); } if (bot) game.tbot.s = s; for (let i = 0; i < sec * 30 && s.phase === 'play'; i++) { if (bot) game.tbot.step(1 / 30); s.step(1 / 30); if (s.events.length > 200) s.events.length = 0; } s.events.length = 0; }, [sec, bot]);
const shot = async (out) => { await page.screenshot({ path: out, timeout: 180000 }); console.log('saved', out); };
const at = (zone, x, y) => page.evaluate(([z, x, y]) => { const p = game.stage.project(z, x, y); return [p.x, p.y]; }, [zone, x, y]);
/** Drag the real mouse through sim positions, drawing frames as it goes. */
const drag = async (zone, pts, steps = 6, o = {}) => { let p = await at(zone, ...pts[0]); await page.mouse.move(...p); await page.mouse.down(); for (let i = 1; i < pts.length; i++) for (let k = 1; k <= steps; k++) { const a = pts[i - 1], c = pts[i]; p = await at(zone, a[0] + (c[0] - a[0]) * k / steps, a[1] + (c[1] - a[1]) * k / steps); await page.mouse.move(...p); await tick(2); } await tick(4); if (!o.hold) { await page.mouse.up(); await tick(2); } };
const { default: run } = await import(pathToFileURL(file)); const t0 = Date.now();
try { await run({ page, tick, sim, shot, drag, at }); } catch (e) { console.log('SCENARIO', e.message.slice(0, 900)); } console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's', 'errors', errs); await b.close();
