// Reckon: five quick readings of eye and ear, each scored out of 100.
//
// Everything here is pure — the round is drawn from a random source passed in,
// and each score is a function of the reading and the answer — so the checks
// can run it without a browser.

export const TESTS = [
  { id: "count", name: "Count", ask: "How many dots were there?" },
  { id: "angle", name: "Angle", ask: "Turn the hand to the angle asked." },
  { id: "arc", name: "Arc", ask: "Tap where the ball comes down." },
  { id: "tempo", name: "Tempo", ask: "Keep the beat going for four taps." },
  { id: "split", name: "Split", ask: "Mark the fraction along the bar." },
];

// The field every drawn test shares, in SVG units.
export const FIELD = { w: 100, h: 60 };
export const GROUND = 54;
export const ARC_START = { x: 8, y: GROUND };
export const ARC_SHOWN = 0.4; // how much of the flight is seen
export const TEMPO_BEATS = 4; // heard, then the same number tapped

const between = (rnd, lo, hi) => lo + rnd() * (hi - lo);
const whole = (rnd, lo, hi) => Math.floor(between(rnd, lo, hi + 1));
const clampScore = (x) => Math.max(0, Math.min(100, Math.round(x)));

function dots(rnd, n) {
  // spread out, never touching: a dot that lands on another is drawn again
  const out = [];
  let tries = 0;
  while (out.length < n && tries < 5000) {
    tries += 1;
    const p = { x: between(rnd, 4, 96), y: between(rnd, 4, 56) };
    if (out.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 3.4)) out.push(p);
  }
  return out;
}

const FRACTIONS = [];
for (let d = 3; d <= 9; d += 1) for (let n = 1; n < d; n += 1) FRACTIONS.push([n, d]);

// A ball thrown from the left that lands somewhere between the middle and the
// far edge. g is in field units per second squared.
function throwBall(rnd) {
  const time = between(rnd, 1.2, 1.8);
  const land = between(rnd, 45, 94);
  const g = 60;
  return { vx: (land - ARC_START.x) / time, vy: (g * time) / 2, g, time, land };
}

export function arcAt(arc, t) {
  return { x: ARC_START.x + arc.vx * t, y: ARC_START.y - (arc.vy * t - (arc.g * t * t) / 2) };
}

export function newRound(rnd = Math.random) {
  const count = whole(rnd, 14, 64);
  const [num, den] = FRACTIONS[Math.floor(rnd() * FRACTIONS.length)];
  return {
    count: { n: count, dots: dots(rnd, count) },
    angle: { target: whole(rnd, 2, 34) * 10 + whole(rnd, 0, 9) },
    arc: throwBall(rnd),
    tempo: { interval: whole(rnd, 420, 760) },
    split: { num, den },
  };
}

// Each answer, scored. An answer that is off by the stated amount scores zero.
export const SCORE = {
  // 40% off the true count
  count: (spec, guess) => clampScore(100 * (1 - Math.abs(guess - spec.n) / spec.n / 0.4)),
  // 30 degrees either way, measured round the circle
  angle: (spec, deg) => {
    const off = Math.abs((((deg - spec.target) % 360) + 540) % 360 - 180);
    return clampScore(100 * (1 - off / 30));
  },
  // a fifth of the field
  arc: (spec, x) => clampScore(100 * (1 - Math.abs(x - spec.land) / 20)),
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
