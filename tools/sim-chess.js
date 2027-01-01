// Plays computer-vs-computer chess games between two levels and prints the result.
//   node tools/sim-chess.js --a 3 --b 2 --games 100 --seed 1
import * as E from '../js/chess/engine.js';
import { chooseMove, hashOf, LEVELS } from '../js/chess/ai.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const a = +arg('a', 2), b = +arg('b', 1), games = +arg('games', 50), seed = +arg('seed', 1), maxPlies = +arg('plies', 300);
function rngOf(x) { let t = x >>> 0; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

let aw = 0, bw = 0, dr = 0, whiteWins = 0, blackWins = 0, plies = 0, maxMs = [0, 0], totMs = [0, 0], moves = [0, 0];
const results = {};
for (let g = 0; g < games; g++) {
  const rng = rngOf(seed * 100003 + g);
  const s = E.fromFen(E.START_FEN);
  const keys = [E.posKey(s)], hashes = [];
  const aIsWhite = g % 2 === 0;
  let out = null, n = 0;
  while (!(out = E.outcome(s, keys)) && n < maxPlies) {
    const isA = (s.turn === E.WHITE) === aIsWhite;
    const t0 = performance.now();
    const { move } = chooseMove(s, isA ? a : b, rng, hashes);
    const ms = performance.now() - t0, k = isA ? 0 : 1;
    totMs[k] += ms; moves[k]++; if (ms > maxMs[k]) maxMs[k] = ms;
    hashes.push(hashOf(s));
    E.make(s, move); s.stack.length = 0;
    keys.push(E.posKey(s)); n++;
  }
  plies += n;
  const res = out ? out.result : 'too long';
  results[res] = (results[res] || 0) + 1;
  const w = out ? out.winner : 0;
  if (w === E.WHITE) whiteWins++; else if (w === E.BLACK) blackWins++;
  if (w === 0) dr++; else if ((w === E.WHITE) === aIsWhite) aw++; else bw++;
}
const pct = (x) => (100 * x / games).toFixed(1) + '%';
console.log(JSON.stringify({
  match: `${LEVELS[a - 1].name} vs ${LEVELS[b - 1].name}`, n: games, aWins: pct(aw), draws: pct(dr), bWins: pct(bw),
  aScore: pct(aw + dr / 2), white: pct(whiteWins), black: pct(blackWins), avgMoves: (plies / games / 2).toFixed(0), results,
  avgMs: [(totMs[0] / moves[0]).toFixed(0), (totMs[1] / moves[1]).toFixed(0)], maxMs: [maxMs[0].toFixed(0), maxMs[1].toFixed(0)],
}));
