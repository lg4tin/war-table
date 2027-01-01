// Pretext — screens: menu, level select, play, review, puzzles, stats.
import { h, store, show, header, sheet, btn, iconBtn, segmented, wait, animMs } from '../lib.js';
import * as E from './engine.js';
import { LEVELS } from './ai.js';
import { compute } from './tasks.js';
import { gameView, describeEvent } from './view.js';
import { PUZZLES, puzzleState, goalText } from './puzzles.js';
import { makeNode } from './solver.js';
import { tutorialScreen } from './tutorial.js';
import { rulesScreen } from './rules.js';

const P = () => store.data.pretext;
let goHome = () => {};
let token = 0; // invalidates async work when the screen changes
const leave = () => { token++; };

const REASONS = {
  score: ['You scored more.', 'They scored more.'],
  sites: ['Scores were level, and you stand on more sites.', 'Scores were level, and they stand on more sites.'],
  pieces: ['Scores and sites were level, and you have more pieces.', 'Scores and sites were level, and they have more pieces.'],
  second: ['Everything was level, so the tie goes to you for moving second.', 'Everything was level, so the tie goes to them for moving second.'],
  elimination: ['You captured every piece.', 'All your pieces were captured.'],
  resign: ['', 'You resigned.'],
};
const lastCells = (m) => (m == null || m < 0 || E.isAccuse(m) ? null : [E.mvFrom(m), E.mvTo(m)]);
const letters = (mask) => { const a = E.sitesOf(mask).map((i) => E.LETTERS[i]); return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || 'none'; };
const handRow = (mask, cls = '') => h('div', { class: 'hand ' + cls }, E.sitesOf(mask).map((i) => h('b', null, E.LETTERS[i])));

// ---------- menu ----------
export function pretextMenu(home) {
  if (typeof home === 'function') goHome = home;
  const c = P();
  const solved = PUZZLES.filter((p) => c.solved[p.id]).length;
  show(h('div', null,
    header('Pretext', { back: goHome }),
    h('div', { class: 'scroll stack' },
      c.current ? h('button', { class: 'btn primary', onclick: () => playScreen(c.current) }, `Continue game · ${LEVELS[c.current.level - 1].name}`) : null,
      !c.tutorialDone ? h('button', { class: 'btn primary', onclick: () => tutorialScreen(pretextMenu) }, 'Learn to play') : null,
      card('Play the computer', 'Five levels, from Recruit to Marshal.', levelScreen),
      card('Puzzles', 'Captures, deductions and last-move wins.', puzzleList, `${solved}/${PUZZLES.length}`),
      c.tutorialDone ? card('Tutorial', 'Learn the rules by playing. Five minutes.', () => tutorialScreen(pretextMenu)) : null,
      card('Rules', 'A short reference.', () => rulesScreen(pretextMenu)),
      card('Stats & past games', 'Wins per level, and games to replay.', statsScreen))), leave);
}

function card(title, text, onclick, meta) {
  return h('button', { class: 'card', onclick }, meta ? h('span', { class: 'meta' }, meta) : null, h('h2', null, title), h('p', null, text));
}

// ---------- level select ----------
function levelScreen() {
  const c = P();
  let level = c.level, first = c.first;
  const list = h('div', { class: 'stack' });
  const draw = () => list.replaceChildren(...LEVELS.map((L) => {
    const st = c.stats[L.id] || { w: 0, l: 0, d: 0 };
    const played = st.w + st.l + st.d;
    return h('button', { class: 'card' + (L.id === level ? ' selected' : ''), onclick: () => { level = L.id; draw(); } },
      h('span', { class: 'meta' }, played ? `${st.w} won / ${played}` : 'new'),
      h('h2', null, `${L.id}. ${L.name}`), h('p', null, L.blurb));
  }));
  draw();
  show(h('div', null,
    header('Choose opponent', { back: pretextMenu }),
    h('div', { class: 'scroll stack' }, list,
      h('div', { class: 'label' }, 'Who moves first'),
      segmented([['you', 'You'], ['ai', 'Computer'], ['alt', 'Alternate']], first, (x) => { first = x; })),
    h('div', { class: 'actions' }, btn('Deal and start', () => {
      c.level = level; c.first = first;
      const seed = (Date.now() % 2147483647) >>> 0;
      const game = {
        level, first: first === 'you' ? 0 : first === 'ai' ? 1 : c.games % 2,
        hands: E.deal(E.mulberry32(seed)), moves: [], seed, date: Date.now(), notes: new Array(E.NUM_SITES).fill(0),
      };
      c.current = game; store.save();
      playScreen(game);
    }, 'primary'))), leave);
}

