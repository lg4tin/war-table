// Pretext — exact puzzle solver.
//
// A puzzle is a position with South to move. South knows its own hand; North's
// hand is hidden, so the solver carries every hand North could hold ("worlds").
// A solution must work against every North reply AND in every world. Worlds
// only separate when something public tells them apart: the result of an
// accusation, or North's score at a count.
//
// node = { s, worlds } where s is a state whose hand[1] is a placeholder (0)
// and whose score[1] is North's public score, the same in every world of the node.
import * as E from './engine.js';

export class BudgetExceeded extends Error {}
let budget = 0;
const BUDGET = 4e6;

// goal: { type: 'capture' | 'count' | 'win' | 'accuse', moves: n }
export function makeNode(state) {
  const worlds = E.candidateHands(state, 1, state.hand[0]);
  const s = E.cloneState(state);
  s.hand[1] = 0;
  return { s, worlds };
}

// All the ways a move can turn out, one node per distinguishable result.
export function outcomes(node, m) {
  if (--budget < 0) throw new BudgetExceeded();
  const { s, worlds } = node;
  const p = s.turn;
  if (p === 0 && E.isAccuse(m)) {
    const bit = 1 << E.accuseSite(m);
    const out = [];
    for (const hit of [true, false]) {
      const ws = worlds.filter((w) => !!(w & bit) === hit);
      if (!ws.length) continue;
      const c = E.cloneState(s);
      c.hand[1] = hit ? bit : 0;
      const ev = E.applyMove(c, m);
      c.hand[1] = 0;
      out.push(...splitCount({ s: c, worlds: ws }, ev));
    }
    return out;
  }
  const c = E.cloneState(s);
  const ev = E.applyMove(c, m);
  return splitCount({ s: c, worlds }, ev);
}

// If the move triggered a count, North's score depends on the world.
function splitCount(node, ev) {
  if (!ev.count) return [{ s: node.s, worlds: node.worlds, ev }];
  const groups = new Map();
  for (const w of node.worlds) {
    const d = E.popcount(ev.count.eff[1] & w);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(w);
  }
  const out = [];
  for (const [d, ws] of groups) {
    const c = E.cloneState(node.s);
    c.score[1] += d;
    const entry = { ply: ev.count.ply, eff: ev.count.eff, delta: [ev.count.delta[0], d] };
    c.counts = c.counts.slice(0, -1).concat([entry]);
    E.settle(c);
    out.push({ s: c, worlds: ws, ev: { ...ev, count: entry } });
  }
  return out;
}

function southMoves(goal, node) {
  const all = E.legalMoves(node.s);
  if (goal.type === 'accuse') return all.filter(E.isAccuse);
  if (goal.type === 'capture') return all.filter((m) => !E.isAccuse(m));
  return all;
}

// Result of a South move in one outcome: 'won', 'lost' or 'open'.
function afterSouth(goal, kid) {
  if (goal.type === 'capture') return kid.ev.captured.length > 0 ? 'won' : 'open';
  if (goal.type === 'accuse') return kid.ev.type === 'accuse' && kid.ev.correct ? 'won' : 'lost';
  // A wrong accusation never counts as a solution, even if the count still goes your way.
  if (goal.type === 'count' && kid.ev.type === 'accuse' && !kid.ev.correct) return 'lost';
  return afterAny(goal, kid);
}
function afterNorth(goal, kid) {
  return goal.type === 'win' || goal.type === 'count' ? afterAny(goal, kid) : 'open';
}
// 'count': outscore them at the next count. 'win': win the game.
function afterAny(goal, kid) {
  if (goal.type === 'count') return kid.ev.count ? (kid.ev.count.delta[0] > kid.ev.count.delta[1] ? 'won' : 'lost') : 'open';
  if (kid.s.winner !== E.NONE) return kid.s.winner === 0 ? 'won' : 'lost';
  return 'open';
}

// Goals that may only be decided by North's last reply.
const endsLate = (goal) => goal.type === 'win' || goal.type === 'count';

// Can South, to move with n moves available, force the goal?
export function canForce(goal, node, n) {
  if (n <= 0) return false;
  for (const m of southMoves(goal, node)) if (moveForces(goal, node, m, n)) return true;
  return false;
}

