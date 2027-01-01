import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/cordon/engine.js';

const { cellAt, mv, buildPosition, applyMove, DEPOT, TOWNS, START, NEI, N } = E;
const ID = [1, 2, 3, 4, 5, 6, 7, 8];

test('board has 37 cells with symmetric neighbours', () => {
  assert.equal(N, 37);
  for (let a = 0; a < N; a++) for (const b of NEI[a]) assert.ok(NEI[b].includes(a));
  assert.equal(NEI[cellAt(0, 0)].length, 6);
  assert.equal(NEI[DEPOT[0]].length, 3);
  assert.equal(E.hexDist(DEPOT[0], DEPOT[1]), 6);
});

test('layout is symmetric under the South/North flip', () => {
  assert.equal(E.flipCell(DEPOT[0]), DEPOT[1]);
  const towns = new Set(TOWNS);
  assert.equal(towns.size, 5);
  for (const t of TOWNS) assert.ok(towns.has(E.flipCell(t)));
  assert.equal(START[0].length, 8);
  START[0].forEach((c, i) => assert.equal(E.flipCell(c), START[1][i]));
});

test('new game places 8 units a side and validates setups', () => {
  const s = E.newGame({ setup0: ID, setup1: [8, 7, 6, 5, 4, 3, 2, 1] });
  assert.equal(E.unitsAlive(s, 0), 8);
  assert.equal(E.unitsAlive(s, 1), 8);
  assert.equal(s.str[E.UNITS_PER_SIDE], 8);
  assert.equal(s.ctrl[DEPOT[0]], 0);
  assert.equal(s.occ[DEPOT[0]], -1);
  assert.throws(() => E.newGame({ setup0: [1, 1, 3, 4, 5, 6, 7, 8], setup1: ID }));
  assert.deepEqual(E.score(s), { towns: [1, 1], terr: [9, 9] });
});

test('moves: one step, not onto own units, painting control', () => {
  const s = E.newGame({ setup0: ID, setup1: ID });
  const moves = E.legalMoves(s);
  assert.ok(moves.length > 0);
  for (const m of moves) {
    assert.equal(E.hexDist(E.mvFrom(m), E.mvTo(m)), 1);
    const o = s.occ[E.mvTo(m)];
    assert.ok(o === -1 || E.ownerOf(o) === 1);
  }
  const from = cellAt(0, 1), to = cellAt(0, 0);
  assert.ok(E.isLegal(s, mv(from, to)));
  const ev = applyMove(s, mv(from, to));
  assert.equal(ev.type, 'move');
  assert.equal(s.ctrl[to], 0);
  assert.equal(s.ctrl[from], 0, 'the cell you leave stays yours');
  assert.equal(s.turn, 1);
  assert.equal(s.ply, 1);
  assert.ok(!E.isLegal(s, mv(to, cellAt(0, -1))), 'not your turn');
});

test('combat: higher total wins, defender wins ties, loser is revealed', () => {
  // 5 attacks 4, no support: attacker wins.
  let s = buildPosition({ units: [{ owner: 0, str: 5, at: [0, 1] }, { owner: 1, str: 4, at: [0, 0] }], ctrl: { 0: [[0, 2]], 1: [[0, -1], [0, -2]] } });
  let ev = applyMove(s, mv(cellAt(0, 1), cellAt(0, 0)));
  assert.equal(ev.won, true);
  assert.equal(ev.revealedStr, 4);
  assert.equal(s.occ[cellAt(0, 0)], 0);
  assert.equal(s.pos[8], -1);
  assert.equal(s.lo[0], 5, 'winner is known to be at least 5');

  // 4 attacks 4: tie, defender wins, attacker removed.
  s = buildPosition({ units: [{ owner: 0, str: 4, at: [0, 1] }, { owner: 1, str: 4, at: [0, 0] }], ctrl: { 0: [[0, 2]], 1: [[0, -1], [0, -2]] } });
  ev = applyMove(s, mv(cellAt(0, 1), cellAt(0, 0)));
  assert.equal(ev.won, false);
  assert.equal(ev.revealed, 0);
  assert.equal(s.pos[0], -1);
  assert.equal(s.occ[cellAt(0, 1)], -1);
  assert.equal(s.ctrl[cellAt(0, 1)], 0);
  assert.equal(s.lo[8], 4, 'defender is known to be at least 4');
});

