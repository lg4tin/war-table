// Cordon — pure rules engine. No DOM, no randomness except through a passed-in rng.
//
// Board: a hexagon of radius 3 (37 cells), axial coordinates (q, r), drawn flat-top.
// Player 0 ("South") has its depot at the bottom, player 1 ("North") at the top.

export const RADIUS = 3;
export const UNITS_PER_SIDE = 8;
export const NUM_UNITS = 16;

// Tunable rule constants (see RULES.md and the balance notes).
export const RULES = {
  maxPly: 48, // total moves in a game (24 each)
  depotNeedsSupply: true, // only a supplied unit may enter (or attack into) the enemy depot
  depotBonus: 0, // extra defence for a unit standing on its own depot (unused; kept for experiments)
  secondDouble: true, // the second player's first turn is two moves...
  doubleDifferent: true, // ...made by two different units
};

export const NONE = -1;
export const DRAW = 2;

// ---------- geometry ----------
export const CELLS = [];
const INDEX = new Map();
for (let r = -RADIUS; r <= RADIUS; r++) {
  for (let q = -RADIUS; q <= RADIUS; q++) {
    if (Math.abs(q + r) <= RADIUS) {
      INDEX.set(q + ',' + r, CELLS.length);
      CELLS.push({ q, r });
    }
  }
}
export const N = CELLS.length;
export const cellAt = (q, r) => {
  const i = INDEX.get(q + ',' + r);
  return i === undefined ? -1 : i;
};
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const NEI = CELLS.map(({ q, r }) =>
  DIRS.map(([dq, dr]) => cellAt(q + dq, r + dr)).filter((i) => i >= 0));
export const hexDist = (a, b) => {
  const A = CELLS[a], B = CELLS[b];
  const dq = A.q - B.q, dr = A.r - B.r;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
};
export const DIST = CELLS.map((_, a) => Int8Array.from(CELLS, (_, b) => hexDist(a, b)));
export const ADJ = CELLS.map((_, a) => Uint8Array.from(CELLS, (_, b) => (DIST[a][b] === 1 ? 1 : 0)));

// Flat-top layout position (unit hex size). y grows downward (South is +y).
export const cellXY = (i) => {
  const { q, r } = CELLS[i];
  return { x: 1.5 * q, y: Math.sqrt(3) * (r + q / 2) };
};
// Vertical flip (South <-> North).
export const flipCell = (i) => cellAt(CELLS[i].q, -CELLS[i].r - CELLS[i].q);

export const DEPOT = [cellAt(0, 3), cellAt(0, -3)];
export const TOWNS = [cellAt(0, 0), cellAt(-2, 1), cellAt(2, -1), cellAt(0, 2), cellAt(0, -2)];
export const IS_TOWN = Uint8Array.from(CELLS, (_, i) => (TOWNS.includes(i) ? 1 : 0));

// Starting cells: the 8 cells within two steps of your depot, ordered front row
// first (left to right), then back row. North's list is South's, flipped.
const start0 = [];
for (let i = 0; i < N; i++) {
  const d = DIST[DEPOT[0]][i];
  if (d === 1 || d === 2) start0.push(i);
}
start0.sort((a, b) => {
  const A = cellXY(a), B = cellXY(b);
  return A.y - B.y || A.x - B.x;
});
export const START = [start0, start0.map(flipCell)];

export const ownerOf = (id) => (id < UNITS_PER_SIDE ? 0 : 1);

// ---------- state ----------
// pos[id]  cell of unit, or -1 if destroyed (destroyed units are revealed)
// str[id]  strength 1..8 (0 = unknown, only in a player's view)
// lo[id]   public lower bound on strength, deduced from fights
// occ[c]   unit id on cell c, or -1
// ctrl[c]  controller of cell c: -1 neutral, 0, 1
// winner   -1 none, 0, 1, 2 draw
export function emptyState() {
  return {
    pos: new Int8Array(NUM_UNITS).fill(-1),
    str: new Int8Array(NUM_UNITS),
    lo: new Int8Array(NUM_UNITS).fill(1),
    occ: new Int8Array(N).fill(-1),
    ctrl: new Int8Array(N).fill(-1),
    turn: 0,
    ply: 0,
    maxPly: RULES.maxPly,
    winner: NONE,
    reason: '',
    held: -1, // unit that may not move this turn (second half of the opening double move)
  };
}

export function cloneState(s) {
  return {
    pos: s.pos.slice(), str: s.str.slice(), lo: s.lo.slice(),
    occ: s.occ.slice(), ctrl: s.ctrl.slice(),
    turn: s.turn, ply: s.ply, maxPly: s.maxPly, winner: s.winner, reason: s.reason, held: s.held,
  };
}