// ---------- play ----------
function replay(game, upTo = game.moves.length) {
  const s = E.newGame({ hands: game.hands, first: game.first });
  let ev = null;
  for (let i = 0; i < upTo; i++) ev = E.applyMove(s, game.moves[i]);
  return { s, ev };
}

function playScreen(game) {
  let my = 0;
  const c = P();
  let { s, ev } = replay(game);
  const view = gameView({
    onMove: (m) => { doMove(m); next(); },
    onNotes: (notes) => { game.notes = notes.slice(); store.save(); },
  });
  view.notes = (game.notes || new Array(E.NUM_SITES).fill(0)).slice();
  view.actions = () => [h('button', { class: 'btn', onclick: menu }, 'Menu')];

  function doMove(m) {
    ev = E.applyMove(s, m);
    game.moves.push(m);
    view.set(E.viewFor(s, 0), { last: lastCells(m) });
    for (const x of ev.captured) view.board.flash(x.at);
    for (const x of ev.lost) view.board.flash(x.at);
    store.save();
  }

  async function next() {
    if (s.winner !== E.NONE) return finish();
    const note = describeEvent(ev, s);
    if (s.turn === 0) {
      let prompt = 'Your move.';
      if (s.ply === 0) prompt = `Your sites are ${letters(s.hand[0])}. You move first: two squares at most this once.`;
      else if (s.ply === 1) prompt = `Your sites are ${letters(s.hand[0])}. Your move.`;
      view.busy = false; view.say(note && s.ply > 1 ? note + ' ' + prompt : prompt); view.refresh(); return;
    }
    view.busy = true; view.refresh();
    view.say(note || (s.ply === 0 ? `Your sites are ${letters(s.hand[0])}.` : 'Thinking'));
    view.el.querySelector('.status').append(' ', h('span', { class: 'thinking' }));
    const [m] = await Promise.all([
      compute({ kind: 'aiMove', view: E.viewFor(s, 1), me: 1, level: game.level, seed: game.seed + s.ply * 7919 }),
      wait(animMs() + (ev && ev.count ? 1100 : 350)),
    ]);
    if (my !== token || s.winner !== E.NONE) return;
    doMove(m);
    await wait(animMs());
    if (my !== token) return;
    next();
  }

  function finish(resigned) {
    view.busy = false; view.reveal = s.hand[1]; view.refresh();
    const won = s.winner === 0;
    const reason = resigned ? 'resign' : s.reason;
    if (c.current === game) {
      c.current = null;
      const st = c.stats[game.level] || (c.stats[game.level] = { w: 0, l: 0, d: 0 });
      if (won) st.w++; else st.l++;
      c.games++;
      c.history.unshift({ ...game, result: won ? 'win' : 'loss', reason, score: s.score.slice() });
      c.history.length = Math.min(c.history.length, 30);
      store.save();
    }
    const title = won ? 'Victory' : 'Defeat';
    const why = REASONS[reason][won ? 0 : 1];
    view.say(`${title}. ${why}`);
    view.actions = () => [btn('Review', () => reviewScreen(c.history[0] || game, pretextMenu)), btn('New game', levelScreen, 'primary')];
    view.refresh();
    sheet((close) => [
      h('h2', null, title),
      h('p', null, `${why} Final score ${s.score[0]}–${s.score[1]}. Their sites were:`),
      handRow(s.hand[1], 'n'),
      h('div', { class: 'stack', style: 'margin-top:14px' },
        btn('Play again', () => { close(); levelScreen(); }, 'primary'),
        h('div', { class: 'row' },
          btn('Review game', () => { close(); reviewScreen(c.history[0] || game, pretextMenu); }),
          btn('See the board', close))),
    ]);
  }

  function menu() {
    sheet((close) => [
      h('h2', null, 'Paused'),
      h('p', null, `${LEVELS[game.level - 1].name} · your game is saved automatically.`),
      h('div', { class: 'stack' },
        btn('Resume', close, 'primary'),
        btn('Rules', () => { close(); rulesScreen(() => playScreen(game)); }),
        btn('Save and leave', () => { close(); pretextMenu(); }),
        btn('Delete game', () => {
          close();
          sheet((shut) => [
            h('h2', null, 'Delete this game?'),
            h('p', null, 'It will be removed and will not count in your stats. To end it as a loss instead, use Resign.'),
            h('div', { class: 'row' }, btn('Keep playing', shut), btn('Delete', () => {
              shut();
              if (store.data.pretext.current === game) { store.data.pretext.current = null; store.save(); }
              pretextMenu();
            }, 'danger')),
          ]);
        }),
        btn('Resign', () => {
          close();
          if (s.winner === E.NONE) { s.winner = 1; s.reason = 'resign'; finish(true); }
        }, 'danger')),
    ]);
  }

  show(h('div', null,
    header('Pretext', { back: pretextMenu, sub: `vs ${LEVELS[game.level - 1].name}`, right: iconBtn('help', 'Rules', () => rulesScreen(() => playScreen(game))) }),
    view.el), leave);
  my = ++token;
  view.set(E.viewFor(s, 0), { last: lastCells(game.moves[game.moves.length - 1]), instant: true });
  next();
}

