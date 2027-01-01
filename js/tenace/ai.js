// Tenace — computer opponent.
//
// It is given a *view*: the map, the scores, the cards played so far, who has shown out of
// which suit, and its own hand. It never sees the other hand or the deals to come.
// It deals the unseen cards into the hidden hand at random many times (respecting shown
// voids at the higher levels), searches each of those worlds with alpha-beta, and averages.
import * as E from './engine.js';

export const LEVELS = [
  { id: 1, name: 'Recruit', blurb: 'Plays the trick in front of it. Often carelessly.', depth: 1, exact: 0, samples: 2, top: 0, noise: 60, blunder: 0.25, infer: false },
  { id: 2, name: 'Scout', blurb: 'Plays the trick in front of it, carefully.', depth: 1, exact: 0, samples: 4, top: 0, noise: 20, blunder: 0.05, infer: false },
  { id: 3, name: 'Captain', blurb: 'Plays each trick well and remembers who showed out.', depth: 1, exact: 2, samples: 8, top: 0, noise: 8, blunder: 0, infer: true },
  { id: 4, name: 'Colonel', blurb: 'Two tricks ahead, and plays out the end of each hand exactly.', depth: 2, exact: 3, samples: 12, top: 0, noise: 0, blunder: 0, infer: true },
  { id: 5, name: 'Marshal', blurb: 'Three tricks deep, counts every card.', depth: 3, exact: 5, samples: 30, top: 0, noise: 0, blunder: 0, infer: true },
];

export const DEFAULT_WEIGHTS = { carry: 55, island: 12, master: 9, rank: 2, lead: 10, trump: 3 };

const INF = 1e9;
const NR = E.NRANKS;

// One representative per run of touching cards: if every rank between two of my cards is
// already played (or is mine), the two are the same card for all purposes.
export function reps(hand, played, suitMask = E.ALL_CARDS) {
  const out = [];
  for (let su = 0; su < E.NSUITS; su++) {
    let run = false;
    for (let r = 0; r < NR; r++) {
      const c = su * NR + r, bit = 1 << c;
      if (hand & bit) { if (!run && (suitMask & bit)) out.push(c); run = true; }
      else if (!(played & bit)) run = false;
    }
  }
  return out;
}

function supMask(owner, p) {
  let seen = 1 << E.CAP[p];
  const stack = [E.CAP[p]];
  while (stack.length) {
    const a = stack.pop(), adj = E.ADJ[a];
    for (let i = 0; i < adj.length; i++) { const b = adj[i]; if (owner[b] === p && !(seen & (1 << b))) { seen |= 1 << b; stack.push(b); } }
  }
  return seen;
}
function targetsOf(owner, p, fought) {
  const sup = supMask(owner, p), out = [];
  for (let q = 0; q < E.NP; q++) {
    if (owner[q] === p || E.isCap(q) || (fought & (1 << q))) continue;
    const adj = E.ADJ[q];
    for (let i = 0; i < adj.length; i++) if (sup & (1 << adj[i])) { out.push(q); break; }
  }
  return out;
}

function strength(hand, other, W) {
  let v = 0;
  for (let su = 0; su < E.NSUITS; su++) {
    let top = true;
    for (let r = NR - 1; r >= 0; r--) {
      const bit = 1 << (su * NR + r);
      if (hand & bit) v += (r - 2.5) * W.rank + (top ? W.master : 0);
      else if (other & bit) top = false;
    }
  }
  return v;
}

// Value of a search position for `me`. st.left = tricks still to play in this hand.
function evalState(st, me, W) {
  const o = st.owner, a = supMask(o, me), b = supMask(o, 1 - me);
  const D = E.popcount(a) - E.popcount(b);
  let heldD = 0;
  for (let q = 0; q < E.NP; q++) if (!E.isCap(q)) { if (o[q] === me) heldD++; else if (o[q] === 1 - me) heldD--; }
  const base = st.base[me] - st.base[1 - me];
  const handsAfter = st.hands - 1 - st.handNo;
  const counts = E.RULES.scoring === 'cumulative' || handsAfter === 0;
  if (st.left === 0) {
    if (handsAfter === 0) {
      const d = base + D;
      if (d !== 0) return 100 * d + (d > 0 ? 500 : -500);
      if (E.RULES.tie === 'chain') {
        if (D !== 0) return D > 0 ? 400 : -400;
        if (heldD !== 0) return heldD > 0 ? 300 : -300;
      }
      return st.first === me ? -200 : 200;
    }
    return 100 * base + (counts ? 100 : 0) * D + W.carry * handsAfter * D + W.island * (heldD - D);
  }
  let v = 100 * base + ((counts ? 100 : 0) + W.carry * handsAfter) * D + W.island * (heldD - D);
  v += strength(st.h[me], st.h[1 - me], W) - strength(st.h[1 - me], st.h[me], W);
  v += st.leader === me ? W.lead : -W.lead;
  return v;
}

