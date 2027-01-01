// Proves every published Tenace puzzle: exactly one best first play, it reaches the stated
// margin against every hand and every reply, and the line can be played out to a win.
import * as E from '../js/tenace/engine.js';
import { PUZZLES, puzzleState } from '../js/tenace/puzzles.js';
import { makeNode, rootValues, classOf, playSouth, playNorth, winningMoves } from '../js/tenace/solver.js';

export function verifyPuzzle(P) {
  const { state, goal, worlds } = puzzleState(P);
  if (state.turn !== 0) return 'South is not to play';
  if (E.popcount(state.hand[0]) !== P.n) return 'wrong number of tricks';
  if (!worlds || !worlds.length) return 'no possible hands';
  if (P.type === 'hidden' && !worlds.includes(P.hands[1])) return 'the real hand is not among the possible ones';
  let node = makeNode(state, worlds);
  const vals = rootValues(node);
  if (vals[0].value !== P.k) return `best margin is ${vals[0].value}, not ${P.k}`;
  if (vals.length > 1 && vals[1].value >= P.k) return 'more than one play reaches the goal';
  if (vals[0].move !== classOf(node, P.sol)) return 'stored solution is not the best play';
  for (let i = 0; i < 12; i++) {
    const wins = winningMoves(goal, node);
    if (!wins.length) return 'no winning play mid-line';
    const a = playSouth(goal, node, wins[0]);
    if (a.status === 'won') return null;
    if (a.status === 'lost' || !a.stillWinning) return 'line fails after South plays';
    node = a.node;
    while (node.s.turn === 1 && !node.s.over) {
      const b = playNorth(goal, node);
      if (b.status === 'won') return null;
      if (b.status === 'lost') return 'line fails after North plays';
      node = b.node;
    }
  }
  return 'did not finish';
}

if (process.argv[1] && process.argv[1].endsWith('verify-tenace.js')) {
  let bad = 0;
  PUZZLES.forEach((P, i) => {
    const err = verifyPuzzle(P);
    if (err) bad++;
    console.log(String(i + 1).padStart(2), P.type.padEnd(6), 'n=' + P.n, 'k=' + P.k, err ? 'FAIL ' + err : 'ok');
  });
  console.log(`${PUZZLES.length} puzzles, ${bad} failing`);
  process.exit(bad ? 1 : 0);
}
