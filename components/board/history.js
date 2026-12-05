"use client";

import { useMemo } from "react";
import { Tag } from "./tag";
import { GAME_MARKS } from "./icons";
import { gameName } from "../../lib/games";
import { runOfDays, formatDuration } from "../../lib/board";

export const WEEKS = 12;
export const FORM = 14;

const OUTCOME_LABEL = {
  won: ["Won", "on", "on"],
  lost: ["Lost", "on", "lost"],
  drawn: ["Drawn", "chalk", "off"],
  played: ["Played", "chalk", "off"],
};

// Four steps, because a heat map with a continuous scale is a colour anyone has
// to look up. Four is a thing you can count.
function heat(count) {
  if (!count) return 0;
  if (count === 1) return 1;
  if (count < 4) return 2;
  return 3;
}

/* ------------------------------------------------------------------ form --- */

// The last however-many results, newest on the right, the way a league table
// prints form. It answers "how is it going" without a single percentage.
export function Form({ results }) {
  if (results.length === 0) {
    return <p className="chalk">No games recorded yet — the form line starts with the first one.</p>;
  }

  return (
    <div className="form" role="list" aria-label="Recent results, oldest first">
      {results.map((session) => (
        <span
          key={session.id}
          role="listitem"
          className={`form__pip form__pip--${session.outcome}`}
          title={`${gameName(session.game)} — ${session.outcome}`}>
          {session.outcome === "won" ? "W" : session.outcome === "lost" ? "L" : session.outcome === "drawn" ? "D" : "·"}
        </span>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------- the map --- */

export function Heat({ sessions }) {
  const days = useMemo(() => runOfDays(sessions, WEEKS * 7), [sessions]);

  // pad the first column so every row is one weekday all the way across
  const pad = useMemo(() => {
    const first = days[0]?.date ?? new Date();
    return (first.getDay() + 6) % 7;
  }, [days]);

  return (
    <div className="heat">
      <div className="heat__rows" aria-hidden="true">
        <span>Mon</span>
        <span>Wed</span>
        <span>Fri</span>
      </div>

      <div className="heat__grid">
        {Array.from({ length: pad }).map((_, i) => (
          <span className="heat__cell heat__cell--pad" key={`pad-${i}`} />
        ))}
        {days.map((day) => (
          <span
            key={day.key}
            className={`heat__cell heat__cell--${heat(day.count)} ${day.today ? "is-today" : ""}`}
            title={`${day.date.toLocaleDateString()} — ${day.count} played`}
          />
        ))}
      </div>

      <div className="heat__key" aria-hidden="true">
        <span>Quiet</span>
        {[0, 1, 2, 3].map((step) => (
          <span className={`heat__cell heat__cell--${step}`} key={step} />
        ))}
        <span>Busy</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- recent --- */

export function Recent({ recent }) {
  return recent.length === 0 ? (
    <p className="chalk">
      Every finished game writes one line here — the day, the game, how it ended and how
      long it took.
    </p>
  ) : (
    <div className="scroller">
      <table className="ruled">
        <caption className="sr-only">Your most recent games</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Game</th>
            <th scope="col">Result</th>
            <th scope="col" style={{ textAlign: "right" }}>
              Time
            </th>
          </tr>
        </thead>
        <tbody>
          {recent.map((session) => {
            const [label, tone, mark] =
              OUTCOME_LABEL[session.outcome] || OUTCOME_LABEL.played;
            const Mark = GAME_MARKS[session.game];
            return (
              <tr key={session.id}>
                <td className="num" style={{ textAlign: "left" }}>
                  {new Date(session.endedAt).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "short",
                  })}
                </td>
                <td>
                  <span className="ruled__name">
                    {Mark && <Mark size={16} />}
                    {gameName(session.game)}
                  </span>
                </td>
                <td>
                  <Tag tone={tone} mark={mark}>
                    {label}
                  </Tag>
                </td>
                <td className="num">{formatDuration(session.durationMs) ?? "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