// ---------- review ----------
function reviewScreen(game, back) {
  const frames = [];
  {
    const s = E.newGame({ hands: game.hands, first: game.first });
    frames.push({ s: E.cloneState(s), ev: null, m: null });
    for (const m of game.moves) { const ev = E.applyMove(s, m); frames.push({ s: E.cloneState(s), ev, m }); }
  }
  let i = frames.length - 1;
  const view = gameView({ onMove: () => {}, mid: () => [h('b', null, `${i}/${frames.length - 1}`), 'step'] });
  view.reveal = game.hands[1]; view.locked = true;
  view.panel = () => [
    h('div', { class: 'hand n' }, 'Their sites', E.sitesOf(game.hands[1]).map((x) => h('b', null, E.LETTERS[x]))),
    h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: view.openLog }, `Counts (${frames[i].s.counts.length})`)),
  ];
  const go = (n) => { i = Math.max(0, Math.min(frames.length - 1, n)); draw(); };
  const nav = (name, label, fn) => { const b = iconBtn(name, label, fn); b.classList.add('btn'); return b; };
  view.actions = () => [
    nav('first', 'Start', () => go(0)), nav('prev', 'Back one move', () => go(i - 1)),
    nav('next', 'Forward one move', () => go(i + 1)), nav('last', 'End', () => go(frames.length - 1)),
  ];
  function draw() {
    const f = frames[i];
    view.set(f.s, { last: lastCells(f.m) });
    let text = i === 0 ? 'Starting positions.' : describeEvent(f.ev, f.s) || (f.ev.player === 0 ? 'You moved.' : 'They moved.');
    if (i === frames.length - 1 && game.result) text += game.result === 'win' ? ' You won.' : ' You lost.';
    view.say(text);
  }
  show(h('div', null, header('Review', { back: back || statsScreen, sub: `vs ${LEVELS[game.level - 1].name} · both hands shown` }), view.el), leave);
  draw();
}

