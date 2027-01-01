// Chess — computer opponent. Alpha-beta search with iterative deepening, a transposition
// table, quiescence search and a hand-written evaluation. Levels differ in how deep they
// look, how many positions they may examine, and how often they slip. Chess has no hidden
// information, so there is nothing to peek at: strength comes only from search.
import * as E from './engine.js';

const { P, N, B, R, Q, K, WHITE } = E;

export const LEVELS = [
  { id: 1, name: 'Recruit', blurb: 'Looks one move ahead and often slips.', depth: 1, nodes: 5e3, noise: 150, blunder: 0.3, quiesce: false },
  { id: 2, name: 'Scout', blurb: 'Sees simple captures through, but slips a lot.', depth: 1, nodes: 2e4, noise: 110, blunder: 0.24, quiesce: true },
  { id: 3, name: 'Sergeant', blurb: 'Sees simple captures through and slips less.', depth: 1, nodes: 2e4, noise: 50, blunder: 0.09, quiesce: true },
  { id: 4, name: 'Captain', blurb: 'Looks two moves ahead, with the odd lapse.', depth: 2, nodes: 4e4, noise: 30, blunder: 0.03, quiesce: true },
  { id: 5, name: 'Major', blurb: 'Looks two or three moves ahead and does not slip.', depth: 3, lapse: 0.5, nodes: 8e4, noise: 15, blunder: 0, quiesce: true },
  { id: 6, name: 'Colonel', blurb: 'Looks five moves ahead.', depth: 5, nodes: 1.5e5, noise: 0, blunder: 0, quiesce: true },
  { id: 7, name: 'Marshal', blurb: 'Searches as deep as it can in about a second.', depth: 20, nodes: 1.2e6, noise: 0, blunder: 0, quiesce: true },
];

// ---------- evaluation ----------
const VAL = [0, 100, 320, 330, 500, 900, 0];
const T = (rows) => Int16Array.from(rows);
// Piece-square tables, written from White's side with the eighth rank first.
const PST = [null,
  T([0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0]),
  T([-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50]),
  T([-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20]),
  T([0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0]),
  T([-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20]),
  T([-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]),
];
const KING_END = T([-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]);
const PASSED = [0, 5, 10, 20, 40, 70, 120, 0];
const PHASE = [0, 0, 1, 1, 2, 4, 0];

const wMin = new Int8Array(10), wMax = new Int8Array(10), bMin = new Int8Array(10), bMax = new Int8Array(10);

// Score in hundredths of a pawn, from the point of view of the side to move.
export function evaluate(s) {
  const b = s.b;
  let mat = 0, pst = 0, phase = 0, wB = 0, bB = 0, wMat = 0, bMat = 0;
  wMin.fill(8); wMax.fill(-1); bMin.fill(8); bMax.fill(-1);
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = b[r * 16 + f];
      if (!p) continue;
      if (p > 0) {
        if (p === K) continue;
        wMat += VAL[p]; pst += PST[p][(7 - r) * 8 + f]; phase += PHASE[p];
        if (p === B) wB++;
        else if (p === P) { if (r < wMin[f + 1]) wMin[f + 1] = r; if (r > wMax[f + 1]) wMax[f + 1] = r; }
      } else {
        const k = -p;
        if (k === K) continue;
        bMat += VAL[k]; pst -= PST[k][r * 8 + f]; phase += PHASE[k];
        if (k === B) bB++;
        else if (k === P) { if (r < bMin[f + 1]) bMin[f + 1] = r; if (r > bMax[f + 1]) bMax[f + 1] = r; }
      }
    }
  }
  mat = wMat - bMat;
  if (wB >= 2) mat += 30;
  if (bB >= 2) mat -= 30;
  // pawns: passed and doubled
  let pawns = 0;
  for (let f = 1; f <= 8; f++) {
    if (wMax[f] >= 0) {
      const r = wMax[f];
      if (bMax[f - 1] <= r && bMax[f] <= r && bMax[f + 1] <= r) pawns += PASSED[r];
      if (wMin[f] !== r) pawns -= 12;
      if (wMax[f - 1] < 0 && wMax[f + 1] < 0) pawns -= 10;
    }
    if (bMax[f] >= 0) {
      const r = bMin[f];
      if (wMin[f - 1] >= r && wMin[f] >= r && wMin[f + 1] >= r) pawns -= PASSED[7 - r];
      if (bMax[f] !== r) pawns += 12;
      if (bMax[f - 1] < 0 && bMax[f + 1] < 0) pawns += 10;
    }
  }
  // kings: sheltered in the middlegame, active in the endgame
  if (phase > 24) phase = 24;
  const wk = s.king[0], bk = s.king[1];
  const wi = (7 - (wk >> 4)) * 8 + (wk & 7), bi = (bk >> 4) * 8 + (bk & 7);
  const mid = PST[K][wi] - PST[K][bi], end = KING_END[wi] - KING_END[bi];
  let score = mat + pst + pawns + ((mid * phase + end * (24 - phase)) / 24 | 0);
  // with a winning material edge and few pieces left, drive the bare king to the edge
  if (phase <= 8 && (mat >= 400 || mat <= -400)) {
    const lose = mat > 0 ? bk : wk;
    const lf = lose & 7, lr = lose >> 4;
    const edge = Math.max(lf > 3 ? lf - 4 : 3 - lf, lr > 3 ? lr - 4 : 3 - lr);
    const near = 14 - (Math.abs((wk & 7) - (bk & 7)) + Math.abs((wk >> 4) - (bk >> 4)));
    score += (mat > 0 ? 1 : -1) * (edge * 20 + near * 6);
  }
  return s.turn === WHITE ? score : -score;
}

