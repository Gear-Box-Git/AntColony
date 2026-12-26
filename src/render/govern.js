// Automatic picture quality. Looks at two seconds of frames at a time and answers with one small step, so a single
// hiccup never counts. It knows how fast the screen itself is, tries a step back up only after a quiet spell, waits longer
// after every try that failed, and drops what it was doing when less work turns out not to make frames any quicker.
export const TIERS = ['low', 'medium', 'high'];
const FAST = 1000 / 60, MIN = .6, STEP = .88, WINDOW = 2000;

export class Governor {
  constructor(refresh = FAST) { this.scale = 1; this.setRefresh(refresh); this.wait = 6; this.calm = 0; this.buf = []; this.sum = 0; this.grace = 2500; this.from = 0; this.tried = false; this.dropped = 0; this.gaps = 0; }
  /** Time between two frames of the screen. A 144 Hz screen is still content with 60 pictures a second; a 30 Hz one cannot do better than 30. */
  setRefresh(ms) { this.refresh = ms; this.limit = this.best = Math.max(FAST, ms); }
  /** Ignore the next moments: a load, a new window size, coming back to the tab. */
  pause(ms = 2000) { this.grace = Math.max(this.grace, ms); this.buf.length = 0; this.sum = 0; }
  /** ms since the last frame, gpu = measured drawing time or 0. Returns null, 'scale' (this.scale changed) or 'tier' (go one tier down). */
  frame(ms, gpu = 0, tier = 2) {
    if (!(ms > 0)) return null; if (ms > 250 && ++this.gaps < 5) { this.pause(1500); return null; } if (ms <= 250) this.gaps = 0;   // one long gap is a load or another tab, five in a row is a very slow machine
    if (this.grace > 0) { this.grace -= ms; return null; }
    this.buf.push(ms); this.sum += ms; if (this.sum < WINDOW || this.buf.length < 8) return null;
    const b = this.buf.sort((x, y) => x - y), med = b[b.length >> 1], p75 = b[(b.length * .75) | 0]; this.buf = []; this.sum = 0; return this.judge(med, p75, gpu, tier);
  }
  judge(med, p75, gpu, tier) {
    if (med < this.limit * .8 && this.limit > this.best) this.limit = Math.max(this.best, med);
    const slow = med > this.limit * 1.18 || p75 > this.limit * 1.45;
    if (!slow) {
      this.from = 0; if (this.tried) { if (++this.calm >= 3) { this.tried = false; this.calm = 0; } return null; }
      if (this.scale >= 1 || ++this.calm < this.wait || (gpu && gpu / (STEP * STEP) > this.limit * .85)) return null;
      this.calm = 0; this.tried = true; this.scale = Math.min(1, this.scale / STEP); return 'scale';
    }
    this.calm = 0; if (this.tried) { this.tried = false; this.wait = Math.min(300, this.wait * 2.5); }
    if (gpu && gpu < this.limit * .55) { this.limit = med; return null; }   // the card is idle: fewer pixels would not help
    if (!this.from) { this.from = med; this.base = this.scale; }
    if (this.scale > MIN + .01) { this.scale = Math.max(MIN, this.scale * STEP); return 'scale'; }
    // already as small as it goes
    const helped = this.from / med > 1.12; if (tier > 0 && (helped || this.dropped < 2)) { this.dropped++; this.from = 0; this.scale = .85; this.pause(3000); return 'tier'; }
    this.limit = Math.max(med, this.limit); this.from = 0; if (helped) return null; this.scale = Math.max(this.scale, this.base || .85); return 'scale';
  }
}
/** First guess from the name of the graphics card, so a small laptop starts right instead of reloading in the middle of play. */
export function guessTier(gl) {
  let n = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* a private browser may keep it to itself */ }
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(n)) return 'low'; if (/intel.*\bu?hd graphics|intel\(r\) graphics media|mali|adreno|powervr|videocore|radeon.*vega [36]\b/i.test(n)) return 'medium'; return 'high';
}