export const isPermutation = (a) =>
  Array.isArray(a) && a.length === UNITS_PER_SIDE &&
  [...a].sort((x, y) => x - y).every((v, i) => v === i + 1);

// setup0 / setup1: strengths for START[p][0..7], each a permutation of 1..8.
export function newGame({ setup0, setup1, first = 0, maxPly = RULES.maxPly }) {
  if (!isPermutation(setup0) || !isPermutation(setup1)) throw new Error('setup must be a permutation of 1..8');
  const s = emptyState();
  s.turn = first;
  s.maxPly = maxPly;
  [setup0, setup1].forEach((setup, p) => {
    s.ctrl[DEPOT[p]] = p;
    setup.forEach((strength, i) => {
      const id = p * UNITS_PER_SIDE + i;
      const c = START[p][i];
      s.pos[id] = c; s.str[id] = strength; s.occ[c] = id; s.ctrl[c] = p;
    });
  });
  return s;
}

// Build an arbitrary position (puzzles, tutorial, tests).
// units: [{ owner, str, at:[q,r] | cell, lo? }]
// dead:  { 0:[strengths], 1:[strengths] }  destroyed (revealed) units
// ctrl:  { 0:[cells or [q,r]], 1:[...] }   extra controlled cells
export function buildPosition({ units, dead = {}, ctrl = {}, turn = 0, ply = 0, maxPly = RULES.maxPly }) {
  const s = emptyState();
  s.turn = turn; s.ply = ply; s.maxPly = maxPly;
  const toCell = (c) => (Array.isArray(c) ? cellAt(c[0], c[1]) : c);
  const next = [0, UNITS_PER_SIDE];
  for (const p of [0, 1]) {
    s.ctrl[DEPOT[p]] = p;
    for (const c of ctrl[p] || []) s.ctrl[toCell(c)] = p;
  }
  for (const u of units) {
    const id = next[u.owner]++;
    const c = toCell(u.at);
    if (c < 0 || s.occ[c] !== -1) throw new Error('bad unit cell');
    s.pos[id] = c; s.str[id] = u.str; s.lo[id] = u.lo || 1; s.occ[c] = id; s.ctrl[c] = u.owner;
  }
  for (const p of [0, 1]) {
    for (const strength of dead[p] || []) {
      const id = next[p]++;
      s.str[id] = strength;
    }
    if (next[p] > (p + 1) * UNITS_PER_SIDE) throw new Error('too many units');
  }
  return s;
}

// ---------- supply ----------
const stack = new Int8Array(N);
// Cells of player p linked to p's depot through p-controlled cells.
export function supplyMap(s, p, out = new Uint8Array(N)) {
  out.fill(0);
  const d = DEPOT[p];
  if (s.ctrl[d] !== p) return out;
  let sp = 0;
  stack[sp++] = d; out[d] = 1;
  const ctrl = s.ctrl;
  while (sp > 0) {
    const c = stack[--sp];
    const nb = NEI[c];
    for (let k = 0; k < nb.length; k++) {
      const n = nb[k];
      if (!out[n] && ctrl[n] === p) { out[n] = 1; stack[sp++] = n; }
    }
  }
  return out;
}

const supA = new Uint8Array(N), supB = new Uint8Array(N);

// ---------- moves ----------
// A move is an integer: from * 64 + to. PASS is used only when no move exists.
export const PASS = -1;
export const mv = (from, to) => from * 64 + to;
export const mvFrom = (m) => m >> 6;
export const mvTo = (m) => m & 63;

export function legalMoves(s) {
  const out = [];
  if (s.winner !== NONE) return out;
  const base = s.turn * UNITS_PER_SIDE;
  for (let id = base; id < base + UNITS_PER_SIDE; id++) {
    const c = s.pos[id];
    if (c < 0 || id === s.held) continue;
    const nb = NEI[c];
    for (let k = 0; k < nb.length; k++) {
      const o = s.occ[nb[k]];
      if (o !== -1 && ownerOf(o) === s.turn) continue;
      if (nb[k] === DEPOT[1 - s.turn] && RULES.depotNeedsSupply && !supplyMap(s, s.turn, supA)[c]) continue;
      out.push(c * 64 + nb[k]);
    }
  }
  if (out.length === 0) out.push(PASS);
  return out;
}

export function isLegal(s, m) {
  return legalMoves(s).includes(m);
}

