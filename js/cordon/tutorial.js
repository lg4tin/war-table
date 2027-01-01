// Cordon — interactive tutorial. Six tiny positions, each taught by making the move.
import { h, store, show, header, btn, wait, animMs } from '../lib.js';
import * as E from './engine.js';
import { boardView, describeEvent } from './view.js';

const S = (str, at) => ({ owner: 0, str, at });
const Nn = (str, at, lo) => ({ owner: 1, str, at, lo });
const others = (...alive) => [1, 2, 3, 4, 5, 6, 7, 8].filter((x) => !alive.includes(x));

const LESSONS = [
  {
    title: 'Moving and land',
    spec: { units: [S(4, [0, 1]), Nn(3, [0, -2])], ctrl: { 0: [[0, 2]] }, dead: { 1: others(3) } },
    steps: [{
      say: 'Each turn you move one unit one step. Tap your unit, then tap the gold-ringed town above it.',
      move: [[0, 1], [0, 0]],
      done: 'Every hex you were last to stand on is yours (the tinted trail). Gold rings are towns: after 24 moves each, whoever holds more towns wins.',
    }],
  },
  {
    title: 'Fighting',
    spec: { units: [S(6, [0, 1]), Nn(4, [0, 0])], ctrl: { 0: [[0, 2]], 1: [[0, -1], [0, -2]] }, dead: { 1: others(4) } },
    steps: [{
      say: 'To attack, move into an enemy unit. The higher strength wins and the loser is removed. Attack their 4 with your 6.',
      move: [[0, 1], [0, 0]],
      done: 'A tie goes to the defender, so attack only when you are strictly higher.',
    }],
  },
  {
    title: 'Support',
    spec: {
      units: [S(3, [0, 1]), S(2, [-1, 1]), S(1, [1, 0]), Nn(4, [0, 0])],
      ctrl: { 0: [[0, 2], [-1, 2], [1, 1], [1, 2]], 1: [[0, -1], [0, -2]] }, dead: { 1: others(4) },
    },
    steps: [{
      say: 'Your 3 is weaker than their 4. But each of your other units touching the target adds +1. With two helpers it is 3 + 2 = 5. Attack with the 3.',
      move: [[0, 1], [0, 0]],
      done: 'Support works for the defender too: enemy units touching the target add +1 to its defence. Formation beats raw strength.',
    }],
  },
  {
    title: 'Hidden strengths',
    spec: {
      units: [S(3, [-1, 1]), S(6, [0, 2]), Nn(2, [-1, 0]), Nn(7, [1, -1], 5)],
      ctrl: { 0: [[-1, 2]], 1: [[0, -1], [0, -2], [-1, -1], [1, -2]] }, dead: { 1: others(2, 7) },
    },
    steps: [{
      say: 'Enemy strengths are hidden. Two are left here: a 2 and a 7 (see the Enemy row). One unit already won a fight proving it is at least 5, so it must be the 7, and the other is the 2. Attack the 2 with your 3.',
      move: [[-1, 1], [-1, 0]],
      done: 'The loser of a fight is revealed; the winner stays hidden, but everyone learns the least it could be. Tap any enemy unit to see what it could still be.',
    }],
  },
  {
    title: 'Supply',
    spec: {
      units: [S(1, [1, 0]), S(2, [0, 2]), Nn(8, [0, 1])],
      ctrl: { 0: [[1, 1], [1, 2]], 1: [[0, 0], [0, -1], [0, -2]] }, dead: { 1: others(8) },
    },
    steps: [{
      say: 'Their 8 cannot be beaten head-on. But a unit needs an unbroken chain of its own hexes back to its depot. Step your 1 onto their trail to cut it.',
      move: [[1, 0], [0, 0]],
      done: 'Cut off! The dashed outline means the 8 now fights at 0 and gives no support.',
    }, {
      say: 'Now attack the stranded 8 with your 2.',
      move: [[0, 2], [0, 1]],
      done: 'Guard your own trails, and look for theirs. Cut-off towns and land do not count for their owner either.',
    }],
  },
  {
    title: 'The depot',
    spec: {
      units: [S(4, [0, -2]), Nn(6, [2, -2])],
      ctrl: { 0: [[0, 2], [0, 1], [0, 0], [0, -1]], 1: [[1, -2], [1, -3]] }, dead: { 1: others(6) },
    },
    steps: [{
      say: 'The square at the top is the enemy depot. Walk a supplied unit into it and you win at once. Do it now.',
      move: [[0, -2], [0, -3]],
      done: 'That is the whole game: take the depot, destroy every enemy unit, or hold more towns after 24 moves each (if towns are level, more land wins).',
    }],
  },
];

export function tutorialScreen(back) {
  let li = 0, si = 0, s = null, waiting = false, alive = true;
  const want = () => {
    const st = LESSONS[li].steps[si];
    return E.mv(E.cellAt(...st.move[0]), E.cellAt(...st.move[1]));
  };
  const view = boardView({
    onMove: play,
    allowMove: (m) => !waiting && m === want(),
    mid: () => [h('b', null, `${li + 1}/${LESSONS.length}`), 'lesson'],
  });
  let text = '';
  view.quiet = true;
  view.panel = () => [h('p', { class: 'big', style: 'font-weight:500' }, text)];
  view.actions = () => (waiting ? [btn(li === LESSONS.length - 1 && si === LESSONS[li].steps.length - 1 ? 'Finish' : 'Next', advance, 'primary')] : []);

  function begin() {
    const L = LESSONS[li];
    if (si === 0) { s = E.buildPosition({ ...L.spec, ply: 10, maxPly: 200 }); view.set(s, { instant: true }); }
    waiting = false;
    text = L.steps[si].say;
    view.hints = [E.cellAt(...L.steps[si].move[0])];
    view.say(L.title);
    view.refresh();
  }
  async function play(m) {
    const ev = E.applyMove(s, m);
    if (s.winner === E.NONE) s.turn = 0;
    waiting = true;
    view.set(s, { last: [E.mvFrom(m), E.mvTo(m)] });
    if (ev.type === 'attack') view.board.flash(ev.to);
    view.locked = true;
    text = LESSONS[li].steps[si].done;
    view.say(describeEvent(ev, s) || LESSONS[li].title);
    await wait(animMs());
    if (alive) view.refresh();
  }
  function advance() {
    view.locked = false;
    if (si + 1 < LESSONS[li].steps.length) { si++; begin(); return; }
    if (li + 1 < LESSONS.length) { li++; si = 0; begin(); return; }
    store.data.cordon.tutorialDone = true; store.save();
    finish();
  }
  function finish() {
    const el2 = h('div', null,
      header('You know the rules'),
      h('div', { class: 'scroll stack' },
        h('div', { class: 'hero' }, h('h1', null, 'Ready.'), h('p', null, 'Before each game you secretly arrange your eight units, strengths 1 to 8. The enemy sees eight identical pieces, and that is all you see of theirs.')),
        h('div', { class: 'card' }, h('h2', null, 'One opening rule'),
          h('p', null, 'Moving first is an advantage, so whoever moves second starts with a double move: two different units, one step each.')),
        h('div', { class: 'card' }, h('h2', null, 'Three habits to start with'),
          h('p', null, 'Keep units side by side so they support each other. Keep a unit near your depot. And before every attack, read the preview: it shows exactly which enemy strengths you would beat.')),
        btn('Back to Cordon', back, 'primary')));
    show(el2);
  }

  const el = h('div', null, header('Tutorial', { back }), view.el);
  show(el, () => { alive = false; });
  begin();
}
