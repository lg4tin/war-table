import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/tenace/engine.js';

const C = (suit, rank) => E.cardId(E.SUITS.indexOf(suit), rank);
const H = (...cards) => E.maskOf(cards);
const P = (letter) => E.LETTERS.indexOf(letter);

test('the map is symmetric under a half-turn and every link is mutual', () => {
  const flip = (i) => 12 - i;
  for (let i = 0; i < E.NP; i++) {
    for (const j of E.ADJ[i]) assert.ok(E.ADJ[j].includes(i));
    assert.deepEqual(E.ADJ[flip(i)].slice().sort((a, b) => a - b), E.ADJ[i].map(flip).sort((a, b) => a - b));
    assert.equal(E.TERR[i], E.TERR[flip(i)]);
  }
  assert.deepEqual(E.ADJ[E.CAP[1]], [0, 2, 3, 4]);
  assert.equal(E.ADJ[P('F')].length, 6);
  for (let su = 0; su < 4; su++) assert.equal(E.TERR.filter((t) => t === su).length, 2);
});

test('a deal gives ten cards each, four left out, and is balanced', () => {
  for (let seed = 1; seed < 80; seed++) {
    const [a, b] = E.deal(E.mulberry32(seed));
    assert.equal(E.popcount(a), 10); assert.equal(E.popcount(b), 10); assert.equal(a & b, 0);
    assert.equal(E.rankCount(a, 6), E.rankCount(b, 6));
    assert.equal(E.rankCount(a, 5), E.rankCount(b, 5));
    assert.ok(Math.abs(E.rankSum(a) - E.rankSum(b)) <= 2);
  }
});

test('the leader may only lead at provinces touching supplied land, never a capital', () => {
  const s = E.newGame({ seed: 3, first: 0 });
  assert.deepEqual(E.targets(s, 0), ['H', 'I', 'J', 'K'].map(P));
  assert.deepEqual(E.targets(s, 1), ['A', 'B', 'C', 'D'].map(P));
  assert.equal(E.legalMoves(s).length, 40);
  const t = E.buildPosition({ owner: { [P('H')]: 0, [P('F')]: 0, [P('C')]: 0 }, hands: [H(C('Wood', 1)), H(C('Wood', 2))] });
  assert.ok(!E.targets(t, 0).includes(E.CAP[1]));
  assert.ok(E.targets(t, 0).includes(P('D')));
  // North holds an island at F: it cannot lead from it.
  const u = E.buildPosition({ owner: { [P('F')]: 1 }, hands: [H(C('Wood', 1)), H(C('Wood', 2))], leader: 1 });
  assert.deepEqual(E.targets(u, 1), ['A', 'B', 'C', 'D'].map(P));
});

test('following suit is compulsory when possible', () => {
  const s = E.buildPosition({ hands: [H(C('Wood', 3), C('Peak', 2)), H(C('Wood', 1), C('Wood', 5), C('River', 6))] });
  E.applyMove(s, E.mv(P('H'), C('Wood', 3)));
  assert.deepEqual(E.legalMoves(s).map(E.mvCard), [C('Wood', 1), C('Wood', 5)]);
  const t = E.buildPosition({ hands: [H(C('Field', 3), C('Peak', 2)), H(C('Wood', 1), C('River', 6))] });
  E.applyMove(t, E.mv(P('H'), C('Field', 3)));
  assert.equal(E.legalMoves(t).length, 2);
});

test('highest of the led suit wins; the terrain suit is trump there and nowhere else', () => {
  assert.equal(E.followerWins(P('J'), C('Wood', 3), C('Wood', 5)), true);
  assert.equal(E.followerWins(P('J'), C('Wood', 3), C('Wood', 1)), false);
  assert.equal(E.followerWins(P('J'), C('Wood', 6), C('Peak', 1)), true);   // Jarrow is Peak country
  assert.equal(E.followerWins(P('K'), C('Wood', 6), C('Peak', 1)), false);  // Kell is Wood country
  assert.equal(E.followerWins(P('F'), C('Wood', 1), C('Peak', 6)), false);  // open ground: no trump
  assert.equal(E.followerWins(P('J'), C('Peak', 2), C('River', 6)), false); // a led trump holds against a discard
});

test('the winner takes the province and leads; a discard reveals a void', () => {
  const s = E.buildPosition({ hands: [H(C('Wood', 6), C('Field', 1)), H(C('Peak', 1), C('River', 2))] });
  E.applyMove(s, E.mv(P('J'), C('Wood', 6)));
  const ev = E.applyMove(s, E.mv(P('J'), C('Peak', 1)));
  assert.equal(ev.winner, 1);
  assert.equal(s.owner[P('J')], 1);
  assert.equal(s.leader, 1); assert.equal(s.turn, 1);
  assert.equal(s.voids[1], 1 << 0);
  assert.equal(E.popcount(s.played), 2);
  assert.deepEqual(s.shown, [1 << C('Wood', 6), 1 << C('Peak', 1)]);
});

