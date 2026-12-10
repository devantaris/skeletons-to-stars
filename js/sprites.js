// Pre-rendered glow sprites: drawing images is far cheaper than building gradients per particle.

function glow(rgb, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = size / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, `rgba(${rgb},1)`);
  gr.addColorStop(0.12, `rgba(${rgb},0.85)`);
  gr.addColorStop(0.35, `rgba(${rgb},0.22)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return c;
}

// Six diffraction spikes plus a short horizontal strut, the signature of a segmented mirror.
function spikes() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  g.lineCap = 'round';
  const arm = (ang, len, w, a) => {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const gr = g.createLinearGradient(0, 0, dx * len, dy * len);
    gr.addColorStop(0, `rgba(255,246,232,${a})`);
    gr.addColorStop(1, 'rgba(255,246,232,0)');
    g.strokeStyle = gr; g.lineWidth = w;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(dx * len, dy * len); g.stroke();
  };
  for (let i = 0; i < 6; i++) arm(Math.PI / 2 + (i * Math.PI) / 3, S / 2, 2.2, 0.95);
  arm(0, S * 0.22, 1.6, 0.6);
  arm(Math.PI, S * 0.22, 1.6, 0.6);
  return c;
}

export const SPR = {
  white: glow('255,250,240'),
  warm: glow('255,214,160'),
  gold: glow('255,196,110'),
  cool: glow('150,190,255'),
  rose: glow('255,120,140'),
  cyan: glow('140,220,255'),
  violet: glow('180,150,255'),
  spike: spikes(),
};

export const STAR_COLS = ['155,176,255', '170,191,255', '202,215,255', '248,247,255', '255,244,234', '255,210,161', '255,204,111'];
export const STAR_SPR = STAR_COLS.map(c => glow(c, 32));
