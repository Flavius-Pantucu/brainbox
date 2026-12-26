// Hex rules and opponent. Pure functions — the same logic runs in the browser
// for local play and on the server for online rooms.
//
// The board is a rhombus of size × size, stored row by row. Red joins the top
// row to the bottom one, Green the first column to the last. A full board always
// holds exactly one such chain, so there is no draw to account for anywhere.

export const MIN_SIZE = 5;
export const MAX_SIZE = 19;
export const DEFAULT_SIZE = 11;

export const other = (colour) => (colour === "r" ? "g" : "r");

// Whatever a client asks for, the board it gets is one that can be played on.
export function sizeFrom(value) {
  const size = Number(value);
  return Number.isInteger(size) && size >= MIN_SIZE && size <= MAX_SIZE ? size : DEFAULT_SIZE;
}

// The six neighbours, going round. The order matters: two cells next to each
// other in this list also touch each other, which is what makes a bridge.
const RING = [
  [-1, 0],
  [-1, 1],
  [0, 1],
  [1, 0],
  [1, -1],
  [0, -1],
];

export const start = (size = DEFAULT_SIZE, opener = "r") => ({
  size,
  board: new Array(size * size).fill(null),
  turn: opener,
  last: null,
  swapped: false,
});

export function play(state, cell) {
  const { board, turn } = state;
  if (!Number.isInteger(cell) || cell < 0 || cell >= board.length) return { error: "off-board" };
  if (board[cell]) return { error: "taken" };
  const next = board.slice();
  next[cell] = turn;
  return { ...state, board: next, turn: other(turn), last: cell };
}

/* ---------------------------------------------------------- the swap rule --- */

// Moving first is worth so much in Hex that the second player may answer the
// opening stone by taking it. Only that stone, and only once.
export const canSwap = (state) =>
  !state.swapped && state.board.filter(Boolean).length === 1;

// The colours stay with the players and the stone changes hands instead,
// mirrored across the board so it is worth to its new owner exactly what it was
// worth to the old one. That is the same game as trading chairs, and nobody has
// to remember that they are suddenly the other colour.
export function swap(state) {
  if (!canSwap(state)) return { error: "no-swap" };
  const { size, board, turn } = state;
  const from = board.findIndex(Boolean);
  const to = (from % size) * size + Math.floor(from / size);
  const next = new Array(board.length).fill(null);
  next[to] = turn;
  return { ...state, board: next, turn: other(turn), last: to, swapped: true };
}

/* ------------------------------------------------------------ the winner --- */

// The shortest chain of `colour` from its first edge to its second, in order, or
// null. In order because the board lights it one stone at a time.
export function winPath(board, size, colour) {
  const depth = (cell) => (colour === "r" ? Math.floor(cell / size) : cell % size);
  const from = new Map();
  const queue = [];
  for (let cell = 0; cell < board.length; cell += 1) {
    if (board[cell] === colour && depth(cell) === 0) {
      from.set(cell, null);
      queue.push(cell);
    }
  }

  // the queue grows as it is walked, which is what makes this breadth first
  for (const cell of queue) {
    if (depth(cell) === size - 1) {
      const path = [];
      for (let at = cell; at != null; at = from.get(at)) path.push(at);
      return path.reverse();
    }
    const row = Math.floor(cell / size);
    const col = cell % size;
    for (const [dr, dc] of RING) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const next = r * size + c;
      if (board[next] !== colour || from.has(next)) continue;
      from.set(next, cell);
      queue.push(next);
    }
  }
  return null;
}

export function outcomeOf(board, size) {
  for (const winner of ["r", "g"]) {
    const path = winPath(board, size, winner);
    if (path) return { winner, path };
  }
  return null;
}

/* -------------------------------------------------------------- opponent --- */

export const LEVELS = [
  { id: "easy", label: "Loose", budget: 30, slip: 0.3 },
  { id: "fair", label: "Fair", budget: 200, slip: 0 },
  { id: "sharp", label: "Sharp", budget: 800, slip: 0 },
];

const RED = 1;
const GREEN = 2;
const WALL = 3;

const newNode = (cell) => ({ cell, visits: 0, wins: 0, seen: 0, seenWins: 0, kids: null });

// How long the all-moves-as-first count is trusted over a cell's own results.
const RAVE = 600;

function promise(node) {
  // seenWins over seen, pulled towards even while there is little of it
  const rave = (node.seenWins + 1) / (node.seen + 2);
  if (!node.visits) return rave;
  const trust = Math.sqrt(RAVE / (3 * node.visits + RAVE));
  return trust * rave + (1 - trust) * (node.wins / node.visits);
}

