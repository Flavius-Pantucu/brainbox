"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SCORE,
  TESTS,
  dailyRound,
  formatShareText,
  grade,
  newRound,
  total,
  utcDateKey,
} from "../../../lib/perceptle";
import { Angle, Count, RadarChart, Split, Tempo, Track } from "./tests";
import { Replay } from "../../board/icons";

const SURFACE = { count: Count, track: Track, angle: Angle, tempo: Tempo, split: Split };
const STORAGE_KEY = "brainbox.perceptle.v1";

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { streak: 0, lastDate: null, played: 0, best: null, daily: null };
  } catch {
    return { streak: 0, lastDate: null, played: 0, best: null, daily: null };
  }
}

function saveStore(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* ignore storage quota errors */
  }
}

function prevUtcDate(dateKey) {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Perceptle: five quick readings of eye and ear in Daily or Unlimited mode.
export default function Perceptle({ onResult }) {
  const [mode, setMode] = useState("daily"); // daily | unlimited
  const [dateKey, setDateKey] = useState("");
  const [round, setRound] = useState(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [showSummary, setShowSummary] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stats, setStats] = useState({ streak: 0, lastDate: null, played: 0, best: null, daily: null });
  const [dealt, setDealt] = useState(0);
  const startedAt = useRef(0);
  const reportedRef = useRef(false);

  const startDaily = useCallback((existingStore) => {
    const today = utcDateKey();
    const store = existingStore ?? loadStore();
    setMode("daily");
    setDateKey(today);
    setRound(dailyRound(today));
    setCopied(false);

    if (store.daily && store.daily.dateKey === today && store.daily.answers?.length === TESTS.length) {
      setAnswers(store.daily.answers);
      setStep(TESTS.length - 1);
      setShowSummary(true);
      reportedRef.current = true;
    } else {
      setAnswers([]);
      setStep(0);
      setShowSummary(false);
      reportedRef.current = false;
    }
    setDealt((n) => n + 1);
    startedAt.current = Date.now();
  }, []);

  const startUnlimited = useCallback(() => {
    setMode("unlimited");
    setRound(newRound());
    setAnswers([]);
    setStep(0);
    setShowSummary(false);
    setCopied(false);
    reportedRef.current = false;
    setDealt((n) => n + 1);
    startedAt.current = Date.now();
  }, []);

  useEffect(() => {
    const store = loadStore();
    setStats(store);
    startDaily(store);
  }, [startDaily]);

  const scores = round ? answers.map((a, i) => SCORE[TESTS[i].id](round[TESTS[i].id], a)) : [];
  const answered = answers.length > step;
  const done = answers.length === TESTS.length;
  const score = total(scores);
  const gradeLetter = grade(score);

  const onAnswer = useCallback(
    (value) => setAnswers((current) => (current.length === step ? [...current, value] : current)),
    [step]
  );

  useEffect(() => {
    if (!done || reportedRef.current) return;
    reportedRef.current = true;

    setStats((prev) => {
      const nextBest = prev.best == null ? score : Math.max(prev.best, score);
      let nextStreak = prev.streak || 0;
      let nextLastDate = prev.lastDate;
      let nextDaily = prev.daily;

      if (mode === "daily") {
        if (prev.lastDate !== dateKey) {
          nextStreak = prev.lastDate === prevUtcDate(dateKey) ? nextStreak + 1 : 1;
          nextLastDate = dateKey;
        }
        nextDaily = { dateKey, answers, scores, score, grade: gradeLetter };
      }

      const updated = {
        streak: nextStreak,
        lastDate: nextLastDate,
        played: (prev.played || 0) + 1,
        best: nextBest,
        daily: nextDaily,
      };
      saveStore(updated);
      return updated;
    });

    onResult?.({
      outcome: "played",
      durationMs: Date.now() - startedAt.current,
      meta: { mode, score, grade: gradeLetter, scores },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const copyShare = async () => {
    const text = formatShareText({ dateKey, mode, score, scores });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  if (!round) return null;

  const test = TESTS[step];
  const Surface = SURFACE[test.id];

  return (
    <div className="pc">
      <div className="pc__main">
        <ol className="pc__steps" aria-label="The five tests">
          {TESTS.map((t, i) => {
            const isNow = !showSummary && i === step;
            const isDone = i < answers.length;
            return (
              <li
                key={t.id}
                className={`pc__step ${isNow ? "is-now" : ""} ${isDone ? "is-done" : ""}`}>
                <span>
                  {i + 1}. {t.name}
                </span>
                <b>{isDone ? scores[i] : "—"}</b>
              </li>
            );
          })}
        </ol>

        <div className="pc__stage">
          {showSummary && done ? (
            <div className="pc__summary">
              <div className="pc__summary-head">
                <div className="pc__grade-badge" data-grade={gradeLetter}>
                  {gradeLetter}
                </div>
                <div>
                  <p className="pc__summary-kicker">
                    {mode === "daily" ? `Daily · ${dateKey}` : "Unlimited Round"}
                  </p>
                  <h2 className="pc__summary-score">
                    {score} <span>/ 100</span>
                  </h2>
                </div>
              </div>

              <RadarChart scores={scores} />

              <div className="pc__summary-actions">
                <button type="button" className="key" onClick={copyShare}>
                  {copied ? "Copied!" : "Share result"}
                </button>
                <button type="button" className="key key--quiet" onClick={startUnlimited}>
                  {mode === "daily" ? "Play Unlimited" : "Another round"}
                </button>
                {mode === "unlimited" && (
                  <button type="button" className="key key--quiet" onClick={() => startDaily()}>
                    Daily
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <p className="pc__prompt">{test.ask}</p>
              {/* keyed by round and step, so every test starts from a clean state */}
              <Surface
                key={`${dealt}-${step}`}
                spec={round[test.id]}
                answer={answers[step] ?? null}
                onAnswer={onAnswer}
              />

              {answered && (
                <div className="pc__result">
                  <span className="pc__score">{scores[step]}</span>
                  {!done ? (
                    <button type="button" className="key" onClick={() => setStep((s) => s + 1)}>
                      Next: {TESTS[step + 1].name}
                    </button>
                  ) : (
                    <button type="button" className="key" onClick={() => setShowSummary(true)}>
                      See results
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="pc__side">
        <div className="pc__modes" role="tablist" aria-label="Game mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "daily"}
            className={`pc__mode ${mode === "daily" ? "is-active" : ""}`}
            onClick={() => startDaily()}>
            Daily
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "unlimited"}
            className={`pc__mode ${mode === "unlimited" ? "is-active" : ""}`}
            onClick={startUnlimited}>
            Unlimited
          </button>
        </div>

        <div className="readout">
          <div className="readout__item">
            <span className="readout__label">Test</span>
            <span className="readout__value">
              {showSummary ? `${TESTS.length}/${TESTS.length}` : `${step + 1}/${TESTS.length}`}
            </span>
          </div>
          <div className="readout__item">
            <span className="readout__label">Streak</span>
            <span className="readout__value">{stats.streak || 0}</span>
          </div>
          <div className="readout__item">
            <span className="readout__label">Best</span>
            <span className="readout__value">{stats.best ?? "—"}</span>
          </div>
        </div>

        {mode === "unlimited" && (
          <div className="tools">
            <button type="button" className="tool pc__new" onClick={startUnlimited}>
              <Replay size={18} />
              <span>New round</span>
            </button>
          </div>
        )}

        <p className="chalk chalk--tight">
          Five quick perception tests: flash-count dots, track a vanishing throw, set an angle by
          eye, keep a beat in silence, and split a bar by a fraction. Each scores 0–100; the daily
          puzzle is shared worldwide every UTC day. Turn sound on for Tempo.
        </p>
      </div>
    </div>
  );
}
