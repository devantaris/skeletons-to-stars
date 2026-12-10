// A synthetic performer: walks a gait cycle, turns, holds a pose, claps, dances.
// It emits MediaPipe-shaped landmarks, including realistic dips in visibility when
// limbs pass behind the body, so the whole belief pipeline runs on it unchanged.

const D2R = Math.PI / 180;
const LOOP = 26;
const lerp = (a, b, t) => a + (b - a) * t;
const ss = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      return lerp(v0, v1, ss((t - t0) / (t1 - t0)));
    }
  }
  return keys[keys.length - 1][1];
}

const KEYS = {
  walk: [[0, 1], [8.5, 1], [10, 0], [23.5, 0], [25, 1], [26, 1]],
  yaw: [[0, 58], [8.5, 58], [10.5, 0], [23, 0], [25.5, 58], [26, 58]],
  raise: [[0, 0], [10.6, 0], [12, 1], [14.9, 1], [15.6, 0], [26, 0]],
  tee: [[0, 0], [14.9, 0], [15.6, 1], [16.0, 1], [16.3, 0], [26, 0]],
  clap: [[0, 0], [16.0, 0], [16.35, 1], [16.75, 1], [17.2, 0], [26, 0]],
  dance: [[0, 0], [17, 0], [18, 1], [22.6, 1], [23.5, 0], [26, 0]],
};

const dirLeg = a => [0, -Math.cos(a), Math.sin(a)];
// arm direction from abduction a (frontal plane) and flexion f (forward), side s
const dirArm = (a, f, s) => [s * Math.sin(a), -Math.cos(a) * Math.cos(f), Math.cos(a) * Math.sin(f)];
const add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];

export function demoPose(T, aspect) {
  const k = Math.floor(T / LOOP), t = T - k * LOOP;
  const walk = track(KEYS.walk, t), yaw = track(KEYS.yaw, t) * D2R, clap = track(KEYS.clap, t), dance = track(KEYS.dance, t);
  let raise = track(KEYS.raise, t), tee = track(KEYS.tee, t);
  if (k % 2) { tee = Math.max(raise, tee); raise = 0; }        // odd loops hold wings instead of arms up

  const w = 2 * Math.PI * 0.9 * T;                              // stride phase: 108 steps per minute
  const dp = 2 * Math.PI * 0.55 * T;                            // dance phase
  const breath = Math.sin(T * 1.6) * 0.004;
  const pel = [dance * 0.05 * Math.sin(dp), walk * 0.012 * Math.cos(2 * w) - dance * (0.02 + 0.02 * Math.abs(Math.sin(dp * 2))) + breath, 0];
  const P = {};

  for (const s of [1, -1]) {
    const L = s > 0;                                            // person's left
    const ph = w + (L ? 0 : Math.PI);
    const dps = dp + (L ? 0 : Math.PI);
    // legs
    const th = (walk * 24 * Math.sin(ph) + dance * (10 + 8 * Math.sin(dps * 2))) * D2R;
    const kn = (walk * (6 + 52 * Math.max(0, Math.cos(ph - 0.35)) ** 2) + dance * (18 + 14 * Math.sin(dp * 2)) + 3) * D2R;
    const hip = [pel[0] + s * 0.085, pel[1], pel[2]];
    const knee = add(hip, dirLeg(th), 0.245);
    const sa = th - kn;
    const ankle = add(knee, dirLeg(sa), 0.245);
    const toe = [ankle[0], ankle[1] + 0.1 * Math.sin(sa) - 0.02, ankle[2] + 0.1 * Math.cos(sa)];
    // arms
    const lean = dance * 0.03 * Math.sin(dp);
    const sh = [pel[0] * 0.6 + lean + s * 0.12, 0.30 + pel[1] * 0.8, s * 0.02 * Math.sin(w) * walk];
    let ab = 7 + dance * (60 + 45 * Math.sin(dps));
    let fl = walk * 20 * Math.sin(ph + Math.PI) + dance * 15;
    let el = walk * (18 + 10 * Math.max(0, Math.sin(ph + Math.PI))) + dance * (35 + 35 * Math.sin(dp * 2 + (L ? 0 : 1.5)));
    ab = lerp(ab, 90, tee); fl = lerp(fl, 0, tee); el = lerp(el, 4, tee);
    ab = lerp(ab, 168, raise); fl = lerp(fl, 6, raise); el = lerp(el, 8, raise);
    let elbow = add(sh, dirArm(ab * D2R, fl * D2R, s), 0.17);
    let wrist = add(elbow, dirArm(ab * D2R, (fl + el) * D2R, s), 0.16);
    if (clap > 0) {
      elbow = elbow.map((v, i) => lerp(v, [s * 0.1, 0.2 + pel[1], 0.14][i], clap));
      wrist = wrist.map((v, i) => lerp(v, [s * 0.012, 0.27 + pel[1], 0.3][i], clap));
    }
    const ids = L ? [11, 13, 15, 23, 25, 27, 31] : [12, 14, 16, 24, 26, 28, 32];
    [sh, elbow, wrist, hip, knee, ankle, toe].forEach((p, i) => { P[ids[i]] = p; });
  }
  P[0] = [pel[0] * 0.5 + dance * 0.03 * Math.sin(dp), 0.43 + pel[1] * 0.8, 0.055];

  // project: yaw about the vertical axis, orthographic, into a frame with the screen's aspect
  const cy = Math.cos(yaw), sy = Math.sin(yaw), S = 0.6 * Math.min(1, aspect / 0.62);   // fit outstretched arms on portrait screens
  const out = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
  const pelX = pel[0] * cy;
  const glitchBucket = Math.floor(T / 4.3), glitchOn = T - glitchBucket * 4.3 < 0.45;
  const glitchId = [15, 16, 27, 28][Math.floor(hash(glitchBucket) * 4)];

  for (const id in P) {
    const [X, Y, Z] = P[id];
    const Xp = X * cy + Z * sy, Zp = -X * sy + Z * cy;
    let vis = 0.985;
    const side = [11, 13, 15, 23, 25, 27, 31].includes(+id) ? 1 : [12, 14, 16, 24, 26, 28, 32].includes(+id) ? -1 : 0;
    const far = Math.max(0, side * sy);
    if (far > 0) {
      const behind = 1 - ss((Math.abs(Xp - pelX) - 0.08) / 0.1);    // overlap with the torso silhouette
      const isArm = [13, 15, 14, 16].includes(+id);
      vis -= far * (isArm ? 0.95 : 0.55) * behind;
    }
    let jx = 0, jy = 0;
    if (glitchOn && +id === glitchId) { vis = 0.06; jx = (Math.random() - 0.5) * 0.05; jy = (Math.random() - 0.5) * 0.05; }
    const noise = (1 - vis) * 0.012;
    jx += (Math.random() - 0.5) * noise; jy += (Math.random() - 0.5) * noise;
    out[id] = {
      x: 0.5 + (Xp * S) / aspect + jx,
      y: 0.53 - Y * S + jy,
      z: -Zp,
      visibility: Math.max(0.01, Math.min(0.999, vis)),
    };
  }
  return out;
}
