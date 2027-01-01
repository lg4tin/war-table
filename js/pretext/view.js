// Pretext — the interactive board view shared by play, puzzles, tutorial and review.
import { h, sheet, btn } from '../lib.js';
import { createBoard } from './board.js';
import * as E from './engine.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function describeEvent(ev, s) {
  if (!ev) return '';
  const mine = ev.player === 0;
  const parts = [];
  if (ev.type === 'accuse') {
    const L = E.LETTERS[ev.site];
    if (mine) parts.push(ev.correct ? `Correct. ${L} is theirs, and it is burned.` : `Wrong. ${L} is not theirs. You lose ${E.RULES.penalty} points.`);
    else parts.push(ev.correct ? `They named ${L}. It is yours, and it is burned.` : `They named ${L} and were wrong. They lose ${E.RULES.penalty} points.`);
  } else if (ev.type === 'move') {
    if (ev.captured.length) parts.push(mine ? `You captured ${ev.captured.length > 1 ? 'two pieces' : 'a piece'}.` : `They captured ${ev.captured.length > 1 ? 'two of your pieces' : 'your piece'}.`);
    if (ev.lost.length) parts.push(mine ? 'Your piece was outnumbered and removed.' : 'Their piece was outnumbered and removed.');
    if (!parts.length && !mine) parts.push('They moved.');
  } else parts.push(mine ? 'You had no move.' : 'They had no move.');
  if (ev.count) parts.push(`Count ${s.counts.length}: you +${ev.count.delta[0]}, they +${ev.count.delta[1]}.`);
  return parts.join(' ');
}

