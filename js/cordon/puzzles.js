// Cordon — puzzle ladder.
import { buildPosition, cellAt } from './engine.js';
import { PUZZLE_DATA } from './puzzle-data.js';

export const PUZZLES = PUZZLE_DATA;

export function puzzleState(P) {
  const state = buildPosition(P.spec);
  const goal = { type: P.goal.type, moves: P.goal.moves };
  if (P.goal.type === 'kill') goal.target = state.occ[cellAt(P.goal.targetAt[0], P.goal.targetAt[1])];
  return { state, goal };
}

export function goalText(P) {
  const n = P.goal.moves;
  const within = n === 1 ? 'with one move' : `within ${n} moves`;
  if (P.goal.type === 'depot') return `Take the enemy depot ${within}.`;
  if (P.goal.type === 'kill') return `Destroy the red-ringed unit ${within}, for certain.`;
  return n === 1 ? 'Last move of the game. Win it.' : `You have ${n} moves left. Win the game.`;
}
