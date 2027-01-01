// Mine puzzle candidates from AI-vs-AI games of Pretext.
//   node tools/mine-pretext.js --games 20 --seed 1 --level 4 > candidates.jsonl
// Every candidate has exactly one solving first move, proved by the solver.
import * as E from '../js/pretext/engine.js';
import { chooseMove } from '../js/pretext/ai.js';
import { makeNode, winningMoves, countsNeeded, BudgetExceeded } from '../js/pretext/solver.js';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const GAMES = Number(args.games || 10), SEED = Number(args.seed || 1), LEVEL = Number(args.level || 4);
const rng = E.mulberry32(SEED);

const spec = (s) => ({
  pieces: [...s.pos].map((c, id) => (c < 0 ? null : [E.ownerOf(id), c])).filter(Boolean),
  hand: s.hand[0], burned: s.burned, accused: s.accused, score: s.score, ply: s.ply, counts: s.counts,
});
const tryWins = (goal, node, n) => { try { return winningMoves(goal, node, n); } catch (e) { if (e instanceof BudgetExceeded) return null; throw e; } };
const emit = (o) => console.log(JSON.stringify(o));

for (let g = 0; g < GAMES; g++) {
  const s = E.newGame({ hands: E.deal(rng), first: g % 2 });
  // A little variety: one side sometimes plays a level lower.
  const lv = [LEVEL, rng() < 0.4 ? Math.max(2, LEVEL - 1) : LEVEL];
  while (s.winner === E.NONE) {
    const st = s.turn === 0 ? E.cloneState(s) : E.flipState(s);
    st.hand[1] = -1;
    const node = makeNode(st);
    const id = `${SEED}-${g}-${s.ply}`;
    const base = { id, worlds: node.worlds.length, spec: spec(st) };
    // 1. deduction
    const acc = E.accusable(st);
    const sure = E.certainty(node.worlds).sure & acc;
    if (acc && E.popcount(sure) === 1 && st.counts.length >= 1) {
      const site = E.sitesOf(sure)[0];
      emit({ ...base, type: 'accuse', n: 1, need: countsNeeded(st, site), sol: E.ACCUSE + site });
    }
    // 4. winning the coming count
    {
      const left = E.pliesToCount(s);
      const n = Math.ceil(left / 2);
      if (n <= 2 && s.ply >= 6) {
        const w = tryWins({ type: 'count' }, node, n);
        if (w && w.length === 1) emit({ ...base, type: 'count', n, sol: w[0] });
      }
    }
    if (args.skipCaptures) { /* skip */ } else {
    // 2. captures
    const c1 = tryWins({ type: 'capture' }, node, 1);
    if (c1 && c1.length === 1) emit({ ...base, type: 'capture', n: 1, sol: c1[0] });
    else if (c1 && c1.length === 0 && s.ply >= 6) {
      const c2 = tryWins({ type: 'capture' }, node, 2);
      if (c2 && c2.length === 1) emit({ ...base, type: 'capture', n: 2, sol: c2[0] });
    }
    }
    // 3. winning the last count
    if (s.ply >= 44) {
      const n = Math.ceil((s.maxPly - s.ply) / 2);
      const w = tryWins({ type: 'win' }, node, n);
      if (w && w.length === 1) emit({ ...base, type: 'win', n, sol: w[0] });
    }
    const { move } = chooseMove(E.viewFor(s, s.turn), s.turn, lv[s.turn], rng);
    E.applyMove(s, move);
  }
}
