import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/pretext/engine.js';

const { cellAt, mv, applyMove, maskOf, ACCUSE } = E;
const S = (at) => ({ owner: 0, at });
const Nn = (at) => ({ owner: 1, at });
const site = (letter) => E.LETTERS.indexOf(letter);

test('board geometry: nine sites, symmetric, none adjacent', () => {
  assert.equal(E.SITES.length, 9);
  for (let i = 0; i < 9; i++) assert.equal(E.SITES[8 - i], 48 - E.SITES[i]);
  for (const a of E.SITES) for (const b of E.NEI[a]) assert.equal(E.SITE_AT[b], -1);
  assert.equal(E.ALL_HANDS.length, 84);
});

test('a new game has seven pieces on each home row', () => {
  const s = E.newGame({ hands: [maskOf([0, 1, 2]), maskOf([3, 4, 5])] });
  for (let c = 0; c < 7; c++) {
    assert.equal(E.ownerOf(s.occ[cellAt(6, c)]), 0);
    assert.equal(E.ownerOf(s.occ[cellAt(0, c)]), 1);
  }
  assert.equal(E.pieceCount(s, 0), 7);
  assert.equal(E.pieceCount(s, 1), 7);
});

test('pieces slide up to three squares and cannot jump', () => {
  const s = E.buildPosition({ pieces: [S(cellAt(6, 0)), S(cellAt(4, 0)), Nn(cellAt(6, 2)), Nn(cellAt(0, 6))] });
  const from = cellAt(6, 0);
  const dests = E.slidesFrom(s, from).map(E.mvTo).sort((a, b) => a - b);
  assert.deepEqual(dests, [cellAt(5, 0), cellAt(6, 1)].sort((a, b) => a - b));
  const open = E.buildPosition({ pieces: [S(cellAt(3, 3)), Nn(cellAt(0, 0))], ply: 2 });
  assert.equal(E.slidesFrom(open, cellAt(3, 3)).length, 12);
  // The very first move of the game is limited to two squares.
  const start = E.newGame({ hands: [7, 56] });
  assert.ok(E.legalMoves(start).filter((m) => !E.isAccuse(m)).every((m) => Math.abs(E.rowOf(E.mvFrom(m)) - E.rowOf(E.mvTo(m))) <= 2));
  applyMove(start, mv(cellAt(6, 0), cellAt(4, 0)));
  assert.ok(E.legalMoves(start).some((m) => !E.isAccuse(m) && E.rowOf(E.mvTo(m)) === 3));
});

test('a lone piece with two enemy neighbours is captured', () => {
  const s = E.buildPosition({ pieces: [S(cellAt(3, 2)), S(cellAt(5, 3)), Nn(cellAt(3, 3)), Nn(cellAt(0, 0))] });
  const ev = applyMove(s, mv(cellAt(5, 3), cellAt(4, 3)));
  assert.equal(ev.captured.length, 1);
  assert.equal(s.occ[cellAt(3, 3)], -1);
  assert.equal(E.pieceCount(s, 1), 1);
});

test('a friendly neighbour cancels one attacker', () => {
  const s = E.buildPosition({ pieces: [S(cellAt(3, 2)), S(cellAt(5, 3)), Nn(cellAt(3, 3)), Nn(cellAt(2, 3))] });
  const ev = applyMove(s, mv(cellAt(5, 3), cellAt(4, 3)));
  assert.equal(ev.captured.length, 0);
  assert.equal(E.pieceCount(s, 1), 2);
});

test('moving into an outnumbered square loses the piece, unless the move captures first', () => {
  const s = E.buildPosition({ pieces: [S(cellAt(5, 3)), S(cellAt(6, 6)), Nn(cellAt(3, 2)), Nn(cellAt(3, 4))] });
  const ev = applyMove(s, mv(cellAt(5, 3), cellAt(3, 3)));
  assert.equal(ev.lost.length, 1);
  assert.equal(E.pieceCount(s, 0), 1);

  // Here the arriving piece completes a capture of one attacker, which saves it.
  const t = E.buildPosition({ pieces: [S(cellAt(5, 3)), S(cellAt(3, 1)), Nn(cellAt(3, 2)), Nn(cellAt(3, 4))] });
  const ev2 = applyMove(t, mv(cellAt(5, 3), cellAt(3, 3)));
  assert.equal(ev2.captured.length, 1);
  assert.equal(ev2.lost.length, 0);
  assert.equal(E.pieceCount(t, 0), 2);
});

test('a count scores one point per own site occupied, and logs only totals', () => {
  const hands = [maskOf([site('E'), site('G'), site('I')]), maskOf([site('A'), site('B'), site('C')])];
  const s = E.buildPosition({
    pieces: [S(E.SITES[site('E')]), S(E.SITES[site('G')]), S(E.SITES[site('D')]), Nn(E.SITES[site('A')]), Nn(cellAt(0, 0))],
    hands, ply: 5, turn: 1,
  });
  const ev = applyMove(s, mv(cellAt(0, 0), cellAt(0, 1)));
  assert.ok(ev.count);
  assert.deepEqual(ev.count.delta, [2, 1]);
  assert.deepEqual(s.score, [2, 1]);
  assert.equal(s.counts.length, 1);
  assert.equal(s.counts[0].eff[0], maskOf([site('E'), site('G'), site('D')]));
});

