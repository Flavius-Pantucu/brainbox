"use client";

import { useRef, useState } from "react";

const NAMES = { r: "red", g: "green" };

// All in board units, where a cell is 1 from its centre to a corner.
const W = Math.sqrt(3);
const CORNERS = [
  [0, -1],
  [W / 2, -0.5],
  [W / 2, 0.5],
  [0, 1],
  [-W / 2, 0.5],
  [-W / 2, -0.5],
];
const PAD = 0.7; // room for the coloured edges
const STONE = 0.84; // a stone against its cell, so the grid still reads between them

// How the winning chain is lit: a beat for the last stone to land, then one
// stone after another. The verdict waits for lightingMs to be over.
const LEAD_MS = 380;
const STEP_MS = 110;
export const lightingMs = (path) => LEAD_MS + path.length * STEP_MS + 1100;

const label = (cell, size) =>
  `${String.fromCharCode(97 + (cell % size))}${Math.floor(cell / size) + 1}`;

// The Hex board, on its own so the dashboard can show one without starting a
// game on it. `upright` stands the rhombus on its end, which on a phone makes
// every cell most of twice the width it would be lying down.
export function HexBoard({
  board,
  size,
  turn,
  last = null,
  path = null,
  winner = null,
  swappable = false,
  upright = false,
  disabled,
  onPlay,
  children,
}) {
  const [cursor, setCursor] = useState(0);
  const svg = useRef(null);
  const focus = Math.min(cursor, board.length - 1); // the board may have shrunk

  const lay = (x, y) => (upright ? [y, x] : [x, y]);
  const centre = (cell) => {
    const row = Math.floor(cell / size);
    return [W * ((cell % size) + row / 2), 1.5 * row];
  };
  const corner = (cell, i, scale = 1) => {
    const [x, y] = centre(cell);
    return lay(x + CORNERS[i][0] * scale, y + CORNERS[i][1] * scale).join();
  };
  const hexagon = (cell, scale) => CORNERS.map((_, i) => corner(cell, i, scale)).join(" ");

  // an edge walks the outside corners of the cells along it
  const along = Array.from({ length: size }, (_, i) => i);
  const edge = (cellAt, corners) =>
    along.flatMap((i) => corners.map((c) => corner(cellAt(i), c))).join(" ");
  const edges = [
    ["r", edge((i) => i, [5, 0, 1])],
    ["r", edge((i) => (size - 1) * size + i, [4, 3, 2])],
    ["g", edge((i) => i * size, [5, 4, 3])],
    ["g", edge((i) => i * size + size - 1, [0, 1, 2])],
  ];

  const [x0, y0] = lay(-W / 2 - PAD, -1 - PAD);
  const [wide, high] = lay(W * 1.5 * (size - 1) + W + PAD * 2, 1.5 * (size - 1) + 2 + PAD * 2);

  const onKeyDown = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!disabled) onPlay?.(focus);
      return;
    }
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[
      event.key
    ];
    if (!step) return;
    event.preventDefault();
    const [dr, dc] = lay(...step);
    const row = Math.floor(focus / size) + dr;
    const col = (focus % size) + dc;
    if (row < 0 || row >= size || col < 0 || col >= size) return;
    setCursor(row * size + col);
    svg.current?.querySelector(`[data-cell="${row * size + col}"]`)?.focus();
  };

  return (
    <div className="hex__wrap" style={{ "--ratio": wide / high }}>
      <svg
        ref={svg}
        className={`hex__board hex__board--${turn} ${path ? "is-won" : ""}`}
        style={{ "--lead": `${LEAD_MS}ms`, "--step": `${STEP_MS}ms`, "--count": path?.length }}
        viewBox={`${x0} ${y0} ${wide} ${high}`}
        role="grid"
        aria-label={`Hex board, ${size} by ${size}`}
        onKeyDown={onKeyDown}>
        {edges.map(([colour, points], i) => (
          <polyline
            key={i}
            className={`hex__edge hex__edge--${colour} ${colour === winner ? "is-winner" : ""}`}
            points={points}
          />
        ))}

        {board.map((stone, cell) => {
          const takes = !disabled && (!stone || swappable);
          return (
            <polygon
              key={cell}
              data-cell={cell}
              className={`hex__cell ${takes ? "is-open" : ""}`}
              points={hexagon(cell)}
              role="gridcell"
              tabIndex={cell === focus ? 0 : -1}
              aria-label={`${label(cell, size)}, ${stone ? NAMES[stone] : "empty"}${
                stone && takes ? ", take it by swapping" : ""
              }`}
              onFocus={() => setCursor(cell)}
              onClick={() => takes && onPlay?.(cell)}
            />
          );
        })}

        {board.map((stone, cell) => {
          if (!stone) return null;
          const step = path ? path.indexOf(cell) : -1;
          const [x, y] = lay(...centre(cell));
          return (
            <g
              key={`${cell}${stone}`}
              className={`hex__stone hex__stone--${stone} ${step >= 0 ? "is-path" : ""}`}
              style={step >= 0 ? { "--i": step } : undefined}>
              <polygon points={hexagon(cell, STONE)} />
              {/* red against green is the pair most often confused, so green
                  carries a mark of its own */}
              {stone === "g" && <circle className="hex__pip" cx={x} cy={y} r="0.2" />}
              {cell === last && !path && (
                <polygon
                  className={`hex__last ${swappable && !disabled ? "is-offered" : ""}`}
                  points={hexagon(cell, 0.62)}
                />
              )}
            </g>
          );
        })}

        {path && (
          <polyline
            className="hex__wire"
            pathLength="1"
            points={path.map((cell) => lay(...centre(cell)).join()).join(" ")}
          />
        )}
      </svg>
      {children}
    </div>
  );
}
