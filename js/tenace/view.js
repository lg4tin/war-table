// Tenace — the interactive table shared by play, puzzles, tutorial and review.
import { h, sheet, btn } from '../lib.js';
import { createMap, GLYPHS } from './board.js';
import * as E from './engine.js';

const NS = 'http://www.w3.org/2000/svg';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const NUMBER = ['no', 'one', 'two', 'three', 'four'];

export function glyph(suit, size = 18) {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', '0 0 24 24'); el.setAttribute('width', size); el.setAttribute('height', size);
  el.setAttribute('class', 'gly');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', GLYPHS[suit]); p.setAttribute('class', 'gl su' + suit);
  el.append(p);
  return el;
}

// A playing card. As a button when onclick is given, otherwise a plain tile.
export function cardEl(c, { onclick = null, disabled = false, selected = false, mini = false, cls = '' } = {}) {
  const su = E.suitOf(c);
  const props = { class: `tc su${su}${mini ? ' mini' : ''}${selected ? ' sel' : ''}${cls ? ' ' + cls : ''}`, 'aria-label': E.cardName(c) };
  const inner = [glyph(su, mini ? 14 : 20), h('b', null, E.rankOf(c))];
  if (!onclick) return h('span', props, inner);
  return h('button', { ...props, disabled, onclick }, inner);
}

export function describeEvent(ev, s) {
  if (!ev) return '';
  const name = E.NAMES[ev.prov];
  if (ev.type === 'lead') {
    const t = E.TERR[ev.prov];
    const trump = t >= 0 ? `${E.SUITS[t]} is trump there.` : 'Open ground: no trump.';
    return ev.player === 0 ? `You attack ${name} with ${E.cardName(ev.card)}.` : `They attack ${name} with ${E.cardName(ev.card)}. ${trump}`;
  }
  const parts = [];
  const mine = ev.winner === 0;
  if (ev.before === ev.after) parts.push(mine ? `You hold ${name}.` : `They hold ${name}.`);
  else if (ev.after === ev.winner) parts.push(mine ? `You take ${name}.` : `They take ${name}.`);
  else parts.push(mine ? 'You win the trick.' : 'They win the trick.');
  if (ev.handEnd) parts.push(`The hand is over: you count ${ev.handEnd.count[0]}, they count ${ev.handEnd.count[1]}.`);
  return parts.join(' ');
}

// What South must do now, in words.
export function promptFor(s) {
  if (s.lead) {
    const su = E.suitOf(s.lead.card), t = E.TERR[s.lead.prov];
    if (s.hand[0] & E.SUIT_MASK[su]) return `Follow with ${E.SUITS[su]}.`;
    return t >= 0 && (s.hand[0] & E.SUIT_MASK[t]) ? `You have no ${E.SUITS[su]}. ${E.SUITS[t]} is trump here.` : `You have no ${E.SUITS[su]}: play any card.`;
  }
  return 'Your lead: pick a province, then a card.';
}

