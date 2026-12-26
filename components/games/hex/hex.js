"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_SIZE,
  LEVELS,
  MAX_SIZE,
  MIN_SIZE,
  canSwap,
  other,
  outcomeOf,
  pickMove,
  play,
  start,
  swap,
} from "../../../lib/hex";
import { HexBoard, lightingMs } from "./board";
import { useRoom } from "../use-room";
import { Peg } from "../../board/peg";
import { Tag } from "../../board/tag";
import { Verdict } from "../../board/verdict";
import { Copy, Cpu, Flag, Undo, Users } from "../../board/icons";

const MODES = [
  { id: "solo", label: "Solo" },
  { id: "local", label: "Two up" },
  { id: "online", label: "Online" },
];

const NAMES = { r: "Red", g: "Green" };
const NO_SCORE = { r: 0, g: 0 };

const matches = (query) => window.matchMedia(query).matches;

export default function Hex({ onResult }) {
  const [mode, setMode] = useState("solo");
  const [level, setLevel] = useState("fair");
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [opener, setOpener] = useState("r");
  const [game, setGame] = useState(() => start());
  const [history, setHistory] = useState([]);
  const [resigned, setResigned] = useState(null); // the colour that gave up
  const [score, setScore] = useState(NO_SCORE);
  const [verdict, setVerdict] = useState(false);
  const [upright, setUpright] = useState(false);
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);
  const reported = useRef(false);

  const room = useRoom("hex");
  const local = mode !== "online";
  const online = local ? null : room.state;

  /* ------------------------------------------------------- what is shown --- */

  const outcome = useMemo(() => outcomeOf(game.board, game.size), [game]);

  const view = online ?? game;
  const winner = online ? online.winner : resigned ? other(resigned) : outcome?.winner ?? null;
  const path = (online ? online.path : outcome?.path) ?? null;
  const tally = online ? online.score : score;
  const over = !!winner;
  const you = local ? (mode === "solo" ? "r" : null) : online?.seat ?? null;

  const running = local ? !over : online?.status === "playing";
  const yourTurn = running && (mode === "local" || view.turn === you);
  const thinking = mode === "solo" && running && !yourTurn;
  const swappable = yourTurn && canSwap(view);

  /* ------------------------------------------------------------ playing --- */

  const newGame = useCallback(() => {
    setGame(start(size, opener));
    setHistory([]);
    setResigned(null);
  }, [size, opener]);

  useEffect(newGame, [newGame, mode]);
  useEffect(() => setScore(NO_SCORE), [mode]);

  const applyLocal = useCallback(
    (next) => {
      if (next.error) return;
      setHistory((past) => [...past, game]);
      setGame(next);
    },
    [game]
  );

  const onSwap = () => {
    if (!swappable) return;
    if (local) applyLocal(swap(game));
    else room.act("swap");
  };

  const onCell = (cell) => {
    if (!yourTurn) return;
    // the only stone that can be pressed is the one being offered
    if (view.board[cell]) onSwap();
    else if (local) applyLocal(play(game, cell));
    else room.act("move", { cell });
  };

  const onResign = () => {
    if (local) setResigned(mode === "solo" ? "r" : game.turn);
    else room.act("resign");
  };

  const undo = () => {
    // against the machine both halves come back, so it is your move again
    let at = history.length - 1;
    if (mode === "solo") while (at > 0 && history[at].turn !== "r") at -= 1;
    setGame(history[at]);
    setHistory(history.slice(0, at));
  };
  const canUndo =
    !over && (mode === "solo" ? history.some((past) => past.turn === "r") : history.length > 0);

  // the machine answers
  useEffect(() => {
    if (!thinking) return undefined;
    const id = setTimeout(() => {
      const move = pickMove(game, level);
      applyLocal(move === "swap" ? swap(game) : play(game, move));
    }, 320);
    return () => clearTimeout(id);
  }, [thinking, game, level, applyLocal]);

  /* ------------------------------------------------------------- result --- */

  // Once per game, on the way into it being over. A room's version keeps moving
  // after that — asking for a rematch bumps it — so it cannot be the marker.
  useEffect(() => {
    if (!over) {
      reported.current = false;
      return;
    }
    if (reported.current) return;
    reported.current = true;
    if (local) setScore((s) => ({ ...s, [winner]: s[winner] + 1 }));
    onResult?.({
      outcome: !you ? "played" : winner === you ? "won" : "lost",
      meta: {
        mode,
        size: view.size,
        level: mode === "solo" ? level : null,
        room: online?.code ?? null,
      },
    });
  }, [over, winner, you, local, mode, level, view.size, online?.code, onResult]);

  // the result waits until the winning chain has been lit from end to end
  const pathLength = path?.length ?? 0;
  useEffect(() => {
    setVerdict(false);
    if (!over) return undefined;
    const wait =
      pathLength && !matches("(prefers-reduced-motion: reduce)")
        ? lightingMs({ length: pathLength })
        : 0;
    const id = setTimeout(() => setVerdict(true), wait);
    return () => clearTimeout(id);
  }, [over, pathLength]);

  /* ------------------------------------------------------------- screen --- */

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 900px) and (orientation: portrait)");
    const read = () => setUpright(narrow.matches);
    read();
    narrow.addEventListener("change", read);
    return () => narrow.removeEventListener("change", read);
  }, []);

  /* ------------------------------------------------------------- online --- */

  const shareLink =
    typeof window !== "undefined" && room.code
      ? `${window.location.origin}/play/hex?room=${room.code}`
      : "";

  useEffect(() => {
    const invited = new URLSearchParams(window.location.search).get("room");
    if (!invited) return;
    setMode("online");
    setJoinCode(invited.toUpperCase());
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  /* --------------------------------------------------------------- copy --- */

  const called = (colour) =>
    mode === "solo"
      ? colour === "r"
        ? "You"
        : "Machine"
      : online?.names[colour] || NAMES[colour];

  const statusLine = () => {
    if (over) {
      return (online ? online.reason === "resignation" : resigned)
        ? `${NAMES[winner]} wins by resignation.`
        : `${NAMES[winner]} joins its edges with ${pathLength} stones.`;
    }
    if (!local && !online) return "Open a room, or join one with a code.";
    if (online?.status === "waiting") return "Waiting for someone to take the other seat.";
    if (thinking) return "The machine is reading.";
    if (!yourTurn) return `Waiting on ${called(view.turn)}.`;
    if (swappable) {
      return mode === "local"
        ? `${NAMES[view.turn]} may play, or swap.`
        : "Your move: play, or swap.";
    }
    return mode === "local" ? `${NAMES[view.turn]} to move.` : "Your move.";
  };

  const tone = !over ? "neutral" : !you || winner === you ? "won" : "lost";
  const title = !over ? "" : !you ? `${NAMES[winner]} takes it` : winner === you ? "You win" : "You lose";
  const stones = view.board.filter(Boolean).length;

  return (
    <div className="hex">
      <div className="hex__field">
        <HexBoard
          board={view.board}
          size={view.size}
          turn={view.turn}
          last={view.last}
          path={path}
          winner={winner}
          swappable={swappable}
          upright={upright}
          disabled={!yourTurn}
          onPlay={onCell}>
          <Verdict
            open={verdict}
            tone={tone}
            title={title}
            line={statusLine()}
            actions={
              local
                ? [{ label: "New game", onClick: newGame }]
                : online?.seat
                ? [{ label: "Play again", onClick: room.rematch }]
                : []
            }
            onClose={() => setVerdict(false)}
          />
        </HexBoard>
      </div>

      <div className="hex__side">
        <div className="stack" style={{ gap: 10 }}>
          <span className="zone-label" style={{ margin: 0 }}>
            Opponent
          </span>
          <Peg options={MODES} value={mode} onChange={setMode} label="Opponent" />
        </div>

        {mode === "solo" && (
          <div className="stack" style={{ gap: 10 }}>
            <span className="zone-label" style={{ margin: 0 }}>
              Machine
            </span>
            <Peg options={LEVELS} value={level} onChange={setLevel} label="Machine level" />
          </div>
        )}

        {local && (
          <div className="stack" style={{ gap: 10 }}>
            <span className="zone-label" style={{ margin: 0 }}>
              First move
            </span>
            <Peg
              options={["r", "g"].map((id) => ({ id, label: called(id) }))}
              value={opener}
              onChange={setOpener}
              label="First move"
            />
          </div>
        )}

        {!online && (
          <label className="hex__size">
            <span className="zone-label" style={{ margin: 0 }}>
              Board
            </span>
            <input
              type="range"
              min={MIN_SIZE}
              max={MAX_SIZE}
              value={size}
              onChange={(event) => setSize(Number(event.target.value))}
              aria-valuetext={`${size} by ${size}`}
            />
            <output>
              {size}×{size}
            </output>
          </label>
        )}

        <p className="status" role="status">
          {mode === "solo" ? <Cpu size={16} /> : <Users size={16} />}
          <span>{statusLine()}</span>
        </p>

        {swappable && (
          <button type="button" className="key" style={{ width: "100%" }} onClick={onSwap}>
            Swap — take their stone
          </button>
        )}

        <div className="readout">
          <div className="readout__item">
            <span className="readout__label">{mode === "solo" ? "You" : "Red"}</span>
            <span className="readout__value">{tally.r}</span>
          </div>
          <div className="readout__item">
            <span className="readout__label">Stones</span>
            <span className="readout__value">{stones}</span>
          </div>
          <div className="readout__item">
            <span className="readout__label">{mode === "solo" ? "Machine" : "Green"}</span>
            <span className="readout__value">{tally.g}</span>
          </div>
        </div>

        <p className="chalk chalk--tight">
          {view.swapped && stones < 3
            ? `${NAMES[view.board[view.last]] ?? "The second player"} swapped: the opening stone changed hands, mirrored across the board so it is worth the same to its new owner.`
            : `${
                you
                  ? `You are ${NAMES[you]}: join your two edges before they join theirs.`
                  : "Red joins the two red edges, Green the two green ones."
              } After the first stone, the second player may swap: take it instead of answering it.`}
        </p>

        {(local || online?.seat) && (
          <div className="tools">
            {local && (
              <button type="button" className="tool" onClick={undo} disabled={!canUndo}>
                <Undo size={16} />
                <em>Undo</em>
              </button>
            )}
            <button type="button" className="tool" onClick={onResign} disabled={!running}>
              <Flag size={16} />
              <em>Resign</em>
            </button>
          </div>
        )}

        {local ? (
          <button type="button" className="key" style={{ width: "100%" }} onClick={newGame}>
            New game
          </button>
        ) : (
          <div className="stack">
            {!online ? (
              <>
                <label className="field">
                  <span className="field__label">Your name</span>
                  <input
                    className="field__input"
                    value={name}
                    maxLength={18}
                    placeholder="Optional"
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>

                <button
                  type="button"
                  className="key"
                  style={{ width: "100%" }}
                  disabled={room.busy}
                  onClick={() => room.host(name, { size })}>
                  {room.busy ? "Opening…" : "Open a room"}
                </button>

                <div className="rule">
                  <span>or</span>
                </div>

                <label className="field">
                  <span className="field__label">Room code</span>
                  <input
                    className="field__input field__input--code"
                    value={joinCode}
                    maxLength={4}
                    placeholder="ABCD"
                    onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                  />
                </label>

                <button
                  type="button"
                  className="key key--quiet"
                  style={{ width: "100%" }}
                  disabled={room.busy || joinCode.length !== 4}
                  onClick={() => room.join(joinCode, name)}>
                  Join that room
                </button>
              </>
            ) : (
              <>
                <div className="roomcode">
                  <span className="roomcode__label">Room</span>
                  <strong className="roomcode__value">{online.code}</strong>
                  <button
                    type="button"
                    className="roomcode__copy"
                    onClick={copyLink}
                    title="Copy the invite link">
                    <Copy size={16} />
                    <span className="sr-only">Copy the invite link</span>
                  </button>
                </div>

                {copied && (
                  <p className="chalk chalk--tight" role="status">
                    Invite link copied. Send it to whoever you want to play.
                  </p>
                )}

                <div className="seats">
                  {["r", "g"].map((seat) => (
                    <div key={seat} className={`seat ${online.seat === seat ? "is-you" : ""}`}>
                      <span className={`seat__hex seat__hex--${seat}`} />
                      <span className="seat__name">
                        {online.names[seat] || (online.status === "waiting" ? "Open seat" : "—")}
                      </span>
                      {online.turn === seat && online.status === "playing" && (
                        <Tag tone="live" mark="live">
                          Turn
                        </Tag>
                      )}
                    </div>
                  ))}
                </div>

                {over && online.seat && (
                  <button
                    type="button"
                    className="key"
                    style={{ width: "100%" }}
                    onClick={room.rematch}>
                    {online.rematch[online.seat] ? "Waiting for them…" : "Play again"}
                  </button>
                )}

                <div className="row" style={{ gap: 8 }}>
                  <Tag tone={room.live ? "live" : "off"} mark={room.live ? "live" : "off"}>
                    {room.live ? "Connected" : "Reconnecting"}
                  </Tag>
                  <button type="button" className="key key--quiet" onClick={room.leave}>
                    Leave
                  </button>
                </div>
              </>
            )}

            {room.error && (
              <p className="notice" role="alert">
                {room.error}
              </p>
            )}

            <p className="chalk chalk--tight">
              Rooms live in the server that is running this site, and close two hours after the
              last move. Nothing is stored anywhere else.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