// ---------- position hashing ----------
const ZL = new Int32Array(13 * 128), ZH = new Int32Array(13 * 128);
const ZC = new Int32Array(32), ZE = new Int32Array(16);
let SIDE_L = 0, SIDE_H = 0;
{
  let a = 0x9e3779b9;
  const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; };
  for (let i = 0; i < ZL.length; i++) { ZL[i] = rnd(); ZH[i] = rnd(); }
  for (let i = 0; i < 32; i++) ZC[i] = rnd();
  for (let i = 0; i < 16; i++) ZE[i] = rnd();
  SIDE_L = rnd(); SIDE_H = rnd();
}
let HL = 0, HH = 0;
function setHash(s) {
  HL = 0; HH = 0;
  for (let x = 0; x < 120; x++) {
    if (x & 0x88) { x += 7; continue; }
    const p = s.b[x];
    if (p) { HL ^= ZL[(p + 6) * 128 + x]; HH ^= ZH[(p + 6) * 128 + x]; }
  }
  HL ^= ZC[s.castle]; HH ^= ZC[16 + s.castle];
  if (s.ep >= 0) { HL ^= ZE[s.ep & 7]; HH ^= ZE[8 + (s.ep & 7)]; }
  if (s.turn !== WHITE) { HL ^= SIDE_L; HH ^= SIDE_H; }
}
export function hashOf(s) { setHash(s); return [HL, HH]; }

function doMove(s, m) {
  const b = s.b, from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >> 17, us = s.turn;
  const piece = b[from], cap = b[to];
  let i = (piece + 6) * 128 + from; HL ^= ZL[i]; HH ^= ZH[i];
  if (cap) { i = (cap + 6) * 128 + to; HL ^= ZL[i]; HH ^= ZH[i]; }
  i = ((promo ? us * promo : piece) + 6) * 128 + to; HL ^= ZL[i]; HH ^= ZH[i];
  if (flag === 1) { i = (-us * P + 6) * 128 + to - us * 16; HL ^= ZL[i]; HH ^= ZH[i]; }
  else if (flag === 2) { i = (us * R + 6) * 128 + to + 1; HL ^= ZL[i] ^ ZL[i - 2]; HH ^= ZH[i] ^ ZH[i - 2]; }
  else if (flag === 3) { i = (us * R + 6) * 128 + to - 2; HL ^= ZL[i] ^ ZL[i + 3]; HH ^= ZH[i] ^ ZH[i + 3]; }
  HL ^= ZC[s.castle]; HH ^= ZC[16 + s.castle];
  if (s.ep >= 0) { HL ^= ZE[s.ep & 7]; HH ^= ZE[8 + (s.ep & 7)]; }
  E.make(s, m);
  HL ^= ZC[s.castle] ^ SIDE_L; HH ^= ZC[16 + s.castle] ^ SIDE_H;
  if (s.ep >= 0) { HL ^= ZE[s.ep & 7]; HH ^= ZE[8 + (s.ep & 7)]; }
}

// ---------- search ----------
export const MATE = 30000;
const INF = 32000;
const TT_SIZE = 1 << 18, TT_MASK = TT_SIZE - 1;
const ttKey = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttScore = new Int16Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE), ttFlag = new Int8Array(TT_SIZE); // 1 exact, 2 lower bound, 3 upper bound
const killers = new Int32Array(128 * 2);
const history = new Int32Array(13 * 128);
const repL = new Int32Array(1200), repH = new Int32Array(1200);
let repN = 0, nodes = 0, budget = 0, aborted = false, useQ = true;