test('combat: support counts units next to the defender, on both sides', () => {
  // South 3 attacks North 5 with two flankers: 3+2 = 5 vs 5 -> tie, fails.
  const base = [
    { owner: 0, str: 3, at: [0, 1] }, { owner: 0, str: 1, at: [-1, 1] }, { owner: 0, str: 2, at: [1, 0] },
    { owner: 1, str: 5, at: [0, 0] },
  ];
  const ctrl = { 0: [[0, 2]], 1: [[0, -1], [0, -2]] };
  let s = buildPosition({ units: base, ctrl });
  assert.deepEqual(E.attackOdds(s, cellAt(0, 1), cellAt(0, 0)), { att: 2, def: 0, attSupplied: true, defSupplied: true });
  assert.equal(applyMove(s, mv(cellAt(0, 1), cellAt(0, 0))).won, false);

  // A third flanker tips it: 3+3 = 6 > 5.
  s = buildPosition({ units: [...base, { owner: 0, str: 4, at: [-1, 0] }], ctrl: { 0: [[0, 2], [-1, 2], [-1, 1]], 1: ctrl[1] } });
  const ev = applyMove(s, mv(cellAt(0, 1), cellAt(0, 0)));
  assert.equal(ev.att, 3);
  assert.equal(ev.won, true);
  assert.equal(s.lo[0], 3, '3 + 3 beat 5 + 0, so attacker is at least 3');

  // Defender support: North 5 with one friend adjacent -> 6; 3+3 = 6 ties, fails.
  s = buildPosition({
    units: [...base, { owner: 0, str: 4, at: [-1, 0] }, { owner: 1, str: 1, at: [0, -1] }],
    ctrl: { 0: [[0, 2], [-1, 2], [-1, 1]], 1: [[0, -2]] },
  });
  const ev2 = applyMove(s, mv(cellAt(0, 1), cellAt(0, 0)));
  assert.equal(ev2.def, 1);
  assert.equal(ev2.won, false);
});

test('supply: a cut unit fights at 0 and gives no support', () => {
  // South 8 far forward with a trail; North steps onto the trail and cuts it.
  const s = buildPosition({
    units: [{ owner: 0, str: 8, at: [0, 0] }, { owner: 1, str: 1, at: [1, 1] }, { owner: 1, str: 2, at: [0, -1] }],
    ctrl: { 0: [[0, 2], [0, 1]], 1: [[0, -2], [1, -2], [1, -1], [2, -1], [2, 0]] },
    turn: 1,
  });
  assert.equal(E.supplyMap(s, 0)[cellAt(0, 0)], 1);
  applyMove(s, mv(cellAt(1, 1), cellAt(0, 1))); // North 1 cuts the trail
  assert.equal(E.supplyMap(s, 0)[cellAt(0, 0)], 0);
  assert.equal(E.supplyMap(s, 1)[cellAt(0, 1)], 1, 'the raider keeps its own trail');
  // Check the fight directly: North 2 attacks the cut-off 8 and wins.
  s.turn = 1;
  const ev = applyMove(s, mv(cellAt(0, -1), cellAt(0, 0)));
  assert.equal(ev.defSupplied, false);
  assert.equal(ev.won, true);
  assert.equal(ev.revealedStr, 8);
  assert.equal(s.lo[9], 1, 'beating an unsupplied unit proves nothing');
});

