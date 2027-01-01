// Pretext — computer opponent.
//
// The computer never reads the other hand. It lists every hand the opponent
// could hold given the public count log (E.candidateHands), samples some of
// them, searches each as if it were true, and averages. Stronger levels search
// deeper, sample more hands and actually use the count log to narrow them down.
import * as E from './engine.js';

export const LEVELS = [
  { id: 1, name: 'Recruit', blurb: 'Looks one move ahead and ignores the counts.', depth: 1, samples: 2, top: 0, noise: 70, blunder: 0.25, infer: false, sure: 2 },
  { id: 2, name: 'Scout', blurb: 'Sees simple captures. Still ignores what the counts reveal.', depth: 2, samples: 3, top: 0, noise: 35, blunder: 0.08, infer: false, sure: 1 },
  { id: 3, name: 'Captain', blurb: 'Reads the counts and narrows down your sites.', depth: 2, samples: 8, top: 0, noise: 12, blunder: 0, infer: true, sure: 0.9 },
  { id: 4, name: 'Colonel', blurb: 'Plans three moves deep and accuses when the odds are right.', depth: 3, samples: 10, top: 8, noise: 4, blunder: 0, infer: true, sure: 0.8 },
  { id: 5, name: 'Marshal', blurb: 'Deepest search, full inference, hides its own sites.', depth: 4, samples: 14, top: 8, noise: 0, blunder: 0, infer: true, sure: 0.8 },
];

export const DEFAULT_WEIGHTS = {
  point: 100, // one point of score
  piece: 110, // one piece of material
  pot: 42, // a live site, per remaining count, scaled by how well it is held
  exposed: 0.5, // share of a site's value lost once the other side can name it for certain
  decoy: 7, // standing on a site that is not yours (denies it, and muddies the count)
  threat: 9, // a piece one enemy away from being captured
  centre: 1,
};

const WIN = 100000;
const ZERO9 = new Float64Array(E.NUM_SITES);
const NO_KNOWLEDGE = { cand: [null, null], risk: [ZERO9, ZERO9] };

// Knowledge: cand[p] = the hands player p could hold as far as the other side
// can tell. risk[p][i] = how tempting site i of player p is to accuse: 0 when it
// is in at most half of those hands, rising to 1 when it is in all of them.
function riskOf(cand) {
  if (!cand || !cand.length) return ZERO9;
  const r = new Float64Array(E.NUM_SITES);
  for (const hnd of cand) for (let i = 0; i < E.NUM_SITES; i++) if (hnd & (1 << i)) r[i]++;
  for (let i = 0; i < E.NUM_SITES; i++) r[i] = Math.max(0, (r[i] / cand.length - 0.5) * 2);
  return r;
}
function knowledge(cand) {
  return { cand, risk: [riskOf(cand[0]), riskOf(cand[1])] };
}
function afterCount(K, entry) {
  if (K === NO_KNOWLEDGE) return K;
  const f = (p) => (K.cand[p] ? K.cand[p].filter((hnd) => E.popcount(hnd & entry.eff[p]) === entry.delta[p]) : null);
  return knowledge([f(0), f(1)]);
}

// How firmly does player p hold site i? 1 = standing on it.
function grip(s, p, i) {
  const c = E.SITES[i];
  const o = s.occ[c];
  if (o !== -1) return E.ownerOf(o) === p ? 1 : 0.22;
  // Empty: can one of p's pieces reach it in a single slide?
  const rays = E.RAYS[c];
  for (let d = 0; d < 4; d++) {
    const ray = rays[d];
    const lim = Math.min(ray.length, E.RULES.reach);
    for (let k = 0; k < lim; k++) {
      const q = s.occ[ray[k]];
      if (q === -1) continue;
      if (E.ownerOf(q) === p) return 0.62;
      break;
    }
  }
  return 0.45;
}

export function evaluate(s, me, W = DEFAULT_WEIGHTS, K = NO_KNOWLEDGE) {
  if (s.winner !== E.NONE) {
    if (s.winner === E.DRAW) return 0;
    return (s.winner === me ? WIN : -WIN) + W.point * (s.score[me] - s.score[1 - me]);
  }
  const left = E.countsLeft(s);
  let v = W.point * (s.score[me] - s.score[1 - me]);
  for (let p = 0; p < 2; p++) {
    const sign = p === me ? 1 : -1;
    let side = 0;
    const live = s.hand[p] & ~s.burned[p];
    const dead = s.burned[0] | s.burned[1];
    let worstExposed = 0;
    for (let i = 0; i < E.NUM_SITES; i++) {
      const bit = 1 << i;
      if (live & bit) {
        const val = W.pot * left * grip(s, p, i);
        side += val;
        const x = val * K.risk[p][i] * K.risk[p][i];
        if (x > worstExposed) worstExposed = x;
      }
      else if (!(dead & bit)) { const o = s.occ[E.SITES[i]]; if (o !== -1 && E.ownerOf(o) === p) side += W.decoy; }
    }
    // The other side can burn one site it is sure of, if it still has an accusation.
    if (worstExposed && E.popcount(s.accused[1 - p]) < E.RULES.accusations) side -= W.exposed * worstExposed;
    const base = p * E.PER_SIDE;
    for (let id = base; id < base + E.PER_SIDE; id++) {
      const c = s.pos[id];
      if (c < 0) continue;
      side += W.piece;
      let foe = 0, friend = 0;
      const nb = E.NEI[c];
      for (let k = 0; k < nb.length; k++) { const o = s.occ[nb[k]]; if (o !== -1) { if (E.ownerOf(o) === p) friend++; else foe++; } }
      if (foe - friend >= 1) side -= W.threat;
      const r = E.rowOf(c), col = E.colOf(c);
      side += W.centre * (6 - Math.abs(r - 3) - Math.abs(col - 3));
    }
    v += sign * side;
  }
  return v;
}

