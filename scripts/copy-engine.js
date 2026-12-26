// Stockfish, which the browser loads from /public rather than from the bundle:
// a worker script next to a 7 MB wasm binary. Copied here at install time so no
// commit has to carry it.
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

const JOBS = [
  {
    name: "engine",
    from: path.join(root, "node_modules", "stockfish", "bin"),
    to: path.join(root, "public", "engine"),
    files: ["stockfish-18-lite-single.js", "stockfish-18-lite-single.wasm"],
    missing: "the bot and the eval bar will not load",
  },
];

for (const job of JOBS) {
  fs.mkdirSync(job.to, { recursive: true });
  for (const file of job.files) {
    const source = path.join(job.from, file);
    if (!fs.existsSync(source)) {
      console.warn(`[${job.name}] ${file} is missing — ${job.missing}.`);
      continue;
    }
    fs.copyFileSync(source, path.join(job.to, file));
  }
}
