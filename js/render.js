// Drawing the living figure: stars weighted by belief, lines by decision, dust, sparks.
import { SPR } from './sprites.js';
import { STAR_IDS, STARS, BONES, DECIDE, PEND, ABSTAIN, NECK, PELVIS } from './config.js';

// Brighter core = more belief. Wider blue halo = more ignorance. Rose flicker = conflict.
export function drawStar(ctx, o, u, t, seed, tint = 'warm') {
  const a = o.alpha ?? 1;
  if (a < 0.02) return;
  const tw = 1 - 0.45 * o.ign * (0.5 + 0.5 * Math.sin(t * 7 + seed * 1.7));
  const hr = (16 + 70 * o.ign) * u;
  ctx.globalAlpha = a * (0.1 + 0.45 * o.ign) * tw;
  ctx.drawImage(SPR.cool, o.x - hr, o.y - hr, hr * 2, hr * 2);
  if (o.state === ABSTAIN) {
    const r = 5 * u;
    ctx.globalAlpha = a * 0.3 * tw;
    ctx.drawImage(SPR.cool, o.x - r, o.y - r, r * 2, r * 2);
    return;
  }
  if (o.K > 0.15) {
    const kr = (14 + 34 * o.K) * u;
    ctx.globalAlpha = a * Math.min(1, o.K * 1.6) * (0.55 + 0.45 * Math.sin(t * 11 + seed));
    ctx.drawImage(SPR.rose, o.x - kr, o.y - kr, kr * 2, kr * 2);
  }
  const cr = (7 + 22 * o.bel) * u;
  ctx.globalAlpha = a * (0.35 + 0.65 * o.bel) * tw;
  ctx.drawImage(SPR[tint], o.x - cr, o.y - cr, cr * 2, cr * 2);
  const pr = (2.4 + 2.6 * o.bel) * u;
  ctx.globalAlpha = a * o.bel;
  ctx.drawImage(SPR.white, o.x - pr, o.y - pr, pr * 2, pr * 2);
  if (o.state === DECIDE && o.bel > 0.8) {
    const k = Math.min(1, (o.bel - 0.8) / 0.15);
    const L = (20 + 44 * k) * u * (0.92 + 0.08 * Math.sin(t * 3 + seed));
    ctx.globalAlpha = a * k * 0.75;
    ctx.drawImage(SPR.spike, o.x - L, o.y - L, L * 2, L * 2);
  }
}

