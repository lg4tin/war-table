// Cordon — computer opponent.
//
// The AI only ever receives a *view* (engine.viewFor): living enemy strengths are
// blank. It copes with the hidden information honestly: it samples several
// "worlds" (assignments of the enemy's unrevealed strengths that fit every public
// lower bound), searches each with alpha-beta, and plays the move that does best
// on average. Stronger levels sample more worlds, search deeper and make fewer
// random slips. No level reads the real enemy strengths.

import {
  N, NEI, DIST, DEPOT, TOWNS, IS_TOWN, UNITS_PER_SIDE, NUM_UNITS, NONE, DRAW, PASS,
  RULES, cloneState, legalMoves, applyMove, supplyMap, sampleWorld, ownerOf, shuffled,
} from './engine.js';

export const LEVELS = [
  { id: 1, name: 'Recruit', blurb: 'Learning the ropes. Makes frequent slips.', depth: 1, samples: 1, noise: 26, blunder: 0.22, useBounds: false },
  { id: 2, name: 'Scout', blurb: 'Sees simple threats, ignores what fights reveal.', depth: 2, samples: 2, noise: 14, blunder: 0.08, useBounds: false },
  { id: 3, name: 'Captain', blurb: 'Plans two moves ahead and tracks revealed strengths.', depth: 2, samples: 6, noise: 6, blunder: 0, useBounds: true },
  { id: 4, name: 'Colonel', blurb: 'Calculates three moves deep across many possibilities.', depth: 3, samples: 10, noise: 2, blunder: 0, useBounds: true },
  { id: 5, name: 'Marshal', blurb: 'Deepest search, widest inference. Hard.', depth: 4, samples: 14, noise: 0, blunder: 0, useBounds: true },
];

export const DEFAULT_WEIGHTS = {
  town: 40, townLate: 70, terr: 3, unit: 14, strength: 3, unsupplied: 0.5,
  advance: 1.2, cohesion: 1.5, depotGuard: 10, townReach: 2.5,
};

const WIN = 3000;
const supA = new Uint8Array(N), supB = new Uint8Array(N);
const CONTESTED = [TOWNS[0], TOWNS[1], TOWNS[2]];

// Static evaluation from the point of view of player p, on a full-information world.
export function evaluate(s, p, W = DEFAULT_WEIGHTS) {
  if (s.winner !== NONE) {
    if (s.winner === DRAW) return 0;
    return s.winner === p ? WIN - s.ply : -WIN + s.ply;
  }
  const sup = [supplyMap(s, 0, supA), supplyMap(s, 1, supB)];
  const phase = s.ply / s.maxPly;
  const townW = W.town + W.townLate * phase * phase;
  let total = 0;
  for (let side = 0; side < 2; side++) {
    const sign = side === p ? 1 : -1;
    const mine = sup[side];
    const oppDepot = DEPOT[1 - side], myDepot = DEPOT[side];
    let v = 0, guard = 9;
    for (let c = 0; c < N; c++) if (mine[c]) v += IS_TOWN[c] ? townW + W.terr : W.terr;
    const base = side * UNITS_PER_SIDE;
    for (let id = base; id < base + UNITS_PER_SIDE; id++) {
      const c = s.pos[id];
      if (c < 0) continue;
      let u = W.unit + W.strength * s.str[id];
      if (!mine[c]) u *= W.unsupplied;
      u += W.advance * (6 - DIST[c][oppDepot]);
      let reach = 9;
      for (let t = 0; t < 3; t++) { const d = DIST[c][CONTESTED[t]]; if (d < reach) reach = d; }
      u -= W.townReach * reach;
      const nb = NEI[c];
      for (let k = 0; k < nb.length; k++) {
        const o = s.occ[nb[k]];
        if (o !== -1 && ownerOf(o) === side) u += W.cohesion;
      }
      const dg = DIST[c][myDepot];
      if (dg < guard) guard = dg;
      v += u;
    }
    // Enemy units close to my depot with nobody home.
    const eb = (1 - side) * UNITS_PER_SIDE;
    for (let id = eb; id < eb + UNITS_PER_SIDE; id++) {
      const c = s.pos[id];
      if (c < 0) continue;
      const d = DIST[c][myDepot];
      if (d <= 3 && guard > 1) v -= W.depotGuard * (4 - d);
      if (d === 1 && s.occ[myDepot] === -1 && s.turn !== side && (!RULES.depotNeedsSupply || sup[1 - side][c])) v -= WIN / 2; // they walk in next move
    }
    total += sign * v;
  }
  return total;
}

