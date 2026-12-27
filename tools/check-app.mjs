// Starts a packaged game and waits until the title garden is drawn, then takes a picture and closes it.
//   node tools/check-app.mjs <path to the .exe> [picture.png]
// It runs with software drawing, so it also works on machines without a graphics card. A slow start is reported, not failed.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const [exe, shot] = process.argv.slice(2), PORT = 9333, LIMIT = 300000, t0 = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (!exe) { console.error('Which .exe?'); process.exit(2); }
const app = spawn(exe, [`--remote-debugging-port=${PORT}`, '--enable-unsafe-swiftshader'], { stdio: 'ignore' });
let failed = null, exited = null, ws, id = 0; const calls = new Map(), log = [];
app.on('error', (e) => { failed = e; }); app.on('exit', (code) => { exited = code ?? 'killed'; });
const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id, t = setTimeout(() => { calls.delete(n); no(new Error(`${method} got no answer`)); }, 60000); calls.set(n, (m) => { clearTimeout(t); m.error ? no(new Error(m.error.message)) : ok(m.result); }); ws.send(JSON.stringify({ id: n, method, params })); });
async function connect() {
  while (Date.now() - t0 < LIMIT) {
    if (failed) throw failed; if (exited !== null) throw new Error(`The game closed by itself (code ${exited})`);
    try {
      const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`, { signal: AbortSignal.timeout(5000) })).json()).find((p) => p.type === 'page' && p.url.startsWith('game://'));
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no connection')); }); return; }
    } catch { /* not up yet */ }
    await wait(500);
  }
  throw new Error('The game window never opened');
}
let code = 0;
try {
  await connect(); console.log(`Window open after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data); if (m.id) { calls.get(m.id)?.(m); calls.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') log.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') log.push('error: ' + m.params.args.map((a) => a.description || a.value).join(' '));
  };
  await send('Runtime.enable'); let s = {};
  while (!(s.ready && s.drawn && s.ants > 0)) {
    if (ws.readyState !== WebSocket.OPEN) throw new Error('The game closed by itself'); if (Date.now() - t0 > LIMIT) throw new Error(`The title garden was not drawn in ${LIMIT / 1000} s: ${JSON.stringify(s)}`);
    await wait(500); s = JSON.parse((await send('Runtime.evaluate', { expression: 'JSON.stringify({ready:!!window.__ready,drawn:!!window.game?.stage?.ready,state:window.game?.state,ants:window.game?.demo?.workers})', returnByValue: true })).result.value);
  }
  console.log(`Title garden drawn after ${((Date.now() - t0) / 1000).toFixed(1)} s: ${JSON.stringify(s)}`); await wait(2000);
  if (shot) writeFileSync(shot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  if (log.length) throw new Error('The page reported errors');
} catch (e) { code = 1; console.error('FAILED: ' + e.message); }
for (const l of log) console.error(l);
if (ws) send('Browser.close').catch(() => {});   // the game closes without answering
for (let k = 0; k < 40 && exited === null; k++) await wait(250);
if (exited === null) { if (process.platform === 'win32') spawn('taskkill', ['/pid', String(app.pid), '/t', '/f']); else app.kill('SIGKILL'); await wait(2000); }
process.exit(code);
