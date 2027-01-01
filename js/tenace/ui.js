// Tenace — screens: menu, level select, play, review, puzzles, stats.
import { h, store, show, header, sheet, btn, iconBtn, segmented, wait, animMs } from '../lib.js';
import * as E from './engine.js';
import { LEVELS } from './ai.js';
import { compute } from './tasks.js';
import { gameView, describeEvent, promptFor } from './view.js';
import { PUZZLES, puzzleState, goalText } from './puzzles.js';
import { makeNode } from './solver.js';
import { tutorialScreen } from './tutorial.js';
import { rulesScreen } from './rules.js';

const T = () => store.data.tenace;
let goHome = () => {};
let token = 0; // invalidates async work when the screen changes
const leave = () => { token++; };

const REASONS = {
  score: ['You scored more.', 'They scored more.'],
  second: ['The scores are level, and level scores go to whoever did not lead the first hand: you.', 'The scores are level, and level scores go to whoever did not lead the first hand: them.'],
  resign: ['', 'You resigned.'],
};

// ---------- menu ----------
export function tenaceMenu(home) {
  if (typeof home === 'function') goHome = home;
  const c = T();
  const solved = PUZZLES.filter((p) => c.solved[p.id]).length;
  show(h('div', null,
    header('Tenace', { back: goHome }),
    h('div', { class: 'scroll stack' },
      c.current ? h('button', { class: 'btn primary', onclick: () => playScreen(c.current) }, `Continue game · ${LEVELS[c.current.level - 1].name}`) : null,
      !c.tutorialDone ? h('button', { class: 'btn primary', onclick: () => tutorialScreen(tenaceMenu) }, 'Learn to play') : null,
      card('Play the computer', 'Five levels, from Recruit to Marshal.', levelScreen),
      card('Puzzles', 'Endings to solve: open hands, then hidden ones.', puzzleList, `${solved}/${PUZZLES.length}`),
      c.tutorialDone ? card('Tutorial', 'Learn the rules by playing. Five minutes.', () => tutorialScreen(tenaceMenu)) : null,
      card('Rules', 'A short reference.', () => rulesScreen(tenaceMenu)),
      card('Stats & past games', 'Wins per level, and games to replay.', statsScreen))), leave);
}

function card(title, text, onclick, meta) {
  return h('button', { class: 'card', onclick }, meta ? h('span', { class: 'meta' }, meta) : null, h('h2', null, title), h('p', null, text));
}

// ---------- level select ----------
function levelScreen() {
  const c = T();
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
    header('Choose opponent', { back: tenaceMenu }),
    h('div', { class: 'scroll stack' }, list,
      h('div', { class: 'label' }, 'Who leads the first hand'),
      segmented([['you', 'You'], ['ai', 'Computer'], ['alt', 'Alternate']], first, (x) => { first = x; })),
    h('div', { class: 'actions' }, btn('Deal and start', () => {
      c.level = level; c.first = first;
      const game = {
        level, first: first === 'you' ? 0 : first === 'ai' ? 1 : c.games % 2,
        seed: (Date.now() % 2147483647) >>> 0, moves: [], date: Date.now(),
      };
      c.current = game; store.save();
      playScreen(game);
    }, 'primary'))), leave);
}

// ---------- play ----------
function replay(game, upTo = game.moves.length) {
  const s = E.newGame({ seed: game.seed, first: game.first });
  let ev = null;
  for (let i = 0; i < upTo; i++) ev = E.applyMove(s, game.moves[i]);
  return { s, ev };
}
const trickOf = (ev) => (ev && ev.type === 'trick' ? ev : null);

