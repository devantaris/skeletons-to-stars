// Turns raw landmarks for one person into filtered screen positions with belief per joint.
import { STAR_IDS, PARENT, NECK, PELVIS, DECIDE, ABSTAIN } from './config.js';
import { OneEuro, fuse, route } from './belief.js';

const lerp = (a, b, t) => a + (b - a) * t;

export class Tracker {
  constructor() {
    this.j = new Map();
    this.ref = {}; this.refN = {};
    this.presence = 0; this.scale = 0;
    this.center = { x: 0, y: 0 }; this.nc = { x: 0.5, y: 0.5 };
    for (const id of [...STAR_IDS, NECK, PELVIS]) {
      this.j.set(id, {
        fx: new OneEuro(), fy: new OneEuro(), x: 0, y: 0, vx: 0, vy: 0, jit: 0, seen: false,
        vis: 0, coh: 1, ana: 1, bel: 0, pl: 0, ign: 1, K: 0, state: ABSTAIN, alpha: 0,
      });
    }
  }

  get(id) { return this.j.get(id); }

  update(lms, t, dt, map) {
    const J = this.j;
    if (!lms) {
      this.presence = Math.max(0, this.presence - dt * 1.2);
      for (const o of J.values()) {
        o.bel = lerp(o.bel, 0, 0.08); o.pl = lerp(o.pl, 0, 0.08); o.ign = lerp(o.ign, 1, 0.08);
        o.K = lerp(o.K, 0, 0.08); o.state = ABSTAIN; o.alpha = lerp(o.alpha, 0, 0.05);
        o.vx *= 0.9; o.vy *= 0.9;
      }
      return;
    }
    this.presence = Math.min(1, this.presence + dt * 2.5);
    // Some runtimes report visibility as 0 everywhere. Then judge by whether the joint is inside the frame.
    const visOK = lms.some(l => l && l.visibility > 0.001);
    const inFrame = L => { const m = Math.min(L.x, 1 - L.x, L.y, 1 - L.y); return m > 0.02 ? 0.92 : m > -0.05 ? 0.5 : 0.08; };

    for (const id of STAR_IDS) {
      const L = lms[id], o = J.get(id);
      if (!L) continue;
      const p = map(o.fx.filter(L.x, t), o.fy.filter(L.y, t));
      const r = map(L.x, L.y);
      if (o.seen && dt > 0) {
        o.vx = lerp(o.vx, (p.x - o.x) / dt, 0.5);
        o.vy = lerp(o.vy, (p.y - o.y) / dt, 0.5);
      }
      o.x = p.x; o.y = p.y; o.seen = true;
      o.jit = Math.hypot(r.x - p.x, r.y - p.y);
      o.vis = visOK ? L.visibility ?? 1 : inFrame(L);
    }
    this.mid(NECK, 11, 12); this.mid(PELVIS, 23, 24);

    const nk = J.get(NECK), pv = J.get(PELVIS), a = J.get(11), b = J.get(12);
    const sc = Math.max(Math.hypot(nk.x - pv.x, nk.y - pv.y), 1.45 * Math.hypot(a.x - b.x, a.y - b.y), 24);
    this.scale = this.scale ? lerp(this.scale, sc, 0.1) : sc;
    this.center = { x: (nk.x + pv.x) / 2, y: (nk.y + pv.y) / 2 };
    this.nc = { x: (lms[11].x + lms[12].x + lms[23].x + lms[24].x) / 4, y: (lms[11].y + lms[12].y + lms[23].y + lms[24].y) / 4 };

    for (const id of STAR_IDS) {
      const o = J.get(id), par = J.get(PARENT[id]);
      // 1. temporal coherence: how far the raw detection strays from the filtered track
      o.coh = lerp(o.coh, Math.exp(-(o.jit / this.scale) / 0.10), 0.25);
      // 2. anatomy: is this bone a plausible length compared with its own history?
      const len = Math.hypot(o.x - par.x, o.y - par.y) / this.scale;
      const n = this.refN[id] || 0;
      if (this.ref[id] === undefined) { this.ref[id] = len; this.refN[id] = 1; }
      else if (o.vis > 0.7 && par.vis > 0.7) { this.ref[id] = lerp(this.ref[id], len, n < 45 ? 0.15 : 0.01); this.refN[id] = n + 1; }
      const ratio = len / Math.max(1e-3, this.ref[id]);
      const dev = Math.max(0, 0.55 - ratio, ratio - 1.5);
      o.ana = lerp(o.ana, Math.exp(-dev / 0.12), 0.25);
      // 3. fuse with the detector's own visibility, then route
      const f = fuse(o.vis, o.coh, o.ana);
      o.bel = lerp(o.bel, f.bel, 0.3); o.pl = lerp(o.pl, f.pl, 0.3);
      o.ign = lerp(o.ign, f.ign, 0.3); o.K = lerp(o.K, f.K, 0.3);
      o.state = route(o.bel, o.pl, o.K, o.state);
      o.alpha = lerp(o.alpha, (o.state === ABSTAIN ? 0.35 : 1) * this.presence, 0.15);
    }
    this.virt(NECK, 11, 12); this.virt(PELVIS, 23, 24);
  }

  mid(id, a, b) {
    const o = this.j.get(id), A = this.j.get(a), B = this.j.get(b);
    o.x = (A.x + B.x) / 2; o.y = (A.y + B.y) / 2; o.vx = (A.vx + B.vx) / 2; o.vy = (A.vy + B.vy) / 2;
    o.vis = Math.min(A.vis, B.vis);
  }

  virt(id, a, b) {
    const o = this.j.get(id), A = this.j.get(a), B = this.j.get(b);
    o.state = Math.min(A.state, B.state); o.bel = Math.min(A.bel, B.bel); o.alpha = Math.min(A.alpha, B.alpha);
  }

  counts() {
    let d = 0, p = 0, a = 0;
    for (const id of STAR_IDS) { const s = this.j.get(id).state; if (s === DECIDE) d++; else if (s === ABSTAIN) a++; else p++; }
    return { d, p, a };
  }
}
