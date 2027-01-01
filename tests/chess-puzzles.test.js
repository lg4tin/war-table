import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/chess/engine.js';
import { PUZZLES, goalText } from '../js/chess/puzzles.js';
import { verifyPuzzle } from '../tools/verify-chess.js';
import { forced, winningMoves, mateDistance, bestDefence, mainLine } from '../js/chess/solver.js';

test('solver: finds a known mate in two and its only key', () => {
  const fen = 'r1bq2r1/b4pk1/p1pp1p2/1p2pP2/1P2P1PB/3P4/1PPQ2P1/R3K2R w - - 0 1';
  const s = E.fromFen(fen);
  assert.equal(mateDistance(s), 2);
  assert.deepEqual(winningMoves(s, 2).map((m) => E.san(s, m)), ['Qh6+']);
  assert.equal(mainLine(fen, 2), '1. Qh6+ Kxh6 2. Bxf6#');
  assert.equal(E.toFen(s), fen);
});
test('solver: no mate from the starting position, and stalemate is not mate', () => {
  assert.equal(mateDistance(E.fromFen(E.START_FEN)), 0);
  assert.equal(forced(E.fromFen('7k/8/5KQ1/8/8/8/8/8 w - - 0 1'), 1), true);
  const s = E.fromFen('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1');
  assert.ok(!winningMoves(s, 1).map((m) => E.san(s, m)).includes('Qf7'), 'Qf7 is stalemate');
});
test('solver: the defender holds out as long as possible', () => {
  const s = E.fromFen('6k1/5ppp/8/8/8/8/8/R3K2R w - - 0 1');
  assert.equal(mateDistance(s), 1);
  assert.equal(bestDefence(E.fromFen('6k1/R4ppp/8/8/8/8/8/4K2R b - - 0 1'), 2) !== null, true);
});
test('there are at least 30 puzzles, in rising length, with unique ids', () => {
  assert.ok(PUZZLES.length >= 30);
  assert.equal(new Set(PUZZLES.map((p) => p.id)).size, PUZZLES.length);
  for (let i = 1; i < PUZZLES.length; i++) assert.ok(PUZZLES[i].n >= PUZZLES[i - 1].n);
  assert.match(goalText(PUZZLES[0]), /to play and mate in one move/);
});
PUZZLES.forEach((p, i) => test(`chess puzzle ${i + 1} (${p.id}) has exactly one solution`, () => assert.equal(verifyPuzzle(p), null)));