// Monte-Carlo tree search. Each pass walks the tree, then fills the rest of the
// board at random and sees whose chain it holds. Two things lift it above plain
// random filling: every cell the winner ended up holding is credited (RAVE), and
// a stone pushed into a bridge is answered on the bridge's other side.
//
// ponytail: runs on the main thread, on a time budget; a worker is the upgrade
// if the pause on Sharp ever gets in the way.
function search(state, budget) {
  const { size } = state;
  const wide = size + 2; // a border of edge stones, so the edges need no special case
  const base = new Uint8Array(wide * wide);
  for (let i = 1; i <= size; i += 1) {
    base[i] = RED;
    base[(size + 1) * wide + i] = RED;
    base[i * wide] = GREEN;
    base[i * wide + size + 1] = GREEN;
  }
  for (const corner of [0, size + 1, (size + 1) * wide, wide * wide - 1]) base[corner] = WALL;

  const ring = RING.map(([dr, dc]) => dr * wide + dc);
  const order = []; // the empty cells; the first `played` of them are the ones filled
  const place = new Int32Array(wide * wide); // where in `order` a cell sits
  state.board.forEach((stone, cell) => {
    const at = (Math.floor(cell / size) + 1) * wide + (cell % size) + 1;
    if (stone) base[at] = stone === "r" ? RED : GREEN;
    else place[at] = order.push(at) - 1;
  });

  const cells = new Uint8Array(base.length);
  const stack = new Int32Array(base.length);
  const reached = new Uint8Array(base.length);
  let played = 0;

  const fill = (cell, side) => {
    const swapped = order[played];
    const at = place[cell];
    order[at] = swapped;
    place[swapped] = at;
    order[played] = cell;
    place[cell] = played;
    played += 1;
    cells[cell] = side;
  };

  // the empty half of a bridge that `cell` has just been pushed into
  const bridgeReply = (cell, owner) => {
    for (let i = 0; i < 6; i += 1) {
      const between = cell + ring[(i + 1) % 6];
      if (
        cells[between] === 0 &&
        cells[cell + ring[i]] === owner &&
        cells[cell + ring[(i + 2) % 6]] === owner
      ) {
        return between;
      }
    }
    return 0;
  };

  const redWins = () => {
    reached.fill(0);
    let top = 0;
    for (let i = 1; i <= size; i += 1) stack[top++] = i;
    while (top) {
      const cell = stack[--top];
      for (let i = 0; i < 6; i += 1) {
        const next = cell + ring[i];
        if (next < 0 || cells[next] !== RED || reached[next]) continue;
        if (next > (size + 1) * wide) return true;
        reached[next] = 1;
        stack[top++] = next;
      }
    }
    return false;
  };

  const me = state.turn === "r" ? RED : GREEN;
  const root = newNode(0);
  const deadline = Date.now() + budget;

  do {
    cells.set(base);
    played = 0;
    let side = me;
    let node = root;
    const path = [root];

    while (node.kids?.length) {
      let best = null;
      let value = -1;
      for (const kid of node.kids) {
        const worth = promise(kid);
        if (worth > value) {
          value = worth;
          best = kid;
        }
      }
      fill(best.cell, side);
      side = 3 - side;
      node = best;
      path.push(node);
    }
    // a leaf earns children on its second visit, which keeps the tree small
    if (node === root || node.visits) node.kids = order.slice(played).map(newNode);

    // stones laid after a chain is complete cannot break it, so the walk and the
    // filling never have to stop and check
    let reply = 0;
    while (played < order.length) {
      const cell = reply || order[played + Math.floor(Math.random() * (order.length - played))];
      fill(cell, side);
      side = 3 - side;
      reply = bridgeReply(cell, side);
    }

    const winner = redWins() ? RED : GREEN;
    side = me; // whoever moves from path[0]
    for (const step of path) {
      step.visits += 1;
      if (winner !== side) step.wins += 1; // counted for whoever moved into it
      for (const kid of step.kids ?? []) {
        if (cells[kid.cell] !== side) continue;
        kid.seen += 1;
        if (winner === side) kid.seenWins += 1;
      }
      side = 3 - side;
    }
  } while (Date.now() < deadline);

  const best = root.kids.reduce((a, b) => (b.visits > a.visits ? b : a));
  return (Math.floor(best.cell / wide) - 1) * size + (best.cell % wide) - 1;
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// With the swap rule in force the strongest opening is a gift, so the machine
// opens near an edge, where the stone is worth about as much as the move.
function opening(size, colour) {
  const [row, col] = pick([
    [2, 0],
    [1, 2],
    [size - 2, 0],
  ]);
  return colour === "r" ? row * size + col : col * size + row;
}

// Whether an opening stone is good enough to take. Near an edge it is not, and
// anywhere inside that it is. A rule rather than a search, because one stone in
// the search is too close to even to call.
function worthTaking({ size, board }) {
  const cell = board.findIndex(Boolean);
  const row = Math.floor(cell / size);
  const col = cell % size;
  return Math.min(row, col, size - 1 - row, size - 1 - col) >= (size < 8 ? 1 : 2);
}

// The machine's answer: a cell, or "swap".
export function pickMove(state, level) {
  const { board, size, turn } = state;
  const setting = LEVELS.find((l) => l.id === level) || LEVELS[1];
  const open = board.flatMap((stone, cell) => (stone ? [] : [cell]));
  if (!open.length) return null;
  if (open.length === board.length) return opening(size, turn);

  // any level takes a win and blocks one: missing those is not easy, it is broken
  for (const colour of [turn, other(turn)]) {
    for (const cell of open) {
      const { board: next } = play({ ...state, turn: colour }, cell);
      if (winPath(next, size, colour)) return cell;
    }
  }

  if (canSwap(state) && worthTaking(state)) return "swap";
  if (setting.slip && Math.random() < setting.slip) return pick(open);

  // the budget grows with the board rather than the machine getting quietly worse
  return search(state, Math.min(1200, setting.budget * (size / DEFAULT_SIZE)));
}
