// Chess — pure rules engine. No DOM. Standard rules: castling, en passant, promotion,
// check, checkmate, stalemate, and draws by the fifty-move rule, threefold repetition
// and insufficient material.
//
// Board: 0x88. Square = rank * 16 + file, rank 0 is White's home rank. Pieces: 1 pawn,
// 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; White positive, Black negative.
// Moves are integers: from | to << 7 | promotion << 14 | flag << 17.

export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export const WHITE = 1, BLACK = -1;
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const F_EP = 1, F_KS = 2, F_QS = 3, F_DOUBLE = 4;
const LETTER = ' pnbrqk';

export const sq = (file, rank) => rank * 16 + file;
export const fileOf = (s) => s & 7;
export const rankOf = (s) => s >> 4;
export const sqName = (s) => 'abcdefgh'[fileOf(s)] + (rankOf(s) + 1);
export const sqFrom = (name) => sq(name.charCodeAt(0) - 97, +name[1] - 1);
export const mvFrom = (m) => m & 127;
export const mvTo = (m) => (m >> 7) & 127;
export const mvPromo = (m) => (m >> 14) & 7;
export const mvFlag = (m) => m >> 17;
const mk = (from, to, promo = 0, flag = 0) => from | (to << 7) | (promo << 14) | (flag << 17);

const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33];
const KING = [-17, -16, -15, -1, 1, 15, 16, 17];
const DIAG = [-17, -15, 15, 17], ORTH = [-16, -1, 1, 16];

export function fromFen(fen) {
  const [rows, turn, castle, ep, half = '0', full = '1'] = fen.trim().split(/\s+/);
  const b = new Int8Array(128);
  const king = [-1, -1];
  rows.split('/').forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') { f += +ch; continue; }
      const piece = LETTER.indexOf(ch.toLowerCase()) * (ch === ch.toLowerCase() ? -1 : 1);
      const s = sq(f, 7 - i);
      b[s] = piece;
      if (piece === K) king[0] = s; else if (piece === -K) king[1] = s;
      f++;
    }
  });
  let c = 0;
  if (castle.includes('K')) c |= 1; if (castle.includes('Q')) c |= 2;
  if (castle.includes('k')) c |= 4; if (castle.includes('q')) c |= 8;
  return { b, turn: turn === 'b' ? BLACK : WHITE, castle: c, ep: ep === '-' ? -1 : sqFrom(ep), half: +half, full: +full, king, stack: [] };
}

export function toFen(s) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '', gap = 0;
    for (let f = 0; f < 8; f++) {
      const p = s.b[sq(f, r)];
      if (!p) { gap++; continue; }
      if (gap) { row += gap; gap = 0; }
      const ch = LETTER[Math.abs(p)];
      row += p > 0 ? ch.toUpperCase() : ch;
    }
    rows.push(row + (gap || ''));
  }
  const c = (s.castle & 1 ? 'K' : '') + (s.castle & 2 ? 'Q' : '') + (s.castle & 4 ? 'k' : '') + (s.castle & 8 ? 'q' : '');
  return `${rows.join('/')} ${s.turn === WHITE ? 'w' : 'b'} ${c || '-'} ${s.ep < 0 ? '-' : sqName(s.ep)} ${s.half} ${s.full}`;
}

export const cloneState = (s) => ({ ...s, b: s.b.slice(), king: s.king.slice(), stack: [] });

// Is square `t` attacked by the side `by`?
export function attacked(s, t, by) {
  const b = s.b;
  // pawns: a white pawn on t-15 or t-17 attacks t
  const back = by === WHITE ? -16 : 16;
  let x = t + back - 1; if (!(x & 0x88) && b[x] === by * P) return true;
  x = t + back + 1; if (!(x & 0x88) && b[x] === by * P) return true;
  for (let i = 0; i < 8; i++) {
    x = t + KNIGHT[i]; if (!(x & 0x88) && b[x] === by * N) return true;
    x = t + KING[i]; if (!(x & 0x88) && b[x] === by * K) return true;
  }
  for (let i = 0; i < 4; i++) {
    let d = DIAG[i];
    for (x = t + d; !(x & 0x88); x += d) { const p = b[x]; if (p) { if (p === by * B || p === by * Q) return true; break; } }
    d = ORTH[i];
    for (x = t + d; !(x & 0x88); x += d) { const p = b[x]; if (p) { if (p === by * R || p === by * Q) return true; break; } }
  }
  return false;
}
export const inCheck = (s, side = s.turn) => attacked(s, s.king[side === WHITE ? 0 : 1], -side);

