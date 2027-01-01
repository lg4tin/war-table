import { N, NUM_UNITS, UNITS_PER_SIDE, NONE, DRAW, emptyState, flipCell } from './engine.js';

// Mirror a position top-to-bottom and swap the two sides.
export function flipState(s) {
  const f = emptyState();
  f.turn = 1 - s.turn; f.ply = s.ply; f.maxPly = s.maxPly; f.reason = s.reason;
  f.winner = s.winner === NONE || s.winner === DRAW ? s.winner : 1 - s.winner;
  for (let id = 0; id < NUM_UNITS; id++) {
    const nid = (id + UNITS_PER_SIDE) % NUM_UNITS;
    f.str[nid] = s.str[id]; f.lo[nid] = s.lo[id];
    f.pos[nid] = s.pos[id] < 0 ? -1 : flipCell(s.pos[id]);
    if (f.pos[nid] >= 0) f.occ[f.pos[nid]] = nid;
  }
  f.held = s.held < 0 ? -1 : (s.held + UNITS_PER_SIDE) % NUM_UNITS;
  for (let c = 0; c < N; c++) f.ctrl[flipCell(c)] = s.ctrl[c] < 0 ? -1 : 1 - s.ctrl[c];
  return f;
}