// Support each side would have in an attack from `from` onto `to`.
// att: attacker's other supplied units next to the target.
// def: defender's supplied units next to the target.
export function attackOdds(s, from, to) {
  const aId = s.occ[from], dId = s.occ[to];
  const ap = ownerOf(aId), dp = 1 - ap;
  const sa = supplyMap(s, ap, supA), sd = supplyMap(s, dp, supB);
  let att = 0, def = to === DEPOT[dp] ? RULES.depotBonus : 0;
  const nb = NEI[to];
  for (let k = 0; k < nb.length; k++) {
    const c = nb[k], o = s.occ[c];
    if (o === -1 || c === from) continue;
    if (ownerOf(o) === ap) { if (sa[c]) att++; } else if (sd[c]) def++;
  }
  return { att, def, attSupplied: !!sa[from], defSupplied: !!sd[to] };
}

// Applies a move in place and returns an event describing what happened.
export function applyMove(s, m) {
  if (s.winner !== NONE) throw new Error('game is over');
  const p = s.turn;
  let ev;
  if (m === PASS) {
    ev = { type: 'pass', player: p };
  } else {
    const from = m >> 6, to = m & 63;
    const id = s.occ[from];
    const target = s.occ[to];
    if (target === -1) {
      s.occ[from] = -1; s.occ[to] = id; s.pos[id] = to; s.ctrl[to] = p;
      ev = { type: 'move', player: p, unit: id, from, to };
    } else {
      const { att, def, attSupplied, defSupplied } = attackOdds(s, from, to);
      const ea = attSupplied ? s.str[id] : 0;
      const ed = defSupplied ? s.str[target] : 0;
      const won = ea + att > ed + def;
      ev = { type: 'attack', player: p, unit: id, target, from, to, att, def, attSupplied, defSupplied, won };
      if (won) {
        ev.revealed = target; ev.revealedStr = s.str[target];
        s.pos[target] = -1;
        s.occ[from] = -1; s.occ[to] = id; s.pos[id] = to; s.ctrl[to] = p;
        if (attSupplied) s.lo[id] = Math.min(8, Math.max(s.lo[id], ed + def - att + 1));
      } else {
        ev.revealed = id; ev.revealedStr = s.str[id];
        s.pos[id] = -1; s.occ[from] = -1;
        if (defSupplied) s.lo[target] = Math.min(8, Math.max(s.lo[target], ea + att - def));
      }
    }
  }
  s.ply++;
  // The second player's first turn is a double move (plies 1 and 2), made with two different units.
  s.turn = RULES.secondDouble && s.ply === 2 ? p : 1 - p;
  s.held = RULES.secondDouble && RULES.doubleDifferent && s.ply === 2 && m !== PASS && s.winner === NONE ? s.occ[m & 63] : -1;
  checkEnd(s, p, ev);
  return ev;
}

export function unitsAlive(s, p) {
  let n = 0;
  const base = p * UNITS_PER_SIDE;
  for (let id = base; id < base + UNITS_PER_SIDE; id++) if (s.pos[id] >= 0) n++;
  return n;
}

// Towns and territory that count: only cells linked to your depot.
export function score(s) {
  const towns = [0, 0], terr = [0, 0];
  for (const p of [0, 1]) {
    const sup = supplyMap(s, p);
    for (let c = 0; c < N; c++) if (sup[c]) { terr[p]++; if (IS_TOWN[c]) towns[p]++; }
  }
  return { towns, terr };
}

function checkEnd(s, mover, ev) {
  const opp = 1 - mover;
  if (ev.type !== 'pass' && s.occ[DEPOT[opp]] !== -1 && ownerOf(s.occ[DEPOT[opp]]) === mover) {
    s.winner = mover; s.reason = 'depot'; return;
  }
  if (unitsAlive(s, opp) === 0) { s.winner = mover; s.reason = 'elimination'; return; }
  if (unitsAlive(s, mover) === 0) { s.winner = opp; s.reason = 'elimination'; return; }
  if (s.ply >= s.maxPly) {
    const { towns, terr } = score(s);
    if (towns[0] !== towns[1]) { s.winner = towns[0] > towns[1] ? 0 : 1; s.reason = 'towns'; }
    else if (terr[0] !== terr[1]) { s.winner = terr[0] > terr[1] ? 0 : 1; s.reason = 'territory'; }
    else { s.winner = DRAW; s.reason = 'draw'; }
  }
}

