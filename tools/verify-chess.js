// Proves every chess puzzle: a forced mate in exactly n, with exactly one correct first move.
import { fileURLToPath } from 'node:url';
import * as E from '../js/chess/engine.js';
import { PUZZLES } from '../js/chess/puzzles.js';
import { forced, winningMoves, mainLine } from '../js/chess/solver.js';

export function verifyPuzzle(p) {
  const s = E.fromFen(p.fen);
  if (E.toFen(s) !== p.fen) return 'position does not round-trip';
  if (E.outcome(s)) return 'game already over';
  for (let k = 1; k < p.n; k++) if (forced(s, k)) return `has a quicker mate in ${k}`;
  const wins = winningMoves(s, p.n);
  if (wins.length !== 1) return `${wins.length} winning first moves`;
  if (E.san(s, wins[0]) !== p.sol) return `solution is ${E.san(s, wins[0])}, not ${p.sol}`;
  const line = mainLine(p.fen, p.n);
  if (!line.endsWith('#')) return `main line does not end in mate: ${line}`;
  return null;
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  let bad = 0;
  PUZZLES.forEach((p, i) => {
    const err = verifyPuzzle(p);
    if (err) { bad++; console.log(`#${i + 1} ${p.id}: ${err}`); }
    else if (process.argv.includes('--show')) console.log(`#${i + 1} mate in ${p.n} [${p.title}] ${mainLine(p.fen, p.n)}`);
  });
  console.log(`${PUZZLES.length} puzzles, ${bad} failing`);
  process.exit(bad ? 1 : 0);
}
