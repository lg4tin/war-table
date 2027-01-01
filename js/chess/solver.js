// Chess — exhaustive mate solver for the puzzles. "Mate in n" means the side to move can
// force checkmate within n of its own moves whatever the defender replies.
import * as E from './engine.js';

// Attacker to move: can they force mate within n moves?
export function forced(s, n) {
  const us = s.turn, k = us === E.WHITE ? 0 : 1;
  const moves = E.genMoves(s);
  if (n > 1) { // try checks first: they are the likeliest to work
    const checks = [], rest = [];
    for (const m of moves) {
      E.make(s, m);
      if (!E.attacked(s, s.king[k], s.turn)) (E.inCheck(s) ? checks : rest).push(m);
      E.unmake(s);
    }
    for (const m of checks.concat(rest)) {
      E.make(s, m);
      const ok = defenderLoses(s, n - 1);
      E.unmake(s);
      if (ok) return true;
    }
    return false;
  }
  for (const m of moves) {
    E.make(s, m);
    const ok = !E.attacked(s, s.king[k], s.turn) && E.inCheck(s) && E.legalMoves(s).length === 0;
    E.unmake(s);
    if (ok) return true;
  }
  return false;
}

// Defender to move: is every reply followed by a forced mate within n attacker moves?
// n = 0 asks whether the defender is checkmated already.
export function defenderLoses(s, n) {
  const replies = E.legalMoves(s);
  if (replies.length === 0) return E.inCheck(s);
  if (n === 0) return false;
  replies.sort((a, b) => (s.b[E.mvTo(b)] !== 0) - (s.b[E.mvTo(a)] !== 0));
  for (const r of replies) {
    E.make(s, r);
    const ok = forced(s, n);
    E.unmake(s);
    if (!ok) return false;
  }
  return true;
}

// Every move that keeps a forced mate within n moves.
export function winningMoves(s, n) {
  const out = [];
  for (const m of E.legalMoves(s)) {
    E.make(s, m);
    if (defenderLoses(s, n - 1)) out.push(m);
    E.unmake(s);
  }
  return out;
}

// Smallest n up to max with a forced mate, or 0.
export function mateDistance(s, max = 3) {
  for (let n = 1; n <= max; n++) if (forced(s, n)) return n;
  return 0;
}

// The defender's most stubborn reply when mate within n is forced: the one that holds out
// longest, preferring captures among equals. Returns null if there is no legal reply.
export function bestDefence(s, n) {
  let best = null, bestScore = -1;
  for (const r of E.legalMoves(s)) {
    const cap = s.b[E.mvTo(r)] !== 0 ? 1 : 0;
    E.make(s, r);
    let d = n + 1;
    for (let k = 1; k <= n; k++) if (forced(s, k)) { d = k; break; }
    E.unmake(s);
    const score = d * 2 + cap;
    if (score > bestScore) { bestScore = score; best = r; }
  }
  return best;
}

// The main line of a puzzle, in notation: "1. Qh6+ Kxh6 2. Bxf6#".
export function mainLine(fen, n) {
  const s = E.fromFen(fen);
  const parts = [];
  const white = s.turn === E.WHITE;
  for (let left = n, i = 1; left >= 1; left--, i++) {
    const wins = winningMoves(s, left);
    if (!wins.length) break;
    // prefer the quickest mate
    let m = wins[0];
    for (const w of wins) { E.make(s, w); const now = E.legalMoves(s).length === 0; E.unmake(s); if (now) { m = w; break; } }
    parts.push(`${i}.${white ? '' : '..'} ${E.san(s, m)}`);
    E.make(s, m);
    const r = bestDefence(s, left - 1);
    if (r === null) break;
    if (white) parts.push(E.san(s, r)); else parts.push(`${i + 1}. ${E.san(s, r)}`);
    E.make(s, r);
  }
  return parts.join(' ').replace(/(\d+)\. (\S+) \1\.\.\. /g, '$1. $2 ');
}
