// Prove every shipped Pretext puzzle: one solving first move, not solvable
// faster, and the solution wins when played out against the in-app referee.
import * as E from '../js/pretext/engine.js';
import { PUZZLES, puzzleState } from '../js/pretext/puzzles.js';
import { makeNode, winningMoves, solvable, playSouth, playNorth } from '../js/pretext/solver.js';

export function verifyPuzzle(P) {
  const { state, goal } = puzzleState(P);
  const node = makeNode(state);
  const wins = winningMoves(goal, node, P.n);
  if (wins.length !== 1) return `expected one solving move, found ${wins.length}`;
  if (wins[0] !== P.sol) return 'recorded solution is not the solving move';
  if (P.n > 1 && solvable(goal, makeNode(state), P.n - 1)) return 'solvable in fewer moves';
  // Play it out: South always picks a proved move, the referee does its worst.
  let cur = node, n = P.n;
  for (;;) {
    const w = winningMoves(goal, cur, n);
    if (!w.length) return 'no winning move during play-out';
    const a = playSouth(goal, cur, w[0], n);
    if (!a.stillWinning) return 'referee found a hole after a proved move';
    n--;
    if (a.status === 'won') return null;
    if (a.status === 'lost') return 'lost during play-out';
    const b = playNorth(goal, a.node, n);
    if (b.refutes) return 'referee refuted a proved line';
    if (b.status === 'won') return null;
    if (b.status === 'lost') return 'lost after the reply';
    cur = b.node;
    if (n <= 0) return 'ran out of moves';
  }
}

if (process.argv[1] && process.argv[1].endsWith('verify-pretext.js')) {
  let bad = 0;
  PUZZLES.forEach((P, i) => {
    const err = verifyPuzzle(P);
    if (err) bad++;
    console.log(String(i + 1).padStart(2), P.type.padEnd(8), 'n=' + P.n, err ? 'FAIL ' + err : 'ok');
  });
  console.log(`${PUZZLES.length} puzzles, ${bad} failing`);
  process.exit(bad ? 1 : 0);
}
