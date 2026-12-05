// Perceptle: five quick readings of eye and ear, each scored out of 100.
//
// Everything here is pure — the round is drawn from a random source passed in,
// and each score is a function of the reading and the answer — so the checks
// can run it without a browser.

export const TESTS = [
  { id: "count", name: "Count", ask: "How many dots flashed?" },
  { id: "track", name: "Track", ask: "Mark where the ball will land." },
  { id: "angle", name: "Angle", ask: "Set the angle to the target." },
  { id: "tempo", name: "Tempo", ask: "Keep the beat going in silence." },
  { id: "split", name: "Split", ask: "Divide the bar at the fraction." },
];

// The field every drawn test shares, in SVG units.
export const FIELD = { w: 100, h: 60 };
export const GROUND = 54;
export const TRACK_START = { x: 8, y: GROUND };
export const TRACK_SHOWN = 0.42; // how much of the flight is seen
export const TEMPO_BEATS = 4; // heard, then the same number tapped

const between = (rnd, lo, hi) => lo + rnd() * (hi - lo);
const whole = (rnd, lo, hi) => Math.floor(between(rnd, lo, hi + 1));
const clampScore = (x) => Math.max(0, Math.min(100, Math.round(x)));

export function utcDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

// FNV-1a hash + mulberry32 for deterministic daily puzzles.
export function seededRng(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dots(rnd, n) {
  // spread out, never touching: a dot that lands on another is drawn again
  const out = [];
  let tries = 0;
  while (out.length < n && tries < 5000) {
    tries += 1;
    const p = { x: between(rnd, 5, 95), y: between(rnd, 5, 55) };
    if (out.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 3.4)) out.push(p);
  }
  return out;
}

const FRACTIONS = [];
for (let d = 3; d <= 9; d += 1) for (let n = 1; n < d; n += 1) FRACTIONS.push([n, d]);

// A ball thrown from the left that lands somewhere between the middle and the
// far edge. g is in field units per second squared.
function throwBall(rnd) {
  const time = between(rnd, 1.25, 1.85);
  const land = between(rnd, 45, 93);
  const g = 60;
  return { vx: (land - TRACK_START.x) / time, vy: (g * time) / 2, g, time, land };
}

export function trackAt(track, t) {
  return { x: TRACK_START.x + track.vx * t, y: TRACK_START.y - (track.vy * t - (track.g * t * t) / 2) };
}

export function newRound(rnd = Math.random) {
  const count = whole(rnd, 16, 68);
  const [num, den] = FRACTIONS[Math.floor(rnd() * FRACTIONS.length)];
  const interval = whole(rnd, 420, 750);
  return {
    count: { n: count, dots: dots(rnd, count) },
    track: throwBall(rnd),
    angle: { target: whole(rnd, 15, 345) },
    tempo: { interval, bpm: Math.round(60000 / interval) },
    split: { num, den },
  };
}

export function dailyRound(dateKey = utcDateKey()) {
  return newRound(seededRng(`perceptle:${dateKey}`));
}

// Each answer, scored. An answer that is off by the stated amount scores zero.
export const SCORE = {
  // 40% off the true count
  count: (spec, guess) => clampScore(100 * (1 - Math.abs(guess - spec.n) / spec.n / 0.4)),
  // a fifth of the field
  track: (spec, x) => clampScore(100 * (1 - Math.abs(x - spec.land) / 20)),
  // 30 degrees either way, measured round the circle
  angle: (spec, deg) => {
    const off = Math.abs((((deg - spec.target) % 360) + 540) % 360 - 180);
    return clampScore(100 * (1 - off / 30));
  },
  // taps are ms after the first heard beat; each is judged against its own
  // beat, and a missing tap counts as a whole interval off
  tempo: (spec, taps) => {
    let off = 0;
    for (let i = 0; i < TEMPO_BEATS; i += 1) {
      const due = (TEMPO_BEATS + i) * spec.interval;
      off += taps[i] == null ? spec.interval : Math.abs(taps[i] - due);
    }
    return clampScore(100 * (1 - off / TEMPO_BEATS / (spec.interval * 0.3)));
  },
  // 12 points along a bar of 100
  split: (spec, at) => clampScore(100 * (1 - Math.abs(at - (100 * spec.num) / spec.den) / 12)),
};

export function total(scores) {
  return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
}

export function grade(score) {
  if (score >= 95) return "S";
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  if (score >= 40) return "D";
  return "F";
}

export function formatShareText({ dateKey, mode, score, scores }) {
  const header = mode === "daily" ? `Perceptle ${dateKey}` : "Perceptle Unlimited";
  const rows = TESTS.map((t, i) => {
    const s = scores[i] ?? 0;
    const filled = Math.round(s / 20);
    const bar = "■".repeat(filled) + "□".repeat(5 - filled);
    return `${t.name.padEnd(6, " ")} ${bar} ${s}`;
  });
  return `${header} — ${score}/100 (${grade(score)})\n\n${rows.join("\n")}`;
}