let nodes = 0;
function leadNode(st, me, depth, alpha, beta, W) {
  if (st.left === 0 || depth === 0) return evalState(st, me, W);
  let L = st.leader, tg = targetsOf(st.owner, L, st.fought);
  if (!tg.length) {
    L = 1 - L; tg = targetsOf(st.owner, L, st.fought);
    if (!tg.length) { const l = st.left; st.left = 0; const v = evalState(st, me, W); st.left = l; return v; } // nobody can attack: the hand is over
    const keep = st.leader; st.leader = L;
    const v = leadNode(st, me, depth, alpha, beta, W);
    st.leader = keep;
    return v;
  }
  const cards = reps(st.h[L], st.played);
  const max = L === me;
  let best = max ? -INF : INF;
  // High cards first: they are the likeliest to decide a trick.
  for (let i = cards.length - 1; i >= 0; i--) {
    const c = cards[i];
    for (let j = 0; j < tg.length; j++) {
      const v = followNode(st, me, tg[j], c, depth, alpha, beta, W);
      st.leader = L;
      if (max) { if (v > best) best = v; if (best > alpha) alpha = best; } else { if (v < best) best = v; if (best < beta) beta = best; }
      if (alpha >= beta) return best;
    }
  }
  return best;
}

function followNode(st, me, prov, leadCard, depth, alpha, beta, W) {
  nodes++;
  const L = st.leader, F = 1 - L;
  const hF = st.h[F], inSuit = hF & E.SUIT_MASK[E.suitOf(leadCard)];
  const playedNow = st.played | (1 << leadCard);
  const cards = reps(hF, playedNow, inSuit || hF);
  const max = F === me;
  let best = max ? -INF : INF;
  const before = st.owner[prov], hL = st.h[L], played = st.played, fought = st.fought;
  st.h[L] = hL & ~(1 << leadCard);
  if (E.RULES.settle) st.fought = fought | (1 << prov);
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const fw = E.followerWins(prov, leadCard, c);
    const winner = fw ? F : L;
    st.h[F] = hF & ~(1 << c);
    st.played = playedNow | (1 << c);
    if (before !== -1 || winner === L || E.RULES.neutral === 'winner') st.owner[prov] = winner;
    st.leader = winner; st.left--;
    const v = leadNode(st, me, depth - 1, alpha, beta, W);
    st.left++; st.owner[prov] = before;
    if (max) { if (v > best) best = v; if (best > alpha) alpha = best; } else { if (v < best) best = v; if (best < beta) beta = best; }
    if (alpha >= beta) break;
  }
  st.h[L] = hL; st.h[F] = hF; st.played = played; st.leader = L; st.fought = fought;
  return best;
}

function combos(pool, k, limit) {
  const out = [], n = pool.length;
  const rec = (i, left, mask) => {
    if (out.length > limit) return;
    if (left === 0) { out.push(mask); return; }
    if (n - i < left) return;
    rec(i + 1, left - 1, mask | (1 << pool[i]));
    rec(i + 1, left, mask);
  };
  rec(0, k, 0);
  return out;
}
function nCk(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return Math.round(r); }

// Hands the hidden player could hold, given what `me` has seen: the unseen cards, minus the
// suits they have shown out of, and (when the whole hand has been watched) only hands that
// make the original deal a fair one.
export function possibleHands(view, me, { useVoids = true, limit = 5000 } = {}) {
  const k = E.hiddenCount(view, me), opp = 1 - me;
  let pool = E.unseen(view, me);
  if (useVoids) for (let su = 0; su < E.NSUITS; su++) if (view.voids[opp] & (1 << su)) pool &= ~E.SUIT_MASK[su];
  let cards = E.cardsOf(pool);
  if (cards.length < k) cards = E.cardsOf(E.unseen(view, me));
  const mine = view.hand[me] | view.shown[me];
  const known = useVoids && E.popcount(mine) === E.RULES.handSize;
  const fair = (h) => !known || E.fairPair(mine, h | view.shown[opp]);
  let all = null;
  if (nCk(cards.length, k) <= limit) { const c = combos(cards, k, limit); all = c.filter(fair); if (!all.length) all = c; }
  return { cards, k, all, fair };
}

