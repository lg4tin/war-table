// Cordon — exact puzzle solver.
//
// A puzzle is solved only by a *guaranteed* line: it must work against every
// enemy reply AND every arrangement of the enemy's hidden strengths that fits
// what is publicly known. The solver searches over "belief states": the public
// board plus the list of hidden-strength arrangements ("worlds") still possible.
// After each fight the worlds split by what the fight would reveal.
//
// The solving player is always South (player 0).

import {
  NONE, UNITS_PER_SIDE, PASS, cloneState, legalMoves, applyMove, attackOdds,
  enumerateAssignments, viewFor, supplyMap, score, N, IS_TOWN,
} from './engine.js';

const NB = UNITS_PER_SIDE; // first North unit id

// goal: { type: 'depot' | 'win' | 'kill', moves: n, target?: unitId }
export function goalStatus(goal, s) {
  if (goal.type === 'kill') {
    if (s.pos[goal.target] < 0) return 'won';
    return s.winner === NONE ? 'open' : 'lost';
  }
  if (s.winner === NONE) return 'open';
  if (s.winner !== 0) return 'lost';
  if (goal.type === 'depot') return s.reason === 'depot' ? 'won' : 'lost';
  return 'won';
}

// All hidden-strength worlds for North consistent with South's knowledge.
// Each world is an Int8Array(8) of strengths for unit ids 8..15.
export function initialWorlds(s) {
  const { ids, assignments } = enumerateAssignments(viewFor(s, 0), 1);
  return assignments.map((a) => {
    const w = s.str.slice(NB, NB + UNITS_PER_SIDE);
    ids.forEach((id, i) => { w[id - NB] = a[i]; });
    return w;
  });
}

function withWorld(s, w) {
  const c = cloneState(s);
  c.str.set(w, NB);
  return c;
}

// Split worlds by the publicly visible result of move m. Returns [{ state, worlds }].
export function outcomes(s, worlds, m) {
  if (m === PASS || s.occ[m & 63] === -1) {
    const c = withWorld(s, worlds[0]);
    const ev = applyMove(c, m);
    return [{ state: c, worlds, ev }];
  }
  const from = m >> 6, to = m & 63;
  const { att, def, attSupplied, defSupplied } = attackOdds(s, from, to);
  const aId = s.occ[from], dId = s.occ[to];
  const northAttacks = aId >= NB;
  const groups = new Map();
  for (const w of worlds) {
    const sa = northAttacks ? w[aId - NB] : s.str[aId];
    const sd = northAttacks ? s.str[dId] : w[dId - NB];
    const won = (attSupplied ? sa : 0) + att > (defSupplied ? sd : 0) + def;
    // What becomes public: who won, and the loser's strength.
    const hiddenLoser = northAttacks ? !won : won;
    const key = (won ? 100 : 0) + (hiddenLoser ? (northAttacks ? sa : sd) : 0);
    let g = groups.get(key);
    if (!g) groups.set(key, (g = []));
    g.push(w);
  }
  const out = [];
  for (const g of groups.values()) {
    const c = withWorld(s, g[0]);
    const ev = applyMove(c, m);
    out.push({ state: c, worlds: g, ev });
  }
  return out;
}

let budget = 0;
export class BudgetExceeded extends Error {}

// Can South (to move) force the goal with n of its own moves left?
function southWins(goal, s, worlds, n) {
  if (n <= 0) return false;
  if (--budget < 0) throw new BudgetExceeded();
  const moves = orderSouth(s, legalMoves(s));
  for (const m of moves) if (moveWins(goal, s, worlds, m, n)) return true;
  return false;
}

function moveWins(goal, s, worlds, m, n) {
  for (const o of outcomes(s, worlds, m)) {
    const st = goalStatus(goal, o.state);
    if (st === 'won') continue;
    if (st === 'lost') return false;
    if (!northCannotStop(goal, o.state, o.worlds, n - 1)) return false;
  }
  return true;
}