export function gameView({ onMove, allowMove = null, mid = null }) {
  const map = createMap(tapProv);
  const scoreEl = h('div', { class: 'scorebar' });
  const sideEl = h('div', { class: 'tside' });
  const statusEl = h('div', { class: 'status' });
  const handEl = h('div', { class: 'thand' });
  const panelEl = h('div', { class: 'tpanel' });
  const actionsEl = h('div', { class: 'actions' });
  const el = h('div', { class: 'game tgame' }, scoreEl,
    h('div', { class: 'tmain' }, h('div', { class: 'boardwrap' }, map.el), sideEl),
    statusEl, handEl, panelEl, actionsEl);

  const v = {
    el, map, state: null, busy: false, locked: false, open: false, counts: false,
    sel: { prov: -1, card: -1 }, trick: null, hints: null, panel: null, actions: null, message: '',
  };
  let legal = new Set();

  v.set = (state, { trick = null } = {}) => {
    v.state = state; v.trick = trick; v.sel = { prov: -1, card: -1 }; v.hints = null;
    v.refresh();
  };
  v.say = (text) => { v.message = text; statusEl.textContent = text; };
  v.canAct = () => !v.busy && !v.locked && v.state && v.state.winner === E.NONE && !v.state.over && v.state.turn === 0;
  const ok = (m) => legal.has(m) && (!allowMove || allowMove(m));

  function commit(m) {
    v.sel = { prov: -1, card: -1 }; v.hints = null;
    onMove(m);
  }
  function tapProv(q) {
    const s = v.state;
    if (!s || !v.canAct() || s.lead) return;
    if (![...legal].some((m) => E.mvProv(m) === q && ok(m))) return;
    if (v.sel.card >= 0 && ok(E.mv(q, v.sel.card))) return commit(E.mv(q, v.sel.card));
    v.sel.prov = v.sel.prov === q ? -1 : q;
    v.refresh();
  }
  function tapCard(c) {
    const s = v.state;
    if (!s || !v.canAct()) return;
    if (s.lead) { if (ok(E.mv(s.lead.prov, c))) commit(E.mv(s.lead.prov, c)); return; }
    if (v.sel.prov >= 0) { if (ok(E.mv(v.sel.prov, c))) commit(E.mv(v.sel.prov, c)); return; }
    v.sel.card = v.sel.card === c ? -1 : c;
    v.refresh();
  }

  // ----- the card sheet: everything South has seen this hand -----
  v.openCards = () => {
    const s = v.state;
    const mine = s.hand[0], table = s.lead ? 1 << s.lead.card : 0;
    const rows = [0, 1, 2, 3].map((su) => h('div', { class: 'seenrow' },
      h('span', { class: 'seensuit su' + su }, glyph(su, 20), E.SUITS[su]),
      [6, 5, 4, 3, 2, 1].map((r) => {
        const c = E.cardId(su, r), bit = 1 << c;
        const cls = mine & bit ? 'mine' : s.shown[0] & bit ? 'gone s' : (s.shown[1] | (s.leader === 1 ? table : 0)) & bit ? 'gone n' : v.open && (s.hand[1] & bit) ? 'theirs' : 'unseen';
        return h('span', { class: 'seen ' + cls, 'aria-label': `${E.cardName(c)}: ${cls}` }, r);
      })));
    const facts = [];
    const voids = [0, 1, 2, 3].filter((su) => s.voids[1] & (1 << su)).map((su) => E.SUITS[su]);
    if (voids.length) facts.push(`They have shown out of ${voids.join(' and ')}.`);
    const dealt = s.hand[0] | s.shown[0];
    if (E.RULES.fair && E.popcount(dealt) === E.RULES.handSize) {
      const n6 = E.rankCount(dealt, 6), n5 = E.rankCount(dealt, 5);
      facts.push(`Balanced deal: you were dealt ${NUMBER[n6]} 6${n6 === 1 ? '' : 's'} and ${NUMBER[n5]} 5${n5 === 1 ? '' : 's'}, so they were too.`);
    }
    const theirs = E.hiddenCount(s, 0) || E.popcount(s.hand[1]);
    const un = E.popcount(E.unseen(s, 0));
    if (!v.open) facts.push(`They hold ${plural(theirs, 'card')} out of the ${un} you have not seen.`);
    sheet((close) => [
      h('h2', null, 'Cards this hand'),
      h('div', { class: 'seengrid' }, rows),
      h('div', { class: 'seenkey' },
        h('span', null, h('span', { class: 'seen mine' }, ''), 'in your hand'),
        h('span', null, h('span', { class: 'seen gone s' }, ''), 'you played'),
        h('span', null, h('span', { class: 'seen gone n' }, ''), 'they played'),
        h('span', null, h('span', { class: 'seen ' + (v.open ? 'theirs' : 'unseen') }, ''), v.open ? 'in their hand' : 'not seen')),
      facts.map((f) => h('p', null, f)),
      h('div', { class: 'stack' }, btn('Close', close, 'primary')),
    ]);
  };

  v.refresh = () => {
    const s = v.state;
    if (!s) return;
    const act = v.canAct();
    legal = new Set(act ? E.legalMoves(s) : []);
    const targets = new Set();
    if (act && !s.lead) for (const m of legal) if (ok(m) && (v.sel.card < 0 || E.mvCard(m) === v.sel.card)) targets.add(E.mvProv(m));
    const contested = s.lead ? s.lead.prov : v.trick ? v.trick.prov : -1;
    map.update({ state: s, targets, selected: v.sel.prov, contested, hint: v.hints ? v.hints.prov : -1 });

    const over = s.winner !== E.NONE;
    const sup = [E.supplied(s, 0), E.supplied(s, 1)];
    scoreEl.replaceChildren(
      h('div', { class: 'side s' + (!over && !s.over && s.turn === 0 ? ' turn' : '') }, h('b', null, v.counts ? sup[0] : s.score[0]),
        h('small', null, 'you', h('br'), v.counts ? 'supplied' : `${sup[0]} supplied`)),
      h('div', { class: 'mid' }, ...(mid ? mid(s) : over ? [h('b', null, 'End'), 'of game'] : [h('b', null, `Hand ${Math.min(s.handNo + 1, s.hands)}/${s.hands}`), plural(E.popcount(s.hand[0]), 'card')])),
      h('div', { class: 'side n' + (!over && !s.over && s.turn === 1 ? ' turn' : '') },
        h('small', null, 'them', h('br'), v.counts ? 'supplied' : `${sup[1]} supplied`), h('b', null, v.counts ? sup[1] : s.score[1])));

    // the two cards on the table
    let south = null, north = null, winner = -1;
    if (s.lead) { if (s.leader === 0) south = s.lead.card; else north = s.lead.card; }
    else if (v.trick) {
      south = v.trick.leader === 0 ? v.trick.leadCard : v.trick.card;
      north = v.trick.leader === 1 ? v.trick.leadCard : v.trick.card;
      winner = v.trick.winner;
    }
    const slot = (label, c, won) => h('div', { class: 'tslot' + (won ? ' won' : '') }, h('small', null, label), c == null ? h('span', { class: 'tc empty' }) : cardEl(c));
    const theirCount = v.open ? E.popcount(s.hand[1]) : E.hiddenCount(s, 0);
    sideEl.replaceChildren(
      slot('They play', north, winner === 1),
      v.open
        ? h('div', { class: 'theirs' }, h('small', null, 'Their hand'), h('div', { class: 'minis' }, E.cardsOf(s.hand[1]).reverse().map((c) => cardEl(c, { mini: true }))))
        : h('div', { class: 'theirs' }, h('small', null, `They hold ${theirCount}`)),
      slot('You play', south, winner === 0));

    const cards = E.cardsOf(s.hand[0]);
    // high cards first within each suit
    cards.sort((a, b) => E.suitOf(a) - E.suitOf(b) || b - a);
    handEl.className = 'thand' + (cards.length <= 5 ? ' one' : '');
    handEl.replaceChildren(...cards.map((c) => {
      const playable = act && (s.lead ? ok(E.mv(s.lead.prov, c)) : v.sel.prov >= 0 ? ok(E.mv(v.sel.prov, c)) : [...legal].some((m) => E.mvCard(m) === c && ok(m)));
      return cardEl(c, {
        onclick: () => tapCard(c), disabled: !playable, selected: v.sel.card === c,
        cls: v.hints && v.hints.card === c ? 'hint' : '',
      });
    }));
    if (act && !s.lead && v.sel.prov >= 0) {
      const t = E.TERR[v.sel.prov];
      statusEl.textContent = `${E.NAMES[v.sel.prov]}: ${t >= 0 ? E.SUITS[t] + ' is trump there' : 'open ground, no trump'}. Now a card.`;
    } else if (act && !s.lead && v.sel.card >= 0) statusEl.textContent = `${E.cardName(v.sel.card)}. Now a province.`;
    else statusEl.textContent = v.message;

    panelEl.replaceChildren(...(v.panel ? v.panel() : []).filter(Boolean));
    actionsEl.replaceChildren(...(v.actions ? v.actions() : []).filter(Boolean));
  };

  return v;
}
