// The cream sheet over everything while a garden is built: it hides the moment the graphics card needs to get ready.
const CSS = `#curtain{position:fixed;inset:0;z-index:50;background:#fff6ec;color:#3b1024;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:max(14px,2vmin);text-align:center;opacity:1;transition:opacity .35s;font:600 max(15px,2.1vmin)/1.35 Figtree,system-ui,sans-serif;touch-action:none;cursor:default;user-select:none;-webkit-user-select:none}
#curtain.off{opacity:0;pointer-events:none}#curtain b{font:400 max(30px,6vmin)/1.1 'Bagel Fat One',Figtree,sans-serif;padding:0 5vw}#curtain p{margin:0;max-width:34em;padding:0 6vw}
#curtain i{display:flex;gap:max(9px,1.4vmin);height:max(12px,1.8vmin)}#curtain i u{width:max(12px,1.8vmin);height:max(12px,1.8vmin);border-radius:50%;background:#e4343d;animation:march .9s ease-in-out infinite}#curtain i u:nth-child(2){background:#ffcf1f;animation-delay:.12s}#curtain i u:nth-child(3){background:#35cdbb;animation-delay:.24s}
#curtain button{font:400 max(18px,2.6vmin)/1 'Bagel Fat One',Figtree,sans-serif;color:#3b1024;background:#ffcf1f;border:0;border-radius:99px;padding:.7em 1.5em;cursor:pointer}#curtain button:focus-visible{outline:4px solid #3b1024;outline-offset:3px}
@keyframes march{0%,100%{transform:none}40%{transform:translateY(-70%)}}@media (prefers-reduced-motion:reduce){#curtain i u{animation:none}#curtain{transition:none}}`;

export class Curtain {
  constructor() { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); this.el = document.createElement('div'); this.el.id = 'curtain'; this.el.className = 'off'; this.el.setAttribute('role', 'status'); document.body.append(this.el); this.t = 0; }
  /** Shows the sheet and answers once it is really on the screen. button = [label, what it does]. */
  async show(title = 'Ant Colony', text = '', button = null) {
    const e = this.el, mk = (k, t) => { const q = document.createElement(k); q.textContent = t; return q; }; clearTimeout(this.t); e.hidden = false; e.style.display = ''; e.replaceChildren(mk('b', title));
    if (text) e.append(mk('p', text)); if (button) { const b = mk('button', button[0]); b.onclick = button[1]; e.append(b); b.focus(); } else { const i = document.createElement('i'); i.append(...[0, 1, 2].map(() => document.createElement('u'))); e.append(i); }
    e.style.transition = 'none'; e.classList.remove('off'); await paint();
  }
  hide() { const e = this.el; e.style.transition = ''; e.classList.add('off'); clearTimeout(this.t); this.t = setTimeout(() => { e.style.display = 'none'; e.replaceChildren(); }, 450); }
}
/** Two pictures from now, or a moment later when the window is hidden and draws none. */
export const paint = () => new Promise((f) => { const t = setTimeout(f, 250); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); setTimeout(f, 0); })); });
/** Milliseconds between two pictures of this screen, measured while nothing else is going on. */
export const screenRate = (n = 16) => new Promise((f) => { const L = []; let last = 0; const end = setTimeout(() => f(0), 1200), step = (t) => { if (last) L.push(t - last); last = t; if (L.length < n) return requestAnimationFrame(step); clearTimeout(end); L.sort((a, b) => a - b); f(L[n >> 1]); }; requestAnimationFrame(step); });
