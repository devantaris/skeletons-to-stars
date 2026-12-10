// Skeletons to Stars: wiring the sources, the belief pipeline, the sky and the HUD.
import { STAR_IDS, STARS, NECK, DECIDE, PEND, ABSTAIN } from './config.js';
import { Tracker } from './tracker.js';
import { demoPose } from './demo.js';
import { Sky } from './sky.js';
import { Dust, Sparks, drawFigure, drawRings, drawHold } from './render.js';
import { Gait, Gestures, archetype } from './gait.js';
import { Sound } from './sound.js';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const $ = s => document.querySelector(s);
const canvas = $('#sky'), ctx = canvas.getContext('2d');
const video = $('#src');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let W = 0, H = 0, dpr = 1;
const sky = new Sky();
let trackers = [new Tracker(), new Tracker()];
const dust = [new Dust(720, 0), new Dust(420, 1)];
const sparks = new Sparks(3600);
const rings = [];
const gait = new Gait(), gest = new Gestures(), sound = new Sound();
const S = {
  mode: 'demo', intro: true, labels: false, ghost: false, people: [], aspect: 16 / 9, mirror: false,
  lastVT: -1, lastTs: 0, demoT: 0, shift: 0, flash: 0, par: { x: 0, y: 0 }, objectURL: null,
  arch: 'The Walker', archCand: null, archSince: 0, lastPerson: 0, greeted: false, clock: 0,
  zoom: innerWidth <= 760 ? 0.8 : 1, lift: innerWidth <= 760 ? 0.26 : 0,
};
if (matchMedia('(pointer: coarse)').matches && $('#hint')) $('#hint').textContent = 'Drag a finger across the sky, or tap it.';
let landmarker = null, loading = null;

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};
let memSerial = 0;

// ---------- layout ----------
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  W = Math.round(innerWidth * dpr); H = Math.round(innerHeight * dpr);
  canvas.width = W; canvas.height = H;
  sky.resize(innerWidth, innerHeight, dpr);
}
addEventListener('resize', resize);
resize();
sky.restore(store.get('s2s.sky.v1', []));

// frame-normalised landmark -> device pixels
function mapper() {
  if (S.mode === 'demo') {
    const sh = S.shift, k = S.zoom, ly = S.lift;
    return (x, y) => ({ x: (0.5 + (x - 0.5) * k + sh) * W, y: (0.53 + (y - 0.53) * k - ly) * H });
  }
  const a = S.aspect, cover = Math.max(W / a, H), fit = Math.min(W / a, H), s = Math.min(cover, fit * 1.6);
  const fw = a * s, fh = s, ox = (W - fw) / 2, oy = (H - fh) / 2, m = S.mirror;
  return (x, y) => ({ x: ox + (m ? 1 - x : x) * fw, y: oy + y * fh });
}

// keep each tracker on the same person when two are in view
function assign(list) {
  if (!list.length) return [null, null];
  if (list.length === 1) return [list[0], null];
  const c = l => ({ x: (l[11].x + l[12].x + l[23].x + l[24].x) / 4, y: (l[11].y + l[12].y + l[23].y + l[24].y) / 4 });
  const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const a = c(list[0]), b = c(list[1]), p0 = trackers[0].nc, p1 = trackers[1].nc;
  return d(a, p0) + d(b, p1) <= d(a, p1) + d(b, p0) ? [list[0], list[1]] : [list[1], list[0]];
}

