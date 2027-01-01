import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES } from '../js/cordon/puzzles.js';
import { verifyPuzzle } from '../tools/verify-puzzles.js';

test('there are at least 30 puzzles with unique ids', () => {
  assert.ok(PUZZLES.length >= 30);
  assert.equal(new Set(PUZZLES.map((p) => p.id)).size, PUZZLES.length);
});

test('the ladder never steps down in move count', () => {
  for (let i = 1; i < PUZZLES.length; i++) assert.ok(PUZZLES[i].goal.moves >= PUZZLES[i - 1].goal.moves);
});

for (const [i, P] of PUZZLES.entries()) {
  test(`puzzle ${i + 1} (${P.goal.type} in ${P.goal.moves}) has exactly the intended forced solution`, () => {
    assert.deepEqual(verifyPuzzle(P), []);
  });
}
