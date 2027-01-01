// Chess — screens: menu, level select, play, review, puzzles, stats.
import { h, store, show, header, sheet, btn, iconBtn, segmented, wait, animMs } from '../lib.js';
import * as E from './engine.js';
import { LEVELS } from './ai.js';
import { compute } from './tasks.js';
import { chessView } from './view.js';
import { PUZZLES, puzzleState, goalText } from './puzzles.js';
import { tutorialScreen } from './tutorial.js';
import { rulesScreen } from './rules.js';

const C = () => store.data.chess;
let goHome = () => {};
let token = 0; // invalidates async work when the screen changes
const leave = () => { token++; };

const DRAWS = {
  stalemate: 'Stalemate: the player to move has no legal move and is not in check.',
  repetition: 'The same position came up three times.',
  fifty: 'Fifty moves passed with no capture and no pawn move.',
  material: 'Neither side has enough pieces left to give mate.',
};

// ---------- menu ----------
export function chessMenu(home) {
  if (typeof home === 'function') goHome = home;
  const c = C();
  const solved = PUZZLES.filter((p) => c.solved[p.id]).length;
  show(h('div', null,
    header('Chess', { back: goHome }),
    h('div', { class: 'scroll stack' },
      c.current ? h('button', { class: 'btn primary', onclick: () => playScreen(c.current) }, `Continue game · ${LEVELS[c.current.level - 1].name}`) : null,
      !c.tutorialDone ? h('button', { class: 'btn primary', onclick: () => tutorialScreen(chessMenu) }, 'Learn to play') : null,
      card('Play the computer', 'Seven levels, from Recruit to Marshal.', levelScreen),
      card('Puzzles', 'Find the mate: in one, then two, then three.', puzzleList, `${solved}/${PUZZLES.length}`),
      c.tutorialDone ? card('Tutorial', 'How the pieces move, and the special rules.', () => tutorialScreen(chessMenu)) : null,
      card('Rules', 'A short reference.', () => rulesScreen(chessMenu)),
      card('Stats & past games', 'Results per level, and games to replay.', statsScreen))), leave);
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
  show(h('div', null,
    header('Choose opponent', { back: chessMenu }),
    h('div', { class: 'scroll stack' }, list,
      h('div', { class: 'label' }, 'You play'),
      segmented([['you', 'White'], ['ai', 'Black'], ['alt', 'Alternate']], first, (x) => { first = x; })),
    h('div', { class: 'actions' }, btn('Start', () => {
      c.level = level; c.first = first;
      const game = {
        level, color: first === 'you' ? 1 : first === 'ai' ? -1 : c.games % 2 ? -1 : 1,
        seed: (Date.now() % 2147483647) >>> 0, moves: [], date: Date.now(),
      };
      c.current = game; store.save();
      playScreen(game);
    }, 'primary'))), leave);
}

// ---------- play ----------
// Rebuilds a game from its move list: the position, the repetition keys and the notation.
function replay(game, upTo = game.moves.length) {
  const s = E.fromFen(E.START_FEN);
  const keys = [E.posKey(s)], sans = [];
  for (let i = 0; i < upTo; i++) { sans.push(E.san(s, game.moves[i])); E.make(s, game.moves[i]); keys.push(E.posKey(s)); }
  s.stack.length = 0;
  return { s, keys, sans };
}
// "12. Nf3 Nc6" for the last move or two.
function lastLine(sans) {
  const n = sans.length;
  if (!n) return '';
  const no = Math.ceil(n / 2);
  return n % 2 ? `${no}. ${sans[n - 1]}` : `${no}. ${sans[n - 2]} ${sans[n - 1]}`;
}

