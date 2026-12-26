// Tiny DOM helpers. Setters remember the last value so a frame with no change touches nothing.
export function el(tag, cls = '', html = '', at = {}) { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; for (const k in at) e.setAttribute(k, at[k]); return e; }
export function btn(cls, html, label, fn) { const b = el('button', cls, html, { type: 'button' }); if (label) b.setAttribute('aria-label', label); if (fn) b.addEventListener('click', fn); return b; }
export function txt(e, v) { if (e._t !== v) { e._t = v; e.textContent = v; } }
export function html(e, v) { if (e._h !== v) { e._h = v; e.innerHTML = v; return true; } return false; }
export function cls(e, c, on) { on = !!on; const m = e._c || (e._c = {}); if (m[c] !== on) { m[c] = on; e.classList.toggle(c, on); } }
export function attr(e, k, v) { const m = e._a || (e._a = {}); if (m[k] !== v) { m[k] = v; e.setAttribute(k, v); } }
export function css(e, k, v) { const m = e._s || (e._s = {}); if (m[k] !== v) { m[k] = v; e.style.setProperty(k, v); } }
/** Fill a bar. Rounded so it writes only when the change can be seen. */
export function fill(b, f) { css(b, 'transform', `scaleX(${Math.round(Math.max(0, Math.min(1, f || 0)) * 250) / 250})`); }
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const clock = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