// Cheap ordering: try moves onto sites first, the mover's own sites before others.
function ordered(s) {
  const moves = E.legalMoves(s, { accusations: false });
  const live = s.hand[s.turn] & ~s.burned[s.turn];
  const key = (m) => {
    if (m < 0) return 0;
    const i = E.SITE_AT[m & 63];
    return i < 0 ? 0 : live & (1 << i) ? 2 : 1;
  };
  return moves.map((m) => [key(m), m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}

function negamax(s, depth, alpha, beta, W, K) {
  if (depth === 0 || s.winner !== E.NONE) return evaluate(s, s.turn, W, K);
  const moves = ordered(s);
  let best = -Infinity;
  for (let i = 0; i < moves.length; i++) {
    const c = E.cloneState(s);
    const ev = E.applyMove(c, moves[i]);
    const K2 = ev.count ? afterCount(K, ev.count) : K;
    const v = -negamax(c, depth - 1, -beta, -alpha, W, K2);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

function pick(list, k, rng) {
  if (k >= list.length) return list.slice();
  const a = list.slice();
  for (let i = 0; i < k; i++) { const j = i + Math.floor(rng() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, k);
}

// Choose a move for player `me` from their view (the other hand is hidden).
export function chooseMove(view, me, level, rng, weights = DEFAULT_WEIGHTS) {
  const L = typeof level === 'number' ? LEVELS[level - 1] : level;
  const opp = 1 - me;
  if (view.hand[opp] !== -1) throw new Error('chooseMove needs a view, not the full state');
  const all = E.candidateHands(view, opp, view.hand[me], L.infer);
  const worlds = pick(all, L.samples, rng);
  // An accusation is only considered when the count log makes it likely enough
  // (L.sure = share of the possible hands that must contain the site; above 1 = never).
  const logical = E.candidateHands(view, opp, view.hand[me]);
  const moves = E.legalMoves(view).filter((m) => {
    if (!E.isAccuse(m)) return true;
    const bit = 1 << E.accuseSite(m);
    return logical.filter((w) => w & bit).length >= L.sure * logical.length;
  });
  if (moves.length === 1) return { move: moves[0], scores: [0], moves };

  const run = (list, depth) => {
    const totals = new Float64Array(list.length);
    for (const w of worlds) {
      const root = E.cloneState(view);
      root.hand[opp] = w;
      for (let i = 0; i < list.length; i++) {
        const c = E.cloneState(root);
        E.applyMove(c, list[i]);
        // What each side could work out after this move, if their hand is w.
        let K = NO_KNOWLEDGE;
        if (L.infer) {
          const cand = [null, null];
          cand[opp] = E.candidateHands(c, opp, c.hand[me]);
          cand[me] = E.candidateHands(c, me, w);
          K = knowledge(cand);
        }
        c.quiet = true;
        totals[i] += -negamax(c, depth - 1, -Infinity, Infinity, weights, K);
      }
    }
    for (let i = 0; i < list.length; i++) totals[i] /= worlds.length;
    return totals;
  };

  let list = moves;
  let scores = run(list, L.top ? Math.min(2, L.depth) : L.depth);
  if (L.top && L.depth > 2) {
    // Look deeper only at the most promising moves.
    const order = [...list.keys()].sort((a, b) => scores[b] - scores[a]).slice(0, L.top);
    list = order.map((i) => list[i]);
    scores = run(list, L.depth);
  }

  let best = 0;
  if (L.blunder && rng() < L.blunder) {
    // An inattentive move: any slide that is not clearly losing material.
    const top = Math.max(...scores);
    const ok = [...list.keys()].filter((i) => !E.isAccuse(list[i]) && scores[i] > top - 150);
    best = ok.length ? ok[Math.floor(rng() * ok.length)] : 0;
  } else {
    let bestV = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const v = scores[i] + (L.noise ? (rng() - 0.5) * 2 * L.noise : rng() * 0.01);
      if (v > bestV) { bestV = v; best = i; }
    }
  }
  return { move: list[best], scores: Array.from(scores), moves: list };
}
