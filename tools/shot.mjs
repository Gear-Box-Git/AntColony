// Screenshot helper. node tools/shot.mjs <path-or-url> <out.png> [width] [height] [js to run first] [js to wait for]
// Pages set window.__ready = true once drawn. Software rendering is slow, so keep the frame count low.
import { createRequire } from 'node:module';
const req = createRequire('/opt/node-tools/package.json'); const { chromium } = req('playwright');
const [url, out, w = '1280', h = '720', js = '', wait = 'window.__ready===true'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.log('[page]', m.text().slice(0, 600)); }); p.on('pageerror', (e) => console.log('[pageerror]', e.stack.slice(0, 900)));
await p.goto(url.startsWith('http') ? url : 'http://127.0.0.1:5173/' + url.replace(/^\//, ''), { waitUntil: 'load' });
if (js) await p.evaluate(js); await p.waitForFunction(wait, null, { timeout: 120000 }).catch((e) => console.log('wait failed', e.message));
await p.screenshot({ path: out, timeout: 120000 }); await b.close(); console.log('saved', out);
