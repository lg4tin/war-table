// Pretext — interactive tutorial. Five tiny positions, each taught by making the move.
import { h, store, show, header, btn, wait, animMs } from '../lib.js';
import * as E from './engine.js';
import { gameView, describeEvent } from './view.js';

const S = (r, c) => ({ owner: 0, at: E.cellAt(r, c) });
const Nn = (r, c) => ({ owner: 1, at: E.cellAt(r, c) });
const st = (l) => E.LETTERS.indexOf(l);
const M = (...ls) => E.maskOf(ls.map(st));
const at = (l) => E.SITES[st(l)];
const MINE = M('E', 'G', 'H');

const LESSONS = [
  {
    title: 'Moving',
    spec: { pieces: [S(6, 3), Nn(0, 3)], hands: [MINE, M('B', 'C', 'F')], ply: 10 },
    say: 'A piece slides up to three squares in a straight line, never diagonally. The filled squares are your secret sites. Tap your piece, then slide it three squares up onto E.',
    want: E.mv(E.cellAt(6, 3), at('E')),
    done: 'Only you can see which sites are yours. To your opponent all nine look the same.',
  },
  {
    title: 'Capturing',
    spec: { pieces: [S(3, 2), S(6, 3), Nn(3, 3), Nn(0, 0)], hands: [MINE, M('B', 'C', 'F')], ply: 10 },
    say: 'A piece is removed when the enemies beside it outnumber the friends beside it by two. Their piece already has one of yours next to it. Bring a second one up beside it.',
    want: E.mv(E.cellAt(6, 3), E.cellAt(4, 3)),
    done: 'Only squares sharing an edge count. A friend beside a piece cancels one attacker, so pieces in pairs are hard to take.',
  },
  {
    title: 'The count',
    spec: { pieces: [S(4, 1), S(4, 4), Nn(2, 1), Nn(0, 5)], hands: [MINE, M('B', 'C', 'F')], ply: 4 },
    say: 'After every three moves each there is a count: one point for each of your own sites you are standing on. You are on G. Step onto H before the count.',
    want: E.mv(E.cellAt(4, 4), at('H')),
    reply: E.mv(E.cellAt(0, 5), at('C')),
    done: 'You scored 2, and so did they. You are told only their total. But they stood on exactly two sites, B and C, and scored 2, so both must be theirs.',
  },
  {
    title: 'Reading the counts',
    spec: {
      pieces: [S(4, 1), S(4, 5), Nn(2, 5), Nn(1, 0)], hands: [MINE, M('C', 'D', 'F')], ply: 13, score: [4, 1],
      counts: [{ ply: 6, eff: [M('G', 'H'), M('A', 'C')], delta: [2, 1] }, { ply: 12, eff: [M('G', 'H'), M('A')], delta: [2, 0] }],
    },
    say: 'Open Counts. At count 1 they stood on A and C and scored 1. At count 2 they stood on A alone and scored 0. So A is not theirs, and C is. Tap Accuse and name C.',
    want: E.ACCUSE + st('C'), tools: true,
    done: 'C is burned and will never score for them again. You get one accusation per game and a wrong one costs 3 points, so name a site only when the counts prove it.',
  },
  {
    title: 'Blocking',
    spec: {
      pieces: [S(3, 2), S(4, 1), Nn(2, 0), Nn(0, 4)], hands: [MINE, M('C', 'D', 'F')], ply: 16, score: [2, 2],
      burned: [0, M('C')], accused: [M('C'), 0],
      counts: [{ ply: 6, eff: [M('G'), M('D')], delta: [1, 1] }, { ply: 12, eff: [M('G'), M('D')], delta: [1, 1] }],
    },
    say: 'Your accusation is spent, but the log shows D is theirs too, and a piece of theirs is about to step back onto it. A site cannot score while you are standing on it. Slide onto D first.',
    want: E.mv(E.cellAt(3, 2), at('D')),
    reply: E.mv(E.cellAt(0, 4), E.cellAt(1, 4)),
    done: 'They scored nothing at this count. Blocking lasts as long as your piece survives there, so support it.',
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
  view.panel = () => [h('p', { class: 'big', style: 'font-weight:500' }, text), L().tools && !waiting ? view.toolsRow() : null];
  view.actions = () => (waiting ? [btn(li === LESSONS.length - 1 ? 'Finish' : 'Next', advance, 'primary')] : []);

  function begin() {
    s = E.buildPosition(L().spec);
    s.hand[1] = L().spec.hands[1];
    waiting = false; view.locked = false; view.busy = false;
    text = L().say;
    view.set(E.viewFor(s, 0), { instant: true });
    view.hints = E.isAccuse(L().want) ? null : [E.mvFrom(L().want)];
    view.say(L().title);
    view.refresh();
  }
  async function play(m) {
    view.busy = true;
    let ev = E.applyMove(s, m);
    view.set(E.viewFor(s, 0), { last: E.isAccuse(m) ? null : [E.mvFrom(m), E.mvTo(m)] });
    for (const x of ev.captured) view.board.flash(x.at);
    view.say(describeEvent(ev, s) || L().title);
    if (L().reply) {
      await wait(animMs() + 450);
      if (!alive) return;
      ev = E.applyMove(s, L().reply);
      view.set(E.viewFor(s, 0), { last: [E.mvFrom(L().reply), E.mvTo(L().reply)] });
      view.say(describeEvent(ev, s));
    }
    waiting = true; view.locked = true; view.busy = false;
    text = L().done;
    await wait(animMs());
    if (alive) view.refresh();
  }
  function advance() {
    if (li + 1 < LESSONS.length) { li++; begin(); return; }
    store.data.pretext.tutorialDone = true; store.save();
    finish();
  }
  function finish() {
    show(h('div', null,
      header('You know the rules'),
      h('div', { class: 'scroll stack' },
        h('div', { class: 'hero' }, h('h1', null, 'Ready.'), h('p', null, 'A game is eight counts, 24 moves each. Higher score wins.')),
        h('div', { class: 'card' }, h('h2', null, 'The same reading works against you'),
          h('p', null, 'If you stand only on your own sites, the counts give them away. A spare piece on a site that is not yours keeps your opponent guessing, and may be sitting on one of theirs.')),
        h('div', { class: 'card' }, h('h2', null, 'Your notebook'),
          h('p', null, 'Under the board, tap a letter in the Theirs? row to mark what you have worked out. It is only a note to yourself.')),
        h('div', { class: 'card' }, h('h2', null, 'Two small rules'),
          h('p', null, 'The first move of the game may slide only two squares. If the final scores are level, the player standing on more sites wins.')),
        btn('Back to Pretext', back, 'primary'))));
  }

  show(h('div', null, header('Tutorial', { back }), view.el), () => { alive = false; });
  begin();
}