function playScreen(game) {
  let my = 0;
  const c = C();
  let { s, keys, sans } = replay(game);
  const name = LEVELS[game.level - 1].name;
  const view = chessView({ onMove: async (m) => { apply(m); next(); } });
  view.side = game.color; view.flip = game.color === E.BLACK;
  view.names = { top: name, bottom: 'You' };
  view.actions = () => [h('button', { class: 'btn', onclick: menu }, 'Menu')];
  const lastMove = () => (game.moves.length ? game.moves[game.moves.length - 1] : null);

  function apply(m) {
    sans.push(E.san(s, m));
    E.make(s, m); s.stack.length = 0;
    keys.push(E.posKey(s));
    game.moves.push(m);
    store.save();
    view.set(E.cloneState(s), { last: m, animate: true });
  }

  async function next() {
    if (my !== token) return;
    const out = E.outcome(s, keys);
    if (out) return finish(out);
    const check = E.inCheck(s) ? ' Check.' : '';
    if (s.turn === game.color) {
      view.busy = false;
      view.say(sans.length ? `${lastLine(sans)}.${check} Your move.` : 'You are White. Your move.');
      view.refresh();
      return;
    }
    view.busy = true; view.refresh();
    view.say(sans.length ? `${lastLine(sans)}.${check}` : `${name} is White.`);
    document.querySelector('.cgame .status').append(' ', h('span', { class: 'thinking' }));
    const [m] = await Promise.all([
      compute({ kind: 'aiMove', moves: game.moves.slice(), level: game.level, seed: game.seed + game.moves.length * 7919 }),
      wait(animMs() + 350),
    ]);
    if (my !== token || c.current !== game) return;
    apply(m);
    next();
  }

  function finish(out) {
    view.busy = false; view.over = true; view.refresh();
    const result = out.winner === 0 ? 'draw' : out.winner === game.color ? 'win' : 'loss';
    if (c.current === game) {
      c.current = null;
      const st = c.stats[game.level] || (c.stats[game.level] = { w: 0, l: 0, d: 0 });
      if (result === 'win') st.w++; else if (result === 'loss') st.l++; else st.d++;
      c.games++;
      c.history.unshift({ ...game, result, reason: out.result });
      c.history.length = Math.min(c.history.length, 30);
      store.save();
    }
    const title = result === 'win' ? 'Victory' : result === 'loss' ? 'Defeat' : 'Draw';
    const why = out.result === 'checkmate' ? (result === 'win' ? 'Checkmate. Their king has no escape.' : 'Checkmate. Your king has no escape.')
      : out.result === 'resign' ? 'You resigned.' : DRAWS[out.result];
    view.say(`${title}. ${why}`);
    view.actions = () => [btn('Review', () => reviewScreen(c.history[0] || game, chessMenu)), btn('New game', levelScreen, 'primary')];
    view.refresh();
    sheet((close) => [
      h('h2', null, title),
      h('p', null, `${why} ${Math.ceil(game.moves.length / 2)} moves.`),
      h('div', { class: 'stack' },
        btn('Play again', () => { close(); levelScreen(); }, 'primary'),
        h('div', { class: 'row' },
          btn('Review game', () => { close(); reviewScreen(c.history[0] || game, chessMenu); }),
          btn('See the board', close))),
    ]);
  }

  function menu() {
    const canTakeBack = !view.busy && !view.over && s.turn === game.color && game.moves.length >= 2;
    sheet((close) => [
      h('h2', null, 'Paused'),
      h('p', null, `${name} · your game is saved automatically.`),
      h('div', { class: 'stack' },
        btn('Resume', close, 'primary'),
        canTakeBack ? btn('Take back my last move', () => {
          close();
          game.moves.length -= 2; store.save();
          ({ s, keys, sans } = replay(game));
          view.set(E.cloneState(s), { last: lastMove() });
          next();
        }) : null,
        btn('Rules', () => { close(); rulesScreen(() => playScreen(game)); }),
        btn('Save and leave', () => { close(); chessMenu(); }),
        btn('Delete game', () => {
          close();
          sheet((shut) => [
            h('h2', null, 'Delete this game?'),
            h('p', null, 'It will be removed and will not count in your stats. To end it as a loss instead, use Resign.'),
            h('div', { class: 'row' }, btn('Keep playing', shut), btn('Delete', () => {
              shut();
              if (store.data.chess.current === game) { store.data.chess.current = null; store.save(); }
              chessMenu();
            }, 'danger')),
          ]);
        }),
        btn('Resign', () => { close(); if (!view.over) { my = ++token; finish({ result: 'resign', winner: -game.color }); } }, 'danger')),
    ]);
  }

  show(h('div', null,
    header('Chess', { back: chessMenu, sub: `vs ${name}`, right: iconBtn('help', 'Rules', () => rulesScreen(() => playScreen(game))) }),
    view.el), leave);
  my = ++token;
  view.set(E.cloneState(s), { last: lastMove() });
  next();
}