// ---------- the loop ----------
let last = performance.now(), hudAt = 0;
function frame(now) { tick(now); requestAnimationFrame(frame); }
function tick(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  S.clock += dt;
  const t = S.clock;
  // during the intro the performer steps aside: right on wide screens, up and smaller on phones
  const wide = innerWidth > 900, narrow = innerWidth <= 760, intro = S.intro && S.mode === 'demo';
  const ease = Math.min(1, dt * 2.5);
  S.shift += ((intro && wide ? 0.16 : 0) - S.shift) * ease;
  S.zoom += ((intro && narrow ? 0.8 : 1) - S.zoom) * ease;
  S.lift += ((intro && narrow ? 0.26 : 0) - S.lift) * ease;

  let people = [];
  if (S.mode === 'demo') { S.demoT += dt; people = [demoPose(S.demoT, W / H)]; }
  else if (landmarker && video.readyState >= 2) {
    if (video.currentTime !== S.lastVT) {
      S.lastVT = video.currentTime;
      let ts = performance.now(); if (ts <= S.lastTs) ts = S.lastTs + 1; S.lastTs = ts;
      try { S.people = landmarker.detectForVideo(video, ts).landmarks || []; } catch (e) { console.warn(e); }
    }
    people = S.people;
  }
  const map = mapper(), [pa, pb] = assign(people);
  trackers[0].update(pa, t, dt, map);
  trackers[1].update(pb, t, dt, map);
  const tr = trackers[0];
  if (pa) S.lastPerson = t;

  const events = [];
  gest.update(tr, t, dt, events);
  gait.update(tr, t);
  for (const e of events) {
    if (e.type === 'clap') supernova(e.x, e.y, t);
    if (e.type === 'inscribe') inscribe(t);
  }

  const tp = tr.presence > 0.2 ? { x: tr.center.x / W - 0.5, y: tr.center.y / H - 0.5 } : { x: 0, y: 0 };
  S.par.x += (tp.x - S.par.x) * Math.min(1, dt * 1.5); S.par.y += (tp.y - S.par.y) * Math.min(1, dt * 1.5);

  // draw
  sky.draw(ctx, t, reduced ? dt * 0.2 : dt, W, H, S.par, rings);
  if (S.ghost && S.mode !== 'demo' && video.readyState >= 2) drawGhost();
  dust.forEach((d, i) => d.update(trackers[i], dt, t, dpr));
  ctx.globalCompositeOperation = 'lighter';
  dust.forEach(d => d.draw(ctx, dpr));
  ctx.globalCompositeOperation = 'source-over';
  trackers.forEach((k, i) => {
    if (k.presence > 0.01) drawFigure(ctx, id => k.get(id), dpr, t, { tint: i ? 'cyan' : 'warm', labels: S.labels });
    for (const id of [15, 16]) { const o = k.get(id); if (o.state !== ABSTAIN && k.presence > 0.3) sparks.trail(o.x, o.y, o.vx, o.vy, dpr, 1); }
    for (const id of [27, 28]) { const o = k.get(id); if (o.state !== ABSTAIN && k.presence > 0.3) sparks.trail(o.x, o.y, o.vx, o.vy, dpr, 0.35); }
  });
  sparks.update(dt);
  ctx.globalCompositeOperation = 'lighter';
  sparks.draw(ctx);
  drawRings(ctx, rings, t, W, H, dpr);
  ctx.globalCompositeOperation = 'source-over';
  const nose = tr.get(0);
  drawHold(ctx, nose.x, nose.y, tr.scale * 0.42, gest.progress, dpr);
  if (S.flash > 0.002) { ctx.globalAlpha = S.flash; ctx.fillStyle = '#eef3ff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; S.flash *= Math.pow(0.002, dt); }

  if (now - hudAt > 100 || now < hudAt) { hudAt = now; hud(t); }
}

function drawGhost() {
  const a = S.aspect, cover = Math.max(W / a, H), fit = Math.min(W / a, H), s = Math.min(cover, fit * 1.6);
  const fw = a * s, fh = s;
  ctx.save();
  ctx.globalAlpha = 0.13;
  if (S.mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, (W - fw) / 2, (H - fh) / 2, fw, fh);
  ctx.restore();
}

// ---------- events ----------
function supernova(x, y, t) {
  sparks.nova(x, y, dpr);
  rings.push({ x, y, t0: t });
  if (!reduced) S.flash = Math.max(S.flash, 0.22);
  sound.boom();
}

function nextCode() {
  let n = store.get('s2s.serial', null);
  n = n === null ? ++memSerial : n + 1;
  store.set('s2s.serial', n);
  return `S2S-${String(n).padStart(4, '0')}`;
}

function inscribe(t) {
  const tr = trackers[0];
  const ok = STAR_IDS.filter(id => tr.get(id).state !== ABSTAIN).length;
  if (ok < 5 || tr.presence < 0.5) { toast('Not enough stars to inscribe yet. Step into view.'); return; }
  const name = archetype(tr, gait.out, gest.motion) || 'The Watcher';
  const demo = S.mode === 'demo';
  const date = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const code = demo ? 'demo' : nextCode();
  sky.inscribe(tr, name, code, date, t, demo);
  if (!demo) store.set('s2s.sky.v1', sky.saved());
  toast(demo ? `The sky keeps ${name}` : `Inscribed ${name} · ${code}`);
  sound.chime();
}

// ---------- sources ----------
function ensureModel() {
  if (landmarker) return Promise.resolve(landmarker);
  if (loading) return loading;
  loading = (async () => {
    const vision = await import(`${MP}/vision_bundle.mjs`);
    const files = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
    const make = delegate => vision.PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 2,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { landmarker = await make('GPU'); } catch (e) { console.warn('GPU delegate failed; using CPU', e); landmarker = await make('CPU'); }
    return landmarker;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

function stopMedia() {
  const st = video.srcObject;
  if (st) { st.getTracks().forEach(k => k.stop()); video.srcObject = null; }
  video.pause();
  if (S.objectURL) { URL.revokeObjectURL(S.objectURL); S.objectURL = null; video.removeAttribute('src'); }
}

function setMode(mode, label) {
  S.mode = mode; S.people = []; S.lastVT = -1;
  trackers = [new Tracker(), new Tracker()];
  gait.reset(); gest.reset();
  document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.src === mode));
  setSource(label || { demo: 'Demo · a synthetic walker', camera: 'Camera · live, on this device', video: 'Video' }[mode]);
}

async function useCamera() {
  closeIntro();
  if (!navigator.mediaDevices?.getUserMedia) { toast('This browser cannot open a camera here. Try Chrome, or drop in a video.', 5200); return; }
  setSource('Camera · waiting for permission…');
  let stream = null;
  try {
    const cam = navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(st => { stream = st; if (!landmarker) setSource('Camera · loading the pose model, once…'); return st; });
    await Promise.all([cam, ensureModel()]);
    stopMedia();
    video.srcObject = stream; video.muted = true;
    await video.play();
    S.aspect = (video.videoWidth || 16) / (video.videoHeight || 9); S.mirror = true;
    setMode('camera');
    if (!S.greeted) { S.greeted = true; toast('Clap for a supernova. Move, then hold still to be inscribed.', 6000); }
  } catch (err) {
    console.warn(err);
    if (stream) stream.getTracks().forEach(k => k.stop());
    setMode('demo');
    toast(err?.name === 'NotAllowedError' ? 'Camera blocked. Allow it in the address bar, or drop in a video.' : `Could not start the camera: ${err?.message || err}`, 6000);
  }
}

async function useVideo(file) {
  closeIntro();
  if (!file) return;
  try {
    stopMedia();
    S.objectURL = URL.createObjectURL(file);
    video.src = S.objectURL; video.loop = true; video.muted = true;
    await video.play();
    if (!landmarker) setSource('Video · loading the pose model, once…');
    await ensureModel();
    S.aspect = video.videoWidth / video.videoHeight || 16 / 9; S.mirror = false;
    setMode('video', `Video · ${file.name}`);
  } catch (err) {
    console.warn(err); setMode('demo');
    toast(`That video would not play: ${err?.message || err}`, 6000);
  }
}

function useDemo() { closeIntro(); stopMedia(); setMode('demo'); }

function pick(src) {
  if (src === 'camera') useCamera();
  else if (src === 'video') { closeIntro(); $('#file').click(); }
  else useDemo();
}

// ---------- HUD ----------
const rowsEl = $('#rows');
const rows = STAR_IDS.map(id => {
  const r = document.createElement('div');
  r.className = 'row';
  r.title = `${STARS[id][0]}, ${STARS[id][2]}`;
  r.innerHTML = `<span class="dot s0"></span><span class="nm"></span><span class="ev"><i class="b"></i><i class="u"></i></span>`;
  r.querySelector('.nm').textContent = STARS[id][0];
  const bp = document.createElement('span'); bp.className = 'bp'; bp.textContent = STARS[id][1];
  r.querySelector('.nm').append(bp);
  rowsEl.append(r);
  return { dot: r.querySelector('.dot'), b: r.querySelector('.b'), u: r.querySelector('.u') };
});

function setSource(text) { $('#source').textContent = text; }

function hud(t) {
  const tr = trackers[0];
  STAR_IDS.forEach((id, i) => {
    const o = tr.get(id), r = rows[i];
    r.b.style.width = `${(o.bel * 100).toFixed(1)}%`;
    r.u.style.width = `${(o.ign * 100).toFixed(1)}%`;
    r.dot.className = `dot s${o.state}`;
  });
  const { d, p, a } = tr.counts();
  const present = tr.presence > 0.15;
  const mean = STAR_IDS.reduce((s, id) => s + tr.get(id).bel, 0) / STAR_IDS.length;
  $('#nD').textContent = d; $('#nP').textContent = p; $('#nA').textContent = a;
  $('#meanBel').textContent = present ? `mean belief ${mean.toFixed(2)}` : 'no one in view';
  $('#mini').textContent = present ? `${d} decided · ${p} pending · ${a} abstained` : 'No one in view';

  // the pose name changes only after it has been stable for a moment
  const cand = archetype(tr, gait.out, gest.motion) || 'an empty sky';
  if (cand !== S.archCand) { S.archCand = cand; S.archSince = t; }
  if (cand !== S.arch && t - S.archSince > 0.6) { S.arch = cand; $('#arch').textContent = cand; }

  const g = gait.out;
  $('#cad').textContent = g.cadence ? Math.round(g.cadence) : '—';
  $('#rom').textContent = g.romL != null ? `${Math.round(g.romL)}° / ${Math.round(g.romR)}°` : '—';
  $('#sym').textContent = g.sym != null ? `${Math.round(g.sym)}%` : '—';
  $('#gnote').textContent = !present ? 'No one in view.' : !g.legs ? 'Legs out of view. The sky will not guess them.' : '';
  if (S.mode !== 'demo' && present === false && t - S.lastPerson > 2.5 && landmarker) setSource(`${S.mode === 'camera' ? 'Camera' : 'Video'} · step back so your whole body is in view`);
  else if (S.mode === 'camera' && present) setSource('Camera · live, on this device');
  drawSpark();
}

function drawSpark() {
  const c = $('#spark'), w = c.clientWidth, h = c.clientHeight;
  if (!w) return;
  const r = window.devicePixelRatio || 1, g = c.getContext('2d');
  if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(170,190,255,0.1)'; g.lineWidth = 1;
  g.font = '11px Geist, system-ui, sans-serif'; g.fillStyle = 'rgba(160,170,200,0.55)';
  for (const v of [0, 30, 60, 90]) {
    const y = Math.round(h - 4 - (v / 90) * (h - 8)) + 0.5;
    g.beginPath(); g.moveTo(22, y); g.lineTo(w, y); g.stroke();
    g.fillText(`${v}°`, 0, y + 4);
  }
  const hs = gait.h;
  if (hs.length < 2) return;
  const t1 = hs[hs.length - 1].t, t0 = t1 - 6;
  const line = (key, col) => {
    g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath();
    hs.forEach((p, i) => {
      const x = 22 + ((p.t - t0) / 6) * (w - 22), y = h - 4 - (Math.min(90, Math.max(0, p[key])) / 90) * (h - 8);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    });
    g.stroke();
  };
  line('kL', '#ffd6a0'); line('kR', '#96beff');
}

let toastTimer = 0;
function toast(msg, ms = 3200) {
  const el = $('#toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------- poster ----------
function poster() {
  const tr = trackers[0];
  const ids = STAR_IDS.filter(id => tr.get(id).state !== ABSTAIN);
  if (ids.length < 4 || tr.presence < 0.4) { toast('A poster needs stars. Step into view first.'); return; }
  const PW = 1200, PH = 1500, c = document.createElement('canvas');
  c.width = PW; c.height = PH;
  const g = c.getContext('2d');
  g.fillStyle = '#03040a'; g.fillRect(0, 0, PW, PH);
  g.globalAlpha = 0.95; g.drawImage(sky.neb, -300, -120, PH + 600, PH + 600); g.globalAlpha = 1;
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) { const m = rnd() ** 3; g.fillStyle = `rgba(230,236,255,${0.1 + 0.6 * m})`; const s = m > 0.5 ? 1.6 : 1; g.fillRect(rnd() * PW, rnd() * PH, s, s); }

  const all = [...ids, NECK, 34];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const id of all) { const o = tr.get(id); if (o.state === ABSTAIN) continue; x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x); y1 = Math.max(y1, o.y); }
  const k = Math.min(820 / Math.max(1, x1 - x0), 860 / Math.max(1, y1 - y0));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, u = Math.max(1.4, Math.min(3, k * dpr * 0.9));
  const get = id => { const o = tr.get(id); return { ...o, x: PW / 2 + (o.x - cx) * k, y: 600 + (o.y - cy) * k, alpha: o.state === ABSTAIN ? 0.3 : 1 }; };
  g.globalCompositeOperation = 'lighter';
  for (const q of dust[0].p) {
    if (q.al < 0.02) continue;
    const r = q.sz * u * 2.2;
    g.globalAlpha = q.al;
    g.drawImage(q.c, PW / 2 + (q.x - cx) * k - r, 600 + (q.y - cy) * k - r, r * 2, r * 2);
  }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  drawFigure(g, get, u, S.clock, { tint: 'warm', labels: true });

  const name = archetype(tr, gait.out, gest.motion) || 'The Watcher';
  const { d, p, a } = tr.counts();
  const date = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  g.fillStyle = '#eef2ff'; g.textBaseline = 'alphabetic';
  g.font = 'italic 104px "Instrument Serif", Georgia, serif'; g.fillText(name, 80, 1250);
  g.fillStyle = '#9aa4c2'; g.font = '500 26px Geist, system-ui, sans-serif';
  g.fillText(`${date}  ·  ${d} decided, ${p} pending, ${a} abstained`, 84, 1300);
  g.fillStyle = 'rgba(170,190,255,0.18)'; g.fillRect(80, 1370, PW - 160, 1);
  g.fillStyle = '#c9d1e6'; g.font = '400 34px "Instrument Serif", Georgia, serif';
  g.fillText('Skeletons to Stars', 80, 1428);
  g.fillStyle = '#7f8aa6'; g.font = '400 22px Geist, system-ui, sans-serif'; g.textAlign = 'right';
  g.fillText('The sky only draws what it is sure of.', PW - 80, 1426);

  c.toBlob(blob => {
    if (!blob) { toast('This browser could not make the poster.'); return; }
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = `${name.toLowerCase().replace(/\s+/g, '-')}-constellation.png`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`Saved a poster of ${name}`);
  }, 'image/png');
}

