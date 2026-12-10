// Shared constants: which landmarks become stars, how they connect, what they are called.

export const DECIDE = 2, PEND = 1, ABSTAIN = 0;

// Virtual joints (not stars, only line endpoints)
export const NECK = 33, PELVIS = 34;

// MediaPipe Pose landmark indices that become stars
export const STAR_IDS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];

export const BONES = [
  [0, NECK], [11, 12],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 31],
  [24, 26], [26, 28], [28, 32],
];

// Which joint each star measures its bone length against (anatomical evidence)
export const PARENT = {
  0: NECK, 11: 12, 12: 11, 13: 11, 14: 12, 15: 13, 16: 14,
  23: 24, 24: 23, 25: 23, 26: 24, 27: 25, 28: 26, 31: 27, 32: 28,
};

// Nakshatras, the lunar mansions of Indian astronomy: [name, body part, meaning]
export const STARS = {
  0: ['Mrigashira', 'head', "the deer's head"],
  11: ['Punarvasu', 'left shoulder', 'return of the light'],
  12: ['Pushya', 'right shoulder', 'the nourisher'],
  13: ['Purva Ashadha', 'left elbow', 'the early unconquered'],
  14: ['Uttara Ashadha', 'right elbow', 'the later unconquered'],
  15: ['Hasta', 'left wrist', 'the hand'],
  16: ['Chitra', 'right wrist', 'the bright one'],
  23: ['Purva Phalguni', 'left hip', 'the former red one'],
  24: ['Uttara Phalguni', 'right hip', 'the latter red one'],
  25: ['Purva Bhadrapada', 'left knee', 'the former lucky feet'],
  26: ['Uttara Bhadrapada', 'right knee', 'the latter lucky feet'],
  27: ['Mula', 'left ankle', 'the root'],
  28: ['Jyeshtha', 'right ankle', 'the eldest'],
  31: ['Ashvini', 'left toes', 'the first'],
  32: ['Revati', 'right toes', 'the last'],
};

// Routing thresholds, carried over from "Knowing When Not to Decide" (Table III)
export const RULES = { decideBel: 0.75, conflict: 0.30, pendPl: 0.55 };