function orderMoves(s, moves) {
  if (moves.length < 2) return moves;
  const opp = 1 - s.turn;
  const scored = moves.map((m) => {
    if (m === PASS) return [m, 0];
    const from = m >> 6, to = m & 63;
    let k = 0;
    if (to === DEPOT[opp]) k += 1000;
    const o = s.occ[to];
    if (o !== -1) k += 50 + s.str[s.occ[from]] - s.str[o];
    if (IS_TOWN[to]) k += 20;
    if (s.ctrl[to] !== s.turn) k += 5;
    return [m, k];
  });
  scored.sort((a, b) => b[1] - a[1]);
  return scored.map((x) => x[0]);
}

let nodes = 0;
function negamax(s, depth, alpha, beta, W) {
  nodes++;
  if (depth === 0 || s.winner !== NONE) return evaluate(s, s.turn, W);
  const moves = orderMoves(s, legalMoves(s));
  let best = -Infinity;
  for (let i = 0; i < moves.length; i++) {
    const c = cloneState(s);
    applyMove(c, moves[i]);
    const v = c.turn === s.turn
      ? negamax(c, depth - 1, alpha, beta, W) // same side moves again (opening double move)
      : -negamax(c, depth - 1, -beta, -alpha, W);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

function gauss(rng) {
  return (rng() + rng() + rng() + rng() - 2) * 1.22; // roughly unit variance
}

// view: engine.viewFor(state, me). Returns { move, scores, nodes }.
export function chooseMove(view, me, level, rng, weights = DEFAULT_WEIGHTS) {
  const L = typeof level === 'number' ? LEVELS[level - 1] : level;
  if (view.turn !== me) throw new Error('not my turn');
  const moves = legalMoves(view);
  if (moves.length === 1) return { move: moves[0], scores: [0], nodes: 0 };
  if (L.blunder && rng() < L.blunder) {
    return { move: moves[Math.floor(rng() * moves.length)], scores: [], nodes: 0 };
  }
  const totals = new Float64Array(moves.length);
  nodes = 0;
  for (let k = 0; k < L.samples; k++) {
    const world = sampleWorld(view, 1 - me, rng, L.useBounds);
    for (let i = 0; i < moves.length; i++) {
      const c = cloneState(world);
      applyMove(c, moves[i]);
      const v = negamax(c, L.depth - 1, -Infinity, Infinity, weights);
      totals[i] += c.turn === me ? v : -v;
    }
  }
  let best = -Infinity, bestI = 0;
  const scores = [];
  for (let i = 0; i < moves.length; i++) {
    const avg = totals[i] / L.samples;
    scores.push(avg);
    const noisy = avg + (L.noise ? gauss(rng) * L.noise : rng() * 0.01);
    if (noisy > best) { best = noisy; bestI = i; }
  }
  return { move: moves[bestI], scores, moves, nodes };
}

// Starting layouts. Index into START: 0 = point, 1-2 = second row,
// 3-5 = third row (4 is the home town), 6-7 = next to the depot.
const SETUP_STYLES = [
  // forward weight per slot: higher = stronger unit wanted there
  { name: 'spearhead', w: [8, 6, 6, 2, 4, 2, 3, 3] },
  { name: 'wings', w: [3, 5, 5, 7, 2, 7, 3, 3] },
  { name: 'fortress', w: [4, 4, 4, 3, 7, 3, 6, 6] },
  { name: 'decoy', w: [1, 7, 7, 5, 3, 5, 2, 2] },
  { name: 'left hook', w: [4, 8, 3, 7, 4, 2, 5, 2] },
  { name: 'right hook', w: [4, 3, 8, 2, 4, 7, 2, 5] },
];

export function chooseSetup(level, rng) {
  const L = typeof level === 'number' ? LEVELS[level - 1] : level;
  const ids = [1, 2, 3, 4, 5, 6, 7, 8];
  if (L.id <= 1) return shuffled(ids, rng);
  const style = SETUP_STYLES[Math.floor(rng() * SETUP_STYLES.length)];
  // Sort slots by desired weight plus jitter, hand out strengths from the top.
  const jitter = L.id >= 4 ? 2.5 : 4;
  const order = style.w.map((w, i) => [w + rng() * jitter, i]).sort((a, b) => b[0] - a[0]);
  const setup = new Array(UNITS_PER_SIDE);
  order.forEach(([, slot], rank) => { setup[slot] = 8 - rank; });
  return setup;
}

export { SETUP_STYLES };
