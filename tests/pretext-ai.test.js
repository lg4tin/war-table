import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/pretext/engine.js';
import { chooseMove, LEVELS } from '../js/pretext/ai.js';

test('there are five levels', () => { assert.equal(LEVELS.length, 5); });

test('the computer refuses to look at the hidden hand', () => {
  const s = E.newGame({ hands: [7, 56] });
  assert.throws(() => chooseMove(s, 0, 3, E.mulberry32(1)));
});

test('the computer plays the same move whatever the hidden hand is', () => {
  // Two games identical in everything the computer may know, differing only in South's hand.
  const rng = E.mulberry32(5);
  for (const level of [1, 3, 5]) {
    const a = E.newGame({ hands: [E.maskOf([0, 1, 2]), E.maskOf([6, 7, 8])], first: 0 });
    const b = E.newGame({ hands: [E.maskOf([3, 4, 5]), E.maskOf([6, 7, 8])], first: 0 });
    const m = E.legalMoves(a).filter((x) => !E.isAccuse(x))[3];
    E.applyMove(a, m); E.applyMove(b, m);
    const ma = chooseMove(E.viewFor(a, 1), 1, level, E.mulberry32(9)).move;
    const mb = chooseMove(E.viewFor(b, 1), 1, level, E.mulberry32(9)).move;
    assert.equal(ma, mb);
    assert.ok(rng() >= 0);
  }
});

test('every level returns a legal move throughout a game', () => {
  for (const level of [1, 2, 3, 4, 5]) {
    const rng = E.mulberry32(level);
    const s = E.newGame({ hands: E.deal(rng), first: level % 2 });
    let n = 0;
    while (s.winner === E.NONE && n++ < (level === 5 ? 14 : 48)) {
      const { move } = chooseMove(E.viewFor(s, s.turn), s.turn, level, rng);
      assert.ok(E.isLegal(s, move));
      E.applyMove(s, move);
    }
  }
});

test('a strong level takes a free capture and accuses a proved site', () => {
  const s = E.buildPosition({ pieces: [{ owner: 1, at: E.cellAt(3, 2) }, { owner: 1, at: E.cellAt(1, 3) }, { owner: 1, at: E.cellAt(0, 0) }, { owner: 0, at: E.cellAt(3, 3) }, { owner: 0, at: E.cellAt(6, 6) }], hands: [7, 56], ply: 13, turn: 1 });
  const { move } = chooseMove(E.viewFor(s, 1), 1, 4, E.mulberry32(2));
  const c = E.cloneState(s);
  assert.equal(E.applyMove(c, move).captured.length, 1);

  // South stood on G alone and scored 1: G is certain, and a count is coming.
  const t = E.newGame({ hands: [E.maskOf([6, 7, 8]), E.maskOf([0, 1, 2])], first: 1 });
  E.applyMove(t, E.mv(E.cellAt(0, 0), E.cellAt(1, 0)));
  E.applyMove(t, E.mv(E.cellAt(6, 1), E.cellAt(4, 1))); // South stands on G
  t.ply = 15; t.turn = 1; t.score = [2, 0]; // the next count is two moves away
  t.counts = [{ ply: 6, eff: [1 << 6, 0], delta: [1, 0] }, { ply: 12, eff: [1 << 6, 0], delta: [1, 0] }];
  const r = chooseMove(E.viewFor(t, 1), 1, 5, E.mulberry32(3));
  assert.equal(r.move, E.ACCUSE + 6);
});
