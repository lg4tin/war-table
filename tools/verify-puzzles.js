// Verifies every puzzle with the exact solver:
//  1. it cannot be solved in fewer moves than stated,
//  2. exactly one first move forces the goal, and it is the recorded solution,
//  3. playing the solver's line against the puzzle's own adjudicator wins,
//  4. every other first move is flagged as no longer winning.
import * as E from '../js/cordon/engine.js';
import { PUZZLES, puzzleState } from '../js/cordon/puzzles.js';
import { initialWorlds, winningMoves, canForce, playSouth, playNorth, goalStatus } from '../js/cordon/solver.js';

export function verifyPuzzle(P) {
  const problems = [];
  const { state, goal } = puzzleState(P);
  const worlds = initialWorlds(state);
  const n = goal.moves;
  if (state.turn !== 0) problems.push('South is not to move');
  if (worlds.length !== P.worlds) problems.push(`world count ${worlds.length} != ${P.worlds}`);
  if (goal.type !== 'win' && n > 1 && canForce(goal, state, worlds, n - 1)) problems.push('solvable in fewer moves');
  const wins = winningMoves(goal, state, worlds, n);
  const sol = E.mv(E.cellAt(...P.solution[0]), E.cellAt(...P.solution[1]));
  if (wins.length !== 1 || wins[0] !== sol) problems.push(`winning first moves: ${wins.length}, recorded solution ${wins.includes(sol) ? 'is' : 'is NOT'} among them`);
  for (const m of E.legalMoves(state)) {
    const r = playSouth(goal, state, worlds, m, n);
    if (r.stillWinning !== (m === sol)) problems.push(`adjudicator disagrees on move ${m}`);
  }
  // play it out
  let cur = { state, worlds, n }, status = 'open', guard = 0;
  while (status === 'open' && guard++ < 10) {
    const w = winningMoves(goal, cur.state, cur.worlds, cur.n);
    if (!w.length) { problems.push('solution line dead-ends'); break; }
    const a = playSouth(goal, cur.state, cur.worlds, w[0], cur.n);
    cur = { state: a.state, worlds: a.worlds, n: cur.n - 1 };
    status = goalStatus(goal, cur.state);
    if (status !== 'open') break;
    const b = playNorth(goal, cur.state, cur.worlds, cur.n);
    if (b.refutes) { problems.push('adjudicator found a refutation of the solution'); break; }
    cur = { state: b.state, worlds: b.worlds, n: cur.n };
    status = goalStatus(goal, cur.state);
  }
  if (status !== 'won') problems.push(`play-out ended '${status}'`);
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('verify-puzzles.js')) {
  let bad = 0;
  const kinds = {};
  PUZZLES.forEach((P, i) => {
    const t0 = Date.now();
    const problems = verifyPuzzle(P);
    kinds[P.goal.type + P.goal.moves] = (kinds[P.goal.type + P.goal.moves] || 0) + 1;
    const ms = Date.now() - t0;
    if (problems.length) { bad++; console.log(`#${i + 1} ${P.id}: FAIL ${problems.join('; ')}`); }
    else console.log(`#${String(i + 1).padStart(2)} ok  ${P.goal.type} in ${P.goal.moves}  ${P.title.padEnd(18)} worlds=${String(P.worlds).padStart(3)}  ${ms}ms`);
  });
  console.log(`${PUZZLES.length} puzzles, ${bad} failing`, kinds);
  process.exit(bad ? 1 : 0);
}
