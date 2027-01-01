// Tenace — exact end-of-hand solver for puzzles.
//
// South (player 0) is the solver. North's hand may be known exactly (one "world") or only
// as a set of hands that fit everything South has seen. South's result is the margin
// (South's supplied provinces minus North's) when the hand ends, and a line only counts
// if it is guaranteed: against every possible hand and every reply. North's plays are
// seen as they happen, so the set of possible hands shrinks with each one.
import * as E from './engine.js';
import { reps } from './ai.js';

const INF = 99;
export class BudgetExceeded extends Error {}
let budget = 0;

const margin = (owner) => E.popcount(E.suppliedMask(owner, 0)) - E.popcount(E.suppliedMask(owner, 1));

// pos: { owner, fought, hS, played (table card included), leader, lead: {prov, card} | null, worlds: [mask] }
function resolve(pos, prov, leadCard, followCard, leader, hS, worlds) {
  const follower = 1 - leader;
  const winner = E.followerWins(prov, leadCard, followCard) ? follower : leader;
  const owner = pos.owner.slice();
  if (owner[prov] !== -1 || winner === leader || E.RULES.neutral === 'winner') owner[prov] = winner;
  return { owner, fought: pos.fought | (1 << prov), hS, played: pos.played | (1 << leadCard) | (1 << followCard), leader: winner, lead: null, worlds };
}

// North's possible replies to a lead of `ledSuit`, with the worlds each one leaves.
function northReplies(worlds, ledSuit) {
  const sm = E.SUIT_MASK[ledSuit];
  let union = 0;
  for (const w of worlds) union |= (w & sm) || w;
  return E.cardsOf(union).map((x) => {
    const bit = 1 << x, inSuit = E.suitOf(x) === ledSuit;
    return { x, worlds: worlds.filter((w) => (w & bit) && (inSuit || !(w & sm))).map((w) => w & ~bit) };
  });
}

function solve(pos, alpha, beta) {
  if (--budget < 0) throw new BudgetExceeded();
  if (pos.lead) { // South follows North's lead
    const { prov, card } = pos.lead;
    const inSuit = pos.hS & E.SUIT_MASK[E.suitOf(card)];
    let best = -INF;
    for (const c of reps(pos.hS, pos.played, inSuit || pos.hS)) {
      const v = solve(resolve(pos, prov, card, c, 1, pos.hS & ~(1 << c), pos.worlds), Math.max(alpha, best), beta);
      if (v > best) best = v;
      if (best >= beta) break;
    }
    return best;
  }
  if (pos.hS === 0) return margin(pos.owner);
  let L = pos.leader, tg = E.targets(pos, L);
  if (!tg.length) { L = 1 - L; tg = E.targets(pos, L); if (!tg.length) return margin(pos.owner); }
  if (L === 0) {
    let best = -INF;
    const cards = reps(pos.hS, pos.played);
    for (let i = cards.length - 1; i >= 0; i--) {
      const c = cards[i], hS = pos.hS & ~(1 << c);
      for (const q of tg) {
        let v = INF;
        for (const r of northReplies(pos.worlds, E.suitOf(c))) {
          const w = solve(resolve(pos, q, c, r.x, 0, hS, r.worlds), Math.max(alpha, best), Math.min(beta, v));
          if (w < v) v = w;
          if (v <= Math.max(alpha, best)) break;
        }
        if (v > best) best = v;
        if (best >= beta) return best;
      }
    }
    return best;
  }
  let best = INF, union = 0;
  for (const w of pos.worlds) union |= w;
  for (const x of E.cardsOf(union)) {
    const bit = 1 << x;
    const worlds = pos.worlds.filter((w) => w & bit).map((w) => w & ~bit);
    for (const q of tg) {
      const v = solve({ ...pos, leader: 1, lead: { prov: q, card: x }, played: pos.played | bit, worlds }, alpha, Math.min(beta, best));
      if (v < best) best = v;
      if (best <= alpha) return best;
    }
  }
  return best;
}

// ----- nodes: an engine state (for display and events) plus the set of possible North hands -----
// node.s.hand[1] always holds one of the possible hands; it is only shown when there is exactly one.
export function makeNode(state, worlds) {
  const s = E.cloneState(state);
  s.deals = null;
  s.hand[1] = worlds[0];
  return { s, worlds: worlds.slice() };
}
const posOf = (node) => ({
  owner: node.s.owner.slice(), fought: node.s.fought, hS: node.s.hand[0],
  played: node.s.played | (node.s.lead ? 1 << node.s.lead.card : 0),
  leader: node.s.leader, lead: node.s.lead ? { ...node.s.lead } : null, worlds: node.worlds,
});
const ended = (s) => s.over || s.winner !== E.NONE;
const finalMargin = (s) => E.supplied(s, 0) - E.supplied(s, 1);

