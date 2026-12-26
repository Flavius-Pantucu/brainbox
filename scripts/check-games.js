// One runnable check for the parts of the games that are ours rather than a
// library's: the chess material read, the review maths, the variation tree, the
// clocks, Connect Four's rules and opponent, Go's rules and scoring, Hex's
// chains and swap, Reversi's
// turning and passing, draughts' compulsory captures and chains, PiCross's line logic, Codeword's scoring, Hangman's word pools, minesweeper's
// safe first click, backgammon's dice rules, the room's move rules, and a pass over
// the rules an implementation usually gets wrong.
//   npm run check
const assert = require("node:assert/strict");

// Rooms live in Redis or Postgres in a deployment. These are unit checks, so
// they run against the in-memory driver and need no service and no .env.
process.env.BRAINBOX_ROOMS = "memory";
const { Chess } = require("chess.js");

async function main() {
  const core = await import("../lib/chess-core.js");
  const tree = await import("../lib/chess-tree.js");
  const c4 = await import("../lib/connect4.js");
  const go = await import("../lib/go.js");
  const hex = await import("../lib/hex.js");
  const rev = await import("../lib/reversi.js");
  const chk = await import("../lib/checkers.js");
  const ms = await import("../lib/minesweeper.js");
  const pic = await import("../lib/picross.js");
  const cw = await import("../lib/codeword.js");
  const hm = await import("../lib/hangman.js");
  const bg = await import("../lib/backgammon.js");
  const games = await import("../lib/games.js");
  const pc = await import("../lib/perceptle.js");
  const rooms = await import("../lib/rooms.js");

  /* material ------------------------------------------------------------- */
  const start = new Chess();
  assert.deepEqual(core.materialFrom(start.board()), { taken: { w: [], b: [] }, score: 0 });

  const traded = new Chess();
  ["e4", "d5", "exd5", "Qxd5"].forEach((san) => traded.move(san));
  const material = core.materialFrom(traded.board());
  assert.deepEqual(material.taken.w, ["p"], "white has taken a pawn");
  assert.deepEqual(material.taken.b, ["p"], "black has taken one back");
  assert.equal(material.score, 0, "the trade is level");

  /* evaluation ----------------------------------------------------------- */
  assert.deepEqual(core.whiteScore({ cp: 120, mate: null }, "b"), { cp: -120, mate: null });
  assert.equal(core.evalText({ cp: 150, mate: null }), "+1.5");
  assert.equal(core.evalText({ cp: null, mate: -3 }), "M3");
  assert.equal(core.evalToShare({ cp: null, mate: 2 }), 1);
  assert.equal(core.winPercent({ mate: 3 }, "b"), 0);
  assert.ok(core.accuracyOf(0) > 99 && core.accuracyOf(50) < 15);
  assert.equal(core.verdictFor(40, false), "blunder");
  assert.equal(core.verdictFor(40, true), "best", "the engine's own move is never a blunder");

  /* outcomes ------------------------------------------------------------- */
  const mated = new Chess("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3");
  assert.deepEqual(core.outcomeOf(mated), {
    over: true,
    status: "won",
    winner: "b",
    reason: "checkmate",
  });

  /* clocks --------------------------------------------------------------- */
  assert.equal(core.formatClock(180000), "3:00");
  assert.equal(core.formatClock(9400), "9.4", "tenths under ten seconds");
  assert.equal(core.formatClock(-50), "0.0", "a flagged clock never reads negative");
  assert.equal(core.timeControl("3+2").increment, 2000);
  assert.equal(core.timeControl("nonsense").initial, null, "an unknown control is no clock");

  /* the variation tree --------------------------------------------------- */
  const walk = new Chess();
  const e4 = walk.move("e4");
  const e5 = walk.move("e5");
  walk.undo();
  const c5 = walk.move("c5"); // a sideline against the same position

  let t = tree.newTree(e4.before);
  const first = tree.addMove(t, t.root, e4);
  t = first.tree;
  const main = tree.addMove(t, first.id, e5);
  t = main.tree;
  const side = tree.addMove(t, first.id, c5);
  t = side.tree;

  assert.equal(t.nodes[first.id].children.length, 2, "one move, two replies");
  assert.equal(t.nodes[first.id].children[0], main.id, "the first reply is the main line");
  assert.equal(tree.addMove(t, first.id, e5).id, main.id, "a repeated move walks in, not twice");
  assert.deepEqual(
    tree.lineTo(t, side.id).map((node) => node.move.san),
    ["e4", "c5"]
  );
  assert.equal(tree.depthOf(t, side.id), 1);
  assert.equal(tree.depthOf(t, main.id), 0);

  const promoted = tree.promoteNode(t, side.id);
  assert.equal(promoted.nodes[first.id].children[0], side.id, "the sideline becomes the line");
  assert.deepEqual(
    tree.mainLineFrom(promoted, promoted.root).map((node) => node.move.san),
    ["e4", "c5"]
  );

  const cut = tree.removeNode(t, side.id);
  assert.equal(cut.id, first.id, "cutting a line leaves you on its parent");
  assert.equal(cut.tree.nodes[side.id], undefined);
  assert.equal(cut.tree.nodes[first.id].children.length, 1);

  const straight = tree.treeFromMoves([e4, e5], e4.before);
  assert.deepEqual(
    tree.mainLineFrom(straight.tree, straight.tree.root).map((node) => node.move.san),
    ["e4", "e5"]
  );
  assert.equal(straight.tree.nodes[straight.tip].move.san, "e5");

  /* rooms ---------------------------------------------------------------- */
  const host = await rooms.createRoom("Ada", "chess", { seat: "w" });
  assert.equal(host.seat, "w");
  const guest = await rooms.joinRoom(host.room.code, "Bo");
  assert.equal(guest.seat, "b");

  const code = host.room.code;
  assert.equal((await rooms.act(code, guest.token, "move", { from: "e2", to: "e4" })).error, "not-your-turn");
  assert.equal((await rooms.act(code, host.token, "move", { from: "e2", to: "e5" })).error, "illegal-move");
  assert.equal((await rooms.act(code, "not-a-token", "move", { from: "e2", to: "e4" })).error, "not-seated");
  assert.ok((await rooms.act(code, host.token, "move", { from: "e2", to: "e4" })).room);

  const state = rooms.publicState(await rooms.getRoom(code), guest.token);
  assert.equal(state.seat, "b");
  assert.equal(state.turn, "b");
  assert.equal(state.moves[0].san, "e4");
  assert.equal(state.moves[0].after, state.fen);
  assert.equal(state.game, "chess");

  assert.equal((await rooms.act(code, host.token, "accept-draw", {})).error, "no-offer");
  await rooms.act(code, host.token, "offer-draw", {});
  assert.equal(rooms.publicState(await rooms.getRoom(code), guest.token).drawOffer, "w");
  await rooms.act(code, guest.token, "accept-draw", {});
  const drawn = rooms.publicState(await rooms.getRoom(code), guest.token);
  assert.equal(drawn.status, "draw");
  assert.equal(drawn.reason, "agreement");
  assert.equal(drawn.score.draw, 1);

  // both sides asking for another game swaps the colours
  await rooms.requestRematch(code, host.token);
  await rooms.requestRematch(code, guest.token);
  const again = rooms.publicState(await rooms.getRoom(code), host.token);
  assert.equal(again.seat, "b", "the host takes black next game");
  assert.equal(again.status, "playing");
  assert.equal(again.moves.length, 0);

  /* the room owns the clock ---------------------------------------------- */
  const timed = await rooms.createRoom("Ada", "chess", { seat: "w", time: "3+2" });
  const timedGuest = await rooms.joinRoom(timed.room.code, "Bo");
  const before = rooms.publicState(await rooms.getRoom(timed.room.code), timed.token);
  assert.equal(before.clock.initial, 180000);
  assert.equal(before.clock.running, "w", "white's clock runs from the start");
  assert.ok(before.clock.w <= 180000 && before.clock.w > 179000);

  await rooms.act(timed.room.code, timed.token, "move", { from: "e2", to: "e4" });
  const after = rooms.publicState(await rooms.getRoom(timed.room.code), timed.token);
  assert.equal(after.clock.running, "b", "the press passes with the move");
  assert.ok(after.clock.w > 180000, "the increment is added on");
  assert.ok(
    after.clock.b <= 180000 && after.clock.b > 179000,
    "black is only charged for the time since the press"
  );

  // The flag used to fall by setTimeout, which cannot be written to Redis and
  // would not fire on a host that sleeps between requests. It is worked out on
  // read instead, so run the clock down and look.
  const flagged = await rooms.getRoom(timed.room.code);
  flagged.data.clock.left.b = 0;
  flagged.data.clock.since = Date.now() - 10;

  assert.equal(rooms.settleClock(flagged), true, "the flag falls on the next read");
  const out = rooms.publicState(flagged, timedGuest.token);
  assert.equal(out.status, "won");
  assert.equal(out.winner, "w");
  assert.equal(out.reason, "time");
  assert.equal(out.moves.length, 1, "and the board is left where it stood");
  assert.equal(rooms.settleClock(flagged), false, "a fallen flag does not fall twice");

  // a fresh game keeps the same control. The room in the store is still
  // running — only the copy above ran out — so end it the ordinary way.
  await rooms.act(timed.room.code, timedGuest.token, "resign");
  await rooms.requestRematch(timed.room.code, timed.token);
  await rooms.requestRematch(timed.room.code, timedGuest.token);
  const rematched = rooms.publicState(await rooms.getRoom(timed.room.code), timed.token);
  assert.equal(rematched.clock.control, "3+2");
  assert.equal(rematched.clock.b, 180000);

  const untimed = await rooms.createRoom("Ada", "chess", { seat: "w" });
  await rooms.joinRoom(untimed.room.code, "Bo");
  assert.equal(rooms.publicState(await rooms.getRoom(untimed.room.code), untimed.token).clock, null);

  /* connect four --------------------------------------------------------- */
  assert.equal(c4.LINES.length, 69, "every run of four on a 7x6 grid");

  let grid = c4.EMPTY();
  assert.equal(c4.landingRow(grid, 0), 5, "a disc falls to the bottom row");
  grid = c4.drop(grid, 0, "R").board;
  assert.equal(c4.landingRow(grid, 0), 4, "the next one stacks on it");

  let full = c4.EMPTY();
  for (let i = 0; i < 6; i += 1) full = c4.drop(full, 2, i % 2 ? "Y" : "R").board;
  assert.equal(c4.drop(full, 2, "R"), null, "a full column takes nothing");

  let won = c4.EMPTY();
  for (const col of [0, 1, 2, 3]) won = c4.drop(won, col, "R").board;
  const line = c4.outcomeOf(won);
  assert.equal(line.winner, "R");
  assert.deepEqual(line.line, [35, 36, 37, 38]);

  let vertical = c4.EMPTY();
  for (let i = 0; i < 4; i += 1) vertical = c4.drop(vertical, 6, "Y").board;
  assert.equal(c4.outcomeOf(vertical).winner, "Y", "four stacked counts too");

  // the machine blocks a three in a row, at every level
  let threat = c4.EMPTY();
  for (const col of [0, 1, 2]) threat = c4.drop(threat, col, "Y").board;
  for (const setting of c4.LEVELS) {
    assert.equal(c4.pickMove(threat, "R", setting.id), 3, `${setting.id} blocks`);
  }

  // and takes its own win rather than blocking
  let race = c4.EMPTY();
  for (const col of [1, 2, 3]) race = c4.drop(race, col, "R").board;
  for (const col of [4, 5, 6]) race = c4.drop(race, col, "Y").board;
  assert.equal(c4.pickMove(race, "R", "sharp"), 0, "0 wins outright, 3 only blocks");

  const c4host = await rooms.createRoom("Ada", "connect4", { seat: "R" });
  const c4guest = await rooms.joinRoom(c4host.room.code, "Bo");
  assert.equal(c4guest.seat, "Y");
  assert.equal(
    (await rooms.act(c4host.room.code, c4host.token, "move", { col: 9 })).error,
    "column-full",
    "a column off the grid is refused"
  );
  for (let i = 0; i < 3; i += 1) {
    await rooms.act(c4host.room.code, c4host.token, "move", { col: i });
    await rooms.act(c4host.room.code, c4guest.token, "move", { col: i });
  }
  await rooms.act(c4host.room.code, c4host.token, "move", { col: 3 });
  const c4state = rooms.publicState(await rooms.getRoom(c4host.room.code), c4guest.token);
  assert.equal(c4state.status, "won");
  assert.equal(c4state.winner, "R");
  assert.equal(c4state.score.R, 1);
  assert.equal(c4state.last, 38);

  /* hex -------------------------------------------------------------------- */
  {
    // a full board has exactly one winner, whoever holds it and whatever its size
    for (let i = 0; i < 300; i += 1) {
      const n = hex.MIN_SIZE + (i % (hex.MAX_SIZE - hex.MIN_SIZE + 1));
      const filled = Array.from({ length: n * n }, () => (Math.random() < 0.5 ? "r" : "g"));
      const chains = [hex.winPath(filled, n, "r"), hex.winPath(filled, n, "g")];
      assert.equal(chains.filter(Boolean).length, 1, "one chain, never two and never none");
    }

    // the chain comes back in order, by the shortest way, and leaves out the rest
    const cellAt = (row, col) => row * 5 + col;
    const chain = new Array(25).fill(null);
    for (const [r, c] of [[0, 3], [1, 2], [2, 2], [3, 1], [4, 1], [2, 1], [0, 0]]) chain[cellAt(r, c)] = "r";
    assert.deepEqual(
      hex.outcomeOf(chain, 5),
      { winner: "r", path: [[0, 3], [1, 2], [2, 2], [3, 1], [4, 1]].map(([r, c]) => cellAt(r, c)) },
      "edge to edge, one stone after another"
    );
    assert.equal(hex.winPath(chain, 5, "g"), null);
    const slant = new Array(25).fill(null);
    for (let i = 0; i < 5; i += 1) slant[cellAt(i, i)] = "r";
    assert.equal(hex.outcomeOf(slant, 5), null, "down and to the right is not a neighbour");

    // the swap: only the opening stone, only once, and mirrored to its new owner
    const opened = hex.play(hex.start(5), cellAt(1, 3));
    assert.equal(hex.canSwap(hex.start(5)), false, "there is nothing to take yet");
    assert.equal(hex.canSwap(opened), true);
    const stolen = hex.swap(opened);
    assert.equal(stolen.board[cellAt(3, 1)], "g", "the stone is green's, across the board");
    assert.equal(stolen.board.filter(Boolean).length, 1);
    assert.equal(stolen.turn, "r", "and red answers it");
    assert.equal(hex.swap(stolen).error, "no-swap", "it cannot be taken back");
    assert.equal(hex.swap(hex.play(opened, 0)).error, "no-swap", "nor taken late");
    assert.equal(hex.play(opened, cellAt(1, 3)).error, "taken");
    assert.equal(hex.play(opened, 25).error, "off-board");

    // sizes come from a client, so anything at all may be asked for
    assert.deepEqual([5, "13", 19, 4, 20, 7.5, "x", undefined].map(hex.sizeFrom), [5, 13, 19, 11, 11, 11, 11, 11]);

    // the machine takes a centre stone, leaves a corner one, and never offers a gift
    assert.equal(hex.pickMove(hex.play(hex.start(11), 60), "fair"), "swap");
    assert.notEqual(hex.pickMove(hex.play(hex.start(11), 0), "easy"), "swap");
    for (const n of [5, 11, 19]) {
      for (const colour of ["r", "g"]) {
        const gift = hex.play(hex.start(n, colour), hex.pickMove(hex.start(n, colour), "fair"));
        if (n > 7) assert.notEqual(hex.pickMove(gift, "easy"), "swap", "its own opening is not worth taking");
      }
    }

    // and at every level it finishes a chain before it blocks one
    const near = { ...hex.start(5, "g"), swapped: true };
    for (const r of [0, 1, 2, 3]) near.board[cellAt(r, 0)] = "r";
    for (const { id } of hex.LEVELS) assert.equal(hex.pickMove(near, id), cellAt(4, 0), `${id} blocks`);
    for (const c of [1, 2, 3, 4]) near.board[cellAt(1, c)] = "g";
    near.board[cellAt(1, 0)] = null;
    near.board[cellAt(2, 0)] = null;
    for (const { id } of hex.LEVELS) {
      assert.ok([cellAt(1, 0), cellAt(2, 0)].includes(hex.pickMove(near, id)), `${id} wins`);
    }

    const hexHost = await rooms.createRoom("Ada", "hex", { seat: "r", size: 5 });
    const hexCode = hexHost.room.code;
    const hexGuest = await rooms.joinRoom(hexCode, "Bo");
    const hexAct = (who, action, body) => rooms.act(hexCode, who.token, action, body);
    assert.equal((await hexAct(hexHost, "swap")).error, "no-swap");
    await hexAct(hexHost, "move", { cell: cellAt(1, 3) });
    assert.equal((await hexAct(hexHost, "swap")).error, "not-your-turn", "not your own stone");
    assert.ok(!(await hexAct(hexGuest, "swap")).error);
    for (let r = 0; r < 5; r += 1) {
      await hexAct(hexHost, "move", { cell: cellAt(r, 0) });
      await hexAct(hexGuest, "move", { cell: cellAt(r, 4) });
    }
    const hexState = rooms.publicState(await rooms.getRoom(hexCode), hexGuest.token);
    assert.equal(hexState.status, "won");
    assert.equal(hexState.winner, "r");
    assert.deepEqual(hexState.path, [0, 5, 10, 15, 20]);
    await rooms.requestRematch(hexCode, hexHost.token);
    await rooms.requestRematch(hexCode, hexGuest.token);
    const hexAgain = rooms.publicState(await rooms.getRoom(hexCode), hexGuest.token);
    assert.equal(hexAgain.turn, "g", "the loser opens the next one");
    assert.equal(hexAgain.size, 5, "on the same board");
    assert.equal(hexAgain.winner, null);
  }

  /* go -------------------------------------------------------------------- */
  const size = 9;
  const point = (row, col) => go.pointOf(size, row, col);

  // a stone in the corner with its last liberty filled comes off
  let stones = go.emptyBoard(size);
  stones = go.play(stones, size, point(0, 0), "w").board;
  stones = go.play(stones, size, point(0, 1), "b").board;
  const taken = go.play(stones, size, point(1, 0), "b");
  assert.deepEqual(taken.captured, [point(0, 0)]);
  assert.equal(taken.board[point(0, 0)], null);

  assert.equal(go.play(taken.board, size, point(0, 0), "w").error, "suicide");
  assert.equal(go.play(taken.board, size, point(0, 1), "w").error, "taken");
  assert.equal(go.play(taken.board, size, -1, "w").error, "off-board");

  // ko: black takes one stone, white cannot take it straight back
  let shape = go.emptyBoard(size);
  for (const [r, c] of [[0, 1], [1, 0], [2, 1]]) shape[point(r, c)] = "b";
  for (const [r, c] of [[0, 2], [1, 3], [2, 2], [1, 1]]) shape[point(r, c)] = "w";
  const koTake = go.play(shape, size, point(1, 2), "b");
  assert.deepEqual(koTake.captured, [point(1, 1)], "the lone white stone comes off");
  assert.equal(koTake.ko, point(1, 1), "and that point is closed by ko");
  assert.equal(
    go.play(koTake.board, size, point(1, 1), "w", koTake.ko).error,
    "ko",
    "white cannot take it straight back"
  );
  assert.ok(!go.play(koTake.board, size, point(1, 1), "w", null).error, "but can a turn later");

  // area scoring: one stone owns an empty board, and komi decides a bare one
  const lone = go.emptyBoard(size);
  lone[point(4, 4)] = "b";
  assert.deepEqual(go.score(lone, size), { b: 81, w: 6.5, winner: "b", margin: 74.5 });
  assert.equal(go.score(go.emptyBoard(size), size).winner, "w", "komi wins an empty board");

  // a wall down the middle splits the board in two
  const wall = go.emptyBoard(size);
  for (let row = 0; row < size; row += 1) {
    wall[point(row, 4)] = "b";
    wall[point(row, 5)] = "w";
  }
  assert.deepEqual(go.score(wall, size, 6.5), { b: 45, w: 42.5, winner: "b", margin: 2.5 });

  // marking a group dead takes its stones off and opens its territory up
  const withDead = go.score(wall, size, 6.5, [point(0, 5)]);
  assert.ok(withDead.w < 42.5, "white loses the stone and the territory behind it");

  assert.equal(go.territoryOf(lone, size).owner.filter(Boolean).length, 80);
  assert.equal(go.groupAt(wall, size, point(0, 4)).stones.length, 9, "the wall is one string");
  assert.equal(go.groupAt(go.emptyBoard(size), size, 0), null);

  // a board with nowhere left worth playing is a pass
  const filled = go.emptyBoard(size).map(() => "b");
  assert.equal(go.pickMove(filled, size, "w", "easy"), null);

  /* a whole go room, from the first stone to the count ---------------------- */
  const bigger = await rooms.createRoom("Ada", "go", { seat: "b", size: 13 });
  assert.equal(rooms.publicState(bigger.room, bigger.token).board.length, 169, "13x13 asked for");
  assert.equal(
    rooms.publicState((await rooms.createRoom("Ada", "go", { size: 4 })).room, null).size,
    9,
    "a size nobody plays falls back to 9x9"
  );

  const goHost = await rooms.createRoom("Ada", "go", { seat: "b", size: 9 });
  const goGuest = await rooms.joinRoom(goHost.room.code, "Bo");
  assert.equal(goGuest.seat, "w");

  const goCode = goHost.room.code;
  assert.equal((await rooms.act(goCode, goGuest.token, "move", { point: 0 })).error, "not-your-turn");
  await rooms.act(goCode, goHost.token, "move", { point: point(4, 4) });
  assert.equal((await rooms.act(goCode, goGuest.token, "move", { point: point(4, 4) })).error, "taken");
  await rooms.act(goCode, goGuest.token, "move", { point: point(0, 0) });

  assert.equal(
    (await rooms.act(goCode, goHost.token, "accept", {})).error,
    "not-counting",
    "there is nothing to agree on until both have passed"
  );

  await rooms.act(goCode, goHost.token, "pass", {});
  await rooms.act(goCode, goGuest.token, "pass", {});
  let goState = rooms.publicState(await rooms.getRoom(goCode), goHost.token);
  assert.equal(goState.status, "scoring", "two passes start the count");

  await rooms.act(goCode, goHost.token, "mark", { point: point(0, 0) });
  goState = rooms.publicState(await rooms.getRoom(goCode), goHost.token);
  assert.deepEqual(goState.dead, [point(0, 0)], "white's corner stone is marked dead");

  await rooms.act(goCode, goHost.token, "accept", {});
  await rooms.act(goCode, goGuest.token, "mark", { point: point(0, 0) });
  goState = rooms.publicState(await rooms.getRoom(goCode), goHost.token);
  assert.deepEqual(goState.dead, [], "marking the same group again brings it back");
  assert.deepEqual(goState.accepted, { b: false, w: false }, "a new mark needs new agreement");

  await rooms.act(goCode, goGuest.token, "mark", { point: point(0, 0) });
  await rooms.act(goCode, goHost.token, "accept", {});
  await rooms.act(goCode, goGuest.token, "accept", {});
  goState = rooms.publicState(await rooms.getRoom(goCode), goHost.token);
  assert.equal(goState.status, "won");
  assert.equal(goState.winner, "b", "black holds the whole board");
  assert.equal(goState.result.b, 81, "one stone plus everything it surrounds");
  assert.equal(goState.score.b, 1);

  /* reversi --------------------------------------------------------------- */
  const opening = rev.start();
  assert.deepEqual(rev.counts(opening), { b: 2, w: 2 });
  assert.deepEqual(
    [...rev.legalMoves(opening, "b").keys()].sort((a, b) => a - b),
    [rev.index(2, 3), rev.index(3, 2), rev.index(4, 5), rev.index(5, 4)],
    "the four opening moves"
  );

  const opened = rev.play(opening, rev.index(2, 3), "b");
  assert.deepEqual(opened.flipped, [rev.index(3, 3)], "one disc turns");
  assert.deepEqual(rev.counts(opened.board), { b: 4, w: 1 });
  assert.equal(rev.play(opening, rev.index(0, 0), "b").error, "turns-nothing");
  assert.equal(rev.play(opening, rev.index(3, 3), "b").error, "taken");
  assert.equal(rev.play(opening, 99, "b").error, "off-board");

  // a run only turns when your own disc closes it
  const openEnded = new Array(64).fill(null);
  openEnded[rev.index(4, 4)] = "w";
  assert.deepEqual(rev.flipsFor(openEnded, rev.index(4, 3), "b"), [], "nothing closes the run");

  // the turn comes back to you when the other side has nowhere to go: the board
  // is black but for two white discs walled in at the top, and one empty square
  const stuck = new Array(64).fill("b");
  stuck[rev.index(0, 1)] = "w";
  stuck[rev.index(0, 2)] = "w";
  stuck[rev.index(0, 3)] = null;
  assert.equal(rev.legalMoves(stuck, "w").size, 0, "white has nowhere to play");
  assert.equal(rev.legalMoves(stuck, "b").size, 1, "black can still close the run");
  assert.equal(rev.turnAfter(stuck, "b"), "b", "so the turn comes straight back");
  assert.equal(rev.outcomeOf(stuck), null, "and the game is not over while black can move");

  const finished = new Array(64).fill("b");
  finished[0] = "w";
  const decided = rev.outcomeOf(finished);
  assert.equal(decided.winner, "b");
  assert.equal(decided.counts.b, 63);

  const level = new Array(64).fill("b");
  for (let i = 0; i < 32; i += 1) level[i] = "w";
  assert.equal(rev.outcomeOf(level).winner, "draw");

  // the machine takes a corner when one is going
  const corner = rev.start();
  let stage = corner;
  for (const [point, disc] of [
    [rev.index(0, 1), "w"],
    [rev.index(0, 2), "b"],
  ]) {
    stage = stage.slice();
    stage[point] = disc;
  }
  assert.equal(
    rev.pickMove(stage, "b", "sharp"),
    rev.index(0, 0),
    "a corner beats every other square"
  );

  // a whole game, played out by the machine, ends
  let selfPlay = rev.start();
  let turn = "b";
  let plies = 0;
  while (turn && plies < 80) {
    const point = rev.pickMove(selfPlay, turn, "easy");
    if (point == null) break;
    selfPlay = rev.play(selfPlay, point, turn).board;
    turn = rev.turnAfter(selfPlay, turn);
    plies += 1;
  }
  assert.equal(turn, null, "a played-out game reaches a position nobody can move in");
  assert.ok(rev.outcomeOf(selfPlay), "and that position has a result");

  /* a reversi room ------------------------------------------------------- */
  const revHost = await rooms.createRoom("Ada", "reversi", { seat: "b" });
  const revGuest = await rooms.joinRoom(revHost.room.code, "Bo");
  const revCode = revHost.room.code;
  assert.equal(revGuest.seat, "w");
  assert.equal(
    (await rooms.act(revCode, revGuest.token, "move", { point: rev.index(2, 3) })).error,
    "not-your-turn"
  );
  assert.equal(
    (await rooms.act(revCode, revHost.token, "move", { point: 0 })).error,
    "turns-nothing",
    "the server refuses a move that turns nothing"
  );
  await rooms.act(revCode, revHost.token, "move", { point: rev.index(2, 3) });
  const revState = rooms.publicState(await rooms.getRoom(revCode), revGuest.token);
  assert.equal(revState.turn, "w");
  assert.deepEqual(revState.counts, { b: 4, w: 1 });
  assert.deepEqual(revState.flipped, [rev.index(3, 3)]);
  assert.ok(revState.moves.length > 0, "white is told where it may play");

  /* checkers -------------------------------------------------------------- */
  const men = chk.start();
  assert.deepEqual(chk.counts(men), { b: 12, r: 12, bKings: 0, rKings: 0 });
  assert.equal(chk.stepsFor(men, "b").length, 7, "seven opening moves each");
  assert.equal(chk.stepsFor(men, "r").length, 7);
  assert.ok(
    chk.stepsFor(men, "b").every((step) => step.captured === null),
    "and none of them takes anything"
  );

  // a capture anywhere makes every quiet move illegal
  const forced = new Array(64).fill(null);
  forced[chk.index(3, 2)] = "b";
  forced[chk.index(4, 3)] = "r";
  forced[chk.index(0, 1)] = "b"; // has quiet moves, and may not use them
  const only = chk.stepsFor(forced, "b");
  assert.equal(only.length, 1, "the jump is the only move on the board");
  assert.equal(only[0].captured, chk.index(4, 3));
  assert.equal(
    chk.applyStep(forced, chk.index(0, 1), chk.index(1, 0)).error,
    "illegal-move",
    "the quiet move is refused while a capture is going"
  );

  // a jump that can continue must continue, and only that piece may move
  const chain = new Array(64).fill(null);
  chain[chk.index(1, 2)] = "b";
  chain[chk.index(2, 3)] = "r";
  chain[chk.index(4, 5)] = "r";
  const hop1 = chk.applyStep(chain, chk.index(1, 2), chk.index(3, 4));
  assert.equal(hop1.captured, chk.index(2, 3));
  assert.equal(hop1.mustContinue, true, "another jump is on");
  const hop2 = chk.applyStep(hop1.board, chk.index(3, 4), chk.index(5, 6), chk.index(3, 4));
  assert.equal(hop2.captured, chk.index(4, 5));
  assert.equal(hop2.mustContinue, false, "and the chain is done");
  assert.equal(chk.counts(hop2.board).r, 0, "both men came off");

  // a man crowned by a jump stops there, whatever else was available
  const crowning = new Array(64).fill(null);
  crowning[chk.index(5, 2)] = "b";
  crowning[chk.index(6, 3)] = "r";
  crowning[chk.index(6, 5)] = "r";
  const crowned = chk.applyStep(crowning, chk.index(5, 2), chk.index(7, 4));
  assert.equal(crowned.crowned, true);
  assert.equal(crowned.board[chk.index(7, 4)], "B", "and it is a king now");
  assert.equal(crowned.mustContinue, false, "crowning ends the move");

  // men only go forward; kings go both ways
  const backwards = new Array(64).fill(null);
  backwards[chk.index(4, 3)] = "b";
  assert.ok(
    chk.stepsFor(backwards, "b").every((step) => step.to > chk.index(4, 3)),
    "a black man only moves down the board"
  );
  backwards[chk.index(4, 3)] = "B";
  assert.equal(chk.stepsFor(backwards, "b").length, 4, "a king moves all four ways");

  // nothing left to move is a loss
  const beaten = new Array(64).fill(null);
  beaten[chk.index(0, 1)] = "b";
  assert.deepEqual(chk.outcomeOf(beaten, "r"), { winner: "b", reason: "no move" });
  assert.equal(chk.outcomeOf(beaten, "b"), null);

  // whole moves carry the chain, so the machine plays one and takes both
  const whole = chk.fullMoves(chain, "b");
  assert.equal(whole.length, 1);
  assert.deepEqual(whole[0].path, [chk.index(1, 2), chk.index(3, 4), chk.index(5, 6)]);

  // and it takes a free capture rather than a quiet move
  assert.equal(chk.pickMove(forced, "b", "sharp").to, chk.index(5, 4));

  // mid-chain it takes the branch that eats the most, and nothing when the
  // piece has no jump left
  assert.equal(
    chk.bestChainStep(hop1.board, "b", chk.index(3, 4)).to,
    chk.index(5, 6),
    "the chain carries on"
  );
  assert.equal(chk.bestChainStep(chk.start(), "b", chk.index(2, 1)), null);

  /* a checkers room ------------------------------------------------------- */
  const chkHost = await rooms.createRoom("Ada", "checkers", { seat: "b" });
  const chkGuest = await rooms.joinRoom(chkHost.room.code, "Bo");
  const chkCode = chkHost.room.code;
  assert.equal(chkGuest.seat, "r");
  assert.equal(
    (await rooms.act(chkCode, chkGuest.token, "move", { from: chk.index(5, 0), to: chk.index(4, 1) }))
      .error,
    "not-your-turn"
  );
  assert.equal(
    (await rooms.act(chkCode, chkHost.token, "move", { from: chk.index(2, 1), to: chk.index(4, 3) }))
      .error,
    "illegal-move",
    "a man cannot jump an empty square"
  );
  await rooms.act(chkCode, chkHost.token, "move", { from: chk.index(2, 1), to: chk.index(3, 0) });
  const chkState = rooms.publicState(await rooms.getRoom(chkCode), chkGuest.token);
  assert.equal(chkState.turn, "r");
  assert.deepEqual(chkState.path, [chk.index(2, 1), chk.index(3, 0)]);
  assert.equal(chkState.steps.length, 7, "red is told its seven replies");
  assert.equal(chkState.counts.b, 12);

  /* tictactoe still works on the same store ------------------------------ */
  const ttt = await rooms.createRoom("Ada", "tictactoe", { seat: "X" });
  const tttGuest = await rooms.joinRoom(ttt.room.code, "Bo");
  for (const [i, index] of [0, 3, 1, 4, 2].entries()) {
    const who = i % 2 === 0 ? ttt.token : tttGuest.token;
    await rooms.act(ttt.room.code, who, "move", { index });
  }
  const tttState = rooms.publicState(await rooms.getRoom(ttt.room.code), ttt.token);
  assert.equal(tttState.status, "won");
  assert.equal(tttState.winner, "X");
  assert.deepEqual(tttState.line, [0, 1, 2]);

  /* picross --------------------------------------------------------------- */
  assert.deepEqual(pic.runsOf([1, 1, 0, 1, 2, 1]), [2, 1, 1], "a cross breaks a run like a gap");
  assert.deepEqual(pic.runsOf([0, 2, 0]), [0], "an empty line's clue is a zero");
  // the classic overlap: a run of 7 in 10 must cover the middle four
  assert.deepEqual(pic.solveLine([7], new Array(10).fill(-1)), [-1, -1, -1, 1, 1, 1, 1, -1, -1, -1]);
  assert.equal(pic.solveLine([3], [1, 0, 1, -1, -1]), null, "a clue that cannot fit is a contradiction");
  for (const size of pic.SIZES) {
    for (const level of pic.DIFFICULTIES) {
      const [low, high] = level.rounds[size.n];
      for (let i = 0; i < 4; i += 1) {
        const deal = pic.generate(size.id, level.id);
        const stats = {};
        const solved = pic.solveByLines(deal.clues, deal.n, stats);
        const name = `${level.label} ${size.label}`;
        assert.ok(!solved.includes(-1), `${name} solves by line logic alone`);
        assert.deepEqual(solved.map(Boolean), deal.solution, "and logic reaches the drawn picture");
        assert.ok(pic.isSolved(deal.solution.map(Number), deal.clues, deal.n));
        assert.ok(stats.rounds >= low && stats.rounds <= high, `${name} takes ${stats.rounds} sweeps`);
      }
    }
  }
  const picPreview = (await import("../lib/previews.js")).PICROSS_PREVIEW;
  assert.ok(!pic.solveByLines(picPreview.clues, picPreview.n).includes(-1), "the dashboard picture is a fair puzzle");

  /* codeword -------------------------------------------------------------- */
  assert.deepEqual(cw.grade("plant", "plant"), ["right", "right", "right", "right", "right"]);
  assert.deepEqual(cw.grade("plant", "stone"), ["gone", "near", "gone", "right", "gone"], "N in place, T elsewhere");
  // a repeated letter is graded only as often as the secret holds it
  assert.deepEqual(cw.grade("crane", "eerie"), ["gone", "gone", "near", "gone", "right"]);
  assert.deepEqual(cw.grade("speed", "erase"), ["near", "gone", "gone", "near", "near"]);
  const dict = new Set(["tree", "box", "walk"]);
  assert.ok(cw.isWord("trees", dict), "a plural of a listed word is a word");
  assert.ok(cw.isWord("boxes", dict) && cw.isWord("walked", dict), "so are -es and -ed");
  assert.ok(!cw.isWord("treex", dict));
  for (const level of cw.LEVELS) {
    const list = cw.ANSWERS[level.length];
    assert.ok(list.length >= 150, `${level.label} has a deep answer list`);
    assert.ok(list.every((w) => /^[a-z]+$/.test(w) && w.length === level.length));
    assert.equal(cw.pick(level.id).length, level.length);
  }

  /* hangman --------------------------------------------------------------- */
  for (const level of hm.LEVELS) {
    const pool = hm.poolFor(level.id);
    assert.ok(pool.length >= 30, `${level.label} has a pool worth playing`);
    assert.ok(pool.every(({ word }) => /^[a-z]+$/.test(word)), "single words, letters only");
    assert.ok(Math.max(...pool.map(({ word }) => word.length)) <= 13, "the longest word fits the slots");
    assert.notEqual(hm.pick(level.id, pool[0].word).word, pool[0].word, "never the same word twice running");
  }
  assert.equal(hm.misses("otter", new Set(["o", "x", "z", "t"])), 2);
  assert.ok(hm.isWon("otter", new Set(["o", "t", "e", "r"])));
  assert.ok(!hm.isWon("otter", new Set(["o", "t", "e"])));

  /* perceptle ------------------------------------------------------------- */
  {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const round = pc.newRound(rnd);
    assert.deepEqual(
      pc.TESTS.map((t) => t.id),
      ["count", "track", "angle", "tempo", "split"],
      "tests follow the Perceptle order"
    );
    assert.equal(round.count.dots.length, round.count.n, "every counted dot is drawn");
    assert.equal(pc.SCORE.count(round.count, round.count.n), 100, "the right count is perfect");
    assert.equal(pc.SCORE.count({ n: 50 }, 30), 0, "40% off scores nothing");
    assert.equal(pc.SCORE.angle({ target: 355 }, 5), 67, "angles are measured round the circle");
    assert.equal(pc.SCORE.angle({ target: 90 }, 90), 100);
    const landed = pc.trackAt(round.track, round.track.time);
    assert.ok(Math.abs(landed.x - round.track.land) < 1e-9 && Math.abs(landed.y - 54) < 1e-9, "the throw lands where it says");
    assert.equal(pc.SCORE.track(round.track, round.track.land + 10), 50);
    const beat = { interval: 500 };
    assert.equal(pc.SCORE.tempo(beat, [2000, 2500, 3000, 3500]), 100, "on the beat is perfect");
    assert.equal(pc.SCORE.tempo(beat, [2000, 2500]), 0, "two missing taps sink it");
    assert.equal(pc.SCORE.split({ num: 1, den: 4 }, 25), 100);
    assert.equal(pc.SCORE.split({ num: 1, den: 4 }, 31), 50);
    assert.equal(pc.total([100, 50]), 75);
    assert.deepEqual([95, 85, 70, 55, 40, 39].map(pc.grade), ["S", "A", "B", "C", "D", "F"]);

    // daily rounds are deterministic per UTC date key
    const d1 = pc.dailyRound("2026-12-05");
    const d2 = pc.dailyRound("2026-12-05");
    assert.equal(d1.count.n, d2.count.n);
    assert.equal(d1.angle.target, d2.angle.target);
    assert.equal(d1.tempo.interval, d2.tempo.interval);
    assert.equal(d1.split.num, d2.split.num);
    assert.equal(d1.split.den, d2.split.den);
  }

  /* minesweeper ----------------------------------------------------------- */
  const beginner = ms.levelOf("beginner");
  assert.equal(beginner.cols * beginner.rows, 81);
  assert.equal(ms.levelOf("nonsense").id, "beginner", "an unknown field falls back");
  assert.equal(ms.neighboursOf(9, 9, 0).length, 3, "a corner touches three squares");
  assert.equal(ms.neighboursOf(9, 9, 40).length, 8, "the middle touches eight");

  // the first click, and everything around it, is never a mine
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const safe = Math.floor(Math.random() * 81);
    const field = ms.plant(9, 9, 10, safe);
    assert.equal(field.mines.filter(Boolean).length, 10, "ten mines, every time");
    assert.equal(field.mines[safe], false, "the click is safe");
    for (const around of ms.neighboursOf(9, 9, safe)) {
      assert.equal(field.mines[around], false, "and so is everything it touches");
    }
    // so the first click always opens more than one square
    const opened = ms.openFrom(field, new Array(81).fill(false), new Array(81).fill(false), safe);
    assert.ok(opened.filter(Boolean).length > 1, "the first click opens a space");
  }

  // the counts are the mines around each square
  const counted = ms.plant(9, 9, 10, 40);
  for (let point = 0; point < 81; point += 1) {
    if (counted.mines[point]) continue;
    const around = ms.neighboursOf(9, 9, point).filter((n) => counted.mines[n]).length;
    assert.equal(counted.near[point], around);
  }

  // a board too crowded for a whole safe patch keeps the click itself safe
  const crowded = ms.plant(3, 3, 8, 4);
  assert.equal(crowded.mines.filter(Boolean).length, 8);
  assert.equal(crowded.mines[4], false);

  // a hand-laid field: one mine, everything else open by one click
  const hand = { cols: 3, rows: 3, count: 1, mines: new Array(9).fill(false), near: new Array(9).fill(0) };
  hand.mines[0] = true;
  hand.near = hand.mines.map((mine, point) =>
    mine ? 0 : ms.neighboursOf(3, 3, point).filter((n) => hand.mines[n]).length
  );
  const shut = new Array(9).fill(false);
  const noFlags = new Array(9).fill(false);
  const swept = ms.openFrom(hand, shut, noFlags, 8);
  assert.equal(swept.filter(Boolean).length, 8, "one press clears everything but the mine");
  assert.equal(ms.isWon(hand, swept), true);
  assert.equal(ms.isWon(hand, shut), false);

  // a flag stops the flood, and counts against the mines left
  const guarded = new Array(9).fill(false);
  guarded[1] = true;
  const blocked = ms.openFrom(hand, shut, guarded, 8);
  assert.equal(blocked[1], false, "the flood goes around a flag");
  assert.equal(ms.minesLeft(hand, guarded), 0);
  assert.equal(ms.minesLeft(hand, noFlags), 1);

  // chording opens the rest only once the flags match the number
  const chordField = ms.plant(9, 9, 10, 40);
  const marked = new Array(81).fill(false);
  let numbered = -1;
  for (let point = 0; point < 81; point += 1) {
    if (!chordField.mines[point] && chordField.near[point] === 1) {
      numbered = point;
      break;
    }
  }
  assert.ok(numbered >= 0, "some square touches exactly one mine");
  const touching = ms.neighboursOf(9, 9, numbered);
  const oneOpen = new Array(81).fill(false);
  oneOpen[numbered] = true;
  assert.equal(
    ms.chordAt(chordField, oneOpen, marked, numbered).revealed,
    oneOpen,
    "nothing happens while the flags do not match"
  );
  marked[touching.find((cell) => chordField.mines[cell])] = true;
  const chorded = ms.chordAt(chordField, oneOpen, marked, numbered);
  assert.ok(chorded.revealed.filter(Boolean).length > 1, "and everything else opens once they do");
  assert.equal(chorded.hit, false, "with the mine flagged, nothing blows up");

  {
    /* backgammon ------------------------------------------------------------ */
    const race0 = bg.start();
    assert.equal(bg.pipCount(race0, "w"), 167, "the opening is a hundred and sixty-seven pips");
    assert.equal(bg.pipCount(race0, "b"), 167);
    assert.equal(
      race0.board.filter((n) => n > 0).reduce((a, b) => a + b, 0),
      15,
      "fifteen checkers a side"
    );

    const blank = () => ({ board: new Array(24).fill(0), bar: { w: 0, b: 0 }, off: { w: 0, b: 0 } });

    // doubles are played four times over
    assert.equal(bg.turnOptions(race0, "w", [6, 6, 6, 6])[0].length, 4);

    // a checker on the bar comes in before anything else moves
    const barred = blank();
    barred.board[10] = 2;
    barred.bar.w = 1;
    const fromBar = bg.nextPlays(bg.turnOptions(barred, "w", [3, 4]));
    assert.ok(fromBar.length > 0 && fromBar.every((play) => play.from === "bar"), "the bar comes first");
    assert.deepEqual(fromBar.map((play) => play.to).sort((a, b) => a - b), [20, 21]);

    // and stays there while both entry points are shut
    const shutOut = blank();
    shutOut.board[21] = -2;
    shutOut.board[20] = -2;
    shutOut.bar.w = 1;
    assert.equal(bg.turnOptions(shutOut, "w", [3, 4]).length, 0, "no way in is no move at all");

    // when only one die can be played it has to be the higher one
    const onlyOne = blank();
    onlyOne.board[10] = 1;
    onlyOne.board[9] = -2; // the 1 is shut
    onlyOne.board[7] = -2;
    onlyOne.board[6] = -2;
    const onlyHigh = bg.turnOptions(onlyOne, "w", [1, 5]);
    assert.equal(onlyHigh.length, 1);
    assert.equal(onlyHigh[0][0].die, 5, "the five, not the one");

    // bearing off: an exact roll always, a bigger one only from the furthest point
    const bearing = blank();
    bearing.board[3] = 1;
    bearing.board[1] = 1;
    assert.deepEqual(
      bg.playsWithDie(bearing, "w", 4).map((play) => `${play.from}>${play.to}`),
      ["3>off"],
      "four bears off the four-point exactly"
    );
    assert.deepEqual(
      bg.playsWithDie(bearing, "w", 6).map((play) => `${play.from}>${play.to}`),
      ["3>off"],
      "and six only takes the furthest checker"
    );
    const alone = blank();
    alone.board[1] = 1;
    assert.deepEqual(bg.playsWithDie(alone, "w", 6).map((play) => play.to), ["off"]);

    // a lone checker gets sent back
    const lone = blank();
    lone.board[10] = 1;
    lone.board[7] = -1;
    const hit = bg.playsWithDie(lone, "w", 3)[0];
    assert.equal(hit.hit, true);
    const afterHit = bg.applyPlay(lone, "w", hit);
    assert.equal(afterHit.bar.b, 1, "onto the bar");
    assert.equal(afterHit.board[7], 1, "and the point is white's");

    // what a win is worth
    const plain = blank();
    plain.off.w = 15;
    plain.off.b = 2;
    plain.board[20] = -1;
    assert.deepEqual(bg.isOver(plain), { winner: "w", value: 1, reason: "the game" });

    const gammon = blank();
    gammon.off.w = 15;
    gammon.board[20] = -3;
    assert.equal(bg.isOver(gammon).value, 2, "nothing borne off is a gammon");

    const deep = blank();
    deep.off.w = 15;
    deep.board[2] = -3;
    assert.equal(bg.isOver(deep).value, 3, "still in the winner's home is a backgammon");

    assert.equal(bg.isOver(race0), null);

    // the opening three-one makes the five point, which is the book move
    const book = bg.pickSequence(race0, "w", [3, 1], "sharp");
    assert.deepEqual(
      book.map((play) => `${play.from}/${play.to}`).sort(),
      ["5/4", "7/4"],
      "8/5 6/5 in this board's numbering"
    );

    // a whole game finishes
    let race = bg.start();
    let side = "w";
    let turns = 0;
    while (!bg.isOver(race) && turns < 500) {
      const path = bg.pickSequence(race, side, bg.roll(), "fair");
      if (path) for (const play of path) race = bg.applyPlay(race, side, play);
      side = bg.other(side);
      turns += 1;
    }
    const raced = bg.isOver(race);
    assert.ok(raced, "somebody bears off");
    assert.equal(race.off[raced.winner], 15);

    /* a backgammon room, where the dice are the server's --------------------- */
    const bgHost = await rooms.createRoom("Ada", "backgammon", { seat: "w" });
    const bgGuest = await rooms.joinRoom(bgHost.room.code, "Bo");
    const bgCode = bgHost.room.code;
    let bgState = rooms.publicState(await rooms.getRoom(bgCode), bgHost.token);
    assert.ok(bgState.dice.length >= 2, "the first roll is down as soon as both seats are filled");
    assert.ok(bgState.plays.length > 0, "and the mover is told what it may do");

    const onRoll = bgState.turn === "w" ? bgHost.token : bgGuest.token;
    const waiting = bgState.turn === "w" ? bgGuest.token : bgHost.token;
    assert.equal(
      (await rooms.act(bgCode, waiting, "move", bgState.plays[0])).error,
      "not-your-turn",
      "the other side cannot move the dice it did not roll"
    );
    assert.equal((await rooms.act(bgCode, onRoll, "move", { from: 99, to: 98 })).error, "illegal-move");
    assert.equal((await rooms.act(bgCode, onRoll, "undo", {})).error, "nothing-to-undo");

    const firstPlay = bgState.plays[0];
    await rooms.act(bgCode, onRoll, "move", { from: firstPlay.from, to: firstPlay.to });
    bgState = rooms.publicState(await rooms.getRoom(bgCode), bgHost.token);
    assert.equal(bgState.played.length, 1);
    assert.equal(bgState.used.filter(Boolean).length, 1, "one die spent");

    await rooms.act(bgCode, onRoll, "undo", {});
    bgState = rooms.publicState(await rooms.getRoom(bgCode), bgHost.token);
    assert.equal(bgState.played.length, 0, "and a turn can be taken back to where it started");
    assert.equal(bgState.used.filter(Boolean).length, 0);
  }

  /* the rules an implementation usually gets wrong ------------------------ */
  {
    const S = 9;
    const at = (row, col) => go.pointOf(S, row, col);

    // filling your own last liberty is suicide — unless the same stone takes
    // something, which is checked first
    const snap = go.emptyBoard(S);
    snap[at(0, 0)] = "w";
    snap[at(0, 1)] = "b";
    snap[at(1, 1)] = "b";
    snap[at(2, 0)] = "b";
    const takes = go.play(snap, S, at(1, 0), "b");
    assert.equal(takes.error, undefined, "it captures, so it is not suicide");
    assert.deepEqual(takes.captured, [at(0, 0)]);

    // a whole string comes off at once, and taking more than one stone can
    // never be a ko
    const pair = go.emptyBoard(S);
    pair[at(0, 0)] = "w";
    pair[at(0, 1)] = "w";
    pair[at(1, 0)] = "b";
    pair[at(1, 1)] = "b";
    const both = go.play(pair, S, at(0, 2), "b");
    assert.deepEqual(both.captured.sort((a, b) => a - b), [at(0, 0), at(0, 1)]);
    assert.equal(both.ko, null, "two stones off is never a ko");

    // and the ko point reopens the moment anybody plays elsewhere
    const koShape = go.emptyBoard(S);
    for (const [r, c] of [[0, 1], [1, 0], [2, 1]]) koShape[at(r, c)] = "b";
    for (const [r, c] of [[0, 2], [1, 3], [2, 2], [1, 1]]) koShape[at(r, c)] = "w";
    const took = go.play(koShape, S, at(1, 2), "b");
    assert.equal(go.play(took.board, S, at(6, 6), "w", took.ko).ko, null, "a plain move clears it");

    // an empty point touching both colours belongs to neither
    const dame = go.emptyBoard(S);
    for (let row = 0; row < S; row += 1) {
      dame[at(row, 3)] = "b";
      dame[at(row, 5)] = "w";
    }
    const { owner } = go.territoryOf(dame, S);
    for (let row = 0; row < S; row += 1) {
      assert.equal(owner[at(row, 4)], null, "the column between two walls is neutral");
    }

    // nobody fills a one-point eye: its owner will not, and the other side
    // cannot, because playing there is suicide
    const eye = go.emptyBoard(S);
    eye[at(0, 1)] = "b";
    eye[at(1, 0)] = "b";
    eye[at(1, 1)] = "b";
    assert.ok(!go.legalMoves(eye, S, "b").includes(at(0, 0)), "black leaves its own eye alone");
    assert.equal(go.play(eye, S, at(0, 0), "w").error, "suicide");

    // one live enemy stone gives a region a second border, so the whole of it
    // counts as neutral. Marking that stone dead is what hands the region over,
    // and it is worth far more than the stone.
    const invaded = go.emptyBoard(S);
    for (let row = 0; row < S; row += 1) {
      invaded[at(row, 4)] = "b";
      invaded[at(row, 5)] = "w";
    }
    invaded[at(0, 0)] = "w";
    const standing = go.score(invaded, S, 0);
    const marked = go.score(invaded, S, 0, [at(0, 0)]);
    assert.equal(standing.b, 9, "black scores its wall and nothing else");
    assert.equal(marked.b, 45, "and the whole region once the stone is dead");
    assert.equal(marked.w, standing.w - 1, "white loses only the stone itself");

    /* backgammon ---------------------------------------------------------- */
    const bare = () => ({
      board: new Array(24).fill(0),
      bar: { w: 0, b: 0 },
      off: { w: 0, b: 0 },
    });

    // both dice have to be played when just one order of them works: here the
    // three is shut, so the four must go first or the turn dies half-played
    const order = bare();
    order.board[12] = 1;
    order.board[9] = -2;
    const forcedOrder = bg.turnOptions(order, "w", [3, 4]);
    assert.equal(forcedOrder[0].length, 2, "both dice get played");
    assert.equal(forcedOrder[0][0].die, 4, "and the four has to go first");

    // nothing bears off while a checker is still sitting on the bar
    const barredOff = bare();
    barredOff.board[3] = 1;
    barredOff.bar.w = 1;
    assert.ok(
      bg.playsWithDie(barredOff, "w", 4).every((play) => play.to !== "off"),
      "the bar comes first, always"
    );

    // coming in off the bar can send a blot back
    const entering = bare();
    entering.bar.w = 1;
    entering.board[21] = -1;
    const entry = bg.playsWithDie(entering, "w", 3);
    assert.equal(entry.length, 1);
    assert.equal(entry[0].hit, true);
    const entered = bg.applyPlay(entering, "w", entry[0]);
    assert.equal(entered.bar.b, 1, "and the blot goes to the bar");
    assert.equal(entered.board[21], 1);

    // what the win is worth: one off is a plain game, none off is a gammon,
    // and stranded in the winner's home or on the bar is a backgammon
    const plain = bare();
    plain.off.w = 15;
    plain.off.b = 1;
    assert.equal(bg.isOver(plain).value, 1);
    const gammon = bare();
    gammon.off.w = 15;
    gammon.board[12] = -1;
    assert.equal(bg.isOver(gammon).value, 2);
    const backgammon = bare();
    backgammon.off.w = 15;
    backgammon.board[2] = -1;
    assert.equal(bg.isOver(backgammon).value, 3, "still in white's home");
    const onTheBar = bare();
    onTheBar.off.w = 15;
    onTheBar.bar.b = 1;
    assert.equal(bg.isOver(onTheBar).value, 3, "and so is the bar");

    // doubles bring in four checkers off the bar
    const flooded = bare();
    flooded.bar.w = 4;
    const allFour = bg.turnOptions(flooded, "w", [2, 2, 2, 2]);
    assert.equal(allFour[0].length, 4);
    assert.ok(allFour[0].every((play) => play.from === "bar"));

    /* checkers ------------------------------------------------------------ */

    // offered a single take and a double, the whole move is the double
    const branching = new Array(64).fill(null);
    branching[chk.index(1, 2)] = "b";
    branching[chk.index(2, 3)] = "r";
    branching[chk.index(4, 5)] = "r";
    branching[chk.index(2, 1)] = "r";
    assert.equal(
      Math.max(...chk.fullMoves(branching, "b").map((move) => move.path.length)),
      3,
      "the two-jump chain is found"
    );

    // a king carries a chain backwards
    const royal = new Array(64).fill(null);
    royal[chk.index(3, 2)] = "B";
    royal[chk.index(4, 3)] = "r";
    royal[chk.index(4, 5)] = "r";
    const down = chk.applyStep(royal, chk.index(3, 2), chk.index(5, 4));
    assert.equal(down.mustContinue, true);
    const backUp = chk.applyStep(down.board, chk.index(5, 4), chk.index(3, 6), chk.index(5, 4));
    assert.equal(backUp.captured, chk.index(4, 5), "and takes the second going the other way");

    // a king that leaves the crown row is still a king
    const stepping = new Array(64).fill(null);
    stepping[chk.index(7, 4)] = "B";
    assert.equal(
      chk.applyStep(stepping, chk.index(7, 4), chk.index(6, 3)).board[chk.index(6, 3)],
      "B"
    );

    // pieces on the board are not the same as a move on the board
    const boxed = new Array(64).fill(null);
    boxed[chk.index(0, 1)] = "r";
    boxed[chk.index(1, 0)] = "b";
    boxed[chk.index(1, 2)] = "b";
    assert.equal(chk.stepsFor(boxed, "r").length, 0, "red is boxed in");
    assert.deepEqual(chk.outcomeOf(boxed, "r"), { winner: "b", reason: "no move" });

    /* reversi ------------------------------------------------------------- */

    // one disc can turn a run in every direction at once
    const star = new Array(64).fill(null);
    for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
      star[rev.index(4 + dr, 4 + dc)] = "w";
      star[rev.index(4 + dr * 2, 4 + dc * 2)] = "b";
    }
    assert.equal(rev.flipsFor(star, rev.index(4, 4), "b").length, 8, "all eight runs turn");

    // a gap breaks a run, however it ends
    const gapped = new Array(64).fill(null);
    gapped[rev.index(4, 5)] = "w";
    gapped[rev.index(4, 7)] = "b";
    assert.deepEqual(rev.flipsFor(gapped, rev.index(4, 4), "b"), [], "the empty square breaks it");

    // a side with no move is passed over, and the turn comes straight back
    const noReply = new Array(64).fill("b");
    noReply[rev.index(0, 0)] = null;
    noReply[rev.index(0, 1)] = "w";
    assert.equal(rev.legalMoves(noReply, "w").size, 0, "white has nothing");
    assert.equal(rev.turnAfter(noReply, "b"), "b", "so black goes again");
    assert.equal(rev.outcomeOf(noReply), null, "and the game is still on");

    // but when neither can move it is over, however empty the board is
    const stuck = new Array(64).fill(null);
    stuck[rev.index(0, 0)] = "b";
    assert.equal(rev.outcomeOf(stuck).winner, "b", "one disc and nowhere to play");
  }

  console.log("game checks pass");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
