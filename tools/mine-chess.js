// Plays computer-vs-computer games and records positions with a forced mate in 1, 2 or 3
// that has exactly one correct first move.   node tools/mine-chess.js --games 200 --seed 1 --out file
import fs from 'node:fs';
import * as E from '../js/chess/engine.js';
import { chooseMove, hashOf, LEVELS, MATE } from '../js/chess/ai.js';
import { forced, winningMoves, defenderLoses } from '../js/chess/solver.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const games = +arg('games', 100), seed = +arg('seed', 1), out = arg('out', 'chess-cand.jsonl');
function rngOf(x) { let t = x >>> 0; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
const GATE = { ...LEVELS[5], depth: 5, noise: 0, nodes: 6e4 };
const PAIRS = [[3, 3], [4, 3], [3, 4], [4, 4], [2, 3], [3, 2]];
const VAL = [0, 1, 3, 3, 5, 9, 0];
let found = 0;

for (let g = 0; g < games; g++) {
  const rng = rngOf(seed * 7919 + g);
  const [lw, lb] = PAIRS[g % PAIRS.length];
  const s = E.fromFen(E.START_FEN);
  const keys = [E.posKey(s)], hashes = [];
  let skipUntil = 0, n = 0;
  while (!E.outcome(s, keys) && n < 240) {
    if (n >= 16 && n >= skipUntil) {
      let dist = 0;
      if (forced(s, 1)) dist = 1;
      else {
        const full = s.full; s.full = 99; // keep the gate search out of its opening mode
        const r = chooseMove(s, GATE, rng, hashes);
        s.full = full;
        if (r.score > MATE - 8) dist = forced(s, 2) ? 2 : forced(s, 3) ? 3 : 0;
      }
      if (dist) {
        const wins = winningMoves(s, dist);
        if (wins.length === 1) {
          const m = wins[0], us = s.turn;
          const legal = E.legalMoves(s).length;
          const piece = Math.abs(s.b[E.mvFrom(m)]), cap = Math.abs(s.b[E.mvTo(m)]);
          const sanKey = E.san(s, m);
          const bal = E.material(s).balance * us;
          E.make(s, m);
          const check = E.inCheck(s);
          const hangs = E.attacked(s, E.mvTo(m), s.turn); // the moved piece can be taken
          const replies = E.legalMoves(s).length;
          E.unmake(s);
          fs.appendFileSync(out, JSON.stringify({
            fen: E.toFen(s), n: dist, sol: sanKey, legal, bal, check, piece, cap, replies,
            sac: hangs && VAL[piece] > VAL[cap] ? VAL[piece] - VAL[cap] : 0, game: seed * 100000 + g, ply: n,
          }) + '\n');
          found++;
          skipUntil = n + 2 * dist + 2; // do not record the tail of the same combination
        }
      }
    }
    const lv = s.turn === E.WHITE ? lw : lb;
    const { move } = chooseMove(s, lv, rng, hashes);
    hashes.push(hashOf(s));
    E.make(s, move); s.stack.length = 0;
    keys.push(E.posKey(s)); n++;
  }
}
console.log(`seed ${seed}: ${games} games, ${found} candidates`);
