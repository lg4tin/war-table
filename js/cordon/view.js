// Cordon — the interactive board view shared by play, puzzles, tutorial and review.
import { h, store } from '../lib.js';
import { createBoard } from './board.js';
import {
  NONE, NEI, UNITS_PER_SIDE, ownerOf, mv, viewFor, possibleStrengths, remainingStrengths,
  attackOdds, supplyMap, score, legalMoves,
} from './engine.js';

export const LAND = 'land';

export function describeEvent(ev, s) {
  if (!ev || ev.type === 'pass') return ev ? (ev.player === 0 ? 'You had no move.' : 'The enemy had no move.') : '';
  const mine = ev.player === 0;
  if (ev.type === 'move') return mine ? '' : 'The enemy moved.';
  const a = ev.att ? ` +${ev.att}` : '', d = ev.def ? ` +${ev.def}` : '';
  if (mine) {
    if (ev.won) return `Your ${ev.attSupplied ? s.str[ev.unit] : 0}${a} beat their ${ev.defSupplied ? ev.revealedStr : ev.revealedStr + ' (cut off)'}${d}.`;
    return `Your ${ev.revealedStr}${a} fell. That unit${d} is at least ${s.lo[ev.target]}.`;
  }
  if (ev.won) return `They took your ${ev.revealedStr}${d}. That unit${a} is at least ${s.lo[ev.unit]}.`;
  return `Your ${s.str[ev.target]}${d} held: their ${ev.revealedStr}${a} is destroyed.`;
}

