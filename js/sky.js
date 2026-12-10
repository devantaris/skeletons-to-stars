// The night behind you: a slowly turning field of stars, a nebula band, and every
// constellation you have inscribed so far.
import { SPR, STAR_COLS, STAR_SPR } from './sprites.js';
import { STAR_IDS, BONES, DECIDE, ABSTAIN, NECK, PELVIS } from './config.js';

function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = r => { let s = 0; for (let i = 0; i < 4; i++) s += r(); return (s - 2) / 0.58; };
const ease = t => 1 - Math.pow(1 - t, 3);

const SLOTS = [[0.2, 0.46], [0.8, 0.62], [0.19, 0.7], [0.8, 0.44], [0.36, 0.17], [0.64, 0.83], [0.33, 0.84], [0.66, 0.17]];
const BAND = -0.42;

export class Sky {
  constructor() {
    this.layer = document.createElement('canvas');
    this.neb = document.createElement('canvas');
    this.bright = []; this.consts = []; this.rot = 0; this.slot = 0;
  }

  resize(cw, ch, dpr) {
    this.dpr = dpr;
    const D = (this.D = Math.ceil(Math.hypot(cw, ch)) + 40);
    const r = rng(7);
    const L = this.layer; L.width = L.height = D;
    const g = L.getContext('2d');
    const n = Math.round((D * D) / 900);
    for (let i = 0; i < n; i++) {
      const m = Math.pow(r(), 3);
      g.fillStyle = `rgba(${STAR_COLS[(r() * 7) | 0]},${0.12 + 0.6 * m})`;
      const s = m > 0.6 ? 1.6 : m > 0.25 ? 1.1 : 0.8;
      g.fillRect(r() * D, r() * D, s, s);
    }
    for (let i = 0; i < n * 0.9; i++) {                         // denser stars along the band
      const t = r() * 2 - 1, off = gauss(r) * 0.08;
      const x = D / 2 + Math.cos(BAND) * t * D * 0.7 - Math.sin(BAND) * off * D;
      const y = D / 2 + Math.sin(BAND) * t * D * 0.7 + Math.cos(BAND) * off * D;
      g.fillStyle = `rgba(${STAR_COLS[(r() * 7) | 0]},${0.08 + 0.35 * r() * r()})`;
      g.fillRect(x, y, 0.9, 0.9);
    }

    const N = this.neb, ND = Math.ceil(D / 2); N.width = N.height = ND;
    const ng = N.getContext('2d');
    ng.globalCompositeOperation = 'lighter';
    const cols = ['38,92,120', '92,46,96', '44,52,128', '120,70,60', '30,110,110'];
    for (let i = 0; i < 70; i++) {
      const t = r() * 2 - 1, off = gauss(r) * 0.1;
      const x = ND / 2 + Math.cos(BAND) * t * ND * 0.62 - Math.sin(BAND) * off * ND;
      const y = ND / 2 + Math.sin(BAND) * t * ND * 0.62 + Math.cos(BAND) * off * ND;
      const rad = (0.05 + 0.2 * r()) * ND, col = cols[(r() * cols.length) | 0];
      const gr = ng.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(${col},${0.1 + 0.12 * r()})`);
      gr.addColorStop(1, `rgba(${col},0)`);
      ng.fillStyle = gr; ng.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    ng.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 40; i++) {                              // dark dust lanes
      const t = r() * 2 - 1, off = gauss(r) * 0.03;
      const x = ND / 2 + Math.cos(BAND) * t * ND * 0.6 - Math.sin(BAND) * off * ND;
      const y = ND / 2 + Math.sin(BAND) * t * ND * 0.6 + Math.cos(BAND) * off * ND;
      const rad = (0.02 + 0.06 * r()) * ND;
      const gr = ng.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ng.fillStyle = gr; ng.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    ng.globalCompositeOperation = 'source-over';

    this.bright = [];
    const nb = Math.round((cw * ch) / 9000);
    for (let i = 0; i < nb; i++) {
      this.bright.push({ x: (r() - 0.5) * D, y: (r() - 0.5) * D, r: 1.4 + 4 * Math.pow(r(), 3), c: (r() * 7) | 0, ph: r() * 6.28, sp: 0.5 + 2 * r(), dx: 0, dy: 0 });
    }
    this.vign = null;
  }

  draw(ctx, t, dt, W, H, par, rings) {
    const dpr = this.dpr, D = this.D;
    this.rot += dt * 0.0045;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#03040a';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2 + par.x * 8 * dpr, H / 2 + par.y * 8 * dpr);
    ctx.rotate(this.rot);
    ctx.globalAlpha = 0.95;
    ctx.drawImage(this.neb, (-D / 2) * dpr, (-D / 2) * dpr, D * dpr, D * dpr);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.layer, (-D / 2) * dpr, (-D / 2) * dpr, D * dpr, D * dpr);
    ctx.restore();

    ctx.globalCompositeOperation = 'lighter';
    const cs = Math.cos(this.rot), sn = Math.sin(this.rot), decay = Math.pow(0.15, dt);
    for (const s of this.bright) {
      const bx = W / 2 + (s.x * cs - s.y * sn) * dpr + par.x * 18 * dpr;
      const by = H / 2 + (s.x * sn + s.y * cs) * dpr + par.y * 18 * dpr;
      if (bx < -40 || by < -40 || bx > W + 40 || by > H + 40) continue;
      for (const rg of rings) {                                // supernova shockwave shoves stars outward
        const a = t - rg.t0, R = Math.pow(a / 1.8, 0.55) * Math.hypot(W, H) * 0.55;
        const dx = bx + s.dx - rg.x, dy = by + s.dy - rg.y, d = Math.hypot(dx, dy) || 1, band = 70 * dpr;
        if (a < 1.8 && Math.abs(d - R) < band) {
          const push = (1 - Math.abs(d - R) / band) * 900 * dt * dpr * (1 - a / 1.8);
          s.dx += (dx / d) * push; s.dy += (dy / d) * push;
        }
      }
      s.dx *= decay; s.dy *= decay;
      const tw = 0.62 + 0.38 * Math.sin(t * s.sp + s.ph), rr = s.r * dpr * 3;
      ctx.globalAlpha = tw;
      ctx.drawImage(STAR_SPR[s.c], bx + s.dx - rr, by + s.dy - rr, rr * 2, rr * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    this.drawConsts(ctx, t, W, H, dpr);

    if (!this.vign || this.vign.w !== W || this.vign.h !== H) {
      const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
      gr.addColorStop(0, 'rgba(3,4,10,0)'); gr.addColorStop(1, 'rgba(3,4,10,0.75)');
      this.vign = { g: gr, w: W, h: H };
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.vign.g;
    ctx.fillRect(0, 0, W, H);
  }

  // Freeze the current figure into a small constellation that flies to a spot in the sky.
  inscribe(tr, name, code, date, t, demo) {
    const ids = [...STAR_IDS, NECK, PELVIS].filter(id => tr.get(id).state !== ABSTAIN);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of ids) { const o = tr.get(id); x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x); y1 = Math.max(y1, o.y); }
    const n = Math.max(x1 - x0, y1 - y0, 1), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const pts = {}, from = {};
    for (const id of ids) { const o = tr.get(id); pts[id] = [(o.x - cx) / n, (o.y - cy) / n, o.state, +o.bel.toFixed(2)]; from[id] = [o.x, o.y]; }
    const bones = BONES.filter(([a, b]) => pts[a] && pts[b]).map(([a, b]) => [a, b, Math.min(pts[a][2], pts[b][2])]);
    if (demo) {
      const demos = this.consts.filter(c => c.code === 'demo');
      if (demos.length >= 3) this.consts.splice(this.consts.indexOf(demos[0]), 1);
    }
    const slot = SLOTS[this.slot++ % SLOTS.length];
    this.consts = this.consts.filter(c => c.slot[0] !== slot[0] || c.slot[1] !== slot[1]);
    const c = { name, code, date, pts, bones, hh: (y1 - y0) / n / 2, slot, born: t, from };
    this.consts.push(c);
    return c;
  }

  drawConsts(ctx, t, W, H, dpr) {
    const size = (W < H ? 0.11 : 0.15) * H;
    for (const c of this.consts) {
      const p = c.born < 0 ? 1 : ease(Math.min(1, (t - c.born) / 2.6));
      const cx = c.slot[0] * W, cy = c.slot[1] * H;
      const P = {};
      for (const id in c.pts) {
        const [x, y, s, b] = c.pts[id];
        let X = cx + x * size, Y = cy + y * size;
        if (p < 1 && c.from && c.from[id]) { X = c.from[id][0] + (X - c.from[id][0]) * p; Y = c.from[id][1] + (Y - c.from[id][1]) * p; }
        P[id] = { x: X, y: Y, s, b };
      }
      ctx.lineWidth = 1 * dpr; ctx.strokeStyle = 'rgb(200,214,255)';
      for (const [a, b, s] of c.bones) {
        const A = P[a], B = P[b];
        ctx.setLineDash(s === DECIDE ? [] : [2 * dpr, 4 * dpr]);
        ctx.globalAlpha = (s === DECIDE ? 0.34 : 0.2) * (0.5 + 0.5 * p);
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.globalCompositeOperation = 'lighter';
      for (const id in P) {
        if (+id === NECK || +id === PELVIS) continue;
        const q = P[id], rr = (3 + 7 * q.b) * dpr * (1.8 - 0.8 * p);
        ctx.globalAlpha = (0.55 + 0.35 * Math.sin(t * 2 + +id)) * (q.s === DECIDE ? 1 : 0.6);
        ctx.drawImage(q.s === DECIDE ? SPR.warm : SPR.cool, q.x - rr, q.y - rr, rr * 2, rr * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (p > 0.7) {
        const ly = cy + c.hh * size + 22 * dpr, a = (p - 0.7) / 0.3;
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.globalAlpha = a * 0.8; ctx.fillStyle = '#e4e9fb';
        ctx.font = `italic ${17 * dpr}px "Instrument Serif", Georgia, serif`;
        ctx.fillText(c.name, cx, ly);
        ctx.globalAlpha = a * 0.55; ctx.fillStyle = '#9aa4c2';
        ctx.font = `${12.5 * dpr}px Geist, system-ui, sans-serif`;
        ctx.fillText(c.code === 'demo' ? `demo · ${c.date}` : `${c.code} · ${c.date}`, cx, ly + 17 * dpr);
        ctx.textAlign = 'left';
      }
      ctx.globalAlpha = 1;
    }
  }

  saved() { return this.consts.filter(c => c.code !== 'demo').map(({ name, code, date, pts, bones, hh, slot }) => ({ name, code, date, pts, bones, hh, slot })); }

  restore(list) {
    if (!Array.isArray(list)) return;
    this.consts = list.filter(c => c && c.pts && c.slot).map(c => ({ ...c, born: -1, from: null }));
    this.slot = this.consts.length;
  }
}