test('a province is fought over once in a hand, and the hand stops when nobody can attack', () => {
  const s = E.buildPosition({ hands: [H(C('Wood', 6), C('Field', 1)), H(C('Wood', 1), C('River', 2))] });
  E.applyMove(s, E.mv(P('H'), C('Wood', 6)));
  E.applyMove(s, E.mv(P('H'), C('Wood', 1)));
  assert.ok(!E.targets(s, 0).includes(P('H')));
  assert.ok(!E.targets(s, 1).includes(P('H')));
  let fought = 0;
  for (let q = 0; q < E.NP; q++) if (!E.isCap(q) && q !== P('I')) fought |= 1 << q;
  const t = E.buildPosition({ fought, hands: [H(C('Wood', 6), C('Field', 1)), H(C('Wood', 1), C('River', 2))] });
  assert.deepEqual(E.targets(t, 0), [P('I')]);
  E.applyMove(t, E.mv(P('I'), C('Wood', 6)));
  const ev = E.applyMove(t, E.mv(P('I'), C('Wood', 1)));
  assert.ok(ev.handEnd, 'cards remain, but there is nowhere left to fight');
  assert.deepEqual(ev.handEnd.count, [1, 0]);
});

test('the lead passes when the leader has nowhere to attack', () => {
  let fought = 0;
  for (const l of ['H', 'I', 'J', 'K']) fought |= 1 << P(l);
  const s = E.buildPosition({ fought, leader: 1, hands: [H(C('Wood', 6), C('Field', 1)), H(C('Wood', 1), C('River', 2))] });
  E.applyMove(s, E.mv(P('A'), C('Wood', 1)));
  E.applyMove(s, E.mv(P('A'), C('Wood', 6))); // South wins an island, but cannot lead from it
  assert.equal(s.owner[P('A')], 0);
  assert.equal(s.leader, 1);
});

test('provinces cut off from the capital do not count', () => {
  const s = E.buildPosition({ owner: { [P('I')]: 0, [P('G')]: 0, [P('D')]: 0 }, hands: [0, 0] });
  assert.equal(E.supplied(s, 0), 3);
  s.owner[P('G')] = 1;
  assert.equal(E.supplied(s, 0), 1);
  assert.equal(E.held(s, 0), 2);
  s.owner[P('I')] = 1;
  assert.equal(E.supplied(s, 0), 0);
});

test('a full game: three hands, scores are the supplied provinces after each hand', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = E.newGame({ seed, first: seed % 2 });
    const rng = E.mulberry32(seed * 7);
    let tricks = 0, hands = 0;
    const sum = s.score.slice(), leaders = [s.leader];
    while (s.winner === E.NONE) {
      const ms = E.legalMoves(s);
      assert.ok(ms.length > 0);
      const ev = E.applyMove(s, ms[Math.floor(rng() * ms.length)]);
      if (ev.type === 'trick') tricks++;
      if (ev.handEnd) { hands++; sum[0] += ev.handEnd.count[0]; sum[1] += ev.handEnd.count[1]; if (!ev.handEnd.last) leaders.push(s.leader); }
    }
    assert.equal(hands, 3);
    assert.ok(tricks <= 30 && tricks >= 12);
    assert.deepEqual(s.score, sum);
    assert.deepEqual(leaders, [s.first, 1 - s.first, 1 - s.first]);
    assert.equal(s.owner[E.CAP[0]], 0); assert.equal(s.owner[E.CAP[1]], 1);
  }
});

test('the higher score wins; level scores go to the player who did not lead the first hand', () => {
  const mk = (owner, score, first) => {
    const s = E.buildPosition({ owner, hands: [H(C('Wood', 6)), H(C('Wood', 1))], score, handNo: 2, first });
    E.applyMove(s, E.mv(P('H'), C('Wood', 6))); E.applyMove(s, E.mv(P('H'), C('Wood', 1)));
    return s;
  };
  let s = mk({ [P('A')]: 1, [P('B')]: 1 }, [0, 1], 0);
  assert.equal(s.winner, 1); assert.equal(s.reason, 'score');
  s = mk({ [P('A')]: 1 }, [0, 0], 0);
  assert.equal(s.winner, 1); assert.equal(s.reason, 'second');
  s = mk({ [P('A')]: 1 }, [0, 0], 1);
  assert.equal(s.winner, 0); assert.equal(s.reason, 'second');
});

test('a view hides the other hand and the deals to come, and stops at the end of the hand', () => {
  const s = E.newGame({ seed: 9 });
  const v = E.viewFor(s, 1);
  assert.equal(v.hand[0], 0); assert.equal(v.deals, null);
  assert.equal(E.hiddenCount(v, 1), 10);
  assert.equal(E.popcount(E.unseen(v, 1)), 14);
  const t = E.buildPosition({ hands: [H(C('Wood', 6)), H(C('Wood', 1))] });
  E.applyMove(t, E.mv(P('H'), C('Wood', 6)));
  assert.equal(E.hiddenCount(E.viewFor(t, 1), 1), 0);
  assert.equal(E.hiddenCount(E.viewFor(t, 0), 0), 1);
  const ev = E.applyMove(t, E.mv(P('H'), C('Wood', 1)));
  assert.deepEqual(ev.handEnd.count, [1, 0]);
  assert.equal(t.over, true); assert.equal(t.winner, E.NONE);
  assert.equal(E.legalMoves(t).length, 0);
});
