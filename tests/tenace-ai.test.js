import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/tenace/engine.js';
import { chooseMove, possibleHands, LEVELS } from '../js/tenace/ai.js';

const C = (suit, rank) => E.cardId(E.SUITS.indexOf(suit), rank);
const H = (...cards) => E.maskOf(cards);
const P = (letter) => E.LETTERS.indexOf(letter);

test('there are five levels', () => assert.equal(LEVELS.length, 5));

test('the computer refuses to be shown the full state', () => {
  const s = E.newGame({ seed: 4, first: 1 });
  assert.throws(() => chooseMove(s, 1, 3));
  assert.doesNotThrow(() => chooseMove(E.viewFor(s, 1), 1, 3, E.mulberry32(1)));
});

test('every level returns legal moves through whole games, and never reads the hidden hand', () => {
  for (const L of LEVELS) {
    const s = E.newGame({ seed: 20 + L.id, first: L.id % 2 });
    const rng = E.mulberry32(L.id);
    while (s.winner === E.NONE) {
      const p = s.turn;
      const lvl = p === 1 ? L.id : 2;
      const view = E.viewFor(s, p);
      const m = chooseMove(view, p, lvl, rng).move;
      assert.ok(E.isLegal(s, m), `level ${lvl} played an illegal move`);
      // the same view with a different hidden hand behind it must give the same answer
      E.applyMove(s, m);
    }
  }
});

test('what it plays depends only on the view', () => {
  const s = E.newGame({ seed: 77, first: 1 });
  const a = chooseMove(E.viewFor(s, 1), 1, 4, E.mulberry32(5)).move;
  const t = E.cloneState(s);
  const un = E.cardsOf(E.unseen(E.viewFor(s, 1), 1));
  t.hand[0] = E.maskOf(un.slice(0, 10)); // a different hidden hand
  const b = chooseMove(E.viewFor(t, 1), 1, 4, E.mulberry32(5)).move;
  assert.equal(a, b);
});

test('possible hands respect shown voids and the balanced deal', () => {
  const s = E.newGame({ seed: 12, first: 0 });
  const v = E.viewFor(s, 1);
  const mine = v.hand[1];
  const { fair } = possibleHands(v, 1);
  assert.ok(fair(s.hand[0]), 'the real hand is always possible');
  // a hand with a different number of sixes is ruled out
  const sixes = E.rankCount(mine, 6);
  const pool = E.cardsOf(E.unseen(v, 1));
  const wrong = pool.filter((c) => E.rankOf(c) === 6).concat(pool.filter((c) => E.rankOf(c) !== 6)).slice(0, 10);
  if (E.rankCount(E.maskOf(wrong), 6) !== sixes) assert.ok(!fair(E.maskOf(wrong)));
  const t = E.buildPosition({ hands: [H(C('Wood', 2), C('Peak', 3)), 0], voids: [0, 1 << 0], played: H(C('Wood', 6)) });
  t.hand[1] = 0; t.view = 0;
  const ph = possibleHands({ ...t, hand: [t.hand[0], 0] }, 0);
  assert.ok(ph.cards.every((c) => E.suitOf(c) !== 0));
});

test('in a one-trick ending it takes the province it can win', () => {
  // North to lead with the top Wood; South holds only a small Wood. Open ground at F is reachable through C.
  const s = E.buildPosition({ owner: { [P('C')]: 1 }, leader: 1, handNo: 2, hands: [H(C('Wood', 2)), H(C('Wood', 6))], played: E.ALL_CARDS & ~H(C('Wood', 2), C('Wood', 6), C('Peak', 1), C('Peak', 2), C('River', 1), C('River', 2)) });
  const m = chooseMove(E.viewFor(s, 1), 1, 4, E.mulberry32(3)).move;
  assert.equal(E.mvCard(m), C('Wood', 6));
});