export function gameView({ onMove, allowMove = null, mid = null, onNotes = null }) {
  const board = createBoard(tap);
  const scoreEl = h('div', { class: 'scorebar' });
  const statusEl = h('div', { class: 'status' });
  const panelEl = h('div', { class: 'panel' });
  const actionsEl = h('div', { class: 'actions' });
  const el = h('div', { class: 'game' }, scoreEl, h('div', { class: 'boardwrap' }, board.el), statusEl, panelEl, actionsEl);

  const v = {
    el, board, state: null, busy: false, locked: false, noSlides: false, noAccuse: false,
    sel: -1, last: null, hints: null, flagged: 0, reveal: 0,
    notes: new Array(E.NUM_SITES).fill(0),
    panel: null, actions: null, message: '',
  };
  let legal = new Set();

  v.set = (state, { last = null, instant = false } = {}) => {
    v.state = state; v.last = last; v.sel = -1; v.hints = null;
    v.refresh(instant);
  };
  v.say = (text) => { v.message = text; statusEl.textContent = text; };
  v.canAct = () => !v.busy && !v.locked && v.state && v.state.winner === E.NONE && v.state.turn === 0;

  function targetsFor(c) {
    const t = new Map();
    if (v.noSlides) return t;
    for (const m of E.slidesFrom(v.state, c)) {
      if (!legal.has(m)) continue;
      if (allowMove && !allowMove(m)) continue;
      t.set(E.mvTo(m), 'move');
    }
    return t;
  }

  function tap(c) {
    const s = v.state;
    if (!s || !v.canAct()) return;
    if (v.sel >= 0 && targetsFor(v.sel).has(c)) return commit(E.mv(v.sel, c));
    const o = s.occ[c];
    v.sel = o !== -1 && E.ownerOf(o) === 0 && v.sel !== c ? c : -1;
    v.refresh();
  }

  function commit(m) {
    v.sel = -1; v.hints = null;
    onMove(m);
  }

  // ----- notebook: the player's own marks on the six sites that are not theirs -----
  const fixedMark = (i) => {
    const s = v.state, bit = 1 << i;
    if ((s.burned[1] | v.reveal) & bit) return 1;
    if (s.accused[0] & bit) return 2; // named and wrong: proved not theirs
    return 0;
  };
  v.notesRow = () => {
    const s = v.state;
    const chips = [];
    for (let i = 0; i < E.NUM_SITES; i++) {
      if (s.hand[0] & (1 << i)) continue;
      const fixed = fixedMark(i);
      const mark = fixed || v.notes[i];
      chips.push(h('button', {
        class: 'note' + (mark === 1 ? ' think' : mark === 2 ? ' ruled' : '') + (fixed ? ' fixed' : ''),
        'aria-label': `Site ${E.LETTERS[i]}: ${mark === 1 ? 'theirs' : mark === 2 ? 'not theirs' : 'unknown'}`,
        disabled: !!fixed,
        onclick: () => { v.notes[i] = (v.notes[i] + 1) % 3; if (onNotes) onNotes(v.notes); v.refresh(); },
      }, E.LETTERS[i], h('small', null, mark === 1 ? 'theirs' : mark === 2 ? 'no' : '?')));
    }
    return h('div', { class: 'notes' }, h('span', { class: 'who' }, 'Theirs?'), chips);
  };
  v.toolsRow = () => {
    const s = v.state;
    const canAccuse = !v.noAccuse && v.canAct() && E.accusable(s, 0) !== 0 && (!allowMove || [...legal].some((m) => E.isAccuse(m) && allowMove(m)));
    const used = E.popcount(s.accused[0]) >= E.RULES.accusations;
    return h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: openLog }, `Counts (${s.counts.length})`),
      h('button', { class: 'btn small', disabled: !canAccuse, onclick: openAccuse }, used ? 'Accusation used' : 'Accuse'));
  };

  function openLog() {
    const s = v.state;
    const fmt = (mask) => (mask ? E.lettersOf(mask).replace(/, /g, ' ') : 'none');
    const rows = s.counts.map((c, i) => h('div', { class: 'logrow' },
      h('b', null, i + 1),
      h('div', null, h('span', { class: 'n' }, `They stood on ${fmt(c.eff[1])}`), h('span', { class: 's' }, `You stood on ${fmt(c.eff[0])}`)),
      h('div', { class: 'pts' }, h('span', { class: 'n' }, `+${c.delta[1]}`), h('span', { class: 's' }, `+${c.delta[0]}`))));
    const facts = [];
    for (let i = 0; i < E.NUM_SITES; i++) {
      const bit = 1 << i, L = E.LETTERS[i];
      if (s.burned[1] & bit) facts.push(`${L} is theirs (burned).`);
      else if (s.accused[0] & bit) facts.push(`${L} is not theirs (you named it).`);
      if (s.burned[0] & bit) facts.push(`They burned your ${L}.`);
      else if (s.accused[1] & bit) facts.push(`They named ${L} and were wrong.`);
    }
    sheet((close) => [
      h('h2', null, 'Counts so far'),
      s.counts.length ? h('div', { class: 'log' }, rows) : h('p', null, 'No count yet. The first comes after three moves each.'),
      facts.length ? h('p', null, facts.join(' ')) : null,
      h('p', { class: 'fine' }, 'A point is scored for each of your own sites you stand on. Burned sites are left out of these lists.'),
      h('div', { class: 'stack' }, btn('Close', close, 'primary')),
    ]);
  }

  function openAccuse() {
    const s = v.state;
    let pick = -1;
    const acc = E.accusable(s, 0);
    sheet((close) => {
      const grid = h('div', { class: 'pick' });
      const go = h('button', { class: 'btn primary', disabled: true, onclick: () => { close(); commit(E.ACCUSE + pick); } }, 'Choose a site');
      const draw = () => {
        grid.replaceChildren(...E.sitesOf(acc).filter((i) => !allowMove || allowMove(E.ACCUSE + i)).map((i) =>
          h('button', { class: 'btn' + (i === pick ? ' primary' : ''), onclick: () => { pick = i; draw(); } }, E.LETTERS[i])));
        go.disabled = pick < 0;
        go.textContent = pick < 0 ? 'Choose a site' : `Name ${E.LETTERS[pick]}`;
      };
      draw();
      return [
        h('h2', null, 'Name one of their sites'),
        h('p', null, `You can do this once in a game, and it uses your move. If you are right the site is burned and never scores for them again. If you are wrong you lose ${E.RULES.penalty} points.`),
        grid,
        h('div', { class: 'row' }, btn('Cancel', close), go),
      ];
    });
  }
  v.openLog = openLog;

  v.refresh = (instant = false) => {
    const s = v.state;
    if (!s) return;
    legal = new Set(v.canAct() ? E.legalMoves(s) : []);
    const targets = v.sel >= 0 ? targetsFor(v.sel) : new Map();
    if (v.hints) for (const c of v.hints) targets.set(c, 'hint');
    board.update({ state: s, mine: s.hand[0], theirs: v.reveal | s.burned[1], notes: v.notes, selected: v.sel, targets, last: v.last, flagged: v.flagged, instant });

    const over = s.winner !== E.NONE;
    const toCount = Math.ceil(E.pliesToCount(s) / 2);
    scoreEl.replaceChildren(
      h('div', { class: 'side s' + (!over && s.turn === 0 ? ' turn' : '') }, h('b', null, s.score[0]), h('small', null, 'you', h('br'), plural(E.pieceCount(s, 0), 'piece'))),
      h('div', { class: 'mid' }, ...(mid ? mid(s) : over ? [h('b', null, 'End'), 'of game'] : [h('b', null, toCount), toCount === 1 ? 'move to count' : 'moves to count'])),
      h('div', { class: 'side n' + (!over && s.turn === 1 ? ' turn' : '') }, h('small', null, 'them', h('br'), plural(E.pieceCount(s, 1), 'piece')), h('b', null, s.score[1])));

    panelEl.replaceChildren(...(v.panel ? v.panel() : [v.notesRow(), v.toolsRow()]).filter(Boolean));
    actionsEl.replaceChildren(...(v.actions ? v.actions() : []).filter(Boolean));
  };

  return v;
}
