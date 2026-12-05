"use client";

import { useEffect, useRef, useState } from "react";
import { FIELD, GROUND, TEMPO_BEATS, TESTS, TRACK_SHOWN, TRACK_START, trackAt } from "../../../lib/perceptle";

const COUNT_SHOWN_MS = 1800;
const CX = 50;
const CY = 30;
const HAND = 24;

// Where a pointer sits in the field's own units, whatever size it is drawn.
function toField(svg, event) {
  const pt = svg.createSVGPoint();
  pt.x = event.clientX;
  pt.y = event.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

function Field({ children, onPointer, svgRef, label }) {
  return (
    <svg
      ref={svgRef}
      className={`pc__field ${onPointer ? "is-live" : ""}`}
      viewBox={`0 0 ${FIELD.w} ${FIELD.h}`}
      role="img"
      aria-label={label}
      onPointerDown={onPointer}>
      <rect className="pc__ground" width={FIELD.w} height={FIELD.h} rx="1.5" />
      {children}
    </svg>
  );
}

/* ---------------------------------------------------------------- count --- */

export function Count({ spec, answer, onAnswer }) {
  const [phase, setPhase] = useState("ready"); // ready | showing | asking
  const [guess, setGuess] = useState("30");
  const [progress, setProgress] = useState(1);
  const inputRef = useRef(null);

  useEffect(() => {
    if (phase !== "showing") return undefined;
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const left = Math.max(0, 1 - (now - start) / COUNT_SHOWN_MS);
      setProgress(left);
      if (left > 0) frame = requestAnimationFrame(tick);
      else setPhase("asking");
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  useEffect(() => {
    if (phase === "asking") inputRef.current?.focus();
  }, [phase]);

  const shown = phase === "showing" || answer != null;
  const parsed = Math.max(1, Math.min(150, Math.round(Number(guess) || 0)));
  const diff = answer != null ? answer - spec.n : 0;

  const submit = (e) => {
    e?.preventDefault();
    if (guess === "" || Number.isNaN(Number(guess))) return;
    onAnswer(parsed);
  };

  return (
    <>
      <Field label={shown ? `${spec.n} dots` : "An empty field"}>
        {shown && spec.dots.map((d, i) => <circle key={i} className="pc__dot" cx={d.x} cy={d.y} r="1.3" />)}
        {phase === "showing" && (
          <rect className="pc__timer" x="2" y={FIELD.h - 2.2} width={(FIELD.w - 4) * progress} height="1" rx="0.5" />
        )}
      </Field>
      {answer != null ? (
        <p className="pc__say">
          Actual: <b>{spec.n}</b> · Your guess: <b>{answer}</b> (
          {diff === 0 ? "exact" : `${diff > 0 ? "+" : ""}${diff}`})
        </p>
      ) : phase === "ready" ? (
        <button type="button" className="key pc__go" onClick={() => setPhase("showing")}>
          Flash dots
        </button>
      ) : phase === "asking" ? (
        <form className="pc__ask" onSubmit={submit}>
          <input
            ref={inputRef}
            className="pc__num"
            type="number"
            min="1"
            max="150"
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            aria-label="How many dots"
          />
          <input
            className="pc__slider"
            type="range"
            min="5"
            max="99"
            value={Math.max(5, Math.min(99, Number(guess) || 30))}
            onChange={(e) => setGuess(e.target.value)}
            aria-label="Dot count slider"
          />
          <button type="submit" className="key">
            Lock in
          </button>
        </form>
      ) : (
        <p className="pc__say">Count them…</p>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- track --- */

const pathOf = (spec, upTo) => {
  const pts = [];
  const steps = 60;
  for (let i = 0; i <= steps; i += 1) {
    const p = trackAt(spec, (upTo * i) / steps);
    pts.push(`${p.x.toFixed(2)},${p.y.toFixed(2)}`);
  }
  return pts.join(" ");
};

export function Track({ spec, answer, onAnswer }) {
  const [phase, setPhase] = useState("ready"); // ready | flying | asking
  const [t, setT] = useState(0);
  const [mark, setMark] = useState(null);
  const svg = useRef(null);

  useEffect(() => {
    if (phase !== "flying") return undefined;
    const until = spec.time * TRACK_SHOWN;
    const start = performance.now();
    let frame;
    const step = (now) => {
      const at = Math.min(until, (now - start) / 1000);
      setT(at);
      if (at < until) frame = requestAnimationFrame(step);
      else setPhase("asking");
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [phase, spec.time]);

  const ball = trackAt(spec, t);
  const live = phase === "asking" && answer == null;

  const aim = (event) => {
    const x = Math.max(4, Math.min(FIELD.w - 4, toField(svg.current, event).x));
    setMark(x);
  };

  const press = (event) => {
    if (!live) return;
    aim(event);
    const up = () => {
      window.removeEventListener("pointermove", aim);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", aim);
    window.addEventListener("pointerup", up);
  };

  const shownMark = answer != null ? answer : mark;

  return (
    <>
      <Field svgRef={svg} onPointer={live ? press : null} label="A ball trajectory">
        <line className="pc__floor" x1="0" y1={GROUND} x2={FIELD.w} y2={GROUND} />
        {phase !== "ready" && <polyline className="pc__trail" points={pathOf(spec, t)} />}
        {phase === "flying" && <circle className="pc__ball" cx={ball.x} cy={ball.y} r="1.6" />}
        {phase === "ready" && <circle className="pc__ball" cx={TRACK_START.x} cy={TRACK_START.y} r="1.6" />}
        {shownMark != null && (
          <g>
            <line className="pc__guess" x1={shownMark} y1={GROUND - 5} x2={shownMark} y2={GROUND + 3} />
            <circle className="pc__pin" cx={shownMark} cy={GROUND} r="1.3" />
          </g>
        )}
        {answer != null && (
          <>
            <polyline className="pc__goalpath" points={pathOf(spec, spec.time)} />
            <circle className="pc__ball" cx={spec.land} cy={GROUND} r="1.7" />
          </>
        )}
      </Field>
      {answer != null ? (
        <p className="pc__say">
          Off by <b>{Math.abs(answer - spec.land).toFixed(1)}</b> units along the floor.
        </p>
      ) : phase === "ready" ? (
        <button type="button" className="key pc__go" onClick={() => setPhase("flying")}>
          Launch ball
        </button>
      ) : phase === "asking" ? (
        <div className="pc__ask">
          <span className="pc__hint">{mark == null ? "Click or drag on the floor to mark" : "Adjust or lock in"}</span>
          <button type="button" className="key" disabled={mark == null} onClick={() => onAnswer(mark)}>
            Lock in
          </button>
        </div>
      ) : (
        <p className="pc__say">Watch the arc…</p>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- angle --- */

const handEnd = (deg, r = HAND) => ({
  x: CX + r * Math.cos((deg * Math.PI) / 180),
  y: CY - r * Math.sin((deg * Math.PI) / 180),
});

// The dial on its own, so the board preview can show one.
export function Dial({ deg, target = null, svgRef, onPointer }) {
  const hand = handEnd(deg);
  const goal = target == null ? null : handEnd(target);
  return (
    <Field svgRef={svgRef} onPointer={onPointer} label="An angle dial">
      <circle className="pc__rim" cx={CX} cy={CY} r={HAND + 2} />
      <line className="pc__ref" x1={CX} y1={CY} x2={CX + HAND + 2} y2={CY} />
      {goal && <line className="pc__goal" x1={CX} y1={CY} x2={goal.x} y2={goal.y} />}
      <line className="pc__hand" x1={CX} y1={CY} x2={hand.x} y2={hand.y} />
      <circle className="pc__pin" cx={CX} cy={CY} r="1.4" />
    </Field>
  );
}

export function Angle({ spec, answer, onAnswer }) {
  const [deg, setDeg] = useState(0);
  const svg = useRef(null);
  const live = answer == null;

  const aim = (event) => {
    const p = toField(svg.current, event);
    setDeg(Math.round(((Math.atan2(CY - p.y, p.x - CX) * 180) / Math.PI + 360) % 360));
  };

  const press = (event) => {
    if (!live) return;
    aim(event);
    const up = () => {
      window.removeEventListener("pointermove", aim);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", aim);
    window.addEventListener("pointerup", up);
  };

  const off =
    answer != null ? Math.abs((((answer - spec.target) % 360) + 540) % 360 - 180) : 0;

  return (
    <>
      <Dial deg={answer ?? deg} target={live ? null : spec.target} svgRef={svg} onPointer={live ? press : null} />
      {live ? (
        <div className="pc__ask">
          <span className="pc__value">Target: {spec.target}°</span>
          <button type="button" className="key" onClick={() => onAnswer(deg)}>
            Lock in
          </button>
        </div>
      ) : (
        <p className="pc__say">
          Target: <b>{spec.target}°</b> · Your angle: <b>{answer}°</b> ({off}° off)
        </p>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- tempo --- */

const LEAD_MS = 150; // the first click is scheduled this far ahead

function click(ctx, at, high) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = high ? 1320 : 880;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.3, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + 0.1);
}

export function Tempo({ spec, answer, onAnswer }) {
  const [phase, setPhase] = useState("ready"); // ready | hearing | tapping
  const [beat, setBeat] = useState(-1);
  const [taps, setTaps] = useState([]);
  const t0 = useRef(0);
  const ctx = useRef(null);
  const sent = useRef(false);

  const begin = () => {
    try {
      ctx.current = ctx.current || new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.current.currentTime + LEAD_MS / 1000;
      for (let i = 0; i < TEMPO_BEATS; i += 1) click(ctx.current, now + (i * spec.interval) / 1000, i === 0);
    } catch {
      /* no sound: the pulse still shows the beat */
    }
    t0.current = performance.now() + LEAD_MS;
    setTaps([]);
    setPhase("hearing");
  };

  // the pulse, one flash per heard beat, then the floor is yours
  useEffect(() => {
    if (phase !== "hearing") return undefined;
    const ids = [];
    for (let i = 0; i < TEMPO_BEATS; i += 1) {
      ids.push(setTimeout(() => setBeat(i), LEAD_MS + i * spec.interval));
      ids.push(setTimeout(() => setBeat(-1), LEAD_MS + i * spec.interval + 120));
    }
    ids.push(setTimeout(() => setPhase("tapping"), LEAD_MS + (TEMPO_BEATS - 0.5) * spec.interval));
    return () => ids.forEach(clearTimeout);
  }, [phase, spec.interval]);

  // four taps end it; so does stopping, scored on what was given
  useEffect(() => {
    if (phase !== "tapping" || sent.current) return undefined;
    if (taps.length >= TEMPO_BEATS) {
      sent.current = true;
      onAnswer(taps.slice(0, TEMPO_BEATS));
      return undefined;
    }
    const id = setTimeout(() => {
      sent.current = true;
      onAnswer(taps);
    }, t0.current + (2 * TEMPO_BEATS + 1) * spec.interval - performance.now());
    return () => clearTimeout(id);
  }, [phase, taps, spec.interval, onAnswer]);

  const tap = () => {
    if (phase !== "tapping" || answer != null) return;
    setTaps((current) => [...current, performance.now() - t0.current]);
  };

  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => {
    const onKey = (event) => {
      if (event.code !== "Space" || event.repeat) return;
      event.preventDefault();
      tapRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => () => ctx.current?.close?.(), []);

  const offs =
    answer &&
    Array.from({ length: TEMPO_BEATS }, (_, i) =>
      answer[i] == null ? null : Math.round(answer[i] - (TEMPO_BEATS + i) * spec.interval)
    );

  return (
    <>
      <Field label="The beat" onPointer={phase === "tapping" && answer == null ? tap : null}>
        {Array.from({ length: TEMPO_BEATS * 2 }, (_, i) => {
          const heard = i < TEMPO_BEATS;
          const lit = heard ? beat === i : (answer ? answer.length : taps.length) > i - TEMPO_BEATS;
          return (
            <circle
              key={i}
              className={`pc__beat ${heard ? "is-heard" : ""} ${lit ? "is-lit" : ""}`}
              cx={13.9 + i * 10.3}
              cy={30}
              r="3.4"
            />
          );
        })}
      </Field>
      {answer != null ? (
        <p className="pc__say">
          {spec.bpm} BPM · Offsets:{" "}
          {offs.map((o) => (o == null ? "—" : `${o > 0 ? "+" : ""}${o}ms`)).join(", ")}
        </p>
      ) : phase === "ready" ? (
        <button type="button" className="key pc__go" onClick={begin}>
          Start beat
        </button>
      ) : (
        <button type="button" className="key pc__tap" onPointerDown={tap} disabled={phase !== "tapping"}>
          {phase === "tapping" ? `Tap (${taps.length}/${TEMPO_BEATS}) or Space` : "Listen…"}
        </button>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- split --- */

const BAR_FROM = 8;
const BAR_TO = 92;

export function Split({ spec, answer, onAnswer }) {
  const [at, setAt] = useState(null);
  const svg = useRef(null);
  const live = answer == null;
  const xOf = (pct) => BAR_FROM + ((BAR_TO - BAR_FROM) * pct) / 100;

  const aim = (event) => {
    const x = toField(svg.current, event).x;
    setAt(Math.max(0, Math.min(100, ((x - BAR_FROM) / (BAR_TO - BAR_FROM)) * 100)));
  };

  const press = (event) => {
    if (!live) return;
    aim(event);
    const up = () => {
      window.removeEventListener("pointermove", aim);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", aim);
    window.addEventListener("pointerup", up);
  };

  const shown = live ? at : answer;
  const truth = (100 * spec.num) / spec.den;

  return (
    <>
      <Field svgRef={svg} onPointer={live ? press : null} label="A bar to split">
        <rect className="pc__bar" x={BAR_FROM} y="26" width={BAR_TO - BAR_FROM} height="8" rx="1" />
        {shown != null && (
          <rect className="pc__fill" x={BAR_FROM} y="26" width={xOf(shown) - BAR_FROM} height="8" rx="1" />
        )}
        {shown != null && <line className="pc__guess" x1={xOf(shown)} y1="22" x2={xOf(shown)} y2="38" />}
        {!live && <line className="pc__goal" x1={xOf(truth)} y1="20" x2={xOf(truth)} y2="40" />}
      </Field>
      {live ? (
        <div className="pc__ask">
          <span className="pc__value">
            Target: {spec.num}/{spec.den}
          </span>
          <button type="button" className="key" disabled={at == null} onClick={() => onAnswer(at)}>
            Lock in
          </button>
        </div>
      ) : (
        <p className="pc__say">
          Target: <b>{truth.toFixed(1)}%</b> ({spec.num}/{spec.den}) · Yours: <b>{answer.toFixed(1)}%</b>
        </p>
      )}
    </>
  );
}

/* ---------------------------------------------------------- radar chart --- */

export function RadarChart({ scores }) {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 76;
  const n = TESTS.length;

  const pointAt = (i, r) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };

  const ringPoints = (pct) =>
    Array.from({ length: n }, (_, i) => pointAt(i, (maxR * pct) / 100).map((v) => v.toFixed(1)).join(",")).join(" ");

  const dataPoints = TESTS.map((_, i) =>
    pointAt(i, (maxR * Math.max(4, scores[i] ?? 0)) / 100)
      .map((v) => v.toFixed(1))
      .join(",")
  ).join(" ");

  return (
    <svg className="pc__radar" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Five-sense radar chart">
      {[25, 50, 75, 100].map((pct) => (
        <polygon key={pct} className="pc__radar-ring" points={ringPoints(pct)} />
      ))}
      {TESTS.map((_, i) => {
        const [x, y] = pointAt(i, maxR);
        return <line key={i} className="pc__radar-axis" x1={cx} y1={cy} x2={x} y2={y} />;
      })}
      <polygon className="pc__radar-fill" points={dataPoints} />
      {TESTS.map((t, i) => {
        const [vx, vy] = pointAt(i, (maxR * Math.max(4, scores[i] ?? 0)) / 100);
        const [lx, ly] = pointAt(i, maxR + 22);
        return (
          <g key={t.id}>
            <circle className="pc__radar-dot" cx={vx} cy={vy} r="3.5" />
            <text className="pc__radar-label" x={lx} y={ly - 4} textAnchor="middle" dominantBaseline="central">
              {t.name}
            </text>
            <text className="pc__radar-score" x={lx} y={ly + 8} textAnchor="middle" dominantBaseline="central">
              {scores[i] ?? 0}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
