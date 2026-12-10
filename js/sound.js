// Optional sound: a low drone, a boom for each supernova, a chime for each inscription.
export class Sound {
  constructor() { this.ctx = null; this.on = false; }

  async toggle() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      this.drone();
    }
    this.on = !this.on;
    await this.ctx.resume();
    this.master.gain.setTargetAtTime(this.on ? 0.9 : 0, this.ctx.currentTime, 0.4);
    return this.on;
  }

  drone() {
    const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 420; g.gain.value = 0.05;
    lp.connect(g); g.connect(this.master);
    [55, 82.41, 110.3, 164.8].forEach((f, i) => {
      const o = c.createOscillator(), og = c.createGain();
      o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = (i - 1.5) * 6;
      og.gain.value = [0.5, 0.35, 0.2, 0.12][i];
      o.connect(og); og.connect(lp); o.start();
    });
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.07; lg.gain.value = 180;
    lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  }

  boom() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const n = c.createBufferSource(), bp = c.createBiquadFilter(), ng = c.createGain();
    n.buffer = buf; bp.type = 'lowpass';
    bp.frequency.setValueAtTime(2400, t); bp.frequency.exponentialRampToValueAtTime(120, t + 1.8);
    ng.gain.setValueAtTime(0.5, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 2);
    n.connect(bp); bp.connect(ng); ng.connect(this.master); n.start(t);
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(32, t + 1.4);
    og.gain.setValueAtTime(0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 1.7);
  }

  chime() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    [523.25, 783.99, 1046.5, 1567.98].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), at = t + i * 0.09;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.16 / (i + 1), at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 2.6);
      o.connect(g); g.connect(this.master); o.start(at); o.stop(at + 2.7);
    });
  }
}
