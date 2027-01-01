// Chess — the board and the play area around it, shared by every chess screen.
import { h, sheet, animMs } from '../lib.js';
import * as E from './engine.js';

// Piece drawings, 45 x 45. Plain silhouettes: each is a few shapes on a common base.
const BASE = '<path d="M10.5 33.5h24a1.5 1.5 0 0 1 1.5 1.5v3.5H9V35a1.5 1.5 0 0 1 1.5-1.5z"/>';
const ART = [null,
  '<circle cx="22.5" cy="13.5" r="5.5"/><path d="M22.5 18.5c-5.5 0-7.5 7-8.5 15h17c-1-8-3-15-8.5-15z"/>' + BASE,
  '<path d="M14 33.5c0-9 2.5-13 6.5-17l-5.5 2.8-3.2-2.6c1.4-5.6 5.6-9.4 10.7-10.2l1.5-3.5 3 3.7c6.5 2.3 9.5 9.3 9 26.8z"/><circle class="eye" cx="21" cy="12.5" r="1.3"/>' + BASE,
  '<circle cx="22.5" cy="6" r="2.3"/><path d="M22.5 8.5c-5 4.5-7.5 8.5-7.5 12 0 4 3.2 6.5 7.5 6.5s7.5-2.5 7.5-6.5c0-3.5-2.5-7.5-7.5-12z"/><path class="cut" d="M22.5 13v8M19 17h7"/><path d="M15.5 28.5h14l2 5h-18z"/>' + BASE,
  '<path d="M11.5 7h5v3.5h3.7V7h4.6v3.5h3.7V7h5v9h-22z"/><path d="M14.5 17.5h16l1.5 16h-19z"/>' + BASE,
  '<path d="M8.5 13.5l4.5 16h19l4.5-16-7 8.5-2.5-12-4.5 11-4.5-11-2.5 12z"/><circle cx="8.5" cy="12" r="2.2"/><circle cx="17.5" cy="8.5" r="2.2"/><circle cx="27.5" cy="8.5" r="2.2"/><circle cx="36.5" cy="12" r="2.2"/><path d="M13 30.5h19v3H13z"/>' + BASE,
  '<path d="M21 2.5h3v3.2h3.2v3H24v4.3h-3V8.7h-3.2v-3H21z"/><path d="M22.5 17.5c-4.5-5-11.5-3.5-11.5 2 0 5 3.5 9 4.5 14h14c1-5 4.5-9 4.5-14 0-5.5-7-7-11.5-2z"/>' + BASE,
];
export function pieceSvg(p, size = null) {
  const art = ART[Math.abs(p)];
  return `<svg class="cpc ${p > 0 ? 'pw' : 'pb'}" viewBox="0 0 45 45"${size ? ` width="${size}" height="${size}"` : ''} aria-hidden="true">${art}</svg>`;
}
export const PIECE_NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const START_COUNT = [0, 8, 2, 2, 2, 1, 0];