// North to move: true if every reply, in every world, still leaves South winning.
function northCannotStop(goal, s, worlds, n) {
  if (n <= 0 && goal.type !== 'win') return false;
  if (--budget < 0) throw new BudgetExceeded();
  for (const r of legalMoves(s)) {
    for (const o of outcomes(s, worlds, r)) {
      const st = goalStatus(goal, o.state);
      if (st === 'won') continue;
      if (st === 'lost') return false;
      if (!southWins(goal, o.state, o.worlds, n)) return false;
    }
  }
  return true;
}

function orderSouth(s, moves) {
  // Try forcing moves first: depot entries, attacks, then the rest.
  const key = (m) => (m === PASS ? 0 : (s.occ[m & 63] !== -1 ? 2 : 0) + (s.ctrl[m & 63] !== 0 ? 1 : 0));
  return moves.slice().sort((a, b) => key(b) - key(a));
}

const run = (fn, maxNodes) => {
  budget = maxNodes;
  return fn();
};

// --- public API ---

export function canForce(goal, s, worlds, n, maxNodes = 2e6) {
  return run(() => southWins(goal, s, worlds, n), maxNodes);
}

// Every first move that forces the goal within n South moves.
export function winningMoves(goal, s, worlds, n, maxNodes = 4e6) {
  return run(() => legalMoves(s).filter((m) => moveWins(goal, s, worlds, m, n)), maxNodes);
}

// Fewest South moves needed (1..max), or 0 if not forced within max.
export function movesNeeded(goal, s, worlds, max, maxNodes = 4e6) {
  for (let n = 1; n <= max; n++) if (canForce(goal, s, worlds, n, maxNodes)) return n;
  return 0;
}

// Resolve South's move the way a puzzle does: if any consistent world makes the
// move fail, that world is the truth. Returns { state, worlds, stillWinning }.
export function playSouth(goal, s, worlds, m, n, maxNodes = 2e6) {
  return run(() => {
    const outs = outcomes(s, worlds, m);
    let pick = null;
    for (const o of outs) {
      const st = goalStatus(goal, o.state);
      const ok = st === 'won' || (st === 'open' && safe(() => northCannotStop(goal, o.state, o.worlds, n - 1)));
      if (!ok) { pick = { ...o, stillWinning: false }; break; }
    }
    if (!pick) {
      const o = outs.reduce((a, b) => (b.worlds.length > a.worlds.length ? b : a));
      pick = { ...o, stillWinning: true };
    }
    return pick;
  }, maxNodes);
}

// North's reply in a puzzle: a refutation if one exists, otherwise the most
// stubborn defence (the reply that leaves South the fewest winning moves).
export function playNorth(goal, s, worlds, n, maxNodes = 2e6) {
  return run(() => {
    let best = null, bestCount = Infinity;
    for (const r of legalMoves(s)) {
      for (const o of outcomes(s, worlds, r)) {
        const st = goalStatus(goal, o.state);
        if (st === 'lost') return { ...o, move: r, refutes: true };
        if (st === 'won') { if (!best) { best = { ...o, move: r, refutes: false }; bestCount = Infinity; } continue; }
        let count = 0;
        const ok = safe(() => {
          for (const m of legalMoves(o.state)) if (moveWins(goal, o.state, o.worlds, m, n)) count++;
          return true;
        });
        if (!ok || count === 0) return { ...o, move: r, refutes: true };
        const tiebreak = count - heuristic(o.state) * 1e-4;
        if (tiebreak < bestCount) { bestCount = tiebreak; best = { ...o, move: r, refutes: false }; }
      }
    }
    return best;
  }, maxNodes);
}

function safe(fn) {
  try { return fn(); } catch (e) { if (e instanceof BudgetExceeded) return false; throw e; }
}

// Small preference for natural-looking defensive moves among equals (North's view).
function heuristic(s) {
  const { towns, terr } = score(s);
  let v = (towns[1] - towns[0]) * 10 + (terr[1] - terr[0]);
  const sup = supplyMap(s, 1);
  for (let c = 0; c < N; c++) if (sup[c] && IS_TOWN[c]) v += 1;
  return v;
}

// Mirror a position top-to-bottom and swap sides, so that the player to move
// can always be presented as South.
export { flipState } from './flip.js';
