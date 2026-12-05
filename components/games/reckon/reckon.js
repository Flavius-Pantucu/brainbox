"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SCORE, TESTS, grade, newRound, total } from "../../../lib/reckon";
import { Angle, Arc, Count, Split, Tempo } from "./tests";
import { Verdict } from "../../board/verdict";
import { Replay } from "../../board/icons";

const SURFACE = { count: Count, angle: Angle, arc: Arc, tempo: Tempo, split: Split };

// One round is the five tests in order; rounds run on for as long as you like.
export default function Reckon({ onResult }) {
  const [round, setRound] = useState(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [dismissed, setDismissed] = useState(false);
  const [best, setBest] = useState(null);
  const [dealt, setDealt] = useState(0);
  const startedAt = useRef(0);

  // drawn after mount, never on the server
  const deal = useCallback(() => {
    setRound(newRound());
    setStep(0);
    setAnswers([]);
    setDismissed(false);
    setDealt((n) => n + 1);
    startedAt.current = Date.now();
  }, []);

  useEffect(() => deal(), [deal]);

  const scores = round ? answers.map((a, i) => SCORE[TESTS[i].id](round[TESTS[i].id], a)) : [];
  const answered = answers.length > step;
  const done = answers.length === TESTS.length;
  const score = total(scores);

  const onAnswer = useCallback(
    (value) => setAnswers((current) => (current.length === step ? [...current, value] : current)),
    [step]
  );

  useEffect(() => {
    if (!done) return;
    setBest((b) => (b == null ? score : Math.max(b, score)));
    onResult?.({
      outcome: "played",
      durationMs: Date.now() - startedAt.current,
      meta: { score, grade: grade(score), scores },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  if (!round) return null;

  const test = TESTS[step];
  const Surface = SURFACE[test.id];

  return (
    <div className="rk">
      <div className="rk__main">
        <ol className="rk__steps" aria-label="The five tests">
          {TESTS.map((t, i) => (
            <li
              key={t.id}
              className={`rk__step ${i === step ? "is-now" : ""} ${i < answers.length ? "is-done" : ""}`}>
              <span>{t.name}</span>
              <b>{i < answers.length ? scores[i] : "—"}</b>
            </li>
          ))}
        </ol>

        <div className="rk__stage">
          <p className="rk__prompt">{test.ask}</p>
          {/* keyed by round and step, so every test starts from a clean state */}
          <Surface
            key={`${dealt}-${step}`}
            spec={round[test.id]}
            answer={answers[step] ?? null}
            onAnswer={onAnswer}
          />

          {answered && (
            <div className="rk__result">
              <span className="rk__score">{scores[step]}</span>
              {!done && (
                <button type="button" className="key" onClick={() => setStep((s) => s + 1)}>
                  Next: {TESTS[step + 1].name}
                </button>
              )}
              {done && (
                <button type="button" className="key" onClick={deal}>
                  Another round
                </button>
              )}
            </div>
          )}

          <Verdict
            open={done && !dismissed}
            tone={score >= 70 ? "won" : "neutral"}
            title={`${score} · grade ${grade(score)}`}
            line={TESTS.map((t, i) => `${t.name} ${scores[i]}`).join(" · ")}
            actions={[{ label: "Another round", onClick: deal }]}
            onClose={() => setDismissed(true)}
          />
        </div>
      </div>

      <div className="rk__side">
        <div className="readout">
          <div className="readout__item">
            <span className="readout__label">Test</span>
            <span className="readout__value">
              {step + 1}/{TESTS.length}
            </span>
          </div>
          <div className="readout__item">
            <span className="readout__label">Round</span>
            <span className="readout__value">{answers.length ? score : "—"}</span>
          </div>
          <div className="readout__item">
            <span className="readout__label">Best</span>
            <span className="readout__value">{best ?? "—"}</span>
          </div>
        </div>

        <div className="tools">
          <button type="button" className="tool rk__new" onClick={deal}>
            <Replay size={18} />
            <span>New round</span>
          </button>
        </div>

        <p className="chalk chalk--tight">
          Five quick readings of eye and ear: count a flash of dots, set an angle by feel, call
          where a throw lands, hold a beat after it stops, and split a bar by a fraction. Each is
          scored out of 100; the round is their average, graded S down to F. Turn sound on for
          Tempo.
        </p>
      </div>
    </div>
  );
}
