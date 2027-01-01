// Picks a graded ladder of puzzles from mined candidates and writes js/cordon/puzzle-data.js.
// usage: node tools/select-puzzles.js candidates.jsonl [--show]
import fs from 'node:fs';
import * as E from '../js/cordon/engine.js';
import { initialWorlds, outcomes, goalStatus, winningMoves, canForce } from '../js/cordon/solver.js';

const file = process.argv[2];
const show = process.argv.includes('--show');
const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

const seen = new Set();
const cands = [];
for (const r of rows) {
  const key = JSON.stringify(r.spec.units) + r.type + r.n + (r.target ?? '');
  if (seen.has(key) || r.wins !== 1) continue;
  seen.add(key);
  const s = E.buildPosition(r.spec);
  const moves = E.legalMoves(s);
  r.attacks = moves.filter((m) => s.occ[m & 63] !== -1).length;
  r.total = r.south + r.north;
  const sol = E.mv(E.cellAt(...r.solution[0][0]), E.cellAt(...r.solution[0][1]));
  // classify the tactic by what the key move does
  const sc0 = E.score(s);
  const worlds = initialWorlds(s);
  const after = outcomes(s, worlds, sol)[0].state;
  let tactic = 'net';
  if (r.type === 'kill') {
    // unit ids are renumbered by buildPosition: find the unit this forced kill refers to
    let t = -1;
    for (const id of E.livingUnits(s, 1)) {
      let w = null;
      try { w = winningMoves({ type: 'kill', moves: r.n, target: id }, s, worlds, r.n, 6e5); } catch { w = null; }
      if (w && w.length === 1 && w[0] === sol) {
        let faster = false;
        try { faster = r.n > 1 && canForce({ type: 'kill', moves: r.n - 1, target: id }, s, worlds, r.n - 1, 6e5); } catch { faster = true; }
        if (!faster) { t = id; break; }
      }
    }
    if (t < 0) continue;
    r.targetAt = [E.CELLS[s.pos[t]].q, E.CELLS[s.pos[t]].r];
    const wasSup = E.supplyMap(s, 1)[s.pos[t]];
    r.attackers = E.NEI[s.pos[t]].filter((c) => s.occ[c] !== -1 && E.ownerOf(s.occ[c]) === 0).length;
    if (r.n === 1) tactic = 'sure';
    else if (after.pos[t] >= 0 && wasSup && !E.supplyMap(after, 1)[after.pos[t]]) tactic = 'cut';
    else if (r.attackFirst) tactic = 'guard';
    else if (E.DIST[sol & 63][s.pos[t]] === 1) tactic = 'support';
  } else if (r.type === 'depot') tactic = r.attackFirst ? 'breach' : 'infiltrate';
  else {
    const ahead = sc0.towns[0] > sc0.towns[1] || (sc0.towns[0] === sc0.towns[1] && sc0.terr[0] > sc0.terr[1]);
    tactic = goalStatus({ type: 'depot' }, after) === 'won' ? 'depot' : ahead ? 'hold' : 'swing';
  }
  if (tactic === 'depot') continue;
  r.tactic = tactic;
  r.difficulty = r.n * 10 + Math.log2(r.worlds + 1) * 1.5 + r.legal * 0.25 + r.total * 0.3 + (r.attackFirst ? 0 : 2);
  cands.push(r);
}

// Deterministic spread: take evenly spaced items from the sorted pool.
const pick = (filter, count, used) => {
  const pool = cands.filter((r) => filter(r) && !used.has(r)).sort((a, b) => a.difficulty - b.difficulty);
  const out = [];
  for (let i = 0; i < count && pool.length; i++) {
    const r = pool[Math.floor(((i + 0.5) * pool.length) / count)];
    if (!used.has(r)) { used.add(r); out.push(r); }
  }
  return out;
};

