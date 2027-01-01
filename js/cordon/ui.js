// Cordon — screens: menu, level select, setup, play, review, puzzles, stats.
import { h, store, show, header, sheet, btn, iconBtn, segmented, wait, animMs } from '../lib.js';
import * as E from './engine.js';
import { LEVELS, chooseSetup, SETUP_STYLES } from './ai.js';
import { compute } from './tasks.js';
import { boardView, describeEvent } from './view.js';
import { createBoard } from './board.js';
import { PUZZLES, puzzleState, goalText } from './puzzles.js';
import { initialWorlds, goalStatus } from './solver.js';
import { tutorialScreen } from './tutorial.js';
import { rulesScreen } from './rules.js';

const C = () => store.data.cordon;
let goHome = () => {};
let token = 0; // invalidates async work when the screen changes
const leave = () => { token++; };

const REASONS = {
  depot: ['You took their depot.', 'They took your depot.'],
  elimination: ['Every enemy unit is destroyed.', 'All your units are destroyed.'],
  towns: ['You hold more towns.', 'They hold more towns.'],
  territory: ['Towns were level; you hold more land.', 'Towns were level; they hold more land.'],
  resign: ['', 'You resigned.'],
};

// ---------- menu ----------
export function cordonMenu(home) {
  if (typeof home === 'function') goHome = home;
  const c = C();
  const solved = PUZZLES.filter((p) => c.solved[p.id]).length;
  const el = h('div', null,
    header('Cordon', { back: goHome }),
    h('div', { class: 'scroll stack' },
      c.current ? h('button', { class: 'btn primary', onclick: () => playScreen(c.current) }, `Continue game · ${LEVELS[c.current.level - 1].name}`) : null,
      !c.tutorialDone ? h('button', { class: 'btn primary', onclick: () => tutorialScreen(cordonMenu) }, 'Learn to play') : null,
      card('Play the computer', 'Five levels, from Recruit to Marshal.', levelScreen),
      card('Puzzles', 'Forced wins from real positions.', puzzleList, `${solved}/${PUZZLES.length}`),
      c.tutorialDone ? card('Tutorial', 'Learn the rules by playing. Five minutes.', () => tutorialScreen(cordonMenu)) : null,
      card('Rules', 'A short reference.', () => rulesScreen(cordonMenu)),
      card('Stats & past games', 'Wins per level, and games to replay.', statsScreen)));
  show(el, leave);
}

function card(title, text, onclick, meta) {
  return h('button', { class: 'card', onclick }, meta ? h('span', { class: 'meta' }, meta) : null, h('h2', null, title), h('p', null, text));
}

// ---------- level select ----------
function levelScreen() {
  const c = C();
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
  const el = h('div', null,
    header('Choose opponent', { back: cordonMenu }),
    h('div', { class: 'scroll stack' }, list,
      h('div', { class: 'label' }, 'Who moves first'),
      segmented([['you', 'You'], ['ai', 'Computer'], ['alt', 'Alternate']], first, (x) => { first = x; })),
    h('div', { class: 'actions' }, btn('Set up your units', () => {
      c.level = level; c.first = first; store.save();
      setupScreen(level, first === 'you' ? 0 : first === 'ai' ? 1 : c.games % 2);
    }, 'primary')));
  show(el, leave);
}