function repeated(s) {
  const stop = Math.max(0, repN - 1 - s.half);
  for (let i = repN - 3; i >= stop; i -= 2) if (repL[i] === HL && repH[i] === HH) return true;
  return false;
}

function scoreMoves(s, moves, ttm, ply) {
  const n = moves.length, sc = new Int32Array(n), b = s.b;
  for (let i = 0; i < n; i++) {
    const m = moves[i];
    if (m === ttm) { sc[i] = 1e9; continue; }
    const to = (m >> 7) & 127, cap = b[to], piece = b[m & 127];
    const promo = (m >> 14) & 7;
    if (cap || (m >> 17) === 1) sc[i] = 1e6 + VAL[cap < 0 ? -cap : cap || 1] * 16 - VAL[piece < 0 ? -piece : piece];
    else if (promo) sc[i] = 9e5 + promo;
    else if (m === killers[ply * 2]) sc[i] = 8e5;
    else if (m === killers[ply * 2 + 1]) sc[i] = 7e5;
    else sc[i] = history[(piece + 6) * 128 + to];
  }
  return sc;
}
function pick(moves, sc, i) {
  let best = i;
  for (let j = i + 1; j < moves.length; j++) if (sc[j] > sc[best]) best = j;
  if (best !== i) { const m = moves[i]; moves[i] = moves[best]; moves[best] = m; const t = sc[i]; sc[i] = sc[best]; sc[best] = t; }
  return moves[i];
}

