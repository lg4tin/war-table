// Plays computer-vs-computer games of Tenace and prints balance statistics.
// Games come in mirrored pairs: the same deals twice, with the two players swapping seats.
//   node tools/sim-tenace.js --a 4 --b 3 --games 200 --seed 1 [--scoring final] [--lastLead alternate] [--neutral leader] [--hands 3]
import * as E from '../js/tenace/engine.js';
import { chooseMove, LEVELS, DEFAULT_WEIGHTS } from '../js/tenace/ai.js';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(/\s+/)));
const A = +(args.a || 3), B = +(args.b || 3), games = +(args.games || 100), seed0 = +(args.seed || 1);
for (const k of ['scoring', 'lastLead', 'neutral']) if (args[k]) E.RULES[k] = args[k];
if (args.hands) E.RULES.hands = +args.hands;
if (args.settle) E.RULES.settle = args.settle === 'true';
if (args.fair) E.RULES.fair = args.fair === 'true';
if (args.komi) E.RULES.komi = +args.komi;
if (args.tie) E.RULES.tie = args.tie;
const wOf = (spec) => (spec ? { ...DEFAULT_WEIGHTS, ...Object.fromEntries(spec.split(',').map((kv) => { const [k, v] = kv.split('='); return [k, +v]; })) } : DEFAULT_WEIGHTS);
const WA = wOf(args.wa), WB = wOf(args.wb);

const st = { aWin: 0, firstWin: 0, southWin: 0, margin: 0, total: 0, reasons: {}, leaderTrick: 0, tricks: 0, unplayed: 0, flips: 0, aheadAfter1: 0, aheadAfter1Win: 0, lastLeaderWin: 0, maxMs: 0, ms: 0, moves: 0, pairSameSeat: 0, pairSamePlayer: 0, pairs: 0, cut: 0, endProv: 0, shutout: 0 };
let prevSeatWinner = null;
for (let g = 0; g < games; g++) {
  const pair = g >> 1, aSeat = g % 2; // seat of player A
  const s = E.newGame({ seed: seed0 * 100003 + pair, first: pair % 2 });
  const rng = E.mulberry32(seed0 * 7919 + g);
  let after1 = null, lastLeader = null;
  while (s.winner === E.NONE) {
    const p = s.turn, isA = p === aSeat;
    if (s.handNo === s.hands - 1 && s.trick === 0 && !s.lead && lastLeader === null) lastLeader = s.leader;
    const t0 = performance.now();
    const m = chooseMove(E.viewFor(s, p), p, isA ? A : B, rng, isA ? WA : WB).move;
    const dt = performance.now() - t0; st.ms += dt; st.moves++; if (dt > st.maxMs) st.maxMs = dt;
    const ev = E.applyMove(s, m);
    if (ev.type === 'trick') {
      st.tricks++; if (ev.winner === ev.leader) st.leaderTrick++;
      if (ev.before !== ev.after) st.flips++;
      if (ev.handEnd) {
        st.unplayed += E.RULES.handSize - (s.winner === E.NONE ? 0 : 0) - tricksThisHand(s, ev);
        if (ev.handEnd.hand === 0) after1 = ev.handEnd.count[0] - ev.handEnd.count[1];
        if (E.held(s, 0) > E.supplied(s, 0) || E.held(s, 1) > E.supplied(s, 1)) st.cut++;
        if (ev.handEnd.last) { st.endProv += ev.handEnd.count[0] + ev.handEnd.count[1]; if (Math.min(...ev.handEnd.count) === 0) st.shutout++; }
      }
    }
  }
  const w = s.winner;
  if (w === aSeat) st.aWin++;
  if (w === s.first) st.firstWin++;
  if (w === 0) st.southWin++;
  if (w === lastLeader) st.lastLeaderWin++;
  st.margin += Math.abs(s.score[0] - s.score[1]); st.total += s.score[0] + s.score[1];
  st.reasons[s.reason] = (st.reasons[s.reason] || 0) + 1;
  if (after1 !== 0 && after1 !== null) { st.aheadAfter1++; if ((after1 > 0 ? 0 : 1) === w) st.aheadAfter1Win++; }
  if (g % 2 === 0) prevSeatWinner = w;
  else { st.pairs++; if (w === prevSeatWinner) st.pairSameSeat++; else st.pairSamePlayer++; }
}
function tricksThisHand(s, ev) { return s.log.filter((t) => t.hand === ev.handEnd.hand).length; }
const pct = (x, n = games) => ((100 * x) / n).toFixed(1) + '%';
console.log(JSON.stringify({
  match: `L${A}${args.wa ? ':' + args.wa : ''} vs L${B}`, rules: `${E.RULES.scoring}/${E.RULES.lastLead}/${E.RULES.neutral}/${E.RULES.hands}h/settle=${E.RULES.settle}/fair=${E.RULES.fair}/komi=${E.RULES.komi}/tie=${E.RULES.tie}`, n: games,
  aWin: pct(st.aWin), first: pct(st.firstWin), margin: (st.margin / games).toFixed(1), total: (st.total / games).toFixed(1),
  reasons: st.reasons, leaderWinsTrick: pct(st.leaderTrick, st.tricks), flipsPerHand: (st.flips / games / E.RULES.hands).toFixed(1),
  aheadAfterHand1Wins: pct(st.aheadAfter1Win, st.aheadAfter1 || 1), lastHandLeaderWins: pct(st.lastLeaderWin),
  sameSeatWinsBoth: pct(st.pairSameSeat, st.pairs || 1), handsEndingWithACut: pct(st.cut, games * E.RULES.hands), endProvinces: (st.endProv / games).toFixed(1), tricksPerHand: (st.tricks / games / E.RULES.hands).toFixed(1), shutouts: pct(st.shutout),
  avgMs: (st.ms / st.moves).toFixed(1), maxMs: st.maxMs.toFixed(0),
}));
