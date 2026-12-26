// The live channel, against a running server and its real Redis.
//
// Everything else can be checked in process; this cannot. The question it
// answers is the only one that matters: when one browser posts a move, does a
// message actually reach the other one, and does it carry a version past what
// that browser already held?
//
// Needs `npm run dev` running, so — like check:backend — it is a separate
// script rather than part of `npm run check`.
//   npm run check:live
import "../lib/env.js";
import assert from "node:assert/strict";

const BASE = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const WAIT_MS = 8000;

const { live } = await (await fetch(`${BASE}/api/health`)).json();
if (live === "polling") {
  console.log("live: skipped (no REDIS_URL — this build polls, which is supported)");
  process.exit(0);
}

const post = (path, body) =>
  fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

// Listens the way a second browser would. Resolves once the stream is open;
// `next()` is the message after that.
async function listen(channel) {
  const res = await fetch(`${BASE}/api/live?channel=${channel}`, {
    signal: AbortSignal.timeout(WAIT_MS),
  });
  assert.equal(res.status, 200, `the stream opens (${res.status})`);
  assert.match(res.headers.get("content-type"), /text\/event-stream/);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  return {
    async next() {
      for (;;) {
        const hit = text.match(/^data: (.*)\n\n/m);
        if (hit) {
          text = text.slice(hit.index + hit[0].length);
          return JSON.parse(hit[1]);
        }
        const { value, done } = await reader.read();
        assert.ok(!done, "the stream stays open");
        text += value;
      }
    },
    close: () => reader.cancel(),
  };
}

const bad = await fetch(`${BASE}/api/live?channel=room:../secret`);
assert.equal(bad.status, 400, "a channel that is not a room code is refused");

/* ------------------------------------------------------------- a real room --- */

const opened = await post("/api/rooms", { name: "Ada", game: "tictactoe", seat: "X" });
assert.ok(opened.ok, "a room opens");
const { token: hostToken, state } = await opened.json();
const code = state.code;

const joined = await post(`/api/rooms/${code}`, { action: "join", name: "Bo" });
assert.ok(joined.ok, "a second player sits down");

// two watchers on one room share a Redis subscription, and one leaving must
// not take the other's away
const watcher = await listen(`room:${code}`);
const leaver = await listen(`room:${code}`);
await leaver.close();

const before = Date.now();
const moved = await post(`/api/rooms/${code}`, { action: "move", token: hostToken, index: 0 });
assert.ok(moved.ok, "X takes a corner");
const after = await moved.json();

const nudge = await watcher.next();
console.log(`  nudge arrived in ${Date.now() - before}ms`);
assert.equal(nudge.version, after.state.version, "the same version the mover was handed");

// and the point of the whole thing: that version is past what a watcher held
const stale = await fetch(`${BASE}/api/rooms/${code}?since=${nudge.version}`);
assert.equal(stale.status, 304, "asking with it back gets nothing, so the fetch after a nudge is one round trip");

await watcher.close();
await post(`/api/rooms/${code}`, { action: "leave", token: hostToken });

/* ---------------------------------------------------------- and the lobby --- */

// The private room publishes on its own channel, so a message typed into the
// chat reaches the others the same way a move does.
const lobby = await (await post("/api/lobby", { name: "Ada" })).json();
const talk = await listen(`lobby:${lobby.state.code}`);
await post(`/api/lobby/${lobby.state.code}`, {
  action: "say",
  token: lobby.token,
  text: "anyone about?",
});
assert.ok((await talk.next()).version > lobby.state.version, "the lobby nudge is past what the room held");
await talk.close();
await post(`/api/lobby/${lobby.state.code}`, { action: "leave", token: lobby.token });

console.log("live: ok");
process.exit(0);