// ---------- hidden information ----------
// What player p is allowed to know: everything except the strength of living enemy units.
export function viewFor(s, p) {
  const v = cloneState(s);
  const base = (1 - p) * UNITS_PER_SIDE;
  for (let id = base; id < base + UNITS_PER_SIDE; id++) if (v.pos[id] >= 0) v.str[id] = 0;
  return v;
}

// Strengths of player p not yet revealed (i.e. held by living units), ascending.
export function remainingStrengths(s, p) {
  const gone = new Set();
  const base = p * UNITS_PER_SIDE;
  for (let id = base; id < base + UNITS_PER_SIDE; id++) if (s.pos[id] < 0) gone.add(s.str[id]);
  const out = [];
  for (let v = 1; v <= UNITS_PER_SIDE; v++) if (!gone.has(v)) out.push(v);
  return out;
}

export function livingUnits(s, p) {
  const out = [];
  const base = p * UNITS_PER_SIDE;
  for (let id = base; id < base + UNITS_PER_SIDE; id++) if (s.pos[id] >= 0) out.push(id);
  return out;
}

// One uniformly random assignment of p's remaining strengths to p's living units
// that respects every public lower bound. Returns a full state (a "world").
export function sampleWorld(view, p, rng, respectBounds = true) {
  const w = cloneState(view);
  const ids = livingUnits(view, p).sort((a, b) => view.lo[b] - view.lo[a]);
  const pool = remainingStrengths(view, p);
  for (const id of ids) {
    const lo = respectBounds ? view.lo[id] : 1;
    let first = 0;
    while (first < pool.length && pool[first] < lo) first++;
    if (first >= pool.length) first = pool.length - 1; // inconsistent input; degrade gracefully
    const k = first + Math.floor(rng() * (pool.length - first));
    w.str[id] = pool[k];
    pool.splice(k, 1);
  }
  return w;
}

// Every assignment consistent with the public bounds, as arrays aligned with `ids`.
export function enumerateAssignments(view, p) {
  const ids = livingUnits(view, p);
  const pool = remainingStrengths(view, p);
  const out = [];
  const cur = new Array(ids.length);
  const used = new Array(pool.length).fill(false);
  (function rec(i) {
    if (i === ids.length) { out.push(cur.slice()); return; }
    for (let k = 0; k < pool.length; k++) {
      if (used[k] || pool[k] < view.lo[ids[i]]) continue;
      used[k] = true; cur[i] = pool[k]; rec(i + 1); used[k] = false;
    }
  })(0);
  return { ids, assignments: out };
}

// For each living unit of p: the strengths it could still have, given bounds.
export function possibleStrengths(view, p) {
  const ids = livingUnits(view, p);
  const pool = remainingStrengths(view, p);
  // Feasible(id = v) iff the other units can still be matched: with nested
  // lower-bound sets, that holds iff sorted bounds fit sorted remaining values.
  const fits = (los, vals) => {
    const a = [...los].sort((x, y) => x - y), b = [...vals].sort((x, y) => x - y);
    return a.every((lo, i) => lo <= b[i]);
  };
  const out = new Map();
  ids.forEach((id, i) => {
    const otherLos = ids.filter((_, j) => j !== i).map((o) => view.lo[o]);
    out.set(id, pool.filter((v, k) => v >= view.lo[id] && fits(otherLos, pool.filter((_, j) => j !== k))));
  });
  return out;
}

// ---------- utilities ----------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Text rendering for debugging and puzzle design. South units are shown as
// digits, North units as letters a..h (a=1), '.' neutral, '+'/'-' controlled.
export function render(s) {
  const rows = new Map();
  for (let c = 0; c < N; c++) {
    const { q, r } = CELLS[c];
    const yy = 2 * r + q;
    if (!rows.has(yy)) rows.set(yy, []);
    const o = s.occ[c];
    let ch = s.ctrl[c] === 0 ? '+' : s.ctrl[c] === 1 ? '-' : '.';
    if (o !== -1) ch = ownerOf(o) === 0 ? String(s.str[o]) : String.fromCharCode(96 + s.str[o]);
    const mark = c === DEPOT[0] || c === DEPOT[1] ? '#' : IS_TOWN[c] ? '*' : ' ';
    rows.get(yy).push({ q, text: ch + mark });
  }
  const lines = [];
  for (const yy of [...rows.keys()].sort((a, b) => a - b)) {
    const line = new Array(7 * 3).fill(' ');
    for (const { q, text } of rows.get(yy)) { line[(q + 3) * 3] = text[0]; line[(q + 3) * 3 + 1] = text[1]; }
    lines.push(line.join('').trimEnd());
  }
  return lines.join('\n');
}