function sampleWorlds(view, me, n, rng, useVoids) {
  const { cards, k, all, fair } = possibleHands(view, me, { useVoids, limit: 400 });
  if (all && all.length <= n * 2) return all;
  const out = [];
  for (let i = 0; i < n; i++) {
    if (all) { out.push(all[Math.floor(rng() * all.length)]); continue; }
    let mask = 0;
    for (let tries = 0; tries < 60; tries++) {
      const d = cards.slice();
      mask = 0;
      for (let j = 0; j < k; j++) { const r = j + Math.floor(rng() * (d.length - j)); [d[j], d[r]] = [d[r], d[j]]; mask |= 1 << d[j]; }
      if (fair(mask)) break;
    }
    out.push(mask);
  }
  return out;
}

function makeSt(view, me, hidden) {
  const h = [0, 0];
  h[me] = view.hand[me]; h[1 - me] = hidden;
  const left = Math.max(E.popcount(h[0]), E.popcount(h[1]));
  return { owner: view.owner.slice(), h, played: view.played, fought: view.fought, leader: view.leader, left, handNo: view.handNo, hands: view.hands, base: view.score, first: view.first };
}

function scoreMoves(view, me, moves, worlds, depth, W) {
  const sums = new Array(moves.length).fill(0);
  for (const hidden of worlds) {
    const st = makeSt(view, me, hidden);
    for (let i = 0; i < moves.length; i++) {
      const prov = E.mvProv(moves[i]), card = E.mvCard(moves[i]);
      let v;
      if (view.lead) {
        // I am following: play my card, then search on.
        const L = view.leader, before = st.owner[prov], hm = st.h[me], played = st.played, fought = st.fought;
        if (E.RULES.settle) st.fought = fought | (1 << prov);
        const winner = E.followerWins(prov, view.lead.card, card) ? me : L;
        st.h[me] = hm & ~(1 << card); st.played = played | (1 << view.lead.card) | (1 << card);
        if (before !== -1 || winner === L || E.RULES.neutral === 'winner') st.owner[prov] = winner;
        st.leader = winner; st.left--;
        v = leadNode(st, me, depth - 1, -INF, INF, W);
        st.left++; st.owner[prov] = before; st.h[me] = hm; st.played = played; st.leader = L; st.fought = fought;
      } else {
        st.leader = me;
        v = followNode(st, me, prov, card, depth, -INF, INF, W);
      }
      sums[i] += v;
    }
  }
  return sums.map((x) => x / worlds.length);
}

export function chooseMove(view, me, level = 3, rng = Math.random, weights = DEFAULT_WEIGHTS) {
  if (view.deals || view.hand[1 - me] !== 0) throw new Error('chooseMove must be given a view, not the full state');
  const L = typeof level === 'object' ? level : LEVELS[level - 1];
  const W = weights;
  const played = view.played | (view.lead ? 1 << view.lead.card : 0);
  let moves;
  if (view.lead) moves = reps(view.hand[me], played, E.followable(view, me)).map((c) => E.mv(view.lead.prov, c));
  else { moves = []; const cs = reps(view.hand[me], played); for (const q of E.targets(view, me)) for (const c of cs) moves.push(E.mv(q, c)); }
  if (moves.length === 1) return { move: moves[0], scores: [0], moves };
  if (L.blunder && rng() < L.blunder) return { move: moves[Math.floor(rng() * moves.length)], scores: [], moves };

  const left = E.popcount(view.hand[me]);
  const depth = left <= L.exact ? left : Math.min(L.depth, left);
  const worlds = sampleWorlds(view, me, L.samples, rng, L.infer);
  nodes = 0;
  let scores;
  if (L.top && depth > 2 && moves.length > L.top) {
    const quick = scoreMoves(view, me, moves, worlds, 1, W);
    const order = moves.map((_, i) => i).sort((a, b) => quick[b] - quick[a]).slice(0, L.top);
    const deep = scoreMoves(view, me, order.map((i) => moves[i]), worlds, depth, W);
    scores = new Array(moves.length).fill(-INF);
    order.forEach((i, k) => { scores[i] = deep[k]; });
  } else scores = scoreMoves(view, me, moves, worlds, depth, W);

  let best = -Infinity, pick = 0;
  for (let i = 0; i < moves.length; i++) {
    const v = scores[i] + (L.noise ? (rng() + rng() - 1) * L.noise : 0) + rng() * 0.01;
    if (v > best) { best = v; pick = i; }
  }
  return { move: moves[pick], scores, moves, nodes };
}