// The lowest card of the run of touching cards that `c` belongs to: two cards with the
// same representative are the same play.
export function repOf(hand, played, c) {
  const su = E.suitOf(c);
  let rep = c;
  for (let r = E.rankOf(c) - 2; r >= 0; r--) {
    const bit = 1 << (su * E.NRANKS + r);
    if (hand & bit) rep = su * E.NRANKS + r; else if (!(played & bit)) break;
  }
  return rep;
}
export function classOf(node, m) {
  const s = node.s, played = s.played | (s.lead ? 1 << s.lead.card : 0);
  return E.mv(E.mvProv(m), repOf(s.hand[0], played, E.mvCard(m)));
}

// The guaranteed margin after South plays m (South to move in node).
export function valueAfter(node, m, limit = 3e6) {
  budget = limit;
  const pos = posOf(node), prov = E.mvProv(m), c = E.mvCard(m);
  if (pos.lead) return solve(resolve(pos, prov, pos.lead.card, c, 1, pos.hS & ~(1 << c), pos.worlds), -INF, INF);
  let v = INF;
  for (const r of northReplies(pos.worlds, E.suitOf(c))) v = Math.min(v, solve(resolve(pos, prov, c, r.x, 0, pos.hS & ~(1 << c), r.worlds), -INF, v));
  return v;
}
export function valueOf(node, limit = 3e6) { budget = limit; return solve(posOf(node), -INF, INF); }

// Every distinct play South has, with its guaranteed margin, best first.
export function rootValues(node, limit = 3e6) {
  const seen = new Map();
  for (const m of E.legalMoves(node.s)) {
    const k = classOf(node, m);
    if (!seen.has(k)) seen.set(k, valueAfter(node, k, limit));
  }
  return [...seen].map(([move, value]) => ({ move, value })).sort((a, b) => b.value - a.value);
}
export function winningMoves(goal, node) {
  return rootValues(node).filter((r) => r.value >= goal.k).map((r) => r.move);
}

function statusOf(goal, s) {
  if (!ended(s)) return 'open';
  return finalMargin(s) >= goal.k ? 'won' : 'lost';
}

// South plays m. If that completes a trick the hand may end.
export function playSouth(goal, node, m) {
  const s = E.cloneState(node.s);
  const ev = E.applyMove(s, m);
  const next = { s, worlds: node.worlds };
  const status = statusOf(goal, s);
  let stillWinning = status === 'won';
  if (status === 'open') {
    try { stillWinning = (s.turn === 1 ? northBest(next).value : valueOf(next)) >= goal.k; } catch (e) { if (!(e instanceof BudgetExceeded)) throw e; stillWinning = false; }
  }
  return { node: next, ev, status, stillWinning };
}

// North's most awkward play from here: the one (over every hand North might hold) that
// leaves South the smallest guaranteed margin.
function northBest(node) {
  const pos = posOf(node), s = node.s;
  let best = null;
  const consider = (move, worlds, value) => { if (!best || value < best.value) best = { move, worlds, value }; };
  budget = 3e6;
  if (s.lead) {
    for (const r of northReplies(pos.worlds, E.suitOf(s.lead.card))) {
      consider(E.mv(s.lead.prov, r.x), r.worlds, solve(resolve(pos, s.lead.prov, s.lead.card, r.x, 0, pos.hS, r.worlds), -INF, INF));
    }
  } else {
    let union = 0;
    for (const w of pos.worlds) union |= w;
    for (const x of E.cardsOf(union)) {
      const bit = 1 << x, worlds = pos.worlds.filter((w) => w & bit).map((w) => w & ~bit);
      for (const q of E.targets(s, 1)) consider(E.mv(q, x), worlds, solve({ ...pos, leader: 1, lead: { prov: q, card: x }, played: pos.played | bit, worlds }, -INF, INF));
    }
  }
  return best;
}

export function playNorth(goal, node) {
  const b = northBest(node);
  const s = E.cloneState(node.s);
  s.hand[1] = b.worlds[0] | (1 << E.mvCard(b.move));
  const ev = E.applyMove(s, b.move);
  s.hand[1] = b.worlds[0];
  const next = { s, worlds: b.worlds };
  return { node: next, ev, move: b.move, status: statusOf(goal, s) };
}