// Pseudo-legal moves (may leave the mover's king in check). capturesOnly also includes promotions.
export function genMoves(s, capturesOnly = false) {
  const out = [], b = s.b, us = s.turn;
  for (let from = 0; from < 120; from++) {
    if (from & 0x88) { from += 7; continue; }
    const p = b[from];
    if (!p || (p > 0) !== (us > 0)) continue;
    const kind = p * us;
    if (kind === P) {
      const up = us * 16, last = us === WHITE ? 7 : 0, home = us === WHITE ? 1 : 6;
      let to = from + up;
      if (!b[to]) {
        if (rankOf(to) === last) { out.push(mk(from, to, Q), mk(from, to, N), mk(from, to, R), mk(from, to, B)); }
        else if (!capturesOnly) {
          out.push(mk(from, to));
          if (rankOf(from) === home && !b[to + up]) out.push(mk(from, to + up, 0, F_DOUBLE));
        }
      }
      for (const d of [up - 1, up + 1]) {
        to = from + d;
        if (to & 0x88) continue;
        if (b[to] && (b[to] > 0) !== (us > 0)) {
          if (rankOf(to) === last) out.push(mk(from, to, Q), mk(from, to, N), mk(from, to, R), mk(from, to, B));
          else out.push(mk(from, to));
        } else if (to === s.ep) out.push(mk(from, to, 0, F_EP));
      }
    } else if (kind === N || kind === K) {
      const offs = kind === N ? KNIGHT : KING;
      for (let i = 0; i < 8; i++) {
        const to = from + offs[i];
        if (to & 0x88) continue;
        const t = b[to];
        if (t ? (t > 0) !== (us > 0) : !capturesOnly) out.push(mk(from, to));
      }
      if (kind === K && !capturesOnly) {
        const ks = us === WHITE ? 1 : 4, qs = us === WHITE ? 2 : 8, home = us === WHITE ? 4 : 116;
        if (from === home && (s.castle & (ks | qs)) && !attacked(s, from, -us)) {
          if ((s.castle & ks) && !b[from + 1] && !b[from + 2] && b[from + 3] === us * R && !attacked(s, from + 1, -us)) out.push(mk(from, from + 2, 0, F_KS));
          if ((s.castle & qs) && !b[from - 1] && !b[from - 2] && !b[from - 3] && b[from - 4] === us * R && !attacked(s, from - 1, -us)) out.push(mk(from, from - 2, 0, F_QS));
        }
      }
    } else {
      const dirs = kind === B ? DIAG : kind === R ? ORTH : KING;
      for (let i = 0; i < dirs.length; i++) {
        const d = dirs[i];
        for (let to = from + d; !(to & 0x88); to += d) {
          const t = b[to];
          if (t) { if ((t > 0) !== (us > 0)) out.push(mk(from, to)); break; }
          if (!capturesOnly) out.push(mk(from, to));
        }
      }
    }
  }
  return out;
}

// Castling rights lost when a piece leaves or lands on a corner or king square.
const RIGHTS = new Uint8Array(128).fill(15);
RIGHTS[0] = 15 & ~2; RIGHTS[7] = 15 & ~1; RIGHTS[4] = 15 & ~3;
RIGHTS[112] = 15 & ~8; RIGHTS[119] = 15 & ~4; RIGHTS[116] = 15 & ~12;

export function make(s, m) {
  const b = s.b, from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >> 17, us = s.turn;
  const piece = b[from];
  let cap = b[to];
  s.stack.push(m, cap, s.castle, s.ep, s.half);
  b[from] = 0;
  b[to] = promo ? us * promo : piece;
  if (flag === F_EP) { cap = b[to - us * 16]; b[to - us * 16] = 0; }
  else if (flag === F_KS) { b[to + 1] = 0; b[to - 1] = us * R; }
  else if (flag === F_QS) { b[to - 2] = 0; b[to + 1] = us * R; }
  if (piece === us * K) s.king[us === WHITE ? 0 : 1] = to;
  s.castle &= RIGHTS[from] & RIGHTS[to];
  s.ep = flag === F_DOUBLE ? from + us * 16 : -1;
  s.half = cap || piece === us * P ? 0 : s.half + 1;
  if (us === BLACK) s.full++;
  s.turn = -us;
}

export function unmake(s) {
  const st = s.stack, b = s.b;
  s.half = st.pop(); s.ep = st.pop(); s.castle = st.pop();
  const cap = st.pop(), m = st.pop();
  const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >> 17;
  const us = -s.turn;
  s.turn = us;
  if (us === BLACK) s.full--;
  const piece = promo ? us * P : b[to];
  b[from] = piece;
  b[to] = cap;
  if (flag === F_EP) b[to - us * 16] = -us * P;
  else if (flag === F_KS) { b[to - 1] = 0; b[to + 1] = us * R; }
  else if (flag === F_QS) { b[to + 1] = 0; b[to - 2] = us * R; }
  if (piece === us * K) s.king[us === WHITE ? 0 : 1] = from;
}

export function legalMoves(s) {
  const out = [], us = s.turn;
  for (const m of genMoves(s)) {
    make(s, m);
    if (!attacked(s, s.king[us === WHITE ? 0 : 1], s.turn)) out.push(m);
    unmake(s);
  }
  return out;
}
export const isCapture = (s, m) => s.b[mvTo(m)] !== 0 || mvFlag(m) === F_EP;