// ---------- UI wiring ----------
function closeIntro() {
  if (!S.intro) return;
  S.intro = false;
  document.body.classList.remove('intro-on');
  const el = $('#intro');
  el.classList.add('gone');
  setTimeout(() => { el.hidden = true; }, 650);
}

document.querySelectorAll('[data-src]').forEach(b => b.addEventListener('click', () => pick(b.dataset.src)));
// start fetching the model the moment someone shows interest in the camera or a video
document.querySelectorAll('[data-src="camera"], [data-src="video"]').forEach(b => b.addEventListener('pointerenter', () => { ensureModel().catch(() => {}); }, { once: true }));
$('#intro [data-close]').addEventListener('click', closeIntro);
$('#file').addEventListener('change', e => { const f = e.target.files?.[0]; if (f) useVideo(f); e.target.value = ''; });
$('#bInscribe').addEventListener('click', () => inscribe(S.clock));
$('#bPoster').addEventListener('click', poster);
$('#bNames').addEventListener('click', e => { S.labels = !S.labels; e.currentTarget.setAttribute('aria-pressed', S.labels); });
$('#bSound').addEventListener('click', async e => { const btn = e.currentTarget; try { const on = await sound.toggle(); btn.setAttribute('aria-pressed', on); } catch { toast('Sound is not available in this browser.'); } });
$('#bClear').addEventListener('click', () => { sky.consts = []; sky.slot = 0; store.set('s2s.sky.v1', []); toast('The sky is clear.'); });
const about = $('#about');
$('#bAbout').addEventListener('click', () => { about.hidden = false; about.querySelector('.x').focus(); });
about.addEventListener('click', e => { if (e.target === about || e.target.closest('[data-close]')) about.hidden = true; });