// ---------- setup ----------
function setupScreen(level, first) {
  const c = C();
  let setup = E.isPermutation(c.lastSetup) ? c.lastSetup.slice() : [5, 7, 6, 3, 8, 2, 4, 1];
  let sel = -1, styleIdx = -1;
  const rng = E.mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
  const status = h('div', { class: 'status' });
  const board = createBoard((cell) => {
    const slot = E.START[0].indexOf(cell);
    if (slot < 0) { sel = -1; }
    else if (sel < 0) sel = slot;
    else if (sel === slot) sel = -1;
    else { [setup[sel], setup[slot]] = [setup[slot], setup[sel]]; sel = -1; }
    draw();
  });
  const draw = () => {
    const s = E.buildPosition({ units: setup.map((str, i) => ({ owner: 0, str, at: E.START[0][i] })) });
    s.ctrl[E.DEPOT[1]] = 1;
    board.update({ state: s, label: (id) => String(s.str[id]), selected: sel >= 0 ? E.START[0][sel] : -1 });
    status.textContent = sel >= 0 ? 'Now tap the unit to swap it with.' : 'Tap two units to swap them.';
  };
  draw();
  const el = h('div', null,
    header('Your setup', { back: levelScreen, sub: `vs ${LEVELS[level - 1].name} · ${first === 0 ? 'you move first' : 'computer moves first'}` }),
    h('div', { class: 'game' },
      h('div', { class: 'boardwrap' }, board.el), status,
      h('div', { class: 'panel' },
        h('p', null, 'The enemy sees eight identical units. Only you know which is which.'),
        h('div', { class: 'row' },
          btn('Shuffle', () => { setup = E.shuffled(setup, rng); sel = -1; draw(); }, 'small'),
          btn('Suggest', () => {
            styleIdx = (styleIdx + 1) % SETUP_STYLES.length;
            const w = SETUP_STYLES[styleIdx].w;
            const order = w.map((x, i) => [x + rng() * 0.9, i]).sort((a, b) => b[0] - a[0]);
            order.forEach(([, slot], rank) => { setup[slot] = 8 - rank; });
            sel = -1; draw();
            status.textContent = `Suggested: ${SETUP_STYLES[styleIdx].name}.`;
          }, 'small'))),
      h('div', { class: 'actions' }, btn('Start game', () => {
        c.lastSetup = setup.slice();
        const seed = (Date.now() % 2147483647) >>> 0;
        const game = { level, first, setup0: setup.slice(), setup1: chooseSetup(level, E.mulberry32(seed)), moves: [], seed, date: Date.now() };
        c.current = game; store.save();
        playScreen(game);
      }, 'primary'))));
  show(el, leave);
}

// ---------- play ----------
function replay(game, upTo = game.moves.length) {
  const s = E.newGame({ setup0: game.setup0, setup1: game.setup1, first: game.first });
  let ev = null;
  for (let i = 0; i < upTo; i++) ev = E.applyMove(s, game.moves[i]);
  return { s, ev };
}
const lastCells = (m) => (m == null || m === E.PASS ? null : [E.mvFrom(m), E.mvTo(m)]);

