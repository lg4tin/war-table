import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/pretext/engine.js';
import { makeNode, winningMoves, solvable, playSouth, playNorth, countsNeeded } from '../js/pretext/solver.js';

const { cellAt, mv, maskOf } = E;
const S = (at) => ({ owner: 0, at });
const Nn = (at) => ({ owner: 1, at });
const site = (l) => E.LETTERS.indexOf(l);

test('flipping twice gives the position back, and flips the sides once', () => {
  const rng = E.mulberry32(3);
  const s = E.newGame({ hands: E.deal(rng), first: 1 });
  for (let i = 0; i < 20; i++) { const ms = E.legalMoves(s); E.applyMove(s, ms[Math.floor(rng() * ms.length)]); }
  const f = E.flipState(s), g = E.flipState(f);
  assert.deepEqual([...g.occ], [...s.occ]);
  assert.deepEqual(g.hand, s.hand);
  assert.deepEqual(g.counts, s.counts);
  assert.equal(f.turn, 1 - s.turn);
  assert.deepEqual(f.score, [s.score[1], s.score[0]]);
  assert.equal(E.legalMoves(f).length, E.legalMoves(s).length);
});

test('capture in one: the solver finds the only capturing move', () => {
  const s = E.buildPosition({ pieces: [S(cellAt(3, 2)), S(cellAt(5, 3)), S(cellAt(6, 6)), Nn(cellAt(3, 3)), Nn(cellAt(0, 0))], hands: [7, 56], ply: 10 });
  const wins = winningMoves({ type: 'capture' }, makeNode(s), 1);
  assert.deepEqual(wins, [mv(cellAt(5, 3), cellAt(4, 3))]);
});

test('capture in two is found only when every reply fails', () => {
  // The North piece on the edge can always step away: no forced capture.
  const open = E.buildPosition({ pieces: [S(cellAt(5, 2)), S(cellAt(5, 4)), Nn(cellAt(3, 3)), Nn(cellAt(0, 0))], hands: [7, 56], ply: 10 });
  assert.equal(solvable({ type: 'capture' }, makeNode(open), 2), false);
});

test('accuse: only a site present in every candidate hand is a solution', () => {
  const mine = maskOf([site('G'), site('H'), site('I')]);
  const s = E.buildPosition({
    pieces: [S(cellAt(6, 0)), Nn(cellAt(0, 0))], hands: [mine, maskOf([site('A'), site('B'), site('E')])], ply: 12,
    counts: [
      { ply: 6, eff: [0, maskOf([site('A'), site('B'), site('C')])], delta: [0, 2] },
      { ply: 12, eff: [0, maskOf([site('A'), site('C'), site('D')])], delta: [0, 1] },
    ],
  });
  // Count 1: two of A, B, C. Count 2: one of A, C, D. Hands: ABx (x not C, D... or D excluded), ACx impossible (A and C both in count 2 = 2), BC+D impossible? B, C + one more: C counts 1 in count 2, so D is out: BCE, BCF. AB + E/F. So B is certain.
  const node = makeNode(s);
  assert.equal(E.lettersOf(E.certainty(node.worlds).sure), 'B');
  const wins = winningMoves({ type: 'accuse' }, node, 1);
  assert.deepEqual(wins, [E.ACCUSE + site('B')]);
  assert.equal(countsNeeded(s, site('B')), 2);
  // Naming A is wrong in some world, and the referee picks that world.
  const bad = playSouth({ type: 'accuse' }, node, E.ACCUSE + site('A'), 1);
  assert.equal(bad.status, 'lost');
  assert.equal(bad.ev.correct, false);
});

test('win at the final count must hold in every world', () => {
  // Last move of the game, South to play. Scores level. North stands on A and B,
  // and the log says exactly one of them is North's. South holds I and stands next to it.
  const mine = maskOf([site('G'), site('H'), site('I')]);
  const base = {
    hands: [mine, maskOf([site('A'), site('D'), site('E')])], ply: 47, turn: 0, score: [5, 5],
    accused: [1 << site('F'), 0],
    counts: [{ ply: 42, eff: [0, maskOf([site('A'), site('B')])], delta: [0, 1] }],
  };
  // Stepping onto I scores 1 for South, but North also scores 1: level on points,
  // then sites (South 1, North 2): lost. So there is no forced win...
  const s1 = E.buildPosition({ ...base, pieces: [S(cellAt(6, 3)), S(cellAt(6, 0)), Nn(E.SITES[site('A')]), Nn(E.SITES[site('B')])] });
  assert.equal(winningMoves({ type: 'win' }, makeNode(s1), 1).length, 0);
  // ...unless South is already a point ahead.
  const s2 = E.buildPosition({ ...base, score: [6, 5], pieces: [S(cellAt(6, 3)), S(cellAt(6, 0)), Nn(E.SITES[site('A')]), Nn(E.SITES[site('B')])] });
  const wins = winningMoves({ type: 'win' }, makeNode(s2), 1);
  assert.ok(wins.includes(mv(cellAt(6, 3), cellAt(5, 3))));
  const played = playSouth({ type: 'win' }, makeNode(s2), mv(cellAt(6, 3), cellAt(5, 3)), 1);
  assert.equal(played.status, 'won');
  assert.equal(played.node.s.score[0], 7);
  assert.equal(played.node.s.score[1], 6);
});

test('the referee refutes a wrong first move', () => {
  const s = E.buildPosition({ pieces: [S(cellAt(5, 2)), S(cellAt(5, 4)), Nn(cellAt(3, 3)), Nn(cellAt(0, 0))], hands: [7, 56], ply: 10 });
  const a = playSouth({ type: 'capture' }, makeNode(s), mv(cellAt(5, 2), cellAt(4, 2)), 2);
  assert.equal(a.stillWinning, false);
  const b = playNorth({ type: 'capture' }, a.node, 1);
  assert.equal(b.refutes, true);
});
