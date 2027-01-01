import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/chess/engine.js';

const PERFT = [
  [E.START_FEN, [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];
for (const [fen, counts] of PERFT) {
  test(`move generation matches the known counts: ${fen.split(' ')[0]}`, () => {
    const s = E.fromFen(fen);
    counts.forEach((n, i) => assert.equal(E.perft(s, i + 1), n, `depth ${i + 1}`));
    assert.equal(E.toFen(s), fen, 'the position is unchanged afterwards');
  });
}

const play = (s, ...sans) => { for (const t of sans) { const m = E.moveFromSan(s, t); assert.ok(m !== null, `no move ${t}`); E.make(s, m); } return s; };

test('FEN round-trips', () => {
  for (const [fen] of PERFT) assert.equal(E.toFen(E.fromFen(fen)), fen);
});

test('checkmate, stalemate and check are recognised', () => {
  const fool = play(E.fromFen(E.START_FEN), 'f3', 'e5', 'g4', 'Qh4');
  assert.deepEqual(E.outcome(fool), { result: 'checkmate', winner: E.BLACK });
  assert.deepEqual(E.outcome(E.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), { result: 'stalemate', winner: 0 });
  assert.equal(E.inCheck(E.fromFen('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1')), true);
  assert.equal(E.outcome(E.fromFen(E.START_FEN)), null);
});

test('castling: both sides, and not out of, through or into check', () => {
  const s = E.fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const names = E.legalMoves(s).map((m) => E.san(s, m));
  assert.ok(names.includes('O-O') && names.includes('O-O-O'));
  play(s, 'O-O');
  assert.equal(E.toFen(s), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1');
  const through = E.fromFen('r3k2r/8/8/8/8/5r2/8/R3K2R w KQ - 0 1'); // f1 is attacked
  const n2 = E.legalMoves(through).map((m) => E.san(through, m));
  assert.ok(!n2.includes('O-O') && n2.includes('O-O-O'));
  const checked = E.fromFen('r3k2r/8/8/8/8/4r3/8/R3K2R w KQ - 0 1');
  assert.ok(!E.legalMoves(checked).some((m) => E.mvFlag(m) === 2 || E.mvFlag(m) === 3));
  const moved = play(E.fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'Rg1', 'Ke7', 'Rh1', 'Ke8');
  assert.equal(moved.castle, 2, 'White keeps only the queen side; Black has lost both');
});

test('en passant is available for one move only', () => {
  const s = play(E.fromFen(E.START_FEN), 'e4', 'a6', 'e5', 'd5');
  assert.ok(E.moveFromSan(s, 'exd6') !== null);
  play(s, 'exd6');
  assert.equal(s.b[E.sqFrom('d5')], 0, 'the captured pawn is gone');
  const t = play(E.fromFen(E.START_FEN), 'e4', 'a6', 'e5', 'd5', 'h3', 'h6');
  assert.equal(E.moveFromSan(t, 'exd6'), null);
});

test('promotion offers four pieces and notation handles ambiguity', () => {
  const s = E.fromFen('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  const names = E.legalMoves(s).map((m) => E.san(s, m));
  for (const n of ['a8=Q', 'a8=R', 'a8=B', 'a8=N']) assert.ok(names.includes(n), n);
  const t = E.fromFen('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');
  const tn = E.legalMoves(t).map((m) => E.san(t, m));
  assert.ok(tn.includes('Rad1') && tn.includes('Rhd1'));
  const u = E.fromFen('4k3/8/8/N7/8/8/8/N3K3 w - - 0 1');
  const un = E.legalMoves(u).map((m) => E.san(u, m));
  assert.ok(un.includes('N1b3') && un.includes('N5b3'));
});

test('draws: fifty moves, threefold repetition, insufficient material', () => {
  assert.equal(E.outcome(E.fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 100 80')).result, 'fifty');
  assert.equal(E.outcome(E.fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).result, 'material');
  assert.equal(E.outcome(E.fromFen('4k3/8/8/8/8/8/8/3NK3 w - - 0 1')).result, 'material');
  assert.equal(E.outcome(E.fromFen('4k3/8/8/8/8/8/8/2NNK3 w - - 0 1')), null);
  assert.equal(E.outcome(E.fromFen('4k3/8/8/8/8/8/8/3RK3 w - - 0 1')), null);
  const s = E.fromFen(E.START_FEN), keys = [E.posKey(s)];
  for (const t of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) { E.make(s, E.moveFromSan(s, t)); keys.push(E.posKey(s)); }
  assert.equal(E.outcome(s, keys).result, 'repetition');
  assert.equal(E.outcome(s, keys.slice(4)), null);
});

test('make and unmake restore everything through random games', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let g = 0; g < 30; g++) {
    const s = E.fromFen(E.START_FEN);
    for (let i = 0; i < 120; i++) {
      const ms = E.legalMoves(s);
      if (!ms.length) break;
      const before = E.toFen(s), m = ms[Math.floor(rnd() * ms.length)];
      E.make(s, m); E.unmake(s);
      assert.equal(E.toFen(s), before);
      E.make(s, m);
      assert.equal(s.b[s.king[0]], E.K); assert.equal(s.b[s.king[1]], -E.K);
    }
  }
});
