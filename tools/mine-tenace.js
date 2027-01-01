// Mines puzzle candidates from computer-vs-computer games.
//   node tools/mine-tenace.js --games 300 --seed 1 --out candidates.jsonl
import fs from 'node:fs';
import * as E from '../js/tenace/engine.js';
import { chooseMove, possibleHands } from '../js/tenace/ai.js';
import { makeNode, rootValues, classOf, BudgetExceeded } from '../js/tenace/solver.js';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(/\s+/)));
const games = +(args.games || 100), seed0 = +(args.seed || 1), out = args.out || 'candidates.jsonl';
const GREEDY = { depth: 1, exact: 0, samples: 8, top: 0, noise: 0, blunder: 0, infer: true };
const fd = fs.openSync(out, 'a');
let found = 0;

function consider(s, g) {
  const n = E.popcount(s.hand[0]);
  if (n < 1 || n > 4) return;
  const view = E.viewFor(s, 0);
  for (const type of ['open', 'hidden']) {
    if (type === 'open' && n < 2) continue;
    if (type === 'hidden' && n > 3) continue;
    let worlds;
    if (type === 'open') worlds = [s.hand[1]];
    else { worlds = possibleHands(view, 0, { limit: 400 }).all; if (!worlds || worlds.length < 3 || worlds.length > 120) continue; }
    const node = makeNode(s, worlds);
    let vals;
    try { vals = rootValues(node, 4e5); } catch (e) { if (e instanceof BudgetExceeded) continue; throw e; }
    if (vals.length < 3 || vals[0].value === vals[1].value || vals[0].value < 0) continue;
    const sol = vals[0].move;
    const greedy = classOf(node, chooseMove(view, 0, GREEDY, E.mulberry32(g)).move);
    const leads = !s.lead;
    // does the first play give the trick away although a winning play existed?
    let gives = false;
    if (!leads) {
      const canWin = E.legalMoves(s).some((m) => E.followerWins(s.lead.prov, s.lead.card, E.mvCard(m)));
      gives = canWin && !E.followerWins(s.lead.prov, s.lead.card, E.mvCard(sol));
    }
    fs.writeSync(fd, JSON.stringify({
      type, n, k: vals[0].value, gap: vals[0].value - vals[1].value, options: vals.length, worlds: worlds.length,
      trap: greedy !== sol, leads, gives, game: g,
      owner: [...s.owner], fought: s.fought, hands: s.hand.slice(), played: s.played, shown: s.shown.slice(), voids: s.voids.slice(),
      handNo: s.handNo, leader: s.leader, lead: s.lead ? { ...s.lead } : null, sol,
    }) + '\n');
    found++;
  }
}

for (let g = 0; g < games; g++) {
  const s = E.newGame({ seed: seed0 * 7919 + g, first: g % 2 });
  const rng = E.mulberry32(seed0 * 31 + g);
  while (s.winner === E.NONE) {
    if (s.turn === 0) consider(s, g);
    const lvl = s.turn === 0 ? (g % 3 === 0 ? 2 : 4) : 4;
    E.applyMove(s, chooseMove(E.viewFor(s, s.turn), s.turn, lvl, rng).move);
  }
}
console.log(`${games} games, ${found} candidates -> ${out}`);