function moveForces(goal, node, m, n) {
  for (const kid of outcomes(node, m)) {
    const st = afterSouth(goal, kid);
    if (st === 'won') continue;
    if (st === 'lost') return false;
    if (n - 1 <= 0 && !endsLate(goal)) return false;
    if (!northCannotStop(goal, kid, n - 1)) return false;
  }
  return true;
}

function northCannotStop(goal, node, n) {
  for (const r of E.legalMoves(node.s)) {
    for (const kid of outcomes(node, r)) {
      const st = afterNorth(goal, kid);
      if (st === 'won') continue;
      if (st === 'lost') return false;
      if (!canForce(goal, kid, n)) return false;
    }
  }
  return true;
}

export function winningMoves(goal, node, n) {
  budget = BUDGET;
  return southMoves(goal, node).filter((m) => moveForces(goal, node, m, n));
}

export function solvable(goal, node, n, limit = BUDGET) {
  budget = limit;
  return canForce(goal, node, n);
}

// ---------- playing a puzzle out against the strictest possible opponent ----------
// South plays m. The referee picks the outcome (world group) worst for South.
export function playSouth(goal, node, m, n) {
  budget = BUDGET;
  const kids = outcomes(node, m);
  let pick = null, stillWinning = true;
  for (const kid of kids) {
    const st = afterSouth(goal, kid);
    let good;
    if (st === 'won') good = true;
    else if (st === 'lost') good = false;
    else if (n - 1 <= 0 && !endsLate(goal)) good = false;
    else { try { good = northCannotStop(goal, kid, n - 1); } catch (e) { if (!(e instanceof BudgetExceeded)) throw e; good = false; } }
    if (!good) { pick = { kid, st }; stillWinning = false; break; }
  }
  if (!pick) {
    // Every outcome is fine for South: show the one that leaves the most doubt.
    const kid = kids.slice().sort((a, b) => b.worlds.length - a.worlds.length)[0];
    pick = { kid, st: afterSouth(goal, kid) };
  }
  return { node: { s: pick.kid.s, worlds: pick.kid.worlds }, ev: pick.kid.ev, status: pick.st, stillWinning };
}

// North replies: a refutation if one exists, otherwise the most stubborn move.
export function playNorth(goal, node, n, score) {
  budget = BUDGET;
  const replies = E.legalMoves(node.s);
  let fallback = null, best = -Infinity;
  for (const r of replies) {
    const kids = outcomes(node, r);
    for (const kid of kids) {
      const st = afterNorth(goal, kid);
      let southOk;
      if (st === 'won') southOk = true;
      else if (st === 'lost') southOk = false;
      else { try { southOk = canForce(goal, kid, n); } catch (e) { if (!(e instanceof BudgetExceeded)) throw e; southOk = false; } }
      if (!southOk) return { node: { s: kid.s, worlds: kid.worlds }, ev: kid.ev, move: r, status: st, refutes: true };
    }
    const v = (E.isAccuse(r) ? -1000 : 0) + (score ? score(kids[0].s) : 0);
    if (v > best) { best = v; fallback = { kid: kids.slice().sort((a, b) => b.worlds.length - a.worlds.length)[0], r }; }
  }
  const st = afterNorth(goal, fallback.kid);
  return { node: { s: fallback.kid.s, worlds: fallback.kid.worlds }, ev: fallback.kid.ev, move: fallback.r, status: st, refutes: false };
}

// ---------- deduction helpers (for grading "accuse" puzzles) ----------
// The smallest number of counts that, on their own, prove a site is North's.
export function countsNeeded(state, site) {
  const bit = 1 << site;
  const all = state.counts;
  const proves = (subset) => {
    const t = E.cloneState(state);
    t.counts = subset;
    const c = E.candidateHands(t, 1, t.hand[0]);
    return c.length > 0 && c.every((w) => w & bit);
  };
  if (proves([])) return 0;
  for (let k = 1; k <= all.length; k++) {
    const idx = [...Array(k).keys()];
    for (;;) {
      if (proves(idx.map((i) => all[i]))) return k;
      let j = k - 1;
      while (j >= 0 && idx[j] === all.length - k + j) j--;
      if (j < 0) break;
      idx[j]++;
      for (let x = j + 1; x < k; x++) idx[x] = idx[x - 1] + 1;
    }
  }
  return all.length + 1;
}