const used = new Set();
const plan = [
  // [filter, count]
  [(r) => r.tactic === 'sure' && r.attackers >= 2 && r.total <= 10 && r.worlds >= 2 && r.worlds <= 24, 4],
  [(r) => r.tactic === 'sure' && r.attackers >= 2 && r.worlds > 24, 2],
  [(r) => r.type === 'kill' && r.n === 2 && r.tactic === 'support' && r.total <= 10, 3],
  [(r) => r.type === 'kill' && r.n === 2 && r.tactic === 'cut', 3],
  [(r) => r.type === 'kill' && r.n === 2 && r.tactic === 'guard', 2],
  [(r) => r.type === 'depot' && r.n === 2 && r.tactic === 'infiltrate', 3],
  [(r) => r.type === 'depot' && r.n === 2 && r.tactic === 'breach', 3],
  [(r) => r.type === 'win' && r.n === 1, 2],
  [(r) => r.type === 'win' && r.n === 2 && r.tactic === 'hold', 2],
  [(r) => r.type === 'win' && r.n === 2 && r.tactic === 'swing', 2],
  [(r) => r.type === 'kill' && r.n === 3 && r.tactic !== 'net', 3],
  [(r) => r.type === 'kill' && r.n === 3 && r.tactic === 'net', 1],
  [(r) => r.type === 'depot' && r.n === 3, 3],
  [(r) => r.type === 'win' && r.n === 3 && r.tactic === 'hold', 2],
  [(r) => r.type === 'win' && r.n === 3 && r.tactic === 'swing', 2],
];
const chosen = [];
for (const [filter, count] of plan) chosen.push(...pick(filter, count, used));
chosen.sort((a, b) => a.n - b.n || a.difficulty - b.difficulty);

const TITLES = {
  sure: 'The sure thing', support: 'Bring a friend', cut: 'Cut the line', guard: 'Remove the guard', net: 'Close the net',
  infiltrate: 'The open door', breach: 'Break in', hold: 'Hold the line', swing: 'The last word',
};
const NOTES = {
  sure: 'Only one of your possible attacks was certain. Any other could lose to a strength the defender might still have.',
  support: 'A quiet step beside the target adds +1 to the attack that follows, and it has nowhere safe to go.',
  cut: 'Stepping onto the trail cut the unit off from its depot. Cut-off units fight at 0.',
  guard: 'The first fight had to come first: it changed the support count around the real target.',
  net: 'Each move took away an escape or a supporter until the attack could not fail.',
  infiltrate: 'The depot only needs a supplied unit next to it and nobody able to stop the step in.',
  breach: 'The fight cleared the way, and no reply could cover the depot in time.',
  hold: 'You were ahead; the right move was the one that left no way to cut or retake what counts.',
  swing: 'Only supplied towns and land count at the end. One move changed the final tally.',
};
const data = chosen.map((r, i) => ({
  id: 'c' + (i + 1) + '-' + r.tactic + '-' + r.n + '-' + Math.abs(hash(JSON.stringify(r.spec))).toString(36),
  title: TITLES[r.tactic], note: NOTES[r.tactic], tactic: r.tactic,
  goal: { type: r.type, moves: r.n, ...(r.type === 'kill' ? { targetAt: r.targetAt } : {}) },
  solution: r.solution[0], worlds: r.worlds, spec: r.spec,
}));
function hash(str) { let x = 0; for (let i = 0; i < str.length; i++) x = (x * 31 + str.charCodeAt(i)) | 0; return x; }

if (show) {
  for (const [i, r] of chosen.entries()) {
    console.log(`\n#${i + 1} ${r.type} in ${r.n}  tactic=${r.tactic} worlds=${r.worlds} legal=${r.legal} diff=${r.difficulty.toFixed(1)} sol=${JSON.stringify(r.solution[0])} ${r.targetAt ? 'target=' + r.targetAt : ''} ply=${r.spec.ply}`);
    console.log(E.render(E.buildPosition(r.spec)));
    console.log('lo:', r.spec.units.filter((u) => u.owner === 1).map((u) => `${String.fromCharCode(96 + u.str)}@${u.at}${u.lo ? '>=' + u.lo : ''}`).join(' '), ' deadN:', r.spec.dead[1].join(''));
  }
}
console.log(`\n${cands.length} unique candidates, ${chosen.length} chosen`);
const tally = {};
for (const r of cands) tally[r.type + r.n + ':' + r.tactic] = (tally[r.type + r.n + ':' + r.tactic] || 0) + 1;
console.log(tally);
fs.writeFileSync(new URL('../js/cordon/puzzle-data.js', import.meta.url),
  '// Generated by tools/select-puzzles.js from positions mined in AI-vs-AI games.\n// Every entry is re-verified by tools/verify-puzzles.js and the test suite.\nexport const PUZZLE_DATA = ' + JSON.stringify(data) + ';\n');
