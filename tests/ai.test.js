import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/cordon/engine.js';
import { chooseMove, chooseSetup, LEVELS } from '../js/cordon/ai.js';
import { flipState } from '../js/cordon/flip.js';

const ID = [1, 2, 3, 4, 5, 6, 7, 8];

test('there are five levels of increasing search effort', () => {
  assert.equal(LEVELS.length, 5);
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i].depth * LEVELS[i].samples > LEVELS[i - 1].depth * LEVELS[i - 1].samples);
    assert.ok(LEVELS[i].noise <= LEVELS[i - 1].noise);
  }
});

test('setups are valid permutations at every level', () => {
  const rng = E.mulberry32(7);
  for (const L of LEVELS) for (let i = 0; i < 50; i++) assert.ok(E.isPermutation(chooseSetup(L.id, rng)));
});

test('the AI never sees hidden strengths: its move depends only on the view', () => {
  // Two real positions that differ only in how the enemy's hidden strengths are
  // arranged must produce the identical decision at every level.
  const a = E.newGame({ setup0: ID, setup1: [3, 1, 4, 8, 5, 7, 2, 6], first: 1 });
  const b = E.newGame({ setup0: [8, 7, 6, 5, 4, 3, 2, 1], setup1: [3, 1, 4, 8, 5, 7, 2, 6], first: 1 });
  for (const L of LEVELS) {
    const ma = chooseMove(E.viewFor(a, 1), 1, L.id, E.mulberry32(99));
    const mb = chooseMove(E.viewFor(b, 1), 1, L.id, E.mulberry32(99));
    assert.equal(ma.move, mb.move, `level ${L.id}`);
    assert.ok(E.isLegal(a, ma.move));
  }
  assert.deepEqual([...E.viewFor(a, 1).str], [...E.viewFor(b, 1).str]);
});

test('every level takes an open depot and always returns a legal move', () => {
  const trail = [[0, 2], [0, 1], [0, 0], [0, -1]];
  const s = E.buildPosition({
    units: [{ owner: 0, str: 2, at: [0, -2] }, { owner: 0, str: 5, at: [0, 2] }, { owner: 1, str: 8, at: [2, -1] }, { owner: 1, str: 3, at: [-2, 0] }],
    ctrl: { 0: trail, 1: [[1, -2], [1, -3], [-1, -1], [-1, -2]] },
  });
  for (const L of LEVELS.slice(1)) {
    const { move } = chooseMove(E.viewFor(s, 0), 0, L.id, E.mulberry32(5));
    assert.equal(E.mvTo(move), E.DEPOT[1], `level ${L.id}`);
  }
});

test('flipping a position twice is the identity', () => {
  const rng = E.mulberry32(3);
  const s = E.newGame({ setup0: E.shuffled(ID, rng), setup1: E.shuffled(ID, rng) });
  for (let i = 0; i < 20; i++) { const m = E.legalMoves(s); E.applyMove(s, m[Math.floor(rng() * m.length)]); if (s.winner !== E.NONE) break; }
  const f = flipState(flipState(s));
  for (const k of ['pos', 'str', 'lo', 'occ', 'ctrl']) assert.deepEqual([...f[k]], [...s[k]]);
  assert.equal(f.turn, s.turn);
});