test('the second player opens with a double move by two different units', () => {
  const s = E.newGame({ setup0: ID, setup1: ID, first: 0 });
  applyMove(s, mv(cellAt(0, 1), cellAt(0, 0)));
  assert.equal(s.turn, 1);
  applyMove(s, mv(cellAt(0, -1), cellAt(1, -1)));
  assert.equal(s.turn, 1, 'North moves again');
  assert.equal(s.ply, 2);
  const moved = s.occ[cellAt(1, -1)];
  assert.equal(s.held, moved);
  assert.ok(E.legalMoves(s).every((m) => s.occ[E.mvFrom(m)] !== moved), 'the same unit may not move twice');
  applyMove(s, mv(cellAt(-1, -1), cellAt(-1, 0)));
  assert.equal(s.turn, 0);
  assert.equal(s.held, -1);
  applyMove(s, mv(cellAt(0, 0), cellAt(0, -1)));
  assert.equal(s.turn, 1, 'strict alternation afterwards');
  // Both sides get the same number of moves, and the first player moves last.
  const g = E.newGame({ setup0: ID, setup1: ID, first: 1 });
  const count = [0, 0];
  let last = -1;
  const rng = E.mulberry32(9);
  while (g.winner === E.NONE) { const ms = E.legalMoves(g); last = g.turn; count[g.turn]++; applyMove(g, ms[Math.floor(rng() * ms.length)]); }
  if (g.ply === g.maxPly) { assert.deepEqual(count, [24, 24]); assert.equal(last, 1); }
});

test('entering the enemy depot wins at once', () => {
  const trail = [[0, 2], [0, 1], [0, 0], [0, -1]];
  const s = buildPosition({ units: [{ owner: 0, str: 1, at: [0, -2] }, { owner: 1, str: 8, at: [2, 0] }], ctrl: { 0: trail } });
  applyMove(s, mv(cellAt(0, -2), cellAt(0, -3)));
  assert.equal(s.winner, 0);
  assert.equal(s.reason, 'depot');
  assert.deepEqual(E.legalMoves(s), []);
  assert.throws(() => applyMove(s, mv(cellAt(2, 0), cellAt(2, 1))));
});

test('an unsupplied unit cannot enter the enemy depot', () => {
  const s = buildPosition({ units: [{ owner: 0, str: 8, at: [0, -2] }, { owner: 1, str: 1, at: [2, 0] }], ctrl: { 0: [[0, 2], [0, 1]] } });
  assert.ok(!E.isLegal(s, mv(cellAt(0, -2), cellAt(0, -3))));
  assert.ok(E.isLegal(s, mv(cellAt(0, -2), cellAt(1, -3))));
});

test('destroying the last enemy unit wins', () => {
  const s = buildPosition({ units: [{ owner: 0, str: 5, at: [0, 2] }, { owner: 1, str: 4, at: [0, 1] }], ctrl: { 1: [] } });
  applyMove(s, mv(cellAt(0, 2), cellAt(0, 1)));
  assert.equal(s.winner, 0);
  assert.equal(s.reason, 'elimination');
});

test('end of game: supplied towns, then supplied territory, then draw', () => {
  // South holds centre town with a supply trail; North holds only its home town.
  let s = buildPosition({
    units: [{ owner: 0, str: 5, at: [0, 0] }, { owner: 1, str: 4, at: [0, -2] }],
    ctrl: { 0: [[0, 2], [0, 1]], 1: [] }, ply: 47, turn: 1, maxPly: 48,
  });
  applyMove(s, mv(cellAt(0, -2), cellAt(1, -2)));
  assert.equal(s.winner, 0);
  assert.equal(s.reason, 'towns');
  assert.deepEqual(E.score(s).towns, [2, 1]);

  // Same, but South's trail is missing: the centre town does not count.
  s = buildPosition({
    units: [{ owner: 0, str: 5, at: [0, 0] }, { owner: 1, str: 4, at: [0, -2] }, { owner: 1, str: 1, at: [1, -3] }],
    ctrl: { 0: [[0, 2]], 1: [] }, ply: 47, turn: 1, maxPly: 48,
  });
  applyMove(s, mv(cellAt(1, -3), cellAt(2, -3)));
  assert.deepEqual(E.score(s).towns, [1, 1]);
  assert.equal(s.reason, 'territory');
  assert.equal(s.winner, 1);

  // Perfectly level: draw.
  s = buildPosition({
    units: [{ owner: 0, str: 5, at: [0, 2] }, { owner: 1, str: 4, at: [0, -2] }],
    ply: 47, turn: 1, maxPly: 48, ctrl: { 0: [[1, 2]] },
  });
  applyMove(s, mv(cellAt(0, -2), cellAt(1, -3)));
  assert.equal(s.winner, E.DRAW);
});