// ---------- puzzles ----------
function puzzleList() {
  const c = P();
  const firstOpen = PUZZLES.findIndex((p) => !c.solved[p.id]);
  show(h('div', null,
    header('Puzzles', { back: pretextMenu, sub: `${PUZZLES.filter((p) => c.solved[p.id]).length} of ${PUZZLES.length} solved` }),
    h('div', { class: 'scroll stack' },
      h('p', { style: 'margin:0;color:var(--muted)' }, 'Every puzzle has exactly one first move that is guaranteed: it works whatever their hidden sites are, and whatever they reply.'),
      h('div', { class: 'grid' }, PUZZLES.map((p, i) =>
        h('button', { class: 'tile' + (c.solved[p.id] ? ' done' : i === firstOpen ? ' next' : ''), 'aria-label': `Puzzle ${i + 1}`, onclick: () => puzzleScreen(i) }, i + 1))))), leave);
}

function puzzleScreen(index) {
  let my = 0;
  const c = P();
  const PZ = PUZZLES[index];
  const { state: start, goal } = puzzleState(PZ);
  const late = goal.type === 'win' || goal.type === 'count';
  let cur, stack, solved, failed, offTrack;
  const view = gameView({
    onMove: play,
    mid: () => [h('b', null, Math.max(0, cur.n)), cur.n === 1 ? 'move left' : 'moves left'],
  });
  view.noSlides = goal.type === 'accuse';
  view.noAccuse = goal.type === 'capture';
  view.panel = () => [
    h('p', { class: 'big' }, goalText(PZ)),
    solved ? h('p', null, PZ.note) : offTrack && !failed ? h('p', { class: 'verdict bad' }, 'Not guaranteed any more. Undo and look again.') : null,
    solved ? null : view.notesRow(),
    solved ? null : view.toolsRow(),
  ];
  view.actions = () => (solved
    ? [btn('All puzzles', puzzleList), index + 1 < PUZZLES.length ? btn('Next puzzle', () => puzzleScreen(index + 1), 'primary') : btn('Done', puzzleList, 'primary')]
    : [h('button', { class: 'btn', disabled: stack.length === 0 || view.busy, onclick: undo }, 'Undo'),
      h('button', { class: 'btn', disabled: view.busy, onclick: reset }, 'Restart'),
      h('button', { class: 'btn', disabled: view.busy || failed, onclick: hint }, 'Hint')]);

  const intro = () => (goal.type === 'accuse' ? 'Read the counts, then accuse.' : 'Your move.');
  function reset() {
    cur = { node: makeNode(start), n: goal.moves };
    stack = []; solved = false; failed = false; offTrack = false;
    view.busy = false; view.locked = false;
    view.set(cur.node.s, { instant: true });
    view.say(intro());
  }
  function undo() {
    if (!stack.length) return;
    const prev = stack.pop();
    cur = prev.cur; offTrack = prev.offTrack; failed = false; solved = false; view.locked = false;
    view.set(cur.node.s, { instant: true });
    view.say(intro());
  }
  async function hint() {
    if (offTrack) { view.say('This line no longer works. Undo first.'); return; }
    view.busy = true; view.refresh(); view.say('Looking');
    const wins = await compute({ kind: 'pzHint', goal, node: cur.node, n: cur.n });
    if (my !== token) return;
    view.busy = false;
    if (!wins.length) view.say('No guaranteed line from here. Undo.');
    else if (E.isAccuse(wins[0])) {
      const k = cur.node.worlds.length;
      view.say(goal.type === 'accuse' ? `${k} hands fit every count. One site is in all of them.` : 'The move is an accusation.');
    } else { view.hints = [E.mvFrom(wins[0])]; view.say('Start with the ringed piece.'); }
    view.refresh();
  }
  function conclude(status, text) {
    if (status === 'won') {
      solved = true; view.locked = true;
      c.solved[PZ.id] = true; store.save();
      view.say((text ? text + ' ' : '') + 'Solved.');
    } else {
      failed = true; view.locked = true;
      view.say((text ? text + ' ' : '') + 'That did not work. Undo or restart.');
    }
    view.busy = false; view.refresh();
  }
  async function play(m) {
    stack.push({ cur, offTrack });
    view.busy = true;
    const a = await compute({ kind: 'pzSouth', goal, node: cur.node, move: m, n: cur.n });
    if (my !== token) return;
    cur = { node: a.node, n: cur.n - 1 };
    if (!a.stillWinning) offTrack = true;
    view.set(cur.node.s, { last: lastCells(m) });
    for (const x of a.ev.captured) view.board.flash(x.at);
    const note = describeEvent(a.ev, cur.node.s);
    view.say(note);
    if (a.status !== 'open') return conclude(a.status, note);
    if (cur.n <= 0 && !late) return conclude('lost', note);
    view.busy = true; view.refresh();
    const [b] = await Promise.all([
      compute({ kind: 'pzNorth', goal, node: cur.node, n: cur.n }),
      wait(animMs() + 350),
    ]);
    if (my !== token) return;
    cur = { node: b.node, n: cur.n };
    view.set(cur.node.s, { last: lastCells(b.move) });
    for (const x of b.ev.captured) view.board.flash(x.at);
    const note2 = describeEvent(b.ev, cur.node.s);
    if (b.status !== 'open') return conclude(b.status, note2);
    if (cur.n <= 0) return conclude('lost', note2);
    view.busy = false;
    view.say((note2 || 'They moved.') + ' Your move.');
    view.refresh();
  }

  show(h('div', null, header(`Puzzle ${index + 1}`, { back: puzzleList, sub: PZ.title }), view.el), leave);
  my = ++token;
  reset();
}

