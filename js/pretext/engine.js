// Pretext — pure rules engine. No DOM, no randomness except where an rng is passed in.
//
// Board: 7x7 squares, cell = row * 7 + col. Row 0 is North's home row (top of
// the screen), row 6 is South's. Player 0 = South, player 1 = North.
// Pieces are visible to both sides. What is hidden is each player's hand of
// three sites, kept as a 9-bit mask.

export const SIZE = 7;
export const N = SIZE * SIZE;
export const PER_SIDE = 7;
export const NUM_PIECES = PER_SIDE * 2;
export const NONE = -1;
export const DRAW = 2;
export const PASS = -1;
export const ACCUSE = 4096; // move code = ACCUSE + site index

export const RULES = {
  maxPly: 48, // 24 moves each
  countEvery: 6, // a count after every three moves each
  penalty: 3, // points lost for a wrong accusation
  reach: 3, // a piece slides up to this many squares
  margin: 2, // a piece is captured when enemy neighbours exceed friendly ones by this much
  handSize: 3,
  firstReach: 2, // the very first move of the game may slide at most this far
  accusations: 1, // how many accusations each player may make in a game
};

export const rowOf = (c) => (c / SIZE) | 0;
export const colOf = (c) => c % SIZE;
export const cellAt = (row, col) => row * SIZE + col;
export const ownerOf = (id) => (id < PER_SIDE ? 0 : 1);

// Nine sites, symmetric under a half turn, no two next to each other.
export const SITES = [[1, 3], [2, 1], [2, 5], [3, 0], [3, 3], [3, 6], [4, 1], [4, 5], [5, 3]].map(([r, c]) => cellAt(r, c));
export const NUM_SITES = SITES.length;
export const LETTERS = 'ABCDEFGHI';
export const SITE_AT = new Int8Array(N).fill(-1);
SITES.forEach((c, i) => { SITE_AT[c] = i; });
export const ALL_SITES = (1 << NUM_SITES) - 1;

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
export const NEI = [];
for (let c = 0; c < N; c++) {
  const list = [];
  for (const [dr, dc] of DIRS) {
    const r = rowOf(c) + dr, k = colOf(c) + dc;
    if (r >= 0 && r < SIZE && k >= 0 && k < SIZE) list.push(cellAt(r, k));
  }
  NEI.push(Int8Array.from(list));
}
// RAYS[c] = four arrays of cells going outward from c.
export const RAYS = [];
for (let c = 0; c < N; c++) {
  const rays = [];
  for (const [dr, dc] of DIRS) {
    const ray = [];
    let r = rowOf(c) + dr, k = colOf(c) + dc;
    while (r >= 0 && r < SIZE && k >= 0 && k < SIZE) { ray.push(cellAt(r, k)); r += dr; k += dc; }
    rays.push(Int8Array.from(ray));
  }
  RAYS.push(rays);
}

export const popcount = (x) => { let n = 0; while (x) { x &= x - 1; n++; } return n; };
export const maskOf = (sites) => sites.reduce((m, i) => m | (1 << i), 0);
export const sitesOf = (mask) => { const out = []; for (let i = 0; i < NUM_SITES; i++) if (mask & (1 << i)) out.push(i); return out; };
export const lettersOf = (mask) => sitesOf(mask).map((i) => LETTERS[i]).join(', ');

// Every possible hand (all masks with handSize bits).
export const ALL_HANDS = [];
for (let m = 0; m <= ALL_SITES; m++) if (popcount(m) === RULES.handSize) ALL_HANDS.push(m);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deal(rng) {
  const order = [...Array(NUM_SITES).keys()];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return [maskOf(order.slice(0, 3)), maskOf(order.slice(3, 6))];
}

