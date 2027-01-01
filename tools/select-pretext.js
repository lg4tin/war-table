// Choose the final puzzle set from mined candidates and write js/pretext/puzzle-data.js.
//   node tools/select-pretext.js candidates.jsonl
import fs from 'node:fs';
import * as E from '../js/pretext/engine.js';
import { makeNode, winningMoves, solvable } from '../js/pretext/solver.js';

const L = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse);
const build = (x) => E.buildPosition({
  pieces: x.spec.pieces.map(([owner, at]) => ({ owner, at })), hands: [x.spec.hand, -1], burned: x.spec.burned,
  accused: x.spec.accused, score: x.spec.score, turn: 0, ply: x.spec.ply, counts: x.spec.counts,
});

// Features used for choosing and for the explanation.
for (const x of L) {
  const s = build(x);
  x.nPieces = [E.pieceCount(s, 0), E.pieceCount(s, 1)];
  const c = E.cloneState(s); c.hand[1] = 0;
  const ev = E.applyMove(c, x.sol);
  x.solKind = ev.type === 'accuse' ? 'accuse' : ev.captured.length ? 'capture'
    : E.SITE_AT[ev.to] < 0 ? 'quiet' : (s.hand[0] & (1 << E.SITE_AT[ev.to])) ? 'own' : 'block';
  x.dist = ev.type === 'move' ? Math.abs(E.rowOf(ev.from) - E.rowOf(ev.to)) + Math.abs(E.colOf(ev.from) - E.colOf(ev.to)) : 0;
  x.double = ev.captured.length > 1;
  x.sacrifice = ev.lost.length > 0;
  x.game = x.id.split('-').slice(0, 2).join('-');
  x.cands = makeNode(s).worlds;
}

const used = new Set();
function take(k, filter, score = () => 0) {
  const pool = L.filter((x) => !used.has(x.game) && filter(x)).sort((a, b) => score(b) - score(a) || (a.id < b.id ? -1 : 1));
  const out = [];
  const sols = new Set();
  for (const x of pool) { if (out.length >= k) break; if (used.has(x.game) || sols.has(x.sol)) continue; used.add(x.game); sols.add(x.sol); out.push(x); }
  if (out.length < k) console.error(`only ${out.length}/${k} for a group`);
  return out;
}
const full = (x) => x.nPieces[0] >= 5 && x.nPieces[1] >= 5;

const groups = [
  // hardest and rarest first, so they get first pick of the games
  ['accuse3', take(2, (x) => x.type === 'accuse' && x.need >= 3, (x) => x.cands.length)],
  ['win2', take(3, (x) => x.type === 'win' && x.n === 2, (x) => x.cands.length)],
  ['win1', take(3, (x) => x.type === 'win' && x.n === 1, (x) => x.cands.length)],
  ['count2', take(6, (x) => x.type === 'count' && x.n === 2 && x.solKind !== 'accuse' && x.cands.length >= 2, (x) => (x.solKind === 'block' ? 3 : x.solKind === 'capture' ? 2 : 0) + Math.min(x.cands.length, 5) / 10)],
  ['accuse2', take(5, (x) => x.type === 'accuse' && x.need === 2 && x.cands.length >= 2, (x) => x.cands.length)],
  ['capture2', take(4, (x) => x.type === 'capture' && x.n === 2 && full(x), (x) => (x.double ? 2 : 0) + x.dist / 10)],
  ['count1', take(6, (x) => x.type === 'count' && x.n === 1 && x.solKind !== 'accuse', (x) => (x.solKind === 'block' ? 3 : x.solKind === 'capture' ? 2 : 0) + Math.min(x.cands.length, 4) / 10)],
  ['accuse1', take(4, (x) => x.type === 'accuse' && x.need === 1 && x.cands.length >= 3, (x) => x.spec.counts.length)],
  ['capture1', take(5, (x) => x.type === 'capture' && x.n === 1 && full(x) && !x.sacrifice, (x) => (x.double ? 3 : 0) + x.dist)],
];
const ORDER = ['capture1', 'accuse1', 'count1', 'accuse2', 'capture2', 'count2', 'accuse3', 'win1', 'win2'];
const TITLES = { capture: 'Capture', accuse: 'Deduction', count: 'Win the count', win: 'Win the game' };

const hands = (x) => x.cands.map((w) => E.lettersOf(w).replace(/, /g, '')).join(', ');
function note(x) {
  const site = x.sol >= E.ACCUSE ? E.LETTERS[x.sol - E.ACCUSE] : '';
  const fit = x.cands.length === 1 ? `Only one hand fits the counts: ${hands(x)}.`
    : x.cands.length <= 8 ? `The hands that fit every count: ${hands(x)}.` : `${x.cands.length} hands still fit the counts.`;
  if (x.type === 'capture') {
    if (x.n === 1) return x.double ? 'One move left two pieces outnumbered at once.' : 'A piece with two enemies beside it and no friend is removed.';
    return 'The first move set up a capture that no reply could prevent.';
  }
  if (x.type === 'accuse') return `${fit} ${site} is in ${x.cands.length === 1 ? 'it' : 'all of them'}.`;
  const what = { accuse: `Naming ${site} burned it before it could score.`, capture: 'The capture took a scoring piece off the board.', own: 'Your own site had to be held.', block: 'Standing on their site stopped it scoring.', quiet: 'A quiet move that keeps every threat covered.' }[x.solKind];
  return `${what} ${fit}`;
}

const byName = Object.fromEntries(groups);
const data = [];
for (const name of ORDER) {
  for (const x of byName[name]) {
    // Final proof, independent of the miner: exactly one solving first move, and not solvable faster.
    const s = build(x);
    const goal = { type: x.type };
    const wins = winningMoves(goal, makeNode(s), x.n);
    if (wins.length !== 1 || wins[0] !== x.sol) { console.error('rejected (not unique)', x.id); continue; }
    if (x.n > 1 && solvable(goal, makeNode(s), x.n - 1)) { console.error('rejected (faster)', x.id); continue; }
    data.push({
      id: 'p' + x.id, type: x.type, n: x.n, title: TITLES[x.type],
      p: x.spec.pieces, hand: x.spec.hand, burned: x.spec.burned, accused: x.spec.accused, score: x.spec.score,
      ply: x.spec.ply, counts: x.spec.counts, sol: x.sol, note: note(x),
    });
    console.error(String(data.length).padStart(2), name.padEnd(9), x.id.padEnd(12), 'worlds', x.cands.length, x.solKind, 'sol', x.sol >= E.ACCUSE ? 'accuse ' + E.LETTERS[x.sol - E.ACCUSE] : `${x.sol >> 6}->${x.sol & 63}`);
  }
}
fs.writeFileSync(new URL('../js/pretext/puzzle-data.js', import.meta.url),
  '// Generated by tools/select-pretext.js from mined AI-vs-AI games. Do not edit by hand.\nexport const DATA = ' + JSON.stringify(data) + ';\n');
console.error(`wrote ${data.length} puzzles`);
