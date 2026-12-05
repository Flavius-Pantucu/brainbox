"use client";

import { useEffect, useRef, useState } from "react";
import { ARC_SHOWN, ARC_START, FIELD, GROUND, TEMPO_BEATS, arcAt } from "../../../lib/reckon";

const COUNT_SHOWN_MS = 1500;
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
      className={`rk__field ${onPointer ? "is-live" : ""}`}
      viewBox={`0 0 ${FIELD.w} ${FIELD.h}`}
      role="img"
      aria-label={label}
      onPointerDown={onPointer}>
      <rect className="rk__ground" width={FIELD.w} height={FIELD.h} rx="1.5" />
      {children}
    </svg>
  );
}

/* ---------------------------------------------------------------- count --- */

export function Count({ spec, answer, onAnswer }) {
  const [phase, setPhase] = useState("ready"); // ready | showing | asking
  const [guess, setGuess] = useState(30);

  useEffect(() => {
    if (phase !== "showing") return undefined;
    const id = setTimeout(() => setPhase("asking"), COUNT_SHOWN_MS);
    return () => clearTimeout(id);
  }, [phase]);

  const shown = phase === "showing" || answer != null;

  return (
    <>
      <Field label={shown ? `${spec.n} dots` : "An empty field"}>
        {shown && spec.dots.map((d, i) => <circle key={i} className="rk__dot" cx={d.x} cy={d.y} r="1.3" />)}
      </Field>
      {answer != null ? (
        <p className="rk__say">
          There were <b>{spec.n}</b>. You said {answer}.
        </p>
      ) : phase === "ready" ? (
        <button type="button" className="key rk__go" onClick={() => setPhase("showing")}>
          Show the dots
        </button>
      ) : phase === "asking" ? (
        <div className="rk__ask">
          <input
            className="rk__slider"
            type="range"
            min="5"
            max="99"
            value={guess}
            onChange={(e) => setGuess(Number(e.target.value))}
            aria-label="How many dots"
          />
          <span className="rk__value">{guess}</span>
          <button type="button" className="key" onClick={() => onAnswer(guess)}>
            Lock it
          </button>
        </div>
      ) : (
        <p className="rk__say">Look…</p>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- angle --- */

const handEnd = (deg, r = HAND) => ({
  x: CX + r * Math.cos((deg * Math.PI) / 180),
  y: CY - r * Math.sin((deg * Math.PI) / 180),
});

// The dial on its own, so the board can show one.
export function Dial({ deg, target = null, svgRef, onPointer }) {
  const hand = handEnd(deg);
  const goal = target == null ? null : handEnd(target);
  return (
    <Field svgRef={svgRef} onPointer={onPointer} label="A dial">
      <circle className="rk__rim" cx={CX} cy={CY} r={HAND + 2} />
      <line className="rk__ref" x1={CX} y1={CY} x2={CX + HAND + 2} y2={CY} />
      {goal && <line className="rk__goal" x1={CX} y1={CY} x2={goal.x} y2={goal.y} />}
      <line className="rk__hand" x1={CX} y1={CY} x2={hand.x} y2={hand.y} />
      <circle className="rk__pin" cx={CX} cy={CY} r="1.4" />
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

  return (
    <>
      <Dial deg={deg} target={live ? null : spec.target} svgRef={svg} onPointer={live ? press : null} />
      {live ? (
        <div className="rk__ask">
          <span className="rk__value">Set {spec.target}°</span>
          <button type="button" className="key" onClick={() => onAnswer(deg)}>
            Lock it
          </button>
        </div>
      ) : (
        <p className="rk__say">
          Asked <b>{spec.target}°</b>, you set {answer}°.
        </p>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ arc --- */

const pathOf = (spec, upTo) => {
  const pts = [];
  const steps = 60;
  for (let i = 0; i <= steps; i += 1) {
    const p = arcAt(spec, (upTo * i) / steps);
    pts.push(`${p.x.toFixed(2)},${p.y.toFixed(2)}`);
  }
  return pts.join(" ");
};

export function Arc({ spec, answer, onAnswer }) {
  const [phase, setPhase] = useState("ready"); // ready | flying | asking
  const [t, setT] = useState(0);
  const svg = useRef(null);

  useEffect(() => {
    if (phase !== "flying") return undefined;
    const until = spec.time * ARC_SHOWN;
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

  const ball = arcAt(spec, t);
  const live = phase === "asking" && answer == null;
  const pick = (event) => {
    onAnswer(Math.max(0, Math.min(FIELD.w, toField(svg.current, event).x)));
  };

  return (
    <>
      <Field svgRef={svg} onPointer={live ? pick : null} label="A throw">
        <line className="rk__floor" x1="0" y1={GROUND} x2={FIELD.w} y2={GROUND} />
        {phase !== "ready" && <polyline className="rk__trail" points={pathOf(spec, t)} />}
        {phase === "flying" && <circle className="rk__ball" cx={ball.x} cy={ball.y} r="1.6" />}
        {phase === "ready" && <circle className="rk__ball" cx={ARC_START.x} cy={ARC_START.y} r="1.6" />}
        {answer != null && (
          <>
            <polyline className="rk__goalpath" points={pathOf(spec, spec.time)} />
            <circle className="rk__ball" cx={spec.land} cy={GROUND} r="1.6" />
            <line className="rk__guess" x1={answer} y1={GROUND - 5} x2={answer} y2={GROUND + 3} />
          </>
        )}
      </Field>
      {answer != null ? (
        <p className="rk__say">The dashed line is the real flight; your mark is the tick.</p>
      ) : phase === "ready" ? (
        <button type="button" className="key rk__go" onClick={() => setPhase("flying")}>
          Throw
        </button>
      ) : (
        <p className="rk__say">{phase === "asking" ? "Tap the ground where it lands." : "Watch…"}</p>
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
      <Field label="The beat">
        {Array.from({ length: TEMPO_BEATS * 2 }, (_, i) => {
          const heard = i < TEMPO_BEATS;
          const lit = heard ? beat === i : taps.length > i - TEMPO_BEATS;
          return (
            <circle
              key={i}
              className={`rk__beat ${heard ? "is-heard" : ""} ${lit ? "is-lit" : ""}`}
              cx={13.9 + i * 10.3}
              cy={30}
              r="3.4"
            />
          );
        })}
      </Field>
      {answer != null ? (
        <p className="rk__say">
          Off by {offs.map((o) => (o == null ? "—" : `${o > 0 ? "+" : ""}${o} ms`)).join(", ")}.
        </p>
      ) : phase === "ready" ? (
        <button type="button" className="key rk__go" onClick={begin}>
          Start the beat
        </button>
      ) : (
        <button type="button" className="key rk__tap" onPointerDown={tap} disabled={phase !== "tapping"}>
          {phase === "tapping" ? "Tap (or Space)" : "Listen…"}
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

  const press = (event) => {
    const x = toField(svg.current, event).x;
    setAt(Math.max(0, Math.min(100, ((x - BAR_FROM) / (BAR_TO - BAR_FROM)) * 100)));
  };

  const shown = live ? at : answer;
  const truth = (100 * spec.num) / spec.den;

  return (
    <>
      <Field svgRef={svg} onPointer={live ? press : null} label="A bar to split">
        <rect className="rk__bar" x={BAR_FROM} y="26" width={BAR_TO - BAR_FROM} height="8" rx="1" />
        {shown != null && (
          <rect className="rk__fill" x={BAR_FROM} y="26" width={xOf(shown) - BAR_FROM} height="8" rx="1" />
        )}
        {shown != null && <line className="rk__guess" x1={xOf(shown)} y1="22" x2={xOf(shown)} y2="38" />}
        {!live && <line className="rk__goal" x1={xOf(truth)} y1="20" x2={xOf(truth)} y2="40" />}
      </Field>
      {live ? (
        <div className="rk__ask">
          <span className="rk__value">
            Mark {spec.num}/{spec.den}
          </span>
          <button type="button" className="key" disabled={at == null} onClick={() => onAnswer(at)}>
            Lock it
          </button>
        </div>
      ) : (
        <p className="rk__say">
          {spec.num}/{spec.den} sits at the dashed line.
        </p>
      )}
    </>
  );
}