function quiesce(s, alpha, beta, ply) {
  nodes++;
  const stand = evaluate(s);
  if (stand >= beta || ply > 90) return stand;
  if (stand > alpha) alpha = stand;
  const moves = E.genMoves(s, true), sc = scoreMoves(s, moves, 0, ply), us = s.turn;
  for (let i = 0; i < moves.length; i++) {
    const m = pick(moves, sc, i);
    E.make(s, m);
    if (E.attacked(s, s.king[us === WHITE ? 0 : 1], s.turn)) { E.unmake(s); continue; }
    const v = -quiesce(s, -beta, -alpha, ply + 1);
    E.unmake(s);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

function hasPieces(s, side) {
  for (let x = 0; x < 120; x++) {
    if (x & 0x88) { x += 7; continue; }
    const p = s.b[x] * side;
    if (p > P && p < K) return true;
  }
  return false;
}

function search(s, depth, alpha, beta, ply, canNull) {
  if (ply > 0 && (s.half >= 100 || repeated(s))) return 0;
  const check = E.inCheck(s);
  if (check && ply < 60) depth++;
  if (depth <= 0) return useQ ? quiesce(s, alpha, beta, ply) : evaluate(s);
  if (++nodes > budget) { aborted = true; return 0; }
  const hl = HL, hh = HH, slot = hl & TT_MASK;
  let ttm = 0;
  if (ttFlag[slot] && ttKey[slot] === hh) {
    ttm = ttMove[slot];
    if (ply > 0 && ttDepth[slot] >= depth) {
      let v = ttScore[slot];
      if (v > MATE - 200) v -= ply; else if (v < -MATE + 200) v += ply;
      const f = ttFlag[slot];
      if (f === 1 || (f === 2 && v >= beta) || (f === 3 && v <= alpha)) return v;
    }
  }
  const us = s.turn;
  // null move: if passing still leaves us well ahead, the position is good enough
  if (canNull && !check && depth >= 3 && ply > 0 && beta < MATE - 200 && hasPieces(s, us) && evaluate(s) >= beta) {
    const ep = s.ep;
    s.turn = -us; s.ep = -1;
    HL ^= SIDE_L; HH ^= SIDE_H;
    if (ep >= 0) { HL ^= ZE[ep & 7]; HH ^= ZE[8 + (ep & 7)]; }
    repL[repN] = HL; repH[repN++] = HH;
    const v = -search(s, depth - 3, -beta, -beta + 1, ply + 1, false);
    repN--; s.turn = us; s.ep = ep; HL = hl; HH = hh;
    if (aborted) return 0;
    if (v >= beta) return beta;
  }
  const moves = E.genMoves(s), sc = scoreMoves(s, moves, ttm, ply);
  const kingIdx = us === WHITE ? 0 : 1, alpha0 = alpha;
  let best = -INF, bestMove = 0, legal = 0;
  for (let i = 0; i < moves.length; i++) {
    const m = pick(moves, sc, i);
    const quiet = sc[i] < 9e5;
    doMove(s, m);
    if (E.attacked(s, s.king[kingIdx], s.turn)) { E.unmake(s); HL = hl; HH = hh; continue; }
    legal++;
    repL[repN] = HL; repH[repN++] = HH;
    let v;
    if (legal === 1) v = -search(s, depth - 1, -beta, -alpha, ply + 1, true);
    else {
      // late quiet moves are searched one ply shallower first
      const red = quiet && !check && depth >= 3 && legal > 4 ? 1 : 0;
      v = -search(s, depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
      if (v > alpha && (red || v < beta)) v = -search(s, depth - 1, -beta, -alpha, ply + 1, true);
    }
    repN--; E.unmake(s); HL = hl; HH = hh;
    if (aborted) return 0;
    if (v > best) {
      best = v; bestMove = m;
      if (v > alpha) {
        alpha = v;
        if (v >= beta) {
          if (quiet) {
            if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
            history[(s.b[m & 127] + 6) * 128 + ((m >> 7) & 127)] += depth * depth;
          }
          break;
        }
      }
    }
  }
  if (!legal) return check ? -MATE + ply : 0;
  let store = best;
  if (store > MATE - 200) store += ply; else if (store < -MATE + 200) store -= ply;
  ttKey[slot] = hh; ttMove[slot] = bestMove; ttScore[slot] = store; ttDepth[slot] = depth;
  ttFlag[slot] = best <= alpha0 ? 3 : best >= beta ? 2 : 1;
  return best;
}

function reset(s, prior, level) {
  ttFlag.fill(0); killers.fill(0); history.fill(0);
  repN = 0;
  for (const [l, h] of prior.slice(-200)) { repL[repN] = l; repH[repN++] = h; }
  setHash(s);
  repL[repN] = HL; repH[repN++] = HH;
  nodes = 0; aborted = false; budget = level.nodes; useQ = level.quiesce;
}

// Picks a move for the side to move. `prior` holds hashOf() of the earlier positions of the
// game, so that the search can see repetitions coming. The state is left unchanged.
export function chooseMove(s, level, rng = Math.random, prior = []) {
  const L = typeof level === 'number' ? LEVELS[level - 1] : level;
  const legal = E.legalMoves(s);
  if (!legal.length) return { move: null, score: 0, depth: 0, nodes: 0 };
  if (legal.length === 1) return { move: legal[0], score: 0, depth: 0, nodes: 0 };
  if (L.blunder && rng() < L.blunder) return { move: legal[Math.floor(rng() * legal.length)], score: 0, depth: 0, nodes: 0, slip: true };
  reset(s, prior, L);
  const root = [HL, HH];
  // Weak levels, and every level for the first few moves of a game, score each move
  // separately and add some noise, so that games differ.
  const opening = s.full <= 4;
  const noise = L.noise || (opening ? 18 : 0);
  if (noise) {
    // a lapse: this move is searched one move less deeply
    const depth = Math.min(L.depth - (L.lapse && rng() < L.lapse ? 1 : 0), opening ? 3 : 9);
    budget = Infinity;
    let best = null, bestV = -Infinity, bestTrue = 0;
    for (const m of legal) {
      doMove(s, m);
      repL[repN] = HL; repH[repN++] = HH;
      const v = -search(s, depth - 1, -INF, INF, 1, true);
      repN--; E.unmake(s); HL = root[0]; HH = root[1];
      const mate = v > MATE - 200 || v < -MATE + 200;
      const noisy = v + (mate && !L.blunder ? 0 : (rng() + rng() - 1) * noise);
      if (noisy > bestV) { bestV = noisy; best = m; bestTrue = v; }
    }
    return { move: best, score: bestTrue, depth, nodes };
  }
  let order = legal.slice(), best = order[0], bestScore = 0, done = 0;
  for (let depth = 1; depth <= L.depth; depth++) {
    let alpha = -INF, iterBest = null;
    const scores = new Map();
    for (const m of order) {
      doMove(s, m);
      repL[repN] = HL; repH[repN++] = HH;
      let v;
      if (iterBest === null) v = -search(s, depth - 1, -INF, -alpha, 1, true);
      else {
        v = -search(s, depth - 1, -alpha - 1, -alpha, 1, true);
        if (!aborted && v > alpha) v = -search(s, depth - 1, -INF, -alpha, 1, true);
      }
      repN--; E.unmake(s); HL = root[0]; HH = root[1];
      if (aborted) break;
      scores.set(m, v);
      if (v > alpha) { alpha = v; iterBest = m; }
    }
    if (iterBest !== null) { best = iterBest; bestScore = alpha; }
    if (aborted) break;
    done = depth;
    order.sort((a, b) => (b === best) - (a === best) || scores.get(b) - scores.get(a));
    if (alpha > MATE - 200 || alpha < -MATE + 200) break; // forced mate found
  }
  return { move: best, score: bestScore, depth: done, nodes };
}