// get(id) returns {x, y, state, alpha, bel, ign, K}
export function drawFigure(ctx, get, u, t, opts = {}) {
  const tint = opts.tint || 'warm';
  ctx.lineCap = 'round';
  for (const [ia, ib] of BONES) {
    const A = get(ia), B = get(ib);
    const s = Math.min(A.state, B.state), al = Math.min(A.alpha ?? 1, B.alpha ?? 1);
    if (s === ABSTAIN || al < 0.03) continue;
    let dx = B.x - A.x, dy = B.y - A.y;
    const L = Math.hypot(dx, dy);
    if (L < 18 * u) continue;
    dx /= L; dy /= L;
    const g0 = ia === NECK || ia === PELVIS ? 0 : 8 * u, g1 = ib === NECK || ib === PELVIS ? 0 : 8 * u;
    ctx.beginPath();
    ctx.moveTo(A.x + dx * g0, A.y + dy * g0);
    ctx.lineTo(B.x - dx * g1, B.y - dy * g1);
    if (s === DECIDE) {
      ctx.setLineDash([]);
      ctx.strokeStyle = tint === 'cyan' ? 'rgb(180,230,255)' : 'rgb(236,240,255)';
      ctx.globalAlpha = al * 0.09; ctx.lineWidth = 7 * u; ctx.stroke();
      ctx.globalAlpha = al * 0.7; ctx.lineWidth = 1.2 * u; ctx.stroke();
    } else {
      ctx.setLineDash([3 * u, 6 * u]);
      ctx.lineDashOffset = -t * 16 * u;
      ctx.strokeStyle = 'rgb(150,190,255)';
      ctx.globalAlpha = al * 0.55; ctx.lineWidth = 1.1 * u; ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  STAR_IDS.forEach((id, i) => drawStar(ctx, get(id), u, t, i, tint));
  ctx.globalCompositeOperation = prev;

  if (opts.labels) {
    const cx = get(NECK).x;
    ctx.font = `italic ${15 * u}px "Instrument Serif", Georgia, serif`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e2e8fb';
    const placed = [], lh = 16 * u;
    // decided stars claim their label spots first; a label that cannot find room is dropped
    const order = STAR_IDS.slice().sort((a, b) => get(b).state - get(a).state);
    for (const id of order) {
      const o = get(id);
      if (o.state === ABSTAIN || (o.alpha ?? 1) < 0.1) continue;
      const left = o.x < cx - 4 * u, text = STARS[id][0], w = ctx.measureText(text).width;
      const x0 = left ? o.x - 14 * u - w : o.x + 14 * u;
      const y = [-11, 13, -27, 29].map(d => o.y + d * u).find(yy => !placed.some(r => x0 < r.x1 && x0 + w > r.x0 && Math.abs(yy - r.y) < lh));
      if (y === undefined) continue;
      placed.push({ x0, x1: x0 + w, y });
      ctx.textAlign = 'left';
      ctx.globalAlpha = (o.alpha ?? 1) * (o.state === PEND ? 0.5 : 0.8);
      ctx.fillText(text, x0, y);
    }
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;
}

// ---------- dust: a nebula that clings to the bones you can be sure of ----------
const BONE_W = [0.9, 0.5, 0.8, 0.7, 0.8, 0.7, 0.6, 0.6, 0.4, 1, 0.9, 0.25, 1, 0.9, 0.25];
const BONE_SIG = [0.1, 0.03, 0.045, 0.04, 0.045, 0.04, 0.03, 0.03, 0.03, 0.055, 0.045, 0.02, 0.055, 0.045, 0.02];
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += Math.random(); return (s - 2) / 0.58; };

export class Dust {
  constructor(n, who) {
    const total = BONE_W.reduce((a, b) => a + b, 0);
    const pal = who ? [SPR.cyan, SPR.cyan, SPR.violet, SPR.white] : [SPR.white, SPR.white, SPR.cool, SPR.warm];
    this.p = Array.from({ length: n }, () => {
      let b = -1;
      if (Math.random() > 0.26) {
        let r = Math.random() * total; b = 0;
        while (r > BONE_W[b]) { r -= BONE_W[b]; b++; }
      }
      return {
        b, t: b === 0 ? -0.6 + Math.random() * 1.6 : Math.random(), u: Math.random(), v: Math.random(),
        o: b >= 0 ? gauss() * BONE_SIG[b] : 0, ph: Math.random() * 6.28, sp: 0.3 + Math.random() * 1.2,
        r: 0.02 + Math.random() * 0.04, x: 0, y: 0, vx: 0, vy: 0, al: 0,
        sz: 0.6 + Math.random() * 1.6 + (Math.random() < 0.05 ? 2.4 : 0), c: pal[(Math.random() * pal.length) | 0],
      };
    });
  }

  update(tr, dt, t, u) {
    const k = Math.min(2.5, dt * 60), sc = tr.scale || 100, damp = Math.pow(0.8, k);
    const A = tr.get(11), B = tr.get(12), C = tr.get(24), D = tr.get(23);
    const torsoS = Math.min(A.state, B.state, C.state, D.state);
    for (const p of this.p) {
      let tx, ty, s;
      if (p.b < 0) {
        const topx = A.x + (B.x - A.x) * p.u, topy = A.y + (B.y - A.y) * p.u;
        const botx = D.x + (C.x - D.x) * p.u, boty = D.y + (C.y - D.y) * p.u;
        tx = topx + (botx - topx) * p.v; ty = topy + (boty - topy) * p.v; s = torsoS;
      } else {
        const [ia, ib] = BONES[p.b], P = tr.get(ia), Q = tr.get(ib);
        const dx = Q.x - P.x, dy = Q.y - P.y, L = Math.hypot(dx, dy) || 1;
        tx = P.x + dx * p.t - (dy / L) * p.o * sc; ty = P.y + dy * p.t + (dx / L) * p.o * sc;
        s = Math.min(P.state, Q.state);
      }
      tx += Math.cos(t * p.sp + p.ph) * p.r * sc;
      ty += Math.sin(t * p.sp * 1.3 + p.ph) * p.r * sc;
      if (p.al < 0.01 && s !== ABSTAIN && tr.presence > 0.05) {     // coalesce in from a loose cloud
        p.x = tx + (Math.random() - 0.5) * sc * 1.6; p.y = ty + (Math.random() - 0.5) * sc * 1.6; p.vx = p.vy = 0;
      }
      if (s === ABSTAIN || tr.presence < 0.05) {
        p.vx += (Math.random() - 0.5) * 0.5 * u * k; p.vy += ((Math.random() - 0.5) * 0.5 - 0.12) * u * k;
        p.vx *= Math.pow(0.96, k); p.vy *= Math.pow(0.96, k);
      } else {
        const kk = s === DECIDE ? 0.06 : 0.025;
        p.vx = (p.vx + (tx - p.x) * kk * k) * damp; p.vy = (p.vy + (ty - p.y) * kk * k) * damp;
      }
      p.x += p.vx * k; p.y += p.vy * k;
      const ta = (s === DECIDE ? 0.5 : s === PEND ? 0.26 : 0.03) * tr.presence;
      p.al += (ta - p.al) * Math.min(1, 0.06 * k);
    }
  }

  draw(ctx, u) {
    for (const p of this.p) {
      if (p.al < 0.01) continue;
      const r = p.sz * u * 2.2;
      ctx.globalAlpha = p.al;
      ctx.drawImage(p.c, p.x - r, p.y - r, r * 2, r * 2);
    }
  }
}

// ---------- sparks: stardust trails and supernovae ----------
export class Sparks {
  constructor(N) {
    this.N = N; this.n = 0;
    const F = () => new Float32Array(N);
    this.x = F(); this.y = F(); this.vx = F(); this.vy = F(); this.l = F(); this.m = F(); this.s = F(); this.d = F();
    this.k = new Uint8Array(N);
  }

  add(x, y, vx, vy, life, size, kind, drag) {
    const i = this.n < this.N ? this.n++ : (Math.random() * this.N) | 0;
    this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy;
    this.l[i] = this.m[i] = life; this.s[i] = size; this.k[i] = kind; this.d[i] = drag;
  }

  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.l[i] -= dt;
      if (this.l[i] <= 0) {
        const j = --this.n;
        this.x[i] = this.x[j]; this.y[i] = this.y[j]; this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j];
        this.l[i] = this.l[j]; this.m[i] = this.m[j]; this.s[i] = this.s[j]; this.k[i] = this.k[j]; this.d[i] = this.d[j];
        continue;
      }
      const dr = Math.pow(this.d[i], dt);
      this.vx[i] *= dr; this.vy[i] *= dr;
      this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt;
      i++;
    }
  }

  draw(ctx) {
    for (let i = 0; i < this.n; i++) {
      const age = 1 - this.l[i] / this.m[i], k = this.k[i];
      let spr;
      if (k === 0) spr = age < 0.35 ? SPR.gold : age < 0.7 ? SPR.rose : SPR.violet;
      else if (k === 1) spr = age < 0.22 ? SPR.white : age < 0.6 ? SPR.cyan : SPR.violet;
      else spr = SPR.white;
      const a = 1 - age;
      ctx.globalAlpha = k === 2 ? a * 0.7 : a * a * 0.95;
      const r = this.s[i] * (k === 1 ? 1 - age * 0.5 : 1 - age * 0.3);
      ctx.drawImage(spr, this.x[i] - r, this.y[i] - r, r * 2, r * 2);
    }
  }

  trail(x, y, vx, vy, u, rate = 1) {
    let n = Math.min(7, (Math.hypot(vx, vy) / u / 180) * rate);
    n = Math.random() < n % 1 ? Math.ceil(n) : Math.floor(n);
    if (Math.random() < 0.06 * rate) n++;
    for (let i = 0; i < n; i++) {
      this.add(x + (Math.random() - 0.5) * 6 * u, y + (Math.random() - 0.5) * 6 * u,
        (Math.random() - 0.5) * 50 * u - vx * 0.04, (Math.random() - 0.5) * 50 * u - vy * 0.04,
        0.8 + 1.6 * Math.random(), (1.5 + 3.5 * Math.random()) * u, 0, 0.35);
    }
  }

  nova(x, y, u) {
    for (let i = 0; i < 380; i++) {
      const a = Math.random() * Math.PI * 2, sp = (80 + 1100 * Math.pow(Math.random(), 2.2)) * u;
      this.add(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1.2 + 2 * Math.random(), (3 + 7 * Math.random()) * u, 1, 0.18);
    }
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, sp = (20 + 160 * Math.random()) * u;
      this.add(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 3 + 3 * Math.random(), (1.5 + 2.5 * Math.random()) * u, 2, 0.5);
    }
  }
}

export function drawRings(ctx, rings, t, W, H, u) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i], a = (t - r.t0) / 1.8;
    if (a > 1) { rings.splice(i, 1); continue; }
    const R = Math.pow(a, 0.55) * Math.hypot(W, H) * 0.55;
    ctx.strokeStyle = 'rgb(190,215,255)';
    ctx.beginPath(); ctx.arc(r.x, r.y, R, 0, Math.PI * 2);
    ctx.globalAlpha = (1 - a) * 0.08; ctx.lineWidth = (28 * (1 - a) + 2) * u; ctx.stroke();
    ctx.globalAlpha = (1 - a) * 0.5; ctx.lineWidth = 2 * u; ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// The ring that fills while you hold still, about to be inscribed.
export function drawHold(ctx, x, y, r, progress, u) {
  if (progress < 0.12) return;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(255,236,205)';
  ctx.globalAlpha = 0.14; ctx.lineWidth = 1 * u;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.75; ctx.lineWidth = 2 * u;
  ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress)); ctx.stroke();
  ctx.globalAlpha = 1;
}