addEventListener('keydown', e => {
  if (e.target.closest('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { about.hidden = true; closeIntro(); }
  else if (k === 'c') pick('camera');
  else if (k === 'v') pick('video');
  else if (k === 'd') pick('demo');
  else if (k === 'i') inscribe(S.clock);
  else if (k === 'p') poster();
  else if (k === 'n') $('#bNames').click();
  else if (k === 'm') $('#bSound').click();
  else if (k === 'g') { S.ghost = !S.ghost; toast(S.ghost ? 'Ghost video on' : 'Ghost video off', 1500); }
});

// cursor stardust and click-to-supernova, for anyone without a camera
let pointer = null;
canvas.addEventListener('pointermove', e => {
  const x = e.clientX * dpr, y = e.clientY * dpr, now = performance.now();
  if (pointer) {
    const dt = Math.max(0.008, (now - pointer.t) / 1000);
    sparks.trail(x, y, (x - pointer.x) / dt, (y - pointer.y) / dt, dpr, 0.8);
  }
  pointer = { x, y, t: now };
});
canvas.addEventListener('pointerleave', () => { pointer = null; });
canvas.addEventListener('pointerdown', e => supernova(e.clientX * dpr, e.clientY * dpr, S.clock));

// drag a video anywhere
const drop = $('#drop');
let dragDepth = 0;
addEventListener('dragenter', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { dragDepth++; drop.hidden = false; } });
addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) drop.hidden = true; });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault(); dragDepth = 0; drop.hidden = true;
  const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith('video/'));
  if (f) useVideo(f); else toast('That is not a video file.');
});

// Debug hook: advance the scene deterministically, e.g. __s2s.step(5) runs five seconds at 60 fps.
window.__s2s = {
  S, trackers: () => trackers, gait, gest, sky, ensureModel, inscribe, poster,
  step(seconds, fps = 60) { let n = last; for (let i = 0; i < seconds * fps; i++) { n += 1000 / fps; tick(n); } },
};
requestAnimationFrame(frame);
