// Evidence for each joint, fused with Dempster's rule over the frame {here, not here}.
import { DECIDE, PEND, ABSTAIN, RULES } from './config.js';

// One Euro filter (Casiez et al., 2012): steady when still, responsive when moving.
export class OneEuro {
  constructor(minCutoff = 1.4, beta = 0.9, dCutoff = 1.0) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
    this.x = null; this.dx = 0; this.t = null;
  }
  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  filter(x, t) {
    if (this.t === null) { this.t = t; this.x = x; return x; }
    const dt = Math.max(1e-3, t - this.t); this.t = t;
    const dx = (x - this.x) / dt;
    const ad = OneEuro.alpha(this.dCutoff, dt);
    this.dx = ad * dx + (1 - ad) * this.dx;
    const a = OneEuro.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt);
    this.x = a * x + (1 - a) * this.x;
    return this.x;
  }
}

// Basic probability assignment from a score p in [0,1] with a fixed ignorance floor u.
const bpa = (p, u) => ({ t: p * (1 - u), f: (1 - p) * (1 - u), u });

export function dempster(a, b) {
  const K = a.t * b.f + a.f * b.t;           // mass the two sources put on contradiction
  const n = Math.max(1e-6, 1 - K);
  return {
    t: (a.t * b.t + a.t * b.u + a.u * b.t) / n,
    f: (a.f * b.f + a.f * b.u + a.u * b.f) / n,
    u: (a.u * b.u) / n,
    K,
  };
}

// Three sources: detector visibility, temporal coherence, anatomical plausibility.
export function fuse(vis, coherence, anatomy) {
  const m12 = dempster(bpa(vis, 0.2), bpa(coherence, 0.5));
  const m = dempster(m12, bpa(anatomy, 0.55));
  return { bel: m.t, pl: m.t + m.u, ign: m.u, K: 1 - (1 - m12.K) * (1 - m.K) };
}

// Decide, pend, or abstain. A little hysteresis keeps stars from flickering at the edges.
export function route(bel, pl, K, prev) {
  const h = prev === DECIDE ? 0.05 : 0;
  if (bel >= RULES.decideBel - h && K < RULES.conflict + h) return DECIDE;
  if (pl >= RULES.pendPl - (prev >= PEND ? 0.05 : 0)) return PEND;
  return ABSTAIN;
}