// ---------- review ----------
function reviewScreen(game, back) {
  const frames = [];
  {
    const s = E.fromFen(E.START_FEN);
    frames.push({ fen: E.toFen(s), last: null, san: '' });
    game.moves.forEach((m, i) => {
      const t = E.san(s, m);
      E.make(s, m);
      frames.push({ fen: E.toFen(s), last: m, san: `${Math.floor(i / 2) + 1}.${i % 2 ? '..' : ''} ${t}` });
    });
  }
  let i = frames.length - 1;
  const name = LEVELS[game.level - 1].name;
  const view = chessView({ onMove: () => {} });
  view.side = game.color; view.flip = game.color === E.BLACK; view.locked = true; view.over = true;
  view.names = { top: name, bottom: 'You' };
  const go = (n) => { const was = i; i = Math.max(0, Math.min(frames.length - 1, n)); draw(i === was + 1); };
  const nav = (icon, label, fn) => { const b = iconBtn(icon, label, fn); b.classList.add('btn'); return b; };
  view.actions = () => [
    nav('first', 'Start', () => go(0)), nav('prev', 'Back one move', () => go(i - 1)),
    nav('next', 'Forward one move', () => go(i + 1)), nav('last', 'End', () => go(frames.length - 1)),
  ];
  const ends = { win: 'You won.', loss: 'You lost.', draw: 'Drawn.' };
  function draw(animate = false) {
    const f = frames[i];
    view.set(E.fromFen(f.fen), { last: f.last, animate });
    let text = i === 0 ? 'The starting position.' : f.san;
    if (i === frames.length - 1 && game.result) text += `  ${ends[game.result]}`;
    view.say(text);
  }
  show(h('div', null, header('Review', { back: back || statsScreen, sub: `vs ${name} · move ${Math.ceil((frames.length - 1) / 2)}` }), view.el), leave);
  draw();
}

// ---------- puzzles ----------
function puzzleList() {
  const c = C();
  const firstOpen = PUZZLES.findIndex((p) => !c.solved[p.id]);
  show(h('div', null,
    header('Puzzles', { back: chessMenu, sub: `${PUZZLES.filter((p) => c.solved[p.id]).length} of ${PUZZLES.length} solved` }),
    h('div', { class: 'scroll stack' },
      h('p', { style: 'margin:0;color:var(--muted)' }, 'Each position has a forced checkmate and exactly one first move that works. The first eight are mates in one, the next fourteen in two, the last fourteen in three.'),
      h('div', { class: 'grid' }, PUZZLES.map((p, i) =>
        h('button', { class: 'tile' + (c.solved[p.id] ? ' done' : i === firstOpen ? ' next' : ''), 'aria-label': `Puzzle ${i + 1}`, onclick: () => puzzleScreen(i) }, i + 1))))), leave);
}