// ---------- stats ----------
function statsScreen() {
  const c = P();
  const rows = LEVELS.map((L) => {
    const st = c.stats[L.id] || { w: 0, l: 0, d: 0 };
    const n = st.w + st.l + st.d;
    const seg = (cls, x) => (x ? h('i', { class: cls, style: `width:${(100 * x) / n}%` }) : null);
    return h('div', { class: 'statrow' },
      h('span', { class: 'name' }, L.name),
      h('span', { class: 'track' }, seg('w', st.w), seg('l', st.l)),
      h('span', { class: 'num' }, n ? `${st.w}W ${st.l}L` : 'no games'));
  });
  const solved = PUZZLES.filter((p) => c.solved[p.id]).length;
  const fmt = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const how = { score: 'On points', sites: 'On sites held', pieces: 'On pieces', second: 'Tie-break', elimination: 'Wiped out', resign: 'Resigned' };
  show(h('div', null,
    header('Stats', { back: pretextMenu }),
    h('div', { class: 'scroll stack' },
      h('div', { class: 'card' }, h('h2', null, 'Against the computer'), rows),
      h('div', { class: 'card' }, h('span', { class: 'meta' }, `${solved}/${PUZZLES.length}`), h('h2', null, 'Puzzles solved'),
        h('div', { class: 'statrow' }, h('span', { class: 'track' }, h('i', { class: 'w', style: `width:${(100 * solved) / PUZZLES.length}%` })))),
      h('div', { class: 'label' }, 'Past games'),
      c.history.length === 0 ? h('p', { style: 'color:var(--muted);margin:0 2px' }, 'Finished games appear here. Tap one to step through it with both hands shown.') : null,
      c.history.map((g) => card(
        `${g.result === 'win' ? 'Won' : 'Lost'} vs ${LEVELS[g.level - 1].name}`,
        `${how[g.reason] || ''} · score ${g.score[0]}–${g.score[1]} · ${g.moves.length} moves`,
        () => reviewScreen(g, statsScreen), fmt(g.date))))), leave);
}
