// Tenace — puzzle loading. Positions are mined from computer games (tools/mine-tenace.js)
// and each is proved by the solver to have exactly one best first play.
import * as E from './engine.js';
import { possibleHands } from './ai.js';
import { PUZZLE_DATA } from './puzzle-data.js';

export const PUZZLES = PUZZLE_DATA;

export function puzzleState(P) {
  const owner = {};
  P.owner.forEach((o, i) => { owner[i] = o; });
  const state = E.buildPosition({
    owner, hands: P.hands, played: P.played, fought: P.fought, shown: P.shown, voids: P.voids,
    handNo: P.handNo, leader: P.leader, lead: P.lead, total: 3,
  });
  const worlds = P.type === 'open' ? [P.hands[1]] : possibleHands(E.viewFor(state, 0), 0, { limit: 5000 }).all;
  return { state, goal: { k: P.k }, worlds };
}

export function goalText(P) {
  const n = P.n === 1 ? 'One trick' : `${P.n} tricks`;
  const what = P.k > 0 ? `Finish the hand at least ${P.k} ahead.` : P.k === 0 ? 'Finish the hand level or better.' : `Finish the hand no more than ${-P.k} behind.`;
  return `${what} ${n} to play.`;
}