test('a correct accusation burns the site; a wrong one costs three points', () => {
  const hands = [maskOf([0, 1, 2]), maskOf([3, 4, 5])];
  const s = E.buildPosition({ pieces: [S(cellAt(6, 0)), Nn(E.SITES[4]), Nn(cellAt(0, 1))], hands, ply: 4, turn: 0 });
  const ev = applyMove(s, ACCUSE + 4);
  assert.equal(ev.correct, true);
  assert.equal(s.burned[1], 1 << 4);
  assert.equal(s.score[0], 0);
  const ev2 = applyMove(s, ACCUSE + 6); // North names a site South does not hold
  assert.equal(ev2.correct, false);
  assert.equal(s.score[1], -3);
  assert.ok(s.counts.length === 1);
  assert.deepEqual(s.counts[0].delta, [0, 0], 'the burned site no longer scores');
  assert.ok(!E.legalMoves(s).includes(ACCUSE + 4), 'a burned site cannot be named again');
});

test('a player may not accuse their own sites or repeat an accusation', () => {
  const s = E.newGame({ hands: [maskOf([0, 1, 2]), maskOf([3, 4, 5])] });
  const acc = E.legalMoves(s).filter(E.isAccuse).map(E.accuseSite);
  assert.deepEqual(acc, [3, 4, 5, 6, 7, 8]);
  applyMove(s, ACCUSE + 6);
  applyMove(s, mv(cellAt(0, 0), cellAt(1, 0)));
  assert.ok(!E.legalMoves(s).includes(ACCUSE + 6));
});

test('the game ends after 24 moves each and always has a winner', () => {
  const rng = E.mulberry32(4);
  for (let g = 0; g < 30; g++) {
    const s = E.newGame({ hands: E.deal(rng), first: g % 2 });
    let guard = 0;
    while (s.winner === E.NONE) {
      const ms = E.legalMoves(s);
      applyMove(s, ms[Math.floor(rng() * ms.length)]);
      assert.ok(++guard <= 48);
    }
    if (s.reason !== 'elimination') {
      assert.equal(s.ply, 48);
      assert.equal(s.counts.length, 8);
      if (s.reason === 'score') assert.equal(s.winner, s.score[0] > s.score[1] ? 0 : 1);
      if (s.reason === 'pieces') assert.equal(s.score[0], s.score[1]);
      assert.notEqual(s.winner, E.DRAW);
    }
  }
});

test('a view hides the other hand and nothing else', () => {
  const s = E.newGame({ hands: [maskOf([0, 1, 2]), maskOf([3, 4, 5])] });
  const v = E.viewFor(s, 0);
  assert.equal(v.hand[0], s.hand[0]);
  assert.equal(v.hand[1], -1);
  assert.deepEqual([...v.occ], [...s.occ]);
});

test('candidate hands follow from the count log', () => {
  const mine = maskOf([site('G'), site('H'), site('I')]);
  const s = E.newGame({ hands: [mine, maskOf([site('A'), site('B'), site('E')])] });
  assert.equal(E.candidateHands(s, 1, mine).length, 20);
  // They stood on A, B and C and scored 2: exactly two of those three are theirs.
  s.counts = [{ ply: 6, eff: [0, maskOf([site('A'), site('B'), site('C')])], delta: [0, 2] }];
  const c1 = E.candidateHands(s, 1, mine);
  assert.equal(c1.length, 9); // 3 pairs from ABC x 3 others (D, E, F)
  assert.ok(c1.includes(s.hand[1]));
  // Then on A, B and D for 2: A and B both theirs, or one of them plus D.
  s.counts = s.counts.concat([{ ply: 12, eff: [0, maskOf([site('A'), site('B'), site('D')])], delta: [0, 2] }]);
  const c2 = E.candidateHands(s, 1, mine);
  assert.ok(c2.includes(s.hand[1]));
  assert.deepEqual(c2.map(E.lettersOf).sort(), ['A, B, E', 'A, B, F', 'A, C, D', 'B, C, D']);
  // A wrong accusation of D by South settles it: A and B are certain.
  s.accused[0] |= 1 << site('D');
  const c3 = E.candidateHands(s, 1, mine);
  assert.equal(E.certainty(c3).sure, maskOf([site('A'), site('B')]));
  // Ignoring counts keeps every hand that avoids D.
  assert.equal(E.candidateHands(s, 1, mine, false).length, 10);
});

test('the true hand is always among the candidates in random play', () => {
  const rng = E.mulberry32(11);
  for (let g = 0; g < 40; g++) {
    const s = E.newGame({ hands: E.deal(rng), first: g % 2 });
    while (s.winner === E.NONE) {
      const ms = E.legalMoves(s);
      applyMove(s, ms[Math.floor(rng() * ms.length)]);
      for (const p of [0, 1]) {
        const v = E.viewFor(s, p);
        assert.ok(E.candidateHands(v, 1 - p, v.hand[p]).includes(s.hand[1 - p]));
      }
    }
  }
});

test('cloning is independent of the original', () => {
  const s = E.newGame({ hands: [7, 56] });
  const c = E.cloneState(s);
  applyMove(c, mv(cellAt(6, 0), cellAt(5, 0)));
  assert.equal(s.ply, 0);
  assert.equal(s.occ[cellAt(6, 0)], 0);
});
