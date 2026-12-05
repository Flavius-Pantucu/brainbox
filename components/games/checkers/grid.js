"use client";

import { useLayoutEffect, useRef } from "react";
import { SIZE, colourOf, isKing, playable } from "../../../lib/checkers";
import { glide } from "../glide";

const NAMES = { b: "Black", r: "Red" };
const FILES = "abcdefgh";

// The draughts board, on its own so the dashboard can show one without
// starting a game on it.
export function CheckersGrid({
  board,
  selected = null,
  targets = [],
  path = [],
  chain = null,
  disabled,
  onPress,
  children,
}) {
  const canLand = new Set(targets.map((step) => step.to));
  const walked = new Set(path);

  // each hop of the path slides the piece from the square before it
  const grid = useRef(null);
  const hop = path.slice(-2).join("-");
  const seen = useRef(hop);
  useLayoutEffect(() => {
    if (seen.current === hop) return;
    seen.current = hop;
    if (path.length < 2) return;
    const from = grid.current?.children[path[path.length - 2]];
    const to = grid.current?.children[path[path.length - 1]];
    const piece = to?.querySelector(".chk__piece");
    if (!from || !piece) return;
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    glide(piece, a.left - b.left, a.top - b.top, to);
  }, [hop, path]);

  return (
    <div className="chk__wrap">
      <div className="chk__grid" role="grid" aria-label="Draughts board" ref={grid}>
        {board.map((piece, point) => {
          const row = Math.floor(point / SIZE);
          const col = point % SIZE;
          const dark = playable(point);
          const colour = colourOf(piece);
          const open = canLand.has(point);

          return (
            <button
              key={point}
              type="button"
              role="gridcell"
              className={[
                "chk__cell",
                dark ? "chk__cell--dark" : "chk__cell--light",
                open ? "is-open" : "",
                selected === point ? "is-selected" : "",
                chain === point ? "is-chained" : "",
                walked.has(point) ? "is-walked" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              disabled={disabled || (!open && !colour)}
              onClick={() => onPress?.(point)}
              aria-label={`${FILES[col]}${SIZE - row}${
                piece ? `, ${NAMES[colour]} ${isKing(piece) ? "king" : "man"}` : open ? ", open" : ", empty"
              }`}>
              {piece && (
                <span className={`chk__piece chk__piece--${colour} ${isKing(piece) ? "is-king" : ""}`}>
                  {isKing(piece) && <span className="chk__crown" aria-hidden="true" />}
                </span>
              )}
              {open && !piece && <span className="chk__open" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}
