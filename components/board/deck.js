"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Opening } from "./opening";
import { ZoneLabel } from "./plate";
import { Users } from "./icons";
import { GAMES } from "../../lib/games";
import { getBoard, summarise } from "../../lib/board";
import { openLobby } from "./use-lobby";

/* ---------------------------------------------------------------- rooms --- */

// A private room is the other reason to be here, and it was buried inside each
// game's own panel. It belongs on the way in.
function Rooms() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // A link with the code already in it should not ask for it again.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const invited = new URLSearchParams(window.location.search).get("code");
    if (invited) setCode(invited.toUpperCase().slice(0, 6));
  }, []);

  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      const board = await getBoard();
      router.push(`/room/${await openLobby(board.player?.name || "")}`);
    } catch {
      setError("Could not open a room. Try again.");
      setBusy(false);
    }
  };

  const enter = (event) => {
    event.preventDefault();
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      setError("A room code is four characters.");
      return;
    }
    router.push(`/room/${clean}`);
  };

  return (
    <section className="rooms" aria-label="Play someone">
      <span className="rooms__mark" aria-hidden="true">
        <Users size={18} />
      </span>

      <div className="rooms__say">
        <b>Play someone</b>
        <span>Open a room, send the code, talk while you wait.</span>
      </div>

      <button type="button" className="key" onClick={open} disabled={busy}>
        {busy ? "Opening…" : "Open a room"}
      </button>

      <form className="rooms__join" onSubmit={enter}>
        <input
          className="field__input field__input--code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
          placeholder="CODE"
          aria-label="Room code"
          spellCheck={false}
        />
        <button type="submit" className="key key--quiet" disabled={code.trim().length < 4}>
          Join
        </button>
      </form>

      {error && <p className="rooms__error">{error}</p>}
    </section>
  );
}

/* ----------------------------------------------------------------- deck --- */

export function Deck() {
  const [board, setBoard] = useState(null);
  const [entering, setEntering] = useState(null);

  useEffect(() => {
    let live = true;
    getBoard().then((next) => {
      if (live) setBoard(next);
    });
    return () => {
      live = false;
    };
  }, []);

  const sessions = board?.sessions ?? [];
  const summary = useMemo(() => summarise(sessions, "all"), [sessions]);

  return (
    <>
      <Rooms />

      <section aria-labelledby="zone-games">
        <ZoneLabel count={`${GAMES.length} fitted`}>
          <span id="zone-games">The games</span>
        </ZoneLabel>

        <div className="doorways" data-entering={entering || undefined}>
          {GAMES.map((game) => (
            <Opening
              key={game.id}
              game={game}
              stats={summary.games.find((s) => s.gameId === game.id)}
              entering={entering === game.id}
              onEnter={setEntering}
            />
          ))}
        </div>
      </section>
    </>
  );
}
