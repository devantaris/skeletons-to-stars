// Gait readings (cadence, knee range, symmetry), gestures, and naming the pose.
import { STAR_IDS, DECIDE, ABSTAIN, PELVIS } from './config.js';

const WIN = 6; // seconds of history

function flexion(h, k, a) {
  const ux = h.x - k.x, uy = h.y - k.y, vx = a.x - k.x, vy = a.y - k.y;
  const c = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) + 1e-6);
  return 180 - (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

export class Gait {
  constructor() { this.reset(); }
  reset() { this.h = []; this.out = { cadence: null, romL: null, romR: null, sym: null, legs: false }; }

  update(tr, t) {
    const g = id => tr.get(id);
    const legs = tr.presence > 0.5 && [23, 24, 25, 26, 27, 28].every(id => g(id).state !== ABSTAIN);
    this.out.legs = legs;
    if (legs) {
      this.h.push({
        t, kL: flexion(g(23), g(25), g(27)), kR: flexion(g(24), g(26), g(28)),
        dx: (g(27).x - g(28).x) / tr.scale, dy: (g(27).y - g(28).y) / tr.scale,
      });
    }
    while (this.h.length && t - this.h[0].t > WIN) this.h.shift();
    const h = this.h, o = this.out;
    o.stepping = false;
    if (h.length < 20) { o.cadence = o.romL = o.romR = o.sym = null; return; }

    let lmin = 999, lmax = -999, rmin = 999, rmax = -999;
    for (const p of h) { lmin = Math.min(lmin, p.kL); lmax = Math.max(lmax, p.kL); rmin = Math.min(rmin, p.kR); rmax = Math.max(rmax, p.kR); }
    o.romL = lmax - lmin; o.romR = rmax - rmin;
    const m = (o.romL + o.romR) / 2;
    o.sym = m > 4 ? Math.max(0, 100 - (Math.abs(o.romL - o.romR) / m) * 100) : null;

    // cadence: steps are sign changes of the ankle separation along its busiest axis
    const stat = key => { let s = 0, s2 = 0; for (const p of h) { s += p[key]; s2 += p[key] * p[key]; } const mu = s / h.length; return [mu, Math.sqrt(Math.max(0, s2 / h.length - mu * mu))]; };
    const [mx, sx] = stat('dx'), [my, sy] = stat('dy');
    const [key, mu, sd] = sx >= sy ? ['dx', mx, sx] : ['dy', my, sy];
    o.stepping = sd >= 0.12;
    if (sd < 0.05) { o.cadence = null; return; }
    const thr = Math.max(0.04, 0.3 * sd);
    let sign = 0, steps = 0, first = null, last = null;
    for (const p of h) {
      const v = p[key] - mu;
      if (v > thr && sign <= 0) { if (sign < 0) { steps++; first ??= p.t; last = p.t; } sign = 1; }
      else if (v < -thr && sign >= 0) { if (sign > 0) { steps++; first ??= p.t; last = p.t; } sign = -1; }
    }
    const recent = h[h.length - 1].t - last < 1.5;              // only while steps are still happening
    o.cadence = steps >= 4 && last - first > 1 && recent ? ((steps - 1) / (last - first)) * 60 : null;
  }
}

export class Gestures {
  constructor() { this.reset(); }
  reset() { this.hist = []; this.cool = 0; this.bank = 0; this.hold = 0; this.motion = 0; this.progress = 0; }

  update(tr, t, dt, events) {
    if (tr.presence < 0.5) { this.hold = 0; this.progress = 0; this.hist.length = 0; return; }
    const a = tr.get(15), b = tr.get(16), pv = tr.get(PELVIS), sc = tr.scale;

    // clap: hands rush together at chest height
    if (a.state !== ABSTAIN && b.state !== ABSTAIN) {
      const d = Math.hypot(a.x - b.x, a.y - b.y) / sc;
      this.hist.push([t, d]);
      while (this.hist.length && t - this.hist[0][0] > 0.5) this.hist.shift();
      let mx = 0; for (const h of this.hist) mx = Math.max(mx, h[1]);
      const my = (a.y + b.y) / 2;
      if (d < 0.3 && mx > 0.8 && my < pv.y - 0.35 * sc && t > this.cool) {
        this.cool = t + 0.8; this.hist.length = 0;
        events.push({ type: 'clap', x: (a.x + b.x) / 2, y: my });
      }
    } else this.hist.length = 0;

    // inscribe: after real movement, hold any pose still
    let n = 0, sp = 0;
    for (const id of STAR_IDS) { const o = tr.get(id); if (o.state === DECIDE) { n++; sp += Math.hypot(o.vx, o.vy); } }
    const m = n ? sp / n / sc : 0;
    this.motion += (m - this.motion) * Math.min(1, dt * 4);
    if (this.motion > 0.35) this.bank = Math.min(4, this.bank + this.motion * dt);
    if (this.bank > 1.2 && n >= 7 && this.motion < 0.12) this.hold += dt;
    else if (this.motion > 0.2) this.hold = 0;
    this.progress = this.hold / 2.5;
    if (this.hold >= 2.5) { this.hold = 0; this.bank = 0; this.progress = 0; events.push({ type: 'inscribe' }); }
  }
}

export function archetype(tr, gait, motion) {
  if (tr.presence < 0.3) return null;
  const N = tr.get(0), a = tr.get(15), b = tr.get(16), s1 = tr.get(11), s2 = tr.get(12), sc = tr.scale;
  const ok = o => o.state !== ABSTAIN;
  const shY = (s1.y + s2.y) / 2;
  if (ok(a) && ok(b) && a.y < N.y && b.y < N.y) return 'The Herald';
  if ((gait.cadence || gait.stepping) && motion > 0.2) return 'The Walker';
  if (motion > 0.35) return 'The Dancer';
  const out = (w, s) => ok(w) && Math.abs(w.y - shY) < 0.35 * sc && Math.abs(w.x - s.x) > 0.9 * sc;
  const oa = out(a, s1), ob = out(b, s2);
  if (oa && ob) return 'The Wings';
  if (oa || ob) return 'The Archer';
  const near = w => ok(w) && Math.hypot(w.x - N.x, w.y - N.y) < 0.45 * sc;
  if (near(a) || near(b)) return 'The Thinker';
  return 'The Watcher';
}
