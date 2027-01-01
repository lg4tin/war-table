// Mines candidate puzzle positions from AI-vs-AI games. Every candidate is a real
// game position in which the side to move has a forced result; the solver proves it.
// usage: node tools/mine.js --games 200 --seed 1 > candidates.jsonl
import * as E from '../js/cordon/engine.js';
import { chooseMove, chooseSetup } from '../js/cordon/ai.js';
import { flipState } from '../js/cordon/flip.js';
import { initialWorlds, winningMoves, canForce, BudgetExceeded } from '../js/cordon/solver.js';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(/\s+/)));
const games = Number(args.games || 50), seed = Number(args.seed || 1);
const level = Number(args.level || 3);
const rng = E.mulberry32(seed);
const BUDGET = Number(args.budget || 250000);

export function toSpec(s) {
  const units = [], dead = { 0: [], 1: [] }, ctrl = { 0: [], 1: [] };
  for (let id = 0; id < E.NUM_UNITS; id++) {
    const p = E.ownerOf(id);
    if (s.pos[id] < 0) dead[p].push(s.str[id]);
    else {
      const { q, r } = E.CELLS[s.pos[id]];
      const u = { owner: p, str: s.str[id], at: [q, r] };
      if (s.lo[id] > 1) u.lo = s.lo[id];
      units.push(u);
    }
  }
  for (let c = 0; c < E.N; c++) {
    if (s.ctrl[c] >= 0 && s.occ[c] === -1 && c !== E.DEPOT[s.ctrl[c]]) ctrl[s.ctrl[c]].push([E.CELLS[c].q, E.CELLS[c].r]);
  }
  return { units, dead, ctrl, turn: s.turn, ply: s.ply, maxPly: s.maxPly };
}

const attempt = (fn) => { try { return fn(); } catch (e) { if (e instanceof BudgetExceeded) return null; throw e; } };

function examine(s0) {
  const s = s0.turn === 0 ? E.cloneState(s0) : flipState(s0);
  const worlds = initialWorlds(s);
  if (worlds.length > 720) return;
  const legal = E.legalMoves(s).length;
  const left = Math.ceil((s.maxPly - s.ply) / 2); // South moves left in the game
  const emit = (goal, n, wins) => {
    const first = wins[0];
    console.log(JSON.stringify({
      type: goal.type, n, worlds: worlds.length, wins: wins.length, legal,
      attackFirst: s.occ[first & 63] !== -1, target: goal.target,
      south: E.unitsAlive(s, 0), north: E.unitsAlive(s, 1), left,
      solution: wins.map((m) => [E.CELLS[m >> 6], E.CELLS[m & 63]].map((c) => [c.q, c.r])),
      spec: toSpec(s),
    }));
  };
  // depot in 2 or 3 (skip immediate walk-ins)
  for (const n of [1, 2, 3]) {
    if (left < n) break;
    const goal = { type: 'depot', moves: n };
    const ok = attempt(() => canForce(goal, s, worlds, n, BUDGET));
    if (ok === null) break;
    if (ok) {
      if (n > 1) { const w = attempt(() => winningMoves(goal, s, worlds, n, BUDGET * 2)); if (w && w.length <= 2) emit(goal, n, w); }
      break;
    }
  }
  // forced kills
  for (const id of E.livingUnits(s, 1)) {
    for (const n of [1, 2, 3]) {
      if (left < n) break;
      const goal = { type: 'kill', moves: n, target: id };
      const ok = attempt(() => canForce(goal, s, worlds, n, BUDGET));
      if (ok === null) break;
      if (ok) {
        const w = attempt(() => winningMoves(goal, s, worlds, n, BUDGET * 2));
        if (w && w.length === 1 && (n > 1 || worlds.length > 1)) emit(goal, n, w);
        break;
      }
    }
  }
  // win the game from here (last few moves)
  if (left <= 3) {
    const goal = { type: 'win', moves: left };
    const w = attempt(() => winningMoves(goal, s, worlds, left, BUDGET * 2));
    if (w && w.length >= 1 && w.length <= 2 && legal >= 6) emit(goal, left, w);
  }
}

for (let g = 0; g < games; g++) {
  const s = E.newGame({ setup0: chooseSetup(level, rng), setup1: chooseSetup(level, rng), first: g % 2 });
  while (s.winner === E.NONE) {
    if (s.ply >= 8 && E.unitsAlive(s, 0) + E.unitsAlive(s, 1) <= 12) examine(s);
    const p = s.turn;
    E.applyMove(s, chooseMove(E.viewFor(s, p), p, level, rng).move);
  }
}
