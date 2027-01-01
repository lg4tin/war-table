// AI-vs-AI simulation for balance checks.
// usage: node tools/sim.js --a 3 --b 3 --games 200 --seed 1 [--wa rusher --wb turtle] [--maxPly 60]
import * as E from '../js/cordon/engine.js';
import { chooseMove, chooseSetup, DEFAULT_WEIGHTS, LEVELS } from '../js/cordon/ai.js';

export const PROFILES = {
  balanced: {},
  rusher: { advance: 5, depotGuard: 4, townReach: 1, cohesion: 0.5 },
  turtle: { advance: 0, cohesion: 4, depotGuard: 20, townReach: 0.5 },
  grabber: { terr: 9, town: 60, advance: 0.5 },
  hunter: { unit: 30, strength: 7 },
};

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(/\s+/)));
const A = Number(args.a || 3), B = Number(args.b || 3);
const games = Number(args.games || 100), seed = Number(args.seed || 1);
const wa = { ...DEFAULT_WEIGHTS, ...PROFILES[args.wa || 'balanced'] };
const wb = { ...DEFAULT_WEIGHTS, ...PROFILES[args.wb || 'balanced'] };
const maxPly = Number(args.maxPly || E.RULES.maxPly);

if (args.depotSupply) E.RULES.depotNeedsSupply = args.depotSupply === '1';
if (args.depotBonus) E.RULES.depotBonus = Number(args.depotBonus);
if (args.secondDouble) E.RULES.secondDouble = args.secondDouble === '1';
if (args.doubleDifferent) E.RULES.doubleDifferent = args.doubleDifferent === '1';
const rng = E.mulberry32(seed);
const stat = {
  aWins: 0, bWins: 0, draws: 0, firstWins: 0, secondWins: 0, reasons: {}, plies: 0, attacks: 0,
  attacksWon: 0, losses: 0, decisive: 0, plyHist: {},
};
const t0 = Date.now();
for (let g = 0; g < games; g++) {
  // a plays South on even games, North on odd; the first mover alternates every two games.
  const aSide = g % 2, first = (g >> 1) % 2;
  const lv = [aSide === 0 ? A : B, aSide === 0 ? B : A];
  const ws = [aSide === 0 ? wa : wb, aSide === 0 ? wb : wa];
  const s = E.newGame({ setup0: chooseSetup(lv[0], rng), setup1: chooseSetup(lv[1], rng), first, maxPly });
  while (s.winner === E.NONE) {
    const p = s.turn;
    const { move } = chooseMove(E.viewFor(s, p), p, lv[p], rng, ws[p]);
    const ev = E.applyMove(s, move);
    if (ev.type === 'attack') { stat.attacks++; if (ev.won) stat.attacksWon++; }
  }
  stat.plies += s.ply;
  const bucket = s.ply >= maxPly ? 'full' : s.ply < 20 ? '<20' : s.ply < 40 ? '20-39' : '40+';
  stat.plyHist[bucket] = (stat.plyHist[bucket] || 0) + 1;
  stat.losses += 16 - E.unitsAlive(s, 0) - E.unitsAlive(s, 1);
  stat.reasons[s.reason] = (stat.reasons[s.reason] || 0) + 1;
  if (s.winner === E.DRAW) stat.draws++;
  else {
    stat.decisive++;
    if (s.winner === aSide) stat.aWins++; else stat.bWins++;
    if (s.winner === first) stat.firstWins++; else stat.secondWins++;
  }
}
const pct = (x, n) => (100 * x / Math.max(1, n)).toFixed(1) + '%';
console.log(JSON.stringify({
  match: `L${A}${args.wa ? ':' + args.wa : ''} vs L${B}${args.wb ? ':' + args.wb : ''}`, games, maxPly, rules: `depotSupply=${E.RULES.depotNeedsSupply} double=${E.RULES.secondDouble}/${E.RULES.doubleDifferent}`,
  aWin: pct(stat.aWins, games), bWin: pct(stat.bWins, games), draw: pct(stat.draws, games),
  firstMoverWin: pct(stat.firstWins, stat.decisive),
  avgPlies: (stat.plies / games).toFixed(1), length: stat.plyHist, reasons: stat.reasons,
  attacksPerGame: (stat.attacks / games).toFixed(1), attackSuccess: pct(stat.attacksWon, stat.attacks),
  unitsLostPerGame: (stat.losses / games).toFixed(1), secs: ((Date.now() - t0) / 1000).toFixed(1),
}));
