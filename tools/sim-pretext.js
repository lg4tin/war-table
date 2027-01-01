// AI-vs-AI games for Pretext balance testing.
//   node tools/sim-pretext.js --a 4 --b 4 --games 100 --seed 1 [--wa rusher] [--penalty 3] [--margin 2] [--maxPly 48] [--countEvery 6]
import * as E from '../js/pretext/engine.js';
import { chooseMove, LEVELS, DEFAULT_WEIGHTS } from '../js/pretext/ai.js';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const A = Number(args.a || 3), B = Number(args.b || 3), GAMES = Number(args.games || 100), SEED = Number(args.seed || 1);
for (const k of ['penalty', 'margin', 'maxPly', 'countEvery', 'reach', 'accusations', 'firstReach']) if (args[k]) E.RULES[k] = Number(args[k]);

export const PROFILES = {
  balanced: {},
  sitter: { pot: 70, piece: 80 }, // rushes its sites and stays
  hunter: { piece: 190, pot: 30 }, // plays for captures
  blocker: { decoy: 30 }, // sits on every site it can
  open: { exposed: 0 }, // makes no effort to hide
};
const wOf = (name) => ({ ...DEFAULT_WEIGHTS, ...(PROFILES[name || 'balanced']) });
const WA = wOf(args.wa), WB = wOf(args.wb);

const rng = E.mulberry32(SEED);
const out = { aWin: 0, bWin: 0, draw: 0, firstWin: 0, decided: 0, plies: 0, reasons: {}, caps: 0, accRight: 0, accWrong: 0, total: 0, margin: 0, accPly: 0, firstSure: 0, firstSureN: 0, ms: [0, 0], n: [0, 0], maxMs: 0, sure: 0 };
for (let g = 0; g < GAMES; g++) {
  const aSide = g % 2; // which side A plays
  const first = (g >> 1) % 2;
  const s = E.newGame({ hands: E.deal(rng), first });
  const seen = [0, 0];
  while (s.winner === E.NONE) {
    const p = s.turn;
    const isA = p === aSide;
    const t0 = performance.now();
    const { move } = chooseMove(E.viewFor(s, p), p, isA ? A : B, rng, isA ? WA : WB);
    const dt = performance.now() - t0;
    out.ms[isA ? 0 : 1] += dt; out.n[isA ? 0 : 1]++; if (dt > out.maxMs) out.maxMs = dt;
    const ev = E.applyMove(s, move);
    out.caps += ev.captured.length + ev.lost.length;
    if (ev.type === 'accuse') { if (ev.correct) out.accRight++; else out.accWrong++; }
    if (ev.type === 'accuse') out.accPly += s.ply;
    if (ev.count) for (const q of [0, 1]) if (!seen[q] && E.certainty(E.candidateHands(E.viewFor(s, q), 1 - q, s.hand[q])).sure) { seen[q] = 1; out.firstSure += s.ply; out.firstSureN++; }
  }
  out.plies += s.ply;
  out.reasons[s.reason] = (out.reasons[s.reason] || 0) + 1;
  out.total += s.score[0] + s.score[1];
  out.margin += Math.abs(s.score[0] - s.score[1]);
  // How much did each side know at the end? (sites known for certain)
  for (const p of [0, 1]) out.sure += E.popcount(E.certainty(E.candidateHands(E.viewFor(s, p), 1 - p, s.hand[p])).sure);
  if (s.winner === E.DRAW) out.draw++;
  else { out.decided++; if (s.winner === aSide) out.aWin++; else out.bWin++; if (s.winner === first) out.firstWin++; }
}
const pct = (x, n) => (n ? (100 * x / n).toFixed(1) + '%' : '-');
console.log(JSON.stringify({
  match: `L${A}${args.wa ? ':' + args.wa : ''} vs L${B}${args.wb ? ':' + args.wb : ''}`, games: GAMES,
  aWin: pct(out.aWin, GAMES), draw: pct(out.draw, GAMES), firstMoverWin: pct(out.firstWin, out.decided),
  avgPlies: (out.plies / GAMES).toFixed(1), reasons: out.reasons,
  capsPerGame: (out.caps / GAMES).toFixed(2), accRight: (out.accRight / GAMES).toFixed(2), accWrong: (out.accWrong / GAMES).toFixed(2),
  avgTotalScore: (out.total / GAMES).toFixed(1), avgMargin: (out.margin / GAMES).toFixed(1), sureSitesAtEnd: (out.sure / GAMES / 2).toFixed(2), firstSurePly: (out.firstSure / Math.max(1, out.firstSureN)).toFixed(1), everSure: pct(out.firstSureN, 2 * GAMES), accPly: (out.accPly / Math.max(1, out.accRight + out.accWrong)).toFixed(1),
  msPerMove: [(out.ms[0] / out.n[0]).toFixed(0), (out.ms[1] / out.n[1]).toFixed(0)], maxMs: out.maxMs.toFixed(0),
  rules: `acc=${E.RULES.accusations} pen=${E.RULES.penalty} margin=${E.RULES.margin} plies=${E.RULES.maxPly} every=${E.RULES.countEvery}`,
}));