function playScreen(game) {
  let my = 0;
  const c = T();
  let { s, ev } = replay(game);
  const view = gameView({ onMove: async (m) => { await doMove(m); next(); } });
  view.actions = () => [
    h('button', { class: 'btn', onclick: view.openCards }, 'Cards'),
    h('button', { class: 'btn', onclick: menu }, 'Menu'),
  ];

  async function doMove(m) {
    ev = E.applyMove(s, m);
    game.moves.push(m);
    store.save();
    view.busy = true;
    view.set(E.viewFor(s, 0), { trick: trickOf(ev) });
    if (ev.type === 'trick' && ev.before !== ev.after) view.map.flash(ev.prov);
    view.say(describeEvent(ev, s));
    if (ev.handEnd && !ev.handEnd.last) { await wait(animMs() + 700); if (my === token) await handSheet(ev.handEnd); }
  }

  function handSheet(he) {
    return new Promise((resolve) => {
      const lead = s.leader === 0 ? 'You lead the next hand.' : 'They lead the next hand.';
      sheet((close) => [
        h('h2', null, `Hand ${he.hand + 1} is over`),
        h('div', { class: 'handres' },
          h('span', null, ''), h('b', { class: 's' }, 'You'), h('b', { class: 'n' }, 'Them'),
          h('span', null, 'Supplied provinces'), h('b', null, `+${he.count[0]}`), h('b', null, `+${he.count[1]}`),
          h('span', null, 'Score'), h('b', { class: 's' }, s.score[0]), h('b', { class: 'n' }, s.score[1])),
        h('p', null, `The map stays as it is. Ten new cards each. ${lead}`),
        h('div', { class: 'stack' }, btn(`Deal hand ${he.hand + 2}`, () => { close(); resolve(); }, 'primary')),
      ], { dismissable: false });
    });
  }

  async function next() {
    if (my !== token) return;
    if (s.winner !== E.NONE) return finish();
    const note = describeEvent(ev && ev.handEnd ? null : ev, s);
    if (s.turn === 0) {
      view.busy = false;
      let prompt = promptFor(s);
      if (!ev) prompt = `You lead the first hand. ${prompt}`;
      view.say(ev && ev.type === 'lead' ? `${note} ${prompt}` : note && !s.lead ? `${note} Your lead.` : prompt);
      view.refresh();
      return;
    }
    view.busy = true; view.refresh();
    view.say(note || (s.lead ? 'Thinking' : 'They lead.'));
    view.el.querySelector('.status').append(' ', h('span', { class: 'thinking' }));
    const [m] = await Promise.all([
      compute({ kind: 'aiMove', view: E.viewFor(s, 1), me: 1, level: game.level, seed: game.seed + game.moves.length * 7919 }),
      wait(animMs() + (s.lead ? 450 : ev && ev.type === 'trick' ? 1000 : 300)),
    ]);
    if (my !== token || s.winner !== E.NONE) return;
    await doMove(m);
    if (my !== token) return;
    if (ev.type === 'trick') await wait(animMs() + 150);
    next();
  }

  function finish(resigned) {
    view.busy = false; view.refresh();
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
    view.actions = () => [btn('Review', () => reviewScreen(c.history[0] || game, tenaceMenu)), btn('New game', levelScreen, 'primary')];
    view.refresh();
    sheet((close) => [
      h('h2', null, title),
      h('p', null, `${why} Final score ${s.score[0]}–${s.score[1]}.`),
      h('div', { class: 'stack' },
        btn('Play again', () => { close(); levelScreen(); }, 'primary'),
        h('div', { class: 'row' },
          btn('Review game', () => { close(); reviewScreen(c.history[0] || game, tenaceMenu); }),
          btn('See the map', close))),
    ]);
  }

  function menu() {
    sheet((close) => [
      h('h2', null, 'Paused'),
      h('p', null, `${LEVELS[game.level - 1].name} · your game is saved automatically.`),
      h('div', { class: 'stack' },
        btn('Resume', close, 'primary'),
        btn('Rules', () => { close(); rulesScreen(() => playScreen(game)); }),
        btn('Save and leave', () => { close(); tenaceMenu(); }),
        btn('Delete game', () => {
          close();
          sheet((shut) => [
            h('h2', null, 'Delete this game?'),
            h('p', null, 'It will be removed and will not count in your stats. To end it as a loss instead, use Resign.'),
            h('div', { class: 'row' }, btn('Keep playing', shut), btn('Delete', () => {
              shut();
              if (store.data.tenace.current === game) { store.data.tenace.current = null; store.save(); }
              tenaceMenu();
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
    header('Tenace', { back: tenaceMenu, sub: `vs ${LEVELS[game.level - 1].name}`, right: iconBtn('help', 'Rules', () => rulesScreen(() => playScreen(game))) }),
    view.el), leave);
  my = ++token;
  view.set(E.viewFor(s, 0), { trick: trickOf(ev) });
  next();
}

// ---------- review ----------
function reviewScreen(game, back) {
  const frames = [];
  {
    const s = E.newGame({ seed: game.seed, first: game.first });
    frames.push({ s: E.cloneState(s), ev: null });
    for (const m of game.moves) {
      const before = E.cloneState(s);
      const ev = E.applyMove(s, m);
      // at the end of a hand, show the finished map with the last trick, not the new deal
      if (ev.handEnd && !ev.handEnd.last) { before.owner = s.owner.slice(); before.hand = [0, 0]; before.lead = null; before.score = s.score.slice(); before.fought |= 1 << ev.prov; frames.push({ s: before, ev }); frames.push({ s: E.cloneState(s), ev: null, deal: ev.handEnd.hand + 2 }); }
      else frames.push({ s: E.cloneState(s), ev });
    }
  }
  let i = frames.length - 1;
  const view = gameView({ onMove: () => {}, mid: () => [h('b', null, `${i}/${frames.length - 1}`), 'step'] });
  view.open = true; view.locked = true;
  const go = (n) => { i = Math.max(0, Math.min(frames.length - 1, n)); draw(); };
  const nav = (name, label, fn) => { const b = iconBtn(name, label, fn); b.classList.add('btn'); return b; };
  view.actions = () => [
    nav('first', 'Start', () => go(0)), nav('prev', 'Back one step', () => go(i - 1)),
    nav('next', 'Forward one step', () => go(i + 1)), nav('last', 'End', () => go(frames.length - 1)),
  ];
  function draw() {
    const f = frames[i];
    view.set(f.s, { trick: trickOf(f.ev) });
    let text = i === 0 ? 'The first deal.' : f.deal ? `Hand ${f.deal} is dealt.` : describeEvent(f.ev, f.s);
    if (i === frames.length - 1 && game.result) text += game.result === 'win' ? ' You won.' : ' You lost.';
    view.say(text);
  }
  show(h('div', null, header('Review', { back: back || statsScreen, sub: `vs ${LEVELS[game.level - 1].name} · both hands shown` }), view.el), leave);
  draw();
}

// ---------- puzzles ----------
function puzzleList() {
  const c = T();
  const firstOpen = PUZZLES.findIndex((p) => !c.solved[p.id]);
  show(h('div', null,
    header('Puzzles', { back: tenaceMenu, sub: `${PUZZLES.filter((p) => c.solved[p.id]).length} of ${PUZZLES.length} solved` }),
    h('div', { class: 'scroll stack' },
      h('p', { style: 'margin:0;color:var(--muted)' }, 'Each puzzle is the end of a hand, and exactly one first play is best. Some show their cards. In the others you must find the play that works against every hand they could hold.'),
      h('div', { class: 'grid' }, PUZZLES.map((p, i) =>
        h('button', { class: 'tile' + (c.solved[p.id] ? ' done' : i === firstOpen ? ' next' : ''), 'aria-label': `Puzzle ${i + 1}`, onclick: () => puzzleScreen(i) }, i + 1))))), leave);
}

function puzzleScreen(index) {
  let my = 0;
  const c = T();
  const PZ = PUZZLES[index];
  const { state: start, goal, worlds } = puzzleState(PZ);
  let cur, stack, solved, failed, offTrack, hintStep;
  const view = gameView({
    onMove: play,
    mid: (s) => { const n = E.popcount(s.hand[0]); return [h('b', null, n), n === 1 ? 'trick left' : 'tricks left']; },
  });
  view.open = PZ.type === 'open';
  view.counts = true;
  view.panel = () => [
    h('p', { class: 'big' }, goalText(PZ)),
    solved ? h('p', null, PZ.note)
      : offTrack && !failed ? h('p', { class: 'verdict bad' }, 'Not guaranteed any more. Undo and look again.')
        : PZ.type === 'hidden' ? h('p', null, `Their cards are hidden: ${cur.node.worlds.length} ${cur.node.worlds.length === 1 ? 'hand fits' : 'hands fit'} what you have seen.`) : null,
  ];
  view.actions = () => (solved
    ? [btn('All puzzles', puzzleList), index + 1 < PUZZLES.length ? btn('Next puzzle', () => puzzleScreen(index + 1), 'primary') : btn('Done', puzzleList, 'primary')]
    : [h('button', { class: 'btn', disabled: stack.length === 0 || view.busy, onclick: undo }, 'Undo'),
      h('button', { class: 'btn', disabled: view.busy || stack.length === 0, onclick: reset }, 'Restart'),
      h('button', { class: 'btn', disabled: view.busy || failed, onclick: hint }, 'Hint'),
      h('button', { class: 'btn', onclick: view.openCards }, 'Cards')]);

  function showNode(trick = null) { view.set(cur.node.s, { trick }); }
  function reset() {
    cur = { node: makeNode(start, worlds) };
    stack = []; solved = false; failed = false; offTrack = false; hintStep = 0;
    view.busy = false; view.locked = false;
    showNode();
    view.say(promptFor(cur.node.s));
  }
  function undo() {
    if (!stack.length) return;
    const prev = stack.pop();
    cur = prev.cur; offTrack = prev.offTrack; failed = false; solved = false; view.locked = false; hintStep = 0;
    showNode();
    view.say(promptFor(cur.node.s));
  }
  async function hint() {
    if (offTrack) { view.say('This line no longer works. Undo first.'); return; }
    view.busy = true; view.refresh(); view.say('Looking');
    const wins = await compute({ kind: 'pzHint', goal, node: cur.node });
    if (my !== token) return;
    view.busy = false;
    if (!wins.length) view.say('No guaranteed line from here. Undo.');
    else {
      const m = wins[0], lead = !cur.node.s.lead;
      hintStep = Math.min(hintStep + 1, 2);
      if (lead && hintStep === 1) { view.hints = { prov: E.mvProv(m), card: -1 }; view.say(`Fight at ${E.NAMES[E.mvProv(m)]}.`); }
      else { view.hints = { prov: lead ? E.mvProv(m) : -1, card: E.mvCard(m) }; view.say(`${E.cardName(E.mvCard(m))}${lead ? ' at ' + E.NAMES[E.mvProv(m)] : ''}.`); }
    }
    view.refresh();
  }
  function conclude(status, text) {
    const s = cur.node.s, d = E.supplied(s, 0) - E.supplied(s, 1);
    const result = d > 0 ? `${d} ahead` : d === 0 ? 'level' : `${-d} behind`;
    if (status === 'won') {
      solved = true; view.locked = true;
      c.solved[PZ.id] = true; store.save();
      view.say(`${text} You finish ${result}. Solved.`);
    } else {
      failed = true; view.locked = true;
      view.say(`${text} You finish ${result}. Not enough: undo or restart.`);
    }
    view.busy = false; view.refresh();
  }
  const bare = (ev) => ({ ...ev, handEnd: null });
  async function play(m) {
    stack.push({ cur, offTrack });
    hintStep = 0;
    view.busy = true;
    const a = await compute({ kind: 'pzSouth', goal, node: cur.node, move: m });
    if (my !== token) return;
    cur = { node: a.node };
    if (a.status === 'open' && !a.stillWinning) offTrack = true;
    showNode(trickOf(a.ev));
    if (a.ev.type === 'trick' && a.ev.before !== a.ev.after) view.map.flash(a.ev.prov);
    let note = describeEvent(bare(a.ev), cur.node.s);
    view.say(note);
    if (a.status !== 'open') return conclude(a.status, note);
    while (cur.node.s.turn === 1) {
      view.busy = true; view.refresh();
      const [b] = await Promise.all([
        compute({ kind: 'pzNorth', goal, node: cur.node }),
        wait(animMs() + (cur.node.s.lead ? 450 : 900)),
      ]);
      if (my !== token) return;
      cur = { node: b.node };
      showNode(trickOf(b.ev));
      if (b.ev.type === 'trick' && b.ev.before !== b.ev.after) view.map.flash(b.ev.prov);
      note = describeEvent(bare(b.ev), cur.node.s);
      view.say(note);
      if (b.status !== 'open') return conclude(b.status, note);
    }
    view.busy = false;
    view.say(`${note} ${promptFor(cur.node.s)}`);
    view.refresh();
  }

  show(h('div', null, header(`Puzzle ${index + 1}`, { back: puzzleList, sub: PZ.title }), view.el), leave);
  my = ++token;
  reset();
}

// ---------- stats ----------
function statsScreen() {
  const c = T();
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
  const how = { score: 'On points', second: 'Level scores', resign: 'Resigned' };
  show(h('div', null,
    header('Stats', { back: tenaceMenu }),
    h('div', { class: 'scroll stack' },
      h('div', { class: 'card' }, h('h2', null, 'Against the computer'), rows),
      h('div', { class: 'card' }, h('span', { class: 'meta' }, `${solved}/${PUZZLES.length}`), h('h2', null, 'Puzzles solved'),
        h('div', { class: 'statrow' }, h('span', { class: 'track' }, h('i', { class: 'w', style: `width:${(100 * solved) / PUZZLES.length}%` })))),
      h('div', { class: 'label' }, 'Past games'),
      c.history.length === 0 ? h('p', { style: 'color:var(--muted);margin:0 2px' }, 'Finished games appear here. Tap one to step through it with both hands shown.') : null,
      c.history.map((g) => card(
        `${g.result === 'win' ? 'Won' : 'Lost'} vs ${LEVELS[g.level - 1].name}`,
        `${how[g.reason] || ''} · score ${g.score[0]}–${g.score[1]}`,
        () => reviewScreen(g, statsScreen), fmt(g.date))))), leave);
}