export function chessView({ onMove, allowMove = null }) {
  const boardEl = h('div', { class: 'cboard' });
  const topEl = h('div', { class: 'cbar' }), bottomEl = h('div', { class: 'cbar' });
  const statusEl = h('div', { class: 'status' });
  const panelEl = h('div', { class: 'tpanel' });
  const actionsEl = h('div', { class: 'actions' });
  const el = h('div', { class: 'game cgame' }, topEl, h('div', { class: 'cwrap' }, boardEl), bottomEl, statusEl, panelEl, actionsEl);
  const squares = new Map();

  const v = {
    el, state: null, side: E.WHITE, flip: false, busy: false, locked: false, sel: -1, last: null, hints: null,
    panel: null, actions: null, names: { top: 'Computer', bottom: 'You' }, over: false, material: true,
  };
  let legal = [];

  function build() {
    boardEl.replaceChildren();
    squares.clear();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const r = v.flip ? row : 7 - row, f = v.flip ? 7 - col : col, x = E.sq(f, r);
        const b = h('button', { class: 'csq ' + ((f + r) % 2 ? 'lt' : 'dk'), 'data-sq': E.sqName(x), onclick: () => tap(x) });
        squares.set(x, b);
        boardEl.append(b);
      }
    }
  }
  let builtFlip = null;

  v.set = (state, { last = null, animate = false } = {}) => {
    v.state = state; v.last = last; v.sel = -1; v.hints = null;
    v.refresh(animate);
  };
  v.say = (text) => { statusEl.textContent = text; };
  v.canAct = () => !v.busy && !v.locked && !v.over && v.state && v.state.turn === v.side;
  const ok = (m) => !allowMove || allowMove(m, v.state);

  function tap(x) {
    const s = v.state;
    if (!s || !v.canAct()) return;
    if (v.sel >= 0) {
      const moves = legal.filter((m) => E.mvFrom(m) === v.sel && E.mvTo(m) === x && ok(m));
      if (moves.length === 1) return commit(moves[0]);
      if (moves.length > 1) return choosePromotion(moves);
    }
    const mine = s.b[x] * s.turn > 0 && legal.some((m) => E.mvFrom(m) === x && ok(m));
    v.sel = mine && v.sel !== x ? x : -1;
    v.refresh();
  }
  function commit(m) { v.sel = -1; v.hints = null; onMove(m); }
  function choosePromotion(moves) {
    sheet((close) => [
      h('h2', null, 'Promote to'),
      h('div', { class: 'promo' }, [E.Q, E.R, E.B, E.N].map((k) => {
        const m = moves.find((x) => E.mvPromo(x) === k);
        return m == null ? null : h('button', { class: 'btn', 'aria-label': PIECE_NAMES[k], html: pieceSvg(k * v.state.turn, 44), onclick: () => { close(); commit(m); } });
      })),
      h('div', { class: 'stack', style: 'margin-top:12px' }, h('button', { class: 'btn', onclick: close }, 'Cancel')),
    ]);
  }

  function bar(elm, name, side, s) {
    const { count, balance } = E.material(s);
    const taken = [];
    for (const k of v.material ? [E.Q, E.R, E.B, E.N, E.P] : []) {
      const n = Math.max(0, START_COUNT[k] - count[-side][k]);
      for (let i = 0; i < n; i++) taken.push(h('span', { html: pieceSvg(-side * k, 20) }));
    }
    const lead = balance * side;
    elm.replaceChildren(
      h('b', { class: s.turn === side && !v.over ? 'turn' : '' }, name),
      h('span', { class: 'taken' }, taken),
      h('span', { class: 'lead' }, v.material && lead > 0 ? `+${lead}` : ''));
  }

  v.refresh = (animate = false) => {
    const s = v.state;
    if (!s) return;
    if (builtFlip !== v.flip) { build(); builtFlip = v.flip; }
    legal = E.legalMoves(s);
    const targets = new Set(v.sel >= 0 ? legal.filter((m) => E.mvFrom(m) === v.sel && ok(m)).map(E.mvTo) : []);
    const checked = E.inCheck(s) ? s.king[s.turn === E.WHITE ? 0 : 1] : -1;
    for (const [x, b] of squares) {
      const p = s.b[x];
      let cls = 'csq ' + ((E.fileOf(x) + E.rankOf(x)) % 2 ? 'lt' : 'dk');
      if (v.last != null && (E.mvFrom(v.last) === x || E.mvTo(v.last) === x)) cls += ' last';
      if (x === v.sel) cls += ' sel';
      if (targets.has(x)) cls += p || x === s.ep && Math.abs(s.b[v.sel]) === E.P ? ' tgt cap' : ' tgt';
      if (x === checked) cls += ' chk';
      if (v.hints && (v.hints.from === x || v.hints.to === x)) cls += ' hint';
      b.className = cls;
      const edgeFile = E.rankOf(x) === (v.flip ? 7 : 0), edgeRank = E.fileOf(x) === (v.flip ? 7 : 0);
      b.innerHTML = (p ? pieceSvg(p) : '') + (edgeFile ? `<i class="cf">${'abcdefgh'[E.fileOf(x)]}</i>` : '') + (edgeRank ? `<i class="cr">${E.rankOf(x) + 1}</i>` : '');
      b.setAttribute('aria-label', `${E.sqName(x)}${p ? ` ${p > 0 ? 'white' : 'black'} ${PIECE_NAMES[Math.abs(p)]}` : ''}`);
    }
    if (animate && v.last != null && animMs() > 0) {
      const from = squares.get(E.mvFrom(v.last)), to = squares.get(E.mvTo(v.last));
      const pc = to.querySelector('.cpc');
      if (pc && pc.animate) {
        const a = from.getBoundingClientRect(), c = to.getBoundingClientRect();
        pc.animate([{ transform: `translate(${a.left - c.left}px,${a.top - c.top}px)` }, { transform: 'none' }], { duration: animMs(), easing: 'ease-out' });
      }
    }
    bar(topEl, v.names.top, -v.side, s);
    bar(bottomEl, v.names.bottom, v.side, s);
    const panel = v.panel ? v.panel() : [];
    panelEl.replaceChildren(...panel.filter(Boolean));
    panelEl.style.display = panel.filter(Boolean).length ? '' : 'none';
    actionsEl.replaceChildren(...(v.actions ? v.actions() : []));
  };
  return v;
}
