import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/chess/engine.js';
import { chooseMove, hashOf, evaluate, LEVELS, MATE } from '../js/chess/ai.js';

const mid = (fen) => { const s = E.fromFen(fen); s.full = 20; return s; };
const rng = () => 0.5;

test('at least five levels, each searching at least as deep as the one below', () => {
  assert.ok(LEVELS.length >= 5);
  for (let i = 1; i < LEVELS.length; i++) { assert.ok(LEVELS[i].depth >= LEVELS[i - 1].depth); assert.ok(LEVELS[i].nodes >= LEVELS[i - 1].nodes); }
});
test('every level returns a legal move and leaves the position unchanged', () => {
  for (const fen of [E.START_FEN, 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P1B2/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 10', '8/5k2/8/8/3K4/8/4P3/8 w - - 0 40']) {
    for (const L of LEVELS) {
      const s = E.fromFen(fen);
      const { move } = chooseMove(s, L.id, rng);
      assert.ok(E.legalMoves(s).includes(move));
      assert.equal(E.toFen(s), fen);
    }
  }
});
test('every level above the first takes a mate in one; the upper levels find a mate in two', () => {
  for (const lv of [2, 3, 4, 5, 6, 7]) {
    const s = mid('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1');
    assert.equal(E.san(s, chooseMove(s, { ...LEVELS[lv - 1], blunder: 0 }, rng).move), 'Ra8#');
  }
  for (const lv of [4, 5, 6, 7]) {
    const s = mid('r1bq2r1/b4pk1/p1pp1p2/1p2pP2/1P2P1PB/3P4/1PPQ2P1/R3K2R w - - 0 1');
    const r = chooseMove(s, lv, rng);
    assert.equal(E.san(s, r.move), 'Qh6+');
    assert.ok(r.score > MATE - 10);
  }
});
test('the strong levels win a hanging queen and avoid stalemating a won game', () => {
  const s = mid('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1');
  assert.equal(E.san(s, chooseMove(s, 6, rng).move), 'Nxd5');
  const t = mid('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1');
  assert.notEqual(E.san(t, chooseMove(t, 6, rng).move), 'Qf7');
});
test('Marshal mates with king and queen against king', () => {
  const s = mid('8/8/8/3k4/8/8/8/KQ6 w - - 0 1');
  const keys = [E.posKey(s)], hashes = [];
  let out = null;
  for (let i = 0; i < 80 && !(out = E.outcome(s, keys)); i++) {
    const { move } = chooseMove(s, s.turn === E.WHITE ? LEVELS.length : 4, rng, hashes);
    hashes.push(hashOf(s)); E.make(s, move); s.stack.length = 0; keys.push(E.posKey(s));
  }
  assert.deepEqual(out, { result: 'checkmate', winner: E.WHITE });
});
test('evaluation is symmetric and the same seed gives the same move', () => {
  assert.equal(evaluate(E.fromFen(E.START_FEN)), 0);
  assert.equal(evaluate(E.fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')), -evaluate(E.fromFen('4k3/8/8/8/8/8/8/R3K3 b - - 0 1')));
  const a = chooseMove(E.fromFen(E.START_FEN), 4, E ? (() => { let x = 0; return () => (x = (x * 9301 + 49297) % 233280) / 233280; })() : rng).move;
  const b = chooseMove(E.fromFen(E.START_FEN), 4, (() => { let x = 0; return () => (x = (x * 9301 + 49297) % 233280) / 233280; })()).move;
  assert.equal(a, b);
});