// ---------- state ----------
function blank() {
  return {
    occ: new Int8Array(N).fill(-1), // piece id on each cell
    pos: new Int8Array(NUM_PIECES).fill(-1), // cell of each piece, -1 when captured
    hand: [0, 0], // secret site masks; -1 when hidden in a view
    burned: [0, 0], // burned[p] = sites of player p that were correctly accused
    accused: [0, 0], // accused[p] = sites player p has named
    score: [0, 0],
    turn: 0, ply: 0, first: 0, maxPly: RULES.maxPly,
    winner: NONE, reason: '',
    counts: [], // public log: { ply, eff: [mask, mask], delta: [n, n] }
    quiet: false, // search sets this to skip the log
  };
}

export function newGame({ hands, first = 0, maxPly = RULES.maxPly }) {
  const s = blank();
  for (let i = 0; i < PER_SIDE; i++) {
    place(s, i, cellAt(SIZE - 1, i));
    place(s, PER_SIDE + i, cellAt(0, i));
  }
  s.hand = hands.slice();
  s.turn = first; s.first = first; s.maxPly = maxPly;
  return s;
}

// Build an arbitrary position. pieces: [{ owner, at }].
export function buildPosition({ pieces, hands = [0, 0], burned = [0, 0], accused = [0, 0], score = [0, 0], turn = 0, ply = 0, maxPly = RULES.maxPly, counts = [] }) {
  const s = blank();
  const next = [0, PER_SIDE];
  for (const p of pieces) place(s, next[p.owner]++, p.at);
  s.hand = hands.slice(); s.burned = burned.slice(); s.accused = accused.slice(); s.score = score.slice();
  s.turn = turn; s.first = (turn + ply) % 2; s.ply = ply; s.maxPly = maxPly;
  s.counts = counts.map((c) => ({ ply: c.ply, eff: c.eff.slice(), delta: c.delta.slice() }));
  return s;
}

function place(s, id, c) { s.pos[id] = c; s.occ[c] = id; }

export function cloneState(s) {
  return {
    occ: s.occ.slice(), pos: s.pos.slice(),
    hand: [s.hand[0], s.hand[1]], burned: [s.burned[0], s.burned[1]], accused: [s.accused[0], s.accused[1]],
    score: [s.score[0], s.score[1]],
    turn: s.turn, ply: s.ply, first: s.first, maxPly: s.maxPly, winner: s.winner, reason: s.reason,
    counts: s.counts, // entries are never mutated, and applyMove replaces the array when it appends
    quiet: s.quiet,
  };
}

export function pieceCount(s, p) {
  let n = 0;
  for (let id = p * PER_SIDE; id < (p + 1) * PER_SIDE; id++) if (s.pos[id] >= 0) n++;
  return n;
}

// Sites a player currently stands on.
export function siteMask(s, p) {
  let m = 0;
  for (let i = 0; i < NUM_SITES; i++) { const o = s.occ[SITES[i]]; if (o !== -1 && ownerOf(o) === p) m |= 1 << i; }
  return m;
}

// ---------- moves ----------
export const mv = (from, to) => from * 64 + to;
export const mvFrom = (m) => m >> 6;
export const mvTo = (m) => m & 63;
export const isAccuse = (m) => m >= ACCUSE;
export const accuseSite = (m) => m - ACCUSE;

export function slidesFrom(s, c, out = []) {
  const rays = RAYS[c];
  for (let d = 0; d < 4; d++) {
    const ray = rays[d];
    const lim = Math.min(ray.length, s.ply === 0 ? RULES.firstReach : RULES.reach);
    for (let k = 0; k < lim; k++) {
      if (s.occ[ray[k]] !== -1) break;
      out.push(c * 64 + ray[k]);
    }
  }
  return out;
}

// Sites the player to move may still name.
export function accusable(s, p = s.turn) {
  if (popcount(s.accused[p]) >= RULES.accusations) return 0;
  let m = ALL_SITES & ~s.accused[p] & ~s.burned[0] & ~s.burned[1];
  if (s.hand[p] >= 0) m &= ~s.hand[p];
  return m;
}

