// The catalog. One entry per game the board can hang a plate for.
export const GAMES = [
  {
    id: "chess",
    name: "Chess",
    slug: "chess",
    line: "An analysis board, a Stockfish opponent, or a room code.",
    // What a finished session is measured in, on this game's plates.
    measure: "moves",
    outcomes: true,
    online: true,
    seats: 2,
  },
  {
    id: "go",
    name: "Go",
    slug: "go",
    line: "Stones, liberties and territory — 9×9 up to 19×19.",
    measure: "games",
    outcomes: true,
    online: true,
    seats: 2,
  },
  {
    id: "minesweeper",
    name: "Minesweeper",
    slug: "minesweeper",
    line: "Read the numbers, flag the mines, open everything else.",
    measure: "time",
    outcomes: true,
    online: false,
  },
  {
    id: "sudoku",
    name: "Sudoku",
    slug: "sudoku",
    line: "A fresh grid every game, three mistakes, the clock running.",
    measure: "time",
    outcomes: true,
    online: false,
  },
  {
    id: "picross",
    name: "PiCross",
    slug: "picross",
    line: "Read the numbers, fill the runs, and a picture comes out of the grid.",
    measure: "time",
    outcomes: true,
    online: false,
  },
  {
    id: "codeword",
    name: "Codeword",
    slug: "codeword",
    line: "Two numbers a guess, and the hidden word is yours to deduce.",
    measure: "time",
    outcomes: true,
    online: false,
  },
  {
    id: "hangman",
    name: "Hangman",
    slug: "hangman",
    line: "Letter by letter, before the last stroke of the figure is drawn.",
    measure: "time",
    outcomes: true,
    online: false,
  },
  {
    id: "perceptle",
    name: "Perceptle",
    slug: "perceptle",
    line: "Five daily readings of eye and ear — count, track, angle, tempo and split.",
    measure: "rounds",
    outcomes: false,
    online: false,
  },
  {
    id: "backgammon",
    name: "Backgammon",
    slug: "backgammon",
    line: "Race the dice home — hit, hold the bar, and bear off first.",
    measure: "rounds",
    outcomes: true,
    online: true,
    seats: 2,
  },
  {
    id: "checkers",
    name: "Checkers",
    slug: "checkers",
    line: "Take when you can, take again when you can — and crown on the far row.",
    measure: "rounds",
    outcomes: true,
    online: true,
    seats: 2,
  },
  {
    id: "reversi",
    name: "Reversi",
    slug: "reversi",
    line: "Turn the line, hold the corners — eight by eight, filled to the last square.",
    measure: "rounds",
    outcomes: true,
    online: true,
    seats: 2,
  },
  {
    id: "connect4",
    name: "Connect Four",
    slug: "connect4",
    line: "Four in a row — the machine, the next chair, or a room code.",
    measure: "rounds",
    outcomes: true,
    online: true,
    seats: 2,
  },
  {
    id: "tictactoe",
    name: "Tic-Tac-Toe",
    slug: "tictactoe",
    line: "Three in a row — the machine, the next chair, or a room code.",
    measure: "rounds",
    outcomes: true,
    online: true,
    seats: 2,
  },
];

// The games that can be played against another person in a room. The lobby
// needs this on the client, where lib/rooms.js cannot go.
export const ONLINE = GAMES.filter((g) => g.online);

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));

export function gameName(id) {
  return GAME_BY_ID[id]?.name ?? id;
}
