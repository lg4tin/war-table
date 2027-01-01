import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES } from '../js/tenace/puzzles.js';
import { verifyPuzzle } from '../tools/verify-tenace.js';

test('there are at least 30 Tenace puzzles with unique ids', () => {
  assert.ok(PUZZLES.length >= 30);
  assert.equal(new Set(PUZZLES.map((p) => p.id)).size, PUZZLES.length);
});

for (const [i, P] of PUZZLES.entries()) {
  test(`Tenace puzzle ${i + 1} (${P.type}, ${P.n} to play) has exactly one proved solution`, () => {
    assert.equal(verifyPuzzle(P), null);
  });
}
