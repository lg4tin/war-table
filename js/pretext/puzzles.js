// Pretext — puzzle list and helpers.
import * as E from './engine.js';
import { DATA } from './puzzle-data.js';

export const PUZZLES = DATA;

export function puzzleState(P) {
  const state = E.buildPosition({
    pieces: P.p.map(([owner, at]) => ({ owner, at })),
    hands: [P.hand, -1], burned: P.burned, accused: P.accused, score: P.score,
    turn: 0, ply: P.ply, counts: P.counts,
  });
  return { state, goal: { type: P.type, moves: P.n } };
}

export function goalText(P) {
  const n = P.n === 1 ? 'one move' : `${P.n} moves`;
  switch (P.type) {
    case 'capture': return `Capture a piece in ${n}.`;
    case 'accuse': return 'One of their sites can be proved from the counts. Name it.';
    case 'count': return `Outscore them at the coming count. You have ${n}.`;
    default: return `Win the game. You have ${n}.`;
  }
}