function puzzleScreen(index) {
  let my = 0;
  const c = C();
  const PZ = PUZZLES[index];
  let s, left, stack, solved, wrong, lastMove;
  const view = chessView({ onMove: play });
  const start = puzzleState(PZ);
  view.side = start.turn; view.flip = start.turn === E.BLACK;
  view.names = { top: start.turn === E.WHITE ? 'Black' : 'White', bottom: `You (${start.turn === E.WHITE ? 'White' : 'Black'})` };
  view.material = false;
  view.panel = () => [
    h('p', { class: 'big' }, goalText(PZ)),
    solved ? h('p', null, `${PZ.title}. ${PZ.note}`)
      : wrong ? h('p', { class: 'verdict bad' }, `That does not force mate in time. Undo and look again.`)
        : left < PZ.n ? h('p', null, left === 1 ? 'One move left: find the mate.' : `${left} moves left.`) : null,
  ];
  view.actions = () => (solved
    ? [btn('All puzzles', puzzleList), index + 1 < PUZZLES.length ? btn('Next puzzle', () => puzzleScreen(index + 1), 'primary') : btn('Done', puzzleList, 'primary')]
    : [h('button', { class: 'btn', disabled: stack.length === 0 || view.busy, onclick: undo }, 'Undo'),
      h('button', { class: 'btn', disabled: stack.length === 0 || view.busy, onclick: reset }, 'Restart'),
      h('button', { class: 'btn', disabled: view.busy || wrong, onclick: hint }, 'Hint')]);

  const prompt = () => `${s.turn === E.WHITE ? 'White' : 'Black'} to move.`;
  function showPos(animate = false) { view.set(E.cloneState(s), { last: lastMove, animate }); }
  function reset() {
    s = puzzleState(PZ); left = PZ.n; stack = []; solved = false; wrong = false; lastMove = null; hintStep = 0;
    view.busy = false; view.locked = false; view.over = false;
    showPos();
    view.say(prompt());
  }
  function undo() {
    if (!stack.length) return;
    const prev = stack.pop();
    s = E.fromFen(prev.fen); left = prev.left; lastMove = prev.last; wrong = false; solved = false; hintStep = 0;
    view.locked = false; view.over = false;
    showPos();
    view.say(prompt());
  }
  let hintStep = 0;
  async function hint() {
    view.busy = true; view.refresh(); view.say('Looking');
    const m = await compute({ kind: 'pzHint', fen: E.toFen(s), left });
    if (my !== token) return;
    view.busy = false;
    view.refresh();
    if (m == null) { view.say('No forced mate from here. Undo.'); return; }
    hintStep = Math.min(hintStep + 1, 2);
    const piece = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'][Math.abs(s.b[E.mvFrom(m)])];
    view.hints = { from: E.mvFrom(m), to: hintStep === 2 ? E.mvTo(m) : -1 };
    view.say(hintStep === 2 ? `${E.san(s, m)}.` : `Look at the ${piece} on ${E.sqName(E.mvFrom(m))}.`);
    view.refresh();
  }
  async function play(m) {
    stack.push({ fen: E.toFen(s), left, last: lastMove });
    view.busy = true; hintStep = 0;
    const fen = E.toFen(s), text = E.san(s, m);
    E.make(s, m); s.stack.length = 0; lastMove = m;
    showPos(true);
    view.say(`${text}`);
    const r = await compute({ kind: 'pzMove', fen, left, move: m });
    if (my !== token) return;
    if (r.mate) {
      solved = true; view.over = true; view.busy = false;
      c.solved[PZ.id] = true; store.save();
      view.say(`${text} Checkmate. Solved.`);
      return view.refresh();
    }
    if (!r.ok) {
      wrong = true; view.locked = true; view.busy = false;
      view.say(`${text}`);
      return view.refresh();
    }
    await wait(animMs() + 450);
    if (my !== token) return;
    const reply = E.san(s, r.reply);
    E.make(s, r.reply); s.stack.length = 0; lastMove = r.reply; left--;
    view.busy = false;
    showPos(true);
    view.say(`${text} ${reply}. Your move.`);
  }

  show(h('div', null, header(`Puzzle ${index + 1}`, { back: puzzleList, sub: `Mate in ${PZ.n}` }), view.el), leave);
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
      h('span', { class: 'num' }, n ? `${st.w}W ${st.d}D ${st.l}L` : 'no games'));
  });
  const solved = PUZZLES.filter((p) => c.solved[p.id]).length;
  const fmt = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const how = { checkmate: 'Checkmate', resign: 'Resigned', stalemate: 'Stalemate', repetition: 'Repetition', fifty: 'Fifty-move rule', material: 'Bare kings' };
  const word = { win: 'Won', loss: 'Lost', draw: 'Drew' };
  show(h('div', null,
    header('Stats', { back: chessMenu }),
    h('div', { class: 'scroll stack' },
      h('div', { class: 'card' }, h('h2', null, 'Against the computer'), rows),
      h('div', { class: 'card' }, h('span', { class: 'meta' }, `${solved}/${PUZZLES.length}`), h('h2', null, 'Puzzles solved'),
        h('div', { class: 'statrow' }, h('span', { class: 'track' }, h('i', { class: 'w', style: `width:${(100 * solved) / PUZZLES.length}%` })))),
      h('div', { class: 'label' }, 'Past games'),
      c.history.length === 0 ? h('p', { style: 'color:var(--muted);margin:0 2px' }, 'Finished games appear here. Tap one to step through it.') : null,
      c.history.map((g) => card(
        `${word[g.result]} vs ${LEVELS[g.level - 1].name}`,
        `${how[g.reason] || ''} · ${g.color === 1 ? 'White' : 'Black'} · ${Math.ceil(g.moves.length / 2)} moves`,
        () => reviewScreen(g, statsScreen), fmt(g.date))))), leave);
}