export function perft(s, depth) {
  if (depth === 0) return 1;
  let n = 0;
  const us = s.turn;
  for (const m of genMoves(s)) {
    make(s, m);
    if (!attacked(s, s.king[us === WHITE ? 0 : 1], s.turn)) n += depth === 1 ? 1 : perft(s, depth - 1);
    unmake(s);
  }
  return n;
}

// Identifies a position for the repetition rule: pieces, side to move, castling rights,
// and the en-passant square only when a capture there is actually possible.
export function posKey(s) {
  let ep = -1;
  if (s.ep >= 0) {
    const back = s.turn === WHITE ? -16 : 16;
    for (const d of [-1, 1]) { const x = s.ep + back + d; if (!(x & 0x88) && s.b[x] === s.turn * P) ep = s.ep; }
  }
  let k = '';
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) k += String.fromCharCode(77 + s.b[sq(f, r)]);
  return `${k}${s.turn}${s.castle}${ep}`;
}

function insufficient(s) {
  let minors = 0, bishops = [];
  for (let x = 0; x < 120; x++) {
    if (x & 0x88) { x += 7; continue; }
    const p = Math.abs(s.b[x]);
    if (p === P || p === R || p === Q) return false;
    if (p === N) minors++;
    if (p === B) { minors++; bishops.push((fileOf(x) + rankOf(x)) & 1); }
  }
  if (minors <= 1) return true;
  // only bishops, all on one colour
  return bishops.length === minors && bishops.every((c) => c === bishops[0]);
}

// null while the game goes on, else { result, winner } with winner WHITE, BLACK or 0.
// `keys` is the list of posKey values of every position so far, the current one included.
export function outcome(s, keys = null) {
  if (legalMoves(s).length === 0) return inCheck(s) ? { result: 'checkmate', winner: -s.turn } : { result: 'stalemate', winner: 0 };
  if (insufficient(s)) return { result: 'material', winner: 0 };
  if (s.half >= 100) return { result: 'fifty', winner: 0 };
  if (keys) {
    const cur = keys[keys.length - 1];
    let n = 0;
    for (const k of keys) if (k === cur) n++;
    if (n >= 3) return { result: 'repetition', winner: 0 };
  }
  return null;
}

// Standard algebraic notation for a legal move in position s.
export function san(s, m) {
  const from = mvFrom(m), to = mvTo(m), flag = mvFlag(m), promo = mvPromo(m);
  const kind = Math.abs(s.b[from]);
  let text;
  if (flag === F_KS) text = 'O-O';
  else if (flag === F_QS) text = 'O-O-O';
  else {
    const cap = isCapture(s, m);
    if (kind === P) text = (cap ? 'abcdefgh'[fileOf(from)] + 'x' : '') + sqName(to) + (promo ? '=' + LETTER[promo].toUpperCase() : '');
    else {
      const others = legalMoves(s).filter((o) => o !== m && mvTo(o) === to && Math.abs(s.b[mvFrom(o)]) === kind);
      let dis = '';
      if (others.length) {
        if (!others.some((o) => fileOf(mvFrom(o)) === fileOf(from))) dis = 'abcdefgh'[fileOf(from)];
        else if (!others.some((o) => rankOf(mvFrom(o)) === rankOf(from))) dis = String(rankOf(from) + 1);
        else dis = sqName(from);
      }
      text = LETTER[kind].toUpperCase() + dis + (cap ? 'x' : '') + sqName(to);
    }
  }
  make(s, m);
  if (inCheck(s)) text += legalMoves(s).length === 0 ? '#' : '+';
  unmake(s);
  return text;
}

// Finds the legal move from one square to another (promotion piece defaults to a queen).
export function findMove(s, from, to, promo = 0) {
  return legalMoves(s).find((m) => mvFrom(m) === from && mvTo(m) === to && (mvPromo(m) === promo || (!promo && mvPromo(m) === Q) || !mvPromo(m))) ?? null;
}
export const moveFromSan = (s, text) => legalMoves(s).find((m) => san(s, m).replace(/[+#]/g, '') === text.replace(/[+#]/g, '')) ?? null;

// Pieces each side has lost, and the material balance in pawns (positive = White ahead).
const VALUE = [0, 1, 3, 3, 5, 9, 0];
export function material(s) {
  const count = { [WHITE]: [0, 0, 0, 0, 0, 0, 0], [BLACK]: [0, 0, 0, 0, 0, 0, 0] };
  let balance = 0;
  for (let x = 0; x < 120; x++) {
    if (x & 0x88) { x += 7; continue; }
    const p = s.b[x];
    if (p) { count[p > 0 ? WHITE : BLACK][Math.abs(p)]++; balance += Math.sign(p) * VALUE[Math.abs(p)]; }
  }
  return { count, balance };
}