test('a view hides living enemy strengths but keeps revealed ones', () => {
  const s = E.newGame({ setup0: ID, setup1: [8, 7, 6, 5, 4, 3, 2, 1] });
  const v = E.viewFor(s, 0);
  for (let id = 0; id < 8; id++) assert.equal(v.str[id], s.str[id]);
  for (let id = 8; id < 16; id++) assert.equal(v.str[id], 0);
  const p = buildPosition({ units: [{ owner: 0, str: 5, at: [0, 0] }, { owner: 1, str: 7, at: [0, -2] }], dead: { 1: [8, 3] } });
  const pv = E.viewFor(p, 0);
  assert.deepEqual(E.remainingStrengths(pv, 1), [1, 2, 4, 5, 6, 7]);
  assert.equal(pv.str[8], 0);
});

test('sampled worlds respect bounds and use exactly the remaining strengths', () => {
  const s = buildPosition({
    units: [
      { owner: 0, str: 5, at: [0, 2] },
      { owner: 1, str: 7, at: [0, -2], lo: 6 }, { owner: 1, str: 2, at: [1, -2] }, { owner: 1, str: 4, at: [-1, -1], lo: 4 },
    ],
    dead: { 1: [8, 1, 3, 5, 6] },
  });
  const v = E.viewFor(s, 0);
  const rng = E.mulberry32(1);
  const seen = new Set();
  for (let i = 0; i < 50; i++) {
    const w = E.sampleWorld(v, 1, rng);
    assert.deepEqual([w.str[8], w.str[9], w.str[10]].sort(), [2, 4, 7]);
    assert.ok(w.str[8] >= 6 && w.str[10] >= 4);
    seen.add([w.str[8], w.str[9], w.str[10]].join());
  }
  assert.deepEqual([...seen], ['7,2,4'], 'only one world is consistent here');
  const poss = E.possibleStrengths(v, 1);
  assert.deepEqual(poss.get(8), [7]);
  assert.deepEqual(poss.get(9), [2]);
  assert.deepEqual(poss.get(10), [4]);
  assert.equal(E.enumerateAssignments(v, 1).assignments.length, 1);
});

test('possible strengths narrow by elimination', () => {
  const s = buildPosition({
    units: [
      { owner: 0, str: 5, at: [0, 2] },
      { owner: 1, str: 8, at: [0, -2], lo: 7 }, { owner: 1, str: 7, at: [1, -2], lo: 7 }, { owner: 1, str: 3, at: [-1, -1] },
    ],
    dead: { 1: [1, 2, 4, 5, 6] },
  });
  const poss = E.possibleStrengths(E.viewFor(s, 0), 1);
  assert.deepEqual(poss.get(8), [7, 8]);
  assert.deepEqual(poss.get(10), [3], 'the 7 and 8 are spoken for');
  assert.equal(E.enumerateAssignments(E.viewFor(s, 0), 1).assignments.length, 2);
});

test('random playouts always terminate within the move limit', () => {
  const rng = E.mulberry32(42);
  for (let g = 0; g < 200; g++) {
    const s = E.newGame({ setup0: E.shuffled(ID, rng), setup1: E.shuffled(ID, rng), first: g % 2 });
    let guard = 0;
    while (s.winner === E.NONE) {
      const moves = E.legalMoves(s);
      applyMove(s, moves[Math.floor(rng() * moves.length)]);
      assert.ok(++guard <= s.maxPly);
      // invariants
      for (let c = 0; c < N; c++) if (s.occ[c] !== -1) {
        assert.equal(s.pos[s.occ[c]], c);
        assert.equal(s.ctrl[c], E.ownerOf(s.occ[c]));
      }
    }
    assert.ok([0, 1, E.DRAW].includes(s.winner));
  }
});