function playScreen(game) {
  let my = 0;
  const c = C();
  let { s, ev } = replay(game);
  const view = boardView({ onMove: (m) => { doMove(m); next(); } });
  view.actions = () => [h('button', { class: 'btn', onclick: menu }, 'Menu')];

  function doMove(m) {
    ev = E.applyMove(s, m);
    game.moves.push(m);
    view.set(s, { last: lastCells(m) });
    if (ev.type === 'attack') view.board.flash(ev.to);
    store.save();
  }

  async function next() {
    if (s.winner !== E.NONE) return finish();
    const note = describeEvent(ev, s);
    if (s.turn === 0) {
      const prompt = s.ply === 1 ? 'You move second, so your first turn is two moves.'
        : s.ply === 2 ? 'Now move a different unit.' : 'Your move.';
      view.busy = false; view.say(note && s.ply > 2 ? note + ' ' + prompt : prompt); view.refresh(); return;
    }
    view.busy = true; view.refresh();
    view.say(note || 'Thinking');
    statusThinking();
    const [m] = await Promise.all([
      compute({ kind: 'aiMove', view: E.viewFor(s, 1), me: 1, level: game.level, seed: game.seed + s.ply * 7919 }),
      wait(animMs() + 350),
    ]);
    if (my !== token || s.winner !== E.NONE) return;
    doMove(m);
    await wait(animMs());
    if (my !== token) return;
    next();
  }
  function statusThinking() {
    const st = view.el.querySelector('.status');
    st.append(' ', h('span', { class: 'thinking' }));
  }

  function finish(resigned) {
    view.busy = false; view.reveal = true; view.refresh();
    const won = s.winner === 0, draw = s.winner === E.DRAW;
    const reason = resigned ? 'resign' : s.reason;
    if (c.current === game) {
      c.current = null;
      const st = c.stats[game.level] || (c.stats[game.level] = { w: 0, l: 0, d: 0 });
      if (draw) st.d++; else if (won) st.w++; else st.l++;
      c.games++;
      const { towns, terr } = E.score(s);
      c.history.unshift({ ...game, result: draw ? 'draw' : won ? 'win' : 'loss', reason, towns, terr });
      c.history.length = Math.min(c.history.length, 30);
      store.save();
    }
    const { towns, terr } = E.score(s);
    const title = draw ? 'Draw' : won ? 'Victory' : 'Defeat';
    const why = draw ? 'Towns and land were exactly level.' : REASONS[reason][won ? 0 : 1];
    view.say(`${title}. ${why}`);
    view.actions = () => [btn('Review', () => reviewScreen(c.history[0] || game, cordonMenu)), btn('New game', levelScreen, 'primary')];
    view.refresh();
    sheet((close) => [
      h('h2', null, title),
      h('p', null, `${why} Towns ${towns[0]}–${towns[1]}, land ${terr[0]}–${terr[1]}. All strengths are now revealed.`),
      h('div', { class: 'stack' },
        btn('Play again', () => { close(); levelScreen(); }, 'primary'),
        h('div', { class: 'row' },
          btn('Review game', () => { close(); reviewScreen(c.history[0] || game, cordonMenu); }),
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
        btn('Save and leave', () => { close(); cordonMenu(); }),
        btn('Delete game', () => {
          close();
          sheet((shut) => [
            h('h2', null, 'Delete this game?'),
            h('p', null, 'It will be removed and will not count in your stats. To end it as a loss instead, use Resign.'),
            h('div', { class: 'row' }, btn('Keep playing', shut), btn('Delete', () => {
              shut();
              if (store.data.cordon.current === game) { store.data.cordon.current = null; store.save(); }
              cordonMenu();
            }, 'danger')),
          ]);
        }),
        btn('Resign', () => {
          close();
          if (s.winner === E.NONE) { s.winner = 1; s.reason = 'resign'; finish(true); }
        }, 'danger')),
    ]);
  }

  const el = h('div', null,
    header('Cordon', { back: cordonMenu, sub: `vs ${LEVELS[game.level - 1].name}`, right: iconBtn('help', 'Rules', () => rulesScreen(() => playScreen(game))) }),
    view.el);
  show(el, leave);
  my = ++token;
  view.set(s, { last: lastCells(game.moves[game.moves.length - 1]), instant: true });
  next();
}

// ---------- review ----------
function reviewScreen(game, back) {
  const frames = [];
  {
    const s = E.newGame({ setup0: game.setup0, setup1: game.setup1, first: game.first });
    frames.push({ s: E.cloneState(s), ev: null, m: null });
    for (const m of game.moves) { const ev = E.applyMove(s, m); frames.push({ s: E.cloneState(s), ev, m }); }
  }
  let i = frames.length - 1;
  const view = boardView({ onMove: () => {}, mid: () => [h('b', null, `${i}/${frames.length - 1}`), 'step'] });
  view.reveal = true; view.locked = true;
  const go = (n) => { i = Math.max(0, Math.min(frames.length - 1, n)); draw(); };
  const nav = (name, label, fn) => { const b = iconBtn(name, label, fn); b.classList.add('btn'); return b; };
  view.actions = () => [
    nav('first', 'Start', () => go(0)), nav('prev', 'Back one move', () => go(i - 1)),
    nav('next', 'Forward one move', () => go(i + 1)), nav('last', 'End', () => go(frames.length - 1)),
  ];
  function draw() {
    const f = frames[i];
    view.set(f.s, { last: lastCells(f.m) });
    let text = i === 0 ? 'Starting positions.' : describeEvent(f.ev, f.s) || (f.ev.player === 0 ? 'You moved.' : 'The enemy moved.');
    if (i === frames.length - 1 && game.result) text += game.result === 'draw' ? ' Draw.' : game.result === 'win' ? ' You won.' : ' You lost.';
    view.say(text);
  }
  const el = h('div', null, header('Review', { back: back || statsScreen, sub: `vs ${LEVELS[game.level - 1].name} · all strengths shown` }), view.el);
  show(el, leave);
  draw();
}

// ---------- puzzles ----------
function puzzleList() {
  const c = C();
  const firstOpen = PUZZLES.findIndex((p) => !c.solved[p.id]);
  const el = h('div', null,
    header('Puzzles', { back: cordonMenu, sub: `${PUZZLES.filter((p) => c.solved[p.id]).length} of ${PUZZLES.length} solved` }),
    h('div', { class: 'scroll stack' },
      h('p', { style: 'margin:0;color:var(--muted)' }, 'Every puzzle has a guaranteed solution: it works whatever the hidden units turn out to be, and whatever the enemy replies.'),
      h('div', { class: 'grid' }, PUZZLES.map((p, i) =>
        h('button', { class: 'tile' + (c.solved[p.id] ? ' done' : i === firstOpen ? ' next' : ''), 'aria-label': `Puzzle ${i + 1}`, onclick: () => puzzleScreen(i) }, i + 1)))));
  show(el, leave);
}

function puzzleScreen(index) {
  let my = 0;
  const c = C();
  const P = PUZZLES[index];
  const { state: start, goal } = puzzleState(P);
  let cur, stack, solved, failed, offTrack;
  const view = boardView({
    onMove: play,
    mid: () => [h('b', null, Math.max(0, cur.n)), cur.n === 1 ? 'move left' : 'moves left'],
  });
  view.flagged = goal.type === 'kill' ? goal.target : -1;
  view.panel = () => [
    h('p', { class: 'big' }, goalText(P)),
    solved ? h('p', null, P.note) : offTrack && !failed ? h('p', { class: 'verdict bad' }, 'Not guaranteed any more. Undo and look again.') : null,
    ...view.chipRows(),
  ];
  view.actions = () => (solved
    ? [btn('All puzzles', puzzleList), index + 1 < PUZZLES.length ? btn('Next puzzle', () => puzzleScreen(index + 1), 'primary') : btn('Done', puzzleList, 'primary')]
    : [h('button', { class: 'btn', disabled: stack.length === 0 || view.busy, onclick: undo }, 'Undo'),
      h('button', { class: 'btn', disabled: view.busy, onclick: reset }, 'Restart'),
      h('button', { class: 'btn', disabled: view.busy || failed, onclick: hint }, 'Hint')]);

  function reset() {
    cur = { state: E.cloneState(start), worlds: initialWorlds(start), n: goal.moves };
    stack = []; solved = false; failed = false; offTrack = false;
    view.busy = false; view.locked = false;
    view.set(cur.state, { instant: true });
    view.say('Your move.');
  }
  function undo() {
    if (!stack.length) return;
    const prev = stack.pop();
    cur = prev.cur; offTrack = prev.offTrack; failed = false; solved = false; view.locked = false;
    view.set(cur.state, { instant: true });
    view.say('Your move.');
  }
  async function hint() {
    if (offTrack) { view.say('This line no longer works. Undo first.'); return; }
    view.busy = true; view.refresh(); view.say('Looking');
    const wins = await compute({ kind: 'puzzleHint', goal, state: cur.state, worlds: cur.worlds, n: cur.n });
    if (my !== token) return;
    view.busy = false;
    view.hints = wins.length ? [E.mvFrom(wins[0])] : null;
    view.say(wins.length ? 'Start with the ringed unit.' : 'No guaranteed line from here. Undo.');
    view.refresh();
  }
  function conclude(status) {
    if (status === 'won') {
      solved = true; view.locked = true; view.reveal = false;
      c.solved[P.id] = true; store.save();
      view.say('Solved.');
    } else {
      failed = true; view.locked = true;
      view.say('That did not work. Undo or restart.');
    }
    view.busy = false; view.refresh();
  }
  async function play(m) {
    stack.push({ cur, offTrack });
    view.busy = true;
    const a = await compute({ kind: 'puzzleSouth', goal, state: cur.state, worlds: cur.worlds, move: m, n: cur.n });
    if (my !== token) return;
    cur = { state: a.state, worlds: a.worlds, n: cur.n - 1 };
    if (!a.stillWinning) offTrack = true;
    view.set(cur.state, { last: lastCells(m) });
    if (a.ev.type === 'attack') view.board.flash(a.ev.to);
    const note = describeEvent(a.ev, cur.state);
    view.say(note);
    let st = goalStatus(goal, cur.state);
    if (st !== 'open') return conclude(st);
    if (cur.n <= 0 && goal.type !== 'win') return conclude('lost');
    view.busy = true; view.refresh();
    const [b] = await Promise.all([
      compute({ kind: 'puzzleNorth', goal, state: cur.state, worlds: cur.worlds, n: cur.n }),
      wait(animMs() + 300),
    ]);
    if (my !== token) return;
    cur = { state: b.state, worlds: b.worlds, n: cur.n };
    view.set(cur.state, { last: lastCells(b.move) });
    if (b.ev.type === 'attack') view.board.flash(b.ev.to);
    st = goalStatus(goal, cur.state);
    if (st !== 'open') { view.say(describeEvent(b.ev, cur.state)); return conclude(st); }
    view.busy = false;
    view.say((describeEvent(b.ev, cur.state) || 'The enemy moved.') + ' Your move.');
    view.refresh();
  }

  const el = h('div', null, header(`Puzzle ${index + 1}`, { back: puzzleList, sub: P.title }), view.el);
  show(el, leave);
  my = ++token;
  reset();
}

// ---------- stats ----------
function statsScreen() {
  const c = C();
  const rows = LEVELS.map((L) => {
    const st = c.stats[L.id] || { w: 0, l: 0, d: 0 };
    const n = st.w + st.l + st.d;
    const seg = (cls, x) => (x ? h('i', { class: cls, style: `width:${(100 * x) / n}%` }) : null);
    return h('div', { class: 'statrow' },
      h('span', { class: 'name' }, L.name),
      h('span', { class: 'track' }, seg('w', st.w), seg('d', st.d), seg('l', st.l)),
      h('span', { class: 'num' }, n ? `${st.w}W ${st.d ? st.d + 'D ' : ''}${st.l}L` : 'no games'));
  });
  const solved = PUZZLES.filter((p) => c.solved[p.id]).length;
  const fmt = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const el = h('div', null,
    header('Stats', { back: cordonMenu }),
    h('div', { class: 'scroll stack' },
      h('div', { class: 'card' }, h('h2', null, 'Against the computer'), rows),
      h('div', { class: 'card' }, h('span', { class: 'meta' }, `${solved}/${PUZZLES.length}`), h('h2', null, 'Puzzles solved'),
        h('div', { class: 'statrow' }, h('span', { class: 'track' }, h('i', { class: 'w', style: `width:${(100 * solved) / PUZZLES.length}%` })))),
      h('div', { class: 'label' }, 'Past games'),
      c.history.length === 0 ? h('p', { style: 'color:var(--muted);margin:0 2px' }, 'Finished games appear here. Tap one to step through it with every strength revealed.') : null,
      c.history.map((g) => card(
        `${g.result === 'win' ? 'Won' : g.result === 'loss' ? 'Lost' : 'Drew'} vs ${LEVELS[g.level - 1].name}`,
        `${({ depot: 'Depot taken', elimination: 'Wiped out', towns: 'On towns', territory: 'On land', resign: 'Resigned', draw: 'Level' })[g.reason] || ''} · towns ${g.towns[0]}–${g.towns[1]} · ${g.moves.length} moves`,
        () => reviewScreen(g, statsScreen), fmt(g.date)))));
  show(el, leave);
}