export function boardView({ onMove, allowMove = null, mid = null }) {
  const board = createBoard(tap);
  const scoreEl = h('div', { class: 'scorebar' });
  const statusEl = h('div', { class: 'status' });
  const panelEl = h('div', { class: 'panel' });
  const actionsEl = h('div', { class: 'actions' });
  const el = h('div', { class: 'game' }, scoreEl, h('div', { class: 'boardwrap' }, board.el), statusEl, panelEl, actionsEl);

  const v = {
    el, board, state: null, reveal: false, busy: false, locked: false,
    sel: -1, pending: -1, inspect: -1, last: null, hints: null, flagged: -1, quiet: false,
    panel: null, // () => Node[]  default panel content supplied by the mode
    actions: null, // () => Node[] default action buttons supplied by the mode
    message: '',
  };
  let poss = new Map();

  v.set = (state, { last = null, instant = false } = {}) => {
    v.state = state; v.last = last; v.sel = -1; v.pending = -1; v.inspect = -1; v.hints = null;
    v.refresh(instant);
  };
  v.say = (text) => { v.message = text; statusEl.textContent = text; };
  v.canAct = () => !v.busy && !v.locked && v.state && v.state.winner === NONE && v.state.turn === 0;

  const label = (id) => {
    const s = v.state;
    if (ownerOf(id) === 0 || v.reveal) return String(s.str[id]);
    const p = poss.get(id);
    if (p && p.length === 1) return String(p[0]);
    return s.lo[id] > 1 ? s.lo[id] + '+' : '?';
  };

  function targetsFor(c) {
    const t = new Map();
    const s = v.state;
    for (const n of NEI[c]) {
      const o = s.occ[n];
      const m = mv(c, n);
      if (o !== -1 && ownerOf(o) === 0) continue;
      if (!legal.has(m)) continue;
      if (allowMove && !allowMove(m)) continue;
      t.set(n, o === -1 ? 'move' : 'attack');
    }
    return t;
  }
  let legal = new Set();

  function tap(c) {
    const s = v.state;
    if (!s) return;
    const o = s.occ[c];
    if (!v.canAct()) { v.inspect = o !== -1 && !v.busy ? c : -1; v.sel = -1; v.pending = -1; v.refresh(); return; }
    if (v.sel >= 0 && targetsFor(v.sel).has(c)) {
      const m = mv(v.sel, c);
      if (o !== -1 && store.data.settings.confirmAttack && v.pending !== m) { v.pending = m; v.refresh(); return; }
      commit(m);
      return;
    }
    v.pending = -1;
    if (o !== -1 && ownerOf(o) === 0) { v.sel = v.sel === c ? -1 : c; v.inspect = -1; } else { v.sel = -1; v.inspect = o !== -1 ? c : -1; }
    v.refresh();
  }

  function commit(m) {
    v.sel = -1; v.pending = -1; v.inspect = -1; v.hints = null;
    onMove(m);
  }

  const chipRow = (who, p, marks) => {
    const s = v.state;
    const left = new Set(remainingStrengths(s, p));
    return h('div', { class: 'chips ' + (p === 0 ? 's' : 'n') },
      h('span', { class: 'who' }, who),
      [1, 2, 3, 4, 5, 6, 7, 8].map((n) => h('span', { class: 'chip' + (left.has(n) && (!marks || marks[n]) ? '' : ' gone') + (marks && marks[n] ? ' ' + marks[n] : '') }, n)));
  };
  v.chipRows = () => [chipRow('Enemy', 1), chipRow('You', 0)];

  function attackPanel(m) {
    const s = v.state, from = m >> 6, to = m & 63;
    const me = s.occ[from], them = s.occ[to];
    const o = attackOdds(s, from, to);
    const mine = (o.attSupplied ? s.str[me] : 0) + o.att;
    const options = poss.get(them) || [];
    const winsVs = (x) => mine > (o.defSupplied ? x : 0) + o.def;
    const wins = options.filter(winsVs).length;
    const marks = {};
    for (const x of options) marks[x] = winsVs(x) ? 'win' : 'lose';
    const limit = mine - o.def - 1;
    let verdict, cls;
    if (wins === options.length) { verdict = 'Certain win'; cls = 'good'; }
    else if (wins === 0) { verdict = 'Certain loss'; cls = 'bad'; }
    else { verdict = `Wins in ${wins} of ${options.length} cases`; cls = ''; }
    const line = `Your ${o.attSupplied ? s.str[me] : '0 (cut off)'}${o.att ? ' +' + o.att + ' support' : ''} against ${label(them)}${o.defSupplied ? '' : ' (cut off, fights at 0)'}${o.def ? ' +' + o.def + ' support' : ''}`;
    return [
      h('p', { class: 'big' }, line),
      h('p', null, h('span', { class: 'verdict ' + cls }, verdict), o.defSupplied ? (limit >= 1 ? ` · beats ${Math.min(limit, 8)} or lower` : ' · beats nothing') : ''),
      chipRow('Could be', 1, marks),
    ];
  }

  function unitPanel(c) {
    const s = v.state, id = s.occ[c], p = ownerOf(id);
    const supplied = supplyMap(s, p)[c];
    const cut = supplied ? '' : ' Cut off from its depot: fights at 0 and gives no support.';
    if (p === 0) {
      return [
        h('p', { class: 'big' }, `Your ${s.str[id]}`),
        h('p', null, (s.lo[id] > 1 ? `The enemy knows it is at least ${s.lo[id]}.` : 'The enemy knows nothing about it yet.') + cut),
      ];
    }
    if (v.reveal) return [h('p', { class: 'big' }, `Enemy ${s.str[id]}`), h('p', null, cut.trim() || 'In supply.')];
    const options = poss.get(id) || [];
    const marks = {};
    for (const x of options) marks[x] = 'maybe';
    return [
      h('p', { class: 'big' }, options.length === 1 ? `Enemy ${options[0]} (deduced)` : `Enemy unit: one of ${options.join(', ')}`),
      cut ? h('p', null, cut.trim()) : null,
      chipRow('Could be', 1, marks),
    ];
  }

  v.refresh = (instant = false) => {
    const s = v.state;
    if (!s) return;
    poss = v.reveal ? new Map() : possibleStrengths(viewFor(s, 0), 1);
    legal = new Set(v.canAct() ? legalMoves(s) : []);
    const targets = v.sel >= 0 ? targetsFor(v.sel) : new Map();
    if (v.hints) for (const c of v.hints) targets.set(c, 'hint');
    board.update({ state: s, label, selected: v.sel >= 0 ? v.sel : v.inspect, targets, last: v.last, flagged: v.flagged, instant });

    // score bar
    const { towns, terr } = score(s);
    const over = s.winner !== NONE;
    scoreEl.replaceChildren(
      h('div', { class: 'side s' + (!over && s.turn === 0 ? ' turn' : '') }, h('b', null, towns[0]), h('small', null, 'towns', h('br'), `${terr[0]} ${LAND}`)),
      h('div', { class: 'mid' }, ...(mid ? mid(s) : [h('b', null, Math.ceil((s.maxPly - s.ply) / 2)), over ? 'moves left' : s.turn === 0 ? 'moves left' : 'their moves'])),
      h('div', { class: 'side n' + (!over && s.turn === 1 ? ' turn' : '') }, h('small', null, 'towns', h('br'), `${terr[1]} ${LAND}`), h('b', null, towns[1])));

    // panel + actions
    let content, acts;
    if (v.pending >= 0) {
      content = attackPanel(v.pending);
      acts = [
        h('button', { class: 'btn', onclick: () => { v.pending = -1; v.refresh(); } }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: () => commit(v.pending) }, 'Attack'),
      ];
    } else if (v.quiet) content = null;
    else if (v.sel >= 0) content = unitPanel(v.sel);
    else if (v.inspect >= 0 && s.occ[v.inspect] !== -1) content = unitPanel(v.inspect);
    panelEl.replaceChildren(...(content || (v.panel ? v.panel() : v.chipRows())).filter(Boolean));
    actionsEl.replaceChildren(...(acts || (v.actions ? v.actions() : [])).filter(Boolean));
  };

  return v;
}