export function legalMoves(s, { accusations = true } = {}) {
  const out = [];
  if (s.winner !== NONE) return out;
  const base = s.turn * PER_SIDE;
  for (let id = base; id < base + PER_SIDE; id++) if (s.pos[id] >= 0) slidesFrom(s, s.pos[id], out);
  if (accusations) {
    const acc = accusable(s);
    for (let i = 0; i < NUM_SITES; i++) if (acc & (1 << i)) out.push(ACCUSE + i);
  }
  if (out.length === 0) out.push(PASS);
  return out;
}

export function isLegal(s, m) { return legalMoves(s).includes(m); }

// Would the piece of player p on cell c be captured on the current board?
function outnumbered(s, c, p) {
  let foe = 0, friend = 0;
  const nb = NEI[c];
  for (let k = 0; k < nb.length; k++) {
    const o = s.occ[nb[k]];
    if (o === -1) continue;
    if (ownerOf(o) === p) friend++; else foe++;
  }
  return foe - friend >= RULES.margin;
}

function removeOutnumbered(s, p, out) {
  const base = p * PER_SIDE;
  let found = 0;
  for (let id = base; id < base + PER_SIDE; id++) {
    const c = s.pos[id];
    if (c >= 0 && outnumbered(s, c, p)) found |= 1 << (id - base);
  }
  if (!found) return;
  for (let k = 0; k < PER_SIDE; k++) {
    if (!(found & (1 << k))) continue;
    const id = base + k;
    out.push({ id, at: s.pos[id] });
    s.occ[s.pos[id]] = -1; s.pos[id] = -1;
  }
}

// Apply a move in place. Returns a description of what happened.
export function applyMove(s, m) {
  const p = s.turn;
  const ev = { player: p, type: 'pass', from: -1, to: -1, site: -1, correct: false, captured: [], lost: [], count: null };
  if (m >= ACCUSE) {
    const site = m - ACCUSE;
    ev.type = 'accuse'; ev.site = site;
    s.accused[p] |= 1 << site;
    if (s.hand[1 - p] & (1 << site)) { ev.correct = true; s.burned[1 - p] |= 1 << site; } else s.score[p] -= RULES.penalty;
  } else if (m !== PASS) {
    const from = m >> 6, to = m & 63;
    const id = s.occ[from];
    ev.type = 'move'; ev.from = from; ev.to = to;
    s.occ[from] = -1; s.occ[to] = id; s.pos[id] = to;
    removeOutnumbered(s, 1 - p, ev.captured); // the mover captures first,
    removeOutnumbered(s, p, ev.lost); // then loses anything left outnumbered
  }
  s.ply++;
  s.turn = 1 - p;
  if (s.ply % RULES.countEvery === 0) ev.count = runCount(s);
  checkEnd(s);
  return ev;
}

function runCount(s) {
  const dead = s.burned[0] | s.burned[1];
  const eff = [siteMask(s, 0) & ~dead, siteMask(s, 1) & ~dead];
  const delta = [popcount(eff[0] & s.hand[0]), popcount(eff[1] & s.hand[1])];
  s.score[0] += delta[0]; s.score[1] += delta[1];
  const entry = { ply: s.ply, eff, delta };
  if (!s.quiet) s.counts = s.counts.concat([entry]);
  return entry;
}

function checkEnd(s) {
  const n0 = pieceCount(s, 0), n1 = pieceCount(s, 1);
  if (n0 === 0 || n1 === 0) {
    s.winner = n0 === 0 && n1 === 0 ? DRAW : n0 === 0 ? 1 : 0;
    s.reason = 'elimination';
    return;
  }
  if (s.ply < s.maxPly) return;
  // Level scores: more sites occupied, then more pieces, then the player who moved second.
  const k0 = popcount(siteMask(s, 0)), k1 = popcount(siteMask(s, 1));
  if (s.score[0] !== s.score[1]) { s.winner = s.score[0] > s.score[1] ? 0 : 1; s.reason = 'score'; }
  else if (k0 !== k1) { s.winner = k0 > k1 ? 0 : 1; s.reason = 'sites'; }
  else if (n0 !== n1) { s.winner = n0 > n1 ? 0 : 1; s.reason = 'pieces'; }
  else { s.winner = 1 - s.first; s.reason = 'second'; }
}

