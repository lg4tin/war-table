// Tenace — interactive tutorial. Five small positions, each taught by making the play.
import { h, store, show, header, btn, wait, animMs } from '../lib.js';
import * as E from './engine.js';
import { gameView, describeEvent } from './view.js';

const C = (suit, rank) => E.cardId(E.SUITS.indexOf(suit), rank);
const H = (...cards) => E.maskOf(cards);
const P = (letter) => E.LETTERS.indexOf(letter);
const own = (south, north) => Object.fromEntries([...south.map((l) => [P(l), 0]), ...north.map((l) => [P(l), 1])]);

const LESSONS = [
  {
    title: 'Attacking',
    spec: { hands: [H(C('Wood', 6), C('River', 2)), H(C('Wood', 3), C('Peak', 4))] },
    say: 'You attack provinces that touch your land. Tap the ringed one, Holt (H), then play your Wood 6.',
    want: E.mv(P('H'), C('Wood', 6)), reply: C('Wood', 3),
    done: 'They had to follow suit and your card was higher, so Holt is yours. The winner of a trick leads the next attack. Each province can be fought over only once per hand.',
  },
  {
    title: 'Terrain is trump',
    spec: { owner: own([], ['C', 'E', 'H']), leader: 1, hands: [H(C('Peak', 1), C('River', 4)), H(C('Wood', 6), C('Field', 2))] },
    north: E.mv(P('J'), C('Wood', 6)),
    say: 'They attack Jarrow with the Wood 6. You have no Wood, so you may play anything. Jarrow is Peak country (see its symbol): any Peak wins here. Play your Peak 1.',
    want: E.mv(P('J'), C('Peak', 1)),
    done: 'The lowest trump beat the highest plain card. Every province has its own trump. The three in the middle row are open ground: no trump there.',
  },
  {
    title: 'Following suit',
    spec: { owner: own([], ['D', 'G', 'I']), leader: 1, hands: [H(C('Field', 5), C('Wood', 6), C('Field', 1)), H(C('Field', 3), C('Peak', 2), C('River', 1))] },
    north: E.mv(P('K'), C('Field', 3)),
    say: 'They attack Kell with the Field 3. Kell is Wood country, but you hold Field, so you must follow suit: your Wood is not allowed. Beat the 3 with your Field 5.',
    want: E.mv(P('K'), C('Field', 5)),
    done: 'Following suit comes first. You may trump only when you have none of the suit led.',
  },
  {
    title: 'Supply',
    spec: { owner: own(['I', 'F'], ['C', 'E', 'H']), hands: [H(C('River', 6), C('Peak', 2)), H(C('River', 3), C('Wood', 1))] },
    say: 'Their Holt (H) is linked to their capital only through Eastmark (E). Attack Eastmark with your River 6.',
    want: E.mv(P('E'), C('River', 6)), reply: C('River', 3),
    done: 'Holt is now cut off: its border is dashed. A cut-off province scores nothing and cannot be attacked from. Your own chain is just as exposed.',
  },
  {
    title: 'Reading the cards',
    spec: {
      owner: own(['I'], []), voids: [0, 1], hands: [H(C('Wood', 2), C('Peak', 5)), H(C('Peak', 6), C('River', 3))],
      played: H(C('Wood', 6), C('Wood', 5), C('Field', 4), C('River', 6), C('Field', 2), C('River', 5)),
      shown: [H(C('Wood', 6), C('Wood', 5), C('River', 6)), H(C('Field', 4), C('Field', 2), C('River', 5))],
    },
    say: 'Tap Cards: earlier they could not follow a Wood lead, so they have none. Fenwick (F) is open ground, with no trump. Attack Fenwick with your Wood 2.',
    want: E.mv(P('F'), C('Wood', 2)), reply: C('River', 3), cards: true,
    done: 'A 2 won, because they could neither follow suit nor trump. Your Peak 5 would have lost to their 6. Knowing who is out of what is half the game.',
  },
];

export function tutorialScreen(back) {
  let li = 0, s = null, waiting = false, alive = true;
  const L = () => LESSONS[li];
  const view = gameView({
    onMove: play,
    allowMove: (m) => !waiting && m === L().want,
    mid: () => [h('b', null, `${li + 1}/${LESSONS.length}`), 'lesson'],
  });
  let text = '';
  view.counts = true;
  view.panel = () => [h('p', { class: 'big', style: 'font-weight:500' }, text)];
  view.actions = () => (waiting
    ? [btn(li === LESSONS.length - 1 ? 'Finish' : 'Next', advance, 'primary')]
    : L().cards ? [h('button', { class: 'btn', onclick: view.openCards }, 'Cards')] : []);

  function begin() {
    s = E.buildPosition(L().spec);
    if (L().north != null) E.applyMove(s, L().north);
    waiting = false; view.locked = false; view.busy = false;
    text = L().say;
    view.set(E.viewFor(s, 0));
    view.hints = { prov: E.mvProv(L().want), card: E.mvCard(L().want) };
    view.say(L().title);
    view.refresh();
  }
  async function play(m) {
    view.busy = true;
    let ev = E.applyMove(s, m);
    view.set(E.viewFor(s, 0), { trick: ev.type === 'trick' ? ev : null });
    if (L().reply != null) {
      view.say(describeEvent(ev, s));
      await wait(animMs() + 500);
      if (!alive) return;
      ev = E.applyMove(s, E.mv(E.mvProv(m), L().reply));
      view.set(E.viewFor(s, 0), { trick: ev });
    }
    if (ev.before !== ev.after) view.map.flash(ev.prov);
    view.say(describeEvent({ ...ev, handEnd: null }, s));
    waiting = true; view.locked = true; view.busy = false;
    text = L().done;
    await wait(animMs());
    if (alive) view.refresh();
  }
  function advance() {
    if (li + 1 < LESSONS.length) { li++; begin(); return; }
    store.data.tenace.tutorialDone = true; store.save();
    finish();
  }
  function finish() {
    show(h('div', null,
      header('You know the rules'),
      h('div', { class: 'scroll stack' },
        h('div', { class: 'hero' }, h('h1', null, 'Ready.'), h('p', null, 'A game is three hands of ten cards, fought over one map that carries on from hand to hand.')),
        h('div', { class: 'card' }, h('h2', null, 'Scoring'),
          h('p', null, 'When a hand ends, each player scores one point per supplied province. After three hands the higher total wins. If it is level, the player who did not lead the first hand wins.')),
        h('div', { class: 'card' }, h('h2', null, 'The deal is balanced'),
          h('p', null, 'Both players always get the same number of 6s and the same number of 5s. If you hold two 6s, so do they. Four cards are left out of every deal.')),
        h('div', { class: 'card' }, h('h2', null, 'Two habits to start with'),
          h('p', null, 'Before you lead, think about who will lead the trick after. And keep a card for the province that links your land together.')),
        btn('Back to Tenace', back, 'primary'))));
  }

  show(h('div', null, header('Tutorial', { back }), view.el), () => { alive = false; });
  begin();
}