// Re-judge the end of the game after a position has been edited (the puzzle
// solver fills in a score that depends on the hidden hand).
export function settle(s) { s.winner = NONE; s.reason = ''; checkEnd(s); return s; }

// The same position seen from the other side: board turned half a circle and
// the two players swapped. Used to turn any position into "South to move".
const flipMask = (m) => { let r = 0; for (let i = 0; i < NUM_SITES; i++) if (m & (1 << i)) r |= 1 << (NUM_SITES - 1 - i); return r; };
export function flipState(s) {
  const f = cloneState(s);
  f.occ = new Int8Array(N).fill(-1); f.pos = new Int8Array(NUM_PIECES).fill(-1);
  for (let id = 0; id < NUM_PIECES; id++) {
    if (s.pos[id] < 0) continue;
    const nid = (id + PER_SIDE) % NUM_PIECES, c = N - 1 - s.pos[id];
    f.pos[nid] = c; f.occ[c] = nid;
  }
  const sw = (a) => [a[1] < 0 ? -1 : flipMask(a[1]), a[0] < 0 ? -1 : flipMask(a[0])];
  f.hand = sw(s.hand); f.burned = sw(s.burned); f.accused = sw(s.accused);
  f.score = [s.score[1], s.score[0]];
  f.turn = 1 - s.turn; f.first = 1 - s.first;
  if (s.winner === 0 || s.winner === 1) f.winner = 1 - s.winner;
  f.counts = s.counts.map((c) => ({ ply: c.ply, eff: [flipMask(c.eff[1]), flipMask(c.eff[0])], delta: [c.delta[1], c.delta[0]] }));
  return f;
}

export const countsLeft = (s) => Math.floor(s.maxPly / RULES.countEvery) - Math.floor(s.ply / RULES.countEvery);
export const pliesToCount = (s) => RULES.countEvery - (s.ply % RULES.countEvery);

// ---------- hidden information ----------
// What player p is allowed to know: everything except the other hand.
export function viewFor(s, p) {
  const v = cloneState(s);
  v.hand[1 - p] = -1;
  return v;
}

// Every hand the `target` player could hold, judged only from public facts
// plus the observer's own hand (`known`, a mask of sites that are not theirs).
// useCounts=false ignores the count log (weak computer levels play that way).
export function candidateHands(s, target, known, useCounts = true) {
  const must = s.burned[target];
  const cannot = known | s.burned[1 - target] | (s.accused[1 - target] & ~s.burned[target]);
  const out = [];
  for (const hnd of ALL_HANDS) {
    if ((hnd & must) !== must || (hnd & cannot) !== 0) continue;
    let ok = true;
    if (useCounts) {
      for (const c of s.counts) if (popcount(hnd & c.eff[target]) !== c.delta[target]) { ok = false; break; }
    }
    if (ok) out.push(hnd);
  }
  return out;
}

// Sites that are in every candidate hand / in none of them.
export function certainty(hands) {
  let all = ALL_SITES, any = 0;
  for (const hnd of hands) { all &= hnd; any |= hnd; }
  return { sure: hands.length ? all : 0, possible: any };
}

// ---------- debugging ----------
export function render(s) {
  const rows = [];
  for (let r = 0; r < SIZE; r++) {
    let line = '';
    for (let c = 0; c < SIZE; c++) {
      const cell = cellAt(r, c), o = s.occ[cell], site = SITE_AT[cell];
      line += (o === -1 ? (site >= 0 ? LETTERS[site].toLowerCase() : '.') : ownerOf(o) === 0 ? 'S' : 'N') + ' ';
    }
    rows.push(line);
  }
  return rows.join('\n') + `\nscore ${s.score[0]}-${s.score[1]} ply ${s.ply} turn ${s.turn}`;
}
